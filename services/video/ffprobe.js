// Mergen OS - ffprobe olcum yardimcilari (video-ffprobe/1). Eski kisa video deneme hattinin (canary-pipeline.js, 2026-10-17'de kaldirildi)
// olcum parcasi buraya tasindi; davranis ayni: mevcut kurulum SALT-OKUNUR bulunur (PATH taranir, hicbir sey kurulmaz), surec kabuksuz ve
// sabit argumanla calisir, zaman asiminda/iptalde durdurulur, cikti yalniz JSON olarak ayristirilir. Kullanan: studio-provenance, capability-matrix.
'use strict';
const fs = require('fs');
const path = require('path');

const VERSION = 'video-ffprobe/1';
const PROBE_TIMEOUT_MS = 30 * 1000;
const PROBE_ARGS = Object.freeze(['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams']);
const err = (code, extra = {}) => Object.assign(new Error(code), { code, ...extra });

function locateFfprobe(envPath = process.env.PATH || '') {
  const name = process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe';
  for (const d of String(envPath).split(path.delimiter)) { if (!d) continue; const p = path.join(d, name); try { if (fs.statSync(p).isFile()) return p; } catch (e) {} }
  return null;
}

// ffprobe JSON -> kalite meta verisi. Yalniz ayristirma; gecersiz yapi hata verir.
function parseProbe(stdout) {
  let j; try { j = JSON.parse(String(stdout)); } catch (e) { throw err('VIDEO_MEASUREMENT_FAILED', { detail: 'json' }); }
  if (!j || typeof j !== 'object' || !j.format || !Array.isArray(j.streams)) throw err('VIDEO_MEASUREMENT_FAILED', { detail: 'shape' });
  const num = v => { const n = Number(v); return Number.isFinite(n) ? n : null; };
  const v = j.streams.find(s => s && s.codec_type === 'video') || null, a = j.streams.find(s => s && s.codec_type === 'audio') || null;
  const names = String(j.format.format_name || '').split(','); const tags = Object.assign({}, j.format.tags || {}, (v && v.tags) || {}, (a && a.tags) || {});
  const marker = Object.entries(tags).some(([k, x]) => /https?:\/\/|youtu\.?be|upload|publish/i.test(String(x)) || /^(purl|url|publisher)$/i.test(k));
  const dur = num(j.format.duration);
  return { container: names.includes('mp4') ? 'mp4' : (names[0] || null), durationSec: dur, hasVideoStream: !!v, width: v ? num(v.width) : null, height: v ? num(v.height) : null, videoCodec: v ? v.codec_name || null : null, videoDurationSec: v ? (num(v.duration) !== null ? num(v.duration) : dur) : 0,
    hasAudioTrack: !!a, audioCodec: a ? a.codec_name || null : null, audioSampleRate: a ? num(a.sample_rate) : null, audioDurationSec: a ? (num(a.duration) !== null ? num(a.duration) : dur) : 0, probeBytes: num(j.format.size), externalMarker: marker };
}

// JSON donduren alt surec: kabuk yok, asgari ortam, zaman asimi/iptalde surec sonlandirilir.
function runJsonProcess(cmd, { spawnImpl, env = {}, timeoutMs = PROBE_TIMEOUT_MS, signal } = {}) {
  if (typeof spawnImpl !== 'function') throw err('VIDEO_MEASUREMENT_FAILED', { detail: 'spawn' });
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) return reject(err('VIDEO_MEASUREMENT_CANCELLED'));
    let child; try { child = spawnImpl(cmd.file, cmd.args, { cwd: cmd.cwd, env, shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return reject(err('VIDEO_MEASUREMENT_FAILED', { detail: 'spawn' })); }
    let out = '', done = false; const MAX = 512 * 1024;
    if (child.stdout) child.stdout.on('data', d => { if (out.length < MAX) out += String(d); }); if (child.stderr) child.stderr.on('data', () => {});
    const stop = () => { try { child.kill('SIGKILL'); } catch (e) {} };
    const end = (f, v) => { if (done) return; done = true; clearTimeout(timer); if (signal) signal.removeEventListener('abort', onAbort); f(v); };
    const onAbort = () => { stop(); end(reject, err('VIDEO_MEASUREMENT_CANCELLED')); };
    const timer = setTimeout(() => { stop(); end(reject, err('VIDEO_MEASUREMENT_TIMEOUT')); }, timeoutMs);
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
    child.on('error', () => end(reject, err('VIDEO_MEASUREMENT_FAILED', { detail: 'process' })));
    child.on('close', code => { if (code === 0) end(resolve, { exitCode: 0, stdout: out }); else end(reject, err('VIDEO_MEASUREMENT_FAILED', { exitCode: code })); });
  });
}

module.exports = { VERSION, PROBE_ARGS, PROBE_TIMEOUT_MS, locateFfprobe, parseProbe, runJsonProcess };
