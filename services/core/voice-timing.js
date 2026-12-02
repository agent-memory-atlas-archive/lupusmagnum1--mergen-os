'use strict';
// Sesli yol asama sureleri (urun plani H4/H5, 2026-11-10):
// "Hey Mergen" uyandirmadan sesli yanita kadar tum asamalarin surelerini olcer.
// Yalniz olcer: davranis degistirmez, model cagirmaz, icerik saklamaz (metin yok; yalniz sure, model etiketi, soguk/ilik).
// Format:
// [HIZ-SES] uyandirma→kayit X | stt Y (model) | ajan Z | ses ilk parca W | soguk:evet/hayir | toplam T

const RING = [];
const MAX = 200;

let sttCalls = 0;
let ttsCalls = 0;

const s = ms => (ms == null || isNaN(ms) ? '-' : (ms / 1000).toFixed(1) + ' sn');

class VoiceTurnTiming {
  constructor(opts = {}) {
    this.t0 = opts.t0 || Date.now();
    this.wakeToRec = opts.wakeToRecMs != null ? Number(opts.wakeToRecMs) : null;
    this.stt = opts.sttMs != null ? Number(opts.sttMs) : null;
    this.sttModel = opts.sttModel ? String(opts.sttModel) : 'whisper';
    this.agent = opts.agentMs != null ? Number(opts.agentMs) : null;
    this.firstAudio = opts.firstAudioMs != null ? Number(opts.firstAudioMs) : null;
    this.finished = false;
    this.cold = opts.cold != null ? !!opts.cold : (sttCalls === 0 || ttsCalls === 0);
  }

  setWakeToRec(ms) {
    if (ms != null) this.wakeToRec = Number(ms);
    return this;
  }

  setStt(ms, model) {
    if (ms != null) this.stt = Number(ms);
    if (model) this.sttModel = String(model);
    return this;
  }

  setAgent(ms) {
    if (ms != null) this.agent = Number(ms);
    return this;
  }

  setFirstAudio(ms) {
    if (ms != null) this.firstAudio = Number(ms);
    return this;
  }

  finish(opts = {}) {
    if (this.finished) return this.lastRec;
    this.finished = true;
    if (opts.firstAudioMs !== undefined) this.firstAudio = opts.firstAudioMs != null ? Number(opts.firstAudioMs) : null;
    if (opts.agentMs !== undefined) this.agent = opts.agentMs != null ? Number(opts.agentMs) : null;
    if (opts.sttMs !== undefined) this.stt = opts.sttMs != null ? Number(opts.sttMs) : null;
    if (opts.sttModel !== undefined) this.sttModel = opts.sttModel ? String(opts.sttModel) : this.sttModel;

    const parts = [this.wakeToRec, this.stt, this.agent, this.firstAudio].filter(x => x != null && !isNaN(x));
    const total = parts.length ? parts.reduce((a, b) => a + b, 0) : (Date.now() - this.t0);

    const rec = {
      at: new Date(this.t0).toISOString(),
      wakeToRec: this.wakeToRec,
      stt: this.stt,
      sttModel: this.sttModel || '?',
      agent: this.agent,
      firstAudio: this.firstAudio,
      cold: this.cold,
      total
    };

    sttCalls++;
    if (this.firstAudio != null) ttsCalls++;

    RING.push(rec);
    if (RING.length > MAX) RING.shift();
    this.lastRec = rec;
    return rec;
  }
}

function line(rec) {
  const w = s(rec.wakeToRec);
  const st = rec.stt == null ? '-' : `${s(rec.stt)} (${rec.sttModel || '?'})`;
  const ag = s(rec.agent);
  const au = s(rec.firstAudio);
  const c = rec.cold ? 'evet' : 'hayir';
  const tot = s(rec.total);
  return `[HIZ-SES] uyandirma→kayit ${w} | stt ${st} | ajan ${ag} | ses ilk parca ${au} | soguk:${c} | toplam ${tot}`;
}

let activeTurn = null;

function startTurn(opts = {}) {
  activeTurn = new VoiceTurnTiming(opts);
  return activeTurn;
}

function currentTurn() {
  return activeTurn;
}

function setAgent(ms) {
  if (activeTurn) activeTurn.setAgent(ms);
}

function setFirstAudio(ms) {
  if (activeTurn) activeTurn.setFirstAudio(ms);
}

function finishTurn(opts = {}) {
  if (!activeTurn) return null;
  const rec = activeTurn.finish(opts);
  const l = line(rec);
  console.log(l);
  activeTurn = null;
  return rec;
}

function _reset() {
  RING.length = 0;
  sttCalls = 0;
  ttsCalls = 0;
  activeTurn = null;
}

module.exports = {
  VoiceTurnTiming,
  startTurn,
  currentTurn,
  setAgent,
  setFirstAudio,
  finishTurn,
  line,
  recent: () => RING.slice(),
  _reset,
  isCold: () => (sttCalls === 0 || ttsCalls === 0)
};
