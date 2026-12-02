// Gomulu sayfa yuzeyi (yalniz ?embed=1), Long videos form kontrolleri ve Connections kart hiyerarsisi.
// Statik/saf testler: gercek baglanti, OAuth, render veya ag istegi yok; dugmeler tiklanmaz.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const I = require('../apps/hud/assets/hud-i18n.js');
const SF = require('../apps/hud/assets/hud-surface.js');
const HUD = path.join(__dirname, '..', 'apps', 'hud');
// Renk belirtecleri koyu degerleriyle cozulur: asagidaki renk beklentileri koyu temanin birebir korundugunu dogrular
const { dark } = require('./helpers/hud-colors');
const read = f => dark(fs.readFileSync(path.join(HUD, f), 'utf8'));
const PAGES = ['performance', 'products', 'welcome', 'longform', 'integrations', 'remote', 'operations', 'llm', 'social', 'pcuse', 'safety', 'mind', 'operator', 'creator', 'devops', 'skills', 'privacy', 'setup'];
const scriptOf = h => h.slice(h.lastIndexOf('<script>'), h.lastIndexOf('</script>'));

test('yuzey yalnizca ?embed=1 ile etkin; hareket tercihi HUD ile uyumlu', () => {
  assert.equal(SF.isEmbed('?embed=1'), true); assert.equal(SF.isEmbed('?x=2&embed=1'), true); assert.equal(SF.isEmbed('embed=1&a=b'), true);
  for (const q of ['', '?embed=0', '?embed=10', '?noembed=1', '?xembed=1', null]) assert.equal(SF.isEmbed(q), false, String(q));
  assert.equal(SF.motionFor({ motion: 'off' }, false), 'off'); assert.equal(SF.motionFor({ motion: 'reduced' }, false), 'reduced');
  assert.equal(SF.motionFor({}, true), 'reduced'); assert.equal(SF.motionFor({}, false), 'on'); assert.equal(SF.motionFor({ motion: 'on' }, true), 'on');
  assert.deepEqual(SF.readPrefs({ getItem: () => '{bad' }), {}); assert.deepEqual(SF.readPrefs(null), {});
  const js = read('assets/hud-surface.js');
  assert.match(js, /if \(!isEmbed\(root\.location && root\.location\.search\)\) return;\s*html\.classList\.add\('hx-embed'\)/);
  assert.match(js, /if \(motion !== 'on' \|\| doc\.getElementById\('hxAmbient'\)\) return;/, 'Reduced/Off: ortam katmani yok');
  assert.ok(SF.PARTICLES <= 40, 'hafif ortam');
  assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|import\(/, 'ag istegi yok');
});

test('hud-surface.css: her kural .hx-embed kapsaminda (bagimsiz sayfalar etkilenmez)', () => {
  const css = read('assets/hud-surface.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const sels = []; css.replace(/([^{}]+)\{/g, (_, sel) => { sel = sel.trim(); if (!sel.startsWith('@media')) sels.push(sel); return ''; });
  assert.ok(sels.length > 20);
  // Yalniz ust duzey virgullerden bol (:where(...)/:not(...) icindekiler degil)
  const top = s => { const out = []; let d = 0, cur = ''; for (const ch of s) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && d === 0) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
  // Istisna (2026-10-16, Sistem merkezi sade duzen): yalniz yeni ortak siniflari (.hx-intro, .hx-ex, .hx-bdg, .hx-b, details.hx-adv, .hx-advnote)
  // hedefleyen kurallar her iki kipte gecerlidir; bu siniflar yalniz onlari kullanan yeni ogelerde vardir, mevcut ogeler etkilenmez.
  // 2026-10-24 (U2/V4 sayfa iskeleti kiti): .hx-sr, .hx-list, .hx-list-h, .hx-row, .hx-toggle, .hx-empty, .hx-result ve :where(...) odak kurali da ayni kapsamda
  const NEW = /^(html\[dir="rtl"\] )?(details|a|button)?\.hx-(intro|ex|bdg|b|adv|advnote|sr|list|list-h|row|toggle|empty|result)(\.[a-z-]+)?([ >:\[]|$)|^:where\(\.hx-row,|^\.hx-list>|^html a\.hx-row/;
  for (const s of sels) for (const part of top(s)) { const p = part.trim(); if (NEW.test(p)) continue; assert.match(p, /hx-embed/, 'kapsam disi secici: ' + p); }
  assert.match(css, /html\.hx-embed select\{appearance:none/); assert.match(css, /html\.hx-embed ::placeholder\{color:rgba\(232,236,242,\.55\)/);
  assert.match(css, /html\.hx-embed textarea\{resize:vertical/); assert.match(css, /html\.hx-embed\[dir="rtl"\] select/);
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)\{html\.hx-embed #hxAmbient\{display:none\}\}/);
  assert.doesNotMatch(css, /@import|url\(http/, 'dis kaynak yok');
});

test('18 gomulu sayfa ortak yuzeyi yukler; HUD sheet ?embed=1 ile acar', () => {
  for (const p of PAGES) { const h = read(p + '.html'); assert.match(h, /<link rel="stylesheet" href="\/assets\/hud-surface\.css"><script src="\/assets\/hud-surface\.js"><\/script>\n?(<script src="\/assets\/hud-status\.js"><\/script>\n)?<\/head>/, p); }
  // Performance sayfasinin mevcut dis grafik kutuphanesi davranisi degismedi
  assert.match(read('performance.html'), /chart\.js@4\.4\.4/);
  assert.match(read('index.html'), /'embed=1'/);
});

test('Long videos: form kontrolleri beyaz degil; statik metin Ingilizce + katalogda Turkce; isleyiciler ve uclar ayni', () => {
  const h = read('longform.html'); const js = scriptOf(h);
  assert.match(h, /input:not\(\[type=checkbox\]\),select,textarea\{\s*background:#090c12;\s*border:1px solid var\(--ln\);\s*color:var\(--tx\)/);
  assert.doesNotMatch(h, /[ğüşıöçĞÜŞİÖÇ]/, 'kaynakta statik Turkce kalmadi');
  for (const id of ['make', 'analyze', 'choose', 'auto', 'pTitle', 'pNiche', 'pLang', 'pAud', 'pTone', 'pMin', 'pSrc', 'pCreate', 'pMsg', 'pJobs']) assert.match(h, new RegExp('id="' + id + '"'), id);
  for (const a of ['start', 'approve-render', 'retry', 'cancel']) assert.match(h, new RegExp('data-a="' + a + '"'), a);
  assert.match(js, /fetch\('\/api\/longform',\{method:'POST'/); assert.match(js, /papi\('\/api\/pipeline',\{title:/); assert.match(js, /papi\(`\/api\/pipeline\/\$\{b\.dataset\.id\}\/\$\{b\.dataset\.a\}`\)/);
  assert.match(js, /if\(!await MergenDialog\.confirm\(T\('Start rendering this video\?/, 'render onayi hala acik onay ister');
  assert.doesNotMatch(js, /\.click\(\)/, 'otomatik tiklama yok');
  // Rapor alanlari metin gelirse sayfa cokmez (yalniz gosterim)
  assert.match(js, /const arr=v=>Array\.isArray\(v\)\?v:\(v==null\|\|v===''\?\[\]:\[v\]\);/);
  assert.match(js, /\$\{arr\(f\.gaps\)\.slice\(0,3\)/);
  const pairs = [['Create draft job', 'Taslak iş oluştur'], ['Topic / working title', 'Konu / çalışma başlığı'], ['Approve render', "Render'ı onayla"], ['AWAITING APPROVAL', 'ONAY BEKLİYOR'], ['Draft metadata (not uploaded)', 'Taslak meta veri (yüklenmedi)']];
  for (const [en, tr] of pairs) { assert.equal(I.t(en, 'en'), en); assert.equal(I.t(en, 'tr'), tr); }
  assert.equal(I.t('Script: 1200 words · ~9 min · 6 chapters · 30 scenes', 'tr'), 'Senaryo: 1200 kelime · ~9 dk · 6 bölüm · 30 sahne');
});

test('Connections: kimlik + tek dogru rozet + tek satir + ozet satiri + Ayrintilar; eylemler ve uclar degismedi', () => {
  const h = read('integrations.html'); const js = scriptOf(h);
  assert.match(js, /<div class="ch"><span class="ico" aria-hidden="true">/); assert.match(js, /<p class="one">/); assert.match(js, /<div class="meta">/);
  assert.match(js, /<details class="det"><summary>\$\{esc\(T\('Details'\)\)\}<\/summary>/);
  for (const k of ['Data path', 'Read', 'Draft', 'Approved', 'Last sync', 'Last test', 'Last error', 'Description', 'Next step']) assert.ok(js.includes("T('" + k + "')"), k);
  assert.match(js, /window\.MergenStatus\.integrationStatus\(s\.state\)/, 'rozet ortak durum dilinden');
  // Dogrulanmamis baglanti "bagli/dogrulandi" denmez
  const ONE = new Function('return ' + js.match(/const ONE=(\{[^;]+\});/)[1])();
  assert.equal(ONE.available, 'Tools loaded — account connection not verified');
  const VERIFIED = ['connected-readonly', 'draft-only', 'approval-required', 'active']; // sunucu bu durumlarda "Hesap baglantisi dogrulandi" der
  for (const [k, v] of Object.entries(ONE)) if (!VERIFIED.includes(k)) assert.doesNotMatch(v, /connection verified|Connected|Live/, k);
  // Eylemler: ayni data-a, ayni uclar, ayni onay pencereleri; otomatik tiklama yok
  for (const a of ['level', 'test', 'enable', 'connect', 'disconnect', 'revoke']) assert.match(js, new RegExp('data-a="' + a + '"'), a);
  for (const p of ['level', 'test', 'enable', 'connect', 'disconnect', 'revoke-local']) assert.equal((js.match(new RegExp('/api/integrations/\\$\\{s\\}/' + p + '`')) || []).length, 1, p);
  assert.match(js, /if\(a==='connect'\)\{ if\(!await MergenDialog\.confirm\(/); assert.match(js, /if\(a==='disconnect'\)\{ if\(!await MergenDialog\.confirm\(/); assert.match(js, /if\(a==='revoke'\)\{ if\(!await MergenDialog\.confirm\(/);
  assert.doesNotMatch(js, /\.click\(\)|dispatchEvent/, 'dugmeler programla tiklanmaz');
  assert.match(js, /const note=c\.querySelector\('\.note'\)|note=c\.querySelector\('\.note'\)/);
  assert.equal((js.match(/class="note"/g) || []).length, 1, 'eylem notu karttaki tek .note');
  // Uzun metin guvenle sarilir; 6+ kart duyarli izgara
  assert.match(h, /\.grid\{display:grid;grid-template-columns:repeat\(auto-fill,minmax\(min\(300px,100%\),1fr\)\)/);
  assert.match(h, /<a class="hx-standalone-only" href="\/">/, 'HUD sheet icinde HUD baglantisi gizli');
  assert.equal(I.t('Tools loaded — account connection not verified', 'tr'), 'Araçlar yüklü — hesap bağlantısı doğrulanmadı');
  assert.equal(I.t('Approval request #12 created. Approve it in HUD > Approvals.', 'tr'), 'Onay isteği #12 oluşturuldu. HUD > Onaylar bölümünden onaylayın.');
  assert.equal(I.t('8 tools', 'de'), '8 Werkzeuge');
});

test('Escape onceligi: gomulu sayfada Escape mevcut Kapat dugmesiyle sheet kapatir; HUD sheet cercevesi cam yuzey', () => {
  const js = read('assets/hud-surface.js');
  assert.match(js, /if \(e\.key !== 'Escape' \|\| e\.defaultPrevented\) return;/);
  assert.match(js, /if \(sh && x && sh\.classList\.contains\('on'\)\) \{ e\.preventDefault\(\); x\.click\(\); \}/);
  const css = read('assets/hud-vnext.css');
  assert.match(css, /#sheet \.sh\{background:rgba\(7,9,13,\.95\)!important;border-color:rgba\(40,217,236,\.22\)!important/);
});
