// Trade risk duzlemi (Faz T3): saf kurallar. Borsa, emir, anahtar veya DB YOK.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const R = require('../services/trade/risk-plane');
const NOW = 1.8e12;
const state = (over = {}) => ({ killSwitch: false, cash: 800, positions: { BTCUSDT: 0.002 }, equity: 1000, dayStartEquity: 1000, peakEquity: 1000, lastPrice: { BTCUSDT: { price: 100000, at: NOW - 5000 } }, orderTimes: [], errorTimes: [], openBreakers: [], ...over });
const buy = (over = {}) => ({ symbol: 'BTCUSDT', side: 'buy', quote: 40, price: 100000, ...over });
const sell = (over = {}) => ({ symbol: 'BTCUSDT', side: 'sell', quote: 40, price: 100000, ...over });
const ev = (o, s, l) => R.evaluate(o, s, l, { now: NOW });
const why = (o, s, l) => ev(o, s, l).reasonCode;

test('sinirlar: eksik deger varsayilan olur; kullanici tavani asamaz, yalniz daha siki secebilir', () => {
  const d = R.normalizeLimits(); assert.deepEqual([d.maxOrderQuote, d.maxPositionPct, d.maxDailyLossPct, d.maxDrawdownPct, d.maxOrdersPerHour, d.maxDataAgeSec, d.symbols], [50, 25, 2, 10, 10, 60, ['BTCUSDT']]);
  const wild = R.normalizeLimits({ maxOrderQuote: 1e9, maxPositionPct: 100, maxDailyLossPct: 90, maxDrawdownPct: 99, maxOrdersPerHour: 9999, maxOrdersPerDay: 1e6, maxDataAgeSec: 86400, maxErrorsInWindow: 500, symbols: ['BTCUSDT', 'ETHUSDT', 'btc/usdt', 'X', 'BTCUSDT', 'A1USDT', 'B2USDT', 'C3USDT', 'D4USDT'] });
  assert.deepEqual([wild.maxOrderQuote, wild.maxPositionPct, wild.maxDailyLossPct, wild.maxDrawdownPct, wild.maxOrdersPerHour, wild.maxOrdersPerDay, wild.maxDataAgeSec, wild.maxErrorsInWindow], [R.CEILINGS.maxOrderQuote, 50, 5, 20, 30, 200, 120, 5]);
  assert.deepEqual(wild.symbols, ['BTCUSDT', 'ETHUSDT', 'A1USDT', 'B2USDT', 'C3USDT'], 'gecersiz ve yinelenen pariteler atilir; en cok bes');
  const tight = R.normalizeLimits({ maxOrderQuote: 10, maxDailyLossPct: 0.5, maxPositionPct: 5 }); assert.deepEqual([tight.maxOrderQuote, tight.maxDailyLossPct, tight.maxPositionPct], [10, 0.5, 5]);
  assert.deepEqual(R.normalizeLimits({ maxOrderQuote: 'x', maxPositionPct: NaN, symbols: 'BTCUSDT' }).maxOrderQuote, 50); assert.deepEqual(R.normalizeLimits({ symbols: [] }).symbols, [], 'bos liste = hicbir parite');
});

test('gecerli emir gecer; fail-closed: eksik/bozuk emir ve durum, bilinmeyen kill switch durumu, bayat veri reddedilir', () => {
  assert.deepEqual([ev(buy(), state()).allow, why(buy(), state()), ev(sell(), state()).reducesRisk], [true, 'RISK_OK', true]);
  assert.equal(why(buy(), state({ killSwitch: true })), 'RISK_KILL_SWITCH'); assert.equal(why(sell(), state({ killSwitch: true })), 'RISK_KILL_SWITCH', 'kill switch satisi da durdurur');
  assert.equal(why(buy(), state({ killSwitch: undefined })), 'RISK_STATE_INVALID'); assert.equal(why(buy(), null), 'RISK_STATE_INVALID');
  for (const o of [null, {}, buy({ quote: 0 }), buy({ quote: -5 }), buy({ price: NaN }), buy({ symbol: 5 }), buy({ quote: '40' })]) assert.equal(why(o, state()), 'RISK_ORDER_INVALID');
  for (const s of [state({ cash: -1 }), state({ equity: 0 }), state({ positions: null }), state({ orderTimes: null })]) assert.equal(why(buy(), s), 'RISK_STATE_INVALID');
  for (const lp of [undefined, {}, { BTCUSDT: { price: 100000, at: NOW - 61000 } }, { BTCUSDT: { price: 0, at: NOW } }, { BTCUSDT: { price: 100000, at: NOW + 5000 } }, { BTCUSDT: { price: 100000 } }]) assert.equal(why(buy(), state({ lastPrice: lp })), 'RISK_DATA_STALE');
  assert.equal(why(buy({ price: 103000 }), state()), 'RISK_PRICE_DEVIATION'); assert.equal(why(buy({ price: 101000 }), state()), 'RISK_OK');
  assert.ok(Object.isFrozen(ev(buy(), state())) && Object.isFrozen(ev(buy(), null)), 'sonuc degistirilemez');
});

test('yalniz spot: kaldirac, marjin, vadeli, aciga satis ve listede olmayan parite reddedilir', () => {
  for (const o of [buy({ leverage: 3 }), buy({ type: 'futures' }), buy({ type: 'margin' }), buy({ margin: true }), sell({ short: true }), buy({ side: 'short' }), buy({ side: 'BUY' })]) assert.equal(why(o, state()), 'RISK_SPOT_ONLY');
  assert.equal(why(buy({ type: 'spot', leverage: 1 }), state()), 'RISK_OK'); assert.equal(why(buy({ symbol: 'DOGEUSDT' }), state({ lastPrice: { DOGEUSDT: { price: 1, at: NOW } } })), 'RISK_SYMBOL_NOT_ALLOWED');
  assert.equal(why(sell({ quote: 300 }), state(), { maxOrderQuote: 500 }), 'RISK_INSUFFICIENT_ASSET', 'eldekinden fazlasi satilamaz (aciga satis yok)'); assert.equal(why(sell({ quote: 200 }), state(), { maxOrderQuote: 500 }), 'RISK_OK');
});

test('emir, pozisyon, nakit ve hiz sinirlari', () => {
  assert.equal(why(buy({ quote: 4 }), state()), 'RISK_ORDER_TOO_SMALL'); assert.equal(why(buy({ quote: 51 }), state()), 'RISK_ORDER_CAP'); assert.equal(why(sell({ quote: 51 }), state()), 'RISK_ORDER_CAP', 'satis da emir tavanina tabi');
  assert.equal(why(buy(), state({ cash: 30 })), 'RISK_INSUFFICIENT_CASH');
  const p = ev(buy({ quote: 50 }), state({ positions: { BTCUSDT: 0.0021 } })); assert.deepEqual([p.reasonCode, p.positionPctAfter, p.cap], ['RISK_POSITION_CAP', 26, 25]); assert.equal(why(buy({ quote: 40 }), state({ positions: { BTCUSDT: 0.0021 } })), 'RISK_OK');
  const hour = Array.from({ length: 10 }, (_, i) => NOW - i * 60e3); assert.equal(why(buy(), state({ orderTimes: hour })), 'RISK_RATE_LIMIT'); assert.equal(why(buy(), state({ orderTimes: hour.map(t => t - 3600e3) })), 'RISK_OK', 'bir saatten eski emirler saatlik sayaca girmez');
  assert.equal(why(buy(), state({ orderTimes: Array.from({ length: 50 }, (_, i) => NOW - 2 * 3600e3 - i * 60e3) })), 'RISK_RATE_LIMIT', 'gunluk tavan');
});

test('devre kesiciler: gunluk zarar, en buyuk dusus, hata orani; yapiskan; acikken yalniz riski azaltan satis gecer', () => {
  assert.deepEqual(R.breakers(state(), R.normalizeLimits(), NOW), []);
  assert.equal(why(buy(), state({ equity: 980, cash: 780 })), 'RISK_DAILY_LOSS'); assert.equal(why(buy(), state({ equity: 981, cash: 781 })), 'RISK_OK');
  assert.equal(why(buy(), state({ peakEquity: 1200, dayStartEquity: 1080, equity: 1080, cash: 880 })), 'RISK_DRAWDOWN');
  const errs = [NOW - 60e3, NOW - 120e3, NOW - 300e3]; assert.equal(why(buy(), state({ errorTimes: errs })), 'RISK_ERROR_RATE'); assert.equal(why(buy(), state({ errorTimes: errs.map(t => t - 3600e3) })), 'RISK_OK', 'pencere disindaki hatalar sayilmaz');
  // Yapiskan: durum duzelse de kullanici sifirlamadan alim acilmaz
  const sticky = ev(buy(), state({ openBreakers: ['RISK_DRAWDOWN'] })); assert.deepEqual([sticky.allow, sticky.reasonCode, sticky.openBreakers], [false, 'RISK_DRAWDOWN', ['RISK_DRAWDOWN']]);
  assert.deepEqual(R.breakers(state({ openBreakers: ['RISK_DRAWDOWN', 'MADE_UP', 'RISK_OK'] }), R.normalizeLimits(), NOW), ['RISK_DRAWDOWN'], 'bilinmeyen kod yok sayilir');
  const s = ev(sell(), state({ equity: 900, cash: 700, openBreakers: ['RISK_ERROR_RATE'] })); assert.deepEqual([s.allow, s.reducesRisk, s.openBreakers], [true, true, ['RISK_DAILY_LOSS', 'RISK_DRAWDOWN', 'RISK_ERROR_RATE']], 'satis gecer; acik kesiciler raporlanir (%10 dusus ucunu de acar)');
  for (const k of Object.keys(R.REASONS)) assert.doesNotMatch(R.REASONS[k], /guarantee|profit|recommend/i);
});

test('modul saf: emir, ag, DB, ortam veya dosya erisimi yok; canli motora bagli degil', () => {
  const mod = fs.readFileSync(path.join(__dirname, '..', 'services', 'trade', 'risk-plane.js'), 'utf8');
  assert.deepEqual([...mod.matchAll(/require\('([^']+)'\)/g)].map(m => m[1]), [], 'hicbir bagimlilik yok'); for (const bad of ['fetch(', 'process.env', 'Date.now()) ', 'createOrder', 'fs.']) assert.ok(!mod.includes(bad), bad);
  const trader = fs.readFileSync(path.join(__dirname, '..', 'services', 'trader.js'), 'utf8'); assert.ok(!trader.includes('risk-plane'), 'paper motoru degismedi'); assert.match(trader, /Not: gercek emir yurutmesi uygulanmamistir/);
});
