// Mergen OS - Voice Foundation (Faz 1A / dilim 1): GECICI onizleme onbellegi icin deterministik anahtar + metadata sozlesmesi.
// Bu dilimde gercek medya onbellegi OLUSTURULMAZ: yalniz anahtar uretimi, kapsam (scope) denetimi ve TTL plani.
// Anahtar yalnizca izinli alanlardan uretilir; API anahtari, cerez, yetki basligi, kullanici/oturum kimligi, calisma alani
// yolu ve zaman damgasi anahtara GIRMEZ. Export/publish icin onbellek yeniden kullanimi kesinlikle yasaktir.
'use strict';
const crypto = require('crypto');
const { normalizeForSpeech } = require('./chunker');

const CACHE_VERSION = 'voice-cache/1';
const SCOPE = 'temporary_preview';
const TTL_MS = 10 * 60 * 1000;           // onizleme sesi en fazla 10 dk yasar (plan; bu dilimde dosya yok)
const KEY_FIELDS = Object.freeze(['provider', 'providerVersion', 'voice', 'locale', 'text', 'rate', 'pitch', 'format', 'policyVersion', 'chunkerVersion', 'pronunciationVersion']);
const REQUIRED = Object.freeze(['provider', 'voice', 'locale', 'text', 'rate', 'pitch', 'format', 'policyVersion', 'chunkerVersion']);
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9_.\/:-]{0,79}$/;

// Anahtar: yalniz KEY_FIELDS okunur (girdide baska alan olsa da etkisizdir)
function computeKey(input) {
  if (!input || typeof input !== 'object') throw new Error('VOICE_CACHE_INPUT_INVALID');
  for (const f of REQUIRED) if (input[f] === undefined || input[f] === null || input[f] === '') throw new Error('VOICE_CACHE_FIELD_REQUIRED:' + f);
  for (const f of ['provider', 'providerVersion', 'voice', 'locale', 'format', 'policyVersion', 'chunkerVersion', 'pronunciationVersion']) if (input[f] != null && !SAFE_ID.test(String(input[f]))) throw new Error('VOICE_CACHE_FIELD_INVALID:' + f);
  for (const f of ['rate', 'pitch']) if (typeof input[f] !== 'number' || !Number.isFinite(input[f])) throw new Error('VOICE_CACHE_FIELD_INVALID:' + f);
  const canon = { v: CACHE_VERSION, provider: String(input.provider), providerVersion: input.providerVersion == null ? '' : String(input.providerVersion), voice: String(input.voice), locale: String(input.locale),
    text: normalizeForSpeech(input.text), rate: Number(input.rate).toFixed(3), pitch: Number(input.pitch).toFixed(3), format: String(input.format), policyVersion: String(input.policyVersion),
    chunkerVersion: String(input.chunkerVersion), pronunciationVersion: input.pronunciationVersion == null ? '' : String(input.pronunciationVersion) };
  if (!canon.text) throw new Error('VOICE_CACHE_FIELD_REQUIRED:text');
  return 'vp1-' + crypto.createHash('sha256').update(JSON.stringify(canon)).digest('hex');
}

// Metadata sozlesmesi (medya icermez). createdAt/expiresAt anahtarin parcasi DEGILDIR.
function metadata(input, { now = Date.now() } = {}) {
  return Object.freeze({ key: computeKey(input), scope: SCOPE, cacheVersion: CACHE_VERSION, provider: String(input.provider), createdAt: now, expiresAt: now + TTL_MS, persistent: false, exportable: false });
}
const isExpired = (meta, now = Date.now()) => !meta || typeof meta.expiresAt !== 'number' || now >= meta.expiresAt;

// Onbellek kullanimi yalniz acik HUD onizlemesinde; diger tum baglamlar (export/publish dahil) reddedilir
function assertUse(meta, useContext, { now = Date.now() } = {}) {
  if (!meta || meta.scope !== SCOPE) return { allowed: false, code: 'VOICE_CACHE_SCOPE_BLOCKED' };
  if (useContext !== 'explicit_user_hud_preview') return { allowed: false, code: 'VOICE_CACHE_REUSE_BLOCKED' };
  if (isExpired(meta, now)) return { allowed: false, code: 'VOICE_CACHE_EXPIRED' };
  return { allowed: true, code: 'VOICE_CACHE_OK' };
}
// Temizlik plani (belge/ileride uygulanacak): suresi dolan kayitlar silinir; kalici kopya tutulmaz
const CLEANUP_PLAN = Object.freeze({ ttlMs: TTL_MS, onPlaybackEnd: 'delete', onCancel: 'delete', onSessionEnd: 'delete-all-for-session', onStartup: 'delete-all', storage: 'memory-or-os-temp-only', persistent: false });

module.exports = { CACHE_VERSION, SCOPE, TTL_MS, KEY_FIELDS, REQUIRED, CLEANUP_PLAN, computeKey, metadata, isExpired, assertUse };
