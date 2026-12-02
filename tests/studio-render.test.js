// Studio / uzun video hatlarinin yerel render moduna baglanmasi: onaya bagli tek seferlik render bileti, yetkilendirme, kapilar.
// Gercek seslendirme, render, ffmpeg, ag veya canli DB yazimi YOK (sahte mod deposu, sahte icerik okuyucu, gecici dizin).
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');
const Ticket = require('../services/video/render-ticket');
const SR = require('../services/video/studio-render');
const RM = require('../services/video/render-mode');
const Gate = require('../services/video/render-gate');
const SA = require('../services/core/standing-approvals');
const ROOT = path.join(__dirname, '..');
const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const mem = () => { let v = null; return { get: () => (v ? JSON.parse(JSON.stringify(v)) : null), put: x => { v = JSON.parse(JSON.stringify(x)); }, audit() {} }; };
const SB = o => JSON.stringify({ title: 'One small automation at a time', scenes: [{ say: 'Small local automations save real time.', visual: { type: 'title', text: 'Automations' } }], ...o });
const ROW = (o = {}) => ({ id: 12, title: 'One small automation at a time', channel: 'ai', niche: 'STUDIO_AI', script: 'Small local automations save real time when every step is easy to check.', storyboard: SB(), status: 'awaiting_approval', ...o });
function env({ enabled = true, dailyLimit = 6, used = 0, row = ROW(), killed = false } = {}) {
  RM.useStore(mem()); RM.set({ enabled, dailyLimit }); for (let i = 0; i < used; i++) RM.noteStart(); Ticket._reset(); const queued = [], marked = [];
  const deps = { contentRow: i => (row && row.id === i ? row : null), killed: () => killed, markQueued: i => { marked.push(i); return () => {}; } };
  return { deps, queued, marked, studio: { enqueue: i => queued.push(i) }, code: fn => { try { fn(); return 'OK'; } catch (e) { return e.code; } } };
}

test('bilet: tek kullanim, storyboard ozetine bagli, sureli, yalniz izinli verenler; isaret dosyasi is klasorune', () => {
  let now = 1000; Ticket._reset(() => now);
  for (const bad of [{}, { contentId: 0, storyboard: 'x', by: 'hud' }, { contentId: 5, storyboard: ' ', by: 'hud' }]) assert.throws(() => Ticket.issue(bad), /RENDER_TICKET_SCOPE_REQUIRED/);
  for (const by of [undefined, 'agent', 'workflow']) assert.throws(() => Ticket.issue({ contentId: 5, storyboard: 'sb', by }), /RENDER_TICKET_ISSUER_REQUIRED/, String(by));
  const t = Ticket.issue({ contentId: 5, storyboard: 'sb', by: 'approval' }); assert.equal(t.storyboardHash, Ticket.storyboardHash('sb')); assert.equal(Ticket.pending(5), true); assert.equal(Ticket.status().pending, 1);
  const r = Ticket.redeem(5, 'sb'); assert.match(r.secret, /^[0-9a-f]{48}$/); assert.equal(r.by, 'approval'); assert.equal(Ticket.redeem(5, 'sb'), null, 'ikinci kullanim yok'); assert.equal(Ticket.pending(5), false);
  Ticket.issue({ contentId: 6, storyboard: 'sb', by: 'hud' }); assert.equal(Ticket.redeem(6, 'sb degisti'), null, 'onaydan sonra degisen storyboard'); assert.equal(Ticket.redeem(6, 'sb'), null, 'gecersiz deneme bileti yakar');
  Ticket.issue({ contentId: 7, storyboard: 'sb', by: 'standing' }); now += Ticket.TTL_MS; assert.equal(Ticket.redeem(7, 'sb'), null, 'suresi dolmus'); assert.equal(Ticket.redeem(99, 'sb'), null);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-ticket-')); const job = path.join(dir, 'job.json'); fs.writeFileSync(job, '{"a":1}');
  assert.throws(() => Ticket.writeMarker(dir, job, null), /RENDER_TICKET_REQUIRED/);
  const m = Ticket.writeMarker(dir, job, { contentId: 8, secret: 'a'.repeat(48) }); assert.deepEqual(Object.keys(m).sort(), ['contentId', 'expiresAt', 'jobHash', 'ticketHash', 'ticketVersion']); assert.ok(!JSON.stringify(m).includes('a'.repeat(48)), 'gizli deger diske yazilmaz');
  assert.ok(fs.existsSync(path.join(dir, Ticket.MARKER))); Ticket.clearMarker(dir); assert.ok(!fs.existsSync(path.join(dir, Ticket.MARKER))); Ticket.clearMarker(dir);
  fs.rmSync(dir, { recursive: true, force: true }); Ticket._reset();
});

test('Python dogrulamasi: gizli deger + isaret + is dosyasi ozeti + sure; biri eksikse seslendirme kapali', t => {
  let py = null; try { py = require('../services/core/paths').venvPy('studio'); } catch (e) {} if (!py || !fs.existsSync(py)) { t.skip('Studio Python ortami yok'); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-ticket-py-')); const job = path.join(dir, 'job.json'); fs.writeFileSync(job, '{"title":"x"}'); const secret = 'b'.repeat(48);
  Ticket._reset(); Ticket.writeMarker(dir, job, { contentId: 9, secret });
  const code = 'import sys, json, render_ticket as rt\njob, d, s = sys.argv[1], sys.argv[2], sys.argv[3]\nr = {"ok": rt.check(job, d, env={rt.ENV: s}), "noenv": rt.check(job, d, env={}), "wrong": rt.check(job, d, env={rt.ENV: "c" * 48}), "short": rt.check(job, d, env={rt.ENV: "b" * 8}), "late": rt.check(job, d, env={rt.ENV: s}, now=4102444800)}\nopen(job, "w").write("{}")\nr["changed"] = rt.check(job, d, env={rt.ENV: s})\nimport os\nos.remove(os.path.join(d, rt.MARKER))\nr["nomarker"] = rt.check(job, d, env={rt.ENV: s})\nprint(json.dumps(r))';
  const out = JSON.parse(cp.execFileSync(py, ['-B', '-c', code, job, dir, secret], { cwd: path.join(ROOT, 'studio'), encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } }));
  assert.deepEqual(out, { ok: true, noenv: false, wrong: false, short: false, late: false, changed: false, nomarker: false });
  fs.rmSync(dir, { recursive: true, force: true });
});

test('yetkilendirme: mod, kill switch, gunluk tavan, icerik durumu, dil ve iddia denetimi; gecerliyse bilet + sayac + kuyruk', () => {
  const C = (o, id = 12) => { const e = env(o); return e.code(() => SR.authorize(id, { by: 'approval', enqueue: e.studio.enqueue }, e.deps)); };
  assert.equal(C({ enabled: false }), 'STUDIO_RENDER_MODE_OFF'); assert.equal(C({ killed: true }), 'KILL_SWITCH_ACTIVE'); assert.equal(C({ dailyLimit: 2, used: 2 }), 'STUDIO_RENDER_DAILY_LIMIT');
  assert.equal(C({ row: null }), 'STUDIO_RENDER_CONTENT_NOT_FOUND'); assert.equal(C({}, 'x'), 'STUDIO_RENDER_CONTENT_NOT_FOUND'); assert.equal(C({ row: ROW({ storyboard: '' }) }), 'STUDIO_RENDER_CONTENT_NOT_FOUND'); assert.equal(C({ row: ROW({ storyboard: 'not json' }) }), 'STUDIO_RENDER_CONTENT_NOT_FOUND');
  for (const s of ['queued', 'rendering', 'ready', 'published', 'qc']) assert.equal(C({ row: ROW({ status: s }) }), 'STUDIO_RENDER_STATE_INVALID', s);
  assert.equal(C({ row: ROW({ script: 'Bu senaryo Türkçe yazıldı.' }) }), 'VIDEO_LOCALE_NOT_SUPPORTED'); assert.equal(C({ row: ROW({ title: 'Guaranteed income with one loop' }) }), 'VIDEO_CLAIM_SAFETY_FAILED');
  const e = env(); assert.equal(e.code(() => SR.authorize(12, { by: 'agent', enqueue: e.studio.enqueue }, e.deps)), 'STUDIO_RENDER_APPROVAL_REQUIRED'); assert.equal(e.code(() => SR.authorize(12, { by: 'hud' }, e.deps)), 'STUDIO_RENDER_UNAVAILABLE'); assert.equal(Ticket.pending(12), false);
  for (const status of SR.RENDERABLE) { const ok = env({ row: ROW({ status }) }); const a = SR.authorize(12, { by: 'hud', enqueue: ok.studio.enqueue }, ok.deps);
    assert.deepEqual([a.state, a.code, a.contentId, a.format, a.authorizedBy, a.upload, a.publicPublish], ['queued', 'STUDIO_RENDER_QUEUED', 12, 'short', 'hud', false, false], status); assert.deepEqual([ok.queued, ok.marked, RM.usedToday(), Ticket.pending(12)], [[12], [12], 1, true]); }
  const long = env({ row: ROW({ storyboard: SB({ format: 'long', chapters: [] }) }) }); assert.equal(SR.authorize(12, { by: 'approval', enqueue: long.studio.enqueue }, long.deps).format, 'long');
});

test('arac: yalniz onay karari veya kalici izinle calisir; kalici izin gunluk tavanli (varsayilan 6, en cok 20); eski deneme hatti araci yok', () => {
  const e = env(); const run = ctx => e.code(() => SR.run({ id: 12 }, ctx, e.deps));
  assert.equal(run({ services: { studio: e.studio } }), 'STUDIO_RENDER_APPROVAL_REQUIRED', 'onaysiz cagri'); assert.equal(run({ approved: true, services: {} }), 'STUDIO_RENDER_UNAVAILABLE'); assert.deepEqual(e.queued, []);
  assert.equal(SR.run({ id: 12 }, { approved: true, services: { studio: e.studio } }, e.deps).authorizedBy, 'approval');
  const s = env(); assert.equal(SR.run({ id: 12 }, { approved: true, standing: true, services: { studio: s.studio } }, s.deps).authorizedBy, 'standing');
  const { byName } = require('../services/core/tools'); const t = byName.video_studio_render; assert.ok(t); assert.equal(t.risk, 'write'); assert.ok(!t.internalOnly, 'ajan/workflow isteyebilir; calismasi onaya baglidir'); assert.deepEqual(t.parameters.required, ['id', 'reason']);
  assert.equal(byName.create_video, undefined, 'create_video emekli'); assert.ok(!fs.existsSync(path.join(ROOT, 'services', 'video-factory.js'))); assert.doesNotMatch(src('app.js'), /video-factory|videoFactory/); assert.doesNotMatch(src('services/crew.js'), /create_video/);
  const c = SA.classify('video_studio_render'); assert.deepEqual([c.grantable, c.irreversible, c.defaultLimit, c.maxLimit, c.phrase], [true, false, 6, 20, null]);
  assert.equal(SA.classify('video_canary_render').reason, 'UNKNOWN_TOOL', 'eski deneme hatti araci yok'); assert.equal(SA.classify('youtube_publish').grantable, false, 'yayin kalici izne kapali');
  SA.useStore((() => { let v = {}; return { get: () => JSON.parse(JSON.stringify(v)), put: x => { v = JSON.parse(JSON.stringify(x)); }, audit() {} }; })());
  assert.throws(() => SA.grant('video_studio_render', { dailyLimit: 21 }), /STANDING_LIMIT_INVALID/); assert.equal(SA.grant('video_studio_render').dailyLimit, 6);
  for (let i = 0; i < 6; i++) assert.equal(SA.take('video_studio_render'), true); assert.equal(SA.take('video_studio_render'), false, 'gunluk tavan'); assert.equal(SA.take('video_studio_render', { killed: true }), false); SA.revokeAll();
  assert.deepEqual([RM.LIMITS.defaultDaily, RM.LIMITS.maxDaily], [6, 20]);
});

test('kapilar: mod kapaliyken her sey eskisi gibi engelli; mod acikken yalniz senaryo ve onay adimlari ilerler, render bilet ister; kod kapilari kapali', () => {
  const PF = require('../services/core/content-preflight'); const killedNow = (() => { try { return require('../services/core/guard').killed(); } catch (e) { return true; } })();
  RM.useStore(mem()); RM.set({ enabled: false }); assert.equal(SR.modeOn(), false);
  for (const entry of Gate.ENTRY_POINTS) assert.equal(Gate.check({ entry }).allowed, false, entry); assert.equal(PF.narrationCapability().available, false);
  RM.set({ enabled: true });
  if (!killedNow) {
    assert.equal(SR.modeOn(), true); for (const entry of Gate.LOCAL_MODE_ENTRIES) assert.deepEqual([Gate.check({ entry }).allowed, Gate.check({ entry }).code, Gate.check({ entry }).renderNeedsTicket], [true, 'VIDEO_LOCAL_RENDER_MODE', true], entry);
    for (const entry of Gate.ENTRY_POINTS.filter(x => !Gate.LOCAL_MODE_ENTRIES.includes(x))) assert.equal(Gate.check({ entry }).allowed, false, entry);
    assert.deepEqual(PF.narrationCapability().providers, ['kokoro_local']);
  }
  assert.deepEqual(Gate.ENTRY_POINTS.filter(x => !Gate.LOCAL_MODE_ENTRIES.includes(x)), ['studio.render', 'content.render', 'tool.content_render'], 'render girisi mod listesinde degil');
  assert.equal(Gate.check({ entry: 'video_factory.start' }).allowed, false); assert.equal(Gate.check({ entry: 'bilinmeyen' }).allowed, false); RM.set({ enabled: false });
  assert.equal(Gate.REAL_RENDER_ENABLED, true); assert.doesNotMatch(src('studio/studio.py'), /canary|_CANARY|import voice as mv/, 'eski deneme hatti ve Kokoro video dali yok');
  const st = src('services/studio.js');
  assert.match(st, /const ticket = require\('\.\/video\/studio-render'\)\.modeOn\(\) \? Ticket\.redeem\(Number\(id\), c\.storyboard\) : null;\n    if \(!hasUserAudio && !ticket && \(!voiceGate\.allowed \|\| !cap\.available \|\| !narrGate\.allowed\)\) \{/, 'bilet yoksa erteleme aynen gecerli');
  assert.match(st, /if \(ticket\) Ticket\.writeMarker\(dir, jf, ticket\); else Ticket\.clearMarker\(dir\);/); assert.match(st, /\.\.\.\(ticket \? \{ \[Ticket\.ENV\]: ticket\.secret, \.\.\.\(require\('\.\/kokoro-runtime'\)\.modelDir\(\) \? \{ KOKORO_DIR: require\('\.\/kokoro-runtime'\)\.modelDir\(\) \} : \{\}\) \} : \{\}\)/, 'gizli deger ve model koku yalniz biletli render alt surecine verilir');
  assert.match(st, /if \(require\('\.\/video\/studio-render'\)\.modeOn\(\)\) \{ db\.prepare\("UPDATE content SET status='awaiting_approval' WHERE id=\?"\)/, 'studio.create mod acikken kuyruga almaz');
  const py = src('studio/studio.py'); assert.match(py, /^_TICKET = False$/m); assert.match(py, /    if _TICKET is not True:\n        log\("seslendirme engellendi:", voice\)\n        raise RuntimeError\(VOICE_NARRATION_BLOCK\)\n    if voice == "mergen"/);
  assert.match(py, /NARRATION_ENGINE_MISSING: video sesi yalniz Supertonic/); assert.match(py, /import render_ticket\n        _TICKET = render_ticket\.check\(sys\.argv\[2\], sys\.argv\[3\]\)/); assert.match(src('studio/longform.py'), /S\._TICKET = render_ticket\.check\(sys\.argv\[2\], sys\.argv\[3\]\)/);
  assert.doesNotMatch(src('studio/render_ticket.py'), /urllib|requests|socket|subprocess/);
  for (const f of ['services/video/render-ticket.js', 'services/video/studio-render.js']) for (const bad of ['child_process', 'spawn(', 'fetch(', 'http']) assert.ok(!src(f).split('\n').filter(l => !l.trim().startsWith('//')).join('\n').includes(bad), f + ' ' + bad);
});

test("content_render Studio'ya gider: eski kisa video hatti (canary) yok; fikrin basligi konu, nisi kanal", () => {
  const tools = src('services/core/tools.js'); const i = tools.indexOf("name: 'content_render'"); const body = tools.slice(i, tools.indexOf("name: 'studio_create'"));
  assert.ok(i > 0); assert.doesNotMatch(body, /auto-render|video_canary_render|content\.render\(/, 'eski yollar cagrilmaz');
  assert.match(body, /c\.services\.studio\.create\(\{ channel, topic: /); assert.match(body, /AI_AUTOMATION: 'ai', FINANCE_CRYPTO: 'crypto'/); assert.match(body, /PF\.forVideo\(/, 'on kontrol Studio cagrisindan once');
  assert.doesNotMatch(src('services/video/studio-render.js'), /require\('\.\/auto-render'\)/, 'dil denetimi kendi modulunde');
  assert.match(src('services/content-engine.js'), /language = 'en' \}\)/, 'icerik plani varsayilan olarak Ingilizce');
});

test("HUD 'Render'i onayla': onay kuyruguna kapanmis kayit yazilir, bilet onay no tasir (yayin koken kaydi kurulabilir); basarisiz istek kayit yazmaz; kalici izin STANDING_GRANT; yayin yine birebir onay", () => {
  const rec = []; const e = env(); const a = SR.authorize(12, { by: 'hud', enqueue: e.studio.enqueue }, { ...e.deps, recordHud: id => { rec.push(id); return 321; } });
  assert.equal(a.authorizedBy, 'hud'); assert.deepEqual(rec, [12]); const t = Ticket.redeem(12, ROW().storyboard); assert.deepEqual([t.by, t.approvalId], ['approval', 321]);
  const bad = env({ row: ROW({ script: 'Bu senaryo Türkçe yazıldı.' }) }); assert.equal(bad.code(() => SR.authorize(12, { by: 'hud', enqueue: bad.studio.enqueue }, { ...bad.deps, recordHud: id => { rec.push(id); return 1; } })), 'VIDEO_LOCALE_NOT_SUPPORTED'); assert.equal(rec.length, 1, 'denetimden gecmeyen istek kayit birakmaz');
  // Kullanici karari (2026-10-17): kalici izinli render da kayda gecer (STANDING_GRANT); yayin yine her video icin birebir onay
  const st = env(); const kinds = []; const sr = SR.run({ id: 12 }, { approved: true, standing: true, services: { studio: st.studio } }, { ...st.deps, recordHud: (id, kind) => { kinds.push([id, kind]); return 654; } });
  assert.equal(sr.authorizedBy, 'standing'); assert.deepEqual(kinds, [[12, 'standing']]); const ts = Ticket.redeem(12, ROW().storyboard); assert.deepEqual([ts.by, ts.approvalId], ['approval', 654]);
  const SA = require('../services/core/standing-approvals'); assert.equal(SA.classify('youtube_publish').grantable, false, 'yayin kalici izne kapali kalir'); assert.equal(SA.classify('youtube_publish').reason, 'EXACT_APPROVAL_ONLY');
  const { db } = require('../services/core/db'); const id = SR.recordHudApproval(77); const row = db.prepare('SELECT tool, args, channel, status, result, decided_ts FROM approvals WHERE id=?').get(id);
  assert.deepEqual([row.tool, JSON.parse(row.args).id, row.channel, row.status, row.result], ['video_studio_render', 77, 'hud', 'done', 'HUD_CONFIRMED']); assert.ok(row.decided_ts, 'karar zamani');
  const r2 = db.prepare('SELECT channel, status, result FROM approvals WHERE id=?').get(SR.recordHudApproval(78, 'standing')); assert.deepEqual([r2.channel, r2.status, r2.result], ['standing', 'done', 'STANDING_GRANT']);
});

test('video hatti P1: olusturma bitince tek render yolu - kalici izin varsa sira, yoksa TEK onay istegi; bekleyen varsa ikincisi yok; mod kapali/kill switch acikken istek yok', async () => {
  const asked = []; const ctx = st => ({ requestApproval: (t, a) => { asked.push([t, a]); return { id: 501 }; }, services: { studio: st } });
  let e = env(); const no = { take: () => false }, yes = { take: () => true };
  let r = SR.afterCreate(12, ctx(e.studio), { ...e.deps, pending: () => ({}), standing: no });
  assert.deepEqual([r.state, r.approvalId], ['awaiting_approval', 501]); assert.match(r.message, /Onaylar #501/); assert.equal(asked.length, 1); assert.equal(asked[0][0], 'video_studio_render'); assert.equal(asked[0][1].id, 12); assert.match(asked[0][1].reason, /^Render: /);
  r = SR.afterCreate(12, ctx(e.studio), { ...e.deps, pending: () => ({ 12: 77 }), standing: yes }); assert.deepEqual([r.state, r.approvalId, asked.length], ['awaiting_approval', 77, 1], 'bekleyen istek varken ikincisi acilmaz, kalici izin harcanmaz');
  e = env(); r = SR.afterCreate(12, ctx(e.studio), { ...e.deps, pending: () => ({}), standing: yes, recordHud: () => 9 });
  assert.deepEqual([r.state, r.via, e.queued, asked.length], ['queued', 'standing', [12], 1], 'kalici izinle dogrudan sira; onay istegi yok');
  e = env({ enabled: false }); r = SR.afterCreate(12, ctx(e.studio), { ...e.deps, pending: () => ({}), standing: yes }); assert.equal(r.state, 'mode_off'); assert.deepEqual(e.queued, []);
  e = env({ killed: true }); assert.equal(SR.afterCreate(12, ctx(e.studio), { ...e.deps, pending: () => ({}), standing: yes }).state, 'blocked');
  e = env({ row: ROW({ script: 'Bu senaryo Türkçe yazıldı.' }) }); r = SR.afterCreate(12, ctx(e.studio), { ...e.deps, pending: () => ({}), standing: no }); assert.equal(r.state, 'error'); assert.match(r.message, /VIDEO_LOCALE_NOT_SUPPORTED/); assert.equal(asked.length, 1);
  e = env(); assert.equal(SR.afterCreate(12, {}, { ...e.deps, pending: () => ({}), standing: no }).state, 'not_submitted'); assert.equal(SR.afterCreate('x', {}), null);
  e = env(); const w = await SR.withRender(Promise.resolve({ id: 12, title: 'T', status: 'awaiting_approval', next: 'eski not' }), ctx(e.studio), { ...e.deps, pending: () => ({}), standing: no });
  assert.equal(w.next, undefined, 'modele eski "araci cagir" notu gitmez'); assert.equal(w.render.state, 'awaiting_approval');
  const plain = { id: 3, queue: 1 }; assert.equal(await SR.withRender(Promise.resolve(plain), {}), plain, 'mod kapaliyken studio sonucu aynen');
  const tools = src('services/core/tools.js'); for (const n of ['studio_create', 'longform_create', 'content_render']) { const i = tools.indexOf(`name: '${n}'`); assert.ok(tools.slice(i, tools.indexOf('{ name:', i + 10)).includes("require('../video/studio-render').withRender("), n); }
});
