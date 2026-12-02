// Faz 4 / 3: worker_threads sandbox degerlendiricisi ve taslak Release Gate kontrolleri. Gecici calisma alani; ag yok.
const { tmp } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const D = require('../services/skills/factory/draft-v2');
const E = require('../services/skills/factory/evaluator');
const L = require('../services/skills/factory/lifecycle');
const RG = require('../services/skills/release-gate');
const { db } = require('../services/core/db');

let n = 0;
const fresh = (intent = 'Create a draft skill for analyzing weekly CSV performance reports.') => D.createDraft({ intent, name: 'draft-eval-' + (++n) }, { root: path.join(tmp, 'drafts') });
const setHandler = (d, src) => fs.writeFileSync(path.join(d.dir, 'handler.js'), "'use strict';\n" + src + '\n');
const ev = d => JSON.parse(fs.readFileSync(path.join(d.dir, 'evidence', 'evaluation-result.json'), 'utf8'));
const run = (d, body, timeoutMs = 3000) => { setHandler(d, body); return E.runWorker(d.dir, [{ id: 'e', fixture: 'f', input: { a: 1 }, expect: { type: 'object' } }], timeoutMs); };

test('basarili yol: worker_threads, sentetik fixture, kanit dosyasi; gate yalniz kanit uretir (aktif/yayin/kayit yok)', async () => {
  const d = fresh(); const skillsBefore = db.prepare('SELECT COUNT(*) n FROM skills').get().n;
  const r = await E.evaluateDraft(d.dir);
  assert.equal(r.pass, true, JSON.stringify(r.violations)); assert.equal(r.assertions.executed_in, 'worker_threads'); assert.equal(r.assertions.no_tool_calls, true); assert.equal(r.assertions.no_write_outside_sandbox, true);
  assert.equal(r.timeout_limit_ms, 10000); assert.ok(r.fixtures.every(f => /^[0-9a-f]{64}$/.test(f.sha256))); assert.ok(fs.existsSync(path.join(d.dir, 'evidence', 'evaluation-result.json')));
  assert.equal(L.read(d.dir).state, 'evaluated');
  const g = RG.draftGate(d.dir);
  assert.equal(g.pass, true, g.failures.join(',')); assert.deepEqual(g.grants, { active: false, released: false, production: false, registry: false, workflow: false, permissions: [] });
  const st = L.read(d.dir); assert.equal(st.state, 'awaiting_approval'); assert.deepEqual(st.history.slice(-3).map(h => h.to), ['evaluated', 'gate_passed', 'awaiting_approval']);
  assert.equal(st.flags.production_runnable, false); assert.equal(st.flags.registered, false);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM skills').get().n, skillsBefore, 'skills tablosu degismedi');
  assert.throws(() => L.transition(d.dir, 'released_passive', { human: true }), /Uretim terfisi/);
  await assert.rejects(E.evaluateDraft(d.dir), /yalniz 'drafted'/); assert.throws(() => RG.draftGate(d.dir), /yalniz 'evaluated'/);
});

test('statik tarama: yasak modul/ag/surec/eval/Function/dinamik import/Python/kabuk/kayit mutasyonu/yazma/gizli deger -> calistirilmaz, drafted', async () => {
  const cases = {
    'forbidden-module': "const cp = require('child_process'); module.exports = { run() { return {}; } };",
    'network': "module.exports = { run() { fetch('http://127.0.0.1:1/'); return {}; } };",
    'dynamic-code': "module.exports = { run() { return eval('1'); } };",
    'process-control': "module.exports = { run() { process.exit(1); } };",
    'dynamic-import': "module.exports = { async run() { await import('fs'); return {}; } };",
    'shell-or-package': "module.exports = { run() { return { cmd: 'python3 x' }; } };",
    'registry-route-workflow-mutation': "module.exports = { run(i, ctx) { ctx.router.add('GET', '/x'); return {}; } };",
    'fs-write': "const fs = require('fs'); module.exports = { run() { fs.writeFileSync('x', '1'); return {}; } };",
    'dynamic-require': "const m = 'f' + 's'; module.exports = { run() { return require(m); } };",
    'module-escape': "module.exports = { run() { return module.constructor; } };",
  };
  for (const [rule, src] of Object.entries(cases)) {
    const d = fresh(); setHandler(d, src); const r = await E.evaluateDraft(d.dir);
    assert.equal(r.pass, false, rule); assert.ok(r.static_scan.issues.some(i => i.rule === rule), rule + ' -> ' + JSON.stringify(r.static_scan.issues)); assert.equal(r.assertions.executed_in, 'not-executed', rule);
    assert.equal(L.read(d.dir).state, 'drafted', rule);
  }
  const d = fresh(); fs.writeFileSync(path.join(d.dir, 'fixtures', 'note.md'), 'token: ghp_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8'); const r = await E.evaluateDraft(d.dir);
  assert.equal(r.pass, false); assert.ok(r.static_scan.issues.some(i => i.rule.startsWith('secret:'))); assert.ok(!JSON.stringify(r).includes('A1b2C3d4E5f6'), 'kanitta gizli deger yok');
  const p = fresh(); fs.writeFileSync(path.join(p.dir, 'helper.py'), 'print(1)'); const rp = await E.evaluateDraft(p.dir); assert.equal(rp.pass, false); assert.ok(rp.static_scan.issues.some(i => i.rule === 'forbidden-file-type'));
});

test('calisma zamani yalitimi (statik taramadan bagimsiz): modul, ag, eval/Function, surec, fs disi okuma, arac cagrisi, env reddedilir', async () => {
  const d = fresh();
  const expectDenied = async (body, rx) => { const r = await run(d, body); const all = JSON.stringify(r); assert.match(all, rx, body); return r; };
  await expectDenied("const cp = require('child_process'); module.exports = { run() { return {}; } };", /module: child_process/);
  await expectDenied("const h = require('https'); module.exports = { run() { return {}; } };", /module: https/);
  await expectDenied("const x = require('./other'); module.exports = { run() { return {}; } };", /module: \.\/other/);
  await expectDenied("module.exports = { run() { return fetch('http://127.0.0.1:1/'); } };", /network: fetch/);
  await expectDenied("module.exports = { run() { return eval('1+1'); } };", /dynamic code: eval/);
  await expectDenied("module.exports = { run() { return (function(){}).constructor('return 1')(); } };", /dynamic code: Function/);
  await expectDenied("module.exports = { run() { process.exit(3); } };", /process: exit/);
  await expectDenied("module.exports = { run() { return process.binding('fs'); } };", /process: binding/);
  await expectDenied("const fs = require('fs'); module.exports = { run() { return { s: fs.readFileSync(__filename, 'utf8') }; } };", /fs read outside fixtures\/evals/);
  await expectDenied("const fs = require('fs'); module.exports = { run() { return { s: fs.readFileSync('fixtures/../../../x', 'utf8') }; } };", /fs read outside fixtures\/evals/);
  const t = await expectDenied("module.exports = { run(i, ctx) { ctx.tool('youtube_publish', {}); return {}; } };", /tool call: youtube_publish/); assert.deepEqual(t.toolCalls, ['youtube_publish']);
  const w = await run(d, "const fs = require('fs'); module.exports = { run() { return { w: typeof fs.writeFileSync, env: Object.keys(process.env).length, ok: fs.existsSync('fixtures/fixture-1.json') }; } };");
  assert.equal(w.results[0].pass, true);
  const w2 = await run(d, "const fs = require('fs'); module.exports = { run() { if (typeof fs.writeFileSync !== 'undefined' || Object.keys(process.env).length) throw new Error('leak'); return { ok: fs.existsSync('fixtures/fixture-1.json') }; } };");
  assert.equal(w2.results[0].pass, true, JSON.stringify(w2)); assert.deepEqual(w2.violations, []);
});

test('zaman asimi fail-closed: worker sonlandirilir, drafted; ust sinir 10 sn', async () => {
  const d = fresh(); setHandler(d, 'module.exports = { run() { while (true) {} } };');
  const t0 = Date.now(); const r = await E.evaluateDraft(d.dir, { timeoutMs: 800 });
  assert.equal(r.pass, false); assert.equal(r.timeout, true); assert.ok(Date.now() - t0 < 5000); assert.equal(L.read(d.dir).state, 'drafted');
  assert.equal(ev(d).timeout, true);
  const d2 = fresh(); const r2 = await E.evaluateDraft(d2.dir, { timeoutMs: 999999 }); assert.equal(r2.timeout_limit_ms, 10000);
});

test('basarisiz eval -> drafted; duzeltme sonrasi tekrar degerlendirme mumkun', async () => {
  const d = fresh(); setHandler(d, "module.exports = { run() { return { status: 'WRONG' }; } };");
  const r = await E.evaluateDraft(d.dir); assert.equal(r.pass, false); assert.equal(r.evals[0].pass, false); assert.equal(L.read(d.dir).state, 'drafted');
  fs.writeFileSync(path.join(d.dir, 'handler.js'), D.HANDLER); const r2 = await E.evaluateDraft(d.dir); assert.equal(r2.pass, true); assert.equal(L.read(d.dir).state, 'evaluated');
});

test('taslak gate: provenance/lisans/fixture/eval/deps zorunlu; bayat eval reddedilir; uretim gate davranisi ayni', async () => {
  const mk = async (mut) => { const d = fresh(); await E.evaluateDraft(d.dir); mut(d); return [d, RG.draftGate(d.dir)]; };
  let [d, g] = await mk(d => fs.unlinkSync(path.join(d.dir, 'provenance.json'))); assert.equal(g.pass, false); assert.ok(g.failures.includes('provenance')); assert.equal(L.read(d.dir).state, 'drafted');
  [d, g] = await mk(d => { const f = path.join(d.dir, 'provenance.json'); const p = JSON.parse(fs.readFileSync(f)); p.source.external_source = true; fs.writeFileSync(f, JSON.stringify(p)); }); assert.ok(g.failures.includes('license-source'));
  [d, g] = await mk(d => { const f = path.join(d.dir, 'deps.json'); const p = JSON.parse(fs.readFileSync(f)); p.packages = ['left-pad']; fs.writeFileSync(f, JSON.stringify(p)); }); assert.ok(g.failures.includes('deps-empty'));
  [d, g] = await mk(d => fs.unlinkSync(path.join(d.dir, 'evals', 'eval-1.json'))); assert.ok(g.failures.includes('fixtures-evals'));
  [d, g] = await mk(d => fs.appendFileSync(path.join(d.dir, 'handler.js'), '\n// changed after evaluation\n')); assert.ok(g.failures.includes('sandbox-evaluation'), 'bayat degerlendirme');
  [d, g] = await mk(d => { const f = path.join(d.dir, 'skill.json'); const m = JSON.parse(fs.readFileSync(f)); m.allowedTools = ['send_email']; fs.writeFileSync(f, JSON.stringify(m)); }); assert.ok(g.failures.includes('permissions-read-internal'));
  for (const x of [g]) assert.deepEqual(x.grants.permissions, []);
  assert.equal(typeof RG.evaluate, 'function'); assert.equal(typeof RG.release, 'function'); assert.equal(typeof RG.staticCheck, 'function');
});
