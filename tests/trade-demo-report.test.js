// Paper/demo kayit raporu (Faz T1): komisyon sonrasi net sonuc, en buyuk dusus, kayit sarti. Sahte kayitlar; canli DB, borsa veya emir YOK.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const R = require('../services/trade/demo-report');
const NOW = new Date(2026, 9, 10, 12, 0, 0);
const at = (daysAgo, h = 10) => { const d = new Date(NOW.getTime() - daysAgo * 86400e3); d.setHours(h, 0, 0, 0); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:00:00`; };
// Canli motorun yazdigi bicim: alis qty = quote/p*0.999, quote = odenen; satis quote = qty*p*0.999 (ele gecen)
const buy = (daysAgo, p, quote, strategy = 'grid', mode = 'paper', symbol = 'BTCUSDT') => ({ mode, strategy, symbol, side: 'buy', qty: quote / p * 0.999, price: p, quote, ts: at(daysAgo) });
const sell = (daysAgo, p, qty, strategy = 'grid', mode = 'paper', symbol = 'BTCUSDT') => ({ mode, strategy, symbol, side: 'sell', qty, price: p, quote: qty * p * 0.999, ts: at(daysAgo, 11) });

test('paper defteri: komisyon kayitlarin icinde; net sonuc, gerceklesen kar/zarar ve acik pozisyon elle dogrulanabilir', () => {
  const b = buy(3, 100, 100), q = b.qty;   // 0.999 adet, maliyet 100
  const l = R.analyzeLedger([b, sell(2, 110, q)], { startCash: 1000 });   // ele gecen 0.999*110*0.999 = 109.78011
  assert.deepEqual([l.orders, l.endEquity, l.netPnl, l.realizedPnl, l.unrealizedPnl, l.winningSells, l.losingSells, l.activeDays], [2, 1009.78, 9.78, 9.78, 0, 1, 0, 2]);
  assert.equal(l.estimatedFees, 0.21, '0.10 alis + 0.11 satis'); assert.equal(l.feeBasis, 'included_in_records'); assert.deepEqual(l.openPositions, []);
  const open = R.analyzeLedger([buy(3, 100, 100)], { startCash: 1000 }); assert.deepEqual([open.endEquity, open.netPnl, open.unrealizedPnl, open.openPositions[0].avgCost], [999.9, -0.1, -0.1, 100.1], 'acik pozisyon son emir fiyatiyla; komisyon zarar olarak gorunur');
  const marked = R.analyzeLedger([buy(3, 100, 100)], { startCash: 1000, prices: { BTCUSDT: 120 } }); assert.deepEqual([marked.endEquity, marked.openPositions[0].markPrice], [1019.88, 120], 'guncel fiyat verilirse onunla degerlenir');
  const dd = R.analyzeLedger([buy(5, 100, 500), buy(4, 80, 100), sell(3, 80, 1)], { startCash: 1000 }); assert.ok(dd.maxDrawdownPct > 9 && dd.maxDrawdownPct < 11, 'dusus emir anlarindaki degerle'); assert.equal(dd.losingSells, 1);
  const by = R.analyzeLedger([buy(3, 100, 100, 'grid'), buy(3, 100, 50, 'dca'), sell(2, 110, 0.5, 'grid')], { startCash: 1000 }).byStrategy; assert.deepEqual([by.grid.orders, by.grid.sells, by.dca.orders, by.dca.sells], [2, 1, 1, 0]); assert.ok(by.grid.realizedPnl > 0);
  const junk = R.analyzeLedger([{ side: 'buy', symbol: 'X', qty: -1, price: 1, quote: 1, ts: at(1) }, { side: 'hold', symbol: 'X', qty: 1, price: 1, quote: 1, ts: at(1) }, sell(1, 100, 1)], { startCash: 1000 }); assert.deepEqual([junk.orders, junk.ignoredRecords, junk.endEquity], [0, 3, 1000], 'bozuk kayit ve karsiliksiz satis sayilmaz');
});

test('demo defteri: kayitta komisyon yok; tahmini komisyon dusulur ve sonuc paper\'dan ayri raporlanir', () => {
  const rows = [{ mode: 'demo', strategy: 'grid', symbol: 'BTCUSDT', side: 'buy', qty: 1, price: 100, quote: 100, ts: at(3) }, { mode: 'demo', strategy: 'grid', symbol: 'BTCUSDT', side: 'sell', qty: 1, price: 110, quote: 110, ts: at(2) }];
  const l = R.analyzeLedger(rows, { startCash: 1000, feeInRecords: false }); assert.deepEqual([l.endEquity, l.netPnl, l.estimatedFees, l.feeBasis], [1009.79, 9.79, 0.21, 'estimated_and_deducted']);
  const rep = R.build({ orders: [...rows, buy(3, 100, 100)], startCash: 1000, paperSince: NOW.getTime() - 40 * 86400e3 }, { now: NOW });
  assert.deepEqual([rep.basis, Object.keys(rep.ledgers).sort(), rep.ledgers.demo.orders, rep.ledgers.paper.orders], ['demo', ['demo', 'paper'], 2, 1]); assert.match(rep.notes.join(' '), /Both ledgers are shown/); assert.match(rep.notes.join(' '), /estimated 0\.1% per order/);
});

test('kayit sarti: 30 gun, yeterli emir ve islem gunu; kazanc sarti degildir; gercek emir uygulanmamis olarak raporlanir', () => {
  const empty = R.build({}, { now: NOW }); assert.deepEqual([empty.basis, empty.daysOfRecord, empty.recordRequirement.met, empty.netPositive, empty.liveExecution], ['none', 0, false, null, 'not_implemented']); assert.match(empty.notes.join(' '), /No orders recorded yet/);
  const few = R.build({ orders: [buy(3, 100, 100), sell(2, 110, 0.5)], paperSince: NOW.getTime() - 4 * 86400e3 }, { now: NOW }); assert.deepEqual([few.daysOfRecord, few.recordRequirement.met], [4, false]); assert.deepEqual(few.recordRequirement.missing, ['26 more day(s) of record', '8 more order(s)', '3 more day(s) with trades']);
  const losing = []; for (let i = 0; i < 6; i++) { losing.push(buy(35 - i * 2, 100 - i * 5, 50)); losing.push({ ...sell(34 - i * 2, 90 - i * 5, 0.2), note: 'stop' }); }
  const full = R.build({ orders: losing, paperSince: NOW.getTime() - 36 * 86400e3 }, { now: NOW });
  assert.deepEqual([full.daysOfRecord, full.recordRequirement.met, full.recordRequirement.missing, full.netPositive], [36, true, [], false], 'zarar eden kayit da sarti karsilar: sart sureyi olcer'); assert.match(full.recordRequirement.note, /not a profit requirement/);
  assert.match(full.disclaimer, /not investment advice/); assert.equal(R.build({ orders: losing }, { now: NOW }).daysOfRecord, 35, 'baslangic kaydi yoksa ilk emirden sayilir');
  assert.deepEqual(R.REQUIRED, { days: 30, orders: 10, activeDays: 5 });
});

test('okuyucu ve arac: salt-okunur; ayar ve kayitlardan rapor; modul yazmaz, emir vermez, aga cikmaz', () => {
  const io = { orders: () => [buy(3, 100, 100), sell(2, 110, 0.999)], paperSince: () => NOW.getTime() - 31 * 86400e3, cfg: () => ({ startCash: 2000, mode: 'paper' }) };
  const r = R.report({}, { now: NOW, io }); assert.deepEqual([r.ledgers.paper.startCash, r.ledgers.paper.endEquity, r.daysOfRecord, r.liveModeFlag], [2000, 2009.78, 31, false]);
  assert.equal(R.report({ prices: { BTCUSDT: 1 } }, { now: NOW, io: { ...io, orders: () => [buy(3, 100, 100)], cfg: () => ({ mode: 'live' }) } }).liveModeFlag, true);
  const { byName } = require('../services/core/tools'); const t = byName.trade_demo_report; assert.ok(t); assert.equal(t.risk, 'read'); assert.match(t.description, /yatirim tavsiyesi degildir/);
  const mod = fs.readFileSync(path.join(__dirname, '..', 'services', 'trade', 'demo-report.js'), 'utf8');
  for (const bad of ['INSERT ', 'UPDATE ', 'DELETE ', 'fetch(', 'http', 'ccxt', 'process.env', 'createOrder', 'put(', '.run(']) assert.ok(!mod.includes(bad), bad);
});
