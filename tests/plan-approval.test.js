// Plan onayi (plan-approval/1, kullanici karari 2026-10-20): tek onayla cok adim. Yalniz serbest ve kalici izne acik adimlar; calistirmada
// her adim yeniden denetlenir (kill switch, anayasa, planli kanal, dis icerik). Gercek ag, surec veya dis yazma YOK. Gecici DB.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { db } = require('../services/core/db'); require('../services/ops'); require('../services/core/agent');
const P = require('../services/core/plan-approval');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('dogrulama: geri alinamaz, birebir onayli, guvenlik ve bilinmeyen adimlar plana giremez; serbest ve geri alinabilir adimlar girer', () => {
  const ok = P.validate({ title: 'Kapak', steps: [{ tool: 'web_search', args: { query: 'x' } }, { tool: 'image_generate', args: { prompt: 'kedi' }, why: 'kapak' }, { tool: 'note_add', args: { text: 'bitti' } }] });
  assert.deepEqual(ok.steps.map(s => [s.tool, s.needsApproval]), [['web_search', false], ['image_generate', true], ['note_add', false]]);
  for (const t of ['youtube_publish', 'run_powershell', 'file_delete', 'program_install', 'kill_switch', 'plan_run', 'delegate_to', 'trade_go_live', 'self_merge', 'skill_factory_draft', 'nope_tool', 'ui_session_start'])
    assert.throws(() => P.validate({ steps: [{ tool: 'note_add', args: {} }, { tool: t, args: {} }] }), e => e.code === 'PLAN_STEP_NOT_ALLOWED' && e.message.includes(t), t);
  assert.throws(() => P.validate({ steps: [] }), e => e.code === 'PLAN_EMPTY');
  assert.throws(() => P.validate({ steps: Array.from({ length: 9 }, () => ({ tool: 'note_add', args: {} })) }), e => e.code === 'PLAN_TOO_LONG');
  assert.equal(P.risk({}, { steps: [{ tool: 'image_generate', args: {} }] }), 'write', 'gecerli plan onaya duser');
  assert.equal(P.risk({}, { steps: [{ tool: 'youtube_publish', args: {} }] }), 'internal', 'gecersiz plan onay kartina dusmez; calisip nedenini soyler');
  assert.match(P.describe({ title: 'Kapak', steps: [{ tool: 'image_generate', args: { prompt: 'kedi' }, why: 'kapak' }] }), /PLAN \(1 adim, tek onay\): Kapak.*image_generate - kapak/);
});

function fakeGuard({ killAt = -1, block = null } = {}) { let n = 0; return { killed: () => (n++ === killAt), check: (name) => (block === name ? { block: 'kural' } : {}), wrapUntrusted: (name, text) => ({ text, tainted: name === 'web_search' }) }; }
const T = { web_search: { name: 'web_search', risk: 'read' }, image_generate: { name: 'image_generate', risk: 'write' }, file_change: { name: 'file_change', risk: 'write' }, note_add: { name: 'note_add', risk: 'internal' } };

test('calistirma: yalniz onayla; dis icerikten sonra TAINT_SAFE olmayan etkili adim ayri onaya duser ve plan durur; kill switch, anayasa ve hata durdurur', async () => {
  const calls = []; const runTool = async (n, a, c) => { calls.push([n, c.approved === true]); return n + ' ok'; };
  const steps = [{ tool: 'web_search', args: { query: 'q' } }, { tool: 'image_generate', args: { prompt: 'p' } }, { tool: 'file_change', args: { action: 'write' } }, { tool: 'note_add', args: { text: 't' } }];
  await assert.rejects(P.run({ steps }, { runTool }, { byName: T, guard: fakeGuard() }), e => e.code === 'PLAN_APPROVAL_REQUIRED');
  await assert.rejects(P.run({ steps }, { runTool, approved: true, standing: true }, { byName: T, guard: fakeGuard() }), e => e.code === 'PLAN_APPROVAL_REQUIRED', 'kalici izin plan onayi sayilmaz');
  const q = []; const out = await P.run({ title: 'T', steps }, { runTool, approved: true, requestApproval: (n, a) => (q.push(n), { id: 5 }) }, { byName: T, guard: fakeGuard() });
  assert.deepEqual(calls, [['web_search', false], ['image_generate', true]], 'dis icerikten sonra yerel cikti araci devam eder');
  assert.deepEqual(q, ['file_change']); assert.match(out, /3\) file_change: AYRI ONAY BEKLIYOR \(#5\); plan burada durdu/); assert.doesNotMatch(out, /note_add/);
  calls.length = 0; const k = await P.run({ steps }, { runTool, approved: true }, { byName: T, guard: fakeGuard({ killAt: 1 }) }); assert.equal(calls.length, 1); assert.match(k, /DURDU \(kill switch\)/);
  calls.length = 0; const b = await P.run({ steps: [{ tool: 'note_add', args: {} }, { tool: 'image_generate', args: {} }] }, { runTool, approved: true }, { byName: T, guard: fakeGuard({ block: 'image_generate' }) }); assert.equal(calls.length, 1); assert.match(b, /ENGELLENDI - kural/);
  const bad = async (n) => { if (n === 'note_add') throw new Error('olmadi'); return 'ok'; };
  const f = await P.run({ steps: [{ tool: 'note_add', args: {} }, { tool: 'image_generate', args: {} }] }, { runTool: bad, approved: true }, { byName: T, guard: fakeGuard() }); assert.match(f, /BASARISIZ - HATA: olmadi[\s\S]*kalan adimlar calismadi/);
});

test('ajan: plan tek onay kartina duser (calismaz); onaylaninca adimlar sirayla calisir ve kanit yazar', async () => {
  const Agent = require('../services/core/agent'); const Tools = require('../services/core/tools'); const ran = [];
  Tools.byName.test_plan_note = { name: 'test_plan_note', risk: 'write', description: 't', parameters: { type: 'object', properties: {} }, run: async a => { ran.push(['note', a.n]); return 'yazildi ' + a.n; } };
  Tools.byName.test_plan_read = { name: 'test_plan_read', risk: 'read', description: 't', parameters: { type: 'object', properties: {} }, run: async () => { ran.push(['read']); return 'okundu'; } };
  try {
    const plan = { title: 'Iki not', steps: [{ tool: 'test_plan_read', args: {} }, { tool: 'test_plan_note', args: { n: 1 } }, { tool: 'test_plan_note', args: { n: 2 } }] };
    let i = 0; const llm = { describe: () => 'x', isCloud: () => false, chat: async () => (i++ === 0 ? { text: '', toolCalls: [{ id: 'p1', name: 'plan_run', args: plan }] } : { text: 'bitti', toolCalls: [] }) };
    const ag = new Agent({ eventBus: bus(), llm, services: {} }); const r = await ag.handle('iki not yaz', { channel: 'test', persist: false });
    assert.equal(ran.length, 0, 'onaydan once hicbir adim calismaz'); assert.equal(r.pending.length, 1); assert.equal(r.pending[0].tool, 'plan_run');
    const row = db.prepare('SELECT * FROM approvals WHERE id=?').get(r.pending[0].id); assert.match(row.reason, /PLAN \(3 adim, tek onay\): Iki not/);
    const d = await ag.decide(r.pending[0].id, true); assert.equal(d.status, 'done'); assert.deepEqual(ran, [['read'], ['note', 1], ['note', 2]]);
    assert.match(String(d.result), /3\) test_plan_note: TAMAM - yazildi 2/);
  } finally { delete Tools.byName.test_plan_note; delete Tools.byName.test_plan_read; }
});

test('baglanti: kalici izne kapali, ana Mergen katalogunda, onay kartinda plan dokumu, adimlar ayni kapidan (runTool)', () => {
  const SA = require('../services/core/standing-approvals'); assert.ok(SA.EXACT_BOUND.has('plan_run')); assert.equal(SA.classify('plan_run').grantable, false);
  assert.ok(require('../services/crew').ORCHESTRATOR_TOOLS.includes('plan_run'));
  const a = src('services/core/agent.js'); assert.ok(a.includes("if (name === 'plan_run') { try { args = { ...args, reason: require('./plan-approval').describe(args || {}) }; } catch (e) {} }"));
  assert.ok(a.includes('runTool: (n, a2, c2) => this.runTool(n, a2, { ...(c2 || {}), channel: ch, wait: true })'));
  const p = src('services/core/plan-approval.js'); assert.doesNotMatch(p, /child_process|spawn\(|exec\(/, 'surec baslatmaz');
});

test('guvenlik sertlestirmesi: plan dogrulamasinda serbest olan dinamik riskli adim calisma aninda onaya donerse approved:true alamaz, ayri onaya duser', async () => {
  let phase = 'validate';
  const dyn = {
    note_add: { name: 'note_add', risk: 'internal' },
    ui_click: { name: 'ui_click', risk: () => (phase === 'validate' ? 'internal' : 'write') },
  };
  const calls = [], queued = [];
  const runTool = async (n, a, c) => { calls.push([n, c.approved === true]); return 'ok'; };
  const steps = [{ tool: 'note_add', args: { text: '1' } }, { tool: 'ui_click', args: { ref: 1 } }];
  assert.doesNotThrow(() => P.validate({ steps }, dyn));
  const out = await P.run(
    { title: 'Dinamik', steps },
    { runTool: async (n, a, c) => { const r = await runTool(n, a, c); phase = 'run'; return r; }, approved: true, requestApproval: (n, a) => (queued.push([n, a.reason]), { id: 42 }) },
    { byName: dyn, guard: fakeGuard() }
  );
  assert.deepEqual(calls, [['note_add', false]], 'dinamik riskli adim approved:true ile calistirilmaz');
  assert.equal(queued.length, 1); assert.equal(queued[0][0], 'ui_click');
  assert.match(out, /2\) ui_click: AYRI ONAY BEKLIYOR \(#42\); plan burada durdu/);
  const guard = require('../services/core/guard');
  assert.ok(guard.check('routine_create', 'internal', { tainted: true }).escalate, 'routine_create dis icerik sonrasi onaya yukselir');
  assert.ok(guard.check('settings', 'internal', { tainted: true }).escalate, 'settings dis icerik sonrasi onaya yukselir');
  assert.match(src('services/hud-server.js'), /req\.headers\['sec-fetch-site'\] === 'cross-site'/);
});

test('plan_run: sarmalanmis plan ({spec}, {args}, ic ice) acilir; adim denetimi aynen; bos plan yine reddedilir', () => {
  const steps = [{ tool: 'note_add', args: { text: 'a' }, reason: 'not' }, { tool: 'file_change', args: { action: 'write', path: 'x.txt', content: 'y' } }];
  for (const wrapped of [{ steps }, { spec: { title: 'T', steps } }, { args: { title: 'T', steps } }, { plan: { steps } }, { args: { spec: { steps } } }]) {
    const v = P.validate(wrapped, T); assert.equal(v.steps.length, 2); assert.equal(v.steps[0].why, 'not'); assert.equal(v.steps[1].needsApproval, true);
  }
  assert.equal(P.validate({ title: 'Dis', spec: { steps } }, T).title, 'Dis');
  assert.match(P.describe({ spec: { title: 'T', steps: [{ tool: 'note_add', args: {} }] } }), /^PLAN \(1 adim/);
  assert.throws(() => P.validate({ spec: { title: 'bos' } }, T), e => e.code === 'PLAN_EMPTY');
  assert.throws(() => P.validate({ spec: { steps: [{ tool: 'plan_run', args: {} }] } }, T), e => e.code === 'PLAN_STEP_NOT_ALLOWED');
  assert.throws(() => P.validate({ args: [1, 2] }, T), e => e.code === 'PLAN_EMPTY');
});
