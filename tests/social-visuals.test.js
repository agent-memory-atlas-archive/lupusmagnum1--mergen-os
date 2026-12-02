// Sosyal medya gorseli ve karusel uretimi: tanim dogrulama, guvenli cikti klasoru, arac kaydi, sahte alt surecle akis.
// Gercek Python calistirmasi yalniz Studio ortami varsa ve gecici dizinde yapilir. Ag, paylasim veya platform cagrisi YOK.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('events');
const SV = require('../services/social-visuals');
const ROOT = path.join(__dirname, '..');
const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const SPEC = (o = {}) => ({ kind: 'carousel', brand: 'ai', slides: [{ kicker: 'AI in practice', title: 'Five small automations' }, { title: 'Sort your inbox first', body: 'Label what needs a reply today.', bullets: ['Runs locally', 'You approve every send'] }], ...o });
const code = fn => { try { fn(); return 'OK'; } catch (e) { return e.code; } };

test('tanim dogrulama: tur, marka, bicim, slayt sayisi ve alanlar; gizli deger ve izinsiz iddia reddedilir', () => {
  const v = SV.validate(SPEC()); assert.deepEqual([v.kind, v.brand, v.format, v.slides.length], ['carousel', 'ai', 'portrait', 2]); assert.equal(SV.validate(SPEC({ kind: 'image', slides: [{ title: 'One idea' }] })).format, 'square');
  assert.deepEqual(Object.keys(SV.BRANDS), ['ai', 'crypto', 'mergen', 'explains']); assert.deepEqual(SV.FORMATS.portrait, [1080, 1350]); assert.deepEqual(SV.FORMATS.story, [1080, 1920]);
  for (const [o, c] of [[null, 'SOCIAL_SPEC_REQUIRED'], [SPEC({ kind: 'video' }), 'SOCIAL_KIND_INVALID'], [SPEC({ brand: 'other' }), 'SOCIAL_BRAND_INVALID'], [SPEC({ brand: 'constructor' }), 'SOCIAL_BRAND_INVALID'], [SPEC({ format: 'huge' }), 'SOCIAL_FORMAT_INVALID'],
    [SPEC({ slides: [] }), 'SOCIAL_SLIDES_INVALID'], [SPEC({ slides: [{ title: 'only one' }] }), 'SOCIAL_SLIDES_INVALID'], [SPEC({ kind: 'image' }), 'SOCIAL_SLIDES_INVALID'], [SPEC({ slides: Array(11).fill({ title: 'x' }) }), 'SOCIAL_SLIDES_INVALID'],
    [SPEC({ slides: [{ title: 'a' }, { body: 'no title' }] }), 'SOCIAL_SLIDE_INVALID'], [SPEC({ slides: [{ title: 'a' }, { title: 'b', image: 'https://example.com/x.png' }] }), 'SOCIAL_IMAGE_INVALID'], [SPEC({ slides: [{ title: 'a' }, { title: 'b', photo: 'x' }] }), 'SOCIAL_SLIDE_INVALID'],
    [SPEC({ slides: [{ title: 'a' }, { title: 'b', bullets: 'x' }] }), 'SOCIAL_SLIDE_INVALID'],
    [SPEC({ slides: [{ title: 'Guaranteed income with one loop' }, { title: 'b' }] }), 'SOCIAL_CLAIM_REJECTED']]) assert.equal(code(() => SV.validate(o)), c, c);
  // 2026-10-24: modelin yazdigi esnek tarif anlasilir: kind slayt sayisindan, headline/subtitle/points eslenir, uzun metin sozcuk sinirinda kisalir, image metni stok aramasi olur
  const words = 'Split screen stories now beat plain reels for saves and shares across every niche we tracked this week '.repeat(3);
  const w = SV.validate({ brand: 'ai', slides: [{ headline: words, subtitle: 'Data shows carousels win', points: Array(8).fill('one point'), image: 'neural network' }, { title: 'Follow for more', cta: 'Save this post' }] });
  assert.equal(w.kind, 'carousel'); assert.ok(w.slides[0].title.length <= 160 && w.slides[0].title.endsWith('…') && words.startsWith(w.slides[0].title.slice(0, -1)), w.slides[0].title);
  assert.deepEqual([w.slides[0].body, w.slides[0].bullets.length, w.slides[0].image, w.slides[1].footer], ['Data shows carousels win', 6, { source: 'stock', query: 'neural network' }, 'Save this post']);
  assert.equal(SV.validate({ brand: 'ai', slides: [{ title: 'One' }] }).kind, 'image'); assert.equal(SV.validate({ kind: 'image', brand: 'ai', slides: [{ title: 'a', image: { source: 'ai', prompt: 'calm desk '.repeat(40) } }] }).slides[0].image.prompt.length <= 200, true);
  const sp = SPEC(); SV.validate({ ...sp, kind: undefined }); assert.equal(sp.kind, 'carousel', 'cagiranin tanimi degismez');
});

test('cikti klasoru: yalniz calisma alani/social altinda; ust dizine cikis yok; test modunda ve mevcut klasorde calismaz', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-social-'));
  for (const n of ['../../etc', '..\\..\\windows', 'a/b/c', '....', 'C:\\x']) { const t = SV.target(n, root); assert.equal(path.dirname(t.dir), path.join(root, 'social'), n); assert.match(t.rel, /^social\/[\p{L}\p{N} _-]+$/u, n); }
  assert.equal(SV.target('', root).rel, 'social/gorsel'); assert.equal(SV.target('My first carousel', root).rel, 'social/My-first-carousel');
  await assert.rejects(SV.create({ spec: SPEC() }, { root, testMode: true }), /SOCIAL_TEST_MODE/); assert.ok(!fs.existsSync(path.join(root, 'social')), 'test modunda hicbir sey yazilmaz');
  await assert.rejects(SV.create({ spec: SPEC({ kind: 'x' }) }, { root, testMode: false }), /SOCIAL_KIND_INVALID/);
  // Sahte alt surec: tanim stdin'den gider, sabit argumanlar; basarisiz yanit klasoru temizler
  const mk = reply => { const calls = []; const spawnImpl = (py, args, opts) => { const ch = new EventEmitter(); ch.stdout = new EventEmitter(); ch.stderr = new EventEmitter(); let buf = ''; ch.stdin = { write: b => { buf += b.toString('utf8'); }, end: () => setImmediate(() => { calls.push({ args, spec: JSON.parse(buf), env: opts.env }); ch.stdout.emit('data', Buffer.from(JSON.stringify(reply))); ch.emit('exit', 0); }) }; ch.kill = () => {}; return ch; }; return { calls, spawnImpl }; };
  const py = process.execPath, script = __filename;   // var olan herhangi iki dosya: gercekte calistirilmaz
  const ok = mk({ ok: true, files: ['slide-01.png', 'slide-02.png'], width: 1080, height: 1350, bytes: 1234 });
  const r = await SV.create({ spec: SPEC(), name: 'deneme' }, { root, testMode: false, spawnImpl: ok.spawnImpl, python: py, script });
  assert.deepEqual([r.state, r.folder, r.files, r.posted, r.local, r.width], ['created', 'social/deneme', ['social/deneme/slide-01.png', 'social/deneme/slide-02.png'], false, true, 1080]);
  assert.deepEqual(ok.calls[0].args.slice(0, 2), ['-u', script]); assert.equal(ok.calls[0].args[2], path.join(root, 'social', 'deneme')); assert.equal(ok.calls[0].spec.slides.length, 2); assert.ok(!('PEXELS_API_KEY' in ok.calls[0].env) && !('GEMINI_API_KEY' in ok.calls[0].env), 'alt surece gizli deger verilmez');
  const man = JSON.parse(fs.readFileSync(path.join(root, 'social', 'deneme', 'manifest.json'), 'utf8')); assert.deepEqual([man.version, man.brandName, man.posted, man.files.length], ['social-visuals/2', 'Mergen AI', false, 2]);
  await assert.rejects(SV.create({ spec: SPEC(), name: 'deneme' }, { root, testMode: false, spawnImpl: ok.spawnImpl, python: py, script }), /SOCIAL_TARGET_EXISTS/, 'ustune yazmaz');
  for (const bad of [{ ok: false, error: 'SOCIAL_RENDER_FAILED' }, { ok: true, files: ['slide-01.png'] }, 'cop']) { const b = mk(bad); await assert.rejects(SV.create({ spec: SPEC(), name: 'hata' }, { root, testMode: false, spawnImpl: b.spawnImpl, python: py, script })); assert.ok(!fs.existsSync(path.join(root, 'social', 'hata')), 'basarisiz uretim klasoru temizlenir'); }
  fs.rmSync(root, { recursive: true, force: true });
});

test('arac ve betik: yazma riskli (onay veya kalici izin), paylasim yok, ag yok; gercek uretim (Studio ortami varsa) PNG yazar', async t => {
  const { byName } = require('../services/core/tools'); const tool = byName.social_visual_create; assert.ok(tool); assert.equal(tool.risk, 'write'); assert.match(tool.description, /PAYLASIM YAPMAZ/);
  const c = require('../services/core/standing-approvals').classify('social_visual_create'); assert.deepEqual([c.grantable, c.irreversible], [true, false], 'yerel gorsel uretimi olagan sinif: kalici izin verilebilir');
  const py = src('studio/social_cards.py'); assert.doesNotMatch(py, /requests|socket|subprocess|schtasks|taskkill/); assert.match(py, /os\.environ\["STUDIO_PAUSE_LLM"\] = "0"/, 'yerel dil modelini durduran yol kullanilmaz'); assert.equal((py.match(/https?:\/\//g) || []).length, 1, 'tek dis adres: Pexels aramasi'); assert.match(py, /"ai":\s+\{"name": "Mergen AI"/); assert.match(py, /"crypto": \{"name": "Mergen Markets"/); assert.match(py, /"mergen": \{"name": "Mergen OS"/);
  const js = src('services/social-visuals.js').split('\n').filter(l => !l.trim().startsWith('//')).join('\n'); for (const bad of ['fetch(', 'instagram', 'youtube', 'requestApproval', '.upload(']) assert.ok(!js.includes(bad), bad);
  let venv = null; try { venv = require('../services/core/paths').venvPy('studio'); } catch (e) {} if (!venv || !fs.existsSync(venv)) { t.skip('Studio Python ortami yok'); return; }
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-social-real-'));
  const r = await SV.create({ spec: SPEC({ brand: 'mergen', format: 'story' }), name: 'real' }, { root, testMode: false }); assert.deepEqual([r.files.length, r.width, r.height], [2, 1080, 1920]);
  for (const f of r.files) { const b = fs.readFileSync(path.join(root, f)); assert.ok(b.length > 5000, f); assert.equal(b.slice(1, 4).toString('latin1'), 'PNG'); assert.equal(b.readUInt32BE(16), 1080); assert.equal(b.readUInt32BE(20), 1920); }
  fs.rmSync(root, { recursive: true, force: true });
});

test('slayt gorseli: stok / yapay zeka / dosya tanimlari; yol kacisi ve sinirlar; gizli deger yalniz stok istenince alt surece gider', () => {
  const one = image => SPEC({ kind: 'image', slides: [{ title: 'One idea', image }] }); const v = o => SV.validate(one(o)).slides[0].image;
  assert.deepEqual(v({ source: 'stock', query: 'city at night' }), { source: 'stock', query: 'city at night' }); assert.deepEqual(v({ source: 'ai', prompt: 'a calm desk with a laptop' }), { source: 'ai', prompt: 'a calm desk with a laptop' });
  assert.deepEqual(v({ source: 'file', path: 'attachments/photo.png' }), { source: 'file', path: 'attachments/photo.png' }); assert.deepEqual(SV.IMAGE_SOURCES, ['stock', 'ai', 'file']);
  for (const [o, c] of [[{ source: 'web', url: 'https://example.com/a.png' }, 'SOCIAL_IMAGE_INVALID'], [{ source: 'stock' }, 'SOCIAL_IMAGE_INVALID'], [{ source: 'stock', query: 'x', url: 'https://example.com' }, 'SOCIAL_IMAGE_INVALID'], [{ source: 'ai', prompt: '   ' }, 'SOCIAL_IMAGE_INVALID'],
    [{ source: 'file', path: '../secret.png' }, 'SOCIAL_IMAGE_PATH_REJECTED'], [{ source: 'file', path: 'C:\\Users\\x.png' }, 'SOCIAL_IMAGE_PATH_REJECTED'], [{ source: 'file', path: '/etc/x.png' }, 'SOCIAL_IMAGE_PATH_REJECTED'], [{ source: 'file', path: 'https://example.com/a.png' }, 'SOCIAL_IMAGE_PATH_REJECTED'],
    [{ source: 'file', path: 'attachments/notes.txt' }, 'SOCIAL_IMAGE_PATH_REJECTED'], [{ source: 'ai', prompt: 'guaranteed income chart going up' }, 'SOCIAL_CLAIM_REJECTED']]) assert.equal(code(() => SV.validate(one(o))), c, JSON.stringify(o));
  assert.equal(code(() => SV.validate(SPEC({ slides: Array(5).fill({ title: 'a slide', image: { source: 'ai', prompt: 'p' } }) }))), 'SOCIAL_AI_IMAGE_LIMIT', 'yerel yapay zeka gorseli en cok 4');
  // Dosya cozumleme: calisma alani icinde ve var olan dosya
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-social-img-')); fs.mkdirSync(path.join(root, 'attachments')); fs.writeFileSync(path.join(root, 'attachments', 'a.png'), Buffer.from('89504e470d0a1a0a', 'hex'));
  assert.equal(SV.resolveFile('attachments/a.png', root), fs.realpathSync(path.join(root, 'attachments', 'a.png'))); assert.equal(code(() => SV.resolveFile('attachments/yok.png', root)), 'SOCIAL_IMAGE_FILE_NOT_FOUND'); assert.equal(code(() => SV.resolveFile('attachments', root)), 'SOCIAL_IMAGE_FILE_INVALID');
  fs.rmSync(root, { recursive: true, force: true });
  // Ortam: Pexels anahtari yalniz stok gorselde; hicbir durumda baska gizli deger yok; yerel model durdurma kapali
  const keep = process.env.PEXELS_API_KEY, keepG = process.env.GEMINI_API_KEY; process.env.PEXELS_API_KEY = 'test-pexels-value'; process.env.GEMINI_API_KEY = 'test-gemini-value';
  try { const plain = SV.childEnvFor(SV.validate(SPEC())), stock = SV.childEnvFor(SV.validate(one({ source: 'stock', query: 'city' }))), ai = SV.childEnvFor(SV.validate(one({ source: 'ai', prompt: 'a desk' })));
    assert.deepEqual(['PEXELS_API_KEY' in plain, 'PEXELS_API_KEY' in ai, stock.PEXELS_API_KEY], [false, false, 'test-pexels-value']); for (const e of [plain, stock, ai]) { assert.ok(!('GEMINI_API_KEY' in e)); assert.equal(e.STUDIO_PAUSE_LLM, '0'); }
  } finally { if (keep === undefined) delete process.env.PEXELS_API_KEY; else process.env.PEXELS_API_KEY = keep; if (keepG === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = keepG; }
});

test('stok gorsel anahtari yoksa uretim baslamaz; dosya gorseliyle gercek uretim (Studio ortami varsa)', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-social-img2-')); const stock = SPEC({ kind: 'image', slides: [{ title: 'One idea', image: { source: 'stock', query: 'city' } }] });
  await assert.rejects(SV.create({ spec: stock, name: 's' }, { root, testMode: false, env: {}, python: process.execPath, script: __filename }), /SOCIAL_STOCK_KEY_MISSING/); assert.ok(!fs.existsSync(path.join(root, 'social', 's')));
  let venv = null; try { venv = require('../services/core/paths').venvPy('studio'); } catch (e) {} if (!venv || !fs.existsSync(venv)) { fs.rmSync(root, { recursive: true, force: true }); t.skip('Studio Python ortami yok'); return; }
  const first = await SV.create({ spec: SPEC({ kind: 'image', brand: 'explains', slides: [{ title: 'Source photo' }] }), name: 'src' }, { root, testMode: false }); fs.mkdirSync(path.join(root, 'attachments')); fs.copyFileSync(path.join(root, first.files[0]), path.join(root, 'attachments', 'photo.png'));
  const r = await SV.create({ spec: SPEC({ slides: [{ title: 'With a picture', image: { source: 'file', path: 'attachments/photo.png' } }, { title: 'Plain slide' }] }), name: 'with-image' }, { root, testMode: false });
  assert.deepEqual([r.files.length, r.images, r.aiGenerated], [2, [{ slide: 1, source: 'file' }], false]); const man = JSON.parse(fs.readFileSync(path.join(root, 'social', 'with-image', 'manifest.json'), 'utf8')); assert.equal(man.images.length, 1); assert.ok(!JSON.stringify(man).includes(root.replace(/\\/g, '\\\\')), 'manifest mutlak yol tasimaz');
  fs.rmSync(root, { recursive: true, force: true });
});
