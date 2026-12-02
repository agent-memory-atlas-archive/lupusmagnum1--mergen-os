'use strict';
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const U = require('../services/operator/units');
const D = require('../services/operator/dictate');
const stt = require('../services/voice/stt-corrections');

test('birim cevirme: uzunluk, sicaklik, sure, agirlik modelsiz cevrilir; birim cumlesi olmayan null', () => {
  const q = s => { const i = U.intent(s); return i ? U.quick(i) : null; };
  assert.match(q('5 km kaç mil'), /^5 km ≈ 3,1069 mil\.$/);
  assert.match(q('100 fahrenheit kaç celsius'), /37,7778 celsius/);
  assert.match(q('2 saat kaç dakika'), /120 dakika/);
  assert.match(q('10 kg kaç pound'), /22,0462 pound/);
  assert.equal(U.intent('merhaba nasılsın'), null);
});

test('dikte: clean bos metinde bos, doluda konusma duzeltme sozlugunu uygular', () => {
  assert.equal(D.clean(''), '');
  assert.equal(D.clean(null), '');
  assert.equal(D.clean('merhaba dünya'), stt.apply('merhaba dünya'));
});
