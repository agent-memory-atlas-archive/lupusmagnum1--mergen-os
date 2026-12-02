'use strict';
// Ortak sekme seridi (apps/hud/assets/hud-tabs.js, plan 8c): her gruptaki sayfa dosyasi var ve betigi yukluyor; her etiket 12 dilde dolu.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const HUD = path.join(__dirname, '..', 'apps', 'hud');
const T = require(path.join(HUD, 'assets', 'hud-tabs.js'));
const I = require(path.join(HUD, 'assets', 'hud-i18n.js'));
// Route -> dosya (route adiyla ayni olmayanlar)
const FILE = { '/factory': 'skill-factory.html', '/workflow-cost': 'insights.html', '/launch': 'revenue-launch.html' };

test('hud-tabs: her gruptaki sayfa var ve seridi yukluyor', () => {
  const seen = new Set();
  for (const [, pages] of T.GROUPS) for (const [route] of pages) {
    assert.ok(!seen.has(route), 'iki grupta: ' + route); seen.add(route);
    const f = path.join(HUD, FILE[route] || route.slice(1) + '.html');
    assert.ok(fs.existsSync(f), 'sayfa yok: ' + route);
    assert.match(fs.readFileSync(f, 'utf8'), /<script src="\/assets\/hud-tabs\.js" defer><\/script>/, 'betik yok: ' + route);
  }
});

test('hud-tabs: grup ve sayfa adlari 12 dilde', () => {
  for (const k of Object.keys(T.W)) assert.strictEqual(T.W[k].length, T.LANGS.length, 'eksik dil: ' + k);
  for (const [g, pages] of T.GROUPS) {
    assert.ok(T.W[g], 'grup adi yok: ' + g);
    for (const [route, label] of pages) {
      if (label.startsWith('=')) { assert.ok(T.W[label.slice(1)], 'ad yok: ' + route); continue; }
      for (const l of T.LANGS) if (l !== 'en') assert.notStrictEqual(I.t(label, l), label, route + ' cevrilmiyor: ' + l);
    }
  }
});

test('hud-tabs: kendi seridi olan sayfa (creator, video yolu) bu seridi gostermez ama grupta baglanti olarak kalir (K1)', () => {
  assert.deepStrictEqual(T.OWN_STRIP, ['/creator']);
  const inGroup = T.GROUPS.some(([, pages]) => pages.some(([r]) => r === '/creator'));
  assert.ok(inGroup, 'creator diger sayfalarin seridinde kalmali');
  assert.match(fs.readFileSync(path.join(HUD, 'creator.html'), 'utf8'), /video-path\.js/, 'creator kendi video yolu seridini yuklemeli');
});
