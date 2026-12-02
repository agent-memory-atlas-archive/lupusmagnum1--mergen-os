// Mergen OS — Faz 1 Unit Tests (Modules Manager, Sidecar Supervisor, Dynamic Company Profile)
'use strict';
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { EventEmitter } = require('events');

const Modules = require('../services/core/modules');
const { SidecarSupervisor, resolvePython } = require('../services/core/sidecar-supervisor');

test('Modules: exposes 4 official profiles and module catalog', () => {
  for (const p of ['personal', 'b2b_export', 'creator', 'developer', 'all']) {
    assert.ok(Modules.PROFILES[p], `missing profile ${p}`);
  }
  for (const m of ['personal', 'b2b_export', 'creator', 'developer']) {
    assert.ok(Modules.MODULE_META[m], `missing module ${m}`);
    assert.ok(Array.isArray(Modules.MODULE_META[m].routes));
  }
  const cfg = Modules.getConfig();
  assert.equal(typeof cfg.onboarded, 'boolean');
  assert.equal(typeof cfg.modules.personal, 'boolean');
});

test('SidecarSupervisor: resolves python and auto-restarts up to maxRestarts', async () => {
  const py = resolvePython();
  assert.ok(typeof py === 'string' && py.length > 0);

  const tmpScript = path.join(os.tmpdir(), 'mergen-dummy-sidecar-' + Date.now() + '.py');
  fs.writeFileSync(tmpScript, 'print("ok")\n', 'utf8');

  let spawnCount = 0;
  const fakeSpawn = () => {
    spawnCount += 1;
    const ee = new EventEmitter();
    ee.pid = 1000 + spawnCount;
    ee.stdout = new EventEmitter();
    ee.stderr = new EventEmitter();
    ee.kill = () => {};
    setTimeout(() => ee.emit('exit', 1, null), 10);
    return ee;
  };

  try {
    const sup = new SidecarSupervisor({ spawnImpl: fakeSpawn });
    const res = sup.start('test_sc', { script: tmpScript, maxRestarts: 2, cooldownMs: 15 });
    assert.equal(res.started, true);
    await new Promise(r => setTimeout(r, 150));
    const st = sup.status();
    assert.equal(spawnCount, 3); // 1 initial + 2 restarts
    assert.equal(st.sidecars.test_sc.status, 'crashed');
    assert.equal(st.sidecars.test_sc.restarts, 2);
    assert.equal(st.ok, false);
    sup.stop('test_sc');
  } finally {
    try { fs.unlinkSync(tmpScript); } catch (_) {}
  }
});
