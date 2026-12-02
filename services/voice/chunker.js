// Mergen OS - Voice Foundation (Faz 1A / dilim 1): saglayicidan bagimsiz cumle/parca planlayici. SAF: ag/dosya/DB yok.
// Oncelik: cumle sonu > virgul/noktali virgul > bosluk > (son care) kelime ici bolme. Kullanici metni DEGISTIRILMEZ:
// her parca ozgun metindeki [start,end) araligini tasir. Sessiz kirpma yok: sinir asilirsa hata, kelime ici bolme
// yapilirsa acik metadata (boundary:'hard' + uyari) doner. Deterministik: ICU surumune bagli degildir.
'use strict';

const CHUNKER_VERSION = 'chunker/1';
const DEFAULT_MAX = 220;      // parca basina en fazla karakter (UTF-16 birimi)
const MIN_MAX = 20, MAX_MAX = 1000, MAX_CHUNKS = 64;
const TERMINATORS = '.!?…。！？؟۔';
const CJK_TERMINATORS = '。！？';
const CLOSERS = '"\'”’»)]}›」』';
const CLAUSE = ',;:،؛、，；';
// Nokta ile biten ama cumle bitirmeyen yaygin kisaltmalar (kucuk harfe indirgenmis, sondaki nokta haric)
const ABBR = {
  '*': ['dr', 'mr', 'mrs', 'ms', 'prof', 'vs', 'etc', 'no', 'st', 'jr', 'sr', 'inc', 'ltd', 'co', 'fig', 'approx', 'e.g', 'i.e', 'a.m', 'p.m', 'u.s', 'u.k'],
  tr: ['sn', 'av', 'doç', 'yrd', 'öğr', 'gör', 'vb', 'vd', 'bkz', 'örn', 'yy', 'tel', 'cad', 'sok', 'mah', 'apt', 'şti', 'a.ş', 't.c'],
  de: ['bzw', 'ca', 'usw', 'z.b', 'nr', 'str'], fr: ['m', 'mme', 'mlle', 'env'], es: ['sr', 'sra', 'ud', 'uds', 'pág'], it: ['sig', 'dott', 'ecc'], pt: ['sr', 'sra', 'pág'], ru: ['г', 'ул', 'т.д', 'т.е', 'др'],
};

const isSpace = c => c === ' ' || c === '\n' || c === '\t' || c === '\r' || c === ' ' || c === '　' || c === '‏' || c === '‎';
const isDigit = c => c >= '0' && c <= '9';

function abbrSet(locale) { const base = String(locale || '').split('-')[0].toLowerCase(); return new Set([...(ABBR['*']), ...(ABBR[base] || [])]); }

// Ozgun metinde cumle araliklarini bulur: [{start,end}] (bosluklar araliga dahil edilmez)
function sentenceSpans(text, locale) {
  const abbr = abbrSet(locale); const spans = []; let start = 0; const n = text.length;
  const push = end => { let s = start, e = end; while (s < e && isSpace(text[s])) s++; while (e > s && isSpace(text[e - 1])) e--; if (e > s) spans.push({ start: s, end: e }); start = end; };
  for (let i = 0; i < n; i++) {
    const c = text[i];
    if (c === '\n' && text[i + 1] === '\n') { push(i); continue; }
    if (!TERMINATORS.includes(c)) continue;
    let j = i + 1; while (j < n && TERMINATORS.includes(text[j])) j++;          // "?!", "..." gibi diziler
    while (j < n && CLOSERS.includes(text[j])) j++;                               // kapanis tirnak/parantez
    const atEnd = j >= n; const nextSpace = !atEnd && isSpace(text[j]);
    if (!atEnd && !nextSpace && !CJK_TERMINATORS.includes(c)) continue;         // "3.14", "a.b", "example.com" -> bolme
    if (c === '.') {
      // Nokta: kelimeyi (bosluklar arasi) incele. URL/e-posta/ondalik icindeki noktalar yukarida elendi (ardindan bosluk yok).
      let ws = i; while (ws > 0 && !isSpace(text[ws - 1])) ws--;
      const word = text.slice(ws, i);                                             // noktadan onceki kisim
      const bare = word.replace(/^[("'“‘«\[]+/, '').toLowerCase();
      if (abbr.has(bare)) { if (!atEnd) continue; }                               // kisaltma: metin sonu degilse bolme
      else if (bare.length === 1 && /\p{Lu}/u.test(word.slice(-1)) && !atEnd) continue; // "A. Yilmaz" bas harf
      else if (bare && [...bare].every(isDigit) && !atEnd) { let k = j; while (k < n && isSpace(text[k])) k++; if (k < n && /\p{Ll}/u.test(text[k])) continue; } // "5. madde"
    }
    push(j); i = j - 1;
  }
  push(n);
  return spans;
}

// Bir araligi, ayiricilara gore (ayirici parcanin sonunda kalir) alt araliklara boler
function splitBy(text, span, isBreakAfter) {
  const out = []; let s = span.start;
  for (let i = span.start; i < span.end; i++) if (isBreakAfter(i)) { out.push({ start: s, end: i + 1 }); s = i + 1; }
  if (s < span.end) out.push({ start: s, end: span.end });
  return out;
}
const trim = (text, sp) => { let s = sp.start, e = sp.end; while (s < e && isSpace(text[s])) s++; while (e > s && isSpace(text[e - 1])) e--; return { ...sp, start: s, end: e }; };

// Kelime ici bolme (son care): grapheme kumesini (emoji, birlesik isaret) bolmez
function hardSplit(text, sp, max) {
  const out = []; let seg;
  try { seg = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text.slice(sp.start, sp.end))].map(x => x.segment); } catch (e) { seg = Array.from(text.slice(sp.start, sp.end)); }
  let s = sp.start, len = 0, pos = sp.start;
  for (const g of seg) { if (len + g.length > max && len > 0) { out.push({ start: s, end: pos, boundary: 'hard' }); s = pos; len = 0; } len += g.length; pos += g.length; }
  if (pos > s) out.push({ start: s, end: pos, boundary: 'hard' });
  return out;
}

// Parcalari max uzunluga sigacak sekilde acgozlu birlestirir (aralik ozgun metinden; aradaki bosluk dahil)
function pack(text, pieces, max, boundary) {
  const out = []; let cur = null;
  for (const p0 of pieces) { const p = trim(text, p0); if (p.end <= p.start) continue;
    if (cur && p.end - cur.start <= max) { cur.end = p.end; continue; }
    if (cur) out.push(cur); cur = { start: p.start, end: p.end, boundary: p.boundary || boundary }; }
  if (cur) out.push(cur);
  return out;
}

function planChunks(text, { locale = 'en', maxLen = DEFAULT_MAX, maxChunks = MAX_CHUNKS, onOversizeToken = 'split' } = {}) {
  if (typeof text !== 'string') return { ok: false, code: 'CHUNK_TEXT_INVALID', chunks: [], warnings: [] };
  if (!Number.isInteger(maxLen) || maxLen < MIN_MAX || maxLen > MAX_MAX) return { ok: false, code: 'CHUNK_MAXLEN_INVALID', chunks: [], warnings: [] };
  const warnings = []; let pieces = [];
  for (const s of sentenceSpans(text, locale)) {
    if (s.end - s.start <= maxLen) { pieces.push({ ...s, boundary: 'sentence' }); continue; }
    // Cumle uzun: once yan cumle ayiricilari
    const clauses = splitBy(text, s, i => CLAUSE.includes(text[i]) && (i + 1 >= s.end || isSpace(text[i + 1]) || '、，；'.includes(text[i]))).map(c => trim(text, c));
    for (const c of pack(text, clauses, maxLen, 'clause')) {
      if (c.end - c.start <= maxLen) { pieces.push(c); continue; }
      // Yan cumle de uzun: bosluklardan
      const words = splitBy(text, c, i => isSpace(text[i])).map(w => trim(text, w)).filter(w => w.end > w.start);
      const sized = [];
      for (const w of words) {
        if (w.end - w.start <= maxLen) { sized.push({ ...w, boundary: 'space' }); continue; }
        if (onOversizeToken === 'error') return { ok: false, code: 'CHUNK_TOKEN_TOO_LONG', chunks: [], warnings: [{ code: 'CHUNK_TOKEN_TOO_LONG', start: w.start, end: w.end }] };
        warnings.push({ code: 'CHUNK_HARD_SPLIT', start: w.start, end: w.end, length: w.end - w.start });
        sized.push(...hardSplit(text, w, maxLen));
      }
      // Sert bolunmus parcalar birlestirilmez (metadata korunur); digerleri bosluk sinirinda paketlenir
      let run = [];
      const flush = () => { if (run.length) { pieces.push(...pack(text, run, maxLen, 'space')); run = []; } };
      for (const w of sized) { if (w.boundary === 'hard') { flush(); pieces.push(w); } else run.push(w); }
      flush();
    }
  }
  // Kisa cumleleri (sinir icinde) birlestir: yalniz 'sentence' sinirli komsular
  const merged = [];
  for (const p of pieces) { const last = merged[merged.length - 1];
    if (last && last.boundary === 'sentence' && p.boundary === 'sentence' && p.end - last.start <= maxLen && !/\n\s*\n/.test(text.slice(last.end, p.start))) last.end = p.end; else merged.push({ ...p }); }
  if (merged.length > maxChunks) return { ok: false, code: 'CHUNK_LIMIT_EXCEEDED', chunks: [], warnings, needed: merged.length, maxChunks };
  const chunks = merged.map((p, index) => ({ index, start: p.start, end: p.end, text: text.slice(p.start, p.end), boundary: p.boundary, length: p.end - p.start }));
  // Degismez: bosluk disindaki her karakter tam olarak bir parcada (sessiz kirpma yok)
  const covered = chunks.reduce((a, c) => a + c.text.replace(/\s/gu, '').length, 0); const total = text.replace(/\s/gu, '').length;
  let ordered = true; for (let i = 1; i < chunks.length; i++) if (chunks[i].start < chunks[i - 1].end) ordered = false;
  if (covered !== total || !ordered || chunks.some(c => !c.text.trim() || c.length > maxLen)) return { ok: false, code: 'CHUNK_INVARIANT_FAILED', chunks: [], warnings };
  return { ok: true, version: CHUNKER_VERSION, locale, maxLen, totalChars: text.length, chunks, warnings, complete: true };
}

// Konusma/anahtar icin normalize metin (kullanici metni degismez; bu ayri bir turevdir)
const normalizeForSpeech = text => String(text == null ? '' : text).normalize('NFC').replace(/[‎‏­]/g, '').replace(/\s+/gu, ' ').trim();

module.exports = { CHUNKER_VERSION, DEFAULT_MAX, MIN_MAX, MAX_MAX, MAX_CHUNKS, planChunks, sentenceSpans, normalizeForSpeech };
