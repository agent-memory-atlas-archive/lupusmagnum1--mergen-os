// HUD crimson yuzey surekliligi + yuvarlatilmis braket geometrisi, guvenli alanlar, dekoratif amber -> crimson,
// crimson yuzeyde buz beyazi metin ve eylem dugmesi aileleri. Yalnizca CSS; statik testler.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const HUD = path.join(__dirname, '..', 'apps', 'hud');
// Renk belirtecleri koyu degerleriyle cozulur: asagidaki renk beklentileri koyu temanin birebir korundugunu dogrular
const { dark } = require('./helpers/hud-colors');
const read = f => dark(fs.readFileSync(path.join(HUD, f), 'utf8'));
const CSS = read('assets/hud-vnext.css'), IDX = read('index.html'), SF = read('assets/hud-surface.css');
const START = '/* ================= Crimson yuzey surekliligi';
const NEXT = '/* ================= Developer gorunumu';   // crimson bolumunden sonra gelen bolum (kendi vurgu renkleri var)
const BLOCK = CSS.slice(CSS.indexOf(START), CSS.indexOf(NEXT) > 0 ? CSS.indexOf(NEXT) : undefined);
const rules = BLOCK.replace(/\/\*[\s\S]*?\*\//g, '');
const svgPaths = s => [...s.matchAll(/path d='([^']+)'/g)].map(m => m[1]);

test('braket geometrisi ana HUD referansindan: 14x14, 2px cizgi, 6px yuvarlak donus; dik L yok', () => {
  // Referans: ana HUD panel braketi
  assert.match(IDX, /\.panel \.ph::before\{content:"";position:absolute;right:10px;top:10px;width:14px;height:14px;border-top:2px solid rgba\(255,255,255,\.35\);border-right:2px solid rgba\(255,255,255,\.35\);border-radius:0 6px 0 0\}/);
  assert.match(rules, /--hx-br-sz:14px;/);
  const paths = svgPaths(rules);
  assert.ok(paths.length >= 4, 'tr/tl/bl/br');
  for (const p of paths) { assert.match(p, /a5 5 0 0 [01][ -]/, 'yuvarlak donus (cizgi merkezi r=5 => dis r=6): ' + p); }
  assert.match(rules, /stroke-width='2'/);
  // Eski dik acili L (iki duz gradyan cubugu) kalmadi
  assert.doesNotMatch(rules, /\/14px 2px no-repeat|\/2px 14px no-repeat/);
  assert.doesNotMatch(rules, /--hx-ov-(tr|bl)\b/);
});

test('braketler arka plan katmani: icerik akisi disinda, tiklama almaz, kaydirmada icerikle birlikte; en fazla iki braket', () => {
  // Arka plan katmanlari hic isaretci olayi almaz ve icerigin altinda boyanir; mutlak konumlu braket ogesi yok
  assert.doesNotMatch(rules, /::(before|after)\{[^}]*position:absolute/);
  assert.match(rules, /\.hx-pop,#guardPop,#vmPop \.bx,body\.hx-dev \.hx-devpanel\{background-attachment:local!important\}/);
  const decl = sel => { const m = rules.match(new RegExp(sel.replace(/[.#*+?^${}()|[\]\\]/g, '\\$&') + '\\{\\s*background:([^;]+);')); return m ? m[1] : ''; };
  for (const sel of ['.hx-modal,#vmPop .bx', '#sheet .sh', '.hx-pop,#guardPop', '#hxApprovals', '#hxPalette .hx-modal']) {
    const n = (decl(sel).match(/--hx-br-(tr|tl|bl|br)\b/g) || []).length; assert.ok(n >= 1 && n <= 2, sel + ' braket sayisi ' + n);
  }
  assert.match(rules, /\.hx-tray\{\s*background:[\s\S]*?var\(--hx-br-tl\),var\(--hx-br-bl\)/);
});

test('yuzey ailesine ozel guvenli alan tokenlari ve uygulamalari', () => {
  for (const t of ['--hx-safe-modal', '--hx-safe-pop', '--hx-safe-tray', '--hx-safe-sheet']) assert.match(rules, new RegExp(t + ':30px'), t);
  assert.match(rules, /--hx-br-in:7px; --hx-br-gap:8px;/);
  assert.match(rules, /\.hx-modal header\{[^}]*padding-left:var\(--hx-safe-modal\)!important;padding-right:var\(--hx-safe-modal\)!important\}/);
  assert.match(rules, /\.hx-modal \.hx-body\{padding-bottom:var\(--hx-safe-modal\)!important\}/);
  assert.match(rules, /#sheet \.hd\{[^}]*padding-left:var\(--hx-safe-sheet\)!important;padding-right:var\(--hx-safe-sheet\)!important\}/);
  assert.match(rules, /#vmPop \.bx\{padding:var\(--hx-safe-modal\)!important\}/);
  assert.match(rules, /\.hx-trayhd\{[^}]*padding-left:var\(--hx-safe-tray\)!important\}/);
  assert.match(rules, /\.hx-traybody\{margin-bottom:var\(--hx-safe-tray\)\}/, 'kaydirma alani alt brakete girmez');
  assert.match(rules, /#hxPalette ul\{margin-bottom:calc\(var\(--hx-safe-modal\) - 6px\)!important\}/);
  assert.match(rules, /\[dir="rtl"\] \.hx-pop>:first-child/, 'RTL guvenli alan');
  // Ana HUD kart basligi rozetleri (SIGNAL ..., READY) mevcut braketten uzak
  assert.match(rules, /\.col \.panel \.ph\{padding-right:20px\}/);
  // Neural Link ozeti: metne yakin dekoratif satir cizgisi yok
  assert.match(rules, /\.hx-sig dl>div\{border-bottom:0!important\}/);
  assert.match(rules, /@media \(max-height:620px\)\{:root\{--hx-br-sz:12px;--hx-br-in:6px\}\}/);
});

test('crimson yalniz ana HUD tonu; statik; durum renkleri ve davranis kurallari degismez', () => {
  assert.match(IDX, /--red:rgb\(255,48,86\);/);
  assert.match(rules, /--hx-cr:rgb\(255,48,86\); --hx-cr-line:rgba\(255,48,86,\.45\);/);
  const reds = new Set((rules.match(/rgba\((\d+),(\d+),(\d+),/g) || []).filter(x => !/^rgba\((0,0,0|255,255,255|16,19,26|18,21,29|28,33,44|14,12,26),/.test(x)));
  assert.deepEqual([...reds], ['rgba(255,48,86,'], 'yalnizca ana HUD crimson tonu');
  assert.doesNotMatch(rules, /#ff174f|#7a102d/i);
  assert.doesNotMatch(rules, /animation|@keyframes|transition/, 'statik cizgiler');
  assert.doesNotMatch(rules, /z-index|inert|outline/, 'katman sirasi ve odak halkasi degismez');
  assert.doesNotMatch(rules, /\.hx-st|\.st\.|badge|\.hx-sig-st/, 'durum rozetleri degismez');
  // Tek metin rengi degisikligi: Developer Pro crimson durum metni pembe yerine ana HUD crimson
  const colors = rules.match(/(^|[;{\s])color:[^;}]+/g) || [];
  assert.deepEqual(colors.map(c => c.replace(/^[;{s]+/, '')), ['color:var(--hx-crimson)']);
  assert.match(CSS, /\.hx-tray a\[aria-current="page"\]::before\{[^}]*background:var\(--hx-teal\)/);
  assert.match(CSS, /\.hx-trayh:focus-visible\{outline:2px solid var\(--hx-teal\)/);
  assert.match(CSS, /\.hx-edge\{position:fixed;top:0;left:0;bottom:0;width:0;z-index:50;/);   // HUD v2: tepsi sol kenarda
});

test('gomulu sayfalar: dugme aileleri, buz beyazi metin, dekoratif amber -> crimson; anlamsal amber korunur', () => {
  // Birincil (Connect vb.): tam cyan yok; koyu merkez + teal kenar; metin #E8F7FA
  assert.match(SF, /html\.hx-embed\{--hs-ice:#E8F7FA; --hs-btn-c1:#101722; --hs-btn-c2:#0A1018; --hs-btn-sh:#07131B\}/i);
  assert.match(SF, /html\.hx-embed button\.primary\{\s*background:linear-gradient\(180deg,var\(--hs-btn-c1\),var\(--hs-btn-c2\)\) padding-box,\s*linear-gradient\(135deg,rgba\(40,217,236,/);
  assert.match(SF, /button\.primary\{[\s\S]*?color:var\(--hs-ice\)!important/);
  // Onay gerektiren baglanti: amber onay isareti korunur
  assert.match(SF, /html\.hx-embed button\.primary\[data-a="connect"\]\{box-shadow:[^}]*inset 3px 0 0 rgba\(255,181,71,\.85\)/);
  // Eski cyan -> kirmizi gecisli dugmeler: koyu HUD -> crimson kenar
  assert.match(SF, /html\.hx-embed\[data-hx-page="welcome"\] \.btn:not\(\.ghost\),html\.hx-embed button\.pri\{\s*background:linear-gradient\(180deg,var\(--hs-btn-c1\),var\(--hs-btn-c2\)\) padding-box,\s*linear-gradient\(120deg,rgba\(255,48,86,/);
  // Yikici dugmeler crimson ailesinde, metin buz beyazi (pembe degil)
  assert.match(SF, /html\.hx-embed button\.danger,html\.hx-embed button\.red\{color:var\(--hs-ice\)!important;border-color:rgba\(255,48,86,\.6\)!important/);
  assert.match(SF, /html\.hx-embed \.err\{color:var\(--hs-ice\)!important/);
  // Dekoratif amber cerceveler (LLM bulut notu, Social aciklama bandi) -> crimson; anlamsal amber metin uyarilari korunur
  assert.match(SF, /html\.hx-embed\[data-hx-page="llm"\] \.warn,html\.hx-embed\[data-hx-page="social"\] \.banner\{\s*border-color:rgba\(255,48,86,\.45\)!important/);
  for (const p of ['performance', 'products', 'setup', 'safety', 'operator', 'creator', 'devops', 'skills', 'privacy']) assert.ok(SF.includes('html.hx-embed[data-hx-page="' + p + '"] .warn'), p + ' anlamsal amber');
  assert.match(SF, /\.warn\{color:var\(--am\)\}/);
  // Sayfa isaretleyici yalniz gomulu modda ve yalniz gorunum icin
  const js = read('assets/hud-surface.js');
  assert.match(js, /html\.classList\.add\('hx-embed'\);\n[^\n]*\n  try \{ html\.setAttribute\('data-hx-page'/);
  // Sayfalarin dugme isaretlemesi degismedi (isleyiciler/data-a ayni)
  const integ = read('integrations.html');
  for (const a of ['test', 'enable', 'connect', 'disconnect', 'revoke']) assert.match(integ, new RegExp('data-a="' + a + '"'));
  assert.match(integ, /<button class="primary" data-a="connect">/); assert.match(integ, /<button class="danger" data-a="revoke">/);
  assert.match(read('welcome.html'), /class="btn"/); assert.match(read('longform.html'), /<button class="pri" id="make">/);
});
