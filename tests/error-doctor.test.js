// Mergen OS - Hata doktoru (3. liste D, 2026-10-23): pencere basligindaki hata izi -> tek oneri balonu; ekran kendiliginden okunmaz.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ED = require('../services/operator/error-doctor');

test('algilama: hata, basarisiz, yanit vermiyor; dosya adi, gizli pencere ve Mergen kendisi sayilmaz', () => {
  assert.equal(ED.detect({ app: 'Code', title: 'Error: Cannot find module x - mergen-os' }).word, 'Error');
  assert.ok(ED.detect({ app: 'setup', title: 'Kurulum başarısız oldu' }));
  assert.ok(ED.detect({ app: 'WINWORD', title: 'rapor.docx - Word (Yanıt Vermiyor)' }).hung);
  assert.ok(ED.detect({ app: 'chrome', title: '500 Internal Server Error - Google Chrome' }));
  assert.equal(ED.detect({ app: 'Code', title: 'error-doctor.js - mergen-os - Visual Studio Code' }), null);
  assert.equal(ED.detect({ app: 'Code', title: 'errors.md - notlar' }), null);
  assert.equal(ED.detect({ app: 'Code', title: '[gizli]' }), null);
  assert.equal(ED.detect({ app: 'pythonw', title: 'hata' }), null);
  assert.equal(ED.detect({ app: 'Code', title: 'Hatay gezisi planı' }), null, 'hata sozcugu tam olmali');
});

test('hiz siniri: ayni pencere bir kez, en cok 30 dk da bir; metin kisayolu soyler, kendi basina okumaz', () => {
  const st = { last: 0, seen: [] }; const t0 = Date.parse('2026-10-23T10:00:00Z');
  const a = ED.check({ app: 'Code', title: 'Error: boom' }, { now: t0, state: st, gates: false });
  assert.match(a, /Ctrl\+Alt\+L/); assert.match(a, /yerelde/);
  assert.equal(ED.check({ app: 'Code', title: 'Error: boom' }, { now: t0 + 60 * 60e3, state: st, gates: false }), null, 'ayni pencere bir kez');
  assert.equal(ED.check({ app: 'Code', title: 'Error: other' }, { now: t0 + 5 * 60e3, state: st, gates: false }), null, '30 dk dolmadan ikinci yok');
  assert.ok(ED.check({ app: 'Code', title: 'Error: other' }, { now: t0 + 31 * 60e3, state: st, gates: false }));
  assert.equal(ED.check({ app: 'Code', title: 'temiz' }, { now: t0 + 90 * 60e3, state: st, gates: false }), null);
});

test('baglanti: ops ornegi yalniz normal/odak kipinde durtur; centigin pencere okuma sayisi degismez', () => {
  const ops = fs.readFileSync(path.join(__dirname, '..', 'services', 'ops.js'), 'utf8');
  assert.match(ops, /m === 'normal' \|\| m === 'focus' \? require\('\.\/operator\/error-doctor'\)\.check/);
  const py = fs.readFileSync(path.join(__dirname, '..', 'sidecars', 'companion.py'), 'utf8');
  assert.ok(!/error-doctor|error_doctor/.test(py), 'algilama sunucu tarafinda');
});
