// Ertelenen icerik fikirleri: listeleme ve yeniden onaya sunma. Sahte depo, sahte kuyruk; render, ag veya canli DB yazimi YOK.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const B = require('../services/video/render-backlog');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const LONG = JSON.stringify({ format: 'long', chapters: [] }), SHORT = JSON.stringify({ scenes: [] });
function world(rows, pending = []) {
  const log = [], deferred = [];
  B.useIo({ rows: () => rows.filter(r => B.STATUSES.includes(r.status)).map(r => ({ ...r, chars: (r.script || '').length })), row: id => rows.find(r => r.id === id) || null, pending: () => pending,
    defer: (id, text) => { deferred.push([id, text]); const r = rows.find(x => x.id === id); if (r && ['idea', 'deferred'].includes(r.status)) { r.status = 'deferred'; r.error = text; } }, audit: (a, d) => log.push(a + ' ' + d) });
  return { log, deferred };
}
const ROWS = () => [
  { id: 1, title: 'Idea never requested', channel: null, niche: 'AI_AUTOMATION', status: 'idea', error: null, script: 'Some script text.', storyboard: null, score: null, ts: '2026-10-08' },
  { id: 2, title: 'Parked by the one-request rule', status: 'deferred', error: 'AUTO_RENDER_REQUEST_PENDING: waiting', script: 'Some script text.', storyboard: null, score: null },
  { id: 3, title: 'Long video waiting', channel: 'explains', status: 'awaiting_approval', error: null, script: 'x', storyboard: LONG, score: 8.4 },
  { id: 4, title: 'Studio short lost its ticket', channel: 'ai', status: 'deferred', error: 'CONTENT_NARRATION_PROVIDER_REQUIRED: video uretimi ertelendi', script: 'x', storyboard: SHORT, score: null },
  { id: 5, title: 'Already published', status: 'published', script: 'x', storyboard: SHORT },
  { id: 6, title: 'Failed render', channel: 'crypto', status: 'failed', error: 'render hatasi', script: 'x', storyboard: SHORT, score: 3 },
];

test('liste: bekleyen durumlar, tur, neden kodu, puan sirasi ve bekleyen onay; yayinlanmis icerik yok; metin tasimaz', () => {
  world(ROWS(), [{ id: 71, tool: 'video_studio_render', args: JSON.stringify({ id: 6 }) }, { id: 70, tool: 'video_canary_render', args: JSON.stringify({ scriptSource: 'content:2' }) }, { id: 69, tool: 'video_canary_render', args: 'bozuk' }]);
  const l = B.list(); assert.equal(l.available, true); assert.deepEqual(l.items.map(i => i.id), [3, 6, 4, 2, 1], 'puan yuksek olan, sonra yeni olan once'); assert.equal(l.waitingForApproval, 1);
  const by = Object.fromEntries(l.items.map(i => [i.id, i]));
  assert.deepEqual([by[3].kind, by[4].kind, by[2].kind, by[1].kind], ['long', 'studio', 'short_script', 'short_script']);
  assert.deepEqual([by[2].reasonCode, by[2].retryable, by[4].reasonCode, by[4].retryable, by[6].reasonCode, by[1].reasonCode], ['AUTO_RENDER_REQUEST_PENDING', true, 'CONTENT_NARRATION_PROVIDER_REQUIRED', false, null, null]);
  assert.deepEqual([by[6].pendingApprovalId, by[6].canResubmit, by[2].pendingApprovalId, by[3].canResubmit], [71, false, null, true]); assert.deepEqual(l.counts, { awaiting_approval: 1, failed: 1, deferred: 2, idea: 1 });
  assert.ok(!JSON.stringify(l).includes('Some script text'), 'senaryo metni listede tasinmaz');
  B.useIo({ rows: () => { throw new Error('db yok'); }, pending: () => [] }); assert.deepEqual([B.list().available, B.list().items], [false, []], 'depo yoksa bos ve hatasiz');
});

// Erteleme notu: eski kayitlardaki nedenler; auto-render 2026-10-17'de kaldirildi.
test('yeniden sunma: yalniz onay istegi olusturur; tekrar, durum ve kuyruk denetimleri; kisa ve storyboard yollari', () => {
  const asked = []; const ctx = { requestApproval: (tool, args, ch) => { asked.push({ tool, args, ch }); return { id: 80 + asked.length }; }, channel: 'hud' };
  const on = { modeOn: () => true, TOOL: 'video_studio_render' }, off = { modeOn: () => false, TOOL: 'video_studio_render' };
  let w = world(ROWS(), [{ id: 71, tool: 'video_studio_render', args: JSON.stringify({ id: 6 }) }]);
  assert.equal(B.resubmit(99, ctx).reasonCode, 'BACKLOG_NOT_FOUND'); assert.equal(B.resubmit('x', ctx).reasonCode, 'BACKLOG_NOT_FOUND'); assert.equal(B.resubmit(5, ctx).reasonCode, 'BACKLOG_NOT_WAITING');
  assert.deepEqual([B.resubmit(6, ctx).reasonCode, B.resubmit(6, ctx).pendingApprovalId], ['BACKLOG_ALREADY_PENDING', 71]); assert.equal(B.resubmit(3, {}).reasonCode, 'BACKLOG_QUEUE_UNAVAILABLE');
  assert.equal(B.resubmit(3, ctx, { studioRender: off }).reasonCode, 'BACKLOG_MODE_OFF'); assert.equal(asked.length, 0);
  const r = B.resubmit(3, ctx, { studioRender: on }); assert.deepEqual([r.resubmitted, r.kind, r.via, r.approvalId, r.render], [true, 'long', 'approval', 81, false]);
  assert.deepEqual([asked[0].tool, asked[0].args.id, asked[0].ch], ['video_studio_render', 3, 'hud']); assert.match(asked[0].args.reason, /no upload/); assert.match(asked[0].args.reason, /^Render: Long video waiting /, 'onay kartinda video basligi (hat P4)'); assert.match(w.log[0], /^render_backlog:resubmit #3 long/);
  // kisa senaryo (storyboard yok): eski hat kalkti; model cagrilmaz, onay istenmez, Studio'ya yonlendirilir
  const n = asked.length; const ns = B.resubmit(2, ctx, { studioRender: on }); assert.deepEqual([ns.resubmitted, ns.reasonCode, ns.kind], [false, 'BACKLOG_NEEDS_STUDIO', 'short_script']); assert.match(ns.message, /Video Studio/); assert.equal(asked.length, n);
  const rows = ROWS(); rows[0].script = '  '; world(rows.concat([{ id: 7, title: 'Empty', status: 'idea', script: '', storyboard: null }])); assert.equal(B.resubmit(7, ctx).reasonCode, 'BACKLOG_NO_SCRIPT');
});

test('baglantilar: araclar (liste salt-okunur, yeniden sunma yalniz istek), HUD sayfasi ve yerel route; modul render etmez ve onay vermez', () => {
  const { byName } = require('../services/core/tools'); assert.equal(byName.content_backlog.risk, 'read'); assert.equal(byName.content_resubmit.risk, 'internal'); assert.match(byName.content_resubmit.description, /Render BASLATMAZ ve onay vermez/);
  const js = src('services/video/render-backlog.js').split('\n').filter(l => !l.trim().startsWith('//')).join('\n'); for (const bad of ['child_process', 'spawn(', 'fetch(', '.decide(', 'authorize(', 'Ticket', "status='done'", 'DELETE ']) assert.ok(!js.includes(bad), bad);
  const ro = src('services/hud/routes-ops.js'); assert.match(ro, /\.add\('GET', '\/backlog'/); assert.match(ro, /\.add\('GET', '\/api\/render-backlog', safe\(/); assert.match(ro, /\.add\('POST', '\/api\/render-backlog\/resubmit', async [\s\S]{0,520}\}, \{ local: true \}\)/, 'yeniden sunma yalniz yerel HUD');
  const page = src('apps/hud/backlog.html'); assert.match(page, /data-re="\$\{esc\(r\.id\)\}">Yeniden onaya sun/); assert.match(page, /fetch\('\/api\/render-backlog\/resubmit',\{method:'POST'/); assert.doesNotMatch(page, /\/api\/approvals\/[^']*\/approve/, 'sayfa onay vermez');
  assert.match(src('apps/hud/permissions.html'), /<a href="\/backlog">Bekleyen Fikirler<\/a>/);
});

// Toplu gozden gecirme (2026-10-17, §00a madde 2a): hazir videolar listede (yeniden sunulmaz), secilenler toplu sunulur ya da arsivlenir (silme yok)
test('toplu: hazir video listede ve arsivlenebilir; bekleyen onayi olan arsivlenmez; toplu yeniden sunma her kimligi ayri denetler', () => {
  const rows = ROWS().concat([{ id: 7, title: 'Rendered and ready', channel: 'ai', status: 'ready', error: null, script: 'x', storyboard: SHORT, score: null }]); const archived = [], log = [];
  B.useIo({ rows: () => rows.filter(r => B.STATUSES.includes(r.status) || B.REVIEW.includes(r.status)).map(r => ({ ...r, chars: 1 })), row: id => rows.find(r => r.id === id) || null,
    pending: () => [{ id: 71, tool: 'video_studio_render', args: JSON.stringify({ id: 6 }) }], archive: (id, from) => { archived.push([id, from]); rows.find(r => r.id === id).status = 'archived'; }, audit: (a, d) => log.push(a + ' ' + d) });
  const l = B.list(); const r7 = l.items.find(i => i.id === 7); assert.deepEqual([r7.status, r7.canResubmit, r7.canArchive], ['ready', false, true]); assert.equal(l.items.find(i => i.id === 6).canArchive, false);
  assert.equal(B.resubmit(7, { requestApproval: () => ({ id: 1 }) }).reasonCode, 'BACKLOG_NOT_WAITING', 'hazir video yeniden render edilmez');
  const a = B.bulk('archive', [7, 6, 5, 1, 1, 'x', 999]); assert.deepEqual([a.ok, a.done, a.skipped], [true, 2, 3]);
  assert.deepEqual(archived, [[7, 'ready'], [1, 'idea']]); assert.deepEqual(a.results.filter(x => !x.ok).map(x => x.reasonCode), ['BACKLOG_ALREADY_PENDING', 'BACKLOG_NOT_ARCHIVABLE', 'BACKLOG_NOT_FOUND']);
  assert.ok(log.every(x => x.startsWith('render_backlog:archive')) && log.length === 2);
  assert.equal(B.bulk('archive', []).reasonCode, 'BACKLOG_BULK_EMPTY'); assert.equal(B.bulk('delete', [1]).reasonCode, 'BACKLOG_BULK_EMPTY', 'yalniz resubmit/archive');
  const asked = []; const on = { modeOn: () => true, TOOL: 'video_studio_render' };
  const re = B.bulk('resubmit', [3, 4, 6], { requestApproval: (t, ar) => (asked.push(ar.id), { id: 90 + asked.length }) }, { studioRender: on });
  assert.deepEqual([re.done, re.skipped, asked], [2, 1, [3, 4]]); assert.equal(re.render, false);
  assert.ok(src('services/video/render-backlog.js').includes("SET status='archived'") && !/DELETE FROM content/.test(src('services/video/render-backlog.js')), 'silme yok');
  { const ro = src('services/hud/routes-ops.js'); const i = ro.indexOf("'/api/render-backlog/bulk'"); assert.ok(i > 0 && ro.slice(i, i + 500).includes('{ local: true }'), 'yalniz yerel HUD'); }
  const page = src('apps/hud/backlog.html'); for (const k of ['id="all"', "bulk('resubmit')", "bulk('archive')", 'MergenDialog.confirm', 'value="ready"']) assert.ok(page.includes(k), k);
});
