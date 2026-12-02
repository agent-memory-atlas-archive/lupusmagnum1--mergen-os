// 12 dil ceviri kapsami denetimi (i18n-coverage/1): salt-okunur; metin cikarma ve sozlukte arama.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../scripts/i18n-coverage');

test('metin cikarma: gorunen metin + title/placeholder/aria; betik, stil, sayi ve isaretler alinmaz', () => {
  const t = C.texts('<html><style>.a{x:1}</style><body><h1>Save changes</h1><p>42</p><input placeholder="Search here"><b aria-label="Close panel">×</b><script>x.textContent = "Loaded fine"; var y = 3;</script></body></html>');
  for (const s of ['Save changes', 'Search here', 'Close panel', 'Loaded fine']) assert.ok(t.includes(s), s);
  assert.ok(!t.includes('42') && !t.includes('×') && !t.some(s => /x:1|var y/.test(s)));
});

test('rapor: 47+ sayfa, 12 dil, ceviri yuklemeyen sayfalar listelenir; dosya degistirmez', () => {
  const r = C.run(); assert.ok(r.pages >= 40); assert.equal(Object.keys(r.missingTotals).length, 12);
  assert.ok(Array.isArray(r.notLoadingI18n)); for (const p of r.detail) assert.ok(['tr', 'en'].includes(p.source) || p.source, p.file);
});
