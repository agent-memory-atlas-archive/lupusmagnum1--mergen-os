// Faz 1A / dilim 1: onizleme kuyrugu durum makinesi, iptal modeli, sahte adaptor ve benchmark harness. Gercek ses/ag yok.
const { realFetch } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { PreviewQueue, STATES, TRANSITIONS, TERMINAL } = require('../services/voice/queue');
const { createFakeAdapter } = require('../services/voice/fake-adapter');
const T = require('../services/voice/telemetry');
const B = require('../services/voice/benchmark');
const PD = require('../services/voice/pronunciation');

const fake = (o = {}) => ({ provider: 'fake_test', source: 'internal_test', useContext: 'internal_test', explicitUserIntent: true, sessionId: 'sess-A', text: 'Merhaba dünya. Bu bir testtir.', locale: 'tr-TR', voice: 'fake-voice', ...o });
const edge = (o = {}) => ({ provider: 'edge_tts', source: 'hud_preview', useContext: 'explicit_user_hud_preview', explicitUserIntent: true, sessionId: 'sess-A', text: 'Merhaba dünya.', locale: 'tr-TR', voice: 'tr-TR-AhmetNeural', ...o });
const mk = (a = {}, q = {}) => { const adapter = createFakeAdapter(a); const sink = T.createSink(); return { adapter, sink, q: new PreviewQueue({ adapters: { fake_test: adapter }, sink, ...q }) }; };
const until = async (fn, ms = 2000) => { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error('zaman asimi'); await new Promise(r => setImmediate(r)); } };

// Ag kullanilmadiginin kaniti: bu dosyadaki tum testler boyunca fetch sayaci 0 kalmali
let fetched = 0; global.fetch = async () => { fetched++; throw new Error('ag yasak'); };

test('durum modeli: tum durumlar tanimli; son durumlardan cikis yok', () => {
  assert.deepEqual([...STATES], ['idle', 'queued', 'preparing', 'ready', 'playing', 'paused', 'cancelled', 'completed', 'failed', 'blocked']);
  for (const s of TERMINAL) assert.deepEqual(TRANSITIONS[s], []);
  for (const [from, tos] of Object.entries(TRANSITIONS)) for (const to of tos) assert.ok(STATES.includes(from) && STATES.includes(to));
  assert.ok(!TRANSITIONS.queued.includes('playing') && !TRANSITIONS.preparing.includes('completed'));
});

test('normal sahte yasam dongusu: queued -> preparing -> ready -> playing -> completed -> idle', async () => {
  const { q, adapter, sink } = mk(); assert.equal(q.state('sess-A'), 'idle');
  const j = q.request(fake({ text: 'Birinci cümle burada. '.repeat(20) })); assert.equal(j.state, 'queued'); assert.equal(q.state('sess-A'), 'queued'); assert.equal(adapter.calls.length, 0, 'ayni turda transport yok');
  assert.equal(await j.done, 'completed'); assert.deepEqual(j.history, ['queued', 'preparing', 'ready', 'playing', 'completed']); assert.equal(q.state('sess-A'), 'idle');
  assert.ok(j.chunks.length >= 2); assert.deepEqual(adapter.calls.map(c => c.op), [...j.chunks.map(() => 'prepare'), 'play']); assert.deepEqual(adapter.calls.filter(c => c.op === 'prepare').map(c => c.index), j.chunks.map(c => c.index));
  const dump = JSON.stringify(sink.events()); assert.ok(!dump.includes('Birinci cümle'), 'telemetride metin yok'); assert.ok(!dump.includes('sess-A'), 'telemetride ham oturum kimligi yok');
  assert.ok(sink.events().some(e => e.type === 'policy_decision' && e.allowed === true && e.textLength > 0 && /^[0-9a-f]{16}$/.test(e.textHash)));
});

test('iptal: transport oncesi (cagri yok), hazirlik sirasinda ve oynatma sirasinda temiz kapanir', async () => {
  let m = mk(); let j = m.q.request(fake()); assert.equal(m.q.cancel('sess-A'), true); assert.equal(await j.done, 'cancelled');
  assert.equal(m.adapter.calls.length, 0, 'iptal transporttan once: hic cagri yok'); assert.equal(j.request.signal.aborted, true); assert.equal(m.q.state('sess-A'), 'idle'); assert.equal(j.code, 'VOICE_CANCELLED');
  m = mk({ prepareMs: 200 }); j = m.q.request(fake()); await until(() => j.state === 'preparing' && m.adapter.calls.length === 1); const t0 = Date.now(); m.q.cancel('sess-A');
  assert.equal(await j.done, 'cancelled'); assert.ok(Date.now() - t0 < 150, 'hazirlik beklenmeden iptal'); assert.deepEqual(j.history, ['queued', 'preparing', 'cancelled']); assert.ok(!m.adapter.calls.some(c => c.op === 'play'));
  m = mk({ playMs: 300 }); j = m.q.request(fake()); await until(() => j.state === 'playing'); m.q.cancel('sess-A'); assert.equal(await j.done, 'cancelled');
  assert.deepEqual(j.history.slice(-2), ['playing', 'cancelled']); assert.equal(m.q.state('sess-A'), 'idle'); assert.equal(m.q.cancel('sess-A'), false, 'idle oturumda iptal etkisiz');
  // Iptalden sonra kuyruk yeniden kullanilabilir
  const j2 = mk().q.request(fake()); assert.equal(await j2.done, 'completed');
});

test('duraklat/surdur: playing <-> paused; duraklatilmis istek iptal edilebilir', async () => {
  const m = mk({ playMs: 60 }); const j = m.q.request(fake()); await until(() => j.state === 'playing');
  assert.equal(m.q.pause('sess-A'), true); assert.equal(j.state, 'paused'); assert.equal(m.q.pause('sess-A'), false);
  await new Promise(r => setTimeout(r, 120)); assert.equal(j.state, 'paused', 'duraklatilmisken tamamlanmaz');
  assert.equal(m.q.resume('sess-A'), true); assert.equal(await j.done, 'completed'); assert.ok(j.history.includes('paused'));
  const m2 = mk({ playMs: 60 }); const k = m2.q.request(fake()); await until(() => k.state === 'playing'); m2.q.pause('sess-A'); m2.q.cancel('sess-A'); assert.equal(await k.done, 'cancelled'); assert.equal(m2.q.state('sess-A'), 'idle');
});

test('ayni oturumda yeni istek oncekini iptal eder; oturumlar birbirine tasmaz', async () => {
  const m = mk({ prepareMs: 40 });
  const a1 = m.q.request(fake({ text: 'Birinci istek.' })); await until(() => a1.state === 'preparing');
  const b1 = m.q.request(fake({ sessionId: 'sess-B', text: 'Diger oturum.' }));
  const a2 = m.q.request(fake({ text: 'Ikinci istek.' }));
  assert.equal(a1.state, 'cancelled'); assert.equal(a1.code, 'VOICE_SUPERSEDED'); assert.equal(m.q.job('sess-A'), a2); assert.equal(m.q.job('sess-B'), b1);
  assert.equal(await a2.done, 'completed'); assert.equal(await b1.done, 'completed', 'B oturumu A iptalinden etkilenmedi'); assert.equal(await a1.done, 'cancelled');
  m.q.request(fake({ sessionId: 'sess-C' })); assert.equal(m.q.cancel('sess-A'), false); assert.equal(m.q.state('sess-C'), 'queued', 'baska oturumun iptali C ye dokunmaz'); m.q.cancel('sess-C');
  // Ayni turda art arda: yalniz sonuncusu calisir, oncekiler transporta ulasmaz
  const m3 = mk(); const x1 = m3.q.request(fake({ text: 'bir.' })), x2 = m3.q.request(fake({ text: 'iki.' })), x3 = m3.q.request(fake({ text: 'uc.' }));
  assert.deepEqual(await Promise.all([x1.done, x2.done, x3.done]), ['cancelled', 'cancelled', 'completed']); assert.deepEqual([...new Set(m3.adapter.calls.map(c => c.requestId))], [x3.requestId]);
});

test('hata sonrasi idle a doner ve kuyruk kullanilmaya devam eder; hata baska eyleme yayilmaz', async () => {
  let m = mk({ failPrepareAt: 0 }); let j = m.q.request(fake()); assert.equal(await j.done, 'failed'); assert.equal(j.code, 'VOICE_ADAPTER_FAILED'); assert.equal(m.q.state('sess-A'), 'idle');
  m.adapter.calls.length = 0; const ok = new PreviewQueue({ adapters: { fake_test: createFakeAdapter() } }).request(fake()); assert.equal(await ok.done, 'completed');
  m = mk({ failPlay: true }); j = m.q.request(fake()); assert.equal(await j.done, 'failed'); assert.deepEqual(j.history, ['queued', 'preparing', 'ready', 'playing', 'failed']); assert.equal(m.q.state('sess-A'), 'idle');
  const again = m.q.request(fake({ text: 'tekrar.' })); assert.equal(again.state, 'queued'); m.q.cancel('sess-A');
  // Planlayici siniri asilirsa (sessiz kirpma yok) istek failed olur, transport cagrilmaz
  const m2 = mk({}, { maxLen: 20 }); const big = m2.q.request(fake({ text: 'Kelime. '.repeat(180) })); assert.equal(await big.done, 'failed'); assert.equal(big.code, 'CHUNK_LIMIT_EXCEEDED'); assert.equal(m2.adapter.calls.length, 0);
  const qsrc = fs.readFileSync(path.join(__dirname, '..', 'services', 'voice', 'queue.js'), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  assert.deepEqual([...qsrc.matchAll(/require\(\s*'([^']+)'\s*\)/g)].map(x => x[1]).sort(), ['./chunker', './contract', './telemetry'], 'kuyrugun baska sisteme baglantisi yok');
  // Adaptor hata kodu tasinir; iptal/hata sonrasi gecici tutamaklar temizlenir; tamamlanan is tutamaklari tek seferlik verilir
  const coded = { name: 'fake_test', prepare: async () => { throw Object.assign(new Error('x'), { code: 'VOICE_PREVIEW_TIMEOUT' }); }, play: async () => {} };
  const qc = new PreviewQueue({ adapters: { fake_test: coded } }); const jc = qc.request(fake()); assert.equal(await jc.done, 'failed'); assert.equal(jc.code, 'VOICE_PREVIEW_TIMEOUT'); assert.equal(jc._handles, null);
  const qt = new PreviewQueue({ adapters: { fake_test: createFakeAdapter() } }); const jt = qt.request(fake()); assert.equal(await jt.done, 'completed'); const h = qt.take(jt); assert.ok(Array.isArray(h) && h.length >= 1); assert.equal(qt.take(jt), null, 'ikinci kez verilmez'); assert.equal(jt._handles, null);
});

test('engellenen istek kuyruga girmez ve transporta ulasmaz: export/publish/workflow/arka plan/niyet yok/bilinmeyen saglayici', async () => {
  const m = mk(); const cases = [
    [fake({ useContext: 'publish' }), 'VOICE_PUBLISH_BLOCKED'], [fake({ useContext: 'export_audio' }), 'VOICE_EXPORT_BLOCKED'], [fake({ useContext: 'scheduled_workflow' }), 'VOICE_WORKFLOW_BLOCKED'],
    [fake({ useContext: 'background_response' }), 'VOICE_BACKGROUND_BLOCKED'], [fake({ background: true }), 'VOICE_BACKGROUND_BLOCKED'], [fake({ workflowId: 3 }), 'VOICE_WORKFLOW_BLOCKED'], [fake({ batch: true }), 'VOICE_BATCH_BLOCKED'],
    [fake({ source: 'workflow' }), 'VOICE_SOURCE_REQUIRED'], [fake({ source: undefined }), 'VOICE_SOURCE_REQUIRED'], [fake({ explicitUserIntent: false }), 'VOICE_EXPLICIT_USER_INTENT_REQUIRED'], [fake({ provider: 'kokoro' }), 'VOICE_PROVIDER_NOT_APPROVED'],
    [fake({ text: '  ' }), 'VOICE_TEXT_EMPTY'], [fake({ sessionId: '' }), 'VOICE_INTERACTIVE_SESSION_REQUIRED'], [edge({ useContext: 'video_render' }), 'EDGE_TTS_EXPORT_BLOCKED'], [edge({ automaticReply: true }), 'EDGE_TTS_BACKGROUND_BLOCKED'], [fake({ source: 'hud_preview', useContext: 'explicit_user_hud_preview' }), 'VOICE_TEST_PROVIDER_ONLY'] ];
  for (const [input, code] of cases) { const j = m.q.request(input); assert.equal(j.state, 'blocked', code); assert.equal(j.code, code); assert.equal(await j.done, 'blocked'); }
  assert.equal(m.adapter.calls.length, 0, 'engellenen hicbir istek transporta ulasmadi'); assert.equal(m.q.sessions.size, 0, 'kuyruga alinmadi'); assert.equal(m.q.state('sess-A'), 'idle');
  assert.ok(m.sink.events().every(e => e.allowed === false && !e.to), 'yalniz ret olaylari');
  // Engellenen istek etkin istegi bozmaz
  const live = mk({ prepareMs: 30 }); const j = live.q.request(fake()); live.q.request(fake({ useContext: 'publish' })); assert.equal(j.state, 'queued'); assert.equal(await j.done, 'completed');
});

test('edge_tts: onizleme adaptoru acik degil -> kuyruga girmez; adaptoru olmayan onayli saglayici VOICE_TRANSPORT_NOT_CONNECTED; ag cagrisi yok', async () => {
  const m = mk(); const j = m.q.request(edge()); assert.equal(j.state, 'blocked'); assert.equal(j.code, 'EDGE_TTS_PREVIEW_NOT_ENABLED'); assert.equal(await j.done, 'blocked');
  const k = m.q.request(edge({ provider: 'kokoro_local', locale: 'en', voice: 'mergen', text: 'Hello there.' })); assert.equal(k.state, 'queued'); assert.equal(await k.done, 'failed'); assert.equal(k.code, 'VOICE_TRANSPORT_NOT_CONNECTED');
  assert.equal(m.adapter.calls.length, 0); assert.equal(m.q.state('sess-A'), 'idle'); assert.deepEqual(Object.keys(m.q.adapters), ['fake_test']);
  // Kaynak kodda gercek saglayici/ag/surec/dosya yazimi yok
  for (const f of fs.readdirSync(path.join(__dirname, '..', 'services', 'voice')).filter(x => !['kokoro-adapter.js', 'kokoro-manifest.js'].includes(x))) { const src = fs.readFileSync(path.join(__dirname, '..', 'services', 'voice', f), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(src, /require\(\s*['"](node:)?(child_process|https?|net|tls|dgram|worker_threads|fs|os)['"]|\bfetch\s*\(|execFile|spawn|speech\.platform|edge_tts['"]\s*,|writeFile|createWriteStream|new Audio/, f); }
  // Yerel adaptor: yalniz localhost HTTP, surec/dosya yazimi yok. Manifest dogrulayici: yalniz okuma.
  const ka = fs.readFileSync(path.join(__dirname, '..', 'services', 'voice', 'kokoro-adapter.js'), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  assert.match(ka, /const LOCAL_HOSTS = \['127\.0\.0\.1', 'localhost', '\[::1\]'\]/);
  assert.match(ka, /u\.protocol !== 'http:' \|\| !LOCAL_HOSTS\.includes\(u\.hostname\)/);
  assert.match(ka, /redirect: 'error'/);
  assert.doesNotMatch(ka, /node:child_process|execFile|spawn|writeFile|createWriteStream|speech\.platform|https:/, 'kokoro-adapter has no process, file-write, or external HTTPS access');
  const km = fs.readFileSync(path.join(__dirname, '..', 'services', 'voice', 'kokoro-manifest.js'), 'utf8').replace(/^\s*\/\/.*$/gm, ''); assert.doesNotMatch(km, /writeFile|appendFile|unlink|rename|child_process|\bfetch\s*\(/, 'kokoro-manifest');
});

test('benchmark harness: deterministik fixture, sahte adaptor, yalniz gelistirme raporu; mantikli (gevsek) sinirlar', async () => {
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'voice', 'benchmark-fixture.json'), 'utf8'));
  const r = await B.run({ fixture, iterations: 5 });
  assert.equal(r.developmentOnly, true); assert.equal(r.realProvider, false); assert.equal(r.network, false); assert.match(r.label, /DEVELOPMENT\/TEST ONLY/); assert.match(r.label, /does not represent real provider latency/); assert.equal(r.fixture, 'voice-bench-fixture/1');
  assert.deepEqual(Object.keys(r.metrics), ['input_normalization_ms', 'chunk_planning_ms', 'policy_evaluation_ms', 'cache_key_generation_ms', 'queue_time_to_ready_ms', 'cancellation_latency_ms', 'failure_to_idle_recovery_ms']);
  for (const [k, s] of Object.entries(r.metrics)) { assert.ok(s.n > 0, k); for (const v of [s.median, s.p95, s.max]) assert.ok(Number.isFinite(v) && v >= 0, k); assert.ok(s.median < 1000, k + ': gevsek ust sinir (makine farklarina dayanikli)'); }
  await assert.rejects(B.run({ fixture: null }), /FIXTURE_REQUIRED/);
  assert.deepEqual(PD.validate(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'voice', 'pronunciation-fixture.json'), 'utf8'))), { ok: true, errors: [] });
});

test('bu dosya boyunca hicbir ag cagrisi yapilmadi', () => { assert.equal(fetched, 0); assert.equal(typeof realFetch, 'function'); });
