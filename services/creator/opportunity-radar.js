// Mergen OS - Opportunity Radar (Faz 5). Mevcut yerel veriden (trend taramasi, uzun video fikirleri, performans, kanca istatistikleri)
// firsat siralamasi yapar. Dis API cagirmaz, sayi uydurmaz; her oneri kaynagiyla gelir.
const { db } = require('../core/db');
const all = (sql, ...a) => { try { return db.prepare(sql).all(...a); } catch (e) { return []; } };

function scan({ limit = 15 } = {}) {
  const out = [];
  for (const t of all("SELECT title, channel, score, ts FROM trend_seen WHERE acted=0 AND ts > datetime('now','localtime','-14 days') ORDER BY score DESC LIMIT 10"))
    out.push({ kind: 'trend', title: t.title, channel: t.channel, score: +(t.score || 0).toFixed(2), why: 'Son 14 gunun trend taramasinda yuksek puan; henuz islenmemis.', source: 'trend_seen', ts: t.ts });
  for (const i of all("SELECT title, niche, score, why, ts FROM longform_ideas WHERE status='new' ORDER BY score DESC LIMIT 8"))
    out.push({ kind: 'longform-idea', title: i.title, channel: i.niche, score: +(i.score || 0) / 10, why: i.why || 'Nis analizinden ozgun fikir.', source: 'longform_ideas', ts: i.ts });
  const top = all('SELECT title, channel, views, likes FROM video_perf ORDER BY views DESC LIMIT 3');
  for (const v of top) out.push({ kind: 'double-down', title: `Devam icerigi: ${v.title}`, channel: v.channel, score: Math.min(1, (v.views || 0) / 10000), why: `En iyi performans (${v.views} izlenme): benzer konuda devam/derinlesme.`, source: 'video_perf' });
  const hooks = all('SELECT channel, pattern, uses, score_sum FROM hooks WHERE uses >= 2 ORDER BY (score_sum*1.0/uses) DESC LIMIT 3');
  for (const h of hooks) out.push({ kind: 'hook-pattern', title: `Iyi calisan kanca kalibi: ${h.pattern}`, channel: h.channel, score: +((h.score_sum / h.uses) / 10).toFixed(2), why: `${h.uses} kullanimda ortalama ${(h.score_sum / h.uses).toFixed(1)}/10.`, source: 'hooks' });
  out.sort((a, b) => b.score - a.score);
  return { items: out.slice(0, limit), note: out.length ? 'Siralama yerel verilere dayanir; dis veri cekilmedi.' : 'veri bagli degil (trend/fikir/performans kaydi yok)' };
}
module.exports = { scan };
