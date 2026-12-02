// Hazir workflow'lar (workflows/0): zamanlayicinin gunlu bicimi (geriye uyumlu), onayli skill + zaman -> schedules satiri,
// tek etkin workflow, durdurma yalniz kendi satirlari, onerilen zamanin ice aktarimda saklanmasi, HUD uclari. Gecici DB.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const U = require('../services/core/schedule-utils');
const W = require('../services/skills/workflows');
const L = require('../services/skills/live');
const ST = require('../services/skills/store');
const { db } = require('../services/core/db');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const code = fn => { try { fn(); return 'OK'; } catch (e) { return e.code || e.message; } };
function mem(init = {}) { let v = JSON.parse(JSON.stringify(init)); return { get: () => JSON.parse(JSON.stringify(v)), put: x => { v = JSON.parse(JSON.stringify(x)); }, audit: () => {}, messages: () => [], pendingApproval: () => null }; }
const skill = (name, status = 'live') => ({ name, title: 'News brief', purpose: 'Summarises the headlines', instructions: 'Use news_headlines and write three bullets.', tools: ['news_headlines'], dailyLimit: 5, status });
const deps = { testMode: false, killed: () => false, now: new Date(2026, 9, 24, 12, 0) };   // Cumartesi

test('zamanlayici: eski "SS:DD" ayni; gunlu bicimler dogru gune gider; gecersizler reddedilir', () => {
  const from = new Date(2026, 9, 24, 12, 0);
  assert.equal(U.computeNextRun({ daily_at: '09:00' }, from), '2026-10-25 09:00:00'); assert.equal(U.computeNextRun({ daily_at: '13:00' }, from), '2026-10-24 13:00:00');
  assert.equal(U.computeNextRun({ every_minutes: 30 }, from), '2026-10-24 12:30:00');
  for (const [s, want] of [['fri 17:00', '2026-10-30 17:00:00'], ['weekdays 08:30', '2026-10-26 08:30:00'], ['mon,wed 09:00', '2026-10-26 09:00:00'], ['weekend 10:00', '2026-10-25 10:00:00'], ['sat 13:00', '2026-10-24 13:00:00'], ['sat 11:00', '2026-10-31 11:00:00']])
    assert.equal(U.computeNextRun({ daily_at: s }, from), want, s);
  for (const s of ['xyz 10:00', '25:00', '10:60', 'fri', '', 'fri;rm 10:00']) assert.equal(U.parseWhen(s), null, s);
  const T = require('../services/core/tools').byName.schedule_create; assert.match(T.description, /fri 17:00/);
});

test('workflow kurma: yalniz canli skill; zaman bicimi; tek etkin; istemde isaret ve skill_use; durdurma silmez', () => {
  L.useStore(mem({ 'news-brief': skill('news-brief'), 'draft-one': skill('draft-one', 'proposed') })); try {
    assert.equal(code(() => W.schedule('draft-one', '08:00', deps)), 'WF_SKILL_NOT_LIVE'); assert.equal(code(() => W.schedule('yok', '08:00', deps)), 'WF_SKILL_NOT_LIVE');
    for (const w of ['', 'every 10', 'every 20000', 'someday']) assert.equal(code(() => W.schedule('news-brief', w, deps)), 'WF_WHEN_INVALID', w);
    assert.equal(code(() => W.schedule('news-brief', '08:00', { ...deps, killed: () => true })), 'KILL_SWITCH_ACTIVE');
    assert.equal(code(() => W.schedule('news-brief', '08:00', { ...deps, testMode: true })), 'WF_TEST_MODE');
    const r = W.schedule('news-brief', 'Weekdays 08:30', deps); assert.deepEqual([r.skill, r.when, r.nextRun], ['news-brief', 'weekdays 08:30', '2026-10-26 08:30:00']);
    const row = db.prepare('SELECT * FROM schedules WHERE id=?').get(r.id);
    assert.deepEqual([row.daily_at, row.every_minutes, row.enabled, row.name], ['weekdays 08:30', null, 1, 'Skill: News brief']); assert.match(row.prompt, /^\[skill:news-brief\] Run the approved skill "News brief" now with skill_use \(name: news-brief\)/);
    assert.equal(code(() => W.schedule('news-brief', '09:00', deps)), 'WF_EXISTS');
    assert.deepEqual(W.list().find(s => s.name === 'news-brief').workflow, { id: r.id, when: 'weekdays 08:30', nextRun: '2026-10-26 08:30:00', lastRun: null });
    const other = db.prepare("INSERT INTO schedules(name,prompt,daily_at,next_run) VALUES ('user job','do something','10:00','2026-10-25 10:00:00')").run();
    assert.equal(code(() => W.unschedule(other.lastInsertRowid)), 'WF_UNKNOWN', 'kullanicinin diger islerine dokunmaz');
    assert.deepEqual(W.unschedule(r.id), { id: r.id, stopped: true }); assert.equal(db.prepare('SELECT enabled FROM schedules WHERE id=?').get(r.id).enabled, 0, 'silinmez');
    const e = W.schedule('news-brief', 'every 60', deps); assert.equal(db.prepare('SELECT every_minutes FROM schedules WHERE id=?').get(e.id).every_minutes, 60);
  } finally { L.useStore(null); }
});

test('onerilen zaman: SKILL.md mergen-schedule ice aktarimda saklanir, disa aktarimda geri yazilir; gecersiz oneri saklanmaz', async () => {
  L.useStore(mem()); try {
    const md = '---\nname: weekly-brief\ndescription: Summarises the top headlines every Monday\nmergen-schedule: Mon 08:00\nmergen-tools: news_headlines\n---\n\nUse news_headlines to get the Turkish headlines, then write a three-bullet summary for the user.\n';
    assert.equal(ST.parseSkillMd(md).schedule, 'mon 08:00'); assert.ok(!ST.parseSkillMd(md).extraKeys.includes('mergen-schedule'));
    await ST.importSkillMd({ text: md, tools: ['news_headlines'] }, { testMode: false, killed: () => false, agent: { requestApproval: () => ({ id: 1 }) } });
    assert.equal(W.hints()['weekly-brief'], 'mon 08:00'); assert.equal(W.list().find(s => s.name === 'weekly-brief').suggested, 'mon 08:00');
    assert.match(ST.exportSkillMd('weekly-brief').text, /\nmergen-schedule: mon 08:00\n/);
    assert.equal(W.setHint('x-skill', 'whenever'), false);
  } finally { L.useStore(null); }
});

test('HUD: workflow uclari yerel; magaza sayfasi bolumu; modul ajan araci degil', () => {
  const r = src('services/hud/routes-skills.js'); for (const u of ['/api/store/workflows', '/api/store/workflows/schedule', '/api/store/workflows/stop']) assert.match(r, new RegExp("'" + u.replace(/\//g, '\\/') + "'[^\\n]*\\{ local: true \\}"), u);
  const page = src('apps/hud/store.html'); assert.match(page, /<h2>Workflow'lar<\/h2>/); assert.match(page, /\/api\/store\/workflows\/schedule/);
  assert.ok(!src('services/core/tools.js').includes("skills/workflows"), 'ajan araci degildir');
});

test('aylik zaman: "day N SS:DD" (1-28), ay devri; workflow olarak kurulur', () => {
  const from = new Date(2026, 9, 24, 12, 0);
  for (const [s, want] of [['day 1 09:00', '2026-11-01 09:00:00'], ['day 24 13:00', '2026-10-24 13:00:00'], ['day 24 11:00', '2026-11-24 11:00:00']]) assert.equal(U.computeNextRun({ daily_at: s }, from), want, s);
  assert.equal(U.computeNextRun({ daily_at: 'day 5 09:00' }, new Date(2026, 11, 20)), '2027-01-05 09:00:00');
  for (const s of ['day 29 08:00', 'day 0 08:00', 'day 1']) assert.equal(U.parseWhen(s), null, s);
  L.useStore(mem({ 'money-check': skill('money-check') })); try { const r = W.schedule('money-check', 'day 1 09:00', deps); assert.equal(r.nextRun, '2026-11-01 09:00:00'); } finally { L.useStore(null); }
});

test('olay tetikli workflow: yalniz onay istegi (event_rule create, skill_use eylemi); canli skill sart; e-posta aramasi sart; ayni kural iki kez acilmaz', () => {
  L.useStore(mem({ 'doc-items': skill('doc-items'), 'draft-x': skill('draft-x', 'proposed') })); try {
    const asked = []; const d = { ...deps, requestApproval: (n, a) => { asked.push({ n, a }); return { id: 42 }; } };
    assert.equal(code(() => W.requestEvent('doc-items', { type: 'file' }, deps)), 'WF_QUEUE_UNAVAILABLE');
    assert.equal(code(() => W.requestEvent('draft-x', { type: 'file' }, d)), 'WF_SKILL_NOT_LIVE');
    assert.equal(code(() => W.requestEvent('doc-items', { type: 'mail', query: '' }, d)), 'WF_EVENT_INVALID');
    assert.equal(code(() => W.requestEvent('doc-items', { type: 'file', folder: path.join(require('os').tmpdir(), 'no-such-mergen-folder') }, d)), 'WF_EVENT_INVALID');
    const r = W.requestEvent('doc-items', { type: 'file', folder: require('os').tmpdir(), match: '.pdf' }, d);
    assert.deepEqual([r.state, r.approvalId, asked.length, asked[0].n], ['awaiting_approval', 42, 1, 'event_rule']);
    assert.deepEqual([asked[0].a.action, asked[0].a.name, asked[0].a.trigger.match, asked[0].a.actions], ['create', 'Skill event: doc-items', '.pdf', [{ tool: 'skill_use', args: { name: 'doc-items', input: 'Triggered by a new file: {file}' } }]]);
    assert.match(asked[0].a.reason, /OLAY KURALI/);
    const m = W.requestEvent('doc-items', { type: 'mail', query: 'from:billing' }, d); assert.equal(asked[1].a.actions[0].args.input, 'Triggered by a new email from {from}: {subject}'); assert.equal(m.trigger.query, 'from:billing');
    const ER = require('../services/operator/event-rules'); const out = ER.create(asked[0].a, { approved: true }); assert.equal(out.ok, true, 'onaylaninca kural motoru kurar');
    assert.equal(code(() => W.requestEvent('doc-items', { type: 'file', folder: require('os').tmpdir() }, d)), 'WF_EXISTS');
    assert.equal(W.list().find(s => s.name === 'doc-items').events[0].type, 'file');
    assert.match(src('services/hud/routes-skills.js'), /'\/api\/store\/workflows\/event'[^\n]*\{ local: true \}/); assert.match(src('apps/hud/store.html'), /Olayla tetikle \(onay\)/);
  } finally { L.useStore(null); }
});
