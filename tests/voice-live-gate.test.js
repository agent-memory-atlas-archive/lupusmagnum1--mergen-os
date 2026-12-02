// Faz 1A / dilim 2: canli ses kapisi, onayli yerel Kokoro onizleme adaptoru ve HUD sunucu entegrasyonu.
// Gercek Kokoro/ag/edge-tts YOK: adaptore sahte fetch verilir. Gecici DB; dosya yazimi ve alt surec sayaclari izlenir.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const cp = require('child_process');
const K = require('../services/voice/kokoro-adapter');
const KM = require('../services/voice/kokoro-manifest');
const { createVoiceGate, PREVIEW_LIMITS } = require('../services/voice/preview');
const CK = require('../services/voice/cache-key');
const P = require('../services/voice/policy');
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

// Sentetik PCM16 mono WAV (sessizlik)
const wav = (seconds = 0.5, sr = 24000) => { const n = Math.round(seconds * sr) * 2; const b = Buffer.alloc(44 + n); b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n, 40); return b; };
// Sahte yerel Kokoro sunucusu (fetch taklidi)
function fakeKokoro(o = {}) {
  const calls = [];
  const impl = async (url, init = {}) => {
    const u = new URL(url); calls.push({ host: u.host, path: u.pathname, method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : null });
    if (o.down) throw new TypeError('fetch failed');
    if (o.delay) await new Promise((res, rej) => { const t = setTimeout(res, o.delay); if (init.signal) init.signal.addEventListener('abort', () => { clearTimeout(t); rej(Object.assign(new Error('aborted'), { name: 'AbortError' })); }, { once: true }); });
    if (u.pathname === '/health') return new Response(JSON.stringify(o.health || { ok: true, provider: 'kokoro_local', model: 'Kokoro-82M', version: 'kokoro-v1.0', model_verified: true }), { status: o.healthStatus || 200 });
    if (o.status) return new Response(JSON.stringify({ error: 'x' }), { status: o.status });
    return new Response(o.body || wav(o.seconds || 0.5), { status: 200, headers: { 'Content-Type': 'audio/wav' } });
  };
  return { impl, calls, tts: () => calls.filter(c => c.path === '/tts') };
}
const mk = (o = {}, a = {}) => { const k = fakeKokoro(o); const logs = []; const gate = createVoiceGate({ adapter: K.createKokoroAdapter({ fetchImpl: k.impl, ...a }), log: m => logs.push(m) }); return { k, gate, logs }; };
const CTX = (o = {}) => ({ source: 'hud_preview', useContext: 'explicit_user_hud_preview', explicitUserIntent: true, sessionId: 'hud-local', locale: 'en-US', ...o });
const code = async p => { try { await p; return 'NO_ERROR'; } catch (e) { return e.code || ('ERR:' + e.message); } };

// Yedek/kalici yazim olmadiginin kaniti: alt surec ve dosya yazimi sayaclari
const spy = { proc: 0, write: 0 }; const orig = {};
for (const k of ['execFile', 'exec', 'spawn', 'execFileSync', 'spawnSync']) { orig[k] = cp[k]; cp[k] = (...a) => { spy.proc++; return orig[k](...a); }; }
for (const k of ['writeFileSync', 'writeFile', 'appendFileSync', 'createWriteStream']) { orig['fs_' + k] = fs[k]; fs[k] = (...a) => { if (!String(a[0]).includes(os.tmpdir())) spy.write++; return orig['fs_' + k](...a); }; }

test('adaptor: yalniz yerel uc nokta; WAV ayristirma/birlestirme; saglik durumu (dogrulanmamis model = kullanilamaz)', async () => {
  for (const bad of ['http://example.com:8769', 'https://127.0.0.1:8769', 'http://10.0.0.5:8769', 'http://speech.platform.bing.com', 'not a url', 'ftp://127.0.0.1']) assert.throws(() => K.createKokoroAdapter({ url: bad }), /VOICE_TRANSPORT_NOT_CONNECTED/, bad);
  assert.equal(K.createKokoroAdapter({ url: 'http://localhost:8769' }).origin, 'http://localhost:8769'); assert.equal(K.DEFAULT_URL, 'http://127.0.0.1:8769');
  const i = K.parseWav(wav(1)); assert.equal(i.sampleRate, 24000); assert.equal(Math.round(i.seconds * 100), 100);
  const c = K.concatWav([wav(0.5), wav(0.25)]); assert.equal(Math.round(c.seconds * 100), 75); assert.equal(K.parseWav(c.wav).dataBytes, 36000);
  for (const bad of [Buffer.from('nope'), Buffer.alloc(60), Buffer.from('<html>error</html>'.repeat(5))]) assert.throws(() => K.parseWav(bad), /VOICE_INVALID_RESPONSE/);
  assert.throws(() => K.concatWav([wav(0.1, 24000), wav(0.1, 16000)]), /VOICE_INVALID_RESPONSE/);
  const h = async o => (await K.createKokoroAdapter({ fetchImpl: fakeKokoro(o).impl }).health());
  assert.deepEqual(await h({}), { available: true, code: 'VOICE_PROVIDER_AVAILABLE', model: 'Kokoro-82M', version: 'kokoro-v1.0' });
  assert.equal((await h({ health: { ok: true, provider: 'kokoro_local', model_verified: false } })).code, 'VOICE_MODEL_UNVERIFIED');
  assert.equal((await h({ health: { ok: true, provider: 'other' } })).available, false); assert.equal((await h({ down: true })).code, 'VOICE_TRANSPORT_NOT_CONNECTED'); assert.equal((await h({ healthStatus: 500 })).available, false);
});

test('izinli yol: acik niyet + etkilesimli oturum -> gecici WAV; yalniz yerel /tts; metadata gecici; metin loglanmaz; temizlik', async () => {
  const { k, gate, logs } = mk(); const text = 'Hello there. This is a short preview of the local voice.';
  const out = await gate.synthesize(text, 'en', CTX());
  assert.ok(Buffer.isBuffer(out)); assert.equal(out.mime, 'audio/wav'); assert.equal(K.parseWav(out).sampleRate, 24000);
  assert.deepEqual({ ...out.voice, requestId: 'x', cacheKey: 'x', seconds: 0 }, { provider: 'kokoro_local', locale: 'en-US', voiceId: 'am_michael', context: 'explicit_user_hud_preview', temporary: true, persistent: false, exportable: false, seconds: 0, chunks: 1, requestId: 'x', cacheKey: 'x', scope: 'temporary_preview', policyVersion: 'voice-policy/3' });
  assert.match(out.voice.cacheKey, /^vp1-[0-9a-f]{64}$/); assert.ok(out.voice.seconds > 0);
  assert.deepEqual(k.calls.map(c => c.host + c.path + ':' + c.method), ['127.0.0.1:8769/tts:POST']); assert.equal(k.calls[0].body.text, text); assert.equal(k.calls[0].body.locale, 'en-US'); assert.equal(k.calls[0].body.voice, 'am_michael'); assert.equal(k.calls[0].body.context, 'explicit_user_hud_preview');
  assert.equal(gate.queue.state('hud-local'), 'idle'); assert.equal(gate.queue.sessions.size, 0, 'kuyrukta ses kopyasi kalmadi');
  const dump = JSON.stringify(gate.sink.events()) + logs.join('\n'); assert.ok(!dump.includes('Hello there'), 'metin loglanmadi'); assert.ok(!dump.includes('hud-local'), 'ham oturum kimligi telemetride yok');
  assert.match(logs[logs.length - 1], /^\[VOICE\] VOICE_PREVIEW_OK provider=kokoro_local ctx=explicit_user_hud_preview len=\d+ hash=[0-9a-f]{16} policy=voice-policy\/3$/);
  // Parca sinirlari: 400 karaktere kadar, en fazla 4 parca; her parca icin bir yerel cagri
  const m2 = mk(); const long = 'This sentence is here to fill the preview with ordinary words. '.repeat(6).trim(); assert.ok(long.length <= 400);
  const o2 = await m2.gate.synthesize(long, 'en', CTX()); assert.equal(m2.k.tts().length, o2.voice.chunks); assert.ok(o2.voice.chunks >= 2 && o2.voice.chunks <= PREVIEW_LIMITS.maxChunks); assert.ok(m2.k.tts().every(c => c.body.text.length <= PREVIEW_LIMITS.chunkLen));
  // Cache anahtari saglayici/surume bagli; oturum/zaman etkisiz
  const key = o => CK.computeKey({ provider: 'kokoro_local', providerVersion: 'kokoro-v1.0', voice: 'am_michael', locale: 'en-US', text, rate: 1, pitch: 0, format: 'wav-pcm16-24k', policyVersion: P.POLICY_VERSION, chunkerVersion: 'chunker/1', ...o });
  assert.equal(key({}), out.voice.cacheKey); assert.notEqual(key({ providerVersion: 'kokoro-v1.1' }), key({})); assert.notEqual(key({ provider: 'edge_tts' }), key({})); assert.equal(key({ sessionId: 'x', userId: 'u', timestamp: 1 }), key({}));
  assert.equal(CK.assertUse(CK.metadata({ provider: 'kokoro_local', providerVersion: 'kokoro-v1.0', voice: 'mergen', locale: 'en', text, rate: 1, pitch: 0, format: 'wav-pcm16-24k', policyVersion: P.POLICY_VERSION, chunkerVersion: 'chunker/1' }), 'export_audio').code, 'VOICE_CACHE_REUSE_BLOCKED');
});

test('politika zorlamasi: baglamsiz ve engelli her cagri transporttan ONCE reddedilir (hicbir yerel/dis istek yok)', async () => {
  const { k, gate, logs } = mk(); const t = 'Hello there.';
  assert.equal(await code(gate.synthesize(t)), 'VOICE_CONTEXT_REQUIRED', 'services.tts baglamsiz');
  assert.equal(await code(gate.synthesize(t, 'en', null)), 'VOICE_CONTEXT_REQUIRED'); assert.equal(await code(gate.synthesize(t, 'en', 'x')), 'VOICE_CONTEXT_REQUIRED'); assert.equal(await code(gate.synthesize(t, 'en', {})), 'VOICE_CONTEXT_REQUIRED');
  const blocked = { video_narration: 'VOICE_EXPORT_BLOCKED', video_render: 'VOICE_EXPORT_BLOCKED', export_audio: 'VOICE_EXPORT_BLOCKED', export_video: 'VOICE_EXPORT_BLOCKED', publish: 'VOICE_PUBLISH_BLOCKED', scheduled_publish: 'VOICE_PUBLISH_BLOCKED', upload: 'VOICE_PUBLISH_BLOCKED',
    message_attachment: 'VOICE_PUBLISH_BLOCKED', connector_delivery: 'VOICE_PUBLISH_BLOCKED', workflow: 'VOICE_WORKFLOW_BLOCKED', scheduled_workflow: 'VOICE_WORKFLOW_BLOCKED', schedule: 'VOICE_WORKFLOW_BLOCKED', background_response: 'VOICE_BACKGROUND_BLOCKED', automatic_reply: 'VOICE_BACKGROUND_BLOCKED',
    batch: 'VOICE_BATCH_BLOCKED', artifact: 'VOICE_PERSISTENCE_BLOCKED', proof: 'VOICE_PERSISTENCE_BLOCKED', evidence: 'VOICE_PERSISTENCE_BLOCKED' };
  for (const [ctx, c] of Object.entries(blocked)) assert.equal(await code(gate.synthesize(t, 'en', CTX({ useContext: ctx }))), c, ctx);
  const edgeCodes = { explicit_user_hud_preview: 'EDGE_TTS_PREVIEW_NOT_ENABLED', video_narration: 'EDGE_TTS_EXPORT_BLOCKED', export_audio: 'EDGE_TTS_EXPORT_BLOCKED', publish: 'EDGE_TTS_PUBLISH_BLOCKED', upload: 'EDGE_TTS_PUBLISH_BLOCKED', message_attachment: 'EDGE_TTS_PUBLISH_BLOCKED',
    scheduled_workflow: 'EDGE_TTS_WORKFLOW_BLOCKED', schedule: 'EDGE_TTS_WORKFLOW_BLOCKED', background_response: 'EDGE_TTS_BACKGROUND_BLOCKED', batch: 'EDGE_TTS_BATCH_BLOCKED', artifact: 'EDGE_TTS_PERSISTENCE_BLOCKED' };
  for (const [ctx, c] of Object.entries(edgeCodes)) assert.equal(await code(gate.synthesize(t, 'en', CTX({ provider: 'edge_tts', useContext: ctx }))), c, 'edge ' + ctx);
  assert.equal(await code(gate.synthesize(t, 'en', CTX({ explicitUserIntent: false }))), 'VOICE_EXPLICIT_USER_INTENT_REQUIRED'); assert.equal(await code(gate.synthesize(t, 'en', CTX({ explicitUserIntent: 'true' }))), 'VOICE_EXPLICIT_USER_INTENT_REQUIRED');
  assert.equal(await code(gate.synthesize(t, 'en', CTX({ sessionId: '' }))), 'VOICE_INTERACTIVE_SESSION_REQUIRED'); assert.equal(await code(gate.synthesize(t, 'en', CTX({ interactive: false }))), 'VOICE_INTERACTIVE_SESSION_REQUIRED');
  assert.equal(await code(gate.synthesize(t, 'en', CTX({ source: 'workflow' }))), 'VOICE_SOURCE_REQUIRED');
  assert.equal(await code(gate.synthesize(t, 'en', CTX({ source: 'internal_test' }))), 'VOICE_SOURCE_REQUIRED', 'yerel saglayici test kaynagindan cagrilamaz');
  for (const p of ['openai', 'kokoro', 'fake_test', '__proto__']) assert.notEqual(await code(gate.synthesize(t, 'en', CTX({ provider: p }))), 'NO_ERROR', p);
  assert.equal(await code(gate.synthesize(t, 'en', CTX({ provider: 'openai' }))), 'VOICE_PROVIDER_NOT_APPROVED');
  assert.equal(await code(gate.synthesize(t, 'en', CTX({ batch: true }))), 'VOICE_BATCH_BLOCKED'); assert.equal(await code(gate.synthesize(t, 'en', CTX({ workflowId: 20 }))), 'VOICE_WORKFLOW_BLOCKED'); assert.equal(await code(gate.synthesize(t, 'en', CTX({ persistence: 'file' }))), 'VOICE_PERSISTENCE_BLOCKED');
  assert.equal(await code(gate.synthesize('   ', 'en', CTX())), 'VOICE_REQUEST_MALFORMED'); assert.equal(await code(gate.synthesize(null, 'en', CTX())), 'VOICE_REQUEST_MALFORMED');
  assert.equal(await code(gate.synthesize('a'.repeat(401), 'en', CTX())), 'VOICE_PREVIEW_TOO_LONG'); assert.equal(await code(gate.synthesize('Merhaba dünya.', 'tr', CTX({ locale: 'tr-TR' }))), 'VOICE_LOCALE_NOT_SUPPORTED');
  assert.ok(['VOICE_TEXT_CONTAINS_SECRET', 'VOICE_LOCALE_AMBIGUOUS'].includes(await code(gate.synthesize('this is the token ghp_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8', 'en', CTX()))), 'gizli deger iceren metin saglayiciya ulasmaz');
  assert.equal(k.calls.length, 0, 'engellenen hicbir istek transporta ulasmadi'); assert.equal(gate.queue.sessions.size, 0);
  assert.ok(logs.length > 40 && logs.every(l => /^\[VOICE\] [A-Z_]+ provider=\S+ ctx=\S+ len=\d+ hash=[0-9a-f]{16} policy=voice-policy\/3$/.test(l)), 'log: yalniz kod + redakte metadata'); assert.ok(!logs.join('').includes('ghp_'));
});

test('hata yollari: saglayici kapali, zaman asimi, gecersiz yanit, dogrulanmamis model, asiri sure; yedege dusulmez; kuyruk idle a doner', async () => {
  let m = mk({ down: true }); assert.equal(await code(m.gate.synthesize('Hello there.', 'en', CTX())), 'VOICE_TRANSPORT_NOT_CONNECTED'); assert.equal(m.gate.queue.state('hud-local'), 'idle'); assert.equal(m.k.tts().length, 1, 'tek deneme; yeniden deneme/yedek yok');
  m = mk({ delay: 500 }, { timeoutMs: 60 }); const t0 = Date.now(); assert.equal(await code(m.gate.synthesize('Hello there.', 'en', CTX())), 'VOICE_PREVIEW_TIMEOUT'); assert.ok(Date.now() - t0 < 400); assert.equal(m.gate.queue.state('hud-local'), 'idle');
  m = mk({ body: Buffer.from('<html>not audio</html>'.repeat(4)) }); assert.equal(await code(m.gate.synthesize('Hello there.', 'en', CTX())), 'VOICE_INVALID_RESPONSE');
  m = mk({ status: 500 }); assert.equal(await code(m.gate.synthesize('Hello there.', 'en', CTX())), 'VOICE_INVALID_RESPONSE');
  m = mk({ status: 503 }); assert.equal(await code(m.gate.synthesize('Hello there.', 'en', CTX())), 'VOICE_MODEL_UNVERIFIED');
  m = mk({ seconds: 31 }); assert.equal(await code(m.gate.synthesize('Hello there.', 'en', CTX())), 'VOICE_PREVIEW_TOO_LONG', '30 sn ust siniri');
  // Hatadan sonra ayni kapi yeniden kullanilabilir
  const k2 = fakeKokoro({ down: true }); let down = true; const ad = K.createKokoroAdapter({ fetchImpl: (u, i) => (down ? k2.impl(u, i) : fakeKokoro().impl(u, i)) }); const g = createVoiceGate({ adapter: ad });
  assert.equal(await code(g.synthesize('Hello there.', 'en', CTX())), 'VOICE_TRANSPORT_NOT_CONNECTED'); down = false; assert.ok(Buffer.isBuffer(await g.synthesize('Hello there.', 'en', CTX())));
  const st = await mk({ down: true }).gate.status(); assert.equal(st.available, false); assert.equal(st.code, 'VOICE_TRANSPORT_NOT_CONNECTED'); assert.equal(st.message, 'Voice provider unavailable.'); assert.deepEqual(st.edgeTts, { enforced: true, previewEnabled: false, fallback: false }); assert.equal(st.automaticReply, false);
  const ok = await mk().gate.status(); assert.equal(ok.available, true); assert.equal(ok.previewOnly, true); assert.deepEqual(ok.languages, ['en', 'es', 'fr', 'hi', 'it', 'ja', 'pt', 'zh']); assert.equal(ok.onlyActiveProvider, true); assert.deepEqual(ok.textOnlyLocales, ['tr', 'ar', 'ru', 'ko']); assert.equal(ok.chatterbox, undefined); assert.equal(ok.assistantVoiceReply.default, 'off'); assert.equal(ok.voiceBlend, false);
});

test('iptal: transporttan once (cagri yok), hazirlik sirasinda; ayni oturumda yeni istek oncekini iptal eder', async () => {
  let m = mk(); let p = m.gate.synthesize('Hello there.', 'en', CTX()); assert.equal(m.gate.cancel('hud-local'), true); assert.equal(await code(p), 'VOICE_CANCELLED'); assert.equal(m.k.tts().length, 0, 'iptal transporttan once: yerel cagri yok');
  m = mk({ delay: 400 }); p = m.gate.synthesize('Hello there.', 'en', CTX()); while (m.k.tts().length === 0) await new Promise(r => setImmediate(r)); const t0 = Date.now(); m.gate.cancel('hud-local');
  assert.equal(await code(p), 'VOICE_CANCELLED'); assert.ok(Date.now() - t0 < 300, 'beklemeden iptal'); assert.equal(m.gate.queue.state('hud-local'), 'idle');
  m = mk({ delay: 80 }); const a = m.gate.synthesize('This is the first request.', 'en', CTX()); while (m.k.tts().length === 0) await new Promise(r => setImmediate(r)); const b = m.gate.synthesize('This is the second request.', 'en', CTX());
  assert.equal(await code(a), 'VOICE_SUPERSEDED'); assert.ok(Buffer.isBuffer(await b));
  const other = m.gate.synthesize('This is the other session.', 'en', CTX({ sessionId: 'hud-remote:abc' })); assert.equal(m.gate.cancel('hud-local'), false); assert.ok(Buffer.isBuffer(await other), 'baska oturum etkilenmez');
});

test('HUD sunucusu: /api/tts baglamsiz reddedilir, acik onizleme gecici WAV doner; /api/voice sesi bos doner; durum ucu salt-okunur', async () => {
  const k = fakeKokoro(); const gate = createVoiceGate({ adapter: K.createKokoroAdapter({ fetchImpl: k.impl }) });
  const services = { voiceGate: gate, tts: (text, lang, ctx) => gate.synthesize(String(text == null ? '' : text), lang || (/[çğışöüÇĞİŞÖÜ]/.test(String(text)) ? 'tr' : 'en'), ctx), stt: async () => 'what time is it', guessLang: () => 'en' };
  const HUDServer = require('../services/hud-server');
  const hud = new HUDServer({ eventBus: bus(), agent: { handle: async () => ({ reply: 'It is noon.', pending: [] }) }, services, port: 0 });
  hud.start(); await new Promise(r => hud.server.on('listening', r)); const port = hud.server.address().port;
  const req = (method, p, body, raw) => new Promise(res => { const r = http.request({ host: '127.0.0.1', port, path: p, method, headers: { host: '127.0.0.1:' + port, 'content-type': raw ? 'audio/wav' : 'application/json' } }, x => { const ch = []; x.on('data', c => ch.push(c)); x.on('end', () => res({ code: x.statusCode, headers: x.headers, buf: Buffer.concat(ch) })); }); if (body) r.write(raw ? body : JSON.stringify(body)); r.end(); });
  const J = r => JSON.parse(r.buf.toString('utf8'));
  try {
    let r = await req('POST', '/api/tts', { text: 'Hello there.' }); assert.equal(r.code, 403); assert.equal(J(r).code, 'VOICE_CONTEXT_REQUIRED'); assert.equal(J(r).previewOnly, true); assert.ok(!r.buf.toString().includes('127.0.0.1:8769'), 'uc nokta sizmaz');
    r = await req('POST', '/api/tts', { text: 'Hello there.', lang: 'en' }); assert.equal(r.code, 403, 'mobil/uyandirma tarzi baglamsiz istek');
    r = await req('POST', '/api/tts', { text: 'Hello there.', source: 'hud_preview', useContext: 'explicit_user_hud_preview' }); assert.equal(J(r).code, 'VOICE_EXPLICIT_USER_INTENT_REQUIRED');
    r = await req('POST', '/api/tts', { text: 'Hello there.', source: 'hud_preview', useContext: 'publish', explicitUserIntent: true }); assert.equal(r.code, 403); assert.equal(J(r).code, 'VOICE_PUBLISH_BLOCKED');
    r = await req('POST', '/api/tts', { text: 'Hello there.', locale: 'en-US', source: 'hud_preview', useContext: 'explicit_user_hud_preview', explicitUserIntent: true, sessionId: 'spoofed', provider: 'edge_tts' });
    assert.equal(r.code, 200, 'istemci saglayici/oturum secemez; sunucu kokoro_local + kendi oturumunu kullanir'); assert.equal(k.tts().length, 1);
    assert.equal(k.calls.length, 1, 'engellenen isteklerde yerel saglayiciya gidilmedi');
    assert.equal(r.headers['content-type'], 'audio/wav'); assert.equal(r.headers['cache-control'], 'no-store'); assert.equal(r.headers['x-voice-preview'], 'temporary'); assert.equal(K.parseWav(r.buf).sampleRate, 24000);
    r = await req('POST', '/api/tts', { text: 'Merhaba dünya, nasılsın?', locale: 'tr-TR', source: 'hud_preview', useContext: 'explicit_user_hud_preview', explicitUserIntent: true }); assert.equal(r.code, 403); assert.equal(J(r).code, 'VOICE_LOCALE_NOT_SUPPORTED');
    r = await req('POST', '/api/tts', { text: 'Hello there.', source: 'hud_preview', useContext: 'explicit_user_hud_preview', explicitUserIntent: true }); assert.equal(J(r).code, 'VOICE_LOCALE_REQUIRED', 'locale zorunlu');
    r = await req('POST', '/api/tts', { text: 'Merhaba, bugun nasilsin?', locale: 'en-US', source: 'hud_preview', useContext: 'explicit_user_hud_preview', explicitUserIntent: true }); assert.equal(J(r).code, 'VOICE_LOCALE_AMBIGUOUS', 'istemci beyani izni genisletemez');
    const before = k.tts().length; r = await req('POST', '/api/voice', wav(0.2), true); assert.equal(r.code, 200); assert.equal(J(r).reply, 'It is noon.'); assert.equal(J(r).audio, '', 'otomatik sesli yanit yok'); assert.equal(k.tts().length, before, 'sesli komut yaniti icin sentez yapilmadi');
    r = await req('GET', '/api/voice-preview/status'); assert.equal(r.code, 200); assert.equal(J(r).available, true); assert.equal(J(r).edgeTts.fallback, false); assert.equal(k.tts().length, before, 'durum ucu sentez yapmaz');
  } finally { hud.server.close(); }
  // Saglayici kapali: 503 + acik neden; yedek yok
  const down = fakeKokoro({ down: true }); const g2 = createVoiceGate({ adapter: K.createKokoroAdapter({ fetchImpl: down.impl }) });
  const hud2 = new HUDServer({ eventBus: bus(), agent: {}, services: { voiceGate: g2, tts: (t, l, c) => g2.synthesize(String(t), l || 'en', c) }, port: 0 }); hud2.start(); await new Promise(r => hud2.server.on('listening', r)); const p2 = hud2.server.address().port;
  try {
    const r = await new Promise(res => { const q = http.request({ host: '127.0.0.1', port: p2, path: '/api/tts', method: 'POST', headers: { host: '127.0.0.1:' + p2, 'content-type': 'application/json' } }, x => { let d = ''; x.on('data', c => d += c); x.on('end', () => res({ code: x.statusCode, j: JSON.parse(d) })); }); q.write(JSON.stringify({ text: 'Hello there.', locale: 'en-US', source: 'hud_preview', useContext: 'explicit_user_hud_preview', explicitUserIntent: true })); q.end(); });
    assert.equal(r.code, 503); assert.equal(r.j.code, 'VOICE_TRANSPORT_NOT_CONNECTED'); assert.equal(r.j.error, 'Voice provider unavailable.');
  } finally { hud2.server.close(); }
});

test('canli yollar: edge-tts cagri kodu kaldirildi; video hattinda edge engelli; istemciler baglamsiz kaldi (sunucu reddeder)', () => {
  const app = rd('app.js'); assert.doesNotMatch(app, /edge_tts|'--write-media'|execFile\(py/); assert.match(app, /require\('\.\/services\/voice\/preview'\)\.createVoiceGate\(/); assert.match(app, /services\.tts = async \(text, lang, ctx\) => \{/);
  const srv = rd('services/hud-server.js'); assert.match(srv, /const sid = req\.hudRemote \? \(req\.hudSession \? 'hud-remote:' \+ String\(req\.hudSession\.id \|\| 'session'\) : ''\) : 'hud-local';/, 'oturum kimligi sunucuda turetilir');
  assert.match(srv, /explicitUserIntent: b\.explicitUserIntent === true/); assert.doesNotMatch(srv, /provider: b\.provider|sessionId: b\.sessionId/, 'istemci saglayici/oturum secemez');
  assert.match(srv, /try \{ audio = \(await this\.services\.tts\(String\(r\.reply \|\| ''\)\.replace\(\/\[\*#`_>\]\/g, ''\)\.slice\(0, 900\)\)\)\.toString\('base64'\); \} catch \(e\)/, '/api/voice akisi degismedi (baglamsiz -> ses bos)');
  const studio = rd('studio/studio.py'); assert.doesNotMatch(studio, /import edge_tts|edge_tts\.Communicate|asyncio\.run\(_tts/); assert.match(studio, /if voice == "mergen":/); assert.match(studio, /raise RuntimeError\(EDGE_TTS_BLOCK\)/); assert.match(studio, /EDGE_TTS_EXPORT_BLOCKED/);
  const voice = rd('studio/voice.py'); assert.doesNotMatch(voice, /import[^\n]*edge_tts|edge_tts\.|subprocess|FALLBACK_VOICE/); assert.match(voice, /if not row: raise RuntimeError\("VOICE_LOCALE_NOT_SUPPORTED"\)/); assert.match(voice, /raise RuntimeError\("KOKORO_VOICE_LOCALE_MISMATCH"\)/); assert.doesNotMatch(voice, /get_voice_style|MIX\b|detect\(/, 'ses karisimi ve dil tahmini kaldirildi');
  assert.match(voice, /if not verify_model\(\): raise RuntimeError\("VOICE_MODEL_UNVERIFIED"\)/); assert.match(voice, /ThreadingHTTPServer\(\("127\.0\.0\.1", port\), H\)/, 'yalniz localhost'); assert.doesNotMatch(voice, /open\("voice_test\.wav"/, 'kalici dosya yazimi yok');
  for (const f of ['apps/hud/m.html', 'sidecars/wake_sidecar.py']) assert.doesNotMatch(rd(f), /explicitUserIntent|explicit_user_hud_preview/, f + ' degismedi: baglam gondermez');
  const idx = rd('apps/hud/index.html'); assert.doesNotMatch(idx, /speechSynthesis/, 'tarayici yedegi yok'); assert.match(idx, /if\(a==='read'\) speak\(el\._text,true\);/);
  // Voice replies (voice-policy/3): varsayilan kapali, oturumluk; kalici tercih okunmaz/yazilmaz; otomatik yol yok
  assert.match(idx, /const state=\{ busy:false, tts:false,/); assert.doesNotMatch(idx, /localStorage\.(getItem|setItem)\('mergen\.tts'/, 'kalici ses tercihi yok'); assert.match(idx, /localStorage\.removeItem\('mergen\.tts'\)/);
  assert.match(idx, /function speak\(t, explicit\)\{ const r=VR\(\); if\(!r\|\|explicit!==true\) return; r\.read\(t, hudLang\(\), true\); \}/, 'READ yalniz acik niyetle');
  assert.match(idx, /function voiceReply\(t\)\{ const r=VR\(\); if\(r\) r\.reply\(t, hudLang\(\), true\); \}/); assert.equal((idx.match(/voiceReply\(/g) || []).length, 2, 'sesli yanit yalniz send() icinden cagrilir');
  assert.match(idx, /\$\('ttsBtn'\)\.onclick=\(\)=>\{ const r=VR\(\); if\(!r\) return; r\.set\(!r\.isOn\(\), true\); \};/); assert.doesNotMatch(idx, /\/api\/tts/, 'ses istegi yalniz modul uzerinden');
  const vrm = rd('apps/hud/assets/hud-voice-replies.js').replace(/[/][*][^]*?[*][/]/, ''); assert.match(vrm, /env\.URL\.revokeObjectURL\(blobUrl\)/); assert.doesNotMatch(vrm, /localStorage|sessionStorage|speechSynthesis|https?:\/\//);
  assert.match(rd('start-voice.cmd'), /studio\\voice\.py serve/); assert.doesNotMatch(rd('start-voice.cmd'), /schtasks|edge_tts|-m edge/i);
});

test('Kokoro manifest: sema, lisans, yalniz onizleme; boyut/SHA uyusmazliginda model kullanilmaz; model repo icinde degil', () => {
  const m = KM.load(); assert.deepEqual(KM.validate(m), { ok: true, errors: [] }); assert.equal(m.license, 'Apache-2.0'); assert.equal(m.provider, 'kokoro_local'); assert.deepEqual(m.allowed_use, ['explicit_user_hud_preview', 'assistant_explicit_voice_reply', 'approved_video_canary', 'approved_video_render', 'approved_local_upload_preparation']);
  for (const u of ['public_publish', 'workflow', 'schedule', 'background', 'batch', 'automatic_reply', 'email', 'dm', 'message_attachment', 'connector', 'social_post', 'voice_cloning', 'voice_blend', 'cross_language_voice']) assert.ok(m.prohibited_use.includes(u), u);
  assert.deepEqual(m.files.map(f => [f.name, f.bytes]), [['kokoro-v1.0.onnx', 325532387], ['voices-v1.0.bin', 28214398]]); assert.equal(m.upstream_release.sha256_published_by_upstream, false);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kokoro-fx-')); const a = Buffer.from('model-a'), b = Buffer.from('voices-b'); orig.fs_writeFileSync(path.join(dir, 'a.onnx'), a); orig.fs_writeFileSync(path.join(dir, 'b.bin'), b);
  const sha = x => require('crypto').createHash('sha256').update(x).digest('hex');
  const fx = { ...m, files: [{ name: 'a.onnx', source_url: 'https://github.com/x/y', bytes: a.length, sha256: sha(a) }, { name: 'b.bin', source_url: 'https://github.com/x/y', bytes: b.length, sha256: sha(b) }] };
  assert.equal(KM.verify(dir, fx).ok, true);
  orig.fs_writeFileSync(path.join(dir, 'b.bin'), Buffer.from('voices-X')); assert.deepEqual(KM.verify(dir, fx).errors, ['b.bin: sha256 mismatch']);
  orig.fs_writeFileSync(path.join(dir, 'b.bin'), Buffer.from('longer-content')); assert.deepEqual(KM.verify(dir, fx).errors, ['b.bin: size mismatch']);
  fs.unlinkSync(path.join(dir, 'a.onnx')); assert.ok(KM.verify(dir, fx).errors.includes('a.onnx: missing')); assert.equal(KM.verify(path.join(dir, 'nope'), fx).ok, false); assert.equal(KM.verify(dir, { ...fx, license: 'GPL' }).ok, false);
  for (const bad of [{ ...fx, allowed_use: ['export'] }, { ...fx, files: [fx.files[0]] }, { ...fx, provider: 'edge_tts' }, null]) assert.equal(KM.validate(bad).ok, false);
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.name === 'node_modules' || e.name === '.git' || e.name === '.venv' || e.name === 'data' || e.name === 'backups' || e.name === 'workspace' || e.name === 'logs' || (path.basename(d) === 'nixy_mobile' && e.name === 'build') || e.name === '.dart_tool' || e.name === '.gradle') ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [e.name]);
  assert.deepEqual(walk(ROOT).filter(n => /\.(onnx|bin|safetensors|pth)$/i.test(n)), [], 'repo icinde model dosyasi yok');
});

test('bu dosya boyunca alt surec baslatilmadi ve gecici dizin disina dosya yazilmadi', () => { assert.equal(spy.proc, 0, 'edge-tts/alt surec yedegi yok'); assert.equal(spy.write, 0, 'kalici dosya yazimi yok'); });

test('video seslendirme / render / export: hicbir saglayici icin izinli degil; render baslatilmaz ve Kokoro transportu hic cagrilmaz', async () => {
  // 1) Merkezi karar: en iyi durumda bile (acik niyet + oturum) render baglamlari engelli
  for (const ctx of ['video_narration', 'video_render', 'audio_render', 'render_pipeline', 'export_audio', 'export_video', 'export']) {
    assert.deepEqual({ ...P.narrationDecision('kokoro_local', ctx) }, { allowed: false, code: 'VOICE_EXPORT_BLOCKED', provider: 'kokoro_local', useContext: ctx, policyVersion: 'voice-policy/3' }, ctx);
    assert.equal(P.narrationDecision('edge_tts', ctx).code, 'EDGE_TTS_EXPORT_BLOCKED', ctx); assert.equal(P.narrationDecision('fake_test', ctx).allowed, false);
  }
  assert.equal(P.narrationDecision('kokoro_local').code, 'VOICE_EXPORT_BLOCKED'); assert.equal(P.narrationDecision('unknown').code, 'VOICE_PROVIDER_NOT_APPROVED'); assert.equal(P.narrationDecision(undefined).allowed, false);
  assert.deepEqual({ ...P.narrationDecision('kokoro_local', 'explicit_user_hud_preview') }, { allowed: false, code: 'VOICE_EXPORT_BLOCKED', provider: 'kokoro_local', useContext: 'explicit_user_hud_preview', policyVersion: 'voice-policy/3' }, 'render yolu onizleme baglamini taklit edemez');
  assert.ok(P.REASON_MESSAGES.KOKORO_PREVIEW_ONLY && P.REASON_MESSAGES.VOICE_NARRATION_BLOCKED);
  // 2) Kapi: video/render/export/publish/workflow/schedule/arka plan/toplu/kalicilik -> yerel saglayiciya TEK istek gitmez
  const { k, gate } = mk();
  for (const ctx of ['video_narration', 'video_render', 'render_pipeline', 'export_audio', 'export_video', 'publish', 'scheduled_publish', 'upload', 'workflow', 'scheduled_workflow', 'schedule', 'background_response', 'background_job', 'automatic_reply', 'batch', 'artifact', 'asset', 'proof', 'evidence'])
    assert.notEqual(await code(gate.synthesize('Hello there.', 'en', CTX({ useContext: ctx }))), 'NO_ERROR', ctx);
  for (const extra of [{ batch: true }, { background: true }, { automaticReply: true }, { workflowId: 20 }, { scheduleId: 4 }, { persistence: 'persistent' }]) assert.notEqual(await code(gate.synthesize('Hello there.', 'en', CTX(extra))), 'NO_ERROR', JSON.stringify(extra));
  assert.equal(k.calls.length, 0, 'Kokoro transportu hic cagrilmadi');
  // 3) Bulut sesli eski video motoru (video-factory) 2026-10-09'da kaldirildi: dosya ve arac yok
  assert.ok(!fs.existsSync(path.join(__dirname, '..', 'services', 'video-factory.js'))); assert.equal(require('../services/core/tools').byName.create_video, undefined);
  // 4) Studio render: alt surec, is dosyasi ve sentez yok; icerik 'failed' + acik neden
  require('../services/content-engine'); const Studio = require('../services/studio'); const { db } = require('../services/core/db');
  const s = new Studio({ eventBus: bus(), llm: {} }); const procBefore = spy.proc;
  const id = Number(db.prepare("INSERT INTO content(niche,topic,title,script,storyboard,status) VALUES ('AI_AUTOMATION','t','Gate test','s',?, 'planned')").run(JSON.stringify({ format: 'short', scenes: [{ say: 'Hello there.' }], voice: 'mergen' })).lastInsertRowid);
  const r = await s.render(id); assert.deepEqual({ ok: r.ok, deferred: r.deferred, code: r.code, voiceCode: r.voiceCode }, { ok: false, deferred: true, code: 'CONTENT_NARRATION_PROVIDER_REQUIRED', voiceCode: 'VOICE_EXPORT_BLOCKED' }); assert.match(r.error, /^CONTENT_NARRATION_PROVIDER_REQUIRED: video uretimi ertelendi \(VOICE_EXPORT_BLOCKED/);
  const row = db.prepare('SELECT status, error FROM content WHERE id=?').get(id); assert.equal(row.status, 'deferred', 'failed degil'); assert.match(row.error, /VOICE_EXPORT_BLOCKED/);
  assert.equal(spy.proc, procBefore, 'render alt sureci baslatilmadi'); assert.equal(s.proc == null, true);
  // 5) Kaynak: Node kapilari sentezden/spawn dan once; Python tarafinda cagri noktasinda koruma
  const st = rd('services/studio.js'); assert.ok(st.indexOf("narrationDecision('kokoro_local', 'video_narration')") > 0 && st.indexOf("narrationDecision('kokoro_local', 'video_narration')") < st.indexOf('fs.mkdirSync(dir, { recursive: true })') && st.indexOf('fs.mkdirSync(dir, { recursive: true })') < st.indexOf('const p = spawn(PY,'), 'kapi: is dosyasi ve spawn dan once');
  const py = rd('studio/studio.py'); assert.match(py, /def tts\(text, voice, rate, out\):\n(    #[^\n]*\n)+    if _TICKET is not True:\n        log\("seslendirme engellendi:", voice\)\n        raise RuntimeError\(VOICE_NARRATION_BLOCK\)\n/, 'tts(): biletsiz ilk calisan satir engel'); assert.doesNotMatch(py, /_CANARY|canary_bridge|canary-render/, 'eski deneme hatti koprusu kaldirildi (2026-10-17)'); assert.equal(require('fs').existsSync(require('path').join(__dirname, '..', 'studio', 'canary_bridge.py')), false);
  assert.match(py, /VOICE_NARRATION_BLOCK = "VOICE_EXPORT_BLOCKED:[^"]*KOKORO_PREVIEW_ONLY/); assert.match(rd('studio/longform.py'), /S\.tts\(say, voice, rate, mp3\)/, 'uzun video ayni engelli fonksiyonu kullanir');
  const vp = rd('studio/voice.py'); assert.match(vp, /def synth\(text, locale=None, speed=None, context=None, voice=None\):\n(    #[^\n]*\n)+    if context not in CONTEXTS: raise RuntimeError\("KOKORO_CONTEXT_BLOCKED"\)\n    loc, lang, vid = resolve\(locale, voice\)\n/, 'synth(): modelden once baglam ve dil/ses kontrolu');
  assert.match(vp, /synth\(j\.get\("text", ""\), j\.get\("locale"\), j\.get\("speed"\), j\.get\("context"\), j\.get\("voice"\)\)/); assert.match(vp, /raise RuntimeError\("VOICE_CLONING_BLOCKED"\)/); assert.doesNotMatch(vp, /synth\(" "\.join\(sys\.argv/, 'dogrudan sentez CLI kaldirildi');
});

test('locale fail-closed: zorunlu, siki izin listesi, istemci beyani yetki degil; bozuk kodlama ve belirsiz dil reddedilir (saglayici/ses/disk/surec = 0)', async () => {
  const { k, gate } = mk(); const P2 = require('../services/voice/preview'); const proc0 = spy.proc, w0 = spy.write;
  const go = (text, locale, lang) => code(gate.synthesize(text, lang, CTX(locale === undefined ? { locale: undefined } : { locale })));
  assert.deepEqual([...P2.SUPPORTED_LOCALES], ['en', 'pt', 'zh', 'en-US', 'en-GB', 'es', 'fr', 'hi', 'it', 'ja', 'pt-BR', 'zh-CN']);
  // Eksik / bozuk / desteklenmeyen
  for (const l of [undefined, null, '']) assert.equal(await go('Hello there.', l), 'VOICE_LOCALE_REQUIRED', String(l));
  for (const l of ['english', 'EN', 'en_US', 'en-us', 'en-USA', 5, {}, ['en-US'], 'e', 'x'.repeat(20), 'en-US; DROP']) assert.equal(await go('Hello there.', l), 'VOICE_LOCALE_INVALID', JSON.stringify(l));
  for (const l of ['tr', 'tr-TR', 'ar', 'ar-SA', 'ru', 'ru-RU', 'ko', 'ko-KR', 'de-DE', 'und', 'en-AU', 'en-IN', 'es-MX', 'pt-PT', 'zh-TW']) assert.equal(await go('Hello there.', l), 'VOICE_LOCALE_NOT_SUPPORTED', l + ' (Ingilizce gorunen metinle bile)');
  assert.equal(await go('Merhaba, bugün nasılsın?', 'tr-TR'), 'VOICE_LOCALE_NOT_SUPPORTED'); assert.equal(await go('Merhaba, bugun nasilsin?', 'tr-TR'), 'VOICE_LOCALE_NOT_SUPPORTED', 'ASCII Turkce + tr-TR');
  assert.equal(await go('مرحبا بالعالم', 'ar'), 'VOICE_LOCALE_NOT_SUPPORTED');
  // Ingilizce beyan edilmis ama guvenilir bicimde Ingilizce degil
  for (const t of ['Merhaba, bugun nasilsin?', 'bugun nasilsin', 'Merhaba, bugün nasılsın?', 'Merhaba, bug?n nas?ls?n?', 'مرحبا بالعالم', 'Hola, como esta usted hoy', 'Guten Morgen, das ist ein Test', 'Hello bugun nasilsin', 'Mergen OS', '12345 !!!', 'Привет мир'])
    assert.equal(await go(t, 'en-US'), 'VOICE_LOCALE_AMBIGUOUS', t);
  assert.equal(await go('Hello there.', 'en-US', 'tr'), 'VOICE_LOCALE_AMBIGUOUS', 'sunucu dil ipucu Ingilizce degil');
  // Kodlama
  for (const t of ['Hello \uFFFD there', 'Hello \uD800 there', 'Hello \u0001 there']) assert.equal(await go(t, 'en-US'), 'VOICE_TEXT_ENCODING_INVALID', JSON.stringify(t));
  assert.equal(k.calls.length, 0, 'reddedilen hicbir istek yerel saglayiciya ulasmadi'); assert.equal(spy.proc, proc0, 'alt surec yok'); assert.equal(spy.write, w0, 'disk yazimi yok'); assert.equal(gate.queue.sessions.size, 0);
  // Izinli: acik niyet + oturum + en / en-US / en-GB + guvenilir Ingilizce
  for (const l of ['en', 'en-US', 'en-GB']) { const out = await gate.synthesize('Hello, this is a short voice preview.', undefined, CTX({ locale: l })); assert.ok(Buffer.isBuffer(out), l); assert.equal(out.voice.temporary, true); }
  assert.equal(k.tts().length, 3); assert.ok(k.calls.every(c => c.host === '127.0.0.1:8769'), 'yalniz localhost');
  // Locale tek basina yetki degil: baglam/niyet yoksa en-US de reddedilir
  assert.equal(await code(gate.synthesize('Hello there.', 'en', { locale: 'en-US' })), 'VOICE_CONTEXT_REQUIRED'); assert.equal(await code(gate.synthesize('Hello there.', 'en', CTX({ explicitUserIntent: false }))), 'VOICE_EXPLICIT_USER_INTENT_REQUIRED');
  assert.equal(await code(gate.synthesize('Hello there.', 'en', CTX({ useContext: 'video_narration' }))), 'VOICE_EXPORT_BLOCKED');
  const st = await gate.status(); assert.equal(st.localeRequired, true); assert.deepEqual(st.locales, ['en', 'pt', 'zh', 'en-US', 'en-GB', 'es', 'fr', 'hi', 'it', 'ja', 'pt-BR', 'zh-CN']); assert.deepEqual(st.limits, { maxChars: 400, maxChunks: 4, maxSeconds: 30, chunkLen: 220 });
  for (const c of ['VOICE_LOCALE_REQUIRED', 'VOICE_LOCALE_INVALID', 'VOICE_LOCALE_NOT_SUPPORTED', 'VOICE_LOCALE_AMBIGUOUS', 'VOICE_TEXT_ENCODING_INVALID']) assert.ok(P.REASON_MESSAGES[c], c);
});
