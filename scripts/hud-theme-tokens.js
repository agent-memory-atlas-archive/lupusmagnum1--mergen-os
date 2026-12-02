#!/usr/bin/env node
// Mergen OS - HUD renk belirtecleri (hud-theme-tokens/1). Ana HUD'daki sabit renkleri CSS degiskenlerine cevirir ve acik tema karsiliklarini uretir.
//   node scripts/hud-theme-tokens.js --check    yalniz rapor: kalan sabit renk, belirtec sayisi, koyu esdegerlik
//   node scripts/hud-theme-tokens.js --apply    sabit renkleri belirtece cevir (yeniden calistirmak guvenlidir) + acik tema blogunu yenile
// Kurallar:
//   - KOYU TEMA BIREBIR AYNI KALIR: her belirtecin koyu degeri, yerini aldigi sabit rengin kendisidir. Donusumden sonra belirtecler
//     yerine konunca stil metni eskisiyle AYNI cikmazsa betik hicbir sey yazmaz.
//   - Kapsam: apps/hud/index.html icindeki <style> blogu ve apps/hud/assets/hud-vnext.css. Betik icindeki (JS/canvas) renkler kapsam disidir.
//   - Koyu belirtecler index.html :root icindeki isaretli blokta, acik karsiliklar hud-vnext.css icindeki isaretli blokta durur.
//   - Acik degerler kuralla uretilir (asagida LIGHT_RULES) ve OVERRIDES ile elle duzeltilir; koyu degerler asla elle degistirilmez.
// Ag yok, bagimlilik yok. Yalniz iki HUD dosyasini yazar.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const INDEX = path.join(ROOT, 'apps', 'hud', 'index.html'), VNEXT = path.join(ROOT, 'apps', 'hud', 'assets', 'hud-vnext.css');
const DARK_BEGIN = '/* hud-tokens:dark:begin (scripts/hud-theme-tokens.js yazar; elle duzenlemeyin) */', DARK_END = '/* hud-tokens:dark:end */';
const LIGHT_BEGIN = '/* hud-tokens:light:begin (scripts/hud-theme-tokens.js yazar; elle duzenlemeyin) */', LIGHT_END = '/* hud-tokens:light:end */';
const COLOR = /rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(,\s*[^)]*)?\)|#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-zA-Z_-])/g;

// Adlandirilmis ana renkler (marka paleti). Digerleri rolune gore otomatik adlanir.
const NAMED = { '40,217,236': 'cyan', '255,48,86': 'red', '255,255,255': 'ink', '0,0,0': 'shade', '255,181,71': 'amber', '53,224,161': 'green', '56,217,169': 'green-2', '150,120,255': 'violet', '170,140,255': 'violet-2' };
// Acik tema: elle duzeltmeler (belirtec adi -> "r,g,b"). Kuralin urettigi deger uygun degilse buraya yazilir.
const OVERRIDES = {
  ink: '15,23,42',          // beyaz saydam katmanlar ve beyaz metin -> koyu murekkep
  shade: '15,23,42',        // golgeler ve karartma ortuleri -> yumusak koyu lacivert
  cyan: '7,122,145', red: '214,31,69', amber: '168,85,7', green: '4,128,94', 'green-2': '4,128,94', violet: '104,58,214', 'violet-2': '104,58,214',
};

const hsl = (r, g, b) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0; if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; } return [h, s, l]; };
const rgb = (h, s, l) => { const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2; const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]; return [r, g, b].map(v => Math.max(0, Math.min(255, Math.round((v + m) * 255)))); };
// Rol: once aciklik (cok koyu = yuzey), sonra doygunluk
function role(r, g, b) { const [, s, l] = hsl(r, g, b); if (l < 0.2) return 'surf'; if (l > 0.85 && s < 0.45) return 'text'; if (s < 0.22) return 'mute'; return 'acc'; }
// Acik tema kurallari: yuzeyler acilir (koyu ne kadar koyuysa o kadar beyaz), metinler koyulasir, vurgular kontrast icin koyulasir; ton korunur.
const LIGHT_RULES = {
  surf: (h, s, l) => rgb(h || 220, Math.min(s, 0.3), 0.985 - l * 0.55),
  text: (h, s, l) => rgb(h || 220, Math.min(Math.max(s, 0.25), 0.45), 0.13 + (1 - l) * 0.5),
  mute: (h, s, l) => rgb(h || 220, Math.min(Math.max(s, 0.12), 0.25), Math.max(0.3, Math.min(0.46, 1 - l))),
  acc: (h, s, l) => rgb(h, Math.min(s, 0.9), Math.min(l, 0.4)),
};
const hexToKey = h => { if (h.length === 3) h = h.split('').map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)).join(','); };

// Bir stil metnindeki renk degismezleri. Secicilerdeki `#kimlik` renk sayilmaz: yalniz bildirim degeri icindekiler (son `{`/`;` sonrasinda `:` var).
function literals(css) {
  const out = []; let m; COLOR.lastIndex = 0;
  while ((m = COLOR.exec(css))) {
    if (m[5]) { const before = css.slice(Math.max(0, m.index - 400), m.index); const cut = Math.max(before.lastIndexOf('{'), before.lastIndexOf(';'), before.lastIndexOf('}')); if (!before.slice(cut + 1).includes(':') || /url\(\s*["']?$/.test(before)) continue; }
    const key = m[5] ? hexToKey(m[5]) : [m[1], m[2], m[3]].map(Number).join(',');
    out.push({ index: m.index, text: m[0], key, alpha: m[5] ? null : (m[4] || null), hex: !!m[5] });
  }
  return out;
}
// Belirtec bloklari disindaki stil metni (bloklarin icindeki tanimlar degismez sayilmaz)
const strip = (css, a, b) => { const i = css.indexOf(a), j = css.indexOf(b); return i >= 0 && j > i ? css.slice(0, i) + css.slice(j + b.length) : css; };
function readTokens(css) { const i = css.indexOf(DARK_BEGIN), j = css.indexOf(DARK_END); const map = new Map(); if (i < 0 || j < i) return map; for (const m of css.slice(i, j).matchAll(/--t-([a-z0-9-]+):(\d+,\d+,\d+);/g)) map.set(m[2], m[1]); return map; }

function plan(styleText, vnextText) {
  const existing = readTokens(styleText); const a = strip(styleText, DARK_BEGIN, DARK_END), b = strip(strip(vnextText, LIGHT_BEGIN, LIGHT_END), DARK_BEGIN, DARK_END);
  const count = new Map(); for (const t of [a, b]) for (const l of literals(t)) count.set(l.key, (count.get(l.key) || 0) + 1);
  const names = new Map(existing); const used = new Set(existing.values()); const seq = {};
  for (const k of existing.keys()) { const m = /^(surf|text|mute|acc)-(\d+)$/.exec(existing.get(k)); if (m) seq[m[1]] = Math.max(seq[m[1]] || 0, +m[2]); }
  const fresh = [...count.keys()].filter(k => !names.has(k)).map(k => { const [r, g, bb] = k.split(',').map(Number); return { k, role: role(r, g, bb), l: hsl(r, g, bb)[2], n: count.get(k) }; });
  for (const f of fresh.filter(x => NAMED[x.k] && !used.has(NAMED[x.k]))) { names.set(f.k, NAMED[f.k]); used.add(NAMED[f.k]); }
  for (const r of ['surf', 'text', 'mute', 'acc']) for (const f of fresh.filter(x => !names.has(x.k) && x.role === r).sort((x, y) => x.l - y.l || (x.k < y.k ? -1 : 1))) { seq[r] = (seq[r] || 0) + 1; names.set(f.k, r + '-' + seq[r]); }
  return { names, count, remaining: [...count.values()].reduce((x, y) => x + y, 0) };
}
function convert(css, names) {
  const guarded = [DARK_BEGIN, LIGHT_BEGIN].map((a, n) => [css.indexOf(a), css.indexOf(n ? LIGHT_END : DARK_END)]).filter(([i, j]) => i >= 0 && j > i);
  const inGuard = idx => guarded.some(([i, j]) => idx >= i && idx <= j); let out = '', last = 0;
  for (const l of literals(css)) { if (inGuard(l.index)) continue; const v = 'var(--t-' + names.get(l.key) + ')'; out += css.slice(last, l.index) + (l.hex ? 'rgb(' + v + ')' : (l.alpha ? 'rgba(' + v + l.alpha + ')' : 'rgb(' + v + ')')); last = l.index + l.text.length; }
  return out + css.slice(last);
}
// Koyu esdegerlik: belirtecler yerine konunca (bosluk ve hex/rgb yazimi normalize edilerek) ayni renk dizisi cikmali
function resolve(css, names) { const byName = new Map([...names].map(([k, n]) => [n, k])); return css.replace(/rgba?\(var\(--t-([a-z0-9-]+)\)(,\s*[^)]*)?\)/g, (_, n, a) => (a ? 'rgba(' + byName.get(n) + a + ')' : 'rgb(' + byName.get(n) + ')')); }
const canon = css => strip(strip(css, DARK_BEGIN, DARK_END), LIGHT_BEGIN, LIGHT_END).replace(COLOR, (m, r, g, b, a, hex) => (hex ? 'rgb(' + hexToKey(hex) + ')' : (a ? 'rgba(' + [r, g, b].map(Number).join(',') + a.replace(/\s+/g, '') + ')' : 'rgb(' + [r, g, b].map(Number).join(',') + ')'))).replace(/\n{2,}/g, '\n');
function lightValue(name, key) { if (OVERRIDES[name]) return OVERRIDES[name]; const [r, g, b] = key.split(',').map(Number); const [h, s, l] = hsl(r, g, b); const m = /^(surf|text|mute|acc)-/.exec(name); return LIGHT_RULES[m ? m[1] : role(r, g, b)](h, s, l).join(','); }
const order = names => [...names].sort((a, b) => (a[1] < b[1] ? -1 : 1));
const darkBlock = names => DARK_BEGIN + '\n:root{' + order(names).map(([k, n]) => '--t-' + n + ':' + k + ';').join('') + '}\n' + DARK_END;
// Koyu sahne: acik temada da koyu kalan bolgeler (cekirdek ve radar; tuvalle cizilen renkler koyu zemin icin tasarlandi). Bu secicilerin altinda belirtecler koyu degerlerine doner.
const DARK_STAGE = ['#orb', '#radar'];
const lightBlock = names => LIGHT_BEGIN + '\nhtml[data-theme="light"]{' + order(names).map(([k, n]) => '--t-' + n + ':' + lightValue(n, k) + ';').join('') + '}\n' +
  DARK_STAGE.map(s => 'html[data-theme="light"] ' + s).join(',') + '{' + order(names).map(([k, n]) => '--t-' + n + ':' + k + ';').join('') + '}\n' + LIGHT_END;
const putBlock = (css, a, b, block, atStart) => { const i = css.indexOf(a), j = css.indexOf(b); if (i >= 0 && j > i) return css.slice(0, i) + block + css.slice(j + b.length); return atStart ? block + '\n' + css : css.replace(/\s*$/, '') + '\n' + block + '\n'; };

function run({ apply = false, files = { index: INDEX, vnext: VNEXT }, log = console.log } = {}) {
  const html = fs.readFileSync(files.index, 'utf8'), vnext = fs.readFileSync(files.vnext, 'utf8'); const sm = /<style>([\s\S]*?)<\/style>/.exec(html); if (!sm) throw new Error('index.html icinde <style> blogu bulunamadi');
  const style = sm[1]; const p = plan(style, vnext); const newStyle = putBlock(convert(style, p.names), DARK_BEGIN, DARK_END, darkBlock(p.names), true).replace(/^(?!\n)/, '\n');
  const newVnext = putBlock(convert(vnext, p.names), LIGHT_BEGIN, LIGHT_END, lightBlock(p.names), false);
  const same = canon(resolve(newStyle, p.names)) === canon(style.includes(DARK_BEGIN) ? resolve(style, p.names) : style) && canon(resolve(newVnext, p.names)) === canon(vnext.includes(LIGHT_BEGIN) || /var\(--t-/.test(vnext) ? resolve(vnext, p.names) : vnext);
  const left = literals(strip(newStyle, DARK_BEGIN, DARK_END)).length + literals(strip(strip(newVnext, LIGHT_BEGIN, LIGHT_END), DARK_BEGIN, DARK_END)).length;
  const report = { tokens: p.names.size, literalsBefore: p.remaining, literalsAfter: left, darkEquivalent: same, applied: false };
  if (apply) { if (!same) throw new Error('KOYU ESDEGERLIK SAGLANAMADI: hicbir sey yazilmadi'); fs.writeFileSync(files.index, html.replace(sm[0], '<style>' + newStyle + '</style>')); fs.writeFileSync(files.vnext, newVnext); report.applied = true; }
  log(JSON.stringify(report)); return { ...report, names: p.names };
}
module.exports = { DARK_STAGE, literals, plan, convert, resolve, canon, role, lightValue, darkBlock, lightBlock, run, NAMED, OVERRIDES, DARK_BEGIN, DARK_END, LIGHT_BEGIN, LIGHT_END };
if (require.main === module) { try { run({ apply: process.argv.includes('--apply') }); } catch (e) { console.error(String(e.message || e)); process.exit(1); } }
