'use strict';
require('./helpers/env');
// Ö8 (tarama 2026-11-11 §3.2-5): dis icerik (e-posta konusu/gonderen, bildirim, sosyal etkilesim) HUD'a kacissiz girerse yerel XSS olur;
// HUD oturumu yetkili oldugu icin onay verebilir. Bu test innerHTML/insertAdjacentHTML satirlarinda dis icerik alanlarinin
// kacis fonksiyonu (esc, esc2, md, escapeHtml) icinde kullanildigini durağan olarak denetler.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', 'apps', 'hud');
const EXTERNAL = /\$\{\s*([a-z_$][\w$]*)\.(subject|sender|snippet|platform|category|keyword|fromName|appName|notifTitle)\b[^}]*\}/gi;
const files = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(js|html)$/.test(e.name)) files.push(p); } })(ROOT);

test('HUD: dis icerik alanlari kacissiz innerHTML ile cizilmez', () => {
  const bad = [];
  for (const f of files) {
    fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
      if (!/innerHTML\s*\+?=|insertAdjacentHTML/.test(line)) return;
      for (const m of line.matchAll(EXTERNAL)) bad.push(path.relative(ROOT, f) + ':' + (i + 1) + ' ' + m[0].slice(0, 60));
    });
  }
  assert.deepStrictEqual(bad, []);
});

test('HUD setup: sosyal etkilesim satiri ve tetikleyiciler kacislidir', () => {
  const s = fs.readFileSync(path.join(ROOT, 'setup.html'), 'utf8');
  assert.match(s, /esc2\(r\.platform\)/);
  assert.match(s, /esc2\(r\.action\)/);
  assert.match(s, /esc2\(String\(r\.text\|\|''\)\.slice\(0,70\)\)/);
  assert.match(s, /esc2\(t\.keyword\)/);
  assert.match(s, /esc2\(j\.error\|\|'Starting…'\)/);
  assert.match(s, /esc2\(a\.slug\)/);
  assert.match(s, /esc2\(a\.name\)/);
  assert.match(s, /esc2\(c\.name\)/);
});

test('HUD declutter, wallpaper, store ve index dis icerik alanlari kacislidir', () => {
  const declutter = fs.readFileSync(path.join(ROOT, 'assets', 'hud-declutter.js'), 'utf8');
  assert.match(declutter, /esc\(it\.name\)/);
  assert.match(declutter, /esc\(it\.group\)/);
  assert.match(declutter, /esc\(\(data && data\.error\) \|\| 'Hata'\)/);

  const cont = { innerHTML: '', querySelector: () => null };
  const mod = require('../apps/hud/assets/hud-declutter.js');
  mod.renderCard({
    ok: true,
    folder: '<script>x</script>',
    loose: 1,
    groups: { '<b>G</b>': 1 },
    items: [{ name: '<img src=x onerror=alert(1)>.pdf', group: 'Belgeler' }]
  }, cont);
  assert.ok(!cont.innerHTML.includes('<img src=x'), 'declutter dosya adi kacisli olmalidir');
  assert.ok(!cont.innerHTML.includes('<script>x'), 'declutter klasor adi kacisli olmalidir');

  const wallpaper = fs.readFileSync(path.join(ROOT, 'wallpaper.html'), 'utf8');
  assert.match(wallpaper, /esc\(n\.title\)/);
  assert.match(wallpaper, /esc\(n\.source\)/);

  const store = fs.readFileSync(path.join(ROOT, 'store.html'), 'utf8');
  assert.match(store, /esc\(p\.description\)/);
  assert.match(store, /esc\(r\.description\)/);

  const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(index, /escHtml\(e\.n\)/);
  assert.match(index, /escHtml\(r\.rule\)/);
});
