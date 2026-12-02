// YouTube Distribution v1 ve Video Launch yuzeyi. Gecici DB/calisma alani; ag yasak. (Chatterbox testleri saglayiciyla birlikte 2026-10-10'da kaldirildi.)
// Gercek model yuklenmez, gercek surec baslatilmaz, gercek OAuth/yukleme yapilmaz: sahte spawn/fetch/servis kullanilir.
const { tmp, bus } = require('./helpers/env');
const fs = require('fs');
const path = require('path');
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const crypto = require('crypto');
const Y = require('../services/youtube-contract');

let netCalls = 0; const prevFetch = global.fetch; global.fetch = async (...a) => { netCalls++; return prevFetch(...a); };
const ROOT = path.join(__dirname, '..');
const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const code = f => src(f).replace(/^\s*\/\/.*$/gm, '');
const TARGET = ['en', 'tr', 'ar', 'es', 'de', 'fr', 'pt', 'it', 'ru', 'ja', 'ko', 'zh'];
function wav(seconds = 0.5, sr = 24000) { const n = Math.round(seconds * sr); const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + n * 2, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(n * 2, 40); return Buffer.concat([h, Buffer.alloc(n * 2)]); }

const UP = o => ({ connectionState: 'connected_upload_limited', channelId: 'UC' + 'a'.repeat(22), videoJobId: 61, videoJobApproved: true, artifactSha256: 'b'.repeat(64), artifactVerified: true, title: 'How the weekly content loop works', description: 'A short walkthrough of the plan, draft, repurpose and review loop. Narration is AI-generated.',
  tags: ['content', 'workflow'], language: 'en', categoryId: '28', privacy: 'private', disclosure: { syntheticMedia: true, aiVoice: true }, thumbnailState: 'none', rollback: { action: 'delete_video' }, ...o });
const APP = (id, tool, req) => ({ id, status: 'approved', tool, payloadHash: Y.sha(Y.resolvedPayload(req)) });

test('YouTube baglanti durumu ve OAuth onerisi: yalniz acik tiklama, asgari kapsam, yerel geri donus adresi', () => {
  assert.deepEqual([...Y.CONNECTION_STATES], ['not_connected', 'pending_user_authorization', 'connected_readonly', 'connected_upload_limited', 'revoked', 'error']);
  assert.equal(Y.MIN_SCOPE, 'https://www.googleapis.com/auth/youtube.upload'); assert.equal(Y.DEFAULT_PRIVACY, 'private');
  assert.equal(Y.connectionState(), 'not_connected'); assert.equal(Y.connectionState({ clientConfigured: true, tokenPresent: true }), 'not_connected', 'kanal cozulmeden bagli sayilmaz');
  assert.equal(Y.connectionState({ pending: true }), 'pending_user_authorization'); assert.equal(Y.connectionState({ clientConfigured: true, tokenPresent: true, channelId: 'UCx', scopes: [] }), 'connected_readonly');
  assert.equal(Y.connectionState({ clientConfigured: true, tokenPresent: true, channelId: 'UCx', scopes: [Y.MIN_SCOPE] }), 'connected_upload_limited'); assert.equal(Y.connectionState({ revoked: true }), 'revoked'); assert.equal(Y.connectionState({ error: true }), 'error');
  const good = { userClick: true, slot: 'mergen', clientConfigured: true, redirectUri: 'http://127.0.0.1:3000/oauth/youtube/callback', scopes: [Y.MIN_SCOPE] };
  const ok = Y.oauthProposal(good); assert.equal(ok.canRequest, true); assert.match(ok.payloadHash, /^[0-9a-f]{64}$/);
  const U = o => Y.oauthProposal({ ...good, ...o }).unresolved || [];
  assert.ok(U({ userClick: false }).includes('YT_USER_CLICK_REQUIRED')); assert.ok(U({ slot: 'crypto' }).includes('YT_CHANNEL_SLOT_UNRESOLVED')); assert.ok(U({ clientConfigured: false }).includes('YT_OAUTH_CLIENT_NOT_CONFIGURED'));
  for (const r of ['https://example.com/cb', 'http://localhost:3000/oauth/youtube/callback', 'http://127.0.0.1:3000/other', null]) assert.ok(U({ redirectUri: r }).includes('YT_REDIRECT_URI_INVALID'), String(r));
  for (const s of [[], [Y.MIN_SCOPE, 'https://www.googleapis.com/auth/youtube.force-ssl'], ['https://www.googleapis.com/auth/youtube']]) assert.ok(U({ scopes: s }).includes('YT_SCOPE_NOT_MINIMAL'));
  assert.equal(Y.oauthProposal().canRequest, false);
});

test('YouTube yukleme dogrulamasi: her alan cozulmus olmali', () => {
  assert.deepEqual(Y.validateUpload(UP()), { ok: true, problems: [] });
  const B = (o, c) => assert.ok(Y.validateUpload(UP(o)).problems.includes(c), c);
  B({ connectionState: 'not_connected' }, 'YT_NOT_CONNECTED'); B({ connectionState: 'connected_readonly' }, 'YT_NOT_CONNECTED'); B({ channelId: 'mergen' }, 'YT_CHANNEL_UNRESOLVED'); B({ videoJobId: null }, 'YT_VIDEO_JOB_REQUIRED'); B({ videoJobApproved: false }, 'YT_VIDEO_JOB_NOT_APPROVED');
  B({ artifactSha256: 'x' }, 'YT_ARTIFACT_HASH_REQUIRED'); B({ artifactVerified: false }, 'YT_ARTIFACT_NOT_VERIFIED'); B({ title: 'a' }, 'YT_TITLE_INVALID'); B({ description: 'short' }, 'YT_DESCRIPTION_INVALID'); B({ tags: Array(16).fill('t') }, 'YT_TAGS_INVALID');
  B({ language: 'english' }, 'YT_LANGUAGE_INVALID'); B({ categoryId: 'tech' }, 'YT_CATEGORY_INVALID'); B({ privacy: 'everyone' }, 'YT_PRIVACY_INVALID'); B({ privacy: undefined }, 'YT_PRIVACY_INVALID');
  B({ disclosure: { syntheticMedia: true } }, 'YT_DISCLOSURE_REQUIRED'); B({ disclosure: null }, 'YT_DISCLOSURE_REQUIRED'); B({ thumbnailState: 'x' }, 'YT_THUMBNAIL_STATE_INVALID'); B({ rollback: null }, 'YT_ROLLBACK_PLAN_REQUIRED');
  B({ publishAt: '2026-10-05T10:00:00Z' }, 'YT_SCHEDULED_PUBLISH_NOT_ALLOWED'); B({ title: 'Guaranteed income with this routine' }, 'YT_PROHIBITED_CLAIM'); B({ description: 'The key is AKIA' + 'IOSFODNN7' + 'EXAMPLQ and more text here.' }, 'YT_SECRET_IN_METADATA');
  assert.equal(Y.validateUpload().ok, false); assert.equal(Y.uploadProposal(UP({ title: '' })).canRequest, false);
  const p = Y.uploadProposal(UP()); assert.equal(p.canRequest, true); assert.deepEqual(p.requires, ['youtube_upload']); assert.equal(p.payload.privacy, 'private'); assert.deepEqual(Y.uploadProposal(UP({ privacy: 'public' })).requires, ['youtube_upload', 'youtube_public_publish']);
});

test('YouTube yurutme: onay yoksa red; onaylanan icerik degisirse red; herkese acik icin ayri onay + ilk teyit; kill switch; otomatik yeniden deneme yok', () => {
  const req = UP(); const up = APP(71, 'youtube_upload', req); const D = (r, o) => Y.uploadDecision(r, { killSwitch: false, ...o });
  assert.equal(D(req, {}).reasonCode, 'YT_UPLOAD_APPROVAL_REQUIRED'); assert.equal(Y.uploadDecision(req, { approvals: { upload: up } }).reasonCode, 'YT_KILL_SWITCH_ACTIVE', 'kill switch varsayilan olarak acik sayilir');
  assert.equal(D(req, { approvals: { upload: { ...up, status: 'pending' } } }).reasonCode, 'YT_UPLOAD_APPROVAL_REQUIRED'); assert.equal(D(req, { approvals: { upload: { ...up, tool: 'youtube_publish' } } }).reasonCode, 'YT_UPLOAD_APPROVAL_REQUIRED');
  const ok = D(req, { approvals: { upload: up } }); assert.equal(ok.ok, true); assert.equal(ok.autoRetry, false); assert.equal(ok.payload.privacy, 'private');
  for (const ch of [{ title: 'A different title for the same video' }, { privacy: 'unlisted' }, { channelId: 'UC' + 'z'.repeat(22) }, { artifactSha256: 'c'.repeat(64) }, { description: 'Another description for the same upload, changed after approval.' }, { tags: ['other'] }])
    assert.equal(D(UP(ch), { approvals: { upload: up } }).reasonCode, 'YT_UPLOAD_APPROVAL_REQUIRED', 'degisen alan yeni onay ister: ' + Object.keys(ch)[0]);
  assert.equal(D(UP({ title: '' }), { approvals: { upload: up } }).reasonCode, 'YT_UPLOAD_UNRESOLVED');
  const pub = UP({ privacy: 'public' }); const upP = APP(72, 'youtube_upload', pub); const ppP = APP(73, 'youtube_public_publish', pub);
  assert.equal(D(pub, { approvals: { upload: upP } }).reasonCode, 'YT_PUBLIC_REQUIRES_SEPARATE_APPROVAL');
  assert.equal(D(pub, { approvals: { upload: upP, publicPublish: { ...upP, tool: 'youtube_public_publish' } } }).reasonCode, 'YT_PUBLIC_REQUIRES_SEPARATE_APPROVAL', 'ayni onay iki kez kullanilamaz');
  assert.equal(D(pub, { approvals: { upload: upP, publicPublish: ppP } }).reasonCode, 'YT_FIRST_PUBLIC_CONFIRMATION_REQUIRED');
  assert.equal(D(pub, { approvals: { upload: upP, publicPublish: ppP }, firstPublicConfirmed: true }).ok, true); assert.equal(D(pub, { approvals: { upload: upP, publicPublish: ppP }, priorPublicUploads: 2 }).ok, true);
  const v = Y.verifyResult({ decision: ok, response: { videoId: 'abcDEF12345', privacy: 'private', channelId: req.channelId }, at: '2026-10-04T15:00:00Z' }); assert.equal(v.verified, true); assert.equal(v.evidence.metadataHash, ok.payloadHash); assert.equal(v.evidence.artifactSha256, req.artifactSha256);
  assert.ok(Y.verifyResult({ decision: ok, response: { videoId: 'abcDEF12345', privacy: 'public' } }).problems.includes('YT_PRIVACY_MISMATCH')); assert.ok(Y.verifyResult({ decision: ok, response: { videoId: 'x', privacy: 'private' } }).problems.includes('YT_VIDEO_ID_INVALID'));
  assert.ok(Y.verifyResult({ decision: ok, response: { videoId: 'abcDEF12345', privacy: 'private', channelId: 'UCother' } }).problems.includes('YT_CHANNEL_MISMATCH')); assert.equal(Y.verifyResult({}).verified, false);
  assert.equal(Y.removeDecision({ videoId: 'abcDEF12345', killSwitch: false }).reasonCode, 'YT_DELETE_APPROVAL_REQUIRED');
  assert.equal(Y.removeDecision({ videoId: 'abcDEF12345', killSwitch: false, approval: { id: 80, status: 'approved', tool: 'youtube_delete', payloadHash: Y.sha({ action: 'youtube_delete', videoId: 'abcDEF12345' }) } }).ok, true);
  assert.equal(Y.removeDecision({ videoId: 'abcDEF12345', killSwitch: false, approval: up }).reasonCode, 'YT_DELETE_APPROVAL_REQUIRED');
});

test('YouTube sihirbazi ve sozlesme kaynagi: hesap acmaz, sozlesme kabul etmez, baska platform yok, ag/gizli deger yok', () => {
  const w = Y.wizard(); assert.equal(w.localOnly, true); assert.equal(w.createsAccount, false); assert.equal(w.acceptsTerms, false); assert.equal(w.opensBrowserAutomatically, false); assert.equal(w.storesCredentials, false);
  assert.equal(w.channel.name, 'Mergen OS'); assert.equal(w.channel.language, 'English'); assert.ok(w.channel.handleCandidates.length >= 3 && w.channel.contentPillars.length >= 3 && w.channel.bio.length > 60 && w.channel.bannerBrief && w.channel.avatarBrief);
  assert.equal(w.oauth.minimumScope, Y.MIN_SCOPE); assert.equal(w.oauth.redirectUri, 'http://127.0.0.1:3000/oauth/youtube/callback'); assert.match(w.oauth.secretStorage, /vault/);
  assert.ok(w.steps.filter(s => s.who === 'you').length >= 5); assert.ok(w.revoke.length >= 2 && w.policyChecklist.length >= 4 && w.userOnly.length >= 6);
  for (const p of ['TikTok', 'Instagram', 'Facebook', 'X', 'LinkedIn', 'automatic posting', 'comment replies', 'direct messages']) assert.ok(w.notIncluded.includes(p), p);
  const Claims = require('../services/revenue/claims'); assert.equal(Claims.secrets(JSON.stringify(w)).length, 0); assert.equal(Claims.claims(w.channel.bio).length, 0);
  assert.doesNotMatch(code('services/youtube-contract.js'), /fetch\(|child_process|process\.env|core\/db|core\/vault|writeFile|requestApproval|googleapis\.com\/(upload|youtube\/v3)/);
  assert.equal(netCalls, 0);
});

test('youtube_publish araci: varsayilan private; public engelli; Chatterbox kokenli icerik kabul edilmez; baglanti ve onay olmadan yukleme yok', async () => {
  const tool = require('../services/core/tools').byName.youtube_publish; assert.equal(tool.risk, 'external');
  const uploads = []; let downloads = 0; fs.writeFileSync(path.join(tmp, 'v.mp4'), 'video');
  const content = { 5: { id: 5, status: 'ready', title: 'T', description: 'D', tags: '[]', channel: 'mergen', video_url: path.join(tmp, 'none.mp4'), qc: '{}' },
    6: { id: 6, status: 'ready', title: 'T', description: 'D', tags: '[]', channel: 'mergen', video_url: path.join(tmp, 'v.mp4'), qc: JSON.stringify({ narration: { provider: 'chatterbox_local', approvalId: 60 } }) } };
  const c = { services: { content: { get: id => content[id], mark() {} }, youtube: { connected: () => true, upload: async x => { uploads.push(x); return { id: 'abcDEF12345', url: 'u', privacy: x.privacy }; }, setThumbnail: async () => {}, uploadCaptions: async () => {} }, videoFactory: { download: async () => { downloads++; return Buffer.from('x'); } } } };
  await assert.rejects(() => tool.run({ id: 5 }, c), /YT_VIDEO_JOB_NOT_APPROVED \[YT_PROVENANCE_REQUIRED\]/);
  await assert.rejects(() => tool.run({ id: 6 }, c), /YT_VIDEO_JOB_NOT_APPROVED \[YT_PROVENANCE_PROVIDER_NOT_APPROVED\]/, 'eski Chatterbox koken kaydi artik gecerli degil');
  await assert.rejects(() => tool.run({ id: 6, privacy: 'unlisted' }, c), /YT_VIDEO_JOB_NOT_APPROVED/);
  await assert.rejects(() => tool.run({ id: 6, privacy: 'public' }, c), /YOUTUBE_PUBLIC_PUBLISH_BLOCKED \(YT_PUBLIC_REQUIRES_SEPARATE_APPROVAL\)/); await assert.rejects(() => tool.run({ id: 6, privacy: 'everyone' }, c), /YT_PRIVACY_INVALID/);
  assert.equal(uploads.length, 0); assert.equal(downloads, 0, 'kapidan once indirme yapilmaz');
  assert.doesNotMatch(code('services/core/tools.js'), /provider !== 'chatterbox_local'/, 'sabit Chatterbox kontrolu kaldirildi');
});

// Video Launch sayfasi eski kisa video hattiyla 2026-10-17'de kaldirildi (docs/CANARY-KALDIRMA-PLANI.md).
