// Mergen OS - Uzun videodan kisa video (shorts-from-long/1, V1). Studio'nun uzun video ciktisindan (video.mp4 + captions.srt)
// en guclu 1-5 kesiti secer ve her birini dikey kisa videoya donusturur. Kaynak DEGISMEZ; ciktilar videonun yanindaki shorts/ klasorune.
// - Kesit secimi kural tabanli (video-edit.suggestClips: acilis kancasi, konusma yogunlugu, temiz cumle sonu); LLM yok, Whisper yok
//   (Studio'nun altyazi dosyasi zaten var).
// - 16:9 -> 9:16: ortadan kirpmak yerine bulanik arka plan + ortada tam goruntu (slayt/diyagram kesilmez).
// - Altyazi: kelime kelime vurgulu (ASS karaoke, libass), Montserrat, platform guvenli alani icinde (sag dugme sutunu ve alt aciklama disi).
// - Ses: EBU R128 (-14 LUFS, -1.5 dBTP). Kodlayici: ekran karti (NVENC) varsa o, yoksa libx264.
// - Her kisa video icin metadata.json (metadata-packager) ve platform_qc.json (platform-qc). YAYIN/YUKLEME YOK.
// - Arac yazma risklidir: onay kuyrugundan calisir. Test modunda ve kill switch acikken calismaz.
'use strict';
const fs = require('fs');
const path = require('path');
const VE = require('../video-edit');

const VERSION = 'shorts-from-long/1';
const REPO = path.resolve(__dirname, '..', '..');
const FONT = path.join(REPO, 'studio', 'fonts', 'Montserrat.ttf');
const LIMITS = Object.freeze({ countMax: 5, countDef: 3, minS: 20, maxS: 55, wordsPerLine: 3, encMsBase: 120000, encMsPerSec: 6000 });
const fail = (code, extra = {}) => Object.assign(new Error(code), { code, ...extra });
const r3 = n => Math.round(n * 1000) / 1000;

// ---- saf yardimcilar
function parseSrt(text) {
  const t = s => { const m = String(s).trim().match(/^(\d+):(\d+):(\d+)[,.](\d+)$/); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000 : null; };
  const rows = [];
  for (const block of String(text || '').replace(/\r/g, '').split(/\n\s*\n/)) {
    const lines = block.split('\n').map(l => l.trim()).filter(Boolean); const i = lines.findIndex(l => l.includes('-->')); if (i < 0) continue;
    const [a, b] = lines[i].split('-->').map(t); const txt = lines.slice(i + 1).join(' ').replace(/<[^>]+>/g, '').trim();
    if (a !== null && b !== null && b > a && txt) rows.push([a, b, txt]);
  }
  return rows;
}
const assTime = s => { const cs = Math.max(0, Math.round(s * 100)); const h = Math.floor(cs / 360000), m = Math.floor(cs / 6000) % 60, sec = Math.floor(cs / 100) % 60; return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`; };
const assEsc = s => String(s).replace(/[{}\\]/g, '').replace(/\s+/g, ' ').trim();
// Kesit icindeki altyazi satirlari -> en fazla 3 kelimelik parcalar (WrapStyle 0: libass kenar bosluklari icinde kaydirir); her kelimeye esit sure (\k). Vurgu: soylenen kelime neon yesil.
function buildAss(rows, start, end) {
  const head = ['[Script Info]', 'ScriptType: v4.00+', 'PlayResX: 1080', 'PlayResY: 1920', 'WrapStyle: 0', '',
    '[V4+ Styles]', 'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    // Primary = soylenmis (neon yesil), Secondary = henuz soylenmemis (beyaz). Kenar bosluklari platform guvenli alanina gore (sol 120, sag 160, alttan 480).
    'Style: Short,Montserrat,70,&H0014FF39,&H00FFFFFF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,7,2,2,120,160,480,1', '',
    '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'];
  const ev = [];
  for (const [a, b, txt] of rows) {
    if (b <= start || a >= end) continue; const s0 = Math.max(a, start), s1 = Math.min(b, end); const words = assEsc(txt).toUpperCase().split(' ').filter(Boolean); if (!words.length) continue;
    const per = (s1 - s0) / words.length;
    for (let i = 0; i < words.length; i += LIMITS.wordsPerLine) {
      const part = words.slice(i, i + LIMITS.wordsPerLine), t0 = s0 + i * per, t1 = t0 + part.length * per;
      ev.push(`Dialogue: 0,${assTime(t0 - start)},${assTime(t1 - start)},Short,,0,0,0,,${part.map(w => `{\\k${Math.max(1, Math.round(per * 100))}}${w}`).join(' ')}`);
    }
  }
  return head.concat(ev).join('\n') + '\n';
}
// Bulanik arka plan + ortada tam goruntu (ust kisma yakin) + altyazi
const FILTER = '[0:v]split=2[a][b];[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=24:2,eq=brightness=-0.12[bg];[b]scale=1080:-2[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2-160,ass=clip.ass:fontsdir=fonts,format=yuv420p[v]';
function encodeArgs({ input, start, end, output, encoder }) {
  return ['-hide_banner', '-nostdin', '-y', '-ss', String(start), '-to', String(end), '-i', input, '-filter_complex', FILTER, '-map', '[v]', '-map', '0:a?',
    '-af', 'loudnorm=I=-14:TP=-1.5:LRA=7', ...encoder, '-r', '30', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-map_metadata', '-1', output];
}
const CPU = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20'], GPU = ['-c:v', 'h264_nvenc', '-preset', 'p5', '-cq', '21'];
let encCache = null;
async function encoder(run, ffmpeg) {
  if (encCache) return encCache;
  try { const t = await run(ffmpeg, ['-hide_banner', '-nostdin', '-f', 'lavfi', '-i', 'nullsrc=s=256x256:d=0.04', ...GPU, '-f', 'null', '-'], { timeoutMs: 30000 }); encCache = t.code === 0 ? GPU : CPU; } catch (e) { encCache = CPU; }
  return encCache;
}

// ---- kaynak: Studio uzun video icerigi
function source(contentId, deps = {}) {
  const id = Number(contentId); if (!Number.isInteger(id) || id < 1) throw fail('SHORTS_ID_INVALID');
  const db = deps.db || require('../core/db').db; const row = db.prepare('SELECT id, title, topic, channel, video_url FROM content WHERE id=?').get(id);
  if (!row || !row.video_url || !path.isAbsolute(row.video_url) || !fs.existsSync(row.video_url)) throw fail('SHORTS_VIDEO_NOT_FOUND');
  const srt = path.join(path.dirname(row.video_url), 'captions.srt'); if (!fs.existsSync(srt)) throw fail('SHORTS_NOT_LONGFORM', { hint: 'Only Studio long videos (with captions.srt) can be cut.' });
  return { row, srt, rows: parseSrt(fs.readFileSync(srt, 'utf8')) };
}
function plan(contentId, { count = LIMITS.countDef } = {}, deps = {}) {
  const n = Math.max(1, Math.min(LIMITS.countMax, Math.floor(Number(count)) || LIMITS.countDef)); const s = source(contentId, deps);
  const clips = VE.suggestClips(s.rows, { count: n, minS: LIMITS.minS, maxS: LIMITS.maxS });
  return { contentId: s.row.id, title: s.row.title, clips };
}

// ---- kesme (onayli)
async function cut(a = {}, deps = {}) {
  const { run, ffmpeg } = (deps.gates || VE.gates)(deps);
  const p = plan(a.id, { count: a.count }, deps); if (!p.clips.length) throw fail('SHORTS_NO_SEGMENT');
  const s = source(a.id, deps); const outRoot = path.join(path.dirname(s.row.video_url), 'shorts'); fs.mkdirSync(outRoot, { recursive: true });
  const enc = await encoder(run, ffmpeg); const made = [];
  for (let i = 0; i < p.clips.length; i++) {
    const c = p.clips[i], dir = path.join(outRoot, String(i + 1)), tmp = fs.mkdtempSync(path.join(outRoot, '.tmp-'));
    try {
      fs.mkdirSync(path.join(tmp, 'fonts')); if (fs.existsSync(FONT)) fs.copyFileSync(FONT, path.join(tmp, 'fonts', 'Montserrat.ttf'));
      fs.writeFileSync(path.join(tmp, 'clip.ass'), buildAss(s.rows, c.start, c.end), 'utf8');
      const out = path.join(tmp, 'video.mp4'); const r = await run(ffmpeg, encodeArgs({ input: s.row.video_url, start: c.start, end: c.end, output: 'video.mp4', encoder: enc }), { cwd: tmp, timeoutMs: LIMITS.encMsBase + Math.ceil(c.seconds) * LIMITS.encMsPerSec });
      if (r.code !== 0 || !fs.existsSync(out)) throw fail('SHORTS_ENCODE_FAILED', { detail: String(r.stderr || '').slice(-300) });
      fs.mkdirSync(dir, { recursive: true }); const video = path.join(dir, 'video.mp4'); fs.copyFileSync(out, video);
      fs.writeFileSync(path.join(dir, 'layout.json'), JSON.stringify({ canvas: [1080, 1920], boxes: { subs: [120, 1250, 920, 1450] } }));
      fs.writeFileSync(path.join(dir, 'clip.json'), JSON.stringify({ source: s.row.id, start: c.start, end: c.end, text: c.text, score: c.score }, null, 2));
      const hook = String(c.text || '').split(/(?<=[.!?…])\s+/)[0].slice(0, 90);
      try { require('./metadata-packager').emitForContent(s.row.id, { outDir: dir, topic: s.row.topic || s.row.title, storyboard: { title: hook, title_alt: s.row.title } }); } catch (e) {}
      const qc = await require('./platform-qc').afterRender(video, { storyboard: { scenes: [{ visual: { type: 'hook', text: hook.split(/\s+/).slice(0, 8).join(' ') } }] } }, deps.qcDeps || {});
      made.push({ n: i + 1, file: video, start: c.start, end: c.end, seconds: r3(c.end - c.start), hook, qc: qc && qc.status });
    } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {} }
  }
  try { require('../core/db').audit('mergen', 'shorts_from_long', `#${s.row.id} shorts=${made.length}`); } catch (e) {}
  return { state: 'created', source: s.row.id, title: s.row.title, folder: outRoot, shorts: made, published: false, note: 'Shorts are local files with metadata.json and platform_qc.json next to each. Nothing was uploaded.' };
}

const TOOL = { name: 'video_shorts', risk: 'write', description: 'Studio uzun videosundan (icerik no) en guclu 1-5 kesiti secip dikey kisa video (9:16, bulanik arka plan, kelime vurgulu altyazi, -14 LUFS) olarak ayni klasordeki shorts/ altina YENI dosya yazar; kaynak degismez, yayin/yukleme yok. Her kisa videonun yaninda metadata.json ve platform_qc.json olur. Kullanici "uzun videodan kisa videolar cikar/kes" dediginde kullan.',
  parameters: { type: 'object', required: ['id', 'reason'], properties: { id: { type: 'integer', description: 'Uzun videonun icerik numarasi' }, count: { type: 'integer', description: '1-5, varsayilan 3' }, reason: { type: 'string' } } },
  run: (a, c) => VE.cancellable(c, () => cut(a)) };
const PLAN_TOOL = { name: 'video_shorts_plan', risk: 'read', description: 'Studio uzun videosundan (icerik no) kisa video olabilecek kesitleri ONERIR (baslangic, bitis, metin, puan); dosya uretmez. Kesmek icin video_shorts.',
  parameters: { type: 'object', required: ['id'], properties: { id: { type: 'integer' }, count: { type: 'integer' } } }, run: a => plan(a.id, { count: a.count }) };

module.exports = { VERSION, LIMITS, parseSrt, buildAss, encodeArgs, FILTER, plan, cut, source, TOOL, PLAN_TOOL, TOOLS: [TOOL], _resetEncoder() { encCache = null; } };
