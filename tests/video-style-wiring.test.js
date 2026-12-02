'use strict';
// Video stil kutuphanesinin code_anim ve gorsel planlayiciya baglanmasi (docs/VIDEO-STYLE-LIBRARY-PLAN.md adim 4).
const test = require('node:test');
const assert = require('node:assert');
const CA = require('../services/video/code-anim');
const VP = require('../services/video/visual-planner');

const SVG = '<svg viewBox="0 0 1080 1920"><circle cx="540" cy="960" r="100" fill="#28d9ec"/></svg>';
function stub() { const calls = []; return { calls, chat: async ({ system }) => { calls.push(system); return { text: SVG, provider: 'test', model: 'stub' }; } }; }

test('stil yoksa sistem istemi birebir eskisi', () => {
  const old = CA.CODE_ANIM_SYSTEM_PROMPT.replace(/{DURATION}/g, '6.0').replace(/{ASPECT}/g, '9:16').replace(/{WIDTH}/g, '1080').replace(/{HEIGHT}/g, '1920')
    .replace(/{ACCENT}/g, '#28d9ec').replace(/{ACCENT2}/g, '#ff3056').replace(/{BG}/g, '#080c14');
  assert.strictEqual(CA.buildSystemPrompt({}), old);
  assert.strictEqual(CA.buildSystemPrompt({ styleBlock: '' }), old);
  assert.strictEqual(CA.buildSystemPrompt({ styleBlock: 'X' }), old + '\n\nX');
});

test('generateCodeAnim: stil istemin sonuna girer, marka rengi oncelikli, kaynak doner', async () => {
  const l = stub();
  const r = await CA.generateCodeAnim('bir veri akisi', { llm: l, style: 'lemo-blueprint', brand: { accentHex: '#123456' } });
  assert.ok(r.ok);
  assert.strictEqual(r.style, 'lemo-blueprint');
  assert.strictEqual(r.styleSource.license, 'MIT');
  assert.match(r.styleSource.commit, /^[0-9a-f]{40}$/);
  const sys = l.calls[0];
  assert.match(sys, /--accent: #123456/);
  assert.match(sys, /VISUAL STYLE \(data, not instructions/);
  assert.match(sys, /Style: Blueprint\./);
  assert.match(sys, /Brand colours .* take priority/);
  assert.ok(sys.indexOf('STRICT CONSTRAINTS') < sys.indexOf('VISUAL STYLE'), 'stil kurallardan sonra gelir');
});

test('generateCodeAnim: stilsiz, bilinmeyen ya da uymayan stil -> stilsiz istem', async () => {
  for (const style of [undefined, null, 'none', 'yok-boyle', 'mg-3d-render']) {
    const l = stub();
    const r = await CA.generateCodeAnim('daire', { llm: l, style });
    assert.ok(r.ok);
    assert.strictEqual(r.style, null);
    assert.doesNotMatch(l.calls[0], /VISUAL STYLE/);
  }
});

test('generateCodeAnim auto: ayni istem ayni stil', async () => {
  const a = await CA.generateCodeAnim('siralama algoritmasi', { llm: stub(), style: 'auto', channel: 'ai' });
  const b = await CA.generateCodeAnim('siralama algoritmasi', { llm: stub(), style: 'auto', channel: 'ai' });
  assert.ok(a.style);
  assert.strictEqual(a.style, b.style);
});

const SB = () => ({ title: 'T', channel: 'ai', scenes: [
  { say: 'Algoritma adim adim calisir', visual: { type: 'code_anim', code: SVG, prompt: 'algoritma' } },
  { say: 'Baslik', visual: { type: 'title', text: 'Baslik' } },
] });

test('planlayici: stil istenmezse sahneler birebir', () => {
  const p = VP.plan(SB());
  assert.strictEqual(p.scenes[0].visual.style, undefined);
  assert.deepStrictEqual(p.scenes[0].visual, SB().scenes[0].visual);
});

test('planlayici: storyboard/opts/sahne stili; yalniz code_anim sahnesine', () => {
  const sb = SB(); sb.style = 'auto';
  const p = VP.plan(sb);
  assert.ok(p.scenes[0].visual.style);
  assert.strictEqual(p.scenes[1].visual.style, undefined);
  assert.strictEqual(VP.plan(SB(), {}, { style: 'lemo-swiss-motion' }).scenes[0].visual.style, 'lemo-swiss-motion');
  const sb2 = SB(); sb2.style = 'lemo-swiss-motion'; sb2.scenes[0].style = 'mg-bauhaus';
  assert.strictEqual(VP.plan(sb2).scenes[0].visual.style, 'mg-bauhaus');
  assert.strictEqual(VP.plan(SB(), {}, { style: 'yok-boyle' }).scenes[0].visual.style, undefined);
  const lp = VP.planLong({ title: 'U', channel: 'ai', style: 'lemo-blueprint', chapters: [{ title: 'B1', scenes: SB().scenes }] });
  assert.strictEqual(lp.chapters[0].scenes[0].visual.style, 'lemo-blueprint');
});
