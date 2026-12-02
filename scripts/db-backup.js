// Mergen OS - Dogrulamali manuel DB yedegi. Hicbir dosyayi silmez veya tasimaz.
// Kullanim: node scripts/db-backup.js <etiket>
// Cikti: backups/manual/<YYYY-MM-DD-HHmm>-<etiket>/
//   - mergen.db (+ -wal/-shm varsa) ham kopya: boyut ve SHA-256 kaynakla birebir dogrulanir
//   - mergen.snapshot.db: SQLite cevrimici yedek API'si ile tutarli anlik goruntu (+ integrity_check)
//   - manifest.json: dosya adlari, boyutlar, hash'ler (secret icermez)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.resolve(process.env.MERGEN_DATA_DIR || path.join(ROOT, 'data'));
const OUT_ROOT = path.resolve(process.env.MERGEN_MANUAL_BACKUP_DIR || path.join(ROOT, 'backups', 'manual'));

const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').toUpperCase();
const pad = n => String(n).padStart(2, '0');
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Kaynak kopyalama sirasinda degismediyse ve kopya birebir ayniysa basarili sayilir
async function verifiedCopy(src, dst, tries = 5) {
  for (let i = 1; i <= tries; i++) {
    const before = sha(src); fs.copyFileSync(src, dst); const after = sha(src); const copy = sha(dst);
    const size = fs.statSync(dst).size;
    if (before === after && after === copy && size === fs.statSync(src).size) return { file: path.basename(dst), size, sha256: copy, attempts: i, verified: true };
    await sleep(400);
  }
  return { file: path.basename(dst), size: fs.statSync(dst).size, sha256: sha(dst), attempts: tries, verified: false, note: 'Kaynak kopyalama sirasinda degisti (canli surec yaziyor); tutarli kopya icin snapshot dosyasini kullanin.' };
}

async function main() {
  const label = String(process.argv[2] || 'manual').toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 40);
  const d = new Date(); const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
  const dir = path.join(OUT_ROOT, `${stamp}-${label}`);
  const src = path.join(DATA_DIR, 'mergen.db');
  if (!fs.existsSync(src)) throw new Error('Veritabani bulunamadi: data/mergen.db');
  if (fs.existsSync(dir)) throw new Error('Hedef yedek klasoru zaten var; ustune yazilmaz: ' + path.relative(ROOT, dir));
  fs.mkdirSync(dir, { recursive: true });

  const files = [];
  for (const name of ['mergen.db', 'mergen.db-wal', 'mergen.db-shm']) {
    const s = path.join(DATA_DIR, name); if (fs.existsSync(s)) files.push(await verifiedCopy(s, path.join(dir, name)));
  }

  // Tutarli anlik goruntu: salt-okunur baglanti + SQLite yedek API
  const sqlite = require('node:sqlite');
  const snapPath = path.join(dir, 'mergen.snapshot.db');
  const srcDb = new sqlite.DatabaseSync(src, { readOnly: true });
  try { await sqlite.backup(srcDb, snapPath); } finally { srcDb.close(); }
  // Anlik goruntuyu tek dosyaya indir (WAL yan dosyasi birakmasin)
  { const w = new sqlite.DatabaseSync(snapPath); try { w.exec('PRAGMA journal_mode=DELETE'); } finally { w.close(); } }
  const snapDb = new sqlite.DatabaseSync(snapPath, { readOnly: true });
  let integrity; try { integrity = snapDb.prepare('PRAGMA integrity_check').get().integrity_check; } finally { snapDb.close(); }
  const snapshot = { file: 'mergen.snapshot.db', size: fs.statSync(snapPath).size, sha256: sha(snapPath), integrity };

  const manifest = { label, created: d.toISOString(), source: 'data/mergen.db', files, snapshot, ok: files.length > 0 && files[0].verified && integrity === 'ok' };
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(JSON.stringify({ dir: path.relative(ROOT, dir), ...manifest }, null, 2));
  if (!manifest.ok) process.exitCode = 2;
}

main().catch(e => { console.error('Yedek alinamadi: ' + e.message); process.exit(1); });
