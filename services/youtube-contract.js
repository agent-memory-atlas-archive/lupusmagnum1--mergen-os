// Mergen OS - YouTube Distribution v1 sozlesmesi (youtube-distribution/1). SAF: ag, DB, dosya, OAuth cagrisi YOK.
// Baglanti sihirbazi verisi, baglanti durumu modeli, yukleme/yayin dogrulamasi ve onay baglama kurallari burada tanimlidir.
// Gercek yukleme mevcut `services/youtube.js` uzerinden, yalniz bu sozlesmeden gecen ve onay kuyrugunda onaylanmis,
// cozulmus (kanal, baslik, gizlilik, dosya ozeti) bir istekle yapilir. Onay yoksa veya onaylanan icerik degistiyse reddedilir.
// Herkese acik yayin, yuklemeden AYRI bir onay ister. Otomatik yeniden deneme, zamanlanmis paylasim, yorum/DM yoktur.
'use strict';
const crypto = require('crypto');
const Claims = require('./revenue/claims');

const CONTRACT_VERSION = 'youtube-distribution/1';
const MIN_SCOPE = 'https://www.googleapis.com/auth/youtube.upload';
const CONNECTION_STATES = Object.freeze(['not_connected', 'pending_user_authorization', 'connected_readonly', 'connected_upload_limited', 'revoked', 'error']);
const PRIVACY = Object.freeze(['private', 'unlisted', 'public']);
const DEFAULT_PRIVACY = 'private';
const ACTIONS = Object.freeze({ upload: 'youtube_upload', publicPublish: 'youtube_public_publish', remove: 'youtube_delete' });
const sha = v => crypto.createHash('sha256').update(typeof v === 'string' ? v : JSON.stringify(v)).digest('hex');
const deny = (reasonCode, extra = {}) => ({ ok: false, reasonCode, contractVersion: CONTRACT_VERSION, ...extra });

// Baglanti durumu: yalniz verilen olgulardan turetilir (ortam degiskeni/kasa burada OKUNMAZ; cagiran yalniz boolean verir).
function connectionState({ clientConfigured = false, tokenPresent = false, channelId = null, scopes = [], pending = false, revoked = false, error = false } = {}) {
  if (error) return 'error'; if (revoked) return 'revoked';
  if (pending) return 'pending_user_authorization';
  if (!clientConfigured || !tokenPresent || !channelId) return 'not_connected';
  return scopes.includes(MIN_SCOPE) ? 'connected_upload_limited' : 'connected_readonly';
}

// OAuth baslatma onerisi: yalniz acik kullanici tiklamasiyla istenir; hedef kanal yuvasi, kapsam ve geri donus adresi
// cozulmeden onay onerilmez. Bu fonksiyon tarayici ACMAZ, istek GONDERMEZ, kuyruga YAZMAZ.
function oauthProposal({ userClick = false, slot = null, clientConfigured = false, redirectUri = null, scopes = [MIN_SCOPE] } = {}) {
  const unresolved = [];
  if (userClick !== true) unresolved.push('YT_USER_CLICK_REQUIRED');
  if (slot !== 'mergen') unresolved.push('YT_CHANNEL_SLOT_UNRESOLVED');
  if (!clientConfigured) unresolved.push('YT_OAUTH_CLIENT_NOT_CONFIGURED');
  let u = null; try { u = new URL(String(redirectUri)); } catch (e) {}
  if (!u || u.protocol !== 'http:' || u.hostname !== '127.0.0.1' || u.pathname !== '/oauth/youtube/callback') unresolved.push('YT_REDIRECT_URI_INVALID');
  if (!Array.isArray(scopes) || scopes.length !== 1 || scopes[0] !== MIN_SCOPE) unresolved.push('YT_SCOPE_NOT_MINIMAL');
  if (unresolved.length) return { canRequest: false, reasonCode: unresolved[0], unresolved };
  const payload = { action: 'youtube_oauth_start', slot, scopes, redirectUri };
  return { canRequest: true, reasonCode: 'YT_OAUTH_READY_FOR_APPROVAL', payload, payloadHash: sha(payload) };
}

// Yukleme istegi dogrulamasi. Tum alanlar cozulmus olmali; eksik/gecersiz her sey sorun sayilir (fail-closed).
function validateUpload(req = {}) {
  const p = []; const r = req || {};
  if (!['connected_upload_limited'].includes(r.connectionState)) p.push('YT_NOT_CONNECTED');
  if (!/^UC[\w-]{20,24}$/.test(String(r.channelId || ''))) p.push('YT_CHANNEL_UNRESOLVED');
  if (!(Number.isInteger(r.videoJobId) && r.videoJobId > 0)) p.push('YT_VIDEO_JOB_REQUIRED');
  if (r.videoJobApproved !== true) p.push('YT_VIDEO_JOB_NOT_APPROVED');
  if (!/^[0-9a-f]{64}$/.test(String(r.artifactSha256 || ''))) p.push('YT_ARTIFACT_HASH_REQUIRED');
  if (r.artifactVerified !== true) p.push('YT_ARTIFACT_NOT_VERIFIED');
  const title = String(r.title || '').trim(), desc = String(r.description || '').trim();
  if (title.length < 5 || title.length > 100) p.push('YT_TITLE_INVALID');
  if (desc.length < 20 || desc.length > 4900) p.push('YT_DESCRIPTION_INVALID');
  if (!Array.isArray(r.tags) || r.tags.length > 15 || r.tags.some(t => typeof t !== 'string' || !t.trim() || t.length > 60)) p.push('YT_TAGS_INVALID');
  if (!/^[a-z]{2}(-[A-Z]{2})?$/.test(String(r.language || ''))) p.push('YT_LANGUAGE_INVALID');
  if (!/^\d{1,2}$/.test(String(r.categoryId || ''))) p.push('YT_CATEGORY_INVALID');
  if (!PRIVACY.includes(r.privacy)) p.push('YT_PRIVACY_INVALID');
  if (!r.disclosure || r.disclosure.syntheticMedia !== true || r.disclosure.aiVoice !== true) p.push('YT_DISCLOSURE_REQUIRED');
  if (!['none', 'ready', 'pending'].includes(String(r.thumbnailState || ''))) p.push('YT_THUMBNAIL_STATE_INVALID');
  if (!r.rollback || !['delete_video', 'set_private'].includes(r.rollback.action)) p.push('YT_ROLLBACK_PLAN_REQUIRED');
  if (r.schedule != null || r.publishAt != null) p.push('YT_SCHEDULED_PUBLISH_NOT_ALLOWED');
  if (Claims.claims(title + '\n' + desc).length) p.push('YT_PROHIBITED_CLAIM');
  if (Claims.secrets(title + '\n' + desc + '\n' + (r.tags || []).join(' ')).length) p.push('YT_SECRET_IN_METADATA');
  return { ok: p.length === 0, problems: [...new Set(p)] };
}

// Onaya sunulacak, tam cozulmus yuk. Ozet (payloadHash) onayi bu icerige baglar.
function resolvedPayload(r) {
  return { action: ACTIONS.upload, channelId: r.channelId, videoJobId: r.videoJobId, artifactSha256: r.artifactSha256, title: String(r.title).trim(), description: String(r.description).trim(), tags: (r.tags || []).map(t => t.trim()),
    language: r.language, categoryId: String(r.categoryId), privacy: r.privacy, disclosure: { syntheticMedia: true, aiVoice: true }, thumbnailState: r.thumbnailState, intendedPublishTime: 'immediately after approval', rollback: r.rollback };
}
function uploadProposal(req) {
  const v = validateUpload(req); if (!v.ok) return { canRequest: false, reasonCode: 'YT_UPLOAD_UNRESOLVED', unresolved: v.problems };
  const payload = resolvedPayload(req);
  return { canRequest: true, reasonCode: 'YT_UPLOAD_READY_FOR_APPROVAL', payload, payloadHash: sha(payload), requires: req.privacy === 'public' ? [ACTIONS.upload, ACTIONS.publicPublish] : [ACTIONS.upload] };
}

const approvalOk = (a, tool, hash) => !!a && a.status === 'approved' && Number.isInteger(a.id) && a.id > 0 && a.tool === tool && a.payloadHash === hash;

// Yurutme karari. Yalniz onaylanan icerik, onaylandigi gibi yuklenir. Herkese acik icin AYRI onay + ilk seferde kullanici teyidi.
function uploadDecision(req, { approvals = {}, killSwitch = true, firstPublicConfirmed = false, priorPublicUploads = 0 } = {}) {
  if (killSwitch !== false) return deny('YT_KILL_SWITCH_ACTIVE');
  const v = validateUpload(req); if (!v.ok) return deny('YT_UPLOAD_UNRESOLVED', { problems: v.problems });
  const payload = resolvedPayload(req); const hash = sha(payload);
  if (!approvalOk(approvals.upload, ACTIONS.upload, hash)) return deny('YT_UPLOAD_APPROVAL_REQUIRED');
  if (req.privacy === 'public') {
    if (!approvalOk(approvals.publicPublish, ACTIONS.publicPublish, hash) || approvals.publicPublish.id === approvals.upload.id) return deny('YT_PUBLIC_REQUIRES_SEPARATE_APPROVAL');
    if (priorPublicUploads === 0 && firstPublicConfirmed !== true) return deny('YT_FIRST_PUBLIC_CONFIRMATION_REQUIRED');
  }
  return { ok: true, reasonCode: 'YT_UPLOAD_ALLOWED', contractVersion: CONTRACT_VERSION, payload, payloadHash: hash, autoRetry: false };
}

// ---- Seslendirme kokeni (provenance). Yuklenecek icerik YALNIZ onayli Studio/uzun video biletiyle, secili yerel Mergen sesiyle (Supertonic) uretilmis olabilir.
// Chatterbox kaldirildi (2026-10-10); Edge-TTS / bulut / bilinmeyen saglayici kabul edilmez. Bu fonksiyon saf bir karardir; yukleme ACMAZ.
// Kullanici karari (2026-10-17): video sesi secili Supertonic sesi (varsayilan M5); YALNIZ studio_render baglaminda ve dogrulanmis model
// ozetiyle (studio-provenance.supertonicManifestHash). Eski kisa video hatti (canary, Kokoro) 2026-10-17'de kaldirildi: kokoro_local ve
// approved_video_canary / approved_video_render baglamlari artik kabul edilmez.
const NARRATION_PROVIDER = 'supertonic_local';
const NARRATION_PROVIDERS = Object.freeze({ supertonic_local: Object.freeze(['studio_render']) });
const NARRATION_CONTEXTS = Object.freeze(['studio_render']);
const UPLOAD_PRIVACY = Object.freeze(['private', 'unlisted']);
const HEX64 = /^[0-9a-f]{64}$/;
// prov: icerik kaydindaki seslendirme kaydi. facts: { manifestHash, artifactSha256 } (cagiran olcer/verir).
function narrationProvenance(prov, { manifestHash = null, artifactSha256 = null } = {}) {
  const p = []; const n = prov && typeof prov === 'object' && !Array.isArray(prov) ? prov : null;
  if (!n) return { ok: false, reasonCode: 'YT_PROVENANCE_REQUIRED', problems: ['YT_PROVENANCE_REQUIRED'] };
  if (!Object.prototype.hasOwnProperty.call(NARRATION_PROVIDERS, n.provider)) p.push('YT_PROVENANCE_PROVIDER_NOT_APPROVED');
  else if (NARRATION_PROVIDERS[n.provider] && !NARRATION_PROVIDERS[n.provider].includes(n.context)) p.push('YT_PROVENANCE_CONTEXT_NOT_APPROVED');
  if (n.manifestVerified !== true || !HEX64.test(String(n.manifestHash || '')) || !HEX64.test(String(manifestHash || '')) || n.manifestHash !== manifestHash) p.push('YT_PROVENANCE_MANIFEST_UNVERIFIED');
  if (!NARRATION_CONTEXTS.includes(n.context)) p.push('YT_PROVENANCE_CONTEXT_NOT_APPROVED');
  if (!(Number.isInteger(n.approvalId) && n.approvalId > 0) || !HEX64.test(String(n.bindingHash || '')) || n.approvalConsumed !== true) p.push('YT_PROVENANCE_NARRATION_APPROVAL_REQUIRED');
  if (!(typeof n.videoJobId === 'string' && /^[A-Za-z0-9_.:-]{1,80}$/.test(n.videoJobId)) && !(Number.isInteger(n.videoJobId) && n.videoJobId > 0)) p.push('YT_PROVENANCE_VIDEO_JOB_REQUIRED');
  if (!n.quality || n.quality.pass !== true || typeof n.quality.qualityVersion !== 'string' || n.quality.measuredFromRealArtifact !== true) p.push('YT_PROVENANCE_QUALITY_GATE_REQUIRED');
  if (!HEX64.test(String(n.artifactSha256 || '')) || !HEX64.test(String(artifactSha256 || ''))) p.push('YT_PROVENANCE_ARTIFACT_HASH_REQUIRED');
  else if (n.artifactSha256 !== artifactSha256) p.push('YT_PROVENANCE_ARTIFACT_HASH_MISMATCH');
  for (const k of ['fallback', 'fallbackProvider', 'voiceCloning', 'referenceAudio', 'voiceBlend']) if (n[k] !== undefined && n[k] !== false && n[k] !== null) p.push('YT_PROVENANCE_PROVIDER_NOT_APPROVED');
  const problems = [...new Set(p)];
  return { ok: problems.length === 0, reasonCode: problems[0] || 'YT_PROVENANCE_OK', problems };
}
// ---- Amaca bagli, kademeli yetkilendirme. Ilk baglanti YALNIZ yukleme kapsamini ister; yorum, kanal yonetimi, analitik veya yayin
// kapsami ilk istekte YOKTUR. Diger amaclar tanimlidir ama etkin degildir: her biri ayri karar, ayri onay ve gerekirse yeni izin ekrani ister.
const SCOPE = Object.freeze({ upload: MIN_SCOPE, readonly: 'https://www.googleapis.com/auth/youtube.readonly', analytics: 'https://www.googleapis.com/auth/yt-analytics.readonly', forceSsl: 'https://www.googleapis.com/auth/youtube.force-ssl' });
const PURPOSES = Object.freeze({
  private_upload_only: Object.freeze({ enabled: true, scopes: Object.freeze([SCOPE.upload]), privacy: Object.freeze(['private']), write: 'single private upload, exact approval' }),
  analytics_readonly: Object.freeze({ enabled: false, scopes: Object.freeze([SCOPE.analytics]), privacy: Object.freeze([]), write: 'none' }),
  comments_readonly: Object.freeze({ enabled: false, scopes: Object.freeze([SCOPE.readonly]), privacy: Object.freeze([]), write: 'none' }),
  single_comment_reply: Object.freeze({ enabled: false, scopes: Object.freeze([SCOPE.forceSsl]), privacy: Object.freeze([]), write: 'one reply, exact target and text approval' }),
  public_publish: Object.freeze({ enabled: false, blocked: true, scopes: Object.freeze([]), privacy: Object.freeze([]), write: 'blocked' }),
});
const DEFAULT_PURPOSE = 'private_upload_only';
function scopesFor(purpose = DEFAULT_PURPOSE, { enabled = [] } = {}) {   // enabled: ayri onayla etkinlestirilmis amaclar (cagiran verir)
  const p = PURPOSES[purpose]; if (!p) throw Object.assign(new Error('YT_PURPOSE_UNKNOWN'), { code: 'YT_PURPOSE_UNKNOWN' });
  if (p.blocked) throw Object.assign(new Error('YOUTUBE_PUBLIC_PUBLISH_BLOCKED'), { code: 'YOUTUBE_PUBLIC_PUBLISH_BLOCKED' });
  if (!p.enabled && !(Array.isArray(enabled) && enabled.includes(purpose))) throw Object.assign(new Error('YT_PURPOSE_NOT_ENABLED'), { code: 'YT_PURPOSE_NOT_ENABLED' });
  return p.scopes.join(' ');
}
const purposeMatrix = () => Object.entries(PURPOSES).map(([purpose, p]) => ({ purpose, enabled: p.enabled, blocked: !!p.blocked, scopes: p.scopes.map(s => s.split('/').pop()), privacy: [...p.privacy], write: p.write }));

// youtube_publish araci icin kapi sirasi. Herkese acik yayin HER DURUMDA engellidir; baglanti ve yukleme onayi olmadan yukleme yoktur.
function publishGate({ privacy, provenance, facts = {}, connected = false, uploadApproved = false } = {}) {
  if (!PRIVACY.includes(privacy)) return deny('YT_PRIVACY_INVALID');
  if (!UPLOAD_PRIVACY.includes(privacy)) return deny('YOUTUBE_PUBLIC_PUBLISH_BLOCKED', { legacyCode: 'YT_PUBLIC_REQUIRES_SEPARATE_APPROVAL' });
  const pv = narrationProvenance(provenance, facts); if (!pv.ok) return deny('YT_VIDEO_JOB_NOT_APPROVED', { detail: pv.reasonCode, problems: pv.problems });
  if (connected !== true) return deny('YOUTUBE_NOT_CONNECTED');
  if (uploadApproved !== true) return deny('YOUTUBE_UPLOAD_APPROVAL_REQUIRED');
  return { ok: true, reasonCode: 'YOUTUBE_UPLOAD_ALLOWED', contractVersion: CONTRACT_VERSION, privacy, autoRetry: false };
}

// Yukleme sonrasi dogrulama kaydi (kanit). API yaniti onaylanan icerikle eslesmiyorsa dogrulanmamis sayilir.
function verifyResult({ decision, response, at } = {}) {
  const r = response || {}; const p = (decision && decision.payload) || {}; const problems = [];
  if (!decision || decision.ok !== true) problems.push('YT_DECISION_MISSING');
  if (!/^[\w-]{11}$/.test(String(r.videoId || ''))) problems.push('YT_VIDEO_ID_INVALID');
  if (r.privacy !== p.privacy) problems.push('YT_PRIVACY_MISMATCH');
  if (r.channelId && r.channelId !== p.channelId) problems.push('YT_CHANNEL_MISMATCH');
  return { verified: problems.length === 0, problems, evidence: { contractVersion: CONTRACT_VERSION, videoId: r.videoId || null, privacy: r.privacy || null, channelId: p.channelId || null, metadataHash: decision ? decision.payloadHash : null, artifactSha256: p.artifactSha256 || null, timestamp: at || new Date().toISOString() } };
}

// Silme / yayindan kaldirma: ayri onay.
function removeDecision({ videoId, approval, killSwitch = true } = {}) {
  if (killSwitch !== false) return deny('YT_KILL_SWITCH_ACTIVE');
  if (!/^[\w-]{11}$/.test(String(videoId || ''))) return deny('YT_VIDEO_ID_INVALID');
  const hash = sha({ action: ACTIONS.remove, videoId });
  if (!approvalOk(approval, ACTIONS.remove, hash)) return deny('YT_DELETE_APPROVAL_REQUIRED');
  return { ok: true, reasonCode: 'YT_DELETE_ALLOWED', contractVersion: CONTRACT_VERSION, payloadHash: hash, autoRetry: false };
}

// Baglanti sihirbazi (yalniz yerel, salt-okunur veri). Hesap acmaz, sozlesme kabul etmez, tarayici acmaz.
function wizard() {
  return { contractVersion: CONTRACT_VERSION, localOnly: true, readOnly: true, createsAccount: false, acceptsTerms: false, opensBrowserAutomatically: false, storesCredentials: false,
    channel: { name: 'Mergen OS', language: 'English', handleCandidates: ['@mergenos', '@mergen-os', '@mergenos_ai'], bio: 'Mergen OS is a local-first personal AI operations system. Short, practical videos about building and running your own AI assistant: workflows, safety and tools. AI-assisted production; narration is synthetic.',
      bannerBrief: 'Dark background, one accent colour, the words Mergen OS and the line Local-first personal AI. No third-party logos, no photos of real people.', avatarBrief: 'The existing Mergen mark on a dark square; readable at 98 px.',
      contentPillars: ['Building a local-first AI assistant', 'Safe automation: approvals, kill switch, audit', 'Creator workflow: plan, draft, repurpose, review', 'Behind the scenes of Mergen OS'] },
    userOnly: ['Sign in to the Google account', 'Complete two-factor, SMS or CAPTCHA steps', 'Create the YouTube brand channel', 'Create the Google Cloud project and accept its terms', 'Configure the OAuth consent screen', 'Approve the permission screen', 'Approve the first private or unlisted upload', 'Approve the first public publish'],
    steps: [
      { n: 1, who: 'you', text: 'Sign in to Google and create a brand channel named Mergen OS in YouTube Studio.' },
      { n: 2, who: 'you', text: 'In Google Cloud Console create a project, enable YouTube Data API v3 and configure the OAuth consent screen (external, testing, your own account as test user).' },
      { n: 3, who: 'you', text: 'Create an OAuth client of type Desktop app. Add the redirect address shown below.' },
      { n: 4, who: 'you', text: 'Enter the client id and client secret in Mergen Setup. They are stored in the encrypted vault and never shown again.' },
      { n: 5, who: 'you', text: 'Click Connect in Mergen and approve the request in Approvals. Mergen then opens the Google permission page for you to accept.' },
      { n: 6, who: 'mergen', text: 'After you accept, Mergen verifies the channel and shows the connection as connected (upload only).' },
      { n: 7, who: 'you', text: 'Approve each upload. Public publishing needs a second, separate approval.' }],
    oauth: { minimumScope: MIN_SCOPE, redirectUri: 'http://127.0.0.1:3000/oauth/youtube/callback', clientType: 'Desktop app', secretStorage: 'Mergen encrypted vault only; never in files, logs or chat' },
    policyChecklist: ['Mark altered or synthetic content as required by the platform', 'State that narration is AI-generated', 'No misleading titles or thumbnails', 'No reuse of third-party footage or music without a licence', 'No financial, medical or legal advice claims', 'Made for kids: no'],
    revoke: ['Google Account > Security > Third-party access: remove the Mergen client', 'Delete the refresh token from the Mergen vault', 'Delete the OAuth client in Google Cloud Console if no longer needed'],
    notIncluded: ['TikTok', 'Instagram', 'Facebook', 'X', 'LinkedIn', 'automatic posting', 'comment replies', 'direct messages'] };
}

module.exports = { CONTRACT_VERSION, MIN_SCOPE, CONNECTION_STATES, PRIVACY, DEFAULT_PRIVACY, ACTIONS, connectionState, oauthProposal, validateUpload, resolvedPayload, uploadProposal, uploadDecision, verifyResult, removeDecision, wizard, sha,
  NARRATION_PROVIDER, NARRATION_PROVIDERS, NARRATION_CONTEXTS, UPLOAD_PRIVACY, narrationProvenance, publishGate, SCOPE, PURPOSES, DEFAULT_PURPOSE, scopesFor, purposeMatrix };
