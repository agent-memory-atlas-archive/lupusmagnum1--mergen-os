'use strict';
// J5: Sade izin dili etiketleri — esleme tamligi (K0-K4) ve 12 dil i18n kapsami.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const AP = require('../services/core/action-permissions');
const I18N = require('../apps/hud/assets/hud-i18n');

const EXPECTED = {
  K0: { tr: 'Serbest', en: 'Free' },
  K1: { tr: 'Oturum izni', en: 'Session permission' },
  K2: { tr: 'Kalıcı izin', en: 'Standing permission' },
  K3: { tr: 'Her seferinde sor', en: 'Ask every time' },
  K4: { tr: 'Asla', en: 'Never' },
};

test('J5: PLAIN_LABELS K0-K4 tamdir ve plainLabel dogru doner', () => {
  assert.deepEqual(Object.keys(AP.PLAIN_LABELS), ['K0', 'K1', 'K2', 'K3', 'K4']);
  for (const [k, exp] of Object.entries(EXPECTED)) {
    assert.equal(AP.plainLabel(k, 'tr'), exp.tr);
    assert.equal(AP.plainLabel(k.toLowerCase(), 'en'), exp.en);
  }
  assert.equal(AP.plainLabel('K9', 'tr'), '');
});

test('J5: 12 dil i18n kapsami (companion-i18n.json + hud-i18n.js) tamdir', () => {
  const comp = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'companion-i18n.json'), 'utf8'));
  assert.equal(comp.langs.length, 12);
  for (let i = 0; i <= 4; i++) {
    const key = `perm_k${i}`;
    const arr = comp.s[key];
    assert.ok(Array.isArray(arr), `${key} companion-i18n icinde bulunmali`);
    assert.equal(arr.length, 12, `${key} 12 dil icermeli`);
    assert.ok(arr.every(x => typeof x === 'string' && x.trim().length > 0), `${key} bos ceviri iceremez`);
    assert.equal(arr[0], EXPECTED[`K${i}`].en);
    assert.equal(arr[1], EXPECTED[`K${i}`].tr);
  }

  for (const [k, exp] of Object.entries(EXPECTED)) {
    const row = I18N.ROWS.find(r => r[0] === exp.en);
    assert.ok(row, `hud-i18n ROWS icinde '${exp.en}' bulunmali`);
    assert.equal(row.length, 12, `'${exp.en}' 12 dil icermeli`);
    assert.ok(row.every(x => typeof x === 'string' && x.trim().length > 0), `'${exp.en}' bos ceviri iceremez`);
    if (k !== 'K4') assert.equal(I18N.t(exp.en, 'tr'), exp.tr);
    else assert.ok(I18N.t(exp.en, 'tr').length > 0);
  }
});

test('J5: permissions.html sade izin etiketlerini kullanir', () => {
  const html = fs.readFileSync(path.join(ROOT, 'apps', 'hud', 'permissions.html'), 'utf8');
  assert.ok(html.includes('Kalıcı izin'));
  assert.ok(html.includes('Her seferinde sor'));
  assert.ok(html.includes('Asla'));
});
