// Mergen OS - Yerel Hızlı Araçlar (services/operator/quick-tools.js) birim testleri.
// Sahte execFile ile mutlu yol, bozuk girdi ve MERGEN_TEST_MODE=1 yan etki kapısı doğrulaması.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const cp = require('child_process');
const fs = require('fs');
const path = require('path');

const origExecFile = cp.execFile;
const origExecFileSync = cp.execFileSync;
let execBehavior = null;

cp.execFile = function (cmd, args, opts, cb) {
  if (typeof opts === 'function') {
    cb = opts;
    opts = {};
  }
  if (execBehavior) {
    return execBehavior(cmd, args, opts, cb);
  }
  return origExecFile.apply(this, arguments);
};

const QT = require('../services/operator/quick-tools');

test('mutlu yol: transcribeMedia sahte ffmpeg ve python ile TXT, SRT ve VTT üretir', async () => {
  const sampleMedia = path.join(QT.TOOLS_DIR, 'sample.mp4');
  fs.mkdirSync(QT.TOOLS_DIR, { recursive: true });
  fs.writeFileSync(sampleMedia, 'fake-media-bytes');

  execBehavior = (cmd, args, opts, cb) => {
    if (cmd === 'ffmpeg') {
      const outWav = args[args.length - 1];
      fs.writeFileSync(outWav, 'fake-wav');
      return cb(null, '', '');
    }
    // Python transcribe çağrısı
    const resp = {
      ok: true,
      text: 'Merhaba dünya test kaydı.',
      language: 'tr',
      audioSeconds: 4.5,
      seconds: 0.8,
      segments: [{ start: 0, end: 2.5, text: 'Merhaba dünya' }, { start: 2.5, end: 4.5, text: 'test kaydı.' }]
    };
    return cb(null, JSON.stringify(resp) + '\n', '');
  };

  try {
    const res = await QT.transcribeMedia(sampleMedia, { language: 'tr' });
    assert.equal(res.ok, true);
    assert.equal(res.text, 'Merhaba dünya test kaydı.');
    assert.equal(res.segmentsCount, 2);
    assert.ok(fs.existsSync(res.files.txt));
    assert.ok(fs.existsSync(res.files.srt));
    assert.ok(fs.existsSync(res.files.vtt));
    assert.match(fs.readFileSync(res.files.srt, 'utf8'), /00:00:00,000 --> 00:00:02,500/);
    assert.match(fs.readFileSync(res.files.vtt, 'utf8'), /^WEBVTT/);
  } finally {
    execBehavior = null;
  }
});

test('mutlu yol: convertMedia (extract_audio, compress_video, make_gif, crop_9_16) ve extractDocumentText çalışır', async () => {
  const sampleMedia = path.join(QT.TOOLS_DIR, 'video.mp4');
  fs.writeFileSync(sampleMedia, 'x'.repeat(1000));

  execBehavior = (cmd, args, opts, cb) => {
    if (cmd === 'ffmpeg') {
      const outFile = args[args.length - 1];
      fs.writeFileSync(outFile, 'x'.repeat(400));
      return cb(null, '', '');
    }
    // attach_read.py
    return cb(null, JSON.stringify({ ok: true, text: 'Belge içeriği satır 1', chars: 21, truncated: false }), '');
  };

  try {
    const rAudio = await QT.convertMedia(sampleMedia, 'extract_audio', { format: 'mp3' });
    assert.equal(rAudio.ok, true);
    assert.equal(rAudio.format, 'mp3');
    assert.equal(rAudio.newSize, 400);

    const rComp = await QT.convertMedia(sampleMedia, 'compress_video', { crf: 28 });
    assert.equal(rComp.ok, true);
    assert.equal(rComp.savedPercent, 60);

    const rGif = await QT.convertMedia(sampleMedia, 'make_gif', { duration: 3 });
    assert.equal(rGif.ok, true);
    assert.equal(rGif.duration, 3);

    const rCrop = await QT.convertMedia(sampleMedia, 'crop_9_16');
    assert.equal(rCrop.ok, true);

    const rDoc = await QT.extractDocumentText(sampleMedia);
    assert.equal(rDoc.ok, true);
    assert.equal(rDoc.text, 'Belge içeriği satır 1');
  } finally {
    execBehavior = null;
  }
});

test('bozuk girdi: olmayan dosya, bilinmeyen eylem ve bozuk JSON yanıtı hata fırlatır', async () => {
  await assert.rejects(() => QT.transcribeMedia('olmayan_dosya_12345.mp4'), /Dosya bulunamadi/);
  await assert.rejects(() => QT.convertMedia('', 'extract_audio'), /Dosya bulunamadi/);
  await assert.rejects(() => QT.extractDocumentText(null), /Dosya bulunamadi/);

  const sampleMedia = path.join(QT.TOOLS_DIR, 'video.mp4');
  await assert.rejects(() => QT.convertMedia(sampleMedia, 'bilinmeyen_eylem'), /Bilinmeyen donusturme eylemi/);

  execBehavior = (cmd, args, opts, cb) => cb(null, 'bozuk-json-degil', '');
  try {
    await assert.rejects(() => QT.extractDocumentText(sampleMedia), /Belge okuyucu yaniti ayrilamadi/);
  } finally {
    execBehavior = null;
  }
});

test('MERGEN_TEST_MODE=1: yan etki kapısı transcribeMedia, convertMedia ve extractDocumentText çağrılarını engeller', () => {
  const sampleMedia = path.join(QT.TOOLS_DIR, 'video.mp4');
  const sub = origExecFileSync(process.execPath, [
    '-e',
    `
    process.env.MERGEN_TEST_MODE = '1';
    const QT = require('./services/operator/quick-tools');
    (async () => {
      const results = [];
      for (const fn of [
        () => QT.transcribeMedia(${JSON.stringify(sampleMedia)}),
        () => QT.convertMedia(${JSON.stringify(sampleMedia)}, 'extract_audio'),
        () => QT.extractDocumentText(${JSON.stringify(sampleMedia)})
      ]) {
        try {
          await fn();
          results.push('allowed');
        } catch (e) {
          results.push(e.message);
        }
      }
      console.log(JSON.stringify(results));
    })();
    `
  ], {
    cwd: path.resolve(__dirname, '..'),
    env: { ...process.env, MERGEN_TEST_MODE: '1' },
    encoding: 'utf8'
  });
  const res = JSON.parse(sub.trim().split('\n').pop());
  assert.equal(res.length, 3);
  for (const msg of res) {
    assert.match(msg, /\[TEST-MODE\]/);
  }
});
