// Mergen OS - Yerel veri deposu (SQLite, Node 22.5+ yerlesik node:sqlite)
const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const ROOT = path.resolve(__dirname, '..', '..');
const DATA_DIR = path.resolve(process.env.MERGEN_DATA_DIR || path.join(ROOT, 'data'));
const TEST_MODE = process.env.MERGEN_TEST_MODE === '1';
if (!TEST_MODE) fs.mkdirSync(DATA_DIR, { recursive: true });

// Recovery Brain: hazirlanmis geri yukleme varsa acilista devreye al (test modunda dosya islemi yok)
if (!TEST_MODE) try { const rs = path.join(DATA_DIR, 'mergen.restore.db'); if (fs.existsSync(rs)) { for (const x of ['mergen.db-wal', 'mergen.db-shm']) { try { fs.unlinkSync(path.join(DATA_DIR, x)); } catch (e) {} } fs.renameSync(rs, path.join(DATA_DIR, 'mergen.db')); } } catch (e) { console.error('restore failed', e.message); }
// Test modu + veritabani dosyasi yok (temiz kurulumda "once test modunda deneyin", 2026-11-06 kurucu denemesi: salt-okunur acilis
// "unable to open database file" ile cokuyordu): yalniz bellekte bos DB; diske hicbir sey yazilmaz, yalniz tablo tanimlari gecer.
const MEM_TEST = TEST_MODE && !fs.existsSync(path.join(DATA_DIR, 'mergen.db'));
const raw = new DatabaseSync(MEM_TEST ? ':memory:' : path.join(DATA_DIR, 'mergen.db'), {
  allowExtension: true,
  ...(TEST_MODE && !MEM_TEST ? { readOnly: true } : {})
});

let vecLoaded = false;
try {
  const sqliteVec = require('sqlite-vec');
  raw.enableLoadExtension(true);
  raw.loadExtension(sqliteVec.getLoadablePath());
  vecLoaded = true;
} catch (e) {
  // Opsiyonel: sqlite-vec yuklenemezse duz SQL fallback ile devam eder
} finally {
  // Eklenti yuklendikten sonra kapi kapanir: bu baglantiya SQL yazabilen hicbir yol diskten baska kutuphane yukleyemez
  try { raw.enableLoadExtension(false); } catch (e) {}
}
// Test modu: DB salt-okunur acilir (son savunma hatti); yazma ifadeleri istisna atmadan no-op olur ve [TEST-MODE] ile loglanir.
const isRead = sql => { const s = String(sql);
  if (/^\s*(SELECT|EXPLAIN)\b/i.test(s) || /^\s*PRAGMA\s+[\w.]+\s*(\(\s*['"\w.]*\s*\))?\s*;?\s*$/i.test(s)) return true;
  if (MEM_TEST && /^\s*(PRAGMA|CREATE)\b/i.test(s) && !/\b(INSERT|UPDATE|DELETE|REPLACE|DROP|ALTER|ATTACH|VACUUM)\b/i.test(s)) return true;   // bellekteki bos DB: yalniz sema
  return /^\s*WITH\b/i.test(s) && !/\b(INSERT|UPDATE|DELETE|REPLACE)\b/i.test(s); };
const NOOP = Object.freeze({ run: () => ({ changes: 0, lastInsertRowid: 0 }), get: () => undefined, all: () => [], iterate: () => [][Symbol.iterator](), setReadBigInts() {}, setAllowBareNamedParameters() {} });
const blockedWrite = sql => { try { require('./safety').log('DB yazimi engellendi: ' + String(sql).trim().split(/\s+/).slice(0, 3).join(' ')); } catch (e) {} };
const db = !TEST_MODE ? raw : new Proxy(raw, { get(t, k) {
  if (k === 'prepare') return sql => (isRead(sql) ? t.prepare(sql) : (blockedWrite(sql), NOOP));
  if (k === 'exec') return sql => { if (isRead(sql)) t.exec(sql); else blockedWrite(sql); };
  const v = t[k]; return typeof v === 'function' ? v.bind(t) : v;
} });
db.exec(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY, channel TEXT, role TEXT, content TEXT, ts TEXT DEFAULT (datetime('now','localtime')), provider TEXT);
CREATE TABLE IF NOT EXISTS memories (id INTEGER PRIMARY KEY, text TEXT NOT NULL, tags TEXT DEFAULT '', ts TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, actor TEXT, action TEXT, detail TEXT, ok INTEGER, ts TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS approvals (id INTEGER PRIMARY KEY, tool TEXT, args TEXT, reason TEXT, channel TEXT, status TEXT DEFAULT 'pending', result TEXT, ts TEXT DEFAULT (datetime('now','localtime')), decided_ts TEXT);
CREATE TABLE IF NOT EXISTS schedules (id INTEGER PRIMARY KEY, name TEXT, prompt TEXT, every_minutes INTEGER, daily_at TEXT, enabled INTEGER DEFAULT 1, last_run TEXT, next_run TEXT, ts TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS ledger (id INTEGER PRIMARY KEY, kind TEXT CHECK(kind IN ('income','expense','transfer')), amount REAL, currency TEXT DEFAULT 'TRY', source TEXT, note TEXT, ts TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS commands (id INTEGER PRIMARY KEY, channel TEXT, text TEXT, ts TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS trusted_devices (id TEXT PRIMARY KEY, token_hash TEXT UNIQUE, name TEXT, ua TEXT, client TEXT, created_at TEXT, last_used TEXT);
`);
ensureColumn('messages', 'provider', 'TEXT');

// Var olan tabloya sutun ekleme (geri alinamaz yapi degisikligi) yalniz once yedekle: sutun zaten varsa hicbir sey yapilmaz;
// eksikse VACUUM INTO ile tutarli anlik goruntu backups/schema/ altina alinir, integrity_check gecmezse sutun EKLENMEZ.
function ensureColumn(table, column, type) {
  if (!/^\w+$/.test(table) || !/^\w+$/.test(column) || !/^[A-Z ]+$/.test(type)) throw new Error('ensureColumn: gecersiz ad');
  try { if (raw.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === column)) return 'exists'; } catch (e) { return 'error'; }
  if (TEST_MODE) return 'blocked';
  try {
    const dir = path.resolve(process.env.MERGEN_BACKUP_DIR || path.join(ROOT, 'backups'), 'schema');
    fs.mkdirSync(dir, { recursive: true });
    const snap = path.join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}-before-${table}-${column}.db`);
    raw.exec(`VACUUM INTO '${snap.replace(/'/g, "''")}'`);
    const chk = new DatabaseSync(snap, { readOnly: true }); let ok = false;
    try { ok = chk.prepare('PRAGMA integrity_check').get().integrity_check === 'ok'; } finally { chk.close(); }
    if (!ok) return 'backup_failed';
    raw.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
    audit('system', 'db:add_column', `${table}.${column} ${type} (yedek: ${path.basename(snap)})`, true);
    return 'added';
  } catch (e) { return 'error'; }
}

function audit(actor, action, detail, ok = true) {
  // Gizli deger denetime acik yazilmaz (canli deneme 2026-11-09: unutulan hafiza kaydi anahtari denetime tasidi). Gec yukleme: dongu yok.
  let d = String(detail); try { d = require('./secret-scanner').redact(d); } catch (e) {}
  try { db.prepare('INSERT INTO audit(actor,action,detail,ok) VALUES (?,?,?,?)').run(String(actor), String(action), d.slice(0, 4000), ok ? 1 : 0); } catch (e) {}
}

module.exports = { db, audit, DATA_DIR, vecLoaded, ensureColumn, MEM_TEST };
