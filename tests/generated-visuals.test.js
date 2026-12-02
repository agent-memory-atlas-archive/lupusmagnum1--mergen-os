// Uretilmis gorsel kipi: storyboard donusumu (saf) ve Studio baglantilari. Model, ag, render veya canli DB YOK.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const GV = require('../services/video/generated-visuals');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const code = fn => { try { fn(); return 'OK'; } catch (e) { return e.code; } };
const SB = () => ({ title: 'Why budgets fail', channel: 'explains', scenes: [
  { say: 'Most budgets fail in the first month.', visual: { type: 'hook', text: 'Budgets fail', bg: { query: 'empty wallet' } } },
  { say: 'People track spending but never plan it.', visual: { type: 'stock', query: 'person checking receipts' } },
  { say: 'Seventy percent give up.', visual: { type: 'stat', big: '70%', small: 'give up' } },
  { say: 'Give every dollar a job.', visual: { type: 'photo', query: 'envelopes with cash' } },
  { say: 'It looks like this.', visual: { type: 'ai_image', prompt: 'a tidy desk with labeled jars of coins, warm light', query: 'coin jars' } },
  { say: 'Start with three categories.', visual: { type: 'list', heading: 'Start', items: ['Needs', 'Wants', 'Savings'] } },
  { say: 'Follow for more.', visual: { type: 'logo', text: 'Follow for more' } }] });
const types = sb => sb.scenes.map(s => s.visual.type);

test('stock: storyboard degismez (bugunku davranis); gecersiz kip ve storyboard reddedilir', () => {
  const sb = SB(), out = GV.apply(sb, 'stock'); assert.deepEqual(types(out), types(sb)); assert.deepEqual([out.visuals, out.max_ai_images], ['stock', 2]); assert.deepEqual(out.scenes[1].visual, sb.scenes[1].visual);
  assert.equal(code(() => GV.apply(sb, 'video')), 'VISUALS_MODE_INVALID'); assert.equal(code(() => GV.apply({}, 'generated')), 'VISUALS_STORYBOARD_INVALID'); assert.equal(code(() => GV.apply(null, 'stock')), 'VISUALS_STORYBOARD_INVALID');
  assert.deepEqual(GV.MODES, ['auto', 'stock', 'generated', 'mixed']); assert.equal(code(() => GV.apply(sb, 'auto')), 'VISUALS_MODE_INVALID', 'auto karar motoruyla uygulanir');
});

test('generated: gorsel tasiyan her sahne uretilmis gorsel olur; stok arama ve yedegi kalmaz; kart sahneleri degismez; girdi degismez', () => {
  const sb = SB(), before = JSON.stringify(sb), out = GV.apply(sb, 'generated'); assert.equal(JSON.stringify(sb), before, 'girdi degismedi');
  assert.deepEqual(types(out), ['hook', 'ai_image', 'stat', 'ai_image', 'ai_image', 'list', 'logo']); assert.deepEqual([out.visuals, out.max_ai_images, out.generated_images, out.estimated_image_minutes], ['generated', 4, 4, 12]);
  assert.deepEqual(Object.keys(out.scenes[0].visual.bg), ['prompt'], 'kanca arka plani da uretilir; stok sorgusu kalmaz'); assert.match(out.scenes[0].visual.bg.prompt, /^empty wallet, cinematic scene illustrating: Most budgets fail/);
  for (const i of [1, 3, 4]) { assert.deepEqual(Object.keys(out.scenes[i].visual), ['type', 'prompt'], 'stok yedegi (query) yok'); assert.ok(out.scenes[i].visual.prompt.length <= GV.LIMITS.promptMax); }
  assert.equal(out.scenes[4].visual.prompt, 'a tidy desk with labeled jars of coins, warm light', 'yazarin tarifi korunur'); assert.match(out.scenes[3].visual.prompt, /^envelopes with cash, cinematic scene illustrating: Give every dollar a job\./);
  assert.deepEqual(out.scenes[2].visual, sb.scenes[2].visual); assert.deepEqual(out.scenes[5].visual, sb.scenes[5].visual);
  assert.ok(!JSON.stringify(out).includes('"type":"stock"') && !JSON.stringify(out).includes('"type":"photo"'));
  const s = GV.summary(out); assert.deepEqual([s.mode, s.scenes, s.generatedImages, s.stockScenes, s.cardScenes, s.estimatedImageMinutes], ['generated', 7, 4, 0, 3, 12]); assert.match(s.motion, /not generated video/);
  // Tavan: 12 gorselden fazlasi stoga DEGIL karta duser
  const many = { title: 'Long one', scenes: Array.from({ length: 16 }, (_, i) => ({ say: 'Scene ' + i, visual: { type: 'stock', query: 'city ' + i } })) }; const m = GV.apply(many, 'generated');
  assert.deepEqual([m.max_ai_images, types(m).filter(t => t === 'ai_image').length, types(m).filter(t => t === 'title').length, types(m).includes('stock')], [12, 12, 4, false]);
});

test('mixed: gorsel sahnelerin yarisi uretilmis, yarisi stok; yazarin urettirdigi sahne korunur; stok yedegi durur', () => {
  const out = GV.apply(SB(), 'mixed'); assert.deepEqual(types(out), ['hook', 'ai_image', 'stat', 'photo', 'ai_image', 'list', 'logo']); assert.deepEqual([out.visuals, out.max_ai_images], ['mixed', 2]);
  assert.equal(out.scenes[1].visual.query, 'person checking receipts', 'karisik kipte stok yedegi kalir'); assert.deepEqual(out.scenes[0].visual.bg, { query: 'empty wallet' }, 'stok kanca arka plani karisik kipte degismez');
  const s = GV.summary(out); assert.deepEqual([s.generatedImages, s.stockScenes], [2, 1]);
  assert.equal(GV.promptFor({}, '', ''), 'abstract technology concept, cinematic scene'); assert.ok(!GV.promptFor({ query: 'a "quoted"\nline' }, 'x').includes('"'), 'tarifte tirnak ve satir sonu yok');
});

test('baglantilar: studio_create kip alir; storyboard kipe gore donusur; render isi kipi ve gorsel sayisini tasir; uretilmis kipte stok yedegi yok', () => {
  const { byName } = require('../services/core/tools'); const p = byName.studio_create.parameters.properties; assert.deepEqual(p.visuals.enum, ['auto', 'stock', 'generated', 'mixed']); assert.match(p.visuals.description, /hareketli video degil/); assert.deepEqual(byName.studio_create.parameters.required, ['channel'], 'kip istege bagli; varsayilan auto');
  const js = src('services/studio.js'); assert.match(js, /async storyboard\(\{ channel = 'ai', topic = '', visuals = 'auto' \}\)/); assert.match(js, /content: prompt \+ GV\.PROMPT_NOTE\[visuals\]/); assert.match(js, /return GV\.apply\(\{ channel, \.\.\.sb \}, visuals\);/);
  assert.match(js, /visual_mode: sb\.visuals \|\| 'stock', max_ai_images: Number\.isInteger\(sb\.max_ai_images\) \? sb\.max_ai_images : 2/, 'eski storyboardlar bugunku sinirla calisir');
  const py = src('studio/studio.py'); assert.match(py, /generated = job\.get\("visual_mode"\) == "generated"/); assert.match(py, /if generated and ai_scenes and not sd_exe\(\): raise RuntimeError\("STUDIO_GENERATOR_NOT_INSTALLED/, 'uretici yoksa sessizce stoga donmez');
  assert.match(py, /else: s_\["visual"\]\["type"\] = "brand" if generated else \("title" if job\.get\("infill"\) == "cards" else "stock"\)/); assert.match(py, /elif job\.get\("visual_mode"\) == "generated": bg = None/, 'uretilemeyen sahne stok yerine marka arka plani');
  assert.match(py, /def __init__\(self, path, dur, seed=0, vary=False\):/); assert.match(GV.PROMPT_NOTE.generated, /"stock", "photo" ve "video" KULLANMA/); assert.equal(GV.PROMPT_NOTE.stock, '');
  const mod = src('services/video/generated-visuals.js'); assert.deepEqual([...mod.matchAll(/require\('([^']+)'\)/g)].map(m => m[1]), [], 'saf modul: bagimlilik yok');
});
