// Mergen OS - Bilesen guncelleme denetimi ve otomatik guncelleme (updates/1). Kullanici karari 2026-10-11:
// "Composio gibi bilesenlerin guncellemesi var mi diye kontrol ve varsa otomatik guncelleme."
// Kapsam: package.json'da ZATEN bulunan npm paketleri. Yeni paket eklenmez; kilit dosyasi bastan uretilmez.
// Guvenlik kurallari (tedarik zinciri riski icin):
//  - OTOMATIK yalniz yama/kucuk surum (package.json'daki aralik icinde kalan "wanted" surum) ve surum en az 7 gun once yayinlandiysa.
//  - Buyuk surum (major) ve kurulum betigi gerektiren paketler (playwright, yerel derlenenler) OTOMATIK guncellenmez: onay kuyrugundan gecer.
//  - Kurulum --ignore-scripts ile yapilir: paket kurulurken hicbir betik calismaz.
//  - Once package.json + package-lock.json yedeklenir; kurulumdan sonra TAM test paketi calisir. Test gecmezse eski surum geri kurulur ve iki dosya geri yazilir.
//  - Her paket ayri guncellenir. Kill switch aktifken ve test modunda hicbir sey kurulmaz. Yeni surum, Mergen yeniden baslatilinca yuklenir.
//  - Python bilesenleri (ses, OCR, gorsel modelleri) yalniz RAPORLANIR; otomatik guncellenmez (model ve surucu uyumu riski).
// Gerekce (yeni dosya): mevcut hicbir modul paket surumlerine bakmiyor; self-dev yalniz Mergen'in kendi kodunu degistirir.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const VERSION = 'updates/1';
const ROOT = path.resolve(__dirname, '..', '..');
const LIMITS = Object.freeze({ coolDays: 7, maxPerRun: 3, checkMs: 120000, installMs: 600000, testMs: 1500000 });
// Kurulum betigi ya da yerel derleme gerektirenler: otomatik guncellenmez
const MANUAL = Object.freeze(['playwright', 'node-machine-id']);
const NAME = /^(@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/; const SEMVER = /^\d+\.\d+\.\d+$/;
const fail = code => Object.assign(new Error(code), { code });
const parts = v => String(v).split('.').map(Number);
function bump(from, to) { if (!SEMVER.test(String(from)) || !SEMVER.test(String(to))) return 'unknown'; const a = parts(from), b = parts(to); if (b[0] !== a[0]) return b[0] > a[0] ? 'major' : 'down'; if (b[1] !== a[1]) return b[1] > a[1] ? 'minor' : 'down'; if (b[2] !== a[2]) return b[2] > a[2] ? 'patch' : 'down'; return 'same'; }

function dbStore() { const { db } = require('../core/db'); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  return { get: k => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(k); return r ? JSON.parse(r.v) : null; } catch (e) { return null; } }, put: (k, v) => db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, JSON.stringify(v)) }; }
let store = null; const S = () => store || (store = dbStore()); function useStore(s) { store = s; }
function config() { const c = S().get('updates:config') || {}; return { auto: c.auto !== false }; }   // kullanici karariyla varsayilan ACIK
function setConfig({ auto } = {}) { if (typeof auto !== 'boolean') throw fail('UPDATES_CONFIG_INVALID'); S().put('updates:config', { auto }); return config(); }

const npmCli = () => path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
const run = (cmd, args, timeout) => new Promise(res => execFile(cmd, args, { cwd: ROOT, timeout, windowsHide: true, maxBuffer: 16 << 20, env: require('../core/safety').childEnv({ prefixes: ['npm_config_', 'NPM_CONFIG_', 'GIT_'] }) }, (err, stdout, stderr) => res({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, out: String(stdout || ''), err: String(stderr || '').slice(-600) })));
const npm = (args, timeout) => { const cli = npmCli(); if (!fs.existsSync(cli)) return Promise.resolve({ code: 127, out: '', err: 'npm bulunamadi' }); return run(process.execPath, [cli, ...args], timeout); };

// Satirlari siniflandirir (saf). outdated: npm outdated --json ciktisi; published: { 'ad@surum': ISO tarih }
function plan(outdated, { now = new Date(), published = {}, declared = null } = {}) {
  const rows = []; for (const [name, o] of Object.entries(outdated || {})) { if (!NAME.test(name) || !o || (declared && !declared.includes(name))) continue;
    const current = String(o.current || ''), wanted = String(o.wanted || ''), latest = String(o.latest || ''); if (!SEMVER.test(current)) continue;
    const inRange = bump(current, wanted), toLatest = bump(current, latest); const at = published[name + '@' + wanted] || null; const ageDays = at ? Math.floor((now - Date.parse(at)) / 864e5) : null;
    let action = 'none', why = 'guncel';
    if (inRange === 'patch' || inRange === 'minor') { if (MANUAL.includes(name)) { action = 'approval'; why = 'kurulum betigi gerektiriyor'; } else if (ageDays === null) { action = 'wait'; why = 'yayin tarihi dogrulanamadi'; } else if (ageDays < LIMITS.coolDays) { action = 'wait'; why = `surum ${ageDays} gunluk; ${LIMITS.coolDays} gun beklenir`; } else { action = 'auto'; why = inRange === 'patch' ? 'yama surumu' : 'kucuk surum'; } }
    else if (toLatest === 'major') { action = 'approval'; why = 'buyuk surum: uyumluluk kirilabilir'; }
    else if (toLatest === 'minor' || toLatest === 'patch') { action = 'approval'; why = 'package.json araliginin disinda (0.x surumlerinde kucuk surum kirici olabilir)'; }
    rows.push({ name, current, wanted, latest, change: inRange === 'same' || inRange === 'down' || inRange === 'unknown' ? toLatest : inRange, target: action === 'auto' ? wanted : (inRange === 'patch' || inRange === 'minor' ? wanted : latest), majorAvailable: toLatest === 'major' ? latest : null, publishedDaysAgo: ageDays, action, why }); }
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}
// Denetim: npm kayit defterine yalniz paket adlari ve surumleri sorulur
async function check({ npmRun = npm, now = new Date() } = {}) {
  const declared = Object.keys(JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).dependencies || {});
  try { require('../core/egress-log').record('api', 'npm-registry', 'update_check', declared.join(',').length); } catch (e) {}
  const r = await npmRun(['outdated', '--json'], LIMITS.checkMs); let out = {}; try { out = JSON.parse(r.out || '{}'); } catch (e) { throw fail('UPDATES_CHECK_FAILED'); } if (out && out.error) throw fail('UPDATES_CHECK_FAILED');
  const published = {}; for (const [name, o] of Object.entries(out)) { if (!NAME.test(name) || !declared.includes(name) || !SEMVER.test(String(o.wanted || '')) || o.wanted === o.current) continue;
    const v = await npmRun(['view', name, 'time', '--json'], 60000); try { const t = JSON.parse(v.out)[o.wanted]; if (typeof t === 'string' && !Number.isNaN(Date.parse(t))) published[name + '@' + o.wanted] = t; } catch (e) {} }
  const rows = plan(out, { now, published, declared }); const res = { version: VERSION, at: now.toISOString(), packages: declared.length, rows, auto: rows.filter(x => x.action === 'auto').length, needApproval: rows.filter(x => x.action === 'approval').length, waiting: rows.filter(x => x.action === 'wait').length };
  S().put('updates:last', res); return res;
}
// Test kosucusunun ICINDEN asla calismaz: aksi halde test paketi kendini ic ice baslatir.
const inTestRunner = () => !!process.env.NODE_TEST_CONTEXT;
const testsPass = async () => { if (inTestRunner()) throw fail('UPDATES_TEST_MODE'); const r = await run(process.execPath, ['--test', '--test-timeout=120000', 'tests/**/*.test.js'], LIMITS.testMs); const m = /^ℹ fail (\d+)/m.exec(r.out); return { ok: r.code === 0 && !!m && Number(m[1]) === 0, failed: m ? Number(m[1]) : null }; };
// Tek paketi gunceller. deps yalniz testte. Basarisizlikta eski surum geri kurulur.
async function applyOne(row, { npmRun = npm, test = testsPass, fsImpl = fs, now = new Date(), backupDir = null, gate = null } = {}) {
  if (!row || !NAME.test(String(row.name)) || !SEMVER.test(String(row.current)) || !SEMVER.test(String(row.target))) throw fail('UPDATES_ROW_INVALID'); const kind = bump(row.current, row.target); if (!['patch', 'minor', 'major'].includes(kind)) throw fail('UPDATES_NOT_AN_UPGRADE');
  (gate || (() => { if (inTestRunner()) throw fail('UPDATES_TEST_MODE'); const safety = require('../core/safety'); if (safety.blocked('paket guncelleme')) throw fail('UPDATES_TEST_MODE'); let k = true; try { k = require('../core/guard').killed(); } catch (e) {} if (k) throw fail('KILL_SWITCH_ACTIVE'); }))();
  const pj = path.join(ROOT, 'package.json'), pl = path.join(ROOT, 'package-lock.json'); const dir = backupDir || path.join(process.env.MERGEN_DATA_DIR || path.join(ROOT, 'data'), 'updates', now.toISOString().replace(/[:.]/g, '-') + '-' + row.name.replace(/[^a-z0-9]/gi, '_'));
  fsImpl.mkdirSync(dir, { recursive: true }); const saved = { pj: fsImpl.readFileSync(pj), pl: fsImpl.existsSync(pl) ? fsImpl.readFileSync(pl) : null }; fsImpl.writeFileSync(path.join(dir, 'package.json'), saved.pj); if (saved.pl) fsImpl.writeFileSync(path.join(dir, 'package-lock.json'), saved.pl);
  const flags = ['--ignore-scripts', '--no-audit', '--no-fund']; const back = async why => { await npmRun(['install', row.name + '@' + row.current, ...flags], LIMITS.installMs); fsImpl.writeFileSync(pj, saved.pj); if (saved.pl) fsImpl.writeFileSync(pl, saved.pl); return { name: row.name, from: row.current, to: row.target, updated: false, rolledBack: true, reason: why }; };
  const ins = await npmRun(['install', row.name + '@' + row.target, ...flags], LIMITS.installMs); if (ins.code !== 0) return back('kurulum basarisiz');
  const t = await test(); if (!t.ok) return back('testler gecmedi' + (t.failed ? ' (' + t.failed + ' basarisiz)' : ''));
  return { name: row.name, from: row.current, to: row.target, updated: true, rolledBack: false, backup: dir, note: 'Yeni surum Mergen yeniden baslatilinca yuklenir.' };
}
// Otomatik tur: yalniz action==='auto' satirlar, tur basina en cok LIMITS.maxPerRun paket
async function autoRun({ deps = {}, log = () => {} } = {}) {
  if (!config().auto) return { skipped: 'auto_off' }; const c = await check(deps); const todo = c.rows.filter(r => r.action === 'auto').slice(0, LIMITS.maxPerRun), results = [];
  for (const r of todo) { try { const x = await applyOne(r, deps); results.push(x); log('[GUNCELLEME] ' + r.name + ' ' + r.current + ' -> ' + r.target + ': ' + (x.updated ? 'guncellendi' : 'geri alindi (' + x.reason + ')')); if (x.rolledBack) break; } catch (e) { results.push({ name: r.name, updated: false, error: String(e.code || e.message).slice(0, 60) }); break; } }
  const res = { at: new Date().toISOString(), results, needApproval: c.rows.filter(r => r.action === 'approval').map(r => ({ name: r.name, current: r.current, target: r.target, why: r.why })), waiting: c.waiting }; S().put('updates:lastRun', res); return res;
}
function last() { return { config: config(), check: S().get('updates:last'), run: S().get('updates:lastRun') }; }
const TOOLS = [
  { name: 'component_updates', risk: 'read', description: 'Bilesen (npm paketi, ornek Composio) guncelleme durumu. action "last": son denetim ve son otomatik tur; "check": simdi denetle (npm kayit defterine yalniz paket adlari sorulur). Hangi paketin otomatik guncellenecegini, hangisinin onay bekledigini ve nedenini verir.',
    parameters: { type: 'object', properties: { action: { type: 'string', enum: ['last', 'check'] } } }, run: a => (a && a.action === 'check' ? check() : last()) },
  { name: 'component_update_apply', risk: 'write', description: 'Bir bileseni belirtilen surume gunceller (buyuk surumler ve otomatik guncellenmeyen paketler icin). Kullanici onayi gerekir. Once yedek alinir, kurulumdan sonra tam test calisir; test gecmezse eski surume donulur. Yalniz son denetimde gorunen paket ve surum kabul edilir.',
    parameters: { type: 'object', required: ['name'], properties: { name: { type: 'string' } } },
    run: async a => { const c = S().get('updates:last'); const row = c && (c.rows || []).find(r => r.name === String(a.name)); if (!row || row.action === 'none') throw fail('UPDATES_UNKNOWN_PACKAGE'); return applyOne(row); } },
];
module.exports = { VERSION, LIMITS, MANUAL, bump, plan, check, applyOne, autoRun, last, config, setConfig, useStore, TOOLS };
