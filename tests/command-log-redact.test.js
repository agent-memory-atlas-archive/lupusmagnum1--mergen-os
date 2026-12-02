'use strict';
// Komut gunlugu (canli deneme 2026-11-09): "[KOMUT] ..." satiri kullanicinin yazdigi anahtari logs/mergen.log'a acik yaziyordu.
// Bulut kalkani istegi durdursa da gunluk satiri ondan once yaziliyor. Satir artik secret-scanner.redact'tan gecer.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

test('komut gunlugu: [KOMUT] satiri redact edilir; anahtar gunluge acik yazilmaz', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'services', 'hud-server.js'), 'utf8');
  const line = src.split('\n').find(l => l.includes('[KOMUT]'));
  assert.ok(line, 'KOMUT satiri var'); assert.match(line, /secret-scanner'\)\.redact\(t\)/);
  const fake = ['sk', 'proj', 'Ab' + 'Cd'.repeat(24)].join('-');   // sahte; tarayici kaynakta bulmasin diye parcali
  const out = require('../services/core/secret-scanner').redact('Bu anahtari not al: ' + fake);
  assert.doesNotMatch(out, /AbCdCd/); assert.match(out, /REDACTED/);
});
