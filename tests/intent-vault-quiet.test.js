// Canli deneme 2026-11-12: "kasa durumu" ve "sessiz saatlerim neler" sorulari modelde UYDURMA yanit aliyordu
// (kurulu olmayan kasa "aktif, 3 kayit"; kapali sessiz saatler "09-19 calisma saati"). Artik gercek durumdan modelsiz yanitlanir.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../services/operator/intent-router');

const entry = id => R.REGISTRY.find(e => e.id === id);
const hits = t => R.REGISTRY.filter(e => { try { return !!e.intent(t); } catch (x) { return false; } }).map(e => e.id);

test('kasa ve sessiz saat sorulari dogru kayda eslesir, ilgisiz cumleler eslesmez', () => {
  for (const t of ['kasa durumu', 'Kasam kilitli mi?', 'mergen kasa durumu', 'Mergen Kasa kilitli mi']) assert.ok(hits(t).includes('vault_status'), t);
  for (const t of ['sessiz saatlerim neler', 'sessiz saatler', 'Sessiz saatlerim ne zaman?']) assert.ok(hits(t).includes('quiet_hours_read'), t);
  for (const t of ['kasa vergisi nedir', 'bugün kasaya ne kadar para girdi', 'sessiz saatleri aç']) { assert.ok(!hits(t).includes('vault_status'), t); assert.ok(!hits(t).includes('quiet_hours_read'), t); }
});

test('kasa yaniti gercek durumdan gelir: kurulu degilse uydurma "3 kayit" yok', async () => {
  const r = await entry('vault_status').run({ kind: 'vault_status' });
  assert.equal(r.fast, 'vault_status');
  assert.match(r.reply, /kurulu değil/); assert.doesNotMatch(r.reply, /\d+ kayıt var/);
});

test('sessiz saat yaniti kayitli ayardan gelir', async () => {
  const r = await entry('quiet_hours_read').run({ kind: 'quiet_hours_read' });
  assert.equal(r.fast, 'quiet_hours_read');
  assert.match(r.reply, /Sessiz saatler (açık|kapalı)/); assert.match(r.reply, /\d\d:\d\d/);
});

test('render modu ve "hangi modeli kullaniyor" ucuncu sahis cumleleri eslesir', async () => {
  for (const t of ['yerel render modu açık mı', 'render modu', 'Render modu durumu']) assert.ok(hits(t).includes('render_mode_read'), t);
  assert.ok(!hits('render modunu aç').includes('render_mode_read'), 'ayar degistirme istegi bu yola girmez');
  for (const t of ['Mergen şu an hangi dil modelini kullanıyor', 'hangi modeli kullanıyorsun']) assert.ok(hits(t).includes('model_info'), t);
  const r = await entry('render_mode_read').run({ kind: 'render_mode_read' });
  assert.match(r.reply, /Yerel render modu (açık|kapalı)/);
});
