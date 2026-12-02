// Mergen OS - Voice Foundation (Faz 1A / dilim 1): saglayicidan bagimsiz ses istegi sozlesmesi. Sentez BASLATMAZ.
// Dogrulama fail-closed: bilinmeyen alan, gizli deger tasiyan alan, bos/asiri metin, gecersiz locale/ses/hiz/perde,
// eksik kaynak/baglam ve politika reddi -> istek olusmaz. Politika (policy.js) saglayici cagrisindan ONCE uygulanir.
'use strict';
const crypto = require('crypto');
const Policy = require('./policy');

const CONTRACT_VERSION = 'voice-request/1';
const LIMITS = Object.freeze({ maxChars: 1500, minRate: 0.5, maxRate: 2.0, minPitch: -12, maxPitch: 12 });
const LANGS = Object.freeze(['en', 'tr', 'es', 'fr', 'de', 'it', 'pt', 'ru', 'ar', 'ja', 'ko', 'zh', 'hi']);
const LOCALE = /^[a-z]{2,3}(-[A-Z][a-z]{3})?(-[A-Z]{2})?$/;
const VOICE_ID = /^[A-Za-z0-9][A-Za-z0-9_.-]{1,63}$/;
const REQUEST_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{7,63}$/;
const FIELDS = Object.freeze(['requestId', 'source', 'explicitUserIntent', 'sessionId', 'interactive', 'text', 'locale', 'voice', 'rate', 'pitch', 'provider', 'useContext', 'persistence',
  'batch', 'background', 'automaticReply', 'workflowId', 'scheduleId']);
const SECRET_FIELD = /(api[-_]?key|token|secret|passw|authorization|cookie|credential|bearer|private[-_]?key)/i;

const err = (code, field) => ({ code, field: field || null });
function scanSecrets(text) { try { return require('../core/secret-scanner').scanText(text, { allowTestValues: false }).length; } catch (e) { return -1; } }

// Yalniz dogrulama (yan etkisiz). Donus: { ok, errors:[{code,field}], value }
function validate(input) {
  const errors = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, errors: [err('VOICE_REQUEST_MALFORMED')] };
  for (const k of Object.keys(input)) { if (SECRET_FIELD.test(k)) errors.push(err('VOICE_SECRET_FIELD_REJECTED', '<redacted-field>')); else if (!FIELDS.includes(k)) errors.push(err('VOICE_UNKNOWN_FIELD', k.slice(0, 40))); }
  if (errors.length) return { ok: false, errors };
  const v = { ...input };
  if (typeof v.text !== 'string' || !v.text.trim()) errors.push(err('VOICE_TEXT_EMPTY', 'text'));
  else if (v.text.length > LIMITS.maxChars) errors.push(err('VOICE_TEXT_TOO_LONG', 'text'));
  else { const n = scanSecrets(v.text); if (n !== 0) errors.push(err(n < 0 ? 'VOICE_SECRET_SCAN_UNAVAILABLE' : 'VOICE_TEXT_CONTAINS_SECRET', 'text')); }
  if (typeof v.locale !== 'string' || !LOCALE.test(v.locale) || !LANGS.includes(v.locale.split('-')[0])) errors.push(err('VOICE_LOCALE_INVALID', 'locale'));
  if (typeof v.voice !== 'string' || !VOICE_ID.test(v.voice)) errors.push(err('VOICE_VOICE_INVALID', 'voice'));
  if (v.rate === undefined) v.rate = 1; if (typeof v.rate !== 'number' || !Number.isFinite(v.rate) || v.rate < LIMITS.minRate || v.rate > LIMITS.maxRate) errors.push(err('VOICE_RATE_INVALID', 'rate'));
  if (v.pitch === undefined) v.pitch = 0; if (typeof v.pitch !== 'number' || !Number.isFinite(v.pitch) || v.pitch < LIMITS.minPitch || v.pitch > LIMITS.maxPitch) errors.push(err('VOICE_PITCH_INVALID', 'pitch'));
  if (typeof v.source !== 'string' || !Policy.SOURCES.includes(v.source)) errors.push(err('VOICE_SOURCE_REQUIRED', 'source'));
  if (typeof v.useContext !== 'string' || !v.useContext) errors.push(err('VOICE_CONTEXT_REQUIRED', 'useContext'));
  else if (!Object.prototype.hasOwnProperty.call(Policy.CONTEXTS, v.useContext)) errors.push(err('VOICE_DESTINATION_INVALID', 'useContext'));
  if (v.persistence === undefined) v.persistence = 'temporary';
  if (typeof v.explicitUserIntent !== 'boolean') errors.push(err('VOICE_EXPLICIT_USER_INTENT_REQUIRED', 'explicitUserIntent'));
  if (v.requestId !== undefined && (typeof v.requestId !== 'string' || !REQUEST_ID.test(v.requestId))) errors.push(err('VOICE_REQUEST_ID_INVALID', 'requestId'));
  if (typeof v.provider !== 'string' || !v.provider) errors.push(err('VOICE_PROVIDER_NOT_APPROVED', 'provider'));
  return { ok: errors.length === 0, errors, value: v };
}

// Istek olusturma: dogrulama + politika. Basarili istek dondurulur; iptal tutamagi (AbortController) tasir.
function createRequest(input, { now = () => Date.now(), mono = () => performance.now(), id = () => 'vr_' + crypto.randomUUID().replace(/-/g, '') } = {}) {
  const r = validate(input);
  if (!r.ok) return { ok: false, errors: r.errors, decision: null, request: null };
  const v = r.value; const decision = Policy.evaluate(v);
  if (!decision.allowed) return { ok: false, errors: decision.reasons.map(c => err(c)), decision, request: null };
  const controller = new AbortController();
  const request = Object.freeze({ contract: CONTRACT_VERSION, requestId: v.requestId || id(), source: v.source, explicitUserIntent: true, sessionId: v.sessionId, text: v.text, locale: v.locale, voice: v.voice,
    rate: v.rate, pitch: v.pitch, provider: v.provider, useContext: v.useContext, persistence: v.persistence, createdAt: now(), createdMono: mono(), signal: controller.signal, cancel: reason => controller.abort(reason || 'cancelled') });
  return { ok: true, errors: [], decision, request };
}

module.exports = { CONTRACT_VERSION, LIMITS, LANGS, FIELDS, validate, createRequest };
