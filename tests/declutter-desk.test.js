// Masami Topla (Desk & Downloads Organizer) testleri (declutter-desk.test.js)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');
const D = require('../services/operator/digital-declutter');

test('Masamı Topla: Desktop ve Downloads klasörlerini Kod Dosyaları dahil kategorize eder', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'declutter-test-'));
  const desk = path.join(tmp, 'Desktop');
  const down = path.join(tmp, 'Downloads');
  fs.mkdirSync(desk, { recursive: true });
  fs.mkdirSync(down, { recursive: true });

  const old = new Date(Date.now() - 3 * 86400000);
  const mk = (dir, name, d = old) => {
    const p = path.join(dir, name);
    fs.writeFileSync(p, 'sample-content');
    fs.utimesSync(p, d, d);
  };

  // Desktop files
  mk(desk, 'cizim.dwg'); // unknown
  mk(desk, 'script.py');  // Kod Dosyaları
  mk(desk, 'sunum.pptx'); // Belgeler
  mk(desk, 'tasarim.psd'); // unknown

  // Downloads files
  mk(down, 'setup.exe');  // Kurulumlar
  mk(down, 'foto.png');   // Görseller
  mk(down, 'video.mp4');  // Videolar
  mk(down, 'arsiv.zip');  // Arşivler
  mk(down, 'kod.js');     // Kod Dosyaları
  mk(down, 'yeni.pdf', new Date()); // yeni -> atlanmali

  try {
    // 1. Target: desktop
    const rDesk = D.organize({ dir: desk, deny: () => false });
    assert.equal(rDesk.ok, true);
    assert.equal(rDesk.loose, 2); // script.py, sunum.pptx
    assert.equal(rDesk.groups['Kod Dosyaları'], 1);
    assert.equal(rDesk.groups['Belgeler'], 1);
    assert.ok(rDesk.plan.steps.find(s => s.args.from.endsWith('script.py')).args.to.includes('Kod Dosyaları'));

    // 2. Target: downloads
    const rDown = D.organize({ dir: down, deny: () => false });
    assert.equal(rDown.ok, true);
    assert.equal(rDown.loose, 5); // setup.exe, foto.png, video.mp4, arsiv.zip, kod.js
    assert.equal(rDown.groups['Kurulumlar'], 1);
    assert.equal(rDown.groups['Görseller'], 1);
    assert.equal(rDown.groups['Videolar'], 1);
    assert.equal(rDown.groups['Arşivler'], 1);
    assert.equal(rDown.groups['Kod Dosyaları'], 1);

    // 3. Plan yapısı plan_run ile uyumludur
    assert.ok(rDown.plan.steps.every(s => s.tool === 'file_change' && s.args.action === 'move'));
    assert.doesNotThrow(() => require('../services/core/plan-approval').validate(rDown.plan));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Masamı Topla HUD Bileseni: hud-declutter.js api ve render kontrolu', () => {
  const HD = require('../apps/hud/assets/hud-declutter.js');
  assert.equal(typeof HD.fetchPreview, 'function');
  assert.equal(typeof HD.runPlan, 'function');
  assert.equal(typeof HD.undoLast, 'function');
  assert.equal(typeof HD.renderCard, 'function');
  assert.equal(HD.ICONS['Kod Dosyaları'], '💻');
  assert.equal(HD.ICONS['Belgeler'], '📄');
});
