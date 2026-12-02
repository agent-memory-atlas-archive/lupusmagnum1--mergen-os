// Is seritleri (jobs/1): agir araclar arka planda; ayni tur siraya girer; ekran karti tek; iptal, kill switch, /sonra, tahmini sure.
// Gercek arac, surec, ag veya model yok: isler elle cozulen sahte fonksiyonlardir.
require('./helpers/env');   // gecici veri klasoru: canli data/mergen.db'ye yazma yok (2026-10-17: bu dosya canli denetim kaydina sahte iptal yaziyordu)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const J = require('../services/core/jobs.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const tick = () => new Promise(r => setImmediate(r));
function deferred() { let res, rej; const p = new Promise((a, b) => { res = a; rej = b; }); return { p, res, rej }; }
function fresh(extra = {}) { const st = { now: 0, killed: false, durations: {} }; const j = new J.Jobs({ now: () => st.now, killed: () => st.killed, durations: st.durations, ...extra }); return { j, st }; }

test('agir arac listesi ve komut ayristirma', () => {
  for (const n of ['video_studio_render', 'image_generate', 'longform_create', 'video_edit', 'self_improve']) assert.ok(J.heavy(n, {}), n);
  for (const n of ['meeting_transcript', 'video_clip_suggest']) assert.equal(J.heavy(n, {}), null, n + ': sonucu model ayni turda kullanir; arka plana alinmaz');
  for (const n of ['weather', 'memory_save', 'self_merge', 'kill_switch', 'delegate_to']) assert.equal(J.heavy(n, {}), null, n);
  assert.equal(J.heavy('image_edit', { ops: [{ op: 'crop' }] }), null, 'kirpma hizlidir; on planda kalir'); assert.ok(J.heavy('image_edit', { ops: [{ op: 'upscale' }] }));
  assert.deepEqual(J.parseCommand('/btw saat kaç'), { cmd: 'btw', rest: 'saat kaç' }); assert.deepEqual(J.parseCommand('/dur 3'), { cmd: 'stop', rest: '3' });
  assert.deepEqual(J.parseCommand('/sıra'), { cmd: 'queue', rest: '' }); assert.deepEqual(J.parseCommand('/sira'), { cmd: 'queue', rest: '' }); assert.deepEqual(J.parseCommand(' /sonra rapor hazırla'), { cmd: 'later', rest: 'rapor hazırla' });
  for (const t of ['merhaba', '/durum', 'bunu /dur', '']) assert.equal(J.parseCommand(t), null, t);
});

test('ayni tur siraya girer; ekran karti kullanan islerden yalniz biri calisir; farkli tur birlikte calisir', async () => {
  const { j, st } = fresh(); const a = deferred(), b = deferred(), c = deferred(), d = deferred(); const order = [];
  const t1 = j.submit({ tool: 'image_generate', args: {} }, () => { order.push('img1'); return a.p; });
  const t2 = j.submit({ tool: 'image_generate', args: {} }, () => { order.push('img2'); return b.p; });
  const t3 = j.submit({ tool: 'video_studio_render', args: {} }, () => { order.push('render'); return c.p; });
  const t4 = j.submit({ tool: 'video_edit', args: {} }, () => { order.push('dokum'); return d.p; });
  await tick();
  assert.deepEqual([t1.state, t2.state, t3.state, t4.state], ['running', 'queued', 'queued', 'running']); assert.deepEqual([t2.ahead, t3.ahead], [1, 2]);
  assert.deepEqual(order, ['img1', 'dokum']); assert.match(j.ticketText(t1, 'image_generate'), /ARKA PLANDA BASLADI \(is #1/); assert.match(j.ticketText(t2, 'image_generate'), /SIRAYA GIRDI \(is #2, image_generate; onunde 1 is/);
  st.now = 30000; a.res('gorsel hazir'); assert.equal(await t1.promise, 'gorsel hazir'); await tick();
  assert.deepEqual(order, ['img1', 'dokum', 'img2'], 'siradaki gorsel baslar; render hala ekran kartini bekler');
  b.res('ok'); await t2.promise; await tick(); assert.deepEqual(order, ['img1', 'dokum', 'img2', 'render']);
  assert.equal(j.eta('image_generate'), 15, 'tahmin: onceki surelerin ortalamasi (30 sn ve 0 sn)'); assert.match(j.queueText(), /Çalışan:\n#3 video_studio_render/);
  c.res('x'); d.res('y'); await t3.promise; await t4.promise; await tick(); assert.equal(j.busy(), false); assert.equal(j.queueText(), 'Şu an süren ya da bekleyen iş yok.');
});

test('teslim: sonuc ve hata bildirilir; uzun is bildirim isaretlenir; basarisiz is sure tahminine girmez', async () => {
  const { j, st } = fresh(); const got = []; j.deliver = (rec, text, job) => got.push([rec.status, rec.notify, text, job.silent]);
  const a = deferred(); const t1 = j.submit({ tool: 'video_edit', args: {} }, () => a.p); st.now = 61000; a.res({ file: 'v.mp4' }); await t1.promise;
  const t2 = j.submit({ tool: 'video_edit', args: {}, silent: true }, () => { throw new Error('bozuk dosya'); }); await assert.rejects(t2.promise, /bozuk dosya/);
  assert.deepEqual(got, [['done', true, '{"file":"v.mp4"}', false], ['failed', false, 'HATA: bozuk dosya', true]]); assert.equal(j.eta('video_edit'), 61);
});

test('iptal: bekleyen is hemen duser; calisan is isaretlenir, sinyal verilir ve sonucu atilir', async () => {
  const { j } = fresh(); const a = deferred(); let sig = null, ran2 = false; const got = []; j.deliver = rec => got.push(rec.id + ':' + rec.status);
  const t1 = j.submit({ tool: 'image_generate', args: {} }, ctx => { sig = ctx.signal; return a.p; }); const t2 = j.submit({ tool: 'image_generate', args: {} }, () => { ran2 = true; return 'x'; });
  await tick(); assert.deepEqual(j.cancel(2), [{ id: 2, tool: 'image_generate', was: 'queued' }]); await assert.rejects(t2.promise, /iptal/);
  assert.deepEqual(j.cancel(1), [{ id: 1, tool: 'image_generate', was: 'running' }]); assert.equal(sig.aborted, true); assert.equal(j.status().running[0].cancelRequested, true, 'durdu denmez; iptal istendi gorunur');
  a.res('gec gelen sonuc'); await assert.rejects(t1.promise, /iptal/); await tick(); assert.equal(ran2, false); assert.deepEqual(got, ['2:cancelled', '1:cancelled']); assert.deepEqual(j.cancel(9), []);
});

test('kill switch: yeni is alinmaz; bekleyenler ve sonraya birakilanlar duser', async () => {
  const { j, st } = fresh(); const a = deferred(); j.submit({ tool: 'image_generate', args: {} }, () => a.p); const t2 = j.submit({ tool: 'image_generate', args: {} }, () => 'x'); j.after('rapor', 'hud');
  st.killed = true; assert.throws(() => j.submit({ tool: 'video_edit', args: {} }, () => 'y'), /Kill switch/); assert.equal(j.killAll(), 3); await assert.rejects(t2.promise, /iptal/); assert.equal(j.status().later.length, 0);
  a.res('z'); await tick(); await tick(); assert.equal(j.busy(), false);
});

test('/sonra: isler ve suren tur bitince bir kez calisir', async () => {
  const { j } = fresh(); const ran = []; j.runLater = l => ran.push(l.text); const a = deferred();
  j.turnBegin(); const t = j.submit({ tool: 'video_edit', args: {} }, () => a.p); assert.equal(j.idle(), false); j.after('ozet cikar', 'hud');
  a.res('ok'); await t.promise; await tick(); assert.deepEqual(ran, [], 'tur suruyor'); j.turnEnd(); assert.deepEqual(ran, ['ozet cikar']); j.turnEnd(); assert.deepEqual(ran, ['ozet cikar']);
});

test('ajan baglantisi: komutlar model cagirmaz; agir arac tur icinde beklenmez; onay karari bekler; /btw yalniz okur ve yazmaz', async () => {
  const Agent = require('../services/core/agent.js'); const { byName } = require('../services/core/tools.js'); let calls = 0;
  const ag = new Agent({ llm: { chat: async () => { calls++; return { text: 'x', toolCalls: [] }; }, isCloud: () => false }, eventBus: { emit() {}, on() {} }, services: {} });
  J.reset({ killed: () => false, durations: {} }); J.deliver = () => {};
  assert.equal((await ag.handle('/sıra')).reply, 'Şu an süren ya da bekleyen iş yok.'); assert.equal((await ag.handle('/dur')).reply, 'İptal edilecek iş yok.'); assert.match((await ag.handle('/btw')).reply, /Kullanım/); assert.equal(calls, 0);
  // Agir arac: sahte kayitla; runTool bilet metniyle hemen doner, wait:true ise sonucu bekler
  const a = deferred(); const old = byName.video_edit; byName.video_edit = { name: 'video_edit', risk: 'read', run: () => a.p };
  try {
    if (!require('../services/core/safety.js').TEST_MODE) {
      const out = await ag.runTool('video_edit', { file: 'k.wav' }, { channel: 'hud' }); assert.match(out, /ARKA PLANDA BASLADI \(is #1, video_edit\)/); assert.equal(J.status().running.length, 1);
      a.res('dokum metni'); await tick(); await tick(); assert.equal(J.busy(), false);
      byName.video_edit = { name: 'video_edit', risk: 'read', run: async () => 'beklenen sonuc' }; assert.equal(await ag.runTool('video_edit', {}, { wait: true, channel: 'hud' }), 'beklenen sonuc');
    }
  } finally { byName.video_edit = old; }
  const src = read('services/core/agent.js');
  assert.match(src, /if \(c\.cmd === 'btw'\) return this\._turn\(c\.rest, \{ \.\.\.opts, persist: false, aside: true \}\);/); assert.match(src, /else if \(aside && risk !== 'read'\) result = 'ENGELLENDI/); assert.match(src, /tools: aside \? this\.readSpecs : this\.toolSpecs/);
  assert.match(src, /safety\.assertAllowed\('arac ' \+ name\);\s*\n\s*if \(guard\.killed\(\)\)[^\n]*\n[\s\S]*?jobs\.heavy\(name, args\)/, 'guvenlik denetimleri is seridinden ONCE');
  assert.match(src, /eventBus\.on\('guard:changed', \(\) => \{ try \{ if \(guard\.killed\(\)\) \{ const n = jobs\.killAll\(\);/);
  for (const s of ag.readSpecs) assert.equal(byName[s.name].risk, 'read', s.name);
  const crew = read('services/crew.js'); assert.equal(crew.split('await runT(t, c, channel,').length, 3); assert.doesNotMatch(crew.slice(crew.indexOf('class Crew')), /await t\.run\(/);
  const jobsSrc = read('services/core/jobs.js'); for (const bad of ['child_process', 'spawn(', 'requestApproval', 'standing-approvals', 'setInterval(']) assert.ok(!jobsSrc.includes(bad), bad + ': is seridi arac calistirmaz, onay vermez, zamanlamaz');
});

test('senaryo isleri (studio_create, longform_create) bilette render onayi gerektigini soyler; render isi soylemez', () => {
  const j = new J.Jobs({ now: () => 0, killed: () => false, durations: {} });
  const t = { id: 1, state: 'running' };
  assert.match(j.ticketText(t, 'studio_create'), /render icin kullanicinin onayi gerekir/);
  assert.match(j.ticketText(t, 'longform_create'), /"video hazir olunca" deme/);
  assert.doesNotMatch(j.ticketText(t, 'video_studio_render'), /onayi gerekir/);
});

test('jobs.parseCommand: egik cizgisiz "dur" hicbir seyi iptal etmez, sira yanitina gider; acik istek /dur sayilir (canli tur 4)', () => {
  const J = require('../services/core/jobs');
  for (const t of ['dur', 'Dur.', 'durdur', 'Mergen, dur', 'stop']) assert.deepEqual(J.parseCommand(t), { cmd: 'queue', rest: '', bare: true }, t);
  for (const t of ['işi durdur', "render'ı iptal et", 'hepsini durdur', 'renderi durdur.']) assert.deepEqual(J.parseCommand(t), { cmd: 'stop', rest: '' }, t);
  for (const t of ['durum nedir', 'dur bir dakika düşüneyim', 'müziği durdur', 'videoyu durdur', 'rehberi durdur', 'durak']) assert.equal(J.parseCommand(t), null, t);
  assert.deepEqual(J.parseCommand('/dur 3'), { cmd: 'stop', rest: '3' });
});

test('agir is oncesi kaynak yuku kontrolu (E): normal yuk uyarisiz; yuksek yukte bilette uyari var ama is calisir; ayar kapaliyken uyari yok; monitor cokunce fail-open', async () => {
  const HW = require('../services/hardware-monitor');

  // 1. Normal yuk: uyari yok
  HW.useSnapshot(() => ({ cpu: 30, ram: 45, gpu: null, ts: Date.now() }));
  const j1 = new J.Jobs({ now: () => 0, killed: () => false, durations: {} });
  const t1 = j1.submit({ tool: 'video_studio_render', args: {} }, () => 'render ok');
  assert.equal(t1.resourceWarning, null);
  assert.doesNotMatch(j1.ticketText(t1, 'video_studio_render'), /Sistem yükü yüksek/);
  assert.equal(await t1.promise, 'render ok');

  // 2. Yuksek yuk (CPU 90, RAM 95): bilette uyari var ama is engellenmez
  HW.useSnapshot(() => ({ cpu: 90, ram: 95, gpu: null, ts: Date.now() }));
  const j2 = new J.Jobs({ now: () => 0, killed: () => false, durations: {} });
  const t2 = j2.submit({ tool: 'video_studio_render', args: {} }, () => 'yuksek yukte calisti');
  assert.ok(t2.resourceWarning);
  assert.match(t2.resourceWarning, /Sistem yükü yüksek \(CPU %90, RAM %95\)/);
  assert.match(j2.ticketText(t2, 'video_studio_render'), /Sistem yükü yüksek \(CPU %90, RAM %95\)\. İşi yine de çalıştır \/ sonra çalıştır/);
  assert.equal(t2.state, 'running', 'is iptal edilmemeli veya geciktirilmemeli');
  assert.equal(await t2.promise, 'yuksek yukte calisti', 'is basariyla calisip tamamlanmali');

  // 3. Ayar kapaliyken (resourceGuard: false): yuksek yukte bile uyari eklenmez
  const j3 = new J.Jobs({ now: () => 0, killed: () => false, durations: {}, resourceGuard: false });
  const t3 = j3.submit({ tool: 'video_studio_render', args: {} }, () => 'ayar kapali');
  assert.equal(t3.resourceWarning, null);
  assert.doesNotMatch(j3.ticketText(t3, 'video_studio_render'), /Sistem yükü yüksek/);
  assert.equal(await t3.promise, 'ayar kapali');

  // 4. Monitor cokunce fail-open (hata firlatmadan uyarisiz devam eder)
  HW.useSnapshot(() => { throw new Error('Hardware sensor read error'); });
  const j4 = new J.Jobs({ now: () => 0, killed: () => false, durations: {} });
  const t4 = j4.submit({ tool: 'video_studio_render', args: {} }, () => 'fail open ok');
  assert.equal(t4.resourceWarning, null);
  assert.doesNotMatch(j4.ticketText(t4, 'video_studio_render'), /Sistem yükü yüksek/);
  assert.equal(await t4.promise, 'fail open ok');

  // Temizlik
  HW.useSnapshot(null);
});
