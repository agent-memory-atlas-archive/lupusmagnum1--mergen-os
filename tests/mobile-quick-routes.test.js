// Telefon (uzak oturum) icin dar hizli eylem uclari: not/hatirlatici/yapilacak, gozatma, medya tuslari. 'whisper' kapali.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const HudRouter = require('../services/hud/router');
const register = require('../services/hud/routes-companion');

const mk = () => { const hud = { json: (res, code, obj) => { res.out = { code, obj }; }, body: async req => req.payload }; const r = new HudRouter(hud); register(r); return { r, hud }; };

test('mobil uclar kayitli ve uzak oturuma acik (local degil)', () => {
  const { r } = mk();
  for (const [m, p] of [['GET', '/api/mobile/glance'], ['GET', '/api/mobile/lang'], ['GET', '/api/mobile/theme'], ['POST', '/api/mobile/media'], ['POST', '/api/mobile/quick']]) {
    const route = r.match(m, p); assert.ok(route, p); assert.equal(route.local, false, p);
  }
  // masaustu uclari yerel kalir
  assert.equal(r.match('POST', '/api/companion/quick').local, true);
  assert.equal(r.match('POST', '/api/companion/glance/media').local, true);
});

test('mobil quick: whisper turu telefonda reddedilir', async () => {
  const { r } = mk(); const res = {}; const req = { method: 'POST', hudRemote: true, payload: { kind: 'whisper', text: 'gizli arama' } };
  await r.handle(req, res, new URL('http://x/api/mobile/quick'));
  assert.equal(res.out.code, 403); assert.equal(res.out.obj.code, 'MOBILE_KIND');
});

test('mobil media: gecersiz eylem reddedilir', async () => {
  const { r } = mk(); const res = {}; const req = { method: 'POST', hudRemote: true, payload: { action: 'format_c' } };
  await r.handle(req, res, new URL('http://x/api/mobile/media'));
  assert.equal(res.out.code, 400);
});
