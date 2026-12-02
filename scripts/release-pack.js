// Mergen OS - Surum paketi uretimi (app-update/1). YALNIZ GELISTIRICI calistirir:
//   node scripts/release-pack.js --key <ozel-anahtar.pem> [--notes "degisiklik notu"] [--out <klasor>]
// Icerik: HEAD commit'indeki izlenen dosyalar (git'teki baytlar; calisma kopyasi satir sonu donusumunden etkilenmez).
// Korunan yerler (.env, vault/, data/, logs/, backups/, node_modules/, workspace/, config/release-pubkey.pem) pakete GIRMEZ.
// Surum package.json'dan okunur: yeni pakette surumu once artirin ve commit edin. Calisma kopyasi temiz olmalidir.
// Parolali anahtar icin MERGEN_RELEASE_PASSPHRASE. Cikti: <out>/mergen-<surum>.mergenpkg (varsayilan data/updates/out). Hicbir yere YUKLEMEZ.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const U = require('../services/operator/app-update');
const ROOT = path.resolve(__dirname, '..');
const arg = n => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : null; };
const git = (args, input) => execFileSync('git', args, { cwd: ROOT, input, maxBuffer: 1 << 30, windowsHide: true });
const keyFile = arg('key'); if (!keyFile) { console.error('Kullanim: node scripts/release-pack.js --key <ozel-anahtar.pem> [--notes "..."] [--out <klasor>]'); process.exit(2); }
if (git(['status', '--porcelain']).toString().trim()) { console.error('Calisma kopyasi temiz degil: once commit edin.'); process.exit(2); }

// git ls-tree + cat-file --batch: tek surecte butun dosyalar
const entries = git(['ls-tree', '-r', '-z', 'HEAD']).toString('utf8').split('\0').filter(Boolean).map(l => { const [meta, p] = l.split('\t'); const [mode, type, oid] = meta.split(' '); return { mode, type, oid, path: p }; })
  .filter(e => e.type === 'blob' && e.mode !== '120000' && U.safePath(e.path));
const raw = git(['cat-file', '--batch'], entries.map(e => e.oid).join('\n') + '\n'); let off = 0; const files = [];
for (const e of entries) { const nl = raw.indexOf(10, off); const head = raw.slice(off, nl).toString('utf8').split(' '); const size = Number(head[2]);
  if (head[0] !== e.oid || head[1] !== 'blob' || !Number.isInteger(size)) { console.error('git cikisi okunamadi: ' + e.path); process.exit(1); }
  files.push({ path: e.path, data: raw.slice(nl + 1, nl + 1 + size) }); off = nl + 1 + size + 1; }
const version = JSON.parse(files.find(f => f.path === 'package.json').data.toString('utf8')).version;
const buf = U.pack({ version, notes: arg('notes') || '', files, privateKey: fs.readFileSync(keyFile, 'utf8'), passphrase: process.env.MERGEN_RELEASE_PASSPHRASE || undefined });
// Kendi acik anahtarimizla dogrula (yanlis anahtarla paketlemeyi erken yakalar)
const pub = U.publicKey(ROOT); if (!pub) { console.error('config/release-pubkey.pem yok: once node scripts/release-keygen.js'); process.exit(1); }
const v = U.verify(buf, { publicKey: pub, current: { version: '0.0.0' } }); if (!v.ok) { console.error('Paket dogrulanamadi: ' + v.reasonCode); process.exit(1); }
const out = path.resolve(arg('out') || path.join(ROOT, 'data', 'updates', 'out')); fs.mkdirSync(out, { recursive: true });
const name = 'mergen-' + version + '.mergenpkg'; fs.writeFileSync(path.join(out, name), buf, { flag: 'wx' });
console.log(`${name}: ${files.length} dosya, ${(buf.length / 2 ** 20).toFixed(1)} MB, SHA-256 ${v.packageHash}`);
console.log('Kullanici bu dosyayi kendi Mergen klasorundeki data/updates/inbox altina koyar; Setup Center > Mergen guncellemesi.');
