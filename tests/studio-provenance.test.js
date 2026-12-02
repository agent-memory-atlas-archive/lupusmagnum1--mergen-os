// Studio / uzun video yayin koken kaydi (studio-provenance/1; kullanici karari 2026-10-17): bilet onay no tasir, kayit olculmus olgulardan
// kurulur, youtube-contract kapisi gevsemez; olumlu kuru calistirma (bagli kanal + bekleyen birebir onay + dogru koken -> yalniz sahte
// yukleyici, private). Gercek ffprobe, render, OAuth, yukleme veya ag YOK (sahte surec, gecici DB).
const { tmp } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const Prov = require('../services/video/studio-provenance');
const Ticket = require('../services/video/render-ticket');
const Y = require('../services/youtube-contract');
const { byName } = require('../services/core/tools');
require('../services/content-engine');   // content tablosu (gecici DB)

const MH = 'c'.repeat(64);
const PROBE = { format: { format_name: 'mov,mp4,m4a,3gp,3g2,mj2', duration: '42.5', size: '1000' }, streams: [{ codec_type: 'video', codec_name: 'h264', width: 1080, height: 1920 }, { codec_type: 'audio', codec_name: 'aac', sample_rate: '24000' }] };
const fakeSpawn = (out = PROBE, calls = []) => (file, args, opts) => { calls.push({ file, args, opts }); const c = new EventEmitter(); c.stdout = new EventEmitter(); c.stderr = new EventEmitter(); c.kill = () => {};
  setImmediate(() => { c.stdout.emit('data', Buffer.from(JSON.stringify(out))); c.emit('close', 0); }); return c; };
const video = path.join(tmp, 'studio-prov-final.mp4'); fs.writeFileSync(video, 'not a real video - fixture bytes');
const ticketFor = (by, approvalId) => { Ticket._reset(); Ticket.issue({ contentId: 9, storyboard: '{"scenes":[]}', by, approvalId }); return Ticket.redeem(9, '{"scenes":[]}'); };

test('bilet: onay no yalniz onay kuyrugu biletinde; tek kullanim korunur', () => {
  assert.equal(ticketFor('approval', 137).approvalId, 137);
  assert.equal(ticketFor('hud', 137).approvalId, null); assert.equal(ticketFor('standing', 137).approvalId, null); assert.equal(ticketFor('approval', 0).approvalId, null);
  Ticket._reset(); Ticket.issue({ contentId: 9, storyboard: 'x', by: 'approval', approvalId: 5 }); assert.ok(Ticket.redeem(9, 'x')); assert.equal(Ticket.redeem(9, 'x'), null);
});

test('kayit: M5 + onayli bilet + olculmus kalite -> kapi kabul eder; Kokoro, baska baglam, yanlis ozet, HUD bileti, olcumsuz ve kotu kalite reddedilir', async () => {
  const calls = []; const deps = { spawnImpl: fakeSpawn(PROBE, calls), ffprobePath: path.join(tmp, 'ffprobe.exe') };
  const n = await Prov.build({ contentId: 9, ticket: ticketFor('approval', 137), engine: 'supertonic', voice: 'M5', video, qc: { verdict: 'pass' }, manifestHash: MH }, deps);
  assert.equal(calls.length, 1); assert.equal(calls[0].opts.shell, false); assert.deepEqual(calls[0].args.slice(0, -1), [...require('../services/video/ffprobe').PROBE_ARGS]);
  assert.deepEqual([n.provider, n.context, n.approvalId, n.approvalConsumed, n.quality.pass, n.quality.measuredFromRealArtifact], ['supertonic_local', 'studio_render', 137, true, true, true]);
  assert.equal(n.artifactSha256, Prov.fileSha256(video)); assert.equal(n.bindingHash, Prov.bindingHash({ approvalId: 137, contentId: 9, storyboardHash: Ticket.storyboardHash('{"scenes":[]}') }));
  const gate = p => Y.narrationProvenance(p, { manifestHash: MH, artifactSha256: Prov.fileSha256(video) });
  assert.equal(gate(n).ok, true);
  assert.ok(Y.narrationProvenance(n, { manifestHash: 'd'.repeat(64), artifactSha256: Prov.fileSha256(video) }).problems.includes('YT_PROVENANCE_MANIFEST_UNVERIFIED'), 'baska ozetle gecmez');
  for (const ctx of ['approved_video_canary', 'approved_video_render']) assert.ok(gate({ ...n, context: ctx }).problems.includes('YT_PROVENANCE_CONTEXT_NOT_APPROVED'), ctx + ': eski hat baglami kapali');
  for (const pr of ['kokoro_local', 'edge_tts']) assert.ok(gate({ ...n, provider: pr }).problems.includes('YT_PROVENANCE_PROVIDER_NOT_APPROVED'), pr);
  // Kokoro video sesi 2026-10-17'de kalkti: eski motor adi bilinmeyen saglayici olur
  const old = await Prov.build({ contentId: 9, ticket: ticketFor('approval', 137), engine: 'kokoro', video, qc: { verdict: 'pass' }, manifestHash: MH }, deps);
  assert.equal(old.provider, 'unknown_local'); assert.ok(gate(old).problems.includes('YT_PROVENANCE_PROVIDER_NOT_APPROVED'));
  const hud = await Prov.build({ contentId: 9, ticket: ticketFor('hud'), engine: 'supertonic', video, qc: {}, manifestHash: MH }, deps);
  assert.equal(hud.approvalId, null); assert.ok(gate(hud).problems.includes('YT_PROVENANCE_NARRATION_APPROVAL_REQUIRED'));
  const noProbe = await Prov.build({ contentId: 9, ticket: ticketFor('approval', 137), engine: 'supertonic', video, qc: {}, manifestHash: MH }, { ffprobePath: null });
  assert.equal(noProbe.quality.measuredFromRealArtifact, false); assert.ok(gate(noProbe).problems.includes('YT_PROVENANCE_QUALITY_GATE_REQUIRED'));
  const silent = await Prov.build({ contentId: 9, ticket: ticketFor('approval', 137), engine: 'supertonic', video, qc: {}, manifestHash: MH }, { ...deps, spawnImpl: fakeSpawn({ ...PROBE, streams: [PROBE.streams[0]] }) });
  assert.deepEqual(silent.quality.failed, ['NO_AUDIO']);
  const review = await Prov.build({ contentId: 9, ticket: ticketFor('approval', 137), engine: 'supertonic', video, qc: { verdict: 'needs-review' }, manifestHash: MH }, deps);
  assert.equal(review.quality.pass, false);
});

test('olumlu kuru calistirma: bagli kanal + bekleyen birebir onay + dogru koken -> yalniz sahte yukleyici (private); public yine engelli', async (t) => {
  const { db } = require('../services/core/db'); assert.equal(Prov.manifestFor('kokoro_local'), null, 'Kokoro video sesi kalkti (2026-10-17): ozeti yok');
  const d = path.join(tmp, 'st-dry-' + Date.now()); fs.mkdirSync(path.join(d, 'voice_styles'), { recursive: true }); fs.mkdirSync(path.join(d, 'onnx')); fs.writeFileSync(path.join(d, 'voice_styles', 'M5.json'), '{"m":5}'); fs.writeFileSync(path.join(d, 'onnx', 'vector_estimator.onnx'), 'x');
  const prevDir = process.env.MERGEN_SUPERTONIC_DIR; process.env.MERGEN_SUPERTONIC_DIR = d; t.after(() => { if (prevDir === undefined) delete process.env.MERGEN_SUPERTONIC_DIR; else process.env.MERGEN_SUPERTONIC_DIR = prevDir; });
  const SMH = Prov.manifestFor('supertonic_local', 'M5'); assert.match(SMH, /^[0-9a-f]{64}$/);
  const n = await Prov.build({ contentId: 9, ticket: ticketFor('approval', 137), engine: 'supertonic', voice: 'M5', video, qc: { verdict: 'pass' }, manifestHash: SMH }, { spawnImpl: fakeSpawn(), ffprobePath: path.join(tmp, 'ffprobe.exe') });
  const content = { 9: { id: 9, status: 'ready', title: 'T', description: 'D', tags: '[]', channel: 'mergen', niche: 'AI', video_url: video, qc: JSON.stringify({ verdict: 'pass', narration: n }) } };
  const uploads = []; let marked = null; let netCalls = 0; const pf = global.fetch; global.fetch = async () => { netCalls++; throw new Error('ag yok'); };
  const c = { services: { content: { get: id => content[id], mark: (id, x) => { marked = x; } }, youtube: { connected: () => true, upload: async x => { uploads.push(x); return { id: 'abcDEF12345', url: 'u', privacy: x.privacy }; } } } };
  try {
    await assert.rejects(() => byName.youtube_publish.run({ id: 9, privacy: 'private' }, c), /YOUTUBE_UPLOAD_APPROVAL_REQUIRED/);
    db.prepare("INSERT INTO approvals(tool,args,reason,channel) VALUES ('youtube_publish',?,?,?)").run(JSON.stringify({ id: 9, privacy: 'private' }), 'test', 'test');
    const out = await byName.youtube_publish.run({ id: 9, privacy: 'private' }, c);
    assert.equal(uploads.length, 1); assert.equal(uploads[0].privacy, 'private'); assert.match(out, /Yayinlandi/); assert.equal(marked.status, 'published');
    db.prepare("INSERT INTO approvals(tool,args,reason,channel) VALUES ('youtube_publish',?,?,?)").run(JSON.stringify({ id: 9, privacy: 'public' }), 'test', 'test');
    await assert.rejects(() => byName.youtube_publish.run({ id: 9, privacy: 'public' }, c), /YOUTUBE_PUBLIC_PUBLISH_BLOCKED/);
    fs.appendFileSync(video, 'x'); await assert.rejects(() => byName.youtube_publish.run({ id: 9, privacy: 'private' }, c), /YT_PROVENANCE_ARTIFACT_HASH_MISMATCH|YOUTUBE_UPLOAD_APPROVAL_REQUIRED/);
    assert.equal(uploads.length, 1); assert.equal(netCalls, 0);
  } finally { global.fetch = pf; db.prepare("UPDATE approvals SET status='done' WHERE tool='youtube_publish'").run(); }
});

test('baglanti: onay karari onay noyu araca, Studio araci bilete, render kaydi accept sonrasina verir', () => {
  const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.match(src('services/core/agent.js'), /approved: true, approvalId: id, wait: true/);
  assert.match(src('services/video/studio-render.js'), /approvalId: ctx\.standing === true \? null : ctx\.approvalId/);
  const st = src('services/studio.js'); assert.match(st, /this\._prov\.set\(Number\(id\), \{ ticket:/); assert.match(st, /this\.recordProvenance\(id, r, qc\);/);
  assert.equal(Y.NARRATION_PROVIDER, 'supertonic_local'); assert.deepEqual(Object.keys(Y.NARRATION_PROVIDERS), ['supertonic_local']); assert.deepEqual([...Y.NARRATION_CONTEXTS], ['studio_render']); assert.deepEqual([...Y.NARRATION_PROVIDERS.supertonic_local], ['studio_render']);
  assert.ok(st.includes("MERGEN_SUPERTONIC_DIR: require('./video/studio-provenance').supertonicDir()"), 'Node ve Python ayni M5 klasoru');
  assert.ok(src('services/core/tools.js').includes("manifestHash: require('../video/studio-provenance').manifestFor(prov && prov.provider, prov && prov.voice)"));
});

test('M5 klasoru ve ozeti: once MERGEN_SUPERTONIC_DIR; ses stili veya model degisirse ozet degisir; kurulu degilse null', () => {
  const d = path.join(tmp, 'st-' + Date.now()); fs.mkdirSync(path.join(d, 'voice_styles'), { recursive: true }); fs.mkdirSync(path.join(d, 'onnx'));
  assert.equal(Prov.supertonicManifestHash(d), null);
  fs.writeFileSync(path.join(d, 'voice_styles', 'M5.json'), '{"a":1}'); fs.writeFileSync(path.join(d, 'onnx', 'vector_estimator.onnx'), 'x');
  const prev = process.env.MERGEN_SUPERTONIC_DIR; process.env.MERGEN_SUPERTONIC_DIR = d;
  try { assert.equal(Prov.supertonicDir(), d); const h1 = Prov.supertonicManifestHash(); assert.match(h1, /^[0-9a-f]{64}$/); assert.equal(Prov.manifestFor('supertonic_local'), h1);
    fs.writeFileSync(path.join(d, 'voice_styles', 'M5.json'), '{"a":2}'); const h2 = Prov.supertonicManifestHash(); assert.notEqual(h1, h2);
    fs.writeFileSync(path.join(d, 'onnx', 'vector_estimator.onnx'), 'xy'); assert.notEqual(Prov.supertonicManifestHash(), h2);
  } finally { if (prev === undefined) delete process.env.MERGEN_SUPERTONIC_DIR; else process.env.MERGEN_SUPERTONIC_DIR = prev; }
});
