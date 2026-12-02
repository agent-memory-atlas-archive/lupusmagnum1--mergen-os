// Mergen OS - Voice Foundation (Faz 1A / dilim 1): saglayicidan bagimsiz ONIZLEME kuyrugu durum makinesi. Gercek ses YOK.
// Kapsam: tek bir acik HUD onizleme baglami, oturum basina tek etkin istek. Yeni istek ayni oturumdaki onceki istegi iptal eder.
// Politika reddi kuyruga ALINMAZ (blocked) ve adaptor cagrilmaz. Iptal/hata baska hicbir eyleme (publish/export vb.) yayilmaz:
// bu modulun diger sistemlere baglantisi yoktur. Adaptor yalnizca disaridan verilir; bu dilimde tek adaptor sahtedir.
'use strict';
const Contract = require('./contract');
const Chunker = require('./chunker');
const Telemetry = require('./telemetry');

const STATES = Object.freeze(['idle', 'queued', 'preparing', 'ready', 'playing', 'paused', 'cancelled', 'completed', 'failed', 'blocked']);
const TERMINAL = Object.freeze(['cancelled', 'completed', 'failed', 'blocked']);
const TRANSITIONS = Object.freeze({
  queued: ['preparing', 'cancelled', 'failed'], preparing: ['ready', 'cancelled', 'failed'], ready: ['playing', 'cancelled', 'failed'],
  playing: ['paused', 'completed', 'cancelled', 'failed'], paused: ['playing', 'cancelled', 'failed'], cancelled: [], completed: [], failed: [], blocked: [],
});
const tick = () => new Promise(r => setImmediate(r));

class PreviewQueue {
  constructor({ adapters = {}, sink = Telemetry.createSink(), maxLen = Chunker.DEFAULT_MAX } = {}) { this.adapters = adapters; this.sink = sink; this.maxLen = maxLen; this.sessions = new Map(); }

  // Oturumun durumu: etkin istek yoksa 'idle'
  state(sessionId) { const j = this.sessions.get(sessionId); return j ? j.state : 'idle'; }
  job(sessionId) { return this.sessions.get(sessionId) || null; }

  _set(job, to, extra = {}) {
    if (!(TRANSITIONS[job.state] || []).includes(to)) throw new Error(`Gecersiz gecis: ${job.state} -> ${to}`);
    const from = job.state; job.state = to; job.history.push(to);
    this.sink.record({ type: 'queue_state', requestId: job.requestId, sessionRef: job.sessionRef, provider: job.provider, from, to, ...extra });
    if (TERMINAL.includes(to) && to !== 'completed') job._handles = null;                                          // gecici ses temizligi (iptal/hata)
    if (TERMINAL.includes(to) && this.sessions.get(job.sessionId) === job) this.sessions.delete(job.sessionId);   // kurtarma: oturum idle'a doner
  }

  // Yeni onizleme istegi. Donus: is nesnesi (durum, kod, done sozu). Engellenen istek kuyruga girmez.
  request(input) {
    const meta = Telemetry.textMeta(input && input.text); const sessionRef = Telemetry.sessionRef(input && input.sessionId);
    const r = Contract.createRequest(input);
    if (!r.ok) {
      const code = r.errors[0].code;
      this.sink.record({ type: r.decision ? 'policy_decision' : 'request_rejected', sessionRef, provider: input && typeof input.provider === 'string' ? input.provider : undefined, useContext: input && typeof input.useContext === 'string' ? input.useContext : undefined, allowed: false, code, reasons: r.errors.map(e => e.code), ...meta });
      return { state: 'blocked', code, reasons: r.errors.map(e => e.code), requestId: null, history: ['blocked'], done: Promise.resolve('blocked') };
    }
    const req = r.request;
    const prev = this.sessions.get(req.sessionId); if (prev) this.cancel(req.sessionId, 'superseded');
    const job = { requestId: req.requestId, sessionId: req.sessionId, sessionRef, provider: req.provider, state: 'queued', history: ['queued'], code: null, request: req, chunks: [], done: null };
    this.sessions.set(req.sessionId, job);
    this.sink.record({ type: 'policy_decision', requestId: req.requestId, sessionRef, provider: req.provider, useContext: req.useContext, source: req.source, allowed: true, code: r.decision.code, policyVersion: r.decision.policyVersion, ...meta });
    this.sink.record({ type: 'queue_state', requestId: req.requestId, sessionRef, provider: req.provider, from: 'idle', to: 'queued' });
    job.done = this._run(job).then(() => job.state);
    return job;
  }

  async _run(job) {
    const req = job.request; const aborted = () => req.signal.aborted;
    await tick();                                            // ayni tur icindeki iptal, transport cagrisindan ONCE etkili olur
    if (TERMINAL.includes(job.state)) return;
    try {
      const adapter = this.adapters[req.provider];
      if (!adapter) { job.code = 'VOICE_TRANSPORT_NOT_CONNECTED'; return this._set(job, 'failed', { code: job.code }); }
      const plan = Chunker.planChunks(req.text, { locale: req.locale, maxLen: this.maxLen });
      if (!plan.ok) { job.code = plan.code; return this._set(job, 'failed', { code: plan.code }); }
      job.chunks = plan.chunks.map(c => ({ index: c.index, start: c.start, end: c.end, length: c.length, boundary: c.boundary }));
      this._set(job, 'preparing', { chunkCount: plan.chunks.length });
      const handles = []; job._handles = handles;
      for (const c of plan.chunks) {
        if (aborted()) return;
        this.sink.record({ type: 'transport_call', requestId: job.requestId, sessionRef: job.sessionRef, provider: job.provider, chunkIndex: c.index, textLength: c.length });
        handles.push(await adapter.prepare(c, { signal: req.signal, request: { requestId: req.requestId, locale: req.locale, voice: req.voice, rate: req.rate, pitch: req.pitch, useContext: req.useContext, provider: req.provider } }));
      }
      if (aborted() || TERMINAL.includes(job.state)) return;
      this._set(job, 'ready'); this._set(job, 'playing');
      job._resume = null;
      await adapter.play(handles, { signal: req.signal, request: { requestId: req.requestId } });
      if (job.state === 'paused') await new Promise(res => { job._resume = res; });
      if (aborted() || TERMINAL.includes(job.state)) return;
      this._set(job, 'completed');
    } catch (e) {
      if (TERMINAL.includes(job.state)) return;              // iptal zaten islendi
      if (aborted()) return;
      job.code = e && typeof e.code === 'string' && /^VOICE_[A-Z_]+$/.test(e.code) ? e.code : 'VOICE_ADAPTER_FAILED'; try { this._set(job, 'failed', { code: job.code }); } catch (x) { job.state = 'failed'; this.sessions.delete(job.sessionId); }
    }
  }

  // Yalniz verilen oturumun etkin istegini iptal eder (baska oturuma tasmaz)
  cancel(sessionId, reason = 'user_cancel') {
    const job = this.sessions.get(sessionId); if (!job || TERMINAL.includes(job.state)) return false;
    job.code = reason === 'superseded' ? 'VOICE_SUPERSEDED' : 'VOICE_CANCELLED';
    this._set(job, 'cancelled', { code: job.code }); job.request.cancel(reason); if (job._resume) job._resume();
    return true;
  }
  // Tamamlanan isin gecici ses tutamaklarini TEK SEFERLIK verir ve kuyruktaki referansi siler (kalici kopya yok)
  take(job) { if (!job || job.state !== 'completed') return null; const h = job._handles || null; job._handles = null; return h; }
  pause(sessionId) { const job = this.sessions.get(sessionId); if (!job || job.state !== 'playing') return false; this._set(job, 'paused'); return true; }
  resume(sessionId) { const job = this.sessions.get(sessionId); if (!job || job.state !== 'paused') return false; this._set(job, 'playing'); if (job._resume) { const r = job._resume; job._resume = null; r(); } return true; }
}

module.exports = { STATES, TERMINAL, TRANSITIONS, PreviewQueue };
