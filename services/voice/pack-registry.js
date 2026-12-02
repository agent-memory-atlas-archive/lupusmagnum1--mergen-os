// Mergen OS - Voice Pack Registry (voice-pack-registry/1): cok dilli ses paketi DEGERLENDIRME katmani. SAF + salt-okunur.
// Yalniz config/voice-pack-registry.json yapilandirmasini yukler; ag, DB, alt surec, model yukleme, sentez veya dosya yazimi YOKTUR.
// Bu modul hicbir sesi ETKINLESTIRMEZ: canli kapi services/voice/policy.js olarak kalir. Burada yalniz "bu saglayici, bu dil ve
// bu baglam icin secilebilir mi" sorusuna fail-closed yanit verilir. Bugun yalniz kokoro_local + en + acik HUD onizlemesi secilebilir.
'use strict';
const path = require('path');
const Policy = require('./policy');

const REGISTRY_VERSION = 'voice-pack-registry/1';
const SCHEMA = 'mergen.voice.pack-registry/1';
const FILE = path.join(__dirname, '..', '..', 'config', 'voice-pack-registry.json');
const TARGET_LOCALES = Object.freeze(['en', 'tr', 'ar', 'es', 'de', 'fr', 'pt', 'it', 'ru', 'ja', 'ko', 'zh']);
const STATUSES = Object.freeze(['candidate', 'license_reviewed', 'benchmarked', 'approved_preview', 'approved_assistant', 'approved_video_canary', 'approved_render', 'disabled', 'experimental_disabled', 'revoked']);
const MANIFEST_STATES = Object.freeze(['verified', 'missing', 'mismatch']);
const SPDX = /^(MIT|Apache-2\.0|BSD-2-Clause|BSD-3-Clause|ISC|CC0-1\.0|CC-BY-4\.0|MPL-2\.0)$/;

// Baglam ayrimi. `enabledInCode`: bu surumde kod tarafinda acik olan tek baglam onizlemedir; digerleri TASARIMDIR ve
// registry dosyasi ne derse desin VOICE_PACK_CONTEXT_NOT_ENABLED ile reddedilir (JSON duzenleyerek etkinlestirme yapilamaz).
const CONTEXTS = Object.freeze({
  explicit_user_hud_preview: { order: 1, minStatus: 'approved_preview', enabledInCode: true, intent: 'explicit user click in the HUD, per request', approval: 'provider + locale approved for preview', persistence: 'none (memory only, discarded after playback)', budget: 'max 400 chars / 4 chunks / 30 s per request', audit: 'reason code + text hash in the console log; no text stored', autoStart: false },
  assistant_explicit_voice_reply: { order: 2, minStatus: 'approved_assistant', enabledInCode: true, intent: 'user asked for a spoken reply in this turn; never automatic', approval: 'separate activation approval per locale after benchmark and native review', persistence: 'none', budget: 'per-reply character cap and a daily cap, both to be set at activation', audit: 'audit row per reply (hash, locale, provider, duration)', autoStart: false },
  approved_video_canary: { order: 3, minStatus: 'approved_video_canary', enabledInCode: false, intent: 'one named video the user approved as a canary', approval: 'approval-queue entry naming the content id, locale, provider and script hash', persistence: 'temporary render files only; deleted on failure or rejection', budget: 'one item per approval; content preflight budget must be ok', audit: 'approval id + proof entry + content preflight ticket', autoStart: false },
  approved_video_render: { order: 4, minStatus: 'approved_render', enabledInCode: false, intent: 'video pipeline render for an approved content item', approval: 'content preflight allowed + render approval; provider approved for render in that locale', persistence: 'render output under the existing video output root', budget: 'cost budget defined and within limit', audit: 'proof + audit per render; rollback target recorded', autoStart: false },
  publish_or_export_context: { order: 5, minStatus: null, enabledInCode: false, intent: 'export, upload or publish of rendered audio or video', approval: 'separate publish approval per item; never implied by render approval', persistence: 'external', budget: 'n/a', audit: 'approval + proof + audit; visibility and target recorded', autoStart: false },
});
const RANK = Object.freeze({ approved_preview: 1, approved_assistant: 2, approved_video_canary: 3, approved_render: 4 });
const REASONS = Object.freeze({
  VOICE_PACK_ALLOWED: 'Voice pack selection allowed for preview.',
  VOICE_PACK_REGISTRY_INVALID: 'The voice pack registry is missing or invalid.',
  VOICE_PACK_REQUEST_INVALID: 'The voice pack request is not valid.',
  VOICE_PACK_PROVIDER_UNKNOWN: 'This voice provider is not in the registry.',
  VOICE_PACK_PROVIDER_DISABLED: 'This voice provider is disabled.',
  VOICE_PACK_PROVIDER_NOT_INSTALLED: 'This voice provider is not installed.',
  VOICE_PACK_LOCALE_UNKNOWN: 'This language is not supported.',
  VOICE_PACK_LOCALE_NOT_APPROVED: 'This language is not approved for this provider.',
  VOICE_PACK_LICENSE_UNRESOLVED: 'The licence review for this provider is not complete.',
  VOICE_PACK_MANIFEST_MISSING: 'The model manifest or hash is missing.',
  VOICE_PACK_CONTEXT_UNKNOWN: 'A known usage context is required.',
  VOICE_PACK_CONTEXT_NOT_ENABLED: 'This usage context is not enabled.',
  VOICE_PACK_CONTEXT_NOT_APPROVED: 'This provider is not approved for this usage context.',
  VOICE_PACK_PUBLISH_BLOCKED: 'Export and publishing of voice output are blocked.',
  VOICE_PACK_VOICE_CLONING_BLOCKED: 'Voice cloning is disabled.',
  VOICE_PACK_CROSS_LOCALE_BLOCKED: 'A voice cannot be used for another language.',
  VOICE_PACK_FALLBACK_BLOCKED: 'Voice provider fallback is disabled.',
  VOICE_PACK_NO_PROVIDER: 'No approved voice provider for this language and context.',
});
const deny = (reasonCode, extra = {}) => ({ decision: 'blocked', reasonCode, message: REASONS[reasonCode], registryVersion: REGISTRY_VERSION, fallback: null, ...extra });
const base = l => String(l || '').toLowerCase().split('-')[0];

// Yapilandirmayi yukler (dosya sistemi modulu kullanilmaz; JSON modul yukleyicisiyle okunur, her cagrida kopya doner).
// Okunamaz/bozuksa null (cagiran fail-closed davranir).
function load(file = FILE) { try { return JSON.parse(JSON.stringify(require(file))); } catch (e) { return null; } }

// Tek saglayici kaydinin lisans/manifest/yapisal sorunlari. Bos dizi = yapisal olarak gecerli.
function providerProblems(p) {
  const out = []; const req = ['providerId', 'providerVersion', 'codeLicense', 'weightsLicense', 'voiceAssetLicense', 'dependencyLicenses', 'modelFiles', 'manifestVerification', 'locales', 'supportedVoices', 'approvalStatus', 'limits', 'costClass', 'hardwareProfile', 'qualityThreshold', 'benchmarkStatus', 'rollbackTarget', 'upstreamLocales'];
  for (const k of req) if (p == null || p[k] === undefined) out.push('missing:' + k);
  if (out.length) return out;
  if (!/^[a-z][a-z0-9_]{2,40}$/.test(String(p.providerId))) out.push('providerId');
  if (!STATUSES.includes(p.approvalStatus)) out.push('approvalStatus');
  if (!MANIFEST_STATES.includes(p.manifestVerification)) out.push('manifestVerification');
  if (p.voiceCloning !== false) out.push('voiceCloning');
  if (p.crossLocaleVoices !== false) out.push('crossLocaleVoices');
  if (!Array.isArray(p.fallbackFor) || p.fallbackFor.length) out.push('fallbackFor');
  for (const k of ['maxChars', 'maxChunks', 'maxDurationSec', 'timeoutMs']) if (!Number.isFinite(p.limits[k]) || p.limits[k] < 0) out.push('limits.' + k);
  for (const [loc, l] of Object.entries(p.locales || {})) { if (!TARGET_LOCALES.includes(loc)) out.push('locale:' + loc); if (!l || !STATUSES.includes(l.status)) out.push('locale.status:' + loc); if (l && l.voiceLocale !== loc) out.push('locale.crossVoice:' + loc); if (l && l.voice && !p.supportedVoices.includes(l.voice)) out.push('locale.voice:' + loc); }
  return out;
}
const licenseResolved = p => SPDX.test(String(p.codeLicense)) && SPDX.test(String(p.weightsLicense)) && SPDX.test(String(p.voiceAssetLicense)) && /^reviewed/.test(String(p.dependencyLicenses));
const manifestOk = p => p.manifestVerification === 'verified' && Array.isArray(p.modelFiles) && p.modelFiles.length > 0 && p.modelFiles.every(f => /^[0-9a-f]{64}$/.test(String(f.sha256)) && Number.isInteger(f.bytes) && f.bytes > 0);

function validate(reg) {
  const problems = [];
  if (!reg || reg.schema !== SCHEMA || !Array.isArray(reg.providers)) return { ok: false, problems: ['schema'] };
  if (JSON.stringify(reg.targetLocales) !== JSON.stringify(TARGET_LOCALES)) problems.push('targetLocales');
  const ids = reg.providers.map(p => p && p.providerId); if (new Set(ids).size !== ids.length) problems.push('duplicate providerId');
  for (const p of reg.providers) for (const x of providerProblems(p)) problems.push(`${p && p.providerId}:${x}`);
  // Onayli durumdaki bir kayit lisans veya manifest eksigiyle bulunamaz
  for (const p of reg.providers) if (p && RANK[p.approvalStatus] && (!licenseResolved(p) || !manifestOk(p) || !p.installed)) problems.push(`${p.providerId}:approved-without-license-or-manifest`);
  return { ok: problems.length === 0, problems };
}

// Tek saglayici + dil + baglam karari.
function evaluate(req, { registry = load() } = {}) {
  if (!req || typeof req !== 'object' || Array.isArray(req)) return deny('VOICE_PACK_REQUEST_INVALID');
  const v = validate(registry); if (!v.ok) return deny('VOICE_PACK_REGISTRY_INVALID');
  if (req.fallback || req.fallbackProvider) return deny('VOICE_PACK_FALLBACK_BLOCKED');
  if (req.voiceCloning || req.referenceAudio || req.speakerEmbedding) return deny('VOICE_PACK_VOICE_CLONING_BLOCKED');
  const ctx = CONTEXTS[req.context]; if (!ctx) return deny('VOICE_PACK_CONTEXT_UNKNOWN');
  const p = registry.providers.find(x => x.providerId === req.provider); if (!p) return deny('VOICE_PACK_PROVIDER_UNKNOWN');
  if (p.approvalStatus === 'disabled' || p.approvalStatus === 'experimental_disabled' || p.approvalStatus === 'revoked' || p.providerId === 'edge_tts') return deny('VOICE_PACK_PROVIDER_DISABLED');
  const loc = base(req.locale); if (!loc || !TARGET_LOCALES.includes(loc)) return deny('VOICE_PACK_LOCALE_UNKNOWN');
  if (req.context === 'publish_or_export_context') return deny('VOICE_PACK_PUBLISH_BLOCKED');
  if (!licenseResolved(p)) return deny('VOICE_PACK_LICENSE_UNRESOLVED');
  if (!manifestOk(p)) return deny('VOICE_PACK_MANIFEST_MISSING');
  if (!p.installed) return deny('VOICE_PACK_PROVIDER_NOT_INSTALLED');
  const l = p.locales[loc]; if (!l) return deny('VOICE_PACK_LOCALE_NOT_APPROVED');
  if (req.voiceLocale && base(req.voiceLocale) !== loc) return deny('VOICE_PACK_CROSS_LOCALE_BLOCKED');
  if (!ctx.enabledInCode) return deny('VOICE_PACK_CONTEXT_NOT_ENABLED');
  const need = RANK[ctx.minStatus]; if (!(RANK[p.approvalStatus] >= need)) return deny('VOICE_PACK_CONTEXT_NOT_APPROVED');
  if (!(RANK[l.status] >= need) || !l.voice) return deny('VOICE_PACK_LOCALE_NOT_APPROVED');
  // Canli politika ile tutarlilik: registry, policy.js'nin tanimadigi bir saglayiciya/baglama izin veremez
  const live = Policy.PROVIDERS[p.providerId]; if (!live || live.disabled || !live.allowedContexts.includes(req.context) || live.previewEnabled !== true) return deny('VOICE_PACK_CONTEXT_NOT_APPROVED');
  if (!Policy.resolveLocale(loc)) return deny('VOICE_PACK_LOCALE_NOT_APPROVED');   // canli dil tablosunda yoksa izin verilmez
  return { decision: 'allowed', reasonCode: 'VOICE_PACK_ALLOWED', message: REASONS.VOICE_PACK_ALLOWED, provider: p.providerId, locale: loc, voice: l.voice, context: req.context, limits: p.limits, registryVersion: REGISTRY_VERSION, fallback: null };
}

// Dil + baglam icin saglayici secimi. Siralama deterministik; uygun saglayici yoksa ENGELLI (asla yedege dusmez).
function select({ locale, context } = {}, opts = {}) {
  const registry = opts.registry || load(); if (!validate(registry).ok) return deny('VOICE_PACK_REGISTRY_INVALID');
  const tried = [];
  for (const p of registry.providers) { const r = evaluate({ provider: p.providerId, locale, context }, { registry }); if (r.decision === 'allowed') return r; tried.push({ provider: p.providerId, reasonCode: r.reasonCode }); }
  const first = tried.find(t => ['VOICE_PACK_CONTEXT_UNKNOWN', 'VOICE_PACK_LOCALE_UNKNOWN', 'VOICE_PACK_PUBLISH_BLOCKED'].includes(t.reasonCode));
  return deny(first ? first.reasonCode : 'VOICE_PACK_NO_PROVIDER', { tried });
}

// HUD icin salt-okunur ozet. Yol, uc nokta veya kimlik bilgisi icermez.
function status({ registry = load() } = {}) {
  const v = validate(registry); if (!v.ok) return { registryVersion: REGISTRY_VERSION, ok: false, reasonCode: 'VOICE_PACK_REGISTRY_INVALID', providers: [], coverage: [], readOnly: true };
  const providers = registry.providers.map(p => ({ providerId: p.providerId, displayName: p.displayName, installed: !!p.installed, approvalStatus: p.approvalStatus, codeLicense: p.codeLicense, weightsLicense: p.weightsLicense, voiceAssetLicense: p.voiceAssetLicense,
    dependencyLicenses: p.dependencyLicenses, licenseResolved: licenseResolved(p), manifestVerification: p.manifestVerification, benchmarkStatus: p.benchmarkStatus, voiceCloning: false, upstreamTargetCoverage: TARGET_LOCALES.filter(l => p.upstreamLocales.map(base).includes(l)).length,
    approvedLocales: Object.entries(p.locales).filter(([, l]) => RANK[l.status]).map(([k]) => k), knownRestrictions: p.knownRestrictions || [] }));
  const coverage = TARGET_LOCALES.map(loc => ({ locale: loc, upstream: registry.providers.filter(p => p.providerId !== 'edge_tts' && p.upstreamLocales.map(base).includes(loc)).map(p => p.providerId),
    preview: select({ locale: loc, context: 'explicit_user_hud_preview' }, { registry }).decision, assistant: select({ locale: loc, context: 'assistant_explicit_voice_reply' }, { registry }).decision, video: 'blocked', publish: 'blocked' }));
  return { registryVersion: REGISTRY_VERSION, ok: true, readOnly: true, reviewedAt: registry.reviewedAt, targetLocales: TARGET_LOCALES, providers, coverage,
    contexts: Object.entries(CONTEXTS).map(([id, c]) => ({ id, enabledInCode: c.enabledInCode, requires: c.minStatus || 'separate publish approval', autoStart: false })),
    activation: { activeProvider: 'kokoro_local', assistantVoiceReply: 'explicit_session_opt_in_default_off', videoNarration: 'english_approved_jobs_only_pipeline_not_connected', exportPublish: 'blocked', edgeTtsFallback: false, voiceCloning: false, chatterbox: 'removed' },
    nextApproval: 'Kokoro is the only active provider. Re-enabling the experimental provider or adding languages needs a separate explicit approval.' };
}

module.exports = { REGISTRY_VERSION, SCHEMA, FILE, TARGET_LOCALES, STATUSES, CONTEXTS, REASONS, load, validate, providerProblems, licenseResolved, manifestOk, evaluate, select, status };
