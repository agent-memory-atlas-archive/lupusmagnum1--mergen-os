// Geri test motoru (Faz T0): komisyon + kayma, risk kurallari, egitim/sinama ayrimi, veri yukleyici. Yapay fiyat serileri ve sahte fetch;
// gercek borsa, emir, anahtar veya canli DB YOK.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const B = require('../services/trade/backtest');
const T0 = Date.UTC(2026, 0, 1);
const mk = (n, fn, step = 300e3) => Array.from({ length: n }, (_, i) => ({ t: T0 + i * step, c: fn(i) }));
const code = fn => { try { fn(); return 'OK'; } catch (e) { return e.code; } };
const saw = mk(4000, i => 100 + 4 * Math.sin(i / 20)), up = mk(2000, i => 100 + i * 0.05), down = mk(2000, i => 200 - i * 0.05), flat = mk(600, () => 100);

test('simulasyon: komisyon ve kayma her emirde dusulur; elle dogrulanabilir uc mumluk grid ornegi', () => {
  const r = B.simulate(mk(3, i => [100, 99, 100][i]), 'grid');   // -%1 -> al 50; +%1.01 -> sat 0.5 adet
  assert.deepEqual([r.buys, r.sells, r.trades, r.winningSells, r.losingSells, r.dailyLossHalts], [1, 1, 2, 1, 0, 0]);
  assert.equal(r.feesPaid, 0.1); assert.equal(r.slippageCost, 0.05); assert.equal(r.endEquity, 1000.35); assert.equal(r.netReturnPct, 0.04); assert.equal(r.buyHoldPct, -0.15, 'al-tut kiyasi da ayni maliyeti oder');
  const free = B.simulate(mk(3, i => [100, 99, 100][i]), 'grid', { feePct: 0, slippagePct: 0 }); assert.deepEqual([free.feesPaid, free.slippageCost, free.buyHoldPct], [0, 0, 0]); assert.ok(free.endEquity > r.endEquity, 'maliyetsiz sonuc daha yuksek');
  assert.deepEqual(r.params, { feePct: 0.1, slippagePct: 0.05, maxPositionPct: 50, maxDailyLossPct: 3, startCash: 1000, gridPct: 1, orderQuote: 50 });
  // Islem yoksa para ne artar ne azalir
  for (const s of ['grid', 'momentum']) { const f = B.simulate(flat, s); assert.deepEqual([f.trades, f.netReturnPct, f.feesPaid, f.maxDrawdownPct], [0, 0, 0, 0], s); }
  // Maliyetler yukseldikce sonuc kotulesir (ayni seri, ayni kurallar)
  const a = B.simulate(saw, 'grid', { feePct: 0 }), b = B.simulate(saw, 'grid', { feePct: 0.1 }), c = B.simulate(saw, 'grid', { feePct: 0.5 }); assert.ok(a.endEquity > b.endEquity && b.endEquity > c.endEquity); assert.ok(c.feesPaid > b.feesPaid);
});

test('stratejiler canli motorun kurallarini izler: grid maliyetin altinda satmaz, dca aralikla alir, momentum trendde alir ve dususte cikar', () => {
  const g = B.simulate(down, 'grid'); assert.equal(g.sells, 0, 'dusen piyasada maliyetin altinda satis yok'); assert.ok(g.buys > 0 && g.netReturnPct < 0 && g.netReturnPct > g.buyHoldPct);
  const d = B.simulate(mk(24 * 12 * 5, () => 100), 'dca', { dcaEveryHours: 24, dcaQuote: 20 }); assert.deepEqual([d.buys, d.sells], [5, 0], '5 gunde 5 alim');
  const m = B.simulate(up, 'momentum'); assert.deepEqual([m.buys, m.sells], [1, 0]); assert.ok(m.netReturnPct > 0 && m.exposurePct > 90);
  const peak = mk(1200, i => (i < 600 ? 100 + i * 0.1 : 160 - (i - 600) * 0.1)); const mp = B.simulate(peak, 'momentum'); assert.equal(mp.buys, mp.sells, 'dususte pozisyon kapanir'); assert.equal(mp.openPositionValue, 0);
  assert.equal(code(() => B.simulate(saw, 'martingale')), 'BT_STRATEGY_UNKNOWN');
});

test('risk kurallari: pozisyon tavani asilmaz; gunluk zarar siniri o gun islemi durdurur', () => {
  const g = B.simulate(down, 'grid', { maxPositionPct: 10 }); assert.ok(g.openPositionValue <= g.endEquity * 0.11, 'pozisyon tavani'); assert.ok(g.skippedOrders > 0);
  const crash = mk(600, i => (i < 100 ? 100 : 100 - (i - 100) * 0.12)); const strict = B.simulate(crash, 'grid', { maxDailyLossPct: 0.5, maxPositionPct: 100, orderQuote: 200 }), loose = B.simulate(crash, 'grid', { maxDailyLossPct: 100, maxPositionPct: 100, orderQuote: 200 });
  assert.ok(strict.dailyLossHalts >= 1); assert.equal(loose.dailyLossHalts, 0); assert.ok(strict.buys < loose.buys, 'sinir asilinca alim durur'); assert.ok(strict.maxDrawdownPct < loose.maxDrawdownPct);
  const n = B.normalize('grid', { feePct: 99, slippagePct: -5, maxPositionPct: 500, gridPct: 'x', orderQuote: 1, startCash: 1 }); assert.deepEqual([n.feePct, n.slippagePct, n.maxPositionPct, n.gridPct, n.orderQuote, n.startCash], [2, 0, 100, 1, 5, 50], 'parametreler sinirlanir');
});

test('walk-forward: parametre yalniz egitim diliminde secilir, sonuc gorulmemis veride olculur; asiri uyum farki ve al-tut kiyasi raporlanir', () => {
  const w = B.walkForward(saw, 'grid'); assert.equal(w.folds.length, 4); assert.equal(w.verdict, 'OOS_POSITIVE_BEATS_HOLD');
  for (const f of w.folds) { assert.ok(Date.parse(f.train.to) < Date.parse(f.test.from), 'sinama egitimden sonra gelir'); assert.ok(B.PARAM_GRID.grid.some(p => p.gridPct === f.chosen.gridPct)); }
  for (let i = 1; i < w.folds.length; i++) assert.ok(Date.parse(w.folds[i - 1].test.to) < Date.parse(w.folds[i].train.from), 'katlar ortusmez');
  const s = w.summary; assert.equal(s.overfitGapPct, Math.round((s.meanTrainReturnPct - s.meanTestReturnPct) * 100) / 100); assert.ok(s.outOfSampleNetReturnPct > 0 && s.outOfSampleNetReturnPct > s.outOfSampleBuyHoldPct); assert.equal(s.foldsMeasured, 4);
  // Secim egitim verisine baglidir: sinama dilimi degisse de secilen parametre degismez
  const seg = saw.slice(0, 1000), cut = 700, alt = seg.slice(0, cut).concat(seg.slice(cut).map(k => ({ t: k.t, c: k.c * 3 })));
  assert.deepEqual(B.pickParams(seg.slice(0, cut), 'grid', {}).params, B.pickParams(alt.slice(0, cut), 'grid', {}).params);
  assert.equal(B.walkForward(down, 'dca').verdict, 'OOS_NEGATIVE'); assert.equal(B.walkForward(up, 'momentum').verdict, 'OOS_POSITIVE_BELOW_HOLD', 'kazandirsa da al-tutun gerisinde'); assert.equal(B.walkForward(flat, 'grid').verdict, 'INSUFFICIENT_DATA', 'islem yoksa hukum yok');
  assert.match(w.disclaimer, /not investment advice/); for (const v of Object.values(B.VERDICTS)) assert.doesNotMatch(v, /should|recommend|buy now|guarantee/i, 'karar metni tavsiye icermez');
  assert.equal(code(() => B.walkForward(mk(50, () => 100), 'grid')), 'BT_DATA_INSUFFICIENT'); assert.equal(code(() => B.checkCandles(mk(300, i => (i === 5 ? -1 : 100)))), 'BT_DATA_INVALID');
  assert.equal(code(() => B.checkCandles(mk(300, () => 100).reverse())), 'BT_DATA_INVALID', 'zaman artan olmali');
});

test('veri yukleyici ve rapor: yalniz herkese acik uc, kimlik bilgisi yok; sayfalama; gecersiz girdi reddedilir', async () => {
  const calls = []; const now = () => T0 + 10 * 86400e3; const all = mk(10 * 288, i => 100 + 4 * Math.sin(i / 20));
  const fetchFake = async (url, opts) => { calls.push({ url, opts }); const st = Number(new URL(url).searchParams.get('startTime')); const rows = all.filter(k => k.t >= st).slice(0, 1000).map(k => [k.t, '0', '0', '0', String(k.c), '0']); return { json: async () => rows }; };
  const c = await B.loadCandles({ symbol: 'BTCUSDT', interval: '5m', days: 10 }, { fetch: fetchFake, now }); assert.equal(c.length, 2880); assert.equal(calls.length, 3, 'sayfalama: 1000 + 1000 + 880');
  for (const k of calls) { const u = new URL(k.url); assert.equal(u.origin + u.pathname, 'https://data-api.binance.vision/api/v3/klines'); assert.deepEqual([...u.searchParams.keys()], ['symbol', 'interval', 'startTime', 'limit']); assert.deepEqual(Object.keys(k.opts), ['signal'], 'baslik, anahtar veya govde yok'); }
  await assert.rejects(B.loadCandles({ symbol: 'btc/usdt' }, { fetch: fetchFake, now }), e => e.code === 'BT_SYMBOL_INVALID'); await assert.rejects(B.loadCandles({ symbol: 'BTCUSDT&x=1' }, { fetch: fetchFake, now }), e => e.code === 'BT_SYMBOL_INVALID');
  await assert.rejects(B.loadCandles({ interval: '1s' }, { fetch: fetchFake, now }), e => e.code === 'BT_INTERVAL_INVALID'); await assert.rejects(B.loadCandles({}, { fetch: async () => ({ json: async () => ({ msg: 'x' }) }), now }), e => e.code === 'BT_DATA_INSUFFICIENT');
  const r = await B.report({ strategy: 'grid', days: 10 }, { fetch: fetchFake, now });
  assert.deepEqual([r.version, r.symbol, r.interval, r.fullPeriod.strategy, r.walkForward.folds.length], ['backtest/1', 'BTCUSDT', '5m', 'grid', 4]); assert.ok(B.VERDICTS[r.verdict]); assert.match(r.notes.join(' '), /No orders were placed/); assert.match(r.notes.join(' '), /approximation/); assert.match(r.disclaimer, /Past results|past results/);
  await assert.rejects(B.report({ strategy: 'x' }, { candles: saw }), e => e.code === 'BT_STRATEGY_UNKNOWN');
});

test('baglantilar: arac salt-okunur; modul emir vermez, DB\'ye yazmaz, anahtar okumaz; canli motor degismedi', () => {
  const { byName } = require('../services/core/tools'); const t = byName.trade_backtest_report; assert.ok(t); assert.equal(t.risk, 'read'); assert.match(t.description, /yatirim tavsiyesi degildir/); assert.ok(byName.trade_backtest, 'eski arac duruyor');
  const mod = fs.readFileSync(path.join(__dirname, '..', 'services', 'trade', 'backtest.js'), 'utf8');
  for (const bad of ['require(\'../core/db\')', 'process.env', 'ccxt', 'api.binance.com', 'createOrder', 'INSERT ', 'apiKey', 'headers', 'child_process', 'trader\')']) assert.ok(!mod.includes(bad), bad);
  assert.deepEqual([...mod.matchAll(/https?:\/\/[^\/`'"]+/g)].map(m => m[0]), ['https://data-api.binance.vision'], 'tek dis adres: herkese acik gecmis veri');
});
