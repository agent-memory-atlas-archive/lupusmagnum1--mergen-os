// P0 Foundation: model/lisans kaydi, politika simulasyonu (zorlama yok), sandbox yol guvenligi, fixture kokleri,
// GPU kira tasarimi ve edge-tts karar kaydi. Ag yok, model yok, surec yok; gecici dizin disinda yazma yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const R = require('../services/governance/model-registry');
const SP = require('../services/governance/sandbox-paths');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const clone = o => JSON.parse(JSON.stringify(o));

test('kayit semasi gecerli; enforcement false; zorunlu alanlar', () => {
  const reg = R.load(); const schema = R.loadSchema();
  assert.deepEqual(R.validate(reg, schema), []);
  assert.equal(reg.enforcement, false); assert.equal(R.ENFORCEMENT, false);
  assert.deepEqual(schema.properties.entries.items.required, ['name', 'kind', 'version', 'source', 'source_url_or_identifier', 'sha256', 'license', 'commercial_use', 'attribution', 'redistribution', 'output_restrictions', 'accepted_at', 'accepted_by', 'review_due', 'status', 'notes', 'used_by']);
});

test('mevcut bilesenler kayitli; yerel model dosyalari icin sha256 var; edge-tts unverified', () => {
  const reg = R.load(); const get = n => R.find(reg, n);
  for (const n of ['flux.1-schnell', 'flux.1-vae', 'clip-l-text-encoder', 't5-v1.1-xxl-encoder', 'stable-diffusion.cpp', 'kokoro-82m', 'kokoro-voices', 'kokoro-onnx', 'edge-tts', 'faster-whisper', 'phonemizer', 'espeak-ng', 'llama.cpp', 'qwen3.5-4b-q4-k-m', 'vosk', 'ffmpeg'])
    assert.ok(get(n), 'eksik: ' + n);
  for (const n of ['flux.1-schnell', 'flux.1-vae', 'clip-l-text-encoder', 't5-v1.1-xxl-encoder', 'stable-diffusion.cpp', 'kokoro-82m', 'kokoro-voices', 'qwen3.5-4b-q4-k-m']) assert.match(get(n).sha256, /^[0-9a-f]{64}$/, n);
  assert.equal(get('flux.1-schnell').license, 'Apache-2.0'); assert.equal(get('kokoro-82m').license, 'Apache-2.0');
  const e = get('edge-tts');
  assert.equal(e.status, 'unverified'); assert.equal(e.commercial_use, 'unverified'); assert.equal(e.kind, 'service');
  assert.match(e.notes, /BULUT: metin makineden çıkar/); assert.match(e.notes, /engellenmez\/kaldırılmaz\/yönlendirilmez/);
  assert.equal(get('qwen3.5-4b-q4-k-m').status, 'unverified', 'dosya kaynagi kayitli degil');
  for (const n of ['phonemizer', 'espeak-ng', 'ffmpeg']) assert.equal(get(n).commercial_use, 'conditional', n + ' GPL');
});

test('gelecek/degerlendirme ve yasakli girisler', () => {
  const reg = R.load(); const st = n => (R.find(reg, n) || {}).status;
  for (const n of ['chatterbox-multilingual', 'piper', 'lama', 'real-esrgan', 'rembg', 'u2net', 'isnet-dis', 'birefnet', 'python-docx', 'openpyxl', 'pandas', 'python-pptx', 'pypdf', 'pdfplumber', 'libreoffice-uno']) assert.equal(st(n), 'evaluate', n);
  for (const n of ['xtts-v2', 'f5-tts', 'fish-speech-openaudio', 'flux.1-dev-family', 'bria-rmbg', 'pymupdf', 'open-interpreter']) assert.equal(st(n), 'prohibited', n);
  assert.match(R.find(reg, 'chatterbox-multilingual').output_restrictions, /PerTh/);
  assert.deepEqual(R.summary(reg), { approved: 20, unverified: 3, evaluate: 15, prohibited: 7 });
});

test('dogrulayici hatali kayitlari yakalar', () => {
  const ok = R.load(); const bad = mut => { const r = clone(ok); mut(r); return R.validate(r); };
  assert.ok(bad(r => { delete r.entries[0].license; }).some(e => /zorunlu alan eksik: license/.test(e)));
  assert.ok(bad(r => { r.entries[0].extra = 1; }).some(e => /bilinmeyen alan: extra/.test(e)));
  assert.ok(bad(r => { r.entries[0].sha256 = 'abc'; }).some(e => /sha256/.test(e)));
  assert.ok(bad(r => { r.entries[0].status = 'live'; }).some(e => /izinli degil/.test(e)));
  assert.ok(bad(r => { r.enforcement = true; }).length > 0);
  assert.ok(bad(r => { r.entries[1].name = r.entries[0].name; }).some(e => /yinelenen ad/.test(e)));
  assert.ok(bad(r => { r.entries[0].accepted_by = null; }).some(e => /accepted_at\/accepted_by zorunlu/.test(e)));
  assert.ok(bad(r => { const e = r.entries.find(x => x.status === 'unverified'); e.accepted_at = '2026-10-02'; }).some(e => /yalniz approved/.test(e)));
  assert.ok(bad(r => { const e = r.entries.find(x => x.status === 'prohibited'); e.commercial_use = 'yes'; }).some(e => /prohibited/.test(e)));
});

test('politika simulasyonu: bilinmeyen/onaysiz/yasakli engellenir; hicbiri zorlanmaz', () => {
  const reg = R.load(); const d = (n, p) => R.simulateUse(reg, n, p);
  assert.equal(d('unknown-model', 'local-dev').decision, 'block');
  assert.equal(d('edge-tts', 'publish').decision, 'block'); assert.equal(d('edge-tts', 'local-dev').decision, 'allow-with-warning');
  assert.equal(d('flux.1-dev-family', 'local-dev').decision, 'block'); assert.equal(d('chatterbox-multilingual', 'local-dev').decision, 'block');
  assert.equal(d('flux.1-schnell', 'publish').decision, 'allow'); assert.equal(d('phonemizer', 'distribute').decision, 'review');
  assert.equal(d('kokoro-82m', 'bogus').decision, 'block');
  for (const n of ['edge-tts', 'flux.1-schnell', 'nope']) assert.equal(d(n, 'publish').enforced, false);
});

test('canli hatta zorlama yok: hicbir calisma zamani modulu yardimcilari cagirmaz', () => {
  const files = []; const walk = d => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (!['node_modules', 'governance', '.venv', '__pycache__'].includes(e.name)) walk(p); } else if (/\.(js|py|html)$/.test(e.name)) files.push(p); } };
  for (const d of ['services', 'studio', 'sidecars', 'apps', 'skills']) walk(d); files.push('app.js');
  const hits = files.filter(f => /model-registry|services\/governance|sandbox-paths/.test(rd(f)));
  assert.deepEqual(hits, []);
});

test('sandbox kokleri, fixture README ve politika mevcut', () => {
  for (const k of ['voice', 'image', 'doc']) assert.ok(fs.existsSync(path.join(ROOT, 'workspace', k + '-sandbox', '.gitkeep')), k);
  for (const k of ['voice', 'image', 'docs']) { const s = rd(`tests/fixtures/${k}/README.md`); assert.match(s, /sentetik ve lisanssız/); assert.match(s, /indirilmiş örnek \*\*yok\*\*/); }
  assert.ok(fs.existsSync(path.join(ROOT, 'docs', 'SANDBOX-AND-FIXTURE-POLICY.md')));
  assert.deepEqual(SP.KINDS, ['voice', 'image', 'doc']);
});

test('yol guvenligi: kacis girisimleri reddedilir; gecerli yol is kokunde kalir', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mergen-sbx-'));
  try {
    const ok = SP.resolveInJob('image', 'job-001', 'out/frame.png', { root });
    assert.equal(ok, path.join(root, 'image-sandbox', 'job-001', 'out', 'frame.png'));
    for (const bad of ['../job-002/x.png', 'a/../../x', '..', '/etc/passwd', 'C:\\Windows\\x', 'c:x', '\\\\server\\share\\x', '//server/x', 'a\0b', '', '  '])
      assert.throws(() => SP.resolveInJob('image', 'job-001', bad, { root }), /reddedildi|Gecersiz|Bos yol/, JSON.stringify(bad));
    for (const id of ['', 'A-UPPER', '../x', 'ab', 'a/b', '-lead', 'x'.repeat(65)]) assert.throws(() => SP.jobRoot('voice', id, { root }), /Gecersiz is kimligi/, id);
    assert.throws(() => SP.sandboxRoot('video', { root }), /Bilinmeyen sandbox turu/);
    // Is izolasyonu: iki isin kokleri ayri; biri digerine goreli yolla ulasamaz
    const a = SP.jobRoot('doc', 'job-a1', { root }), b = SP.jobRoot('doc', 'job-b1', { root });
    assert.notEqual(a, b); assert.ok(!b.startsWith(a + path.sep));
    assert.throws(() => SP.resolveInJob('doc', 'job-a1', '../job-b1/secret.txt', { root }));
    // Turler arasi izolasyon
    assert.ok(!SP.resolveInJob('voice', 'job-a1', 'x.wav', { root }).includes('doc-sandbox'));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('dis eylem yok: yonetisim yardimcilari ag/surec/yazma kullanmaz', () => {
  for (const f of ['services/governance/model-registry.js', 'services/governance/sandbox-paths.js']) {
    const s = rd(f).replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(s, /require\(['"](https?|net|tls|dgram|child_process|worker_threads)['"]\)/, f);
    assert.doesNotMatch(s, /\bfetch\(|\bexec(Sync|File)?\(|\bspawn\(|writeFile|appendFile|unlink|rmSync|rmdir|renameSync|mkdir/, f);
  }
});

test('GPU kira: yalniz tasarim; mevcut schtasks/taskkill davranisi degismedi; calisma zamani modulu yok', () => {
  const g = rd('docs/GPU-LEASE-DESIGN.md');
  for (const k of ['yalnızca tasarım', 'Tek ağır kiracı', 'llama-server', 'FLUX', 'Chatterbox', 'Real-ESRGAN', 'acquire', 'release', 'Öncelik sınıfları', 'Zaman aşımı', 'İptal', 'Bayat kilit kurtarma', 'Adalet', 'CPU yedeği', 'Gözlemlenebilirlik', 'Test çiftleri', 'Süreç öldürme yok', 'Geçiş planı', 'Geri alma', 'açık kullanıcı onayı'])
    assert.ok(g.includes(k), k);
  const st = rd('studio/studio.py');
  assert.match(st, /subprocess\.run\(\["schtasks", "\/End", "\/TN", "Mergen Yerel Model"\]/);
  assert.match(st, /subprocess\.run\(\["taskkill", "\/F", "\/IM", "llama-server\.exe"\]/);
  assert.match(st, /subprocess\.run\(\["schtasks", "\/Run", "\/TN", "Mergen Yerel Model"\]/);
  const svc = []; const walk = d => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { if (e.isDirectory()) walk(path.join(d, e.name)); else svc.push(e.name); } }; walk('services');
  assert.ok(!svc.some(n => /gpu[-_]?lease/i.test(n)), 'calisma zamani GPU kira modulu yok');
});

test('edge-tts karar kaydi: secenekler ve ayri onay; mevcut yollar degismedi', () => {
  const d = rd('docs/EDGE-TTS-DECISION-RECORD.md');
  for (const k of ['A — Yalnız geliştirme için izin', 'B — Video/yayın engeli', 'C — Tam kapatma', 'metin makineden çıkar', 'ayrı ve açık kullanıcı onayı', 'Karar verildi: B — Video / publish / export block', 'hukuki görüş değildir']) assert.ok(d.includes(k), k);
  // Dilim 2: karar B canli yollarda zorlaniyor; edge-tts cagri kodu kaldirildi
  assert.doesNotMatch(rd('app.js'), /edge_tts|execFile\(py/, 'app.js edge-tts yedegi kaldirildi'); assert.match(rd('app.js'), /voiceGate\.synthesize\(t, lang \|\| guessLang\(t\), ctx\)/);
  assert.doesNotMatch(rd('studio/studio.py'), /import edge_tts|edge_tts\.Communicate/); assert.match(rd('studio/studio.py'), /raise RuntimeError\(EDGE_TTS_BLOCK\)/);
  assert.doesNotMatch(rd('studio/voice.py'), /import[^\n]*edge_tts|edge_tts\.Communicate|FALLBACK_VOICE/); assert.match(rd('studio/voice.py'), /raise RuntimeError\("VOICE_LOCALE_NOT_SUPPORTED"\)/);
});
