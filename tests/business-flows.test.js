// Business modulu P10 workflow sablonlari dogrulama testleri
'use strict';
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Flows = require('../services/operator/flows');

const TEMPLATES = [
  'business-new-lead.json',
  'business-weekly-followup.json',
  'business-quote.json',
];

test('P10: tum business workflow sablonlari flows.validate den gecer ve onay duragi icerir', () => {
  for (const file of TEMPLATES) {
    const full = path.join(__dirname, '..', 'marketplace', 'flows', file);
    assert.ok(fs.existsSync(full), 'sablon dosyasi eksik: ' + file);
    const def = JSON.parse(fs.readFileSync(full, 'utf8'));
    const validated = Flows.validate(def);
    assert.equal(validated.name, def.name);
    assert.ok(validated.hash && validated.hash.length === 64);

    // Her sablonda en az bir onay duragi (approve) olmali
    const gateIdx = validated.steps.findIndex(s => s.approve !== undefined);
    assert.ok(gateIdx >= 0, `${file} onay duragi (approve) icermeli`);
    // Hicbir adimda external/gonderme araci olmamali
    for (const s of validated.steps) {
      assert.ok(!s.send, `${file} otomatik gonderme adimi iceremez`);
    }
  }
});
