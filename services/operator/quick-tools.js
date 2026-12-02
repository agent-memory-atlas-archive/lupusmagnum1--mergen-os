// Mergen OS - Yerel Hızlı Araçlar (Zero-Upload Quick Tools)
// FFmpeg, faster-whisper, attach_read ve yerel motorlari kullanarak internete dosya yuklemeden
// saniyeler icinde ses transkripsiyonu, altyazi (SRT), video sikistirma, ses ayirma, GIF yapma ve belge okuma saglar.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const REPO = path.resolve(__dirname, '..', '..');
const WORKSPACE = path.resolve(process.env.MERGEN_WORKSPACE || path.join(REPO, 'workspace'));
const TOOLS_DIR = path.join(WORKSPACE, 'quick-tools');
if (process.env.MERGEN_TEST_MODE !== '1') fs.mkdirSync(TOOLS_DIR, { recursive: true });

function python() {
  let sk = null;
  try { sk = require('../core/paths').SK; } catch (e) {}
  for (const d of [sk, path.join(REPO, '..', 'skills')].filter(Boolean)) {
    const p = path.join(d, 'wake', '.venv', 'Scripts', 'python.exe');
    if (fs.existsSync(p)) return p;
  }
  return 'python';
}

function runCmd(cmd, args, timeout = 120000) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { env: process.env, windowsHide: true, timeout, maxBuffer: 16 << 20 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(String(stderr || stdout || err.message)));
      resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') });
    });
  });
}

function fmtSrtTime(secs) {
  const s = Math.max(0, secs);
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const remSecs = Math.floor(s % 60);
  const ms = Math.floor((s % 1) * 1000);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(remSecs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

function fmtVttTime(secs) {
  return fmtSrtTime(secs).replace(',', '.');
}

function resolveMediaFile(filePath) {
  if (!filePath) return null;
  const str = String(filePath).trim();
  if (fs.existsSync(str)) return path.resolve(str);
  try {
    const att = require('../attachments');
    if (/^[0-9a-f]{12}$/.test(str)) {
      const loc = att.locate(str);
      if (loc && loc.file && fs.existsSync(loc.file)) return loc.file;
    }
    const list = att.list();
    const found = list.find(a => a.id === str || a.name === str || str.includes(a.id) || str.includes(a.name));
    if (found) {
      const loc = att.locate(found.id);
      if (loc && loc.file && fs.existsSync(loc.file)) return loc.file;
    }
  } catch (e) {}
  try {
    const attDir = path.resolve(WORKSPACE, 'attachments');
    if (fs.existsSync(attDir)) {
      const files = fs.readdirSync(attDir);
      const m = files.find(f => f.includes(str) || str.includes(f.slice(0, 12)));
      if (m) return path.join(attDir, m);
    }
  } catch (e) {}
  return path.resolve(str);
}

/**
 * Ses veya Video dosyasini Faster-Whisper ile yerel olarak transkribe eder ve TXT + SRT + VTT altyazilari uretir.
 */
async function transcribeMedia(filePath, opts = {}) {
  require('../core/safety').assertAllowed('quick_tools.transcribe');
  const absPath = resolveMediaFile(filePath);
  if (!absPath || !fs.existsSync(absPath)) throw new Error('Dosya bulunamadi: ' + filePath);

  const baseName = path.basename(absPath, path.extname(absPath));
  const ts = Date.now();
  const outBase = path.join(TOOLS_DIR, `${baseName}_${ts}`);
  const tempWav = path.join(TOOLS_DIR, `temp_${ts}.wav`);

  try {
    // 1. FFmpeg ile 16kHz mono WAV formatina cevir
    await runCmd('ffmpeg', ['-y', '-i', absPath, '-vn', '-ar', '16000', '-ac', '1', '-f', 'wav', tempWav], 180000);

    // 2. Python Faster-Whisper cagir
    const pyScript = path.join(REPO, 'studio', 'voice_tr.py');
    const py = python();
    const lang = opts.language || 'tr';
    const { stdout } = await runCmd(py, [pyScript, 'transcribe', tempWav, lang], 300000);

    let res = null;
    try {
      res = JSON.parse(stdout.trim().split('\n').pop());
    } catch (e) {
      throw new Error('Transkripsiyon yaniti ayrilamadi: ' + stdout);
    }
    if (!res || !res.ok) throw new Error(res && res.error ? res.error : 'Transkripsiyon basarisiz oldu');

    // 3. Dosyalari diske yaz
    const txtPath = `${outBase}.txt`;
    const srtPath = `${outBase}.srt`;
    const vttPath = `${outBase}.vtt`;

    fs.writeFileSync(txtPath, res.text || '', 'utf-8');

    // SRT ve VTT uret
    const srtBlocks = (res.segments || []).map((seg, idx) => {
      return `${idx + 1}\n${fmtSrtTime(seg.start)} --> ${fmtSrtTime(seg.end)}\n${seg.text}\n`;
    }).join('\n');
    fs.writeFileSync(srtPath, srtBlocks, 'utf-8');

    const vttBlocks = 'WEBVTT\n\n' + (res.segments || []).map((seg, idx) => {
      return `${idx + 1}\n${fmtVttTime(seg.start)} --> ${fmtVttTime(seg.end)}\n${seg.text}\n`;
    }).join('\n');
    fs.writeFileSync(vttPath, vttBlocks, 'utf-8');

    return {
      ok: true,
      text: res.text,
      language: res.language,
      duration: res.audioSeconds,
      computeSeconds: res.seconds,
      files: {
        txt: txtPath,
        srt: srtPath,
        vtt: vttPath
      },
      segmentsCount: (res.segments || []).length
    };
  } finally {
    if (fs.existsSync(tempWav)) {
      try { fs.unlinkSync(tempWav); } catch (_) {}
    }
  }
}

/**
 * Medya donusturme: ses ayirma, video sikistirma, GIF yapma, 9:16 dikey kirpma.
 */
async function convertMedia(filePath, action, opts = {}) {
  require('../core/safety').assertAllowed('quick_tools.convert');
  const absPath = resolveMediaFile(filePath);
  if (!absPath || !fs.existsSync(absPath)) throw new Error('Dosya bulunamadi: ' + filePath);

  const baseName = path.basename(absPath, path.extname(absPath));
  const ts = Date.now();
  const origSize = fs.statSync(absPath).size;

  if (action === 'extract_audio') {
    const ext = opts.format === 'wav' ? 'wav' : 'mp3';
    const outPath = path.join(TOOLS_DIR, `${baseName}_audio_${ts}.${ext}`);
    const args = ext === 'wav'
      ? ['-y', '-i', absPath, '-vn', '-acodec', 'pcm_s16le', outPath]
      : ['-y', '-i', absPath, '-vn', '-q:a', '2', outPath];

    await runCmd('ffmpeg', args, 180000);
    const newSize = fs.statSync(outPath).size;
    return { ok: true, action, outPath, origSize, newSize, format: ext };
  }

  if (action === 'compress_video') {
    const outPath = path.join(TOOLS_DIR, `${baseName}_compressed_${ts}.mp4`);
    const crf = String(opts.crf || 26);
    await runCmd('ffmpeg', [
      '-y', '-i', absPath,
      '-vcodec', 'libx264', '-crf', crf, '-preset', 'fast',
      '-acodec', 'aac', '-b:a', '128k',
      '-movflags', '+faststart',
      outPath
    ], 300000);

    const newSize = fs.statSync(outPath).size;
    const savedPercent = Math.max(0, Math.round((1 - (newSize / origSize)) * 100));
    return { ok: true, action, outPath, origSize, newSize, savedPercent };
  }

  if (action === 'make_gif') {
    const outPath = path.join(TOOLS_DIR, `${baseName}_${ts}.gif`);
    const start = opts.start || 0;
    const duration = opts.duration || 5;
    const width = opts.width || 480;

    // Yuksek kaliteli iki asamali paletli GIF
    const filter = `fps=15,scale=${width}:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse`;
    await runCmd('ffmpeg', [
      '-y', '-ss', String(start), '-t', String(duration),
      '-i', absPath,
      '-vf', filter,
      outPath
    ], 180000);

    const newSize = fs.statSync(outPath).size;
    return { ok: true, action, outPath, origSize, newSize, duration };
  }

  if (action === 'crop_9_16') {
    const outPath = path.join(TOOLS_DIR, `${baseName}_shorts_${ts}.mp4`);
    // 16:9 yataydan 9:16 merkez dikey kirpma
    await runCmd('ffmpeg', [
      '-y', '-i', absPath,
      '-vf', 'crop=ih*(9/16):ih',
      '-c:a', 'copy',
      outPath
    ], 300000);

    const newSize = fs.statSync(outPath).size;
    return { ok: true, action, outPath, origSize, newSize };
  }

  throw new Error('Bilinmeyen donusturme eylemi: ' + action);
}

/**
 * Belge ve PDF'ten tam metin ve tablo okur.
 */
async function extractDocumentText(filePath) {
  require('../core/safety').assertAllowed('quick_tools.ocr');
  const absPath = resolveMediaFile(filePath);
  if (!absPath || !fs.existsSync(absPath)) throw new Error('Dosya bulunamadi: ' + filePath);

  const py = python();
  const pyScript = path.join(REPO, 'studio', 'attach_read.py');
  const { stdout } = await runCmd(py, [pyScript, absPath, 'full'], 60000);

  let res = null;
  try {
    res = JSON.parse(stdout.trim().split('\n').pop());
  } catch (e) {
    throw new Error('Belge okuyucu yaniti ayrilamadi: ' + stdout);
  }
  if (!res || !res.ok) throw new Error(res && res.error ? res.error : 'Belge okuma basarisiz oldu');

  return {
    ok: true,
    chars: res.chars || (res.text || '').length,
    text: res.text,
    truncated: res.truncated || false
  };
}

module.exports = {
  transcribeMedia,
  convertMedia,
  extractDocumentText,
  TOOLS_DIR
};
