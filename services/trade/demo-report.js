// Mergen OS - Paper/demo kayit raporu (trade-demo-report/1) - Faz T1. "30+ gunluk kayit var mi ve komisyon SONRASI net sonuc ne?"
// - SALT-OKUNUR: mevcut trade_orders ve trade_state kayitlarini okur; emir vermez, ayar degistirmez, borsaya baglanmaz, hicbir sey yazmaz.
// - Iki defter ayri raporlanir: 'paper' (yerel simulasyon; %0.1 komisyon kayitlarin icinde) ve 'demo' (borsanin demo ortaminda gerceklesen
//   dolumlar; komisyon kayitta yoktur, burada tahmini olarak dusulur).
// - Olcumler: net sonuc, gerceklesen kar/zarar, tahmini komisyon, acik pozisyon degeri, en buyuk dusus (emir anlarindaki degerle),
//   kazanan/kaybeden satis, strateji bazinda dokum, kayit suresi ve islem yapilan gun sayisi.
// - "Kayit sarti" yalniz SUREYI ve yeterli islemi olcer; kazanc sarti DEGILDIR. Sonuc olcumdur, yatirim tavsiyesi degildir.
'use strict';

const VERSION = 'trade-demo-report/1';
const REQUIRED = Object.freeze({ days: 30, orders: 10, activeDays: 5 });
const FEE_PCT = 0.1;
const DAY = 86400e3;
const DISCLAIMER = 'Measurement only: past results do not predict future results. This is not investment advice.';
const r2 = v => Math.round(v * 100) / 100;
const tsOf = s => { const t = Date.parse(String(s || '').replace(' ', 'T')); return Number.isFinite(t) ? t : null; };

// Tek defterin cozumlemesi (saf). orders: [{ strategy, symbol, side, qty, price, quote, ts }] artan sirada.
// feeInRecords: true -> komisyon nakit akisinin icinde (paper); false -> tahmini komisyon ayrica dusulur (demo).
function analyzeLedger(orders, { startCash, prices = {}, feeInRecords = true, feePct = FEE_PCT } = {}) {
  const fee = feePct / 100; let cash = startCash, fees = 0, realized = 0, wins = 0, losses = 0, peak = startCash, dd = 0, bad = 0; const pos = {}, cost = {}, last = {}, strat = {}, days = new Set();
  const equity = () => cash + Object.keys(pos).reduce((a, s) => a + pos[s] * (last[s] || 0), 0);
  for (const o of orders) {
    const qty = Number(o.qty), price = Number(o.price), quote = Number(o.quote), s = String(o.symbol || ''), t = tsOf(o.ts);
    if (!s || !(qty > 0) || !(price > 0) || !(quote > 0) || (o.side !== 'buy' && o.side !== 'sell')) { bad++; continue; }
    const st = strat[o.strategy || '?'] || (strat[o.strategy || '?'] = { orders: 0, buys: 0, sells: 0, realizedPnl: 0, fees: 0 }); st.orders++; last[s] = price; if (t !== null) days.add(Math.floor(t / DAY));
    if (o.side === 'buy') { const f = quote * fee; cash -= quote + (feeInRecords ? 0 : f); pos[s] = (pos[s] || 0) + qty; cost[s] = (cost[s] || 0) + quote + (feeInRecords ? 0 : f); fees += f; st.fees += f; st.buys++; }
    else { const have = pos[s] || 0, q = Math.min(have, qty); if (!(q > 0)) { bad++; continue; } const avg = (cost[s] || 0) / have, gross = feeInRecords ? quote / (1 - fee) : quote, f = gross * fee, got = (feeInRecords ? quote : quote - f) * (q / qty), pnl = got - q * avg;
      cash += got; pos[s] = have - q; cost[s] = Math.max(0, (cost[s] || 0) - q * avg); if (pos[s] < 1e-12) { pos[s] = 0; cost[s] = 0; } fees += f; st.fees += f; realized += pnl; st.realizedPnl += pnl; st.sells++; if (pnl > 0) wins++; else losses++; }
    const eq = equity(); if (eq > peak) peak = eq; const d = peak > 0 ? (peak - eq) / peak * 100 : 0; if (d > dd) dd = d;
  }
  for (const s of Object.keys(pos)) if (Number(prices[s]) > 0) last[s] = Number(prices[s]);   // guncel fiyat verildiyse acik pozisyon onunla degerlenir
  const end = equity(), open = Object.keys(pos).filter(s => pos[s] > 0).map(s => ({ symbol: s, qty: +pos[s].toFixed(8), avgCost: r2(cost[s] / pos[s]), markPrice: last[s], value: r2(pos[s] * last[s]), unrealizedPnl: r2(pos[s] * last[s] - cost[s]) }));
  { const d = peak > 0 ? (peak - end) / peak * 100 : 0; if (d > dd) dd = d; }
  return { orders: orders.length - bad, ignoredRecords: bad, startCash: r2(startCash), endEquity: r2(end), netPnl: r2(end - startCash), netReturnPct: r2((end / startCash - 1) * 100), realizedPnl: r2(realized), unrealizedPnl: r2(open.reduce((a, o) => a + o.unrealizedPnl, 0)),
    estimatedFees: r2(fees), feeBasis: feeInRecords ? 'included_in_records' : 'estimated_and_deducted', maxDrawdownPct: r2(dd), winningSells: wins, losingSells: losses, activeDays: days.size, openPositions: open,
    byStrategy: Object.fromEntries(Object.entries(strat).map(([k, v]) => [k, { orders: v.orders, buys: v.buys, sells: v.sells, realizedPnl: r2(v.realizedPnl), estimatedFees: r2(v.fees) }])) };
}

// Tam rapor (saf): girdi okunmus kayitlardir.
function build({ orders = [], startCash = 1000, paperSince = null, prices = {}, liveMode = false } = {}, { now = new Date() } = {}) {
  const sorted = orders.filter(o => o && tsOf(o.ts) !== null).sort((a, b) => tsOf(a.ts) - tsOf(b.ts) || (a.id || 0) - (b.id || 0)); const t = now.getTime();
  const first = sorted.length ? tsOf(sorted[0].ts) : null, since = Number.isFinite(paperSince) && paperSince > 0 ? paperSince : first;
  const days = since ? Math.max(0, Math.floor((t - since) / DAY)) : 0; const ledgers = {};
  for (const mode of ['paper', 'demo']) { const rows = sorted.filter(o => o.mode === mode); if (rows.length) ledgers[mode] = analyzeLedger(rows, { startCash, prices, feeInRecords: mode === 'paper' }); }
  const main = ledgers.demo || ledgers.paper || null; const activeDays = main ? main.activeDays : 0, count = main ? main.orders : 0;
  const missing = []; if (days < REQUIRED.days) missing.push(`${REQUIRED.days - days} more day(s) of record`); if (count < REQUIRED.orders) missing.push(`${REQUIRED.orders - count} more order(s)`); if (activeDays < REQUIRED.activeDays) missing.push(`${REQUIRED.activeDays - activeDays} more day(s) with trades`);
  return { version: VERSION, generatedAt: now.toISOString(), recordSince: since ? new Date(since).toISOString() : null, daysOfRecord: days, basis: ledgers.demo ? 'demo' : ledgers.paper ? 'paper' : 'none', ledgers,
    recordRequirement: { required: { ...REQUIRED }, met: missing.length === 0, missing, note: 'This checks the length and activity of the record only. It is not a profit requirement and not a recommendation to trade.' },
    netPositive: main ? main.netPnl > 0 : null, liveExecution: 'not_implemented', liveModeFlag: liveMode === true,
    notes: [ledgers.demo && ledgers.paper ? 'Both ledgers are shown: "paper" is the local simulation, "demo" is what the exchange demo environment actually filled.' : null, ledgers.demo ? 'Demo fills do not include fees in the records; an estimated ' + FEE_PCT + '% per order is deducted here.' : null,
      'Drawdown is measured at order times only, so the real intraday drawdown can be larger.', Object.keys(prices).length ? null : 'Open positions are valued at the last recorded order price, not the current market price.', sorted.length ? null : 'No orders recorded yet.'].filter(Boolean), disclaimer: DISCLAIMER };
}

// ---- Okuyucu (salt-okunur). Testte io enjekte edilir.
function dbIo() {
  const { db } = require('../core/db'); const state = k => { try { const r = db.prepare('SELECT v FROM trade_state WHERE k=?').get(k); return r ? JSON.parse(r.v) : null; } catch (e) { return null; } };
  return { orders: () => { try { return db.prepare('SELECT id, mode, strategy, symbol, side, qty, price, quote, ts FROM trade_orders ORDER BY id').all(); } catch (e) { return []; } }, paperSince: () => state('paperSince'), cfg: () => state('cfg') || {} };
}
let injected = null; function useIo(io) { injected = io; }
function report({ prices } = {}, { now = new Date(), io = null } = {}) {
  const src = io || injected || dbIo(); const cfg = src.cfg() || {};
  return build({ orders: src.orders() || [], startCash: Number(cfg.startCash) > 0 ? Number(cfg.startCash) : 1000, paperSince: src.paperSince(), prices: prices && typeof prices === 'object' ? prices : {}, liveMode: cfg.mode === 'live' }, { now });
}

const TOOL = { name: 'trade_demo_report', risk: 'read', description: 'Paper/demo trade kaydinin raporu: kayit kac gunluk, komisyon SONRASI net sonuc, gerceklesen kar/zarar, en buyuk dusus, strateji bazinda dokum ve "30+ gun kayit" sartinin karsilanip karsilanmadigi. Yalniz mevcut kayitlari okur; emir vermez. Sonuc olcumdur, yatirim tavsiyesi degildir; kullaniciya uyarisiyla aktar.',
  parameters: { type: 'object', properties: {} }, run: () => report() };

module.exports = { VERSION, REQUIRED, FEE_PCT, DISCLAIMER, analyzeLedger, build, report, useIo, TOOL };
