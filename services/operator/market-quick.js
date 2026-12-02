'use strict';

/**
 * Mergen OS - Piyasa Hizli Yolu (market-quick/1, A6)
 *
 * Kripto (crypto_price, Binance herkese acik API) ve altin (fx.gold).
 * Yeni dis API eklenmez; mevcut araclar agent.runTool uzerinden isletilir.
 */

const CRYPTO_COINS = {
  bitcoin: { name: 'Bitcoin', symbol: 'BTCUSDT' },
  btc: { name: 'Bitcoin', symbol: 'BTCUSDT' },
  ethereum: { name: 'Ethereum', symbol: 'ETHUSDT' },
  eth: { name: 'Ethereum', symbol: 'ETHUSDT' },
  solana: { name: 'Solana', symbol: 'SOLUSDT' },
  sol: { name: 'Solana', symbol: 'SOLUSDT' },
  bnb: { name: 'BNB', symbol: 'BNBUSDT' },
  xrp: { name: 'XRP', symbol: 'XRPUSDT' },
  ripple: { name: 'Ripple', symbol: 'XRPUSDT' }
};

const NEGATIVES = /\b(?:nedir|nas[ıi]l|kimdir|tarih[cç]e|mant[ıi][gğ][ıi]|neden|nasil\s+[cç]al[ıi][sş][ıi]r|madencilik|mining|blockchain|blokzincir)\b/i;

const CRYPTO_RX = /^(?:hey\s+mergen[,\s]*)?(bitcoin|btc|ethereum|eth|solana|sol|bnb|xrp|ripple)\s+(?:şu\s*an\s+|şuan\s+)?(?:ka[cç]\s*(?:dolar|usd|\$|tl|lira)|ne\s*kadar|fiyat[ıi]\s*(?:ne|nedir|ka[cç])?|price)\??$/iu;
const GOLD_RX = /^(?:hey\s+mergen[,\s]*)?(?:(1|\d+)\s+)?(gram\s+alt[ıi]n|alt[ıi]n[ıi]n\s+gram[ıi]|ons\s+alt[ıi]n|alt[ıi]n)\s+(?:şu\s*an\s+|şuan\s+)?(?:ka[cç]\s*(?:tl|lira|dolar|usd|\$)|ne\s*kadar|fiyat[ıi]\s*(?:ne|nedir|ka[cç])?)\??$/iu;

function intent(text) {
  const s = String(text || '').trim();
  if (!s || s.length > 70 || s.includes('\n')) return null;
  if (NEGATIVES.test(s)) return null;

  // 1. Kripto
  const cm = CRYPTO_RX.exec(s);
  if (cm) {
    const coinKey = cm[1].toLowerCase();
    const coin = CRYPTO_COINS[coinKey];
    if (coin) {
      return { kind: 'crypto', coin, symbol: coin.symbol };
    }
  }

  // 2. Altin
  const gm = GOLD_RX.exec(s);
  if (gm) {
    const amt = gm[1] ? Number(gm[1]) : 1;
    const isOunce = /ons/i.test(gm[2]);
    const to = /dolar|usd|\$/i.test(s) ? 'USD' : 'TRY';
    return {
      kind: 'gold',
      amount: amt,
      from: isOunce ? 'ons altın' : 'gram altın',
      to
    };
  }

  return null;
}

async function quick(it, agent, { channel = 'hud' } = {}) {
  if (it.kind === 'crypto') {
    let rep;
    if (agent && typeof agent.runTool === 'function') {
      const r = await agent.runTool('crypto_price', { symbol: it.symbol }, { channel });
      const o = (typeof r === 'string' ? (() => { try { return JSON.parse(r); } catch (e) { return r; } })() : r); rep = (o && o.data) ? o.data : o;   // agent.runTool nesneyi JSON metni olarak dondurur
    } else {
      const T = require('../core/tools').byName.crypto_price;
      rep = await T.run({ symbol: it.symbol });
    }

    if (!rep || rep.price == null) {
      throw new Error('Kripto fiyatı alınamadı');
    }

    const priceFormatted = Number(rep.price).toLocaleString('tr-TR', { maximumFractionDigits: 2 });
    const changeSign = rep.change24hPct >= 0 ? '+' : '';
    const changeFormatted = `${changeSign}${Number(rep.change24hPct).toFixed(2)}%`;
    const reply = `${it.coin.name} $${priceFormatted} (son 24 saatte ${changeFormatted}). Kaynak: Binance.`;

    return {
      reply,
      tools: ['crypto_price'],
      fast: 'crypto',
      trace: { tools: ['crypto_price'], roles: [], specialistTools: [], fast: true }
    };
  }

  if (it.kind === 'gold') {
    const FX = require('./fx');
    const r = await FX.gold({ amount: it.amount, from: it.from, to: it.to, lang: 'tr' });
    if (!r || !r.ok) {
      throw new Error(r && r.note ? r.note : 'Altın fiyatı alınamadı');
    }

    return {
      reply: r.text,
      tools: ['fx_convert'],
      fast: 'gold',
      trace: { tools: ['fx_convert'], roles: [], specialistTools: [], fast: true }
    };
  }

  return null;
}

module.exports = {
  intent,
  quick
};
