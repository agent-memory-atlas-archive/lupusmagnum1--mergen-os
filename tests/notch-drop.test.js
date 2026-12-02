// Centige dosya birakma (2026-11-01, Coucou ornegi): pencere sureci yalniz yolu iletir (en cok 3); companion.py dosyayi yalniz yerel
// Mergen'e (/api/attach) yukler ve giris kutusuna [ek:...] imini yazar; soru kendiliginden gonderilmez.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('centik: birakilan dosya eke yuklenir, imi giris kutusuna yazilir, gonderilmez', () => {
  const web = src('sidecars/notch_web.py');
  assert.match(web, /events\.drop \+= DOMEventHandler\(on_drop, True, True\)/);
  assert.match(web, /pywebviewFullPath[^\n]*\]\[:3\]/);
  const c = src('sidecars/companion.py');
  assert.match(c, /elif a == "drop" and isinstance\(m\.get\("paths"\), list\): drop_files\(m\["paths"\]\)/);
  const fn = c.slice(c.indexOf('def drop_files('), c.indexOf('def find_prompt('));
  assert.match(fn, /http\("\/api\/attach", data/); assert.match(fn, /"\[ek:%s %s\]"/); assert.match(fn, /getsize\(p\) > 50 \* 1024 \* 1024/);
  assert.match(fn, /web_send\(\{"op": "input", "text": text, "focus": True\}\)/);
  assert.doesNotMatch(fn, /ask\(/, 'birakma tek basina Mergen\'e soru gondermez');
});
