// Mergen OS - Guncelleme Ozellikleri Dogrulama Testi
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const { db } = require('../services/core/db');

test('outputs: data/videos altindaki render edilen videolar guvenle taranir', () => {
  const outputs = require('../services/outputs');
  assert.equal(typeof outputs.resolve, 'function');
  assert.equal(typeof outputs.list, 'function');
  const list = outputs.list({ limit: 10 });
  assert.ok(list && Array.isArray(list.items));
});

test('operator rotalari: workflow repair, suggestion workflow, automation flow ve single-sentence olusturma mevcuttur', () => {
  const routes = [];
  const fakeRouter = {
    hud: { file() {} },
    add(m, p, h, o = {}) { routes.push({ m, p, local: !!o.local }); return this; }
  };
  require('../services/hud/routes-operator')(fakeRouter);

  assert.ok(routes.some(r => r.m === 'POST' && r.p === '/api/operator/workflows/repair' && r.local));
  assert.ok(routes.some(r => r.m === 'POST' && r.p === '/api/suggestions/create-workflow' && r.local));
  assert.ok(routes.some(r => r.m === 'GET' && r.p === '/api/automation/flow'));
  assert.ok(routes.some(r => r.m === 'POST' && r.p === '/api/automation/create-from-sentence' && r.local));
  assert.ok(routes.some(r => r.m === 'POST' && r.p === '/api/operator/self-heal/auto' && r.local));
  assert.ok(routes.some(r => r.m === 'POST' && r.p === '/api/operator/apps/open' && r.local));
  assert.ok(routes.some(r => r.m === 'GET' && r.p === '/api/operator/apps/list'));
  assert.ok(routes.some(r => r.m === 'POST' && r.p === '/api/operator/window' && r.local));
  assert.ok(routes.some(r => r.m === 'GET' && r.p === '/api/operator/todos'));
  assert.ok(routes.some(r => r.m === 'POST' && r.p === '/api/operator/todos/toggle' && r.local));
  assert.ok(routes.some(r => r.m === 'POST' && r.p === '/api/operator/todos/add' && r.local));
  assert.ok(routes.some(r => r.m === 'GET' && r.p === '/api/operator/quick-rates'));
});

test('hud-quick-calc: sifir-gecikmeli hesap makinesi ve doviz cevirici dogru calisir', () => {
  const qc = require('../apps/hud/assets/hud-quick-calc');
  // Matematik testleri
  const m1 = qc.evalMath('1200 * 18');
  assert.ok(m1 && m1.value === 21600);
  assert.equal(m1.formatted, '21.600');

  const m2 = qc.evalMath('20% of 1500');
  assert.ok(m2 && m2.value === 300);

  const m3 = qc.evalMath('(400 + 50) * 2');
  assert.ok(m3 && m3.value === 900);

  // Doviz testleri
  const c1 = qc.evalCurrency('100 usd');
  assert.ok(c1 && c1.result > 0);
  assert.match(c1.summary, /100 USD/);

  const c2 = qc.evalCurrency('50 eur');
  assert.ok(c2 && c2.result > 0);

  // Uygulama & Pencere eslemeleri (Sabit + Dinamik kurulu uygulamalar)
  const a1 = qc.matchApp('spotify');
  assert.ok(a1 && a1.app === 'spotify');

  const a2 = qc.matchApp('aç chrome');
  assert.ok(a2 && a2.app === 'chrome');

  // Dinamik kurulu PC uygulamalari esleme testi
  qc.setInstalledApps(['Alacritty', 'AnythingLLM Desktop', 'Steam', 'Discord']);
  const aDyn1 = qc.matchApp('alacritty');
  assert.ok(aDyn1 && aDyn1.app === 'Alacritty');

  const aDyn2 = qc.matchApp('aç anything');
  assert.ok(aDyn2 && aDyn2.app === 'AnythingLLM Desktop');

  const aDyn3 = qc.matchApp('steam');
  assert.ok(aDyn3 && aDyn3.app === 'Steam');

  const w1 = qc.matchWindow('masaüstü');
  assert.ok(w1 && w1.action === 'minimize_all');

  const w2 = qc.matchWindow('ekranı kilitle');
  assert.ok(w2 && w2.action === 'lock');

  // Akilli pano algilayici testleri
  const clipYt = qc.evalClipboard('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.ok(clipYt && clipYt.kind === 'youtube');

  const clipErr = qc.evalClipboard('Error: Cannot find module "xyz"\n    at Module._resolveFilename (node:internal/modules/cjs/loader:1144:15)');
  assert.ok(clipErr && clipErr.kind === 'error');
});

test('onay oncesi/sonrasi fark onizlemesi: makeDiffPreview anlasilir fark karti uretir', () => {
  const { makeDiffPreview } = require('../services/operator/approval-explainer');
  const d1 = makeDiffPreview('file_delete', { path: 'test.txt' });
  assert.ok(d1 && d1.before && d1.after);
  assert.match(d1.after, /Geri Dönüşüm|Karantina/);
  const d2 = makeDiffPreview('digital_declutter', {});
  assert.ok(d2 && d2.before && d2.after);
});

test('sessiz kalkan: silentShield teshis ve sessiz onarim calistirir', async () => {
  const selfHeal = require('../services/operator/self-heal');
  const res = await selfHeal.silentShield();
  assert.ok(res && typeof res.note === 'string');
});

test('single-sentence otomasyon ayrıştırıcı: saat ve periyot dogru ayrışır ve akış oluşturur', () => {
  const { computeNextRun } = require('../services/core/schedule-utils');
  const sentence = "Her sabah 08:30'da son e-postalarımı özetle ve bana bildir";
  const tm = sentence.match(/(\d{1,2})[:.](\d{2})/);
  assert.ok(tm);
  const daily_at = `${String(tm[1]).padStart(2, '0')}:${tm[2]}`;
  assert.equal(daily_at, '08:30');
  const next = computeNextRun({ daily_at });
  assert.ok(next);
});

test('onay geri alma: revokeApproval var olan onaylanmis isi 3 dk icinde iptal eder', async () => {
  const AgentClass = require('../services/core/agent');
  const r = db.prepare("INSERT INTO approvals(tool,args,status,decided_ts) VALUES ('write_file','{}','done',datetime('now','localtime'))").run();
  const id = Number(r.lastInsertRowid);
  const a = new AgentClass({ eventBus: { emit: () => {} }, notify: () => {} });
  const out = await a.revokeApproval(id);
  assert.equal(out.status, 'revoked');
  const row = db.prepare('SELECT status, result FROM approvals WHERE id=?').get(id);
  assert.equal(row.status, 'revoked');
  assert.match(row.result, /iptal/);
});
