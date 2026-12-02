'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('child_process');
const path = require('path');
const SR = require('../scripts/speed-report');
const Crew = require('../services/crew');

test('speed-report --tools: token tahmini ve cekirdek arac listesi', () => {
  const data = SR.toolTokens();
  assert.ok(data.coreTotal > 0, 'cekirdek token sayisi > 0');
  assert.ok(data.catalogTotal > 0, 'katalog token sayisi > 0');
  assert.ok(data.total > data.coreTotal, 'toplam cekirdekten buyuk olmali');
  assert.strictEqual(data.coreCount, Crew.ORCHESTRATOR_CORE.length);

  const byToolNames = data.byTool.map(t => t.name);
  for (const name of Crew.ORCHESTRATOR_CORE) {
    assert.ok(byToolNames.includes(name), `cekirdek arac listede olmali: ${name}`);
  }

  // Siralama azalan olmali
  for (let i = 1; i < data.byTool.length; i++) {
    assert.ok(data.byTool[i - 1].tok >= data.byTool[i].tok, 'buyukten kucuge sirali olmali');
  }

  const text = SR.reportTools(data);
  assert.match(text, /Arac tanimlari token tahmini:/);
  assert.match(text, /cekirdek 18 arac/);
  for (const name of Crew.ORCHESTRATOR_CORE) {
    assert.ok(text.includes(name), `rapor metninde arac adi bulunmali: ${name}`);
  }
});

test('speed-report CLI --tools bayragiyla sorunsuz calisir', () => {
  const script = path.join(__dirname, '..', 'scripts', 'speed-report.js');
  const out = execFileSync(process.execPath, [script, '--tools'], { encoding: 'utf8' });
  assert.match(out, /Arac tanimlari token tahmini:/);
  assert.match(out, /media_control/);
});
