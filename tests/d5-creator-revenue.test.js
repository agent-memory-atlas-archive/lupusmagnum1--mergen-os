// Master direktif Faz 5 — Creator & Revenue OS. Yayin/emir/ag yok.
const { bus, tmp } = require('./helpers/env');
const path = require('path');
process.env.STUDIO_OUT = path.join(tmp, 'videos');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');

const { db } = require('../services/core/db');
require('../services/content-engine'); require('../services/studio'); if (require('./helpers/edition').TRADE) require('../services/trader'); require('../services/products'); require('../services/affiliate'); require('../services/trend'); require('../services/perf');
const QG = require('../services/creator/quality-gate');

test('kalite kapisi: kaynaksiz sayisal iddia ve yatirim tavsiyesi block; clickbait review; temiz pass', () => {
  assert.equal(QG.evaluate({ title: 'AI araclari %90 zaman kazandirir', sources: [], script: 'x' }).verdict, 'block');
  assert.equal(QG.evaluate({ title: 'Kripto', sources: [{ url: 'u', license: 'l' }], script: 'Bu bir yatırım tavsiyesi degildir ama hemen al', media: { media: [] } }).verdict, 'block');
  const cb = QG.evaluate({ title: "YOU WON'T BELIEVE THIS!!!", sources: [{ url: 'u', license: 'l' }], script: 'normal', media: { media: [] }, minutes: 9 });
  assert.equal(cb.verdict, 'review'); assert.ok(cb.checks.some(c => c.area === 'clickbait' && c.level === 'warn'));
  const ok = QG.evaluate({ title: 'Yerel AI ile not alma', description: 'd', tags: ['ai'], sources: [{ url: 'u', license: 'l' }], script: 'Adimlar', media: { media: [{ risk: 'low' }], music: null }, minutes: 9 });
  assert.equal(ok.verdict, 'pass');
});

test('uzun video hatti: kalite kapisi block ise render onaylanamaz', async () => {
  const Pipeline = require('../services/longform-pipeline');
  const lf = { json: async (s, p) => /Plan research/.test(p) ? { angle: 'a', questions: [], claims_to_verify: [], search_queries: [] } : /Sources/.test(p) ? { title: 'Kripto rehberi', chapters: [] } : {},
    script: async () => ({ format: 'long', channel: 'crypto', title: 'Kripto rehberi', chapters: [{ title: 'Intro', scenes: [{ say: 'Bu kesin kazanç ve hemen al diyorum, financial advice', visual: {} }] }], words: 1300, est_minutes: 8.7 }) };
  const p = require('./helpers/video-preflight').withVideoPreflight(new Pipeline({ eventBus: bus(), llm: {}, studio: { enqueue() { throw new Error('render olmamali'); } }, longform: lf }));
  const j = p.create({ title: 'Kripto rehberi', sourceUrls: ['https://example.com/a'] }); p.start(j.id);
  for (let i = 0; i < 50 && db.prepare("SELECT 1 FROM pipeline_jobs WHERE id=? AND status IN ('queued','running')").get(j.id); i++) await new Promise(r => setTimeout(r, 20));
  assert.equal(p.get(j.id).status, 'awaiting_approval');
  assert.throws(() => p.approveRender(j.id), /Kalite kapisi/);
});

test('turev taslaklar: yalnizca taslak, kaynaklar korunur', () => {
  const sb = { title: 'Uzun', description: 'Ozet', chapters: [{ title: 'Intro', scenes: [{ say: 'a' }] }, { title: 'Birinci', scenes: [{ say: 'Kanca bir' }, { say: 'iki' }] }, { title: 'Ikinci', scenes: [{ say: 'Kanca iki' }] }] };
  const jid = Number(db.prepare("INSERT INTO pipeline_jobs(title,data) VALUES ('Uzun',?)").run(JSON.stringify({ script: sb, sources: [{ title: 'Kaynak', url: 'https://example.com' }] })).lastInsertRowid);
  const r = require('../services/creator/repurposer').create({ pipelineJobId: jid });
  assert.ok(r.created >= 5); assert.match(r.note, /TASLAK/); assert.ok(r.items.some(i => i.kind === 'short')); assert.ok(r.items.find(i => i.kind === 'blog-outline').body.includes('Kaynaklar'));
  assert.ok(r.items.find(i => i.kind === 'social-x').body.length <= 270);
  assert.ok(db.prepare("SELECT COUNT(*) n FROM content_derivatives WHERE status='draft'").get().n >= 5);
});

test('firsat radari ve gelir atfi: veri yokken uydurmaz; etiketler ayri', () => {
  const R = require('../services/creator/opportunity-radar').scan(); assert.match(R.note, /veri bagli degil/);
  db.prepare("INSERT INTO trend_seen(key,channel,title,score,acted) VALUES ('k1','ai','Yerel modeller',0.9,0)").run();
  assert.equal(require('../services/creator/opportunity-radar').scan().items[0].kind, 'trend');
  const A = require('../services/creator/revenue-attribution');
  let a = A.report(); assert.equal(a.confirmed.data, 'veri bagli degil'); assert.equal(a.pending.data, 'veri bagli degil'); assert.equal(a.estimated.data, 'veri bagli degil');
  const c1 = Number(db.prepare("INSERT INTO content(title,status) VALUES ('Video A','ready')").run().lastInsertRowid);
  const c2 = Number(db.prepare("INSERT INTO content(title,status) VALUES ('Video B','ready')").run().lastInsertRowid);
  for (const [cid, n] of [[c1, 3], [c2, 1]]) for (let i = 0; i < n; i++) db.prepare("INSERT INTO aff_clicks(slug,content_id) VALUES ('x',?)").run(cid);
  db.prepare("INSERT INTO aff_revenue(program,amount,currency) VALUES ('amazon',100,'USD')").run();
  a = A.report(); assert.match(a.estimated.method, /TAHMIN/); const ea = a.estimated.items.find(x => x.contentId === c1);
  assert.equal(ea.clickShare, 0.75); assert.equal(ea.estimated[0].amount, 75); assert.match(a.pending.note, /dogrulanmamis/);
});

test('teklif taslagi: fiyat yalnizca oneri; listeleme/odeme yok', () => {
  const o = require('../services/creator/offer-builder').build({ niche: 'AI', audience: 'freelancer', problem: 'zaman', kind: 'template' });
  assert.equal(o.status, 'draft'); assert.equal(o.guarantee, null); assert.match(o.priceSuggestion.note, /garanti degil/); assert.match(o.note, /TASLAK/);
});

test('paper trading analisti: FIFO K/Z dogru; emir endpointi cagirmaz', require('./helpers/edition').needTrade, () => {
  const PT = require('../services/creator/paper-trading-analyst');
  const a = PT.analyzeOrders([{ symbol: 'BTC', side: 'buy', qty: 1, price: 100 }, { symbol: 'BTC', side: 'buy', qty: 1, price: 120 }, { symbol: 'BTC', side: 'sell', qty: 1.5, price: 130 }]);
  assert.equal(a.realizedPnl, 35); assert.equal(a.winRate, 1); assert.equal(a.openQty.BTC, 0.5);
  const src = fs.readFileSync(path.join(__dirname, '..', 'services', 'creator', 'paper-trading-analyst.js'), 'utf8').split(/\r?\n/).filter(l => !/^\s*\/\//.test(l)).join('\n'); // yorumlar haric
  assert.ok(!/require\(['"]\.\.\/trader/.test(src) && !/\.order\(|goLive|setMode|fetch\(/.test(src), 'analist trader/emir/ag kullanmaz');
  const r = PT.report(); assert.equal(r.ordersPlaced, 0); assert.equal(r.readOnly, true); assert.match(r.risk, /Gercek para/);
});

test('arastirma manifesti: kaynak zorunlu, uydurmaz, provenance + hash', () => {
  const Rs = require('../services/creator/research');
  assert.throws(() => Rs.create({ question: 'x', sources: ['gecersiz'] }), /kaynak uydurmaz/);
  const r = Rs.create({ question: 'Yerel LLM maliyeti', sources: ['https://example.com/a', { url: 'https://example.com/b', title: 'B', license: 'CC-BY' }, 'https://example.com/a'] });
  assert.equal(r.sources, 2); const m = JSON.parse(fs.readFileSync(path.join(process.env.MERGEN_WORKSPACE, 'research', path.basename(r.file)), 'utf8'));
  assert.equal(m.provenance.fetched, false); assert.ok(m.sources.every(s => s.usage === 'reference-only')); assert.equal(m.sources[1].license, 'CC-BY');
});
