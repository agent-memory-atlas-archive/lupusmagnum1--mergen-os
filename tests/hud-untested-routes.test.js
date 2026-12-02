'use strict';
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const HudRouter = require('../services/hud/router');

function createRouter(services = {}) {
  const mockHud = {
    services,
    body: async () => ({}),
    json: (res, code, obj) => { res.statusCode = code; res.body = obj; },
    file: (res, f) => { res.statusCode = 200; res.body = { file: f }; }
  };
  return new HudRouter(mockHud);
}

async function callRoute(router, method, pathStr, bodyObj = null, isRemote = false) {
  const url = new URL('http://127.0.0.1:3000' + pathStr);
  let resStatus = 200;
  let resBody = null;
  const req = {
    method,
    headers: { host: '127.0.0.1:3000' },
    hudRemote: isRemote
  };
  const res = {
    statusCode: 200,
    writeHead(code) { resStatus = code; },
    end() {}
  };
  router.hud.body = async () => bodyObj;
  router.hud.json = (r, code, obj) => { resStatus = code; resBody = obj; };
  router.hud.file = (r, f) => { resStatus = 200; resBody = { file: f }; };

  const handled = await router.handle(req, res, url);
  return { handled, status: resStatus, body: resBody };
}

test('routes-creator: fırsat radarı, türevler ve onay kuyruğu rotaları', async () => {
  const { db } = require('../services/core/db');
  db.exec('CREATE TABLE IF NOT EXISTS ideas (id INTEGER PRIMARY KEY, channel TEXT, title TEXT, score REAL, source TEXT, status TEXT)');

  const router = createRouter();
  require('../services/hud/routes-creator')(router);

  // GET /creator HTML sayfası
  const rPage = await callRoute(router, 'GET', '/creator');
  assert.equal(rPage.handled, true);
  assert.equal(rPage.status, 200);

  // GET /api/creator/derivatives
  const rDeriv = await callRoute(router, 'GET', '/api/creator/derivatives');
  assert.equal(rDeriv.handled, true);
  assert.equal(rDeriv.status, 200);
  assert.ok(Array.isArray(rDeriv.body), 'Türevler dizi dönmeli');

  // POST /api/creator/opportunities/produce: boş başlık hatası
  const rEmpty = await callRoute(router, 'POST', '/api/creator/opportunities/produce', { title: '' });
  assert.equal(rEmpty.handled, true);
  assert.equal(rEmpty.status, 400);
  assert.match(rEmpty.body.error, /Başlık boş olamaz/);

  // POST /api/creator/opportunities/produce: geçerli fırsat onaya gönderilir
  const rValid = await callRoute(router, 'POST', '/api/creator/opportunities/produce', { title: 'Test Fırsatı', channel: 'crypto' });
  assert.equal(rValid.handled, true);
  assert.equal(rValid.status, 200);
  assert.equal(rValid.body.ok, true);
  assert.ok(rValid.body.ideaId > 0);
  assert.ok(rValid.body.approvalId > 0);

  // Uzaktan (remote) çağrıda local-only kapısı çalışır
  const rRemote = await callRoute(router, 'POST', '/api/creator/opportunities/produce', { title: 'Test' }, true);
  assert.equal(rRemote.handled, true);
  assert.equal(rRemote.status, 403);
});

test('routes-devops: runbook listesi, detay ve nightly özet rotaları', async () => {
  const router = createRouter();
  require('../services/hud/routes-devops')(router);

  // GET /devops
  const rPage = await callRoute(router, 'GET', '/devops');
  assert.equal(rPage.handled, true);
  assert.equal(rPage.status, 200);

  // GET /api/devops/runbooks
  const rList = await callRoute(router, 'GET', '/api/devops/runbooks');
  assert.equal(rList.handled, true);
  assert.equal(rList.status, 200);
  assert.ok(Array.isArray(rList.body.items));

  // GET /api/devops/runbooks/:name (mevcut yerleşik runbook -> 200)
  const rGet = await callRoute(router, 'GET', '/api/devops/runbooks/builtin%3Arestart-safely');
  assert.equal(rGet.handled, true);
  assert.equal(rGet.status, 200);
  assert.equal(rGet.body.name, 'builtin:restart-safely');
  assert.ok(rGet.body.steps && rGet.body.steps.length > 0);

  // GET /api/devops/runbooks/:name (olmayan runbook -> safe() 400 hatası)
  const rNotFound = await callRoute(router, 'GET', '/api/devops/runbooks/olmayan-runbook-xyz');
  assert.equal(rNotFound.handled, true);
  assert.equal(rNotFound.status, 400);
  assert.match(rNotFound.body.error, /runbook/i);

  // GET /api/devops/nightly
  const rNightly = await callRoute(router, 'GET', '/api/devops/nightly');
  assert.equal(rNightly.handled, true);
  assert.equal(rNightly.status, 200);
  assert.ok(rNightly.body && typeof rNightly.body === 'object');
});

test('routes-tools: medya dönüştürücü ve dosya listesi uç noktaları', async () => {
  const router = createRouter();
  require('../services/hud/routes-tools')(router);

  // GET /tools
  const rPage = await callRoute(router, 'GET', '/tools');
  assert.equal(rPage.handled, true);
  assert.equal(rPage.status, 200);

  // GET /api/tools/files
  const rFiles = await callRoute(router, 'GET', '/api/tools/files');
  assert.equal(rFiles.handled, true);
  assert.equal(rFiles.status, 200);
  assert.equal(rFiles.body.ok, true);
  assert.ok(Array.isArray(rFiles.body.files));

  // POST /api/tools/convert: eksik parametre doğrulaması
  const rBadConvert = await callRoute(router, 'POST', '/api/tools/convert', {});
  assert.equal(rBadConvert.handled, true);
  assert.equal(rBadConvert.status, 400);
  assert.equal(rBadConvert.body.ok, false);
  assert.match(rBadConvert.body.error, /Dosya/);

  // POST /api/tools/ocr: eksik parametre doğrulaması
  const rBadOcr = await callRoute(router, 'POST', '/api/tools/ocr', {});
  assert.equal(rBadOcr.handled, true);
  assert.equal(rBadOcr.status, 400);
  assert.equal(rBadOcr.body.ok, false);
});

test('routes-social: sosyal taslaklar, takvim ve yayın hazırlığı rotaları', async () => {
  const mockDraft = { id: 101, platform: 'x', caption: 'Yeni AI sürümü çıktı!', hashtags: ['#ai', '#mergen'] };
  const mockSocial = {
    platforms: () => ['x', 'linkedin'],
    analytics: () => ({ impressions: 500 }),
    drafts: () => [mockDraft],
    calendar: () => [],
    generate: async () => ({ id: 102, platform: 'linkedin' }),
    schedule: (id, when) => ({ ok: true, id, when }),
    archive: id => ({ ok: true, id, archived: true })
  };

  const router = createRouter({ socialDrafts: mockSocial });
  require('../services/hud/routes-social')(router);

  // GET /social
  const rPage = await callRoute(router, 'GET', '/social');
  assert.equal(rPage.handled, true);
  assert.equal(rPage.status, 200);

  // GET /api/social-drafts
  const rDrafts = await callRoute(router, 'GET', '/api/social-drafts');
  assert.equal(rDrafts.handled, true);
  assert.equal(rDrafts.status, 200);
  assert.deepEqual(rDrafts.body.platforms, ['x', 'linkedin']);
  assert.equal(rDrafts.body.drafts.length, 1);

  // POST /api/social-drafts/generate
  const rGen = await callRoute(router, 'POST', '/api/social-drafts/generate', { topic: 'Mergen' });
  assert.equal(rGen.handled, true);
  assert.equal(rGen.status, 200);
  assert.equal(rGen.body.id, 102);

  // POST /api/social-drafts/101/schedule
  const rSched = await callRoute(router, 'POST', '/api/social-drafts/101/schedule', { when: '2026-11-16T10:00:00Z' });
  assert.equal(rSched.handled, true);
  assert.equal(rSched.status, 200);
  assert.equal(rSched.body.ok, true);

  // POST /api/social-drafts/101/archive
  const rArch = await callRoute(router, 'POST', '/api/social-drafts/101/archive');
  assert.equal(rArch.handled, true);
  assert.equal(rArch.status, 200);
  assert.equal(rArch.body.archived, true);

  // POST /api/social-drafts/101/prepare-publish (onay kuyruğuna aktarma)
  const rPub = await callRoute(router, 'POST', '/api/social-drafts/101/prepare-publish');
  assert.equal(rPub.handled, true);
  assert.equal(rPub.status, 200);
  assert.equal(rPub.body.ok, true);
  assert.ok(rPub.body.approvalId > 0);
});

test('routes-mind: bağlamsal zihin bilgisi, özet ve hafıza yönetimi rotaları', async () => {
  const mockMind = {
    knows: () => ({ memories: 15, workspaces: ['personal'] }),
    timeline: () => [{ id: 1, content: 'Eski hafıza' }],
    boundaries: () => ({ safe: true }),
    quarantine: { list: () => [] },
    remember: m => ({ ok: true, id: 55, ...m }),
    forget: (id, reason) => ({ ok: true, id, reason }),
    memorySummary: () => 'Zihin aktif ve kararlı durumda.',
    maintenanceDue: () => false
  };

  const router = createRouter({ mind: mockMind });
  require('../services/hud/routes-mind')(router);

  // GET /mind
  const rPage = await callRoute(router, 'GET', '/mind');
  assert.equal(rPage.handled, true);
  assert.equal(rPage.status, 200);

  // GET /api/mind/knows
  const rKnows = await callRoute(router, 'GET', '/api/mind/knows');
  assert.equal(rKnows.handled, true);
  assert.equal(rKnows.status, 200);
  assert.equal(rKnows.body.memories, 15);

  // GET /api/mind/summary
  const rSum = await callRoute(router, 'GET', '/api/mind/summary');
  assert.equal(rSum.handled, true);
  assert.equal(rSum.status, 200);
  assert.equal(rSum.body.text, 'Zihin aktif ve kararlı durumda.');
  assert.equal(rSum.body.due, false);

  // POST /api/mind/remember
  const rRem = await callRoute(router, 'POST', '/api/mind/remember', { content: 'Yeni kural', tags: 'kural' });
  assert.equal(rRem.handled, true);
  assert.equal(rRem.status, 200);
  assert.equal(rRem.body.id, 55);

  // POST /api/mind/55/forget
  const rForget = await callRoute(router, 'POST', '/api/mind/55/forget', { reason: 'eski kural' });
  assert.equal(rForget.handled, true);
  assert.equal(rForget.status, 200);
  assert.equal(rForget.body.id, 55);
});
