// Mergen OS - Geri test motoru (backtest/1) - Faz T0. "Bu strateji gecmiste KOMISYON ve KAYMA sonrasi kazandirdi mi?" sorusunun yaniti.
// - SAF hesap: emir vermez, borsaya baglanmaz, hesap/anahtar kullanmaz, DB'ye yazmaz. Veri yukleyici yalniz HERKESE ACIK gecmis fiyat
//   verisini okur (mevcut trade_backtest ile ayni kaynak); kimlik bilgisi gondermez.
// - Stratejiler canli motordaki (services/trader.js tick) kurallari izler: grid, dca, momentum. Canli motor degismez.
// - Maliyetler: her emirde komisyon (varsayilan %0.1) ve kayma (varsayilan %0.05; alista pahali, satista ucuz fiyat).
// - Risk kurallari: pozisyon tavani ve gunluk zarar siniri (asilirsa o gun islem durur).
// - Egitim/sinama ayrimi (walk-forward): parametre yalniz egitim diliminde secilir, sonuc HIC GORULMEMIS sinama diliminde olculur.
//   Asiri uyum farki (egitim getirisi - sinama getirisi) raporlanir.
// - Sonuc bir OLCUMDUR: yatirim tavsiyesi degildir, gelecegi garanti etmez. Karar kodlari yalniz olculeni adlandirir.
'use strict';

const VERSION = 'backtest/1';
const STRATEGIES = Object.freeze(['grid', 'dca', 'momentum']);
const INTERVALS = Object.freeze({ '1m': 60e3, '5m': 300e3, '15m': 900e3, '1h': 3600e3 });
const DEFAULTS = Object.freeze({ startCash: 1000, feePct: 0.1, slippagePct: 0.05, minOrder: 5, maxPositionPct: 50, maxDailyLossPct: 3,
  gridPct: 1.0, orderQuote: 50, dcaEveryHours: 24, dcaQuote: 20, momentumLookback: 30 });
const LIMITS = Object.freeze({ minCandles: 200, maxCandles: 300000, daysMin: 3, daysMax: 180, foldsMin: 2, foldsMax: 8, minTestCandles: 50, feeMax: 2, slipMax: 2 });
const PARAM_GRID = Object.freeze({ grid: Object.freeze([0.5, 1, 1.5, 2, 3].map(v => ({ gridPct: v }))), momentum: Object.freeze([20, 30, 60, 120].map(v => ({ momentumLookback: v }))), dca: Object.freeze([12, 24, 48].map(v => ({ dcaEveryHours: v }))) });
const VERDICTS = Object.freeze({
  INSUFFICIENT_DATA: 'Not enough data to measure.',
  OOS_NEGATIVE: 'Lost money on unseen data after fees and slippage.',
  OOS_POSITIVE_BELOW_HOLD: 'Made money on unseen data, but less than simply holding.',
  OOS_POSITIVE_BEATS_HOLD: 'Made money on unseen data and more than simply holding, in this period.',
});
const DISCLAIMER = 'Measurement only: past results do not predict future results. This is not investment advice.';
const fail = (code, msg) => Object.assign(new Error(code + ': ' + msg), { code, backtest: true });
const r2 = v => Math.round(v * 100) / 100;
const num = (v, d, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

function normalize(strategy, params = {}) {
  if (!STRATEGIES.includes(strategy)) throw fail('BT_STRATEGY_UNKNOWN', 'Unknown strategy.');
  return { strategy, startCash: num(params.startCash, DEFAULTS.startCash, 50, 1e7), feePct: num(params.feePct, DEFAULTS.feePct, 0, LIMITS.feeMax), slippagePct: num(params.slippagePct, DEFAULTS.slippagePct, 0, LIMITS.slipMax),
    minOrder: DEFAULTS.minOrder, maxPositionPct: num(params.maxPositionPct, DEFAULTS.maxPositionPct, 1, 100), maxDailyLossPct: num(params.maxDailyLossPct, DEFAULTS.maxDailyLossPct, 0.1, 100),
    gridPct: num(params.gridPct, DEFAULTS.gridPct, 0.1, 20), orderQuote: num(params.orderQuote, DEFAULTS.orderQuote, 5, 1e6), dcaEveryHours: num(params.dcaEveryHours, DEFAULTS.dcaEveryHours, 1, 24 * 30), dcaQuote: num(params.dcaQuote, DEFAULTS.dcaQuote, 5, 1e6),
    momentumLookback: Math.round(num(params.momentumLookback, DEFAULTS.momentumLookback, 2, 2000)) };
}
// Mum dogrulama: [{ t: ms, c: kapanis }] artan zaman, pozitif fiyat
function checkCandles(candles, min = LIMITS.minCandles) {
  if (!Array.isArray(candles) || candles.length < min) throw fail('BT_DATA_INSUFFICIENT', 'Not enough price history.');
  if (candles.length > LIMITS.maxCandles) throw fail('BT_DATA_TOO_LARGE', 'Too much data for one run.');
  let prev = -Infinity; for (const k of candles) { if (!k || !Number.isFinite(k.t) || !Number.isFinite(k.c) || k.c <= 0 || k.t <= prev) throw fail('BT_DATA_INVALID', 'Price history is not valid.'); prev = k.t; }
  return candles;
}

// ---- Simulasyon (saf). Donus: olcumler; emir listesi yalniz ozet olarak.
function simulate(candles, strategy, params = {}, { check = true } = {}) {
  const P = normalize(strategy, params); if (check) checkCandles(candles, 2);
  const fee = P.feePct / 100, slip = P.slippagePct / 100; let cash = P.startCash, pos = 0, cost = 0, fees = 0, slipCost = 0, buys = 0, sells = 0, wins = 0, losses = 0, realized = 0, skipped = 0;
  let peak = P.startCash, dd = 0, ref = candles[0].c, lastDca = -Infinity, halts = 0, haltedDay = null, dayKey = null, dayStart = P.startCash, inPos = 0; const hist = [];
  const buy = (quote, p) => { quote = Math.min(quote, cash); if (quote < P.minOrder) { skipped++; return false; } const eq = cash + pos * p; if ((pos * p + quote) / eq * 100 > P.maxPositionPct) { skipped++; return false; }
    const px = p * (1 + slip), f = quote * fee, qty = (quote - f) / px; cash -= quote; pos += qty; cost += quote; fees += f; slipCost += qty * (px - p); buys++; return true; };
  const sell = (qty, p, { force = false } = {}) => { qty = Math.min(pos, qty); if (qty * p < P.minOrder) { skipped++; return false; } const avg = pos > 0 ? cost / pos : 0; if (!force && p < avg * 1.002) { skipped++; return false; }   // maliyetin altinda satma (canli motordaki kural)
    const px = p * (1 - slip), gross = qty * px, f = gross * fee, got = gross - f, pnl = got - qty * avg; cash += got; pos -= qty; cost = Math.max(0, cost - qty * avg); fees += f; slipCost += qty * (p - px); realized += pnl; sells++; if (pnl > 0) wins++; else losses++; if (pos < 1e-12) { pos = 0; cost = 0; } return true; };
  for (const k of candles) {
    const p = k.c, day = Math.floor(k.t / 86400e3); if (day !== dayKey) { dayKey = day; dayStart = cash + pos * p; }
    hist.push(p); if (hist.length > P.momentumLookback + 1) hist.shift();
    const eq0 = cash + pos * p;
    if (haltedDay !== day && dayStart > 0 && (dayStart - eq0) / dayStart * 100 >= P.maxDailyLossPct) { haltedDay = day; halts++; }
    if (haltedDay !== day) {
      if (P.strategy === 'grid') { const ch = (p - ref) / ref * 100; if (ch <= -P.gridPct) { buy(P.orderQuote, p); ref = p; } else if (ch >= P.gridPct) { sell(P.orderQuote / p, p); ref = p; } }
      else if (P.strategy === 'dca') { if (k.t - lastDca >= P.dcaEveryHours * 3600e3) { if (buy(P.dcaQuote, p)) lastDca = k.t; } }
      else if (hist.length > P.momentumLookback) { const w = hist.slice(-P.momentumLookback - 1, -1), avg = w.reduce((a, b) => a + b, 0) / w.length; if (p > avg * 1.005 && pos === 0) buy(P.orderQuote * 2, p); else if (p < avg * 0.995 && pos > 0) sell(pos, p, { force: true }); }
    }
    const eq = cash + pos * p; if (eq > peak) peak = eq; const d = (peak - eq) / peak * 100; if (d > dd) dd = d; if (pos > 0) inPos++;
  }
  const first = candles[0].c, last = candles[candles.length - 1].c, endEq = cash + pos * last;
  // Kiyas: basta al ve tut (ayni komisyon ve kayma ile tek alis; sonda piyasa degeri)
  const holdQty = (P.startCash * (1 - fee)) / (first * (1 + slip)), holdEq = holdQty * last;
  return { strategy: P.strategy, params: paramView(P), candles: candles.length, from: new Date(candles[0].t).toISOString(), to: new Date(candles[candles.length - 1].t).toISOString(),
    endEquity: r2(endEq), netReturnPct: r2((endEq / P.startCash - 1) * 100), buyHoldPct: r2((holdEq / P.startCash - 1) * 100), maxDrawdownPct: r2(dd), trades: buys + sells, buys, sells, skippedOrders: skipped,
    feesPaid: r2(fees), slippageCost: r2(slipCost), realizedPnl: r2(realized), winningSells: wins, losingSells: losses, openPositionValue: r2(pos * last), exposurePct: r2(inPos / candles.length * 100), dailyLossHalts: halts };
}
const paramView = P => ({ feePct: P.feePct, slippagePct: P.slippagePct, maxPositionPct: P.maxPositionPct, maxDailyLossPct: P.maxDailyLossPct, startCash: P.startCash,
  ...(P.strategy === 'grid' ? { gridPct: P.gridPct, orderQuote: P.orderQuote } : P.strategy === 'dca' ? { dcaEveryHours: P.dcaEveryHours, dcaQuote: P.dcaQuote } : { momentumLookback: P.momentumLookback, orderQuote: P.orderQuote }) });

// Egitim diliminde parametre secimi: getiri / (1 + en buyuk dusus) puani; esitlikte ilk aday (deterministik)
function pickParams(train, strategy, base, grid = PARAM_GRID[strategy]) {
  let best = null; for (const g of grid) { const r = simulate(train, strategy, { ...base, ...g }, { check: false }); const score = r.netReturnPct / (1 + r.maxDrawdownPct); if (!best || score > best.score) best = { params: g, score, result: r }; }
  return best;
}
// ---- Walk-forward (saf): ardisik katlar; her katta egitim -> parametre, sinama -> olcum. Sinama dilimleri birbiriyle ortusmez.
function walkForward(candles, strategy, base = {}, { folds = 4, trainRatio = 0.7, grid } = {}) {
  normalize(strategy, base); checkCandles(candles); folds = Math.round(num(folds, 4, LIMITS.foldsMin, LIMITS.foldsMax)); trainRatio = num(trainRatio, 0.7, 0.5, 0.9);
  const size = Math.floor(candles.length / folds); const out = [];
  for (let i = 0; i < folds; i++) { const seg = candles.slice(i * size, i === folds - 1 ? candles.length : (i + 1) * size), cut = Math.floor(seg.length * trainRatio), train = seg.slice(0, cut), test = seg.slice(cut);
    if (train.length < LIMITS.minTestCandles || test.length < LIMITS.minTestCandles) continue;
    const pick = pickParams(train, strategy, base, grid); const oos = simulate(test, strategy, { ...base, ...pick.params }, { check: false });
    out.push({ fold: i + 1, chosen: pick.params, train: { from: pick.result.from, to: pick.result.to, netReturnPct: pick.result.netReturnPct, maxDrawdownPct: pick.result.maxDrawdownPct },
      test: { from: oos.from, to: oos.to, netReturnPct: oos.netReturnPct, buyHoldPct: oos.buyHoldPct, maxDrawdownPct: oos.maxDrawdownPct, trades: oos.trades, feesPaid: oos.feesPaid, dailyLossHalts: oos.dailyLossHalts } }); }
  if (!out.length) return { version: VERSION, strategy, folds: [], verdict: 'INSUFFICIENT_DATA', verdictText: VERDICTS.INSUFFICIENT_DATA, disclaimer: DISCLAIMER };
  const comp = k => r2((out.reduce((a, f) => a * (1 + f.test[k] / 100), 1) - 1) * 100), mean = fn => r2(out.reduce((a, f) => a + fn(f), 0) / out.length);
  const oosNet = comp('netReturnPct'), oosHold = comp('buyHoldPct'), trades = out.reduce((a, f) => a + f.test.trades, 0);
  const verdict = trades === 0 ? 'INSUFFICIENT_DATA' : oosNet <= 0 ? 'OOS_NEGATIVE' : oosNet > oosHold ? 'OOS_POSITIVE_BEATS_HOLD' : 'OOS_POSITIVE_BELOW_HOLD';
  return { version: VERSION, strategy, folds: out, summary: { foldsMeasured: out.length, foldsPositive: out.filter(f => f.test.netReturnPct > 0).length, outOfSampleNetReturnPct: oosNet, outOfSampleBuyHoldPct: oosHold, worstTestDrawdownPct: Math.max(...out.map(f => f.test.maxDrawdownPct)),
    testTrades: trades, testFeesPaid: r2(out.reduce((a, f) => a + f.test.feesPaid, 0)), meanTrainReturnPct: mean(f => f.train.netReturnPct), meanTestReturnPct: mean(f => f.test.netReturnPct), overfitGapPct: r2(mean(f => f.train.netReturnPct) - mean(f => f.test.netReturnPct)) },
    verdict, verdictText: VERDICTS[verdict], disclaimer: DISCLAIMER };
}

// ---- Veri yukleyici: herkese acik gecmis mum verisi (kimlik bilgisi yok). deps.fetch yalniz testte.
async function loadCandles({ symbol = 'BTCUSDT', interval = '5m', days = 30 } = {}, deps = {}) {
  if (typeof symbol !== 'string' || !/^[A-Z0-9]{5,12}$/.test(symbol)) throw fail('BT_SYMBOL_INVALID', 'The symbol is not valid.'); if (!INTERVALS[interval]) throw fail('BT_INTERVAL_INVALID', 'The interval is not valid.');
  days = Math.round(num(days, 30, LIMITS.daysMin, LIMITS.daysMax)); const step = INTERVALS[interval], end = (deps.now || Date.now)(), want = Math.ceil(days * 86400e3 / step);
  if (want > LIMITS.maxCandles) throw fail('BT_DATA_TOO_LARGE', 'Choose fewer days or a longer interval.');
  const f = deps.fetch || fetch; let t = end - days * 86400e3; const out = []; let guard = Math.ceil(want / 1000) + 3;
  while (t < end && guard-- > 0) {
    const r = await f(`https://data-api.binance.vision/api/v3/klines?symbol=${symbol}&interval=${interval}&startTime=${t}&limit=1000`, { signal: AbortSignal.timeout(15000) });
    const d = await r.json(); if (!Array.isArray(d) || !d.length) break;
    for (const k of d) { const ts = Number(k[0]), c = Number(k[4]); if (Number.isFinite(ts) && Number.isFinite(c) && c > 0 && ts < end && (!out.length || ts > out[out.length - 1].t)) out.push({ t: ts, c }); }
    const next = Number(d[d.length - 1][0]) + step; if (!(next > t)) break; t = next;
  }
  return checkCandles(out);
}
// Tam rapor: tum donem + walk-forward. Arac govdesi bunu cagirir.
async function report({ strategy = 'grid', symbol = 'BTCUSDT', interval = '5m', days = 30, folds = 4, ...params } = {}, deps = {}) {
  normalize(strategy, params); const candles = deps.candles ? checkCandles(deps.candles) : await loadCandles({ symbol, interval, days }, deps);
  const full = simulate(candles, strategy, params, { check: false }), wf = walkForward(candles, strategy, params, { folds });
  return { version: VERSION, symbol, interval, days: r2((candles[candles.length - 1].t - candles[0].t) / 86400e3), fullPeriod: full, walkForward: { folds: wf.folds, summary: wf.summary || null }, verdict: wf.verdict, verdictText: wf.verdictText,
    notes: ['Costs included: fee ' + full.params.feePct + '% and slippage ' + full.params.slippagePct + '% per order.', 'The full-period result uses the given parameters; the walk-forward result picks parameters on training data and measures on unseen data.',
      interval === '1m' ? 'The live engine also checks the price once a minute.' : 'The live engine checks the price once a minute; a ' + interval + ' interval is an approximation.', 'No orders were placed.'], disclaimer: DISCLAIMER };
}

const TOOL = { name: 'trade_backtest_report', risk: 'read', description: 'Bir stratejiyi (grid, dca, momentum) gecmis herkese acik fiyat verisiyle KOMISYON ve KAYMA dahil olcer; egitim/sinama ayrimi (walk-forward) ile gorulmemis veride sonucu ve "al-tut" kiyasini verir. Emir vermez. Sonuc olcumdur, yatirim tavsiyesi degildir; kullaniciya aynen ve uyarisiyla aktar.',
  parameters: { type: 'object', properties: { strategy: { type: 'string', enum: [...STRATEGIES] }, symbol: { type: 'string' }, interval: { type: 'string', enum: Object.keys(INTERVALS) }, days: { type: 'number' }, folds: { type: 'number' }, gridPct: { type: 'number' }, orderQuote: { type: 'number' }, dcaEveryHours: { type: 'number' }, dcaQuote: { type: 'number' }, momentumLookback: { type: 'number' }, feePct: { type: 'number' }, slippagePct: { type: 'number' } } },
  run: a => report(a || {}) };

module.exports = { VERSION, STRATEGIES, INTERVALS, DEFAULTS, LIMITS, PARAM_GRID, VERDICTS, DISCLAIMER, normalize, checkCandles, simulate, pickParams, walkForward, loadCandles, report, TOOL };
