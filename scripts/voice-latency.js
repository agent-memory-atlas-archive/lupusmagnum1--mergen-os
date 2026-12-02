#!/usr/bin/env node
// Mergen OS - Sesli yanit (TTS) ve konusma tanima (STT) gecikme olcum betigi.
// TTS (Supertonic / VoiceTr speak): Kisa ("Merhaba"), orta (36 karakter), uzun (103 karakter) icin soguk ve sicak sureleri.
// STT (Whisper / VoiceTr transcribe): 2s ve 5s sentetik ses girdisiyle soguk ve sicak tanima sureleri.
// 3 tekrarli medyan sureleri olcer ve konsol tablosu + opsiyonel JSON olarak raporlar.
'use strict';
const path = require('path');
const VoiceTr = require('../services/voice-tr');

const TEXT_SHORT = 'Merhaba'; // 7 karakter
const TEXT_MEDIUM = 'Mergen OS yerel ses motoru hazırdır.'; // 36 karakter
const TEXT_LONG = 'Mergen OS kişisel yapay zeka işletim sistemi, yerel modellerle hızlı ve güvenli sesli yanıtları üretir.'; // 103 karakter

function makeWav(durationSec) {
  const sampleRate = 16000;
  const numSamples = Math.floor(sampleRate * durationSec);
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32); // block align
  buf.writeUInt16LE(16, 34); // bits per sample
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i++) {
    const val = Math.round(3000 * Math.sin(2 * Math.PI * 440 * i / sampleRate));
    buf.writeInt16LE(val, 44 + i * 2);
  }
  return buf;
}

function median(nums) {
  if (!nums || !nums.length) return 0;
  const s = nums.slice().sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 !== 0 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

async function measureTts(text, label) {
  process.stdout.write(`  [TTS ${label}] Ölçülüyor... `);
  // Soğuk ölçüm (her seferinde yeni işçi başlatılarak 3 tekrar)
  const coldRuns = [];
  for (let i = 0; i < 3; i++) {
    const v = new VoiceTr();
    const t0 = Date.now();
    await v.speak(text, 'tr');
    coldRuns.push(Date.now() - t0);
    v.stopWorker();
  }
  const coldMedian = median(coldRuns);

  // Sıcak ölçüm (çalışan işçi üzerinde 3 ardışık istek)
  const vWarm = new VoiceTr();
  // Isınma çağrısı
  await vWarm.speak('Isınma', 'tr');
  const warmRuns = [];
  for (let i = 0; i < 3; i++) {
    const t0 = Date.now();
    await vWarm.speak(text, 'tr');
    warmRuns.push(Date.now() - t0);
  }
  const warmMedian = median(warmRuns);
  vWarm.stopWorker();

  process.stdout.write(`Soğuk: ${coldMedian} ms | Sıcak: ${warmMedian} ms\n`);
  return {
    label,
    charCount: text.length,
    cold: { runs: coldRuns, median: coldMedian },
    warm: { runs: warmRuns, median: warmMedian }
  };
}

async function measureStt(durationSec, label) {
  process.stdout.write(`  [STT ${label}] Ölçülüyor... `);
  const wav = makeWav(durationSec);

  // Soğuk ölçüm (3 tekrar)
  const coldRuns = [];
  for (let i = 0; i < 3; i++) {
    const v = new VoiceTr();
    const t0 = Date.now();
    await v.transcribe(wav, '.wav', 'tr');
    coldRuns.push(Date.now() - t0);
    v.stopWorker();
  }
  const coldMedian = median(coldRuns);

  // Sıcak ölçüm (3 ardışık istek)
  const vWarm = new VoiceTr();
  // Isınma çağrısı
  await vWarm.transcribe(wav, '.wav', 'tr');
  const warmRuns = [];
  for (let i = 0; i < 3; i++) {
    const t0 = Date.now();
    await vWarm.transcribe(wav, '.wav', 'tr');
    warmRuns.push(Date.now() - t0);
  }
  const warmMedian = median(warmRuns);
  vWarm.stopWorker();

  process.stdout.write(`Soğuk: ${coldMedian} ms | Sıcak: ${warmMedian} ms\n`);
  return {
    label,
    audioDuration: durationSec,
    cold: { runs: coldRuns, median: coldMedian },
    warm: { runs: warmRuns, median: warmMedian }
  };
}

async function run() {
  console.log('=== Mergen OS Ses Gecikme Ölçümü (voice-latency.js) ===');
  const startedAt = new Date().toISOString();
  console.log('Başlangıç:', startedAt);

  console.log('\n--- 1. TTS (Supertonic / VoiceTr speak) ---');
  const ttsShort = await measureTts(TEXT_SHORT, 'Kısa (7 kr)');
  const ttsMedium = await measureTts(TEXT_MEDIUM, 'Orta (36 kr)');
  const ttsLong = await measureTts(TEXT_LONG, 'Uzun (103 kr)');

  console.log('\n--- 2. STT (Whisper / VoiceTr transcribe) ---');
  const stt2s = await measureStt(2, '2s Ses');
  const stt5s = await measureStt(5, '5s Ses');

  const report = {
    timestamp: startedAt,
    tts: { short: ttsShort, medium: ttsMedium, long: ttsLong },
    stt: { s2: stt2s, s5: stt5s }
  };

  console.log('\n=== ÖZET TABLO ===');
  console.log('Kategori            | Soğuk Medyan | Sıcak Medyan | Tekrarlar (ms)');
  console.log('--------------------|--------------|--------------|-----------------------------');
  console.log(`TTS Kısa (7 kr)     | ${String(ttsShort.cold.median).padStart(9)} ms | ${String(ttsShort.warm.median).padStart(9)} ms | [${ttsShort.warm.runs.join(', ')}]`);
  console.log(`TTS Orta (36 kr)    | ${String(ttsMedium.cold.median).padStart(9)} ms | ${String(ttsMedium.warm.median).padStart(9)} ms | [${ttsMedium.warm.runs.join(', ')}]`);
  console.log(`TTS Uzun (103 kr)   | ${String(ttsLong.cold.median).padStart(9)} ms | ${String(ttsLong.warm.median).padStart(9)} ms | [${ttsLong.warm.runs.join(', ')}]`);
  console.log(`STT 2s Ses          | ${String(stt2s.cold.median).padStart(9)} ms | ${String(stt2s.warm.median).padStart(9)} ms | [${stt2s.warm.runs.join(', ')}]`);
  console.log(`STT 5s Ses          | ${String(stt5s.cold.median).padStart(9)} ms | ${String(stt5s.warm.median).padStart(9)} ms | [${stt5s.warm.runs.join(', ')}]`);

  if (process.argv.includes('--json')) {
    console.log('\n--- JSON RAPORU ---');
    console.log(JSON.stringify(report, null, 2));
  }

  return report;
}

if (require.main === module) {
  run().catch(err => {
    console.error('Ölçüm hatası:', err);
    process.exit(1);
  });
}

module.exports = { run, measureTts, measureStt, makeWav, median };
