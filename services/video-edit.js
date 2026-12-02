// Mergen OS - Otomatik video kurgu, kural tabanli ilk surum (video-edit/1) - MASTER-PLAN B13.
// Calisma alanindaki bir videoyu su islemlerle YENI bir dosyaya donusturur (kaynak degismez):
//   clip        : baslangic-bitis arasini al
//   trimSilence : sessiz bolumleri kes (ffmpeg silencedetect olcumu + hesaplanan "tutulacak" araliklar)
//   vertical    : ortadan 9:16 kirp ve 1080x1920'ye olcekle
//   subtitles   : konusmayi YEREL faster-whisper ile yaziya dok ve videoya gom (ag yok; yalniz onbellekteki model)
//   music       : calisma alanindaki bir ses dosyasini dusuk seviyede fona karistir (dongulenir, video boyuna kesilir)
//   intro/outro : calisma alanindaki kisa videolari basa/sona ekle (ana videonun boyutuna sigdirilir)
// Ayrica video_clip_suggest (salt-okunur): uzun videonun konusmasini yerelde yaziya doker ve kural tabanli kisa klip ARALIKLARI onerir; hicbir dosya uretmez.
// - Yalniz yerel: ffmpeg/ffprobe PATH'te bulunan kurulu surumdur; hicbir sey indirilmez veya kurulmaz. Kabuk kullanilmaz (shell: false).
// - Cikti YALNIZ calisma alani altindaki `videos/` klasorune yeni dosya olarak yazilir; var olanin uzerine yazilmaz. YAYIN/YUKLEME YAPMAZ.
// - Arac yazma risklidir: onay kuyrugundan veya kullanicinin verdigi kalici izinle calisir. Kill switch aciksa ve test modunda calismaz.
// - Muzik ve giris/cikis dosyalarini kullanici saglar; kullanim hakki kullanicinin sorumlulugundadir. Mergen muzik indirmez.
// - Bu surumde YOK: konusani takip eden kirpma, sahne algilama, gecis efektleri, "yaratici" kurgu.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const safety = require('./core/safety');

const VERSION = 'video-edit/1';
const REPO = path.resolve(__dirname, '..');
const VIDEO_EXT = /\.(mp4|mov|mkv|webm|m4v)$/i;
const AUDIO_EXT = /\.(mp3|wav|m4a|ogg|flac|aac)$/i;
const LANGS = Object.freeze(['en', 'tr', 'auto']);
const LIMITS = Object.freeze({ maxBytes: 4 * 1024 * 1024 * 1024, maxSourceSeconds: 3 * 3600, maxOutputSeconds: 30 * 60, maxSubtitleSeconds: 20 * 60, minClipSeconds: 1, maxCuts: 150, maxBumperSeconds: 60, musicVolume: { min: 0.02, max: 1, def: 0.12 }, suggest: { maxSourceSeconds: 45 * 60, countMax: 8, countDef: 3, minS: 10, maxS: 120, defMin: 20, defMax: 60 },
  silenceDb: { min: -60, max: -15, def: -35 }, silenceMin: { min: 0.3, max: 5, def: 0.6 }, pad: 0.12, minKeep: 0.25, probeMs: 30000, encodeMsPerSecond: 4000, encodeMsBase: 120000, whisperMsPerSecond: 3000, whisperMsBase: 180000 });
const fail = (code, extra = {}) => Object.assign(new Error(code), { code, ...extra });
// Iptal: is seridinden gelen sinyal (ctx.signal) suren alt sureci durdurur ve sonraki adimin baslamasini engeller (kurgu isleri tek tek calisir).
const live = new Set(); let cancelled = false;
function stopAll() { cancelled = true; let n = 0; for (const c of live) { try { c.kill(); n++; } catch (e) {} } return n; }
function cancellable(ctx, fn) { const s = ctx && ctx.signal; cancelled = false; if (!s || typeof s.addEventListener !== 'function') return fn(); if (s.aborted) return Promise.reject(fail('VIDEO_CANCELLED')); const h = () => stopAll(); s.addEventListener('abort', h, { once: true }); return Promise.resolve().then(fn).finally(() => { s.removeEventListener('abort', h); cancelled = false; }); }
const workspace = () => path.resolve(process.env.MERGEN_WORKSPACE || path.join(process.cwd(), 'workspace'));
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const r3 = v => Math.round(v * 1000) / 1000;

// ---- Dogrulama (saf)
function validate(a = {}) {
  if (typeof a.path !== 'string' || !a.path.trim() || a.path.length > 260 || !VIDEO_EXT.test(a.path) || /^[A-Za-z]:|^[\\/]|\.\.|^https?:|[\u0000-\u001f]/i.test(a.path)) throw fail('VIDEO_PATH_REJECTED');
  const relOk = (p, rx) => typeof p === 'string' && p.trim() && p.length <= 260 && rx.test(p) && !/^[A-Za-z]:|^[\\/]|\.\.|^https?:|[\u0000-\u001f]/i.test(p);
  const out = { path: a.path, clip: null, trimSilence: null, vertical: a.vertical === true, subtitles: null, music: null, intro: null, outro: null }; if (a.vertical !== undefined && typeof a.vertical !== 'boolean') throw fail('VIDEO_SPEC_INVALID');
  if (a.clip !== undefined && a.clip !== null) { const c = a.clip; if (!c || typeof c !== 'object' || !num(c.start, 0, LIMITS.maxSourceSeconds) || !num(c.end, 0, LIMITS.maxSourceSeconds) || c.end - c.start < LIMITS.minClipSeconds) throw fail('VIDEO_CLIP_INVALID'); out.clip = { start: r3(c.start), end: r3(c.end) }; }
  if (a.trimSilence !== undefined && a.trimSilence !== false && a.trimSilence !== null) { const s = a.trimSilence === true ? {} : a.trimSilence; if (!s || typeof s !== 'object' || Array.isArray(s)) throw fail('VIDEO_SPEC_INVALID');
    const db = s.thresholdDb === undefined ? LIMITS.silenceDb.def : s.thresholdDb, min = s.minSilence === undefined ? LIMITS.silenceMin.def : s.minSilence;
    if (!num(db, LIMITS.silenceDb.min, LIMITS.silenceDb.max) || !num(min, LIMITS.silenceMin.min, LIMITS.silenceMin.max)) throw fail('VIDEO_SPEC_INVALID'); out.trimSilence = { thresholdDb: db, minSilence: min }; }
  if (a.subtitles !== undefined && a.subtitles !== false && a.subtitles !== null) { const s = a.subtitles === true ? {} : a.subtitles; if (!s || typeof s !== 'object' || Array.isArray(s)) throw fail('VIDEO_SPEC_INVALID'); const language = s.language || 'en'; if (!LANGS.includes(language)) throw fail('VIDEO_SPEC_INVALID'); out.subtitles = { language }; }
  if (a.music !== undefined && a.music !== null) { const m = a.music; if (!m || typeof m !== 'object' || Array.isArray(m) || !relOk(m.path, AUDIO_EXT)) throw fail('VIDEO_MUSIC_INVALID'); const vol = m.volume === undefined ? LIMITS.musicVolume.def : m.volume; if (!num(vol, LIMITS.musicVolume.min, LIMITS.musicVolume.max)) throw fail('VIDEO_MUSIC_INVALID'); out.music = { path: m.path, volume: vol }; }
  for (const k of ['intro', 'outro']) if (a[k] !== undefined && a[k] !== null) { const b = a[k]; if (!b || typeof b !== 'object' || Array.isArray(b) || !relOk(b.path, VIDEO_EXT)) throw fail('VIDEO_BUMPER_INVALID'); out[k] = { path: b.path }; }
  if (!out.clip && !out.trimSilence && !out.vertical && !out.subtitles && !out.music && !out.intro && !out.outro) throw fail('VIDEO_NOTHING_TO_DO');
  return out;
}
// ffprobe JSON -> { duration, width, height, hasAudio } (saf)
function parseProbe(text) {
  let j; try { j = JSON.parse(text); } catch (e) { throw fail('VIDEO_PROBE_FAILED'); } const v = (j.streams || []).find(s => s.codec_type === 'video'), a = (j.streams || []).some(s => s.codec_type === 'audio');
  const d = Number((j.format || {}).duration); if (!v || !(d > 0) || !(v.width > 0) || !(v.height > 0)) throw fail('VIDEO_INPUT_INVALID'); return { duration: d, width: v.width, height: v.height, hasAudio: a };
}
// silencedetect ciktisi -> [{ start, end }] (saf). Kapanmamis son sessizlik surenin sonuna kadar sayilir.
function parseSilence(stderr, duration) {
  const out = []; let open = null; for (const line of String(stderr).split(/\r?\n/)) { const s = /silence_start:\s*(-?[\d.]+)/.exec(line), e = /silence_end:\s*(-?[\d.]+)/.exec(line);
    if (s) open = Math.max(0, Number(s[1])); else if (e && open !== null) { const end = Math.min(duration, Number(e[1])); if (end > open) out.push({ start: open, end }); open = null; } }
  if (open !== null && duration > open) out.push({ start: open, end: duration }); return out;
}
// Sessizliklerden "tutulacak" araliklar (saf): her konusmanin iki ucunda kucuk pay birakilir; cok kisa parcalar atilir, bitisikler birlestirilir.
function keepSegments(silences, duration, { pad = LIMITS.pad, minKeep = LIMITS.minKeep } = {}) {
  const keep = []; let t = 0; for (const s of [...silences].sort((a, b) => a.start - b.start)) { const a = t === 0 ? 0 : Math.max(0, t - pad), b = Math.min(duration, s.start + pad); if (s.start - t >= minKeep) keep.push({ start: a, end: b }); t = Math.max(t, s.end); }   // olcu, payli degil GERCEK ses suresidir
  { const a = t === 0 ? 0 : Math.max(0, t - pad); if (duration - t >= minKeep) keep.push({ start: a, end: duration }); }
  const merged = []; for (const k of keep) { const last = merged[merged.length - 1]; if (last && k.start <= last.end + 0.02) last.end = Math.max(last.end, k.end); else merged.push({ start: r3(k.start), end: r3(k.end) }); }
  return merged.map(k => ({ start: r3(k.start), end: r3(k.end) }));
}
const kept = segs => r3(segs.reduce((a, s) => a + (s.end - s.start), 0));
// Kurgu gecisinin ffmpeg argumanlari (saf). segs: tutulacak araliklar (klip baslangicina gore) veya null.
function encodeArgs({ input, output, clip, segs, vertical, hasAudio }) {
  const a = ['-hide_banner', '-nostdin', '-n']; if (clip) a.push('-ss', String(clip.start), '-to', String(clip.end)); a.push('-i', input);
  const vf = [], af = []; if (segs) { const expr = segs.map(s => `between(t,${s.start},${s.end})`).join('+'); vf.push(`select='${expr}'`, 'setpts=N/FRAME_RATE/TB'); af.push(`aselect='${expr}'`, 'asetpts=N/SR/TB'); }
  if (vertical) vf.push('crop=min(iw\\,ih*9/16):min(ih\\,iw*16/9)', 'scale=1080:1920'); vf.push('format=yuv420p');
  a.push('-vf', vf.join(',')); if (hasAudio) { if (af.length) a.push('-af', af.join(',')); a.push('-c:a', 'aac', '-b:a', '160k'); } else a.push('-an');
  a.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-movflags', '+faststart', '-map_metadata', '-1', output); return a;
}
const silenceArgs = ({ input, clip, thresholdDb, minSilence }) => ['-hide_banner', '-nostdin', ...(clip ? ['-ss', String(clip.start), '-to', String(clip.end)] : []), '-i', input, '-vn', '-af', `silencedetect=noise=${thresholdDb}dB:d=${minSilence}`, '-f', 'null', '-'];
const audioArgs = ({ input, output }) => ['-hide_banner', '-nostdin', '-n', '-i', input, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', output];
// Altyazi gomme: dosya adi GORELI verilir (calisma dizini gecici klasor); boylece filtre ifadesinde surucu harfi/kacis sorunu olmaz.
const burnArgs = ({ input, srt, output, vertical }) => ['-hide_banner', '-nostdin', '-n', '-i', input, '-vf', `subtitles=${srt}:force_style='FontName=Arial,FontSize=${vertical ? 10 : 20},Bold=1,Outline=2,Shadow=0,Alignment=2,MarginV=${vertical ? 60 : 30}'`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-c:a', 'copy', '-movflags', '+faststart', output];
// Fon muzigi: muzik dongulenir, sesi kisilir, video boyuna kesilir. Videoda ses yoksa yalniz muzik kalir. Goruntu yeniden kodlanmaz.
const musicArgs = ({ input, music, output, volume, hasAudio }) => ['-hide_banner', '-nostdin', '-n', '-i', input, '-stream_loop', '-1', '-i', music, '-filter_complex', hasAudio ? `[1:a]volume=${volume}[m];[0:a][m]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[a]` : `[1:a]volume=${volume}[a]`, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', output];
// Giris/cikis ekleme: her parca ana videonun boyutuna sigdirilir (oran korunur, bosluk siyah), 30 kare/sn; sesi olmayan parcaya sessizlik eklenir.
function concatArgs({ parts, output, width, height }) {
  const a = ['-hide_banner', '-nostdin', '-n']; for (const p of parts) a.push('-i', p.file); const f = [];
  parts.forEach((p, i) => { f.push(`[${i}:v]scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p[v${i}]`);
    f.push(p.hasAudio ? `[${i}:a]aresample=48000,aformat=channel_layouts=stereo[a${i}]` : `anullsrc=r=48000:cl=stereo,atrim=duration=${r3(p.duration)}[a${i}]`); });
  f.push(parts.map((p, i) => `[v${i}][a${i}]`).join('') + `concat=n=${parts.length}:v=1:a=1[v][a]`);
  a.push('-filter_complex', f.join(';'), '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', output); return a;
}
// Kisa klip onerisi (saf): altyazi satirlarindan [bas, son, metin] kural tabanli aralik secimi.
// Aday: bir duraklamadan veya cumle sonundan sonra baslar; [minS, maxS] icinde bir cumle sonunda biter. Puan: konusma yogunlugu + acilis kancasi + temiz bitis.
const HOOK = /^(why|how|what|did you know|here(?:'s| is)|the (?:secret|truth|problem|reason|biggest|best|worst)|most people|stop|never|imagine|nobody|everyone|this is|neden|nasil|nasıl|biliyor muydun|iste|işte|cogu insan|çoğu insan|asla|hayal et)\b/i;
function suggestClips(rows, { count = LIMITS.suggest.countDef, minS = LIMITS.suggest.defMin, maxS = LIMITS.suggest.defMax } = {}) {
  const L = (Array.isArray(rows) ? rows : []).filter(r => Array.isArray(r) && num(r[0], 0, 1e6) && num(r[1], 0, 1e6) && r[1] > r[0] && typeof r[2] === 'string' && r[2].trim()).map(r => ({ a: r[0], b: r[1], t: r[2].trim() }));
  const endsSentence = t => /[.!?…]"?$/.test(t), cands = [];
  for (let i = 0; i < L.length; i++) { const startOk = i === 0 || L[i].a - L[i - 1].b >= 0.5 || endsSentence(L[i - 1].t); if (!startOk) continue; let best = null;
    for (let j = i; j < L.length; j++) { const d = L[j].b - L[i].a; if (d > maxS) break; if (d < minS) continue; const clean = endsSentence(L[j].t) || j === L.length - 1 || L[j + 1].a - L[j].b >= 0.5; if (!clean && best) continue;
      const text = L.slice(i, j + 1).map(x => x.t).join(' '), words = text.split(/\s+/).length, speech = L.slice(i, j + 1).reduce((s2, x) => s2 + (x.b - x.a), 0);
      const score = Math.min(4, words / d) + (speech / d) * 2 + (HOOK.test(L[i].t) ? 2 : 0) + (/\d/.test(L[i].t) ? 0.5 : 0) + (/\?$/.test(L[i].t) ? 1 : 0) + (clean ? 1.5 : 0) + (endsSentence(L[j].t) ? 0.5 : 0);
      if (!best || score > best.score) best = { start: r3(Math.max(0, L[i].a - 0.15)), end: r3(L[j].b + 0.25), seconds: r3(d + 0.4), score: Math.round(score * 100) / 100, hook: HOOK.test(L[i].t), cleanEnd: clean, text: text.slice(0, 400) }; }
    if (best) cands.push(best); }
  const picked = []; for (const c of cands.sort((x, y) => y.score - x.score || x.start - y.start)) { if (picked.length >= Math.max(1, Math.min(LIMITS.suggest.countMax, count | 0 || LIMITS.suggest.countDef))) break; if (picked.every(p => c.end <= p.start || c.start >= p.end)) picked.push(c); }
  return picked.sort((x, y) => x.start - y.start);
}

// ---- Dosya sistemi
function locate(name, envPath = process.env.PATH || '') { const f = process.platform === 'win32' ? name + '.exe' : name; for (const d of String(envPath).split(path.delimiter)) { if (!d) continue; const p = path.join(d, f); try { if (fs.statSync(p).isFile()) return p; } catch (e) {} } return null; }
function resolveInput(rel, root = workspace(), codes = {}) {
  const abs = path.resolve(root, rel); let real, base, link; try { link = fs.lstatSync(abs).isSymbolicLink(); real = fs.realpathSync(abs); base = fs.realpathSync(path.resolve(root)); } catch (e) { throw fail(codes.missing || 'VIDEO_FILE_NOT_FOUND'); }
  if (link || !real.startsWith(base + path.sep)) throw fail('VIDEO_PATH_REJECTED'); const st = fs.statSync(real); if (!st.isFile() || st.size < 1 || st.size > LIMITS.maxBytes) throw fail('VIDEO_FILE_INVALID'); return real;
}
function target(name, root = workspace()) {
  const base = String(name || 'video').normalize('NFKC').replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'video'; const parent = path.join(root, 'videos');
  for (let i = 0; i < 200; i++) { const file = base + (i ? '-' + (i + 1) : '') + '.mp4', abs = path.join(parent, file); if (path.dirname(path.resolve(abs)) !== path.resolve(parent)) throw fail('VIDEO_PATH_REJECTED'); if (!fs.existsSync(abs)) return { parent, abs, rel: 'videos/' + file }; }
  throw fail('VIDEO_TARGET_EXISTS');
}
// Tek alt surec (kabuksuz). Donus: { code, stdout, stderr }
function exec(bin, args, { cwd, timeoutMs, spawnImpl = spawn, env } = {}) {
  return new Promise((resolve, reject) => { if (cancelled) return reject(fail('VIDEO_CANCELLED')); let child; try { child = spawnImpl(bin, args, { cwd, env: env || safety.childEnv({ extra: { PYTHONIOENCODING: 'utf-8' } }), windowsHide: true, shell: false, stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return reject(fail('VIDEO_SPAWN_FAILED')); }
    live.add(child); child.once('exit', () => live.delete(child)); child.once('error', () => live.delete(child));
    let out = '', err = '', done = false; const t = setTimeout(() => { if (!done) { done = true; try { child.kill(); } catch (e) {} reject(fail('VIDEO_TIMEOUT')); } }, timeoutMs);
    child.stdout.on('data', d => { if (out.length < 2e6) out += d.toString('utf8'); }); child.stderr.on('data', d => { err += d.toString('utf8'); if (err.length > 4e6) err = err.slice(-2e6); });
    child.on('error', () => { if (!done) { done = true; clearTimeout(t); reject(fail('VIDEO_SPAWN_FAILED')); } }); child.on('exit', code => { if (done) return; done = true; clearTimeout(t); if (cancelled) return reject(fail('VIDEO_CANCELLED')); resolve({ code, stdout: out, stderr: err }); }); });
}

// ---- Akis. deps yalniz testte: { root, exec, ffmpeg, ffprobe, python, script, testMode, killed }
const PROBE_ARGS = file => ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file];
function gates(deps) {
  if (deps.testMode !== undefined ? deps.testMode : safety.TEST_MODE) throw fail('VIDEO_TEST_MODE');
  let killed = true; try { killed = deps.killed ? !!deps.killed() : require('./core/guard').killed(); } catch (e) { killed = true; } if (killed) throw fail('KILL_SWITCH_ACTIVE');
  const ffmpeg = deps.ffmpeg !== undefined ? deps.ffmpeg : locate('ffmpeg'), ffprobe = deps.ffprobe !== undefined ? deps.ffprobe : locate('ffprobe'); if (!ffmpeg || !ffprobe) throw fail('VIDEO_FFMPEG_NOT_INSTALLED');
  return { run: deps.exec || exec, ffmpeg, ffprobe };
}
const whisper = deps => { const py = deps.python || require('./core/paths').venvPy('studio'), script = deps.script || path.join(REPO, 'studio', 'subtitle_tool.py'); if (!fs.existsSync(py) || !fs.existsSync(script)) throw fail('VIDEO_SUBTITLE_NOT_INSTALLED'); return { py, script }; };
const encMs = sec => LIMITS.encodeMsBase + Math.ceil(sec) * LIMITS.encodeMsPerSecond;
async function edit(a = {}, deps = {}) {
  const v = validate(a); const { run, ffmpeg, ffprobe } = gates(deps);
  const input = resolveInput(v.path, deps.root); const music = v.music ? resolveInput(v.music.path, deps.root, { missing: 'VIDEO_MUSIC_NOT_FOUND' }) : null;
  const bumpers = {}; for (const k of ['intro', 'outro']) if (v[k]) bumpers[k] = resolveInput(v[k].path, deps.root, { missing: 'VIDEO_BUMPER_NOT_FOUND' });
  const t = target(a.name || path.basename(v.path).replace(/\.[^.]+$/, '') + '-edit', deps.root);
  const probe = async file => { const pr = await run(ffprobe, PROBE_ARGS(file), { timeoutMs: LIMITS.probeMs }); if (pr.code !== 0) throw fail('VIDEO_INPUT_INVALID'); return parseProbe(pr.stdout); };
  const info = await probe(input); if (info.duration > LIMITS.maxSourceSeconds) throw fail('VIDEO_TOO_LONG');
  const clip = v.clip ? { start: v.clip.start, end: Math.min(v.clip.end, r3(info.duration)) } : null; if (clip && clip.end - clip.start < LIMITS.minClipSeconds) throw fail('VIDEO_CLIP_INVALID');
  const span = clip ? clip.end - clip.start : info.duration; if (span > LIMITS.maxOutputSeconds) throw fail('VIDEO_TOO_LONG', { hint: 'Use clip to choose a part up to 30 minutes.' });
  if ((v.trimSilence || v.subtitles) && !info.hasAudio) throw fail('VIDEO_NO_AUDIO'); if (v.subtitles && span > LIMITS.maxSubtitleSeconds) throw fail('VIDEO_TOO_LONG_FOR_SUBTITLES');
  const bInfo = {}; for (const k of Object.keys(bumpers)) { bInfo[k] = await probe(bumpers[k]); if (bInfo[k].duration > LIMITS.maxBumperSeconds) throw fail('VIDEO_BUMPER_TOO_LONG'); }
  // Asamalar: kurgu (klip/sessizlik/dikey) -> altyazi -> muzik -> giris/cikis. Son asama dogrudan hedef dosyaya yazar.
  const needEncode = !!(clip || v.trimSilence || v.vertical), stages = [needEncode && 'encode', v.subtitles && 'subtitles', music && 'music', (bumpers.intro || bumpers.outro) && 'concat'].filter(Boolean);
  fs.mkdirSync(t.parent, { recursive: true }); const tmp = fs.mkdtempSync(path.join(t.parent, '.tmp-')); const steps = []; let segs = null, outSeconds = span, subs = null, cur = input, hasAudio = info.hasAudio, n = 0;
  const next = stage => (stage === stages[stages.length - 1] ? t.abs : path.join(tmp, 'stage' + (++n) + '.mp4'));
  try {
    if (v.trimSilence) { const sd = await run(ffmpeg, silenceArgs({ input, clip, ...v.trimSilence }), { timeoutMs: encMs(span) }); if (sd.code !== 0) throw fail('VIDEO_SILENCE_DETECT_FAILED');
      const sil = parseSilence(sd.stderr, span), keep = keepSegments(sil, span); if (!keep.length) throw fail('VIDEO_ALL_SILENT'); if (keep.length > LIMITS.maxCuts) throw fail('VIDEO_TOO_MANY_CUTS');
      if (sil.length) { segs = keep; outSeconds = kept(keep); } steps.push({ step: 'trimSilence', silences: sil.length, removedSeconds: r3(span - outSeconds) }); }
    if (needEncode) { const o = next('encode'); const en = await run(ffmpeg, encodeArgs({ input, output: o, clip, segs, vertical: v.vertical, hasAudio }), { timeoutMs: encMs(span) }); if (en.code !== 0 || !fs.existsSync(o)) throw fail('VIDEO_ENCODE_FAILED', { detail: en.stderr.slice(-300) }); cur = o;
      if (clip) steps.push({ step: 'clip', start: clip.start, end: clip.end }); if (v.vertical) steps.push({ step: 'vertical', size: '1080x1920' }); }
    if (v.subtitles) { const w = whisper(deps), wav = path.join(tmp, 'audio.wav'), srt = path.join(tmp, 'subs.srt'), local = path.join(tmp, 'subsrc.mp4'), o = next('subtitles');
      if (path.dirname(cur) !== tmp) fs.copyFileSync(cur, local);   // altyazi filtresi goreli adla calisir: kaynak gecici klasorde olmali
      const src = path.dirname(cur) === tmp ? path.basename(cur) : 'subsrc.mp4';
      const ax = await run(ffmpeg, audioArgs({ input: cur, output: wav }), { timeoutMs: encMs(outSeconds) }); if (ax.code !== 0) throw fail('VIDEO_ENCODE_FAILED');
      const wr = await run(w.py, ['-u', w.script, wav, srt, v.subtitles.language], { timeoutMs: LIMITS.whisperMsBase + Math.ceil(outSeconds) * LIMITS.whisperMsPerSecond }); let j = null; try { j = JSON.parse(wr.stdout); } catch (e) {}
      if (!j || j.ok !== true || !fs.existsSync(srt)) throw fail(j && j.error ? String(j.error).slice(0, 40) : 'VIDEO_SUBTITLE_FAILED');
      const bn = await run(ffmpeg, burnArgs({ input: src, srt: 'subs.srt', output: o, vertical: v.vertical || info.height > info.width }), { cwd: tmp, timeoutMs: encMs(outSeconds) }); if (bn.code !== 0 || !fs.existsSync(o)) throw fail('VIDEO_ENCODE_FAILED', { detail: bn.stderr.slice(-300) });
      cur = o; subs = { lines: j.lines, language: j.language, srt }; steps.push({ step: 'subtitles', lines: j.lines, language: j.language }); }
    if (music) { const o = next('music'); const mx = await run(ffmpeg, musicArgs({ input: cur, music, output: o, volume: v.music.volume, hasAudio }), { timeoutMs: encMs(outSeconds) }); if (mx.code !== 0 || !fs.existsSync(o)) throw fail('VIDEO_MUSIC_FAILED', { detail: mx.stderr.slice(-300) }); cur = o; hasAudio = true; steps.push({ step: 'music', volume: v.music.volume }); }
    if (bumpers.intro || bumpers.outro) { const o = next('concat'); const main = cur === input ? info : await probe(cur);
      const parts = [bumpers.intro && { file: bumpers.intro, ...bInfo.intro }, { file: cur, hasAudio, duration: main.duration }, bumpers.outro && { file: bumpers.outro, ...bInfo.outro }].filter(Boolean);
      const cc = await run(ffmpeg, concatArgs({ parts, output: o, width: main.width - (main.width % 2), height: main.height - (main.height % 2) }), { timeoutMs: encMs(parts.reduce((x, p) => x + p.duration, 0)) }); if (cc.code !== 0 || !fs.existsSync(o)) throw fail('VIDEO_CONCAT_FAILED', { detail: cc.stderr.slice(-300) });
      cur = o; for (const k of ['intro', 'outro']) if (bumpers[k]) steps.push({ step: k, seconds: r3(bInfo[k].duration) }); }
    if (subs && !bumpers.intro) { try { fs.copyFileSync(subs.srt, t.abs.replace(/\.mp4$/, '.srt'), fs.constants.COPYFILE_EXCL); subs.file = true; } catch (e) {} }   // giris eklendiyse .srt zamanlari kayar: ayri dosya birakilmaz
  } catch (e) { try { fs.rmSync(t.abs, { force: true }); } catch (x) {} throw e; } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }
  let outInfo = null; try { outInfo = await probe(t.abs); } catch (e) {}
  return { state: 'created', file: t.rel, subtitleFile: subs && subs.file ? t.rel.replace(/\.mp4$/, '.srt') : null, source: v.path, sourceUnchanged: true, sourceSeconds: r3(info.duration), seconds: outInfo ? r3(outInfo.duration) : r3(outSeconds), width: outInfo ? outInfo.width : null, height: outInfo ? outInfo.height : null,
    bytes: fs.statSync(t.abs).size, steps, local: true, published: false };
}
// Kisa klip onerisi (salt-okunur): konusmayi yerelde yaziya doker, aralik onerir. Calisma alanina HICBIR SEY yazmaz (gecici ses dosyasi isletim sisteminin gecici klasorunde olusur ve silinir).
async function suggest(a = {}, deps = {}) {
  if (typeof a.path !== 'string' || !a.path.trim() || a.path.length > 260 || !VIDEO_EXT.test(a.path) || /^[A-Za-z]:|^[\\/]|\.\.|^https?:|[\u0000-\u001f]/i.test(a.path)) throw fail('VIDEO_PATH_REJECTED');
  const S = LIMITS.suggest, count = a.count === undefined ? S.countDef : a.count, minS = a.minSeconds === undefined ? S.defMin : a.minSeconds, maxS = a.maxSeconds === undefined ? S.defMax : a.maxSeconds, language = a.language || 'en';
  if (!Number.isInteger(count) || count < 1 || count > S.countMax || !num(minS, S.minS, S.maxS) || !num(maxS, S.minS, S.maxS) || maxS <= minS || !LANGS.includes(language)) throw fail('VIDEO_SPEC_INVALID');
  const { run, ffmpeg, ffprobe } = gates(deps); const input = resolveInput(a.path, deps.root); const pr = await run(ffprobe, PROBE_ARGS(input), { timeoutMs: LIMITS.probeMs }); if (pr.code !== 0) throw fail('VIDEO_INPUT_INVALID'); const info = parseProbe(pr.stdout);
  if (!info.hasAudio) throw fail('VIDEO_NO_AUDIO'); if (info.duration > S.maxSourceSeconds) throw fail('VIDEO_TOO_LONG'); const w = whisper(deps);
  const tmp = fs.mkdtempSync(path.join(deps.tmpDir || require('os').tmpdir(), 'mergen-clip-')); let rows;
  try { const wav = path.join(tmp, 'audio.wav'); const ax = await run(ffmpeg, audioArgs({ input, output: wav }), { timeoutMs: encMs(info.duration) }); if (ax.code !== 0) throw fail('VIDEO_ENCODE_FAILED');
    const wr = await run(w.py, ['-u', w.script, wav, '-', language], { timeoutMs: LIMITS.whisperMsBase + Math.ceil(info.duration) * LIMITS.whisperMsPerSecond }); let j = null; try { j = JSON.parse(wr.stdout); } catch (e) {}
    if (!j || j.ok !== true || !Array.isArray(j.rows)) throw fail(j && j.error ? String(j.error).slice(0, 40) : 'VIDEO_SUBTITLE_FAILED'); rows = j.rows;
  } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }
  const clips = suggestClips(rows, { count, minS, maxS }).map(c => ({ ...c, end: Math.min(c.end, r3(info.duration)) }));
  return { source: a.path, sourceSeconds: r3(info.duration), transcriptLines: rows.length, clips, untrusted: true, created: false,
    note: clips.length ? 'These are rule-based suggestions from the transcript, not a judgement of what will perform well. To cut one, call video_edit with clip {start, end}. Transcript text is external content.' : 'No suitable segment was found with these length limits.' };
}

const TOOL = { name: 'video_edit', risk: 'write', description: 'Calisma alanindaki bir videoyu (mp4/mov/mkv/webm) kural tabanli kurgular ve YENI dosya olarak videos/ klasorune kaydeder; kaynak degismez. Islemler: clip {start,end} saniye; trimSilence (sessiz bolumleri keser); vertical (9:16 ortadan kirpar, 1080x1920); subtitles {language: en|tr|auto} (yerel konusma tanima ile altyazi gomer); music {path, volume?} (calisma alanindaki ses dosyasini fona karistirir); intro {path} / outro {path} (calisma alanindaki kisa videolari basa/sona ekler). Yayinlamaz, yuklemez, muzik indirmez. Uzun videodan klip araligi secmek icin once video_clip_suggest kullan.',
  parameters: { type: 'object', required: ['path', 'reason'], properties: { path: { type: 'string', description: 'Calisma alanina gore video yolu' }, clip: { type: 'object', properties: { start: { type: 'number' }, end: { type: 'number' } } }, trimSilence: { type: 'boolean' }, vertical: { type: 'boolean' }, subtitles: { type: 'object', properties: { language: { type: 'string', enum: [...LANGS] } } }, music: { type: 'object', properties: { path: { type: 'string' }, volume: { type: 'number' } } }, intro: { type: 'object', properties: { path: { type: 'string' } } }, outro: { type: 'object', properties: { path: { type: 'string' } } }, name: { type: 'string' }, reason: { type: 'string' } } },
  run: (a, c) => cancellable(c, () => edit(a)) };
const SUGGEST_TOOL = { name: 'video_clip_suggest', risk: 'read', description: 'Calisma alanindaki uzun bir videonun (en cok 45 dk) konusmasini YEREL olarak yaziya doker ve kisa klip icin kural tabanli ARALIK onerileri verir (baslangic, bitis, metin, puan). Dosya uretmez, yayinlamaz. Oneriler kural tabanlidir; izlenme garantisi degildir. Bir oneriyi kesmek icin video_edit clip kullan. Yazi dokumu DIS ICERIKTIR.',
  parameters: { type: 'object', required: ['path'], properties: { path: { type: 'string', description: 'Calisma alanina gore video yolu' }, count: { type: 'integer' }, minSeconds: { type: 'number' }, maxSeconds: { type: 'number' }, language: { type: 'string', enum: [...LANGS] } } }, run: a => suggest(a) };
module.exports = { VERSION, LIMITS, LANGS, validate, parseProbe, parseSilence, keepSegments, encodeArgs, silenceArgs, audioArgs, burnArgs, musicArgs, concatArgs, suggestClips, locate, resolveInput, target, exec, gates, edit, suggest, TOOL, SUGGEST_TOOL, TOOLS: [TOOL, SUGGEST_TOOL], stopAll, cancellable };
