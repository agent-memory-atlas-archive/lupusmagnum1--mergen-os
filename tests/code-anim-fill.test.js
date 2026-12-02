'use strict';
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const CA = require('../services/video/code-anim');
const VP = require('../services/video/visual-planner');

const sb = () => ({ channel: 'ai', chapters: [{ scenes: [
  { say: 'a', visual: { type: 'code_anim', code: VP.PLACEHOLDER_CODE_ANIM, prompt: 'binary search' } },
  { say: 'b', visual: { type: 'code_anim', code: '<svg id="own"/>', prompt: 'kendi kodu' } },
  { say: 'c', visual: { type: 'stat' } },
  { say: 'd', visual: { type: 'code_anim', prompt: 'recursion' } },
  { say: 'e', visual: { type: 'code_anim', code: VP.PLACEHOLDER_CODE_ANIM, prompt: 'sorting' } }] }] });

test('uzun video: yer tutucu code_anim sahneleri uretilir, kendi kodu ve diger turler degismez, sayi sinirlidir', async () => {
  const calls = [];
  const gen = async (prompt, o) => { calls.push([prompt, o.aspect]); return { ok: true, code: '<svg id="g-' + calls.length + '"/>' }; };
  const s = sb(); const r = await CA.fillPlaceholders(s, { generate: gen, max: 2 });
  assert.equal(r.filled, 2); assert.equal(r.tried, 2);
  assert.deepEqual(calls.map(c => c[0]), ['binary search', 'recursion']);
  assert.ok(calls.every(c => c[1] === '16:9'));
  const v = s.chapters[0].scenes.map(x => x.visual);
  assert.equal(v[0].code, '<svg id="g-1"/>'); assert.equal(v[0].generated, true);
  assert.equal(v[1].code, '<svg id="own"/>'); assert.equal(v[2].code, undefined);
  assert.equal(v[3].code, '<svg id="g-2"/>'); assert.equal(v[4].code, VP.PLACEHOLDER_CODE_ANIM);
});

test('uzun video: uretim hata verirse ya da basarisizsa yer tutucu kalir, hata firlatmaz', async () => {
  const s = sb(); const logs = [];
  const r = await CA.fillPlaceholders(s, { generate: async () => { throw new Error('ag yok'); }, log: m => logs.push(m) });
  assert.equal(r.filled, 0); assert.equal(s.chapters[0].scenes[0].visual.code, VP.PLACEHOLDER_CODE_ANIM);
  assert.ok(logs.length >= 1);
  const r2 = await CA.fillPlaceholders(sb(), { generate: async () => ({ ok: false, error: 'tavan' }) });
  assert.equal(r2.filled, 0);
});

test('longform.js: planlamadan sonra fillPlaceholders cagrilir (stok disi kiplerde)', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'services', 'longform.js'), 'utf8');
  assert.match(src, /if \(visuals !== 'stock'\) \{ try \{ await require\('\.\/video\/code-anim'\)\.fillPlaceholders\(sb,/);
});
