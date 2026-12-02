// Mergen OS - Voice Foundation (Faz 1A / dilim 1): minimal, gizlilik-oncelikli gozlemlenebilirlik sozlesmesi.
// Varsayilan hedef BELLEK ICI halkadir: DB yok, dosya yok, yeni migration yok. Kullanici metni ASLA saklanmaz;
// yalnizca uzunluk ve icerik ozeti (SHA-256 on eki) tutulur. Oturum kimligi tam saklanmaz (kisa ozet).
'use strict';
const crypto = require('crypto');

const EVENT_TYPES = Object.freeze(['policy_decision', 'request_rejected', 'request_accepted', 'queue_state', 'transport_call']);
const ALLOWED = Object.freeze(['type', 'requestId', 'sessionRef', 'provider', 'useContext', 'source', 'code', 'reasons', 'allowed', 'from', 'to', 'textLength', 'textHash', 'chunkCount', 'chunkIndex', 'ms', 'at', 'policyVersion']);
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const textMeta = text => ({ textLength: String(text == null ? '' : text).length, textHash: sha(String(text == null ? '' : text)).slice(0, 16) });
const sessionRef = id => (typeof id === 'string' && id ? sha('voice-session:' + id).slice(0, 8) : null);

// Olayi izinli alanlara indirger; bilinmeyen alanlar (metin dahil) dusurulur
function sanitize(ev) {
  const out = {}; if (!ev || !EVENT_TYPES.includes(ev.type)) return null;
  for (const k of ALLOWED) if (ev[k] !== undefined) out[k] = Array.isArray(ev[k]) ? ev[k].map(x => String(x).slice(0, 60)).slice(0, 12) : (typeof ev[k] === 'string' ? ev[k].slice(0, 80) : ev[k]);
  return out;
}
function createSink({ max = 200, now = () => Date.now() } = {}) {
  const events = [];
  return { kind: 'memory', record(ev) { const e = sanitize({ at: now(), ...ev }); if (!e) return null; events.push(e); if (events.length > max) events.shift(); return e; }, events: () => events.slice(), clear() { events.length = 0; } };
}

module.exports = { EVENT_TYPES, ALLOWED, textMeta, sessionRef, sanitize, createSink };
