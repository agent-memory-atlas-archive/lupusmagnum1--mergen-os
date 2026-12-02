// Mergen OS - Connector Permission Auditor (Faz 3). Kayitli baglayici araclarini (gw_*, cx_*) politika matrisiyle karsilastirir.
// Yazma/disariya etki eden bir araç "read/internal" olarak kayitliysa veya eslemede yoksa bulgu uretir. YALNIZCA okur.
const { db } = require('../core/db');
db.exec(`CREATE TABLE IF NOT EXISTS connector_audits (id INTEGER PRIMARY KEY, tool TEXT, service TEXT, registered_risk TEXT, expected_risk TEXT, verdict TEXT, ts TEXT DEFAULT (datetime('now','localtime')))`);
const WRITE_VERB = /(send|create|update|delete|remove|post|upload|modify|manage|merge|push|comment|reply|archive|import|share|invite)/i;

function expectedFor(name) {
  const I = require('../integrations');
  const p = require('../core/tool-names').parse(name);
  if (p && p.provider === 'workspace') { const c = I.classifyWorkspace(p.tool); return c ? { service: c.service, risk: c.risk } : null; }
  if (p && p.provider === 'composio') { const c = I.classifyComposio(p.tool); return c ? { service: c.service, risk: c.risk } : null; }
  return { service: (p && p.connector) || 'custom', risk: 'read' }; // ozel baglayicilarda yalnizca read kayit edilebilir
}
function audit({ record = false } = {}) {
  const { tools } = require('../core/tools'); const rows = [];
  for (const t of tools.filter(x => require('../core/tool-names').isDynamic(x.name))) {
    const exp = expectedFor(t.name); const reg = typeof t.risk === 'function' ? t.risk({}) : t.risk; let verdict = 'ok';
    if (!exp) verdict = 'unmapped-registered'; // eslemede yok ama kayitli: olmamali
    else if (exp.risk !== reg) verdict = 'risk-mismatch';
    else if (require('../core/risk').isFree(reg) && WRITE_VERB.test(t.name) && !/draft/.test(t.name)) verdict = 'suspicious-write-verb';
    rows.push({ tool: t.name, service: exp ? exp.service : '?', registeredRisk: reg, expectedRisk: exp ? exp.risk : 'blocked', verdict });
  }
  if (record) for (const r of rows) { try { db.prepare('INSERT INTO connector_audits(tool,service,registered_risk,expected_risk,verdict) VALUES (?,?,?,?,?)').run(r.tool, r.service, r.registeredRisk, r.expectedRisk, r.verdict); } catch (e) {} }
  // Politika matrisi (servis x sinif) — HUD icin
  const I = require('../integrations'); const matrix = Object.entries(I.SERVICES).map(([k, v]) => ({ service: k, label: v.label, provider: v.provider, level: (I.profile(k) || {}).level, perms: v.perms }));
  return { tools: rows, problems: rows.filter(r => r.verdict !== 'ok'), matrix };
}
module.exports = { audit, expectedFor };
