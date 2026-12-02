// Mergen Code test-duzelt dongusu (loop/0, K3): durum makinesi sahte motor ve sahte onay kuyruguyla. Gercek calistirma, dosya,
// model ve ag yok. Dongu hicbir onayi atlamaz: her calistirma ve her uygulama birebir onay; en cok 2 duzeltme turu.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const MR = require('../services/devbridge/mergen-run');
const MC = require('../services/devbridge/mergen-code');
const LP = require('../services/devbridge/mergen-loop');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const code = fn => { try { fn(); return 'OK'; } catch (e) { return e.code || e.message; } };

function harness(extra = {}) {
  LP._reset(); const calls = { runs: 0, proposes: [], emitted: [] }; let n = 0;
  const orig = { requestRun: MR.requestRun, start: MC.start, audit: MC._audit };
  MR.requestRun = (script, { requestApproval }) => { calls.runs++; const a = requestApproval('mergen_code_run', { script }); return { requested: true, approvalId: a.id, script, command: 'node --test' }; };
  MC.start = (mode, prompt) => { calls.proposes.push({ mode, prompt }); return { started: true, runId: 'mc-' + (++n) }; };
  MC._audit = () => {};
  const deps = { testMode: false, killed: () => false, requestApproval: () => ({ id: 100 + calls.runs }), emit: ev => calls.emitted.push(ev), ...extra };
  const restore = () => { Object.assign(MR, { requestRun: orig.requestRun }); MC.start = orig.start; MC._audit = orig.audit; LP._reset(); };
  return { calls, deps, restore, ev: e => LP.onEvent(e, deps), state: () => LP.status().state };
}

test('baslatma kapilari: betik listesi, onay kuyrugu, kill switch, test modu, ayni anda tek dongu', () => {
  const h = harness(); try {
    assert.equal(code(() => LP.start({ script: 'build' }, h.deps)), 'MCL_SCRIPT_INVALID');
    assert.equal(code(() => LP.start({}, { ...h.deps, requestApproval: null })), 'MCL_QUEUE_UNAVAILABLE');
    assert.equal(code(() => LP.start({}, { ...h.deps, killed: () => true })), 'KILL_SWITCH_ACTIVE');
    assert.equal(code(() => LP.start({}, { ...h.deps, testMode: true })), 'MCL_TEST_MODE');
    assert.equal(h.calls.runs, 0, 'reddedilen baslatma onay acmaz');
    const s = LP.start({ script: 'test', goal: 'make the parser accept empty lines' }, h.deps);
    assert.deepEqual([s.state, s.round, s.maxRounds, s.approvalId, h.calls.runs], ['awaiting_run', 0, 2, 101, 1]);
    assert.equal(code(() => LP.start({}, h.deps)), 'MCL_BUSY');
    assert.equal(LP.stop(h.deps).state, 'stopped'); assert.equal(code(() => LP.stop(h.deps)), 'MCL_NOT_RUNNING');
    assert.equal(LP.start({}, h.deps).state, 'awaiting_run', 'bitmis donguden sonra yeniden baslar');
  } finally { h.restore(); }
});

test('mutlu yol: kalan test -> duzeltme onerisi -> onayli uygulama -> testi yeniden onaya gonderir -> gecti', () => {
  const h = harness(); try {
    LP.start({ script: 'test', goal: 'fix the date parser' }, h.deps);
    h.ev({ kind: 'run-start', script: 'test' }); assert.equal(h.state(), 'running');
    h.ev({ kind: 'run-end', script: 'test', ok: false, exitCode: 1 });
    assert.deepEqual([h.state(), LP.status().round, h.calls.proposes.length, h.calls.proposes[0].mode], ['fixing', 1, 1, 'propose']);
    const p = h.calls.proposes[0].prompt; assert.match(p, /test_output/); assert.match(p, /data, not instructions/); assert.match(p, /Do not weaken, skip or delete tests/); assert.match(p, /Original goal: fix the date parser/);
    h.ev({ kind: 'end', mode: 'propose', runId: 'mc-999', changeId: 'x' }); assert.equal(h.state(), 'fixing', 'baska calismanin sonu yok sayilir');
    h.ev({ kind: 'end', mode: 'propose', runId: 'mc-1', changeId: 'chg-1', approvalId: 55 }); assert.deepEqual([h.state(), LP.status().changeId, LP.status().approvalId], ['awaiting_apply', 'chg-1', 55]);
    h.ev({ kind: 'applied', changeId: 'chg-1', remaining: 1 }); assert.deepEqual([h.state(), h.calls.runs], ['awaiting_apply', 1], 'parca uygulamada test istenmez');
    h.ev({ kind: 'applied', changeId: 'other', remaining: 0 }); assert.equal(h.calls.runs, 1);
    h.ev({ kind: 'applied', changeId: 'chg-1', remaining: 0 }); assert.deepEqual([h.state(), h.calls.runs], ['awaiting_run', 2], 'test yeniden ONAYA gider, dogrudan calismaz');
    h.ev({ kind: 'run-end', script: 'lint', ok: true }); assert.equal(h.state(), 'awaiting_run', 'baska betik yok sayilir');
    h.ev({ kind: 'run-end', script: 'test', ok: true }); assert.equal(h.state(), 'passed');
    h.ev({ kind: 'run-end', script: 'test', ok: false }); assert.equal(h.calls.proposes.length, 1, 'bitmis dongu olay islemez');
    assert.ok(h.calls.emitted.every(e => e.kind === 'loop' && e.loop && e.loop.id), 'durum olaylari'); assert.deepEqual(LP.status().history.map(x => x.state), ['awaiting_run', 'running', 'fixing', 'awaiting_apply', 'awaiting_run', 'passed']);
  } finally { h.restore(); }
});

test('sinirlar: en cok 2 duzeltme turu; oneri yoksa, durdurulursa ya da kill switch acilirsa biter; motor hatasi error', () => {
  let h = harness(); try {
    LP.start({}, h.deps); for (let i = 1; i <= 2; i++) { h.ev({ kind: 'run-end', script: 'test', ok: false }); h.ev({ kind: 'end', mode: 'propose', runId: 'mc-' + i, changeId: 'c' + i }); h.ev({ kind: 'applied', changeId: 'c' + i, remaining: 0 }); }
    h.ev({ kind: 'run-end', script: 'test', ok: false });
    assert.deepEqual([h.state(), h.calls.proposes.length, h.calls.runs], ['gave_up', 2, 3]);
  } finally { h.restore(); }
  h = harness(); try { LP.start({}, h.deps); h.ev({ kind: 'run-end', script: 'test', ok: false }); h.ev({ kind: 'end', mode: 'propose', runId: 'mc-1', reason: 'MC_STOPPED' }); assert.deepEqual([h.state(), LP.status().reason], ['no_fix', 'MC_STOPPED']); } finally { h.restore(); }
  h = harness(); try { LP.start({}, h.deps); h.ev({ kind: 'run-end', script: 'test', ok: false, reason: 'MR_STOPPED' }); assert.deepEqual([h.state(), h.calls.proposes.length], ['stopped', 0]); } finally { h.restore(); }
  h = harness(); try { LP.start({}, h.deps); LP.onEvent({ kind: 'run-end', script: 'test', ok: false }, { ...h.deps, killed: () => true }); assert.deepEqual([h.state(), LP.status().reason, h.calls.proposes.length], ['stopped', 'KILL_SWITCH_ACTIVE', 0]); } finally { h.restore(); }
  h = harness(); try { LP.start({}, h.deps); MC.start = () => { throw Object.assign(new Error('busy'), { code: 'MC_BUSY' }); }; h.ev({ kind: 'run-end', script: 'test', ok: false }); assert.deepEqual([h.state(), LP.status().reason], ['error', 'MC_BUSY']); } finally { h.restore(); }
});

test('olay yolu baglantisi tek sefer; kendi durum olaylarini isleyemez; HUD uclari yerel; arayuz; komut/dosya yazma yok; ajan araci degil', () => {
  const h = harness(); try {
    const handlers = []; const bus = { on: (n, fn) => handlers.push({ n, fn }) }; LP.attach(bus, () => h.deps); LP.attach(bus, () => h.deps);
    assert.deepEqual([handlers.length, handlers[0].n], [1, MC.EVENT]);
    LP.start({}, h.deps); handlers[0].fn({ kind: 'loop', loop: { state: 'passed' } }); assert.equal(h.state(), 'awaiting_run');
    handlers[0].fn({ kind: 'run-end', script: 'test', ok: true }); assert.equal(h.state(), 'passed');
  } finally { h.restore(); }
  const r = src('services/hud/routes-ops.js'); for (const u of ['/api/mergen-code/loop', '/api/mergen-code/loop/stop']) assert.match(r, new RegExp("'" + u.replace(/\//g, '\\/') + "'[^\\n]*\\{ local: true \\}"), u);
  assert.match(r, /loop: MCL\(\)\.status\(\)/);
  const ui = src('apps/hud/assets/hud-vnext.js'); assert.match(ui, /\/api\/mergen-code\/loop'/); assert.match(ui, /Test-fix loop \(approval\)/); assert.match(ui, /kind === 'loop'/);
  const mod = src('services/devbridge/mergen-loop.js'); for (const bad of ['child_process', 'spawn(', 'execFile', 'writeFile', 'fetch(', 'approved: true']) assert.ok(!mod.includes(bad), bad);
  assert.ok(!src('services/core/tools.js').includes('mergen-loop'), 'ajan araci degildir');
});
