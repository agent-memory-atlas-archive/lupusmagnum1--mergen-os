// Tanitim sitesi iskeleti (site/, lansman plani §5): statik, cerezsiz, dis betik/yazi tipi/sayac yok, sahte baglanti yok, yasak iddia yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'site', 'index.html'), 'utf8');

test('site: Ingilizce, dis kaynak yok (betik, yazi tipi, sayac, iframe), cerez yok', () => {
  assert.match(html, /<html lang="en">/);
  assert.doesNotMatch(html, /<script[^>]+src=/i, 'dis betik yok');
  assert.doesNotMatch(html, /<link[^>]+href="https?:/i, 'dis stil/yazi tipi yok');
  assert.doesNotMatch(html, /<img[^>]+src="https?:/i); assert.doesNotMatch(html, /<iframe/i);
  assert.doesNotMatch(html, /document\.cookie|localStorage|gtag|googletagmanager|plausible|umami|analytics/i);
  for (const f of ['site/assets/logo.png', 'site/favicon.ico']) assert.ok(fs.existsSync(path.join(__dirname, '..', f)), f);
});

test('site: bos baglanti gizlenir (sahte adres yok); yasak iddialar yok', () => {
  assert.match(html, /const LINKS = \{ github: '', discussions: '', security: '', download: '' \};/);
  assert.match(html, /\[data-link\]:not\(\[href\]\)\{display:none\}/);
  assert.doesNotMatch(html, /href="#"/);
  const text = html.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ');   // yalniz gorunen metin (CSS'teki 100% iddia degil)
  for (const re of [/unhackable/i, /100\s*%/, /guarantee/i, /make money|earn \$|passive income/i, /never makes? mistakes/i, /\d[\d,.]*\s*(users|downloads|stars)/i])
    assert.doesNotMatch(text, re, String(re));
});

test('site/security.html: ayni kurallar (dis kaynak/cerez yok, yasak iddia yok), her madde depodaki dosyaya dayanir', () => {
  const sec = fs.readFileSync(path.join(__dirname, '..', 'site', 'security.html'), 'utf8');
  assert.match(sec, /<html lang="en">/);
  assert.doesNotMatch(sec, /<script[^>]+src=/i); assert.doesNotMatch(sec, /<link[^>]+href="https?:/i); assert.doesNotMatch(sec, /<iframe/i);
  assert.doesNotMatch(sec, /document\.cookie|localStorage|gtag|googletagmanager|plausible|umami/i);
  assert.match(sec, /const LINKS = \{ github: '', discussions: '', security: '', download: '' \};/);
  assert.doesNotMatch(sec, /href="#"/);
  const text = sec.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ');
  for (const re of [/unhackable/i, /100\s*%/, /guarantee/i, /never makes? mistakes/i]) assert.doesNotMatch(text, re, String(re));
  for (const m of sec.matchAll(/data-src="([^"]+)"/g)) assert.ok(fs.existsSync(path.join(__dirname, '..', m[1])), m[1]);
});

test('site: karakter gorselleri, varlik basvurulari ve boyut limitleri (bolum 10d)', () => {
  // Sitede basvurulan tum assets/... dosyalari mevcut
  const assetMatches = Array.from(html.matchAll(/(?:src|href|content)="((?:site\/)?assets\/[^"]+)"/g));
  assert.ok(assetMatches.length >= 4, 'en az 4 varlik basvurusu bulunmali');
  for (const m of assetMatches) {
    const rel = m[1].replace(/^site\//, '');
    const full = path.join(__dirname, '..', 'site', rel);
    assert.ok(fs.existsSync(full), `basvurulan varlik bulunamadi: ${rel}`);
  }

  // Karakter varliklari ve boyut tavanlari (IS-PLANI §10d)
  const specs = [
    { file: 'site/assets/character/hero.webp', maxKb: 220 },
    { file: 'site/assets/character/approval.webp', maxKb: 160 },
    { file: 'site/assets/character/emblem.webp', maxKb: 80 },
    { file: 'site/assets/character/og.png', maxKb: 300 },
  ];
  for (const s of specs) {
    const p = path.join(__dirname, '..', s.file);
    assert.ok(fs.existsSync(p), `${s.file} mevcut olmali`);
    const size = fs.statSync(p).size;
    assert.ok(size <= s.maxKb * 1024, `${s.file} boyutu (${size} B) <= ${s.maxKb} KB olmali`);
  }

  // Toplam site varlik boyutu <= 1 MB (1048576 B)
  function getDirSize(dir) {
    let total = 0;
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, item.name);
      if (item.isDirectory()) total += getDirSize(full);
      else total += fs.statSync(full).size;
    }
    return total;
  }
  const totalAssets = getDirSize(path.join(__dirname, '..', 'site', 'assets'));
  assert.ok(totalAssets <= 1024 * 1024, `toplam site varligi (${totalAssets} B) <= 1 MB olmali`);

  // Tum <img> etiketlerinde alt, width, height zorunlu
  for (const imgTag of html.matchAll(/<img[^>]+>/g)) {
    const tag = imgTag[0];
    assert.match(tag, /\balt="[^"]*"/, `her img alt etiketine sahip olmali: ${tag}`);
    assert.match(tag, /\bwidth="\d+"/, `her img width etiketine sahip olmali: ${tag}`);
    assert.match(tag, /\bheight="\d+"/, `her img height etiketine sahip olmali: ${tag}`);
  }

  // Yapay zeka konsept aciklamasi (lisans/telif notu)
  assert.match(html, /Character art: concept illustrations made with AI tools for the Mergen OS project\./);
});

test('site: slogan "Asks. Acts. Proves." uygulandi, eski slogan kalmadi (bolum 10c)', () => {
  assert.match(html, /const SLOGAN = 'Asks\. Acts\. Proves\.';/);
  assert.match(html, /const SLOGANS = \['Asks\. Acts\. Proves\.'\];/);
  assert.doesNotMatch(html, /never\s+misses/i, 'site/index.html icinde eski slogan kalmamali');
  assert.match(html, /id="slogan"/, 'slogan id element mevcut olmali');
  const demo = fs.readFileSync(path.join(__dirname, '..', 'docs', 'DEMO-SCRIPT.md'), 'utf8');
  assert.doesNotMatch(demo, /\[SLOGAN\]/, 'DEMO-SCRIPT.md icinde [SLOGAN] yer tutucusu kalmamali');
  assert.match(demo, /Asks\. Acts\. Proves\./, 'DEMO-SCRIPT.md icinde Asks. Acts. Proves. yer almali');
});

