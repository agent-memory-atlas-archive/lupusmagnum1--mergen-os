// Mergen OS - Cok dilli altyazi (vizyon #1, kullanici onayi 2026-11). Ingilizce SRT -> ES/PT/DE/FR/HI/AR/JA/TR.
// Ceviri secili dil modeliyle (services/core/llm.js `chat`) yapilir. Satir numaralari ve zaman damgalari BIREBIR korunur; modele yalniz metin gider
// ve yalniz metin geri alinir. Parca parca calisir; her parca dogrulanir (ayni anahtarlar, bos olmayan metin, SRT bozan icerik yok), bir kez
// yeniden denenir. Sonunda uretilen SRT yeniden ayristirilir: numara/zaman dizisi girisle ayni degilse O DIL basarisiz sayilir, dosya yazilmaz.
// Ag/yukleme YOK: YouTube'a yukleme youtube_publish (onayli yayin) ya da youtube_captions_upload (dis risk, onay kuyrugu) ile yapilir.
'use strict';
const fs = require('fs');
const path = require('path');

// YouTube parca adi (snippet.name) icin yerel ad; anahtar = BCP-47 dil kodu (snippet.language)
const LANGS = Object.freeze({ en: 'English', es: 'Español', pt: 'Português', de: 'Deutsch', fr: 'Français', hi: 'हिन्दी', ar: 'العربية', ja: '日本語', tr: 'Türkçe' });
const TARGETS = Object.freeze(['es', 'pt', 'de', 'fr', 'hi', 'ar', 'ja', 'tr']);
const PROMPT_NAMES = Object.freeze({ es: 'Spanish', pt: 'Portuguese (Brazil)', de: 'German', fr: 'French', hi: 'Hindi', ar: 'Arabic', ja: 'Japanese', tr: 'Turkish', en: 'English' });
const LIMITS = Object.freeze({ chunkCues: 40, chunkChars: 6000, maxCues: 4000, retries: 1 });
const TIME = /^(\d{2}:\d{2}:\d{2}[,.]\d{3}) --> (\d{2}:\d{2}:\d{2}[,.]\d{3})(.*)$/;
const fail = (code, extra) => Object.assign(new Error(code), { code }, extra || {});

// SRT -> [{ n, time, lines[] }]. Sikidir: bozuk blok hata verir (sessizce atlanmaz).
function parseSrt(text) {
  const t = String(text || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n').trim();
  if (!t) throw fail('SRT_EMPTY');
  const cues = [];
  for (const block of t.split(/\n[ \t]*\n+/)) {
    const ls = block.split('\n'); const n = ls[0].trim();
    if (!/^\d+$/.test(n)) throw fail('SRT_BAD_INDEX', { at: cues.length + 1 });
    if (!TIME.test((ls[1] || '').trim())) throw fail('SRT_BAD_TIME', { at: n });
    const lines = ls.slice(2).map(s => s.trimEnd()).filter(s => s.trim() !== '');
    if (!lines.length) throw fail('SRT_EMPTY_TEXT', { at: n });
    cues.push({ n, time: ls[1].trim(), lines });
    if (cues.length > LIMITS.maxCues) throw fail('SRT_TOO_LONG');
  }
  return cues;
}
const buildSrt = cues => cues.map(c => `${c.n}\n${c.time}\n${c.lines.join('\n')}`).join('\n\n') + '\n';
// Iki SRT ayni iskelette mi: ayni blok sayisi, ayni numara ve zaman dizisi
function sameStructure(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  return a.every((c, i) => c.n === b[i].n && c.time === b[i].time && b[i].lines.length > 0);
}

function chunks(cues) {
  const out = []; let cur = [], chars = 0;
  for (const c of cues) { const len = c.lines.join('\n').length;
    if (cur.length && (cur.length >= LIMITS.chunkCues || chars + len > LIMITS.chunkChars)) { out.push(cur); cur = []; chars = 0; }
    cur.push(c); chars += len; }
  if (cur.length) out.push(cur);
  return out;
}
function extractJson(t) {
  t = String(t || '').replace(/```(?:json)?/g, ''); const st = t.indexOf('{'); const en = t.lastIndexOf('}');
  if (st < 0 || en <= st) throw fail('CAPTION_JSON_MISSING');
  return JSON.parse(t.slice(st, en + 1));
}
// Bir parcanin cevirisini dogrular; gecerliyse { n: [satirlar] } dondurur
function checkChunk(part, obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw fail('CAPTION_JSON_SHAPE');
  const keys = Object.keys(obj); const want = part.map(c => c.n);
  if (keys.length !== want.length || !want.every(k => Object.prototype.hasOwnProperty.call(obj, k))) throw fail('CAPTION_KEYS_MISMATCH');
  const out = {};
  for (const k of want) {
    const v = obj[k]; if (typeof v !== 'string') throw fail('CAPTION_TEXT_NOT_STRING', { at: k });
    if (/-->/.test(v)) throw fail('CAPTION_TEXT_HAS_TIMESTAMP', { at: k });
    const lines = v.replace(/\r\n?/g, '\n').split('\n').map(s => s.trim()).filter(Boolean);
    if (!lines.length) throw fail('CAPTION_TEXT_EMPTY', { at: k });
    if (lines.every(l => /^\d+$/.test(l))) throw fail('CAPTION_TEXT_NUMERIC', { at: k });   // yalniz sayi: numara satiri sanilir
    out[k] = lines.slice(0, 3);
  }
  return out;
}

// Tek dil: cues (parseSrt ciktisi) -> ceviri SRT metni. Hata: CAPTION_* kodu.
async function translateCues(cues, lang, { llm } = {}) {
  if (!TARGETS.includes(lang)) throw fail('CAPTION_LANG_UNSUPPORTED');
  if (!llm || typeof llm.chat !== 'function') throw fail('CAPTION_LLM_MISSING');
  const name = PROMPT_NAMES[lang]; const done = {}; let calls = 0;
  const system = `You translate video subtitles from English to ${name}. Translate ONLY the text values. Keep every key exactly as given. ` +
    'Keep line breaks (\\n) where natural, at most 2 lines per entry, short enough to read. Do not merge or split entries, do not add notes. ' +
    'Keep names, numbers, units and dates accurate. Output ONE valid JSON object only, no markdown, no commentary.';
  for (const part of chunks(cues)) {
    const payload = {}; for (const c of part) payload[c.n] = c.lines.join('\n');
    let last = null, ok = null;
    for (let k = 0; k <= LIMITS.retries && !ok; k++) {
      calls++;
      try {
        const r = await llm.chat({ system, messages: [{ role: 'user', content: (k ? 'Your previous answer was invalid (keys must match exactly; every value a non-empty string). ' : '') + 'Translate the values to ' + name + ':\n' + JSON.stringify(payload) }] });
        ok = checkChunk(part, extractJson(r && r.text));
      } catch (e) { last = e; }
    }
    if (!ok) throw fail(last && /^CAPTION_|^SRT_/.test(last.code || '') ? last.code : 'CAPTION_CHUNK_FAILED', { detail: last ? String(last.message).slice(0, 120) : null });
    Object.assign(done, ok);
  }
  const out = cues.map(c => ({ n: c.n, time: c.time, lines: done[c.n] }));
  const text = buildSrt(out);
  let back; try { back = parseSrt(text); } catch (e) { throw fail('CAPTION_STRUCTURE_MISMATCH'); }
  if (!sameStructure(cues, back)) throw fail('CAPTION_STRUCTURE_MISMATCH');
  return { text, cues: back.length, calls };
}

// Birden cok dil: her dil ayri; biri basarisiz olsa digerleri surer.
async function translateSrt(srtText, langs, { llm } = {}) {
  const cues = parseSrt(srtText);
  const list = [...new Set((Array.isArray(langs) && langs.length ? langs : TARGETS).map(x => String(x).toLowerCase().trim()))];
  const ok = {}, failed = [];
  for (const lang of list) {
    if (!TARGETS.includes(lang)) { failed.push({ lang, reason: 'CAPTION_LANG_UNSUPPORTED' }); continue; }
    try { ok[lang] = (await translateCues(cues, lang, { llm })).text; } catch (e) { failed.push({ lang, reason: e.code || 'CAPTION_FAILED' }); }
  }
  return { cues: cues.length, ok, failed };
}

const fileFor = (dir, lang) => path.join(dir, `captions.${lang}.srt`);
// captions.srt (Ingilizce) yanina captions.<dil>.srt yazar. Yazma gecici dosya + yeniden adlandirma ile; basarisiz dil dosyasi yazilmaz.
async function translateFile(srtPath, langs, { llm } = {}) {
  if (!fs.existsSync(srtPath)) throw fail('CAPTION_SOURCE_MISSING');
  const r = await translateSrt(fs.readFileSync(srtPath, 'utf8'), langs, { llm });
  const dir = path.dirname(srtPath); const written = [];
  for (const [lang, text] of Object.entries(r.ok)) {
    const f = fileFor(dir, lang); const tmp = f + '.tmp-' + process.pid;
    fs.writeFileSync(tmp, text, 'utf8'); fs.renameSync(tmp, f); written.push({ lang, file: path.basename(f) });
  }
  return { cues: r.cues, written, failed: r.failed };
}

// Klasordeki altyazi parcalari: Ingilizce (captions.srt) + gecerli ceviriler. Yalniz yapisi Ingilizceyle ayni olanlar listelenir.
function tracks(dir) {
  const base = path.join(dir, 'captions.srt'); if (!fs.existsSync(base)) return [];
  const out = [{ lang: 'en', name: LANGS.en, file: base }]; let ref = null;
  try { ref = parseSrt(fs.readFileSync(base, 'utf8')); } catch (e) { return out; }
  for (const lang of TARGETS) { const f = fileFor(dir, lang); if (!fs.existsSync(f)) continue;
    try { if (sameStructure(ref, parseSrt(fs.readFileSync(f, 'utf8')))) out.push({ lang, name: LANGS[lang], file: f }); } catch (e) {} }
  return out;
}
// youtube.uploadCaptions(videoId, file, slot, lang, name) ile butun parcalari yukler. Cagiran onay kapisindan gecmis olmalidir
// (youtube_publish onayi ya da youtube_captions_upload onay kuyrugu). Bir dil hata verirse digerleri surer.
async function uploadTracks(youtube, videoId, dir, slot, { langs = null } = {}) {
  const want = Array.isArray(langs) && langs.length ? new Set(langs.map(x => String(x).toLowerCase())) : null;
  const done = [], failed = [];
  for (const t of tracks(dir)) { if (want && !want.has(t.lang)) continue;
    try { await youtube.uploadCaptions(videoId, t.file, slot, t.lang, t.name); done.push(t.lang); } catch (e) { failed.push({ lang: t.lang, reason: String(e.message || e).slice(0, 120) }); } }
  return { done, failed };
}

module.exports = { LANGS, TARGETS, LIMITS, parseSrt, buildSrt, sameStructure, checkChunk, translateCues, translateSrt, translateFile, tracks, uploadTracks, fileFor };
