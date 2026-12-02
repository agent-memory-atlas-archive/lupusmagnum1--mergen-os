// Mergen OS - Workspace namespace altyapisi (Faz 8). personal / demo / customer-<ad> ayrimi.
// Contextual Mind zaten `workspace` alaniyla calisir; bu modul namespace kaydini tutar, `context_workspaces` ile esler
// ve yerel cikti yollarini namespace basina ayirir. Gercek musteri/hesap baglamaz; varsayilan aktif namespace 'personal'.
const path = require('path');
const { db, audit, DATA_DIR } = require('../core/db');
db.exec(`CREATE TABLE IF NOT EXISTS workspace_namespaces (name TEXT PRIMARY KEY, kind TEXT NOT NULL, label TEXT, cloud_allowed INTEGER DEFAULT 1, created TEXT DEFAULT (datetime('now','localtime')), note TEXT);
CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT);`);
const KINDS = ['personal', 'demo', 'customer'];
const NAME = /^(personal|demo|customer-[a-z0-9][a-z0-9-]{1,30})$/;

function ensureDefaults() {
  try {
    db.prepare("INSERT OR IGNORE INTO workspace_namespaces(name,kind,label,cloud_allowed,note) VALUES ('personal','personal','Kisisel',1,'Varsayilan')").run();
    db.prepare("INSERT OR IGNORE INTO workspace_namespaces(name,kind,label,cloud_allowed,note) VALUES ('demo','demo','Demo (sentetik veri)',0,'Gercek veri girilmemeli')").run();
  } catch (e) {}
}
ensureDefaults();
function list() { try { return db.prepare('SELECT * FROM workspace_namespaces ORDER BY created').all().map(r => ({ ...r, cloud_allowed: !!r.cloud_allowed, active: r.name === active() })); } catch (e) { return []; } }
function create({ name, label = '', cloudAllowed = false } = {}, { by = 'user' } = {}) {
  name = String(name || '').toLowerCase(); if (!NAME.test(name)) throw new Error('Gecersiz namespace (personal, demo veya customer-<ad>)');
  const kind = name.startsWith('customer-') ? 'customer' : name;
  if (db.prepare('SELECT 1 FROM workspace_namespaces WHERE name=?').get(name)) throw new Error('Namespace zaten var');
  db.prepare('INSERT INTO workspace_namespaces(name,kind,label,cloud_allowed,note) VALUES (?,?,?,?,?)').run(name, kind, String(label).slice(0, 80), cloudAllowed ? 1 : 0, kind === 'customer' ? 'Gelecek musteri altyapisi; gercek hesap bagli degil' : '');
  try { db.prepare('INSERT OR IGNORE INTO context_workspaces(id,name,kind) VALUES (?,?,?)').run(name, label || name, kind); } catch (e) {}
  audit(by, 'workspace:create', name); return list().find(x => x.name === name);
}
function active() { try { const r = db.prepare("SELECT v FROM ops_state WHERE k='activeWorkspace'").get(); const v = r ? JSON.parse(r.v) : 'personal'; return NAME.test(v) ? v : 'personal'; } catch (e) { return 'personal'; } }
function setActive(name, { by = 'user' } = {}) {
  if (!list().some(x => x.name === name)) throw new Error('Bilinmeyen namespace');
  db.prepare("INSERT OR REPLACE INTO ops_state(k,v) VALUES ('activeWorkspace',?)").run(JSON.stringify(name)); audit(by, 'workspace:active', name);
  return { active: name, note: 'Yeni namespace yeniden baslatmadan sonra Contextual Mind icin gecerli olur.' };
}
// Namespace basina yerel cikti yolu; personal geriye uyum icin mevcut koku kullanir
function pathFor(name, kind) {
  if (!NAME.test(String(name))) throw new Error('Gecersiz namespace');
  if (!['exports', 'proofs', 'skill-packages', 'quarantine', 'retention'].includes(kind)) throw new Error('Gecersiz cikti turu');
  return name === 'personal' ? path.join(DATA_DIR, kind) : path.join(DATA_DIR, 'workspaces', name, kind);
}
// Izolasyon raporu: her namespace'teki hafiza sayilari; karisma yoksa capraz sorgu bos doner
function isolation() {
  const q = sql => { try { return db.prepare(sql).all(); } catch (e) { return []; } };
  const mem = Object.fromEntries(q('SELECT workspace, COUNT(*) n FROM context_memories GROUP BY workspace').map(r => [r.workspace, r.n]));
  const known = new Set(list().map(x => x.name)); const orphan = Object.keys(mem).filter(w => !known.has(w));
  return { namespaces: list().map(x => ({ name: x.name, kind: x.kind, memories: mem[x.name] || 0, cloudAllowed: x.cloud_allowed })), orphanWorkspaces: orphan, note: 'Bulut baglamina yalnizca cloud_allowed namespace hafizasi girer; demo varsayilan olarak yereldir.' };
}
module.exports = { KINDS, list, create, active, setActive, pathFor, isolation, NAME };
