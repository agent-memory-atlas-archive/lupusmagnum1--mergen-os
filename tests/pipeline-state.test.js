// Video hatti durumu (video-pipeline-state/1, plan P2): icerik + onay kuyrugu + kanal + Studio kuyrugu -> tek "simdi ne bekleniyor".
// Saf fonksiyon ve sahte kaynaklar; yazma, onay, render veya ag YOK.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const P = require('../services/video/pipeline-state');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('durumlar: her satir tek asama, TR/EN etiket, tek eylem ve kullaniciya soylenecek next', () => {
  const s = (row, o) => P.stateOf(row, o);
  let r = s({ id: 5, status: 'awaiting_approval' }, { renderApprovalId: 41 }); assert.deepEqual([r.stage, r.action, r.pendingApprovalId], ['render_approval', 'approve', 41]); assert.match(r.next, /#41/); assert.ok(r.label.tr && r.label.en);
  assert.deepEqual([s({ id: 5, status: 'awaiting_approval' }).stage, s({ id: 5, status: 'awaiting_approval' }).action], ['not_submitted', 'submit'], 'yetim kayit: onay istegi yok');
  for (const st of ['queued', 'rendering', 'qc']) assert.equal(s({ status: st }).stage, 'rendering', st);
  assert.equal(s({ id: 7, status: 'awaiting_approval' }, { renderingNow: true }).stage, 'rendering');
  assert.deepEqual([s({ status: 'ready' }, { connected: false }).stage, s({ status: 'ready' }, { connected: false }).action], ['ready_no_channel', 'connect']);
  assert.deepEqual([s({ status: 'ready' }, { connected: true }).stage, s({ status: 'ready' }, { connected: true }).action], ['ready', 'request_publish']);
  r = s({ status: 'ready' }, { connected: true, publishApprovalId: 90 }); assert.deepEqual([r.stage, r.pendingApprovalId], ['publish_approval', 90]);
  r = s({ status: 'failed', error: 'render hatasi' }); assert.deepEqual([r.stage, r.action], ['error', 'submit']); assert.match(r.next, /render hatasi/);
  assert.equal(s({ status: 'published' }).stage, 'published'); assert.equal(s({ status: 'archived' }).action, null); assert.equal(s({ status: 'tuhaf' }).stage, 'unknown');
});

test('annotate: bekleyen render/yayin istekleri, Studio kuyrugu ve kanal baglantisi okunur; satirlar korunur', () => {
  const pending = () => [{ id: 41, tool: 'video_studio_render', args: '{"id":5}' }, { id: 40, tool: 'video_studio_render', args: '{"id":5}' }, { id: 90, tool: 'youtube_publish', args: { id: 6, privacy: 'private' } }, { id: 1, tool: 'video_studio_render', args: 'bozuk' }];
  const services = { studio: { status: () => ({ current: 8 }) }, youtube: { connected: ch => ch === 'ai' } };
  const rows = P.annotate([{ id: 5, status: 'awaiting_approval', title: 'A' }, { id: 6, status: 'ready', channel: 'ai' }, { id: 7, status: 'ready', channel: 'crypto' }, { id: 8, status: 'queued' }, { id: 9, status: 'awaiting_approval' }], services, { pending });
  assert.deepEqual(rows.map(r => r.pipeline.stage), ['render_approval', 'publish_approval', 'ready_no_channel', 'rendering', 'not_submitted']);
  assert.equal(rows[0].pipeline.pendingApprovalId, 41, 'en yeni istek'); assert.equal(rows[0].title, 'A');
  assert.deepEqual(P.annotate([{ id: 1, status: 'ready' }], {}, { pending: () => { throw new Error('db yok'); } })[0].pipeline.stage, 'ready_no_channel', 'kaynak yoksa hatasiz');
});

test('baglanti: /api/content ve content_list ayni durumu verir; modul yazmaz', () => {
  assert.match(src('services/hud-server.js'), /\/api\/content'\) return this\.json\(res, 200, this\.services\.content \? require\('\.\/video\/pipeline-state'\)\.annotate\(/);
  const t = src('services/core/tools.js'); const i = t.indexOf("name: 'content_list'"); assert.match(t.slice(i, i + 900), /pipeline-state'\)\.annotate\(/); assert.match(t.slice(i, i + 400), /aynen soyle, tahmin etme/);
  const js = src('services/video/pipeline-state.js').replace(/^\s*\/\/.*$/gm, ''); for (const bad of ['INSERT', 'UPDATE ', 'DELETE', 'requestApproval', 'fetch(', 'enqueue(']) assert.ok(!js.includes(bad), bad);
  assert.match(src('services/content-engine.js'), /SELECT id,niche,channel,title,status,error,video_url,platform_ids,ts FROM content/);
});

test('HUD (P3/P5): Content Pipeline satirda tek eylem; mevcut onay ve backlog uclari; ana kartta bekleyen sayisi; yeni onay yolu yok', () => {
  const idx = src('apps/hud/index.html'); const i = idx.indexOf('async function showContent()'); const fn = idx.slice(idx.indexOf('const CPL=()'), idx.indexOf("$('gSocial').onclick"));
  assert.ok(i > 0 && fn.length > 500);
  assert.match(fn, /post\(`\/api\/approvals\/\$\{b\.dataset\.aid\}\/\$\{a\}`\)/, 'onay mevcut uctan'); assert.match(fn, /post\('\/api\/render-backlog\/resubmit',\{id:/); assert.match(fn, /post\('\/api\/render-backlog\/bulk',\{action:b\.dataset\.act/);
  assert.match(fn, /data-cpa="bulk" data-act="archive"/); assert.doesNotMatch(fn, /DELETE|\/api\/content\/\d|method:'DELETE'/, 'silme yok');
  assert.match(fn, /tr\?r\.pipeline\.hint\.tr:r\.pipeline\.hint\.en/, 'TR/EN aciklama');
  assert.match(idx, /id="stWait" hidden/); assert.match(idx, /r\.pipeline\.stage==='render_approval'\|\|r\.pipeline\.stage==='publish_approval'/);
});

test('model kurali (P6): video durumu arac ciktisindaki next ile soylenir, tahmin edilmez; talimat butcesi asilmaz', () => {
  assert.match(src('services/core/agent.js'), /Video durumu: content_list next aynen, tahmin etme\./);
  const A = require('../services/core/agent'); assert.ok(A.systemPrompt(A.ORCH_PROMPT, null).length < 10000, 'talimat 10000 alti (kullanici karari 2026-11-01)');
});
