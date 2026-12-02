// HUD gorunum modlari v2: Focus / Quiet / Review yerlesimi de degistirir; etkin mod her zaman gorunur. Yalniz gorunum.
// Tarayici veya DOM yok; stil ve betik kaynagi okunur.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const P = require('../apps/hud/assets/hud-prefs.js');
const HUD = path.join(__dirname, '..', 'apps', 'hud');
const read = f => fs.readFileSync(path.join(HUD, f), 'utf8');
const CSS = read('assets/hud-vnext.css'), VN = read('assets/hud-vnext.js');
const DEVSTART = '/* ================= Developer gorunumu', END = '/* hud-tokens:light:begin';
const DEV = CSS.slice(CSS.indexOf(DEVSTART), CSS.indexOf(END));

test('modlar: bes mod, varsayilan normal; Focus / Quiet / Review yalniz vurgu degistirir (yerlesim degisikligi 2026-10-10 geri alindi)', () => {
  assert.deepEqual(P.SCHEMA.view, { values: ['normal', 'focus', 'quiet', 'review', 'developer'], def: 'normal' });
  assert.deepEqual([P.VIEW_HELP.normal, P.VIEW_HELP.quiet], ['Standard HUD layout.', 'Hides the news ticker and softens glows.']); assert.match(P.VIEW_HELP.focus, /^Highlights Daily Briefing/); assert.match(P.VIEW_HELP.review, /^Highlights Video Studio/);
  assert.match(P.DISPLAY_ONLY, /does not change scheduler, agents, trading or notifications/);
  assert.ok(!CSS.includes('Gorunum modlari v2'), 'yerlesim degistiren bolum kaldirildi'); assert.ok(CSS.indexOf(DEVSTART) > 0 && CSS.indexOf(END) > CSS.indexOf(DEVSTART));
  for (const v of ['focus', 'quiet', 'review']) { assert.doesNotMatch(CSS, new RegExp('body\\.hx-v-' + v + ' \\.stage\\{grid-template-columns'), v + ': sutun duzeni degismez'); assert.doesNotMatch(CSS, new RegExp('body\\.hx-v-' + v + '[^{}]*(section\\[aria-label|#orb|#metrics)[^{}]*\\{display:none'), v + ': kart gizlenmez'); }
  assert.match(VN, /if \(tag\) \{ tag\.hidden = prefs\.view === 'normal'; tag\.textContent = T\('VIEW · ' \+ prefs\.view\.toUpperCase\(\)\); \}/, 'mod etiketi Normal modda gizli');
});

test('Developer gorunumu: uc bolme, yesil vurgu; yalniz gorunum (arac calistirmaz, izin degistirmez); onay kuyrugu ve komut satiri gizlenmez', () => {
  assert.match(P.VIEW_HELP.developer, /Three panes/); assert.deepEqual(P.SCHEMA.devAuto, { values: [true, false], def: true });
  assert.match(DEV, /body\.hx-v-developer \.hx-devdeck\{flex:1;min-height:0;grid-template-columns:minmax\(0,1fr\) minmax\(0,\.8fr\) minmax\(0,1\.1fr\)/, 'genis ekranda uc bolme');
  assert.match(DEV, /body\.hx-v-developer \.hx-viewtag\{color:var\(--hx-green\)/); assert.match(DEV, /\.hx-devdeck\{display:none\}/, 'diger modlarda gorunmez');
  for (const keep of ['#qBtn', '.cmd', '#hxHealth', '.agents']) assert.doesNotMatch(DEV, new RegExp(keep.replace(/[.#]/g, '\\$&') + '[^{}]*\\{display:none'), keep);
  assert.doesNotMatch(DEV, /#[0-9a-fA-F]{3,6}\b|rgba?\(\d/, 'sabit renk yok (belirtec)');
  const a = VN.indexOf('// ---------------- Developer gorunumu'), b = VN.indexOf('// ---------------- Mergen Code'); /* kod motoru bolumu ayri: tests/mergen-code.test.js */ const code = VN.slice(a, b); assert.ok(a > 0 && b > a);
  for (const bad of ['fetch(', "method: 'POST'", 'postJSON', '/approve', 'requestApproval', 'innerHTML = data', 'eval(']) assert.ok(!code.includes(bad), bad);
  assert.deepEqual([...code.matchAll(/getJSON\('([^']+)'\)/g)].map(m => m[1]).sort(), ['/api/devops/repo', '/api/messages?channel=hud&limit=20', '/api/operator/cost'], 'yalniz uc salt-okunur uc (K7: gunluk harcama ozeti)');
  assert.match(code, /esc\(m\.text\)/); assert.match(code, /esc\(x\.text\)/, 'mesaj ve gunluk metni HTML olarak yorumlanmaz');
  assert.match(code, /if \(prefs\.devAuto !== true \|\| prefs\.view === 'developer' \|\| Date\.now\(\) < deck\.suppressUntil \|\| innerWidth <= 1020\) return;/, 'otomatik gecis tercihe, bekleme suresine ve genis ekrana bagli');
  assert.match(code, /function deckLeave\(\) \{ deck\.suppressUntil = Date\.now\(\) \+ 10 \* 60 \* 1000;/, 'geri donunce 10 dakika otomatik gecis yok');
});

test('kod sinyali: kod blogu, kod bicimi ve acik kod istegi; gundelik mesajlar tetiklemez; yalniz kod/dosya araclari', () => {
  const yes = ['Can you write a function that sorts users?', '```js\nconst a=1\n```', 'fix the bug in the login module', 'const x = require("fs");', 'Bu kodu d\u00fczelt l\u00fctfen', 'bir fonksiyon yaz', 'function run(a){ return a }', 'I get a syntax error here', 'hata ay\u0131kla', 'please review this code'];
  const no = ['G\u00fcnayd\u0131n, bug\u00fcn ne var?', 'What is on my calendar today?', 'Mergen AI i\u00e7in k\u0131sa video haz\u0131rla', 'How does GPS work?', 'review my day', 'write an email to Ali', 'Takvime toplant\u0131 ekle (yar\u0131n)', 'fix my schedule for tomorrow', 'Write a short script for a video about AI', 'kodlama kursu \u00f6ner', '', 'ok'];
  for (const s of yes) assert.equal(P.codeSignal(s), true, s); for (const s of no) assert.equal(P.codeSignal(s), false, s); assert.equal(P.codeSignal(null), false); assert.equal(P.codeSignal('x'.repeat(20001)), false);
  assert.deepEqual(P.CODE_TOOLS, ['self_improve', 'self_merge', 'file_write', 'run_powershell', 'pcuse_apply_edit', 'skill_factory_draft']);
  assert.deepEqual([P.toolSignal('12:00:01 [ARAC] file_write'), P.toolSignal('[ARAC] self_improve'), P.toolSignal('[ARAC] youtube_stats'), P.toolSignal('[STUDIO] render'), P.toolSignal(null)], [true, true, false, false, false]);
});
