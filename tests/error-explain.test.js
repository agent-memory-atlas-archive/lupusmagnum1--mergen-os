// Hata penceresini aciklama (T4, kullanici karari 2026-10-31): hata algilama, bilinen kodlar, kelime kaliplari, normal pencerede ek yok,
// screen_read sonucuna kendiliginden ek, mesajda gizli deger redaksiyonu, tiklama yolu yok. Sahte yardimci surec; ekran okunmaz.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const E = require('../services/operator/error-explain');
const S = require('../services/operator/screen');

const dialog = (msg, title = 'Hata', buttons = ['Tamam']) => ({ title, process: 'explorer.exe', nodes: [
  { n: 1, role: 'Window', name: title }, { n: 2, role: 'Text', name: msg }, ...buttons.map((b, i) => ({ n: 3 + i, role: 'Button', name: b, actionable: true })) ] });

test('bilinen Windows kodu modelsiz Turkce aciklanir; dugmeler listelenir', () => {
  const h = E.analyze(dialog('İşlem tamamlanamadı. Hata kodu: 0x80070005'));
  assert.ok(h); assert.deepEqual(h.codes, ['0x80070005']);
  assert.match(h.known[0].meaning, /Erişim reddedildi/); assert.deepEqual(h.buttons, ['Tamam']);
  assert.match(h.note, /BASMA/);
});

test('kelime kaliplari: eksik DLL, yanit vermiyor, kaydet sorusu', () => {
  assert.equal(E.analyze(dialog('MSVCP140.dll bulunamadığından kod yürütmesi devam edemiyor.', 'Sistem Hatası')).known[0].code, 'dll_missing');
  assert.equal(E.analyze(dialog('Program yanıt vermiyor', 'Word', ['Programı kapat', 'Bekle'])).known[0].code, 'not_responding');
  const s = E.analyze(dialog('Değişiklikleri kaydetmek istiyor musunuz? Bir hata olustu', 'Not Defteri', ['Kaydet', 'Kaydetme', 'İptal']));
  assert.ok(s.known.some(k => k.code === 'unsaved' && /Mergen basmaz/.test(k.step)));
});

test('normal pencere hata sayilmaz; buyuk agacta tek "error" sozcugu yetmez', () => {
  assert.equal(E.analyze(dialog('Hoş geldiniz', 'Paint', ['Metin', 'Fırça'])), null);
  const big = { title: 'Rapor - Word', process: 'winword.exe', nodes: Array.from({ length: 80 }, (_, i) => ({ n: i, role: i % 5 ? 'Text' : 'Button', name: i === 7 ? 'error handling bolumu' : 'satir ' + i })) };
  assert.equal(E.analyze(big), null);
});

test('screen_read: hata penceresinde errorHelp eki, mesajdaki gizli deger redakte; normal pencerede ek yok', async () => {
  const key = 'sk-' + 'q'.repeat(40);
  const tree = { ok: true, hwnd: 1, title: 'Hata', process: 'app.exe', rect: [0, 0, 400, 200], truncated: false,
    nodes: [{ n: 1, role: 'Window', name: 'Hata' }, { n: 2, role: 'Text', name: 'Anahtar ' + key + ' gecersiz: 0x80004005' }, { n: 3, role: 'Button', name: 'Tamam', actionable: true }] };
  const ex = (file, args, opts, cb) => { const req = JSON.parse(args[args.length - 1]);
    cb(null, JSON.stringify(req.action === 'windows' ? { ok: true, windows: [{ hwnd: 1, title: tree.title, process: 'app.exe', active: true, rect: [0, 0, 400, 200] }] } : tree)); };
  const r = await S.read({}, {}, { exec: ex, py: process.execPath, script: __filename });
  assert.ok(r.errorHelp); assert.ok(r.errorHelp.known.some(k => k.code === '0x80004005'));
  assert.ok(!r.errorHelp.message.includes(key)); assert.ok(!r.text.includes(key));
  tree.title = 'Paint'; tree.nodes = [{ n: 1, role: 'Window', name: 'Paint' }, { n: 2, role: 'Button', name: 'Metin' }];
  const r2 = await S.read({}, {}, { exec: ex, py: process.execPath, script: __filename });
  assert.equal(r2.errorHelp, undefined);
});

test('screen_look yerel-once: hata sorusu onaysiz (read), acik goruntu istegi ve siradan soru onayli (external)', () => {
  const t = require('../services/core/tools').tools.find(x => x.name === 'screen_look');
  const risk = a => t.risk({}, a);
  assert.equal(risk({ question: 'Ekrandaki hata penceresini oku' }), 'read');
  assert.equal(risk({ question: 'What does the warning say?' }), 'read');
  assert.equal(risk({ question: 'Bu hataya ekran görüntüsüyle bak' }), 'external');
  assert.equal(risk({ question: 'Ekranda ne var?' }), 'read', 'genel soru yerel okunur (2026-11-05)'); assert.equal(risk({ question: 'Ekrandaki resimde ne var?' }), 'external');
  assert.equal(risk(undefined), 'external');
});

test('readError: Mergen pencereleri atlanir, hata penceresi bulunur; yoksa null', async () => {
  const wins = [{ hwnd: 1, title: 'Mergen OS — Command Center', process: 'msedge.exe', active: true }, { hwnd: 2, title: 'Belge - Word', process: 'winword.exe' }, { hwnd: 3, title: 'Hata', process: 'app.exe' }];
  const trees = { 2: { title: 'Belge - Word', nodes: [{ n: 1, role: 'Window', name: 'Belge' }, { n: 2, role: 'Text', name: 'Merhaba dunya metni' }] },
    3: { title: 'Hata', nodes: [{ n: 1, role: 'Window', name: 'Hata' }, { n: 2, role: 'Text', name: 'Dosya kaydedilemedi. Hata kodu: 0x80070005' }, { n: 3, role: 'Button', name: 'Tamam' }] } };
  const seen = [];
  const ex = (file, args, opts, cb) => { const req = JSON.parse(args[args.length - 1]); if (req.action === 'tree') seen.push(req.hwnd);
    cb(null, JSON.stringify(req.action === 'windows' ? { ok: true, windows: wins } : { ok: true, hwnd: req.hwnd, process: 'x.exe', rect: [0, 0, 10, 10], ...trees[req.hwnd] })); };
  const d = { exec: ex, py: process.execPath, script: __filename };
  const r = await S.readError(d);
  assert.equal(r.window, 'Hata'); assert.equal(r.localFirst, true); assert.ok(!seen.includes(1), 'Mergen penceresi okunmadi');
  wins.pop(); assert.equal(await S.readError(d), null);
  // genel "ekranimda ne var" (gece denemesi 2026-11-05): yerel okuma, onaysiz; gorsel/acik goruntu istegi bulut yolunda kalir
  assert.equal(S.isGenericLook('Şu an ekranımda ne var?'), true); assert.equal(S.isGenericLook('ekrandaki grafikte ne görünüyor'), false);
  assert.equal(S.isGenericLook('ekranımda ne var, ekran görüntüsüyle bak'), false); assert.equal(S.isGenericLook('ekran ayarlarını aç'), false);
  const look = require('../services/core/tools').byName.screen_look;
  assert.equal(look.risk({}, { question: 'Şu an ekranımda ne var?' }), 'read'); assert.equal(look.risk({}, { question: 'grafikte ne görünüyor' }), 'external');
  const g = await S.readActive(d); assert.equal(g.localFirst, true); assert.equal(g.front.window, 'Belge - Word'); assert.ok(!g.windows.some(w => /Mergen/.test(w.title)));
});

test('modul yalniz okur: tiklama/yazma/alt surec yolu yok', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'services/operator/error-explain.js'), 'utf8');
  for (const bad of ['child_process', 'ui_click', 'require(', 'fetch(']) assert.ok(!src.includes(bad), bad);
});
