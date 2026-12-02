// Mergen OS - Video seslendirme istek sozlesmesi (video-narration/1). SAF: ag, DB, dosya, surec, sentez YOK.
// Onayli Ingilizce video isleri icin (approved_video_canary / approved_video_render / approved_local_upload_preparation)
// Kokoro seslendirme isteginin SEKLINI ve dogrulamasini tanimlar. Istek yalniz ozet (hash) ve referans tasir:
// tam senaryo/anlatim metni, gizli deger, tam disk yolu, OAuth/baglayici bilgisi veya ikili veri TASIYAMAZ.
// Bu modul hicbir sesi veya render'i baslatmaz; yalniz "bu istek gecerli mi" sorusunu fail-closed yanitlar.
'use strict';
const crypto = require('crypto');
const Policy = require('../voice/policy');

const CONTRACT_VERSION = 'video-narration/1';
const APPROVAL_TOOL = 'video_canary_render';
const DESTINATION = 'local_review_only';
const CONTEXTS = Policy.VIDEO_CONTEXTS;
const VOICES = Object.freeze({ 'en-US': 'am_michael', 'en-GB': 'bm_george' });
const FIELDS = Object.freeze(['requestId', 'videoJobId', 'approvalId', 'sourceCandidateId', 'sourceContentHash', 'scriptHash', 'titleHash', 'locale', 'voiceId', 'provider', 'context', 'narrationTextHash', 'chunkPlanVersion',
  'orderedChunkHashes', 'estimatedDurationSec', 'targetArtifactRoot', 'intendedDestination', 'contentPreflight', 'budgetPolicy', 'killSwitchSnapshot', 'requestedAt', 'cancelRef', 'policyVersion']);
const RAW_FIELD = /^(text|script|narration|narrationText|rawText|rawScript|title|body|content|prompt|audio|video|binary|blob|wav|mp4)$/i;
const SECRET_FIELD = /(api[-_]?key|token|secret|passw|authorization|cookie|credential|bearer|private[-_]?key|oauth|refresh)/i;
const CLONE_FIELD = /^(voiceCloning|referenceAudio|speakerEmbedding|audioPrompt|customVoice|voiceMix|voiceBlend|fallback|fallbackProvider)$/;
const HASH = /^[0-9a-f]{64}$/;
const ID = v => (typeof v === 'string' && /^[A-Za-z0-9_.:-]{1,80}$/.test(v)) || (Number.isInteger(v) && v > 0);
const sha = v => crypto.createHash('sha256').update(typeof v === 'string' ? v : JSON.stringify(v), 'utf8').digest('hex');
const REASONS = Object.freeze({
  VIDEO_NARRATION_ALLOWED: 'Video narration request is valid.',
  VIDEO_NARRATION_REQUEST_INVALID: 'The video narration request is not valid.',
  VIDEO_JOB_CONTEXT_REQUIRED: 'A video job is required.',
  VIDEO_JOB_APPROVAL_REQUIRED: 'An approval for this exact video job is required.',
  VIDEO_SOURCE_INTEGRITY_REQUIRED: 'Source and script hashes are required.',
  VOICE_CONTEXT_NOT_APPROVED: 'This usage context is not approved for video narration.',
  VOICE_PROVIDER_NOT_APPROVED: 'This voice provider is not approved.',
  VIDEO_LOCALE_NOT_SUPPORTED: 'Video narration is available in English only.',
  KOKORO_VOICE_LOCALE_MISMATCH: 'This voice does not belong to the selected language.',
  CONTENT_PREFLIGHT_REQUIRED: 'A passing content preflight result is required.',
  VIDEO_BUDGET_POLICY_REQUIRED: 'A passing budget policy result is required.',
  KILL_SWITCH_ACTIVE: 'Paused: kill switch is on.',
  VOICE_MODEL_UNVERIFIED: 'The local voice model could not be verified.',
  VOICE_TRANSPORT_NOT_CONNECTED: 'The local voice runtime is not running.',
  VIDEO_DESTINATION_NOT_APPROVED: 'Only a local review artifact is approved.',
  VOICE_CLONING_BLOCKED: 'Voice cloning, custom voices and fallbacks are disabled.',
  VIDEO_RAW_CONTENT_REJECTED: 'Raw text, secrets, paths or binary data are not allowed in a narration request.',
  VIDEO_NARRATION_APPROVAL_REQUIRED: 'Video narration and render need an approved video job.',
  VIDEO_CANARY_RENDER_NOT_ENABLED: 'Canary render is not enabled yet; it needs a separate explicit approval.',
});
const deny = codes => Object.freeze({ ok: false, code: codes[0], reasons: Object.freeze([...new Set(codes)]), contractVersion: CONTRACT_VERSION });

// Onayi baglayan ozet: is, kaynak, senaryo, baslik, dil, ses, baglam, hedef ve parca plani. Bunlardan biri degisirse onay gecersizdir.
function bindingHash(r) {
  return sha([CONTRACT_VERSION, r.videoJobId, r.sourceCandidateId || null, r.sourceContentHash || null, r.scriptHash, r.titleHash, r.locale, r.voiceId, r.provider, r.context, r.narrationTextHash, r.chunkPlanVersion,
    r.orderedChunkHashes, r.targetArtifactRoot, r.intendedDestination, r.policyVersion]);
}

// Yol / gizli deger / ham metin sizintisi: deger duzeyinde kontrol
function leaks(v) {
  if (typeof v !== 'string') return false;
  return /^[A-Za-z]:[\\/]|^\\\\|^\/(home|Users|mnt|var|etc|tmp)\//.test(v) || /https?:\/\//i.test(v) || v.length > 200;
}

// facts: { manifestVerified, runtimeHealthy } (canli durum; cagiran verir). Eksik/belirsiz her sey reddedilir.
function validate(req, facts = {}) {
  if (!req || typeof req !== 'object' || Array.isArray(req)) return deny(['VIDEO_NARRATION_REQUEST_INVALID']);
  const out = [];
  for (const k of Object.keys(req)) {
    if (CLONE_FIELD.test(k)) { out.push('VOICE_CLONING_BLOCKED'); continue; }
    if (RAW_FIELD.test(k) || SECRET_FIELD.test(k)) { out.push('VIDEO_RAW_CONTENT_REJECTED'); continue; }
    if (!FIELDS.includes(k)) out.push('VIDEO_NARRATION_REQUEST_INVALID');
  }
  if (out.length) return deny(out);
  for (const k of ['requestId', 'targetArtifactRoot', 'cancelRef', 'sourceCandidateId', 'chunkPlanVersion']) if (req[k] != null && leaks(req[k])) out.push('VIDEO_RAW_CONTENT_REJECTED');
  if (!ID(req.videoJobId)) out.push('VIDEO_JOB_CONTEXT_REQUIRED');
  if (!ID(req.approvalId)) out.push('VIDEO_JOB_APPROVAL_REQUIRED');
  if (!HASH.test(String(req.scriptHash || '')) || !HASH.test(String(req.narrationTextHash || '')) || !HASH.test(String(req.titleHash || '')) || !(ID(req.sourceCandidateId) || HASH.test(String(req.sourceContentHash || '')))) out.push('VIDEO_SOURCE_INTEGRITY_REQUIRED');
  if (!Array.isArray(req.orderedChunkHashes) || !req.orderedChunkHashes.length || req.orderedChunkHashes.length > 60 || !req.orderedChunkHashes.every(h => HASH.test(String(h))) || typeof req.chunkPlanVersion !== 'string' || !req.chunkPlanVersion) out.push('VIDEO_SOURCE_INTEGRITY_REQUIRED');
  if (!CONTEXTS.includes(req.context)) out.push('VOICE_CONTEXT_NOT_APPROVED');
  if (req.provider !== 'kokoro_local') out.push('VOICE_PROVIDER_NOT_APPROVED');
  if (!Object.prototype.hasOwnProperty.call(VOICES, String(req.locale))) out.push('VIDEO_LOCALE_NOT_SUPPORTED');
  else if (req.voiceId !== VOICES[req.locale]) out.push('KOKORO_VOICE_LOCALE_MISMATCH');
  const pf = req.contentPreflight; if (!pf || typeof pf !== 'object' || !ID(pf.id) || pf.result !== 'allowed') out.push('CONTENT_PREFLIGHT_REQUIRED');
  const bp = req.budgetPolicy; if (!bp || typeof bp !== 'object' || !ID(bp.id) || bp.result !== 'ok') out.push('VIDEO_BUDGET_POLICY_REQUIRED');
  if (req.killSwitchSnapshot !== false) out.push('KILL_SWITCH_ACTIVE');
  if (req.intendedDestination !== DESTINATION) out.push('VIDEO_DESTINATION_NOT_APPROVED');
  if (typeof req.targetArtifactRoot !== 'string' || !/^job:[A-Za-z0-9_.-]{1,60}$/.test(req.targetArtifactRoot)) out.push('VIDEO_DESTINATION_NOT_APPROVED');
  if (!ID(req.requestId) || !ID(req.cancelRef) || !Number.isFinite(req.estimatedDurationSec) || req.estimatedDurationSec <= 0 || req.estimatedDurationSec > 600) out.push('VIDEO_NARRATION_REQUEST_INVALID');
  if (typeof req.requestedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(req.requestedAt)) out.push('VIDEO_NARRATION_REQUEST_INVALID');
  if (req.policyVersion !== Policy.POLICY_VERSION) out.push('VIDEO_NARRATION_REQUEST_INVALID');
  if (req.context === 'approved_video_canary' && Number.isFinite(req.estimatedDurationSec) && req.estimatedDurationSec > 90) out.push('VIDEO_NARRATION_REQUEST_INVALID');
  if (facts.manifestVerified !== true) out.push('VOICE_MODEL_UNVERIFIED');
  if (facts.runtimeHealthy !== true) out.push('VOICE_TRANSPORT_NOT_CONNECTED');
  if (out.length) return deny(out);
  // Canli ses politikasi ile cift kontrol (voice-policy/3)
  if (Policy.NARRATION_CONTEXTS.includes(req.context)) { const d = Policy.videoNarration({ provider: req.provider, context: req.context, locale: req.locale, voice: req.voiceId, jobId: req.videoJobId, approvalId: req.approvalId, preflight: true, killSwitch: false }); if (!d.allowed) return deny([d.code === 'VOICE_VIDEO_APPROVAL_REQUIRED' ? 'VIDEO_JOB_APPROVAL_REQUIRED' : d.code]); }
  else { const d = Policy.evaluate({ provider: req.provider, source: 'video_job', useContext: req.context, jobId: req.videoJobId, approvalId: req.approvalId, preflight: true, killSwitch: false, persistence: 'job_artifact' }); if (!d.allowed) return deny(['VOICE_CONTEXT_NOT_APPROVED']); }
  return Object.freeze({ ok: true, code: 'VIDEO_NARRATION_ALLOWED', reasons: Object.freeze([]), contractVersion: CONTRACT_VERSION, bindingHash: bindingHash(req), locale: req.locale, voiceId: req.voiceId, provider: req.provider, context: req.context });
}

// Onay kaydi bu isteğe mi ait? (durum, arac adi, kimlik ve baglama ozeti birebir eslesmeli)
function approvalValid(approval, req) {
  return !!approval && approval.status === 'approved' && approval.tool === APPROVAL_TOOL && ID(approval.id) && String(approval.id) === String(req && req.approvalId) && approval.bindingHash === bindingHash(req || {});
}

module.exports = { CONTRACT_VERSION, APPROVAL_TOOL, DESTINATION, CONTEXTS, VOICES, FIELDS, REASONS, sha, bindingHash, validate, approvalValid, message: c => REASONS[c] || 'Video narration blocked.' };
