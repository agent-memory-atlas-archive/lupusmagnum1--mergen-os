// Mergen OS - Voice Foundation (Faz 1A / dilim 1): merkezi ses politikasi kapisi. SAF: dosya/ag/DB yok.
// Karar B (2026-10-04): edge_tts yalnizca kullanicinin acikca baslattigi gecici HUD onizlemesinde kullanilabilir;
// video seslendirme, export, render, publish, upload, mesaj eki, workflow/schedule, arka plan, toplu uretim, otomatik
// sesli yanit ve kalici saklama ENGELLI. Gerekce: lisans belirsizligi / yayin icin acik hak yok. Bu hukuki gorus degil,
// urun guvenlik ve uyumluluk varsayilanidir. Bilinmeyen/eksik her sey fail-closed reddedilir.
// Dilim 2 (2026-10-04): kapi canli TTS yollarina baglandi (services/voice/preview.js). edge_tts icin onizleme adaptoru ACILMADI
// (EDGE_TTS_PREVIEW_NOT_ENABLED); onayli yerel saglayici kokoro_local yalnizca acik, gecici HUD onizlemesinde kullanilir.
'use strict';

// voice-policy/3 (2026-10-04, Kokoro-only): kokoro_local TEK etkin yerel saglayicidir. Izinli baglamlar: acik HUD onizlemesi,
// acik asistan sesli yaniti, onayli video canary/render ve onayli yerel yukleme hazirligi. chatterbox_local KALDIRILDI (2026-10-10; bu adla gelen istek
// CHATTERBOX_EXPERIMENTAL_DISABLED ile reddedilmeye devam eder); edge_tts kapali ve asla yedek degildir. Bulut TTS ve ses klonlama yoktur.
const POLICY_VERSION = 'voice-policy/3';
const RATIONALE = 'license-uncertainty / no explicit rights for publishing (product safety default; not legal advice)';
const PREVIEW = 'explicit_user_hud_preview';

// Kullanim baglami -> kategori. Listede olmayan baglam = bilinmeyen = engelli.
const CONTEXTS = Object.freeze({
  explicit_user_hud_preview: 'preview', internal_test: 'test',
  assistant_explicit_voice_reply: 'assistant',
  approved_video_canary: 'approved_video', approved_video_render: 'approved_video', approved_local_upload_preparation: 'approved_video',
  public_publish: 'publish', social_post: 'publish', email: 'message', dm: 'message', connector: 'upload',
  video_narration: 'render', video_render: 'render', audio_render: 'render', render_pipeline: 'render',
  export_audio: 'export', export_video: 'export', export: 'export',
  publish: 'publish', scheduled_publish: 'publish', social: 'publish', youtube: 'publish', podcast: 'publish', advertising: 'publish', commerce: 'publish', monetization: 'publish',
  upload: 'upload', share: 'upload', connector_delivery: 'upload', message_attachment: 'message',
  workflow: 'workflow', scheduled_workflow: 'workflow', schedule: 'workflow',
  background_response: 'background', background_job: 'background',
  batch: 'batch', automatic_reply: 'auto_reply',
  artifact: 'persist', asset: 'persist', proof: 'persist', evidence: 'persist',
});
const SOURCES = Object.freeze(['hud_preview', 'internal_test', 'assistant_reply', 'video_job']);
const ASSISTANT = 'assistant_explicit_voice_reply';
const VIDEO_CONTEXTS = Object.freeze(['approved_video_canary', 'approved_video_render', 'approved_local_upload_preparation']);
const NARRATION_CONTEXTS = Object.freeze(['approved_video_canary', 'approved_video_render']);
const PERSISTENCE = Object.freeze(['temporary', 'prohibited', 'job_artifact']);
// Kokoro dil tablosu: her dil icin TEK resmi ses (karisim, capraz dil ve klonlama yok). config/kokoro-manifest.json ile aynidir.
const KOKORO_LOCALES = Object.freeze({ 'en-US': { lang: 'en-us', voice: 'am_michael' }, 'en-GB': { lang: 'en-gb', voice: 'bm_george' }, es: { lang: 'es', voice: 'ef_dora' }, fr: { lang: 'fr-fr', voice: 'ff_siwis' },
  hi: { lang: 'hi', voice: 'hf_alpha' }, it: { lang: 'it', voice: 'if_sara' }, ja: { lang: 'ja', voice: 'jf_alpha' }, 'pt-BR': { lang: 'pt-br', voice: 'pf_dora' }, 'zh-CN': { lang: 'cmn', voice: 'zf_xiaobei' } });
const LOCALE_ALIASES = Object.freeze({ en: 'en-US', pt: 'pt-BR', zh: 'zh-CN' });
const TEXT_ONLY_LOCALES = Object.freeze(['tr', 'ar', 'ru', 'ko']);
const VIDEO_LOCALES = Object.freeze(['en-US', 'en-GB']);
const DEFAULT_VIDEO_LOCALE = 'en-US';
// Dil cozumleme: bilinmeyen/desteklenmeyen dil -> null (fail-closed). Sesi baska dile zorlamak mumkun degildir.
function resolveLocale(locale) { const l = typeof locale === 'string' ? (LOCALE_ALIASES[locale] || locale) : null; return l && Object.prototype.hasOwnProperty.call(KOKORO_LOCALES, l) ? { locale: l, ...KOKORO_LOCALES[l] } : null; }
// Dil + ses uyumu: ses verilmemisse tablodaki ses kullanilir; farkli ses KOKORO_VOICE_LOCALE_MISMATCH.
function voiceForLocale(locale, voice) { const r = resolveLocale(locale); if (!r) return { ok: false, code: 'VOICE_LOCALE_NOT_SUPPORTED' }; if (voice != null && voice !== r.voice) return { ok: false, code: 'KOKORO_VOICE_LOCALE_MISMATCH' }; return { ok: true, ...r }; }
const idOk = v => (typeof v === 'string' && v.length > 0 && v.length <= 80) || (Number.isInteger(v) && v > 0);

// Saglayici politikalari. edge_tts: politika geregi yalniz onizleme, ama adaptor acik degil (previewEnabled:false).
// kokoro_local: onayli yerel saglayici (Kokoro-82M, Apache-2.0), yalniz gecici HUD onizlemesi. fake_test yalniz test kaynagi icindir.
const PROVIDERS = Object.freeze({
  edge_tts: Object.freeze({ prefix: 'EDGE_TTS', allowedContexts: [PREVIEW], allowedSources: ['hud_preview'], explicitUserIntent: true, interactiveSession: true, previewEnabled: false,
    persistence: false, export: false, publish: false, upload: false, messageAttachment: false, workflow: false, schedule: false, background: false, batch: false, automaticReply: false, mediaArtifact: false }),
  kokoro_local: Object.freeze({ prefix: 'VOICE', allowedContexts: [PREVIEW, 'assistant_explicit_voice_reply', 'approved_video_canary', 'approved_video_render', 'approved_local_upload_preparation'], allowedSources: ['hud_preview', 'assistant_reply', 'video_job'], explicitUserIntent: true, interactiveSession: true, previewEnabled: true, local: true, license: 'Apache-2.0',
    persistence: false, export: false, publish: false, upload: false, messageAttachment: false, workflow: false, schedule: false, background: false, batch: false, automaticReply: false, mediaArtifact: false }),
  chatterbox_local: Object.freeze({ prefix: 'VOICE', disabled: true, disabledCode: 'CHATTERBOX_EXPERIMENTAL_DISABLED', allowedContexts: [], allowedSources: [], explicitUserIntent: true, interactiveSession: true, previewEnabled: false,
    persistence: false, export: false, publish: false, upload: false, messageAttachment: false, workflow: false, schedule: false, background: false, batch: false, automaticReply: false, mediaArtifact: false }),
  fake_test: Object.freeze({ prefix: 'VOICE', allowedContexts: [PREVIEW, 'internal_test'], allowedSources: ['internal_test'], explicitUserIntent: true, interactiveSession: true, testOnly: true,
    persistence: false, export: false, publish: false, upload: false, messageAttachment: false, workflow: false, schedule: false, background: false, batch: false, automaticReply: false, mediaArtifact: false }),
});
const CATEGORY_CODE = Object.freeze({ render: 'EXPORT_BLOCKED', export: 'EXPORT_BLOCKED', publish: 'PUBLISH_BLOCKED', upload: 'PUBLISH_BLOCKED', message: 'PUBLISH_BLOCKED',
  workflow: 'WORKFLOW_BLOCKED', background: 'BACKGROUND_BLOCKED', batch: 'BATCH_BLOCKED', auto_reply: 'BACKGROUND_BLOCKED', persist: 'PERSISTENCE_BLOCKED' });

// Kullaniciya gosterilebilir guvenli metinler (i18n anahtari olarak kullanilir; endpoint/kimlik bilgisi icermez)
const REASON_MESSAGES = Object.freeze({
  VOICE_PREVIEW_ALLOWED: 'Temporary preview allowed.',
  VOICE_REQUEST_MALFORMED: 'The voice request is not valid.',
  VOICE_CONTEXT_REQUIRED: 'A known usage context is required.',
  VOICE_SOURCE_REQUIRED: 'A known request source is required.',
  VOICE_EXPLICIT_USER_INTENT_REQUIRED: 'Voice preview starts only when you ask for it.',
  VOICE_INTERACTIVE_SESSION_REQUIRED: 'Voice preview needs an interactive session.',
  VOICE_PROVIDER_NOT_APPROVED: 'This voice provider is not approved.',
  VOICE_TEST_PROVIDER_ONLY: 'The test voice adapter is available only in tests.',
  EDGE_TTS_PREVIEW_ONLY: 'This voice is available for preview only.',
  EDGE_TTS_PERSISTENCE_BLOCKED: 'Preview audio cannot be saved.',
  EDGE_TTS_EXPORT_BLOCKED: 'This voice cannot be used for export or rendering.',
  EDGE_TTS_PUBLISH_BLOCKED: 'This voice cannot be used for publishing, uploads or messages.',
  EDGE_TTS_WORKFLOW_BLOCKED: 'This voice cannot be used in workflows or schedules.',
  EDGE_TTS_BACKGROUND_BLOCKED: 'This voice cannot run in the background or reply automatically.',
  EDGE_TTS_BATCH_BLOCKED: 'This voice cannot be used for batch generation.',
  VOICE_PERSISTENCE_BLOCKED: 'Preview audio cannot be saved.',
  VOICE_EXPORT_BLOCKED: 'Voice output cannot be exported or rendered.',
  VOICE_PUBLISH_BLOCKED: 'Voice output cannot be published, uploaded or attached.',
  VOICE_WORKFLOW_BLOCKED: 'Voice output cannot be used in workflows or schedules.',
  VOICE_BACKGROUND_BLOCKED: 'Voice output cannot run in the background or reply automatically.',
  VOICE_BATCH_BLOCKED: 'Voice output cannot be generated in batches.',
  VOICE_TRANSPORT_NOT_CONNECTED: 'Voice provider unavailable.',
  EDGE_TTS_PREVIEW_NOT_ENABLED: 'This voice is not enabled for preview.',
  VOICE_PREVIEW_TIMEOUT: 'The voice preview timed out.',
  VOICE_INVALID_RESPONSE: 'The voice provider returned an invalid response.',
  VOICE_ADAPTER_FAILED: 'The voice preview failed.',
  VOICE_LOCALE_NOT_SUPPORTED: 'Voice preview is not available for this language yet.',
  VOICE_PREVIEW_TOO_LONG: 'This text is too long for a voice preview.',
  VOICE_MODEL_UNVERIFIED: 'The local voice model could not be verified.',
  VOICE_CANCELLED: 'Voice preview cancelled.',
  VOICE_SUPERSEDED: 'Voice preview replaced by a newer request.',
  VOICE_TEST_MODE: 'Voice preview is off in test mode.',
  KOKORO_PREVIEW_ONLY: 'The local voice is available for preview only.',
  VOICE_LOCALE_REQUIRED: 'A language is required for voice preview.',
  VOICE_LOCALE_INVALID: 'The language code is not valid.',
  VOICE_LOCALE_AMBIGUOUS: 'The text does not look like clear English, so the preview was not started.',
  VOICE_TEXT_ENCODING_INVALID: 'The text could not be read reliably, so the preview was not started.',
  CHATTERBOX_EXPERIMENTAL_DISABLED: 'Experimental provider disabled.',
  KOKORO_VOICE_LOCALE_MISMATCH: 'This voice does not belong to the selected language.',
  VOICE_VIDEO_APPROVAL_REQUIRED: 'Video narration needs an approved video job.',
  VIDEO_LOCALE_NOT_SUPPORTED: 'Video narration is available in English only.',
  VOICE_KILL_SWITCH_ACTIVE: 'Voice output is paused while the kill switch is on.',
  VOICE_ASSISTANT_REPLY_ALLOWED: 'Spoken reply allowed.',
  VOICE_VIDEO_NARRATION_ALLOWED: 'Approved video narration allowed.',
  VOICE_NARRATION_BLOCKED: 'Video narration is not available: no voice provider is approved for rendering or export.',
});

const deny = (req, codes) => Object.freeze({ allowed: false, code: codes[0], reasons: Object.freeze(codes.slice()), provider: req && typeof req.provider === 'string' ? req.provider : null,
  useContext: req && typeof req.useContext === 'string' ? req.useContext : null, policyVersion: POLICY_VERSION, rationale: RATIONALE });

// Karar fonksiyonu. req: { provider, source, useContext, explicitUserIntent, sessionId, interactive, persistence, batch, background, automaticReply, workflowId, scheduleId }
function evaluate(req) {
  if (!req || typeof req !== 'object' || Array.isArray(req)) return deny(null, ['VOICE_REQUEST_MALFORMED']);
  const P = typeof req.provider === 'string' && Object.prototype.hasOwnProperty.call(PROVIDERS, req.provider) ? PROVIDERS[req.provider] : null;
  if (!P) return deny(req, ['VOICE_PROVIDER_NOT_APPROVED']);
  if (P.disabled) return deny(req, [P.disabledCode]);
  const code = s => `${P.prefix}_${s}`; const out = [];
  const known = typeof req.useContext === 'string' && Object.prototype.hasOwnProperty.call(CONTEXTS, req.useContext);
  if (!known) out.push('VOICE_CONTEXT_REQUIRED');
  const video = known && CONTEXTS[req.useContext] === 'approved_video';
  if (req.killSwitch === true) out.push('VOICE_KILL_SWITCH_ACTIVE');
  // Video baglamlari: acik kullanici niyeti/oturum yerine is kimligi + onay kimligi + icerik on kontrolu + kapali kill switch ister.
  if (video && (!idOk(req.jobId) || !idOk(req.approvalId) || req.preflight !== true || req.killSwitch !== false)) out.push('VOICE_VIDEO_APPROVAL_REQUIRED');
  if (typeof req.source !== 'string' || !SOURCES.includes(req.source)) out.push('VOICE_SOURCE_REQUIRED');
  if (known) { const cat = CONTEXTS[req.useContext]; if (CATEGORY_CODE[cat]) out.push(code(CATEGORY_CODE[cat])); else if (!P.allowedContexts.includes(req.useContext)) out.push(P.prefix === 'EDGE_TTS' ? 'EDGE_TTS_PREVIEW_ONLY' : 'VOICE_CONTEXT_REQUIRED'); }
  if (req.persistence !== undefined && (!PERSISTENCE.includes(req.persistence) || (req.persistence === 'job_artifact' && !video))) out.push(code('PERSISTENCE_BLOCKED'));
  if (req.batch) out.push(code('BATCH_BLOCKED'));
  if (req.background || req.automaticReply) out.push(code('BACKGROUND_BLOCKED'));
  if (req.workflowId != null || req.scheduleId != null) out.push(code('WORKFLOW_BLOCKED'));
  if (!video && req.explicitUserIntent !== true) out.push('VOICE_EXPLICIT_USER_INTENT_REQUIRED');
  if (!video && (typeof req.sessionId !== 'string' || !req.sessionId.trim() || req.interactive === false)) out.push('VOICE_INTERACTIVE_SESSION_REQUIRED');
  if (SOURCES.includes(req.source) && !P.allowedSources.includes(req.source)) out.push(P.testOnly ? 'VOICE_TEST_PROVIDER_ONLY' : P.prefix === 'EDGE_TTS' ? 'EDGE_TTS_PREVIEW_ONLY' : 'VOICE_SOURCE_REQUIRED');
  const codes = [...new Set(out)];
  if (codes.length) return deny(req, codes);
  if (P.previewEnabled === false) return deny(req, [`${P.prefix}_PREVIEW_NOT_ENABLED`]);   // politika gecer ama adaptor acilmadi
  return Object.freeze({ allowed: true, code: video ? 'VOICE_VIDEO_NARRATION_ALLOWED' : req.useContext === ASSISTANT ? 'VOICE_ASSISTANT_REPLY_ALLOWED' : 'VOICE_PREVIEW_ALLOWED', reasons: Object.freeze([]), provider: req.provider, useContext: req.useContext, policyVersion: POLICY_VERSION, rationale: RATIONALE,
    constraints: Object.freeze({ persistence: video ? 'job_artifact' : 'temporary', export: false, publish: false, upload: false, messageAttachment: false, workflow: false, schedule: false, background: false, batch: false, automaticReply: false, mediaArtifact: false }) });
}

// Baglam matrisi (belge ve HUD icin): her saglayici x baglam -> karar kodu
function matrix() {
  const base = { source: 'hud_preview', explicitUserIntent: true, sessionId: 'matrix', interactive: true, persistence: 'temporary' };
  return Object.keys(PROVIDERS).map(provider => ({ provider, contexts: Object.keys(CONTEXTS).map(useContext => { const d = evaluate({ ...base, provider, useContext, source: provider === 'fake_test' ? 'internal_test' : 'hud_preview' }); return { useContext, allowed: d.allowed, code: d.code }; }) }));
}
const message = code => REASON_MESSAGES[code] || 'Voice request blocked.';

// Render/export yollari icin merkezi karar. En iyi durum (acik niyet + etkilesimli oturum) varsayilsa bile video seslendirme,
// render ve export baglamlari hicbir saglayici icin izinli degildir. Bilinmeyen saglayici = engelli. Sentezden ONCE cagrilir.
function narrationDecision(provider, useContext = 'video_narration') {
  const d = evaluate({ provider, source: 'hud_preview', useContext, explicitUserIntent: true, sessionId: 'render', interactive: true, persistence: 'temporary' });
  if (d.allowed) return Object.freeze({ allowed: false, code: 'VOICE_EXPORT_BLOCKED', provider, useContext, policyVersion: POLICY_VERSION });   // savunma: render baglami asla izinli olamaz
  return Object.freeze({ allowed: false, code: d.code, provider, useContext, policyVersion: POLICY_VERSION });
}

// Onayli video seslendirme karari (yalniz Ingilizce). Dil desteklenmiyorsa VIDEO_LOCALE_NOT_SUPPORTED; onay/on kontrol eksikse engelli.
function videoNarration({ provider = 'kokoro_local', context, locale = DEFAULT_VIDEO_LOCALE, voice, jobId, approvalId, preflight, killSwitch } = {}) {
  const stop = code => Object.freeze({ allowed: false, code, provider, useContext: context || null, policyVersion: POLICY_VERSION });
  if (!NARRATION_CONTEXTS.includes(context)) return stop('VOICE_CONTEXT_REQUIRED');
  const r = resolveLocale(locale); if (!r || !VIDEO_LOCALES.includes(r.locale)) return stop('VIDEO_LOCALE_NOT_SUPPORTED');
  const v = voiceForLocale(r.locale, voice); if (!v.ok) return stop(v.code);
  const d = evaluate({ provider, source: 'video_job', useContext: context, jobId, approvalId, preflight, killSwitch, persistence: 'job_artifact' });
  if (!d.allowed) return stop(d.code);
  return Object.freeze({ allowed: true, code: d.code, provider, useContext: context, locale: r.locale, lang: r.lang, voice: r.voice, policyVersion: POLICY_VERSION });
}
// Yetenek ozeti (icerik on kontrolu icin): politika duzeyinde, Ingilizce video seslendirme icin tek saglayici kokoro_local.
function videoCapability(locale = DEFAULT_VIDEO_LOCALE) { const r = resolveLocale(locale); const ok = !!r && VIDEO_LOCALES.includes(r.locale);
  return Object.freeze({ available: ok, provider: ok ? 'kokoro_local' : null, locale: r ? r.locale : null, reasonCode: ok ? null : 'VIDEO_LOCALE_NOT_SUPPORTED', contexts: NARRATION_CONTEXTS, policyVersion: POLICY_VERSION }); }

module.exports = { ASSISTANT, VIDEO_CONTEXTS, NARRATION_CONTEXTS, KOKORO_LOCALES, LOCALE_ALIASES, TEXT_ONLY_LOCALES, VIDEO_LOCALES, DEFAULT_VIDEO_LOCALE, resolveLocale, voiceForLocale, videoNarration, videoCapability, POLICY_VERSION, RATIONALE, PREVIEW, CONTEXTS, SOURCES, PERSISTENCE, PROVIDERS, REASON_MESSAGES, evaluate, matrix, message, narrationDecision };
