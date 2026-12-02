// Gorsel karar motoru: sahne basina kaynak secimi (stok / uretilmis gorsel / uretilmis video / kart), nedenleriyle. Saf; model, ag, DB yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const VP = require('../services/video/visual-planner');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const SB = (channel = 'ai') => ({ title: 'How AI agents work', channel, scenes: [
  { say: 'AI agents are changing how we work.', visual: { type: 'hook', text: 'Agents', bg: { query: 'robot office' } } },                         // 0 kanca
  { say: 'A person types a request on a laptop.', visual: { type: 'stock', query: 'person typing laptop' } },                                    // 1 somut
  { say: 'Inside the model, a neural network weighs millions of options.', visual: { type: 'stock', query: 'neural network abstract' } },          // 2 soyut
  { say: 'Forty percent of tasks can be automated.', visual: { type: 'stat', big: '40%', small: 'of tasks' } },                                 // 3 kart
  { say: 'Sam Altman said the pace will only increase.', visual: { type: 'ai_image', prompt: 'a man speaking on stage', query: 'conference stage' } }, // 4 gercek kisi
  { say: 'Picture the invisible data flow between tools.', visual: { type: 'ai_image', prompt: 'glowing data streams between floating tools' } }, // 5 yazar secimi + soyut
  { say: 'Teams meet in the office every morning.', visual: { type: 'photo', query: 'team meeting office' } },                                   // 6 somut
  { say: 'Follow for more.', visual: { type: 'logo', text: 'Follow' } }] });
const ALL = { stock: true, image: true, video: false };
const by = p => p.visual_plan.decisions.map(d => d.source + ':' + d.reason);

test('varsayilan (stok + uretici var): somut sahne stok, soyut ve kanca uretim, gercek kisi asla uretilmez, kartlar degismez', () => {
  const sb = SB(), before = JSON.stringify(sb), p = VP.plan(sb, ALL); assert.equal(JSON.stringify(sb), before, 'girdi degismedi');
  assert.deepEqual(by(p), ['ai_image:HOOK', 'stock:CONCRETE', 'ai_image:ABSTRACT', 'card:CARD', 'stock:REAL_PERSON', 'ai_image:ABSTRACT', 'stock:CONCRETE', 'card:CARD']);
  assert.deepEqual(p.visual_plan.counts, { stock: 3, ai_image: 3, ai_video: 0, card: 2 }); assert.deepEqual([p.visuals, p.max_ai_images, p.generated_images, p.generated_clips, p.estimated_image_minutes], ['auto', 3, 3, 0, 9]);
  assert.deepEqual(p.scenes[4].visual, { type: 'photo', query: 'conference stage' }, 'gercek kisi: yazar uretim istese de stok (fotograf yolu)'); assert.equal(p.scenes[2].visual.type, 'ai_image'); assert.equal(p.scenes[2].visual.query, 'neural network abstract', 'uretilemezse stok yedegi');
  assert.deepEqual(Object.keys(p.scenes[0].visual.bg), ['prompt']); assert.deepEqual(p.scenes[3].visual, sb.scenes[3].visual);
  for (const d of p.visual_plan.decisions) { assert.ok(VP.REASONS[d.reason], d.reason); assert.equal(d.why, VP.REASONS[d.reason]); }
  assert.deepEqual(VP.plan(SB(), ALL), p, 'deterministik');
});

test('kisi adi sezgisi: unvan + ad ve ard arda iki ozel ad; yer ve urun adlari kisi sayilmaz', () => {
  for (const s of ['Commissioner Hester Peirce will step down.', 'Then Elon Musk tweeted again.', 'CEO Jensen spoke.', 'According to Dr. Smith it works.', 'The founder, Vitalik Buterin, agreed.']) assert.equal(VP.mentionsPerson(s), true, s);
  for (const s of ['Bitcoin fell two percent today.', 'Prices rose in New York and Hong Kong.', 'Mergen AI helps you automate.', 'The Federal Reserve held rates.', 'Open Source tools are free.', 'Markets Are Volatile.', '']) assert.equal(VP.mentionsPerson(s), false, s);
});

test('yetenekler: stok yoksa uretim; uretici yoksa stok; ikisi de yoksa kart; gercek kisi stok da yoksa kart', () => {
  const noStock = VP.plan(SB(), { stock: false, image: true }, { maxImages: 12, maxMinutes: 60 }); assert.deepEqual(by(noStock), ['ai_image:NO_STOCK', 'ai_image:NO_STOCK', 'ai_image:NO_STOCK', 'card:CARD', 'card:REAL_PERSON', 'ai_image:NO_STOCK', 'ai_image:NO_STOCK', 'card:CARD']);
  assert.ok(!JSON.stringify(noStock.scenes).includes('"query"'), 'stok yokken stok yedegi yazilmaz'); assert.equal(noStock.scenes[4].visual.type, 'title');
  const noGen = VP.plan(SB(), { stock: true, image: false }); assert.deepEqual(noGen.visual_plan.counts, { stock: 6, ai_image: 0, ai_video: 0, card: 2 }); assert.equal(noGen.scenes[5].visual.type, 'stock'); assert.deepEqual(noGen.scenes[0].visual.bg, { query: 'robot office' });
  const none = VP.plan(SB(), {}); assert.deepEqual(none.visual_plan.counts, { stock: 0, ai_image: 0, ai_video: 0, card: 8 }); assert.ok(none.scenes.every(s => !['stock', 'ai_image', 'photo'].includes(s.visual.type)));
});

test('butce: uretim sayisi sureyle sinirli; en yuksek puanli sahneler kazanir; kalan stoka doner', () => {
  const tight = VP.plan(SB(), ALL, { maxImages: 1 }); assert.deepEqual(by(tight), ['ai_image:HOOK', 'stock:CONCRETE', 'stock:BUDGET', 'card:CARD', 'stock:REAL_PERSON', 'stock:BUDGET', 'stock:CONCRETE', 'card:CARD'], 'tek hak kancaya gider');
  assert.deepEqual([tight.max_ai_images, tight.estimated_image_minutes], [1, 3]); assert.equal(VP.plan(SB(), ALL, { maxImages: 0 }).visual_plan.counts.ai_image, 0);
  const short = VP.plan(SB(), ALL, { maxImages: 12, maxMinutes: 7 }); assert.equal(short.visual_plan.budget.maxImages, 2, '7 dakikaya iki gorsel sigar'); assert.equal(short.visual_plan.counts.ai_image, 2);
  assert.equal(VP.plan(SB(), ALL, { maxImages: 999 }).visual_plan.budget.maxImages, 6, 'tavan + varsayilan sure butcesi (20 dk / 3)');
  const noStockTight = VP.plan(SB(), { stock: false, image: true }, { maxImages: 1 }); assert.deepEqual(noStockTight.visual_plan.counts, { stock: 0, ai_image: 1, ai_video: 0, card: 7 }); assert.ok(by(noStockTight).includes('card:BUDGET_CARD'));
});

test('uretilmis video: yalniz yetenek aciksa; tek klip kancaya; sure butcesine sigmazsa verilmez', () => {
  assert.equal(VP.plan(SB(), ALL).visual_plan.counts.ai_video, 0); const v = VP.plan(SB(), { stock: true, image: true, video: true, videoMinutes: 10 });
  assert.deepEqual(by(v).slice(0, 3), ['ai_video:HOOK_VIDEO', 'stock:CONCRETE', 'ai_image:ABSTRACT']); assert.deepEqual([v.generated_clips, v.generated_images, v.estimated_image_minutes], [1, 2, 16]); assert.ok(v.scenes[0].visual.bg.video_prompt, 'kanca arka plani klip tarifi tasir');
  assert.equal(VP.plan(SB(), { stock: true, image: true, video: true, videoMinutes: 45 }).visual_plan.counts.ai_video, 0, '45 dakikalik klip 20 dakikalik butceye sigmaz'); assert.equal(VP.plan(SB(), { stock: true, image: false, video: true }).visual_plan.counts.ai_video, 0, 'uretici yoksa video da yok');
  const two = VP.plan(SB('explains'), { stock: true, image: true, video: true, videoMinutes: 5 }, { maxVideoClips: 2, maxMinutes: 30 }); assert.equal(two.visual_plan.counts.ai_video, 2); assert.equal(two.scenes.filter(s => s.visual.type === 'ai_video').length, 1, 'ikinci klip en yuksek puanli sahneye');
});

test('kanal ve yetenek okuma: explains cizim diline yatkin; video yalniz dosyalar + basarili olcum kaydi varsa acik', () => {
  const sb = { title: 'How tides work', channel: 'explains', scenes: [{ say: 'The moon pulls on the water.', visual: { type: 'stock', query: 'moon pull water' } }, { say: 'This happens twice a day.', visual: { type: 'stock', query: 'tide cycle' } }, { say: 'People walk on the beach at low tide.', visual: { type: 'stock', query: 'people beach' } }] };
  assert.deepEqual(by(VP.plan(sb, ALL)), ['ai_image:HOOK', 'ai_image:CHANNEL_STYLE', 'stock:CONCRETE']); assert.deepEqual(by(VP.plan({ ...sb, channel: 'ai' }, ALL)), ['ai_image:HOOK', 'stock:DEFAULT_STOCK', 'stock:CONCRETE']);
  const files = new Set(['D/bin', 'D/bin/sd-cli.exe', 'D/models/flux1-schnell-Q4_0.gguf'].map(p => path.join(...p.split('/')))); const ex = set => p => set.has(p);
  let c = VP.capabilities({ env: { PEXELS_API_KEY: 'x' }, exists: ex(files), sdDir: 'D', videoState: null }); assert.deepEqual([c.stock, c.image, c.video, c.videoInstalled, c.videoNote], [true, true, false, false, 'not installed']);
  for (const f of ['wan2.1_t2v_1.3B_fp16.safetensors', 'wan_2.1_vae.safetensors', 'umt5-xxl-encoder-Q4_K_M.gguf']) files.add(path.join('D', 'models', 'wan', f));
  c = VP.capabilities({ env: {}, exists: ex(files), sdDir: 'D', videoState: null }); assert.deepEqual([c.stock, c.video, c.videoInstalled], [false, false, true], 'dosyalar var ama olcum yok: kapali'); assert.match(c.videoNote, /not enabled/);
  c = VP.capabilities({ env: {}, exists: ex(files), sdDir: 'D', videoState: { usable: true, minutesPerClip: 9 } }); assert.deepEqual([c.video, c.videoMinutes], [true, 9]); assert.equal(VP.capabilities({ env: {}, exists: ex(files), sdDir: 'D', videoState: { usable: false, minutesPerClip: 40 } }).video, false);
  assert.ok(!JSON.stringify(VP.capabilities({ env: { PEXELS_API_KEY: 'secret-value' }, exists: () => false, sdDir: 'D', videoState: null })).includes('secret-value'), 'anahtar degeri donmez');
});

test('baglantilar: belirtilmezse kip auto; acik secim ustun; plan storyboarda yazilir', () => {
  const GV = require('../services/video/generated-visuals'); assert.deepEqual(GV.MODES, ['auto', 'stock', 'generated', 'mixed']); assert.match(GV.PROMPT_NOTE.auto, /gercek kisileri/i);
  const js = src('services/studio.js'); assert.match(js, /async storyboard\(\{ channel = 'ai', topic = '', visuals = 'auto' \}\)/); assert.match(js, /async create\(\{ channel = 'ai', topic = '', visuals = 'auto' \}/);
  assert.match(js, /if \(visuals === 'auto'\) return require\('\.\/video\/visual-planner'\)\.plan\(\{ channel, \.\.\.sb \}, require\('\.\/video\/visual-planner'\)\.capabilities\(\)\);/);
  const { byName } = require('../services/core/tools'); assert.deepEqual(byName.studio_create.parameters.properties.visuals.enum, ['auto', 'stock', 'generated', 'mixed']); assert.match(byName.studio_create.parameters.properties.visuals.description, /Belirtilmezse auto/);
  const mod = src('services/video/visual-planner.js'); for (const bad of ['fetch(', 'http', 'llm', 'writeFile', 'INSERT ', 'UPDATE ']) assert.ok(!mod.includes(bad), bad);
});

test('uzun video: bolumler tek liste olarak planlanir, karar bolume geri yazilir; video klibi asla secilmez; hat karar motoruna bagli', () => {
  const sb = { format: 'long', title: 'How GPS works', channel: 'explains', chapters: [
    { title: 'Intro', scenes: [{ say: 'Imagine an invisible network above you.', visual: { type: 'stock', query: 'satellites' } }, { say: 'A person checks a phone on the street.', visual: { type: 'stock', query: 'person phone street' } }] },
    { title: 'Signals', scenes: [{ say: 'Inside the receiver an algorithm compares signals.', visual: { type: 'ai_image', prompt: 'abstract signal comparison' } }, { say: 'Four satellites are needed.', visual: { type: 'stat', big: '4', small: 'satellites' } }, { say: 'President Kennedy opened the system to civilians.', visual: { type: 'ai_image', prompt: 'a president signing' } }] }] };
  const before = JSON.stringify(sb), p = VP.planLong(sb, { stock: true, image: true, video: true }); assert.equal(JSON.stringify(sb), before, 'girdi degismedi');
  assert.deepEqual(p.chapters.map(c => c.scenes.length), [2, 3]); assert.deepEqual(p.chapters.map(c => c.title), ['Intro', 'Signals']);
  assert.deepEqual(p.visual_plan.decisions.map(d => [d.chapter, d.sceneInChapter, d.source, d.reason]), [[0, 0, 'ai_image', 'HOOK'], [0, 1, 'stock', 'CONCRETE'], [1, 0, 'ai_image', 'ABSTRACT'], [1, 1, 'card', 'CARD'], [1, 2, 'stock', 'REAL_PERSON']]);
  assert.equal(p.chapters[0].scenes[0].visual.type, 'ai_image'); assert.equal(p.chapters[1].scenes[2].visual.type, 'photo', 'gercek kisi: uretim yok, fotograf yolu (2026-11-04: Commons/Openverse)');
  assert.deepEqual(p.chapters[1].scenes[1].visual, sb.chapters[1].scenes[1].visual, 'kart degismez');
  assert.equal(p.visual_plan.counts.ai_video, 0); assert.equal(p.generated_clips, 0); assert.equal(p.visual_plan.caps.video, false, 'uzun videoda klip uretimi kapali');
  assert.deepEqual([p.visual_plan.budget.maxImages, p.visual_plan.budget.maxMinutes], [16, 60]); assert.equal(VP.planLong(sb, { stock: true, image: true }, { maxImages: 1 }).generated_images, 1, 'butce');
  const gen = VP.planLong(sb, { stock: false, image: true }); assert.equal(gen.visual_plan.counts.stock, 0); assert.equal(gen.chapters[1].scenes[2].visual.type, 'title', 'stok kapaliyken gercek kisi sahnesi karta doner');
  assert.throws(() => VP.planLong({ scenes: [] }, {}), /PLANNER_STORYBOARD_INVALID/);
  const lf = src('services/longform.js');
  assert.match(lf, /if \(!\['auto', 'stock', 'generated', 'mixed', 'custom_first'\]\.includes\(visuals\)\) throw new Error\('VISUALS_MODE_INVALID[^\n]*\n\s*idea = ideaId/, 'gecersiz kip model cagrisindan once reddedilir');   // 2026-10-23: kullanicinin kendi varliklariyla yol ayri
  assert.match(lf, /if \(visuals !== 'stock'\) \{ const VP = require\('\.\/video\/visual-planner'\), caps = VP\.capabilities\(\); sb = VP\.planLong\(sb, visuals === 'generated' \? \{ \.\.\.caps, stock: false \} : caps(?:, style \? \{ style \} : \{\})?\); \}/);   // 2026-11-09: stil kutuphanesi ucuncu arguman
  const t = require('../services/core/tools').byName.longform_create; assert.deepEqual(t.parameters.properties.visuals.enum, ['auto', 'stock', 'generated', 'mixed', 'custom_first']); assert.equal(t.risk, 'internal');
  // Render tarafi: uzun video betigi sahne turu ai_image'i zaten isler; plan disi tur karta duser
  const py = src('studio/longform.py'); assert.match(py, /if t == "ai_image" and S\.sd_exe\(\):/); assert.match(py, /if t not in \("title", "stat", "list", "diagram", "chapter", "logo", "quote", "timeline"\):/);
});
