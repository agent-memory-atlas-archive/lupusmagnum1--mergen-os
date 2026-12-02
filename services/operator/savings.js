// Mergen OS - "Kazandirdi" sayaci (Ö4, docs/TARAMA-2026-11-11.md): bu hafta kac is dil modeli cagrilmadan yapildi,
// tahminen kac dakika bekleme ve kac $ model maliyeti kazandirdi. Yalniz olcer ve okur; hicbir seyi calistirmaz, engellemez.
// Kaynaklar: modelsiz sohbet turlari (agent.handle -> core/turn-timing kaydi; gun basina tek ops_state satiri),
// modelsiz zamanlanmis isler (audit: actor='scheduler', action='fast', ok=1), ortalama model cagrisi (llm_usage + core/llm-prices).
// Tahmindir: her modelsiz is ortalama BIR model cagrisi yerine sayilir (cok adimli isler icin dusuk tahmin).
'use strict';
const PREFIX = 'savings:', KEEP_DAYS = 14, WEEK_DAYS = 7;
const pad = n => String(n).padStart(2, '0');
const dayOf = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysBack = (now, n) => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - n); return d; };

function DB() { const { db } = require('../core/db'); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)'); return db; }

// turn-timing kaydi: model cagrisi yoksa ve uzman devri degilse modelsiz sayilir. Olcum hatasi turu ASLA bozmaz.
function record(rec, { now = new Date() } = {}) {
  try {
    if (!rec || (Array.isArray(rec.calls) && rec.calls.length) || rec.fast === 'uzman') return false;
    const db = DB(), k = PREFIX + dayOf(now); let j = {};
    try { j = JSON.parse((db.prepare('SELECT v FROM ops_state WHERE k=?').get(k) || {}).v || '{}') || {}; } catch (e) { j = {}; }
    j.turns = (j.turns || 0) + 1; j.ms = (j.ms || 0) + Math.max(0, Number(rec.total) || 0);
    db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, JSON.stringify(j));
    const old = PREFIX + dayOf(daysBack(now, KEEP_DAYS));
    db.prepare('DELETE FROM ops_state WHERE k LIKE ? AND k < ?').run(PREFIX + '%', old);
    return true;
  } catch (e) { return false; }
}

function week({ now = new Date(), lang = 'tr' } = {}) {
  const db = DB(); const from = daysBack(now, WEEK_DAYS - 1), fromDay = dayOf(from);
  let turns = 0, fastMs = 0;
  for (const r of db.prepare('SELECT k, v FROM ops_state WHERE k LIKE ? AND k >= ?').all(PREFIX + '%', PREFIX + fromDay)) {
    try { const j = JSON.parse(r.v || '{}'); turns += j.turns || 0; fastMs += j.ms || 0; } catch (e) {}
  }
  let scheduled = 0;
  try { scheduled = (db.prepare("SELECT COUNT(*) n FROM audit WHERE actor='scheduler' AND action='fast' AND ok=1 AND ts >= ?").get(fromDay + ' 00:00:00') || {}).n || 0; } catch (e) {}
  let rows = [];
  try { rows = db.prepare('SELECT provider, model, SUM(calls) calls, SUM(tin) tin, SUM(tout) tout, SUM(ms) ms FROM llm_usage WHERE day >= ? GROUP BY provider, model').all(fromDay); } catch (e) {}
  const calls = rows.reduce((a, r) => a + (r.calls || 0), 0), ms = rows.reduce((a, r) => a + (r.ms || 0), 0);
  let usd = 0; try { usd = require('../core/llm-prices').cost(rows).usd || 0; } catch (e) {}
  const avgMs = calls ? ms / calls : 0, avgUsd = calls ? usd / calls : 0;
  const count = turns + scheduled;
  const minutes = Math.round(Math.max(0, turns * avgMs - fastMs) / 6e3) / 10;   // yalniz sohbet turlari: kullanicinin bekleyecegi sure
  const savedUsd = Math.round(count * avgUsd * 1e4) / 1e4;
  const text = !count ? (lang === 'en' ? 'No task was done without a language model this week yet.' : 'Bu hafta henüz dil modeli çağrılmadan yapılan iş yok.')
    : lang === 'en' ? `This week ${count} tasks ran without a language model (${turns} chat, ${scheduled} scheduled): about ${minutes} min less waiting and ~$${savedUsd} model cost saved. Estimate: each counts as one average model call.`
    : `Bu hafta ${count} iş dil modeli çağrılmadan yapıldı (${turns} sohbet, ${scheduled} zamanlanmış): tahminen ~${minutes} dk daha az bekleme ve ~$${savedUsd} model maliyeti kazandırdı. Tahmin: her biri ortalama bir model çağrısı yerine sayıldı.`;
  return { from: fromDay, to: dayOf(now), count, turns, scheduled, minutes, usd: savedUsd, avgModelMs: Math.round(avgMs), avgModelUsd: Math.round(avgUsd * 1e6) / 1e6, modelCalls: calls, estimate: true, text };
}

// Canli olcum 2026-11-10: "bu hafta ne kadar kazandirdin" modele gidip gelir sorusu sanildi; kesin kalipta modelsiz yanit.
// Yalniz Mergen'e sorulan "kazandirdin / tasarruf ettirdin" kalibi; "ne kadar kazandim" (gelir) eslesmez.
function intent(text) {
  const s = String(text || '').trim();
  if (!s || s.length > 70 || s.includes('\n')) return null;
  if (/^(?:hey\s+mergen[,\s]*)?(?:bu\s+hafta\s+)?(?:bana\s+)?ne\s+kadar\s+(?:kazand[ıi]rd[ıi]n|tasarruf\s+(?:ettirdin|sa[gğ]lad[ıi]n))(?:\s+bu\s+hafta)?\??$/iu.test(s)) return { lang: 'tr' };
  if (/^(?:hey\s+mergen[,\s]*)?how\s+much\s+(?:did\s+you\s+save|have\s+you\s+saved)(?:\s+me)?(?:\s+this\s+week)?\??$/iu.test(s)) return { lang: 'en' };
  return null;
}

module.exports = { record, week, intent, PREFIX };
