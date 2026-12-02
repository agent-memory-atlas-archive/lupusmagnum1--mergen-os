// Sistem merkezi sadelestirme (2026-10-16, docs/SISTEM-MERKEZI-SADELESTIRME-PLANI.md F adimi): kaynak denetimi.
// Her sistem sayfasinda giris cumlesi; her ayar kartinda uc satir aciklama ve rozet; Gelismis bolumu; yeni metinlerin 12 dilde karsiligi;
// yeni stil bloklarinda sabit renk yok; Sistem merkezi paneli yalniz var olan bilgiyi okur (yeni uc yok). Ag, DB ve gercek tarayici yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const HUD = path.join(__dirname, '..', 'apps', 'hud');
const read = f => fs.readFileSync(path.join(HUD, f), 'utf8');
const I = require('../apps/hud/assets/hud-i18n.js');
const PAIRS = require('../apps/hud/assets/hud-i18n-pages.js');
const L10N = ['es', 'fr', 'de', 'it', 'pt', 'ru', 'ar', 'ja', 'ko', 'zh-CN'];
const norm = s => String(s).replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const body = h => h.slice(h.indexOf('<main>'), h.indexOf('</main>'));
// Yeni ogelerin metin dugumleri: giris, aciklama satirlari, rozetler, Gelismis basligi ve notu
function newTexts(h) {
  const b = body(h), out = [];
  const grab = rx => { for (const m of b.matchAll(rx)) for (const t of m[1].split(/<[^>]+>/)) { const x = norm(t); if (x && !/^[·(]?$/.test(x)) out.push(x); } };
  grab(/<p class="hx-intro">([\s\S]*?)<\/p>/g); grab(/<dl class="hx-ex"[^>]*>([\s\S]*?)<\/dl>/g); grab(/<p class="hx-bdg"[^>]*>([\s\S]*?)<\/p>/g);
  grab(/<details class="hx-adv"[^>]*><summary>([\s\S]*?)<\/summary>/g); grab(/<p class="hx-advnote">([\s\S]*?)(?:<a |<\/p>)/g);
  return out;
}
// Temel sayfalar (alti gorev kartinin actiklari) ve Gelismis'teki sayfalar
const BASIC = ['llm', 'permissions', 'pcuse', 'integrations', 'voice-tr', 'mind', 'privacy', 'remote', 'safety'];
const ADV = ['operator', 'review', 'skills', 'devops', 'skill-factory', 'automation', 'capabilities', 'voice-packs'];

test('her sistem sayfasinda "bu sayfa ne ise yarar" girisi; temel sayfalarda ayar kartlari aciklamali ve rozetli', () => {
  for (const p of BASIC.concat(ADV)) assert.equal((body(read(p + '.html')).match(/<p class="hx-intro">/g) || []).length, 1, p + ': tek giris');
  for (const p of BASIC) {
    const b = body(read(p + '.html'));
    const sets = [...b.matchAll(/<div class="card" id="(set-[a-z-]+)"[\s\S]*?(?=<div class="card"|<details class="hx-adv"|<div class="grid"|$)/g)];
    assert.ok(sets.length >= 1, p + ': en az bir ayar karti');
    for (const m of sets) { assert.match(m[0], /<dl class="hx-ex"/, p + '#' + m[1] + ': uc satir'); assert.match(m[0], /<p class="hx-bdg"/, p + '#' + m[1] + ': rozet'); }
    // Her aciklama en az bir "ne/neyi" satiri ve tanim tasir; rozetler yalniz izinli siniflar
    for (const dl of b.matchAll(/<dl class="hx-ex"[^>]*>([\s\S]*?)<\/dl>/g)) { const dts = (dl[1].match(/<dt>/g) || []).length; assert.ok(dts >= 1 && dts === (dl[1].match(/<dd>/g) || []).length, p + ': dt/dd esit'); }
    for (const c of b.matchAll(/class="hx-b ([a-z]+)"/g)) assert.ok(['loc', 'cloud', 'cost', 'appr', 'rst', 'undo'].includes(c[1]), p + ': rozet ' + c[1]);
    if (p !== 'integrations') assert.match(b, /<details class="hx-adv" id="advanced"><summary><b>Gelişmiş<\/b>/, p + ': kapali Gelismis bolumu');
  }
  // Gelismis kapali baslar (open yok); #hedef icindeyse yardimci acar
  for (const p of BASIC.concat(ADV)) assert.doesNotMatch(read(p + '.html'), /<details class="hx-adv"[^>]*\sopen/, p);
  assert.match(read('assets/hud-surface.js'), /function openTarget\(\)[\s\S]*p\.nodeName === 'DETAILS' && !p\.open/);
});

test('yeni metinler 12 dilde: Turkce sayfalarda cift + on dil dosyasi, Ingilizce sayfalarda ana katalog satiri', () => {
  const pairIdx = new Map(PAIRS.map((p, i) => [norm(p[0]), i])); const rows = new Map(I.ROWS.map(r => [norm(r[0]), r]));
  const files = Object.fromEntries(L10N.map(l => [l, require('../apps/hud/assets/hud-i18n-pages-' + l + '.js')]));
  for (const p of BASIC.concat(ADV)) {
    const h = read(p + '.html'), tr = /<html lang="tr"/.test(h);
    for (const t of newTexts(h)) {
      if (tr) { const i = pairIdx.get(t); assert.ok(i != null, p + ': cift yok: ' + t); for (const l of L10N) assert.ok(typeof files[l][i] === 'string' && files[l][i].trim(), p + ' ' + l + ': ' + t); }
      else { const r = rows.get(t); assert.ok(r && r.length === 12 && r.every(Boolean), p + ': katalog satiri yok: ' + t); }
    }
  }
});

test('Sistem merkezi paneli: alti gorev karti tepsideki sayfalari acar; durum yalniz ana ekrandaki bilgiden; kapali Gelismis hatirlanir; yeni uc yok', () => {
  const vn = read('assets/hud-vnext.js'); const idx = read('index.html');
  const cards = vn.slice(vn.indexOf('var HUB_CARDS = ['), vn.indexOf('var HUB_ADV_KEY'));
  const keys = [...cards.matchAll(/\['([a-z]+)', '([^']+)', '([^']+)', \[([^\]]+)\]/g)];
  assert.deepEqual(keys.map(m => m[1]), ['brain', 'acts', 'accts', 'voice', 'data', 'phone']);
  for (const m of keys) {
    for (const k of [m[2], m[3]]) { const key = k.replace(/\\u2019/g, '’').replace(/\\u201c/g, '“').replace(/\\u201d/g, '”'); const r = I.ROWS.find(x => x[0] === key); assert.ok(r && r.length === 12, 'katalog: ' + key); }
    for (const h of [...m[4].matchAll(/'(\/[a-z-]+)'/g)].map(x => x[1])) assert.ok(idx.includes('<a href="' + h + '" data-sheet='), h + ' tepside');
  }
  const att = vn.slice(vn.indexOf('function hubAttention()'), vn.indexOf('function hubAttention()') + 900);
  assert.doesNotMatch(att, /getJSON|fetch\(|post\(/, 'durum satiri istek atmaz'); assert.match(att, /model\.kill === true/); assert.match(att, /model\.pending/);
  const hub = vn.slice(vn.indexOf('function openHub()'), vn.indexOf('var HUB_CARDS = ['));
  assert.doesNotMatch(hub, /getJSON|fetch\(|setPref\(|approve/, 'panel yalniz okur ve sayfa acar');
  assert.match(hub, /<details class="hx-hubadv"' \+ \(advOpen \? ' open' : ''\)/, 'Gelismis kapali baslar, tercih bu tarayicida');
  assert.match(hub, /localStorage\.setItem\(HUB_ADV_KEY, d\.open \? '1' : '0'\)/);
  for (const k of ['Advanced', 'Everything is fine', 'Needs your attention', 'Attention', 'Kill switch is on', 'Approvals waiting', 'No AI model ready', 'Spending limit', 'This section is for development, auditing and troubleshooting. Not needed for everyday use.']) { const r = I.ROWS.find(x => x[0] === k); assert.ok(r && r.length === 12 && r.every(Boolean), k); }
});

test('yeni stil bloklari: sabit renk yok (yalniz mevcut belirtecler)', () => {
  const sf = read('assets/hud-surface.css'); const a = sf.indexOf('Sistem sayfalari sade duzen'); assert.ok(a > 0);
  assert.doesNotMatch(sf.slice(a).replace(/\/\*[\s\S]*?\*\//g, ''), /#[0-9a-fA-F]{3,8}\b|rgba?\(\d/, 'hud-surface.css sade duzen blogu');
  const vc = read('assets/hud-vnext.css'); const b = vc.indexOf('Sistem merkezi v2 (2026-10-16)'); assert.ok(b > 0); const e = vc.indexOf('@media (prefers-reduced-motion:reduce){.hx-hcard', b); assert.ok(e > b);
  assert.doesNotMatch(vc.slice(b, e).replace(/\/\*[\s\S]*?\*\//g, ''), /#[0-9a-fA-F]{3,8}\b|rgba?\(\d/, 'hud-vnext.css hub blogu');
});

test('Ctrl+K ayar kisa yollari sayfayi acar ve ilgili ayara kaydirir (2026-10-17, kucuk kalan)', () => {
  const v = fs.readFileSync(path.join(__dirname, '..', 'apps/hud/assets/hud-vnext.js'), 'utf8');
  assert.ok(v.includes("openPage('/llm#set-cost')") && v.includes("openPage('/review#quiet')"));
  assert.ok(v.includes("var parts = String(href).split('#')") && v.includes("f.src = f.src.split('#')[0] + '#' + parts[1]"), 'hedef iframe adresine eklenir');
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'apps/hud/llm.html'), 'utf8').includes('id="set-cost"')); assert.ok(fs.readFileSync(path.join(__dirname, '..', 'apps/hud/review.html'), 'utf8').includes('id="quiet"'));
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'apps/hud/assets/hud-surface.js'), 'utf8').includes("addEventListener('hashchange', openTarget)"), 'sayfa #hedefe kaydirir');
});
