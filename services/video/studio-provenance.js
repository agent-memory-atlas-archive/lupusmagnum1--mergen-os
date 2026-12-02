// Mergen OS - Studio / uzun video yayin koken kaydi (studio-provenance/1). Kullanici karari 2026-10-17: Studio hatti da gercek kanit yazsin;
// youtube-contract kapisi GEVSEMEZ. Bu modul yalniz OLCER ve KAYIT KURAR: yukleme, ag, OAuth, DB YOK.
// Kayit `content.qc.narration` icine yazilir ve youtube-contract.narrationProvenance ile ayni bicimdedir. Kayittaki her alan olculmus
// olgudur; tahmin yazilmaz:
// - provider: render'da GERCEKTEN secilen motor ('supertonic' -> supertonic_local; studio.py render ortasinda baska sese gecmez).
//   Kapi yalniz bunu ve yalniz studio_render baglaminda kabul eder (Kokoro video sesi 2026-10-17'de kalkti; bilinmeyen motor -> unknown_local).
// - manifestHash: supertonicManifestHash (ses stili + model dosyalari); yayin aninda yeniden olculur. Kokoro video sesi 2026-10-17'de kalkti: ozeti yok -> kapi reddeder.
// - approvalId / bindingHash / approvalConsumed: yalniz onay kuyrugundan gelen tek kullanimlik render biletinde vardir. HUD onayi veya
//   kalici izinle verilen bilette onay kaydi yoktur -> alanlar bos kalir, kapi reddeder.
// - quality: ffprobe ile gercek dosyadan olculur (video + ses akisi, sure, kapsayici); olculemezse measuredFromRealArtifact=false.
// - artifactSha256: dosyanin kendisinden.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PROVENANCE_VERSION = 'studio-provenance/1';
const QUALITY_VERSION = 'studio-quality/1';
const CONTEXT = 'studio_render';
const PROVIDERS = Object.freeze({ supertonic: 'supertonic_local' });
const sha = v => crypto.createHash('sha256').update(v).digest('hex');
const HEX64 = /^[0-9a-f]{64}$/;

// M5 model ozeti: ses stili dosyasinin icerigi + onnx dosyalarinin ad/boyutu (buyuk modeller okunmaz). Kurulu degilse null.
// M5 klasoru: MERGEN_SUPERTONIC_DIR, sonra paths.SK_DIRS sirasi (SK depo icindeki skills/ olabilir; M5 orada degilse siradaki aranir).
// Bulunan klasor render'a MERGEN_SUPERTONIC_DIR olarak verilir: Node'un 'kurulu' dedigi ile Python'un kullandigi ayni dosyalardir.
function supertonicDir() {
  let dirs = []; try { dirs = require('../core/paths').SK_DIRS || []; } catch (e) {}
  return [process.env.MERGEN_SUPERTONIC_DIR, ...dirs.map(d => path.join(d, 'studio', 'supertonic'))].filter(Boolean)
    .find(d => fs.existsSync(path.join(d, 'voice_styles', 'M5.json')) && fs.existsSync(path.join(d, 'onnx', 'vector_estimator.onnx'))) || null;
}
// Kurulu ses stilleri (voice-style.js icin; o modul dosya sistemine dokunmaz).
function installedStyles(voices, dir = supertonicDir()) { if (!dir) return []; return voices.filter(v => /^[FM][1-5]$/.test(v) && fs.existsSync(path.join(dir, 'voice_styles', v + '.json'))); }
function supertonicManifestHash(dir, voice = 'M5') {
  if (!/^[FM][1-5]$/.test(String(voice))) return null;
  if (!dir) dir = supertonicDir();
  try { if (!dir) return null; const style = path.join(dir, 'voice_styles', voice + '.json'), onnx = path.join(dir, 'onnx');
    if (!fs.existsSync(style) || !fs.existsSync(onnx)) return null; const files = fs.readdirSync(onnx).filter(f => /.onnx$/i.test(f)).sort().map(f => [f, fs.statSync(path.join(onnx, f)).size]);
    if (!files.length) return null; return sha(JSON.stringify({ engine: 'supertonic', voice, style: sha(fs.readFileSync(style)), onnx: files })); } catch (e) { return null; }
}
const manifestFor = (provider, voice) => provider === PROVIDERS.supertonic ? supertonicManifestHash(undefined, voice || 'M5') : null;

// Onayli bilete baglama ozeti: onay no + arac + icerik + storyboard ozeti. Ayni onay baska icerige/storyboard'a tasinamaz.
const bindingHash = ({ approvalId, contentId, storyboardHash }) => sha(['video_studio_render', approvalId, contentId, storyboardHash].join('|'));

function fileSha256(file) {
  const h = crypto.createHash('sha256'); const fd = fs.openSync(file, 'r');
  try { const b = Buffer.allocUnsafe(1 << 20); let n; while ((n = fs.readSync(fd, b, 0, b.length, null)) > 0) h.update(b.subarray(0, n)); } finally { fs.closeSync(fd); }
  return h.digest('hex');
}

// ffprobe olcumu: kabuk yok, sabit arguman, zaman asimi. deps: { spawnImpl, ffprobePath } (testte sahte surec).
async function measure(file, deps = {}) {
  const CP = require('./ffprobe'); const ff = deps.ffprobePath !== undefined ? deps.ffprobePath : CP.locateFfprobe();
  if (!ff) return null;
  const r = await CP.runJsonProcess({ file: ff, args: [...CP.PROBE_ARGS, file], cwd: path.dirname(file), shell: false }, { spawnImpl: deps.spawnImpl || require('child_process').spawn, env: { SystemRoot: process.env.SystemRoot || '', PATH: path.dirname(ff) }, timeoutMs: CP.PROBE_TIMEOUT_MS });
  return CP.parseProbe(r.stdout);
}

// Kalite karari (olculmus veriden): mp4, video + ses akisi, sure en az 3 sn, dis yayin isareti yok, gorsel inceleme 'fix'/'needs-review' degil.
function quality(probe, qc = {}, { long = false } = {}) {
  const failed = [];
  if (!probe) return { pass: false, qualityVersion: QUALITY_VERSION, measuredFromRealArtifact: false, failed: ['PROBE_UNAVAILABLE'] };
  if (probe.container !== 'mp4') failed.push('CONTAINER');
  if (!probe.hasVideoStream) failed.push('NO_VIDEO');
  if (!probe.hasAudioTrack) failed.push('NO_AUDIO');
  if (!(probe.durationSec >= 3)) failed.push('TOO_SHORT');
  if (!long && probe.durationSec > 180) failed.push('TOO_LONG_FOR_SHORT');
  if (probe.externalMarker) failed.push('EXTERNAL_MARKER');
  if (qc && ['fix', 'needs-review'].includes(qc.verdict)) failed.push('VISUAL_REVIEW_' + String(qc.verdict).toUpperCase());
  return { pass: failed.length === 0, qualityVersion: QUALITY_VERSION, measuredFromRealArtifact: true, failed, durationSec: probe.durationSec, hasAudioTrack: !!probe.hasAudioTrack, hasVideoStream: !!probe.hasVideoStream };
}

// Kayit kurulumu. ticket: render-ticket.redeem sonucu (yoksa null). engine: render'da secilen motor. manifestHash: o motorun model ozeti (manifestFor).
async function build({ contentId, ticket = null, engine, voice = null, video, qc = {}, long = false, manifestHash = null } = {}, deps = {}) {
  const provider = PROVIDERS[engine] || 'unknown_local';
  const local = typeof video === 'string' && fs.existsSync(video) && fs.statSync(video).isFile();
  let probe = null; if (local) { try { probe = await measure(video, deps); } catch (e) { probe = null; } }
  const approved = !!(ticket && ticket.by === 'approval' && Number.isInteger(ticket.approvalId) && ticket.approvalId > 0 && HEX64.test(String(ticket.storyboardHash || '')));
  const known = provider === PROVIDERS.supertonic && HEX64.test(String(manifestHash || ''));
  return {
    provenanceVersion: PROVENANCE_VERSION, provider, voice: provider === PROVIDERS.supertonic ? (voice || 'M5') : null, context: CONTEXT,
    manifestVerified: known, manifestHash: known ? manifestHash : null,
    approvalId: approved ? ticket.approvalId : null, bindingHash: approved ? bindingHash({ approvalId: ticket.approvalId, contentId, storyboardHash: ticket.storyboardHash }) : null, approvalConsumed: approved,
    ticketBy: ticket ? ticket.by : null, videoJobId: 'studio:' + contentId + (ticket && ticket.storyboardHash ? ':' + ticket.storyboardHash.slice(0, 16) : ''),
    quality: quality(probe, qc, { long }), artifactSha256: local ? fileSha256(video) : null, fallback: null, recordedAt: new Date().toISOString(),
  };
}

module.exports = { PROVENANCE_VERSION, QUALITY_VERSION, CONTEXT, PROVIDERS, supertonicDir, installedStyles, supertonicManifestHash, manifestFor, bindingHash, fileSha256, measure, quality, build };
