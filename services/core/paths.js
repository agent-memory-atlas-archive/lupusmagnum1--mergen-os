// Mergen OS - kurulum yollari.
// Proje koku (ROOT) her zaman bu dosyanin konumundan hesaplanir. MERGEN_HOME yalnizca
// gecerliyse (var olan dizin, eski test-install kurulumu degil) kullanilir; aksi halde HOME = ROOT.

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');

// Eski/gecersiz yol tespiti. Donus: null (gecerli) veya kisa neden kodu (log icin, yol icermez).
// kind: 'dir' = var olan dizin, 'file' = var olan dosya, 'out' = sonradan olusturulabilecek cikti dizini.
const STALE = /(^|[\\/])test-install([\\/]|$)/i;
function checkPath(value, kind = 'dir') {
  const v = String(value == null ? '' : value).trim();
  if (!v) return 'bos';
  if (STALE.test(v)) return 'test-install';
  if (kind === 'out') return null;
  try {
    const st = fs.statSync(v);
    if (kind === 'dir' ? !st.isDirectory() : !st.isFile()) return 'tur-uyumsuz';
  } catch (e) { return 'yok'; }
  return null;
}
const envPath = (name, kind) => (checkPath(process.env[name], kind) ? null : path.resolve(process.env[name].trim()));

const HOME = envPath('MERGEN_HOME', 'dir') || ROOT;

// Skill dizinleri, oncelik sirasiyla (yinelenenler ayiklanir)
const SK_DIRS = [envPath('MERGEN_SKILLS', 'dir'), path.join(HOME, 'skills'), path.join(ROOT, '..', 'skills'), path.join(ROOT, 'skills')]
  .filter(Boolean).map(d => path.resolve(d)).filter((d, i, a) => a.indexOf(d) === i);
const SK = SK_DIRS.find(d => fs.existsSync(d)) || path.join(ROOT, 'skills');

const pythonExecutable = process.platform === 'win32'
  ? 'Scripts/python.exe'
  : 'bin/python';

const skill = (name) => {
  // Studio modulu proje kokunde veya skills altinda bulunabilir
  if (name === 'studio' && fs.existsSync(path.join(ROOT, 'studio'))) return path.join(ROOT, 'studio');
  for (const d of SK_DIRS) { const p = path.join(d, name); if (fs.existsSync(p)) return p; }
  return name === 'studio' ? path.join(HOME, 'studio') : path.join(SK, name);
};

const venvPy = (name) => {
  // Studio: once tam bagimliliklarin oldugu skills/studio/.venv (eski etkin yol), en son kokteki studio/.venv
  const dirs = name === 'studio'
    ? [...SK_DIRS.map(d => path.join(d, 'studio')), path.join(ROOT, 'studio')]
    : [skill(name), ...SK_DIRS.map(d => path.join(d, name))];
  const pys = dirs.map(d => path.join(d, '.venv', pythonExecutable));
  return pys.find(p => fs.existsSync(p)) || pys[0];
};

// Kullanici klasorleri (2026-10-24 canli bulgu: Indirilenler H:\Downloads'a, Masaustu/Belgeler OneDrive'a tasinmisti; sabit
// homedir/Downloads bos klasore bakiyordu). Windows'ta kayitli yol YALNIZ OKUNUR (reg query; yazma yok); yoksa homedir altindaki ad.
const SHELL_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders';
const SHELL_NAMES = { Downloads: '{374DE290-123F-4565-9164-39C4925E467B}', Desktop: 'Desktop', Documents: 'Personal', Pictures: 'My Pictures' };
const folderCache = {};
function userFolder(kind) {
  if (folderCache[kind]) return folderCache[kind];
  let out = path.join(require('os').homedir(), kind);
  if (process.platform === 'win32' && SHELL_NAMES[kind]) {
    try {
      const txt = require('child_process').execFileSync('reg', ['query', SHELL_KEY, '/v', SHELL_NAMES[kind]], { encoding: 'utf8', windowsHide: true, timeout: 3000, stdio: ['ignore', 'pipe', 'ignore'] });
      const m = /REG_(?:EXPAND_)?SZ\s+(.+?)\s*$/m.exec(txt);
      const v = m ? m[1].replace(/%([^%]+)%/g, (_, n) => process.env[n] || '') : '';
      if (v && path.isAbsolute(v) && !checkPath(v, 'dir')) out = path.resolve(v);
    } catch (e) {}
  }
  return (folderCache[kind] = out);
}

module.exports = {
  userFolder,
  ROOT,
  HOME,
  SK,
  SK_DIRS,
  skill,
  venvPy,
  checkPath,
  backups: envPath('MERGEN_BACKUP_DIR', 'out') || path.join(HOME, 'backups', 'auto')
};
