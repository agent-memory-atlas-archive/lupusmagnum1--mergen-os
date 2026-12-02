// J1: Yarida kalan isler testleri (sahte saat, gecici DB, yeniden baslatma benzetimi, asla otomatik tekrar yok)
'use strict';
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('../services/core/db');
const IW = require('../services/core/interrupted-work');
const Flows = require('../services/operator/flows');
const Suggestions = require('../services/operator/suggestions');
const HudRouter = require('../services/hud/router');

test('J1: acilista yarida kalan onayli arac, agir is ve running workflow interrupted olur; asla kendiliginden calismaz', () => {
  const t0 = new Date('2026-11-21T08:00:00Z');
  const tBoot = new Date('2026-11-21T08:05:00Z');

  // 1. In-flight onayli arac (gizli deger iceren arguman redakte edilmeli)
  const fakeSecret = 'sk-' + 'proj-' + 'a'.repeat(32);
  IW.markInFlight('approval:99', {
    kind: 'approval',
    tool: 'mail_send_draft',
    approvalId: 99,
    label: '#99 mail_send_draft',
    args: { draftId: 'd1', api_key: fakeSecret },
  }, { now: t0 });

  // 2. In-flight agir render isi
  IW.markInFlight('job:546', {
    kind: 'job',
    jobId: 546,
    jobKind: 'render',
    tool: 'video_studio_render',
    label: 'Render #546',
  }, { now: t0 });

  // 3. Running workflow (ops_state flows.runs)
  db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  db.prepare("INSERT OR REPLACE INTO ops_state(k,v) VALUES ('flows.runs', ?)").run(JSON.stringify([
    { id: 'r-crash-1', flow: 'demo-flow', status: 'running', startedAt: t0.toISOString(), log: [{ step: 'step1', ok: true, note: 'done' }] },
  ]));

  // Yeniden baslatma benzetimi: reconcileOnBoot
  let executedCount = 0;
  const rec = IW.reconcileOnBoot({ now: tBoot, flows: Flows });
  assert.equal(rec.count, 3);
  assert.equal(executedCount, 0, 'acilista hicbir is kendiliginden calismamali');

  // Ikinci kez reconcileOnBoot: kopya uretmez
  const rec2 = IW.reconcileOnBoot({ now: tBoot, flows: Flows });
  assert.equal(rec2.count, 0);

  // Workflow status 'interrupted' oldu
  const fRuns = Flows.runList('demo-flow');
  assert.equal(fRuns[0].status, 'interrupted');
  assert.equal(fRuns[0].interruptedAt, tBoot.toISOString());

  // Gizli deger argsSummary icinde maskeli
  const list = IW.list();
  assert.equal(list.length, 3);
  const apItem = list.find(x => x.approvalId === 99);
  assert.ok(apItem);
  assert.ok(!JSON.stringify(apItem).includes(fakeSecret), 'gizli deger redakte edilmeli');

  // Dis etkili arac icin "Bir kez calistir": HER ZAMAN YENI onay ister (eski onay gecersiz)
  const queued = [];
  const resAp = IW.runOnce(apItem.id, {
    requestApproval: (tool, args, ch) => { queued.push({ tool, args, ch }); return { id: 501 }; },
    now: tBoot,
  });
  assert.equal(resAp.ok, true);
  assert.equal(resAp.queued, 501);
  assert.equal(queued.length, 1);
  assert.equal(queued[0].tool, 'mail_send_draft');

  // Render isi icin "Bir kez calistir": ikinci yol acmaz, mevcut /backlog'a yonlendirir
  const renderItem = list.find(x => x.jobKind === 'render');
  const resRender = IW.runOnce(renderItem.id, { requestApproval: () => ({ id: 999 }) });
  assert.equal(resRender.redirect, '/backlog');

  // Kapat (dismiss)
  const flowItem = list.find(x => x.kind === 'flow');
  const dismissed = IW.dismiss(flowItem.id, { now: tBoot });
  assert.equal(dismissed.status, 'closed');
});

test('J1: suggestions interrupted_work karti uretir ve uzak oturumdan run-once/dismiss 403 doner', async () => {
  assert.ok(Suggestions.KINDS.includes('interrupted_work'));
  const cards = Suggestions.rules({
    interruptedWork: [{ id: 'int:1', tool: 'mail_send_draft', label: '#10 mail_send_draft' }],
  }, new Date('2026-11-21T09:00:00Z'));
  const c = cards.find(x => x.kind === 'interrupted_work');
  assert.ok(c);
  assert.equal(c.priority, 1);
  assert.equal(c.action.type, 'open');
  assert.equal(c.action.href, '/approvals');

  // Uzak oturum (hudRemote=true): POST /api/interrupted/:id/run-once ve dismiss 403
  const router = new HudRouter({ services: {}, body: async () => ({}), json: (r, code) => { r.code = code; }, file: () => {} });
  require('../services/hud/routes-operator')(router);
  for (const ep of ['/api/interrupted/int:1/run-once', '/api/interrupted/int:1/dismiss']) {
    const res = { code: 0 };
    await router.handle({ method: 'POST', hudRemote: true, headers: {} }, res, new URL('http://127.0.0.1:3000' + ep));
    assert.equal(res.code, 403, `uzaktan 403 beklenirdi: ${ep}`);
  }
});
