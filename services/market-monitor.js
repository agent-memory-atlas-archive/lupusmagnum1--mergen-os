// Mergen OS - Piyasa izleyici: gercek veri (Binance herkese acik API). Veri alinamazsa sahte deger uretmez.
class MarketMonitor {
  constructor(eventBus) { this.eventBus = eventBus; this.latest = null; }
  async fetchOnce() {
    try {
      const r = await fetch('https://api.binance.com/api/v3/ticker/24hr?symbol=BTCUSDT', { signal: AbortSignal.timeout(8000) });
      const j = await r.json();
      if (!j.lastPrice) return;
      const ch = Number(j.priceChangePercent);
      this.latest = { btc: Number(Number(j.lastPrice).toFixed(2)), change24h: ch, trend: ch > 2 ? 'YUKSELIS' : ch < -2 ? 'DUSUS' : 'YATAY', source: 'binance', ts: new Date().toISOString() };
      this.eventBus.emit('market:data', this.latest);
    } catch (e) {}
  }
  start() { this.fetchOnce(); this.interval = setInterval(() => this.fetchOnce(), 60000); }
  getLatestDataString() { return this.latest ? `BTC: $${this.latest.btc} (${this.latest.change24h}% 24s)` : 'Piyasa verisi yok'; }
  stop() { clearInterval(this.interval); }
}
module.exports = MarketMonitor;
