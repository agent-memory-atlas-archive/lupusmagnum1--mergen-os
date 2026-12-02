// Program ogretici (tutor/1, kullanici karari 2026-10-31): ogeyi son ekran agacindan bulur, kutusunu dogrular, Nixy'ye
// "tutor:point" olayini gonderir; tiklamaz, yazmaz. Nixy kapaliysa tarif etmeyi soyler. Sahte olay kanali; ekran okunmaz.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const T = require('../services/operator/screen-tutor');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const SNAP = { title: 'Adsiz - Paint', process: 'mspaint.exe', rect: [0, 0, 1200, 800], at: Date.now(), nodes: [
  { n: 1, role: 'Window', name: 'Adsiz - Paint', rect: [0, 0, 1200, 800] },
  { n: 2, role: 'Button', name: 'Metin', rect: [300, 60, 40, 40], actionable: true },
  { n: 3, role: 'Button', name: 'Gizli', rect: [0, 0, 0, 0], actionable: true },
  { n: 4, role: 'Button', name: 'Disarida', rect: [3000, 60, 40, 40], actionable: true },
] };
const bus = () => { const ev = []; return { ev, emit: (n, d) => ev.push([n, d]) }; };

test('oge bulunur, olay gonderilir, tiklanmaz; etiket kisaltilir ve gizli deger temizlenir', async () => {
  const b = bus();
  const r = await T.point({ target: 'Metin', say: 'Yazı eklemek için buraya basın', seconds: 999 }, {}, { bus: b, snapshot: () => SNAP, companionRunning: () => true });
  assert.equal(r.clicked, false); assert.equal(r.shownOnScreen, true); assert.equal(r.seconds, T.LIMITS.secondsMax);
  assert.equal(b.ev.length, 1); assert.equal(b.ev[0][0], 'tutor:point');
  assert.deepEqual(b.ev[0][1].rect, [300, 60, 40, 40]); assert.equal(b.ev[0][1].label, 'Yazı eklemek için buraya basın');
  const r2 = await T.point({ target: '2', say: 'x'.repeat(500) }, {}, { bus: b, snapshot: () => SNAP, companionRunning: () => true });
  assert.ok(b.ev[1][1].label.length <= T.LIMITS.sayMax); assert.equal(r2.seconds, T.LIMITS.secondsDefault);
  await T.point({ target: 'Metin', say: 'anahtar sk-ant-api03-' + 'a'.repeat(40) }, {}, { bus: b, snapshot: () => SNAP, companionRunning: () => true });
  assert.ok(!b.ev[2][1].label.includes('aaaaaaaaaa'), 'gizli deger etikette kalmaz');
});

test('gorunmeyen, pencere disindaki ve bulunmayan oge gosterilmez; Nixy kapaliysa tarif notu', async () => {
  const d = { bus: bus(), snapshot: () => SNAP, companionRunning: () => false };
  await assert.rejects(T.point({ target: 'Gizli' }, {}, d), /TUTOR_NO_BOX|gorunmuyor/);
  await assert.rejects(T.point({ target: 'Disarida' }, {}, d), /gorunen alaninda/);
  await assert.rejects(T.point({ target: 'Yok boyle' }, {}, d), /bulunamadi/);
  const r = await T.point({ target: 'Metin' }, {}, d); assert.equal(r.shownOnScreen, false); assert.match(r.note, /tarif/);
});

test('eski ya da baska pencerenin agaci yeniden okunur; ekran yoksa hata', async () => {
  let reads = 0; let snap = { ...SNAP, at: Date.now() - 10 * 60 * 1000 };
  await T.point({ target: 'Metin' }, {}, { bus: bus(), snapshot: () => snap, read: async () => { reads++; snap = { ...SNAP, at: Date.now() }; }, companionRunning: () => true });
  assert.equal(reads, 1);
  await T.point({ target: 'Metin', window: 'Not Defteri' }, {}, { bus: bus(), snapshot: () => snap, read: async () => { reads++; }, companionRunning: () => true });
  assert.equal(reads, 2, 'istenen pencere son agacta degilse yeniden okunur');
  await assert.rejects(T.point({ target: 'Metin' }, {}, { bus: bus(), snapshot: () => null, read: async () => {} }), /Ekran okunamadi/);
});

test('screen_read point secenegi: okur, sonra gosterir; gosterme hatasi okumayi bozmaz', async () => {
  const S = require('../services/operator/screen');
  const tool = S.TOOLS.find(t => t.name === 'screen_read'); assert.equal(tool.risk, 'read'); assert.ok(tool.parameters.properties.point && tool.parameters.properties.say);
  const NODES = [{ n: 1, role: 'Window', name: 'Paint', rect: [0, 0, 1000, 800] }, { n: 2, role: 'Button', name: 'Metin', rect: [300, 60, 40, 40], actionable: true }];
  const exec = (file, args, opts, cb) => { const q = JSON.parse(args[args.length - 1]); cb(null, JSON.stringify(q.action === 'windows' ? { ok: true, windows: [{ hwnd: 9, title: 'Paint', process: 'mspaint.exe', active: true, rect: [0, 0, 1000, 800] }] } : { ok: true, hwnd: 9, title: 'Paint', process: 'mspaint.exe', rect: [0, 0, 1000, 800], nodes: NODES })); };
  const b = bus(); const deps = { exec, py: process.execPath, script: __filename, tutor: { bus: b, companionRunning: () => true } };
  const r = await S.readAndPoint({ point: 'Metin', say: 'Buraya basın' }, {}, deps);
  assert.match(r.text, /Metin/); assert.equal(r.tutor.pointed, "[2] Button 'Metin'"); assert.equal(b.ev[0][0], 'tutor:point');
  const r2 = await S.readAndPoint({ point: 'Yok' }, {}, deps); assert.match(r2.text, /Metin/); assert.match(r2.tutor.error, /bulunamadi/);
  assert.ok(!('tutor' in await S.readAndPoint({}, {}, deps)), 'point yoksa yalniz okuma');
});

test('olay akisi ve Nixy baglantisi; ayri arac yok; tiklama yolu yok', () => {
  assert.ok(!src('services/core/tools.js').includes('screen-tutor'), 'ayri arac kaydi yok (operator 40 sinirinda)');
  assert.match(src('services/hud-server.js'), /'tutor:point', 'tutor:clear'/);
  const py = src('sidecars/companion.py'); assert.match(py, /ev == "tutor:point"/); assert.match(py, /0x20 \| 0x80000/, 'katman tiklamalari gecirir');
  const code = src('services/operator/screen-tutor.js'); for (const bad of ["require('./ui-act').act", 'ui_click', 'mouse_event', 'SendInput']) assert.ok(!code.includes(bad), bad);
  const b = bus(); assert.deepEqual(T.clear({}, { bus: b }), { cleared: true }); assert.equal(b.ev[0][0], 'tutor:clear');
});

test('ogretici istekleri zor gorev modeline gider (kullanici karari 2026-10-31); siradan istekler gitmez', () => {
  const P = require('../services/core/model-policy');
  for (const t of ["Paint'te yazı eklemek için hangi düğmeye basacağımı ekranda çerçeveyle göster", 'Excel kullanmayı öğret', 'show me where the save button is', 'Ekranda açılan hata penceresi ne diyor, ne yapmalıyım?', 'bu hata ne demek', 'what does this error mean']) { assert.equal(P.isComplexTask(t), true, t); assert.equal(P.classifyComplexity(t).level, 'high', t); }
  for (const t of ['hava nasıl', 'dosyamı göster', 'bunu ekle', 'hata raporu gönder']) assert.equal(P.classifyComplexity(t).level === 'high', false, t);
});
