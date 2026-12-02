// Dikte temizleme (2026-10-19): yerel, kural tabanli; belirsizde metne dokunulmaz.
const test = require('node:test');
const assert = require('node:assert/strict');
const { clean } = require('../services/voice/dictation-clean');

test('dolgu, yinelenen sozcuk ve ayni turden deger duzeltmesi', () => {
  assert.equal(clean('ııı yarın saat dokuz yok on da buluşalım'), 'Yarın saat on da buluşalım.');
  assert.equal(clean('uh so meet at nine... no ten'), 'So meet at ten.');
  assert.equal(clean('cuma hayır cumartesi gelirim'), 'Cumartesi gelirim.');
  assert.equal(clean('saat 9 pardon 10 da'), 'Saat 10 da.');
  assert.equal(clean('ben ben eve gidiyorum'), 'Ben eve gidiyorum.');
});

test('belirsizde anlam degistirilmez', () => {
  assert.equal(clean('bu yok o daha iyi'), 'Bu yok o daha iyi.');
  assert.equal(clean('telefon yok on dakika sonra'), 'Telefon yok on dakika sonra.');
  assert.equal(clean('dokuz yok cuma'), 'Dokuz yok cuma.', 'farkli tur degerler');
  assert.equal(clean('Tamam!'), 'Tamam!'); assert.equal(clean('   '), '');
});
