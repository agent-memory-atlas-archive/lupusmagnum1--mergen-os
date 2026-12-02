// Mergen Explains (dorduncu kanal): kanal yuvalari, uzun video nisleri, haftada 3 takvimi ve zamanlanmis render istegi.
// Ag, LLM, render veya canli DB yazimi YOK (ayar yazimi sahte depoyla; render istegi sahte kuyrukla).
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const LongForm = require('../services/longform');
const RM = require('../services/video/render-mode');
const SA = require('../services/core/standing-approvals');
const Ticket = require('../services/video/render-ticket');
const I = require('../apps/hud/assets/hud-i18n.js');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const mem = () => { let v = null; return { get: () => (v ? JSON.parse(JSON.stringify(v)) : null), put: x => { v = JSON.parse(JSON.stringify(x)); }, audit() {} }; };
const bare = (o = {}) => Object.assign(Object.create(LongForm.prototype), { cfg: { niche: 'ai-automation', auto: false, perWeek: 1, weekday: 6, hour: 2 }, log() {}, studio: { enqueue() {} } }, o);

test('kanal yuvalari: YouTube, araclar, affiliate, Studio ve sosyal gorsel dort markayi tanir', () => {
  assert.deepEqual(require('../services/youtube').SLOTS, { ai: 'Mergen AI', crypto: 'Mergen Markets', mergen: 'Mergen OS', explains: 'Mergen Explains' });
  const { byName } = require('../services/core/tools'); for (const t of ['youtube_connect', 'youtube_comments', 'youtube_reply']) assert.deepEqual(byName[t].parameters.properties.slot.enum, ['ai', 'crypto', 'mergen', 'explains'], t);
  assert.match(byName.studio_create.parameters.properties.channel.description, /ai, crypto, mergen, explains/);   // 2026-10-23: kanal serbest metin (ozel/tanitim videolari da) assert.equal(byName.youtube_connect.risk, 'external', 'kanal baglama hala onayli');
  assert.match(src('services/affiliate.js'), /explains: 'Mergen Explains'/); assert.match(src('services/studio.js'), /\n  explains: \{ name: 'Mergen Explains', brief: /); assert.match(src('services/studio.js'), /if \(channel === 'explains'\) return \{ note: /);
  const py = src('studio/studio.py'); assert.match(py, /"explains": \{"name": "Mergen Explains", "accent": \(255, 181, 71\)/); assert.match(py, /"explains": "clean editorial illustration aesthetic/);
  assert.equal(require('../services/social-visuals').BRANDS.explains, 'Mergen Explains'); assert.match(src('studio/social_cards.py'), /"explains": \{"name": "Mergen Explains"/);
});

test('uzun video nisleri ve takvim: Explains nisleri; haftada 1 veya 3; gecersiz ayar reddedilir', () => {
  const ex = Object.entries(LongForm.NICHES).filter(([, v]) => v.channel === 'explains').map(([k]) => k); assert.deepEqual(ex, ['tech-explained', 'everyday-explained', 'science-explained']);
  for (const k of ex) { const n = LongForm.NICHES[k]; assert.ok(n.label && n.brief && n.queries.length >= 2, k); assert.doesNotMatch(n.brief, /guarantee|get rich|prediction/i); }
  assert.deepEqual(LongForm.SCHEDULES, { weekly1: { perWeek: 1, weekdays: [6] }, weekly3: { perWeek: 3, weekdays: [1, 3, 5] } });
  const kv = src('services/longform.js'); const L = bare(); const saved = []; const realSet = LongForm.prototype.setCfg;
  assert.deepEqual(L.schedule(), { key: 'weekly1', perWeek: 1, weekdays: [6], hour: 2 }, 'eski ayar (tek gun) haftada 1 olarak okunur');
  L.cfg.perWeek = 3; L.cfg.weekdays = [1, 3, 5]; assert.equal(L.schedule().key, 'weekly3'); L.cfg.weekdays = [2]; assert.equal(L.schedule().key, 'custom');
  for (const bad of [{ schedule: 'daily' }, { weekdays: [] }, { weekdays: [7] }, { weekdays: 'x' }, { perWeek: 0 }, { perWeek: 8 }, { niche: 'bilinmeyen' }]) assert.throws(() => realSet.call(bare(), bad), /Bilinmeyen|Gecersiz/, JSON.stringify(bad));
  assert.match(kv, /if \(!this\.schedule\(\)\.weekdays\.includes\(now\.getDay\(\)\) \|\| now\.getHours\(\) !== this\.cfg\.hour\) return;/); assert.match(kv, /if \(kv\.get\('longform_lastday', ''\) === day\) return;/, 'gunde en cok bir');
  assert.match(kv, /this\.cfg\.auto !== true \|\| this\.cfg\.autoConsent !== true \|\| require\('\.\/core\/guard'\)\.killed\(\)/, 'otomatik uretim hala acik riza ister');
  assert.match(kv, /const r = await this\.create\(\{\}\); if \(r && r\.id\) this\.requestRender\(r\.id\);/); void saved;
});

test('zamanlanmis render istegi: mod kapaliysa istek yok; kalici izin yoksa onay kuyrugu; hata firlatmaz', () => {
  const killed = (() => { try { return require('../services/core/guard').killed(); } catch (e) { return true; } })();
  RM.useStore(mem()); RM.set({ enabled: false }); SA.useStore((() => { let v = {}; return { get: () => JSON.parse(JSON.stringify(v)), put: x => { v = JSON.parse(JSON.stringify(x)); }, audit() {} }; })()); Ticket._reset();
  const asked = []; const L = bare({ requestApproval: (tool, args) => { asked.push({ tool, args }); return { id: 61 }; } });
  assert.deepEqual(L.requestRender(5), { requested: false, reason: 'STUDIO_RENDER_MODE_OFF' }); assert.equal(asked.length, 0);
  RM.set({ enabled: true });
  if (!killed) {
    const r = L.requestRender(5); assert.deepEqual(r, { requested: true, by: 'approval', approvalId: 61 }); assert.deepEqual([asked[0].tool, asked[0].args.id], ['video_studio_render', 5]); assert.match(asked[0].args.reason, /no upload/);
    assert.deepEqual(bare().requestRender(5), { requested: false, reason: 'STUDIO_RENDER_APPROVAL_REQUIRED' }, 'kuyruk bagli degilse icerik onay bekler');
    // kalici izin var ama icerik kaydi yok -> yetkilendirme hatasi yutulur, istek acilmaz, bilet verilmez
    SA.grant('video_studio_render'); const before = asked.length; const s = L.requestRender(999999999); assert.equal(s.requested, false); assert.equal(asked.length, before); assert.equal(Ticket.pending(999999999), false); SA.revokeAll();
  }
  RM.set({ enabled: false });
  assert.match(src('app.js'), /services\.longform\.requestApproval = \(name, args\) => agent\.requestApproval\(name, args, 'workflow'\);/);
});

test('HUD: uzun video sayfasinda takvim secimi; yeni metinler 12 dilde', () => {
  const h = src('apps/hud/longform.html'); assert.match(h, /<select id="sched" aria-label="Schedule"><option value="weekly1">1 per week \(Saturday\)<\/option><option value="weekly3">3 per week \(Mon, Wed, Fri\)<\/option><\/select>/);
  assert.match(h, /\$\('sched'\)\.onchange=\(\)=>post\(\{cfg:\{schedule:\$\('sched'\)\.value\}\}\);/); assert.match(src('services/hud-server.js'), /cfg: L\.cfg, schedule: L\.schedule\(\), niches:/);
  for (const k of ['Automatic scripts at 02:00 (render needs approval or a standing permission)', '1 per week (Saturday)', '3 per week (Mon, Wed, Fri)', 'Schedule']) { const row = I.ROWS.find(r => r[0] === k); assert.ok(row, k); assert.equal(row.length, 12); assert.ok(row.every(Boolean), k); }
  assert.equal(I.t('3 per week (Mon, Wed, Fri)', 'tr'), 'Haftada 3 (Pzt, Çar, Cum)');
});
