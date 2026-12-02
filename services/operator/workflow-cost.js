// Mergen OS - Workflow maliyet atfi (olcum; engelleme YOK). Zamanlanmis bir workflow calisirken yapilan LLM cagrilarini
// o workflow'a yazar: cagri sayisi, token, tahmini maliyet ve sure. Butceyi UYGULAMAZ (o is cost-guard'indir).
// Depolama: mevcut ops_state tablosunda gun basina tek JSON kaydi (`workflowCost:<gun>`); yeni tablo yok. Son 14 gun tutulur.
// Baglam: AsyncLocalStorage; workflow disindaki cagrilar (sohbet, Trend Radar) atfedilmez.
'use strict';
const { AsyncLocalStorage } = require('async_hooks');
const als = new AsyncLocalStorage();
const PREFIX = 'workflowCost:', KEEP_DAYS = 14;
const dayOf = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

function dbStore() {
  const { db } = require('../core/db'); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  return { get: k => { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(k); return r ? r.v : null; }, put: (k, v) => db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, v),
    keys: () => db.prepare("SELECT k FROM ops_state WHERE k LIKE 'workflowCost:%'").all().map(r => r.k), del: k => db.prepare('DELETE FROM ops_state WHERE k=?').run(k) };
}
let store = null; const S = () => store || (store = dbStore());
function useStore(s) { store = s; }   // testler icin
const price = (provider, model, tin, tout) => { try { const p = require('../core/llm-prices').priceFor(provider, model); return p ? (tin / 1e6) * p.in + (tout / 1e6) * p.out : null; } catch (e) { return null; } };

function mutate(day, id, name, fn) {
  const k = PREFIX + day; let j = {}; try { j = JSON.parse(S().get(k) || '{}') || {}; } catch (e) { j = {}; }
  const w = j[id] || (j[id] = { name: String(name || '').slice(0, 80), runs: 0, failures: 0, llmCalls: 0, tokensIn: 0, tokensOut: 0, estCostUSD: 0, unpricedCalls: 0, durationMs: 0, lastRun: null, lastDurationMs: null });
  fn(w); S().put(k, JSON.stringify(j));
}
// Workflow calistirmasini sarar. Olcum hatasi workflow'u ASLA bozmaz.
async function run({ id, name } = {}, fn, { now = () => Date.now(), day = dayOf() } = {}) {
  const t0 = now(); let failed = false;
  try { return await als.run({ id: String(id), name, day }, fn); } catch (e) { failed = true; throw e; } finally {
    try { const ms = Math.max(0, now() - t0); mutate(day, String(id), name, w => { w.runs++; if (failed) w.failures++; w.durationMs += ms; w.lastDurationMs = ms; w.lastRun = new Date().toISOString(); }); prune(day); } catch (e) {}
  }
}
// LLM katmani her basarili cagridan sonra cagirir; workflow baglami yoksa hicbir sey yapmaz.
function recordLLM(provider, model, tin, tout) {
  const c = als.getStore(); if (!c) return false;
  try { const i = Number(tin) || 0, o = Number(tout) || 0, cost = price(provider, model, i, o);
    mutate(c.day, c.id, c.name, w => { w.llmCalls++; w.tokensIn += i; w.tokensOut += o; if (cost === null) w.unpricedCalls++; else w.estCostUSD = +(w.estCostUSD + cost).toFixed(6); }); return true; } catch (e) { return false; }
}
function prune(today) { try { const d = new Date(today + 'T12:00:00'); d.setDate(d.getDate() - (KEEP_DAYS - 1)); const cutoff = PREFIX + dayOf(d); for (const k of S().keys()) if (k < cutoff) S().del(k); } catch (e) {} }   // yalniz esikten ESKI gunler silinir
// Salt-okunur ozet: gun icin workflow basina satirlar (maliyete gore sirali).
function summary(day = dayOf()) {
  let j = {}; try { j = JSON.parse(S().get(PREFIX + day) || '{}') || {}; } catch (e) { j = {}; }
  const rows = Object.entries(j).map(([id, w]) => ({ id, ...w, avgDurationMs: w.runs ? Math.round(w.durationMs / w.runs) : null })).sort((a, b) => b.estCostUSD - a.estCostUSD || b.llmCalls - a.llmCalls);
  return { day, rows, totals: { runs: rows.reduce((a, r) => a + r.runs, 0), llmCalls: rows.reduce((a, r) => a + r.llmCalls, 0), estCostUSD: +rows.reduce((a, r) => a + r.estCostUSD, 0).toFixed(6) }, note: 'Estimate from token counts and the local price table; calls outside a workflow are not attributed.', readOnly: true };
}
// Son N gunun (en cok KEEP_DAYS) workflow basina toplami. Salt-okunur.
function rangeSummary(days = 7, today = dayOf()) {
  const n = Math.max(1, Math.min(KEEP_DAYS, Number(days) || 7)); const acc = {}; const d = new Date(today + 'T12:00:00');
  for (let i = 0; i < n; i++) { for (const r of summary(dayOf(d)).rows) { const a = acc[r.id] || (acc[r.id] = { id: r.id, name: r.name, runs: 0, failures: 0, llmCalls: 0, tokens: 0, estCostUSD: 0, durationMs: 0, lastRun: null });
    a.runs += r.runs; a.failures += r.failures; a.llmCalls += r.llmCalls; a.tokens += r.tokensIn + r.tokensOut; a.estCostUSD = +(a.estCostUSD + r.estCostUSD).toFixed(6); a.durationMs += r.durationMs; if (!a.lastRun || (r.lastRun && r.lastRun > a.lastRun)) a.lastRun = r.lastRun; } d.setDate(d.getDate() - 1); }
  const rows = Object.values(acc).map(a => ({ ...a, avgDurationMs: a.runs ? Math.round(a.durationMs / a.runs) : null })).sort((x, y) => y.estCostUSD - x.estCostUSD || y.llmCalls - x.llmCalls);
  return { days: n, rows, totals: { runs: rows.reduce((s, r) => s + r.runs, 0), llmCalls: rows.reduce((s, r) => s + r.llmCalls, 0), estCostUSD: +rows.reduce((s, r) => s + r.estCostUSD, 0).toFixed(6) }, type: 'scheduled', readOnly: true };
}
module.exports = { run, recordLLM, summary, rangeSummary, useStore, dayOf, KEEP_DAYS };
