// Mergen OS - Voice Foundation (Faz 1A / dilim 2): ONAYLI YEREL onizleme adaptoru (kokoro_local, Kokoro-82M, Apache-2.0).
// Yalnizca 127.0.0.1 uzerindeki yerel ses sunucusuna (studio/voice.py serve) baglanir; dis aga cikmaz.
// Yedek (fallback) YOKTUR: sunucu kapaliysa VOICE_TRANSPORT_NOT_CONNECTED, yanit gecikirse VOICE_PREVIEW_TIMEOUT,
// bozuk yanit VOICE_INVALID_RESPONSE doner; hicbir kosulda baska saglayiciya dusulmez. Ses yalnizca bellekte tutulur.
// Bu adaptor politika/sozlesme kontrolu YAPMAZ; yalnizca kuyruk (queue.js) tarafindan, politika gectikten sonra cagrilir.
'use strict';

const PROVIDER = 'kokoro_local';
const DEFAULT_URL = 'http://127.0.0.1:8769';
const LOCAL_HOSTS = ['127.0.0.1', 'localhost', '[::1]'];
const LIMITS = Object.freeze({ timeoutMs: 20000, healthTimeoutMs: 2500, maxWavBytes: 6 * 1024 * 1024 });
const fail = (code, detail) => Object.assign(new Error(code + (detail ? ': ' + detail : '')), { code });

function assertLocal(url) {
  let u; try { u = new URL(url); } catch (e) { throw fail('VOICE_TRANSPORT_NOT_CONNECTED', 'invalid url'); }
  if (u.protocol !== 'http:' || !LOCAL_HOSTS.includes(u.hostname)) throw fail('VOICE_TRANSPORT_NOT_CONNECTED', 'non-local endpoint refused');
  return u.origin;
}

// RIFF/WAVE basligini okur: { sampleRate, channels, bits, dataOffset, dataBytes, seconds }
function parseWav(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') throw fail('VOICE_INVALID_RESPONSE', 'not wav');
  let p = 12, fmt = null, data = null;
  while (p + 8 <= buf.length) { const id = buf.toString('ascii', p, p + 4); const size = buf.readUInt32LE(p + 4); const body = p + 8;
    if (id === 'fmt ') fmt = { format: buf.readUInt16LE(body), channels: buf.readUInt16LE(body + 2), sampleRate: buf.readUInt32LE(body + 4), bits: buf.readUInt16LE(body + 14) };
    else if (id === 'data') { data = { offset: body, bytes: Math.min(size, buf.length - body) }; break; }
    p = body + size + (size % 2); }
  if (!fmt || !data || fmt.format !== 1 || !fmt.sampleRate || !fmt.channels || ![8, 16, 24, 32].includes(fmt.bits) || data.bytes <= 0) throw fail('VOICE_INVALID_RESPONSE', 'bad wav header');
  return { sampleRate: fmt.sampleRate, channels: fmt.channels, bits: fmt.bits, dataOffset: data.offset, dataBytes: data.bytes, seconds: data.bytes / (fmt.sampleRate * fmt.channels * fmt.bits / 8) };
}

// Ayni bicimdeki WAV parcalarini tek bir WAV'a birlestirir (yalniz bellek)
function concatWav(buffers) {
  const infos = buffers.map(parseWav); const f = infos[0];
  if (infos.some(i => i.sampleRate !== f.sampleRate || i.channels !== f.channels || i.bits !== f.bits)) throw fail('VOICE_INVALID_RESPONSE', 'mixed wav formats');
  const pcm = Buffer.concat(buffers.map((b, i) => b.subarray(infos[i].dataOffset, infos[i].dataOffset + infos[i].dataBytes)));
  const h = Buffer.alloc(44); const byteRate = f.sampleRate * f.channels * f.bits / 8;
  h.write('RIFF', 0, 'ascii'); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8, 'ascii'); h.write('fmt ', 12, 'ascii'); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(f.channels, 22);
  h.writeUInt32LE(f.sampleRate, 24); h.writeUInt32LE(byteRate, 28); h.writeUInt16LE(f.channels * f.bits / 8, 32); h.writeUInt16LE(f.bits, 34); h.write('data', 36, 'ascii'); h.writeUInt32LE(pcm.length, 40);
  return { wav: Buffer.concat([h, pcm]), seconds: pcm.length / byteRate, sampleRate: f.sampleRate };
}

function createKokoroAdapter({ url = process.env.MERGEN_VOICE_URL || DEFAULT_URL, fetchImpl = (...a) => fetch(...a), timeoutMs = LIMITS.timeoutMs } = {}) {
  const origin = assertLocal(url); const calls = { prepare: 0, health: 0 };
  // Zaman asimi + iptal sinyalini birlestirir; hangi nedenle kesildigini ayirt eder
  async function call(path, init, signal, ms) {
    const t = new AbortController(); let timedOut = false; const timer = setTimeout(() => { timedOut = true; t.abort(); }, ms);
    const onAbort = () => t.abort(); if (signal) { if (signal.aborted) { clearTimeout(timer); throw fail('VOICE_CANCELLED'); } signal.addEventListener('abort', onAbort, { once: true }); }
    try { return await fetchImpl(origin + path, { ...init, signal: t.signal, redirect: 'error' }); }
    catch (e) { if (signal && signal.aborted) throw fail('VOICE_CANCELLED'); if (timedOut) throw fail('VOICE_PREVIEW_TIMEOUT'); throw fail('VOICE_TRANSPORT_NOT_CONNECTED'); }
    finally { clearTimeout(timer); if (signal) signal.removeEventListener('abort', onAbort); }
  }
  return {
    name: PROVIDER, local: true, origin, calls,
    // Saglik: sunucu ayakta mi ve model manifest dogrulamasi gecti mi (sentez YAPMAZ)
    async health() {
      calls.health++;
      try { const r = await call('/health', { method: 'GET' }, null, LIMITS.healthTimeoutMs); if (!r.ok) return { available: false, code: 'VOICE_TRANSPORT_NOT_CONNECTED' };
        let j = null; try { j = JSON.parse(await r.text()); } catch (e) {}
        if (!j || j.provider !== PROVIDER) return { available: false, code: 'VOICE_TRANSPORT_NOT_CONNECTED' };
        if (j.model_verified !== true) return { available: false, code: 'VOICE_MODEL_UNVERIFIED' };
        return { available: true, code: 'VOICE_PROVIDER_AVAILABLE', model: j.model || null, version: j.version || null };
      } catch (e) { return { available: false, code: e.code === 'VOICE_PREVIEW_TIMEOUT' ? 'VOICE_PREVIEW_TIMEOUT' : 'VOICE_TRANSPORT_NOT_CONNECTED' }; }
    },
    async prepare(chunk, { signal, request } = {}) {
      calls.prepare++;
      const r = await call('/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: chunk.text, locale: (request && request.locale) || 'en-US', voice: request && request.voice ? request.voice : undefined, context: (request && request.useContext) || 'explicit_user_hud_preview', speed: request && request.rate ? Number(request.rate) * 1.05 : undefined, preview: true }) }, signal, timeoutMs);
      if (r.status === 503) throw fail('VOICE_MODEL_UNVERIFIED');
      if (!r.ok) throw fail('VOICE_INVALID_RESPONSE', 'status ' + r.status);
      let buf; try { buf = Buffer.from(await r.arrayBuffer()); } catch (e) { if (signal && signal.aborted) throw fail('VOICE_CANCELLED'); throw fail('VOICE_INVALID_RESPONSE', 'body'); }
      if (buf.length > LIMITS.maxWavBytes) throw fail('VOICE_PREVIEW_TOO_LONG');
      const info = parseWav(buf);
      return { index: chunk.index, wav: buf, seconds: info.seconds, sampleRate: info.sampleRate };
    },
    // Oynatma istemcide (tarayicida) yapilir; sunucu tarafinda yalnizca devir teslim
    async play() { return { handedOff: true }; },
  };
}

// Video baglami kapisi (Asama 2). Yalniz KARAR verir; ses sunucusuna ISTEK GONDERMEZ ve ham senaryo tasimaz (istek yalniz ozet/referans icerir).
// Gecerli istek ve birebir onay, ortak render kapisina iletilir. Yedek saglayici yoktur.
// Sozlesme (services/video/narration-contract) cagiran tarafindan verilir; verilmezse fail-closed.
function videoGate(request, { approval = null, facts = {}, contract = null } = {}) {
  const stop = code => Object.freeze({ allowed: false, code, provider: PROVIDER, transport: 'not_called', fallback: null });
  if (!contract || typeof contract.validate !== 'function' || typeof contract.approvalValid !== 'function') return stop('VIDEO_NARRATION_APPROVAL_REQUIRED');
  const v = contract.validate(request, facts); if (!v.ok) return stop(v.code);
  if (!contract.approvalValid(approval, request)) return stop('VIDEO_JOB_APPROVAL_REQUIRED');
  const gate = require('../video/render-gate').check({ entry: 'studio.render', narration: { request, approval, facts } });
  return Object.freeze({ allowed: gate.allowed, code: gate.code, provider: PROVIDER, transport: 'not_called', fallback: null });
}

module.exports = { PROVIDER, DEFAULT_URL, LIMITS, assertLocal, parseWav, concatWav, createKokoroAdapter, videoGate };
