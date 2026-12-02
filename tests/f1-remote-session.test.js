// F1: uzak HUD oturum guvenligi (gercek Tailscale yok; uzak istekler proxy basliklariyla taklit edilir)
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');

const HUDServer = require('../services/hud-server');
const SessionGuard = require('../services/core/session');
const { parseServeJson } = require('../services/tailscale');

const REMOTE = { 'x-forwarded-for': '100.64.0.7', 'tailscale-user-login': 'kullanici@example.com', 'x-forwarded-proto': 'https', host: 'pc.tail0000.ts.net' };

function startHud() {
  const hud = new HUDServer({ eventBus: bus(), agent: {}, services: {}, port: 0, status: () => ({ llm: 'gemini:gemini-2.5-flash' }) });
  hud.start();
  return new Promise(r => hud.server.on('listening', () => r(hud)));
}
function req(hud, method, path, { headers = {}, body, cookie } = {}) {
  const port = hud.server.address().port;
  return new Promise((resolve, reject) => {
    const h = { host: '127.0.0.1:' + port, ...headers }; if (cookie) h.cookie = cookie; if (body) h['content-type'] = 'application/json';
    const r = http.request({ host: '127.0.0.1', port, method, path, headers: h }, res => { let d = ''; res.on('data', c => d += c); res.on('end', () => { let j = null; try { j = JSON.parse(d); } catch (e) {} resolve({ status: res.statusCode, headers: res.headers, text: d, json: j }); }); });
    r.on('error', reject); if (body) r.write(JSON.stringify(body)); r.end();
  });
}
const cookiesOf = res => (res.headers['set-cookie'] || []).map(c => c.split(';')[0]).join('; ');
const csrfOf = cookie => decodeURIComponent((cookie.match(/mergen_csrf=([^;]+)/) || [])[1] || '');

test('yerel istek oturum istemez; uzak istek 401/302 alir', async () => {
  const hud = await startHud();
  try {
    assert.equal((await req(hud, 'GET', '/api/summary')).status, 200);
    const r1 = await req(hud, 'GET', '/api/summary', { headers: REMOTE });
    assert.equal(r1.status, 401); assert.equal(r1.json.login, true);
    const r2 = await req(hud, 'GET', '/', { headers: { ...REMOTE, accept: 'text/html' } });
    assert.equal(r2.status, 302); assert.match(r2.headers.location, /^\/login/);
    assert.equal((await req(hud, 'GET', '/login', { headers: REMOTE })).status, 200);
  } finally { hud.server.close(); }
});

test('sahte proxy basligi yerel istegi yalnizca daha katı yapar', async () => {
  const hud = await startHud();
  try { assert.equal((await req(hud, 'GET', '/api/summary', { headers: { 'x-forwarded-for': '127.0.0.1' } })).status, 401); }
  finally { hud.server.close(); }
});

test('eslestirme kodu -> oturum -> CSRF zorunlu -> cikis', async () => {
  const hud = await startHud();
  try {
    assert.equal((await req(hud, 'POST', '/api/remote/pairing', { headers: REMOTE })).status, 401, 'uzaktan kod uretilemez (once oturum gerekir)');
    const p = await req(hud, 'POST', '/api/remote/pairing'); assert.equal(p.status, 200); assert.match(p.json.code, /^[A-Z2-9]{8}$/);
    assert.equal((await req(hud, 'POST', '/auth/login', { headers: REMOTE, body: { code: 'YANLIS123' } })).status, 401);
    const ok = await req(hud, 'POST', '/auth/login', { headers: REMOTE, body: { code: p.json.code } });
    assert.equal(ok.status, 200);
    const sc = ok.headers['set-cookie'].join(' | ');
    assert.match(sc, /mergen_sid=[^;]+; HttpOnly; SameSite=Strict; Path=\/; Max-Age=\d+; Secure/);
    const cookie = cookiesOf(ok);
    assert.equal((await req(hud, 'POST', '/auth/login', { headers: REMOTE, body: { code: p.json.code } })).status, 401, 'kod tek kullanimlik');
    assert.equal((await req(hud, 'GET', '/api/summary', { headers: REMOTE, cookie })).status, 200);
    assert.equal((await req(hud, 'POST', '/auth/logout', { headers: REMOTE, cookie })).status, 403, 'CSRF basligi olmadan yazma reddedilir');
    assert.equal((await req(hud, 'GET', '/remote', { headers: REMOTE, cookie })).status, 403, 'yerel-only sayfa uzaktan acilmaz');
    assert.equal((await req(hud, 'POST', '/api/setup/key', { headers: { ...REMOTE, 'x-csrf-token': csrfOf(cookie) }, cookie, body: { name: 'X', value: 'y' } })).status, 403, 'gizli anahtar uzaktan kaydedilemez');
    const out = await req(hud, 'POST', '/auth/logout', { headers: { ...REMOTE, 'x-csrf-token': csrfOf(cookie) }, cookie });
    assert.equal(out.status, 200);
    assert.equal((await req(hud, 'GET', '/api/summary', { headers: REMOTE, cookie })).status, 401, 'cikistan sonra oturum gecersiz');
  } finally { hud.server.close(); }
});

test('giris denemesi limiti (5/10dk) 429 dondurur', async () => {
  const hud = await startHud();
  try {
    for (let i = 0; i < 5; i++) assert.equal((await req(hud, 'POST', '/auth/login', { headers: REMOTE, body: { code: 'AAAAAAAA' } })).status, 401);
    assert.equal((await req(hud, 'POST', '/auth/login', { headers: REMOTE, body: { code: 'AAAAAAAA' } })).status, 429);
  } finally { hud.server.close(); }
});

test('gizli anahtar kaydi yerelde acik onay penceresi ister (428)', async () => {
  const hud = await startHud();
  try {
    const r = await req(hud, 'POST', '/api/setup/key', { body: { name: 'PEXELS_API_KEY', value: 'x' } });
    assert.equal(r.status, 428); assert.equal(r.json.confirmRequired, 'SAVE_SECRET');
  } finally { hud.server.close(); }
});

test('HTML sayfalara oturum betigi eklenir', async () => {
  const hud = await startHud();
  try { const r = await req(hud, 'GET', '/login'); assert.match(r.text, /mergen-session\.js/); assert.equal(r.headers['x-frame-options'], 'SAMEORIGIN'); }
  finally { hud.server.close(); }
});

test('15 dk bosta kalinca oturum duser; MERGEN_HUD_SESSION=0 korumayi kapatir', () => {
  let t = 1e12; const g = new SessionGuard({ now: () => t });
  const fakeReq = { headers: { ...REMOTE }, socket: { remoteAddress: '127.0.0.1' } };
  const { code } = g.createPairingCode(); const r = g.login(fakeReq, code); assert.ok(r.ok);
  const sid = r.cookies[0].match(/mergen_sid=([^;]+)/)[1];
  const withCookie = { headers: { ...REMOTE, cookie: 'mergen_sid=' + sid }, socket: fakeReq.socket };
  t += 14 * 60e3; assert.ok(g.current(withCookie));
  t += 16 * 60e3; assert.equal(g.current(withCookie), null);
  assert.equal(new SessionGuard({ enabled: false }).enabled, false);
});

test('Tailscale durum ayristirici Funnel ve HUD erisimini dogru siniflar', () => {
  const j = { AllowFunnel: { 'x.ts.net:443': true }, Web: { 'x.ts.net:443': { Handlers: { '/': { Proxy: 'http://127.0.0.1:8766' } } }, 'x.ts.net:8443': { Handlers: { '/': { Proxy: 'http://127.0.0.1:3000' } } } } };
  const p = parseServeJson(j, 3000);
  assert.equal(p.funnel, true); assert.equal(p.hudExposedTailnet, true); assert.equal(p.hudExposedPublic, false);
  assert.ok(p.entries.every(e => !/\bx\.ts\.net/.test(e.target)));
  assert.equal(parseServeJson({ Web: { 'x.ts.net:8443': { Handlers: { '/': { Proxy: 'http://127.0.0.1:3000' } } } } }).funnel, false);
});

test('guvenilir cihaz (mergen_trusted): kodsuz tekrar erisim ve silme', async () => {
  const hud = await startHud();
  try {
    const p = await req(hud, 'POST', '/api/remote/pairing');
    assert.equal(p.status, 200);
    const loginRes = await req(hud, 'POST', '/auth/login', {
      headers: { ...REMOTE, 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' },
      body: { code: p.json.code, trust: true }
    });
    assert.equal(loginRes.status, 200);
    const setCookies = loginRes.headers['set-cookie'].join(' | ');
    assert.match(setCookies, /mergen_trusted=[^;]+/);
    const trustToken = (setCookies.match(/mergen_trusted=([^;]+)/) || [])[1];

    // Cihaz listesi yerelden okunabilir
    const trList = await req(hud, 'GET', '/api/remote/trusted');
    assert.equal(trList.status, 200);
    assert.ok(trList.json.trusted.length >= 1);
    const dev = trList.json.trusted[0];
    assert.equal(dev.name, 'iPhone');

    // sid olmadan sadece mergen_trusted ile istek yapilinca otomatik yetkilendirilir
    const noSidReq = await req(hud, 'GET', '/api/summary', {
      headers: REMOTE,
      cookie: `mergen_trusted=${trustToken}`
    });
    assert.equal(noSidReq.status, 200);

    // Cihaz yerelden silinir
    const rev = await req(hud, 'POST', '/api/remote/trusted/revoke', { body: { id: dev.id } });
    assert.equal(rev.status, 200);
    assert.equal(rev.json.ok, true);

    // Oturumlar da sifirlaninca ayni token artik yetki alamaz
    hud.session.revokeAll();
    const afterRev = await req(hud, 'GET', '/api/summary', {
      headers: REMOTE,
      cookie: `mergen_trusted=${trustToken}`
    });
    assert.equal(afterRev.status, 401);
  } finally { hud.server.close(); }
});

test('guvenilir cihazlar icin 15 dk bosta kalma zaman asimi devre disidir; /login otomatik yonlendirir', async () => {
  let t = 1e12;
  const g = new SessionGuard({ now: () => t });
  const fakeReq = { headers: { ...REMOTE, 'user-agent': 'Mozilla/5.0 (Android; Mobile)' }, socket: { remoteAddress: '127.0.0.1' } };
  const { code } = g.createPairingCode();
  const r = g.login(fakeReq, code, { trust: true, deviceName: 'Telefonum' });
  assert.ok(r.ok);
  assert.equal(r.session.isTrustedDevice, true);
  const sid = r.cookies[0].match(/mergen_sid=([^;]+)/)[1];
  const trustToken = r.cookies.find(c => c.startsWith('mergen_trusted=')).match(/mergen_trusted=([^;]+)/)[1];
  const withCookie = { headers: { ...REMOTE, cookie: `mergen_sid=${sid}; mergen_trusted=${trustToken}` }, socket: fakeReq.socket };

  // 15 dakikadan fazla (ornegin 45 dakika) bosta kalma
  t += 45 * 60e3;
  const sess = g.current(withCookie);
  assert.ok(sess, 'Guvenilir cihaz 15 dk bosta kalsa bile oturum acik kalir');
  assert.equal(sess.isTrustedDevice, true);

  // 1 gun bosta kalma
  t += 24 * 3600e3;
  assert.ok(g.current(withCookie), 'Guvenilir cihaz 24 saat bosta kalsa bile oturum acik kalir');

  // Prune calissa bile guvenilir oturum silinmez
  g.prune();
  assert.ok(g.current(withCookie), 'Prune sonrasi guvenilir oturum korunur');

  // Server testi: /login rotasi guvenilir cihazda otomatik 302 dondurur
  const hud = await startHud();
  try {
    const login302 = await req(hud, 'GET', '/login?next=/m.html', {
      headers: REMOTE,
      cookie: `mergen_trusted=${trustToken}`
    });
    assert.equal(login302.status, 302);
    assert.equal(login302.headers.location, '/m.html');
  } finally {
    hud.server.close();
    g.revokeTrustedDevice(r.session.deviceId);
  }
});

test('PC ekrani uzaktan (karar 2026-11-05): oturumsuz 401, CSRF yoksa 403, kill switch acikken girdi 423', async () => {
  const hud = await startHud(); const guard = require('../services/core/guard');
  try {
    assert.equal((await req(hud, 'GET', '/api/screen.jpg', { headers: REMOTE })).status, 401, 'oturumsuz ekran yok');
    const p = await req(hud, 'POST', '/api/remote/pairing');
    const cookie = cookiesOf(await req(hud, 'POST', '/auth/login', { headers: REMOTE, body: { code: p.json.code } }));
    assert.equal((await req(hud, 'POST', '/api/screen/input', { headers: REMOTE, cookie, body: { op: 'key', key: 'esc' } })).status, 403, 'CSRF olmadan girdi yok');
    guard.setKill(true, 'test');
    try {
      const r = await req(hud, 'POST', '/api/screen/input', { headers: { ...REMOTE, 'x-csrf-token': csrfOf(cookie) }, cookie, body: { op: 'key', key: 'esc' } });
      assert.equal(r.status, 423, 'kill switch acikken girdi yok');
    } finally { guard.setKill(false, 'test'); }
    assert.equal((await req(hud, 'POST', '/api/setup/key', { headers: { ...REMOTE, 'x-csrf-token': csrfOf(cookie) }, cookie, body: { name: 'X', value: 'y' } })).status, 403, 'gizli anahtar hala yalniz yerel');
  } finally { hud.server.close(); }
});
