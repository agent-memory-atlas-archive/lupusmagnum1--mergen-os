// Lisans duzeni (kullanici karari 2026-11-04): AGPL-3.0-only + ticari lisans + katki sozlesmesi (CLA); telif sahibi Yasin Uçğun.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('LICENSE resmi AGPL-3.0 metni; package.json AGPL-3.0-only; NOTICE, CLA ve ticari lisans belgeleri tutarli', () => {
  const lic = read('LICENSE');
  assert.match(lic, /^\s*GNU AFFERO GENERAL PUBLIC LICENSE\s+Version 3, 19 November 2007/);
  assert.ok(lic.length > 34000, 'tam metin');
  assert.equal(JSON.parse(read('package.json')).license, 'AGPL-3.0-only');
  const notice = read('NOTICE');
  assert.match(notice, /Copyright \(C\) 2026 Yasin Uçğun/); assert.match(notice, /AGPL-3\.0-only/); assert.match(notice, /COMMERCIAL-LICENSE\.md/);
  assert.match(read('CLA.md'), /will not make the community\s+edition closed source/);
  for (const f of ['README.md', 'README.tr.md', 'CONTRIBUTING.md']) assert.match(read(f), /CLA\.md/, f);
});
