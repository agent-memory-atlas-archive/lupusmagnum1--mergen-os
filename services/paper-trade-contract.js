// Mergen OS - Paper trade oturumu onay sozlesmesi (SAF; emir, ag, API anahtari veya durum yazimi YOK).
// Bir paper/demo oturumunun risk sinirlarini dogrular ve TEK oturum icin birebir onay sablonu uretir.
// Gercek emir yolu YOKTUR ("Live execution not implemented"); mode 'live' her durumda reddedilir.
'use strict';
const crypto = require('crypto');

const CONTRACT_VERSION = 'paper-trade-session/1';
const MODES = Object.freeze(['paper', 'demo']);
// Ust sinirlar: istek bunlari asamaz. Varsayilanlar mevcut trader ayarlariyla ayni (gunluk zarar %3, pozisyon %50).
const RISK_LIMITS = Object.freeze({ maxDailyLossPct: 5, maxPositionPct: 50, maxOrders: 50, maxSessionMinutes: 24 * 60, maxStartCash: 100000 });
const RISK_DEFAULTS = Object.freeze({ maxDailyLossPct: 3, maxPositionPct: 50, maxOrders: 20, sessionMinutes: 240, startCash: 1000 });
const sha = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const deny = (reasonCode, extra = {}) => Object.freeze({ ok: false, reasonCode, contractVersion: CONTRACT_VERSION, ...extra });
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v > lo && v <= hi;

function riskPolicy(over = {}) { return Object.freeze({ ...RISK_DEFAULTS, ...over, killSwitchStopsSession: true, lossLimitStopsSession: true, liveExecution: 'not_implemented' }); }

function validate(req = {}) {
  const r = req || {}, k = r.risk || {}, p = [];
  if (r.mode === 'live') return { ok: false, problems: ['PAPER_LIVE_EXECUTION_NOT_IMPLEMENTED'] };
  if (!MODES.includes(r.mode)) p.push('PAPER_MODE_INVALID');
  if (r.target !== (r.mode === 'demo' ? 'binance_demo' : 'local_paper')) p.push('PAPER_TARGET_INVALID');
  if (!/^[A-Z0-9]{5,12}$/.test(String(r.symbol || ''))) p.push('PAPER_SYMBOL_INVALID');
  if (typeof r.strategy !== 'string' || !/^[a-z0-9_-]{2,40}$/.test(r.strategy)) p.push('PAPER_STRATEGY_INVALID');
  if (!num(k.maxDailyLossPct, 0, RISK_LIMITS.maxDailyLossPct)) p.push('PAPER_DAILY_LOSS_LIMIT_INVALID');
  if (!num(k.maxPositionPct, 0, RISK_LIMITS.maxPositionPct)) p.push('PAPER_POSITION_CAP_INVALID');
  if (!(Number.isInteger(k.maxOrders) && k.maxOrders > 0 && k.maxOrders <= RISK_LIMITS.maxOrders)) p.push('PAPER_ORDER_COUNT_INVALID');
  if (!(Number.isInteger(k.sessionMinutes) && k.sessionMinutes > 0 && k.sessionMinutes <= RISK_LIMITS.maxSessionMinutes)) p.push('PAPER_SESSION_LENGTH_INVALID');
  if (!num(k.startCash, 0, RISK_LIMITS.maxStartCash)) p.push('PAPER_START_CASH_INVALID');
  if (k.killSwitchStopsSession !== true || k.lossLimitStopsSession !== true) p.push('PAPER_STOP_RULES_REQUIRED');
  if (r.budgetCapUSD !== 0) p.push('PAPER_BUDGET_CAP_MUST_BE_ZERO');   // paper oturumu gercek para harcamaz
  for (const f of ['apiKey', 'apiSecret', 'secret', 'token', 'password']) if (r[f] !== undefined) p.push('PAPER_SECRET_FIELD_REJECTED');
  return { ok: p.length === 0, problems: [...new Set(p)] };
}

// Tek oturum icin onay sablonu. Hicbir sey baslatmaz; onay kuyruguna yazmaz.
function sessionProposal(req, { killSwitch = true } = {}) {
  if (killSwitch !== false) return deny('PAPER_KILL_SWITCH_ACTIVE');
  const v = validate(req); if (!v.ok) return deny(v.problems[0], { problems: v.problems });
  const args = Object.freeze({ contractVersion: CONTRACT_VERSION, mode: req.mode, target: req.target, symbol: req.symbol, strategy: req.strategy, risk: Object.freeze({ ...req.risk }), budgetCapUSD: 0, realMoney: false, liveExecution: 'not_implemented', singleUse: true, noRetry: true });
  return Object.freeze({ ok: true, reasonCode: 'PAPER_SESSION_REQUEST_READY', contractVersion: CONTRACT_VERSION, tool: 'trade_paper_session', risk: 'money', args, bindingHash: sha(args),
    display: Object.freeze(['ONE PAPER SESSION ONLY', 'No real money', 'Live execution not implemented', `Daily loss limit ${req.risk.maxDailyLossPct}%`, `Position cap ${req.risk.maxPositionPct}%`, `Max ${req.risk.maxOrders} orders`, `${req.risk.sessionMinutes} minutes`, 'Kill switch stops the session']) });
}

// Onay, onaylanan birebir istekle eslesmeli; tek kullanim.
function sessionDecision(req, approval, { killSwitch = true } = {}) {
  const p = sessionProposal(req, { killSwitch }); if (!p.ok) return p;
  if (!approval || approval.consumed === true || approval.bindingHash !== p.bindingHash || !(Number.isInteger(approval.id) && approval.id > 0)) return deny('PAPER_SESSION_APPROVAL_REQUIRED');
  return Object.freeze({ ok: true, reasonCode: 'PAPER_SESSION_ALLOWED', contractVersion: CONTRACT_VERSION, args: p.args, bindingHash: p.bindingHash, approvalId: approval.id });
}

module.exports = { CONTRACT_VERSION, MODES, RISK_LIMITS, RISK_DEFAULTS, riskPolicy, validate, sessionProposal, sessionDecision, sha };
