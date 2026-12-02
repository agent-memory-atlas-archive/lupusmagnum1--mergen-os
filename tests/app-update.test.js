// Uygulama guncellemesi (app-update/1, kullanici karari 2026-10-17 secenek A): imzali paket, dogrulama, onay, yedek + test + uygulama,
// acilista geri donus. Gecici kurulum klasoru, gecici anahtar, sahte test kosucusu; ag, gercek test kosusu veya canli dosya YOK.
const { tmp } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const U = require('../services/operator/app-update');
const Boot = require('../services/app-update-boot');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const keys = () => crypto.generateKeyPairSync('ed25519', { publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const K = keys(), OTHER = keys();
const PKG = (v, deps = { ws: '^8.0.0' }) => ({ path: 'package.json', data: Buffer.from(JSON.stringify({ name: 'mergen-os', version: v, dependencies: deps })) });
const files = (v, extra = []) => [PKG(v), { path: 'services/a.js', data: Buffer.from('yeni a ' + v) }, { path: 'services/new.js', data: Buffer.from('yeni dosya') }, ...extra];
const CUR = { version: '3.0.0', dependencies: U.depsOf({ dependencies: { ws: '^8.0.0' } }) };

test('guvenli yol: korunan yerler, mutlak yol, .. ve surucu harfi reddedilir', () => {
  for (const ok of ['app.js', 'services/a.js', 'apps/hud/index.html', 'docs/x.md', 'config/model-registry.json']) assert.equal(U.safePath(ok), true, ok);
  for (const bad of ['', '/etc/x', 'C:/x', 'a\\b', '../x', 'a/../b', './a', 'data/mergen.db', 'vault/x.md', 'logs/a.log', 'backups/x', 'node_modules/x/i.js', '.git/config', '.env', 'config/.env.local', 'config/release-pubkey.pem', 'workspace/x', 'a//b'])
    assert.equal(U.safePath(bad), false, bad);
  assert.equal(U.newer('3.0.1', '3.0.0'), true); assert.equal(U.newer('3.0.0', '3.0.0'), false); assert.equal(U.newer('2.9.9', '3.0.0'), false); assert.equal(U.newer('3.1.0', '3.0.9'), true); assert.equal(U.newer('x', '3.0.0'), false);
});

test('paket: imzalanir ve dogrulanir; yanlis anahtar, degistirilmis dosya/manifest, eski surum, bagimlilik degisikligi ve anahtarsiz kurulum reddedilir', () => {
  const buf = U.pack({ version: '3.0.1', notes: 'duzeltmeler', files: files('3.0.1', [{ path: 'data/mergen.db', data: Buffer.from('x') }]), privateKey: K.privateKey });
  const v = U.verify(buf, { publicKey: K.publicKey, current: CUR }); assert.equal(v.ok, true, v.reasonCode); assert.equal(v.version, '3.0.1'); assert.equal(v.fileCount, 3, 'korunan dosya pakete girmez'); assert.match(v.packageHash, /^[0-9a-f]{64}$/);
  assert.equal(U.verify(buf, { publicKey: OTHER.publicKey, current: CUR }).reasonCode, 'APP_UPDATE_SIGNATURE_INVALID');
  assert.equal(U.verify(buf, { publicKey: null, current: CUR }).reasonCode, 'APP_UPDATE_NO_PUBLIC_KEY', 'fail-closed');
  assert.equal(U.verify(Buffer.from('bozuk'), { publicKey: K.publicKey, current: CUR }).reasonCode, 'APP_UPDATE_UNREADABLE');
  const zlib = require('zlib'); const o = JSON.parse(zlib.gunzipSync(buf).toString());
  const re = x => zlib.gzipSync(Buffer.from(JSON.stringify(x)));
  assert.equal(U.verify(re({ ...o, blobs: { ...o.blobs, 'services/a.js': Buffer.from('kotu').toString('base64') } }), { publicKey: K.publicKey, current: CUR }).reasonCode, 'APP_UPDATE_FILE_HASH_MISMATCH');
  assert.equal(U.verify(re({ ...o, manifestJson: o.manifestJson.replace('3.0.1', '9.0.0') }), { publicKey: K.publicKey, current: CUR }).reasonCode, 'APP_UPDATE_SIGNATURE_INVALID');
  assert.equal(U.verify(re({ ...o, blobs: { ...o.blobs, 'ekstra.js': 'eA==' } }), { publicKey: K.publicKey, current: CUR }).reasonCode, 'APP_UPDATE_FORMAT_INVALID', 'manifestte olmayan dosya');
  // gecerli imzali ama tehlikeli yol iceren manifest (paketleyici atlatilmis gibi)
  const m = JSON.parse(o.manifestJson); m.files.push({ path: '.env', sha256: crypto.createHash('sha256').update('x').digest('hex'), size: 1 }); const mj = JSON.stringify(m);
  const evil = re({ ...o, manifestJson: mj, signature: crypto.sign(null, Buffer.from(mj), K.privateKey).toString('base64'), blobs: { ...o.blobs, '.env': 'eA==' } });
  assert.equal(U.verify(evil, { publicKey: K.publicKey, current: CUR }).reasonCode, 'APP_UPDATE_UNSAFE_PATH');
  assert.equal(U.verify(buf, { publicKey: K.publicKey, current: { ...CUR, version: '3.0.1' } }).reasonCode, 'APP_UPDATE_NOT_NEWER');
  const dep = U.pack({ version: '3.0.2', files: [PKG('3.0.2', { ws: '^8.0.0', yeni: '^1.0.0' }), ...files('3.0.2').slice(1)], privateKey: K.privateKey });
  assert.equal(U.verify(dep, { publicKey: K.publicKey, current: CUR }).reasonCode, 'APP_UPDATE_DEPENDENCIES_CHANGED', 'yeni bagimlilik ayri karar');
  assert.throws(() => U.pack({ version: '3.0.3', files: files('3.0.1'), privateKey: K.privateKey }), /APP_UPDATE_VERSION_MISMATCH/);
});

function install() {
  const root = path.join(tmp, 'kurulum-' + Math.random().toString(36).slice(2)); const env = { MERGEN_DATA_DIR: path.join(root, 'data') };
  fs.mkdirSync(path.join(root, 'services'), { recursive: true }); fs.mkdirSync(path.join(root, 'config'), { recursive: true });
  fs.writeFileSync(path.join(root, 'package.json'), PKG('3.0.0').data); fs.writeFileSync(path.join(root, 'services', 'a.js'), 'eski a'); fs.writeFileSync(path.join(root, 'config', 'release-pubkey.pem'), K.publicKey);
  fs.mkdirSync(path.join(root, 'workspace', 'voice-sandbox'), { recursive: true }); fs.writeFileSync(path.join(root, 'workspace', 'voice-sandbox', '.gitkeep'), ''); fs.writeFileSync(path.join(root, 'workspace', 'kisisel.txt'), 'kullanici verisi');
  fs.mkdirSync(path.join(env.MERGEN_DATA_DIR, 'updates', 'inbox'), { recursive: true });
  const put = (name, buf) => fs.writeFileSync(path.join(env.MERGEN_DATA_DIR, 'updates', 'inbox', name), buf);
  return { root, env, put, bootFile: path.join(env.MERGEN_DATA_DIR, 'updates', 'pending.json'), backupRoot: path.join(root, 'backups') };
}
const mem = () => { const m = {}; return { get: k => (k in m ? JSON.parse(m[k]) : null), put: (k, v) => { m[k] = JSON.stringify(v); } }; };

test('gelen kutusu ve istek: dogrulanir, degisen/yeni sayilir; istek yalniz onay kuyruguna birebir arguman birakir', () => {
  const I = install(); I.put('mergen-3.0.1.mergenpkg', U.pack({ version: '3.0.1', files: files('3.0.1'), privateKey: K.privateKey })); I.put('kotu.mergenpkg', Buffer.from('x')); I.put('baska.txt', 'x');
  const list = U.inbox({ root: I.root, env: I.env }); assert.deepEqual(list.map(p => [p.file, p.ok, p.reasonCode]), [['kotu.mergenpkg', false, 'APP_UPDATE_UNREADABLE'], ['mergen-3.0.1.mergenpkg', true, 'APP_UPDATE_VERIFIED']]);
  const ok = list[1]; assert.deepEqual([ok.current, ok.version, ok.changed, ok.added], ['3.0.0', '3.0.1', 2, 1]); assert.equal(ok.files, undefined, 'icerik donmez');
  assert.equal(U.inspect('../x.mergenpkg', { root: I.root, env: I.env }).reasonCode, 'APP_UPDATE_NAME_INVALID');
  const asked = []; const r = U.request('mergen-3.0.1.mergenpkg', { root: I.root, env: I.env, requestApproval: (t, a, c) => { asked.push({ t, a, c }); return { id: 42 }; } });
  assert.deepEqual([r.ok, r.approvalId, r.started], [true, 42, false]); assert.deepEqual([asked[0].t, asked[0].a.file, asked[0].a.version, asked[0].a.packageHash, asked[0].c], [U.TOOL, 'mergen-3.0.1.mergenpkg', '3.0.1', ok.packageHash, 'hud']);
  assert.equal(U.request('kotu.mergenpkg', { root: I.root, env: I.env, requestApproval: () => { throw new Error('cagrilmamali'); } }).reasonCode, 'APP_UPDATE_UNREADABLE');
});

test('uygulama: test gecmezse hicbir sey degismez; gecerse eski hal yedeklenir, yeni yazilir, acilis kaydi olusur; yeniden baslatmadan ikinci kurulum yok', async () => {
  U.useStore(mem()); const I = install(); const buf = U.pack({ version: '3.0.1', files: files('3.0.1'), privateKey: K.privateKey }); I.put('p.mergenpkg', buf);
  const a = { file: 'p.mergenpkg', version: '3.0.1', packageHash: crypto.createHash('sha256').update(buf).digest('hex') };
  const deps = ok => ({ root: I.root, env: I.env, bootFile: I.bootFile, backupRoot: I.backupRoot, backupDb: async () => ({ code: 0 }), runTests: async stage => { assert.ok(fs.existsSync(path.join(stage, 'services', 'new.js')), 'testler paketten acilan klasorde'); assert.ok(fs.existsSync(path.join(stage, 'workspace', 'voice-sandbox', '.gitkeep')), 'kum havuzu iskeleti'); assert.equal(fs.existsSync(path.join(stage, 'workspace', 'kisisel.txt')), false, 'kullanici verisi kopyalanmaz'); return { code: ok ? 0 : 1, out: 'ℹ tests 5\nℹ fail 1' }; } });
  await assert.rejects(() => U.run({ ...a, packageHash: 'f'.repeat(64) }, {}, deps(true)), /APP_UPDATE_CHANGED_SINCE_APPROVAL/);
  await assert.rejects(() => U.run(a, {}, { ...deps(true), backupDb: async () => ({ code: 1 }) }), /APP_UPDATE_DB_BACKUP_FAILED/);
  await assert.rejects(() => U.run(a, {}, deps(false)), /APP_UPDATE_TESTS_FAILED/);
  assert.equal(fs.readFileSync(path.join(I.root, 'services', 'a.js'), 'utf8'), 'eski a'); assert.equal(fs.existsSync(path.join(I.root, 'services', 'new.js')), false); assert.equal(Boot.read(I.bootFile), null);
  assert.deepEqual(fs.readdirSync(path.join(I.env.MERGEN_DATA_DIR, 'updates', 'staging')), [], 'gecici klasor temizlendi');
  const r = await U.run(a, {}, deps(true)); assert.deepEqual([r.state, r.from, r.to, r.replaced, r.added, r.restartRequired], ['applied', '3.0.0', '3.0.1', 2, 1, true]);
  assert.equal(fs.readFileSync(path.join(I.root, 'services', 'a.js'), 'utf8'), 'yeni a 3.0.1'); assert.equal(U.currentInfo(I.root).version, '3.0.1');
  const p = Boot.read(I.bootFile); assert.equal(p.state, 'applied'); assert.deepEqual(p.added, ['services/new.js']); assert.equal(fs.readFileSync(path.join(p.backupDir, 'files', 'services', 'a.js'), 'utf8'), 'eski a');
  await assert.rejects(() => U.run(a, {}, deps(true)), /APP_UPDATE_RESTART_PENDING/);
  const G = require('../services/core/guard'); const k = G.killed; G.killed = () => true; try { await assert.rejects(() => U.run(a, {}, deps(true)), /KILL_SWITCH_ACTIVE/); } finally { G.killed = k; }
  U.useStore(null);
});

test('acilis korumasi: ilk acilis isaretlenir; saglikli acilis kapatir; ikinci acilista hala saglıksizsa eski dosyalar geri konur, yeni dosya silinmez tasinir', () => {
  const I = install(); const backupDir = path.join(I.backupRoot, 'app-update', 't'); fs.mkdirSync(path.join(backupDir, 'files', 'services'), { recursive: true });
  fs.writeFileSync(path.join(backupDir, 'files', 'services', 'a.js'), 'eski a'); fs.writeFileSync(path.join(I.root, 'services', 'a.js'), 'yeni a'); fs.writeFileSync(path.join(I.root, 'services', 'new.js'), 'yeni');
  const rec = () => Boot.record({ from: '3.0.0', to: '3.0.1', backupDir, replaced: ['services/a.js'], added: ['services/new.js'] }, I.bootFile);
  rec(); assert.equal(Boot.bootCheck({ file: I.bootFile, root: I.root }).action, 'first_boot'); assert.equal(Boot.markHealthy(I.bootFile), true); assert.equal(Boot.read(I.bootFile).state, 'done');
  assert.equal(Boot.bootCheck({ file: I.bootFile, root: I.root }).action, 'none');
  rec(); Boot.bootCheck({ file: I.bootFile, root: I.root }); let code = null; const r = Boot.bootCheck({ file: I.bootFile, root: I.root, exit: c => { code = c; } });
  assert.deepEqual([r.action, code, r.result.restored, r.result.moved], ['rolled_back', 75, 1, 1]); assert.equal(fs.readFileSync(path.join(I.root, 'services', 'a.js'), 'utf8'), 'eski a');
  assert.equal(fs.existsSync(path.join(I.root, 'services', 'new.js')), false); assert.equal(fs.readFileSync(path.join(backupDir, 'added', 'services', 'new.js'), 'utf8'), 'yeni', 'silinmedi, tasindi');
  assert.equal(Boot.read(I.bootFile).state, 'rolled_back'); assert.equal(Boot.restore({ root: I.root, backupDir, replaced: ['../disari.js'], added: [] }).errors, 1, 'yedekten disari yazilmaz');
});

test('baglanti: arac internalOnly ve birebir onay; is seridinde arka planda; yerel rotalar; acilis korumasi app.js basinda; Mergen guncelleyiciyi degistiremez; betikler', () => {
  const { byName } = require('../services/core/tools'); assert.equal(byName.app_update_apply.risk, 'write'); assert.equal(byName.app_update_apply.internalOnly, true);
  assert.equal(require('../services/core/standing-approvals').classify('app_update_apply').reason, 'EXACT_APPROVAL_ONLY');
  assert.match(src('services/core/jobs.js'), /app_update_apply: \{ kind: 'update', detach: true \}/);
  const routes = []; require('../services/hud/routes-operator')({ hud: { file() {} }, add(m, p, h, o = {}) { routes.push({ m, p, local: !!o.local }); return this; } });
  for (const [m, p] of [['GET', '/api/app-update'], ['POST', '/api/app-update/request']]) assert.ok(routes.some(r => r.m === m && r.p === p && r.local), p);
  const app = src('app.js'); assert.ok(app.indexOf("require('./services/app-update-boot').bootCheck()") > 0 && app.indexOf("require('./services/app-update-boot').bootCheck()") < app.indexOf("const fs = require('fs');"), 'baska moduller yuklenmeden');
  assert.match(app, /require\('\.\/services\/app-update-boot'\)\.markHealthy\(\)/);
  const sd = src('services/self-dev.js'); for (const f of ['app-update-boot', 'operator\\/app-update', 'release-pubkey']) assert.ok(sd.includes(f), f);
  const boot = src('services/app-update-boot.js').replace(/^\s*\/\/.*$/gm, ''); for (const bad of ['unlinkSync', 'rmSync', 'child_process', 'fetch(', "require('./core"]) assert.ok(!boot.includes(bad), bad);
  const pk = src('scripts/release-pack.js'); assert.match(pk, /git\(\['status', '--porcelain'\]\)/); assert.match(pk, /U\.safePath\(e\.path\)/); assert.doesNotMatch(pk, /https?:\/\/|fetch\(/, 'hicbir yere yuklemez');
  const kg = src('scripts/release-keygen.js'); assert.match(kg, /out\.startsWith\(ROOT \+ path\.sep\)/); assert.match(kg, /flag: 'wx'/);
  const page = src('apps/hud/setup.html'); assert.match(page, /fetch\('\/api\/app-update\/request',\{method:'POST'/); assert.doesNotMatch(page, /\/api\/approvals\/[^']*\/approve/);
});
