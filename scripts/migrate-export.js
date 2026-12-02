// Mergen OS - Tasinma paketi disa aktarma (mergen-migrate/1, lansman kapisi G3). Hicbir dosyayi silmez veya tasimaz; yalniz okur.
// Kullanim: node scripts/migrate-export.js [--out <klasor>] [--with-keys] [--password-file <dosya>] [--skip-media] [--exclude <data altinda yol>]... [--dry-run]
// Paket (klasor):
//   manifest.json   bicim, Mergen surumu, her dosyanin boyutu ve SHA-256'si, DB butunlugu, .env degisken ADLARI (degerler asla)
//   db/mergen.db    tutarli anlik goruntu (VACUUM INTO, salt-okunur baglanti) + PRAGMA integrity_check
//   data/...        kullanici dosyalari (onbellek, gecici, gunluk, kilit ve tarayici profilleri haric); Mergen Kasa (vault.enc) zaten sifreli, oldugu gibi
//   keys.enc        YALNIZ --with-keys: .env + anahtar dosyalari (google-creds, vault.json, vapid.json, license.key), parolayla scrypt + AES-256-GCM
// Varsayilan: anahtarlar DAHIL EDILMEZ. Parolasiz anahtar disa aktarimi yoktur.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const C = require('./migrate-common');

async function exportPack({ root = C.ROOT, dataDir, envFile, out, withKeys = false, password = null, skipMedia = false, exclude = [], dryRun = false, log = () => {} } = {}) {
  dataDir = path.resolve(dataDir || process.env.MERGEN_DATA_DIR || path.join(root, 'data'));
  envFile = path.resolve(envFile || path.join(root, '.env'));
  out = path.resolve(out || path.join(root, 'backups', 'migrate', 'mergen-migrate-' + C.stamp()));
  const dbSrc = path.join(dataDir, 'mergen.db');
  if (!fs.existsSync(dbSrc)) throw Object.assign(new Error('Database not found: ' + dbSrc), { code: 'NO_DATABASE' });
  if (fs.existsSync(out)) throw Object.assign(new Error('Target already exists; it is never overwritten: ' + out), { code: 'TARGET_EXISTS' });
  const rel = path.relative(dataDir, out); if (!rel.startsWith('..') && !path.isAbsolute(rel)) throw Object.assign(new Error('The package cannot be written inside the data folder.'), { code: 'TARGET_INSIDE_DATA' });
  if (withKeys && !password) throw Object.assign(new Error('--with-keys needs a password; keys are never exported without encryption.'), { code: 'NO_PASSWORD' });
  if (withKeys && String(password).length < 8) throw Object.assign(new Error('Keys need a password of at least 8 characters.'), { code: 'WEAK_PASSWORD' });

  const scan = C.scanData(dataDir, { skipMedia, exclude });
  const envText = fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8') : null;
  const plan = { out, files: scan.files.length, bytes: scan.files.reduce((a, f) => a + f.size, 0) + fs.statSync(dbSrc).size, keys: withKeys ? scan.keys.map(k => k.rel).concat(envText != null ? ['.env'] : []) : [], keysLeftOut: withKeys ? [] : scan.keys.map(k => k.rel).concat(envText != null ? ['.env'] : []), skipped: scan.skipped };
  if (dryRun) return { ok: true, dryRun: true, ...plan };

  const id = crypto.randomUUID();
  fs.mkdirSync(path.join(out, 'db'), { recursive: true });
  // 1) Tutarli DB anlik goruntusu: salt-okunur baglanti + VACUUM INTO (canli DB'ye yazmaz)
  const { DatabaseSync } = require('node:sqlite');
  const snap = path.join(out, 'db', 'mergen.db');
  const src = new DatabaseSync(dbSrc, { readOnly: true });
  try { src.exec(`VACUUM INTO '${snap.replace(/'/g, "''")}'`); } finally { src.close(); }
  let integrity, tables;
  { const d = new DatabaseSync(snap, { readOnly: true }); try { integrity = d.prepare('PRAGMA integrity_check').get().integrity_check; tables = d.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE type='table'").get().n; } finally { d.close(); } }
  if (integrity !== 'ok') throw Object.assign(new Error('Database snapshot failed the integrity check: ' + integrity), { code: 'INTEGRITY_FAILED' });
  const db = { file: 'db/mergen.db', size: fs.statSync(snap).size, sha256: await C.sha256File(snap), integrity, tables };
  log(`database snapshot ok (${tables} tables)`);

  // 2) Kullanici dosyalari: kopya + kaynak/kopya SHA-256 karsilastirmasi
  const files = [];
  for (const f of scan.files) {
    const dst = path.join(out, 'data', ...f.rel.split('/'));
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    const before = await C.sha256File(f.abs); fs.copyFileSync(f.abs, dst); const copy = await C.sha256File(dst);
    if (before !== copy) throw Object.assign(new Error('File changed while copying (is Mergen running?): ' + f.rel), { code: 'COPY_CHANGED' });
    files.push({ path: 'data/' + f.rel, size: fs.statSync(dst).size, sha256: copy });
  }
  log(`${files.length} data file(s) copied`);

  // 3) Anahtarlar: yalniz istenirse ve yalniz sifreli
  let keys = { included: false, leftOut: plan.keysLeftOut };
  if (withKeys) {
    const payload = { env: envText, files: {} };
    for (const k of scan.keys) payload.files[k.rel] = fs.readFileSync(k.abs).toString('base64');
    const enc = C.encryptKeys(payload, password, id);
    const buf = Buffer.from(JSON.stringify(enc));
    fs.writeFileSync(path.join(out, 'keys.enc'), buf);
    keys = { included: true, file: 'keys.enc', size: buf.length, sha256: C.sha256Buf(buf), kdf: 'scrypt', cipher: 'aes-256-gcm', entries: Object.keys(payload.files).length + (envText != null ? 1 : 0) };
    log('keys encrypted into keys.enc');
  }

  const manifest = { format: C.FORMAT, id, created: new Date().toISOString(), app: { name: 'mergen-os', version: C.appVersion(root) }, node: process.version, platform: process.platform,
    db, files, keys, envNames: C.envNames(envText), skipped: scan.skipped.map(s => ({ path: 'data/' + s.rel, why: s.why })),
    totals: { files: files.length + 1, bytes: files.reduce((a, f) => a + f.size, db.size) } };
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2));
  return { ok: true, out, id, files: files.length, bytes: manifest.totals.bytes, db: { integrity, tables }, keysIncluded: keys.included, keysLeftOut: keys.leftOut || [] };
}

async function main() {
  const a = C.parseArgs(process.argv.slice(2), ['with-keys', 'skip-media', 'dry-run', 'help']);
  if (a.help) { console.log('Usage: node scripts/migrate-export.js [--out <folder>] [--with-keys] [--password-file <file>] [--skip-media] [--exclude <path under data>]... [--dry-run]\nSee docs/MIGRATION.md.'); return; }
  const lock = [path.join(C.ROOT, 'data', 'mergen.lock')]; if (process.env.MERGEN_DATA_DIR) lock.push(path.join(process.env.MERGEN_DATA_DIR, 'mergen.lock'));
  const pid = C.runningPid(lock);
  if (pid) console.log(`Note: Mergen OS is running (PID ${pid}). The database snapshot is still consistent; files being written right now may be skipped with an error. Closing Mergen first is safest.`);
  const password = a['with-keys'] && !a['dry-run'] ? await C.readPassword({ file: a['password-file'], prompt: 'Password for the keys (min 8 characters): ', confirm: true }) : null;
  const r = await exportPack({ out: a.out, withKeys: !!a['with-keys'], password, skipMedia: !!a['skip-media'], exclude: a.exclude || [], dryRun: !!a['dry-run'], log: m => console.log('  ' + m) });
  if (r.dryRun) {
    console.log(`Dry run: ${r.files} file(s) + database, about ${(r.bytes / 1e6).toFixed(1)} MB would go to ${r.out}`);
    if (r.keysLeftOut.length) console.log('Left out (keys; use --with-keys to include them encrypted): ' + r.keysLeftOut.join(', '));
    console.log('Skipped: ' + (r.skipped.map(s => s.rel + ' (' + s.why + ')').join(', ') || 'none'));
    return;
  }
  console.log(`Migration package ready: ${r.out}`);
  console.log(`  ${r.files} file(s) + database (${r.db.tables} tables, integrity ${r.db.integrity}), ${(r.bytes / 1e6).toFixed(1)} MB`);
  console.log(r.keysIncluded ? '  Keys are included, encrypted with your password. Keep the password separate from the package.' : '  Keys were NOT included (' + (r.keysLeftOut.join(', ') || 'none found') + '). Enter them again on the new computer, or export with --with-keys.');
  console.log('  The package holds your personal data: keep it private. Import: node scripts/migrate-import.js --pack "<folder>"');
}

if (require.main === module) main().catch(e => { console.error('Export failed: ' + e.message); process.exit(1); });
module.exports = { exportPack };
