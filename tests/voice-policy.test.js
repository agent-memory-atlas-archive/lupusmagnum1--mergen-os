// Faz 1A / dilim 1: ses politikasi kapisi, istek sozlesmesi ve gizlilik-oncelikli telemetri. Ag/dosya/gercek sentez yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const P = require('../services/voice/policy');
const C = require('../services/voice/contract');
const T = require('../services/voice/telemetry');

const ok = (o = {}) => ({ provider: 'edge_tts', source: 'hud_preview', useContext: 'explicit_user_hud_preview', explicitUserIntent: true, sessionId: 'sess-1', interactive: true, persistence: 'temporary', ...o });
const req = (o = {}) => ({ provider: 'kokoro_local', source: 'hud_preview', useContext: 'explicit_user_hud_preview', explicitUserIntent: true, sessionId: 'sess-1', text: 'Merhaba dünya.', locale: 'tr-TR', voice: 'tr-TR-AhmetNeural', ...o });
const kok = (o = {}) => ok({ provider: 'kokoro_local', ...o });

test('politika: acik HUD onizlemesi yalniz onayli yerel saglayicida izinli (gecici); edge_tts adaptoru acik degil; kisitlar sabit', () => {
  const e0 = P.evaluate(ok()); assert.equal(e0.allowed, false); assert.equal(e0.code, 'EDGE_TTS_PREVIEW_NOT_ENABLED'); assert.equal(P.PROVIDERS.edge_tts.previewEnabled, false);
  const d = P.evaluate(kok()); assert.equal(d.allowed, true); assert.equal(d.code, 'VOICE_PREVIEW_ALLOWED'); assert.equal(d.policyVersion, 'voice-policy/3');
  const kp = P.PROVIDERS.kokoro_local; assert.deepEqual(kp.allowedContexts, ['explicit_user_hud_preview', 'assistant_explicit_voice_reply', 'approved_video_canary', 'approved_video_render', 'approved_local_upload_preparation']); assert.deepEqual(kp.allowedSources, ['hud_preview', 'assistant_reply', 'video_job']); assert.equal(kp.license, 'Apache-2.0'); assert.equal(kp.local, true);
  for (const k of ['persistence', 'export', 'publish', 'upload', 'messageAttachment', 'workflow', 'schedule', 'background', 'batch', 'automaticReply', 'mediaArtifact']) assert.equal(kp[k], false, 'kokoro ' + k);
  assert.deepEqual(d.constraints, { persistence: 'temporary', export: false, publish: false, upload: false, messageAttachment: false, workflow: false, schedule: false, background: false, batch: false, automaticReply: false, mediaArtifact: false });
  assert.match(d.rationale, /license-uncertainty/); assert.match(d.rationale, /not legal advice/);
  const e = P.PROVIDERS.edge_tts; for (const k of ['persistence', 'export', 'publish', 'upload', 'messageAttachment', 'workflow', 'schedule', 'background', 'batch', 'automaticReply', 'mediaArtifact']) assert.equal(e[k], false, k);
  assert.deepEqual(e.allowedContexts, ['explicit_user_hud_preview']); assert.equal(e.explicitUserIntent, true); assert.equal(e.interactiveSession, true);
});

test('politika: engelli baglamlar makine-okunur kod dondurur; eksik/belirsiz her sey fail-closed', () => {
  const code = o => P.evaluate(ok(o));
  const expect = { video_render: 'EDGE_TTS_EXPORT_BLOCKED', video_narration: 'EDGE_TTS_EXPORT_BLOCKED', render_pipeline: 'EDGE_TTS_EXPORT_BLOCKED', export_audio: 'EDGE_TTS_EXPORT_BLOCKED', export_video: 'EDGE_TTS_EXPORT_BLOCKED',
    publish: 'EDGE_TTS_PUBLISH_BLOCKED', scheduled_publish: 'EDGE_TTS_PUBLISH_BLOCKED', upload: 'EDGE_TTS_PUBLISH_BLOCKED', share: 'EDGE_TTS_PUBLISH_BLOCKED', message_attachment: 'EDGE_TTS_PUBLISH_BLOCKED', connector_delivery: 'EDGE_TTS_PUBLISH_BLOCKED',
    social: 'EDGE_TTS_PUBLISH_BLOCKED', youtube: 'EDGE_TTS_PUBLISH_BLOCKED', podcast: 'EDGE_TTS_PUBLISH_BLOCKED', advertising: 'EDGE_TTS_PUBLISH_BLOCKED', commerce: 'EDGE_TTS_PUBLISH_BLOCKED', monetization: 'EDGE_TTS_PUBLISH_BLOCKED',
    workflow: 'EDGE_TTS_WORKFLOW_BLOCKED', scheduled_workflow: 'EDGE_TTS_WORKFLOW_BLOCKED', schedule: 'EDGE_TTS_WORKFLOW_BLOCKED', background_response: 'EDGE_TTS_BACKGROUND_BLOCKED', background_job: 'EDGE_TTS_BACKGROUND_BLOCKED',
    automatic_reply: 'EDGE_TTS_BACKGROUND_BLOCKED', batch: 'EDGE_TTS_BATCH_BLOCKED', artifact: 'EDGE_TTS_PERSISTENCE_BLOCKED', asset: 'EDGE_TTS_PERSISTENCE_BLOCKED', proof: 'EDGE_TTS_PERSISTENCE_BLOCKED', evidence: 'EDGE_TTS_PERSISTENCE_BLOCKED', internal_test: 'EDGE_TTS_PREVIEW_ONLY' };
  for (const [ctx, c] of Object.entries(expect)) { const d = code({ useContext: ctx }); assert.equal(d.allowed, false, ctx); assert.equal(d.code, c, ctx); }
  // Her tanimli baglam ya onizleme ya da engelli: tabloda aciklanmamis baglam kalmadi
  for (const ctx of Object.keys(P.CONTEXTS)) if (ctx !== 'explicit_user_hud_preview') assert.equal(code({ useContext: ctx }).allowed, false, ctx);
  assert.equal(code({ useContext: undefined }).code, 'VOICE_CONTEXT_REQUIRED'); assert.equal(code({ useContext: 'something_new' }).code, 'VOICE_CONTEXT_REQUIRED'); assert.equal(code({ useContext: '' }).code, 'VOICE_CONTEXT_REQUIRED');
  assert.ok(code({ source: undefined }).reasons.includes('VOICE_SOURCE_REQUIRED')); assert.ok(code({ source: 'workflow' }).reasons.includes('VOICE_SOURCE_REQUIRED'));
  assert.equal(code({ explicitUserIntent: false }).code, 'VOICE_EXPLICIT_USER_INTENT_REQUIRED'); assert.equal(code({ explicitUserIntent: 'yes' }).code, 'VOICE_EXPLICIT_USER_INTENT_REQUIRED'); assert.equal(code({ explicitUserIntent: undefined }).allowed, false);
  assert.equal(code({ sessionId: '' }).code, 'VOICE_INTERACTIVE_SESSION_REQUIRED'); assert.equal(code({ sessionId: undefined }).allowed, false); assert.equal(code({ interactive: false }).code, 'VOICE_INTERACTIVE_SESSION_REQUIRED');
  assert.equal(code({ persistence: 'persistent' }).code, 'EDGE_TTS_PERSISTENCE_BLOCKED'); assert.equal(code({ persistence: 'file' }).allowed, false);
  assert.equal(code({ batch: true }).code, 'EDGE_TTS_BATCH_BLOCKED'); assert.equal(code({ background: true }).code, 'EDGE_TTS_BACKGROUND_BLOCKED'); assert.equal(code({ automaticReply: true }).code, 'EDGE_TTS_BACKGROUND_BLOCKED');
  assert.equal(code({ workflowId: 4 }).code, 'EDGE_TTS_WORKFLOW_BLOCKED'); assert.equal(code({ scheduleId: 0 }).code, 'EDGE_TTS_WORKFLOW_BLOCKED');
  assert.equal(code({ source: 'internal_test' }).code, 'EDGE_TTS_PREVIEW_ONLY', 'edge_tts test kaynagindan cagrilamaz');
  for (const p of ['kokoro', 'chatterbox', 'openai', '', null, undefined, 'EDGE_TTS', '__proto__', 'constructor']) assert.equal(code({ provider: p }).code, 'VOICE_PROVIDER_NOT_APPROVED', String(p));
  for (const bad of [null, undefined, 'x', 5, [], () => {}]) assert.equal(P.evaluate(bad).code, 'VOICE_REQUEST_MALFORMED');
  // Sahte saglayici yalniz test kaynagindan; HUD kaynagindan kullanilamaz
  assert.equal(P.evaluate(ok({ provider: 'fake_test', source: 'internal_test' })).allowed, true); assert.equal(P.evaluate(ok({ provider: 'fake_test' })).code, 'VOICE_TEST_PROVIDER_ONLY');
  assert.equal(P.evaluate(ok({ provider: 'fake_test', source: 'internal_test', useContext: 'publish' })).code, 'VOICE_PUBLISH_BLOCKED');
});

test('politika: kod mesajlari guvenli ve tam; matris yalniz onizlemeyi izinli gosterir', () => {
  const m = P.matrix(); const edge = m.find(x => x.provider === 'edge_tts');
  assert.deepEqual(edge.contexts.filter(c => c.allowed).map(c => c.useContext), [], 'edge_tts hicbir baglamda izinli degil');
  assert.equal(edge.contexts.find(c => c.useContext === 'explicit_user_hud_preview').code, 'EDGE_TTS_PREVIEW_NOT_ENABLED');
  assert.deepEqual(m.find(x => x.provider === 'kokoro_local').contexts.filter(c => c.allowed).map(c => c.useContext), ['explicit_user_hud_preview', 'assistant_explicit_voice_reply'], 'kokoro: onizleme + acik asistan yaniti; video baglamlari onay ister');
  for (const ctx of ['video_narration', 'export_audio', 'publish', 'upload', 'message_attachment', 'scheduled_workflow', 'schedule', 'background_response', 'automatic_reply', 'batch', 'artifact']) assert.equal(P.evaluate(kok({ useContext: ctx })).allowed, false, 'kokoro ' + ctx);
  assert.equal(P.evaluate(kok({ explicitUserIntent: false })).code, 'VOICE_EXPLICIT_USER_INTENT_REQUIRED'); assert.equal(P.evaluate(kok({ sessionId: '' })).code, 'VOICE_INTERACTIVE_SESSION_REQUIRED'); assert.equal(P.evaluate(kok({ source: 'internal_test' })).allowed, false);
  for (const c of edge.contexts) assert.ok(P.REASON_MESSAGES[c.code], c.code);
  for (const [k, v] of Object.entries(P.REASON_MESSAGES)) { assert.match(k, /^[A-Z_]+$/); assert.doesNotMatch(v, /https?:|\.com|speech\.platform|key|token|endpoint/i, k); }
  assert.equal(P.message('NOPE'), 'Voice request blocked.');
  assert.ok(Object.isFrozen(P.PROVIDERS.edge_tts) && Object.isFrozen(P.evaluate(ok())) && Object.isFrozen(P.evaluate(kok())));
});

test('sozlesme: gecerli istek; iptal tutamagi; bos/asiri/gecersiz girdi ve bilinmeyen/gizli alan reddi', () => {
  const r = C.createRequest(req(), { now: () => 1000, mono: () => 5, id: () => 'vr_fixedid01' });
  assert.equal(r.ok, true, JSON.stringify(r.errors)); const q = r.request;
  assert.equal(q.requestId, 'vr_fixedid01'); assert.equal(q.createdAt, 1000); assert.equal(q.createdMono, 5); assert.equal(q.rate, 1); assert.equal(q.pitch, 0); assert.equal(q.persistence, 'temporary'); assert.equal(q.contract, 'voice-request/1');
  assert.equal(q.signal.aborted, false); q.cancel(); assert.equal(q.signal.aborted, true); assert.ok(Object.isFrozen(q));
  const codes = o => C.createRequest(req(o)).errors.map(e => e.code);
  assert.deepEqual(codes({ text: '' }), ['VOICE_TEXT_EMPTY']); assert.deepEqual(codes({ text: '   \n\t ' }), ['VOICE_TEXT_EMPTY']); assert.deepEqual(codes({ text: 5 }), ['VOICE_TEXT_EMPTY']);
  assert.deepEqual(codes({ text: 'a'.repeat(1501) }), ['VOICE_TEXT_TOO_LONG']); assert.equal(C.createRequest(req({ text: 'a '.repeat(750) })).ok, true, 'tam sinirda kabul');
  for (const l of ['xx-YY', 'english', 'tr_TR', '', 'TR', 'tr-tr', 5, 'sv-SE']) assert.ok(codes({ locale: l }).includes('VOICE_LOCALE_INVALID'), String(l));
  for (const l of ['en', 'tr-TR', 'ar-SA', 'zh-CN', 'pt-BR', 'ja']) assert.equal(C.createRequest(req({ locale: l })).ok, true, l);
  for (const v of ['', 'a', 'bad voice', '../x', 'x'.repeat(65), 5, 'voice;rm']) assert.ok(codes({ voice: v }).includes('VOICE_VOICE_INVALID'), String(v));
  for (const x of [0.49, 2.01, NaN, Infinity, '1', null]) assert.ok(codes({ rate: x }).includes('VOICE_RATE_INVALID'), String(x));
  for (const x of [-13, 12.5, NaN, '0']) assert.ok(codes({ pitch: x }).includes('VOICE_PITCH_INVALID'), String(x));
  assert.ok(codes({ source: undefined }).includes('VOICE_SOURCE_REQUIRED')); assert.ok(codes({ useContext: undefined }).includes('VOICE_CONTEXT_REQUIRED')); assert.ok(codes({ useContext: 'to_the_moon' }).includes('VOICE_DESTINATION_INVALID'));
  assert.ok(codes({ explicitUserIntent: undefined }).includes('VOICE_EXPLICIT_USER_INTENT_REQUIRED')); assert.deepEqual(codes({ explicitUserIntent: false }), ['VOICE_EXPLICIT_USER_INTENT_REQUIRED']);
  for (const ctx of ['export_audio', 'publish', 'scheduled_workflow', 'video_render', 'upload', 'message_attachment']) { const x = C.createRequest(req({ useContext: ctx })); assert.equal(x.ok, false, ctx); assert.equal(x.request, null); assert.equal(x.decision.allowed, false); }
  assert.deepEqual(codes({ provider: 'edge_tts' }), ['EDGE_TTS_PREVIEW_NOT_ENABLED'], 'edge_tts onizleme istegi sozlesmede reddedilir');
  for (const k of ['apiKey', 'api_key', 'token', 'authToken', 'secret', 'password', 'Authorization', 'cookie', 'credentials', 'privateKey']) { const e = C.createRequest(req({ [k]: 'x' })).errors; assert.deepEqual(e.map(x => x.code), ['VOICE_SECRET_FIELD_REJECTED'], k); assert.ok(!JSON.stringify(e).includes(k), 'alan adi sizmaz'); }
  assert.deepEqual(codes({ endpoint: 'x' }), ['VOICE_UNKNOWN_FIELD']); assert.deepEqual(codes({ outputPath: 'C:/x.mp3' }), ['VOICE_UNKNOWN_FIELD']);
  assert.deepEqual(codes({ text: 'my key is ghp_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8' }), ['VOICE_TEXT_CONTAINS_SECRET']);
  assert.deepEqual(codes({ requestId: 'short' }), ['VOICE_REQUEST_ID_INVALID']);
  for (const bad of [null, 'x', []]) assert.equal(C.createRequest(bad).errors[0].code, 'VOICE_REQUEST_MALFORMED');
});

test('telemetri: metin saklanmaz (uzunluk + ozet), oturum kimligi kisaltilir, bilinmeyen alan dusurulur, yalniz bellek', () => {
  const s = T.createSink({ max: 3, now: () => 42 });
  const text = 'Gizli olmayan ama saklanmamasi gereken kullanici metni';
  const e = s.record({ type: 'request_accepted', requestId: 'vr_1', sessionRef: T.sessionRef('session-abcdef-123456'), provider: 'edge_tts', useContext: 'explicit_user_hud_preview', ...T.textMeta(text), text, sessionId: 'session-abcdef-123456', voiceEndpoint: 'x', extra: 1 });
  assert.equal(e.textLength, text.length); assert.match(e.textHash, /^[0-9a-f]{16}$/); assert.match(e.sessionRef, /^[0-9a-f]{8}$/); assert.equal(e.at, 42);
  const dump = JSON.stringify(s.events()); for (const bad of [text, 'session-abcdef-123456', 'voiceEndpoint', 'extra']) assert.ok(!dump.includes(bad), bad);
  assert.equal(s.record({ type: 'unknown' }), null); for (let i = 0; i < 5; i++) s.record({ type: 'queue_state', to: 'queued' }); assert.equal(s.events().length, 3, 'halka siniri');
  assert.equal(s.kind, 'memory'); assert.equal(T.sessionRef(''), null);
  for (const f of ['policy.js', 'contract.js', 'telemetry.js']) { const src = fs.readFileSync(path.join(__dirname, '..', 'services', 'voice', f), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(src, /require\(\s*['"](node:)?(fs|child_process|https?|net|worker_threads)['"]|\bfetch\s*\(|core\/db/, f + ': dosya/ag/surec/DB yok'); }
});
