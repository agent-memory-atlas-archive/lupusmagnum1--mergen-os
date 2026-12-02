// Mergen OS - Uygulama guncellemesi (app-update/1). Kullanici karari 2026-10-17: secenek A (docs/UYGULAMA-GUNCELLEME-TASARIMI.md).
// Gelistirici imzali bir surum paketi (.mergenpkg) yayinlar; kullanici paketi data/updates/inbox klasorune koyar ("dosyadan guncelle";
// ag YOK). Bu modul:
//  1) paketi DOGRULAR: bicim, Ed25519 imzasi (gomulu acik anahtar config/release-pubkey.pem; yoksa fail-closed), her dosyanin SHA-256'si,
//     guvenli yol (korunan klasorler .env, vault/, data/, logs/, backups/, node_modules/ ASLA yazilmaz), daha yeni surum, bagimlilik degisikligi;
//  2) onay kuyruguna TEK istek birakir (app_update_apply, birebir onay; kalici izne acilmaz);
//  3) onaydan sonra: veritabani yedegi -> paket ayri klasorde acilir -> TAM test paketi orada calisir -> gecmezse HICBIR SEY degismez;
//     gecerse degisen dosyalarin eski hali backups/app-update altina kopyalanir, yeni dosyalar yazilir ve acilis korumasi kaydi
//     (services/app-update-boot.js) olusur: yeni surum aciliste saglikli isaretlenmezse eski dosyalar kendiliginden geri konur.
// Eski surumde olup yeni pakette olmayan dosyalar SILINMEZ (v1). Yeni npm bagimliligi iceren paket reddedilir (CLAUDE.md §3: ayri karar).
// Gerekce (yeni dosya): updates.js yalniz npm bilesenlerini, self-dev.js yalniz git calisma agacindaki kendi degisikliklerini yonetir;
// son kullanici kurulumu git deposu olmayabilir. Acilis geri donusu self-dev-boot desenini izler.
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { spawn } = require('child_process');

const VERSION = 'app-update/1';
const FORMAT = 'mergen-release/1';
const TOOL = 'app_update_apply';
const ROOT = path.resolve(__dirname, '..', '..');
const LIMITS = Object.freeze({ packageBytes: 300 * 2 ** 20, unpackedBytes: 1024 * 2 ** 20, files: 20000, testMs: 30 * 60000, backupMs: 5 * 60000 });
const PROTECTED_DIRS = Object.freeze(['data/', 'vault/', 'logs/', 'backups/', 'node_modules/', 'workspace/', '.git/']);
const PROTECTED_FILES = Object.freeze(['config/release-pubkey.pem', 'vault.json', 'vapid.json', 'license.key']);
const PUBKEY = 'config/release-pubkey.pem';
const fail = (code, extra = {}) => Object.assign(new Error(code), { code, ...extra });
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const dataDir = (env = process.env) => path.resolve(env.MERGEN_DATA_DIR || path.join(ROOT, 'data'));
const inboxDir = env => path.join(dataDir(env), 'updates', 'inbox');

// Paketin yazabilecegi goreli yol mu? (saf) Mutlak yol, '..', ters egik cizgi, surucu harfi ve korunan yerler reddedilir.
function safePath(rel) {
  const r = String(rel || '');
  if (!r || r.length > 400 || r.startsWith('/') || r.includes('\\') || r.includes(':') || r.includes('\0')) return false;
  const segs = r.split('/'); if (segs.some(s => s === '' || s === '.' || s === '..')) return false;
  if (PROTECTED_DIRS.some(d => r === d.slice(0, -1) || r.startsWith(d))) return false;
  if (PROTECTED_FILES.includes(r) || /^\.env/i.test(segs[segs.length - 1])) return false;
  return true;
}
const parseVer = v => (/^(\d+)\.(\d+)\.(\d+)$/.exec(String(v || '')) || []).slice(1).map(Number);
function newer(a, b) { const x = parseVer(a), y = parseVer(b); if (x.length !== 3 || y.length !== 3) return false; for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; }
const depsOf = pkg => JSON.stringify(Object.fromEntries(['dependencies', 'optionalDependencies'].map(k => [k, Object.fromEntries(Object.entries((pkg && pkg[k]) || {}).sort())])));

// ---------- paketleme (gelistirici tarafi; scripts/release-pack.js cagirir) ----------
// files: [{ path, data: Buffer }]. privateKey: PEM (istege bagli parola). Donus: paket Buffer'i.
function pack({ version, notes = '', files, privateKey, passphrase, now = new Date() }) {
  if (!parseVer(version).length) throw fail('APP_UPDATE_VERSION_INVALID');
  const list = files.filter(f => safePath(f.path)).sort((a, b) => (a.path < b.path ? -1 : 1));
  if (!list.length || list.length > LIMITS.files) throw fail('APP_UPDATE_FILES_INVALID');
  const pj = list.find(f => f.path === 'package.json'); if (!pj) throw fail('APP_UPDATE_PACKAGE_JSON_MISSING');
  if (JSON.parse(pj.data.toString('utf8')).version !== version) throw fail('APP_UPDATE_VERSION_MISMATCH');
  const manifest = { format: FORMAT, version, createdAt: now.toISOString(), notes: String(notes).slice(0, 2000), dependencies: depsOf(JSON.parse(pj.data.toString('utf8'))),
    files: list.map(f => ({ path: f.path, sha256: sha(f.data), size: f.data.length })) };
  const manifestJson = JSON.stringify(manifest);
  const key = crypto.createPrivateKey(passphrase ? { key: privateKey, passphrase } : privateKey);
  const signature = crypto.sign(null, Buffer.from(manifestJson), key).toString('base64');
  const body = JSON.stringify({ format: FORMAT, manifestJson, signature, blobs: Object.fromEntries(list.map(f => [f.path, f.data.toString('base64')])) });
  return zlib.gzipSync(Buffer.from(body), { level: 9 });
}

// ---------- dogrulama (saf; dosya okumaz) ----------
// buf: paket baytlari. publicKey: PEM ya da null. current: { version, dependencies }.
function verify(buf, { publicKey, current = {} } = {}) {
  if (!publicKey) return { ok: false, reasonCode: 'APP_UPDATE_NO_PUBLIC_KEY' };
  if (!Buffer.isBuffer(buf) || buf.length > LIMITS.packageBytes) return { ok: false, reasonCode: 'APP_UPDATE_TOO_LARGE' };
  let o; try { o = JSON.parse(zlib.gunzipSync(buf, { maxOutputLength: LIMITS.unpackedBytes }).toString('utf8')); } catch (e) { return { ok: false, reasonCode: 'APP_UPDATE_UNREADABLE' }; }
  if (!o || o.format !== FORMAT || typeof o.manifestJson !== 'string' || typeof o.signature !== 'string' || !o.blobs || typeof o.blobs !== 'object') return { ok: false, reasonCode: 'APP_UPDATE_FORMAT_INVALID' };
  let good = false; try { good = crypto.verify(null, Buffer.from(o.manifestJson), crypto.createPublicKey(publicKey), Buffer.from(o.signature, 'base64')); } catch (e) { good = false; }
  if (!good) return { ok: false, reasonCode: 'APP_UPDATE_SIGNATURE_INVALID' };
  let m; try { m = JSON.parse(o.manifestJson); } catch (e) { return { ok: false, reasonCode: 'APP_UPDATE_FORMAT_INVALID' }; }
  if (m.format !== FORMAT || !parseVer(m.version).length || !Array.isArray(m.files) || !m.files.length || m.files.length > LIMITS.files) return { ok: false, reasonCode: 'APP_UPDATE_FORMAT_INVALID' };
  const files = [];
  for (const f of m.files) {
    if (!safePath(f.path)) return { ok: false, reasonCode: 'APP_UPDATE_UNSAFE_PATH', path: String(f.path).slice(0, 120) };
    const b64 = o.blobs[f.path]; if (typeof b64 !== 'string') return { ok: false, reasonCode: 'APP_UPDATE_FILE_MISSING', path: f.path };
    const data = Buffer.from(b64, 'base64'); if (data.length !== f.size || sha(data) !== f.sha256) return { ok: false, reasonCode: 'APP_UPDATE_FILE_HASH_MISMATCH', path: f.path };
    files.push({ path: f.path, data, sha256: f.sha256 });
  }
  if (Object.keys(o.blobs).length !== files.length) return { ok: false, reasonCode: 'APP_UPDATE_FORMAT_INVALID' };
  const base = { version: m.version, current: current.version || null, notes: m.notes || '', createdAt: m.createdAt || null, fileCount: files.length, packageHash: sha(buf) };
  if (!newer(m.version, current.version)) return { ok: false, reasonCode: 'APP_UPDATE_NOT_NEWER', ...base };
  if (current.dependencies && m.dependencies !== current.dependencies) return { ok: false, reasonCode: 'APP_UPDATE_DEPENDENCIES_CHANGED', ...base };
  return { ok: true, reasonCode: 'APP_UPDATE_VERIFIED', ...base, files };
}

// ---------- yerel kurulum ----------
function currentInfo(root = ROOT) { try { const p = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')); return { version: p.version, dependencies: depsOf(p) }; } catch (e) { return {}; } }
function publicKey(root = ROOT) { try { const k = fs.readFileSync(path.join(root, PUBKEY), 'utf8'); return /BEGIN PUBLIC KEY/.test(k) ? k : null; } catch (e) { return null; } }
const PKG_NAME = /^[A-Za-z0-9._-]{1,120}\.mergenpkg$/;

// Gelen kutusundaki bir paketi okur ve dogrular; degisen/yeni dosya sayisini mevcut kurulumla karsilastirir. Icerik dondurmez.
function inspect(name, { root = ROOT, env = process.env } = {}) {
  if (!PKG_NAME.test(String(name || ''))) return { ok: false, reasonCode: 'APP_UPDATE_NAME_INVALID' };
  let buf; try { const f = path.join(inboxDir(env), name); if (fs.lstatSync(f).isSymbolicLink()) throw new Error('link'); buf = fs.readFileSync(f); } catch (e) { return { ok: false, reasonCode: 'APP_UPDATE_NOT_FOUND', file: name }; }
  const v = verify(buf, { publicKey: publicKey(root), current: currentInfo(root) });
  const { files, ...rest } = v; const out = { ...rest, file: name };
  if (v.ok) { let changed = 0, added = 0; for (const f of files) { const p = path.join(root, f.path); if (!fs.existsSync(p)) added++; else if (sha(fs.readFileSync(p)) !== f.sha256) changed++; } out.changed = changed; out.added = added; }
  return out;
}
function inbox({ root = ROOT, env = process.env } = {}) { let names = []; try { names = fs.readdirSync(inboxDir(env)).filter(n => PKG_NAME.test(n)).sort(); } catch (e) {} return names.slice(-10).map(n => inspect(n, { root, env })); }

function dbStore() { const { db } = require('../core/db'); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  return { get: k => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(k); return r ? JSON.parse(r.v) : null; } catch (e) { return null; } }, put: (k, v) => db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, JSON.stringify(v)) }; }
let store = null; const S = () => store || (store = dbStore()); function useStore(s) { store = s; }
const setLast = v => { try { S().put('appUpdate:last', { ...v, at: new Date().toISOString() }); } catch (e) {} };

function status(o = {}) { return { version: VERSION, current: currentInfo(o.root).version || null, publicKey: !!publicKey(o.root), inboxFolder: 'data/updates/inbox', packages: inbox(o), last: S().get('appUpdate:last'), pending: require('../app-update-boot').read() }; }

// HUD istegi: dogrulanmis paket icin onay kuyruguna TEK istek. Hicbir sey kurmaz.
function request(name, ctx = {}) {
  const i = inspect(name, ctx); if (!i.ok) return i;
  if (typeof ctx.requestApproval !== 'function') return { ok: false, reasonCode: 'APP_UPDATE_QUEUE_UNAVAILABLE' };
  const a = ctx.requestApproval(TOOL, { file: name, version: i.version, packageHash: i.packageHash, reason: `Mergen ${i.current} -> ${i.version} (${i.changed} degisen, ${i.added} yeni dosya). Once testler calisir; sonra yeniden baslatma gerekir.` }, 'hud');
  return { ok: true, reasonCode: 'APP_UPDATE_REQUESTED', approvalId: a && a.id, version: i.version, started: false };
}

const runProc = (cmd, args, { cwd, timeout, env }) => new Promise(res => { let out = ''; const p = spawn(cmd, args, { cwd, env, windowsHide: true, shell: false });
  const t = setTimeout(() => { try { p.kill(); } catch (e) {} }, timeout); const add = d => { out = (out + d).slice(-20000); };
  p.stdout.on('data', add); p.stderr.on('data', add); p.on('error', e => { clearTimeout(t); res({ code: 1, out: String(e.message) }); }); p.on('close', code => { clearTimeout(t); res({ code, out }); }); });

// Korunan workspace/ pakete girmez; testlerin bekledigi bos kum havuzu iskeleti (workspace/<ad>/.gitkeep) kurulumdan test klasorune kopyalanir.
// Yalniz .gitkeep dosyalari; kullanici verisi kopyalanmaz.
function scaffold(root, stage) { const w = path.join(root, 'workspace'); let dirs = []; try { dirs = fs.readdirSync(w, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name); } catch (e) { return 0; }
  let n = 0; for (const d of dirs) { const k = path.join(w, d, '.gitkeep'); if (!fs.existsSync(k)) continue; const t = path.join(stage, 'workspace', d, '.gitkeep'); fs.mkdirSync(path.dirname(t), { recursive: true }); fs.copyFileSync(k, t); n++; } return n; }

// Onaylanmis guncelleme. a: { file, version, packageHash }. deps yalniz testte (root, env, runTests, backupDb, now).
async function run(a = {}, ctx = {}, deps = {}) {
  const G = require('../core/guard'); if (G.killed && G.killed()) throw fail('KILL_SWITCH_ACTIVE');
  const root = deps.root || ROOT, env = deps.env || process.env, Boot = deps.boot || require('../app-update-boot');
  const p = Boot.read(deps.bootFile); if (p && (p.state === 'applied' || p.state === 'booting')) throw fail('APP_UPDATE_RESTART_PENDING');
  let buf; try { buf = fs.readFileSync(path.join(inboxDir(env), String(a.file || ''))); } catch (e) { throw fail('APP_UPDATE_NOT_FOUND'); }
  if (!PKG_NAME.test(String(a.file || '')) || sha(buf) !== a.packageHash) throw fail('APP_UPDATE_CHANGED_SINCE_APPROVAL');
  const v = verify(buf, { publicKey: publicKey(root), current: currentInfo(root) }); if (!v.ok) throw fail(v.reasonCode);
  if (v.version !== a.version) throw fail('APP_UPDATE_CHANGED_SINCE_APPROVAL');
  const from = currentInfo(root).version, stamp = (deps.now || new Date()).toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  setLast({ state: 'testing', from, to: v.version });
  // 1) veritabani yedegi (dogrulamali)
  const bk = deps.backupDb ? await deps.backupDb() : await runProc(process.execPath, [path.join(root, 'scripts', 'db-backup.js'), 'app-update-' + v.version], { cwd: root, timeout: LIMITS.backupMs, env: require('../core/safety').childEnv() });
  if (bk.code !== 0) { setLast({ state: 'failed', from, to: v.version, reasonCode: 'APP_UPDATE_DB_BACKUP_FAILED' }); throw fail('APP_UPDATE_DB_BACKUP_FAILED'); }
  // 2) ayri klasorde tam test (node_modules ust klasorden cozulur)
  const stage = path.join(dataDir(env), 'updates', 'staging', v.version + '-' + stamp);
  for (const f of v.files) { const t = path.join(stage, f.path); fs.mkdirSync(path.dirname(t), { recursive: true }); fs.writeFileSync(t, f.data); }
  scaffold(root, stage);
  let tr;
  try { tr = deps.runTests ? await deps.runTests(stage) : await runProc(process.execPath, ['--test', 'tests/**/*.test.js'], { cwd: stage, timeout: LIMITS.testMs, env: require('../core/safety').childEnv({ extra: { NODE_DISABLE_COLORS: '1' } }) }); }
  finally { try { fs.rmSync(stage, { recursive: true, force: true }); } catch (e) {} }   // yalniz bu modulun kendi gecici klasoru
  if (tr.code !== 0) { const tail = String(tr.out || '').split('\n').filter(l => /^ℹ (tests|pass|fail)|^✖/.test(l)).slice(0, 8).join(' | ');
    setLast({ state: 'failed', from, to: v.version, reasonCode: 'APP_UPDATE_TESTS_FAILED', detail: tail.slice(0, 400) }); throw fail('APP_UPDATE_TESTS_FAILED', { detail: tail }); }
  // 3) uygula: eski hali yedekle, yenisini yaz; hata olursa hemen geri koy
  const backupDir = path.join(deps.backupRoot || path.join(root, 'backups'), 'app-update', `${from}-to-${v.version}-${stamp}`);
  const replaced = [], added = [];
  try {
    for (const f of v.files) { const dst = path.join(root, f.path);
      if (fs.existsSync(dst)) { if (sha(fs.readFileSync(dst)) === f.sha256) continue; const b = path.join(backupDir, 'files', f.path); fs.mkdirSync(path.dirname(b), { recursive: true }); fs.copyFileSync(dst, b); replaced.push(f.path); }
      else added.push(f.path);
      fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.writeFileSync(dst, f.data); }
  } catch (e) { Boot.restore({ root, backupDir, replaced, added }); setLast({ state: 'failed', from, to: v.version, reasonCode: 'APP_UPDATE_APPLY_FAILED' }); throw fail('APP_UPDATE_APPLY_FAILED'); }
  Boot.record({ from, to: v.version, backupDir, replaced, added }, deps.bootFile);
  setLast({ state: 'applied', from, to: v.version, replaced: replaced.length, added: added.length });
  try { require('../core/db').audit('user', 'app_update:applied', `${from} -> ${v.version} (${replaced.length} degisen, ${added.length} yeni)`, true); } catch (e) {}
  return { state: 'applied', from, to: v.version, replaced: replaced.length, added: added.length, restartRequired: true,
    message: `Mergen ${v.version} kuruldu (testler gecti). Yeniden baslatin; yeni surum acilista saglikli calismazsa eski dosyalar kendiliginden geri konur.` };
}

const TOOLS = [
  { name: TOOL, risk: 'write', internalOnly: true, description: 'Dogrulanmis ve onaylanmis Mergen surum paketini kurar (once yedek ve tam test; gecmezse hicbir sey degismez). Yalniz HUD onay istegiyle calisir.',
    parameters: { type: 'object', properties: {} }, run: (a, c) => run(a, c) },
];

module.exports = { VERSION, FORMAT, TOOL, LIMITS, PUBKEY, safePath, newer, depsOf, pack, verify, inspect, inbox, status, request, run, currentInfo, publicKey, useStore, TOOLS };
