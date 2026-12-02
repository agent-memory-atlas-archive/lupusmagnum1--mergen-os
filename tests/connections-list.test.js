// Baglantilar listesi (plan A2): ne actigi/sure/dugme turu, Telegram belirteci reddi, kanal yuvalari, acilir pencere OAuth donusu, QR kodlayici.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const O = require('../services/connections-overview');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('her satirda ne actigi, tahmini sure ve dugme turu; kanal yuvalari deger tasimadan gelir', () => {
  const slots = [{ slot: 'ai', name: 'Mergen AI', connected: true, ok: true }, { slot: 'mergen', name: 'Mergen OS', connected: false }];
  const yt = { configured: () => true, slots: () => slots };
  const p = O.probe({ youtube: yt }, {}); assert.deepEqual(p.youtube.slots, [{ slot: 'ai', name: 'Mergen AI', connected: true }, { slot: 'mergen', name: 'Mergen OS', connected: false }]);
  const r = O.overview(p);
  for (const i of r.items) { assert.ok(i.unlocks && i.unlocks.tr && i.unlocks.en, i.id + ' ne acar'); assert.ok(i.minutes > 0, i.id); assert.ok(['page', 'youtube', 'google', 'composio', 'composio-own', 'telegram', 'keys'].includes(i.action), i.id); }
  assert.equal(r.items.find(i => i.id === 'youtube').slots.length, 2);
  assert.equal(r.valuesReturned, false);
  assert.equal(Array.isArray(r.goals), true, 'rehberli baglanti sihirbazi hedefleri (E1)');
  assert.equal(r.goals.find(g => g.id === 'ai_brain').nextId, 'llm');
  const rOk = O.overview({ llmReady: true });
  assert.equal(rOk.goals.find(g => g.id === 'ai_brain').ready, true);
});

test('Telegram belirteci reddedildiyse "yeniden baslat" degil "yeniden kopyala" denir; durum alani yalniz gerektiginde', () => {
  const B = require('../services/telegram-bridge'); const b = Object.create(B.prototype);
  process.env.TELEGRAM_BOT_TOKEN = 'gizli-belirtec'; try {
    b.running = false; b.tokenRejected = true; b.allowed = '';
    const s = b.status(); assert.equal(s.tokenRejected, true); assert.doesNotMatch(JSON.stringify(s), /gizli-belirtec/);
    const p = O.probe({ telegram: b }, {}); const it = O.overview(p).items.find(i => i.id === 'telegram');
    assert.match(it.note.tr, /reddetti/); assert.doesNotMatch(it.note.tr, /yeniden başlatın/);
    b.tokenRejected = false; assert.equal('tokenRejected' in b.status(), false);
  } finally { delete process.env.TELEGRAM_BOT_TOKEN; }
  assert.match(src('services/telegram-bridge.js'), /this\.running = true; this\.tokenRejected = false;/, 'yeni belirtecle yeniden baslarken sifirlanir');
});

test('YouTube donus sayfasi: acilir pencereyi bildirip kapatir; yalniz ayni kaynak, deger tasimaz', () => {
  const s = src('services/hud-server.js');
  assert.match(s, /new BroadcastChannel\('mergen-oauth'\)\.postMessage\(\{kind:'youtube',ok:\$\{ok\}\}\)/);
  assert.match(s, /window\.opener\.postMessage\(\{mergen:'oauth-done',kind:'youtube',ok:\$\{ok\}\},location\.origin\)/);
  assert.match(s, /window\.opener\.parent\.postMessage/, 'HUD sheet iframe icinden acilinca ust pencereye de bildirir');
  const c = src('apps/hud/assets/setup-connections.js');
  assert.match(c, /ev\.origin === root\.location\.origin/, 'baska kaynaktan mesaj yok sayilir');
  assert.match(c, /root\.open\(url, 'mergen-oauth', 'popup,width=520,height=700'\)/);
  assert.match(c, /function closeActivePopup\(/, 'Google/Composio/YouTube izin tamamlaninca acilir pencere otomatik kapanir');
  assert.match(c, /function checkPopupDone\(/);
  assert.match(src('services/workspace.js'), /opts && opts\.noOpen/, 'HUD kendi yonetimli acilir penceresini acarken ayri tarayici acilmaz');
});

test('guvenli kutu: belirtec yalniz kasa ucuna gider, bicim denetlenir, kutu temizlenir; sayfa listeyi kullanir', () => {
  const c = src('apps/hud/assets/setup-connections.js');
  assert.match(c, /fetch\('\/api\/setup\/key', \{ method: 'POST'[^]*name: 'TELEGRAM_BOT_TOKEN'/);
  assert.match(c, /type="password" autocomplete="off"/); assert.ok((c.match(/el\.value = ''/g) || []).length >= 2, 'basari ve hata yolunda temizlenir');
  assert.doesNotMatch(c, /localStorage|sessionStorage|console\.log/);
  const RE = /^\d{6,12}:[A-Za-z0-9_-]{30,}$/; assert.ok(RE.test('123456789:' + 'A'.repeat(35))); assert.ok(!RE.test('hello')); assert.ok(!RE.test('123:abc'));
  assert.ok(c.includes(String(RE).slice(1, -1)), 'istemcideki bicim ayni');
  const page = src('apps/hud/setup.html'); assert.match(page, /\/assets\/hud-qr\.js/); assert.match(page, /MergenConnections\.render\(\$\('ov'\),\$\('ovT'\)\)/);
  for (const id of ['c1', 'c4', 'c9']) assert.ok(page.includes(`id="${id}"`), 'dugmenin gotureceği bolum: ' + id);
});

test('QR kodlayici: surum secimi, bulucu desenleri ve dis okuyucuyla dogrulanmis cikti degismez', () => {
  const Q = require('../apps/hud/assets/hud-qr.js');
  const h = t => { const r = Q.encode(t); return [r.version, r.size, crypto.createHash('sha256').update(r.modules.map(x => x.map(b => (b ? 1 : 0)).join('')).join('/')).digest('hex').slice(0, 16)]; };
  // 2026-10-20: bu iki cikti jsQR 1.4.0 ile tarayicida cozuldu (Turkce karakter ve surum 7-10 dahil yedi ornek gecti)
  assert.deepEqual(h('https://t.me/BotFather'), [2, 25, 'd3411dae424fd024']);
  assert.deepEqual(h('y'.repeat(200)), [10, 57, '3837fca1bbeb241e']);
  const m = Q.encode('HELLO').modules; const finder = (x, y) => [0, 6].every(d => m[y][x + d] && m[y + d][x]);
  assert.ok(finder(0, 0) && finder(14, 0) && finder(0, 14), 'uc kosede bulucu');
  assert.throws(() => Q.encode('z'.repeat(400)), /cok uzun/);
  assert.match(Q.svg('x'), /^<svg [^>]*role="img"/); assert.doesNotMatch(Q.svg('<b>'), /<b>/);
});
