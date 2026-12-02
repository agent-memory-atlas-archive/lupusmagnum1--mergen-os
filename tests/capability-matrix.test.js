// Yetenek matrisi: saf durum turetimi, salt-okunur toplama, HUD sayfasi/route'u ve onay kuyrugunda cift karar korumasi.
// Gercek ag, alt surec, OAuth, render veya dis yazma YOK. Gecici DB.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const M = require('../services/capability-matrix');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const DOMAINS = ['system', 'pcuse', 'trend', 'content', 'video_short', 'video_long', 'kokoro', 'quality', 'youtube', 'social', 'revenue', 'connectors', 'assistant', 'trade', 'skills', 'workflows', 'budgets', 'security'];
const by = (m, id) => m.rows.find(r => r.id === id);

test('matris: 18 alan (canary 2026-10-17 kalkti), her biri tek ve gecerli durumla', () => {
  const m = M.build({}); const D = require('./helpers/edition').TRADE ? DOMAINS : DOMAINS.filter(d => d !== 'trade'); assert.deepEqual(m.rows.map(r => r.id), D); assert.equal(M.STATES.length, 6);
  for (const r of m.rows) { assert.ok(M.STATES.includes(r.state), r.id); assert.ok(['live', 'declared'].includes(r.basis)); }
  assert.equal(Object.values(m.counts).reduce((a, b) => a + b, 0), D.length); assert.equal(m.readOnly, true);
});

test('olculemeyen gercek asla yesil degildir (fail-closed)', () => {
  const m = M.build({});
  for (const id of ['pcuse', 'kokoro', 'quality', 'youtube', 'workflows', 'budgets']) assert.equal(by(m, id).state, 'READY_BUT_EXTERNAL_DEPENDENCY_MISSING', id);
  assert.equal(by(m, 'connectors').state, 'ACTIVE_HUMAN_LOGIN_REQUIRED');
  if (require('./helpers/edition').TRADE) { assert.equal(by(m, 'trade').state, 'ACTIVE_SANDBOX_ONLY'); assert.equal(by(m, 'trade').blocker, 'Live execution not implemented'); assert.ok(by(m, 'trade').notImplemented.includes('Live broker execution')); }
  for (const id of ['revenue', 'video_short', 'video_long']) assert.equal(by(m, id).state, 'ACTIVE_SANDBOX_ONLY', id);
  for (const id of ['social', 'skills']) assert.equal(by(m, id).state, 'ACTIVE_APPROVAL_GATED', id);   // 2026-10-25: Composio paylasimi ve canli skill onayla calisiyor
});

test('gerceklere gore durum: YouTube, baglayici, PC Use, kill switch', () => {
  const base = { renderMode: { enabled: true, remainingToday: 2 }, kokoro: true, ffprobe: true, pcUse: true, costGuardrails: 'enforcing', workflows: { enabled: 3, total: 4 }, connectors: { total: 34, read: 24, write: 5, communication: 5 } };
  let m = M.build({ ...base, youtube: { configured: true, connected: false } }); assert.equal(by(m, 'canary'), undefined, 'eski deneme hatti satiri yok');
  assert.equal(by(m, 'youtube').state, 'ACTIVE_HUMAN_LOGIN_REQUIRED'); assert.match(by(m, 'youtube').guard, /youtube\.upload only/);
  assert.equal(by(m, 'connectors').state, 'ACTIVE_APPROVAL_GATED'); assert.match(by(m, 'connectors').guard, /\(24\).*\(10\)/);
  assert.equal(by(m, 'pcuse').state, 'ACTIVE_APPROVAL_GATED'); assert.equal(by(m, 'budgets').state, 'ACTIVE'); assert.equal(by(m, 'workflows').state, 'ACTIVE');
  m = M.build({ ...base, renderMode: { enabled: true, remainingToday: 0 }, youtube: { configured: true, connected: true }, killSwitch: true });
  assert.equal(by(m, 'youtube').state, 'ACTIVE_APPROVAL_GATED'); assert.match(by(m, 'youtube').guard, /public publish blocked/);
  assert.match(by(m, 'security').blocker, /Kill switch is ON/); assert.equal(m.killSwitch, true);
  const video = by(M.build({ ...base, renderGateOpen: true }), 'video_short');
  assert.equal(video.blocker, null); assert.match(video.guard, /approved narration.*one-time render ticket/); assert.match(video.next, /Enable local render mode/);
});

test('toplama salt-okunurdur ve cikti gizli deger/yol tasimaz', async () => {
  const { db } = require('../services/core/db'); require('../services/core/scheduler'); require('../services/core/agent'); require('../services/ops');
  const Q = 'SELECT (SELECT COUNT(*) FROM approvals) a, (SELECT COUNT(*) FROM audit) b, (SELECT COUNT(*) FROM ops_state) c';
  const before = db.prepare(Q).get();
  const m = await M.status({ youtube: { configured: () => true, connected: () => false }, pcuse: { enabled: () => false }, voiceGate: { status: async () => { throw new Error('x'); } } });
  assert.deepEqual(db.prepare(Q).get(), before);
  assert.equal(by(m, 'kokoro').state, 'READY_BUT_EXTERNAL_DEPENDENCY_MISSING'); assert.equal(by(m, 'youtube').state, 'ACTIVE_HUMAN_LOGIN_REQUIRED'); assert.equal(by(m, 'pcuse').state, 'READY_BUT_EXTERNAL_DEPENDENCY_MISSING');
  const out = JSON.stringify(m); assert.doesNotMatch(out, /[A-Za-z]:\\\\|\/Users\/|api[_-]?key|secret|password/i);
  const code = src('services/capability-matrix.js'); assert.doesNotMatch(code, /INSERT |UPDATE |DELETE |requestApproval|\.decide\(|child_process|fetch\(/);
});

test('HUD: sayfa GET-only, onay atlatan eylem yok, i18n tr/ar', () => {
  const page = src('apps/hud/capabilities.html'); const routes = src('services/hud/routes-ops.js'); const I = require('../apps/hud/assets/hud-i18n.js');
  assert.match(routes, /\.add\('GET', '\/capabilities'/); assert.match(routes, /\.add\('GET', '\/api\/capabilities'/);
  assert.doesNotMatch(page, /method\s*:|<button|<form|setInterval/); assert.equal((page.match(/fetch\(/g) || []).length, 1); assert.ok(page.includes('T(r.name)'));
  for (const k of ['Capability Status', 'Active — approval required', 'Active — your sign-in required', 'Active — sandbox only', 'Ready — dependency missing', 'Not implemented', 'Blocker', 'Guard', 'Your next step', 'Content', 'Budgets', 'Video Shortform', 'Security / kill switch']) {
    assert.notEqual(I.t(k, 'tr'), k, k); assert.notEqual(I.t(k, 'ar'), k, k); }
  assert.equal(I.t('Not implemented', 'tr'), 'Uygulanmadı');
});

test('onay kuyrugu: calisan onay icin ikinci karar araci tekrar calistirmaz ve sonucu ezmez', async () => {
  const Agent = require('../services/core/agent'); const { db } = require('../services/core/db');
  const ag = new Agent({ eventBus: bus(), llm: { describe: () => 'x' }, services: {} });
  let runs = 0, release; const gate = new Promise(r => { release = r; });
  ag.runTool = async () => { runs++; await gate; return 'tamam'; };
  const a = ag.requestApproval('test_slow_tool', { reason: 't' }, 'test');
  const first = ag.decide(a.id, true); await new Promise(r => setImmediate(r));
  const second = await ag.decide(a.id, true); assert.equal(second.status, 'pending'); assert.match(second.result, /ikinci karar yok sayildi/);
  assert.equal(db.prepare('SELECT status FROM approvals WHERE id=?').get(a.id).status, 'pending');
  release(); const d = await first; assert.equal(d.status, 'done'); assert.equal(runs, 1);
  assert.equal((await ag.decide(a.id, true)).status, 'done', 'karar verilmis onay yeniden calismaz'); assert.equal(runs, 1);
});
