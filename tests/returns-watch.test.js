// Mergen OS - Iade ve garanti bekcisi (4. liste 2, 2026-10-23): teslim edilen kargolarin cayma son gunu ve garanti bitisi.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const RW = require('../services/operator/returns-watch');

const now = new Date(2026, 9, 23, 10, 0);
test('pencereler: iade son 2 gunde acil; garanti son 30 gunde; teslim edilmeyen ve suresi gecen atlanir; urun basina sure', () => {
  const items = [
    { id: 'a', description: 'Kulaklık', delivered: true, deliveredAt: '2026-10-11' },                       // 14 gun -> 25 Ekim, 2 gun kaldi
    { id: 'b', description: 'Masa', delivered: true, deliveredAt: '2026-10-20', returnDays: 30 },          // 19 Kasim, acil degil
    { id: 'c', description: 'Telefon', delivered: true, deliveredAt: '2024-11-10' },                        // garanti 10 Kasim 2026
    { id: 'd', description: 'Yolda', delivered: false, deliveredAt: null },
    { id: 'e', description: 'Eski', delivered: true, deliveredAt: '2026-09-01' },
  ];
  const w = RW.windows(items, { now });
  assert.deepEqual(w.map(x => [x.id, x.kind, x.daysLeft, x.urgent]), [['a', 'return', 2, true], ['c', 'warranty', 18, true], ['b', 'return', 27, false]]);
  const s = RW.scan({ now, items }); assert.match(s[0].text, /İade süresi 2 gün sonra bitiyor: Kulaklık \(2026-10-25\)/);
});

test('liste ve arac: teslim isaretlenince tarih yazilir; life_tracker action returns; kart ve durtme', () => {
  const L = require('../services/operator/life-trackers');
  const p = L.add('packages', { trackingNumber: 'AB123456789TR', description: 'Kulaklık' }); assert.equal(p.deliveredAt, null); assert.equal(p.returnDays, 14); assert.equal(p.warrantyMonths, 24);
  const u = L.update('packages', p.id, { delivered: true }); assert.match(u.deliveredAt, /^\d{4}-\d{2}-\d{2}$/);
  const r = L.TOOL.run({ tracker: 'packages', action: 'returns' }); assert.equal(r.open, 1); assert.equal(r.items[0].daysLeft, 14);
  assert.ok(L.TOOL.parameters.properties.action.enum.includes('returns'));
  const soon = new Date(Date.now() + 13 * 864e5);
  assert.equal(RW.cards({ now: soon })[0].kind, 'return_window');
  assert.ok(require('../services/operator/proactive').nudges({ now: soon }).some(n => n.id.startsWith('ret:')));
});
