// Mergen OS - Videoda kaynakca (vizyon #2, kullanici onayi 2026-11). SAF yardimcilar: ag, LLM, DB yazimi yok.
// 1) Uzun video hattinin `sources` asamasinda toplanan kaynaklar (longform-pipeline.js stage_sources -> pipeline_jobs.data.sources,
//    ayrica provenance.json) YouTube aciklamasina "Sources:" bolumu olarak tasinir.
// 2) Senaryodaki olgu iddialari (sayi, tarih, ozel ad) kaynak metinleriyle (baslik, adres, varsa ozet/alinti) karsilastirilir; hicbiriyle
//    eslesmeyenler kalite kapisina (creator/quality-gate.js) UYARI olarak gider. Engellemez: kaynak basliklari kisa oldugundan eslesmeme
//    "yanlis" demek degildir, "yayin oncesi bak" demektir.
'use strict';
const fs = require('fs');
const path = require('path');

const LIMITS = Object.freeze({ sources: 15, blockChars: 1200, claims: 40, shown: 5 });
const TEXT_FIELDS = ['title', 'url', 'text', 'excerpt', 'snippet', 'summary', 'notes', 'facts', 'quote'];
const STOP = new Set(('i a an the and but or nor so yet if when while as at in on of to for from by with into onto over under after before this that these those it its ' +
  'we you he she they our your their his her my me us them there here what which who whom whose why how then than also just only now today tomorrow yesterday ' +
  'january february march april may june july august september october november december monday tuesday wednesday thursday friday saturday sunday ' +
  'chapter part step first second third next finally imagine picture think look meet let lets').split(/\s+/));
const SECTION = /(^|\n)\s*Sources:?\s*\n/i;

const clean = s => String(s == null ? '' : s).replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
// Aciklama bolumu: "Sources:\n- Baslik (adres)". Ayni adres bir kez; en cok 15 kaynak / 1200 karakter.
function sourcesBlock(sources) {
  const seen = new Set(); const lines = [];
  for (const s of Array.isArray(sources) ? sources : []) {
    if (!s || typeof s !== 'object') continue; const url = clean(s.url); const title = clean(s.title).slice(0, 160);
    if (!/^https?:\/\/\S+$/i.test(url) || seen.has(url)) continue; seen.add(url);
    const line = `- ${title && title !== url.replace(/^https?:\/\//i, '') ? title + ' ' : ''}(${url})`;
    if (lines.join('\n').length + line.length > LIMITS.blockChars || lines.length >= LIMITS.sources) break;
    lines.push(line);
  }
  return lines.length ? 'Sources:\n' + lines.join('\n') : '';
}
// Aciklamada zaten "Sources" bolumu varsa ikinci kez eklenmez.
function withSources(description, sources) {
  const d = String(description || ''); const b = sourcesBlock(sources);
  if (!b || SECTION.test(d)) return d;
  return d + (d ? '\n\n' : '') + b;
}
// Icerik kaydindan kaynaklar: storyboard._pipeline -> pipeline_jobs.data.sources; yoksa video klasorundeki provenance.json.
function sourcesForContent(ct, db) {
  if (!ct) return [];
  try { const sb = JSON.parse(ct.storyboard || '{}'); const jid = Number(sb && sb._pipeline);
    if (db && jid > 0) { const row = db.prepare('SELECT data FROM pipeline_jobs WHERE id=?').get(jid); const d = row ? JSON.parse(row.data || '{}') : null; if (d && Array.isArray(d.sources) && d.sources.length) return d.sources; } } catch (e) {}
  try { if (ct.video_url) { const f = path.join(path.dirname(ct.video_url), 'provenance.json'); if (fs.existsSync(f)) { const p = JSON.parse(fs.readFileSync(f, 'utf8')); if (Array.isArray(p.sources)) return p.sources; } } } catch (e) {}
  return [];
}

// ---- Olgu iddiasi cikarma ve eslestirme
const NUM = /(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(\s?%)?/g;
const normNum = s => String(s).replace(/,(?=\d{3}\b)/g, '');
function numbersIn(text) {
  const out = []; let m; NUM.lastIndex = 0; const t = String(text || '');
  while ((m = NUM.exec(t))) { const v = normNum(m[1]); const pct = !!m[2]; const n = Number(v);
    // Kucuk duz sayilar ("3 reasons") olgu sayilmaz; yuzde, ondalik ve 11+ sayilir (yillar dahil)
    if (!pct && !/\./.test(v) && n <= 10) continue; out.push({ kind: /^(1[5-9]|20)\d{2}$/.test(v) && !pct ? 'date' : 'number', text: m[0].trim(), key: v }); }
  return out;
}
const WORD = /^[\p{Lu}][\p{L}\p{N}'’.-]*$/u;
function properNouns(text) {
  const out = [];
  for (const sent of String(text || '').split(/(?<=[.!?…])\s+|\n+/)) {
    const words = sent.split(/\s+/).map(w => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(Boolean);
    let run = [], start = -1;
    const flush = () => {
      if (run.length) { let r = run.slice(), s0 = start;
        while (r.length && STOP.has(r[0].toLowerCase())) { r.shift(); s0++; }
        while (r.length && STOP.has(r[r.length - 1].toLowerCase())) r.pop();
        // Cumle basindaki tek buyuk harfli sozcuk belirsizdir (her cumle buyuk harfle baslar): yalniz kisaltma (NASA) sayilir
        if (r.length && !(s0 === 0 && r.length === 1 && !/^[\p{Lu}\d]{2,}$/u.test(r[0]))) out.push({ kind: 'name', text: r.join(' '), key: r.join(' ').toLowerCase() }); }
      run = []; start = -1; };
    words.forEach((w, i) => { if (WORD.test(w) && !/^\d/.test(w)) { if (!run.length) start = i; run.push(w.replace(/[’']s$/u, '')); } else flush(); });
    flush();
  }
  return out;
}
// Senaryodaki olgu iddialari (tekil, en cok 40)
function extractClaims(text) {
  const seen = new Set(); const out = [];
  for (const c of [...numbersIn(text), ...properNouns(text)]) { const k = c.kind[0] + ':' + c.key; if (seen.has(k)) continue; seen.add(k); out.push(c); if (out.length >= LIMITS.claims) break; }
  return out;
}
function corpusOf(sources) {
  const raw = (Array.isArray(sources) ? sources : []).map(s => (s && typeof s === 'object') ? TEXT_FIELDS.map(f => (s[f] == null ? '' : typeof s[f] === 'string' ? s[f] : JSON.stringify(s[f]))).join(' ') : String(s || '')).join(' \n ');
  const flat = ' ' + raw.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
  return { flat, words: new Set(flat.trim().split(' ')), numbers: new Set((raw.match(/\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g) || []).map(normNum)) };
}
function matches(claim, corpus) {
  if (claim.kind !== 'name') return corpus.numbers.has(claim.key);
  const k = claim.key.replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); if (!k) return true;
  if (corpus.flat.includes(' ' + k + ' ')) return true;
  const ws = k.split(' ').filter(w => w.length >= 3); return ws.length > 0 && ws.every(w => corpus.words.has(w));
}
// { claims, unmatched } — kaynak yoksa her iddia eslesmemis sayilir
function checkClaims(script, sources) {
  const claims = extractClaims(script); const corpus = corpusOf(sources);
  return { claims: claims.length, unmatched: claims.filter(c => !matches(c, corpus)) };
}
// Kullanici karari 2026-11-06: kaynak kayitlarinda cogu kez yalniz baslik + adres var; o zaman neredeyse her iddia "eslesmedi" olur
// ve uyari gurultuye doner. Esleme yalniz kaynaklarin govde metni (baslik/adres disi) en az BODY_MIN karakterse yapilir.
const BODY_FIELDS = TEXT_FIELDS.filter(f => f !== 'title' && f !== 'url'); const BODY_MIN = 200;
function bodyChars(sources) { return (Array.isArray(sources) ? sources : []).reduce((n, s) => n + (s && typeof s === 'object' ? BODY_FIELDS.reduce((m, f) => m + (s[f] == null ? 0 : (typeof s[f] === 'string' ? s[f] : JSON.stringify(s[f])).length), 0) : 0), 0); }
const canCheck = sources => bodyChars(sources) >= BODY_MIN;
// Kalite kapisi icin tek satirlik uyari (yoksa null; govde metni yoksa da null: denetlenemez)
function qcWarning(script, sources) {
  if (!canCheck(sources)) return null;
  const r = checkClaims(script, sources); if (!r.unmatched.length) return null;
  const shown = r.unmatched.slice(0, LIMITS.shown).map(c => c.text).join(', ');
  return { msg: `${r.unmatched.length}/${r.claims} olgu iddiasi (sayi, tarih, ozel ad) hicbir kaynak metniyle eslesmedi: ${shown}${r.unmatched.length > LIMITS.shown ? ', ...' : ''}. Yayin oncesi dogrulayin.`, items: r.unmatched.map(c => c.text) };
}

module.exports = { LIMITS, BODY_MIN, sourcesBlock, withSources, sourcesForContent, extractClaims, checkClaims, qcWarning, canCheck, bodyChars };
