// Test yalitimi koruyucusu (2026-10-17): veritabanina, ajana, is seridine ya da Studio'ya dokunan her test dosyasi once
// tests/helpers/env.js'i yuklemeli; yoksa testler canli data/mergen.db'ye yazar (jobs-cancel.test.js canli denetim kaydina sahte iptal yaziyordu).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

test('veriye dokunan her test dosyasi helpers/env ile gecici veri klasoru kullanir', () => {
  const dir = __dirname; const TOUCH = /services\/(core\/(db|agent|jobs|tools)|studio|video-edit|longform|content-engine|operator\/)/;
  const bad = fs.readdirSync(dir).filter(f => f.endsWith('.test.js')).filter(f => { const s = fs.readFileSync(path.join(dir, f), 'utf8'); return TOUCH.test(s) && !s.includes("helpers/env"); });
  assert.deepEqual(bad, [], 'helpers/env yuklemeyen dosyalar: ' + bad.join(', '));
});
