// Mergen OS - Trade motoru. Varsayilan: PAPER (sanal para). Gercek mod sadece API anahtari + kullanici onayi + limitlerle.
// Stratejiler: grid (aralik al-sat), dca (duzenli alim), momentum (trend takibi). Veri: Binance herkese acik fiyat.
const { db, audit } = require('./core/db');

db.exec(`
CREATE TABLE IF NOT EXISTS trade_state (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS trade_orders (id INTEGER PRIMARY KEY, mode TEXT, strategy TEXT, symbol TEXT, side TEXT, qty REAL, price REAL, quote REAL, note TEXT, ts TEXT DEFAULT (datetime('now','localtime')));
`);
const get = (k, d) => { const r = db.prepare('SELECT v FROM trade_state WHERE k=?').get(k); return r ? JSON.parse(r.v) : d; };
const put = (k, v) => db.prepare('INSERT OR REPLACE INTO trade_state(k,v) VALUES (?,?)').run(k, JSON.stringify(v));

const DEFAULTS = {
  mode: 'paper', enabled: false, quote: 'USDT', startCash: 1000,
  strategy: { name: 'grid', symbol: 'BTCUSDT', gridPct: 1.0, orderQuote: 50, dcaEveryHours: 24, dcaQuote: 20, momentumLookback: 30 },
  risk: { maxDailyLossPct: 3, maxPositionPct: 50, killSwitch: false },
};

async function price(symbol) {
  const r = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${symbol}`, { signal: AbortSignal.timeout(8000) });
  const j = await r.json(); if (!j.price) throw new Error(j.msg || 'fiyat yok'); return Number(j.price);
}

class Trader {
  constructor({ eventBus }) {
    this.eventBus = eventBus;
    this.cfg = { ...DEFAULTS, ...get('cfg', {}) };
    this.cfg.strategy = { ...DEFAULTS.strategy, ...(this.cfg.strategy || {}) };
    this.cfg.risk = { ...DEFAULTS.risk, ...(this.cfg.risk || {}) };
    this.pf = get('portfolio', null) || { cash: this.cfg.startCash, pos: {} };
    this.pf.cost = this.pf.cost || {}; this.pf.realized = this.pf.realized || 0;
    this.hist = get('hist', []);
  }
  save() { put('cfg', this.cfg); put('portfolio', this.pf); }
  log(m) { this.eventBus.emit('system:log', { message: '[TRADE] ' + m }); }

  start() { if (require('./core/safety').blocked('trade motoru')) return; this.timer = setInterval(() => this.tick().catch(e => this.log('hata: ' + e.message)), 60000); setTimeout(() => this.tick().catch(() => {}), 8000); }
  stop() { clearInterval(this.timer); }

  equity(p) { const s = this.cfg.strategy.symbol; return this.pf.cash + (this.pf.pos[s] || 0) * p; }
  dayStartEquity(p) { const today = new Date().toDateString(); const d = get('dayStart', null); if (!d || d.day !== today) { const v = { day: today, eq: this.equity(p) }; put('dayStart', v); return v.eq; } return d.eq; }

  order(side, quoteAmt, p, note) {
    if (!require('./core/safety').sideEffectAllowed('trade emri (paper/demo/live)')) return null;
    const s = this.cfg.strategy.symbol;
    // Onayli paper oturumu etkinse daha siki sinirlar eklenir; oturum yoksa davranis degismez.
    const AG = require('./activation-tools'); const gate = AG.orderGate(s); if (!gate.allowed) { this.log('Paper oturumu: emir atlandi (' + gate.reason + ')'); return null; } const risk = AG.effectiveRisk(this.cfg.risk);
    if (this.cfg.mode === 'live') { this.log('GERCEK mod henuz etkin degil: emir paper olarak kaydedildi.'); }
    if (side === 'buy' && this.newsRisk && this.newsRisk.level === 'high' && !/stop/.test(note || '')) { this.log('Haber riski yuksek (' + this.newsRisk.reason + '), alim atlandi.'); return null; }
    if (side === 'buy') {
      quoteAmt = Math.min(quoteAmt, this.pf.cash); if (quoteAmt < 5) return null;
      const posVal = (this.pf.pos[s] || 0) * p; const eq = this.equity(p);
      if ((posVal + quoteAmt) / eq * 100 > risk.maxPositionPct) return null;
      const qty = quoteAmt / p * 0.999; this.pf.cash -= quoteAmt; this.pf.pos[s] = (this.pf.pos[s] || 0) + qty; this.pf.cost[s] = (this.pf.cost[s] || 0) + quoteAmt;
      db.prepare('INSERT INTO trade_orders(mode,strategy,symbol,side,qty,price,quote,note) VALUES (?,?,?,?,?,?,?,?)').run('paper', this.cfg.strategy.name, s, 'buy', qty, p, quoteAmt, note || '');
      this.log(`AL ${qty.toFixed(6)} ${s} @ ${p} (${quoteAmt.toFixed(2)} ${this.cfg.quote})`);
      this.demoOrder('buy', s, qty, quoteAmt); AG.recordOrder();
    } else {
      const have = this.pf.pos[s] || 0; let qty = Math.min(have, quoteAmt / p); if (qty * p < 5) return null;
      const avg = have > 0 ? (this.pf.cost[s] || 0) / have : 0;
      if (!/stop|momentum/.test(note || '') && p < avg * 1.002) return null; // maliyetin altinda satma (komisyon dahil)
      const got = qty * p * 0.999; this.pf.cash += got; this.pf.pos[s] = have - qty; this.pf.cost[s] = Math.max(0, (this.pf.cost[s] || 0) - qty * avg); this.pf.realized += got - qty * avg;
      db.prepare('INSERT INTO trade_orders(mode,strategy,symbol,side,qty,price,quote,note) VALUES (?,?,?,?,?,?,?,?)').run('paper', this.cfg.strategy.name, s, 'sell', qty, p, got, note || '');
      this.log(`SAT ${qty.toFixed(6)} ${s} @ ${p}`);
      this.demoOrder('sell', s, qty); AG.recordOrder();
    }
    this.save(); return true;
  }

  // ---- Binance Demo Trading (gercek emir defteri, sanal bakiye) - ccxt
  demoReady() { return !!(process.env.BINANCE_DEMO_API_KEY && process.env.BINANCE_DEMO_API_SECRET); }
  demoEx() {
    if (this._ex) return this._ex;
    const ccxt = require('ccxt');
    const ex = new ccxt.binance({ apiKey: process.env.BINANCE_DEMO_API_KEY, secret: process.env.BINANCE_DEMO_API_SECRET, enableRateLimit: true, options: { defaultType: 'spot' } });
    if (typeof ex.enableDemoTrading === 'function') ex.enableDemoTrading(true); else ex.setSandboxMode(true);
    return (this._ex = ex);
  }
  ccxtSym(s) { const q = this.cfg.quote || 'USDT'; return s.endsWith(q) ? s.slice(0, -q.length) + '/' + q : s; }
  async demoOrder(side, s, qty, quoteAmt) {
    if (this.cfg.mode !== 'demo' || !this.demoReady()) return;
    try {
      const ex = this.demoEx(); const sym = this.ccxtSym(s);
      const o = side === 'buy' && quoteAmt ? await ex.createMarketBuyOrderWithCost(sym, quoteAmt) : await ex.createOrder(sym, 'market', side, Number(ex.amountToPrecision(sym, qty)));
      db.prepare('INSERT INTO trade_orders(mode,strategy,symbol,side,qty,price,quote,note) VALUES (?,?,?,?,?,?,?,?)').run('demo', this.cfg.strategy.name, s, side, o.filled || qty, o.average || o.price || 0, o.cost || quoteAmt || 0, 'binance-demo #' + o.id);
      this.log(`DEMO ${side === 'buy' ? 'AL' : 'SAT'} dolduruldu: ${sym} ${o.filled || ''} @ ${o.average || ''}`);
    } catch (e) { this.log('Demo emir hatasi: ' + e.message.slice(0, 160)); }
  }
  async demoBalance() {
    if (!this.demoReady()) return { ready: false, note: 'BINANCE_DEMO_API_KEY / BINANCE_DEMO_API_SECRET yok (demo.binance.com > API Management).' };
    const b = await this.demoEx().fetchBalance(); const base = this.cfg.strategy.symbol.replace(this.cfg.quote, '');
    return { ready: true, [this.cfg.quote]: b.total[this.cfg.quote] || 0, [base]: b.total[base] || 0 };
  }
  setMode(mode) {
    if (!['paper', 'demo'].includes(mode)) throw new Error('Bu arac sadece paper/demo; gercek mod icin trade_go_live.');
    if (mode === 'demo' && !this.demoReady()) throw new Error('Demo anahtarlari yok. demo.binance.com uzerinden API anahtari olusturup vault/.env e BINANCE_DEMO_API_KEY ve BINANCE_DEMO_API_SECRET ekle.');
    this.cfg.mode = mode; this._ex = null; if (mode === 'demo' && !get('demoSince', null)) put('demoSince', Date.now()); this.save(); audit('user', 'trade:mode', mode); this.log('Mod: ' + mode.toUpperCase()); return this.cfg.mode;
  }
  // Haber riski: son basliklarda sert negatif kelimeler varsa alimlari durdurur (satislar ve stop'lar devam eder).
  async refreshNews() {
    if (!this.headlines) return;
    try {
      const hs = await this.headlines(); const txt = hs.map(h => h.title || h).join(' \n ').toLowerCase();
      const bad = ['hack', 'exploit', 'crash', 'plunge', 'liquidat', 'ban ', 'sec sues', 'lawsuit', 'insolv', 'bankrupt', 'collapse', 'depeg', 'halt'];
      const hits = bad.filter(w => txt.includes(w)); const lvl = hits.length >= 3 ? 'high' : hits.length ? 'medium' : 'low';
      if (!this.newsRisk || this.newsRisk.level !== lvl) this.log(`Haber riski: ${lvl}${hits.length ? ' (' + hits.join(', ') + ')' : ''}`);
      this.newsRisk = { level: lvl, reason: hits.join(', '), ts: Date.now() };
    } catch (e) {}
  }

  async tick() {
    if (!this.newsRisk || Date.now() - this.newsRisk.ts > 15 * 60e3) this.refreshNews();
    if (require('./core/guard').killed()) return;
    if (!this.cfg.enabled || this.cfg.risk.killSwitch) return;
    const st = this.cfg.strategy; const p = await price(st.symbol);
    this.hist.push(p); if (this.hist.length > 240) this.hist.shift(); if (this.hist.length % 10 === 0) put('hist', this.hist);
    const start = this.dayStartEquity(p); const eq = this.equity(p);
    if ((start - eq) / start * 100 >= require('./activation-tools').effectiveRisk(this.cfg.risk).maxDailyLossPct) { this.cfg.enabled = false; this.save(); this.log(`Gunluk zarar limiti asildi (%${this.cfg.risk.maxDailyLossPct}). Motor durduruldu.`); this.eventBus.emit('trade:halt', { eq, start }); return; }
    if (st.name === 'grid') {
      const last = get('gridRef', null) || p; if (!get('gridRef', null)) put('gridRef', p);
      const ch = (p - last) / last * 100;
      // Emir yapilamasa bile referans fiyati tasinir; aksi halde motor eski fiyata takilip kalir.
      if (ch <= -st.gridPct) { this.order('buy', st.orderQuote, p, `grid ${ch.toFixed(2)}%`); put('gridRef', p); }
      else if (ch >= st.gridPct) { this.order('sell', st.orderQuote, p, `grid +${ch.toFixed(2)}%`); put('gridRef', p); }
    } else if (st.name === 'dca') {
      const lastT = get('dcaLast', 0); if (Date.now() - lastT > st.dcaEveryHours * 3600e3) { if (this.order('buy', st.dcaQuote, p, 'dca')) put('dcaLast', Date.now()); }
    } else if (st.name === 'momentum') {
      const n = st.momentumLookback; if (this.hist.length > n) {
        const avg = this.hist.slice(-n).reduce((a, b) => a + b, 0) / n; const held = (this.pf.pos[st.symbol] || 0) > 0;
        if (p > avg * 1.005 && !held) this.order('buy', st.orderQuote * 2, p, 'momentum yukari');
        else if (p < avg * 0.995 && held) this.order('sell', (this.pf.pos[st.symbol] || 0) * p, p, 'momentum asagi');
      }
    }
  }

  async status() {
    const s = this.cfg.strategy.symbol; let p = null; try { p = await price(s); } catch (e) {}
    const eq = p ? this.equity(p) : null; const pnl = eq != null ? eq - this.cfg.startCash : null;
    const orders = db.prepare('SELECT side,qty,price,quote,note,ts FROM trade_orders ORDER BY id DESC LIMIT 10').all();
    const demo = this.cfg.mode === 'demo' ? await this.demoBalance().catch(e => ({ error: e.message })) : undefined;
    return { liveExecution: 'not_implemented', liveNote: 'Live execution not implemented; paper/demo only', demo, newsRisk: this.newsRisk, mode: this.cfg.mode, enabled: this.cfg.enabled, strategy: this.cfg.strategy, risk: this.cfg.risk, price: p, cash: +this.pf.cash.toFixed(2), position: this.pf.pos[s] || 0, equity: eq && +eq.toFixed(2), pnl: pnl != null ? +pnl.toFixed(2) : null, pnlPct: pnl != null ? +(pnl / this.cfg.startCash * 100).toFixed(2) : null, realized: +(this.pf.realized || 0).toFixed(2), avgCost: this.pf.pos[s] ? +((this.pf.cost[s] || 0) / this.pf.pos[s]).toFixed(2) : null, trades: db.prepare('SELECT COUNT(*) n FROM trade_orders').get().n, quote: this.cfg.quote, orders, paperDays: Math.floor((Date.now() - get('paperSince', Date.now())) / 864e5) };
  }

  configure({ enabled, strategy, symbol, gridPct, orderQuote, dcaEveryHours, dcaQuote, maxDailyLossPct, maxPositionPct, killSwitch }) {
    if (strategy) { if (!['grid', 'dca', 'momentum'].includes(strategy)) throw new Error('Strateji: grid, dca, momentum'); this.cfg.strategy.name = strategy; put('gridRef', null); }
    if (symbol) this.cfg.strategy.symbol = String(symbol).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (gridPct) this.cfg.strategy.gridPct = Math.max(0.2, Math.min(10, gridPct));
    if (orderQuote) this.cfg.strategy.orderQuote = Math.max(5, orderQuote);
    if (dcaEveryHours) this.cfg.strategy.dcaEveryHours = Math.max(1, dcaEveryHours);
    if (dcaQuote) this.cfg.strategy.dcaQuote = Math.max(5, dcaQuote);
    if (maxDailyLossPct) this.cfg.risk.maxDailyLossPct = Math.max(0.5, Math.min(20, maxDailyLossPct));
    if (maxPositionPct) this.cfg.risk.maxPositionPct = Math.max(5, Math.min(100, maxPositionPct));
    if (typeof killSwitch === 'boolean') this.cfg.risk.killSwitch = killSwitch;
    if (typeof enabled === 'boolean') { this.cfg.enabled = enabled; if (enabled && !get('paperSince', null)) put('paperSince', Date.now()); }
    this.save(); audit('mergen', 'trade:config', JSON.stringify(this.cfg).slice(0, 500));
    return this.cfg;
  }

  reset(startCash = 1000) { this.pf = { cash: startCash, pos: {}, cost: {}, realized: 0 }; this.cfg.startCash = startCash; put('gridRef', null); put('dayStart', null); put('paperSince', Date.now()); db.exec('DELETE FROM trade_orders'); this.save(); return 'Paper portfoy sifirlandi: ' + startCash + ' ' + this.cfg.quote; }

  // Gecmis veride test: Binance 1 dakikalik kapanislari ile mevcut grid kurallarini simule eder.
  async backtest({ days = 14, gridPct, orderQuote, symbol } = {}) {
    const st = this.cfg.strategy; symbol = symbol || st.symbol; gridPct = gridPct || st.gridPct; orderQuote = orderQuote || st.orderQuote;
    days = Math.max(1, Math.min(30, days)); const end = Date.now(); let t = end - days * 864e5; const K = [];
    while (t < end) {
      const r = await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=${symbol}&interval=1m&startTime=${t}&limit=1000`, { signal: AbortSignal.timeout(15000) });
      const d = await r.json(); if (!Array.isArray(d) || !d.length) break; for (const k of d) K.push(Number(k[4])); t = d[d.length - 1][0] + 60000;
    }
    if (K.length < 100) throw new Error('Yeterli gecmis veri yok');
    let cash = 1000, pos = 0, cost = 0, ref = K[0], n = 0, peak = 1000, dd = 0; const fee = 0.001, maxPos = this.cfg.risk.maxPositionPct;
    for (const p of K) {
      const ch = (p - ref) / ref * 100, eq = cash + pos * p;
      if (ch <= -gridPct) { const q = Math.min(orderQuote, cash); if (q >= 5 && (pos * p + q) / eq * 100 <= maxPos) { pos += q / p * (1 - fee); cash -= q; cost += q; n++; } ref = p; }
      else if (ch >= gridPct) { const qty = Math.min(pos, orderQuote / p), avg = pos ? cost / pos : 0; if (qty * p >= 5 && p > avg * 1.002) { cash += qty * p * (1 - fee); cost -= qty * avg; pos -= qty; n++; } ref = p; }
      const e = cash + pos * p; peak = Math.max(peak, e); dd = Math.max(dd, (peak - e) / peak * 100);
    }
    const last = K[K.length - 1], eq = cash + pos * last;
    return { symbol, days, gridPct, orderQuote, trades: n, endEquity: +eq.toFixed(2), returnPct: +((eq / 1000 - 1) * 100).toFixed(2), maxDrawdownPct: +dd.toFixed(2), buyHoldPct: +((last / K[0] - 1) * 100).toFixed(2), note: 'Gecmis performans gelecegi garanti etmez; komisyon %0.1 dahil.' };
  }

  // Gercek moda gecis kurallari: API anahtari, en az 30 gun paper/demo, kullanici onayi (arac riski 'money'). Gercek emir yurutmesi YOK: live kipinde emirler paper kaydedilir.
  goLive() {
    const days = Math.floor((Date.now() - get('paperSince', Date.now())) / 864e5);
    if (!process.env.EXCHANGE_API_KEY || !process.env.EXCHANGE_API_SECRET) throw new Error('Borsa API anahtari yok (EXCHANGE_API_KEY/SECRET). Para cekme yetkisi KAPALI anahtar olustur.');
    if (days < 30) throw new Error(`Gercek moda gecmek icin en az 30 gun paper/demo trade gerekli (su an ${days} gun). Not: gercek emir yurutmesi uygulanmamistir; 'live' modunda emirler paper olarak kaydedilir.`);
    this.cfg.mode = 'live'; this.save(); audit('user', 'trade:live', 'gercek mod'); return 'Gercek mod etkin (limitler gecerli).';
  }
}
module.exports = Trader;
