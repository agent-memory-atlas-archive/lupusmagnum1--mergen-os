// Faz 1A / dilim 1: cumle/parca planlayici, deterministik onizleme cache anahtari ve telaffuz sozlugu sozlesmesi. Ag/dosya yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../services/voice/chunker');
const CK = require('../services/voice/cache-key');
const PD = require('../services/voice/pronunciation');

const texts = r => r.chunks.map(c => c.text);
const invariants = (text, r, max) => {
  assert.equal(r.ok, true, r.code); assert.equal(r.complete, true); assert.equal(r.version, 'chunker/1');
  r.chunks.forEach((c, i) => { assert.equal(c.index, i); assert.equal(text.slice(c.start, c.end), c.text, 'kaynak araligi ozgun metinle ayni'); assert.ok(c.text.trim().length > 0, 'bos parca yok'); assert.ok(c.length <= max, 'sinir'); if (i) assert.ok(c.start >= r.chunks[i - 1].end, 'sirali, cakismasiz'); });
  assert.equal(r.chunks.map(c => c.text).join('').replace(/\s/gu, ''), text.replace(/\s/gu, ''), 'sessiz kirpma yok: bosluk disi tum karakterler korunur');
};

test('varsayilanlar testle sabit; gecersiz girdi fail-closed', () => {
  assert.equal(K.DEFAULT_MAX, 220); assert.equal(K.MAX_CHUNKS, 64); assert.equal(K.CHUNKER_VERSION, 'chunker/1');
  assert.equal(K.planChunks(5).code, 'CHUNK_TEXT_INVALID'); for (const m of [0, 19, 1001, 50.5, '80', null]) assert.equal(K.planChunks('x', { maxLen: m }).code, 'CHUNK_MAXLEN_INVALID', String(m));
  const empty = K.planChunks('   \n '); assert.equal(empty.ok, true); assert.deepEqual(empty.chunks, []);
  assert.equal(K.planChunks('Tek cümle.').maxLen, 220);
});

test('Turkce: kisaltma, ondalik ve saat bolunmez; cumle sonu oncelikli', () => {
  const t = "Merhaba Yasin. Bugün hava çok güzel, değil mi? Dr. Ayşe Hanım saat 14.30'da gelecek. Toplam 3.14 puan aldık vb. şeyler oldu. Bitti!";
  const r = K.planChunks(t, { locale: 'tr-TR', maxLen: 60 }); invariants(t, r, 60);
  assert.deepEqual(texts(r), ['Merhaba Yasin. Bugün hava çok güzel, değil mi?', "Dr. Ayşe Hanım saat 14.30'da gelecek.", 'Toplam 3.14 puan aldık vb. şeyler oldu. Bitti!']);
  assert.ok(r.chunks.every(c => c.boundary === 'sentence')); assert.deepEqual(r.warnings, []);
  const n = 'Liste: 1. madde burada. 2. madde orada. Yıl 2025. Sonraki cümle.'; const rn = K.planChunks(n, { locale: 'tr', maxLen: 30 }); invariants(n, rn, 30);
  assert.ok(texts(rn).some(x => x.includes('1. madde')), 'sira numarasi ayrilmaz'); assert.ok(!texts(rn).some(x => /^madde/.test(x)));
});

test('Ingilizce: URL, e-posta, para, kisaltma ve coklu noktalama', () => {
  const t = 'Hello there. Mr. Smith paid $3.50 at 5 p.m. yesterday, e.g. for coffee. Visit https://example.com/a.b?c=1 or mail bob@example.org. Is that OK?! Yes... fine.';
  const r = K.planChunks(t, { locale: 'en', maxLen: 60 }); invariants(t, r, 60);
  assert.deepEqual(texts(r), ['Hello there.', 'Mr. Smith paid $3.50 at 5 p.m. yesterday, e.g. for coffee.', 'Visit https://example.com/a.b?c=1 or mail bob@example.org.', 'Is that OK?! Yes... fine.']);
  for (const whole of ['https://example.com/a.b?c=1', 'bob@example.org', '$3.50', 'p.m.', 'e.g.']) assert.equal(texts(r).filter(x => x.includes(whole)).length, 1, whole);
});

test('Arapca RTL, CJK ve emoji bozulmaz; grapheme kumesi bolunmez', () => {
  const ar = 'مرحبا بالعالم. كيف حالك اليوم؟ أنا بخير، شكرا لك! هذا اختبار ٣٫١٤ للنص العربي.';
  const ra = K.planChunks(ar, { locale: 'ar', maxLen: 40 }); invariants(ar, ra, 40);
  assert.deepEqual(texts(ra), ['مرحبا بالعالم. كيف حالك اليوم؟', 'أنا بخير، شكرا لك!', 'هذا اختبار ٣٫١٤ للنص العربي.']);
  const zh = '你好。世界很大！我们走吧？好的'; const rz = K.planChunks(zh, { locale: 'zh-CN', maxLen: 20 }); invariants(zh, rz, 20); assert.equal(rz.chunks.length, 1);
  const rz2 = K.planChunks('你好。'.repeat(12), { locale: 'zh-CN', maxLen: 20 }); assert.equal(rz2.ok, true); assert.ok(rz2.chunks.length >= 2 && rz2.chunks.every(c => c.text.endsWith('。')), 'CJK cumle sonu bosluksuz taninir');
  const em = 'Harika! 🎉🎉 Devam edelim 👩‍👩‍👧‍👦 aile emojisi burada. Son cümle 🚀'; const re = K.planChunks(em, { locale: 'tr', maxLen: 30 }); invariants(em, re, 30);
  const fam = '👩‍👩‍👧‍👦'; assert.equal(texts(re).join(' ').split(fam).length - 1, 1, 'aile emojisi tek parca');
  const only = fam.repeat(8); const ro = K.planChunks(only, { locale: 'en', maxLen: 20 }); invariants(only, ro, 20);
  assert.ok(ro.chunks.every(c => c.text === fam && c.boundary === 'hard'), 'ZWJ dizisi ortadan bolunmedi'); assert.equal(ro.warnings[0].code, 'CHUNK_HARD_SPLIT');
});

test('uzun cumle: once yan cumle, sonra bosluk; kelime ortasi yalniz son care ve acik metadata ile', () => {
  const t = 'Bu çok uzun bir cümledir, içinde birçok virgül vardır, ayrıca noktalı virgül de bulunur; bu yüzden yan cümlelere bölünmelidir ve hiçbir kelime ortadan kesilmemelidir çünkü bu son çaredir';
  const r = K.planChunks(t, { locale: 'tr', maxLen: 50 }); invariants(t, r, 50);
  assert.deepEqual(r.chunks.map(c => c.boundary), ['clause', 'clause', 'clause', 'space', 'space']); assert.deepEqual(r.warnings, []);
  for (const c of r.chunks) { assert.ok(c.end === t.length || /\s/.test(t[c.end]), 'parca kelime sinirinda biter: ' + c.text); }
  const long = 'Kısa giriş. ' + 'x'.repeat(95) + ' son.'; const rl = K.planChunks(long, { locale: 'tr', maxLen: 40 }); invariants(long, rl, 40);
  assert.deepEqual(rl.chunks.map(c => c.boundary), ['sentence', 'hard', 'hard', 'hard', 'space']); assert.deepEqual(rl.warnings, [{ code: 'CHUNK_HARD_SPLIT', start: 12, end: 107, length: 95 }]);
  const strict = K.planChunks(long, { locale: 'tr', maxLen: 40, onOversizeToken: 'error' }); assert.equal(strict.ok, false); assert.equal(strict.code, 'CHUNK_TOKEN_TOO_LONG'); assert.deepEqual(strict.chunks, []);
});

test('uzun metin: sinir asilirsa hata (sessiz kirpma yok); cikti kararli ve metni degistirmez', () => {
  const big = 'Kelime. '.repeat(400); const r = K.planChunks(big, { maxLen: 20 }); assert.equal(r.ok, false); assert.equal(r.code, 'CHUNK_LIMIT_EXCEEDED'); assert.deepEqual(r.chunks, []); assert.equal(r.needed, 200);
  const t = 'Birinci paragraf.\n\nİkinci paragraf başlığı\n\nÜçüncü. ' + 'Orta uzunlukta bir cümle daha buraya eklenir. '.repeat(20); const copy = String(t);
  const a = K.planChunks(t, { locale: 'tr' }), b = K.planChunks(t, { locale: 'tr' }); invariants(t, a, 220);
  assert.deepEqual(a, b, 'deterministik'); assert.equal(t, copy); assert.deepEqual(texts(a).slice(0, 2), ['Birinci paragraf.', 'İkinci paragraf başlığı'], 'paragraf sinirinda birlestirme yok');
  assert.equal(K.normalizeForSpeech('  Merhaba \n\t dünya\u200f  '), 'Merhaba dünya');
});

const key = (o = {}) => ({ provider: 'edge_tts', providerVersion: 'v1', voice: 'tr-TR-AhmetNeural', locale: 'tr-TR', text: 'Merhaba dünya.', rate: 1, pitch: 0, format: 'mp3-24k', policyVersion: 'voice-policy/1', chunkerVersion: 'chunker/1', pronunciationVersion: 'pd-none', ...o });

test('cache anahtari: deterministik; ilgili her alan degisince degisir; gizli/oturum/kullanici/zaman etkisiz', () => {
  const k = CK.computeKey(key()); assert.match(k, /^vp1-[0-9a-f]{64}$/); assert.equal(CK.computeKey(key()), k); assert.equal(CK.computeKey(JSON.parse(JSON.stringify(key()))), k);
  const changes = { provider: 'fake_test', providerVersion: 'v2', voice: 'tr-TR-EmelNeural', locale: 'tr', text: 'Merhaba dünya!', rate: 1.05, pitch: 1, format: 'wav-24k', policyVersion: 'voice-policy/3', chunkerVersion: 'chunker/2', pronunciationVersion: 'pd-abc' };
  assert.deepEqual(Object.keys(changes).sort(), [...CK.KEY_FIELDS].sort(), 'her anahtar alani test edilir');
  const seen = new Set([k]); for (const [f, v] of Object.entries(changes)) { const k2 = CK.computeKey(key({ [f]: v })); assert.notEqual(k2, k, f); assert.ok(!seen.has(k2), f); seen.add(k2); }
  for (const extra of [{ apiKey: 'x' }, { cookie: 'c' }, { authorization: 'Bearer z' }, { userId: 'u1' }, { sessionId: 's-123' }, { workspacePath: 'E:/x' }, { timestamp: 123 }, { requestId: 'vr_1' }, { createdAt: 9 }]) assert.equal(CK.computeKey(key(extra)), k, JSON.stringify(Object.keys(extra)));
  assert.equal(CK.computeKey(key({ text: '  Merhaba   dünya. ' })), k, 'bosluk normalizasyonu'); assert.equal(CK.computeKey(key({ rate: 1.0000001 })), k);
  for (const f of CK.REQUIRED) assert.throws(() => CK.computeKey(key({ [f]: undefined })), new RegExp('VOICE_CACHE_FIELD_(REQUIRED|INVALID):' + f), f);
  assert.throws(() => CK.computeKey(key({ voice: 'a b' })), /FIELD_INVALID:voice/); assert.throws(() => CK.computeKey(key({ rate: '1' })), /FIELD_INVALID:rate/); assert.throws(() => CK.computeKey(null), /INPUT_INVALID/);
});

test('cache metadata: yalniz gecici onizleme kapsami; export/publish yeniden kullanimi yasak; TTL', () => {
  const m = CK.metadata(key(), { now: 1000 }); assert.equal(m.scope, 'temporary_preview'); assert.equal(m.persistent, false); assert.equal(m.exportable, false); assert.equal(m.expiresAt, 1000 + CK.TTL_MS); assert.equal(CK.TTL_MS, 600000);
  assert.equal(CK.metadata(key(), { now: 5000 }).key, m.key, 'zaman anahtara girmez');
  assert.deepEqual(CK.assertUse(m, 'explicit_user_hud_preview', { now: 2000 }), { allowed: true, code: 'VOICE_CACHE_OK' });
  for (const ctx of ['export_audio', 'export_video', 'publish', 'video_render', 'upload', 'scheduled_workflow', 'background_response', 'internal_test', undefined, '']) assert.deepEqual(CK.assertUse(m, ctx, { now: 2000 }), { allowed: false, code: 'VOICE_CACHE_REUSE_BLOCKED' }, String(ctx));
  assert.equal(CK.assertUse(m, 'explicit_user_hud_preview', { now: 1000 + CK.TTL_MS }).code, 'VOICE_CACHE_EXPIRED'); assert.equal(CK.assertUse({ ...m, scope: 'export' }, 'explicit_user_hud_preview').code, 'VOICE_CACHE_SCOPE_BLOCKED'); assert.equal(CK.assertUse(null, 'explicit_user_hud_preview').code, 'VOICE_CACHE_SCOPE_BLOCKED');
  assert.equal(CK.CLEANUP_PLAN.persistent, false); assert.equal(CK.CLEANUP_PLAN.onPlaybackEnd, 'delete'); assert.equal(CK.CLEANUP_PLAN.onStartup, 'delete-all');
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'services', 'voice', 'cache-key.js'), 'utf8'); assert.doesNotMatch(src, /require\(\s*['"](node:)?(fs|os|path)['"]/, 'bu dilimde medya dosyasi yazan kod yok');
});

const entry = (o = {}) => ({ id: 'mergen-tr', locale: 'tr', match: 'exact', term: 'Mergen', say: 'Mer-gen', source: { kind: 'user', ref: 'fixture' }, status: 'approved', ...o });
const dict = (...entries) => ({ schema: 'mergen.voice.pronunciation/1', entries });

test('telaffuz sozlugu: locale kapsamli, yalniz onayli girisler, duz metin eslesme; metin degismez; anahtar surumu etkilenir', () => {
  const d = dict(entry(), entry({ id: 'sql-tr', term: 'sql', say: 'es-kü-el', match: 'normalized' }), entry({ id: 'pending-tr', term: 'HUD', say: 'had', status: 'pending' }), entry({ id: 'api-en', locale: 'en', term: 'API', say: 'A P I' }));
  assert.deepEqual(PD.validate(d), { ok: true, errors: [] });
  const text = 'Mergen ve SQL; Mergenler ve HUD, API.'; const r = PD.resolve(text, 'tr-TR', d);
  assert.equal(r.original, text); assert.equal(r.spoken, 'Mer-gen ve es-kü-el; Mergenler ve HUD, API.');
  assert.deepEqual(r.applied, [{ id: 'mergen-tr', start: 0, end: 6 }, { id: 'sql-tr', start: 10, end: 13 }], 'tam kelime; bekleyen ve baska locale uygulanmaz');
  assert.match(r.version, /^pd-[0-9a-f]{16}$/); assert.equal(PD.resolve(text, 'ar', d).version, 'pd-none'); assert.equal(PD.resolve(text, 'ar', d).spoken, text);
  assert.equal(PD.resolve(text, 'en', d).spoken, 'Mergen ve SQL; Mergenler ve HUD, A P I.');
  assert.equal(PD.resolve('mergen', 'tr', d).spoken, 'mergen', 'exact buyuk/kucuk harf duyarli');
  // Cache: sozluk surumu ve konusulan metin anahtari degistirir
  const k0 = CK.computeKey(key({ text: text })), k1 = CK.computeKey(key({ text: r.spoken, pronunciationVersion: r.version })); assert.notEqual(k0, k1);
  const r2 = PD.resolve(text, 'tr-TR', dict(entry({ say: 'Mergén' }))); assert.notEqual(r2.version, r.version);
  // En uzun eslesme once, cakisma yok
  const o = PD.resolve('New York City', 'en', dict(entry({ id: 'ny', locale: 'en', term: 'New York', say: 'Nu York' }), entry({ id: 'nyc', locale: 'en', term: 'New York City', say: 'N Y C' }))); assert.equal(o.spoken, 'N Y C'); assert.deepEqual(o.applied.map(a => a.id), ['nyc']);
});

test('telaffuz sozlugu: global gecersiz kilma, kod, isaretleme, URL ve bilinmeyen alan reddedilir; gecersiz sozluk uygulanmaz', () => {
  const bad = o => PD.validate(dict(entry(o))).errors.map(e => e.split('@')[0]);
  assert.deepEqual(bad({ locale: '*' }), ['PRONUNCIATION_LOCALE_REQUIRED']); assert.deepEqual(bad({ locale: '' }), ['PRONUNCIATION_LOCALE_REQUIRED']); assert.deepEqual(bad({ locale: undefined }), ['PRONUNCIATION_LOCALE_REQUIRED']);
  for (const say of ['<phoneme>x</phoneme>', 'http://x.example/a', 'www.x.example', '${process.exit()}', 'a`b', 'javascript:alert(1)', 'x'.repeat(129), '', 'line\nbreak', 'back\\slash']) assert.ok(bad({ say }).includes('PRONUNCIATION_SAY_INVALID'), JSON.stringify(say));
  for (const term of ['(a+)+', '', 'x'.repeat(65)]) { const e = bad({ term }); if (term === '(a+)+') assert.deepEqual(e, [], 'regex karakterleri duz metin sayilir'); else assert.ok(e.includes('PRONUNCIATION_TERM_INVALID')); }
  assert.deepEqual(bad({ match: 'regex' }), ['PRONUNCIATION_MATCH_INVALID']); assert.deepEqual(bad({ status: 'auto' }), ['PRONUNCIATION_STATUS_INVALID']); assert.deepEqual(bad({ source: { kind: 'web', ref: 'x' } }), ['PRONUNCIATION_SOURCE_INVALID']);
  assert.deepEqual(bad({ source: undefined }), ['PRONUNCIATION_SOURCE_INVALID']); assert.deepEqual(bad({ run: 'code' }), ['PRONUNCIATION_UNKNOWN_FIELD']); assert.deepEqual(bad({ id: 'Bad ID' }), ['PRONUNCIATION_ID_INVALID']);
  assert.ok(PD.validate(dict(entry(), entry())).errors[0].startsWith('PRONUNCIATION_ID_INVALID'), 'yinelenen kimlik');
  assert.deepEqual(PD.validate({ schema: 'x', entries: [] }).errors, ['PRONUNCIATION_SCHEMA_INVALID']); assert.deepEqual(PD.validate(null).errors, ['PRONUNCIATION_SCHEMA_INVALID']);
  const r = PD.resolve('Mergen', 'tr', dict(entry({ say: '<x>' }))); assert.equal(r.ok, false); assert.equal(r.spoken, 'Mergen'); assert.deepEqual(r.applied, []);
  // Patolojik girdi dogrusal surede: regex kullanilmiyor
  const t0 = Date.now(); PD.resolve('a'.repeat(20000) + '!', 'en', dict(entry({ id: 'aa', locale: 'en', term: 'a'.repeat(60), say: 'x' }))); assert.ok(Date.now() - t0 < 2000);
});
