// Mergen OS - Sosyal medya gorseli ve karusel uretimi (social-visuals/2).
// `studio/social_cards.py` betigini sabit argumanlarla calistirir: gorsel + marka ortusu + metin + logo iceren PNG slaytlar uretir.
// Slayt gorseli (istege bagli): stok fotograf (Pexels; AG + anahtar), yerel yapay zeka gorseli (FLUX; ag yok, yavas) veya calisma alanindaki bir dosya.
// Cikti YALNIZ calisma alani altindaki `social/<ad>/` klasorune yazilir; mevcut klasorun uzerine YAZILMAZ.
// PAYLASIM YAPMAZ: gonderi, yukleme veya platform cagrisi yoktur (yayin araclari ayri ve onaylidir).
// Arac yazma risklidir: ajan cagirirsa onay kuyrugundan veya kullanicinin verdigi kalici izinle calisir.
// Metin denetimi: gizli deger ve izinsiz iddia (getiri vaadi vb.) iceren slayt uretilmez. Gorsel kaynagi manifest'e yazilir.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const safety = require('./core/safety');

const VERSION = 'social-visuals/2';
const REPO = path.resolve(__dirname, '..');
const KINDS = Object.freeze(['image', 'carousel']);
const BRANDS = Object.freeze({ ai: 'Mergen AI', crypto: 'Mergen Markets', mergen: 'Mergen OS', explains: 'Mergen Explains' });
const FORMATS = Object.freeze({ square: [1080, 1080], portrait: [1080, 1350], story: [1080, 1920], landscape: [1200, 675] });
const IMAGE_SOURCES = Object.freeze(['stock', 'ai', 'file']);
const IMAGE_EXT = /\.(png|jpe?g|webp)$/i;
const LIMITS = Object.freeze({ maxSlides: 10, minCarouselSlides: 2, titleMax: 160, bodyMax: 480, bulletMax: 160, maxBullets: 6, shortMax: 60, queryMax: 80, promptMax: 200, maxAiImages: 4, maxImageBytes: 30 * 1024 * 1024, timeoutMs: 120000, aiImageMs: 600000 });
const SLIDE_FIELDS = Object.freeze(['kicker', 'title', 'body', 'bullets', 'footer', 'image']);
const fail = code => Object.assign(new Error(code), { code });
const workspace = () => path.resolve(process.env.MERGEN_WORKSPACE || path.join(process.cwd(), 'workspace'));
const str = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v);
// 2026-10-24: modelin yazdigi yazili gorsel tarifini anlamak icin (kullanici istegi): uzun metin reddedilmez, sozcuk sinirinda kisaltilir;
// yaygin alan adlari (headline, subtitle, text, points...) asil alana esler; kind verilmezse slayt sayisindan cikar. Denetim (gizli deger, iddia) kisaltilmis metinde.
const clip = (v, max) => { if (typeof v !== 'string') return v; const t = v.trim(); if (t.length <= max) return t; const c = t.slice(0, max - 1); const i = c.lastIndexOf(' '); return (i > max * 0.6 ? c.slice(0, i) : c).replace(/[\s,;:.-]+$/, '') + '…'; };
const ALIASES = Object.freeze({ headline: 'title', heading: 'title', subtitle: 'body', text: 'body', caption: 'body', description: 'body', points: 'bullets', items: 'bullets', eyebrow: 'kicker', label: 'kicker', cta: 'footer' });
function unalias(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return x; const o = {};
  for (const [k, v] of Object.entries(x)) { const to = SLIDE_FIELDS.includes(k) ? k : ALIASES[k]; if (!to) { o[k] = v; continue; } if (o[to] === undefined) o[to] = v; }
  if (typeof o.image === 'string' && o.image.trim() && !/^https?:|[\\/]|\.\w{3,4}$/i.test(o.image.trim())) o.image = { source: 'stock', query: o.image };   // "image": "neural network" -> stok aramasi
  return o;
}

// Slayt gorseli tanimi: { source: stock, query } | { source: ai, prompt } | { source: file, path (calisma alanina gore) }
function validImage(im) {
  if (!im || typeof im !== 'object' || Array.isArray(im) || !IMAGE_SOURCES.includes(im.source)) throw fail('SOCIAL_IMAGE_INVALID');
  const want = im.source === 'stock' ? 'query' : im.source === 'ai' ? 'prompt' : 'path'; if (Object.keys(im).some(k => k !== 'source' && k !== want)) throw fail('SOCIAL_IMAGE_INVALID');
  if (im.source === 'stock' && !str(clip(im.query, LIMITS.queryMax), LIMITS.queryMax)) throw fail('SOCIAL_IMAGE_INVALID'); if (im.source === 'ai' && !str(clip(im.prompt, LIMITS.promptMax), LIMITS.promptMax)) throw fail('SOCIAL_IMAGE_INVALID');
  if (im.source !== 'file') return { source: im.source, [want]: clip(im[want], im.source === 'ai' ? LIMITS.promptMax : LIMITS.queryMax).replace(/…$/, '') };
  if (im.source === 'file' && (!str(im.path, 260) || !IMAGE_EXT.test(im.path) || /^[A-Za-z]:|^[\\/]|\.\.|^https?:/i.test(im.path))) throw fail('SOCIAL_IMAGE_PATH_REJECTED');
  return { source: im.source, [want]: im[want] };
}
function validate(spec) {
  const s = spec && typeof spec === 'object' && !Array.isArray(spec) ? { ...spec } : null; if (!s) throw fail('SOCIAL_SPEC_REQUIRED');
  if (s.kind === undefined && Array.isArray(s.slides) && s.slides.length) s.kind = s.slides.length === 1 ? 'image' : 'carousel';
  if (!KINDS.includes(s.kind)) throw fail('SOCIAL_KIND_INVALID'); if (!Object.prototype.hasOwnProperty.call(BRANDS, s.brand)) throw fail('SOCIAL_BRAND_INVALID');
  const format = s.format || (s.kind === 'carousel' ? 'portrait' : 'square'); if (!Object.prototype.hasOwnProperty.call(FORMATS, format)) throw fail('SOCIAL_FORMAT_INVALID');
  const slides = s.slides; if (!Array.isArray(slides) || !slides.length || slides.length > LIMITS.maxSlides) throw fail('SOCIAL_SLIDES_INVALID');
  if (s.kind === 'image' && slides.length !== 1) throw fail('SOCIAL_SLIDES_INVALID'); if (s.kind === 'carousel' && slides.length < LIMITS.minCarouselSlides) throw fail('SOCIAL_SLIDES_INVALID');
  const clean = slides.map(x0 => {
    const x = unalias(x0); if (x && typeof x === 'object' && !Array.isArray(x)) { x.title = clip(x.title, LIMITS.titleMax); x.body = clip(x.body, LIMITS.bodyMax); for (const k of ['kicker', 'footer']) x[k] = clip(x[k], LIMITS.shortMax); if (Array.isArray(x.bullets)) x.bullets = x.bullets.slice(0, LIMITS.maxBullets).map(b => clip(b, LIMITS.bulletMax)); }
    if (!x || typeof x !== 'object' || Array.isArray(x) || Object.keys(x).some(k => !SLIDE_FIELDS.includes(k))) throw fail('SOCIAL_SLIDE_INVALID');
    if (!str(x.title, LIMITS.titleMax)) throw fail('SOCIAL_SLIDE_INVALID');
    if (x.body !== undefined && !str(x.body, LIMITS.bodyMax)) throw fail('SOCIAL_SLIDE_INVALID');
    for (const k of ['kicker', 'footer']) if (x[k] !== undefined && !str(x[k], LIMITS.shortMax)) throw fail('SOCIAL_SLIDE_INVALID');
    if (x.bullets !== undefined && (!Array.isArray(x.bullets) || x.bullets.length > LIMITS.maxBullets || x.bullets.some(b => !str(b, LIMITS.bulletMax)))) throw fail('SOCIAL_SLIDE_INVALID');
    const o = Object.fromEntries(SLIDE_FIELDS.filter(k => k !== 'image' && x[k] !== undefined).map(k => [k, x[k]])); if (x.image !== undefined) o.image = validImage(x.image); return o;
  });
  if (clean.filter(x => x.image && x.image.source === 'ai').length > LIMITS.maxAiImages) throw fail('SOCIAL_AI_IMAGE_LIMIT');
  const text = clean.map(x => [x.kicker, x.title, x.body, ...(x.bullets || []), x.footer, x.image && (x.image.query || x.image.prompt)].filter(Boolean).join('\n')).join('\n');
  const Claims = require('./revenue/claims'); if (Claims.secrets(text).length) throw fail('SOCIAL_SECRET_REJECTED'); if (Claims.claims(text).length) throw fail('SOCIAL_CLAIM_REJECTED');
  return { kind: s.kind, brand: s.brand, format, slides: clean };
}
// Guvenli cikti klasoru: yalniz <calisma alani>/social/<temiz-ad>; ust dizine cikis ve ustune yazma yok.
function target(name, root = workspace()) {
  const base = String(name || 'gorsel').normalize('NFKC').replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'gorsel';
  const parent = path.join(root, 'social'); const dir = path.join(parent, base);
  if (path.dirname(path.resolve(dir)) !== path.resolve(parent)) throw fail('SOCIAL_PATH_REJECTED');
  return { parent, dir, rel: 'social/' + base };
}
// Dosya gorseli: calisma alani icinde, duzenli dosya, baglanti (symlink) degil, boyut siniri icinde. Betige mutlak yol verilir.
function resolveFile(rel, root = workspace()) {
  const abs = path.resolve(root, rel); let real, base, link; try { link = fs.lstatSync(abs).isSymbolicLink(); real = fs.realpathSync(abs); base = fs.realpathSync(path.resolve(root)); } catch (e) { throw fail('SOCIAL_IMAGE_FILE_NOT_FOUND'); }
  if (link || !real.startsWith(base + path.sep)) throw fail('SOCIAL_IMAGE_PATH_REJECTED');
  const st = fs.statSync(real); if (!st.isFile() || st.size < 1 || st.size > LIMITS.maxImageBytes) throw fail('SOCIAL_IMAGE_FILE_INVALID');
  return real;
}
// Alt surec ortami: gizli deger YALNIZ stok gorsel istenmisse (Pexels anahtari); FLUX icin yalniz model koku. Yerel dil modeli durdurulmaz.
function childEnvFor(s) {
  const stock = s.slides.some(x => x.image && x.image.source === 'stock'), ai = s.slides.some(x => x.image && x.image.source === 'ai');
  const extra = { PYTHONIOENCODING: 'utf-8', STUDIO_PAUSE_LLM: '0' }; let sk = null;
  // Indirilen/uretilen gorsel onbellegi Studio render'iyla ayni yerde (git disi data/ altinda); depo klasorune yazilmaz
  if (stock || ai) extra.STUDIO_CACHE = path.join(process.env.STUDIO_OUT || path.join(REPO, 'data', 'videos'), '_cache'); try { sk = require('./core/paths').SK; } catch (e) {}
  // FLUX koku: bilinen skills koklerinde ara (ortamdaki MERGEN_HOME'a guvenilmez; kokoro-runtime ile ayni cozum). Bulunamazsa betigin varsayilani.
  if (ai && !process.env.SDCPP_DIR) for (const d of [sk, path.join(REPO, '..', 'skills')].filter(Boolean)) { const p = path.join(d, 'sdcpp'); try { if (fs.statSync(path.join(p, 'bin')).isDirectory()) { extra.SDCPP_DIR = p; break; } } catch (e) {} }
  return safety.childEnv({ names: ai ? ['SDCPP_DIR', 'SDCPP_ARGS'] : [], secrets: stock ? ['PEXELS_API_KEY'] : [], extra });
}
function create({ spec, name } = {}, { spawnImpl = spawn, python = null, script = path.join(REPO, 'studio', 'social_cards.py'), root, testMode = safety.TEST_MODE, env = process.env } = {}) {
  return new Promise((resolve, reject) => {
    let s, t, job; try { s = validate(spec); t = target(name || s.slides[0].title, root);
      job = { ...s, slides: s.slides.map(x => (x.image && x.image.source === 'file' ? { ...x, image: { source: 'file', path: resolveFile(x.image.path, root) } } : x)) }; } catch (e) { return reject(e); }
    if (testMode) return reject(fail('SOCIAL_TEST_MODE')); const py = python || require('./core/paths').venvPy('studio');
    if (!fs.existsSync(py) || !fs.existsSync(script)) return reject(fail('SOCIAL_NOT_INSTALLED')); if (fs.existsSync(t.dir)) return reject(fail('SOCIAL_TARGET_EXISTS'));
    if (s.slides.some(x => x.image && x.image.source === 'stock') && !env.PEXELS_API_KEY) return reject(fail('SOCIAL_STOCK_KEY_MISSING'));
    fs.mkdirSync(t.dir, { recursive: true }); let child; const cleanup = () => { try { fs.rmSync(t.dir, { recursive: true, force: true }); } catch (e) {} };
    try { child = spawnImpl(py, ['-u', script, t.dir], { env: childEnvFor(s), windowsHide: true, cwd: path.dirname(script), stdio: ['pipe', 'pipe', 'pipe'] }); } catch (e) { cleanup(); return reject(fail('SOCIAL_SPAWN_FAILED')); }
    const limit = LIMITS.timeoutMs + s.slides.filter(x => x.image && x.image.source === 'ai').length * LIMITS.aiImageMs;
    let out = Buffer.alloc(0), done = false; const timer = setTimeout(() => { if (!done) { done = true; try { child.kill(); } catch (e) {} cleanup(); reject(fail('SOCIAL_TIMEOUT')); } }, limit);
    child.stdout.on('data', d => { if (out.length < 1e6) out = Buffer.concat([out, d]); }); if (child.stderr) child.stderr.on('data', () => {});
    child.on('error', () => { if (!done) { done = true; clearTimeout(timer); cleanup(); reject(fail('SOCIAL_SPAWN_FAILED')); } });
    child.on('exit', () => { if (done) return; done = true; clearTimeout(timer); let j = null; try { j = JSON.parse(out.toString('utf8')); } catch (e) {}
      if (!j || j.ok !== true || !Array.isArray(j.files) || j.files.length !== s.slides.length) { cleanup(); return reject(fail(j && j.error ? String(j.error).slice(0, 40) : 'SOCIAL_INVALID_RESPONSE')); }
      const images = Array.isArray(j.images) ? j.images.slice(0, LIMITS.maxSlides) : [];
      const manifest = { version: VERSION, kind: s.kind, brand: s.brand, brandName: BRANDS[s.brand], format: s.format, width: j.width, height: j.height, files: j.files, slides: s.slides, images, aiGenerated: images.some(i => i && i.aiGenerated === true), posted: false, createdAt: new Date().toISOString() };
      try { fs.writeFileSync(path.join(t.dir, 'manifest.json'), JSON.stringify(manifest, null, 1), 'utf-8'); } catch (e) {}
      resolve({ state: 'created', kind: s.kind, brand: s.brand, format: s.format, folder: t.rel, files: j.files.map(f => t.rel + '/' + f), width: j.width, height: j.height, bytes: j.bytes, images: images.map(i => ({ slide: i.slide, source: i.source })), aiGenerated: manifest.aiGenerated, local: true, posted: false }); });
    try { child.stdin.write(Buffer.from(JSON.stringify(job), 'utf8')); child.stdin.end(); } catch (e) {}
  });
}
const TOOL = { name: 'social_visual_create', risk: 'write', description: 'UZERINDE YAZI OLAN her gorsel icin bu arac (baslik, slayt, karusel, kapak, afis, alinti, infografik; image_generate yazi yazamaz). Sosyal medya icin gorsel (tek kare) veya karusel (2-10 slayt) uretir: marka kimligi (ai=Mergen AI, crypto=Mergen Markets, mergen=Mergen OS, explains=Mergen Explains), baslik, metin, maddeler, logo ve HER SLAYTTA GORSEL (image). Gorsel kaynagi: stock (Pexels fotograf aramasi; hizli), ai (yerel FLUX; slayt basina birkac dakika, en cok 4) veya file (calisma alanindaki dosya, ornek attachments/x.png). PNG dosyalari yalniz calisma alanindaki social/ klasorune yazilir. PAYLASIM YAPMAZ; metinler Ingilizce yazilmalidir.',
  parameters: { type: 'object', required: ['spec'], properties: { name: { type: 'string', description: 'Klasor adi (kisa)' }, spec: { type: 'object', description: '{ kind: image|carousel, brand: ai|crypto|mergen|explains, format?: square|portrait|story|landscape, slides: [{ kicker?, title, body?, bullets?: [..<=6], footer?, image?: {source:"stock",query:"2-4 Ingilizce kelime"} | {source:"ai",prompt:"sahne tarifi, yazi yok"} | {source:"file",path:"attachments/ad.png"} }] } — image: 1 slayt; carousel: 2-10 slayt (ilk slayt kanca, son slayt cagri). Her slayta konuya uygun bir image ekle.' }, reason: { type: 'string' } } },
  run: a => create(a) };
module.exports = { VERSION, KINDS, BRANDS, FORMATS, IMAGE_SOURCES, LIMITS, validate, target, resolveFile, childEnvFor, create, TOOL };
