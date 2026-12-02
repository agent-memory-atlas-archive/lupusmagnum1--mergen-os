// Contextual Mind - depolama. Varsayilan: mevcut SQLite (core/db). Test modunda: bellek ici gecici depo (ayni arayuz).
// Eklemeli tablolar (CREATE TABLE IF NOT EXISTS); mevcut "memories" tablosu degistirilmez, yalnizca okunur (legacy).
const SCHEMA = `
CREATE TABLE IF NOT EXISTS context_workspaces (id TEXT PRIMARY KEY, name TEXT, kind TEXT DEFAULT 'personal', created TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS context_memories (id INTEGER PRIMARY KEY, workspace TEXT DEFAULT 'personal', type TEXT, status TEXT DEFAULT 'active', key TEXT, content TEXT,
  sensitivity TEXT DEFAULT 'internal', source_kind TEXT, source_ref TEXT, confidence REAL DEFAULT 0.5, user_confirmed INTEGER DEFAULT 0,
  supersedes INTEGER, superseded_by INTEGER, valid_from TEXT DEFAULT (datetime('now','localtime')), valid_to TEXT, tags TEXT DEFAULT '',
  created TEXT DEFAULT (datetime('now','localtime')), updated TEXT DEFAULT (datetime('now','localtime')), last_used TEXT, use_count INTEGER DEFAULT 0);
CREATE INDEX IF NOT EXISTS idx_ctxmem_ws_status ON context_memories(workspace, status, type);
CREATE INDEX IF NOT EXISTS idx_ctxmem_key ON context_memories(workspace, key);
CREATE TABLE IF NOT EXISTS context_events (id INTEGER PRIMARY KEY, memory_id INTEGER, workspace TEXT, event TEXT, detail TEXT, ts TEXT DEFAULT (datetime('now','localtime')));
CREATE INDEX IF NOT EXISTS idx_ctxev_ts ON context_events(ts);
CREATE TABLE IF NOT EXISTS context_sources (id INTEGER PRIMARY KEY, kind TEXT, ref TEXT, title TEXT, sha256 TEXT, retrieved TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS context_provenance (memory_id INTEGER, source_id INTEGER, note TEXT, ts TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS context_quarantine (id INTEGER PRIMARY KEY, workspace TEXT DEFAULT 'personal', source_kind TEXT, source_ref TEXT, content TEXT, verdict TEXT, signals TEXT,
  status TEXT DEFAULT 'held', released_memory_id INTEGER, created TEXT DEFAULT (datetime('now','localtime')), reviewed TEXT);
CREATE TABLE IF NOT EXISTS context_retention (type TEXT PRIMARY KEY, days INTEGER, note TEXT);
CREATE TABLE IF NOT EXISTS context_trust (source_kind TEXT PRIMARY KEY, confirmations INTEGER DEFAULT 0, corrections INTEGER DEFAULT 0, updated TEXT);
CREATE TABLE IF NOT EXISTS context_retrieval_log (id INTEGER PRIMARY KEY, workspace TEXT, query_hash TEXT, selected TEXT, excluded TEXT, truncation_reason TEXT, sensitivity_summary TEXT, policy_decision TEXT, cloud INTEGER, ts TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS context_corrections (id INTEGER PRIMARY KEY, memory_id INTEGER, kind TEXT, detail TEXT, status TEXT DEFAULT 'done', ts TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS context_entities (id INTEGER PRIMARY KEY, workspace TEXT DEFAULT 'personal', name TEXT, kind TEXT, memory_id INTEGER, ts TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS context_relations (id INTEGER PRIMARY KEY, workspace TEXT DEFAULT 'personal', subject TEXT, predicate TEXT, object TEXT, memory_id INTEGER, ts TEXT DEFAULT (datetime('now','localtime')));`;

const COLS = ['workspace', 'type', 'status', 'key', 'content', 'sensitivity', 'source_kind', 'source_ref', 'confidence', 'user_confirmed', 'supersedes', 'superseded_by', 'valid_from', 'valid_to', 'tags'];
const now = () => { const d = new Date(); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };

class SqliteStore {
  constructor(db) { this.db = db; db.exec(SCHEMA); this.kind = 'sqlite'; }
  insertMemory(m) { const cols = COLS.filter(c => m[c] !== undefined); const r = this.db.prepare(`INSERT INTO context_memories(${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...cols.map(c => m[c])); return Number(r.lastInsertRowid); }
  updateMemory(id, f) { const cols = Object.keys(f).filter(c => COLS.includes(c) || ['last_used', 'use_count'].includes(c)); if (!cols.length) return; this.db.prepare(`UPDATE context_memories SET ${cols.map(c => c + '=?').join(',')}, updated=? WHERE id=?`).run(...cols.map(c => f[c]), now(), id); }
  getMemory(id) { return this.db.prepare('SELECT * FROM context_memories WHERE id=?').get(id) || null; }
  memories({ workspace = 'personal', statuses = ['active'], types = null, key = null, limit = 500 } = {}) {
    const w = ['workspace=?'], a = [workspace];
    if (statuses) { w.push(`status IN (${statuses.map(() => '?').join(',')})`); a.push(...statuses); }
    if (types) { w.push(`type IN (${types.map(() => '?').join(',')})`); a.push(...types); }
    if (key) { w.push('key=?'); a.push(key); }
    return this.db.prepare(`SELECT * FROM context_memories WHERE ${w.join(' AND ')} ORDER BY id DESC LIMIT ?`).all(...a, limit);
  }
  // Kullanim sayaci: 'updated' degismez (saklama ve eskime yasi icerige gore kalir)
  touch(ids, by = 1) { const st = this.db.prepare('UPDATE context_memories SET use_count=coalesce(use_count,0)+?, last_used=? WHERE id=?'); const t = now(); for (const id of ids) if (Number.isInteger(id)) st.run(by, t, id); }
  // 'unutuldu' (memory_forget / bakim birlestirmesi) etiketli eski kayitlar getirmeye girmez
  legacyMemories(limit = 200) { try { return this.db.prepare("SELECT id, text, tags, ts FROM memories WHERE coalesce(tags,'') NOT LIKE '%unutuldu%' ORDER BY id DESC LIMIT ?").all(limit); } catch (e) { return []; } }
  event(memoryId, workspace, ev, detail = '') { this.db.prepare('INSERT INTO context_events(memory_id,workspace,event,detail) VALUES (?,?,?,?)').run(memoryId, workspace, ev, String(detail).slice(0, 500)); }
  events({ workspace = 'personal', from = '0000', to = '9999', limit = 200 } = {}) { return this.db.prepare('SELECT * FROM context_events WHERE workspace=? AND ts BETWEEN ? AND ? ORDER BY id DESC LIMIT ?').all(workspace, from, to, limit); }
  addSource(s) { return Number(this.db.prepare('INSERT INTO context_sources(kind,ref,title,sha256) VALUES (?,?,?,?)').run(s.kind, s.ref || '', s.title || '', s.sha256 || '').lastInsertRowid); }
  link(memoryId, sourceId, note = '') { this.db.prepare('INSERT INTO context_provenance(memory_id,source_id,note) VALUES (?,?,?)').run(memoryId, sourceId, note); }
  provenance(memoryId) { return this.db.prepare('SELECT s.kind, s.ref, s.title, p.note, p.ts FROM context_provenance p JOIN context_sources s ON s.id=p.source_id WHERE p.memory_id=?').all(memoryId); }
  quarantineAdd(q) { return Number(this.db.prepare('INSERT INTO context_quarantine(workspace,source_kind,source_ref,content,verdict,signals) VALUES (?,?,?,?,?,?)').run(q.workspace, q.source_kind, q.source_ref || '', q.content, q.verdict, q.signals || '').lastInsertRowid); }
  quarantineGet(id) { return this.db.prepare('SELECT * FROM context_quarantine WHERE id=?').get(id) || null; }
  quarantineUpdate(id, f) { this.db.prepare("UPDATE context_quarantine SET status=?, released_memory_id=?, reviewed=datetime('now','localtime') WHERE id=?").run(f.status, f.released_memory_id || null, id); }
  quarantineList({ workspace = 'personal', status = 'held', limit = 100 } = {}) { return this.db.prepare('SELECT * FROM context_quarantine WHERE workspace=? AND status=? ORDER BY id DESC LIMIT ?').all(workspace, status, limit); }
  retention() { return this.db.prepare('SELECT * FROM context_retention').all(); }
  setRetention(type, days, note = '') { this.db.prepare('INSERT OR REPLACE INTO context_retention(type,days,note) VALUES (?,?,?)').run(type, days, note); }
  trust(kind, field) { this.db.prepare(`INSERT INTO context_trust(source_kind, ${field}, updated) VALUES (?, 1, datetime('now','localtime')) ON CONFLICT(source_kind) DO UPDATE SET ${field}=${field}+1, updated=excluded.updated`).run(kind); }
  trustAll() { return this.db.prepare('SELECT * FROM context_trust').all(); }
  logRetrieval(r) { this.db.prepare('INSERT INTO context_retrieval_log(workspace,query_hash,selected,excluded,truncation_reason,sensitivity_summary,policy_decision,cloud) VALUES (?,?,?,?,?,?,?,?)').run(r.workspace, r.query_hash, JSON.stringify(r.selected), JSON.stringify(r.excluded), r.truncation_reason || null, JSON.stringify(r.sensitivity_summary), r.policy_decision, r.cloud ? 1 : 0); }
  correction(memoryId, kind, detail, status = 'done') { return Number(this.db.prepare('INSERT INTO context_corrections(memory_id,kind,detail,status) VALUES (?,?,?,?)').run(memoryId, kind, String(detail || '').slice(0, 500), status).lastInsertRowid); }
  corrections(limit = 50) { return this.db.prepare('SELECT * FROM context_corrections ORDER BY id DESC LIMIT ?').all(limit); }
  purgeMemory(id) { this.db.prepare("UPDATE context_memories SET content='[KALICI OLARAK SILINDI]', key=NULL, tags='', updated=? WHERE id=?").run(now(), id); }
}

// Test modu / gecici depo: ayni arayuz, bellek ici (diske/DB'ye hicbir sey yazmaz)
class MemoryStore {
  constructor() { this.kind = 'memory'; this.m = []; this.ev = []; this.src = []; this.prov = []; this.q = []; this.ret = new Map(); this.tr = new Map(); this.log = []; this.corr = []; }
  insertMemory(m) { const id = this.m.length + 1; this.m.push({ id, status: 'active', confidence: 0.5, user_confirmed: 0, workspace: 'personal', created: now(), updated: now(), valid_from: now(), use_count: 0, tags: '', ...m }); return id; }
  updateMemory(id, f) { const r = this.getMemory(id); if (r) Object.assign(r, f, { updated: now() }); }
  getMemory(id) { return this.m.find(x => x.id === Number(id)) || null; }
  touch(ids, by = 1) { const t = now(); for (const id of ids) { const r = this.getMemory(id); if (r) { r.use_count = (r.use_count || 0) + by; r.last_used = t; } } }
  memories({ workspace = 'personal', statuses = ['active'], types = null, key = null, limit = 500 } = {}) { return this.m.filter(x => x.workspace === workspace && (!statuses || statuses.includes(x.status)) && (!types || types.includes(x.type)) && (!key || x.key === key)).reverse().slice(0, limit); }
  legacyMemories() { return []; }
  event(memory_id, workspace, event, detail = '') { this.ev.push({ id: this.ev.length + 1, memory_id, workspace, event, detail, ts: now() }); }
  events({ workspace = 'personal', from = '0000', to = '9999', limit = 200 } = {}) { return this.ev.filter(e => e.workspace === workspace && e.ts >= from && e.ts <= to).reverse().slice(0, limit); }
  addSource(s) { this.src.push({ id: this.src.length + 1, ...s }); return this.src.length; }
  link(memory_id, source_id, note = '') { this.prov.push({ memory_id, source_id, note, ts: now() }); }
  provenance(memoryId) { return this.prov.filter(p => p.memory_id === memoryId).map(p => ({ ...this.src[p.source_id - 1], note: p.note, ts: p.ts })); }
  quarantineAdd(q) { this.q.push({ id: this.q.length + 1, status: 'held', created: now(), ...q }); return this.q.length; }
  quarantineGet(id) { return this.q.find(x => x.id === Number(id)) || null; }
  quarantineUpdate(id, f) { const r = this.quarantineGet(id); if (r) Object.assign(r, f, { reviewed: now() }); }
  quarantineList({ workspace = 'personal', status = 'held' } = {}) { return this.q.filter(x => x.workspace === workspace && x.status === status).reverse(); }
  retention() { return [...this.ret.entries()].map(([type, v]) => ({ type, ...v })); }
  setRetention(type, days, note = '') { this.ret.set(type, { days, note }); }
  trust(kind, field) { const t = this.tr.get(kind) || { source_kind: kind, confirmations: 0, corrections: 0 }; t[field]++; this.tr.set(kind, t); }
  trustAll() { return [...this.tr.values()]; }
  logRetrieval(r) { this.log.push(r); }
  correction(memory_id, kind, detail, status = 'done') { this.corr.push({ id: this.corr.length + 1, memory_id, kind, detail, status, ts: now() }); return this.corr.length; }
  corrections() { return [...this.corr].reverse(); }
  purgeMemory(id) { this.updateMemory(id, { content: '[KALICI OLARAK SILINDI]', key: null, tags: '' }); }
}

module.exports = { SqliteStore, MemoryStore, SCHEMA, now };
