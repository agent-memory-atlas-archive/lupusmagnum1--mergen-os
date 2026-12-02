// Kart suruklemesi (ana ekran kart secici) ve telefon sayfasindaki ana ekran kartlari: kaynak sabitlemeleri. Ag veya tarayici yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const HUD = path.join(__dirname, '..', 'apps', 'hud');
const read = f => fs.readFileSync(path.join(HUD, f), 'utf8');
const I = require('../apps/hud/assets/hud-i18n.js');

test('kart secici: surukle birak yalniz gosterilen kartlarda; sira tercihe yazilir; ok dugmeleri kalir', () => {
  const vn = read('assets/hud-vnext.js');
  const m = vn.match(/function moveCard\(list, from, to\) \{[^\n]+\}/); assert.ok(m, 'saf siralama islevi'); const moveCard = new Function(m[0] + '; return moveCard;')();
  assert.deepEqual(moveCard(['a', 'b', 'c', 'd'], 'd', 'a'), ['d', 'a', 'b', 'c']); assert.deepEqual(moveCard(['a', 'b', 'c', 'd'], 'a', 'c'), ['b', 'c', 'a', 'd']);
  for (const [f, t] of [['x', 'a'], ['a', 'x'], ['a', 'a']]) assert.equal(moveCard(['a', 'b'], f, t), null, f + '>' + t); const src = ['a', 'b']; moveCard(src, 'b', 'a'); assert.deepEqual(src, ['a', 'b'], 'girdi degismez');
  assert.match(vn, /if \(prefs\.cards\.indexOf\(k\) < 0\) return; l\.draggable = true;/, 'gizli kart suruklenmez'); assert.match(vn, /var next = moveCard\(prefs\.cards, from, k\); if \(!next\) return; setPref\('cards', next\);/);
  assert.match(vn, /button\[data-mv\]/, 'klavye icin ok dugmeleri duruyor'); const css = read('assets/hud-vnext.css'); assert.match(css, /\.hx-cardpick label\.over\{border-color:rgba\(var\(--t-cyan\),\.7\)/, 'renkler belirtec');
});

test('telefon sayfasi: ekip durumu, gelir hedefi ve sistem kartlari salt-okunur; uc yoksa gizli; etiketler 12 dilde', () => {
  const m = read('m.html'); for (const id of ['teamLive', 'rev', 'sysx']) assert.match(m, new RegExp('id="' + id + '"'), id);
  assert.match(m, /<div class="sec" id="revH" hidden>REVENUE<\/div><div id="rev" hidden><\/div>/); assert.match(m, /<div class="sec" id="sysH" hidden>SYSTEM<\/div>/);
  const blk = m.slice(m.indexOf('/* Ana ekranla ayni kartlar'), m.indexOf('<script>(function(){ try{ var p=window.MergenPrefs.load()'));
  for (const u of ['/api/crew/status', '/api/revenue-goals', '/api/overview']) assert.ok(blk.includes("get('" + u + "')"), u);
  assert.doesNotMatch(blk, /method:\s*'POST'|\/command|\/api\/approvals|\/api\/guard|\/api\/ops/, 'yalniz okuma; onay, komut veya ayar degisikligi yok'); assert.doesNotMatch(blk, /innerHTML=[^;]*\+\s*(a|g|o|d)\.[a-zA-Z]+\s*\+/, 'ham veri kacissiz yazilmaz');
  assert.match(blk, /esc\(a\.name\)/); assert.match(blk, /esc\(String\(a\.task\|\|''\)\.slice\(0,90\)\)/);
  for (const k of ['REVENUE', 'Working now', 'No one is working right now', 'tasks today', 'this week', 'Model calls today', 'days left', 'No monthly goal is set.']) { const row = I.ROWS.find(r => r[0] === k); assert.ok(row && row.length === 12 && row.every(Boolean), k); }
  assert.equal(I.t('No one is working right now', 'tr'), 'Şu an çalışan uzman yok');
});

test('cekmece: hizli girisler korunur; Sistem merkezi gruplari kademeli acilir; tum sayfalar merkezden erisilebilir', () => {
  const vn = read('assets/hud-vnext.js'); const q = vn.slice(vn.indexOf('var AREAS = '), vn.indexOf('function openArea')); assert.ok(q); const quick = [...q.matchAll(/'(\/[a-z-]+)'/g)].map(m => m[1]);
  assert.deepEqual([...q.matchAll(/\['([A-Z][a-z]+)', \[/g)].map(m => m[1]), ['Today', 'Create', 'Automation', 'Settings', 'Help'], 'U4: bes baslik'); const idx = read('index.html'); for (const h of quick) assert.ok(idx.includes('<a href="' + h + '" data-sheet='), h + ' cekmecede var olan bir sayfa');
  assert.match(vn, /ar\[2\] === 'inbox'\) openInbox\(\); else openHub\(\);/, 'Gelen Kutusu ve Sistem merkezi baslik icinden'); assert.match(vn, /body\.querySelectorAll\('\.hx-tgrp'\)\.forEach\(function \(o\) \{ o\.hidden = true; \}\);/, 'kalan baglantilar silinmez, gizlenir');
  assert.match(vn, /adv\.map\(function \(grp, index\) \{ return '<details class="hx-hubg"/, 'gruplar yerel details ile acilir (2026-10-16: kapali Gelismis bolumunde)'); assert.match(vn, /index === 0 \? ' open' : ''/, 'ilk kategori dogrudan gorunur'); assert.match(vn, /data-open="' \+ href/); assert.doesNotMatch(vn, /hx3-fly|hx3-gh/, 'acilir alt menuler kaldirildi');
  assert.match(read('assets/hud-vnext.css'), /\.hx-tray\.hx3-compact\{bottom:auto;max-height:/);
});

test('ayarlar: sik kontroller gorunur; gelistirici ve ses ozellikleri acilir bolumde kalir', () => {
  const vn = read('assets/hud-vnext.js'); const settings = vn.slice(vn.indexOf('function renderSettings()'), vn.indexOf('function togglePop('));
  assert.match(settings, /id="hxLang"[\s\S]*id="hxMotion"[\s\S]*id="hxDensity"[\s\S]*id="hxNotifRow"/);
  assert.match(settings, /<details class="hx-settings-more"[\s\S]*id="hxDevT"[\s\S]*id="hxVoiceRepliesRow"[\s\S]*id="hxVoiceRow"/);
  assert.match(settings, /moreOpen \? ' open' : ''/, 'dil degisince bolum durumu korunur');
  const label = I.ROWS.find(r => r[0] === 'More settings'); assert.ok(label && label.length === 12 && label.every(Boolean));
  assert.equal(I.t('More settings', 'tr'), 'Diğer ayarlar');
});

test('sohbet sonmesi: girdi yokken baloncuklar soluklasir, silinmez; yazinca, ustune gelince, yeni mesajda geri gelir; onay bekleyen solmaz', () => {
  const vn = read('assets/hud-vnext.js'); const blk = vn.slice(vn.indexOf('// ---------------- Sohbet sonmesi'), vn.indexOf('// ---------------- HUD v3'));
  assert.match(blk, /var IDLE_MS = 75000/); assert.match(blk, /new MutationObserver\(chatWake\)\.observe\(c, \{ childList: true, subtree: true \}\)/, 'yeni mesaj uyandirir'); assert.match(blk, /el\.querySelector\('\.typing'\)/, 'Mergen calisirken sonmez');
  assert.doesNotMatch(blk, /\.remove\(\)|innerHTML|removeChild|fetch\(|localStorage/, 'mesaj silinmez, veri degismez'); assert.match(vn, /trayExtras\(\); chatIdleInit\(\);/);
  const css = read('assets/hud-vnext.css'); assert.match(css, /#chat\.hx-idle \.msg\{opacity:\.07\}/); assert.match(css, /#chat\.hx-idle \.msg:has\(\.pend\),#chat\.hx-idle \.msg\.sys\{opacity:1\}/); assert.match(css, /prefers-reduced-motion:reduce\)\{#chat \.msg\{transition:none\}\}/);
});
