// Anahtarsiz ucretsiz stok kaynaklari (Wikimedia Commons, Openverse, NASA): lisans suzgeci, atif zinciri, kapatma ayari, gercek kisi -> fotograf.
// Python tarafi ag ister; burada kaynak metni denetlenir (gercek arama yapilmaz).
require('./helpers/env');
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..'); const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('ucretsiz stok: yalniz kamu mali / CC0 / CC BY; SA, NC, ND ve non-free alinmaz', () => {
  const py = read('studio/longform.py');
  assert.match(py, /def free_license\(name\):/);
  assert.match(py, /non-\?free\|fair use\|copyright/, 'kisitli lisanslar reddedilir');
  assert.match(py, /"license": "cc0,pdm,by"/, 'Openverse yalniz serbest lisanslari ister');
  assert.match(py, /if val\("NonFree"\) or not free_license\(lic\)/, 'Commons non-free ve lisans denetimi');
  assert.match(py, /"risk": "review" if val\("Restrictions"\)/, 'kisilik/marka kisitli dosya incelemeye duser');
});

test('ucretsiz stok: kapatma ayari, kisa zaman asimi, render ortamina aktarim', () => {
  const py = read('studio/longform.py');
  assert.match(py, /MERGEN_FREE_STOCK", "1"\) != "0"/);
  for (const fn of ['commons_land', 'openverse_land', 'nasa_land']) assert.match(py, new RegExp(`def ${fn}\\([^)]*\\):\\n    if not free_stock_on\\(\\): return \\[\\]`), fn + ' kapatilabilir');
  assert.match(read('services/studio.js'), /'SDCPP_BACKEND', 'MERGEN_FREE_STOCK'\]/);
  assert.doesNotMatch(py, /~orig\.mp4/, 'NASA ozgun video dosyasi (cok buyuk) indirilmez');
});

test('ucretsiz stok: atif credits.txt -> kalite kaydi -> yukleme aciklamasi', () => {
  assert.match(read('studio/longform.py'), /"credits": credits,/);
  assert.match(read('services/studio.js'), /if \(r\.credits\) qc\.credits = String\(r\.credits\)\.slice\(0, 3000\)/);
  assert.match(read('services/core/tools.js'), /if \(cr\) chap \+= '\\n\\nImage credits\\n' \+ cr;/);
});

test('ucretsiz stok: dikey fotograf kirpilmaz, bulanik zemine sigar', () => {
  const py = read('studio/longform.py');
  assert.match(py, /def fit_wide\(path\):/);
  assert.match(py, /if best\["kind"\] == "photo":\n            try: best\["path"\] = fit_wide\(best\["path"\]\)/);
});

test('planlayici: gercek kisi sahnesi stok varken fotograf yoluna gider', () => {
  const VP = require('../services/video/visual-planner');
  const sb = { title: 'T', channel: 'explains', scenes: [{ say: 'Alan Turing broke the Enigma code during the war.', visual: { type: 'ai_image', prompt: 'portrait of Alan Turing' } }] };
  const p = VP.plan(sb, { stock: true, image: true }, { maxImages: 4 });
  assert.equal(p.visual_plan.decisions[0].reason, 'REAL_PERSON');
  assert.equal(p.scenes[0].visual.type, 'photo');
  const off = VP.plan(sb, { stock: false, image: true }, { maxImages: 4 });
  assert.notEqual(off.scenes[0].visual.type, 'photo', 'stok yokken eski davranis (kart)');
});
