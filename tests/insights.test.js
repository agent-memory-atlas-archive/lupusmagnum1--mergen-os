// YouTube salt-okunur adaptorleri (sahte fetch), workflow maliyet araligi, video kalite ozeti ve Icgoruler sayfasi.
// Gercek ag, OAuth, surec veya yazma YOK.
const { tmp } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const YR = require('../services/youtube-readonly');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function rig({ enabled = ['analytics_readonly', 'comments_readonly'], token = 'tok-test', responses = [] } = {}) {
  const r = { calls: [], sleeps: [], enabled, token }; let i = 0;
  r.client = YR.createClient({ enabledPurposes: () => r.enabled, getToken: async () => r.token, sleep: async ms => { r.sleeps.push(ms); }, now: () => 1000 + r.calls.length,
    fetchImpl: async (url, opts) => { r.calls.push({ url, opts }); const x = responses[Math.min(i++, responses.length - 1)] || { status: 200, body: {} }; return { ok: x.status >= 200 && x.status < 300, status: x.status, json: async () => x.body }; } });
  return r;
}

test('analitik: yalniz GET, anahtar yalniz baslikta, dogru aralik ve olcumler; amac veya anahtar yoksa ag cagrisi yok', async () => {
  const r = rig({ responses: [{ status: 200, body: { columnHeaders: [{ name: 'day' }, { name: 'views' }], rows: [['2026-10-01', 12], ['2026-10-02', 30]] } }] });
  const a = await r.client.analytics({ range: 7, today: new Date('2026-10-06T00:00:00Z') });
  assert.deepEqual(a.rows, [{ day: '2026-10-01', views: 12 }, { day: '2026-10-02', views: 30 }]); assert.equal(a.startDate, '2026-09-29'); assert.equal(a.endDate, '2026-10-06'); assert.equal(a.readOnly, true);
  const c = r.calls[0]; assert.equal(c.opts.method, 'GET'); assert.equal(c.opts.headers.Authorization, 'Bearer tok-test'); assert.equal(c.url.includes('tok-test'), false); assert.ok(c.url.startsWith('https://youtubeanalytics.googleapis.com/v2/reports?'));
  const q = new URL(c.url).searchParams; assert.equal(q.get('ids'), 'channel==MINE'); assert.equal(q.get('metrics'), 'views,estimatedMinutesWatched,subscribersGained,estimatedRevenue'); assert.equal(q.get('dimensions'), 'day');
  await assert.rejects(() => r.client.analytics({ range: 5 }), /YT_RANGE_INVALID/); await assert.rejects(() => r.client.analytics({ dimension: 'country' }), /YT_DIMENSION_INVALID/);
  const off = rig({ enabled: ['comments_readonly'] }); await assert.rejects(() => off.client.analytics({}), /YT_PURPOSE_NOT_ENABLED/); assert.equal(off.calls.length, 0);
  const noTok = rig({ token: null }); await assert.rejects(() => noTok.client.analytics({}), /YOUTUBE_NOT_CONNECTED/); assert.equal(noTok.calls.length, 0);
});

test('yorumlar: sayfalama, sinirli sonuc sayisi, alan secimi; cikti dis icerik olarak isaretlenir', async () => {
  const item = { id: 'c1', snippet: { topLevelComment: { snippet: { textDisplay: 'Nice', authorDisplayName: 'A', publishedAt: '2026-10-05T10:00:00Z', likeCount: 3, authorChannelId: { value: 'UCx' } } } } };
  const r = rig({ responses: [{ status: 200, body: { items: [item], nextPageToken: 'P2' } }] });
  const c = await r.client.comments({ videoId: 'abcdefghijk', maxResults: 500, pageToken: 'P1' });
  assert.deepEqual(c.items, [{ id: 'c1', videoId: 'abcdefghijk', textDisplay: 'Nice', authorDisplayName: 'A', publishedAt: '2026-10-05T10:00:00Z', likeCount: 3 }]); assert.equal(c.nextPageToken, 'P2'); assert.equal(c.untrusted, true);
  const q = new URL(r.calls[0].url).searchParams; assert.equal(q.get('maxResults'), '100'); assert.equal(q.get('pageToken'), 'P1'); assert.equal(q.get('videoId'), 'abcdefghijk'); assert.equal(r.calls[0].opts.method, 'GET');
  assert.equal(new URL((await (async () => { const d = rig({ responses: [{ status: 200, body: {} }] }); await d.client.comments({ videoId: 'abcdefghijk' }); return d.calls[0]; })()).url).searchParams.get('maxResults'), '20');
  await assert.rejects(() => r.client.comments({ videoId: '../x' }), /YT_VIDEO_ID_INVALID/);
  const off = rig({ enabled: ['analytics_readonly'] }); await assert.rejects(() => off.client.comments({ videoId: 'abcdefghijk' }), /YT_PURPOSE_NOT_ENABLED/); assert.equal(off.calls.length, 0);
});

test('hata esleme: 401/403/429 yeniden denenmez; 5xx ustel beklemeyle en cok 2 kez; yerel hiz siniri', async () => {
  for (const [status, code] of [[401, 'YT_SCOPE_MISSING_OR_TOKEN_INVALID'], [403, 'YT_API_NOT_ENABLED_OR_FORBIDDEN'], [429, 'YT_QUOTA_EXCEEDED'], [400, 'YT_REQUEST_REJECTED']]) {
    const r = rig({ responses: [{ status }] }); await assert.rejects(() => r.client.analytics({}), new RegExp(code)); assert.equal(r.calls.length, 1, String(status)); assert.deepEqual(r.sleeps, []); }
  const ok = rig({ responses: [{ status: 503 }, { status: 500 }, { status: 200, body: { rows: [] } }] }); await ok.client.analytics({}); assert.equal(ok.calls.length, 3); assert.deepEqual(ok.sleeps, [1000, 2000]);
  const bad = rig({ responses: [{ status: 503 }] }); await assert.rejects(() => bad.client.analytics({}), /YT_SERVER_ERROR/); assert.equal(bad.calls.length, 3);
  const lim = YR.createClient({ enabledPurposes: () => ['analytics_readonly'], getToken: async () => 't', now: () => 5, limits: { perMinute: 2 }, fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({}) }) });
  await lim.analytics({}); await lim.analytics({}); await assert.rejects(() => lim.analytics({}), /YT_LOCAL_RATE_LIMIT/);
  const code = src('services/youtube-readonly.js').replace(/^\s*\/\/.*$/gm, ''); assert.doesNotMatch(code, /method: '(POST|PUT|DELETE|PATCH)'|console\.log|writeFile|comments\/|insert/i);
  assert.equal(fs.existsSync(path.join(__dirname, '..', 'services', 'core', 'tools.js')) && src('services/core/tools.js').includes('youtube-readonly'), false, 'adaptor hicbir araca bagli degil');
});

test('workflow maliyet araligi: gunler toplanir, maliyete gore siralanir, en cok 14 gun', async () => {
  const W = require('../services/operator/workflow-cost'); const mem = new Map(); W.useStore({ get: k => mem.get(k) || null, put: (k, v) => mem.set(k, v), keys: () => [...mem.keys()], del: k => mem.delete(k) });
  let t = 0; const now = () => t;
  await W.run({ id: 8, name: 'Video' }, async () => { t += 500; }, { now, day: '2026-09-28' });
  await W.run({ id: 3, name: 'Scan' }, async () => { W.recordLLM('gemini', 'gemini-2.5-flash', 1000000, 0); t += 1000; }, { now, day: '2026-10-06' });
  await W.run({ id: 3, name: 'Scan' }, async () => { W.recordLLM('gemini', 'gemini-2.5-flash', 1000000, 0); t += 3000; }, { now, day: '2026-10-05' });
  const s7 = W.rangeSummary(7, '2026-10-06'); assert.equal(s7.days, 7); assert.equal(s7.rows.length, 1); assert.deepEqual([s7.rows[0].runs, s7.rows[0].llmCalls, s7.rows[0].tokens, s7.rows[0].durationMs, s7.rows[0].avgDurationMs], [2, 2, 2000000, 4000, 2000]); assert.ok(s7.rows[0].estCostUSD > 0);
  const s14 = W.rangeSummary(14, '2026-10-06'); assert.deepEqual(s14.rows.map(r => r.id), ['3', '8']); assert.equal(s14.totals.runs, 3); assert.equal(W.rangeSummary(99, '2026-10-06').days, 14); assert.equal(s14.readOnly, true);
});

// Video kalite ozeti (services/video-quality.js) 2026-10-17'de eski hatla kaldirildi.
test('Icgoruler sayfasi: GET-only, eylem yok, route lar ve tr/ar ceviriler', () => {
  const page = src('apps/hud/insights.html'); const routes = src('services/hud/routes-ops.js'); const I = require('../apps/hud/assets/hud-i18n.js');
  for (const p of ["'/workflow-cost'", "'/api/workflow-cost/range'"]) assert.ok(routes.includes(".add('GET', " + p), p);
  for (const p of ["'/video-quality'", "'/api/video-quality'"]) assert.ok(!routes.includes(".add('GET', " + p), 'eski video kalite ucu yok: ' + p);
  assert.doesNotMatch(page, /method\s*:|<button|<form|setInterval/); assert.equal((page.match(/fetch\(/g) || []).length, 1);
  for (const k of ['Insights', 'Workflow Cost', 'Estimated cost', 'No data yet.']) { assert.notEqual(I.t(k, 'tr'), k, k); assert.notEqual(I.t(k, 'ar'), k, k); }
});
