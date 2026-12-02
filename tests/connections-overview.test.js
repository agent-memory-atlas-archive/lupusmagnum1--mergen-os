// Baglanti durumu ozeti (connections-overview/1, kullanici paketi madde 4): salt-okunur; yalniz ad varligi, deger donmez; resmi adresler sabit.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const O = require('../services/connections-overview');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('durumlar: yalniz ayar adinin varligi ve servis durumu; deger hic donmez; gerekli eksikler listelenir', () => {
  const SECRET = 'cok-gizli-deger-123';
  const r = O.overview({ env: { TELEGRAM_BOT_TOKEN: SECRET, COMPOSIO_API_KEY: '  ' }, llmReady: false, workspace: { state: 'needs-keys', configured: true }, youtube: { client: true, connectedSlots: 0 } });
  const by = Object.fromEntries(r.items.filter(i => !i.toolkit).map(i => [i.id, i.status]));   // Composio uygulama satirlari ayri testte (composio-social)
  assert.ok(r.items.filter(i => i.toolkit).every(i => i.status === 'missing'), 'Composio anahtari yokken uygulama satirlari eksik');
  assert.deepEqual(by, { llm: 'missing', google: 'partial', youtube: 'partial', composio: 'missing', telegram: 'partial', stock: 'missing' });
  assert.deepEqual(r.requiredMissing, ['llm']); assert.equal(r.connected, 0, 'Telegram belirteci var ama eslesme yok: yarim'); assert.equal(r.valuesReturned, false); assert.ok(!JSON.stringify(r).includes(SECRET), 'deger yok');
  const ok = O.overview({ env: { PIXABAY_API_KEY: 'k' }, llmReady: true, workspace: { state: 'ready', authorized: true }, youtube: { connectedSlots: 2 } });
  assert.deepEqual(ok.items.filter(i => i.status === 'connected').map(i => i.id), ['llm', 'google', 'youtube', 'stock']); assert.deepEqual(ok.requiredMissing, []);
});

test('her oge: TR/EN ad ve adimlar, resmi https adresleri, Setup Center ya da /llm hedefi; yonlendirir, kendisi baglamaz', () => {
  for (const i of O.overview({}).items) {
    assert.ok(i.label.tr && i.label.en, i.id); assert.ok(i.steps.tr.length >= 2 && i.steps.tr.length === i.steps.en.length, i.id);
    assert.ok(i.links.length && i.links.every(l => { const u = new URL(l.url); return u.protocol === 'https:' && !u.search && !u.username; }), i.id);
    assert.ok(/^\/(llm|setup#c\d)$/.test(i.go), i.id);
  }
  const s = src('services/connections-overview.js'); assert.doesNotMatch(s, /fetch\(|https?\.request|writeFile|INSERT|UPDATE|authUrl|spawn/, 'ag, yazma, OAuth yok');
  const setup = src('apps/hud/setup.html'); for (const id of ['c2', 'c4', 'c8', 'c9']) assert.ok(setup.includes(`id="${id}"`), 'hedef bolum var: ' + id);
  const list = src('apps/hud/assets/setup-connections.js');   // plan A2: liste ayri betikte cizilir
  assert.ok(list.includes("fetch('/api/setup/overview')") && list.includes('rel="noopener noreferrer"'), 'resmi adres yeni sekmede');
  const ro = src('services/hud/routes-ops.js'); const k = ro.indexOf("'/api/setup/overview'"); assert.ok(k > 0 && ro.slice(k, k + 300).includes('{ local: true }'));
  assert.ok(src('services/core/capabilities.js').includes("Kurulum (/setup)"), 'yetenek dokumunde');
});

test('probe: servis yoksa hata firlatmaz; yuva listesi bagli sayilir', () => {
  const p = O.probe({ youtube: { configured: () => true, slots: () => [{ slot: 'ai', connected: true }, { slot: 'x', connected: false }] }, workspace: { status: () => ({ state: 'ready', configured: true }) } }, {});
  assert.deepEqual([p.youtube.client, p.youtube.connectedSlots, p.workspace.state], [true, 1, 'ready']);
  assert.doesNotThrow(() => O.probe({ youtube: { slots: () => { throw new Error('x'); } } }, {}));
});

test('Telegram: belirtec + eslesme = bagli; belirtec var eslesme yok = yarim ve kod notu; kopru kapali = yeniden baslat notu; belirtec/sohbet no donmez', () => {
  const st = t => O.overview({ env: {}, telegram: t }).items.find(i => i.id === 'telegram');
  assert.deepEqual([st({}).status, st({}).note], ['missing', null]);
  const wait = st({ configured: true, running: true, paired: false, pairCode: '482913' }); assert.equal(wait.status, 'partial'); assert.match(wait.note.tr, /Eşleştirme kodu: 482913/); assert.match(wait.note.en, /Pairing code: 482913/);
  assert.equal(st({ configured: true, running: true, paired: false, pairCode: 'x1' }).note, null, 'gecersiz kod gosterilmez');
  assert.match(st({ configured: true, running: false, paired: false }).note.en, /restart Mergen/);
  const ok = st({ configured: true, running: true, paired: true, pairCode: null }); assert.deepEqual([ok.status, ok.note], ['connected', null]);
  const rej = st({ configured: true, running: false, paired: true, pairCode: null, tokenRejected: true }); assert.equal(rej.status, 'partial', 'eslesmis ama reddedilen belirtec BAGLI gorunmez'); assert.match(rej.note.tr, /reddetti/);
  const help = src('apps/hud/assets/setup-connections.js'); assert.match(help, /telegramHelp\(\) \+ '<\/div><\/div>'/); for (const k of ['web.telegram.org', 't.me/SpamBot', '/mybots', '/start', 'href="/m"']) assert.ok(help.includes(k), k);
  assert.doesNotMatch(wait.steps.tr.join(' '), /yeniden başlatın/, 'belirtec kaydedilince kopru kendiliginden baslar');
  const TB = require('../services/telegram-bridge'); const prev = { t: process.env.TELEGRAM_BOT_TOKEN, c: process.env.TELEGRAM_ALLOWED_CHAT_ID };
  process.env.TELEGRAM_BOT_TOKEN = 'gizli-belirtec-999'; delete process.env.TELEGRAM_ALLOWED_CHAT_ID;
  try { const b = new TB({ eventBus: { emit() {}, on() {} }, agent: {} }); b.running = true; b.pairCode = '123456';
    const s = b.status(); assert.deepEqual(s, { configured: true, running: true, paired: false, pairCode: '123456' }); assert.doesNotMatch(JSON.stringify(s), /gizli-belirtec/);
    b.allowed = '777'; assert.deepEqual(b.status(), { configured: true, running: true, paired: true, pairCode: null }); assert.doesNotMatch(JSON.stringify(b.status()), /777/, 'sohbet no donmez');
    const p = O.probe({ telegram: b }, {}); assert.deepEqual(p.telegram, { configured: true, running: true, paired: true, pairCode: null });
  } finally { if (prev.t === undefined) delete process.env.TELEGRAM_BOT_TOKEN; else process.env.TELEGRAM_BOT_TOKEN = prev.t; if (prev.c !== undefined) process.env.TELEGRAM_ALLOWED_CHAT_ID = prev.c; }
  assert.match(src('app.js'), /services\.telegram = telegram;/); assert.match(src('apps/hud/assets/setup-connections.js'), /\(i\.note \? '<div class="ov-note">'/);
});

test('Google ve Composio (2026-10-17): sunucu calisiyor diye "bagli" sayilmaz; hesap izni / uygulama hesabi gerekir; eksikse ne yapilacagi soylenir', () => {
  const it = (p, id) => O.overview(p).items.find(i => i.id === id);
  let g = it({ workspace: { state: 'ready', configured: true, authorized: false } }, 'google'); assert.equal(g.status, 'partial'); assert.match(g.note.tr, /Google hesap izni verilmemiş/); assert.match(g.note.en, /permission not granted/);
  g = it({ workspace: { state: 'ready', configured: true, authorized: true } }, 'google'); assert.deepEqual([g.status, g.note], ['connected', null]);
  let c = it({ env: { COMPOSIO_API_KEY: 'test-value' }, composioApps: 0 }, 'composio'); assert.equal(c.status, 'partial'); assert.match(c.note.tr, /hiçbir uygulama hesabı bağlı değil/);
  c = it({ env: { COMPOSIO_API_KEY: 'test-value' }, composioApps: 2 }, 'composio'); assert.deepEqual([c.status, c.note], ['connected', null]); assert.equal(it({ env: {} }, 'composio').status, 'missing');
  // izin klasoru: yalniz hesap belirteci dosyasi varsa yetkili (icerik okunmaz)
  const fs2 = require('fs'), path2 = require('path'), os2 = require('os'); const W = require('../services/workspace'); const dir = path2.join(process.env.MERGEN_DATA_DIR, 'google-creds'); fs2.mkdirSync(dir, { recursive: true });
  const auth = () => W.prototype.authorized.call({}); fs2.writeFileSync(path2.join(dir, 'oauth_states.json'), '{}'); assert.equal(auth(), false, 'yarim izin denemesi sayilmaz');
  fs2.writeFileSync(path2.join(dir, 'kisi@example.com.json'), '{}'); assert.equal(auth(), true); void os2;
});

test("Google 'Bagla' (2026-10-17): sunucuda start_google_auth yoksa zararsiz okuma aracindan izin baglantisi alinir; izinliyse 'zaten izinli'", async () => {
  const W = require('../services/workspace'); const opened = []; const URL0 = 'https://accounts.google.com/o/oauth2/auth?client_id=test&state=abc';
  const fake = (labels) => ({ client: { call: async (n) => { if (n === 'start_google_auth') throw new Error("Unknown tool: 'start_google_auth'"); if (n === 'list_gmail_labels') return labels; throw new Error('beklenmeyen ' + n); } },
    names: ['gw_list_gmail_labels', 'gw_list_calendars'], email: () => 'kisi@example.com', state: 'ready', openUrl: u => opened.push(u), authUrl: 'https://accounts.google.com/eski' });
  let r = await W.prototype.auth.call(fake('Authorization required. Open: ' + URL0 + ' then retry.')); assert.equal(r.url, URL0); assert.deepEqual(opened, [URL0]);
  r = await W.prototype.auth.call(fake('Labels: INBOX, SENT')); assert.deepEqual([r.url, r.authorized], [null, true], 'izinliyse eski baglanti acilmaz'); assert.equal(opened.length, 1);
});

test("Google 'Bagla' (2026-10-17): hata olarak donen uzun izin baglantisi kesilmez (500 karakterde kesilince Google invalid_scope veriyordu)", async () => {
  const W = require('../services/workspace'); const MCP = require('../services/core/mcp'); const opened = [];
  const scope = Array.from({ length: 17 }, (_, i) => 'https://www.googleapis.com/auth/kapsam' + i).join('%20');
  const URL1 = 'https://accounts.google.com/o/oauth2/auth?response_type=code&client_id=test&scope=' + scope + '&state=abc&login_hint=kisi%40example.com';
  const msg = '**ACTION REQUIRED: Google Authentication Needed**\n' + 'x'.repeat(200) + '\n   Authorization URL: ' + URL1 + '\n2. After authorizing, retry.';
  const c = new MCP('http://127.0.0.1:1/mcp'); c.connect = async () => {}; c.rpc = async () => ({ isError: true, content: [{ type: 'text', text: msg }] });
  const err = await c.call('list_gmail_labels', {}).catch(e => e); assert.ok(err.message.length <= 500, 'mesaj kisa kalir'); assert.equal(err.full, msg);
  const r = await W.prototype.auth.call({ client: { call: async (n) => { if (n === 'start_google_auth') throw new Error("Unknown tool: 'start_google_auth'"); return c.call(n); } },
    names: ['gw_list_gmail_labels'], email: () => 'kisi@example.com', state: 'ready', openUrl: u => opened.push(u) });
  assert.equal(r.url, URL1); assert.deepEqual(opened, [URL1]); assert.ok(URL1.length > 500);
});

test("Adres acici (2026-10-17): explorer.exe degil url.dll; uzun adres aynen gider, http/https disi reddedilir", () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'services', 'core', 'tools.js'), 'utf8');
  assert.ok(/rundll32\.exe', \['url\.dll,FileProtocolHandler'/.test(src)); assert.ok(!/execFile\('explorer\.exe', \[u/.test(src), 'explorer.exe uzun adresi kesiyor, Belgeler klasorunu aciyordu');
  assert.ok(!/explorer\.exe/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'services', 'workspace.js'), 'utf8')));
  const { openInBrowser } = require('../services/core/tools'); assert.throws(() => openInBrowser('C:/Users/x/Belgeler'), /http/); assert.throws(() => openInBrowser('file:///C:/x'), /http/);
});
