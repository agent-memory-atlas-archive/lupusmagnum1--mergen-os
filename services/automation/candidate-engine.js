// Mergen OS — Faz 3: kanita dayali otomasyon ADAYI motoru. YALNIZ ONERI uretir (etkinlestirme: automation/promote.js, kullanicinin HUD tiklamasiyla).
// - Workflow/schedule/skill OLUSTURMAZ, next_run DEGISTIRMEZ, arac/workflow CALISTIRMAZ, onay kuyruguna YAZMAZ.
// - Kaynaklar salt-okunur: proofs, commands (yalniz kanal 'hud', maskeli), audit, approvals, skill_runs, trust_ledger, schedules.
//   `messages` tablosu ASLA okunmaz. Ham arguman/komut metni saklanmaz; yalnizca maskeli imza ve kanit referansi (tablo:id).
// - Gozlem kapsami mevcut Shadow gozlemcisinin opt-in kapsamlaridir (varsayilan bos = kapali). Motor kapsami kendisi acmaz.
// - Kill switch aktifken tarama ve durum degisikligi fail-closed reddedilir; listeleme salt-okunurdur.
// - Tek yazma: yerel `automation_candidates` tablosu (islem/transaction icinde) ve audit kaydi.
'use strict';
const crypto = require('crypto');
const { db, audit } = require('../core/db');

const MIGRATION = `CREATE TABLE IF NOT EXISTS automation_candidates (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, scope TEXT NOT NULL, title TEXT NOT NULL, pattern TEXT NOT NULL,
  evidence TEXT NOT NULL, repetition_count INTEGER NOT NULL, distinct_days INTEGER NOT NULL, distinct_sessions INTEGER NOT NULL,
  first_seen TEXT NOT NULL, last_seen TEXT NOT NULL, est_minutes_month REAL NOT NULL, risk TEXT NOT NULL,
  proposed_trigger TEXT NOT NULL, proposed_actions TEXT NOT NULL, permissions TEXT NOT NULL, approval_required INTEGER NOT NULL,
  automation_blocked INTEGER NOT NULL DEFAULT 0, rollback_plan TEXT NOT NULL, expires_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','dismissed','promoted','expired')),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, dismissed_at TEXT);
CREATE INDEX IF NOT EXISTS automation_candidates_status ON automation_candidates(status);`;
// Geri alma (yalniz acik onayla; veri silme sayilir): DROP TABLE automation_candidates;
const ROLLBACK_SQL = 'DROP TABLE IF EXISTS automation_candidates';
db.exec(MIGRATION);

const STATUSES = ['new', 'dismissed', 'promoted', 'expired'];
const RISKS = require('../core/risk').RISKS.concat(['unclassified']);   // tek kaynak + aday motoruna ozgu sinif
const RISK_RANK = { read: 0, internal: 1, unclassified: 2, write: 3, external: 4, money: 5 };
const T = { MIN_REPEATS: 5, MIN_DAYS: 3, MIN_SESSIONS: 3, SESSION_GAP_MIN: 30, WINDOW_DAYS: 30, EXPIRY_DAYS: 30, REGULAR_MIN_DAYS: 4, REGULAR_TOL_MIN: 30, SIMILARITY: 0.8, DUP_CONTAINMENT: 0.7 };
const MIN_PER_RUN = { read: 1, internal: 2, unclassified: 2, write: 3, external: 3, money: 3 };
const SELF = /^(automation|shadow)[:_-]|automation-opportunity-miner|candidate/i;
const SENSITIVE_KEY = /pass|pwd|token|secret|api[_-]?key|auth|cookie|cred|session|bearer|private|otp|pin\b|card|iban|account/i;
const ROLLBACK_PLAN = 'Proposal only: dismiss hides it (reversible). No workflow, schedule, skill or tool setting is created. A future promotion would create a disabled draft that can simply be removed.';

// ---------------- Maskeleme / normalizasyon (saf) ----------------
let redactFn = s => s; try { redactFn = require('../core/secret-scanner').redact; } catch (e) {}
function maskText(s, max = 120) {
  let t = redactFn(String(s == null ? '' : s));
  t = t.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '<email>')
    .replace(/\bhttps?:\/\/\S+/gi, '<url>')
    .replace(/(?:[A-Za-z]:\\|\\\\)[^\s"'<>|]*/g, '<path>').replace(/(?:^|\s)(?:\.{0,2}\/)?(?:[\w.-]+\/){1,}[\w.-]+/g, ' <path>')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '<id>').replace(/\b[0-9a-f]{12,}\b/gi, '<id>')
    .replace(/\b\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}(?::\d{2})?)?\b/g, '<date>').replace(/\b\d{1,2}[./]\d{1,2}[./]\d{2,4}\b/g, '<date>')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, '<time>').replace(/[#@]?\d+(?:[.,]\d+)*/g, '#')
    .replace(/\s+/g, ' ').trim().toLowerCase();
  return t.length > max ? t.slice(0, max - 1) + '…' : t;
}
// Arguman imzasi: anahtarlar + yalniz kisa/zararsiz deger sablonlari; hassas anahtarlarin degeri asla tutulmaz
function argSignature(raw) {
  let o; try { o = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { return '{…}'; }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return '{}';
  return '{' + Object.keys(o).sort().slice(0, 8).map(k => {
    if (SENSITIVE_KEY.test(k)) return k + ':[REDACTED]';
    const v = o[k]; if (v == null || typeof v === 'boolean') return k + ':' + String(v);
    if (typeof v === 'number') return k + ':#';
    if (typeof v === 'object') return k + ':{…}';
    // Yalniz tek kelimelik, enum benzeri degerler tutulur (ornek: paper, ai); serbest metin kisisel icerik tasiyabilir -> <text>
    const m = maskText(v, 24); return k + ':' + (/^[a-z0-9_.#<>-]{1,20}$/.test(m) && !/redacted/.test(m) ? m : '<text>');
  }).join(',') + '}';
}
const tokens = s => new Set(String(s).split(/[^a-z0-9ğüşıöçà-ÿ<>#]+/i).filter(w => w.length >= 2));
// Kapsama: aday sablonunun anlamli kelimelerinin workflow metninde bulunma orani (uzun istemleri cezalandirmaz)
function containment(a, b) { const A = [...(a instanceof Set ? a : tokens(a))].filter(w => w.length >= 3 && !/^[#<]/.test(w)); const B = b instanceof Set ? b : tokens(b); if (!A.length) return 0; return A.filter(w => B.has(w)).length / A.length; }
function jaccard(a, b) { const A = a instanceof Set ? a : tokens(a), B = b instanceof Set ? b : tokens(b); if (!A.size && !B.size) return 1; let i = 0; for (const x of A) if (B.has(x)) i++; return i / (A.size + B.size - i); }
const day = ts => String(ts).slice(0, 10);
const toMs = ts => Date.parse(String(ts).replace(' ', 'T'));
const minuteOfDay = ts => { const m = String(ts).match(/[ T](\d{2}):(\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const pad = n => String(n).padStart(2, '0');
const fmtTs = ms => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
const sid = s => 'ac-' + crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);

// Oturumlara bolme: ayni kaynakta ardisik kayitlar arasi bosluk <= SESSION_GAP_MIN
function sessions(rows) {
  const out = []; let cur = null; const gap = T.SESSION_GAP_MIN * 60e3;
  for (const r of [...rows].sort((a, b) => toMs(a.ts) - toMs(b.ts))) { if (!cur || toMs(r.ts) - cur.end > gap) { cur = { rows: [], end: 0 }; out.push(cur); } cur.rows.push(r); cur.end = toMs(r.ts); }
  return out;
}
// Zaman duzenliligi: gun basina ilk olay; >=REGULAR_MIN_DAYS gun medyanin +-tolerans icinde ise gunluk tetik onerisi
function regularity(tsList) {
  const first = {}; for (const ts of tsList) { const d = day(ts), m = minuteOfDay(ts); if (m == null) continue; if (first[d] == null || m < first[d]) first[d] = m; }
  const mins = Object.values(first).sort((a, b) => a - b); if (mins.length < T.REGULAR_MIN_DAYS) return null;
  const med = mins[Math.floor(mins.length / 2)]; const near = mins.filter(m => Math.abs(m - med) <= T.REGULAR_TOL_MIN).length;
  return near >= T.REGULAR_MIN_DAYS ? { type: 'daily', at: `${pad(Math.floor(med / 60))}:${pad(med % 60)}`, days_matching: near } : null;
}
function eligible(g) { return g.count >= T.MIN_REPEATS && (g.days >= T.MIN_DAYS || g.sessions >= T.MIN_SESSIONS); }

// Arac risk siniflari mevcut arac kaydindan; bilinmeyen arac 'unclassified' (onay gerekir)
let toolRisk = () => 'unclassified';
function setToolRiskResolver(fn) { toolRisk = fn; }
try { const { byName } = require('../core/tools'); toolRisk = n => (byName[n] && RISKS.includes(byName[n].risk) ? byName[n].risk : 'unclassified'); } catch (e) {}
const maxRisk = list => list.reduce((a, r) => (RISK_RANK[r] > RISK_RANK[a] ? r : a), 'read');

const q = (sql, ...a) => { try { return db.prepare(sql).all(...a); } catch (e) { return []; } };
function scopes() { try { return require('../skills/shadow-observer').scopes(); } catch (e) { return []; } }
function killed() { try { return require('../core/guard').killed(); } catch (e) { return true; } } // belirsizse fail-closed

// Mevcut workflow'lar (tekrar onerme): ad + istem tokenlari ve istemde gecen arac adlari
function existingWorkflows() {
  return q('SELECT id, name, prompt FROM schedules').map(s => ({ id: s.id, toks: tokens(maskText((s.name || '') + ' ' + (s.prompt || ''), 400)), text: String((s.name || '') + ' ' + (s.prompt || '')).toLowerCase() }));
}
function duplicateOf(wfs, { template, tools: tl = [] }) {
  for (const w of wfs) {
    if (template && containment(tokens(template), w.toks) >= T.DUP_CONTAINMENT) return w.id;
    if (tl.length && tl.every(t => w.text.includes(String(t).toLowerCase()))) return w.id;
  }
  return null;
}

// Aday nesnesi (saf)
function buildCandidate({ kind, scope, title, pattern, evidence, rows, sessionsCount, actions, nowMs, windowDays }) {
  const risks = actions.map(a => a.risk); const risk = risks.length ? maxRisk(risks) : 'unclassified';
  const blocked = risk === 'external' || risk === 'money';
  const approval = blocked || ['write', 'unclassified'].includes(risk) || actions.some(a => a.risk === 'write');
  const ts = rows.map(r => r.ts).sort();
  const reg = regularity(ts);
  const perMonth = rows.length / Math.max(1, windowDays) * 30;
  const perRun = actions.reduce((s, a) => s + (MIN_PER_RUN[a.risk] || 2), 0) || 2;
  return {
    id: sid(kind + '|' + scope + '|' + pattern), kind, scope, title, pattern,
    evidence: evidence.slice(0, 50), repetition_count: rows.length, distinct_days: new Set(ts.map(day)).size, distinct_sessions: sessionsCount,
    first_seen: ts[0], last_seen: ts[ts.length - 1], est_minutes_month: Math.round(perMonth * perRun),
    risk, proposed_trigger: reg || { type: 'manual', note: 'No regular time detected; the user would choose the trigger.' },
    proposed_actions: blocked ? [] : actions.map(a => ({ type: a.type, target: a.target, signature: a.signature, risk: a.risk })),
    permissions: actions.map(a => ({ target: a.target, risk: a.risk })), approval_required: approval, automation_blocked: blocked,
    rollback_plan: ROLLBACK_PLAN, expires_at: fmtTs(nowMs + T.EXPIRY_DAYS * 864e5), status: 'new',
  };
}

// ---------------- Analiz (salt-okunur; saf cikti) ----------------
function analyze({ now = Date.now(), windowDays = T.WINDOW_DAYS, scopeList = scopes() } = {}) {
  const sc = scopeList.filter(s => ['tools', 'workflows', 'skills'].includes(s));
  if (!sc.length) return { enabled: false, scopes: [], candidates: [], suppressed: [], note: 'Observation scopes are off; nothing is analysed.' };
  const since = fmtTs(now - windowDays * 864e5); const wfs = existingWorkflows();
  const out = []; const suppressed = [];
  const push = (c, dupInput) => { const d = duplicateOf(wfs, dupInput); if (d) suppressed.push({ pattern: c.pattern, workflow: d }); else out.push(c); };

  if (sc.includes('tools')) {
    // Elle calisan araclar: workflow ve ajan alt-ekibi (crew) cagrilari zaten otomatik; golge (shadow) kayitlar haric
    const rows = q(`SELECT id, tool, args, ts FROM proofs WHERE shadow=0 AND origin NOT IN ('workflow') AND origin NOT LIKE 'crew:%' AND ts>=? ORDER BY ts`, since)
      .filter(r => r.tool && !SELF.test(r.tool));
    const ses = sessions(rows);
    const sesOf = new Map(); ses.forEach((s, i) => s.rows.forEach(r => sesOf.set(r.id, i)));
    // 1) Ayni arac + benzer arguman imzasi
    const groups = new Map();
    for (const r of rows) { const sig = argSignature(r.args); const k = r.tool + ' ' + sig; if (!groups.has(k)) groups.set(k, { tool: r.tool, sig, rows: [] }); groups.get(k).rows.push(r); }
    for (const g of groups.values()) {
      const meta = { count: g.rows.length, days: new Set(g.rows.map(r => day(r.ts))).size, sessions: new Set(g.rows.map(r => sesOf.get(r.id))).size };
      if (!eligible(meta)) continue;
      const risk = toolRisk(g.tool);
      push(buildCandidate({ kind: 'repeated-tool', scope: 'tools', title: `${g.tool} ran manually ${meta.count} times on ${meta.days} days`, pattern: `${g.tool} ${g.sig}`,
        evidence: g.rows.map(r => 'proofs:' + r.id), rows: g.rows, sessionsCount: meta.sessions, actions: [{ type: 'tool', target: g.tool, signature: g.sig, risk }], nowMs: now, windowDays }), { tools: [g.tool] });
    }
    // 2) Ayni oturumda tekrar eden arac dizileri (2-3 adim)
    const seqs = new Map();
    ses.forEach((s, si) => {
      const tl = s.rows.map(r => r.tool).filter((t, i, a) => i === 0 || a[i - 1] !== t); const seen = new Set();
      for (const n of [2, 3]) for (let i = 0; i + n <= tl.length; i++) { const key = tl.slice(i, i + n).join(' > '); if (new Set(tl.slice(i, i + n)).size < n || seen.has(key)) continue; seen.add(key);
        if (!seqs.has(key)) seqs.set(key, { tools: tl.slice(i, i + n), sessions: [] }); seqs.get(key).sessions.push(si); }
    });
    for (const [key, g] of seqs) {
      const rowsIn = g.sessions.flatMap(si => ses[si].rows.filter(r => g.tools.includes(r.tool)));
      const first = g.sessions.map(si => ses[si].rows[0]);
      const meta = { count: g.sessions.length, days: new Set(first.map(r => day(r.ts))).size, sessions: g.sessions.length };
      if (!eligible(meta)) continue;
      push(buildCandidate({ kind: 'tool-sequence', scope: 'tools', title: `Sequence ${key} repeated in ${meta.sessions} sessions`, pattern: key,
        evidence: rowsIn.map(r => 'proofs:' + r.id), rows: first, sessionsCount: meta.sessions, actions: g.tools.map(t => ({ type: 'tool', target: t, signature: '{…}', risk: toolRisk(t) })), nowMs: now, windowDays }), { tools: g.tools });
    }
  }

  if (sc.includes('workflows')) {
    // Elle yazilan HUD komutlari: yalnizca maskeli/normalize sablon; benzerlik kumelemesi
    const rows = q(`SELECT id, text, ts FROM commands WHERE channel='hud' AND ts>=? ORDER BY ts`, since).map(r => ({ id: r.id, ts: r.ts, tpl: maskText(r.text) })).filter(r => r.tpl && !SELF.test(r.tpl));
    const ses = sessions(rows); const sesOf = new Map(); ses.forEach((s, i) => s.rows.forEach(r => sesOf.set(r.id, i)));
    const clusters = [];
    for (const r of rows) { const tk = tokens(r.tpl); let c = clusters.find(x => jaccard(tk, x.toks) >= T.SIMILARITY); if (!c) { c = { tpl: r.tpl, toks: tk, rows: [] }; clusters.push(c); } c.rows.push(r); }
    for (const c of clusters) {
      const meta = { count: c.rows.length, days: new Set(c.rows.map(r => day(r.ts))).size, sessions: new Set(c.rows.map(r => sesOf.get(r.id))).size };
      if (!eligible(meta)) continue;
      push(buildCandidate({ kind: 'repeated-command', scope: 'workflows', title: `Similar request repeated ${meta.count} times on ${meta.days} days`, pattern: c.tpl,
        evidence: c.rows.map(r => 'commands:' + r.id), rows: c.rows, sessionsCount: meta.sessions, actions: [{ type: 'agent-prompt', target: c.tpl, signature: 'masked template', risk: 'unclassified' }], nowMs: now, windowDays }), { template: c.tpl });
    }
  }

  if (sc.includes('skills')) {
    const rows = q(`SELECT id, skill, input_summary, ts FROM skill_runs WHERE channel='hud' AND status IN ('ok','dry-run') AND ts>=? ORDER BY ts`, since).filter(r => !SELF.test(r.skill));
    const ses = sessions(rows); const sesOf = new Map(); ses.forEach((s, i) => s.rows.forEach(r => sesOf.set(r.id, i)));
    const groups = new Map(); for (const r of rows) { if (!groups.has(r.skill)) groups.set(r.skill, []); groups.get(r.skill).push(r); }
    for (const [skill, g] of groups) {
      const meta = { count: g.length, days: new Set(g.map(r => day(r.ts))).size, sessions: new Set(g.map(r => sesOf.get(r.id))).size };
      if (!eligible(meta)) continue;
      push(buildCandidate({ kind: 'repeated-skill', scope: 'skills', title: `Skill ${skill} ran manually ${meta.count} times on ${meta.days} days`, pattern: 'skill ' + skill,
        evidence: g.map(r => 'skill_runs:' + r.id), rows: g, sessionsCount: meta.sessions, actions: [{ type: 'skill', target: skill, signature: '{…}', risk: 'internal' }], nowMs: now, windowDays }), { template: 'skill ' + skill });
    }
  }
  return { enabled: true, scopes: sc, candidates: out, suppressed };
}

// ---------------- Depolama ----------------
const J = v => JSON.stringify(v);
const parse = r => r && ({ ...r, evidence: JSON.parse(r.evidence), proposed_trigger: JSON.parse(r.proposed_trigger), proposed_actions: JSON.parse(r.proposed_actions), permissions: JSON.parse(r.permissions), approval_required: !!r.approval_required, automation_blocked: !!r.automation_blocked });
// Etkin durum: suresi dolmus 'new' aday listelemede 'expired' gorunur (yazmadan)
function effective(c, now = Date.now()) { return c.status === 'new' && toMs(c.expires_at) <= now ? { ...c, status: 'expired' } : c; }

function list({ status, now = Date.now() } = {}) {
  const rows = q('SELECT * FROM automation_candidates ORDER BY last_seen DESC').map(parse).map(c => effective(c, now));
  const res = status && status !== 'all' ? rows.filter(c => c.status === status) : rows;
  const seen = new Set();
  const deduped = [];
  for (const c of res) {
    const key = (c.pattern || c.title || '').trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(c);
  }
  return deduped;
}
function get(id) { const r = db.prepare('SELECT * FROM automation_candidates WHERE id=?').get(String(id)); return r ? parse(r) : null; }

// Kullanicinin tetikledigi tarama: analiz + yerel tabloya yazma (islem icinde). Kill switch -> reddedilir.
function scan({ now = Date.now(), by = 'user', windowDays = T.WINDOW_DAYS, scopeList } = {}) {
  if (killed()) return { ok: false, blocked: 'kill-switch', created: 0, updated: 0, expired: 0, note: 'Kill switch is on: candidate analysis is paused (fail-closed).' };
  const a = analyze({ now, windowDays, scopeList: scopeList || scopes() });
  if (!a.enabled) return { ok: true, enabled: false, created: 0, updated: 0, expired: 0, note: a.note };
  const stamp = fmtTs(now); let created = 0, updated = 0, expired = 0;
  db.exec('BEGIN');
  try {
    for (const c of a.candidates) {
      const prev = db.prepare('SELECT status, expires_at, created_at FROM automation_candidates WHERE id=?').get(c.id);
      if (!prev) {
        db.prepare(`INSERT INTO automation_candidates (id,kind,scope,title,pattern,evidence,repetition_count,distinct_days,distinct_sessions,first_seen,last_seen,est_minutes_month,risk,proposed_trigger,proposed_actions,permissions,approval_required,automation_blocked,rollback_plan,expires_at,status,created_at,updated_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, 'new', ?, ?)`).run(c.id, c.kind, c.scope, c.title, c.pattern, J(c.evidence), c.repetition_count, c.distinct_days, c.distinct_sessions, c.first_seen, c.last_seen, c.est_minutes_month, c.risk, J(c.proposed_trigger), J(c.proposed_actions), J(c.permissions), c.approval_required ? 1 : 0, c.automation_blocked ? 1 : 0, c.rollback_plan, c.expires_at, stamp, stamp);
        created++;
      } else {
        // Kanit tazelenir; kullanici karari (dismissed/promoted) korunur; suresi dolmus aday yeni kanitla yeniden acilir
        const reopen = prev.status === 'expired' || (prev.status === 'new' && toMs(prev.expires_at) <= now);
        db.prepare(`UPDATE automation_candidates SET title=?, evidence=?, repetition_count=?, distinct_days=?, distinct_sessions=?, first_seen=?, last_seen=?, est_minutes_month=?, risk=?, proposed_trigger=?, proposed_actions=?, permissions=?, approval_required=?, automation_blocked=?, updated_at=?${reopen ? ", status='new', expires_at=?" : ''} WHERE id=?`)
          .run(...[c.title, J(c.evidence), c.repetition_count, c.distinct_days, c.distinct_sessions, c.first_seen, c.last_seen, c.est_minutes_month, c.risk, J(c.proposed_trigger), J(c.proposed_actions), J(c.permissions), c.approval_required ? 1 : 0, c.automation_blocked ? 1 : 0, stamp].concat(reopen ? [c.expires_at] : []).concat([c.id]));
        updated++;
      }
    }
    expired = db.prepare(`UPDATE automation_candidates SET status='expired', updated_at=? WHERE status='new' AND expires_at<=?`).run(stamp, stamp).changes;
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  audit(by, 'automation:scan', `scopes=${a.scopes.join('+')} created=${created} updated=${updated} expired=${expired} suppressed=${a.suppressed.length}`, true);
  return { ok: true, enabled: true, scopes: a.scopes, created, updated, expired, suppressed: a.suppressed.length };
}

// Geri alinabilir kullanici karari: dismiss <-> restore. Promote bu fazda yok (Faz 4).
function setStatus(id, to, { by = 'user', now = Date.now() } = {}) {
  if (killed()) throw new Error('Kill switch is on: candidate changes are paused (fail-closed).');
  const c = get(id); if (!c) throw new Error('Candidate not found');
  if (to === 'dismissed' && c.status !== 'new') throw new Error('Only new candidates can be dismissed');
  if (to === 'new' && c.status !== 'dismissed') throw new Error('Only dismissed candidates can be restored');
  if (!['dismissed', 'new'].includes(to)) throw new Error('Unsupported status change');
  const stamp = fmtTs(now);
  db.prepare('UPDATE automation_candidates SET status=?, dismissed_at=?, updated_at=? WHERE id=?').run(to, to === 'dismissed' ? stamp : null, stamp, c.id);
  audit(by, to === 'dismissed' ? 'automation:dismiss' : 'automation:restore', c.id, true);
  return effective(get(c.id), now);
}
const dismiss = (id, o) => setStatus(id, 'dismissed', o);
const restore = (id, o) => setStatus(id, 'new', o);
// Etkinlestirme artik automation/promote.js'te (kullanici karari 2026-10-25; Faz 4 tamamlandi). Bu modul yine oneri uretir; yalniz durumu isaretler.
function markPromoted(id, { by = 'user', detail = '', now = Date.now() } = {}) {
  const c = get(id); if (!c) throw new Error('Candidate not found'); if (c.status !== 'new') throw new Error('Only new candidates can be turned on');
  const stamp = fmtTs(now); db.prepare("UPDATE automation_candidates SET status='promoted', updated_at=? WHERE id=?").run(stamp, c.id);
  audit(by, 'automation:promote', `${c.id} ${String(detail).slice(0, 60)}`, true); return effective(get(c.id), now);
}
function promote(id, opts, deps) { return require('./promote').enable(id, opts, deps); }

function status({ now = Date.now() } = {}) {
  const all = list({ now }); const counts = Object.fromEntries(STATUSES.map(s => [s, all.filter(c => c.status === s).length]));
  const last = q("SELECT ts, detail FROM audit WHERE action='automation:scan' ORDER BY id DESC LIMIT 1")[0] || null;
  return { engine: true, proposalOnly: true, scopes: scopes(), killSwitch: killed(), thresholds: { ...T }, counts, lastScan: last ? last.ts : null };
}

module.exports = { MIGRATION, ROLLBACK_SQL, STATUSES, RISKS, THRESHOLDS: T, maskText, argSignature, jaccard, containment, sessions, regularity, eligible, buildCandidate, analyze, scan, list, get, dismiss, restore, promote, markPromoted, status, effective, setToolRiskResolver };
