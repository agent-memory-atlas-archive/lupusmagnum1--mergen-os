// Toplu onay / red (approval-bulk/1) ve Composio engel nedenleri. Sahte karar fonksiyonu ve sahte kaynaklar; arac calismaz, ag yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const B = require('../services/operator/approval-bulk');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const rows = (tool, ids) => ids.map(id => ({ id, tool, status: 'pending', reason: 'r' + id, ts: '2026-10-17 10:0' + (id % 10) }));
const RM = left => ({ renderMode: { status: () => ({ enabled: true, remainingToday: left }) } });

test('toplu onay: yalniz geri alinabilir turlerde; render gunluk hak kadar (en eskiden); gerisi bekler; toplu red her grupta', async () => {
  const seen = []; const decide = async (id, ok) => { seen.push([id, ok]); return { id, status: ok ? 'done' : 'rejected' }; };
  const R = rows('video_studio_render', [12, 10, 11, 13]);
  let r = await B.decide({ tool: 'video_studio_render', action: 'approve' }, { decide, rows: R }, RM(2));
  assert.deepEqual(seen, [[10, true], [11, true]], 'en eski iki tane'); assert.deepEqual([r.done, r.left, r.cap], [2, 2, 2]); assert.match(r.message, /2 bekliyor/);
  seen.length = 0; r = await B.decide({ tool: 'video_studio_render', action: 'approve' }, { decide, rows: R }, RM(0)); assert.deepEqual([seen.length, r.left], [0, 4], 'hak bitti: hicbiri onaylanmaz');
  seen.length = 0; r = await B.decide({ tool: 'youtube_publish', action: 'approve' }, { decide, rows: rows('youtube_publish', [1, 2]) });
  assert.deepEqual([r.ok, r.reasonCode, seen.length], [false, 'BULK_APPROVE_NOT_ALLOWED', 0], 'yayin tek tek');
  for (const t of ['file_write', 'run_powershell', 'kill_switch', 'app_update_apply']) assert.equal((await B.decide({ tool: t, action: 'approve' }, { decide, rows: rows(t, [1, 2]) })).reasonCode, 'BULK_APPROVE_NOT_ALLOWED', t);
  r = await B.decide({ tool: 'youtube_publish', action: 'reject' }, { decide, rows: rows('youtube_publish', [5, 4]) }); assert.deepEqual(seen, [[4, false], [5, false]]); assert.equal(r.done, 2);
  seen.length = 0; r = await B.decide({ tool: 'video_studio_render', action: 'approve', ids: [13] }, { decide, rows: R }, RM(5)); assert.deepEqual(seen, [[13, true]], 'yalniz secilen');
  seen.length = 0; r = await B.decide({ tool: 'video_studio_render', action: 'approve' }, { decide, rows: R, killed: () => true }, RM(5)); assert.deepEqual([r.reasonCode, seen.length], ['KILL_SWITCH_ACTIVE', 0]);
  await assert.rejects(() => B.decide({ tool: 'x', action: 'sil' }, { decide, rows: [] }), /BULK_ACTION_INVALID/);
  const mixed = [...R, { id: 99, tool: 'video_studio_render', status: 'done' }, ...rows('file_write', [50])]; seen.length = 0;
  await B.decide({ tool: 'video_studio_render', action: 'reject' }, { decide, rows: mixed }); assert.deepEqual(seen.map(x => x[0]), [10, 11, 12, 13], 'yalniz bekleyen ve ayni tur');
});

test('toplu render onayi is sirasindaki bos yeri asmaz; sira dolu donen onay bekler; is seridi sira dolu hatasi kodlu', async () => {
  const seen = []; const decide = async (id, ok) => { seen.push(id); return { id, status: id === 3 ? 'pending' : 'done' }; };
  const R = rows('video_studio_render', [1, 2, 3, 4, 5, 6]);
  let r = await B.decide({ tool: 'video_studio_render', action: 'approve' }, { decide, rows: R }, { ...RM(50), jobs: { free: () => 3 } });
  assert.deepEqual(seen, [1, 2, 3], 'yalniz bos yer kadar'); assert.deepEqual([r.cap, r.done, r.left], [3, 2, 4]); assert.match(r.message, /is sirasi dolu/);
  r = await B.decide({ tool: 'video_studio_render', action: 'approve' }, { decide: async id => ({ id, status: 'done' }), rows: R }, { ...RM(2), jobs: { free: () => 12 } }); assert.match(r.message, /render hakki doldu/);
  const { Jobs, MAX_QUEUE } = require('../services/core/jobs'); const J = new Jobs({ durations: {} }); const never = () => new Promise(() => {});
  for (let i = 0; i <= MAX_QUEUE; i++) J.submit({ tool: 'video_studio_render' }, never);
  assert.equal(J.free(), 0); assert.throws(() => J.submit({ tool: 'video_studio_render' }, never), e => e.code === 'JOBS_QUEUE_FULL');
  assert.match(src('services/core/agent.js'), /e\.code === 'JOBS_QUEUE_FULL'\) \{ this\._deciding\.delete\(id\); return \{ id, status: 'pending'/, 'sira doluysa onay basarisiz dusmez, bekler');
});

test('gruplar: toplu onay hakki ve render siniri arayuze verilir', () => {
  const g = B.groups([...rows('video_studio_render', [1, 2, 3]), ...rows('youtube_publish', [4, 5])], RM(1)).groups;
  const by = Object.fromEntries(g.map(x => [x.tool, x])); assert.deepEqual([by.video_studio_render.batchApprove, by.video_studio_render.cap, by.video_studio_render.count], [true, 1, 3]);
  assert.deepEqual([by.youtube_publish.batchApprove, by.youtube_publish.cap], [false, null]);
});

test('Composio engel nedeni ve baglanti: ad + neden kaydedilir, engel kalkmaz; HUD ve rotalar', () => {
  const I = require('../services/integrations');
  assert.equal(I.composioBlockReason('COMPOSIO_SEARCH_TOOLS'), 'COMPOSIO_META'); assert.equal(I.composioBlockReason('NOTION_DELETE_EVERYTHING_XYZ'), 'NOT_IN_ALLOWLIST');
  assert.equal(I.composioTool('COMPOSIO_SEARCH_TOOLS', {}), null, 'meta arac yine engelli');
  const cx = src('services/connectors.js'); assert.match(cx, /blockedList\.push\(\{ tool: String\(t\.name\)\.slice\(0, 80\), why: I\.composioBlockReason\(t\.name, an\)/); assert.match(cx, /blocked: \(\(this\.blockedTools \|\| \{\}\)\[c\.name\]\) \|\| \[\]/);
  assert.match(src('apps/hud/setup.html'), /blocked: \$\{\(c\.blocked\|\|\[\]\)\.map\(b=>esc2\(b\.tool\)/);
  const ro = src('services/hud/routes-operator.js'); assert.match(ro, /\.add\('POST', '\/api\/approvals\/bulk', async [\s\S]{0,600}\{ local: true \}\)/); assert.match(ro, /\.add\('GET', '\/api\/approvals\/bulk', safe\(/);
  const idx = src('apps/hud/index.html'); assert.match(idx, /fetch\('\/api\/approvals\/bulk',\{method:'POST'/); assert.match(idx, /MergenDialog\.confirm\(q,\{danger:a==='approve'\}\)/, 'toplu onay onay penceresi ister');
  assert.match(src('apps/hud/approvals.html'), /fetch\('\/api\/approvals\/bulk',\{method:'POST'/);
});

test('HUD dar gorunum kuyrugu (hud-vnext): toplu dugmeler onay penceresiyle toplu uca gider; ceviri satirlari var', () => {
  const vn = src('apps/hud/assets/hud-vnext.js'); assert.match(vn, /getJSON\('\/api\/approvals\/bulk'\)/); assert.match(vn, /fetch\('\/api\/approvals\/bulk', \{ method: 'POST'/); assert.match(vn, /window\.MergenDialog\.confirm\(/);
  const I = require('../apps/hud/assets/hud-i18n.js'); for (const k of ['Approve all', 'Reject all', 'These are approved one by one.']) assert.notEqual(I.t(k, 'tr'), k, k);
});
