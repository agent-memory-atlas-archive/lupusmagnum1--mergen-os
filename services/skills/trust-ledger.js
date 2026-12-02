// Mergen OS - Trust Ledger (Faz 7). Skill bazinda basari, duzeltme, hata/geri alma, sure, maliyet, hassasiyet ve onay kabul/ret.
// Arac bazli guven (ops.trust) degismez; bu tablo skill katmanini ekler. Gizli deger saklanmaz: not alanlari redakte edilir.
const { db } = require('../core/db');
db.exec(`CREATE TABLE IF NOT EXISTS trust_ledger (id INTEGER PRIMARY KEY, subject TEXT NOT NULL, kind TEXT DEFAULT 'skill', event TEXT NOT NULL, ok INTEGER, duration_ms INTEGER, cost_usd REAL DEFAULT 0, sensitivity TEXT DEFAULT 'normal', approval TEXT, workspace TEXT DEFAULT 'personal', note TEXT, ts TEXT DEFAULT (datetime('now','localtime')));
CREATE INDEX IF NOT EXISTS idx_trust_ledger_subject ON trust_ledger(subject, ts);`);
const EVENTS = ['success', 'failure', 'correction', 'rollback', 'approval', 'blocked'];

function record({ subject, kind = 'skill', event, ok = null, durationMs = null, costUSD = 0, sensitivity = 'normal', approval = null, workspace = 'personal', note = '' }) {
  if (!subject || !EVENTS.includes(event)) throw new Error('Gecersiz trust kaydi');
  if (approval && !['accepted', 'rejected'].includes(approval)) throw new Error('approval: accepted|rejected');
  const clean = require('../core/secret-scanner').redact(String(note || '')).slice(0, 500);
  try { db.prepare('INSERT INTO trust_ledger(subject,kind,event,ok,duration_ms,cost_usd,sensitivity,approval,workspace,note) VALUES (?,?,?,?,?,?,?,?,?,?)').run(subject, kind, event, ok == null ? null : (ok ? 1 : 0), durationMs, costUSD, sensitivity, approval, workspace, clean); } catch (e) {}
  return true;
}
function summary(subject = null) {
  let rows = []; try { rows = db.prepare(`SELECT subject, event, ok, duration_ms, cost_usd, approval FROM trust_ledger WHERE ts>datetime('now','localtime','-90 days') ${subject ? 'AND subject=?' : ''}`).all(...(subject ? [subject] : [])); } catch (e) {}
  const m = {};
  for (const r of rows) {
    const s = m[r.subject] = m[r.subject] || { subject: r.subject, runs: 0, success: 0, failure: 0, correction: 0, rollback: 0, accepted: 0, rejected: 0, blocked: 0, totalMs: 0, costUSD: 0 };
    if (r.event === 'success') { s.runs++; s.success++; } else if (r.event === 'failure') { s.runs++; s.failure++; } else if (r.event === 'correction') s.correction++; else if (r.event === 'rollback') s.rollback++; else if (r.event === 'blocked') s.blocked++;
    if (r.approval === 'accepted') s.accepted++; if (r.approval === 'rejected') s.rejected++;
    s.totalMs += r.duration_ms || 0; s.costUSD += r.cost_usd || 0;
  }
  return Object.values(m).map(s => {
    const successRate = s.runs ? s.success / s.runs : null; const asked = s.accepted + s.rejected;
    // Skor: basari %50, onay kabul %30, duzeltme/geri alma cezasi; veri yoksa null (uydurulmaz)
    const score = s.runs || asked ? Math.max(0, Math.round(((successRate ?? 0.8) * 50) + ((asked ? s.accepted / asked : 0.7) * 30) + 20 - (s.correction * 3) - (s.rollback * 10))) : null;
    return { ...s, successRate: successRate == null ? null : +(successRate * 100).toFixed(0), avgMs: s.runs ? Math.round(s.totalMs / s.runs) : null, costUSD: +s.costUSD.toFixed(4), score };
  }).sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
}
module.exports = { record, summary, EVENTS };
