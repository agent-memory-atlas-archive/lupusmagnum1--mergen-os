// U5 (tek dil): kaynagi Ingilizce ekranlarin Turkcesi (hud-i18n-tr.js, addSource) ve Turkce arayuzde Ingilizce dugme kalmamasi.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const src = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const fresh = () => { for (const m of ['../apps/hud/assets/hud-i18n.js', '../apps/hud/assets/hud-i18n-tr.js']) delete require.cache[require.resolve(m)]; return require('../apps/hud/assets/hud-i18n.js'); };
const { ROWS: TR } = require('../apps/hud/assets/hud-i18n-tr.js');

test('U5: satirlar tutarli; ana katalogla cakismaz; Turkce karsilik bos ya da ayni degil', () => {
  const I = fresh(); const keys = TR.map(r => r[0].replace(/\s+/g, ' ').trim());
  assert.equal(new Set(keys).size, keys.length, 'yinelenen anahtar yok');
  for (const r of TR) { assert.equal(r.length, 2, r[0]); assert.ok(r[1] && r[1] !== r[0], r[0]); assert.ok(!I.ROWS.some(x => x[0] === r[0]), 'ana katalogda zaten var: ' + r[0]); }
});

test('U5: addSource yalniz Turkceyi ekler; Ingilizce ve diger diller aynen; var olani ezmez; satir kirilan metin de eslesir', () => {
  const I = fresh(); assert.equal(I.t('Test sample limits', 'tr'), 'Test sample limits', 'eklenmeden once cevrilmez');
  assert.equal(I.addSource(TR), TR.length);
  assert.equal(I.t('Test sample limits', 'tr'), 'Deneme test sınırları'); assert.equal(I.t('Test sample limits', 'en'), 'Test sample limits'); assert.equal(I.t('Test sample limits', 'de'), 'Test sample limits');
  assert.equal(I.t('  Paste the Client ID and\n   Client Secret below.  ', 'tr'), '  Client ID ve Client Secret değerlerini aşağıya yapıştırın.  ');
  const approve = I.ROWS.find(r => r[0] === 'Approve'); assert.equal(I.addSource([['Approve', 'BOZUK']]), 0); assert.equal(I.t('Approve', 'tr'), approve[1], 'ana katalog ezilmez');
});

test('U5: Turkce arayuzde kaynagi Ingilizce sayfalarin dugmeleri Turkce (sayfa metni taramasi)', () => {
  const I = fresh(); I.addSource(TR);
  const KEEP = /^(Mergen|YouTube|Telegram|Gmail|Google|Composio|Notion|GitHub|Slack|OK|✕|×|↗|←|→|[^A-Za-z]*)$/;   // marka ve isaretler
  const bad = [];
  for (const page of ['apps/hud/setup.html', 'apps/hud/welcome.html', 'apps/hud/products.html', 'apps/hud/performance.html']) {
    const html = src(page).replace(/<script[\s\S]*?<\/script>/g, '');
    for (const m of html.matchAll(/<button\b[^>]*>([^<]{2,80})<\/button>/g)) {
      const t = m[1].replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); if (!t || KEEP.test(t) || /[çğıöşüÇĞİÖŞÜ]/.test(t)) continue;
      if (I.t(t, 'tr') === t) bad.push(page.split('/').pop() + ': ' + t);
    }
  }
  assert.deepEqual(bad, [], 'Turkce karsiligi olmayan dugme');
});

test('U5: yukleme yollari ve karsilama basliklari', () => {
  assert.match(src('apps/hud/index.html'), /<script src="\/assets\/hud-i18n\.js"><\/script><script src="\/assets\/hud-i18n-tr\.js"><\/script>/);
  assert.match(src('apps/hud/assets/hud-surface.js'), /load\('\/assets\/hud-i18n-tr\.js', pages\)/);
  const w = src('apps/hud/welcome.html');   // tek sozcuk vurgular (on, read, voice, run) baska sayfalari bozmasin diye eşsiz
  for (const em of ['around', 'look through', 'speaking voice', 'get going']) { assert.ok(w.includes('<em>' + em + '</em>'), em); assert.ok(TR.some(r => r[0] === em), em); }
});
