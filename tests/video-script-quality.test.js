// Video hatti senaryo kalitesi (17. oturum duzeltmeleri): "follow" yalniz tek basina degisir; dil modelinin basliklari oncelikli;
// eksik vurus once dil modeliyle onarilir, hazir cumle kesilmez; kancalarda ve yorum sorularinda yaniltici iddia yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const Studio = require('../services/studio');
const P = require('../services/video/metadata-packager');
const HookLib = require('../services/video/hook-library');

test('follow: "following/followers" bozulmaz, jenerik cagri degisir', () => {
  const R = Studio.FOLLOW_CTA, sub = t => t.replace(R, 'X');
  assert.equal(sub('Do the following steps'), 'Do the following steps');
  assert.equal(sub('Our followers love it'), 'Our followers love it');
  assert.equal(sub('That is it. Follow for more.'), 'That is it. X');
  assert.equal(sub('follow me for more!'), 'X');
});

test('basliklar: dil modelinin basligi anahtar kelime sarti olmadan kullanilir; yoksa senaryo basligi; en son sablon', () => {
  const t = P.synthesizeTitles('Claude Code hooks', { titles: { curiosity_gap: 'One hook that reviews every commit for you', direct_utility: 'Set up Claude Code hooks in two minutes', loss_aversion: 'Your hooks run on every save: check this first' } });
  assert.deepEqual(t, { curiosity_gap: 'One hook that reviews every commit for you', direct_utility: 'Set up Claude Code hooks in two minutes', loss_aversion: 'Your hooks run on every save: check this first' });
  const f = P.synthesizeTitles('X', { title: 'A title written by the model', title_alt: 'Second angle from the model' });
  assert.equal(f.curiosity_gap, 'A title written by the model'); assert.equal(f.direct_utility, 'Second angle from the model');
  assert.ok(P.synthesizeTitles('tool', { titles: { curiosity_gap: 'x'.repeat(120) } }).curiosity_gap.length <= 65);
});

test('vurus onarimi: gecerli satir kabul, gecersiz/kurali bozan satir reddedilir; hata sessizce bos doner', async () => {
  const sb = { scenes: [{ say: 'a' }, { say: 'b' }, { say: 'c' }, { say: 'This step wires the hook into your repo.' }, { say: 'Run it once and it checks every file.' }, { say: 'end' }] };
  const mk = text => Object.assign(Object.create(Studio.prototype), { llm: { chat: async () => ({ text }) }, log() {} });
  const ok = await mk(JSON.stringify({ 3: 'Wait, here is where it gets interesting: this step wires the hook into your repo.', 4: 'Run it once and it checks every file. Save this video so you have the command later.' })).repairBeats(sb, [{ idx: 3, kind: 'rehook' }, { idx: 4, kind: 'save' }]);
  assert.equal(Object.keys(ok).length, 2);
  const bad = await mk(JSON.stringify({ 3: 'This step wires the hook.', 4: 'Save this and follow for more tips every day.' })).repairBeats(sb, [{ idx: 3, kind: 'rehook' }, { idx: 4, kind: 'save' }]);
  assert.deepEqual(bad, {});
  const err = Object.assign(Object.create(Studio.prototype), { llm: { chat: async () => { throw new Error('429'); } }, log() {} });
  assert.deepEqual(await err.repairBeats(sb, [{ idx: 3, kind: 'rehook' }]), {});
});

test('hazir cumle eklenince kesilmez; sahne metni kelime sinirinda kisalir', () => {
  const anchor = 'Save this reel now so you do not lose the command.';
  const out = Studio.fitSay(anchor, 'word '.repeat(60), false);
  assert.ok(out.length <= 220); assert.ok(out.endsWith(anchor));
  assert.ok(Studio.fitSay('Wait, here is the twist.', 'short line', true).startsWith('Wait, here is the twist. short line'));
});

test('kanca basarimi gercek veriden: medyan 5, iyi video yuksek, az veri bos; QC ile karisim agirligi', () => {
  const HP = require('../services/video/hook-perf');
  const sb = id => JSON.stringify({ hook_id: id });
  assert.equal(HP.fromRows([{ views: 100, storyboard: sb('A') }, { views: 50, storyboard: sb('B') }]).size, 0, 'en az 3 video');
  const m = HP.fromRows([{ views: 4000, likes: 200, comments: 40, storyboard: sb('PAS_01') }, { views: 1000, likes: 10, comments: 0, storyboard: sb('BAB_02') }, { views: 250, likes: 0, comments: 0, storyboard: sb('CLUB_03') }, { views: 900, storyboard: '{bozuk' }]);
  assert.ok(m.get('PAS_01').score > m.get('BAB_02').score && m.get('BAB_02').score > m.get('CLUB_03').score);
  assert.ok(m.get('PAS_01').score <= 10 && m.get('CLUB_03').score >= 1);
  assert.equal(HP.blend(7, null), 7); assert.ok(Math.abs(HP.blend(7, { videos: 3, score: 2 }) - (7 * 0.3 + 2 * 0.7)) < 1e-9);
  assert.ok(Math.abs(HP.blend(8, { videos: 1, score: 2 }) - (8 * (1 - 0.7 / 3) + 2 * 0.7 / 3)) < 1e-9);
});

test('kanca menusu gercek veriyi kullanir (kaynak denetimi); DB yoksa bos haritayla calisir', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'services', 'studio.js'), 'utf8');
  assert.ok(src.includes('HookPerf.blend(') && src.includes('${perfHint(channel)}'));
  const HP = require('../services/video/hook-perf');
  assert.equal(HP.scores('ai', { db: { prepare() { throw new Error('no such table: video_perf'); } } }).size, 0);
  assert.ok(Array.isArray(Studio.hookMenu('ai')));
});

test('kancalar ve yorum sorulari: sizdirilmis/yasadisi/kasitli hata iddiasi yok', () => {
  const bad = /(leaked|illegal to know|forbidden tool|deliberate|intentional|syntax error|pray you never)/i;
  for (const h of HookLib.HOOKS) assert.ok(!bad.test(h.pattern) && !bad.test(h.example || ''), h.id);
  for (const b of HookLib.getCunninghamBaits()) assert.ok(!bad.test(b), b);
});

test('meta paketi goreli video yolunda depo kokune yazmaz', () => {
  const r = P.emitForContent(6, { videoUrl: 'v.mp4', topic: 'x' });
  assert.equal(r.success, false); assert.equal(r.skipped, 'VIDEO_PATH_NOT_ABSOLUTE');
  assert.ok(!require('fs').existsSync(require('path').join(process.cwd(), 'metadata.json')));
});
