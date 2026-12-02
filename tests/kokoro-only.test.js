// Kokoro-only (voice-policy/3): tek etkin yerel ses saglayicisi, dil/ses tablosu, baglamlar, video seslendirme karari.
// Gercek sentez yok: canli ses kapisi sahte adaptorle calistirilir; ag yasak.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const P = require('../services/voice/policy');
const KM = require('../services/voice/kokoro-manifest');
const { createVoiceGate, SUPPORTED_LOCALES, scriptMatches } = require('../services/voice/preview');

let netCalls = 0; const prevFetch = global.fetch; global.fetch = async (...a) => { netCalls++; return prevFetch(...a); };
const ROOT = path.join(__dirname, '..');
const LOCALES = { 'en-US': 'am_michael', 'en-GB': 'bm_george', es: 'ef_dora', fr: 'ff_siwis', hi: 'hf_alpha', it: 'if_sara', ja: 'jf_alpha', 'pt-BR': 'pf_dora', 'zh-CN': 'zf_xiaobei' };
const FIX = { 'en-US': 'Hello, your note is saved and ready.', 'en-GB': 'Hello, your note is saved and ready.', es: 'Tu nota está guardada y lista.', fr: 'Votre note est enregistrée et prête.', hi: 'आपका नोट सहेज लिया गया है।', it: 'La tua nota è stata salvata ed è pronta.', ja: 'メモを保存しました。', 'pt-BR': 'A sua nota foi guardada e está pronta.', 'zh-CN': '你的笔记已保存。' };
const FIVE = ['explicit_user_hud_preview', 'assistant_explicit_voice_reply', 'approved_video_canary', 'approved_video_render', 'approved_local_upload_preparation'];
function wav(seconds = 0.3, sr = 24000) { const n = Math.round(seconds * sr); const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + n * 2, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(n * 2, 40); return Buffer.concat([h, Buffer.alloc(n * 2)]); }
function mk() { const calls = []; const logs = [];
  const adapter = { name: 'kokoro_local', health: async () => ({ available: true, code: 'VOICE_PROVIDER_AVAILABLE' }), play: async () => ({ handedOff: true }),
    prepare: async (chunk, { request } = {}) => { calls.push({ text: chunk.text, locale: request.locale, voice: request.voice, context: request.useContext, provider: request.provider }); return { index: chunk.index, wav: wav(), seconds: 0.3, sampleRate: 24000 }; } };
  return { calls, logs, gate: createVoiceGate({ adapter, log: m => logs.push(m) }) }; }
const CTX = o => ({ source: 'hud_preview', useContext: 'explicit_user_hud_preview', explicitUserIntent: true, sessionId: 'hud-local', ...o });
const code = p => p.then(() => 'NO_ERROR', e => e.code);
const base = o => ({ provider: 'kokoro_local', source: 'hud_preview', useContext: 'explicit_user_hud_preview', explicitUserIntent: true, sessionId: 's', interactive: true, ...o });

test('saglayici secimi: Kokoro tek etkin saglayici; Chatterbox devre disi; Edge-TTS kapali; bilinmeyen saglayici engelli; yedek zinciri yok', () => {
  assert.equal(P.POLICY_VERSION, 'voice-policy/3');
  const active = Object.entries(P.PROVIDERS).filter(([, p]) => !p.testOnly && !p.disabled && p.previewEnabled === true).map(([k]) => k); assert.deepEqual(active, ['kokoro_local']);
  assert.deepEqual(P.PROVIDERS.kokoro_local.allowedContexts, FIVE); assert.equal(P.PROVIDERS.kokoro_local.local, true);
  assert.equal(P.evaluate(base({ provider: 'chatterbox_local' })).code, 'CHATTERBOX_EXPERIMENTAL_DISABLED'); assert.equal(P.evaluate(base({ provider: 'edge_tts' })).code, 'EDGE_TTS_PREVIEW_NOT_ENABLED');
  for (const p of ['openai', 'azure', 'cloud_tts', 'chatterbox_multilingual', 'kokoro', '', undefined, '__proto__']) assert.equal(P.evaluate(base({ provider: p })).code, 'VOICE_PROVIDER_NOT_APPROVED', String(p));
  for (const f of ['services/voice/policy.js', 'services/voice/preview.js', 'services/voice/kokoro-adapter.js']) assert.doesNotMatch(fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/^\s*\/\/.*$/gm, ''), /fallbackProvider\s*=|chatterbox-runtime|chatterbox-voice|8770|edge_tts['"]\s*\)/, f);
});

test('dil tablosu: 9 dil icin tek resmi ses; tr/ar/ru/ko ve bilinmeyen diller yalniz metin; ses baska dile zorlanamaz; manifest ile birebir', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(P.KOKORO_LOCALES).map(([k, v]) => [k, v.voice])), LOCALES);
  assert.deepEqual([...P.TEXT_ONLY_LOCALES], ['tr', 'ar', 'ru', 'ko']); assert.deepEqual([...P.VIDEO_LOCALES], ['en-US', 'en-GB']); assert.equal(P.DEFAULT_VIDEO_LOCALE, 'en-US');
  for (const [l, v] of Object.entries(LOCALES)) { const r = P.voiceForLocale(l); assert.equal(r.ok, true, l); assert.equal(r.voice, v); assert.equal(P.voiceForLocale(l, v).ok, true); }
  assert.equal(P.resolveLocale('en').locale, 'en-US'); assert.equal(P.resolveLocale('pt').locale, 'pt-BR'); assert.equal(P.resolveLocale('zh').locale, 'zh-CN');
  for (const l of ['tr', 'tr-TR', 'ar', 'ar-SA', 'ru', 'ru-RU', 'ko', 'ko-KR', 'de', 'de-DE', 'pt-PT', 'zh-TW', 'es-MX', 'en-AU', 'xx', '', null, undefined, 5, {}]) { assert.equal(P.resolveLocale(l), null, String(l)); assert.equal(P.voiceForLocale(l).code, 'VOICE_LOCALE_NOT_SUPPORTED', String(l)); }
  // capraz dil ses ve karisim reddi
  for (const [l, v] of [['fr', 'am_michael'], ['en-US', 'ff_siwis'], ['ja', 'zf_xiaobei'], ['es', 'mergen'], ['en-US', 'am_fenrir+am_michael'], ['hi', 'jf_alpha']]) assert.equal(P.voiceForLocale(l, v).code, 'KOKORO_VOICE_LOCALE_MISMATCH', l + ':' + v);
  assert.equal(new Set(Object.values(LOCALES)).size, 9, 'her dilin kendi sesi');
  const m = KM.load(); assert.deepEqual(KM.validate(m), { ok: true, errors: [] }); assert.deepEqual(m.allowed_use, FIVE); assert.deepEqual(m.text_only_locales, ['tr', 'ar', 'ru', 'ko']);
  assert.deepEqual(Object.fromEntries(Object.entries(m.locales).map(([k, v]) => [k, v.voice])), LOCALES); for (const [k, v] of Object.entries(m.locales)) assert.equal(v.lang, P.KOKORO_LOCALES[k].lang, k);
  assert.match(m.locale_smoke.result, /^9\/9 locales produced audio/); assert.match(m.voice.policy, /no blends, no cross-language use, no cloning/);
  for (const bad of [{ ...m, locales: { ...m.locales, tr: { lang: 'tr', voice: 'am_michael' } } }, { ...m, locales: { ...m.locales, fr: { lang: 'fr-fr', voice: 'am_michael' } } }, { ...m, allowed_use: ['explicit_user_hud_preview'] }, { ...m, allowed_use: [...FIVE, 'public_publish'] }]) assert.equal(KM.validate(bad).ok, false);
});

test('baglamlar: onizleme/asistan yalniz acik niyet + oturumla; video baglamlari is + onay + on kontrol ister; yayin/workflow/arka plan vb. engelli; kill switch hepsini engeller', () => {
  assert.equal(P.evaluate(base()).code, 'VOICE_PREVIEW_ALLOWED'); assert.equal(P.evaluate(base({ useContext: 'assistant_explicit_voice_reply', source: 'assistant_reply' })).code, 'VOICE_ASSISTANT_REPLY_ALLOWED');
  for (const c of ['explicit_user_hud_preview', 'assistant_explicit_voice_reply']) { assert.equal(P.evaluate(base({ useContext: c, explicitUserIntent: false })).code, 'VOICE_EXPLICIT_USER_INTENT_REQUIRED', c); assert.equal(P.evaluate(base({ useContext: c, sessionId: '' })).code, 'VOICE_INTERACTIVE_SESSION_REQUIRED', c); assert.equal(P.evaluate(base({ useContext: c, automaticReply: true })).allowed, false); assert.equal(P.evaluate(base({ useContext: c, background: true })).allowed, false); }
  const vid = o => ({ provider: 'kokoro_local', source: 'video_job', jobId: 7, approvalId: 61, preflight: true, killSwitch: false, ...o });
  for (const c of ['approved_video_canary', 'approved_video_render', 'approved_local_upload_preparation']) {
    assert.equal(P.evaluate(vid({ useContext: c })).code, 'VOICE_VIDEO_NARRATION_ALLOWED', c);
    for (const miss of [{ jobId: undefined }, { approvalId: undefined }, { preflight: false }, { preflight: undefined }, { killSwitch: undefined }, { jobId: 0 }, { approvalId: '' }]) assert.equal(P.evaluate(vid({ useContext: c, ...miss })).code, 'VOICE_VIDEO_APPROVAL_REQUIRED', c + JSON.stringify(miss));
    assert.equal(P.evaluate(vid({ useContext: c, killSwitch: true })).allowed, false); assert.ok(P.evaluate(vid({ useContext: c, killSwitch: true })).reasons.includes('VOICE_KILL_SWITCH_ACTIVE'));
    assert.equal(P.evaluate(base({ useContext: c })).code, 'VOICE_VIDEO_APPROVAL_REQUIRED', 'acik niyet + oturum video onayinin yerine gecmez');
    assert.equal(P.evaluate(vid({ useContext: c })).constraints.publish, false);
  }
  for (const c of ['public_publish', 'workflow', 'schedule', 'scheduled_workflow', 'background_response', 'background_job', 'automatic_reply', 'batch', 'email', 'dm', 'message_attachment', 'connector', 'social_post', 'publish', 'upload', 'unknown', 'video_narration', undefined])
    for (const r of [base({ useContext: c }), vid({ useContext: c })]) assert.equal(P.evaluate(r).allowed, false, String(c));
  for (const c of FIVE) assert.equal(P.evaluate({ ...base({ useContext: c }), ...vid({ useContext: c }), source: c.startsWith('approved') ? 'video_job' : 'hud_preview', killSwitch: true }).allowed, false, 'kill switch: ' + c);
  assert.equal(P.evaluate(base({ persistence: 'job_artifact' })).allowed, false, 'etkilesimli ses kalici olamaz');
});

test('video seslendirme: yalniz Ingilizce + onayli is; diger diller VIDEO_LOCALE_NOT_SUPPORTED; onaysiz/on kontrolsuz engelli; yayin ayri', () => {
  const ok = o => P.videoNarration({ context: 'approved_video_canary', jobId: 7, approvalId: 61, preflight: true, killSwitch: false, ...o });
  assert.deepEqual({ ...ok() }, { allowed: true, code: 'VOICE_VIDEO_NARRATION_ALLOWED', provider: 'kokoro_local', useContext: 'approved_video_canary', locale: 'en-US', lang: 'en-us', voice: 'am_michael', policyVersion: 'voice-policy/3' });
  assert.equal(ok({ locale: 'en-GB' }).voice, 'bm_george'); assert.equal(ok({ context: 'approved_video_render' }).allowed, true);
  for (const l of ['es', 'fr', 'hi', 'it', 'ja', 'pt-BR', 'zh-CN', 'tr', 'ar', 'ru', 'ko', 'de', 'xx', null]) assert.equal(ok({ locale: l }).code, 'VIDEO_LOCALE_NOT_SUPPORTED', String(l));
  assert.equal(ok({ voice: 'ff_siwis' }).code, 'KOKORO_VOICE_LOCALE_MISMATCH');
  for (const miss of [{ jobId: undefined }, { approvalId: undefined }, { preflight: false }, { killSwitch: undefined }]) assert.equal(ok(miss).code, 'VOICE_VIDEO_APPROVAL_REQUIRED', JSON.stringify(miss));
  assert.equal(ok({ killSwitch: true }).allowed, false);
  for (const c of ['approved_local_upload_preparation', 'explicit_user_hud_preview', 'public_publish', 'video_narration', undefined]) assert.equal(ok({ context: c }).code, 'VOICE_CONTEXT_REQUIRED', String(c));
  for (const p of ['chatterbox_local', 'edge_tts', 'cloud']) assert.equal(ok({ provider: p }).allowed, false, p);
  assert.deepEqual({ ...P.videoCapability() }, { available: true, provider: 'kokoro_local', locale: 'en-US', reasonCode: null, contexts: ['approved_video_canary', 'approved_video_render'], policyVersion: 'voice-policy/3' });
  assert.equal(P.videoCapability('tr').reasonCode, 'VIDEO_LOCALE_NOT_SUPPORTED'); assert.equal(P.videoCapability('es').available, false);
  // Eski render baglami hala kapali: render hatti bu politikaya ayri bir adimla baglanir
  assert.equal(P.narrationDecision('kokoro_local', 'video_narration').allowed, false);
});

test('canli ses kapisi: 9 dilde dogru dil/ses ile tek istek; tr/ar/ru/ko ve belirsiz metin saglayiciya ulasmaz; asistan yaniti yalniz acik niyetle; video baglami bu kapidan gecemez', async () => {
  assert.deepEqual([...SUPPORTED_LOCALES], ['en', 'pt', 'zh', 'en-US', 'en-GB', 'es', 'fr', 'hi', 'it', 'ja', 'pt-BR', 'zh-CN']);
  const { calls, logs, gate } = mk();
  for (const [l, v] of Object.entries(LOCALES)) { const n = calls.length; const out = await gate.synthesize(FIX[l], undefined, CTX({ locale: l })); assert.ok(Buffer.isBuffer(out), l);
    assert.equal(calls.length, n + 1, l); assert.deepEqual({ locale: calls[n].locale, voice: calls[n].voice, context: calls[n].context, provider: calls[n].provider }, { locale: l, voice: v, context: 'explicit_user_hud_preview', provider: 'kokoro_local' });
    assert.equal(out.voice.locale, l); assert.equal(out.voice.voiceId, v); assert.equal(out.voice.temporary, true); assert.equal(out.voice.exportable, false); }
  const n0 = calls.length;
  // yalniz metin dilleri ve bilinmeyenler: Chatterbox/Edge/bulut cagrilmaz, hata doner
  for (const [l, t] of [['tr', 'Merhaba, notunuz kaydedildi.'], ['tr-TR', 'Merhaba, notunuz kaydedildi.'], ['ar', 'تم حفظ ملاحظتك.'], ['ru', 'Ваша заметка сохранена.'], ['ko', '메모를 저장했습니다.'], ['de', 'Deine Notiz ist gespeichert.'], ['pt-PT', 'A sua nota foi guardada.'], ['xx', 'Hello there.']]) assert.equal(await code(gate.synthesize(t, undefined, CTX({ locale: l }))), 'VOICE_LOCALE_NOT_SUPPORTED', l);
  for (const l of [undefined, null, '']) assert.equal(await code(gate.synthesize('Hello there.', undefined, CTX({ locale: l }))), 'VOICE_LOCALE_REQUIRED', String(l));
  for (const l of ['english', 'EN', 'en_US', 5]) assert.equal(await code(gate.synthesize('Hello there.', undefined, CTX({ locale: l }))), 'VOICE_LOCALE_INVALID', String(l));
  // ses/dil uyumsuzlugu ve capraz dil
  assert.equal(await code(gate.synthesize(FIX.fr, undefined, CTX({ locale: 'fr', voice: 'am_michael' }))), 'KOKORO_VOICE_LOCALE_MISMATCH'); assert.equal(await code(gate.synthesize(FIX['en-US'], undefined, CTX({ locale: 'en-US', voice: 'mergen' }))), 'KOKORO_VOICE_LOCALE_MISMATCH');
  // beyan edilen dil ile metin uyusmuyor
  for (const [l, t] of [['ja', 'Hello there, this is English.'], ['hi', 'Hello there, this is English.'], ['zh-CN', 'メモを保存しました。'], ['hi', 'تم حفظ ملاحظتك.'], ['es', 'Привет мир'], ['fr', 'Hello, this is clearly an English sentence.'], ['it', 'Merhaba, bugün nasılsın?'], ['en-US', 'Tu nota está guardada.'], ['en-GB', 'メモを保存しました。'], ['es', '12345 !!!']]) assert.equal(await code(gate.synthesize(t, undefined, CTX({ locale: l }))), 'VOICE_LOCALE_AMBIGUOUS', l + ': ' + t);
  assert.equal(await code(gate.synthesize(FIX.es, 'en', CTX({ locale: 'es' }))), 'VOICE_LOCALE_AMBIGUOUS', 'sunucu dil ipucu uyusmuyor');
  assert.equal(await code(gate.synthesize('Hello � there', undefined, CTX({ locale: 'en-US' }))), 'VOICE_TEXT_ENCODING_INVALID');
  assert.equal(calls.length, n0, 'reddedilen hicbir istek saglayiciya ulasmadi');
  // asistan sesli yaniti: acik niyet + oturum; otomatik/arka plan degil
  const a = await gate.synthesize(FIX['en-US'], undefined, CTX({ locale: 'en-US', source: 'assistant_reply', useContext: 'assistant_explicit_voice_reply' })); assert.equal(a.voice.context, 'assistant_explicit_voice_reply'); assert.equal(calls[calls.length - 1].context, 'assistant_explicit_voice_reply');
  const n1 = calls.length;
  assert.equal(await code(gate.synthesize(FIX['en-US'], undefined, CTX({ locale: 'en-US', useContext: 'assistant_explicit_voice_reply', explicitUserIntent: false }))), 'VOICE_EXPLICIT_USER_INTENT_REQUIRED');
  assert.notEqual(await code(gate.synthesize(FIX['en-US'], undefined, CTX({ locale: 'en-US', useContext: 'assistant_explicit_voice_reply', automaticReply: true }))), 'NO_ERROR');
  assert.notEqual(await code(gate.synthesize(FIX['en-US'], undefined, CTX({ locale: 'en-US', useContext: 'assistant_explicit_voice_reply', sessionId: '' }))), 'NO_ERROR');
  // video ve engelli baglamlar etkilesimli kapidan gecemez (onay kimligi verilse bile)
  for (const c of ['approved_video_canary', 'approved_video_render', 'approved_local_upload_preparation', 'public_publish', 'workflow', 'schedule', 'background_response', 'batch', 'email', 'dm', 'connector', 'social_post', 'nope'])
    assert.notEqual(await code(gate.synthesize(FIX['en-US'], undefined, CTX({ locale: 'en-US', useContext: c, source: 'video_job', jobId: 7, approvalId: 61, preflight: true }))), 'NO_ERROR', c);
  for (const p of ['chatterbox_local', 'edge_tts', 'cloud_tts']) assert.notEqual(await code(gate.synthesize(FIX['en-US'], undefined, CTX({ locale: 'en-US', provider: p }))), 'NO_ERROR', p);
  assert.equal(calls.length, n1, 'engelli baglam/saglayici isteklerinde sentez yok');
  assert.ok(logs.every(l => !Object.values(FIX).some(t => l.includes(t)) && /policy=voice-policy\/3$/.test(l)), 'loglarda metin yok');
  const st = await gate.status(); assert.equal(st.activeProvider, 'kokoro_local'); assert.equal(st.onlyActiveProvider, true); assert.deepEqual(st.voices, LOCALES); assert.deepEqual(st.contexts, FIVE); assert.deepEqual(st.chatterbox, undefined);
  assert.deepEqual(st.assistantVoiceReply, { default: 'off', scope: 'active HUD session only', automatic: false }); assert.equal(st.cloud, false); assert.equal(st.voiceCloning, false); assert.deepEqual(st.edgeTts, { enforced: true, previewEnabled: false, fallback: false });
  assert.equal(scriptMatches('hi', FIX.hi), true); assert.equal(scriptMatches('zh', FIX.ja), false); assert.equal(scriptMatches('es', FIX.es), true); assert.equal(netCalls, 0);
});

test('Python ses sunucusu: dil/ses tablosu manifestten; karisim, dil tahmini, klonlama yok; baglam ve dil kontrolu sentezden once; yalniz 127.0.0.1', () => {
  const py = fs.readFileSync(path.join(ROOT, 'studio', 'voice.py'), 'utf8');
  assert.match(py, /def synth\(text, locale=None, speed=None, context=None, voice=None\):/); assert.match(py, /if context not in CONTEXTS: raise RuntimeError\("KOKORO_CONTEXT_BLOCKED"\)\n    loc, lang, vid = resolve\(locale, voice\)\n    if context in VIDEO_CONTEXTS and not loc\.startswith\("en-"\): raise RuntimeError\("VIDEO_LOCALE_NOT_SUPPORTED"\)/);
  assert.match(py, /row = locales\(\)\.get\(loc\) if loc else None/); assert.match(py, /k\.create\(text, voice=vid, speed=speed or SPEED, lang=lang\)/);
  assert.doesNotMatch(py, /get_voice_style|^MIX = |def detect|import edge_tts|chatterbox|0\.0\.0\.0|audio_prompt_path/im);
  for (const c of FIVE) assert.match(py, new RegExp('"' + c + '"')); assert.match(py, /ThreadingHTTPServer\(\("127\.0\.0\.1", port\), H\)/); assert.match(py, /"voice_blend": False, "voice_cloning": False, "fallback": False/);
  assert.match(py, /raise RuntimeError\("VOICE_CLONING_BLOCKED"\)/);
  const ad = fs.readFileSync(path.join(ROOT, 'services', 'voice', 'kokoro-adapter.js'), 'utf8'); assert.match(ad, /locale: \(request && request\.locale\) \|\| 'en-US', voice: request && request\.voice \? request\.voice : undefined, context: \(request && request\.useContext\) \|\| 'explicit_user_hud_preview'/);
  assert.match(ad, /const LOCAL_HOSTS = \['127\.0\.0\.1', 'localhost', '\[::1\]'\];/);
});
