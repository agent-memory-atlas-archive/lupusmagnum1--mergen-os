// Mergen OS - Zaman Tüneli & Geri Alma Testleri (timeline-view.test.js)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const HudServer = require('../services/hud-server');
const receipt = require('../services/operator/receipt');

test('Zaman Tüneli: route kaydı ve timeline.html dosya varlığı', () => {
  const htmlPath = path.join(__dirname, '..', 'apps', 'hud', 'timeline.html');
  assert.equal(fs.existsSync(htmlPath), true);
  const src = fs.readFileSync(htmlPath, 'utf8');
  assert.match(src, /Zaman Tüneli/i);
  assert.match(src, /rollbackAction/i);

  const serverSrc = fs.readFileSync(path.join(__dirname, '..', 'services', 'hud-server.js'), 'utf8');
  assert.match(serverSrc, /'timeline'/);
});

test('Zaman Tüneli: /api/timeline rotası veri yapısı ve rollback', async () => {
  // Test için bir geri alınabilir eylem ekle
  receipt.journal('note_add', 'Test Zaman Tüneli Notu', { id: 99999 }, { diff: '+ Not içeriği' });

  const list = receipt.undoable();
  assert.ok(list.length > 0);
  assert.equal(list[0].label, 'Test Zaman Tüneli Notu');

  // Rollback simülasyonu
  const rb = receipt.rewind(list[0].id, {
    actions: {
      note_delete: () => ({ deleted: true })
    }
  });
  assert.equal(rb.undone, true);
  assert.equal(rb.what, 'Test Zaman Tüneli Notu');
});
