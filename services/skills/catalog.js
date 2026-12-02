// Mergen OS - Resmi magaza katalogu (catalog/1, Marketplace M1; kullanici karari 2026-10-24: katalog GitHub'da, imza anahtari
// "A": kullanicinin bilgisayarinda parolayla sifreli dosya + parola yoneticisinde yedek, imza yerelde; GitHub yalniz dogrular).
//   - Katalog = git deposundaki `mergen-marketplace.json` + `mergen-marketplace.sig` (ed25519, Node yerlesik crypto; yeni bagimlilik yok).
//   - Guvenilen acik anahtarlar `config/marketplace-keys.json` icindedir (birincil + yedek). Anahtar yoksa HICBIR sey kurulmaz (fail-closed).
//   - Indirme yalniz kullanici HUD'dan istediginde, yalniz https://raw.githubusercontent.com altindan, boyut ve sure sinirli; egress sayacina yazilir.
//   - Kurulum: imza + paket SHA-256 dogrulanir, sonra paket (SKILL.md) magazanin ice aktarma yolundan gecer (injection kalkani, gizli deger,
//     kum havuzu, insan onayi). Katalog arac listesi onerir; onay karti araclari gosterir. Bu modul hicbir skill'i canliya almaz.
//   - Geri cagirma: katalogdaki `revoked` listesi her yenilemede uygulanir; eslesen kurulu skill kapatilir (silinmez) ve soylenir.
// Gizli anahtar bu modulde YOKTUR: imzalama `scripts/catalog-sign.js` ile kullanicinin bilgisayarinda yapilir.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const VERSION = 'catalog/1';
const FORMAT = 'mergen-marketplace/1', SIG_FORMAT = 'mergen-catalog-sig/1';
const CATALOG_FILE = 'mergen-marketplace.json', SIG_FILE = 'mergen-marketplace.sig';
const KEYS_FILE = path.resolve(__dirname, '..', '..', 'config', 'marketplace-keys.json');
const SOURCE_KEY = 'marketplaceSource', CACHE_KEY = 'marketplaceCatalog', INSTALLS_KEY = 'marketplaceInstalls';
const LIMITS = Object.freeze({ catalogBytes: 512 * 1024, packageBytes: 20000, packages: 500, timeoutMs: 15000 });
const SOURCE_RX = /^https:\/\/raw\.githubusercontent\.com\/[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_./-]{1,200}$/;
const ID_RX = /^[a-z][a-z0-9-]{2,39}$/, VER_RX = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/, PATH_RX = /^packages\/[a-z0-9][a-z0-9-]{1,39}\/SKILL\.md$/;
const REASONS = Object.freeze({
  MK_NO_KEYS: 'No trusted catalog key is set up yet (config/marketplace-keys.json). Nothing can be installed.',
  MK_SOURCE_INVALID: 'The catalog address must be a https://raw.githubusercontent.com/<owner>/<repo>/<branch>/<folder> address.',
  MK_SOURCE_REQUIRED: 'Set the catalog address first.',
  MK_FETCH_FAILED: 'The catalog could not be downloaded.',
  MK_TOO_LARGE: 'The downloaded file is too large.',
  MK_FORMAT: 'The catalog format is not valid.',
  MK_SIG_FORMAT: 'The signature file is not valid.',
  MK_KEY_UNKNOWN: 'The catalog is signed with a key Mergen does not trust.',
  MK_SIG_INVALID: 'The catalog signature does not match. Nothing was installed.',
  MK_NO_CATALOG: 'Refresh the catalog first.',
  MK_PACKAGE_UNKNOWN: 'No such package in the catalog.',
  MK_PACKAGE_REVOKED: 'This package was revoked by the publisher.',
  MK_PACKAGE_TYPE: 'Only recipe packages (SKILL.md) can be installed in this version.',
  MK_HASH_MISMATCH: 'The package file does not match the signed catalog. Nothing was installed.',
  MK_NAME_MISMATCH: 'The package name does not match the catalog entry.',
  MK_OFFLINE: 'Local-only or offline mode is on; the catalog was not downloaded.',
  MK_TEST_MODE: 'Test mode: the catalog is not downloaded.',
  KILL_SWITCH_ACTIVE: 'Paused: kill switch is on.',
});
const fail = (code, extra = {}) => Object.assign(new Error(code + ': ' + (REASONS[code] || code)), { code, ...extra });
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

// ---- Saf yardimcilar (scriptler de kullanir)
function canonical(v) { if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']'; if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}'; return JSON.stringify(v); }
const keyIdOf = spkiDer => sha(spkiDer).slice(0, 16);
const publicKeyFrom = b64 => crypto.createPublicKey({ key: Buffer.from(String(b64), 'base64'), format: 'der', type: 'spki' });
function validateCatalog(c) {
  if (!c || typeof c !== 'object' || c.format !== FORMAT || !Array.isArray(c.packages) || c.packages.length > LIMITS.packages) throw fail('MK_FORMAT');
  const seen = new Set();
  for (const p of c.packages) {
    if (!p || !ID_RX.test(p.id) || !VER_RX.test(String(p.version || '')) || p.type !== 'recipe' || !PATH_RX.test(String(p.path || '')) || !/^[0-9a-f]{64}$/.test(String(p.sha256 || ''))) throw fail('MK_FORMAT', { package: p && p.id });
    if (!Array.isArray(p.tools) || !p.tools.length || p.tools.length > 8 || p.tools.some(t => !/^[a-z][a-z0-9_]{1,60}$/.test(t))) throw fail('MK_FORMAT', { package: p.id });
    if (seen.has(p.id)) throw fail('MK_FORMAT', { package: p.id }); seen.add(p.id);
  }
  if (c.revoked !== undefined && (!Array.isArray(c.revoked) || c.revoked.some(r => !r || !ID_RX.test(r.id) || !(r.version === '*' || VER_RX.test(String(r.version)))))) throw fail('MK_FORMAT');
  return c;
}
// Imza: kanonik JSON'un ed25519 imzasi. privateKey: crypto KeyObject (yalniz scriptler verir).
function signCatalog(catalog, privateKey) {
  validateCatalog(catalog); const pub = crypto.createPublicKey(privateKey).export({ type: 'spki', format: 'der' });
  const body = Buffer.from(canonical(catalog), 'utf8');
  return { format: SIG_FORMAT, alg: 'ed25519', keyId: keyIdOf(pub), catalogSha256: sha(body), signature: crypto.sign(null, body, privateKey).toString('base64') };
}
function verifyCatalog(catalog, sig, keys) {
  const list = Array.isArray(keys) ? keys.filter(k => k && k.publicKey) : []; if (!list.length) throw fail('MK_NO_KEYS');
  validateCatalog(catalog);
  if (!sig || sig.format !== SIG_FORMAT || sig.alg !== 'ed25519' || typeof sig.signature !== 'string' || typeof sig.keyId !== 'string') throw fail('MK_SIG_FORMAT');
  const key = list.find(k => keyIdOf(Buffer.from(k.publicKey, 'base64')) === sig.keyId); if (!key) throw fail('MK_KEY_UNKNOWN', { keyId: sig.keyId });
  const body = Buffer.from(canonical(catalog), 'utf8'); let ok = false;
  try { ok = sha(body) === sig.catalogSha256 && crypto.verify(null, body, publicKeyFrom(key.publicKey), Buffer.from(sig.signature, 'base64')); } catch (e) { ok = false; }
  if (!ok) throw fail('MK_SIG_INVALID'); return { keyId: sig.keyId, role: key.role || 'primary' };
}
function trustedKeys(file = KEYS_FILE) { try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); return Array.isArray(j.keys) ? j.keys.filter(k => k && typeof k.publicKey === 'string' && k.publicKey.length > 40) : []; } catch (e) { return []; } }
const isRevoked = (c, id, version) => (c.revoked || []).some(r => r.id === id && (r.version === '*' || r.version === version));

// ---- Depo (ops_state)
function dbStore() {
  const { db } = require('../core/db'); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  return { get: k => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(k); return r ? JSON.parse(r.v) : null; } catch (e) { return null; } },
    put: (k, v) => db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, JSON.stringify(v)),
    audit: (a, d) => { try { db.prepare('INSERT INTO audit(actor,action,detail,ok) VALUES (?,?,?,1)').run('user', a, String(d).slice(0, 300)); } catch (e) {} } };
}
let store = null; const S = () => store || (store = dbStore()); function useStore(s) { store = s; }

function setSource(url) {
  const u = String(url || '').trim().replace(/\/+$/, ''); if (!SOURCE_RX.test(u) || u.includes('..')) throw fail('MK_SOURCE_INVALID');
  S().put(SOURCE_KEY, { url: u, setAt: new Date().toISOString() }); S().audit('marketplace:source', u.replace(/^https:\/\/raw\.githubusercontent\.com\//, '')); return { url: u };
}
const source = () => { const s = S().get(SOURCE_KEY); return s && s.url ? s.url : null; };

// ---- Ag (yalniz kullanici istegiyle). deps: { fetch, killed, testMode, offline }
function gates(deps) {
  const killed = deps.killed || (() => { try { return require('../core/guard').killed(); } catch (e) { return true; } }); if (killed()) throw fail('KILL_SWITCH_ACTIVE');
  if (deps.testMode !== undefined ? deps.testMode : require('../core/safety').TEST_MODE) throw fail('MK_TEST_MODE');
  const offline = deps.offline !== undefined ? deps.offline : (() => { try { return require('../core/guard').localOnly() || !!(global.__mergenOps && global.__mergenOps.offline); } catch (e) { return true; } })();
  if (offline) throw fail('MK_OFFLINE');
}
async function download(url, max, deps) {
  const f = deps.fetch || globalThis.fetch; const ac = new AbortController(); const t = setTimeout(() => ac.abort(), LIMITS.timeoutMs); if (t.unref) t.unref();
  let r; try { r = await f(url, { redirect: 'error', signal: ac.signal, headers: { accept: 'application/json, text/plain' } }); } catch (e) { clearTimeout(t); throw fail('MK_FETCH_FAILED'); }
  try { if (!r || !r.ok) throw fail('MK_FETCH_FAILED', { status: r && r.status }); const text = await r.text(); if (Buffer.byteLength(text, 'utf8') > max) throw fail('MK_TOO_LARGE');
    try { require('../core/egress-log').record('web', 'github', 'page_fetch', url.length); } catch (e) {} return text; } finally { clearTimeout(t); }
}
const parse = (t, code) => { try { return JSON.parse(t); } catch (e) { throw fail(code); } };

// Yenile: katalog + imza indirilir, dogrulanir, onbellege alinir; geri cagirmalar uygulanir.
async function refresh(deps = {}) {
  gates(deps); const keys = deps.keys || trustedKeys(); if (!keys.length) throw fail('MK_NO_KEYS');
  const base = source(); if (!base) throw fail('MK_SOURCE_REQUIRED');
  const catText = await download(base + '/' + CATALOG_FILE, LIMITS.catalogBytes, deps), sigText = await download(base + '/' + SIG_FILE, 8192, deps);
  const catalog = parse(catText, 'MK_FORMAT'), sig = parse(sigText, 'MK_SIG_FORMAT'); const v = verifyCatalog(catalog, sig, keys);
  S().put(CACHE_KEY, { catalog, sig, verifiedAt: new Date().toISOString(), keyId: v.keyId, source: base }); const revoked = applyRevocations(catalog, deps);
  S().audit('marketplace:refresh', `packages=${catalog.packages.length} key=${v.keyId} revoked=${revoked.length}`);
  return { ok: true, keyId: v.keyId, keyRole: v.role, packages: catalog.packages.length, revokedApplied: revoked };
}
// Onbellekteki katalog her kullanimda YENIDEN dogrulanir (onbellek kurcalanmissa kurulum olmaz).
function cached(deps = {}) { const c = S().get(CACHE_KEY); if (!c || !c.catalog) throw fail('MK_NO_CATALOG'); verifyCatalog(c.catalog, c.sig, deps.keys || trustedKeys()); return c; }
function applyRevocations(catalog, deps = {}) {
  const inst = S().get(INSTALLS_KEY) || {}; const out = []; const L = deps.live || require('./live');
  for (const [name, i] of Object.entries(inst)) { if (i.revoked || !isRevoked(catalog, i.id, i.version)) continue;
    try { L.disable(name); } catch (e) {} inst[name] = { ...i, revoked: true, revokedAt: new Date().toISOString() }; out.push(name); }
  if (out.length) { S().put(INSTALLS_KEY, inst); S().audit('marketplace:revoked', out.join(',')); } return out;
}

// Liste: her paket icin izin ozeti ("neye dokunur"): arac siniflari live.toolClasses ile.
function packages(deps = {}) {
  let c; try { c = cached(deps); } catch (e) { return { ok: false, code: e.code, message: REASONS[e.code] || e.message, source: source(), keys: (deps.keys || trustedKeys()).length }; }
  const inst = S().get(INSTALLS_KEY) || {}; const L = deps.live || require('./live'); const byName = deps.byName || require('../core/tools').byName;
  const items = c.catalog.packages.map(p => { let tools; try { tools = L.toolClasses(p.tools.filter(t => byName[t]), { byName }); } catch (e) { tools = []; }
    const missing = p.tools.filter(t => !byName[t]); const installed = Object.entries(inst).find(([, i]) => i.id === p.id);
    return { id: p.id, version: p.version, title: String(p.title || p.id).slice(0, 80), description: String(p.description || '').slice(0, 300), publisher: String(p.publisher || '').slice(0, 60), tools, missingTools: missing,
      revoked: isRevoked(c.catalog, p.id, p.version), installed: installed ? { version: installed[1].version, revoked: !!installed[1].revoked } : null }; });
  return { ok: true, source: c.source, verifiedAt: c.verifiedAt, keyId: c.keyId, items };
}
// Kurulum: paket indir, SHA-256 + ad denetimi, magaza ice aktarma yolu (kalkan, gizli deger, kum havuzu, onay).
async function install(id, { acknowledge = false } = {}, deps = {}) {
  gates(deps); const c = cached(deps); const p = c.catalog.packages.find(x => x.id === String(id || '')); if (!p) throw fail('MK_PACKAGE_UNKNOWN');
  if (isRevoked(c.catalog, p.id, p.version)) throw fail('MK_PACKAGE_REVOKED'); if (p.type !== 'recipe') throw fail('MK_PACKAGE_TYPE');
  const text = await download(c.source + '/' + p.path, LIMITS.packageBytes, deps); if (sha(Buffer.from(text, 'utf8')) !== p.sha256) throw fail('MK_HASH_MISMATCH');
  const ST = deps.store || require('./store'); if (ST.parseSkillMd(text).name !== p.id) throw fail('MK_NAME_MISMATCH');
  const out = await ST.importSkillMd({ text, tools: p.tools, dailyLimit: Number.isInteger(p.dailyLimit) ? p.dailyLimit : undefined, acknowledge: acknowledge === true }, deps);
  if (out && (out.state === 'awaiting_approval' || out.state === 'live')) { const inst = S().get(INSTALLS_KEY) || {}; inst[out.name] = { id: p.id, version: p.version, sha256: p.sha256, keyId: c.keyId, at: new Date().toISOString() }; S().put(INSTALLS_KEY, inst); }
  S().audit('marketplace:install', `${p.id}@${p.version} state=${out && out.state} key=${c.keyId}`);
  return { ...out, catalog: { id: p.id, version: p.version, keyId: c.keyId, verified: true } };
}
function status(deps = {}) { const keys = deps.keys || trustedKeys(); const c = S().get(CACHE_KEY); return { version: VERSION, source: source(), keys: keys.map(k => ({ id: keyIdOf(Buffer.from(k.publicKey, 'base64')), role: k.role || 'primary' })), cached: c ? { verifiedAt: c.verifiedAt, keyId: c.keyId, packages: (c.catalog.packages || []).length } : null, installs: S().get(INSTALLS_KEY) || {} }; }

module.exports = { VERSION, FORMAT, SIG_FORMAT, CATALOG_FILE, SIG_FILE, KEYS_FILE, LIMITS, REASONS, SOURCE_RX, canonical, keyIdOf, validateCatalog, signCatalog, verifyCatalog, trustedKeys, isRevoked,
  setSource, source, refresh, cached, applyRevocations, packages, install, status, useStore };
