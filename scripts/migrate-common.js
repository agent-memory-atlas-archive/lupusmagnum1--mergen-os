// Mergen OS - Tasinma paketi ortak yardimcilari (mergen-migrate/1). Lansman kapisi G3 (docs/LAUNCH-PLAN.md, docs/MIGRATION.md).
// migrate-export.js ve migrate-import.js bunu kullanir. Hicbir dosyayi silmez veya tasimaz; yalniz okur ve verilen hedefe yazar.
// Sifreleme: scrypt (N=2^15, r=8, p=1) + AES-256-GCM, Node yerlesik crypto; ek paket yok. Parola hicbir yere yazilmaz.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const FORMAT = 'mergen-migrate/1';
const KEYS_FORMAT = 'mergen-keys/1';
const ROOT = path.resolve(__dirname, '..');
const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 96 * 1024 * 1024 };

// data/ altinda HIC tasinmayanlar: onbellek/gecici, gunlukler, kilit, canli DB dosyalari (yerine tutarli anlik goruntu gider),
// tarayici profilleri (cerez ve oturum = gizli deger; yeni bilgisayarda yeniden giris yapilir).
const ALWAYS_SKIP_DIRS = new Set(['cache', 'temp', 'tmp', 'logs', 'browser-profile', 'chrome-profile']);
const ALWAYS_SKIP_FILES = new Set(['mergen.db', 'mergen.db-wal', 'mergen.db-shm', 'mergen.db-journal', 'mergen.restore.db', 'mergen.lock']);
const SKIP_FILE_RE = /\.(log|tmp|lock)$/i;
// Anahtar sinifi: yalniz --with-keys ile ve yalniz parolayla sifreli keys.enc icinde gider (duz metin asla).
const KEY_DIRS = new Set(['google-creds']);
const KEY_FILES = new Set(['vault.json', 'vapid.json', 'license.key']);
// --skip-media ile atlanabilen buyuk uretim klasorleri
const MEDIA_DIRS = new Set(['videos', 'crosspost']);

const sha256File = f => new Promise((resolve, reject) => {
  const h = crypto.createHash('sha256'); const s = fs.createReadStream(f);
  s.on('error', reject); s.on('data', d => h.update(d)); s.on('end', () => resolve(h.digest('hex').toUpperCase()));
});
const sha256Buf = b => crypto.createHash('sha256').update(b).digest('hex').toUpperCase();
const pad = n => String(n).padStart(2, '0');
const stamp = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
const appVersion = (root = ROOT) => { try { return String(JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version || '0.0.0'); } catch (e) { return '0.0.0'; } };
const major = v => Number(String(v).split('.')[0]) || 0;
const toPosix = p => p.split(path.sep).join('/');

// Paketteki goreli yol guvenli mi (mutlak yol, '..', surucu harfi, bos parca yok)
function safeRel(rel) {
  if (typeof rel !== 'string' || !rel || rel.length > 400) return false;
  if (rel.includes('\\') || rel.includes('\0') || rel.startsWith('/') || /^[a-zA-Z]:/.test(rel)) return false;
  return rel.split('/').every(p => p && p !== '.' && p !== '..');
}

// data/ klasorunu tarar: { files: [{rel, abs, size}], keys: [...], skipped: [{rel, why}] }
function scanData(dataDir, { skipMedia = false, exclude = [] } = {}) {
  const ex = new Set(exclude.map(e => String(e).replace(/[\\/]+$/, '')));
  const out = { files: [], keys: [], skipped: [] };
  const walk = (dir, relBase) => {
    let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const e of ents.sort((a, b) => a.name.localeCompare(b.name))) {
      const rel = relBase ? relBase + '/' + e.name : e.name; const abs = path.join(dir, e.name); const top = !relBase;
      if (e.isSymbolicLink()) { out.skipped.push({ rel, why: 'symlink' }); continue; }
      if (ex.has(rel)) { out.skipped.push({ rel, why: 'excluded' }); continue; }
      if (e.isDirectory()) {
        if (top && ALWAYS_SKIP_DIRS.has(e.name)) { out.skipped.push({ rel, why: 'cache-or-browser-profile' }); continue; }
        if (top && skipMedia && MEDIA_DIRS.has(e.name)) { out.skipped.push({ rel, why: 'skip-media' }); continue; }
        if (top && KEY_DIRS.has(e.name)) { walkKeys(abs, rel); continue; }
        walk(abs, rel); continue;
      }
      if (!e.isFile()) continue;
      if (top && ALWAYS_SKIP_FILES.has(e.name)) { out.skipped.push({ rel, why: 'live-database-or-lock' }); continue; }
      if (SKIP_FILE_RE.test(e.name)) { out.skipped.push({ rel, why: 'log-or-temp' }); continue; }
      const size = fs.statSync(abs).size;
      if (top && KEY_FILES.has(e.name)) { out.keys.push({ rel, abs, size }); continue; }
      out.files.push({ rel, abs, size });
    }
  };
  const walkKeys = (dir, relBase) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const rel = relBase + '/' + e.name, abs = path.join(dir, e.name);
      if (e.isDirectory()) walkKeys(abs, rel); else if (e.isFile()) out.keys.push({ rel, abs, size: fs.statSync(abs).size });
    }
  };
  walk(dataDir, '');
  return out;
}

// .env satirlarindan yalniz ADLAR (degerler asla)
const envNames = text => String(text || '').split(/\r?\n/).map(l => (l.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/) || [])[1]).filter(Boolean);

// Anahtar kasasi: { env: '<.env metni>' | null, files: { rel: base64 } } -> sifreli JSON. aad = paket kimligi (paketler arasi takas engellenir).
function encryptKeys(payload, password, aad) {
  if (!password || String(password).length < 8) throw Object.assign(new Error('Keys need a password of at least 8 characters.'), { code: 'WEAK_PASSWORD' });
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(String(password), salt, 32, SCRYPT);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv); c.setAAD(Buffer.from(String(aad)));
  const ct = Buffer.concat([c.update(Buffer.from(JSON.stringify(payload), 'utf8')), c.final()]);
  key.fill(0);
  return { format: KEYS_FORMAT, kdf: 'scrypt', N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, cipher: 'aes-256-gcm', salt: salt.toString('hex'), iv: iv.toString('hex'), tag: c.getAuthTag().toString('hex'), ciphertext: ct.toString('base64') };
}
function decryptKeys(enc, password, aad) {
  if (!enc || enc.format !== KEYS_FORMAT || enc.cipher !== 'aes-256-gcm' || enc.kdf !== 'scrypt') throw Object.assign(new Error('Unknown key file format.'), { code: 'KEYS_FORMAT' });
  if (!(enc.N <= 1 << 20 && enc.r <= 16 && enc.p <= 4)) throw Object.assign(new Error('Key file parameters are out of range.'), { code: 'KEYS_FORMAT' });
  let key;
  try {
    key = crypto.scryptSync(String(password || ''), Buffer.from(enc.salt, 'hex'), 32, { N: enc.N, r: enc.r, p: enc.p, maxmem: 256 * enc.N * enc.r });
    const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(enc.iv, 'hex')); d.setAAD(Buffer.from(String(aad))); d.setAuthTag(Buffer.from(enc.tag, 'hex'));
    const pt = Buffer.concat([d.update(Buffer.from(enc.ciphertext, 'base64')), d.final()]);
    return JSON.parse(pt.toString('utf8'));
  } catch (e) { throw Object.assign(new Error('Wrong password or damaged key file; nothing was imported.'), { code: 'WRONG_PASSWORD' }); }
  finally { if (key) key.fill(0); }
}

// Mergen calisiyor mu: app.js'in kilit dosyasi (data/mergen.lock) + yasayan node sureci
function runningPid(lockFiles) {
  for (const f of lockFiles) {
    try {
      const pid = Number(JSON.parse(fs.readFileSync(f, 'utf8')).pid); if (!pid) continue;
      process.kill(pid, 0);
      if (process.platform === 'win32') {
        const tl = String(require('child_process').execFileSync('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { windowsHide: true, timeout: 5000 }));
        if (!/node/i.test(tl)) continue;
      }
      return pid;
    } catch (e) { /* kilit yok, okunamadi veya surec olu */ }
  }
  return null;
}

// Parola: once ortam degiskeni, sonra --password-file, yoksa ekranda gizli sorulur (komut satiri argumaninda parola alinmaz)
async function readPassword({ file, prompt = 'Password: ', confirm = false } = {}) {
  if (process.env.MERGEN_MIGRATE_PASSWORD) return process.env.MERGEN_MIGRATE_PASSWORD;
  if (file) return fs.readFileSync(file, 'utf8').replace(/\r?\n$/, '');
  if (!process.stdin.isTTY) throw Object.assign(new Error('A password is needed: set MERGEN_MIGRATE_PASSWORD or use --password-file.'), { code: 'NO_PASSWORD' });
  const ask = q => new Promise(resolve => {
    const rl = require('readline').createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = s => { if (s.includes(q)) process.stdout.write(q); };
    rl.question(q, a => { rl.close(); process.stdout.write('\n'); resolve(a); });
  });
  const a = await ask(prompt);
  if (confirm && (await ask('Repeat password: ')) !== a) throw Object.assign(new Error('Passwords do not match.'), { code: 'PASSWORD_MISMATCH' });
  return a;
}

// Basit argv cozucu: --ad deger, --bayrak, tekrarlanabilir --exclude
function parseArgs(argv, flags = []) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]; if (!a.startsWith('--')) { o._.push(a); continue; }
    const k = a.slice(2);
    if (flags.includes(k)) { o[k] = true; continue; }
    const v = argv[++i]; if (v === undefined) throw new Error('Missing value for --' + k);
    if (k === 'exclude') (o.exclude = o.exclude || []).push(v); else o[k] = v;
  }
  return o;
}

module.exports = { FORMAT, KEYS_FORMAT, ROOT, SCRYPT, ALWAYS_SKIP_DIRS, ALWAYS_SKIP_FILES, KEY_DIRS, KEY_FILES, MEDIA_DIRS,
  sha256File, sha256Buf, stamp, appVersion, major, toPosix, safeRel, scanData, envNames, encryptKeys, decryptKeys, runningPid, readPassword, parseArgs };
