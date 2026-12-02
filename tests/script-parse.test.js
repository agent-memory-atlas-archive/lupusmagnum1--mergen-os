// Senaryo ayristirici (script-parse/1): canli render #463/#464 (2026-11-12) — model ham senaryoyu verdi, yonergeler ve etiketler sesli okundu.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseScreenplay, stripSceneLabel } = require('../services/video/script-parse');

const SAMPLE = [
  '[Section 1: Hook & Introduction]',
  'Visual: A sleek dark-mode code editor with a slow zoom.',
  'Voiceover: "Have you ever looked at a loop and wondered there has to be a cleaner way? Welcome back. Today we unlock list comprehensions. In under three minutes you will learn how to write them, and how to think in Pythonic ways, so your code gets shorter and clearer every day."',
  '[pause]',
  '**Section 2: The Syntax**',
  'Visual: Code on screen: [x*x for x in range(10) if x % 2 == 0]',
  'Voiceover: "The syntax has three parts: the expression, the loop, and an optional condition."',
  'Hook: What if your code could be shorter?',
  'Note: this stays.',
  '## Closing',
  'Call to Action: Subscribe for more.'
].join('\n');

test('bolum basliklari bolume, yonergeler ipucuna doner; hicbiri anlatima girmez', () => {
  const r = parseScreenplay(SAMPLE);
  assert.deepEqual(r.chapters, ['Hook & Introduction', 'The Syntax', 'Closing']);
  const said = r.scenes.map(s => s.say).join(' | ');
  for (const bad of ['Section', 'Visual', 'Voiceover', 'Hook:', 'Call to Action', '[pause]']) assert.ok(!said.includes(bad), 'anlatimda yok: ' + bad);
  assert.ok(said.includes('Welcome back') && said.includes('Subscribe for more.'));
  assert.ok(r.scenes[0].hint && /code editor/.test(r.scenes[0].hint), 'Visual satiri sonraki anlatimin ipucu olur');
  assert.match(r.scenes.find(s => /syntax has three/.test(s.say)).hint, /\[x\*x for x in range\(10\) if x % 2 == 0\]$/, 'koseli ifade icindeki kod korunur');
});

test('uzun voiceover cumle sinirinda parcalanir, metin degismez', () => {
  const r = parseScreenplay(SAMPLE, { maxWords: 20 });
  const first = r.scenes.filter(s => s.chapter === 0);
  assert.ok(first.length >= 2);
  for (const s of first) assert.ok(s.say.split(/\s+/).length <= 40);
  assert.ok(first.map(s => s.say).join(' ').includes('Today we unlock list comprehensions.'));
});

test('duz metin ve bilinmeyen on ekler aynen kalir', () => {
  const r = parseScreenplay('First line.\nSecond line.\nNote: keep me.\nLocal AI keeps data: private.');
  assert.deepEqual(r.scenes.map(s => s.say), ['First line.', 'Second line.', 'Note: keep me.', 'Local AI keeps data: private.']);
  assert.deepEqual(r.chapters, []);
  assert.equal(parseScreenplay('').scenes.length, 0);
  assert.equal(parseScreenplay(null).scenes.length, 0);
});

test('etiket atma', () => {
  assert.equal(stripSceneLabel('Hook: x'), 'x'); assert.equal(stripSceneLabel('Point 2: y'), 'y'); assert.equal(stripSceneLabel('Hook:'), '');
});

test('longform ve studio ozel senaryo yolu ayristiriciyi kullanir ve planlayiciya gider', () => {
  const fs = require('fs'), path = require('path');
  const lf = fs.readFileSync(path.join(__dirname, '..', 'services/longform.js'), 'utf8'), st = fs.readFileSync(path.join(__dirname, '..', 'services/studio.js'), 'utf8');
  assert.match(lf, /script-parse'\)\.parseScreenplay\(String\(script\), \{ maxWords: 45 \}\)/);
  assert.match(lf, /VP\.planLong\(sb, visuals === 'generated'/); assert.match(lf, /fillPlaceholders\(sb/);
  assert.match(st, /script-parse'\)\.parseScreenplay\(String\(script\), \{ maxWords: 30 \}\)/);
});

test('gorsel ipucundan gelen FLUX istemi yazi/rakam uretmeyi yasaklar', () => {
  const lf = require('fs').readFileSync(require('path').join(__dirname, '..', 'services/longform.js'), 'utf8');
  assert.match(lf, /no text, no letters, no numbers, no watermark/);
  const tl = require('fs').readFileSync(require('path').join(__dirname, '..', 'services/core/tools.js'), 'utf8');
  assert.match(tl, /Kullanici yalniz konu ve sure verdiyse script VERME/);
});

test('studio: accept() sonuc dondurur (is seridi render beklerken hazir videoyu "basarisiz" saymaz); uzun video hedefi istenen sureden gelir', () => {
  const st = require('fs').readFileSync(require('path').join(__dirname, '..', 'services/studio.js'), 'utf8');
  assert.match(st, /return \{ ok: true, video: r\.video \|\| null, duration: r\.duration \|\| null/);
  assert.match(st, /const want = Number\(sb\.est_minutes\) > 0 \? Number\(sb\.est_minutes\) : 0;/);
});

test('studio: uretilmis gorsel istemlerine render oncesi yazi yasagi eklenir', () => {
  const st = require('fs').readFileSync(require('path').join(__dirname, '..', 'services/studio.js'), 'utf8');
  assert.match(st, /const NOTXT = ', no text, no letters, no numbers, no watermark';/);
  assert.match(st, /for \(const ch of \(job\.chapters \|\| \[\]\)\) for \(const s of \(ch\.scenes \|\| \[\]\)\) fixPrompt/);
});
