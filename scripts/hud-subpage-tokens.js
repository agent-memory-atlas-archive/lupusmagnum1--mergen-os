#!/usr/bin/env node
// Mergen OS - HUD alt sayfa renk belirtecleri (hud-subpage-tokens/1). Alt sayfalardaki sabit renkleri CSS degiskenlerine (--s-*) cevirir.
//   node scripts/hud-subpage-tokens.js --check    yalniz rapor
//   node scripts/hud-subpage-tokens.js --apply    cevir + hud-theme.css icindeki koyu/acik belirtec bloklarini yenile (yeniden calistirmak guvenlidir)
// Kurallar (ana HUD betigi scripts/hud-theme-tokens.js ile ayni):
//   - KOYU TEMA BIREBIR AYNI KALIR: belirtecin koyu degeri yerini aldigi rengin kendisidir; geri cozulen metin eskisiyle ayni degilse dosya yazilmaz.
//   - Kapsam: hud-theme.css yukleyen sayfalarin <style> bloklari ve HTML style="" oznitelikleri, hud-surface.css. <script> icindeki renkler kapsam disidir.
//   - Ad renkten turetilir (marka renkleri NAMED adlariyla, digerleri rol-hex): durum dosyasi yok, ayni renk her sayfada ayni belirtec.
//   - Acik degerler ana betigin kurallariyla (lightValue, OVERRIDES) uretilir.
'use strict';
const fs = require('fs');
const path = require('path');
const T = require('./hud-theme-tokens.js');
const HUD = path.resolve(__dirname, '..', 'apps', 'hud');
const THEME = path.join(HUD, 'assets', 'hud-theme.css');
const SURFACE = path.join(HUD, 'assets', 'hud-surface.css');
const BEGIN = '/* hud-subpage-tokens:begin (scripts/hud-subpage-tokens.js yazar; elle duzenlemeyin) */', END = '/* hud-subpage-tokens:end */';
const BY_NAME = new Map(Object.entries(T.NAMED).map(([k, n]) => [n, k]));

const hex = key => key.split(',').map(n => (+n).toString(16).padStart(2, '0')).join('');
function nameOf(key) { if (T.NAMED[key]) return T.NAMED[key]; const [r, g, b] = key.split(',').map(Number); return T.role(r, g, b) + '-' + hex(key); }
function keyOf(name) { if (BY_NAME.has(name)) return BY_NAME.get(name); const m = /-([0-9a-f]{6})$/.exec(name); return m ? [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16)).join(',') : null; }

// Bir CSS parcasindaki sabit renkleri belirtece cevirir; kullanilan adlari `used` kumesine ekler
function convertCss(css, used) {
  let out = '', last = 0;
  for (const l of T.literals(css)) { const n = nameOf(l.key); used.add(n); const v = 'var(--s-' + n + ')'; out += css.slice(last, l.index) + (l.alpha ? 'rgba(' + v + l.alpha + ')' : 'rgb(' + v + ')'); last = l.index + l.text.length; }
  return out + css.slice(last);
}
const resolveCss = css => css.replace(/rgba?\(var\(--s-([a-z0-9-]+)\)(,\s*[^)]*)?\)/g, (_, n, a) => (a ? 'rgba(' + keyOf(n) + a + ')' : 'rgb(' + keyOf(n) + ')'));
const canon = css => T.canon(css);

// HTML: <style> bloklari ve <script> disindaki style="" oznitelikleri
function convertHtml(html, used) {
  const parts = html.split(/(<script\b[\s\S]*?<\/script>)/i);
  return parts.map(p => (/^<script\b/i.test(p) ? p : p
    .replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_, a, css, b) => a + convertCss(css, used) + b)
    .replace(/(\sstyle=)(["'])([\s\S]*?)\2/gi, (_, a, q, css) => a + q + convertCss(css, used) + q))).join('');
}
const usedIn = text => { const s = new Set(); for (const m of String(text).matchAll(/var\(--s-([a-z0-9-]+)\)/g)) s.add(m[1]); return s; };

function pages() { return fs.readdirSync(HUD).filter(f => f.endsWith('.html')).map(f => path.join(HUD, f)).filter(f => /hud-theme\.css/.test(fs.readFileSync(f, 'utf8'))); }

function block(names) {
  const list = [...names].filter(keyOf).sort();
  return BEGIN + '\n:root{' + list.map(n => '--s-' + n + ':' + keyOf(n) + ';').join('') + '}\n' +
    'html[data-theme="light"]{' + list.map(n => '--s-' + n + ':' + T.lightValue(n, keyOf(n)) + ';').join('') + '}\n' + END;
}

function run({ apply = false, log = console.log } = {}) {
  const files = [...pages(), SURFACE]; const used = new Set(); const writes = []; let before = 0, after = 0, bad = [];
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8'); const isCss = f.endsWith('.css');
    const local = new Set(); const next = isCss ? convertCss(src, local) : convertHtml(src, local);
    for (const n of usedIn(next)) used.add(n);
    const n0 = (src.match(/var\(--s-/g) || []).length, n1 = (next.match(/var\(--s-/g) || []).length; before += n1 - n0;
    if (canon(resolveCss(next)) !== canon(resolveCss(src))) bad.push(path.basename(f));
    else if (next !== src) writes.push([f, next]);
    after += (isCss ? T.literals(next) : T.literals((next.split(/<script\b[\s\S]*?<\/script>/i).join('').match(/<style\b[^>]*>[\s\S]*?<\/style>|\sstyle=(["'])[\s\S]*?\1/gi) || []).join('\n'))).length;
  }
  const theme = fs.readFileSync(THEME, 'utf8'); const i = theme.indexOf(BEGIN), j = theme.indexOf(END);
  const newTheme = i >= 0 && j > i ? theme.slice(0, i) + block(used) + theme.slice(j + END.length) : theme.replace(/\s*$/, '') + '\n' + block(used) + '\n';
  const report = { files: files.length, changed: writes.length, converted: before, literalsLeft: after, tokens: used.size, darkEquivalent: bad.length === 0, mismatched: bad, applied: false };
  if (apply) { if (bad.length) throw new Error('KOYU ESDEGERLIK SAGLANAMADI (' + bad.join(', ') + '): hicbir sey yazilmadi'); for (const [f, t] of writes) fs.writeFileSync(f, t); fs.writeFileSync(THEME, newTheme); report.applied = true; }
  log(JSON.stringify(report)); return report;
}
module.exports = { run, nameOf, keyOf, convertCss, convertHtml, resolveCss, block, BEGIN, END };
if (require.main === module) { try { run({ apply: process.argv.includes('--apply') }); } catch (e) { console.error(String(e.message || e)); process.exit(1); } }
