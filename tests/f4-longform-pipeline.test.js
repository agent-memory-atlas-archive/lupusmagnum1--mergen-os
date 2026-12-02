// F4: Uzun video hatti asama makinesi. Sahte LLM ve sahte Studio; gercek render, ag, YouTube YOK.
const { bus, tmp } = require('./helpers/env');
const path = require('path');
process.env.MERGEN_SCRIPT_LISTEN = '0';   // dinleme testi yerel ses alt sureci baslatir; bu dosya alt sureci yasaklar
process.env.STUDIO_OUT = path.join(tmp, 'videos');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');

// Alt surec sayaci: bu dosya HICBIR gercek alt surec (Python, ffmpeg, kabuk) baslatmamalidir. Studio `spawn`'i yuklenirken
// baglandigi icin sayac, test edilen modullerden ONCE kurulur. Deneme sayilir ve reddedilir; gercek surec olusmaz.
// Kapsam yalniz bu test dosyasinin surecidir (node --test her dosyayi ayri surecte calistirir); bitiste geri alinir.
const cp = require('child_process'); const realCp = {}; const subprocessAttempts = [];
for (const k of ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork']) { realCp[k] = cp[k]; cp[k] = (file) => { subprocessAttempts.push(k + ' ' + path.basename(String(file))); throw new Error('TEST: alt surec yasak -> ' + k); }; }
process.on('exit', () => { if (subprocessAttempts.length) { console.error('TEST: alt surec denemesi -> ' + subprocessAttempts.join(', ')); process.exitCode = 1; } });   // testler bittikten sonraki gec denemeler de dosyayi dusurur
test.after(() => { Object.assign(cp, realCp); });

const { db } = require('../services/core/db');
require('../services/content-engine'); require('../services/studio'); // content tablosu + studio kolonlari
const Pipeline = require('../services/longform-pipeline');
const LongForm = require('../services/longform');

function fakeLongform({ failScript = false } = {}) {
  return {
    json: async (sys, prompt) => {
      if (/Plan research/.test(prompt)) return { angle: 'Gercek test', questions: ['Ne?'], claims_to_verify: ['X dogru mu'], search_queries: ['ai tools test'] };
      if (/Sources \(titles only\)/.test(prompt)) return { title: 'Pilot video', chapters: [{ title: 'Giris', points: ['a'] }], open_questions: [] };
      if (/YouTube metadata|honest YouTube metadata/i.test(sys + prompt)) return { titles: ['T1', 'T2'], description: 'Aciklama', tags: ['a'], thumbnail_brief: { text: 'TEST' } };
      return {};
    },
    script: async () => { if (failScript) throw new Error('LLM hatasi'); return { format: 'long', channel: 'ai', title: 'Pilot video', tags: ['x'], description: 'd', chapters: [{ title: 'Intro', scenes: [{ say: 'Merhaba dunya', visual: { type: 'title', text: 'x' } }] }], words: 1300, est_minutes: 8.7 }; },
  };
}
const fakeStudio = () => ({ q: [], cancelled: [], enqueue(id) { this.q.push(id); }, cancel(id) { this.cancelled.push(id); return { id }; } });
const { withVideoPreflight, restoreNarrationForTest } = require('./helpers/video-preflight');
function make(opts) { const p = withVideoPreflight(new Pipeline({ eventBus: bus(), llm: { describe: () => 'gemini:gemini-2.5-flash' }, studio: fakeStudio(), longform: fakeLongform(opts) })); p.search = async () => [{ id: 'abc123', title: 'Bir video', channel: 'Kanal' }]; return p; }
const waitIdle = async p => { for (let i = 0; i < 50 && (p.running || db.prepare("SELECT 1 FROM pipeline_jobs WHERE status IN ('queued','running')").get()); i++) await new Promise(r => setTimeout(r, 20)); };

test('olusturma hicbir sey calistirmaz; baslat -> onaya kadar ilerler, kaynaklar gercek veriden', async () => {
  const p = make();
  const j = p.create({ title: 'AI araclari testi', niche: 'ai-automation', audience: 'gelistiriciler', sourceUrls: ['https://example.com/a', 'gecersiz'] });
  assert.equal(j.status, 'draft'); assert.equal(j.stage, 'research'); assert.deepEqual(j.data.sourceUrls, ['https://example.com/a']);
  p.start(j.id); await waitIdle(p);
  const d = p.detail(j.id);
  assert.equal(d.status, 'awaiting_approval'); assert.equal(d.stage, 'approval');
  assert.equal(d.data.sources.length, 2);
  assert.ok(d.data.sources.every(s => s.usage === 'reference-only' && s.license));
  assert.equal(d.data.sources[1].url, 'https://www.youtube.com/watch?v=abc123');
  assert.equal(p.studio.q.length, 0, 'render onaysiz baslamaz');
  assert.ok(d.estimates.needGB > 0 && d.estimates.renderBasis);
});

test('kaynaksiz senaryo yazilmaz', async () => {
  const p = make(); p.search = async () => [];
  const j = p.create({ title: 'Kaynaksiz konu' }); p.start(j.id); await waitIdle(p);
  const d = p.get(j.id); assert.equal(d.status, 'failed'); assert.equal(d.stage, 'sources'); assert.match(d.error, /Kaynak bulunamadi/);
});

test('render yalnizca onayla; provenance.json yazilir; yukleme yok; bitince taslak meta veri', async () => {
  const p = make(); const j = p.create({ title: 'Onay testi' }); p.start(j.id); await waitIdle(p);
  const r = p.approveRender(j.id);
  assert.equal(r.status, 'rendering'); assert.equal(p.studio.q.length, 1); const cid = r.content_id;
  const c = db.prepare('SELECT status, storyboard FROM content WHERE id=?').get(cid); assert.equal(c.status, 'queued'); assert.match(c.storyboard, /"_pipeline":/);
  const prov = path.join(process.env.STUDIO_OUT, String(cid), 'provenance.json'); assert.ok(fs.existsSync(prov));
  assert.equal(JSON.parse(fs.readFileSync(prov, 'utf8')).upload.done, false);
  assert.throws(() => p.approveRender(j.id), /onayi beklemiyor/);
  fs.writeFileSync(path.join(process.env.STUDIO_OUT, String(cid), 'media_manifest.json'), JSON.stringify({ media: [{ kind: 'video', source: 'pexels', license: 'Pexels License' }] }));
  db.prepare("UPDATE content SET status='ready', qc=? WHERE id=?").run(JSON.stringify({ score: 8, verdict: 'pass', minutes: 8.9 }), cid);
  await p.sync();
  const d = p.get(j.id); assert.equal(d.status, 'done'); assert.equal(d.data.metadata.uploaded, false); assert.match(d.data.metadata.description, /Sources:/);
  const pv = JSON.parse(fs.readFileSync(prov, 'utf8')); assert.equal(pv.media.media[0].source, 'pexels'); assert.ok(pv.metadata);
});

test('desteklenmeyen dilde render engellenir; iptal ve tekrar deneme', async () => {
  const p = make(); const j = p.create({ title: 'Turkce senaryo', lang: 'tr' }); p.start(j.id); await waitIdle(p);
  assert.throws(() => p.approveRender(j.id), /yalnizca en/);
  const p2 = make({ failScript: true }); const k = p2.create({ title: 'Hatali' }); p2.start(k.id); await waitIdle(p2);
  assert.equal(p2.get(k.id).status, 'failed'); assert.equal(p2.get(k.id).stage, 'script');
  p2.longform = fakeLongform(); p2.retry(k.id); await waitIdle(p2); assert.equal(p2.get(k.id).status, 'awaiting_approval');
  const r = p2.approveRender(k.id); p2.cancel(k.id);
  assert.equal(p2.get(k.id).status, 'cancelled'); assert.deepEqual(p2.studio.cancelled, [r.content_id]);
  p2.retry(k.id); assert.equal(p2.get(k.id).status, 'awaiting_approval', 'yeniden render tekrar acik onay ister');
});

test('eski uzun video akisi: auto varsayilan kapali, create render baslatmaz, tick onaysiz calismaz', async () => {
  const studio = fakeStudio();
  const llm = { chat: async ({ messages }) => ({ text: /Plan:/.test(messages[0].content) ? JSON.stringify({ title: 'T', chapters: [{ title: 'C', points: ['p'], words: 100 }] }) : JSON.stringify({ scenes: [{ say: 'Bir iki uc', visual: { type: 'title', text: 'x' } }] }), toolCalls: [] }) };
  const L = withVideoPreflight(new LongForm({ eventBus: bus(), llm, studio })); clearInterval(L.timer);
  assert.equal(L.cfg.auto, false);
  const r = await L.create({ title: 'Eski akis', minutes: 6 });
  assert.equal(r.status, 'awaiting_approval'); assert.equal(studio.q.length, 0);
  L.approveRender(r.id); assert.deepEqual(studio.q, [r.id]);
  L.cfg = { ...L.cfg, auto: true }; let created = false; L.create = async () => { created = true; }; await L.tick();
  assert.equal(created, false, 'autoConsent olmadan otomatik uretim yok');
});

// Gercek Studio, kurulurken 20 sn sonra calisan bir "yarim kalan isleri kuyruga geri al" zamanlayicisi baslatir. Testte bu zamanlayici
// onceki testlerin biraktigi 'queued'/'rendering' kayitlarini gercek render'a gonderirdi; burada yakalanir ve iptal edilir.
function realStudio() {
  const Studio = require('../services/studio'); const realSetTimeout = global.setTimeout; const timers = []; let s;
  global.setTimeout = (...a) => { const t = realSetTimeout(...a); timers.push(t); return t; };
  try { s = new Studio({ eventBus: bus(), llm: {} }); } finally { global.setTimeout = realSetTimeout; }
  for (const t of timers) clearTimeout(t);
  return { s, recoveryTimers: timers.length };
}

test('Studio iptal: kuyruktaki is cikarilir', () => {
  restoreNarrationForTest();   // sahte seslendirme/render izni gercek Studio'ya tasinmaz
  const { s, recoveryTimers } = realStudio(); assert.equal(recoveryTimers, 1, 'kurtarma zamanlayicisi yakalandi ve iptal edildi');
  const id = Number(db.prepare("INSERT INTO content(title,status) VALUES ('x','queued')").run().lastInsertRowid); s.queue.push(id);
  assert.equal(s.cancel(id).cancelled, 'queue'); assert.equal(db.prepare('SELECT status FROM content WHERE id=?').get(id).status, 'cancelled');
});

test('test izni geri alininca gercek Studio render ertelenir; yardimci hata atsa da izin geri alinir', async () => {
  const VoicePolicy = require('../services/voice/policy'), RenderGate = require('../services/video/render-gate');
  assert.equal(VoicePolicy.narrationDecision('kokoro_local', 'video_narration').allowed, false); assert.equal(RenderGate.check({ entry: 'studio.render' }).allowed, false);
  const { s } = realStudio();
  const id = Number(db.prepare("INSERT INTO content(title,status,channel,storyboard) VALUES ('y','queued','ai',?)").run(JSON.stringify({ scenes: [{ say: 'Bir', visual: { type: 'title', text: 'x' } }] })).lastInsertRowid);
  const r = await s.render(id);
  assert.equal(r.deferred, true); assert.equal(r.code, 'CONTENT_NARRATION_PROVIDER_REQUIRED'); assert.equal(db.prepare('SELECT status FROM content WHERE id=?').get(id).status, 'deferred');
  assert.equal(fs.existsSync(path.join(tmp, 'videos', String(id))), false, 'is dizini olusmadi');
  await assert.rejects(async () => { withVideoPreflight({}); try { throw new Error('x'); } finally { restoreNarrationForTest(); } });
  assert.equal(RenderGate.check({ entry: 'studio.render' }).allowed, false); assert.equal(VoicePolicy.narrationDecision('kokoro_local', 'video_narration').allowed, false);
});

test('bu dosya hicbir alt surec baslatmaz (Python, ffmpeg, kabuk)', () => {
  assert.deepEqual(subprocessAttempts, []);
  assert.throws(() => cp.spawn('python', ['-V']), /alt surec yasak/); assert.equal(subprocessAttempts.pop(), 'spawn python');   // sayac gercekten render sinirindaki baglamayi kapsiyor
});
