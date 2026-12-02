// Voice Pack Evaluation: registry, fail-closed secim politikasi (benchmark plani 2026-11-11 silindi) ve salt-okunur HUD yuzeyi.
// Gecici DB/calisma alani; ag yasak. Model indirme, kurulum, surec baslatma veya sentez YOK.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const http = require('http');
const R = require('../services/voice/pack-registry');
const Policy = require('../services/voice/policy');

let netCalls = 0; const prevFetch = global.fetch; global.fetch = async (...a) => { netCalls++; return prevFetch(...a); };
const ROOT = path.join(__dirname, '..');
const reg = () => JSON.parse(JSON.stringify(R.load()));
const prov = (r, id) => r.providers.find(p => p.providerId === id);
const PREVIEW = 'explicit_user_hud_preview';
const TARGET = ['en', 'tr', 'ar', 'es', 'de', 'fr', 'pt', 'it', 'ru', 'ja', 'ko', 'zh'];
const code = f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/^\s*\/\/.*$/gm, '');

test('registry: sema gecerli; 12 hedef dil; zorunlu alanlar; Kokoro yalniz Ingilizce onizleme, Chatterbox aday/kurulu degil, Edge-TTS kapali', () => {
  const r = reg(); assert.deepEqual(R.validate(r), { ok: true, problems: [] }); assert.deepEqual(r.targetLocales, TARGET); assert.deepEqual([...R.TARGET_LOCALES], TARGET);
  for (const p of r.providers) for (const k of ['providerId', 'providerVersion', 'codeLicense', 'weightsLicense', 'voiceAssetLicense', 'sourceUrl', 'sourceRef', 'modelFiles', 'supportedVoices', 'locales', 'limits', 'costClass', 'hardwareProfile', 'qualityThreshold', 'benchmarkStatus', 'approvalStatus', 'rollbackTarget', 'manifestVerification', 'upstreamLocales']) assert.ok(k in p, p.providerId + ':' + k);
  assert.deepEqual(R.STATUSES, ['candidate', 'license_reviewed', 'benchmarked', 'approved_preview', 'approved_assistant', 'approved_video_canary', 'approved_render', 'disabled', 'experimental_disabled', 'revoked']);
  const k = prov(r, 'kokoro_local'), c = prov(r, 'chatterbox_multilingual'), e = prov(r, 'edge_tts');
  assert.equal(k.approvalStatus, 'approved_assistant'); assert.equal(k.installed, true); assert.equal(k.weightsLicense, 'Apache-2.0'); assert.equal(k.manifestVerification, 'verified');
  assert.deepEqual(Object.entries(k.locales).filter(([, l]) => l.status !== 'candidate').map(([x]) => x).sort(), ['en', 'es', 'fr', 'pt', 'it', 'ja', 'zh'].sort()); assert.ok(!('tr' in k.locales) && !('ar' in k.locales) && !('ru' in k.locales) && !('ko' in k.locales) && !('de' in k.locales));
  const km = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'kokoro-manifest.json'), 'utf8')); assert.deepEqual(k.modelFiles.map(f => [f.name, f.bytes, f.sha256]), km.files.map(f => [f.name, f.bytes, f.sha256]), 'hash ve boyut mevcut manifestle ayni');
  assert.equal(c.approvalStatus, 'experimental_disabled'); assert.equal(c.autoStart, false); assert.equal(c.installed, true); assert.equal(c.experimentalLocalOnly, true); assert.equal(c.codeLicense, 'MIT'); assert.equal(c.weightsLicense, 'MIT'); assert.equal(c.voiceAssetLicense, 'unresolved'); assert.equal(c.dependencyLicenses, 'unresolved');
  assert.equal(c.manifestVerification, 'verified'); assert.ok(c.modelFiles.length === 6 && c.modelFiles.every(f => /^[0-9a-f]{64}$/.test(f.sha256) && f.bytes > 0 && /[.](safetensors|json)$/.test(f.name))); assert.equal(c.benchmarkStatus, 'not_run');
  assert.deepEqual(Object.keys(c.locales), TARGET); assert.ok(Object.values(c.locales).every(l => l.status === 'disabled' && l.benchmark === 'not_run' && l.voice === null));
  for (const l of TARGET) assert.ok(c.upstreamLocales.includes(l), 'resmi listede: ' + l);
  assert.equal(e.approvalStatus, 'disabled'); assert.deepEqual(e.locales, {});
  for (const p of r.providers) { assert.equal(p.voiceCloning, false); assert.equal(p.crossLocaleVoices, false); assert.deepEqual(p.fallbackFor, []); }
});

test('registry dogrulamasi fail-closed: bozuk sema, bilinmeyen durum, ses klonlama, yedek, capraz dil, lisans/manifestsiz onay', () => {
  assert.equal(R.validate(null).ok, false); assert.equal(R.validate({ schema: 'x', providers: [] }).ok, false);
  const bad = (mut, frag) => { const r = reg(); mut(r); const v = R.validate(r); assert.equal(v.ok, false, frag); assert.ok(v.problems.some(p => p.includes(frag)), frag + ' <- ' + v.problems.join(',')); };
  bad(r => { prov(r, 'kokoro_local').approvalStatus = 'live'; }, 'approvalStatus');
  bad(r => { prov(r, 'chatterbox_multilingual').voiceCloning = true; }, 'voiceCloning');
  bad(r => { prov(r, 'chatterbox_multilingual').crossLocaleVoices = true; }, 'crossLocaleVoices');
  bad(r => { prov(r, 'edge_tts').fallbackFor = ['kokoro_local']; }, 'fallbackFor');
  bad(r => { prov(r, 'kokoro_local').locales.en.voiceLocale = 'tr'; }, 'locale.crossVoice');
  bad(r => { prov(r, 'kokoro_local').locales.xx = { status: 'candidate', voiceLocale: 'xx' }; }, 'locale:xx');
  bad(r => { prov(r, 'kokoro_local').locales.en.voice = 'someone_else'; }, 'locale.voice');
  bad(r => { delete prov(r, 'kokoro_local').rollbackTarget; }, 'missing:rollbackTarget');
  bad(r => { r.providers.push({ ...prov(r, 'kokoro_local') }); }, 'duplicate');
  bad(r => { r.targetLocales = ['en']; }, 'targetLocales');
  bad(r => { prov(r, 'chatterbox_multilingual').approvalStatus = 'approved_preview'; }, 'approved-without-license-or-manifest');
  bad(r => { prov(r, 'kokoro_local').modelFiles[0].sha256 = null; }, 'approved-without-license-or-manifest');
  bad(r => { prov(r, 'kokoro_local').voiceAssetLicense = 'unresolved'; }, 'approved-without-license-or-manifest');
  assert.equal(R.evaluate({ provider: 'kokoro_local', locale: 'en', context: PREVIEW }, { registry: { schema: 'x' } }).reasonCode, 'VOICE_PACK_REGISTRY_INVALID');
  assert.equal(R.load(path.join(ROOT, 'config', 'does-not-exist.json')), null);
});

test('secim politikasi: bugun yalniz kokoro_local + en + acik HUD onizlemesi; diger her sey engelli', () => {
  const ok = R.evaluate({ provider: 'kokoro_local', locale: 'en-US', context: PREVIEW }); assert.equal(ok.decision, 'allowed'); assert.equal(ok.voice, 'am_michael'); assert.equal(ok.fallback, null);
  const E = (req, r) => R.evaluate(req, r ? { registry: r } : undefined).reasonCode;
  assert.equal(E({ provider: 'nope', locale: 'en', context: PREVIEW }), 'VOICE_PACK_PROVIDER_UNKNOWN');
  assert.equal(E({ provider: 'kokoro_local', locale: 'xx', context: PREVIEW }), 'VOICE_PACK_LOCALE_UNKNOWN');
  assert.equal(E({ provider: 'kokoro_local', locale: '', context: PREVIEW }), 'VOICE_PACK_LOCALE_UNKNOWN');
  assert.equal(E({ provider: 'kokoro_local', locale: 'tr', context: PREVIEW }), 'VOICE_PACK_LOCALE_NOT_APPROVED');
  for (const l of ['ja', 'zh', 'es', 'fr', 'it', 'pt']) assert.equal(R.evaluate({ provider: 'kokoro_local', locale: l, context: PREVIEW }).decision, 'allowed', l);
  for (const l of ['tr', 'ar', 'ru', 'ko', 'de']) assert.equal(E({ provider: 'kokoro_local', locale: l, context: PREVIEW }), 'VOICE_PACK_LOCALE_NOT_APPROVED', l + ': yalniz metin');
  assert.equal(E({ provider: 'kokoro_local', locale: 'en', context: 'video_narration' }), 'VOICE_PACK_CONTEXT_UNKNOWN');
  assert.equal(E({ provider: 'kokoro_local', locale: 'en' }), 'VOICE_PACK_CONTEXT_UNKNOWN');
  assert.equal(R.evaluate({ provider: 'kokoro_local', locale: 'en', context: 'assistant_explicit_voice_reply' }).decision, 'allowed');
  for (const c of ['approved_video_canary', 'approved_video_render']) assert.equal(E({ provider: 'kokoro_local', locale: 'en', context: c }), 'VOICE_PACK_CONTEXT_NOT_ENABLED', c);
  assert.equal(E({ provider: 'kokoro_local', locale: 'en', context: 'publish_or_export_context' }), 'VOICE_PACK_PUBLISH_BLOCKED');
  for (const l of TARGET) for (const c of Object.keys(R.CONTEXTS)) assert.equal(E({ provider: 'chatterbox_multilingual', locale: l, context: c }), 'VOICE_PACK_PROVIDER_DISABLED', l + ':' + c);
  for (const l of TARGET) for (const c of Object.keys(R.CONTEXTS)) assert.equal(E({ provider: 'edge_tts', locale: l, context: c }), 'VOICE_PACK_PROVIDER_DISABLED');
  assert.equal(E({ provider: 'kokoro_local', locale: 'en', context: PREVIEW, fallbackProvider: 'edge_tts' }), 'VOICE_PACK_FALLBACK_BLOCKED');
  for (const k of ['voiceCloning', 'referenceAudio', 'speakerEmbedding']) assert.equal(E({ provider: 'kokoro_local', locale: 'en', context: PREVIEW, [k]: 'x' }), 'VOICE_PACK_VOICE_CLONING_BLOCKED', k);
  assert.equal(E({ provider: 'kokoro_local', locale: 'en', context: PREVIEW, voiceLocale: 'tr' }), 'VOICE_PACK_CROSS_LOCALE_BLOCKED');
  for (const bad of [null, 'x', [], 5]) assert.equal(R.evaluate(bad).reasonCode, 'VOICE_PACK_REQUEST_INVALID');
  // lisans cozulse bile: manifest/hash yoksa, kurulu degilse, dil onayli degilse engelli
  const r1 = reg(); Object.assign(prov(r1, 'chatterbox_multilingual'), { approvalStatus: 'candidate', voiceAssetLicense: 'MIT', dependencyLicenses: 'reviewed', manifestVerification: 'missing' }); assert.equal(E({ provider: 'chatterbox_multilingual', locale: 'tr', context: PREVIEW }, r1), 'VOICE_PACK_MANIFEST_MISSING');
  const files = [{ name: 'a', bytes: 10, sha256: 'a'.repeat(64) }];
  const r2 = reg(); Object.assign(prov(r2, 'chatterbox_multilingual'), { approvalStatus: 'candidate', voiceAssetLicense: 'MIT', dependencyLicenses: 'reviewed', manifestVerification: 'verified', modelFiles: files, installed: false }); assert.equal(E({ provider: 'chatterbox_multilingual', locale: 'tr', context: PREVIEW }, r2), 'VOICE_PACK_PROVIDER_NOT_INSTALLED');
  const r3 = reg(); Object.assign(prov(r3, 'chatterbox_multilingual'), { approvalStatus: 'candidate', voiceAssetLicense: 'MIT', dependencyLicenses: 'reviewed', manifestVerification: 'verified', modelFiles: files, installed: true }); assert.equal(E({ provider: 'chatterbox_multilingual', locale: 'tr', context: PREVIEW }, r3), 'VOICE_PACK_CONTEXT_NOT_APPROVED');
  // registry dosyasi "onayli" dese bile canli politika (policy.js) tanimiyorsa izin verilmez
  const r4 = reg(); const c4 = prov(r4, 'chatterbox_multilingual'); Object.assign(c4, { voiceAssetLicense: 'MIT', dependencyLicenses: 'reviewed', manifestVerification: 'verified', modelFiles: files, installed: true, approvalStatus: 'approved_render', supportedVoices: ['v'] }); c4.locales.tr = { status: 'approved_render', voice: 'v', voiceLocale: 'tr' };
  assert.equal(R.validate(r4).ok, true); assert.equal(E({ provider: 'chatterbox_multilingual', locale: 'tr', context: PREVIEW }, r4), 'VOICE_PACK_CONTEXT_NOT_APPROVED');
  assert.equal(E({ provider: 'chatterbox_multilingual', locale: 'tr', context: 'assistant_explicit_voice_reply' }, r4), 'VOICE_PACK_CONTEXT_NOT_APPROVED');
  for (const c of ['approved_video_canary', 'approved_video_render']) assert.equal(E({ provider: 'chatterbox_multilingual', locale: 'tr', context: c }, r4), 'VOICE_PACK_CONTEXT_NOT_ENABLED', c);
  assert.equal(E({ provider: 'chatterbox_multilingual', locale: 'tr', context: 'publish_or_export_context' }, r4), 'VOICE_PACK_PUBLISH_BLOCKED');
});

test('select: uygun saglayici yoksa engelli; asla yedege dusmez; 12 dil x 5 baglam matrisi', () => {
  const allowed = [];
  for (const l of TARGET) for (const c of Object.keys(R.CONTEXTS)) { const s = R.select({ locale: l, context: c }); assert.equal(s.fallback, null); if (s.decision === 'allowed') allowed.push(l + ':' + c + ':' + s.provider); else assert.equal(s.decision, 'blocked'); }
  assert.deepEqual(allowed.sort(), ['en', 'es', 'fr', 'pt', 'it', 'ja', 'zh'].flatMap(l => [l + ':explicit_user_hud_preview:kokoro_local', l + ':assistant_explicit_voice_reply:kokoro_local']).sort());
  assert.ok(allowed.every(a => a.endsWith(':kokoro_local')), 'tek etkin saglayici Kokoro');
  const tr = R.select({ locale: 'tr', context: PREVIEW }); assert.equal(tr.reasonCode, 'VOICE_PACK_NO_PROVIDER'); assert.ok(tr.tried.every(t => t.provider !== 'edge_tts' || t.reasonCode === 'VOICE_PACK_PROVIDER_DISABLED'));
  assert.equal(R.select({ locale: 'xx', context: PREVIEW }).reasonCode, 'VOICE_PACK_LOCALE_UNKNOWN'); assert.equal(R.select({ locale: 'en', context: 'workflow' }).reasonCode, 'VOICE_PACK_CONTEXT_UNKNOWN'); assert.equal(R.select().decision, 'blocked');
  // baglam tasarimi: yalniz onizleme kodda acik; hicbiri otomatik baslamaz
  assert.deepEqual(Object.keys(R.CONTEXTS), ['explicit_user_hud_preview', 'assistant_explicit_voice_reply', 'approved_video_canary', 'approved_video_render', 'publish_or_export_context']);
  assert.deepEqual(Object.entries(R.CONTEXTS).filter(([, c]) => c.enabledInCode).map(([k]) => k), [PREVIEW, 'assistant_explicit_voice_reply']);
  for (const c of Object.values(R.CONTEXTS)) { assert.equal(c.autoStart, false); for (const k of ['intent', 'approval', 'persistence', 'budget', 'audit']) assert.ok(typeof c[k] === 'string' && c[k].length >= 3, k); }
});

test('canli politika degismedi: Kokoro yalniz onizleme, Edge-TTS adaptoru kapali, yeni baglamlar policy.js tarafinda engelli', () => {
  assert.equal(Policy.POLICY_VERSION, 'voice-policy/3'); assert.deepEqual(Policy.PROVIDERS.kokoro_local.allowedContexts, [PREVIEW, 'assistant_explicit_voice_reply', 'approved_video_canary', 'approved_video_render', 'approved_local_upload_preparation']); assert.equal(Policy.PROVIDERS.edge_tts.previewEnabled, false);
  assert.equal(Policy.PROVIDERS.chatterbox_multilingual, undefined); assert.equal(Policy.PROVIDERS.chatterbox_local.disabled, true); assert.equal(Policy.evaluate({ provider: 'chatterbox_local', source: 'hud_preview', useContext: PREVIEW, explicitUserIntent: true, sessionId: 's' }).code, 'CHATTERBOX_EXPERIMENTAL_DISABLED');
  for (const c of ['approved_video_canary', 'approved_video_render', 'publish_or_export_context', 'public_publish']) {
    const d = Policy.evaluate({ provider: 'kokoro_local', source: 'hud_preview', useContext: c, explicitUserIntent: true, interactive: true, sessionId: 's', text: 'Hello there.', locale: 'en', voice: 'mergen' });
    assert.notEqual(d.allowed, true, c); assert.notEqual(d.decision, 'allowed', c);
  }
  const d = Policy.evaluate({ provider: 'chatterbox_multilingual', source: 'hud_preview', useContext: PREVIEW, explicitUserIntent: true, interactive: true, sessionId: 's', text: 'Merhaba.', locale: 'tr', voice: 'x' });
  assert.notEqual(d.allowed, true); assert.notEqual(d.decision, 'allowed');
});

test('kaynak: indirme, kurulum, surec, ag, DB veya dosya yazimi yok; bagimlilik eklenmedi; ag cagrisi 0', () => {
  for (const f of ['services/voice/pack-registry.js', 'services/hud/routes-voice-pack.js'])
    assert.doesNotMatch(code(f), /fetch\(|child_process|spawn|exec\(|writeFile|appendFile|mkdir|createWriteStream|process\.env|core\/db|node:sqlite|huggingface|pip |torch|chatterbox-tts|require\(['"](http|https|net)['"]\)|requestApproval/, f);
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')); assert.doesNotMatch(JSON.stringify(pkg), /chatterbox|kokoro|torch/i);
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'studio', 'requirements.txt'), 'utf8'), /chatterbox/i);
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'studio', 'voice.py'), 'utf8'), /chatterbox/i, 'ses sunucusu degismedi');
  assert.equal(netCalls, 0);
});

test('HUD: salt-okunur Voice Pack Evaluation yuzeyi; yalniz GET; indirme/kurulum/onizleme/baglanti kontrolu yok; i18n 12 dil', async () => {
  const PAGE = fs.readFileSync(path.join(ROOT, 'apps', 'hud', 'voice-packs.html'), 'utf8'); const JS = PAGE.slice(PAGE.lastIndexOf('<script>')); const I = require('../apps/hud/assets/hud-i18n.js');
  for (const b of ['Read-only', 'No install', 'No synthesis']) assert.match(PAGE, new RegExp('<span class="banner">' + b + '</span>'));
  // Tek istisna: yalniz tek basina acilinca gorunen HUD donus baglantisi (U1, 2026-10-24)
  assert.doesNotMatch(PAGE.replace('<p class="hx-standalone-only"><a href="/">← HUD</a></p>', ''), /<button|<form|<input|<audio|<a /i, 'eylem kontrolu yok'); assert.doesNotMatch(PAGE, /Download model|Install model|Install now|Connect provider|Play sample|Preview voice|Enable voice|Activate now|Sign in/);
  assert.doesNotMatch(JS, /method\s*:|POST|PUT|DELETE|sendBeacon|XMLHttpRequest|WebSocket|window\.open|\/api\/tts|\/api\/voice['"/]|https?:\/\/|speechSynthesis|Audio\(/);
  assert.deepEqual([...JS.matchAll(/fetch\('([^']+)'\)/g)].map(m => m[1]), ['/api/voice-pack/status']);
  assert.match(JS, /r\.status===404/); assert.match(PAGE, /body\{[^}]*overflow-x:hidden\}/); assert.match(PAGE, /\.tw\{overflow-x:auto/);
  const keys = new Set([...JS.matchAll(/T\('([^']+)'\)/g)].map(m => m[1]).concat(['Voice Pack Evaluation', 'Evaluation only. No model was downloaded, installed or run.', 'Read-only', 'No install', 'No synthesis', 'Current English preview only', 'Candidate; not installed', 'Edge-TTS disabled', 'Candidate', 'Installed', 'Not installed', 'Resolved', 'Unresolved', 'Not run', 'Allowed', 'Blocked', 'Video and assistant voice: blocked pending approval']));
  for (const k of keys) { const row = I.ROWS.find(r => r[0] === k); assert.ok(row && row.length === 12 && row.every(Boolean), k); }
  assert.equal(I.t('No synthesis', 'tr'), 'Sentez yok'); assert.equal(I.t('Voice cloning disabled', 'ar'), 'استنساخ الصوت معطّل'); assert.equal(I.dir('ar'), 'rtl');
  const routes = code('services/hud/routes-voice-pack.js'); assert.deepEqual([...routes.matchAll(/\.add\('([A-Z]+)'/g)].map(m => m[1]), ['GET', 'GET']);
  assert.match(fs.readFileSync(path.join(ROOT, 'services', 'hud-server.js'), 'utf8'), /ROUTE_MODULES = \[[^\]]*'voice-pack'/);
  const HUDServer = require('../services/hud-server'); const asked = [];
  const hud = new HUDServer({ eventBus: bus(), agent: { requestApproval(...a) { asked.push(a); return { id: 1 }; } }, services: {}, port: 0 });
  hud.start(); await new Promise(r => hud.server.on('listening', r)); const port = hud.server.address().port;
  const req = (method, p) => new Promise(res => { const r = http.request({ host: '127.0.0.1', port, path: p, method, headers: { host: '127.0.0.1:' + port, 'content-type': 'application/json' } }, x => { let d = ''; x.on('data', c => d += c); x.on('end', () => res({ code: x.statusCode, d })); }); r.end(); });
  const { db } = require('../services/core/db'); const tables = () => db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE type='table'").get().n; const t0 = tables();
  try {
    assert.equal((await req('GET', '/voice-packs')).code, 200);
    const s = JSON.parse((await req('GET', '/api/voice-pack/status')).d); assert.equal(s.ok, true); assert.equal(s.readOnly, true); assert.deepEqual(s.targetLocales, TARGET);
    const by = id => s.providers.find(p => p.providerId === id);
    assert.deepEqual(by('kokoro_local').approvedLocales.sort(), ['en', 'es', 'fr', 'pt', 'it', 'ja', 'zh'].sort()); assert.equal(by('kokoro_local').upstreamTargetCoverage, 7); assert.equal(by('kokoro_local').approvalStatus, 'approved_assistant');
    assert.equal(by('chatterbox_multilingual').installed, true); assert.equal(by('chatterbox_multilingual').approvalStatus, 'experimental_disabled'); assert.equal(by('chatterbox_multilingual').licenseResolved, false); assert.equal(by('chatterbox_multilingual').upstreamTargetCoverage, 12); assert.equal(by('chatterbox_multilingual').benchmarkStatus, 'not_run');
    assert.deepEqual(s.coverage.filter(c => c.preview === 'allowed').map(c => c.locale).sort(), ['en', 'es', 'fr', 'pt', 'it', 'ja', 'zh'].sort()); assert.deepEqual(s.coverage.filter(c => c.assistant === 'allowed').map(c => c.locale).sort(), ['en', 'es', 'fr', 'pt', 'it', 'ja', 'zh'].sort()); assert.ok(s.coverage.every(c => c.video === 'blocked' && c.publish === 'blocked'));
    for (const l of ['tr', 'ar', 'ru', 'ko', 'de']) assert.equal(s.coverage.find(c => c.locale === l).preview, 'blocked', l);
    assert.deepEqual(s.activation, { activeProvider: 'kokoro_local', assistantVoiceReply: 'explicit_session_opt_in_default_off', videoNarration: 'english_approved_jobs_only_pipeline_not_connected', exportPublish: 'blocked', edgeTtsFallback: false, voiceCloning: false, chatterbox: 'removed' });
    assert.doesNotMatch(JSON.stringify(s), /[A-Za-z]:\\\\|127\.0\.0\.1|8769|token|secret/i, 'yol, uc nokta veya gizli deger yok');
    for (const m of ['POST', 'PUT', 'DELETE']) for (const p of ['/api/voice-pack/status', '/api/voice-pack/install', '/api/voice-pack/download', '/api/voice-pack/activate']) assert.notEqual((await req(m, p)).code, 200, m + ' ' + p);
    assert.equal(tables(), t0, 'tablo olusmadi'); assert.equal(asked.length, 0); assert.equal(netCalls, 0);
  } finally { hud.stop ? hud.stop() : hud.server.close(); }
});
