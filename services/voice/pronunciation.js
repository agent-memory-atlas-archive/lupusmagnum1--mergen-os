// Mergen OS - Voice Foundation (Faz 1A / dilim 1): telaffuz sozlugu SOZLESMESI (sema + cozumleme). Genis sozluk uretilmez.
// Kurallar: girisler locale kapsamlidir (global sessiz gecersiz kilma yok); yalniz 'approved' girisler uygulanir;
// eslesme DUZ METINDIR (regex yok -> ReDoS yok); calistirilabilir kod, isaretleme ve dis URL kabul edilmez.
// Etki: kullanici metni DEGISMEZ; cozumleme ayri bir "spoken" metni ve uygulanan girislerin listesini dondurur.
// Cache anahtari "spoken" metin + sozluk surum ozeti ile hesaplanir; onizleme metadata'si uygulanan giris kimliklerini tasir.
'use strict';
const crypto = require('crypto');

const SCHEMA = 'mergen.voice.pronunciation/1';
const MATCH = Object.freeze(['exact', 'normalized']);
const STATUS = Object.freeze(['approved', 'pending', 'rejected']);
const SOURCE = Object.freeze(['user', 'builtin', 'imported']);
const LOCALE = /^[a-z]{2,3}(-[A-Z][a-z]{3})?(-[A-Z]{2})?$/;
const ID = /^[a-z0-9][a-z0-9-]{1,47}$/;
const MAX_ENTRIES = 500, MAX_TERM = 64, MAX_SAY = 128;
const UNSAFE = /[\u0000-\u001f\u007f<>{}`$\\]|:\/\/|www\.|javascript:|data:/i;
const FIELDS = ['id', 'locale', 'match', 'term', 'say', 'source', 'status'];

function validate(dict) {
  const errors = [];
  if (!dict || typeof dict !== 'object' || dict.schema !== SCHEMA || !Array.isArray(dict.entries)) return { ok: false, errors: ['PRONUNCIATION_SCHEMA_INVALID'] };
  if (dict.entries.length > MAX_ENTRIES) errors.push('PRONUNCIATION_TOO_MANY_ENTRIES');
  const seen = new Set();
  dict.entries.slice(0, MAX_ENTRIES).forEach((e, i) => {
    const at = c => errors.push(`${c}@${i}`);
    if (!e || typeof e !== 'object') return at('PRONUNCIATION_ENTRY_INVALID');
    for (const k of Object.keys(e)) if (!FIELDS.includes(k)) at('PRONUNCIATION_UNKNOWN_FIELD');
    if (typeof e.id !== 'string' || !ID.test(e.id) || seen.has(e.id)) at('PRONUNCIATION_ID_INVALID'); else seen.add(e.id);
    if (typeof e.locale !== 'string' || !LOCALE.test(e.locale)) at('PRONUNCIATION_LOCALE_REQUIRED');       // '*' veya bos = global -> reddedilir
    if (!MATCH.includes(e.match)) at('PRONUNCIATION_MATCH_INVALID');
    if (!STATUS.includes(e.status)) at('PRONUNCIATION_STATUS_INVALID');
    if (!e.source || typeof e.source !== 'object' || !SOURCE.includes(e.source.kind) || (e.source.ref != null && (typeof e.source.ref !== 'string' || e.source.ref.length > 80 || UNSAFE.test(e.source.ref)))) at('PRONUNCIATION_SOURCE_INVALID');
    for (const [f, max] of [['term', MAX_TERM], ['say', MAX_SAY]]) if (typeof e[f] !== 'string' || !e[f].trim() || e[f].length > max || UNSAFE.test(e[f])) at('PRONUNCIATION_' + f.toUpperCase() + '_INVALID');
  });
  return { ok: errors.length === 0, errors };
}

const applies = (entryLocale, locale) => entryLocale === locale || entryLocale === String(locale).split('-')[0];
const wordChar = c => !!c && /[\p{L}\p{N}_]/u.test(c);

// Cozumleme: en uzun terim once, cakismayan, tam kelime sinirinda duz metin eslesmesi
function resolve(text, locale, dict) {
  const src = String(text == null ? '' : text); const v = validate(dict);
  if (!v.ok) return { ok: false, errors: v.errors, original: src, spoken: src, applied: [], version: null };
  const active = dict.entries.filter(e => e.status === 'approved' && applies(e.locale, locale)).sort((a, b) => b.term.length - a.term.length || a.id.localeCompare(b.id));
  const version = active.length ? 'pd-' + crypto.createHash('sha256').update(JSON.stringify(active.map(e => [e.id, e.locale, e.match, e.term, e.say]))).digest('hex').slice(0, 16) : 'pd-none';
  const hits = []; const lower = s => s.normalize('NFC').toLocaleLowerCase(String(locale).split('-')[0]);
  const hayExact = src, hayNorm = lower(src); const sameLen = hayNorm.length === src.length;
  for (const e of active) {
    const norm = e.match === 'normalized' && sameLen; const hay = norm ? hayNorm : hayExact; const needle = norm ? lower(e.term) : e.term; if (!needle) continue;
    let from = 0, i;
    while ((i = hay.indexOf(needle, from)) !== -1) {
      const end = i + needle.length; from = end;
      if (wordChar(src[i - 1]) || wordChar(src[end])) continue;                         // tam kelime siniri
      if (hits.some(h => i < h.end && end > h.start)) continue;                         // cakisma yok (uzun olan kazandi)
      hits.push({ id: e.id, start: i, end, say: e.say });
    }
  }
  hits.sort((a, b) => a.start - b.start);
  let spoken = '', pos = 0; for (const h of hits) { spoken += src.slice(pos, h.start) + h.say; pos = h.end; } spoken += src.slice(pos);
  return { ok: true, errors: [], original: src, spoken, applied: hits.map(h => ({ id: h.id, start: h.start, end: h.end })), version };
}

module.exports = { SCHEMA, MATCH, STATUS, SOURCE, MAX_ENTRIES, validate, resolve };
