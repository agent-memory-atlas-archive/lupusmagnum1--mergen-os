// Mergen OS - Capability/entitlement manifestleri (Faz 8). Free/Local, Creator, Developer, Research, Sales, Finance surumleri.
// Yalnizca TANIM: gercek lisans, odeme veya abonelik baglanmaz; hicbir ozellik kilitlenmez (enforced=false). Bilinmeyen surum/yetenek = izin yok.
const { db } = require('../core/db');
db.exec(`CREATE TABLE IF NOT EXISTS capability_entitlements (edition TEXT NOT NULL, capability TEXT NOT NULL, kind TEXT DEFAULT 'skill', note TEXT, updated TEXT DEFAULT (datetime('now','localtime')), PRIMARY KEY (edition, capability));`);

const CORE = ['proof-mode', 'workflow-health', 'recovery-brain', 'contextual-memory', 'context-time-machine', 'personal-briefing', 'policy-simulator', 'prompt-injection-firewall', 'secret-hygiene-scanner', 'config-drift-detector', 'cost-guard', 'data-retention-manager', 'connector-permission-auditor', 'workflow-canary-runner', 'failure-rehearsal', 'knowledge-quarantine', 'offline-survival-mode', 'workspace-isolation', 'attention-firewall', 'meeting-to-action'];
const EDITIONS = {
  'free-local': { label: 'Free / Local', description: 'Tamamen yerel cekirdek: guvenlik duzlemi, hafiza, brifing, kurtarma.', skills: CORE },
  creator: { label: 'Creator', description: 'Icerik hatti, kalite kapisi, turevler, firsat radari, gelir atfi, teklif taslagi.', skills: [...CORE, 'content-quality-gate', 'content-repurposer', 'opportunity-radar', 'revenue-attribution', 'offer-builder', 'research-intelligence'] },
  developer: { label: 'Developer', description: 'Repo koruyucu, release gate, runbook, skill derleyici/paketleyici, PC Use (onayli).', skills: [...CORE, 'repo-guardian', 'release-readiness-gate', 'runbook-library', 'skills-compiler', 'skill-marketplace-packager', 'digital-twin-sandbox', 'controlled-pc-use', 'automation-opportunity-miner'] },
  research: { label: 'Research', description: 'Kaynak manifestli arastirma ve bilgi karantinasi.', skills: [...CORE, 'research-intelligence', 'opportunity-radar'] },
  sales: { label: 'Sales', description: 'Takip ve teklif taslaklari; gonderim yok.', skills: [...CORE, 'lead-follow-up-analyst', 'offer-builder', 'revenue-attribution'] },
  finance: { label: 'Finance', description: 'Belge analizi ve paper trading analizi; emir/tavsiye yok.', skills: [...CORE, 'finance-document-analyst', ...(require('../core/edition').tradeEnabled ? ['paper-trading-analyst'] : []), 'entitlement-manager'] },
};

function seed() {
  try { const ins = db.prepare("INSERT OR IGNORE INTO capability_entitlements(edition,capability,kind,note) VALUES (?,?,'skill','manifest')");
    for (const [e, d] of Object.entries(EDITIONS)) for (const s of new Set(d.skills)) ins.run(e, s); } catch (e) {}
}
seed();
function editions() { return Object.entries(EDITIONS).map(([id, d]) => ({ id, label: d.label, description: d.description, capabilities: [...new Set(d.skills)].length, licensing: 'bagli degil', enforced: false })); }
function check(edition, capability) {
  const e = EDITIONS[edition]; if (!e) return { allowed: false, reason: 'bilinmeyen surum' };
  return { allowed: e.skills.includes(capability), edition, capability, enforced: false, reason: e.skills.includes(capability) ? 'manifestte var' : 'manifestte yok' };
}
function matrix() {
  const caps = [...new Set(Object.values(EDITIONS).flatMap(e => e.skills))].sort();
  return { editions: Object.keys(EDITIONS), rows: caps.map(c => ({ capability: c, ...Object.fromEntries(Object.entries(EDITIONS).map(([id, e]) => [id, e.skills.includes(c)])) })), enforced: false, note: 'Lisans/odeme/abonelik bagli degil; tum ozellikler yerel kullanicida acik kalir.' };
}
module.exports = { EDITIONS, editions, check, matrix };
