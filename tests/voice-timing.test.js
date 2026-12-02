'use strict';
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const VT = require('../services/core/voice-timing');
const SR = require('../scripts/speed-report');
const WakeRuntime = require('../services/wake-runtime');

test('voice-timing: tam tur olcumu, soguk/ilik gecisi ve satir bicimi', () => {
  VT._reset();
  assert.equal(VT.isCold(), true, 'baslangicta soguk olmali');

  // Tur 1: Uyandirma + STT + Ajan + Ses (soguk)
  const t1 = VT.startTurn({ wakeToRecMs: 200, sttMs: 800, sttModel: 'gemini' });
  assert.equal(VT.currentTurn(), t1);
  VT.setAgent(1200);
  VT.setFirstAudio(400);

  const origLog = console.log;
  let logged = null;
  console.log = msg => { logged = msg; };
  try {
    const rec1 = VT.finishTurn();
    assert.equal(rec1.cold, true, 'ilk tur soguk:evet olmali');
    assert.equal(rec1.wakeToRec, 200);
    assert.equal(rec1.stt, 800);
    assert.equal(rec1.sttModel, 'gemini');
    assert.equal(rec1.agent, 1200);
    assert.equal(rec1.firstAudio, 400);
    assert.equal(rec1.total, 2600);
    assert.equal(logged, '[HIZ-SES] uyandirma→kayit 0.2 sn | stt 0.8 sn (gemini) | ajan 1.2 sn | ses ilk parca 0.4 sn | soguk:evet | toplam 2.6 sn');
  } finally {
    console.log = origLog;
  }

  assert.equal(VT.isCold(), false, 'ilk turdan sonra ilik olmali');

  // Tur 2: Uyandirmasiz (ornegin mikrofona tiklama), ilik
  const t2 = VT.startTurn({ sttMs: 600, sttModel: 'faster-whisper' });
  VT.setAgent(900);
  VT.setFirstAudio(300);
  const rec2 = t2.finish();
  assert.equal(rec2.cold, false, 'ikinci tur soguk:hayir olmali');
  assert.equal(rec2.wakeToRec, null);
  assert.equal(rec2.total, 1800);
  assert.equal(VT.line(rec2), '[HIZ-SES] uyandirma→kayit - | stt 0.6 sn (faster-whisper) | ajan 0.9 sn | ses ilk parca 0.3 sn | soguk:hayir | toplam 1.8 sn');

  // Tur 3: Ses cikisi olmayan (salt metin yaniti) tur
  const t3 = VT.startTurn({ wakeToRecMs: 150, sttMs: 700, sttModel: 'gemini' });
  VT.setAgent(1000);
  const rec3 = t3.finish();
  assert.equal(rec3.firstAudio, null);
  assert.equal(rec3.total, 1850);
  assert.equal(VT.line(rec3), '[HIZ-SES] uyandirma→kayit 0.1 sn | stt 0.7 sn (gemini) | ajan 1.0 sn | ses ilk parca - | soguk:hayir | toplam 1.9 sn');

  // Ring buffer kontrolu
  const recent = VT.recent();
  assert.equal(recent.length, 3);
  assert.equal(recent[0].total, 2600);
  assert.equal(recent[1].total, 1800);
  assert.equal(recent[2].total, 1850);
});

test('voice-timing: speed-report parseVoice ve reportVoice ozeti', () => {
  const line1 = '[HIZ-SES] uyandirma→kayit 0.2 sn | stt 0.8 sn (gemini) | ajan 1.2 sn | ses ilk parca 0.4 sn | soguk:evet | toplam 2.6 sn';
  const line2 = '[HIZ-SES] uyandirma→kayit - | stt 0.6 sn (faster-whisper) | ajan 0.9 sn | ses ilk parca 0.3 sn | soguk:hayir | toplam 1.8 sn';
  const line3 = '[HIZ-SES] uyandirma→kayit 0.1 sn | stt 0.7 sn (gemini) | ajan 1.0 sn | ses ilk parca - | soguk:hayir | toplam 1.8 sn';

  const p1 = SR.parseVoice(line1);
  assert.deepEqual(p1, {
    wakeToRec: 0.2,
    stt: 0.8,
    sttModel: 'gemini',
    agent: 1.2,
    firstAudio: 0.4,
    cold: true,
    total: 2.6
  });

  const p2 = SR.parseVoice(line2);
  assert.equal(p2.wakeToRec, null);
  assert.equal(p2.cold, false);
  assert.equal(p2.sttModel, 'faster-whisper');

  const p3 = SR.parseVoice(line3);
  assert.equal(p3.firstAudio, null);
  assert.equal(p3.total, 1.8);

  assert.equal(SR.parseVoice('[HIZ] toplam 1.2 sn | hazirlik 0.1'), null, 'HIZ satirini ses satiri olarak ayristirmaz');

  const rep = SR.reportVoice([p1, p2, p3]);
  assert.match(rep, /Sesli yol tur sayisi: 3 \(soguk 1, ilik 2\)/);
  assert.match(rep, /Toplam ses suresi: medyan 1\.8 sn/);
  assert.match(rep, /Uyandirma->kayit: medyan 0\.1 sn/);
  assert.match(rep, /Konusma tanima \(STT\): medyan 0\.7 sn/);
  assert.match(rep, /gemini: 2 cagri/);
  assert.match(rep, /faster-whisper: 1 cagri/);
  assert.match(rep, /Ajan: medyan 1\.0 sn/);
  assert.match(rep, /Ses ilk parca: medyan 0\.3 sn/);
});

test('wake-runtime: markWake ve status lastWakeToRecMs', () => {
  const wr = new WakeRuntime({ testMode: true, enabled: false });
  assert.equal(wr.lastWakeToRecMs, null);
  wr.markWake(180);
  assert.equal(wr.lastWakeToRecMs, 180);
  assert.equal(wr.status().lastWakeToRecMs, 180);
});
