// Mergen OS - Dil modeli fiyatlari (llm-prices/1). Maliyet tahmini ve butce korumasi icin "saglayici:model" basina USD / 1M token.
// - Yerlesik tablo yalniz dogrulanmis birkac modeli icerir (ops-dashboard PRICES). Diger modellerin fiyatini KULLANICI girer:
//   Mergen fiyat UYDURMAZ ve aga cikip fiyat aramaz. Fiyati bilinmeyen bulut modelinin harcamasi 0 sayilir ve bu ACIKCA raporlanir
//   ("fiyat girilmedi"); aksi halde butce korumasi sessizce kor kalirdi.
// - Yerel saglayicilar (ollama, local) ucretsizdir. Kullanici girisi yerlesik fiyatin ustune yazar.
// Depolama: ops_state icinde tek kayit; yeni tablo yok.
'use strict';

const VERSION = 'llm-prices/1';
const KEY = 'llmPrices';
const LIMITS = Object.freeze({ max: 1000, entries: 60 });
const KEY_RX = /^[a-z_]{2,20}:[A-Za-z0-9._:\/-]{1,80}$/;
const fail = code => Object.assign(new Error(code), { code });
const okPrice = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= LIMITS.max;

function dbStore() {
  const { db } = require('./db'); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  return { get: () => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(KEY); return r ? JSON.parse(r.v) : {}; } catch (e) { return {}; } },
    put: v => db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(KEY, JSON.stringify(v)) };
}
let store = null; const S = () => store || (store = dbStore()); function useStore(s) { store = s; }
const builtin = () => { try { return require('../ops-dashboard').PRICES; } catch (e) { return {}; } };
const isLocal = provider => { try { return require('./model-policy').isLocal(provider); } catch (e) { return provider === 'local' || provider === 'ollama'; } };
function overrides() { const o = S().get(); const out = {}; if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (KEY_RX.test(k) && v && okPrice(v.in) && okPrice(v.out)) out[k] = { in: v.in, out: v.out }; return out; }

// { in, out, basis, source } veya null (fiyat bilinmiyor)
function priceFor(provider, model, { user = overrides(), table = builtin() } = {}) {
  const k = `${provider}:${model}`; if (user[k]) return { in: user[k].in, out: user[k].out, basis: 'kullanici girisi', source: 'user' };
  if (table[k]) return { in: table[k].in, out: table[k].out, basis: table[k].basis, source: 'builtin' };
  if (isLocal(provider)) return { in: 0, out: 0, basis: 'yerel model (bulut ucreti yok)', source: 'local' };
  return null;
}
// rows: [{ provider, model, tin, tout, calls? }] -> { usd, unpriced: [{ provider, model, calls, tokens }] }
function cost(rows, opts) {
  const user = (opts && opts.user) || overrides(), table = (opts && opts.table) || builtin(); let usd = 0; const unpriced = [];
  for (const r of rows || []) { const p = priceFor(r.provider, r.model, { user, table }); if (p) usd += (r.tin / 1e6) * p.in + (r.tout / 1e6) * p.out; else unpriced.push({ provider: r.provider, model: r.model, calls: r.calls || null, tokens: (r.tin || 0) + (r.tout || 0) }); }
  return { usd: +usd.toFixed(4), unpriced };
}
function set(key, price) {
  if (typeof key !== 'string' || !KEY_RX.test(key)) throw fail('PRICE_KEY_INVALID'); const cur = overrides();
  if (price === null) { delete cur[key]; S().put(cur); return list(); }
  if (!price || !okPrice(price.in) || !okPrice(price.out)) throw fail('PRICE_VALUE_INVALID'); if (!cur[key] && Object.keys(cur).length >= LIMITS.entries) throw fail('PRICE_TOO_MANY');
  cur[key] = { in: price.in, out: price.out }; S().put(cur); return list();
}
function list() { const user = overrides(), table = builtin(); const keys = [...new Set([...Object.keys(table), ...Object.keys(user)])].sort();
  return { version: VERSION, unit: 'USD per 1M tokens', prices: keys.map(k => { const [provider, ...m] = k.split(':'); const p = priceFor(provider, m.join(':'), { user, table }); return { key: k, in: p.in, out: p.out, source: p.source, basis: p.basis }; }),
    note: 'Prices are entered by you or come from a small built-in list; Mergen does not look prices up. Check your provider invoice for the real amount.' }; }

module.exports = { VERSION, KEY, LIMITS, priceFor, cost, set, list, overrides, useStore };
