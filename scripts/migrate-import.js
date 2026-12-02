// Mergen OS - Tasinma paketi ice aktarma (mergen-migrate/1, lansman kapisi G3). Paket: scripts/migrate-export.js.
// Kullanim: node scripts/migrate-import.js --pack <klasor> [--dry-run] [--skip-keys] [--password-file <dosya>]
// Sira: (1) paket dogrulanir: bicim, Mergen ana surumu, her dosyanin boyutu + SHA-256'si, guvenli yollar, DB integrity_check,
//       anahtar varsa parola (yanlissa hicbir sey yazilmaz) -> (2) Mergen calisiyorsa durur ve soyler ->
//       (3) mevcut veri varsa ONCE backups/pre-import/<zaman>/ altina yedeklenir (kopya; hicbir sey silinmez/tasinmaz) ->
//       (4) geri yukleme: DB data/mergen.restore.db olarak yazilir (core/db.js bir sonraki acilista devreye alir, mevcut geri yukleme yolu),
//       dosyalar data/ altina, .env'de yalniz BOS ya da EKSIK degiskenler doldurulur (dolu deger asla degistirilmez).
// --dry-run: yalniz dogrular ve plani yazar; hicbir sey yazmaz.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const C = require('./migrate-common');

const fail = (code, msg) => Object.assign(new Error(msg), { code });

// .env birlestirme: yalniz bos/eksik adlar doldurulur; farkli dolu deger korunur (yalniz ADI raporlanir)
function mergeEnv(targetText, sourceText) {
  const val = l => { const m = l.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/); return m ? { name: m[1], value: m[2].trim() } : null; };
  const empty = v => v === '' || v === '""' || v === "''";
  const src = new Map(); for (const l of String(sourceText).split(/\r?\n/)) { const v = val(l); if (v && !empty(v.value)) src.set(v.name, l.trim()); }
  if (targetText == null) return { text: String(sourceText), filled: [...src.keys()], kept: [] };
  const eol = /\r\n/.test(targetText) ? '\r\n' : '\n';
  const lines = String(targetText).split(/\r?\n/); const seen = new Set(), filled = [], kept = [];
  for (let i = 0; i < lines.length; i++) {
    const v = val(lines[i]); if (!v || !src.has(v.name) || seen.has(v.name)) continue; seen.add(v.name);
    if (empty(v.value)) { lines[i] = src.get(v.name); filled.push(v.name); }
    else if (lines[i].trim() !== src.get(v.name)) kept.push(v.name);
  }
  const missing = [...src.keys()].filter(n => !seen.has(n));
  if (missing.length) { while (lines.length && lines[lines.length - 1] === '') lines.pop(); lines.push('', '# Imported by migrate-import.js', ...missing.map(n => src.get(n)), ''); filled.push(...missing); }
  return { text: lines.join(eol), filled, kept };
}

async function verifyEntry(pack, e, problems) {
  if (!e || !C.safeRel(e.path || e.file)) { problems.push('UNSAFE_PATH:' + String(e && (e.path || e.file)).slice(0, 80)); return; }
  const p = path.join(pack, ...String(e.path || e.file).split('/'));
  let st; try { st = fs.statSync(p); } catch (x) { problems.push('MISSING:' + (e.path || e.file)); return; }
  if (!st.isFile() || st.size !== e.size) { problems.push('SIZE_MISMATCH:' + (e.path || e.file)); return; }
  if ((await C.sha256File(p)) !== String(e.sha256 || '').toUpperCase()) problems.push('HASH_MISMATCH:' + (e.path || e.file));
}

// Paketi dogrular; yazmaz. Doner: { manifest, problems[], keysPayload? }
async function verifyPack({ pack, root = C.ROOT, password = null, skipKeys = false }) {
  pack = path.resolve(pack); const problems = [];
  let m; try { m = JSON.parse(fs.readFileSync(path.join(pack, 'manifest.json'), 'utf8')); } catch (e) { throw fail('MANIFEST_UNREADABLE', 'manifest.json is missing or unreadable: ' + pack); }
  if (m.format !== C.FORMAT) throw fail('FORMAT', `Unknown package format "${m.format}" (expected ${C.FORMAT}).`);
  const here = C.appVersion(root), there = m.app && m.app.version;
  if (C.major(there) !== C.major(here)) throw fail('VERSION', `Package is from Mergen OS ${there}; this install is ${here}. Major versions must match (update the older one first).`);
  if (!m.db || m.db.file !== 'db/mergen.db') throw fail('MANIFEST_INVALID', 'The package has no database entry.');
  if (!Array.isArray(m.files)) throw fail('MANIFEST_INVALID', 'The package file list is invalid.');
  await verifyEntry(pack, m.db, problems);
  const seen = new Set();
  for (const f of m.files) {
    if (!f || typeof f.path !== 'string' || !f.path.startsWith('data/')) { problems.push('UNSAFE_PATH:' + String(f && f.path).slice(0, 80)); continue; }
    const rel = f.path.slice(5), top = rel.split('/')[0];
    if (rel === 'mergen.db' || rel === 'mergen.restore.db' || rel === 'mergen.lock' || C.KEY_FILES.has(rel) || C.KEY_DIRS.has(top)) { problems.push('FORBIDDEN_PATH:' + f.path); continue; }
    if (seen.has(f.path.toLowerCase())) { problems.push('DUPLICATE:' + f.path); continue; } seen.add(f.path.toLowerCase());
    await verifyEntry(pack, f, problems);
  }
  // DB butunlugu gecici kopyada (paket klasorune de yazmaz)
  if (!problems.some(p => p.endsWith('db/mergen.db'))) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mergen-import-')); const copy = path.join(tmp, 'check.db');
    try {
      fs.copyFileSync(path.join(pack, 'db', 'mergen.db'), copy);
      const { DatabaseSync } = require('node:sqlite'); const d = new DatabaseSync(copy, { readOnly: true });
      try { const r = d.prepare('PRAGMA integrity_check').all(); if (!(r.length === 1 && Object.values(r[0])[0] === 'ok')) problems.push('INTEGRITY_FAILED'); } finally { d.close(); }
    } catch (e) { problems.push('DB_UNREADABLE'); } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }
  }
  let keysPayload = null;
  if (m.keys && m.keys.included && !skipKeys && !problems.length) {
    await verifyEntry(pack, { path: 'keys.enc', size: m.keys.size, sha256: m.keys.sha256 }, problems);
    if (!problems.length) {
      if (!password) throw fail('NO_PASSWORD', 'This package contains encrypted keys: a password is needed (or use --skip-keys).');
      let enc; try { enc = JSON.parse(fs.readFileSync(path.join(pack, 'keys.enc'), 'utf8')); } catch (e) { throw fail('KEYS_FORMAT', 'keys.enc is unreadable.'); }
      keysPayload = C.decryptKeys(enc, password, m.id);
      for (const rel of Object.keys(keysPayload.files || {})) { const top = rel.split('/')[0]; if (!C.safeRel(rel) || !(C.KEY_FILES.has(rel) || (C.KEY_DIRS.has(top) && rel.includes('/')))) problems.push('UNSAFE_KEY_PATH:' + rel.slice(0, 80)); }
    }
  }
  return { pack, manifest: m, problems, keysPayload };
}

async function copyVerified(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(src, dst);
  return C.sha256File(dst);
}

async function importPack({ pack, root = C.ROOT, dataDir, envFile, backupDir, password = null, skipKeys = false, dryRun = false, log = () => {} } = {}) {
  if (!pack) throw fail('NO_PACK', 'Give the package folder with --pack.');
  dataDir = path.resolve(dataDir || process.env.MERGEN_DATA_DIR || path.join(root, 'data'));
  envFile = path.resolve(envFile || path.join(root, '.env'));
  const v = await verifyPack({ pack, root, password, skipKeys });
  if (v.problems.length) throw Object.assign(fail('PACK_INVALID', 'The package failed verification; nothing was imported: ' + v.problems.slice(0, 8).join(', ')), { problems: v.problems });
  const m = v.manifest;
  const pid = C.runningPid([...new Set([path.join(root, 'data', 'mergen.lock'), path.join(dataDir, 'mergen.lock')])]);
  if (pid) throw fail('MERGEN_RUNNING', `Mergen OS is running (PID ${pid}). Close it (tray icon > Quit, or close its window), then run the import again. Nothing was changed.`);

  const keyFiles = v.keysPayload ? Object.keys(v.keysPayload.files || {}) : [];
  const overwrite = [...m.files.map(f => f.path.slice(5)), ...keyFiles].filter(rel => fs.existsSync(path.join(dataDir, ...rel.split('/'))));
  const hasDb = fs.existsSync(path.join(dataDir, 'mergen.db'));
  const plan = { pack: v.pack, from: m.app.version, created: m.created, files: m.files.length, bytes: m.totals && m.totals.bytes, overwrite: overwrite.length, existingDb: hasDb,
    keys: m.keys && m.keys.included ? (skipKeys ? 'skipped' : 'included') : 'not in package', envNames: (m.envNames || []).length };
  if (dryRun) return { ok: true, dryRun: true, ...plan };

  // (3) Mevcut veriyi once yedekle (kopya)
  let backup = null;
  if (hasDb || overwrite.length || fs.existsSync(path.join(dataDir, 'mergen.restore.db'))) {
    backup = path.resolve(backupDir || path.join(root, 'backups', 'pre-import'), C.stamp() + '-' + m.id.slice(0, 8));
    if (fs.existsSync(backup)) throw fail('BACKUP_EXISTS', 'Backup folder already exists: ' + backup);
    fs.mkdirSync(backup, { recursive: true }); const saved = [];
    if (hasDb) {
      const { DatabaseSync } = require('node:sqlite'); const snap = path.join(backup, 'mergen.db');
      const d = new DatabaseSync(path.join(dataDir, 'mergen.db'), { readOnly: true }); try { d.exec(`VACUUM INTO '${snap.replace(/'/g, "''")}'`); } finally { d.close(); }
      saved.push({ file: 'mergen.db', sha256: await C.sha256File(snap) });
    }
    for (const rel of ['mergen.restore.db', ...overwrite]) {
      const src = path.join(dataDir, ...rel.split('/')); if (!fs.existsSync(src)) continue;
      saved.push({ file: 'data/' + rel, sha256: await copyVerified(src, path.join(backup, 'data', ...rel.split('/'))) });
    }
    fs.writeFileSync(path.join(backup, 'manifest.json'), JSON.stringify({ format: 'mergen-pre-import/1', created: new Date().toISOString(), importing: m.id, files: saved }, null, 2));
    log('existing data backed up to ' + backup);
  }

  // (4) Geri yukleme
  fs.mkdirSync(dataDir, { recursive: true });
  const restoreDb = path.join(dataDir, 'mergen.restore.db');
  if ((await copyVerified(path.join(v.pack, 'db', 'mergen.db'), restoreDb)) !== m.db.sha256.toUpperCase()) throw fail('WRITE_FAILED', 'Database copy did not verify.');
  for (const f of m.files) {
    const got = await copyVerified(path.join(v.pack, ...f.path.split('/')), path.join(dataDir, ...f.path.slice(5).split('/')));
    if (got !== f.sha256.toUpperCase()) throw fail('WRITE_FAILED', 'Copy did not verify: ' + f.path);
  }
  log(`${m.files.length} file(s) and the database restored`);
  let env = null;
  if (v.keysPayload) {
    for (const rel of keyFiles) { const dst = path.join(dataDir, ...rel.split('/')); fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.writeFileSync(dst, Buffer.from(v.keysPayload.files[rel], 'base64')); }
    if (v.keysPayload.env != null) {
      const r = mergeEnv(fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8') : null, v.keysPayload.env);
      fs.writeFileSync(envFile, r.text); env = { filled: r.filled, kept: r.kept };
    }
    log('keys restored');
  }
  return { ok: true, ...plan, backup, restoreDb, keyFiles: keyFiles.length, env };
}

async function main() {
  const a = C.parseArgs(process.argv.slice(2), ['dry-run', 'skip-keys', 'help']);
  const pack = a.pack || a._[0];
  if (a.help || !pack) { console.log('Usage: node scripts/migrate-import.js --pack <folder> [--dry-run] [--skip-keys] [--password-file <file>]\nSee docs/MIGRATION.md.'); if (!pack && !a.help) process.exitCode = 1; return; }
  let manifest = null; try { manifest = JSON.parse(fs.readFileSync(path.join(path.resolve(pack), 'manifest.json'), 'utf8')); } catch (e) {}
  const needPw = manifest && manifest.keys && manifest.keys.included && !a['skip-keys'];
  const password = needPw ? await C.readPassword({ file: a['password-file'], prompt: 'Package password (for the keys): ' }) : null;
  const r = await importPack({ pack, password, skipKeys: !!a['skip-keys'], dryRun: !!a['dry-run'], log: x => console.log('  ' + x) });
  if (r.dryRun) {
    console.log(`Package OK (Mergen OS ${r.from}, created ${r.created}): ${r.files} file(s) + database, keys: ${r.keys}.`);
    console.log(r.existingDb || r.overwrite ? `Existing data would be backed up first (${r.overwrite} file(s) to replace${r.existingDb ? ' + database' : ''}).` : 'No existing data here; nothing to back up.');
    console.log('Dry run: nothing was changed.'); return;
  }
  console.log('Import done.' + (r.backup ? ' Previous data was backed up to: ' + r.backup : ''));
  console.log('  The imported database becomes active the next time Mergen OS starts.');
  if (r.env) { if (r.env.filled.length) console.log('  .env: filled ' + r.env.filled.join(', ')); if (r.env.kept.length) console.log('  .env: kept your current value for ' + r.env.kept.join(', ')); }
  if (r.keys === 'not in package') console.log('  Keys were not in the package: enter them again on the welcome or settings page.');
  if (r.keyFiles && r.keys === 'included') console.log('  Note: keys stored with Windows protection (vault.json) only open for the same Windows user; re-enter those if Mergen asks.');
}

if (require.main === module) main().catch(e => { console.error('Import failed: ' + e.message); process.exit(e.code === 'MERGEN_RUNNING' ? 3 : 1); });
module.exports = { importPack, verifyPack, mergeEnv };
