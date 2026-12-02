'use strict';
const test = require('node:test');
const assert = require('node:assert');
const SQ = require('../services/video/script-quality');

const say = n => `The system checked every request before it acted, and the work number ${n} stayed on this computer the whole time.`;
const sb = () => ({ title: 'How I Built It', lang: 'en', chapters: [
  { title: 'Intro', scenes: [{ say: "In this video, we'll look at the build. " + say(1), visual: { type: 'title', text: 'A' } }, { say: say(2), visual: { type: 'stat', big: '49', small: 'days' } }] },
  { title: 'Core', scenes: [{ say: say(3), visual: { type: 'ai_image', prompt: 'p' } }, { say: 'I developed the secure core, the approval queue for all actions, and a small memory.', visual: { type: 'title', text: 'B' } }] },
] });

test('profil: kanca yalniz sosyal; kisisel/sunum/egitim sozden; belirsizse notr; kullanici acik secimi ustun', () => {
  assert.equal(SQ.profileFor({ channel: 'explains' }), 'social');
  assert.equal(SQ.profileFor({ channel: 'custom', title: 'Annemin doğum günü için video' }), 'personal');
  assert.equal(SQ.profileFor({ channel: 'explains', request: 'toplantı sunumu için' }), 'presentation');
  assert.equal(SQ.profileFor({ channel: 'custom', title: 'Excel tutorial' }), 'explainer');
  assert.equal(SQ.profileFor({ channel: 'custom', title: 'Bahçem' }), 'neutral');
  assert.equal(SQ.profileFor({ channel: 'custom', request: 'YouTube kanalım için' }), 'social');
  assert.equal(SQ.profileFor({ channel: 'explains', explicit: 'personal' }), 'personal');
  assert.equal(SQ.PROFILES.personal.hook, false); assert.equal(SQ.PROFILES.social.hook, true);
});

test('yerel denetim: kalip cumle ve acilis tekrari bulunur', () => {
  const s = sb(); const L = SQ.lint(s, { profile: 'social', recentOpenings: [s.chapters[0].scenes.map(x => x.say).join(' ')] });
  assert.ok(L.some(x => x.kind === 'filler' && /in this video/i.test(x.phrase)));
  assert.ok(L.some(x => x.kind === 'repeated_opening'));
});

test('karsilastirma: yanlis duyulan sozcukler cikar, kisa ve sayili farklar sayilmaz', () => {
  const c = SQ.compare('the approval queue for all actions', 'the crew for all actions');
  assert.ok(c.ratio < 0.9); assert.deepEqual(c.missing, ['approval', 'queue']);
});

test('improve: dolgu temizlenir, zayif bolum ayni sahne sayisiyla yeniden yazilir, yanlis duyulan sahne yeniden ifade edilir; rapor yazilir', async () => {
  const calls = [];
  const json = async (sys, p) => { calls.push(p);
    if (/Score each chapter/.test(p)) return { promise_delivered: false, promise_note: 'title promises speed', chapters: [{ i: 0, score: 8 }, { i: 1, score: 5, problems: ['vague'] }] };
    if (/Rewrite ONLY/.test(p)) return { scenes: [say(30), 'I built a safe core where every action waits for my approval, and added a small memory.'] };
    if (/mishear/.test(p)) return { say: 'A clearer sentence that keeps the same meaning and about the same length for listeners.' };
    return {}; };
  const speak = async t => Buffer.from(t); const transcribe = async b => String(b).replace(/approval queue|action waits for my approval/g, 'crew');
  const r = await SQ.improve(sb(), { profile: 'neutral', json, speak, transcribe });
  assert.doesNotMatch(r.chapters[0].scenes[0].say, /in this video/i, 'dolgu cumlesi silindi');
  assert.equal(r.quality.rewritten.length, 1); assert.equal(r.chapters[1].scenes.length, 2);
  assert.equal(r.chapters[1].scenes[1].visual.type, 'title', 'gorseller korunur');
  assert.equal(r.quality.critic.promise_delivered, false);
  assert.ok(r.quality.listen.flagged.length >= 1); assert.ok(r.quality.rephrased.length >= 1);
  assert.match(calls.find(p => /Score each chapter/.test(p)), /NOT a social media video/);
  assert.match(calls.find(p => /Rewrite ONLY/.test(p)), /No hooks, teasers/);
  assert.equal(r.profile, 'neutral'); assert.match(SQ.summary(r.quality), /baslik vaadi ZAYIF/);
});

test('improve: yeniden yazim sahne sayisini tutturmazsa kabul edilmez; model hata verirse senaryo dokunulmaz', async () => {
  const bad = await SQ.improve(sb(), { profile: 'social', json: async (s, p) => (/Score/.test(p) ? { chapters: [{ i: 1, score: 3 }] } : { scenes: ['only one scene here with enough words to pass the length check ok'] }), listenOn: false });
  assert.equal(bad.quality.rewritten.length, 0);
  const boom = await SQ.improve(sb(), { profile: 'social', json: async () => { throw new Error('x'); }, listenOn: false });
  assert.equal(boom.chapters[1].scenes[1].say, sb().chapters[1].scenes[1].say);
});

test('longform: kanca ve abonelik cagrisi profile bagli; kalite adimi planlamadan once; kapatma degiskeni var', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'services', 'longform.js'), 'utf8');
  assert.match(src, /HOOK \? 'Write the COLD OPEN/); assert.match(src, /no hook, no teasers/);
  assert.match(src, /sb = await this\.quality\(sb, \{ facts, angle, signal \}\);\s*\n\s*if \(visuals !== 'stock'\)/);
  assert.match(src, /MERGEN_SCRIPT_QUALITY === '0'/); assert.match(src, /transcribe\(buf, '\.wav', l \|\| lang, \{ short: false \}\)/);
});

test('improve: yayin kapisinin yasak sozcukleri olan bolum bir kez yeniden yazilir; kural yazar istemlerinde', async () => {
  const Claims = require('../services/revenue/claims');
  const s = sb(); s.chapters[1].scenes[0].say = 'Banks guaranteed the loans and their profits seemed endless, so lending grew every single quarter that year.';
  const prompts = []; const logs = [];
  const r = await SQ.improve(s, { profile: 'neutral', listenOn: false, log: m => logs.push(m), json: async (sys, p) => { prompts.push(p);
    if (/Score/.test(p)) return { chapters: [] };
    return { scenes: ['Banks backed the loans and their earnings seemed endless, so lending grew every single quarter that year.', 'The second scene stays calm and plain with enough words to pass the check.'] }; } });
  const fix = prompts.find(p => /replace disallowed wording/.test(p)); assert.ok(fix, 'yasak sozcuk icin yeniden yazim istendi');
  assert.match(fix, /guaranteed/); assert.ok(fix.includes(Claims.WORDING_RULE), 'kural yeniden yazim isteminde');
  assert.deepEqual(r.quality.claimFixed.map(x => x.chapter), [1]);
  assert.equal(Claims.claims(r.chapters.flatMap(c => c.scenes.map(x => x.say)).join(' ')).length, 0, 'senaryo kapidan gecer');
  assert.ok(!logs.some(m => /UYARI/.test(m)));
  const fs = require('fs'); assert.ok(fs.readFileSync(require('path').join(__dirname, '..', 'services', 'longform.js'), 'utf8').includes("require('./revenue/claims').WORDING_RULE"), 'bolum yazari istemi kurali tasir');
});
