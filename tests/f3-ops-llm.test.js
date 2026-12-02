// F3: Gelir & Operasyon panosu ve yerel LLM / model politikasi. Ag yok; yerel uclar sahte sunucu ile.
const { bus, tmp } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const fs = require('fs');
const path = require('path');

const { db } = require('../services/core/db');
if (require('./helpers/edition').TRADE) require('../services/trader'); require('../services/core/push'); require('../services/core/llm'); // tablolar
const D = require('../services/ops-dashboard');
const policy = require('../services/core/model-policy');

test('veri yokken sayi uydurmaz; uc gelir kovasi ayridir; trade ayri', () => {
  const d = D.collect({}, null);
  assert.equal(d.revenue.confirmed.data, D.NO_DATA);
  assert.equal(d.revenue.pending.data, D.NO_DATA);
  assert.match(d.revenue.estimated.data, /tahmini yapmaz/);
  assert.ok(d.channels.platforms.every(p => p.data === D.NO_DATA));
  assert.match(d.trade.risk, /RISK/); assert.equal(d.revenue.trade, undefined);
});

test('kayitli ve dogrulanmis gelir karismaz; LLM maliyeti tahmin etiketli', () => {
  db.prepare("INSERT INTO ledger(kind,amount,currency,source) VALUES ('income', 100, 'TRY', 'elle')").run();
  db.prepare("INSERT INTO llm_usage(day,provider,model,calls,tin,tout,ms) VALUES (date('now','localtime'),'gemini','gemini-2.5-flash',10,1000000,100000,0)").run();
  db.prepare("INSERT INTO llm_usage(day,provider,model,calls,tin,tout,ms) VALUES (date('now','localtime'),'local','qwen',5,500,500,0)").run();
  const d = D.collect({}, null);
  assert.deepEqual(d.revenue.pending.totals, { TRY: 100 }); assert.equal(d.revenue.confirmed.data, D.NO_DATA);
  const g = d.llm.rows.find(r => r.model === 'gemini-2.5-flash'); assert.equal(g.estCostUSD, 0.55); assert.match(g.priceBasis, /tahmini/);
  assert.equal(d.llm.rows.find(r => r.provider === 'local').estCostUSD, 0);
});

test('disa aktarim yalnizca data/exports altina yazar', () => {
  const r = D.exportTo('csv', {}, null);
  assert.match(r.file.replace(/\\/g, '/'), /^data\/exports\/ops-.*\.csv$/);
  assert.ok(fs.existsSync(path.join(process.env.MERGEN_DATA_DIR, 'exports')));
  const { byName } = require('../services/core/tools'); assert.equal(byName.ops_export.risk, 'write'); assert.equal(byName.ops_export.internalOnly, true);
});

test('model politikasi (v2): secim yoksa Gemini varsayilan; saglayicilar esit statude; otomatik fallback yok', () => {
  policy.useStore((() => { let v = null; return { get: () => v, put: x => { v = x; }, audit() {} }; })());
  assert.equal(policy.label(policy.resolve()), 'gemini:gemini-2.5-flash');
  assert.equal(policy.resolve({ override: 'local' }).provider, 'local', 'oturum secimi gelistirici bayragi istemez (kullanici karari 2026-10-09)');
  assert.equal(policy.resolve({ override: 'bilinmeyen' }).provider, 'gemini', 'bilinmeyen saglayici yok sayilir');
  const LLM = require('../services/core/llm'); const llm = new LLM(bus());
  assert.throws(() => llm.select('bilinmeyen'), /Bilinmeyen saglayici/); assert.equal(llm.select('ollama').cloud, false); assert.match(llm.select(null).active, /^gemini:gemini-2\.5-flash/);
  assert.equal(llm.policySummary().autoFallback, false); assert.deepEqual(llm.policySummary().explicitFallback, [], 'yedek sirasi yalniz kullanici tanimlarsa');
  assert.equal(policy.MUSE.enabled, false); assert.equal(policy.museGate({ task: 'public_content', classification: 'PUBLIC', text: 'merhaba' }).allowed, false);
});

test('karmaşık istek ajan tarafından otomatik zor-görev modeline yönlendirilir', async () => {
  const Agent = require('../services/core/agent'); const tiers = []; const events = bus();
  const agent = new Agent({
    llm: { isCloud: () => false, chat: async request => { tiers.push(request.tier || null); return { text: 'ok', toolCalls: [] }; } },
    eventBus: events, services: {},
  });
  await agent.handle('Saat kaç?', { channel: 'test', persist: false });
  await agent.handle('Mimariyi tasarla ve mevcut sistemi yeniden yapılandır.', { channel: 'test', persist: false });
  assert.deepEqual(tiers, [null, 'high_reasoning']);
  assert.ok(events.logs.some(line => line.includes('zor-gorev modeline yonlendiriliyor')));
});

test('hassas veri: gercek gizli deger bicimleri buluta gonderilmez, zaman damgasi yanlis alarm vermez', async () => {
  assert.ok(policy.looksSensitive('anahtarim ' + 'sk' + '-abcdefghijklmnopqrstuvwx'));
  assert.ok(policy.looksSensitive('password: Hunter2xyz'));
  assert.ok(policy.looksSensitive('kart 4111 1111 1111 1111'));
  assert.ok(!policy.looksSensitive('API anahtarini nasil alirim?'));
  assert.ok(!policy.looksSensitive('zaman 1727800000000 ve siparis 12345678901234'));
  const Agent = require('../services/core/agent');
  let called = false; const llm = { isCloud: () => true, chat: async () => { called = true; return { text: 'x', toolCalls: [] }; } };
  const a = new Agent({ llm, eventBus: bus(), services: {} });
  const r = await a.handle('token=abcdef123456 ile giris yap', { channel: 'hud' });
  assert.equal(r.blocked, 'sensitive'); assert.equal(called, false);
  await a.handle('token=abcdef123456 ile giris yap', { channel: 'hud', cloudConsent: true }); assert.equal(called, true, 'acik onayla gonderilir');
});

test('yerel LLM sagligi yalnizca loopback ve salt-okunur; uzak adres reddedilir', async () => {
  const srv = http.createServer((q, s) => { s.setHeader('content-type', 'application/json'); s.end(q.url === '/api/tags' ? JSON.stringify({ models: [{ name: 'qwen3.5:4b', size: 3.4e9 }] }) : '{"version":"0.1"}'); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); global.__allowLocalFetch = true;
  process.env.OLLAMA_BASE_URL = 'http://127.0.0.1:' + srv.address().port; process.env.LOCAL_LLM_URL = 'http://example.com/v1';
  try {
    const h = await require('../services/local-llm').health();
    const o = h.find(x => x.id === 'ollama'); assert.equal(o.reachable, true); assert.equal(o.models[0].name, 'qwen3.5:4b');
    const l = h.find(x => x.id === 'local'); assert.equal(l.reachable, false); assert.match(l.error, /yalnizca 127\.0\.0\.1/);
  } finally { srv.close(); global.__allowLocalFetch = false; delete process.env.OLLAMA_BASE_URL; delete process.env.LOCAL_LLM_URL; }
});
