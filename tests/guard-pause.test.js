// J2: Duraklat / Devam (Kill'den ayri) testleri
'use strict';
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const guard = require('../services/core/guard');
const Agent = require('../services/core/agent');
const HudRouter = require('../services/hud/router');

test('J2: duraklatma okuma araclarini serbest birakir, yazan/dis araclari bekletir; Kill her zaman kazanir', () => {
  guard.setKill(false, 'test');
  guard.setPaused(false, 'test');
  assert.equal(guard.paused(), false);

  guard.setPaused(true, 'test');
  assert.equal(guard.paused(), true);
  assert.equal(guard.state().paused, true);

  // Okuma araci serbest
  const rRead = guard.check('file_read', 'read', { channel: 'hud' });
  assert.equal(rRead.block, undefined);
  assert.equal(rRead.escalate, undefined);

  // Yazan / dis arac bekletilir (escalate + paused)
  const rWrite = guard.check('file_write', 'write', { channel: 'hud' });
  assert.equal(rWrite.paused, true);
  assert.ok(rWrite.escalate);
  assert.equal(rWrite.block, undefined);

  // Kill ve Duraklat ayni anda: Kill kazanir (block doner)
  guard.setKill(true, 'test');
  const rBoth = guard.check('file_read', 'read', { channel: 'hud' });
  assert.ok(rBoth.block);
  assert.match(rBoth.block, /Kill switch/);

  // Temizlik
  guard.setKill(false, 'test');
  guard.setPaused(false, 'test');
});

test('J2: /duraklat Telegram dan calisir, /devam yalniz yerel HUD; uzak /api/guard/pause devam 403', async () => {
  guard.setKill(false, 'test');
  guard.setPaused(false, 'test');
  const agent = new Agent({ eventBus: bus(), llm: { chat: async () => ({ text: 'ok' }) }, services: {} });

  // Telegram'dan /duraklat serbest
  const p = await agent._handle('/duraklat', { channel: 'telegram' });
  assert.equal(p.command, 'pause');
  assert.equal(guard.paused(), true);

  // Telegram'dan /devam reddedilir
  const dTg = await agent._handle('/devam', { channel: 'telegram' });
  assert.equal(dTg.command, 'resume_denied');
  assert.equal(guard.paused(), true);

  // Yerel HUD'dan /devam calisir
  const dHud = await agent._handle('/devam', { channel: 'hud' });
  assert.equal(dHud.command, 'resume');
  assert.equal(guard.paused(), false);

  // HTTP route: uzaktan duraklatma 200, uzaktan devam 403
  const router = new HudRouter({ services: {}, body: async () => ({ paused: true }), json: (r, code, obj) => { r.code = code; r.body = obj; }, file: () => {} });
  require('../services/hud/routes-operator')(router);

  const r1 = { code: 0 };
  await router.handle({ method: 'POST', hudRemote: true, headers: {} }, r1, new URL('http://127.0.0.1:3000/api/guard/pause'));
  assert.equal(r1.code, 200);
  assert.equal(guard.paused(), true);

  router.hud.body = async () => ({ paused: false });
  const r2 = { code: 0 };
  await router.handle({ method: 'POST', hudRemote: true, headers: {} }, r2, new URL('http://127.0.0.1:3000/api/guard/pause'));
  assert.equal(r2.code, 403);
  assert.equal(guard.paused(), true);

  // Temizlik
  guard.setPaused(false, 'test');
});
