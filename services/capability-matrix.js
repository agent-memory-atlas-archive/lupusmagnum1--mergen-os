// Mergen OS - Yetenek matrisi (salt-okunur). Her alan TAM BIR durumla gosterilir; durum, olculen gerceklerden turetilir.
// Ikinci bir politika/onay/butce sistemi DEGILDIR: mevcut guard, onay kuyrugu, yerel render modu ve video kapilarini yalniz OKUR.
// basis: 'live' = bu istekte olculdu; 'declared' = kodda sabit olan, bu modulun olcmedigi davranis (yesil gosterge sayilmaz).
const STATES = Object.freeze(['ACTIVE', 'ACTIVE_APPROVAL_GATED', 'ACTIVE_HUMAN_LOGIN_REQUIRED', 'ACTIVE_SANDBOX_ONLY', 'READY_BUT_EXTERNAL_DEPENDENCY_MISSING', 'NOT_IMPLEMENTED']);
const MATRIX_VERSION = 'capability-matrix/1';
const APPROVAL = 'Exact single-use approval', NONE = null;
const Edition = require('./core/edition');

// Saf: gercekler -> 18 alan (canary satiri 2026-10-17'de eski hatla birlikte kalkti). Bilinmeyen/olculemeyen gercek asla "calisiyor" sayilmaz.
function build(f = {}) {
  const row = (id, name, state, basis, o = {}) => Object.freeze({ id, name, state: STATES.includes(state) ? state : 'NOT_IMPLEMENTED', basis, blocker: o.blocker || NONE, guard: o.guard || NONE, cost: o.cost || NONE, next: o.next || NONE, notImplemented: Object.freeze(o.missing || []) });
  const killed = f.killSwitch === true, yt = f.youtube || {}, con = f.connectors || {}, wf = f.workflows || {};
  const rm = f.renderMode || {}; const renderOn = rm.enabled === true;
  const rows = [
    row('system', 'System / Shadow / Watchdog', 'ACTIVE', 'declared', { guard: 'Unregistered services are observed only; registered services restart automatically with a per-target cooldown and an hourly cap (no approval step)', missing: ['Installer verification', 'Update readiness inspection'] }),
    f.pcUse === true ? row('pcuse', 'PC Use', 'ACTIVE_APPROVAL_GATED', 'live', { guard: 'Human-invoked visible sessions only; each plan needs approval; scheduled channels are refused' })
      : row('pcuse', 'PC Use', 'READY_BUT_EXTERNAL_DEPENDENCY_MISSING', 'live', { blocker: 'Turned off in settings', next: 'Enable PC Use in its settings page' }),
    row('trend', 'Trend Radar', 'ACTIVE', 'declared', { guard: 'Reads, ranks and drafts only; no automatic render, upload or publish', cost: 'Daily LLM budget' }),
    row('content', 'Content', 'ACTIVE', 'declared', { guard: 'Claim safety and content preflight before any video step', cost: 'Daily LLM budget' }),
    row('video_short', 'Video Shortform', 'ACTIVE_SANDBOX_ONLY', 'live', { blocker: f.renderGateOpen === true ? NONE : 'General render code gate is closed', guard: APPROVAL + '; local render mode, approved narration and a one-time render ticket are still required', next: f.renderGateOpen ? 'Enable local render mode, prepare an approved narration request and obtain a one-time render ticket' : 'Open the general render code gate, then enable local mode and obtain a one-time render ticket' }),
    row('video_long', 'Video Longform', 'ACTIVE_SANDBOX_ONLY', 'live', { blocker: f.renderGateOpen === true ? NONE : 'General render code gate is closed', guard: APPROVAL + '; local render mode, approved narration and a one-time render ticket are still required', next: f.renderGateOpen ? 'Enable local render mode, prepare an approved narration request and obtain a one-time render ticket' : 'Open the general render code gate, then enable local mode and obtain a one-time render ticket' }),
    f.kokoro === true ? row('kokoro', 'Kokoro', 'ACTIVE', 'live', { guard: 'Approved contexts only; no fallback voice' }) : row('kokoro', 'Kokoro', 'READY_BUT_EXTERNAL_DEPENDENCY_MISSING', 'live', { blocker: 'Local voice server is not responding' + (f.kokoroRuntime ? ' (auto-start: ' + f.kokoroRuntime + ')' : ''), next: 'Restart Mergen, or check the voice server log' }),
    f.ffprobe === true ? row('quality', 'Quality / ffprobe', 'ACTIVE', 'live', { guard: 'Format, duration, audio and size checks; a failed check rejects the artifact' }) : row('quality', 'Quality / ffprobe', 'READY_BUT_EXTERNAL_DEPENDENCY_MISSING', 'live', { blocker: 'ffprobe was not found', next: 'Install ffmpeg locally' }),
    yt.connected === true ? row('youtube', 'YouTube', 'ACTIVE_APPROVAL_GATED', 'live', { guard: APPROVAL + '; private upload only; public publish blocked', missing: ['Community post'] })
      : yt.configured === true ? row('youtube', 'YouTube', 'ACTIVE_HUMAN_LOGIN_REQUIRED', 'live', { blocker: 'No channel connected', guard: 'Initial scope: youtube.upload only', next: 'Connect the channel yourself (sign-in and consent)', missing: ['Community post'] })
        : row('youtube', 'YouTube', 'READY_BUT_EXTERNAL_DEPENDENCY_MISSING', 'live', { blocker: 'OAuth client is not configured', next: 'Add the OAuth client yourself' }),
    row('social', 'Social', 'ACTIVE_APPROVAL_GATED', 'declared', { blocker: 'Accounts connect through Composio (off until you connect them)', guard: 'Drafts stay local; every post or DM needs your exact approval' }),
    row('revenue', 'Revenue', 'ACTIVE_SANDBOX_ONLY', 'declared', { blocker: 'Products stay draft_not_for_sale', guard: 'A Gumroad listing is created only as a draft and only with your approval; checkout and payment are blocked', missing: ['Checkout provider', 'Customer delivery'] }),
    con.total > 0 ? row('connectors', 'Connectors', 'ACTIVE_APPROVAL_GATED', 'live', { guard: `Read tools run directly (${con.read || 0}); write and communication tools need approval (${(con.write || 0) + (con.communication || 0)})` })
      : row('connectors', 'Connectors', 'ACTIVE_HUMAN_LOGIN_REQUIRED', 'live', { blocker: 'No connector tools are loaded', next: 'Connect an account yourself' }),
    row('assistant', 'Personal Assistant', 'ACTIVE', 'declared', { guard: 'Briefings and suggestions are read-only; sending needs approval', cost: 'Daily LLM budget' }),
    ...(Edition.tradeEnabled ? [row('trade', 'Trade', 'ACTIVE_SANDBOX_ONLY', 'declared', { blocker: 'Live execution not implemented', guard: 'Paper orders only; risk limits and kill switch apply', missing: ['Live broker execution'] })] : []),
    row('skills', 'Skill Factory', 'ACTIVE_APPROVAL_GATED', 'declared', { guard: 'Drafts run in a sandbox first; after your approval a skill goes live within a daily cap; publishing, trade and deleting still ask every time' }),
    wf.enabled > 0 ? row('workflows', 'Workflows', 'ACTIVE', 'live', { guard: 'Tools called by a workflow pass the same approval queue', cost: 'Daily LLM budget' }) : row('workflows', 'Workflows', 'READY_BUT_EXTERNAL_DEPENDENCY_MISSING', 'live', { blocker: 'No enabled workflow', next: 'Enable a workflow' }),
    f.costGuardrails === 'enforcing' ? row('budgets', 'Budgets', 'ACTIVE', 'live', { guard: 'Calls stop when a budget is exceeded' }) : row('budgets', 'Budgets', 'READY_BUT_EXTERNAL_DEPENDENCY_MISSING', 'live', { blocker: 'No daily budget is defined', next: 'Define a daily budget' }),
    row('security', 'Security / kill switch', 'ACTIVE', 'live', { blocker: killed ? 'Kill switch is ON: every tool is halted' : NONE, guard: 'Kill switch, approval queue, audit trail' }),
  ];
  const counts = Object.fromEntries(STATES.map(s => [s, rows.filter(r => r.state === s).length]));
  return Object.freeze({ matrixVersion: MATRIX_VERSION, states: STATES, rows: Object.freeze(rows), counts, killSwitch: killed, renderMode: renderOn, pendingApprovals: Number.isFinite(f.pendingApprovals) ? f.pendingApprovals : null,
    workflows: { enabled: wf.enabled || 0, total: wf.total || 0, lastRun: wf.lastRun || null, nextRun: wf.nextRun || null }, budget: f.budget || [], readOnly: true, checkedAt: f.now || null });
}

// Gercekleri toplar: yalniz okuma. Her olcum ayri korunur; hata -> "bilinmiyor" (asla yesil).
async function collect(services = {}) {
  const t = fn => { try { return fn(); } catch (e) { return undefined; } }; const now = new Date().toISOString(); const f = { now };
  f.killSwitch = t(() => require('./core/guard').killed());
  f.budget = t(() => require('./operator/cost-guard').status().map(b => ({ scope: b.scope, state: b.state, limitUSD: b.limitUSD }))) || [];
  f.costGuardrails = f.budget.some(b => b.scope === 'llm-daily' && b.limitUSD !== null && b.limitUSD !== undefined) ? 'enforcing' : 'budget_required';
  f.pcUse = t(() => services.pcuse ? services.pcuse.enabled() === true : false);
  f.youtube = { configured: t(() => !!services.youtube.configured()) === true, connected: t(() => !!services.youtube.connected('mergen')) === true };
  try { const g = services.voiceGate ? await services.voiceGate.status() : null; f.kokoro = !!(g && g.available); } catch (e) { f.kokoro = false; }
  f.kokoroRuntime = t(() => services.kokoroRuntime ? String(services.kokoroRuntime.status().state) : null) || null;
  f.ffprobe = t(() => !!require('./video/ffprobe').locateFfprobe()) === true;
  f.renderMode = t(() => require('./video/render-mode').status()) || { enabled: false };
  f.renderGateOpen = t(() => require('./video/render-gate').REAL_RENDER_ENABLED === true) === true;
  const { db } = require('./core/db'); const n = (q) => t(() => db.prepare(q).get().n);
  f.pendingApprovals = n("SELECT COUNT(*) n FROM approvals WHERE status='pending'");
  const cg = t(() => require('./connector-governance').summarize(Object.keys(require('./core/tools').byName))) || {}; f.connectors = { total: cg.total || 0, ...(cg.classes || {}) };
  f.workflows = { enabled: n('SELECT COUNT(*) n FROM schedules WHERE enabled=1') || 0, total: n('SELECT COUNT(*) n FROM schedules') || 0, lastRun: t(() => db.prepare('SELECT MAX(last_run) v FROM schedules').get().v) || null, nextRun: t(() => db.prepare('SELECT MIN(next_run) v FROM schedules WHERE enabled=1').get().v) || null };
  return f;
}
async function status(services) { return build(await collect(services)); }

module.exports = { STATES, MATRIX_VERSION, build, collect, status };
