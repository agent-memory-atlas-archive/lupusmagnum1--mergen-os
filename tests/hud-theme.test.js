// HUD tema altyapisi: renk belirtecleri (koyu tema birebir korunur), acik tema karsiliklari, tema tercihi ve sayfa baglantilari.
// Tarayici, ag veya DOM yok; dosyalar yalniz okunur.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const T = require('../scripts/hud-theme-tokens.js');
const Theme = require('../apps/hud/assets/hud-theme.js');
const P = require('../apps/hud/assets/hud-prefs.js');
const I = require('../apps/hud/assets/hud-i18n.js');
const HUD = path.join(__dirname, '..', 'apps', 'hud');
const read = f => fs.readFileSync(path.join(HUD, f), 'utf8');
// wallpaper.html: Lively masaustu duvar kagidi; HUD sayfasi degil, temayi izlemez (2026-10-23)
const PAGES = fs.readdirSync(HUD).filter(f => f.endsWith('.html') && f !== 'wallpaper.html');
const lum = k => { const [r, g, b] = k.split(',').map(v => { v = Number(v) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(',');

test('belirtecler: ana HUD stilinde sabit renk kalmadi; koyu tema birebir ayni; betik yeniden calistirilabilir', () => {
  let out = null; const r = T.run({ apply: false, log: s => { out = JSON.parse(s); } });
  assert.deepEqual([out.literalsBefore, out.literalsAfter, out.darkEquivalent, out.applied], [0, 0, true, false], 'yeni sabit renk eklendiyse: node scripts/hud-theme-tokens.js --apply');
  assert.ok(r.names.size >= 90); const byName = new Map([...r.names].map(([k, n]) => [n, k]));
  assert.deepEqual(['cyan', 'red', 'ink', 'shade', 'amber', 'green'].map(n => byName.get(n)), ['40,217,236', '255,48,86', '255,255,255', '0,0,0', '255,181,71', '53,224,161'], 'marka paleti koyu temada degismedi');
  const idx = read('index.html'), css = read('assets/hud-vnext.css');
  assert.ok(idx.indexOf(T.DARK_BEGIN) > idx.indexOf('<style>') && idx.indexOf(T.DARK_END) < idx.indexOf('</style>'), 'koyu belirtecler sayfanin kendi stilinde (stil dosyasi yuklenmese de renkler durur)');
  for (const [k, n] of r.names) assert.ok(idx.includes('--t-' + n + ':' + k + ';'), n);
  assert.ok(css.indexOf(T.LIGHT_BEGIN) > 0 && css.indexOf(T.LIGHT_END) > css.indexOf(T.LIGHT_BEGIN));
  // Secicilerdeki #kimlik renk sayilmaz; url(#...) renk sayilmaz
  assert.deepEqual(T.literals('#abc{color:#abc;fill:url(#abc)} a:hover #fed{x:1}').map(l => l.text), ['#abc', '#fed'].slice(0, 1).concat(T.literals('a:hover #fed{x:1}').map(l => l.text)));
  assert.equal(T.convert('a{color:#ff3056;border:1px solid rgba(255, 48, 86, .4)}', new Map([['255,48,86', 'red']])), 'a{color:rgb(var(--t-red));border:1px solid rgba(var(--t-red), .4)}');
  assert.equal(T.resolve('a{color:rgb(var(--t-red));b:rgba(var(--t-red), .4)}', new Map([['255,48,86', 'red']])), 'a{color:rgb(255,48,86);b:rgba(255,48,86, .4)}');
});

test('acik tema: yuzeyler acik, metin koyu, vurgular okunur (4,5:1); cekirdek ve radar koyu sahnede kalir', () => {
  const r = T.run({ apply: false, log() {} }); const css = read('assets/hud-vnext.css'); const light = css.slice(css.indexOf(T.LIGHT_BEGIN), css.indexOf(T.LIGHT_END));
  const lv = n => (new RegExp('--t-' + n + ':(\\d+,\\d+,\\d+);').exec(light) || [])[1]; const WHITE = '255,255,255', BG = '244,245,248';
  for (const n of ['cyan', 'red', 'amber', 'green', 'violet']) { assert.ok(contrast(lv(n), WHITE) >= 4.5, n + ' beyaz uzerinde ' + contrast(lv(n), WHITE).toFixed(2)); assert.ok(contrast(lv(n), BG) >= 4.2, n + ' zemin uzerinde'); }
  assert.ok(contrast(lv('ink'), WHITE) >= 12, 'murekkep koyu');
  for (const [k, n] of r.names) { const v = lv(n); assert.ok(v, n); if (/^surf-/.test(n)) assert.ok(lum(v) > 0.6, n + ' acik yuzey: ' + v + ' (koyu ' + k + ')'); if (/^text-/.test(n)) assert.ok(contrast(v, WHITE) >= 7, n + ' metin kontrasti'); if (/^mute-/.test(n)) assert.ok(contrast(v, WHITE) >= 4.5, n + ' soluk metin kontrasti ' + contrast(v, WHITE).toFixed(2)); }
  // Koyu sahne: belirtecler cekirdek ve radar altinda koyu degerlerine doner
  assert.deepEqual(T.DARK_STAGE, ['#orb', '#radar']); const stage = light.slice(light.indexOf('html[data-theme="light"] #orb,html[data-theme="light"] #radar{'));
  assert.ok(stage.length > 100); for (const n of ['cyan', 'red', 'ink']) assert.ok(stage.includes('--t-' + n + ':' + [...r.names].find(([, x]) => x === n)[0] + ';'), n);
  assert.match(css, /html\[data-theme="light"\] #orb \.sphere\{background-color:/);
  // Alt sayfa degiskenleri
  const sub = read('assets/hud-theme.css'); const sv = n => hex((new RegExp('--' + n + ':(#[0-9a-f]{6})').exec(sub) || [])[1]);
  for (const n of ['tx', 'mu', 'cy', 'rd', 'gr', 'am']) assert.ok(contrast(sv(n), sv('p')) >= 4.5, n + ' ' + contrast(sv(n), sv('p')).toFixed(2));
  // Alt sayfa belirtecleri (scripts/hud-subpage-tokens.js): koyu :root degeri rengin kendisi; acik deger kuralla, yuzey acik, metin koyu
  const SP = require('../scripts/hud-subpage-tokens.js'); const sb = sub.slice(sub.indexOf(SP.BEGIN), sub.indexOf(SP.END)); assert.ok(sb.length > 100, 'alt sayfa belirtec blogu');
  const darkPart = sb.slice(sb.indexOf(':root{'), sb.indexOf('html[data-theme="light"]{')), lightPart = sb.slice(sb.indexOf('html[data-theme="light"]{'));
  for (const m of darkPart.matchAll(/--s-([a-z0-9-]+):(\d+,\d+,\d+);/g)) { assert.equal(m[2], SP.keyOf(m[1]), m[1] + ' koyu deger'); const lvS = (new RegExp('--s-' + m[1] + ':(\\d+,\\d+,\\d+);').exec(lightPart) || [])[1]; assert.ok(lvS, m[1] + ' acik deger');
    if (/^surf-/.test(m[1])) assert.ok(lum(lvS) > 0.6, m[1] + ' acik yuzey'); if (/^text-/.test(m[1])) assert.ok(contrast(lvS, WHITE) >= 7, m[1] + ' metin kontrasti'); }
  assert.deepEqual(SP.run({ apply: false, log() {} }).changed, 0, 'alt sayfalarda belirtece cevrilmemis sabit renk yok (node scripts/hud-subpage-tokens.js --apply)');
  const sels = [...sub.slice(0, sub.indexOf(SP.BEGIN)).concat(sub.slice(sub.indexOf(SP.END))).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{[^{}]*\}/g)].flatMap(m => m[1].split(',').map(x => x.trim())); assert.ok(sels.length >= 8);
  for (const s of sels) assert.ok(s.startsWith('html[data-theme="light"]') || s.startsWith('html[data-easy]'), 'yalniz acik temada (ya da V5 kolay okumada) gecerli olmali: ' + s);
});

test('tema tercihi: varsayilan koyu; light / system; bilinmeyen deger koyu; yalniz gorunum', () => {
  assert.deepEqual(P.SCHEMA.theme, { values: ['dark', 'light', 'system'], def: 'dark' }); assert.deepEqual(Theme.VALUES, ['dark', 'light', 'system']); assert.equal(Theme.KEY, P.KEY);
  assert.deepEqual([Theme.resolve({}, true), Theme.resolve(null, true), Theme.resolve({ theme: 'dark' }, true), Theme.resolve({ theme: 'light' }, false), Theme.resolve({ theme: 'system' }, true), Theme.resolve({ theme: 'system' }, false), Theme.resolve({ theme: 'neon' }, true)],
    ['dark', 'dark', 'dark', 'light', 'light', 'dark', 'dark']);
  assert.deepEqual(Theme.read({ getItem: () => '{bozuk' }), {}); assert.deepEqual(Theme.read(null), {});
  const js = read('assets/hud-theme.js').split('\n').filter(l => !l.trim().startsWith('//')).join('\n'); for (const bad of ['fetch(', 'XMLHttpRequest', 'setItem(', 'innerHTML', 'eval(']) assert.ok(!js.includes(bad), bad);
  assert.match(js, /if \(t === 'light'\) html\.setAttribute\('data-theme', 'light'\); else html\.removeAttribute\('data-theme'\);/, 'koyu tema icin oznitelik yok');
  const vn = read('assets/hud-vnext.js'); assert.match(vn, /if \(window\.MergenTheme\) window\.MergenTheme\.apply\(prefs\);/); assert.match(vn, /setPref\('theme', b\.getAttribute\('data-t'\)\)/);
  for (const k of ['Theme', 'Dark', 'Light', 'System', ...Object.values(P.THEME_HELP)]) { const row = I.ROWS.find(r => r[0] === k); assert.ok(row, k); assert.equal(row.length, 12); assert.ok(row.every(Boolean), k); }
});

test('sayfalar: tema betigi her sayfada ve stil dosyalarindan once; acik tema degiskenleri alt sayfalarda; ana HUD kendi belirteclerini kullanir', () => {
  for (const f of PAGES) { const h = read(f); assert.equal(h.split('<script src="/assets/hud-theme.js"></script>').length, 2, f);
    assert.ok(h.indexOf('/assets/hud-theme.js') < h.indexOf('<style'), f + ': cizimden once'); assert.equal(h.split('<link rel="stylesheet" href="/assets/hud-theme.css">').length, f === 'index.html' ? 1 : 2, f); }
  assert.equal(fs.readdirSync(path.join(HUD, 'assets')).filter(f => /^hud-theme\./.test(f)).length, 2);
});
