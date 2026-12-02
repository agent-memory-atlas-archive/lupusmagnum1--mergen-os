// Gozden gecirme katmani (review/1): sabah ozeti, onay gruplama, is sonu kanit ozeti, haftalik gozden gecirme, icerik performans dongusu.
// Hepsi saf ve salt-okunur; model, ag ve yazma yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const R = require('../services/operator/review');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const NOW = new Date('2026-10-10T12:00:00');
const at = h => { const d = new Date(NOW.getTime() - h * 3600e3); const p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':00'; };
const classify = n => (n === 'file_write' ? { grantable: true, irreversible: false } : n === 'youtube_publish' ? { grantable: true, irreversible: true } : n === 'kill_switch' ? { grantable: false, reason: 'SAFETY_PLANE' } : { grantable: false, reason: 'EXACT_APPROVAL_ONLY' });

test('onay gruplama: araca gore; toplu onay yalniz geri alinabilir ve kalici izne acik turde; karara baglanmis onaylar sayilmaz', () => {
  const rows = [{ id: 1, tool: 'file_write', status: 'pending', ts: at(30), reason: 'a' }, { id: 2, tool: 'file_write', status: 'pending', ts: at(2) }, { id: 3, tool: 'youtube_publish', status: 'pending', ts: at(1) },
    { id: 4, tool: 'kill_switch', status: 'pending', ts: at(1) }, { id: 5, tool: 'mergen_code_apply', status: 'pending', ts: at(1) }, { id: 6, tool: 'file_write', status: 'approved', ts: at(5) }];
  const g = R.groupApprovals(rows, classify); assert.equal(g.pending, 5); assert.equal(g.readOnly, true);
  const by = Object.fromEntries(g.groups.map(x => [x.tool, x]));
  assert.deepEqual([by.file_write.count, by.file_write.batchApprove, by.file_write.why], [2, true, 'BATCH_OK']); assert.deepEqual(by.file_write.items.map(i => i.id), [1, 2], 'en eski once');
  assert.deepEqual([by.youtube_publish.batchApprove, by.youtube_publish.why], [false, 'IRREVERSIBLE'], 'geri alinamaz tur tek tek onaylanir');
  assert.deepEqual([by.kill_switch.batchApprove, by.kill_switch.why], [false, 'SAFETY_PLANE']); assert.deepEqual([by.mergen_code_apply.batchApprove, by.mergen_code_apply.why], [false, 'EXACT_APPROVAL_ONLY']);
  for (const x of g.groups) assert.equal(x.batchReject, true, 'reddetmek hicbir sey calistirmaz');
  assert.equal(R.groupApprovals(rows, () => { throw new Error('x'); }).groups.every(x => x.batchApprove === false), true, 'siniflandirma hatasinda toplu onay kapali (fail-closed)');
  assert.equal(R.groupApprovals(rows).groups.every(x => x.batchApprove === false), true, 'siniflandirici yoksa kapali');
  const sec = 'sk-' + 'B'.repeat(48); assert.ok(!JSON.stringify(R.groupApprovals([{ id: 9, tool: 't', status: 'pending', ts: at(1), reason: 'anahtar ' + sec }])).includes(sec), 'gerekcedeki gizli deger maskelenir');
});

test('is sonu kanit ozeti: kaynaga gore; basarisizlar ve kanit numaralari; bilinmeyen arac icin geri alma yolu uydurulmaz; golge kayitlar sayilmaz', () => {
  const proofs = [{ id: 10, tool: 'file_write', ok: 1, origin: 'crew:operator', ts: at(3) }, { id: 11, tool: 'file_write', ok: 0, origin: 'crew:operator', ts: at(2) }, { id: 12, tool: 'mystery_tool', ok: 1, origin: 'workflow', ts: at(1) },
    { id: 13, tool: 'file_write', ok: 1, origin: 'crew:operator', ts: at(200) }, { id: 14, tool: 'file_write', ok: 1, origin: 'agent', shadow: 1, ts: at(1) }];
  const s = R.proofSummary(proofs, { since: new Date(NOW.getTime() - 24 * 3600e3), names: { operator: 'Hex' } }); assert.equal(s.total, 3); assert.equal(s.failed, 1);
  const op = s.groups.find(g => g.origin === 'crew:operator'); assert.equal(op.label, 'Hex'); assert.deepEqual([op.actions, op.failed], [2, 1]); assert.deepEqual(op.evidence, [11, 10]); assert.deepEqual(op.unverified.map(u => u.id), [11]);
  assert.equal(op.rollbackKnown, true); assert.match(op.rollback[0], /git|Zaman makinesi/);
  const wf = s.groups.find(g => g.origin === 'workflow'); assert.deepEqual([wf.rollback, wf.rollbackKnown], [[], false], 'bilinmeyen arac: ipucu yok');
  assert.equal(R.proofSummary([], {}).note, 'Bu aralıkta kanıt kaydı yok.');
});

test('haftalik gozden gecirme: bu hafta ve onceki hafta; uzman dagilimi, harcama, onay bekleme suresi, calismayan is akislari', () => {
  const d = { crew: [{ role: 'studio', ts: at(10) }, { role: 'studio', ts: at(30) }, { role: 'markets', ts: at(50) }, { role: 'markets', ts: at(24 * 9) }],
    usage: [{ day: '2026-10-09', provider: 'gemini', model: 'm', calls: 10, tin: 1e6, tout: 0 }, { day: '2026-09-30', provider: 'gemini', model: 'm', calls: 4, tin: 0, tout: 0 }],
    approvals: [{ id: 1, tool: 'a', status: 'approved', ts: at(50), decided_ts: at(49) }, { id: 2, tool: 'a', status: 'rejected', ts: at(40), decided_ts: at(37) }, { id: 3, tool: 'a', status: 'pending', ts: at(1) }],
    proofs: [{ id: 1, tool: 'x', ok: 1, ts: at(5) }, { id: 2, tool: 'x', ok: 0, ts: at(6) }], content: [{ status: 'ready', ts: at(20) }, { status: 'failed', ts: at(21) }],
    schedules: [{ id: 1, name: 'Eski', enabled: 1, every_minutes: 60, last_run: at(24 * 10), ts: at(24 * 30) }, { id: 2, name: 'Yeni', enabled: 1, every_minutes: 60, last_run: at(2), ts: at(24 * 30) }, { id: 3, name: 'Kapali', enabled: 0, last_run: null, ts: at(24 * 30) }, { id: 4, name: 'Haftalik', enabled: 1, every_minutes: 10080, last_run: at(24 * 9), ts: at(24 * 30) }] };
  const w = R.weekly(d, { now: NOW, cost: rows => ({ usd: rows.reduce((n, r) => n + r.tin / 1e6 * 2, 0), unpriced: [] }), names: { studio: 'Nova', markets: 'Kara' } });
  assert.deepEqual([w.team.tasks, w.team.previous], [3, 1]); assert.deepEqual(w.team.byAgent.map(a => [a.name, a.tasks]), [['Nova', 2], ['Kara', 1]]);
  assert.deepEqual([w.llm.calls, w.llm.previousCalls, w.llm.usd], [10, 4, 2]); assert.deepEqual([w.approvals.decided, w.approvals.approved, w.approvals.rejected, w.approvals.medianWaitMinutes, w.approvals.stillPending], [2, 1, 1, 120, 1]);
  assert.deepEqual([w.work.actions, w.work.failed], [2, 1]); assert.deepEqual([w.content.created, w.content.failed], [2, 1]);
  assert.deepEqual(w.idleSchedules.map(s => s.name), ['Eski'], 'haftalik is 15 gune kadar, kapali is hic sayilmaz'); assert.ok(w.lines.length >= 3); assert.equal(w.readOnly, true);
  const empty = R.weekly({}, { now: NOW }); assert.equal(empty.team.tasks, 0); assert.equal(empty.llm.usd, null, 'fiyat yoksa harcama uydurulmaz'); assert.match(empty.lines[0], /görev almadı/);
});

test('sabah ozeti: bekleyen onaylar, siradaki is, son 24 saat, harcama; bildirim gondermez; kill switch aciksa ilk satirda', () => {
  const d = { kill: false, approvals: [{ id: 1, tool: 'file_write', status: 'pending', ts: at(30) }, { id: 2, tool: 'file_write', status: 'pending', ts: at(1) }, { id: 3, tool: 'x', status: 'approved', ts: at(1) }],
    schedules: [{ name: 'Gec', enabled: 1, next_run: at(-5) }, { name: 'Yakin', enabled: 1, next_run: at(-1) }, { name: 'Gecmis', enabled: 1, next_run: at(3) }, { name: 'Kapali', enabled: 0, next_run: at(-1) }],
    crew: [{ role: 'studio', ts: at(3) }, { role: 'studio', ts: at(40) }], content: [{ status: 'ready' }, { status: 'idea' }], usage: [{ day: '2026-10-10', provider: 'g', model: 'm', tin: 1e6, tout: 0 }, { day: '2026-10-02', provider: 'g', model: 'm', tin: 1e6, tout: 0 }] };
  const m = R.morning(d, { now: NOW, cost: rows => ({ usd: rows.length, unpriced: [] }), names: { studio: 'Nova' }, classify });
  assert.deepEqual([m.date, m.sends, m.readOnly], ['2026-10-10', false, true]); assert.deepEqual([m.approvals.pending, m.approvals.olderThan24h], [2, 1]); assert.deepEqual(m.next.map(n => n.name), ['Yakin', 'Gec']);
  assert.deepEqual([m.last24h.tasks, m.content.readyForReview, m.spend.todayUsd, m.spend.monthUsd], [1, 1, 1, 2]); assert.match(m.lines[0], /2 onay bekliyor \(1 tanesi 24 saatten eski\)/);
  assert.match(R.morning({ ...d, kill: true }, { now: NOW }).lines[0], /Kill switch açık/);
  assert.match(R.morning({}, { now: NOW }).lines.join(' '), /Bekleyen onay yok\..*Zamanlanmış iş yok\./);
});

test('icerik performans dongusu: veri yoksa sayi uydurmaz; yeterli videosu olan kanal icin puan ONERIR, hicbir seyi degistirmez', () => {
  const none = R.performance({ videos: [{ channel: 'ai', views: 100 }], ideas: [] }); assert.deepEqual([none.available, none.reason, none.applied], [false, 'NO_PERFORMANCE_DATA', false]);
  const videos = [{ channel: 'ai', views: 1000 }, { channel: 'ai', views: 1200 }, { channel: 'ai', views: 900 }, { channel: 'crypto', views: 100 }, { channel: 'crypto', views: 150 }, { channel: 'crypto', views: 120 }, { channel: 'explains', views: 5000 }];
  const ideas = [{ id: 1, title: 'A', channel: 'ai', score: 6, status: 'new' }, { id: 2, title: 'B', channel: 'crypto', score: 6, status: 'new' }, { id: 3, title: 'C', channel: 'explains', score: 6, status: 'new' }, { id: 4, title: 'D', channel: 'ai', score: 9.5, status: 'new' }, { id: 5, title: 'E', channel: 'ai', score: 6, status: 'produced' }];
  const before = JSON.stringify(ideas), p = R.performance({ videos, ideas }); assert.equal(JSON.stringify(ideas), before, 'girdi degismedi'); assert.deepEqual([p.available, p.applied, p.readOnly], [true, false, true]);
  const ch = Object.fromEntries(p.channels.map(c => [c.channel, c])); assert.ok(ch.ai.delta > 0); assert.ok(ch.crypto.delta < 0); assert.deepEqual([ch.explains.reliable, ch.explains.delta], [false, 0], 'tek videolu kanal icin ayar yok');
  const by = Object.fromEntries(p.ideas.map(i => [i.id, i])); assert.ok(by[1].suggested > 6); assert.ok(by[2].suggested < 6); assert.equal(by[3], undefined); assert.equal(by[5], undefined, 'yalniz yeni fikirler'); assert.ok(by[4].suggested <= 10);
  for (const c of p.channels) assert.ok(Math.abs(c.delta) <= R.LIMITS.ideaDelta);
});

test('baglanti: uclar yalniz GET; araclar salt-okunur; modul yazma, ag veya model icermez; arayuz onayi mevcut uca tek tek gonderir', () => {
  const ro = src('services/hud/routes-operator.js');
  for (const p of ['morning', 'weekly', 'proofs', 'performance', 'approvals']) assert.match(ro, new RegExp("\\.add\\('GET', '/api/review/" + p + "', safe\\("), p);
  assert.doesNotMatch(ro, /\.add\('POST', '\/api\/review/, 'yazma ucu yok');
  const t = require('../services/core/tools').byName; for (const n of ['morning_digest', 'weekly_review', 'work_summary', 'idea_performance']) { assert.ok(t[n], n); assert.equal(t[n].risk, 'read'); }
  const mod = src('services/operator/review.js').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(mod, /INSERT|UPDATE |DELETE |\.run\(|fetch\(|http|llm\.chat|services\.llm|requestApproval|child_process|eventBus/, 'yalniz SELECT; ag, model, onay istegi yok');
  const ap = src('apps/hud/approvals.html');
  assert.match(ap, /fetch\('\/api\/approvals\/bulk',\{method:'POST'[\s\S]{0,160}action:a,ids\}/, 'toplu islem sunucuda kurala ve render gunluk hakkina tabi (approval-bulk/1, 2026-10-17)');
  assert.match(ap, /if\(!window\.MergenDialog \|\| !await MergenDialog\.confirm\(q,\{danger:a==='approve'\}\)\) return;/, 'onay penceresi olmadan toplu islem yok');
  assert.match(ap, /\$\{g\.batchApprove\?`<button class="ok" onclick="batch\(\$\{i\},'approve'\)">/, 'toplu onay dugmesi yalniz sunucu izin verirse');
  assert.match(ap, /<input type="checkbox" value="\$\{Number\(it\.id\)\}">/, 'kutular varsayilan olarak secili degil');
  const m = src('apps/hud/m.html'); assert.match(m, /fetch\('\/api\/review\/morning'\)/); assert.match(m, /id="digest" hidden/);
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'apps', 'hud', 'review.html'))); assert.match(src('apps/hud/review.html'), /hud-surface\.js/);
});
