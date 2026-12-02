// Kare denetimi 2026-11-09 (video 425): "1000s of micro-commits" sayaci ara karede "784s" gosteriyordu.
// Sayiya yapisik cogul/onluk eki ("1000s", "1990s", "90's") sayilmaz; metin oldugu gibi gosterilir. Python kaynagi ve deseni denetlenir.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('stat sayaci: yapisik "s" eki sayilmaz, birimler (M, x, %) sayilir', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'studio', 'studio.py'), 'utf8');
  assert.match(src, /if m and re\.match\(r"\^\['\u2019\]\?s\(\?!\[A-Za-z\]\)", m\.group\(3\)\):\n\s+m = None/);
  const num = /^([^0-9]*?)(-?(?:[0-9][0-9,]*(?:\.[0-9]+)?|\.[0-9]+))(.*)$/;
  const plural = s => { const m = num.exec(s); return !!(m && /^['\u2019]?s(?![A-Za-z])/.test(m[3])); };
  for (const s of ['1000s of', '1990s', "90's"]) assert.equal(plural(s), true, s);
  for (const s of ['30 sec', '$1.5M', '10x', '500 sales', '45%']) assert.equal(plural(s), false, s);
});
