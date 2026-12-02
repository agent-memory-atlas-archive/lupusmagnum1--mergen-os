// Aktivasyon araclari: YouTube yukleme baglama, YouTube amac etkinlestirme, paper oturumu -> resmi onay kuyrugu + HUD istek route'u.
// Gercek ag, OAuth, yukleme, emir veya dis yazma YOK. Gecici DB + gecici cikti koku + sahte onay kuyrugu.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
let netCalls = 0; const prevFetch = global.fetch; global.fetch = async (...a) => { netCalls++; return prevFetch(...a); };
const { db } = require('../services/core/db'); require('../services/content-engine'); require('../services/studio'); require('../services/ops'); require('../services/core/agent');
const A = require('../services/activation-tools');
const Y = require('../services/youtube-contract');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const queue = (tool, args) => Number(db.prepare("INSERT INTO approvals(tool,args,reason,channel,status) VALUES (?,?,?,?,'pending')").run(tool, JSON.stringify({ ...args, reason: 'x' }), 'x', 'hud').lastInsertRowid);
const done = id => db.prepare("UPDATE approvals SET status='done' WHERE id=?").run(id);

// Yukleme baglama (youtube_bind_upload) eski kisa video hattiyla 2026-10-17'de kaldirildi.
test('YouTube amaclari: yalniz uc amac etkinlestirilebilir; onayla etkinlesir; OAuth baslamaz; public her durumda engelli', () => {
  assert.deepEqual(Object.keys(A.purposeState()), ['analytics_readonly', 'comments_readonly', 'single_comment_reply']); assert.deepEqual(A.enabledPurposes(), []);
  assert.equal(A.purposeProposal({ purpose: 'public_publish' }).reasonCode, 'YOUTUBE_PUBLIC_PUBLISH_BLOCKED'); assert.equal(A.purposeProposal({ purpose: 'private_upload_only' }).reasonCode, 'YT_PURPOSE_NOT_ENABLEABLE'); assert.equal(A.purposeProposal({ purpose: 'x' }).reasonCode, 'YT_PURPOSE_NOT_ENABLEABLE');
  const p = A.purposeProposal({ purpose: 'analytics_readonly' }); assert.equal(p.ok, true); assert.deepEqual(p.args.scopes, ['yt-analytics.readonly']); assert.equal(p.args.noOAuthStarted, true); assert.equal(p.args.singleUse, true);
  assert.throws(() => A.runPurpose(p.args), /ACTIVATION_APPROVAL_REQUIRED/); assert.throws(() => Y.scopesFor('analytics_readonly', { enabled: A.enabledPurposes() }), /YT_PURPOSE_NOT_ENABLED/);
  const id = queue('youtube_purpose_enable', p.args); const r = A.runPurpose(p.args); done(id); assert.equal(r.state, 'enabled'); assert.equal(r.oauthStarted, false); assert.equal(r.adapter, 'not_implemented');
  assert.deepEqual(A.enabledPurposes(), ['analytics_readonly']); assert.equal(Y.scopesFor('analytics_readonly', { enabled: A.enabledPurposes() }), 'https://www.googleapis.com/auth/yt-analytics.readonly');
  assert.throws(() => Y.scopesFor('comments_readonly', { enabled: A.enabledPurposes() }), /YT_PURPOSE_NOT_ENABLED/, 'bir amac digerini acmaz'); assert.throws(() => Y.scopesFor('public_publish', { enabled: ['public_publish'] }), /YOUTUBE_PUBLIC_PUBLISH_BLOCKED/);
  assert.equal(Y.scopesFor(), 'https://www.googleapis.com/auth/youtube.upload', 'varsayilan baglanti kapsami degismedi');
  const off = A.purposeProposal({ purpose: 'analytics_readonly', enable: false }); const id2 = queue('youtube_purpose_enable', off.args); assert.equal(A.runPurpose(off.args).state, 'disabled'); done(id2); assert.deepEqual(A.enabledPurposes(), []);
});

test('paper oturumu: onayla baslar; emir sayisi, sure ve daha siki risk uygulanir; oturum yokken trader davranisi degismez', require('./helpers/edition').needTrade, () => {
  const Paper = require('../services/paper-trade-contract'); const TR = { maxDailyLossPct: 3, maxPositionPct: 50, killSwitch: false };
  assert.deepEqual(A.orderGate('BTCUSDT'), { allowed: true, limits: null }); assert.equal(A.effectiveRisk(TR), TR, 'oturum yok: ayni nesne');
  const req = { mode: 'paper', target: 'local_paper', symbol: 'BTCUSDT', strategy: 'grid', risk: Paper.riskPolicy({ maxOrders: 2, maxDailyLossPct: 1, maxPositionPct: 20, sessionMinutes: 30 }), budgetCapUSD: 0 };
  assert.equal(A.sessionProposal({ ...req, mode: 'live' }).reasonCode, 'PAPER_LIVE_EXECUTION_NOT_IMPLEMENTED');
  const p = A.sessionProposal(req); assert.equal(p.ok, true); assert.equal(p.tool, 'trade_paper_session'); assert.equal(p.risk, 'money');
  assert.throws(() => A.runSession(p.args), /ACTIVATION_APPROVAL_REQUIRED/); assert.equal(A.session(), null);
  const id = queue('trade_paper_session', p.args); const r = A.runSession(JSON.parse(JSON.stringify(p.args))); done(id); assert.equal(r.state, 'active'); assert.equal(r.realMoney, false); assert.equal(r.liveExecution, 'not_implemented');
  assert.equal(A.sessionProposal(req).reasonCode, 'PAPER_SESSION_ALREADY_ACTIVE');
  assert.deepEqual(A.effectiveRisk(TR), { maxDailyLossPct: 1, maxPositionPct: 20, killSwitch: false }); assert.equal(A.effectiveRisk({ maxDailyLossPct: 0.5, maxPositionPct: 10 }).maxPositionPct, 10, 'trader siniri daha sikiysa o gecerli');
  assert.equal(A.orderGate('ETHUSDT').reason, 'PAPER_SESSION_SYMBOL_MISMATCH'); assert.equal(A.orderGate('BTCUSDT').allowed, true); A.recordOrder(); A.recordOrder();
  assert.equal(A.orderGate('BTCUSDT').reason, 'PAPER_SESSION_ORDER_LIMIT_REACHED'); assert.equal(A.session().orders, 2);
  const later = Date.now() + 31 * 60000; assert.equal(A.session(later).state, 'expired'); assert.deepEqual(A.orderGate('BTCUSDT', later), { allowed: true, limits: null }, 'suresi dolan oturum sinir eklemez'); assert.equal(A.effectiveRisk(TR, later), TR);
  const tr = src('services/trader.js'); assert.ok(tr.includes('AG.orderGate(s)')); assert.ok(tr.includes('risk.maxPositionPct) return null;')); assert.equal((tr.match(/AG\.recordOrder\(\)/g) || []).length, 2); assert.ok(tr.includes("effectiveRisk(this.cfg.risk).maxDailyLossPct"));
});

test('araclar internalOnly ve onay riskli; HUD istek route u yalniz yerel ve yalniz onay kuyruguna yazar; sayfa GET ile acilir', async () => {
  const Tools = require('../services/core/tools'); const Agent = require('../services/core/agent');
  for (const [n, risk] of [['youtube_purpose_enable', 'external'], ...(require('./helpers/edition').TRADE ? [['trade_paper_session', 'money']] : [])]) { assert.equal(Tools.byName[n].risk, risk); assert.equal(Tools.byName[n].internalOnly, true); }
  assert.equal(Tools.byName.youtube_bind_upload, undefined, 'eski baglama araci yok');
  const ag = new Agent({ eventBus: bus(), llm: { describe: () => 'x' }, services: {} }); assert.equal(ag.allSpecs.some(s => /youtube_bind_upload|youtube_purpose_enable|trade_paper_session/.test(JSON.stringify(s))), false, 'ajana/LLM e acilmaz');
  db.prepare("UPDATE approvals SET status='rejected' WHERE status='pending'").run();
  const routes = []; const router = { hud: { services: { youtube: { connected: () => false } }, agent: ag, file() {} }, add(m, p, h, o = {}) { routes.push({ m, p, h, local: !!o.local }); return this; } }; require('../services/hud/routes-ops')(router);
  const R = p => routes.find(r => r.p === p); assert.equal(R('/api/activation/request').m, 'POST'); assert.equal(R('/api/activation/request').local, true); assert.equal(R('/activation').m, 'GET'); assert.equal(R('/api/activation/status').m, 'GET');
  const call = async (p, b) => { let out; await R(p).h({ body: async () => b, json: (c, o) => { out = { c, o }; }, url: new URL('http://x' + p) }); return out; };
  const before = db.prepare('SELECT COUNT(*) n FROM approvals').get().n;
  assert.equal((await call('/api/activation/request', { kind: 'nope' })).c, 400); assert.equal((await call('/api/activation/request', { kind: 'purpose', purpose: 'public_publish' })).o.code, 'YOUTUBE_PUBLIC_PUBLISH_BLOCKED');
  assert.equal((await call('/api/activation/request', { kind: 'paper', mode: 'live', target: 'x', symbol: 'BTCUSDT', strategy: 'grid', risk: {} })).c, require('./helpers/edition').TRADE ? 400 : 404); assert.equal(db.prepare('SELECT COUNT(*) n FROM approvals').get().n, before, 'gecersiz istek kuyruga yazmaz');
  const ok = await call('/api/activation/request', { kind: 'purpose', purpose: 'comments_readonly' }); assert.equal(ok.c, 200); assert.equal(ok.o.started, false); assert.equal(ok.o.tool, 'youtube_purpose_enable');
  const row = db.prepare('SELECT tool,status,channel,args FROM approvals WHERE id=?').get(ok.o.approvalId); assert.deepEqual([row.tool, row.status, row.channel], ['youtube_purpose_enable', 'pending', 'hud']); assert.deepEqual(A.enabledPurposes(), [], 'onaylanmadan etkinlesmez');
  assert.equal((await call('/api/activation/request', { kind: 'purpose', purpose: 'analytics_readonly' })).c, 409, 'ayni turden tek bekleyen istek');
  const d = await ag.decide(ok.o.approvalId, true); assert.equal(d.status, 'done'); assert.deepEqual(A.enabledPurposes(), ['comments_readonly']); assert.equal((await ag.decide(ok.o.approvalId, true)).status, 'done', 'tek kullanim');
  const st = await call('/api/activation/status'); assert.equal(st.c, 200); assert.equal(st.o.liveExecution, 'not_implemented'); assert.equal(st.o.purposes.comments_readonly.enabled, true); assert.equal(st.o.youtubeConnected, false);
  const page = src('apps/hud/activation.html'); assert.equal((page.match(/method:'POST'/g) || []).length, 1); assert.ok(page.includes("fetch('/api/activation/status')")); assert.doesNotMatch(page, /setInterval|public<|unlisted/); assert.doesNotMatch(page, /bJob|kind:'bind'/);
  const I = require('../apps/hud/assets/hud-i18n.js'); for (const k of ['Activation Requests', 'Paper trade session', 'Request to enable', 'Max orders', 'Request sent. Review it in Approvals.']) { assert.notEqual(I.t(k, 'tr'), k, k); assert.notEqual(I.t(k, 'ar'), k, k); }
  assert.equal(netCalls, 0); assert.doesNotMatch(src('services/activation-tools.js').replace(/^\s*\/\/.*$/gm, ''), /fetch\(|child_process|authUrl|trade_orders/);
});
