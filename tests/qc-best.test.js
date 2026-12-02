// Shorts QC en iyi deneme (2026-11-04, kullanici karari): #338'de 9/10'luk ilk render iki duzeltme turunda 6'ya dustu ve
// son surum kabul edildi. En iyi deneme qc_best/ klasorunde saklanir; son deneme dusukse geri yuklenir. 8+ puanda yalniz teknik
// kritik sorun yeniden render ettirir.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const B = require('../services/video/qc-best');

test('en iyi deneme saklanir; son deneme dusukse dosyalar ve senaryo geri yuklenir', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qcb-')); const video = path.join(dir, 'final.mp4');
  fs.writeFileSync(video, 'v1'); fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify({ video, n: 1 }));
  const k1 = B.saveIfBest(video, null, { attempt: 1, score: 9, hook: 8, qc: { score: 9 }, storyboard: { title: 'ilk' } });
  assert.deepEqual(k1, { attempt: 1, score: 9 });
  fs.writeFileSync(video, 'v2'); fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify({ video, n: 2 }));
  const k2 = B.saveIfBest(video, k1, { attempt: 2, score: 6, hook: 8, qc: { score: 6 }, storyboard: { title: 'ikinci' } });
  assert.deepEqual(k2, k1, 'dusuk puan en iyiyi ezmez');
  fs.writeFileSync(video, 'v3');
  const r = B.restoreIfBetter(video, k2, 6);
  assert.equal(r.attempt, 1); assert.equal(r.storyboard.title, 'ilk'); assert.equal(r.result.n, 1);
  assert.equal(fs.readFileSync(video, 'utf8'), 'v1');
  assert.equal(B.restoreIfBetter(video, k2, 9), null, 'son deneme en az en iyi kadar iyiyse geri yukleme yok');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('studio.js: 8+ puanda yalniz teknik kritik sorun yeniden render ettirir; duzeltme dili korunur', () => {
  const src = fs.readFileSync(path.join(__dirname, '../services/studio.js'), 'utf8');
  assert.match(src, /const strong = qc\.score != null && qc\.score >= 8/);
  assert.match(src, /strong \? \(auto\.some\(a => a\.severity === 'critical'\) \? 'fix' : 'pass'\)/);
  assert.match(src, /qcBest\.restoreIfBetter\(r\.video, sb\._qc_best, qc\.score\)/);
  assert.match(src, /_qc_best: keep/);
  assert.doesNotMatch(src, /Keep it in ENGLISH, 30-50s/);
});

test('altyazi: etkin kelime kucultulmus satir boyutundan buyur; denetci hareketli altyaziyi yarim metin saymaz', () => {
  const py = fs.readFileSync(path.join(__dirname, '../studio/studio.py'), 'utf8');
  assert.match(py, /f_active = font\(int\(base_px \* render_scale\), "Black"\)/);
  assert.doesNotMatch(py, /f_active = font\(int\(84 \* render_scale\)/);
  assert.match(py, /cy - \(hh \+ pad_y\)/);
  const js = fs.readFileSync(path.join(__dirname, '../services/studio.js'), 'utf8');
  assert.match(js, /word-by-word animated caption: a frozen frame shows only the 2-4 words/);
});
