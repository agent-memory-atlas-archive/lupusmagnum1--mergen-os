// Mergen OS - Paper Trading Analyst (Faz 5). YALNIZCA OKUR: trade_orders ve trade_state (paper portfoy) uzerinden analiz.
// Emir vermez, trader.order/goLive/setMode CAGIRMAZ, borsa API'sine baglanmaz, ozel anahtar kullanmaz.
// "What-if" senaryolari yerel olarak gecmis emirler uzerinde simule edilir; sonuclar paper_trades'e (yalnizca analiz kaydi) yazilir.
const { db } = require('../core/db');
db.exec(`CREATE TABLE IF NOT EXISTS paper_trades (id INTEGER PRIMARY KEY, kind TEXT, payload TEXT, ts TEXT DEFAULT (datetime('now','localtime')))`);
const all = (sql, ...a) => { try { return db.prepare(sql).all(...a); } catch (e) { return []; } };
const kv = k => { try { const r = db.prepare('SELECT v FROM trade_state WHERE k=?').get(k); return r ? JSON.parse(r.v) : null; } catch (e) { return null; } };

// Saf analiz: FIFO ile gerceklesen kar/zarar, kazanma orani, maks dusus
function analyzeOrders(orders) {
  const lots = {}; const closed = []; let eq = 0, peak = 0, maxDD = 0;
  for (const o of orders) {
    const s = o.symbol; lots[s] = lots[s] || [];
    if (o.side === 'buy') lots[s].push({ qty: o.qty, price: o.price });
    else if (o.side === 'sell') { let q = o.qty; while (q > 1e-12 && lots[s].length) { const l = lots[s][0]; const take = Math.min(q, l.qty); const pnl = (o.price - l.price) * take; closed.push(pnl); eq += pnl; peak = Math.max(peak, eq); maxDD = Math.max(maxDD, peak - eq); l.qty -= take; q -= take; if (l.qty <= 1e-12) lots[s].shift(); } }
  }
  const wins = closed.filter(x => x > 0).length; const openQty = Object.fromEntries(Object.entries(lots).map(([s, l]) => [s, +l.reduce((a, x) => a + x.qty, 0).toFixed(8)]));
  return { trades: orders.length, closedLots: closed.length, realizedPnl: +closed.reduce((a, x) => a + x, 0).toFixed(2), winRate: closed.length ? +(wins / closed.length).toFixed(3) : null, maxDrawdown: +maxDD.toFixed(2), openQty };
}

function report({ record = false } = {}) {
  const cfg = kv('cfg') || {}; const pf = kv('portfolio');
  const orders = all('SELECT mode, strategy, symbol, side, qty, price, quote, ts FROM trade_orders ORDER BY id');
  const paper = orders.filter(o => o.mode !== 'live');
  const a = analyzeOrders(paper);
  const res = { readOnly: true, ordersPlaced: 0, mode: cfg.mode || null, engineEnabled: !!cfg.enabled, strategy: cfg.strategy && cfg.strategy.name || null,
    portfolio: pf ? { cash: pf.cash, positions: pf.pos } : { data: 'veri bagli degil' }, analysis: paper.length ? a : { data: 'veri bagli degil' },
    risk: 'Paper/demo simulasyon. Gercek para, emir veya ozel anahtar islemi YOKTUR. Gecmis performans gelecegi garanti etmez.' };
  if (record) { try { db.prepare("INSERT INTO paper_trades(kind,payload) VALUES ('analysis',?)").run(JSON.stringify(res)); } catch (e) {} }
  return res;
}
// What-if: ayni emirleri farkli komisyonla yeniden hesapla (yalnizca yerel aritmetik)
function whatIf({ feePct = 0.1 } = {}) {
  const orders = all("SELECT symbol, side, qty, price FROM trade_orders WHERE mode != 'live' ORDER BY id");
  const adj = orders.map(o => ({ ...o, price: o.side === 'buy' ? o.price * (1 + feePct / 100) : o.price * (1 - feePct / 100) }));
  return { feePct, base: analyzeOrders(orders), withFees: analyzeOrders(adj), ordersPlaced: 0 };
}
module.exports = { analyzeOrders, report, whatIf };
