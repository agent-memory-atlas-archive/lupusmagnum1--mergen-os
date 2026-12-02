// "Beni Izle ve Ogren" Hayalet Makro testleri (macro-recorder.test.js)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const MR = require('../services/operator/macro-recorder');
const flows = require('../services/operator/flows');

test('Hayalet Makro: oturum baslatma, eylem kaydi ve hassas girdi filtresi', () => {
  // 1. Baslat
  const s = MR.start({ name: 'AutoCAD Cizim Makrosu', app: 'AutoCAD' });
  assert.equal(s.ok, true);
  assert.equal(s.recording, true);
  assert.equal(MR.status().isRecording, true);

  // 2. Hassas veri filtresi (parola, sifre, secret, bank icerenler yok sayilir)
  const rBad = MR.recordEvent({ app: 'Chrome', title: 'Login password prompt', keys: 'Secret123!' });
  assert.equal(rBad.recorded, false);
  assert.equal(rBad.skipped, 'SENSITIVE_INPUT_IGNORED');

  // 3. Normal aksiyonlar
  assert.equal(MR.recordEvent({ type: 'window', app: 'acad.exe', title: 'AutoCAD 2026 - Plan.dwg' }).recorded, true);
  assert.equal(MR.recordEvent({ type: 'command', command: 'LINE', app: 'AutoCAD' }).recorded, true);
  assert.equal(MR.recordEvent({ type: 'command', command: 'TRIM', app: 'AutoCAD' }).recorded, true);
  assert.equal(MR.recordEvent({ type: 'shortcut', key: 'Ctrl+S', app: 'VS Code' }).recorded, true);
  assert.equal(MR.recordEvent({ type: 'uia_click', name: 'Katman Ekle', role: 'Button', app: 'Photoshop' }).recorded, true);

  assert.equal(MR.status().session.eventsCount, 5);

  // 4. Durdur ve derle
  const res = MR.stop({ flowName: 'autocad-cizim-akisi', title: 'AutoCAD Çizim Akışı' });
  assert.equal(res.ok, true);
  assert.equal(MR.status().isRecording, false);
  assert.ok(res.flow);
  assert.equal(res.flow.name, 'autocad-cizim-akisi');
  assert.ok(res.flow.steps.length >= 3);

  // 5. flows.js ile uyumluluk dogrulamasi
  assert.doesNotThrow(() => flows.validate(res.flow));
});

test('Hayalet Makro: Photoshop ve AutoCAD kisayollarini adimlara donusturur', () => {
  const events = [
    { type: 'window', app: 'photoshop.exe', title: 'Adobe Photoshop' },
    { type: 'shortcut', key: 'Ctrl+J', app: 'Photoshop' },
    { type: 'shortcut', key: 'Ctrl+T', app: 'Photoshop' },
    { type: 'uia_click', name: 'Kaydet', role: 'Button', app: 'Photoshop' }
  ];

  const flow = MR.distill(events, { name: 'ps-layer-flow', title: 'PS Katman Akışı' });
  assert.equal(flow.name, 'ps-layer-flow');
  assert.ok(flow.steps.some(s => s.tool === 'app_open' && s.args.app === 'Photoshop'));
  assert.ok(flow.steps.some(s => s.tool === 'ui_click' && s.args.name === 'Ctrl+J'));
  assert.ok(flow.steps.some(s => s.tool === 'ui_click' && s.args.name === 'Kaydet'));
  assert.doesNotThrow(() => flows.validate(flow));
});

test('Hayalet Makro: macro_record araci action=start/status/stop yonetir', () => {
  const t = MR.TOOL;
  assert.equal(t.name, 'macro_record');
  assert.equal(t.risk, 'internal');

  // Status
  const st1 = t.run({ action: 'status' });
  assert.equal(typeof st1.isRecording, 'boolean');

  // Start
  const rStart = t.run({ action: 'start', name: 'Test Makro', app: 'VS Code' });
  assert.equal(rStart.ok, true);
  assert.equal(rStart.recording, true);

  // Record an event
  MR.recordEvent({ type: 'window', app: 'Code', title: 'app.js - VS Code' });

  // Stop
  const rStop = t.run({ action: 'stop', flowName: 'test-code-flow' });
  assert.equal(rStop.ok, true);
  assert.ok(rStop.flow);
  assert.equal(rStop.flow.name, 'test-code-flow');
});
