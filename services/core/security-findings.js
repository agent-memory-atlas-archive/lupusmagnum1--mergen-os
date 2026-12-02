// Mergen OS - Guvenlik bulgulari kaydi (Faz 1). Gizli deger ASLA saklanmaz: yalnizca kural, konum ve kisa parmak izi.
const { db } = require('./db');
db.exec(`CREATE TABLE IF NOT EXISTS security_findings (id INTEGER PRIMARY KEY, kind TEXT, source TEXT, rule TEXT, location TEXT, fingerprint TEXT, severity TEXT, status TEXT DEFAULT 'open', ts TEXT DEFAULT (datetime('now','localtime')));
CREATE INDEX IF NOT EXISTS idx_secfind_kind_ts ON security_findings(kind, ts);`);

function add({ kind, source = '', rule = '', location = '', fingerprint = '', severity = 'warn' }) {
  try { db.prepare('INSERT INTO security_findings(kind,source,rule,location,fingerprint,severity) VALUES (?,?,?,?,?,?)').run(String(kind).slice(0, 40), String(source).slice(0, 120), String(rule).slice(0, 80), String(location).slice(0, 200), String(fingerprint).slice(0, 16), severity); } catch (e) {}
}
function list(limit = 50, kind) { try { return kind ? db.prepare('SELECT * FROM security_findings WHERE kind=? ORDER BY id DESC LIMIT ?').all(kind, limit) : db.prepare('SELECT * FROM security_findings ORDER BY id DESC LIMIT ?').all(limit); } catch (e) { return []; } }
function attach(eventBus) { if (eventBus) eventBus.on('security:finding', f => add({ kind: f.kind, source: f.source, rule: (f.signals || []).join(','), severity: f.verdict === 'quarantine' ? 'high' : 'warn' })); }

module.exports = { add, list, attach };
