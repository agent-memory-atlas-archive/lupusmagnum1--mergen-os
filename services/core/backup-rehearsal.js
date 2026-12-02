// Mergen OS - Yedekten geri donme provasi (backup-rehearsal/1). Canli veritabanina DOKUNMAZ.
// En yeni dogrulamali yedegin anlik goruntusunu gecici bir klasore kopyalar, salt-okunur acar, butunluk denetimini calistirir,
// temel tablolarin okunabildigini sayar ve gecici kopyayi kaldirir. Amac: "yedek var" ile "yedekten donulebiliyor" arasindaki farki kapatmak.
// Mergen kendi kodunu degistirebildigi icin (self-dev/2) bu prova haftalik calisir. Ag, LLM, canli DB yazimi yok.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const VERSION = 'backup-rehearsal/1';
const KEY = 'backupRehearsal';
const ROOT = path.resolve(__dirname, '..', '..');
const DIRS = () => [path.resolve(process.env.MERGEN_MANUAL_BACKUP_DIR || path.join(ROOT, 'backups', 'manual'))];
const TABLES = ['messages', 'approvals', 'content', 'memories', 'schedules', 'ledger', 'audit'];
const WEEK_MS = 7 * 24 * 3600 * 1000;
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').toUpperCase();

// En yeni yedek klasoru (anlik goruntusu ve manifesti olan)
function latest(dirs = DIRS()) {
  let best = null;
  for (const d of dirs) { let names = []; try { names = fs.readdirSync(d); } catch (e) { continue; }
    for (const n of names) { const dir = path.join(d, n), snap = path.join(dir, 'mergen.snapshot.db'), man = path.join(dir, 'manifest.json'); try { if (!fs.statSync(snap).isFile() || !fs.statSync(man).isFile()) continue; const m = fs.statSync(snap).mtimeMs; if (!best || m > best.mtime) best = { dir, name: n, snap, man, mtime: m }; } catch (e) {} } }
  return best;
}
// Prova. Doner: { ok, backup, ageHours, hashMatch, integrity, tables, rows, problems[] }
function run({ dirs = DIRS(), now = Date.now(), tmpRoot = os.tmpdir(), open = null } = {}) {
  const b = latest(dirs); if (!b) return { version: VERSION, ok: false, at: new Date(now).toISOString(), problems: ['BACKUP_NOT_FOUND'], note: 'No verified backup with a snapshot was found.' };
  const problems = []; let manifest = null; try { manifest = JSON.parse(fs.readFileSync(b.man, 'utf8')); } catch (e) { problems.push('MANIFEST_UNREADABLE'); }
  const entry = manifest && manifest.snapshot && manifest.snapshot.file === 'mergen.snapshot.db' ? manifest.snapshot : manifest && Array.isArray(manifest.files) ? manifest.files.find(f => f && f.file === 'mergen.snapshot.db') : null;
  const tmp = fs.mkdtempSync(path.join(tmpRoot, 'mergen-rehearsal-')); const copy = path.join(tmp, 'restore.db'); let hashMatch = null, integrity = null, tables = 0; const rows = {};
  try {
    fs.copyFileSync(b.snap, copy);
    if (entry && typeof entry.sha256 === 'string') { hashMatch = sha(copy) === entry.sha256.toUpperCase(); if (!hashMatch) problems.push('HASH_MISMATCH'); } else problems.push('MANIFEST_HASH_MISSING');
    const DB = open || (f => { const { DatabaseSync } = require('node:sqlite'); return new DatabaseSync(f, { readOnly: true }); });
    let db = null;
    try { db = DB(copy); const ic = db.prepare('PRAGMA integrity_check').all(); integrity = ic.length === 1 && Object.values(ic[0])[0] === 'ok' ? 'ok' : 'failed'; if (integrity !== 'ok') problems.push('INTEGRITY_FAILED');
      const names = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name); tables = names.length; if (!tables) problems.push('NO_TABLES');
      for (const t of TABLES) if (names.includes(t)) { try { rows[t] = Number(Object.values(db.prepare('SELECT COUNT(*) FROM ' + t).get())[0]); } catch (e) { rows[t] = null; problems.push('TABLE_UNREADABLE:' + t); } }
    } catch (e) { integrity = 'failed'; problems.push('OPEN_FAILED'); } finally { try { if (db) db.close(); } catch (e) {} }
  } catch (e) { problems.push('COPY_FAILED'); } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }
  const ageHours = Math.round((now - b.mtime) / 36e5 * 10) / 10;
  return { version: VERSION, ok: problems.length === 0, at: new Date(now).toISOString(), backup: b.name, ageHours, hashMatch, integrity, tables, rows, problems,
    note: problems.length ? 'The newest backup could not be restored cleanly; take a new backup and check the disk.' : 'The newest backup opens, passes the integrity check and its core tables are readable.' };
}
function dbStore() { const { db } = require('./db'); return { get: () => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(KEY); return r ? JSON.parse(r.v) : null; } catch (e) { return null; } },
  put: v => { db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)'); db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(KEY, JSON.stringify(v)); } }; }
let store = null; const S = () => store || (store = dbStore()); function useStore(s) { store = s; }
function last() { try { return S().get(); } catch (e) { return null; } }
// Prova + sonucu kaydet. Haftalik otomatik calisma icin due() kullanilir.
function rehearse(opts = {}) { const r = run(opts); try { S().put(r); } catch (e) {} return r; }
function due(now = Date.now()) { const l = last(); return !l || !l.at || now - Date.parse(l.at) >= WEEK_MS; }
const TOOL = { name: 'backup_restore_test', risk: 'internal', description: 'Yedekten geri donme PROVASI: en yeni yedegi gecici bir yere acar, butunlugunu ve temel tablolarin okunabildigini sinar, gecici kopyayi kaldirir. Canli veritabanina dokunmaz. "Yedekler calisiyor mu" sorusunda kullan. action=run | last.',
  parameters: { type: 'object', properties: { action: { type: 'string', enum: ['run', 'last'] } } }, run: a => (a && a.action === 'last' ? (last() || { ok: null, note: 'No rehearsal has run yet.' }) : rehearse()) };
module.exports = { VERSION, KEY, TABLES, latest, run, rehearse, last, due, useStore, TOOL };
