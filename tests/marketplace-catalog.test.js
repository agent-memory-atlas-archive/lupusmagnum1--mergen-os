// Resmi magaza katalogu (catalog/1, Marketplace M1): ed25519 imza, guvenilen anahtar, paket SHA-256, kaynak adresi, indirme kapilari,
// kurulumun magaza onay yoluna baglanmasi, geri cagirma, anahtar uretme/imzalama/dogrulama betikleri. Ag yok (sahte fetch), gecici klasorler.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const C = require('../services/skills/catalog');
const L = require('../services/skills/live');
const ROOT = path.join(__dirname, '..');
const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const code = async fn => { try { await fn(); return 'OK'; } catch (e) { return e.code || e.message; } };
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
function mem() { const m = {}; return { get: k => (k in m ? JSON.parse(JSON.stringify(m[k])) : null), put: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, audit: () => {} }; }
function liveMem() { let v = {}; return { get: () => JSON.parse(JSON.stringify(v)), put: x => { v = JSON.parse(JSON.stringify(x)); }, audit: () => {}, messages: () => [], pendingApproval: () => null }; }
const pair = () => { const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519'); return { privateKey, key: { role: 'primary', publicKey: publicKey.export({ type: 'spki', format: 'der' }).toString('base64') } }; };
const MD = '---\nname: weekly-news-brief\ndescription: Summarises the top Turkish headlines\n---\n\nUse news_headlines to get the Turkish headlines, then write three short bullets for the user.\n';
const catalogOf = (md = MD, extra = {}) => ({ format: C.FORMAT, name: 'test', packages: [{ id: 'weekly-news-brief', type: 'recipe', version: '1.0.0', title: 'Brief', description: 'x', path: 'packages/weekly-news-brief/SKILL.md', sha256: sha(md), tools: ['news_headlines'], dailyLimit: 5 }], revoked: [], ...extra });
const BASE = 'https://raw.githubusercontent.com/owner/repo/main/marketplace';
function fakeFetch(files) { const calls = []; return { calls, fetch: async (url, opts) => { calls.push({ url, redirect: opts && opts.redirect }); const k = url.slice(BASE.length + 1); return k in files ? { ok: true, status: 200, text: async () => files[k] } : { ok: false, status: 404, text: async () => '' }; } }; }
const open = { killed: () => false, testMode: false, offline: false };

test('imza: kanonik JSON; dogru anahtar gecer; degisen katalog, yabanci anahtar, bozuk imza, anahtarsizlik reddedilir', () => {
  const a = pair(), b = pair(); const cat = catalogOf(); const sig = C.signCatalog(cat, a.privateKey);
  assert.deepEqual([sig.format, sig.alg, sig.keyId.length], [C.SIG_FORMAT, 'ed25519', 16]); assert.equal(C.canonical({ b: 1, a: [2, { d: 3, c: 4 }] }), '{"a":[2,{"c":4,"d":3}],"b":1}');
  assert.equal(C.verifyCatalog(JSON.parse(JSON.stringify(cat)), sig, [b.key, a.key]).keyId, sig.keyId, 'anahtar sirasi ve JSON dizilisi onemsiz');
  assert.equal(C.verifyCatalog(cat, C.signCatalog(cat, b.privateKey), [a.key, { ...b.key, role: 'backup' }]).role, 'backup', 'yedek anahtar da gecer');
  const tampered = catalogOf(); tampered.packages[0].tools = ['news_headlines', 'file_write'];
  assert.throws(() => C.verifyCatalog(tampered, sig, [a.key]), /MK_SIG_INVALID/); assert.throws(() => C.verifyCatalog(cat, sig, [b.key]), /MK_KEY_UNKNOWN/);
  assert.throws(() => C.verifyCatalog(cat, { ...sig, signature: Buffer.alloc(64).toString('base64') }, [a.key]), /MK_SIG_INVALID/); assert.throws(() => C.verifyCatalog(cat, sig, []), /MK_NO_KEYS/);
  assert.throws(() => C.verifyCatalog(cat, { ...sig, alg: 'rsa' }, [a.key]), /MK_SIG_FORMAT/);
  for (const bad of [{ path: '../x/SKILL.md' }, { path: 'packages/a/../../SKILL.md' }, { type: 'code' }, { id: 'X' }, { version: '1.0' }, { sha256: 'zz' }, { tools: [] }, { tools: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'] }])
    assert.throws(() => C.validateCatalog({ ...cat, packages: [{ ...cat.packages[0], ...bad }] }), /MK_FORMAT/, JSON.stringify(bad));
  assert.throws(() => C.validateCatalog({ ...cat, packages: [cat.packages[0], cat.packages[0]] }), /MK_FORMAT/, 'ayni kimlik iki kez');
  assert.deepEqual(C.trustedKeys(), [], 'depoda guvenilen anahtar yok: kurulum kapali (fail-closed)');
});

test('kaynak ve indirme: yalniz raw.githubusercontent; kill switch, test modu, cevrimdisi, anahtarsizlik; yonlendirme kapali', async () => {
  C.useStore(mem()); const a = pair();
  for (const u of ['http://raw.githubusercontent.com/o/r/main', 'https://evil.com/o/r/main', 'https://raw.githubusercontent.com/o/r/../x', 'https://raw.githubusercontent.com/o', 'file:///c:/x']) assert.throws(() => C.setSource(u), /MK_SOURCE_INVALID/, u);
  assert.equal(await code(() => C.refresh({ ...open, keys: [a.key] })), 'MK_SOURCE_REQUIRED'); assert.equal(C.setSource(BASE + '/').url, BASE);
  assert.equal(await code(() => C.refresh({ ...open, keys: [] })), 'MK_NO_KEYS'); assert.equal(await code(() => C.refresh({ ...open, killed: () => true, keys: [a.key] })), 'KILL_SWITCH_ACTIVE');
  assert.equal(await code(() => C.refresh({ ...open, testMode: true, keys: [a.key] })), 'MK_TEST_MODE'); assert.equal(await code(() => C.refresh({ ...open, offline: true, keys: [a.key] })), 'MK_OFFLINE');
  const cat = catalogOf(); const big = fakeFetch({ 'mergen-marketplace.json': 'x'.repeat(C.LIMITS.catalogBytes + 1), 'mergen-marketplace.sig': '{}' });
  assert.equal(await code(() => C.refresh({ ...open, keys: [a.key], fetch: big.fetch })), 'MK_TOO_LARGE'); assert.equal(big.calls[0].redirect, 'error');
  const bad = fakeFetch({ 'mergen-marketplace.json': JSON.stringify(cat), 'mergen-marketplace.sig': JSON.stringify(C.signCatalog(cat, pair().privateKey)) });
  assert.equal(await code(() => C.refresh({ ...open, keys: [a.key], fetch: bad.fetch })), 'MK_KEY_UNKNOWN'); assert.equal(C.packages({ keys: [a.key] }).ok, false, 'dogrulanmayan katalog onbellege girmez');
});

test('kurulum: imza + SHA-256 + ad denetimi, sonra magaza onay yolu; onbellek kurcalanirsa kurulmaz; geri cagirma skill i kapatir', async () => {
  C.useStore(mem()); L.useStore(liveMem()); try {
    const a = pair(); C.setSource(BASE); const cat = catalogOf(); const files = { 'mergen-marketplace.json': JSON.stringify(cat), 'mergen-marketplace.sig': JSON.stringify(C.signCatalog(cat, a.privateKey)), 'packages/weekly-news-brief/SKILL.md': MD };
    const ff = fakeFetch(files); const asked = []; const deps = { ...open, keys: [a.key], fetch: ff.fetch, agent: { requestApproval: (n, x) => { asked.push({ n, x }); return { id: 3 }; } } };
    const r = await C.refresh(deps); assert.deepEqual([r.ok, r.packages, r.revokedApplied], [true, 1, []]);
    const list = C.packages(deps); assert.equal(list.ok, true); assert.deepEqual(list.items[0].tools.map(t => [t.tool, t.mode]), [['news_headlines', 'free']]); assert.equal(list.items[0].installed, null);
    assert.equal(await code(() => C.install('yok-boyle', {}, deps)), 'MK_PACKAGE_UNKNOWN');
    const changed = fakeFetch({ ...files, 'packages/weekly-news-brief/SKILL.md': MD.replace('three', 'five') });
    assert.equal(await code(() => C.install('weekly-news-brief', {}, { ...deps, fetch: changed.fetch })), 'MK_HASH_MISMATCH'); assert.equal(asked.length, 0);
    const out = await C.install('weekly-news-brief', {}, deps); assert.deepEqual([out.state, out.catalog.verified, asked.length, asked[0].n], ['awaiting_approval', true, 1, 'skill_approve']);
    assert.equal(L.get('weekly-news-brief').status, 'proposed', 'katalog kurulumu canliya ALMAZ'); assert.equal(C.packages(deps).items[0].installed.version, '1.0.0');
    // Onbellek kurcalanirsa (imza tutmaz) kurulum ve liste durur
    const st = mem(); C.useStore(st); C.setSource(BASE); await C.refresh(deps); const cc = st.get('marketplaceCatalog'); cc.catalog.packages[0].tools = ['file_write']; st.put('marketplaceCatalog', cc);
    assert.equal(await code(() => C.install('weekly-news-brief', {}, deps)), 'MK_SIG_INVALID'); assert.equal(C.packages(deps).ok, false);
    // Geri cagirma: kurulu skill kapatilir (silinmez); geri cagrilan paket kurulmaz
    C.useStore(mem()); C.setSource(BASE); await C.refresh(deps); await C.install('weekly-news-brief', {}, deps);
    const rev = catalogOf(MD, { revoked: [{ id: 'weekly-news-brief', version: '*', reason: 'test' }] }); const rf = fakeFetch({ ...files, 'mergen-marketplace.json': JSON.stringify(rev), 'mergen-marketplace.sig': JSON.stringify(C.signCatalog(rev, a.privateKey)) });
    const rr = await C.refresh({ ...deps, fetch: rf.fetch }); assert.deepEqual(rr.revokedApplied, ['weekly-news-brief']); assert.equal(L.get('weekly-news-brief').status, 'disabled');
    assert.equal(await code(() => C.install('weekly-news-brief', {}, { ...deps, fetch: rf.fetch })), 'MK_PACKAGE_REVOKED'); assert.equal(C.packages(deps).items[0].revoked, true);
  } finally { L.useStore(null); }
});

test('betikler: anahtar depo disina, parolayla sifreli; imzala -> dogrula; degisen paket dogrulamada yakalanir', () => {
  const KG = require('../scripts/catalog-keygen'), SG = require('../scripts/catalog-sign'), VF = require('../scripts/catalog-verify');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-mk-')); const keyFile = path.join(tmp, 'k', 'primary.pem');
  assert.throws(() => KG.generate({ out: path.join(ROOT, 'x.pem'), passphrase: 'a-long-passphrase' }), /depo icine yazilmaz/); assert.throws(() => KG.generate({ out: keyFile, passphrase: 'short' }), /en az 12/);
  const k = KG.generate({ out: keyFile, passphrase: 'a-long-passphrase-1' }); const pem = fs.readFileSync(keyFile, 'utf8');
  assert.match(pem, /BEGIN ENCRYPTED PRIVATE KEY/); assert.ok(!JSON.stringify(k).includes('PRIVATE'), 'cikti gizli anahtar icermez'); assert.throws(() => KG.generate({ out: keyFile, passphrase: 'a-long-passphrase-1' }), /zaten var/);
  assert.throws(() => crypto.createPrivateKey({ key: pem, format: 'pem', passphrase: 'wrong-passphrase!' })); const priv = crypto.createPrivateKey({ key: pem, format: 'pem', passphrase: 'a-long-passphrase-1' });
  const dir = path.join(tmp, 'mk'); fs.mkdirSync(path.join(dir, 'packages', 'weekly-news-brief'), { recursive: true }); fs.writeFileSync(path.join(dir, 'packages', 'weekly-news-brief', 'SKILL.md'), MD);
  fs.writeFileSync(path.join(dir, C.CATALOG_FILE), JSON.stringify({ ...catalogOf(), packages: [{ ...catalogOf().packages[0], sha256: '0'.repeat(64) }] }));
  const keys = [{ role: 'primary', publicKey: k.publicKey }]; const s = SG.signDir(dir, priv, { keys }); assert.deepEqual([s.packages, s.keyId, s.verified.role], [1, k.keyId, 'primary']);
  assert.deepEqual(VF.verifyDir(dir, { keys }).problems, []); fs.appendFileSync(path.join(dir, 'packages', 'weekly-news-brief', 'SKILL.md'), 'extra\n');
  const v = VF.verifyDir(dir, { keys }); assert.equal(v.ok, false); assert.match(v.problems[0], /SHA-256/);
  assert.equal(require('../services/skills/catalog').keyIdOf(Buffer.from(k.publicKey, 'base64')), k.keyId);
});

test('depo dosyalari: ornek katalog gecerli bicimde; is akisi yalniz dogrular; uclar yerel; gizli anahtar yok', () => {
  const cat = JSON.parse(src('marketplace/mergen-marketplace.json')); assert.doesNotThrow(() => C.validateCatalog(cat)); assert.equal(cat.packages[0].id, require('../services/skills/store').parseSkillMd(src(cat.packages[0].path.replace(/^/, 'marketplace/'))).name);
  const wf = src('.github/workflows/marketplace-verify.yml'); assert.match(wf, /catalog-verify\.js/); assert.ok(!/catalog-sign|secrets\./.test(wf), 'is akisi imzalamaz, gizli deger kullanmaz'); assert.match(wf, /contents: read/);
  assert.deepEqual(JSON.parse(src('config/marketplace-keys.json')).keys, []); assert.match(src('.gitignore'), /\*\.pem/);
  const r = src('services/hud/routes-skills.js'); for (const u of ['/api/store/catalog', '/api/store/catalog/source', '/api/store/catalog/refresh', '/api/store/catalog/install']) assert.match(r, new RegExp("'" + u.replace(/\//g, '\\/') + "'[^\\n]*\\{ local: true \\}"), u);
  const mod = src('services/skills/catalog.js'); assert.ok(!/createPrivateKey|generateKeyPair|child_process/.test(mod), 'Mergen tarafi gizli anahtar islemez');
});

test('resmi katalog paketleri: gecerli bicim, kimlik = SKILL.md adi, kalkan temiz, araclar kayitli ve tarif kuralina uygun', () => {
  const S = require('../services/skills/store'); const cat = JSON.parse(src('marketplace/mergen-marketplace.json')); C.validateCatalog(cat);
  const dirs = fs.readdirSync(path.join(ROOT, 'marketplace', 'packages')).sort(); assert.deepEqual(cat.packages.map(p => p.id).sort(), dirs, 'her klasorun kaydi var');
  assert.ok(cat.packages.length >= 10, 'hazir paket seti');
  for (const p of cat.packages) {
    const pv = S.preview(src('marketplace/' + p.path));
    assert.deepEqual([pv.name, pv.canImport, pv.injection.verdict, pv.secret], [p.id, true, 'clean', false], p.id);
    L.validate({ name: p.id, title: p.title, purpose: p.description, instructions: 'Package check instructions.', tools: p.tools });
    if (pv.declaredTools.length) assert.deepEqual(pv.declaredTools, p.tools, p.id + ': katalog ve SKILL.md araclari ayni');
  }
});

test('hazir workflow onerileri: katalogdaki zaman SKILL.md ile ayni ve zamanlayicinin anladigi bicimde', () => {
  const S = require('../services/skills/store'); const W = require('../services/skills/workflows'); const cat = JSON.parse(src('marketplace/mergen-marketplace.json'));
  const withSched = cat.packages.filter(p => p.schedule); assert.ok(withSched.length >= 10, 'hazir workflow seti');
  for (const p of cat.packages) { const pv = S.preview(src('marketplace/' + p.path)); assert.equal(pv.schedule || null, p.schedule || null, p.id); if (p.schedule) W.parse(p.schedule); }
});
