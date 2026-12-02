#!/usr/bin/env node
// Mergen OS - 12 dil ceviri kapsami denetimi (i18n-coverage/1). Kullanici karari 2026-11-06: "12 dil cevirisi HUD'un ve Mergen'in her yeri ve mobil icin".
// Salt-okunur: hicbir dosyayi degistirmez. Her HUD sayfasinin GORUNEN metinlerini (metin dugumleri + title/placeholder/aria-label) cikarir ve
// sayfanin kaynak diline gore ceviri sozlugunde karsiligi olup olmadigini dil dil sayar:
//   - <html lang="tr"> sayfalar: hud-i18n-pages.js [tr, en] ciftleri + hud-i18n-pages-<dil>.js (anahtar = cift sirasi)
//   - diger sayfalar (kaynak Ingilizce): hud-i18n.js ROWS [en, tr, es, ...] + hud-i18n-tr.js (Turkcesi)
//   - kendi sozlugu olan sayfalar (m.html -> m-i18n.js, welcome.html -> welcome-i18n.js): o sozluk de sayilir (varsa)
// Sinir: JavaScript ile sonradan uretilen metinler (textContent/innerHTML sablonlari) yalniz basit dizgi sabitlerinden yaklasik sayilir.
// Kullanim: node scripts/i18n-coverage.js [--json <dosya>] [--page <ad.html>] [--missing <dil>]
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const HUD = path.join(ROOT, 'apps', 'hud'); const AS = path.join(HUD, 'assets');
const LANGS = ['en', 'tr', 'es', 'fr', 'de', 'it', 'pt', 'ru', 'ar', 'ja', 'ko', 'zh-CN'];

const tryReq = p => { try { return require(p); } catch (e) { return null; } };
const I = require(path.join(AS, 'hud-i18n.js'));
const norm = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().toLocaleLowerCase('tr');   // I.norm dil kodu normallestirir, metin degil
const PAIRS = tryReq(path.join(AS, 'hud-i18n-pages.js')) || [];
const PAGE_L10N = {}; for (const l of LANGS) if (!['en', 'tr'].includes(l)) PAGE_L10N[l] = tryReq(path.join(AS, `hud-i18n-pages-${l}.js`)) || {};
const TR_ROWS = ((tryReq(path.join(AS, 'hud-i18n-tr.js')) || {}).ROWS) || [];

// Ingilizce kaynakli metin -> dil -> var mi
const enIndex = new Map();
const addEn = (en, lang, v) => { if (!en || !v) return; const k = norm(en); if (!enIndex.has(k)) enIndex.set(k, new Set(['en'])); enIndex.get(k).add(lang); };
for (const r of I.ROWS || []) { if (!Array.isArray(r) || !r[0]) continue; LANGS.forEach((l, i) => addEn(r[0], l, r[i])); }
for (const r of TR_ROWS) { if (Array.isArray(r) && r[0] && r[1]) addEn(r[0], 'tr', r[1]); }
// Turkce kaynakli metin -> dil -> var mi
const trIndex = new Map();
for (const r of I.ROWS || []) { if (!Array.isArray(r) || !r[1]) continue; const k = norm(r[1]); const set = trIndex.get(k) || new Set(['tr']); LANGS.forEach((l, i) => { if (r[i]) set.add(l); }); trIndex.set(k, set); }   // Turkce metin ana tablonun tr sutununda da aranir
PAIRS.forEach((p, i) => { if (!Array.isArray(p) || !p[0]) return; const k = norm(p[0]); const set = trIndex.get(k) || new Set(['tr']); if (p[1]) set.add('en'); for (const l of Object.keys(PAGE_L10N)) if (PAGE_L10N[l][i]) set.add(l); trIndex.set(k, set); });

// Kendi sozlugu olan sayfalar (satir bicimi hud-i18n ROWS ile ayni)
const OWN = { 'welcome.html': 'welcome-i18n.js' };
function ownIndex(file) { const m = tryReq(path.join(AS, file)); const rows = m && (m.ROWS || (Array.isArray(m) ? m : null)); if (!rows) return null;
  const ix = new Map(); for (const r of rows) { if (!Array.isArray(r) || !r[0]) continue; const set = new Set(); LANGS.forEach((l, i) => { if (r[i]) set.add(l); }); ix.set(norm(r[0]), set); } return ix; }

const SKIP = /^[\s\d.,:;!?%/+\-–—()·•→←↺✓✗×#@*'"`|<>=\[\]{}&]*$/;
function texts(html) {
  const out = new Set();
  const body = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  for (const m of body.matchAll(/\s(?:title|placeholder|aria-label|alt)="([^"]{2,})"/g)) out.add(m[1]);
  for (const t of body.replace(/<[^>]+>/g, '\n').split('\n')) { const s = t.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim(); if (s.length >= 2 && !SKIP.test(s) && /\p{L}{2}/u.test(s)) out.add(s); }
  // basit dizgi sabitleri: textContent = '...' / ("...")
  const scripts = [...html.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]).join('\n');
  for (const m of scripts.matchAll(/(?:textContent|innerText|placeholder|title)\s*=\s*(['"])([^'"\n]{3,120})\1/g)) if (/\p{L}{3}/u.test(m[2]) && !/[${}]/.test(m[2])) out.add(m[2]);
  return [...out];
}

function pageReport(file) {
  const html = fs.readFileSync(path.join(HUD, file), 'utf8');
  const src = (html.match(/<html[^>]*\blang="([^"]+)"/i) || [])[1] || 'en';
  const loadsI18n = /hud-surface\.js|hud-i18n\.js/.test(html) || !!OWN[file];
  const own = OWN[file] ? ownIndex(OWN[file]) : null;
  const ix = src === 'tr' ? trIndex : enIndex; const list = texts(html);
  const missing = {}; for (const l of LANGS) missing[l] = [];
  for (const s of list) { const k = norm(s); const have = (own && own.get(k)) || ix.get(k) || new Set([src]);
    for (const l of LANGS) if (l !== src && !have.has(l)) missing[l].push(s); }
  const miss = {}; for (const l of LANGS) miss[l] = missing[l].length;
  return { file, source: src, loadsI18n, ownDict: OWN[file] && !!own ? OWN[file] : null, strings: list.length, missing: miss, missingTexts: missing };
}

function run({ page = null } = {}) {
  const files = fs.readdirSync(HUD).filter(f => f.endsWith('.html') && (!page || f === page)).sort();
  const pages = files.map(pageReport);
  const totals = {}; for (const l of LANGS) totals[l] = pages.reduce((n, p) => n + p.missing[l], 0);
  const strings = pages.reduce((n, p) => n + p.strings, 0);
  return { version: 'i18n-coverage/1', at: new Date().toISOString(), pages: pages.length, strings, notLoadingI18n: pages.filter(p => !p.loadsI18n).map(p => p.file), missingTotals: totals, detail: pages };
}

if (require.main === module) {
  const a = process.argv.slice(2); const opt = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : null; };
  const r = run({ page: opt('--page') });
  if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify(r, null, 1));
  const ml = opt('--missing');
  if (ml) { for (const p of r.detail) if (p.missingTexts[ml] && p.missingTexts[ml].length) console.log(`== ${p.file} (${p.missingTexts[ml].length})\n` + p.missingTexts[ml].map(s => '  ' + s).join('\n')); }
  else {
    console.log(`Sayfa ${r.pages} · metin ${r.strings} · ceviri sistemini yuklemeyen: ${r.notLoadingI18n.join(', ') || 'yok'}`);
    console.log('Eksik (dil: metin sayisi): ' + Object.entries(r.missingTotals).map(([l, n]) => `${l} ${n}`).join(' · '));
    for (const p of r.detail.sort((x, y) => Math.max(...Object.values(y.missing)) - Math.max(...Object.values(x.missing)))) {
      const worst = Math.max(...Object.values(p.missing)); if (!worst) continue;
      console.log(`${p.file.padEnd(22)} kaynak ${p.source} · ${String(p.strings).padStart(4)} metin · en kotu dilde ${worst} eksik${p.loadsI18n ? '' : ' · CEVIRI YUKLENMIYOR'}`);
    }
  }
}
module.exports = { run, texts, pageReport, LANGS };
