// Mergen OS - Aktivasyon araclari: iki sozlesmeyi (YouTube amac etkinlestirme, paper oturumu) resmi onay
// kuyruguna baglar. Iki arac da internalOnly'dir (ajana/LLM'e acilmaz) ve YALNIZ HUD'dan olusturulan, birebir ayni argumanli
// onay isteginin onayiyla calisir. Hicbiri OAuth baslatmaz, yukleme yapmaz, emir vermez veya dis aga cikmaz.
//  - youtube_bind_upload (eski kisa video hattinin ciktisini baglardi) 2026-10-17'de hatla birlikte kaldirildi; Studio videolari koken kaydini kendisi yazar.
//  - youtube_purpose_enable : tanimli bir okuma/yanit amacini etkin isaretler; baglanti yine kullanicinin kendi girisiyle olur.
//  - trade_paper_session : sinirli bir paper/demo oturumu baslatir; mevcut paper motoruna yalniz DAHA SIKI sinir ekler.
'use strict';
let Paper = null; try { Paper = require('./paper-trade-contract'); } catch (e) {}   // acik depoda trade kodu yok: paper oturumu kapali
const Y = require('./youtube-contract');

const KEYS = Object.freeze({ purposes: 'youtubePurposes', session: 'paperSession' });
const ENABLEABLE = Object.freeze(['analytics_readonly', 'comments_readonly', 'single_comment_reply']);
const fail = code => Object.assign(new Error(code), { code });
const DB = () => require('./core/db').db;
const state = { get: k => { try { const r = DB().prepare('SELECT v FROM ops_state WHERE k=?').get(k); return r ? JSON.parse(r.v) : null; } catch (e) { return null; } },
  put: (k, v) => { const db = DB(); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)'); db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, JSON.stringify(v)); } };
const killed = () => { try { return require('./core/guard').killed(); } catch (e) { return true; } };
// Arac govdesi yalniz birebir ayni argumanlarla bekleyen onay varken ilerler (dogrudan cagri reddedilir).
function approvedId(tool, args) { const j = JSON.stringify(args); const r = DB().prepare("SELECT id, args FROM approvals WHERE tool=? AND status='pending' ORDER BY id DESC").all(tool).find(x => { try { const { reason, ...rest } = JSON.parse(x.args); return JSON.stringify(rest) === j; } catch (e) { return false; } }); if (!r) throw fail('ACTIVATION_APPROVAL_REQUIRED'); return r.id; }
const strip = a => { const { reason, ...rest } = a || {}; return rest; };

// ---- 1) YouTube amaclari
function purposeState() { const s = state.get(KEYS.purposes) || {}; return Object.fromEntries(ENABLEABLE.map(p => [p, { enabled: !!(s[p] && s[p].enabled === true), at: (s[p] && s[p].at) || null, scopes: Y.PURPOSES[p].scopes.map(x => x.split('/').pop()), write: Y.PURPOSES[p].write, adapter: 'not_implemented' }])); }
const enabledPurposes = () => Object.entries(purposeState()).filter(([, v]) => v.enabled).map(([k]) => k);
function purposeProposal({ purpose, enable = true } = {}) {
  if (!ENABLEABLE.includes(purpose)) return { ok: false, reasonCode: Y.PURPOSES[purpose] && Y.PURPOSES[purpose].blocked ? 'YOUTUBE_PUBLIC_PUBLISH_BLOCKED' : 'YT_PURPOSE_NOT_ENABLEABLE' };
  const args = { purpose, enable: enable === true, scopes: Y.PURPOSES[purpose].scopes.map(x => x.split('/').pop()), write: Y.PURPOSES[purpose].write, requiresNewConsent: true, singleUse: true, noOAuthStarted: true };
  return { ok: true, reasonCode: 'YT_PURPOSE_REQUEST_READY', tool: 'youtube_purpose_enable', args, display: [enable ? 'ENABLE ONE PURPOSE' : 'DISABLE ONE PURPOSE', 'Scopes: ' + args.scopes.join(', '), 'No sign-in is started', 'You still connect the account yourself'] };
}
function runPurpose(a) {
  if (killed()) throw fail('KILL_SWITCH_ACTIVE'); const args = strip(a); approvedId('youtube_purpose_enable', args);
  const p = purposeProposal(args); if (!p.ok) throw fail(p.reasonCode); if (JSON.stringify(p.args) !== JSON.stringify(args)) throw fail('YT_PURPOSE_REQUEST_MISMATCH');
  const s = state.get(KEYS.purposes) || {}; s[args.purpose] = { enabled: args.enable, at: new Date().toISOString() }; state.put(KEYS.purposes, s);
  return { state: args.enable ? 'enabled' : 'disabled', purpose: args.purpose, scopes: args.scopes, oauthStarted: false, adapter: 'not_implemented' };
}

// ---- 2) Paper oturumu
function session(now = Date.now()) { const s = state.get(KEYS.session); if (!s) return null; if (s.state === 'active' && now >= Date.parse(s.expiresAt)) return { ...s, state: 'expired' }; return s; }
function sessionProposal(req) { if (!Paper) return { ok: false, reasonCode: 'PAPER_NOT_IN_EDITION' }; const p = Paper.sessionProposal(req, { killSwitch: killed() }); if (!p.ok) return p; const cur = session(); if (cur && cur.state === 'active') return { ok: false, reasonCode: 'PAPER_SESSION_ALREADY_ACTIVE' }; return p; }
function runSession(a) {
  if (killed()) throw fail('PAPER_KILL_SWITCH_ACTIVE'); const args = strip(a); const id = approvedId('trade_paper_session', args);
  const { contractVersion, realMoney, liveExecution, singleUse, noRetry, ...req } = args; const p = sessionProposal(req); if (!p.ok) throw fail(p.reasonCode);
  if (p.bindingHash !== Paper.sha(args)) throw fail('PAPER_SESSION_APPROVAL_REQUIRED');
  const now = Date.now(); const s = { id: 'ps-' + p.bindingHash.slice(0, 12), approvalId: id, bindingHash: p.bindingHash, mode: args.mode, target: args.target, symbol: args.symbol, strategy: args.strategy, risk: args.risk, orders: 0, state: 'active', startedAt: new Date(now).toISOString(), expiresAt: new Date(now + args.risk.sessionMinutes * 60000).toISOString() };
  state.put(KEYS.session, s); return { state: 'active', sessionId: s.id, expiresAt: s.expiresAt, maxOrders: args.risk.maxOrders, realMoney: false, liveExecution: 'not_implemented', note: 'Adds stricter limits to the existing paper engine; it does not start, stop or reconfigure the engine.' };
}
// Trader emir kapisi. Etkin oturum YOKSA { allowed: true, limits: null } (mevcut davranis degismez). Oturum varsa: sure, emir sayisi ve kill switch.
function orderGate(symbol, now = Date.now()) {
  const s = session(now); if (!s || s.state !== 'active') return { allowed: true, limits: null };
  if (killed()) return { allowed: false, reason: 'PAPER_KILL_SWITCH_ACTIVE', limits: s.risk };
  if (s.symbol !== symbol) return { allowed: false, reason: 'PAPER_SESSION_SYMBOL_MISMATCH', limits: s.risk };
  if (s.orders >= s.risk.maxOrders) return { allowed: false, reason: 'PAPER_SESSION_ORDER_LIMIT_REACHED', limits: s.risk };
  return { allowed: true, limits: s.risk, sessionId: s.id };
}
function recordOrder() { const s = state.get(KEYS.session); if (s && s.state === 'active') { s.orders = (s.orders || 0) + 1; if (s.orders >= s.risk.maxOrders) s.note = 'order limit reached'; state.put(KEYS.session, s); } }
// Daha siki olan gecerlidir; oturum yoksa trader'in kendi siniri.
function effectiveRisk(traderRisk, now = Date.now()) { const s = session(now); if (!s || s.state !== 'active') return traderRisk; return { ...traderRisk, maxDailyLossPct: Math.min(traderRisk.maxDailyLossPct, s.risk.maxDailyLossPct), maxPositionPct: Math.min(traderRisk.maxPositionPct, s.risk.maxPositionPct) }; }

function status() {
  const s = session(); return { purposes: purposeState(), paperSession: s ? { id: s.id, state: s.state, mode: s.mode, symbol: s.symbol, orders: s.orders, maxOrders: s.risk.maxOrders, expiresAt: s.expiresAt } : null,
    riskDefaults: Paper ? Paper.riskPolicy() : null, riskLimits: Paper ? Paper.RISK_LIMITS : null, liveExecution: 'not_implemented', readOnly: true };
}
const O = { type: 'object', properties: {} };
const TOOLS = [
  { name: 'youtube_purpose_enable', risk: 'external', internalOnly: true, description: 'Tanimli bir YouTube okuma/yanit amacini etkin veya devre disi isaretler (OAuth BASLATMAZ). Yalniz HUD onay istegiyle calisir.', parameters: O, run: a => runPurpose(a) },
  { name: 'trade_paper_session', risk: 'money', internalOnly: true, description: 'Sinirli bir paper/demo oturumu baslatir (gercek para yok; live uygulanmadi). Yalniz HUD onay istegiyle calisir.', parameters: O, run: a => runSession(a) },
];
module.exports = { TOOLS, KEYS, ENABLEABLE, purposeProposal, sessionProposal, runPurpose, runSession, purposeState, enabledPurposes, session, orderGate, recordOrder, effectiveRisk, status };
