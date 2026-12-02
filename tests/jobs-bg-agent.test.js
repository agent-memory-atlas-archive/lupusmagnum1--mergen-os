// Arka plan gorevi gorunurlugu: is seridi isi hangi uzmanin yaptigini ve ilerlemesini bildirir; HUD Ekip karti mor durumu cizer.
// Gercek arac, ag veya model yok: isler elle cozulen sahte fonksiyonlardir.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const J = require('../services/core/jobs.js');
const Crew = require('../services/crew.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const tick = () => new Promise(r => setImmediate(r));
const later = () => new Promise(r => setTimeout(r, 15));   // EventBus.emit dinleyicileri setTimeout ile cagirir

test('crew.roleOfTool: arac uzmana eslenir, bilinmeyen arac null', () => {
  assert.equal(Crew.roleOfTool('video_studio_render') === null, false, 'render araci bir uzmana ait olmali');
  assert.equal(Crew.roleOfTool('studio_create'), 'studio');
  assert.equal(Crew.roleOfTool('yok_boyle_arac'), null);
  assert.equal(Crew.roleOfTool(''), null);
});

test('jobs.view: uzman (role) ve ilerleme bildirimi', async () => {
  let release; const gate = new Promise(r => { release = r; });
  let report;
  const j = new J.Jobs({ now: () => 0, killed: () => false, durations: {}, roleOf: t => (t === 'video_studio_render' ? 'studio' : null) });
  const t = j.submit({ tool: 'video_studio_render', args: {}, channel: 'hud' }, async ctx => { report = ctx.progress; await gate; return 'ok'; });
  await tick();
  let v = j.status().running[0];
  assert.equal(v.role, 'studio'); assert.equal(v.progress, null);
  report(3, 7, 'sahne 3/7');
  v = j.status().running[0];
  assert.deepEqual(v.progress, { done: 3, total: 7, text: 'sahne 3/7' });
  assert.equal(j.progress(9999, 1, 2, 'x'), false, 'olmayan is');
  release(); await t.promise;
});

test('hud-jobs: gercek ilerleme tahminden once gelir', () => {
  const H = require('../apps/hud/assets/hud-jobs.js');
  assert.equal(H.pctOf({ progress: { done: 3, total: 6 }, etaSec: 100, elapsedSec: 10 }), 50);
  assert.equal(H.pctOf({ etaSec: 100, elapsedSec: 10 }), 10);
  assert.equal(H.pctOf({ etaSec: 100, elapsedSec: 500 }), 96);
  assert.equal(H.pctOf({ elapsedSec: 5 }), null);
});

test('HUD: mor arka plan durumu belirtece bagli, kartta ilerleme seridi var', () => {
  const js = read('apps/hud/assets/hud-vnext.js'), css = read('apps/hud/assets/hud-vnext.css');
  assert.match(js, /mergen:jobs/); assert.match(js, /teamBgSet/); assert.match(js, /' bgtask'/);
  // 2026-11-15 canli hata: ".bg" HUD'da zaten var olan genel bir arka plan katmani sinifi; uzman kutusu 208 px'e sisip diger kutularin ustune bindi.
  assert.doesNotMatch(js.slice(js.indexOf('function renderTeam')), /(?:class="|' )bg(?:"|')/, 'ekip karti benzersiz sinif adi kullanir (bgtask), genel .bg ile cakismaz');
  assert.doesNotMatch(read('apps/hud/assets/hud-vnext.css').slice(read('apps/hud/assets/hud-vnext.css').indexOf('Arka plan gorevi (is seridi)')), /\.hx2-chips i\.bg[^t]|\.hx-tm\.bg[^t]/);
  // Kutuya ek eleman konmaz (izgarayi bozuyordu) ve yuzde HTML'e yazilmaz: her yoklamada karti bastan cizmek animasyonu sifirlar (strobe)
  assert.doesNotMatch(js, /<ins class="bgi">/); assert.match(js, /function paintBgPct\(\)/);
  assert.doesNotMatch(read('apps/hud/assets/hud-vnext.css').slice(read('apps/hud/assets/hud-vnext.css').indexOf('@keyframes hx-bg-pulse')).split('\n')[0].split('/*')[0], /opacity/, 'titresim: opacity animasyonu yok');
  assert.match(css, /--hx-bgtask:168,110,255/); assert.match(css, /html\[data-theme="light"\]\{--hx-bgtask/);
  assert.match(css, /hx-bg-pulse/); assert.match(css, /prefers-reduced-motion/);
  assert.doesNotMatch(css.split('Arka plan gorevi (is seridi)')[1] || '', /rgba?\(\s*\d/, 'mor bolumde sabit renk yok; yalniz belirtec');
});

test('render ilerlemesi: studio:progress olayi is seridine gercek ilerleme olarak yansir, dinleyici is bitince kalkar', async () => {
  const EventBus = require('../services/event-bus.js'); const bus = new (EventBus.EventBus || EventBus)();
  const j = new J.Jobs({ now: () => 0, killed: () => false, durations: {} });
  let release; const gate = new Promise(r => { release = r; });
  const t = j.submit({ tool: 'video_studio_render', args: {}, channel: 'hud' }, async ctx => { const stop = J.feed('video_studio_render', bus, ctx.progress); try { await gate; } finally { stop(); } return 'ok'; });
  await tick();
  bus.emit('studio:progress', { id: 1, scene: 3, total: 10, phase: 'scenes', pct: 24 });
  await later();
  assert.deepEqual(j.status().running[0].progress, { done: 24, total: 100, text: 'sahne 3/10' });
  bus.emit('studio:progress', { id: 1, phase: 'montaj', pct: 85, total: 10, scene: 10 });
  await later();
  assert.equal(j.status().running[0].progress.text, 'montaj');
  release(); await t.promise;
  bus.emit('studio:progress', { id: 1, phase: 'scenes', pct: 99, scene: 9, total: 10 });
  await later();
  assert.equal(j.status().running.length, 0);
  assert.equal(J.feed('image_generate', bus, () => {})(), undefined, 'olculemeyen is: bos dinleyici');
  assert.match(read('services/core/agent.js'), /jobs\.feed\(name, this\.eventBus/);
});

test('"is bitti" karti: render sonucu mutlak video yolunu goreli cikti yoluna cevirir (tiklayinca videoya gider)', async () => {
  const path = require('path');
  const abs = path.join(__dirname, '..', 'data', 'videos', '144', 'final.mp4');
  assert.equal(J.relOutput(abs), 'videos/144/final.mp4');
  assert.equal(J.relOutput('images/a.png'), 'images/a.png');
  assert.equal(J.relOutput(path.join(path.parse(abs).root, 'baska', 'x.mp4')).includes('baska'), true, 'veri/calisma alani disi yol aynen kalir (galeri zaten reddeder)');
  const seen = []; const j = new J.Jobs({ now: () => 0, killed: () => false, durations: {}, outputs: { resolve: r => ({ rel: r }) } });
  j.deliver = rec => seen.push(rec);
  const t = j.submit({ tool: 'video_studio_render', args: {}, channel: 'hud' }, async () => ({ state: 'rendered', video: abs, duration: 12 }));
  await t.promise; await tick();
  assert.equal(seen[0].output, 'videos/144/final.mp4');
});

test('HUD: is seridi disinda baslayan render da (GET /api/studio) Ekip kartinda mor gorev olur', () => {
  const js = read('apps/hud/assets/hud-vnext.js');
  assert.match(js, /function bgMap\(\)/); assert.match(js, /teamStudioPoll/); assert.match(js, /getJSON\('\/api\/studio'\)\.then\(function \(s\) \{\s*var sig/);
  assert.match(js, /role: 'studio'/); assert.doesNotMatch(js, /team\.bg\[m\.role\]/, 'kart yalniz bgMap() uzerinden okur');
});

test('render is seridi disinda bitince de "is bitti" karti: content:ready olayi goreli cikti yolunu tasir, HUD karti acar', () => {
  const st = read('services/studio.js'), ix = read('apps/hud/index.html');
  assert.match(st, /emit\('content:ready', \{ id, topic: title, video: r\.video, qc: qc\.score, output \}\)/);
  assert.match(ix, /ev==='content:ready'\)\{ burst\('VIDEO READY'[^}]*MergenJobs\.result\(\{status:'ok', title:'Job finished'[^}]*output:data\.output/);
  const path = require('path');
  assert.equal(J.relOutput(path.join(__dirname, '..', 'data', 'videos', '464', 'final.mp4')), 'videos/464/final.mp4');
});

test('HUD: ayni cikti icin ikinci "is bitti" karti acilmaz (is seridi + content:ready)', () => {
  const js = read('apps/hud/assets/hud-jobs.js');
  assert.match(js, /getAttribute\('data-out'\) === m\.output\) return res\.children\[i\]/);
  assert.match(js, /if \(m\.output\) c\.setAttribute\('data-out', m\.output\)/);
});
