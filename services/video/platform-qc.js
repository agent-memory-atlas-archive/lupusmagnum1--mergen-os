// Mergen OS - Platform denetimi (platform-qc/1, V5): render bittikten sonra kisa videonun TikTok / Reels / Shorts'a uygunlugunu olcer.
// LLM'siz, yalniz yerel ffprobe/ffmpeg (shell yok) ve render'in biraktigi dosyalar (layout.json, storyboard). Hicbir seyi degistirmez,
// yuklemez; sonuc videonun yanina platform_qc.json olarak yazilir ve metadata.json'a eklenir. Olcemedigi madde "unknown" kalir (uydurmaz).
// Olculenler: boyut/oran/sure, ses seviyesi (EBU R128: hedef -14 LUFS, en fazla -1 dBTP), sesin ilk 0.5 sn icinde baslamasi,
// acilis kancasi (ilk sahne kisa ve yazili mi), yazi kutularinin platform arayuz bolgeleriyle cakismasi (ust cubuk, sag dugme sutunu, alt aciklama).
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const VERSION = 'platform-qc/1';
// 1080x1920 tuvalde platform arayuzunun kapladigi bolgeler [x0, y0, x1, y1] (yaklasik; platformlar degistikce guncellenir)
const ZONES = Object.freeze({
  tiktok: [['top bar', [0, 0, 1080, 210]], ['right buttons', [950, 640, 1080, 1560]], ['caption and bottom bar', [0, 1580, 1080, 1920]]],
  reels: [['top bar', [0, 0, 1080, 220]], ['right buttons', [960, 800, 1080, 1620]], ['caption and bottom bar', [0, 1600, 1080, 1920]]],
  shorts: [['top bar', [0, 0, 1080, 140]], ['right buttons', [960, 820, 1080, 1640]], ['caption and bottom bar', [0, 1640, 1080, 1920]]],
});
const TARGET = Object.freeze({ lufs: -14, lufsTol: 2, truePeak: -1, startMax: 0.5, maxSeconds: 60, hookWords: 8 });
const LABEL = { subs: 'subtitles', header: 'channel name' };

// ---- saf yardimcilar
const overlap = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
function zoneHits(layout) {
  const boxes = layout && layout.boxes && typeof layout.boxes === 'object' ? layout.boxes : null; if (!boxes) return null;
  const [cw, ch] = Array.isArray(layout.canvas) ? layout.canvas : [1080, 1920]; const sx = 1080 / (cw || 1080), sy = 1920 / (ch || 1920);
  const out = [];
  for (const [key, b] of Object.entries(boxes)) {
    if (!Array.isArray(b) || b.length !== 4) continue; const box = [b[0] * sx, b[1] * sy, b[2] * sx, b[3] * sy];
    for (const [platform, zones] of Object.entries(ZONES)) for (const [zone, z] of zones) { const a = overlap(box, z); if (a > 0) out.push({ element: LABEL[key] || key, platform, zone, px: Math.round(a) }); }
  }
  return out;
}
function parseEbur(stderr) {
  const s = String(stderr || ''), i = s.lastIndexOf('Summary:'); const t = i >= 0 ? s.slice(i) : s;
  const I = t.match(/I:\s*(-?[\d.]+)\s*LUFS/), P = t.match(/Peak:\s*(-?[\d.]+|-inf)\s*dBFS/);
  return { lufs: I ? Number(I[1]) : null, truePeak: P && P[1] !== '-inf' ? Number(P[1]) : null };
}
// Ilk sessizlik 0'dan basliyorsa konusmanin baslama ani = o sessizligin bitisi; yoksa 0.
function parseStart(stderr) {
  const s = String(stderr || ''); const st = s.match(/silence_start:\s*(-?[\d.]+)/), en = s.match(/silence_end:\s*([\d.]+)/);
  if (!st || Number(st[1]) > 0.05) return 0; return en ? Number(en[1]) : null;
}
function hookCheck(sb) {
  const s0 = sb && Array.isArray(sb.scenes) ? sb.scenes[0] : null; if (!s0) return { status: 'unknown' };
  const v = s0.visual || {}; const text = String(v.text || s0.text || '').trim(); const words = text ? text.split(/\s+/).length : 0;
  const ok = !!text && words <= TARGET.hookWords; return { status: ok ? 'ok' : 'warn', words, hasText: !!text, type: v.type || s0.type || null };
}

// Sonucu tek listeye cevirir: her madde { id, status: ok|warn|fail|unknown, text }
function verdict(m) {
  const items = [], add = (id, status, text) => items.push({ id, status, text });
  const p = m.probe || {};
  if (!p.width) add('format', 'unknown', 'Video bilgisi okunamadı.');
  else { const vert = Math.abs(p.width / p.height - 9 / 16) < 0.02; add('format', vert && p.height >= 1280 ? 'ok' : 'fail', `${p.width}x${p.height}${vert ? ' (9:16)' : ' — dikey 9:16 değil'}`);
    add('duration', p.duration <= TARGET.maxSeconds ? 'ok' : 'warn', `${Math.round(p.duration)} sn${p.duration > TARGET.maxSeconds ? ' — 60 saniyeyi aşıyor (Shorts 3 dakikaya kadar kabul eder ama kısa olan daha iyi tutar)' : ''}`);
    if (!p.hasAudio) add('audio', 'fail', 'Videoda ses yok.'); }
  if (m.loud && m.loud.lufs != null) { const d = m.loud.lufs - TARGET.lufs; add('loudness', Math.abs(d) <= TARGET.lufsTol ? 'ok' : 'warn', `${m.loud.lufs} LUFS (hedef ${TARGET.lufs})`);
    if (m.loud.truePeak != null) add('peak', m.loud.truePeak <= TARGET.truePeak ? 'ok' : 'warn', `tepe ${m.loud.truePeak} dBFS (en fazla ${TARGET.truePeak})`); }
  else add('loudness', 'unknown', 'Ses seviyesi ölçülemedi.');
  if (m.start == null) add('voice_start', 'unknown', 'Sesin başlama anı ölçülemedi.');
  else add('voice_start', m.start <= TARGET.startMax ? 'ok' : 'warn', `ses ${m.start.toFixed(2)} sn'de başlıyor${m.start > TARGET.startMax ? ' — ilk yarım saniyede başlamalı' : ''}`);
  const h = m.hook || { status: 'unknown' };
  add('hook', h.status, h.status === 'unknown' ? 'İlk sahne okunamadı.' : h.hasText ? `açılış yazısı ${h.words} kelime${h.status === 'warn' ? ' — en fazla 8 kelime olmalı' : ''}` : 'İlk sahnede ekranda yazı yok; izleyici sessiz izlerken kancayı görmez.');
  if (m.hits == null) add('safe_zone', 'unknown', 'Yerleşim kaydı yok (layout.json); güvenli alan ölçülemedi.');
  else if (!m.hits.length) add('safe_zone', 'ok', 'Yazılar TikTok, Reels ve Shorts arayüzünün altında kalmıyor.');
  else { const g = {}; for (const x of m.hits) (g[x.element + ' / ' + x.zone] = g[x.element + ' / ' + x.zone] || new Set()).add(x.platform);
    add('safe_zone', 'warn', Object.entries(g).map(([k, s]) => `${k}: ${[...s].join(', ')}`).join('; ')); }
  const worst = items.some(i => i.status === 'fail') ? 'fail' : items.some(i => i.status === 'warn') ? 'warn' : 'ok';
  return { version: VERSION, status: worst, items };
}

// ---- olcum (yerel ffmpeg; deps.run ile testte sahte)
function runBin(bin, args, { timeoutMs = 120000 } = {}) {
  return new Promise(resolve => { let out = '', err = ''; let ch; try { ch = spawn(bin, args, { windowsHide: true, shell: false }); } catch (e) { return resolve({ code: -1, stdout: '', stderr: '' }); }
    const t = setTimeout(() => { try { ch.kill(); } catch (e) {} }, timeoutMs); if (t.unref) t.unref();
    ch.stdout.on('data', d => { out += d; }); ch.stderr.on('data', d => { if (err.length < 400000) err += d; });
    ch.on('error', () => { clearTimeout(t); resolve({ code: -1, stdout: out, stderr: err }); }); ch.on('close', code => { clearTimeout(t); resolve({ code, stdout: out, stderr: err }); }); });
}
function parseProbe(json) {
  try { const j = JSON.parse(json); const v = (j.streams || []).find(s => s.codec_type === 'video') || {}; return { width: Number(v.width) || 0, height: Number(v.height) || 0, duration: Number((j.format || {}).duration) || 0, hasAudio: (j.streams || []).some(s => s.codec_type === 'audio') }; }
  catch (e) { return {}; }
}
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };

async function analyze(video, { storyboard = null, layout } = {}, deps = {}) {
  const run = deps.run || runBin;
  if (typeof video !== 'string' || !path.isAbsolute(video) || !fs.existsSync(video)) return { version: VERSION, status: 'unknown', items: [{ id: 'file', status: 'unknown', text: 'Video dosyası bulunamadı.' }] };
  const pr = await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', video], { timeoutMs: 30000 });
  const probe = pr.code === 0 ? parseProbe(pr.stdout) : {};
  let loud = null, start = null;
  if (probe.hasAudio) {
    const eb = await run('ffmpeg', ['-hide_banner', '-nostdin', '-i', video, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-'], { timeoutMs: 180000 }); loud = parseEbur(eb.stderr);
    const sd = await run('ffmpeg', ['-hide_banner', '-nostdin', '-t', '3', '-i', video, '-vn', '-af', 'silencedetect=noise=-38dB:d=0.12', '-f', 'null', '-'], { timeoutMs: 30000 }); start = sd.code === 0 ? parseStart(sd.stderr) : null;
  }
  const lay = layout !== undefined ? layout : readJson(path.join(path.dirname(video), 'layout.json'));
  return { ...verdict({ probe, loud, start, hook: hookCheck(storyboard), hits: lay ? zoneHits(lay) : null }), measuredAt: new Date().toISOString() };
}

// Render sonrasi: olc, videonun yanina yaz, varsa metadata.json'a ekle. Hata firlatmaz.
async function afterRender(video, { storyboard = null } = {}, deps = {}) {
  try {
    const q = await analyze(video, { storyboard }, deps); if (!video || !path.isAbsolute(video)) return q; const dir = path.dirname(video);
    try { fs.writeFileSync(path.join(dir, 'platform_qc.json'), JSON.stringify(q, null, 2)); } catch (e) {}
    const mf = path.join(dir, 'metadata.json'); const meta = readJson(mf); if (meta) { meta.platform_qc = q; try { fs.writeFileSync(mf, JSON.stringify(meta, null, 2)); } catch (e) {} }
    return q;
  } catch (e) { return { version: VERSION, status: 'unknown', items: [], error: String(e.message || e).slice(0, 200) }; }
}

module.exports = { VERSION, ZONES, TARGET, zoneHits, parseEbur, parseStart, hookCheck, verdict, parseProbe, analyze, afterRender };
