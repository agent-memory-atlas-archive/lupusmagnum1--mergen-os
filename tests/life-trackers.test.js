// Mergen OS - Kisisel takip listeleri: ornek veri yok, uydurma sonuc yok (life-trackers.test.js)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const L = require('../services/operator/life-trackers');
const { DATA_DIR } = require('../services/core/db');

const plus = d => { const x = new Date(); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() + d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };

test('bos baslar: hicbir listede ornek kayit yok', () => {
  for (const n of L.NAMES) assert.equal(L.list(n).length, 0, n);
  const s = L.status('packages'); assert.equal(s.count, 0); assert.match(s.note, /kargo sitesi sorgulanmaz/);
});

test('abonelik: yenileme tarihi gercek takvimle; deneme bitisi; aylik toplam; zam tespiti', () => {
  const a = L.add('subscriptions', { name: 'Muzik', amount: 100, currency: 'try', cycle: 'monthly', nextDate: plus(3) });
  L.add('subscriptions', { name: 'Bulut', amount: 120, currency: 'USD', cycle: 'yearly', nextDate: plus(40) });
  L.add('subscriptions', { name: 'Deneme', cycle: 'trial', trialEndDate: plus(2) });
  L.add('subscriptions', { name: 'Tarihsiz', amount: 10 });
  L.update('subscriptions', a.id, { amount: 130 });
  const s = L.status('subscriptions', { daysAhead: 7 });
  assert.deepEqual(s.upcoming.map(x => [x.name, x.daysLeft]), [['Muzik', 3]]);
  assert.equal(s.trialsEnding[0].daysLeft, 2);
  assert.equal(s.monthlyTotals.TRY, 140); assert.equal(s.monthlyTotals.USD, 10);
  assert.deepEqual(s.priceIncreases.map(x => [x.from, x.to]), [[100, 130]]);
  assert.deepEqual(s.noDateKnown, ['Tarihsiz']);
});

test('bakim: "yaptim" sonraki tarihi aralikla yeniden hesaplar; gecikmis ayri listelenir', () => {
  const k = L.add('maintenance', { name: 'Kombi', lastDone: plus(-400), everyDays: 365 });
  let s = L.status('maintenance'); assert.equal(s.overdue[0].name, 'Kombi');
  L.update('maintenance', k.id, { done: true });
  s = L.status('maintenance', { daysAhead: 400 }); assert.equal(s.overdue.length, 0); assert.equal(s.upcoming[0].daysLeft, 365);
});

test('ozel gun yillik tekrar; kargo sirketi tahmini isaretlenir, durum uydurulmaz', () => {
  const d = plus(5).slice(5);
  L.add('milestones', { person: 'Ali', date: d, interests: 'kitap, kahve' });
  const m = L.status('milestones'); assert.equal(m.upcoming[0].daysLeft, 5); assert.deepEqual(m.upcoming[0].interests, ['kitap', 'kahve']);
  const p = L.add('packages', { trackingNumber: 'TY12345678', description: 'Kulaklik' });
  assert.equal(p.carrier, 'Trendyol Express'); assert.equal(p.carrierGuessed, true); assert.equal(p.status, 'bilinmiyor'); assert.equal(p.expected, null);
  assert.match(p.trackingUrl, /^https:\/\/kargotakip\.trendyol\.com/);
});

test('ekstre: okunamayan metin hata verir (uydurma toplam yok); okunan satirlar butceye yansir; ayni ekstre iki kez girmez', () => {
  assert.throws(() => L.importStatement({ rawText: 'bos metin', bank: 'X' }), /STATEMENT_NO_LINES/);
  const m = plus(0).slice(0, 7); const [y, mo] = m.split('-');
  const raw = `05.${mo}.${y} MIGROS KADIKOY 1.250,40 TL\n06.${mo}.${y} NETFLIX.COM 229,99\n07.${mo}.${y} ODEME TESEKKURLER -2.000,00`;
  const r = L.importStatement({ rawText: raw, bank: 'Banka' });
  assert.equal(r.transactions, 3); assert.equal(r.byCategory.Market, 1250.4); assert.equal(r.byCategory['Abonelik ve yazılım'], 229.99);
  assert.throws(() => L.importStatement({ rawText: raw, bank: 'Banka' }), /DUPLICATE/);
  L.add('budget', { category: 'Market', monthlyLimit: 1500 });
  const b = L.status('budget'); const row = b.categories.find(c => c.category === 'Market');
  assert.equal(row.spent, 1250.4); assert.equal(row.pct, 83); assert.equal(b.warnings.length, 1);
});

test('arac kayitli, tek arac; eski uydurma moduller ve araclari kaldirildi', () => {
  const { byName } = require('../services/core/tools');
  assert.ok(byName.life_tracker);
  for (const n of ['subscription_guardian_status', 'pantry_inventory_status', 'budget_advisor_status', 'package_tracker_status', 'pet_tracker_status', 'maintenance_radar_status', 'milestones_gifts_status', 'concierge_booking_manage', 'statement_parse_analyze', 'safe_checkout_stage', 'autonomous_legal_draft', 'p2p_mesh_status', 'telepathy_predict', 'biometric_flow_status', 'swarm_pipeline_run', 'nightly_forge_scan']) assert.ok(!byName[n], n);
});

test('eski dosyadaki ornek kayitlar yedeklenip temizlenir, kullanici kaydi tasinir', () => {
  const Store = require('../services/operator/tracker-store');
  const f = path.join(DATA_DIR, 'pets.json');
  fs.writeFileSync(f, JSON.stringify([{ id: 'pet-tarcin', name: 'Tarcin' }, { id: 'pet-99', name: 'Pamuk', type: 'kedi' }]));
  const left = Store.loadList(f, ['pet-tarcin']);
  assert.deepEqual(left.map(x => x.name), ['Pamuk']);
  assert.ok(fs.existsSync(path.join(DATA_DIR, 'pets.seed-bak.json')));
});
