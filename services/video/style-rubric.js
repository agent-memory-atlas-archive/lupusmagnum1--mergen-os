// Mergen OS - code_anim modelsiz kalite denetimi (video-rubric/1; docs/VIDEO-STYLE-LIBRARY-PLAN.md adim 5).
// Puanlama boyutlari marketplace/video-styles/rubric.json'dan (mg-styles-15 rubric.md'den uyarlanmis, MIT). Bu dosyadaki
// denetimler Mergen'in kendisidir ve modelsizdir: tuval, hareket var mi, sure, yazi/zemin kontrasti, yazi tasmasi.
// Yalniz okur; SVG'yi degistirmez, calistirmaz. Duzeltme turu code-anim.js'te (mevcut maxRetries; maliyet tavani gecerli).
'use strict';
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', '..', 'marketplace', 'video-styles', 'rubric.json');
const MIN_CONTRAST = 3;
const CHAR_W = 0.56;   // ortalama glif genisligi / font-size (sans-serif, kaba tahmin)

let rubricCache = null;
function rubric() {
  if (rubricCache) return rubricCache;
  try {
    const r = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    const ok = r && Array.isArray(r.checks) && r.source && /^[0-9a-f]{40}$/.test(String(r.source.commit || '')) && r.source.license === 'MIT';
    rubricCache = ok ? r : { checks: [], dimensions: [] };
  } catch (e) { rubricCache = { checks: [], dimensions: [] }; }
  return rubricCache;
}

function hexRgb(h) {
  let s = String(h || '').trim().toLowerCase();
  if (s === 'white') s = '#ffffff'; if (s === 'black') s = '#000000';
  if (/^#[0-9a-f]{3}$/.test(s)) s = '#' + s.slice(1).split('').map(c => c + c).join('');
  if (!/^#[0-9a-f]{6}$/.test(s)) return null;
  const n = parseInt(s.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255];
}
function lum(rgb) { const c = rgb.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
function contrast(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
function attr(tag, name) { const m = tag.match(new RegExp('\\s' + name + '\\s*=\\s*["\']([^"\']*)["\']', 'i')); return m ? m[1] : null; }
function secs(v) { const m = String(v).trim().match(/^([\d.]+)\s*(ms|s)?$/i); if (!m) return null; const n = parseFloat(m[1]); return (m[2] || 's').toLowerCase() === 'ms' ? n / 1000 : n; }

// Zemin rengi: --bg degiskeni > ilk tam tuval rect'i > verilen varsayilan
function bgOf(code, fallback) {
  const v = code.match(/--bg\s*:\s*(#[0-9a-fA-F]{3,6})/); if (v && hexRgb(v[1])) return v[1];
  const r = code.match(/<rect\b[^>]*width\s*=\s*["'](?:100%|1080|1920)["'][^>]*>/i); const f = r && attr(r[0], 'fill');
  if (f && hexRgb(f)) return f;
  return fallback;
}
// var(--x) cozumleme (yalniz kok degiskenleri)
function resolveColor(c, code) {
  const m = String(c || '').match(/var\(\s*(--[\w-]+)\s*\)/); if (!m) return c;
  const d = code.match(new RegExp(m[1].replace(/[-]/g, '\\-') + '\\s*:\\s*(#[0-9a-fA-F]{3,6})')); return d ? d[1] : null;
}

function check(code, { aspect = '9:16', duration = 6, bg = '#080c14' } = {}) {
  const s = String(code || '');
  const [W, H] = aspect === '16:9' ? [1920, 1080] : [1080, 1920];
  const failed = [], passed = [];
  const add = (id, ok, detail) => (ok ? passed.push(id) : failed.push({ id, detail }));

  const root = (s.match(/<svg\b[^>]*>/i) || [''])[0];
  const vb = attr(root, 'viewBox');
  add('canvas', vb && vb.trim().split(/[\s,]+/).map(Number).join(' ') === `0 0 ${W} ${H}`, `viewBox should be "0 0 ${W} ${H}", got "${vb || 'none'}"`);

  add('animated', /@keyframes\b/i.test(s) || /<animate(Transform|Motion)?\b/i.test(s) || /<set\b/i.test(s), 'no CSS @keyframes or SMIL animation found');

  const durs = [...s.matchAll(/\bdur\s*=\s*["']([^"']+)["']/gi)].map(m => secs(m[1]))
    .concat([...s.matchAll(/animation(?:-duration)?\s*:[^;"}]*?([\d.]+m?s)\b/gi)].map(m => secs(m[1]))).filter(x => x != null);
  const begins = [...s.matchAll(/\bbegin\s*=\s*["']([\d.]+m?s)["']/gi)].map(m => secs(m[1])).filter(x => x != null);
  const longest = Math.max(0, ...durs), lateStart = Math.max(0, ...begins);
  add('timing', longest <= duration + 0.05 && lateStart < duration, `longest motion ${longest}s / latest start ${lateStart}s for a ${duration}s scene`);

  const bgHex = bgOf(s, bg), bgRgb = hexRgb(resolveColor(bgHex, s)) || hexRgb(bg);
  const texts = [...s.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/gi)];
  const lowC = [], over = [];
  for (const m of texts) {
    const tag = m[0].match(/<text\b[^>]*>/i)[0];
    const content = m[1].replace(/<[^>]+>/g, '').replace(/&[a-z#0-9]+;/gi, 'x').trim();
    if (!content) continue;
    const fill = resolveColor(attr(tag, 'fill') || ((attr(tag, 'style') || '').match(/fill\s*:\s*([^;]+)/) || [])[1], s);
    const rgb = hexRgb(fill);
    if (rgb && bgRgb && contrast(rgb, bgRgb) < MIN_CONTRAST) lowC.push(content.slice(0, 30));
    const x = parseFloat(attr(tag, 'x')), fsz = parseFloat(attr(tag, 'font-size') || (((attr(tag, 'style') || '').match(/font-size\s*:\s*([\d.]+)/) || [])[1]));
    if (Number.isFinite(x) && Number.isFinite(fsz)) {
      const ls = parseFloat(attr(tag, 'letter-spacing')) || 0;
      const w = [...content].length * (fsz * CHAR_W + ls);
      const anchor = attr(tag, 'text-anchor') || 'start';
      const [l, r] = anchor === 'middle' ? [x - w / 2, x + w / 2] : anchor === 'end' ? [x - w, x] : [x, x + w];
      if (l < -2 || r > W + 2) over.push(content.slice(0, 30));
    }
  }
  add('contrast', !lowC.length, `low contrast text: ${lowC.join(' | ')}`);
  add('text_fit', !over.length, `text likely overflows the canvas: ${over.join(' | ')}`);

  // transform cakismasi: transform ozniteligiyle yerlestirilmis ogeye, transform canlandiran CSS animasyonu verilirse
  // CSS ozniteligi ezer ve oge (0,0)'a kayar (2026-11-09 Bauhaus orneginde goruldu).
  const kfT = new Set([...s.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*[^{}]*)\}/g)].filter(m => /transform\s*:/.test(m[2])).map(m => m[1]));
  const clsT = new Set();
  for (const m of s.matchAll(/\.([\w-]+)\s*\{([^{}]*)\}/g)) { const a = (m[2].match(/animation(?:-name)?\s*:\s*([^;}]+)/) || [])[1]; if (a && a.split(/[\s,]+/).some(w => kfT.has(w))) clsT.add(m[1]); }
  const clash = [];
  for (const m of s.matchAll(/<[a-zA-Z]+\b[^>]*>/g)) {
    const tag = m[0]; const tr = attr(tag, 'transform'), cl = attr(tag, 'class');
    if (tr && cl && cl.split(/\s+/).some(c => clsT.has(c))) clash.push(cl);
  }
  add('transform_conflict', !clash.length, `CSS transform animation overrides the transform attribute on class "${clash.join('", "')}"; put the position on an outer <g transform="..."> and animate an inner <g>`);

  const total = passed.length + failed.length;
  return { version: rubric().version || 'video-rubric/1', score: total ? Math.round((passed.length / total) * 100) / 100 : 0, passed, failed };
}

// Duzeltme turu icin modele gidecek kisa, somut mesaj (yalniz basarisiz denetimler)
function fixMessage(report) {
  if (!report || !report.failed || !report.failed.length) return '';
  return 'Your SVG passed security validation but failed these quality checks; fix only these, keep the concept and style: ' +
    report.failed.map(f => `[${f.id}] ${f.detail}`).join('; ') + '.';
}

module.exports = { check, fixMessage, rubric, contrast, hexRgb, MIN_CONTRAST };
