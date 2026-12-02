// Voice activation stabilization: icerik on kontrolu (maliyet kapisi) ve Trend Radar'in video adaylarini erken ertelemesi.
// Gecici DB; ag yok; LLM/Studio/alt surec sahte ve sayacli. Gercek sentez, render veya yayin yok.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const http = require('http');
const cp = require('child_process');
const { db } = require('../services/core/db');
require('../services/content-engine');
const PF = require('../services/core/content-preflight');
const VP = require('../services/voice/policy');
const guard = require('../services/core/guard');
const costGuard = require('../services/operator/cost-guard');
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

// Sayaclar: alt surec, ag, LLM, studio
const n = { proc: 0, fetch: 0 }; const origCp = {};
for (const k of ['spawn', 'execFile', 'exec', 'spawnSync', 'execFileSync']) { origCp[k] = cp[k]; cp[k] = (...a) => { n.proc++; return origCp[k](...a); }; }
global.fetch = async () => { n.fetch++; throw new Error('ag yasak'); };
const studioMod = require('../services/studio');
let feed = { ai: [], crypto: [] }; studioMod.headlines = async channel => feed[channel] || [];   // RSS yerine sahte basliklar (trend.js yuklenmeden once)
const TrendRadar = require('../services/trend');
const HOT_AI = 'BREAKING: OpenAI launches GPT-6 after $10 billion Nvidia chip deal', HOT_CR = 'Bitcoin surges to record as SEC approves $5 billion ETF', COLD = 'Weekly newsletter recap and podcast interview';
const mkRadar = () => { const llm = { calls: 0, chat: async () => { llm.calls++; return { text: '[{"i":0,"score":9,"angle":"x"},{"i":1,"score":1,"angle":"y"}]' }; } }; const studio = { calls: 0, create: async () => { studio.calls++; return { id: 1, title: 't' }; } };
  const b = bus(); const r = new TrendRadar({ eventBus: b, llm, studio, notify: () => { r.notified = (r.notified || 0) + 1; } }); return { r, llm, studio, b }; };
const count = t => db.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n;
const base = (o = {}) => ({ candidateId: 'cand:0001', outputType: 'video', origin: 'trend_radar', channels: ['ai'], narrationRequirement: 'required', selectedProvider: null, useContext: 'video_narration', renderIntent: true, exportIntent: true, publishIntent: false,
  interactiveUserIntent: false, background: true, killSwitch: false, budgetState: 'ok', policyVersion: VP.POLICY_VERSION, ...o });
const withGuard = async (killed, budget, fn) => { const k0 = guard.killed, s0 = costGuard.status; guard.killed = () => killed; costGuard.status = () => budget; try { return await fn(); } finally { guard.killed = k0; costGuard.status = s0; } };
const OK_BUDGET = [{ scope: 'llm', state: 'ok' }], NO_BUDGET = [{ scope: 'llm', state: 'no-budget' }];

test('on kontrol karar matrisi: video + seslendirme saglayicisi yok -> deferred; edge/kokoro/bilinmeyen saglayici gecersiz; eksik baglam fail-closed', () => {
  const d = PF.evaluate(base());
  assert.deepEqual({ decision: d.decision, reasonCode: d.reasonCode, cost: d.estimatedCostClass, downstream: [...d.downstream], autoRetry: d.autoRetry }, { decision: 'deferred', reasonCode: 'CONTENT_NARRATION_PROVIDER_REQUIRED', cost: 'none', downstream: [], autoRetry: false });
  assert.match(d.message, /No storyboard, render, or publish attempt was made/);
  for (const p of ['edge_tts', 'kokoro_local', 'fake_test', 'openai', '', 5]) { const x = PF.evaluate(base({ selectedProvider: p })); assert.equal(x.decision, 'deferred', String(p)); assert.equal(x.reasonCode, 'CONTENT_NARRATION_PROVIDER_REQUIRED', String(p)); }
  for (const origin of ['trend_radar', 'workflow', 'manual', 'other']) assert.equal(PF.evaluate(base({ origin, background: origin !== 'manual', interactiveUserIntent: origin === 'manual' })).decision, 'deferred', origin);
  assert.equal(PF.evaluate(base({ narrationRequirement: 'optional' })).decision, 'deferred'); assert.equal(PF.evaluate(base({ narrationRequirement: 'none' })).reasonCode, 'CONTENT_VIDEO_PIPELINE_POLICY_BLOCKED');
  assert.equal(PF.evaluate(base({ killSwitch: true })).decision, 'deferred', 'kill switch acikken de video ilerlemez');
  assert.deepEqual(PF.narrationCapability(), { available: false, providers: [], checked: ['edge_tts', 'kokoro_local', 'chatterbox_local'], policyVersion: VP.POLICY_VERSION });
  for (const bad of [null, 'x', [], {}, base({ candidateId: '' }), base({ candidateId: 'a b' }), base({ outputType: 'movie' }), base({ origin: 'cron' }), base({ killSwitch: 'no' }), base({ killSwitch: undefined }), base({ policyVersion: 'voice-policy/1' }), base({ narrationRequirement: 'maybe' }), base({ extra: 1 }), base({ apiKey: 'x' }), base({ token: 'x' })]) {
    const x = PF.evaluate(bad); assert.equal(x.decision, 'blocked'); assert.equal(x.reasonCode, 'CONTENT_PREFLIGHT_INVALID'); assert.equal(x.sig, null); }
  // Metin ciktilari: kill switch / butce; asla render-export-publish
  const txt = o => PF.evaluate(base({ outputType: 'research_candidate', narrationRequirement: undefined, selectedProvider: undefined, useContext: undefined, renderIntent: false, exportIntent: false, ...o }));
  assert.deepEqual([txt({}).decision, txt({}).estimatedCostClass, [...txt({}).downstream]], ['allowed', 'low', ['text']]);
  assert.equal(txt({ killSwitch: true }).reasonCode, 'CONTENT_KILL_SWITCH_ACTIVE'); assert.equal(txt({ budgetState: 'uncertain' }).reasonCode, 'CONTENT_BUDGET_UNCERTAIN'); assert.equal(txt({ budgetState: 'blocked' }).reasonCode, 'CONTENT_BUDGET_BLOCKED'); assert.equal(txt({ budgetState: undefined }).decision, 'blocked');
  for (const k of ['renderIntent', 'exportIntent', 'publishIntent']) assert.equal(txt({ [k]: true }).reasonCode, 'CONTENT_OUTPUT_NOT_PUBLISHABLE', k);
  assert.equal(PF.evaluate(base({ outputType: 'text_briefing', narrationRequirement: undefined, renderIntent: false, exportIntent: false })).decision, 'allowed');
});

test('on kontrol saf ve deterministik: ag/LLM/DB/dosya yok; bilet dogrulamasi (eksik, degistirilmis, baska tur) fail-closed', () => {
  const a = PF.evaluate(base()), b = PF.evaluate(base()); assert.deepEqual(a, b); assert.ok(Object.isFrozen(a)); assert.equal(PF.verify(a, { outputType: 'video' }), true); assert.equal(n.fetch, 0);
  for (const t of [null, undefined, {}, 'x', { ...a, sig: undefined }, { ...a, decision: 'allowed' }, { ...a, reasonCode: 'CONTENT_ALLOWED', decision: 'allowed', downstream: ['storyboard', 'render'] }, { ...a, candidateId: 'other:1' }, { ...a, sig: 'deadbeef' }, { ...a, sig: '0'.repeat(64) }, { ...a, policyVersion: 'voice-policy/9' }])
    assert.throws(() => PF.requireVideo(t, 'storyboard'), e => e.code === 'CONTENT_PREFLIGHT_REQUIRED', JSON.stringify(t && t.decision));
  assert.throws(() => PF.requireVideo(a, 'storyboard'), e => e.code === 'CONTENT_NARRATION_PROVIDER_REQUIRED' && e.deferred === true);
  const text = PF.evaluate(base({ outputType: 'research_candidate', narrationRequirement: undefined, renderIntent: false, exportIntent: false })); assert.equal(PF.requireText(text), true);
  assert.throws(() => PF.requireVideo(text, 'storyboard'), e => e.code === 'CONTENT_PREFLIGHT_REQUIRED', 'metin bileti video akisina gecemez'); assert.throws(() => PF.requireText(a), e => e.code === 'CONTENT_PREFLIGHT_REQUIRED');
  const src = rd('services/core/content-preflight.js').replace(/^\s*\/\/.*$/gm, '');
  assert.deepEqual([...src.matchAll(/require\(\s*'([^']+)'\s*\)/g)].map(m => m[1]).sort(), ['../operator/cost-guard', '../video/studio-render', '../voice/policy', './guard', 'crypto']);
  assert.doesNotMatch(src, /\bfetch\s*\(|llm|child_process|writeFile|db\.prepare|console\.log|system:log/, 'ag/LLM/surec/dosya/DB/log yok');
  assert.equal(PF.sourceHash('Some headline'), PF.sourceHash('Some headline')); assert.match(PF.sourceHash('x'), /^[0-9a-f]{16}$/);
});

test('Trend Radar: video adayi ertelenir -> storyboard LLM 0, studio 0, render/alt surec 0, ag 0, icerik kaydi 0, bildirim 0; otomatik yeniden deneme yok', async () => {
  await withGuard(false, NO_BUDGET, async () => {
    feed = { ai: [{ title: HOT_AI, source: 'Feed' }, { title: COLD, source: 'Feed' }], crypto: [{ title: HOT_CR, source: 'Feed' }] };
    const { r, llm, studio, b } = mkRadar(); const c0 = count('content'), a0 = count('audit'), s0 = count('schedules'), p0 = n.proc, f0 = n.fetch;
    assert.ok(TrendRadar.localScore(HOT_AI, 'ai').score >= 8 && TrendRadar.localScore(HOT_CR, 'crypto').score >= 8 && TrendRadar.localScore(COLD, 'ai').score < 5, 'yerel deterministik puanlama');
    assert.deepEqual(TrendRadar.localScore(HOT_AI, 'ai'), TrendRadar.localScore(HOT_AI, 'ai'));
    const res = await r.scan();
    assert.deepEqual(res, { found: 2, acted: 0, deferred: 2 });
    assert.equal(llm.calls, 0, 'butce belirsiz: puanlama yerel, LLM yok'); assert.equal(studio.calls, 0, 'storyboard/studio cagrisi yok'); assert.equal(n.proc, p0, 'alt surec yok'); assert.equal(n.fetch, f0, 'ag yok');
    assert.equal(count('content'), c0, 'icerik (failed dahil) kaydi olusmadi'); assert.equal(count('audit'), a0, 'trend:video denetim kaydi yok'); assert.equal(count('schedules'), s0, 'workflow/schedule olusmadi'); assert.equal(r.notified || 0, 0);
    assert.deepEqual(Object.fromEntries(db.prepare('SELECT title, acted FROM trend_seen').all().map(x => [x.title, x.acted])), { [HOT_AI]: 2, [HOT_CR]: 2, [COLD]: 0 }, 'acted=2 (deferred); yeni tablo/sutun yok');
    assert.equal(r.deferred.length, 2); for (const d of r.deferred) { assert.deepEqual(Object.keys(d).sort(), ['at', 'autoRetry', 'channel', 'costClass', 'id', 'label', 'policyVersion', 'reasonCode', 'score']); assert.equal(d.reasonCode, 'CONTENT_NARRATION_PROVIDER_REQUIRED'); assert.equal(d.autoRetry, false); assert.equal(d.costClass, 'none'); assert.ok(d.label.length <= 80); }
    assert.ok(b.logs.some(l => /aday ertelendi \(CONTENT_NARRATION_PROVIDER_REQUIRED\); storyboard\/render\/yayin denenmedi/.test(l))); assert.ok(!b.logs.join('\n').includes('OpenAI launches'), 'kaynak metni loglanmaz');
    // Ikinci tarama: ayni basliklar yeniden islenmez (otomatik yeniden deneme yok)
    const again = await r.scan(); assert.deepEqual(again, { found: 0, acted: 0, deferred: 0 }); assert.equal(studio.calls, 0); assert.equal(llm.calls, 0);
    const st = r.status(); assert.equal(st.trendRadar.enabled, true); assert.equal(st.trendRadar.active, true); assert.equal(st.trendRadar.scoring, 'local'); assert.equal(st.trendRadar.researchReason, 'CONTENT_BUDGET_UNCERTAIN');
    assert.deepEqual({ ...st.video, message: 0 }, { decision: 'deferred', reasonCode: 'CONTENT_NARRATION_PROVIDER_REQUIRED', message: 0, narrationProviderAvailable: false, storyboard: false, render: false, publish: false, autoRetry: false });
    assert.deepEqual({ total: st.deferred.total, today: st.deferred.today, recent: st.deferred.recent.length }, { total: 2, today: 2, recent: 2 });
  });
});

test('kill switch ACIK: tarama hicbir sey yapmaz (baslik toplama, LLM, aday/ertelenmis kayit, icerik yok); durum salt-okunur', async () => {
  await withGuard(true, OK_BUDGET, async () => {
    feed = { ai: [{ title: 'Google unveils record $20 billion AI chip launch', source: 'F' }], crypto: [] }; let asked = 0; const h0 = studioMod.headlines; studioMod.headlines = async c => { asked++; return h0(c); };
    const { r, llm, studio } = mkRadar(); const t0 = count('trend_seen'), c0 = count('content');
    const res = await r.scan(); assert.equal(res.skipped, 'kill-switch'); assert.equal(asked, 0, 'kaynak toplanmadi'); assert.equal(llm.calls, 0); assert.equal(studio.calls, 0); assert.equal(count('trend_seen'), t0); assert.equal(count('content'), c0); assert.equal(r.deferred.length, 0);
    const st = r.status(); assert.equal(st.trendRadar.active, false); assert.equal(st.trendRadar.killSwitch, true); assert.equal(st.trendRadar.lastScan.skipped, 'CONTENT_KILL_SWITCH_ACTIVE'); assert.equal(count('trend_seen'), t0, 'durum sorgusu yazmaz');
    studioMod.headlines = h0;
  });
});

test('kill switch KAPALI + acik butce: yalniz metin tabanli puanlama LLM kullanabilir; video yine ertelenir, video yoluna gecilemez', async () => {
  await withGuard(false, OK_BUDGET, async () => {
    feed = { ai: [{ title: 'Anthropic announces Claude model breakthrough', source: 'F' }, { title: 'Minor niche tooling note for developers', source: 'F' }], crypto: [] };
    const { r, llm, studio } = mkRadar(); const c0 = count('content'), p0 = n.proc;
    const res = await r.scan(); assert.equal(llm.calls, 1, 'yalniz puanlama (metin) LLM cagrisi'); assert.equal(res.found, 1); assert.equal(res.deferred, 1); assert.equal(res.acted, 0);
    assert.equal(studio.calls, 0, 'LLM puani yuksek olsa da storyboard yok'); assert.equal(count('content'), c0); assert.equal(n.proc, p0); assert.equal(r.status().trendRadar.scoring, 'llm');
  });
  await withGuard(false, [{ scope: 'llm', state: 'blocked' }], async () => { feed = { ai: [{ title: 'Microsoft Copilot outage hits record users', source: 'F' }], crypto: [] }; const { r, llm } = mkRadar(); await r.scan(); assert.equal(llm.calls, 0, 'butce dolu: LLM yok'); });
});

test('bypass korumasi: bilet olmadan veya ertelenmis/degistirilmis biletle hicbir video giris noktasi calismaz (LLM, kayit, motor, alt surec = 0)', async () => {
  const llm = { calls: 0, chat: async () => { llm.calls++; return { text: '{}' }; } }; const c0 = count('content'), p0 = n.proc, f0 = n.fetch;
  const deferred = PF.evaluate(base()); const tampered = { ...deferred, decision: 'allowed', reasonCode: 'CONTENT_ALLOWED', downstream: ['storyboard', 'render'] };
  const codeOf = async fn => { try { await fn(); return 'NO_ERROR'; } catch (e) { return e.code || e.message; } };
  const Studio = studioMod; const s = new Studio({ eventBus: bus(), llm });
  assert.equal(await codeOf(() => s.create({ channel: 'ai', topic: 'x' })), 'CONTENT_PREFLIGHT_REQUIRED'); assert.equal(await codeOf(() => s.create({ channel: 'ai', topic: 'x' }, {})), 'CONTENT_PREFLIGHT_REQUIRED');
  assert.equal(await codeOf(() => s.create({ channel: 'ai', topic: 'x' }, { preflight: tampered })), 'CONTENT_PREFLIGHT_REQUIRED'); assert.equal(await codeOf(() => s.create({ channel: 'ai', topic: 'x' }, { preflight: deferred })), 'CONTENT_NARRATION_PROVIDER_REQUIRED');
  const CE = require('../services/content-engine');   // eski bulut sesli video motoru (video-factory) 2026-10-09'da kaldirildi
  assert.equal(await codeOf(() => CE.prototype.render.call({}, 1)), 'CONTENT_PREFLIGHT_REQUIRED');
  const LF = require('../services/longform'); assert.equal(await codeOf(() => LF.prototype.create.call({}, { title: 'x' })), 'CONTENT_PREFLIGHT_REQUIRED'); assert.equal(await codeOf(() => LF.prototype.approveRender.call({}, 1, { preflight: tampered })), 'CONTENT_PREFLIGHT_REQUIRED');
  const LP = require('../services/longform-pipeline'); for (const m of ['start', 'approveRender', 'retry']) { assert.equal(await codeOf(() => LP.prototype[m].call({}, 1)), 'CONTENT_PREFLIGHT_REQUIRED', m); assert.equal(await codeOf(() => LP.prototype[m].call({}, 1, { preflight: deferred })), 'CONTENT_NARRATION_PROVIDER_REQUIRED', m); }
  assert.equal(llm.calls, 0); assert.equal(count('content'), c0); assert.equal(n.proc, p0); assert.equal(n.fetch, f0);
  // Kuyruga onceden girmis icerik: render 'failed' degil 'deferred'; alt surec yok
  const id = Number(db.prepare("INSERT INTO content(niche,channel,topic,title,script,storyboard,status) VALUES ('STUDIO_AI','ai','t','Queued before','s',?, 'queued')").run(JSON.stringify({ format: 'short', scenes: [{ say: 'Hi.' }] })).lastInsertRowid);
  const r = await s.render(id); assert.deepEqual({ ok: r.ok, deferred: r.deferred, code: r.code, voiceCode: r.voiceCode }, { ok: false, deferred: true, code: 'CONTENT_NARRATION_PROVIDER_REQUIRED', voiceCode: 'VOICE_EXPORT_BLOCKED' });
  assert.equal(db.prepare('SELECT status FROM content WHERE id=?').get(id).status, 'deferred'); assert.equal(count("content WHERE status='failed'"), 0, 'failed icerik kaydi yok'); assert.equal(n.proc, p0);
  // Kaynak sirasi: kapilar LLM/kayit/spawn/motor isteginden once
  const st = rd('services/studio.js'); assert.ok(st.indexOf("requireVideo(preflight, 'storyboard')") > 0 && st.indexOf("requireVideo(preflight, 'storyboard')") < st.indexOf('const sb = await this.storyboard('), 'create: kapi storyboard LLM den once');
  const tr = rd('services/trend.js'); assert.ok(tr.indexOf('Preflight.forVideo(') < tr.indexOf('this.studio.create('), 'trend: on kontrol studio dan once'); assert.match(tr, /this\.studio\.create\(\{ channel: t\.channel, topic \}, \{ preflight: pf \}\)/);
});

test('arac ve HUD cagiranlari: ertelenmis yanit doner (hata/kanit/kayit degil), asagi akis cagrilmaz; durum ucu salt-okunur; eylem ucu 409', async () => {
  const { byName } = require('../services/core/tools');
  await withGuard(false, NO_BUDGET, async () => {
    const spy = { studio: 0, longform: 0, content: 0 }; const services = { studio: { create: async () => { spy.studio++; } }, longform: { create: async () => { spy.longform++; } }, content: { render: async () => { spy.content++; } } };
    for (const [tool, args] of [['studio_create', { channel: 'ai', topic: 'x' }], ['longform_create', { title: 'x' }], ['content_render', { id: 5 }]]) for (const channel of ['workflow', 'hud']) {
      const out = await byName[tool].run(args, { services, channel });
      assert.deepEqual(out, { deferred: true, decision: 'deferred', reasonCode: 'CONTENT_NARRATION_PROVIDER_REQUIRED', message: PF.MESSAGES.CONTENT_NARRATION_PROVIDER_REQUIRED, autoRetry: false, storyboard: false, render: false, publish: false, policyVersion: VP.POLICY_VERSION }, tool + '/' + channel); }
    assert.deepEqual(spy, { studio: 0, longform: 0, content: 0 });
    feed = { ai: [], crypto: [] }; const { r } = mkRadar(); const HUDServer = require('../services/hud-server');
    const hud = new HUDServer({ eventBus: bus(), agent: {}, services: { trend: r, longform: { approveRender() { throw new Error('cagrilmamali'); }, create() { throw new Error('cagrilmamali'); }, log() {} } }, port: 0 }); hud.start(); await new Promise(x => hud.server.on('listening', x)); const port = hud.server.address().port;
    const req = (method, p, body) => new Promise(res => { const q = http.request({ host: '127.0.0.1', port, path: p, method, headers: { host: '127.0.0.1:' + port, 'content-type': 'application/json' } }, x => { let d = ''; x.on('data', c => d += c); x.on('end', () => res({ code: x.statusCode, j: (() => { try { return JSON.parse(d); } catch (e) { return d; } })() })); }); if (body) q.write(JSON.stringify(body)); q.end(); });
    try {
      const t0 = count('trend_seen'), c0 = count('content'); const st = await req('GET', '/api/content-preflight/status');
      assert.equal(st.code, 200); assert.equal(st.j.trendRadar.enabled, true); assert.equal(st.j.video.decision, 'deferred'); assert.equal(st.j.video.reasonCode, 'CONTENT_NARRATION_PROVIDER_REQUIRED'); assert.equal(st.j.preflightVersion, 'content-preflight/1');
      assert.ok(!JSON.stringify(st.j).match(/127\.0\.0\.1|8769|token|key/i)); assert.equal(count('trend_seen'), t0); assert.equal(count('content'), c0);
      for (const p of ['/api/pipeline/1/start', '/api/pipeline/1/retry']) { const x = await req('POST', p, {}); assert.equal(x.code, 409, p); assert.equal(x.j.reasonCode, 'CONTENT_NARRATION_PROVIDER_REQUIRED'); assert.equal(x.j.autoRetry, false); }
    } finally { hud.server.close(); }
  });
  // HUD durum satiri: yalniz gozlem metni; eylem dugmesi yok
  const VN = rd('apps/hud/assets/hud-vnext.js'); const fn = VN.slice(VN.indexOf('var PREFLIGHT_REASON'), VN.indexOf('function openStudio'));
  assert.doesNotMatch(fn, /<button|<a |<input|onclick|addEventListener|method:|POST|sendPrompt/i, 'eylem yuzeyi yok'); assert.doesNotMatch(fn, /'(Render now|Retry now|Publish|Enable voice|Enable Edge-TTS|Enable narration|Create schedule|Create workflow|Auto-promote|Approve)[^']*'/i);
  for (const k of ['Trend Radar active', 'Video generation deferred', 'Narration provider required', 'No storyboard, render, or publish attempt was made', 'Deferred candidates']) { assert.ok(fn.includes("'" + k + "'"), k); const I = require('../apps/hud/assets/hud-i18n.js'); const row = I.ROWS.find(x => x[0] === k); assert.ok(row && row.length === 12 && row.every(Boolean), k); }
  assert.match(rd('apps/hud/index.html'), /<div class="hx-note" id="hxStudioStatus" role="status" aria-live="polite"[^>]*hidden><\/div>/);
  assert.match(VN, /getJSON\('\/api\/content-preflight\/status'\)/);
});
