// Mergen OS - Revenue Engine v1: Product Package Builder + kalite kapisi (saglayici/ag bagimsiz; LLM, DB, fetch yok).
// Kaynak: depodaki surumlu `revenue/<productId>/<version>/` (salt-okunur). `assemble` bellek icidir ve hicbir sey yazmaz.
// `write` yalniz acik cagriyla, yalniz workspace altindaki guvenli teslim kokune yazar; var olani EZMEZ, cakismada surum artirir.
// Kalite kapisi fail-closed: tek basarisiz kontrol = paket yazilmaz, listing onayi istenemez.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const C = require('./claims');

const MANIFEST_VERSION = 'revenue-manifest/1';
const SOURCE_ROOT = path.resolve(__dirname, '..', '..', 'revenue');
const ID_RX = /^[a-z][a-z0-9-]{1,48}$/;
const SEMVER_RX = /^(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})$/;
const LISTING_STATES = ['draft', 'reviewed', 'approved_for_listing', 'listed', 'retired'];
const SOURCE_LABELS = ['local_draft', 'mock', 'manual_import', 'provider_verified'];
const DELIVER_EXT = new Set(['.md', '.txt']);
const REQUIRED_FILES = ['README.md', 'CHANGELOG.md', 'LICENSE.md', 'DISCLAIMER.md', 'SUPPORT.md'];
const ACTIVE_CONTENT = [/<\s*(script|iframe|object|embed|form|meta|link)\b/i, /\bjavascript\s*:/i, /\bdata\s*:\s*text\/html/i, /\bon(load|error|click|mouseover)\s*=/i, /\bvbscript\s*:/i, /=\s*(cmd|powershell)\s*\|/i, /^\s*(=|\+|@)\s*(HYPERLINK|DDE|cmd)\b/im];
const MAX_FILE = 512 * 1024, MAX_FILES = 40;

const sha256 = buf => crypto.createHash('sha256').update(buf).digest('hex');
const fail = (code, msg) => { const e = new Error(code + (msg ? ': ' + msg : '')); e.code = code; return e; };
const workspaceRoot = () => path.resolve(process.env.MERGEN_WORKSPACE || path.join(__dirname, '..', '..', 'workspace'));
const deliveryRoot = () => path.join(workspaceRoot(), 'revenue-delivery');
const inside = (root, p) => { const r = path.resolve(root), t = path.resolve(p); return t === r || t.startsWith(r + path.sep); };

// Goreli yol guvenligi: mutlak yol, surucu, UNC, `..`, ters egik cizgi, kontrol karakteri, ayrilmis ad reddedilir.
function safeRel(rel) {
  const s = String(rel || '');
  if (!s || s.length > 120 || /[\\:*?"<>|\x00-\x1f]/.test(s) || s.startsWith('/') || /^[a-zA-Z]:/.test(s)) return false;
  const parts = s.split('/');
  return parts.every(p => p && p !== '.' && p !== '..' && !/^\s|\s$|\.$/.test(p) && !/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(p));
}

// Satir sonu normalizasyonu: metin dosyalarinda CRLF -> LF (git autocrlf farki hash'i degistirmesin). Ikili veri dokunulmaz.
const normalize = buf => buf.includes(0) ? buf : Buffer.from(buf.toString('latin1').replace(/\r\n/g, '\n'), 'latin1');

// Dizin taramasi: sembolik bag / junction ve kok disina cikan gercek yol reddedilir.
function walk(dir, base = dir, out = []) {
  const realBase = fs.realpathSync(base);
  for (const name of fs.readdirSync(dir).sort()) {
    const full = path.join(dir, name); const st = fs.lstatSync(full);
    if (st.isSymbolicLink()) throw fail('PACKAGE_PATH_UNSAFE', 'link');
    if (!inside(realBase, fs.realpathSync(full))) throw fail('PACKAGE_PATH_UNSAFE', 'escape');
    if (st.isDirectory()) walk(full, base, out);
    else if (st.isFile()) out.push({ path: path.relative(base, full).split(path.sep).join('/'), data: normalize(fs.readFileSync(full)) });
    else throw fail('PACKAGE_PATH_UNSAFE', 'special');
    if (out.length > MAX_FILES) throw fail('PACKAGE_TOO_MANY_FILES');
  }
  return out;
}

function sourceDir(productId, version, root = SOURCE_ROOT) {
  if (!ID_RX.test(String(productId || ''))) throw fail('PACKAGE_ID_INVALID');
  if (!SEMVER_RX.test(String(version || ''))) throw fail('PACKAGE_VERSION_INVALID');
  const dir = path.join(root, productId, version);
  if (!inside(root, dir) || !fs.existsSync(dir)) throw fail('PACKAGE_SOURCE_NOT_FOUND');
  return dir;
}
function listProducts(root = SOURCE_ROOT) {
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root).filter(n => ID_RX.test(n) && fs.statSync(path.join(root, n)).isDirectory()).map(id => ({ productId: id,
    versions: fs.readdirSync(path.join(root, id)).filter(v => SEMVER_RX.test(v)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })) }));
}

// Kaynagi okur (salt-okunur). JSON bozuksa fail-closed.
function loadSource(productId, version, { root = SOURCE_ROOT } = {}) {
  const dir = sourceDir(productId, version, root);
  const rj = f => { const p = path.join(dir, f); if (!fs.existsSync(p)) return null; try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { throw fail('PACKAGE_SOURCE_INVALID', f); } };
  const product = rj('product.json'); if (!product) throw fail('PACKAGE_SOURCE_INVALID', 'product.json');
  const deliver = path.join(dir, 'deliver'); if (!fs.existsSync(deliver)) throw fail('PACKAGE_SOURCE_INVALID', 'deliver');
  const lm = path.join(dir, 'lead-magnet.md');
  return { dir, product, files: walk(deliver), marketing: rj('marketing.json'), landing: rj('landing.json'), distribution: rj('distribution.json'), leadMagnet: fs.existsSync(lm) ? fs.readFileSync(lm, 'utf8') : null };
}

const marketingTexts = m => !m ? [] : [m.valueProposition, ...(m.headlines || []), ...(m.ctas || []), m.shortCopy, m.longCopy, ...(m.benefits || []), ...(m.forWho || []), ...(m.notForWho || []),
  ...(m.faq || []).flatMap(f => [f.q, f.a]), m.previewBrief, ...(m.disclosures || []), ...Object.values(m.altText || {}), ...Object.values(m.coverBrief || {}).flat()].filter(x => typeof x === 'string' && x);

// Kalite kapisi: { pass, checks:[{id, pass, detail}] }. Hic yan etkisi yoktur.
function qualityGate({ product, files, marketing }, inventory) {
  const checks = []; const add = (id, pass, detail = '') => checks.push({ id, pass: !!pass, detail: String(detail).slice(0, 200) });
  const p = product || {}; const names = files.map(f => f.path);
  const text = f => f.data.toString('utf8');
  add('product_identity', ID_RX.test(String(p.productId || '')) && SEMVER_RX.test(String(p.version || '')) && !!p.title, 'productId, semantic version, title');
  add('language_declared_english', p.language === 'en', 'language=' + p.language);
  add('price_and_currency', Number.isFinite(p.priceRecommendation) && p.priceRecommendation > 0 && /^[A-Z]{3}$/.test(String(p.currency || '')) && Array.isArray(p.priceBand) && p.priceRecommendation >= p.priceBand[0] && p.priceRecommendation <= p.priceBand[1], `${p.priceRecommendation} ${p.currency}`);
  add('listing_status_valid', LISTING_STATES.includes(p.listingStatus), p.listingStatus);
  add('source_label_valid', SOURCE_LABELS.includes(p.sourceLabel), p.sourceLabel);
  add('descriptions_present', String(p.shortDescription || '').length >= 40 && String(p.longDescription || '').length >= 120 && !!p.audience);
  add('provenance_note', !!(p.provenance && p.provenance.origin && Array.isArray(p.provenance.thirdPartyAssets)), 'origin + third-party asset list');
  const missing = REQUIRED_FILES.filter(f => !names.includes(f)); add('required_files', !missing.length && names.some(n => /guide/i.test(n)), missing.join(',') || 'README, guide, changelog, license, disclaimer, support');
  add('path_safety', names.every(safeRel) && new Set(names.map(n => n.toLowerCase())).size === names.length, names.filter(n => !safeRel(n)).join(','));
  const badExt = names.filter(n => !DELIVER_EXT.has(path.extname(n).toLowerCase())); add('no_executable_or_macro', !badExt.length, badExt.join(','));
  const binary = files.filter(f => f.data.includes(0) || text(f).includes('�')).map(f => f.path); add('no_binary', !binary.length, binary.join(','));
  const active = files.filter(f => ACTIVE_CONTENT.some(rx => rx.test(text(f)))).map(f => f.path); add('no_active_content', !active.length, active.join(','));
  const empty = files.filter(f => !text(f).trim() || f.data.length > MAX_FILE).map(f => f.path); add('no_empty_or_oversize', files.length > 0 && !empty.length, empty.join(','));
  const broken = files.filter(f => /\.md$/i.test(f.path) && ((text(f).match(/^```/gm) || []).length % 2 === 1 || !/^#\s+\S/m.test(text(f)))).map(f => f.path); add('no_broken_markdown', !broken.length, broken.join(','));
  const sec = files.filter(f => C.secrets(text(f)).length).map(f => f.path); add('secret_scan', !sec.length && !C.secrets(JSON.stringify(marketing || {})).length, sec.join(','));
  const leak = files.filter(f => C.leaks(text(f)).length).map(f => f.path + ':' + C.leaks(text(f))[0].code); add('no_placeholder_or_prompt_leak', !leak.length, leak.join(','));
  const notEn = files.filter(f => !C.english(text(f)).ok).map(f => f.path); add('english_content', !notEn.length, notEn.join(','));
  const claim = [...files.map(f => [f.path, C.claims(text(f))]), ...marketingTexts(marketing).map((t, i) => ['marketing#' + i, C.claims(t)]), ['product.short', C.claims(p.shortDescription)], ['product.long', C.claims(p.longDescription)], ['product.title', C.claims(p.title + ' ' + (p.subtitle || ''))]]
    .filter(([, f]) => f.length).map(([n, f]) => n + ':' + f[0].code);
  add('no_prohibited_claims', !claim.length, claim.join(','));
  const ref = p.deliveryPolicy || {}; add('license_disclaimer_references', [ref.licenseRef, ref.disclaimerRef, ref.supportRef].every(r => r && names.includes(r)), 'deliveryPolicy references');
  const ver = String(p.version || ''); const txt = n => { const f = files.find(x => x.path === n); return f ? text(f) : ''; };
  add('version_documented', txt('README.md').includes(ver) && txt('CHANGELOG.md').includes(ver), ver);
  if (inventory) {
    const want = new Map(files.map(f => [f.path, f])); const inv = inventory.filter(i => i.path !== 'SHA256SUMS.txt');
    const okInv = inv.length === files.length && inv.every(i => want.has(i.path) && want.get(i.path).data.length === i.bytes && sha256(want.get(i.path).data) === i.sha256);
    add('inventory_and_hashes_match', okInv, `${inv.length} files`);
  }
  return { pass: checks.every(c => c.pass), checks, checkedAt: null };
}

// Bellek ici derleme: manifest + teslim dosyalari + kalite kapisi. Deterministik (zaman damgasi kaynaktan gelir).
function assemble(source, { version = null } = {}) {
  const p = source.product; const files = source.files.slice().sort((a, b) => a.path.localeCompare(b.path, 'en'));
  const sums = files.map(f => `${sha256(f.data)}  ${f.path}`).join('\n') + '\n';
  const sumsBuf = Buffer.from(sums, 'utf8');
  const inventory = [...files.map(f => ({ path: f.path, bytes: f.data.length, sha256: sha256(f.data) })), { path: 'SHA256SUMS.txt', bytes: sumsBuf.length, sha256: sha256(sumsBuf) }];
  const gate = qualityGate(source, inventory);
  const placeholders = [...new Set([...files.flatMap(f => C.sellerPlaceholders(f.data.toString('utf8'))), ...C.sellerPlaceholders(JSON.stringify(source.marketing || {}))])];
  const manifest = { manifestVersion: MANIFEST_VERSION, productId: p.productId, version: version || p.version, sourceVersion: p.version, title: p.title, subtitle: p.subtitle || '', language: p.language, category: p.category, audience: p.audience,
    shortDescription: p.shortDescription, longDescription: p.longDescription, priceRecommendation: p.priceRecommendation, currency: p.currency, files: inventory, packageHash: sha256(Buffer.from(sums, 'utf8')),
    provenance: p.provenance, createdAt: p.createdAt, quality: { pass: gate.pass, checks: gate.checks }, references: { license: (p.deliveryPolicy || {}).licenseRef, disclaimer: (p.deliveryPolicy || {}).disclaimerRef, support: (p.deliveryPolicy || {}).supportRef },
    deliveryPolicy: p.deliveryPolicy, listingStatus: p.listingStatus, sourceLabel: p.sourceLabel, sellerPlaceholders: placeholders, bundle: null };
  return { manifest, gate, files: [...files, { path: 'SHA256SUMS.txt', data: sumsBuf }] };
}

// Yazilmis/aktarilmis bir paketi manifestine karsi dogrular (kurcalama tespiti).
function verify(manifest, files) {
  const map = new Map(files.map(f => [f.path, f.data])); const problems = [];
  for (const i of manifest.files || []) { const d = map.get(i.path); if (!d) problems.push('missing:' + i.path); else if (d.length !== i.bytes || sha256(d) !== i.sha256) problems.push('hash:' + i.path); }
  for (const f of files) if (!(manifest.files || []).some(i => i.path === f.path)) problems.push('extra:' + f.path);
  return { ok: problems.length === 0, problems };
}

// Deterministik ZIP (sabit zaman damgasi, sirali girdiler). Yeni bagimlilik yok.
function zip(files) {
  const local = [], central = []; let offset = 0; const DOS_TIME = 0, DOS_DATE = (2026 - 1980) << 9 | 1 << 5 | 1;
  for (const f of files) {
    const name = Buffer.from(f.path, 'utf8'); const comp = zlib.deflateRawSync(f.data, { level: 9 }); const crc = zlib.crc32(f.data) >>> 0;
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8); h.writeUInt16LE(DOS_TIME, 10); h.writeUInt16LE(DOS_DATE, 12);
    h.writeUInt32LE(crc, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(f.data.length, 22); h.writeUInt16LE(name.length, 26); h.writeUInt16LE(0, 28);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10); c.writeUInt16LE(DOS_TIME, 12); c.writeUInt16LE(DOS_DATE, 14);
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(f.data.length, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(offset, 42);
    local.push(h, name, comp); central.push(c, name); offset += 30 + name.length + comp.length;
  }
  const cd = Buffer.concat(central); const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, cd, end]);
}

const bump = v => { const [a, b, c] = v.split('.').map(Number); return `${a}.${b}.${c + 1}`; };

// Guvenli teslim kokune yazar. Kok disi hedef, link, basarisiz kapi -> reddedilir. Var olan surum EZILMEZ:
// ayni icerik -> yazmaz (written:false); farkli icerik -> bir sonraki yama surumune yazar.
function write(source, { root = deliveryRoot() } = {}) {
  const safeRoot = deliveryRoot();
  if (!inside(safeRoot, root)) throw fail('PACKAGE_ROOT_UNSAFE');
  let built = assemble(source); if (!built.gate.pass) throw fail('PACKAGE_QUALITY_GATE_FAILED', built.gate.checks.filter(c => !c.pass).map(c => c.id).join(','));
  fs.mkdirSync(root, { recursive: true });
  if (fs.lstatSync(root).isSymbolicLink() || !inside(fs.realpathSync(workspaceRoot()), fs.realpathSync(root))) throw fail('PACKAGE_ROOT_UNSAFE');
  let version = built.manifest.version, dir, bumped = false;
  for (let i = 0; i < 50; i++) {
    dir = path.join(root, built.manifest.productId, version);
    if (!fs.existsSync(dir)) break;
    let prev = null; try { prev = JSON.parse(fs.readFileSync(path.join(dir, 'package-manifest.json'), 'utf8')); } catch (e) {}
    if (prev && prev.packageHash === built.manifest.packageHash) return { written: false, reason: 'identical_package_exists', dir, version, manifest: prev };
    version = bump(version); bumped = true; dir = null;
  }
  if (!dir) throw fail('PACKAGE_VERSION_EXHAUSTED');
  if (bumped) built = assemble(source, { version });
  if (!inside(root, dir)) throw fail('PACKAGE_ROOT_UNSAFE');
  fs.mkdirSync(path.join(dir, 'files'), { recursive: true });
  for (const f of built.files) { if (!safeRel(f.path)) throw fail('PACKAGE_PATH_UNSAFE'); const t = path.join(dir, 'files', ...f.path.split('/')); if (!inside(dir, t)) throw fail('PACKAGE_PATH_UNSAFE'); fs.mkdirSync(path.dirname(t), { recursive: true }); fs.writeFileSync(t, f.data, { flag: 'wx' }); }
  const bundle = zip(built.files); const bundleName = `${built.manifest.productId}-${version}.zip`;
  fs.writeFileSync(path.join(dir, bundleName), bundle, { flag: 'wx' });
  const manifest = { ...built.manifest, versionBumpedOnCollision: bumped, bundle: { file: bundleName, bytes: bundle.length, sha256: sha256(bundle) } };
  fs.writeFileSync(path.join(dir, 'package-manifest.json'), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
  return { written: true, dir, version, manifest };
}

module.exports = { MANIFEST_VERSION, SOURCE_ROOT, LISTING_STATES, SOURCE_LABELS, REQUIRED_FILES, sha256, safeRel, walk, listProducts, loadSource, qualityGate, assemble, verify, zip, write, deliveryRoot, workspaceRoot, marketingTexts };
