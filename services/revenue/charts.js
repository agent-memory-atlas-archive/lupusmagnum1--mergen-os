// Mergen OS - Gelir ve maliyet grafik serileri (revenue-charts/1). SAF hesap + salt-okunur okuma: yazma, ag, LLM yok.
// Kaynaklar: kasa defteri (ledger: kullanicinin girdigi gelir/gider kayitlari; platformla dogrulanmamistir) ve dil modeli kullanim sayaci (llm_usage).
// Veri yoksa sifir doner; sayi uydurulmaz. Maliyet TAHMINDIR: fiyat tablosu kullanicinin girdigi ya da kucuk yerlesik listeden gelir (llm-prices).
'use strict';
const VERSION = 'revenue-charts/1';
const LIMITS = Object.freeze({ minDays: 7, maxDays: 90, defDays: 30 });
const r2 = v => Math.round(v * 100) / 100;
const pad = n => String(n).padStart(2, '0');
const dayKey = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const clampDays = n => { const v = Number.isInteger(n) ? n : parseInt(n, 10); return Number.isFinite(v) ? Math.max(LIMITS.minDays, Math.min(LIMITS.maxDays, v)) : LIMITS.defDays; };

function dbIo() {
  const { db } = require('../core/db'); const all = (sql, ...a) => { try { return db.prepare(sql).all(...a); } catch (e) { return []; } };
  return { ledger: from => all("SELECT kind, amount, currency, ts FROM ledger WHERE kind IN ('income','expense') AND ts >= ? ORDER BY ts", from),
    llm: from => all('SELECT day, provider, model, calls, tin, tout FROM llm_usage WHERE day >= ? ORDER BY day', from) };
}
let injected = null; function useIo(io) { injected = io; } const IO = () => injected || dbIo();

// Saf: satirlardan gun gun seriler. ledger: [{kind, amount, currency, ts}], llm: [{day, provider, model, calls, tin, tout}]
function build(ledger, llm, { days = LIMITS.defDays, now = new Date(), cost = null } = {}) {
  const n = clampDays(days); const keys = []; for (let i = n - 1; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i); keys.push(dayKey(d)); }
  const at = Object.fromEntries(keys.map((k, i) => [k, i])); const zero = () => keys.map(() => 0);
  const money = { income: {}, expense: {} }; let records = 0;
  for (const r of ledger || []) { const i = at[String(r.ts || '').slice(0, 10)]; const a = Number(r.amount); if (i === undefined || !Number.isFinite(a) || a <= 0 || !money[r.kind]) continue;
    const cur = /^[A-Z]{3}$/.test(String(r.currency || '').toUpperCase()) ? String(r.currency).toUpperCase() : 'TRY'; (money[r.kind][cur] || (money[r.kind][cur] = zero()))[i] += a; records++; }
  for (const k of ['income', 'expense']) for (const c of Object.keys(money[k])) money[k][c] = money[k][c].map(r2);
  const calls = zero(), usd = zero(); const unpriced = new Set(); const byDay = {};
  for (const r of llm || []) { const i = at[String(r.day || '')]; if (i === undefined) continue; calls[i] += Number(r.calls) || 0; (byDay[i] || (byDay[i] = [])).push(r); }
  if (typeof cost === 'function') for (const i of Object.keys(byDay)) { let c = null; try { c = cost(byDay[i]); } catch (e) { c = null; } if (c) { usd[i] = +Number(c.usd || 0).toFixed(4); for (const u of c.unpriced || []) unpriced.add(u.provider + ':' + u.model); } }
  const sum = a => r2(a.reduce((x, y) => x + y, 0)); const totals = k => Object.fromEntries(Object.entries(money[k]).map(([c, a]) => [c, sum(a)]));
  // Ana para birimi: en cok gelir kaydi olan (yoksa gider); grafik tek para biriminde cizilir, digerleri toplam olarak yazilir.
  const pick = Object.entries(money.income).sort((a, b) => b[1].filter(Boolean).length - a[1].filter(Boolean).length)[0] || Object.entries(money.expense)[0] || null;
  return { version: VERSION, days: n, labels: keys, currency: pick ? pick[0] : null, income: money.income, expense: money.expense, totals: { income: totals('income'), expense: totals('expense') }, records,
    llm: { calls, usd, totalCalls: calls.reduce((x, y) => x + y, 0), totalUsd: +usd.reduce((x, y) => x + y, 0).toFixed(4), unpriced: [...unpriced].sort() },
    notes: { money: 'Ledger records entered by the user; not verified against any platform.', cost: 'Estimated from token counts and the price table; check your provider invoice for the real amount.' } };
}
function series({ days = LIMITS.defDays, now = new Date() } = {}) {
  const n = clampDays(days); const from = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (n - 1))); const io = IO();
  let cost = null; try { cost = require('../core/llm-prices').cost; } catch (e) {}
  const out = build(io.ledger(from + ' 00:00:00'), io.llm(from), { days: n, now, cost });
  try { const g = require('./goals').report({ now }); out.goal = g.goalSet ? { monthly: g.monthly, currency: g.currency, realized: g.realized, percent: g.percent, daysLeft: g.daysLeft, channels: (g.channels || []).map(c => ({ name: c.name, realized: c.realized, target: c.target, percent: c.percent })) } : null; } catch (e) { out.goal = null; }
  return out;
}
module.exports = { VERSION, LIMITS, build, series, useIo };
