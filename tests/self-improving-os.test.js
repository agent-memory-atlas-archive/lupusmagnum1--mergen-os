// Mergen OS - Kendini Gelistiren OS Bilesenleri Test Paketi (self-improving-os.test.js)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const customCards = require('../services/operator/custom-cards');
const selfHeal = require('../services/operator/self-heal');
const ambientMode = require('../services/operator/ambient-mode');
const snapshots = require('../services/operator/snapshots');
const { byName } = require('../services/core/tools');

test('Dinamik Kart Fabrikasi: kart olusturma, listeleme, getirme ve silme', () => {
  const testId = 'test_crypto_wallet';
  // Varsa once temizle
  customCards.remove(testId);

  const card = customCards.create({
    id: testId,
    title: 'Kripto Cuzdanim',
    icon: '💰',
    html: '<div class="wallet"><b>BTC:</b> 1.42</div>',
    col: 1,
    refreshSec: 10
  });

  assert.equal(card.id, testId);
  assert.equal(card.title, 'Kripto Cuzdanim');
  assert.equal(card.col, 1);
  assert.equal(card.refreshSec, 10);

  const fetched = customCards.get(testId);
  assert.ok(fetched);
  assert.equal(fetched.id, testId);
  assert.equal(fetched.title, 'Kripto Cuzdanim');

  const list = customCards.list();
  assert.ok(list.some(c => c.id === testId));

  const removed = customCards.remove(testId);
  assert.equal(removed, true);
  assert.equal(customCards.get(testId), null);
});

test('Kendi Kendini Iyilestiren Hata Cozucu: teshis, onarim ve kayit', async () => {
  const diag = selfHeal.diagnose();
  assert.ok(typeof diag.healthy === 'boolean');
  assert.ok(Array.isArray(diag.issues));

  let expireCalls = 0;
  const healed = await selfHeal.heal({ agent: { expireStaleApprovals: () => { expireCalls++; return [7]; } } });
  assert.equal(healed.success, true);
  assert.ok(typeof healed.actionsRun === 'number');
  assert.equal(expireCalls, 1, 'bayat onaylar mevcut tek temizleyiciyle duser');
  assert.ok(healed.actions.some(a => a.action === 'expire_approvals' && a.count === 1));

  const logs = selfHeal.getLog(5);
  assert.ok(Array.isArray(logs));
});

test('Kendi Kendini Iyilestirme: yalniz 24 saatten eski dosya, yalniz Geri Donusum Kutusu; kalici silme yok', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'services', 'operator', 'self-heal.js'), 'utf8');
  assert.doesNotMatch(src, /unlinkSync|rmSync/, 'kalici silme kullanilmaz');
  assert.match(src, /recycle\.py/);
  assert.match(src, /STALE_MS = 24 \* 3600 \* 1000/);
  assert.doesNotMatch(src, /UPDATE approvals/, 'ikinci onay temizleyicisi yok');
  assert.doesNotMatch(src, /db\.pragma/, 'node:sqlite pragma fonksiyonu yok; PRAGMA sorgusu kullanilir');
});

test('Ortam Refakatcisi: aktif pencere ve mod algilama', () => {
  assert.equal(ambientMode.detectMode('Code - mergen-os').mode, 'coding');
  assert.equal(ambientMode.detectMode('Spotify Premium').mode, 'media');
  assert.equal(ambientMode.detectMode('Cyberpunk 2077').mode, 'gaming');
  assert.equal(ambientMode.detectMode('Notion Workspaces').mode, 'reading');
  assert.equal(ambientMode.detectMode('Masaustu').mode, 'standard');

  ambientMode.updateContext('Visual Studio Code');
  const ctx = ambientMode.getContext();
  assert.equal(ctx.mode, 'coding');
  assert.equal(ctx.reflexes.muteAudio, true);
});

test('Agentic Zaman Makinesi: snapshot olusturma ve geri yukleme', () => {
  const snap = snapshots.create({ label: 'Test Noktasi', reason: 'unit_test' });
  assert.ok(snap.id.startsWith('snap-'));
  assert.equal(snap.label, 'Test Noktasi');

  const all = snapshots.list();
  assert.ok(all.some(s => s.id === snap.id));

  const rolled = snapshots.rollback(snap.id);
  assert.equal(rolled.success, true);
  assert.equal(rolled.id, snap.id);

  // Temizlik
  try { fs.unlinkSync(path.join(snapshots.SNAP_DIR, `${snap.id}.json`)); } catch (e) {}
});

test('Mergen Cekirdek Araclari: yeni otonom OS araclari tanimli', () => {
  for (const toolName of ['create_hud_card', 'remove_hud_card', 'self_heal_run', 'get_ambient_context', 'system_snapshot_create', 'system_snapshot_rollback']) {
    assert.ok(byName[toolName], `Arac mevcut olmali: ${toolName}`);
    assert.ok(byName[toolName].description);
    assert.ok(typeof byName[toolName].run === 'function');
  }
});
