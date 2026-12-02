'use strict';
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { execFile } = require('node:child_process');
const uiAct = require('../services/operator/ui-act');
const calcQuick = require('../services/operator/calc-quick');

const PYTHON = path.join(__dirname, '..', '..', 'skills', 'wake', '.venv', 'Scripts', 'python.exe');
const UI_ACT_PY = path.join(__dirname, '..', 'sidecars', 'ui_act.py');

// -------------------------------------------------------------
// 1. ui-act.js: riskOf Adversarial Boundary Tests for targets
// -------------------------------------------------------------
test('challenger: riskOf handles targets array, empty array, and dangerous keys', () => {
  // Safe keys in calculator -> internal
  const safeRisk = uiAct.riskOf('ui_click', { targets: ['Bir', 'İki', 'Artı', 'Eşittir'], window: 'Hesap Makinesi' });
  assert.strictEqual(safeRisk, 'internal', 'Safe keys in everyday app should be internal');

  // When window is a process name not in EVERYDAY_WORDS (e.g. calc.exe):
  // Safe keys in calc.exe
  const safeProc = uiAct.riskOf('ui_click', { targets: ['Bir', 'İki'], window: 'calc.exe' });
  assert.strictEqual(safeProc, 'write', 'Without open snapshot or everyday title, default is write');

  // DANGEROUS KEY WITH calc.exe -> correctly classified as write
  const dangerProc = uiAct.riskOf('ui_click', { targets: ['Bir', 'Sil', 'İki'], window: 'calc.exe' });
  assert.strictEqual(dangerProc, 'write', 'Targets containing "Sil" in calc.exe requires approval (write)');

  // REMEDIATION M2-1:
  // When window matches EVERYDAY_WORDS ('Hesap Makinesi') and targets contains dangerous actions ('Sil'),
  // riskOf must return 'write' to require approval (approval gate bypass prevented).
  const dangerCheck = uiAct.riskOf('ui_click', { targets: ['Bir', 'Sil', 'İki'], window: 'Hesap Makinesi' });
  assert.strictEqual(dangerCheck, 'write', 'Dangerous target "Sil" in everyday window must return write');

  // Empty targets array -> does not crash, falls through cleanly
  const emptyRisk = uiAct.riskOf('ui_click', { targets: [], window: 'Hesap Makinesi' });
  assert.ok(typeof emptyRisk === 'string');

  // targets is not array (string, number, object) -> does not crash
  assert.ok(typeof uiAct.riskOf('ui_click', { targets: 'Bir', window: 'Hesap Makinesi' }) === 'string');
  assert.ok(typeof uiAct.riskOf('ui_click', { targets: 12345, window: 'Hesap Makinesi' }) === 'string');
  assert.ok(typeof uiAct.riskOf('ui_click', { targets: null, window: 'Hesap Makinesi' }) === 'string');
});

// -------------------------------------------------------------
// 2. ui-act.js: describe() Formatting Tests for targets
// -------------------------------------------------------------
test('challenger: describe() formats targets array cleanly', () => {
  const desc = uiAct.describe('ui_click', { targets: ['Bir', 'İki', 'Üç'], window: 'Hesap Makinesi' });
  assert.ok(desc.includes('[Bir, İki, Üç] tus dizisine tikla'), `Unexpected describe output: ${desc}`);

  // Truncation check for huge targets array (>10 items)
  const hugeTargets = Array.from({ length: 20 }, (_, i) => `Key${i}`);
  const hugeDesc = uiAct.describe('ui_click', { targets: hugeTargets, window: 'Hesap Makinesi' });
  assert.ok(hugeDesc.includes('Key0, Key1'), 'Should contain initial keys');
  assert.ok(!hugeDesc.includes('Key15'), 'Keys beyond 10 should be sliced out');
});

// -------------------------------------------------------------
// 3. ui-act.js: act() Error Handling & Approval with Mock deps
// -------------------------------------------------------------
test('challenger: act() enforces approval when targets contain dangerous buttons', async () => {
  const fakeDeps = {
    now: 1000000,
    script: UI_ACT_PY,
    py: PYTHON,
    exec: (cmd, args, opts, cb) => cb(null, '{"ok":true,"clicked":2,"errors":[]}')
  };

  // Mock screen snapshot
  const screen = require('../services/operator/screen');
  const origSnapshot = screen.snapshot;
  const origRead = screen.read;
  screen.snapshot = () => ({ hwnd: 1234, title: 'Hesap Makinesi', process: 'calc.exe', nodes: [] });
  screen.read = async () => ({ ok: true });

  try {
    // Dangerous target without approval -> must throw UI_APPROVAL_REQUIRED
    await assert.rejects(
      async () => {
        await uiAct.act('ui_click', { targets: ['Bir', 'Sil'], window: 'Hesap Makinesi' }, {}, fakeDeps);
      },
      err => {
        assert.strictEqual(err.code, 'UI_APPROVAL_REQUIRED');
        assert.ok(err.message.includes('Sil'));
        return true;
      }
    );

    // Partial click failure (clicked < targets.length) -> must throw UI_CLICK_FAILED
    const partialDeps = {
      now: 1000000,
      script: UI_ACT_PY,
      py: PYTHON,
      exec: (cmd, args, opts, cb) => cb(null, JSON.stringify({ ok: false, clicked: 1, errors: ['NOT_FOUND: İki'] }))
    };

    await assert.rejects(
      async () => {
        await uiAct.act('ui_click', { targets: ['Bir', 'İki'], window: 'Hesap Makinesi' }, {}, partialDeps);
      },
      err => {
        assert.strictEqual(err.code, 'UI_CLICK_FAILED');
        assert.ok(err.message.includes('NOT_FOUND: İki'));
        return true;
      }
    );

    // Successful batch click execution
    const goodDeps = {
      now: 1000000,
      script: UI_ACT_PY,
      py: PYTHON,
      exec: (cmd, args, opts, cb) => cb(null, JSON.stringify({ ok: true, clicked: 3, errors: [] }))
    };

    const res = await uiAct.act('ui_click', { targets: ['Bir', 'İki', 'Üç'], window: 'Hesap Makinesi' }, {}, goodDeps);
    assert.strictEqual(res.done, 'clicked');
    assert.strictEqual(res.clicked, 3);
    assert.deepStrictEqual(res.targets, ['Bir', 'İki', 'Üç']);
  } finally {
    screen.snapshot = origSnapshot;
    screen.read = origRead;
  }
});

// -------------------------------------------------------------
// 4. calc-quick.js: Resiliency to ui_click and Screen Failures
// -------------------------------------------------------------
test('challenger: calc-quick handles tool crash, parse failure and math errors', async () => {
  const it = calcQuick.intent('hesap makinesinde 50 artı 25');

  // Case 4.1: ui_click returns error string / JSON failure
  const failingAgent = {
    runTool: async (n, a) => {
      if (n === 'ui_click') return 'HATA: UI_CLICK_FAILED: Tus dizisi basilamadi';
      return 'ok';
    }
  };
  const rFail = await calcQuick.quick(it, failingAgent, { wait: async () => {} });
  assert.strictEqual(rFail.ok, false);
  assert.ok(rFail.reply.includes('Hesap Makinesi açıldı ama tuşlara basamadım'));

  // Case 4.2: screen_read returns malformed / unreadable text
  const unreadableAgent = {
    runTool: async (n, a) => {
      if (n === 'ui_click') return '{"done":"clicked","clicked":6}';
      if (n === 'screen_read') return '{"text":"[1] Text \'Bilinmeyen arayüz\'"}';
      return 'ok';
    }
  };
  const rUnread = await calcQuick.quick(it, unreadableAgent, { wait: async () => {} });
  assert.strictEqual(rUnread.ok, false);
  assert.ok(rUnread.reply.includes('ekrandaki sonucu okuyamadım'));

  // Case 4.3: Result on screen contradicts expected local calculation
  const mismatchAgent = {
    runTool: async (n, a) => {
      if (n === 'ui_click') return '{"done":"clicked","clicked":6}';
      if (n === 'screen_read') return '{"text":"[11] Text \'Ekran değeri 999\'"}';
      return 'ok';
    }
  };
  const rMismatch = await calcQuick.quick(it, mismatchAgent, { wait: async () => {} });
  assert.strictEqual(rMismatch.ok, false);
  assert.ok(rMismatch.reply.includes('benim hesabım 75'));
  assert.ok(rMismatch.reply.includes('999'));
});

// -------------------------------------------------------------
// 5. sidecars/ui_act.py: Direct Process CLI Edge Cases
// -------------------------------------------------------------
test('challenger: sidecars/ui_act.py CLI handles non-existent hwnd and malformed args without process crash', async () => {
  const runPy = payload =>
    new Promise(resolve => {
      execFile(PYTHON, [UI_ACT_PY, payload], { windowsHide: true, timeout: 5000 }, (err, stdout, stderr) => {
        let parsed = null;
        try {
          parsed = JSON.parse(stdout);
        } catch (e) {}
        resolve({ err, stdout, stderr, parsed });
      });
    });

  // Non-existent HWND
  const r1 = await runPy(JSON.stringify({ action: 'click_sequence', hwnd: 99999999, targets: ['Bir', 'İki'] }));
  assert.strictEqual(r1.err, null, 'Process must exit with code 0');
  assert.deepStrictEqual(r1.parsed, { ok: false, error: 'WINDOW_NOT_FOUND' });

  // Invalid HWND types
  for (const badHwnd of [0, -1, 'invalid_hwnd', null]) {
    const r = await runPy(JSON.stringify({ action: 'click_sequence', hwnd: badHwnd, targets: ['Bir'] }));
    assert.strictEqual(r.err, null);
    assert.strictEqual(r.parsed.ok, false);
    assert.strictEqual(r.parsed.error, 'WINDOW_NOT_FOUND');
  }

  // Malformed JSON CLI argument
  const rJson = await runPy('{not-valid-json');
  assert.strictEqual(rJson.err, null, 'Must exit with code 0 on JSON decode error');
  assert.strictEqual(rJson.parsed.ok, false);
  assert.ok(rJson.parsed.error.includes('JSONDecodeError'));
});
