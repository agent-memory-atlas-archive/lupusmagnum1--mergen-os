// Canli render #463 (2026-11-12): sahne metinleri "Hook:", "Point 1:", "Call to Action:" etiketleriyle geldi; etiketler sesli okundu ve altyaziya girdi.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const Studio = require('../services/studio');

test('senaryo etiketleri atilir, icerik ve bilinmeyen on ekler korunur', () => {
  const s = Studio.stripSceneLabel;
  assert.equal(s('Hook: What if your AI never sent a byte?'), 'What if your AI never sent a byte?');
  assert.equal(s('Point 1: Cloud AI sends your prompts.'), 'Cloud AI sends your prompts.');
  assert.equal(s('Call to Action: Switch to local AI today.'), 'Switch to local AI today.');
  assert.equal(s('**Hook:** Bold label too.'), 'Bold label too.');
  assert.equal(s('- Scene 2: bullet and label'), 'bullet and label');
  assert.equal(s('Kanca: Verin buluta gitmesin.'), 'Verin buluta gitmesin.');
  assert.equal(s('Note: this is real content'), 'Note: this is real content');
  assert.equal(s('Local AI keeps data: private.'), 'Local AI keeps data: private.');
  assert.equal(s('Hook:'), '', 'yalniz etiket kalirsa satir bos olur ve elenir');
  assert.equal(s(null), '');
});

test('ozel senaryo + gorselsiz: sahneler ayni video-basligi karti olmaz, etiketler yok, yer tutucu code_anim kalmaz', async () => {
  const { bus } = require('./helpers/env');
  const S = new Studio({ eventBus: bus(), llm: {} });
  const script = ['Hook: What if your AI never sent a single byte of your data to the cloud?', 'Point 1: Cloud AI sends your prompts, files, and secrets to remote servers.', 'Point 2: Zero internet required. Your private documents stay on your machine.', 'Call to Action: Switch to local AI today and keep your data yours.'].join('\n');
  const sb = await S.storyboard({ channel: 'ai', topic: 'Why Local AI Keeps Your Data Private', script });
  assert.equal(sb.scenes.length, 4);
  for (const s of sb.scenes) assert.doesNotMatch(s.say, /^(Hook|Point|Call to Action)/i);
  const VP = require('../services/video/visual-planner');
  assert.ok(sb.scenes.every(s => !(s.visual.type === 'code_anim' && (!s.visual.code || s.visual.code === VP.PLACEHOLDER_CODE_ANIM))), 'yer tutucu cizim kalmaz');
  const titles = sb.scenes.filter(s => s.visual.type === 'title').map(s => s.visual.text);
  assert.ok(titles.every(t => t !== 'Why Local AI Keeps Your Data Private') || titles.length <= 1, 'video basligi her sahnede tekrar etmez');
  assert.equal(new Set(sb.scenes.map(s => JSON.stringify(s.visual))).size > 1, true, 'sahne gorselleri birbirinden farkli');
  const g = await S.storyboard({ channel: 'ai', topic: 'T', script, visuals: 'generated' });
  assert.ok(g.scenes.some(s => s.visual.type !== 'title') || new Set(g.scenes.map(s => s.visual.text)).size > 1, 'generated kipinde de planlayici calisir');
  const u = await S.storyboard({ channel: 'ai', topic: 'T', script, visuals: 'stock' });
  assert.ok(u.scenes.every(s => s.visual.type === 'title'), 'acik visuals secimi eski davranis: dokunulmaz');
});

test('uzun video ilerlemesi: "15 sahne hazir, 3.1 dk" satirindan yuzde cikar (toplam sahne = bolumlerdeki sahneler)', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'services/studio.js'), 'utf8');
  assert.ok(src.includes('line.match(/(\\d+)\\s+sahne\\s+hazir/i)'), 'uzun video sahne sayaci ayristirilir');
  assert.match(src, /sb\.chapters\.reduce\(\(n, c\) => n \+/);
  const m = '15 sahne hazir, 3.1 dk'.match(/(\d+)\s+sahne\s+hazir/i); assert.equal(m[1], '15');
});
