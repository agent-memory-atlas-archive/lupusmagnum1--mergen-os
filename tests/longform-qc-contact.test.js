'use strict';
// Uzun video QC: kontak sayfasi kareleri dogru sahnenin anlatimiyla eslesir (#345 yanlis alarmi).
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { contactNarration } = require('../services/studio');

// 3 bolum x 7 sahne: kural bolumun ilk sahnesi + bolum icinde si%3==1, en cok 16 kare
const timeline = []; let n = 0;
for (let ch = 1; ch <= 3; ch++) for (let si = 0; si < 7; si++) timeline.push({ scene: ++n, chapter: ch, say: 'sahne ' + n });

test('kontak sayfasi anlatimi: sahne listesi varsa birebir kullanilir', () => {
  const r = contactNarration({ timeline, contact_scenes: [1, 2, 8, 9] });
  assert.deepEqual(r.map(x => [x.frame, x.scene, x.say]), [[1, 1, 'sahne 1'], [2, 2, 'sahne 2'], [3, 8, 'sahne 8'], [4, 9, 'sahne 9']]);
});

test('kontak sayfasi anlatimi: eski sonuclarda secim kurali zaman cizelgesinden yeniden kurulur (ilk 16 sahne degil)', () => {
  const r = contactNarration({ timeline });
  assert.deepEqual(r.map(x => x.scene), [1, 2, 5, 8, 9, 12, 15, 16, 19]);
  assert.notDeepEqual(r.map(x => x.scene), timeline.slice(0, r.length).map(t => t.scene));
  assert.deepEqual(contactNarration({}), []);
});

test('python tarafi kare sahne numaralarini sonuca yazar; QC istemi kare numarasiyla anlatimi verir', () => {
  const py = fs.readFileSync(path.join(__dirname, '..', 'studio', 'longform.py'), 'utf8');
  assert.match(py, /mids\.append\(\(seg, dur \/ 2, k \+ 1\)\)/);
  assert.match(py, /"contact_scenes": contact_scenes/);
  const js = fs.readFileSync(path.join(__dirname, '..', 'services', 'studio.js'), 'utf8');
  assert.match(js, /contactNarration\(r\)\.map\(x => \(\{ frame: x\.frame, say: x\.say \}\)\)/);
  assert.doesNotMatch(js, /\(r\.timeline \|\| \[\]\)\.slice\(0, 16\)\.map\(t => t\.say\)/);
});
