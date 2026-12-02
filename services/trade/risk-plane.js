// Mergen OS - Trade risk duzlemi (trade-risk/1) - Faz T3. Bir emir ONERISININ gecip gecemeyecegine karar veren SAF kurallar.
// - Emir vermez, borsaya baglanmaz, anahtar okumaz, durum yazmaz. Girdi: emir onerisi + hesap durumu + sinirlar; cikti: izin/ret ve neden.
// - Gercek emir adaptoru (T2) HER emirden once bu kurallardan gecmek zorundadir; adaptor henuz YOKTUR. Canli paper motoru degismedi.
// - Fail-closed: eksik, bozuk veya bayat veri = RET. Bilinmeyen parite, kaldirac, aciga satis, vadeli = RET (yalniz spot).
// - Kill switch her seyi durdurur (satis dahil). Diger durdurmalarda yalniz riski AZALTAN emir (eldeki varligin satisi) gecebilir.
// - Devre kesiciler (gunluk zarar, en buyuk dusus, hata orani) yapiskandir: kullanici acikca sifirlamadan yeni alim acilmaz.
// - Sinirlarin tavanlari koddadir; kullanici ancak daha SIKI secebilir. Sonuc zarari sinirlar, kar garantisi vermez.
'use strict';

const VERSION = 'trade-risk/1';
// Kullanici bu tavanlari asamaz (yalniz daha siki secebilir)
const CEILINGS = Object.freeze({ maxOrderQuote: 1000, maxPositionPct: 50, maxDailyLossPct: 5, maxDrawdownPct: 20, maxOrdersPerHour: 30, maxOrdersPerDay: 200, maxDataAgeSec: 120, maxErrorsInWindow: 5, errorWindowMin: 15, maxSymbols: 5 });
const DEFAULTS = Object.freeze({ maxOrderQuote: 50, maxPositionPct: 25, maxDailyLossPct: 2, maxDrawdownPct: 10, maxOrdersPerHour: 10, maxOrdersPerDay: 50, maxDataAgeSec: 60, maxErrorsInWindow: 3, errorWindowMin: 15, minOrderQuote: 5, symbols: Object.freeze(['BTCUSDT']) });
const REASONS = Object.freeze({
  RISK_OK: 'Within limits.',
  RISK_KILL_SWITCH: 'Kill switch is on.',
  RISK_ORDER_INVALID: 'The order is missing or malformed.',
  RISK_SPOT_ONLY: 'Only spot buy and sell are allowed: no leverage, margin, futures or short selling.',
  RISK_SYMBOL_NOT_ALLOWED: 'This pair is not on the allowed list.',
  RISK_STATE_INVALID: 'Account state is missing or malformed.',
  RISK_DATA_STALE: 'Price data is too old.',
  RISK_PRICE_DEVIATION: 'The order price is too far from the last known price.',
  RISK_ORDER_TOO_SMALL: 'The order is below the minimum size.',
  RISK_ORDER_CAP: 'The order is above the per-order cap.',
  RISK_INSUFFICIENT_CASH: 'Not enough cash.',
  RISK_INSUFFICIENT_ASSET: 'Not enough of the asset to sell.',
  RISK_POSITION_CAP: 'The position would exceed the position cap.',
  RISK_RATE_LIMIT: 'Too many orders in this period.',
  RISK_DAILY_LOSS: 'Daily loss limit reached. New buys are stopped until you reset the breaker.',
  RISK_DRAWDOWN: 'Maximum drawdown reached. New buys are stopped until you reset the breaker.',
  RISK_ERROR_RATE: 'Too many errors recently. New buys are stopped until you reset the breaker.',
  RISK_BREAKER_OPEN: 'A circuit breaker is open. New buys are stopped until you reset it.',
});
const BREAKERS = Object.freeze(['RISK_DAILY_LOSS', 'RISK_DRAWDOWN', 'RISK_ERROR_RATE']);
const pos = v => typeof v === 'number' && Number.isFinite(v) && v > 0;
const nonNeg = v => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const clamp = (v, d, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

// Sinirlar: eksik -> varsayilan; tavan ustu -> tavan. Parite listesi dogrulanir.
function normalizeLimits(l = {}) {
  const syms = Array.isArray(l.symbols) ? [...new Set(l.symbols.filter(s => typeof s === 'string' && /^[A-Z0-9]{5,12}$/.test(s)))].slice(0, CEILINGS.maxSymbols) : [...DEFAULTS.symbols];
  return Object.freeze({ maxOrderQuote: clamp(l.maxOrderQuote, DEFAULTS.maxOrderQuote, DEFAULTS.minOrderQuote, CEILINGS.maxOrderQuote), maxPositionPct: clamp(l.maxPositionPct, DEFAULTS.maxPositionPct, 1, CEILINGS.maxPositionPct),
    maxDailyLossPct: clamp(l.maxDailyLossPct, DEFAULTS.maxDailyLossPct, 0.1, CEILINGS.maxDailyLossPct), maxDrawdownPct: clamp(l.maxDrawdownPct, DEFAULTS.maxDrawdownPct, 0.5, CEILINGS.maxDrawdownPct),
    maxOrdersPerHour: Math.round(clamp(l.maxOrdersPerHour, DEFAULTS.maxOrdersPerHour, 1, CEILINGS.maxOrdersPerHour)), maxOrdersPerDay: Math.round(clamp(l.maxOrdersPerDay, DEFAULTS.maxOrdersPerDay, 1, CEILINGS.maxOrdersPerDay)),
    maxDataAgeSec: clamp(l.maxDataAgeSec, DEFAULTS.maxDataAgeSec, 5, CEILINGS.maxDataAgeSec), maxErrorsInWindow: Math.round(clamp(l.maxErrorsInWindow, DEFAULTS.maxErrorsInWindow, 1, CEILINGS.maxErrorsInWindow)),
    errorWindowMin: clamp(l.errorWindowMin, DEFAULTS.errorWindowMin, 1, CEILINGS.errorWindowMin), minOrderQuote: DEFAULTS.minOrderQuote, maxPriceDeviationPct: 2, symbols: Object.freeze(syms) });
}

// Hesap durumundan devre kesiciler (saf). state: { equity, dayStartEquity, peakEquity, errorTimes:[ms], openBreakers:[kod] }
function breakers(state, limits, now) {
  const out = new Set(Array.isArray(state.openBreakers) ? state.openBreakers.filter(b => BREAKERS.includes(b)) : []);
  if (pos(state.dayStartEquity) && (state.dayStartEquity - state.equity) / state.dayStartEquity * 100 >= limits.maxDailyLossPct) out.add('RISK_DAILY_LOSS');
  if (pos(state.peakEquity) && (state.peakEquity - state.equity) / state.peakEquity * 100 >= limits.maxDrawdownPct) out.add('RISK_DRAWDOWN');
  const errs = Array.isArray(state.errorTimes) ? state.errorTimes.filter(t => Number.isFinite(t) && now - t <= limits.errorWindowMin * 60e3 && t <= now).length : 0; if (errs >= limits.maxErrorsInWindow) out.add('RISK_ERROR_RATE');
  return BREAKERS.filter(b => out.has(b));
}

// Tek emir onerisi. order: { symbol, side:'buy'|'sell', quote, price, type?, leverage?, reduceOnly? }
// state: { killSwitch, cash, positions:{SYM:adet}, equity, dayStartEquity, peakEquity, lastPrice:{SYM:{price, at}}, orderTimes:[ms], errorTimes:[ms], openBreakers:[] }
function evaluate(order, state, limits, { now = Date.now() } = {}) {
  const L = normalizeLimits(limits || {}); const deny = (code, extra = {}) => Object.freeze({ allow: false, reasonCode: code, reason: REASONS[code], version: VERSION, ...extra });
  if (!state || typeof state !== 'object' || state.killSwitch !== false) return deny(state && state.killSwitch === true ? 'RISK_KILL_SWITCH' : 'RISK_STATE_INVALID');   // kill switch durumu bilinmiyorsa da RET
  if (!order || typeof order !== 'object' || typeof order.symbol !== 'string' || !pos(order.quote) || !pos(order.price)) return deny('RISK_ORDER_INVALID');
  if ((order.side !== 'buy' && order.side !== 'sell') || (order.type !== undefined && order.type !== 'spot') || (order.leverage !== undefined && order.leverage !== 1) || order.margin === true || order.short === true) return deny('RISK_SPOT_ONLY');
  if (!L.symbols.includes(order.symbol)) return deny('RISK_SYMBOL_NOT_ALLOWED');
  if (!nonNeg(state.cash) || !pos(state.equity) || !state.positions || typeof state.positions !== 'object') return deny('RISK_STATE_INVALID');
  const lp = state.lastPrice && state.lastPrice[order.symbol]; if (!lp || !pos(lp.price) || !Number.isFinite(lp.at) || lp.at > now || (now - lp.at) / 1000 > L.maxDataAgeSec) return deny('RISK_DATA_STALE');
  if (Math.abs(order.price - lp.price) / lp.price * 100 > L.maxPriceDeviationPct) return deny('RISK_PRICE_DEVIATION');
  if (order.quote < L.minOrderQuote) return deny('RISK_ORDER_TOO_SMALL'); if (order.quote > L.maxOrderQuote) return deny('RISK_ORDER_CAP', { cap: L.maxOrderQuote });
  const times = Array.isArray(state.orderTimes) ? state.orderTimes.filter(t => Number.isFinite(t) && t <= now) : null; if (!times) return deny('RISK_STATE_INVALID');
  if (times.filter(t => now - t <= 3600e3).length >= L.maxOrdersPerHour || times.filter(t => now - t <= 86400e3).length >= L.maxOrdersPerDay) return deny('RISK_RATE_LIMIT');
  const held = nonNeg(state.positions[order.symbol]) ? state.positions[order.symbol] : 0, open = breakers(state, L, now);
  if (order.side === 'sell') {   // riski azaltan emir: devre kesici acikken de gecer
    if (order.quote / order.price > held * (1 + 1e-9)) return deny('RISK_INSUFFICIENT_ASSET');
    return Object.freeze({ allow: true, reasonCode: 'RISK_OK', reason: REASONS.RISK_OK, version: VERSION, reducesRisk: true, openBreakers: open });
  }
  if (open.length) return deny(open[0], { openBreakers: open });
  if (order.quote > state.cash) return deny('RISK_INSUFFICIENT_CASH');
  const after = (held * lp.price + order.quote) / state.equity * 100; if (after > L.maxPositionPct) return deny('RISK_POSITION_CAP', { positionPctAfter: Math.round(after * 100) / 100, cap: L.maxPositionPct });
  return Object.freeze({ allow: true, reasonCode: 'RISK_OK', reason: REASONS.RISK_OK, version: VERSION, reducesRisk: false, openBreakers: [] });
}

module.exports = { VERSION, CEILINGS, DEFAULTS, REASONS, BREAKERS, normalizeLimits, breakers, evaluate };
