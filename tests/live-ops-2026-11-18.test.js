// Canli deneme 2026-11-18 (PC operatoru): (1) "Hesap makinesinde 2 uzeri 10 hesapla" Hex'e gitmeyip ucuz modelde media_control'e (ses!) dustu;
// (2) "Not Defteri'ne uc satir yaz: ... Sonra hepsini sec" cumlenin tamamini metin diye yaziyordu.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const Agent = require('../services/core/agent');
const Q = require('../services/operator/app-type-quick');

test('gundelik masaustu uygulamasi + eylem fiili Hex (operator)e gider; kurma Core kalir', () => {
  for (const t of ['Hesap makinesinde 2 üzeri 10 hesapla', "Paint'te sol üstten sağ alta çapraz bir çizgi çiz", "Not Defteri'ndeki yazıyı kaydet", "Dosya Gezgini'ni aç"])
    assert.equal(Agent.inferDelegationRole(t), 'operator', t);
  assert.notEqual(Agent.inferDelegationRole('not defteri kur'), 'operator');
  assert.notEqual(Agent.inferDelegationRole('merhaba'), 'operator');
});

test('app-type-quick: ikinci komut ya da satir sayisi isteyen cumle modele kalir', () => {
  assert.equal(Q.intent("Not Defteri'ne üç satır yaz: elma, armut, muz. Sonra hepsini seç"), null);
  assert.equal(Q.intent("Not Defteri'ne şunu yaz: merhaba. Ardından kaydet"), null);
  assert.equal(Q.intent('Not Defteri\'ne yaz: "ilk. sonra ikinci"').text, 'ilk. sonra ikinci');   // tirnak icindeki metin dokunulmaz
  assert.equal(Q.intent("Not Defteri'ne şunu yaz: Mergen deneme").text, 'Mergen deneme');
});

test('ekran okuma ozeti: ham erisilebilirlik agaci temizlenir', () => {
  const { tidyScreenText } = require('../services/operator/intent-router');
  const raw = "Pencere: Hesap Makinesi (ApplicationFrameHost.exe) [1] Window 'Hesap Makinesi' [2] Window 'PopupHost' [3] Window 'Açılan' [4] Text 'I' [5] Text 'Ekran değeri 1.000' [6] Button 'Eşittir' [7] MenuBar 'Sistem'";
  const t = tidyScreenText(raw);
  assert.ok(!/PopupHost|Açılan|\[\d+\]|MenuBar/.test(t), t);
  assert.match(t, /Ekran değeri 1\.000/); assert.match(t, /Eşittir/);
  assert.equal(tidyScreenText('düz metin [3] devam'), 'düz metin devam');
});

test('bilinen kullanici klasoru (Indirilenler vb.) Dosya Gezgini ile onaysiz acilir; bilinmeyen ad null', () => {
  const D = require('../services/operator/daily-tools');
  const calls = [];
  const r = D.folderOpen('İndirilenler klasörü', { exec: (c, a) => calls.push([c, a]), exists: () => true });
  assert.equal(r.opened, 'Downloads'); assert.equal(calls[0][0], 'explorer.exe'); assert.equal(calls[0][1].length, 1);
  assert.equal(D.folderOpen('Spotify', { exec: () => assert.fail('acilmamali'), exists: () => true }), null);
});

test('hava hizli yolu: sehir cumlenin sonunda da yakalanir; kayitli sehre dusmez', () => {
  const W = require('../services/operator/weather-quick');
  const ctx = { deps: { db: { prepare: () => ({ get: () => ({ v: JSON.stringify('Denizli') }) }) } } };
  assert.equal(W.intent('bugün hava nasıl İstanbul', ctx).place, 'İstanbul');
  assert.equal(W.intent('hava durumu Ankara', ctx).place, 'Ankara');
  assert.equal(W.intent('hava nasıl', ctx).place, 'Denizli');         // sehir yok -> kayitli sehir
  assert.equal(W.intent('bugün hava nasıl', ctx).place, 'Denizli');
});

test('"Indirilenler klasorunu ac" modelsiz hizli yola duser (app_open -> folderOpen)', () => {
  const SQ = require('../services/operator/system-quick');
  for (const t of ['İndirilenler klasörünü aç', 'indirilenler klasörünü aç', 'Downloads folder open'.replace(/^(.*) open$/, 'open $1')]) {
    const it = SQ.appOpenIntent(t);
    assert.ok(it, t);
  }
  const D = require('../services/operator/daily-tools');
  const it = SQ.appOpenIntent('İndirilenler klasörünü aç');
  const r = D.folderOpen(it.app, { exec: () => {}, exists: () => true });
  assert.equal(r && r.opened, 'Downloads');
});
