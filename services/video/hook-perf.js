// Mergen OS - Kanca basarimi gercek izleyici verisinden (hook-perf/1). Salt-okunur, LLM'siz, sema degistirmez.
// Kaynak: video_perf (perf.js, YouTube izlenme/begeni/yorum) + content.storyboard.hook_id + varsa video_retention.r3 (retention.js).
// Puan 1-10: videonun izlenmesi kanal medyanina gore (log orani) + etkilesim orani; kullanici YouTube Analytics iznini verdiyse
// 3. saniyede kalan izleyici orani puanin yarisini olusturur. Kanalda 3'ten az olculmus video varsa bos doner.
'use strict';

const VERSION = 'hook-perf/1';
const MIN_VIDEOS = 3;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const median = a => { const s = [...a].sort((x, y) => x - y); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };

// Tek video puani: kanal medyaninda 5; iki kati izlenme ~6.5, yarisi ~3.5; etkilesim en fazla +1.
// 3. saniyede kalan izleyici orani (r3, V2 retention) varsa puanin yarisi odur: kancanin asil isi ilk 3 saniyede tutmak (0.5 -> 1, 1.0 -> 10).
function videoScore({ views, likes, comments, r3 }, med) {
  const v = Math.max(0, Number(views) || 0), rel = clamp(Math.log2((v + 1) / (med + 1)), -3, 3);
  const eng = v > 0 ? ((Number(likes) || 0) + 2 * (Number(comments) || 0)) / v : 0;
  const base = clamp(5 + rel * 1.5 + Math.min(1, eng * 20), 1, 10);
  return r3 == null || !Number.isFinite(Number(r3)) ? base : clamp(0.5 * base + 0.5 * (1 + 9 * clamp((Number(r3) - 0.5) / 0.5, 0, 1)), 1, 10);
}

// rows: [{ views, likes, comments, storyboard }] -> Map(hook_id -> { videos, score })
function fromRows(rows) {
  const list = (rows || []).filter(r => r && Number.isFinite(Number(r.views)));
  const out = new Map(); if (list.length < MIN_VIDEOS) return out;
  const med = median(list.map(r => Number(r.views)));
  for (const r of list) {
    let id = null; try { const sb = typeof r.storyboard === 'string' ? JSON.parse(r.storyboard) : r.storyboard; id = sb && sb.hook_id ? String(sb.hook_id) : null; } catch (e) {}
    if (!id) continue;
    const cur = out.get(id) || { videos: 0, sum: 0 }; cur.videos++; cur.sum += videoScore(r, med); out.set(id, cur);
  }
  for (const [k, x] of out) out.set(k, { videos: x.videos, score: Math.round((x.sum / x.videos) * 100) / 100 });
  return out;
}

function scores(channel, deps = {}) {
  try {
    const db = deps.db || require('../core/db').db;
    let rows;   // izleyici tutma tablosu (retention.js) yoksa yalniz izlenme + etkilesim
    try { rows = db.prepare('SELECT v.views, v.likes, v.comments, c.storyboard, r.r3 FROM video_perf v JOIN content c ON c.id = v.content_id LEFT JOIN video_retention r ON r.yt_id = v.yt_id WHERE v.channel = ?').all(String(channel)); }
    catch (e) { rows = db.prepare('SELECT v.views, v.likes, v.comments, c.storyboard FROM video_perf v JOIN content c ON c.id = v.content_id WHERE v.channel = ?').all(String(channel)); }
    return fromRows(rows);
  } catch (e) { return new Map(); }   // tablo yoksa (YouTube hic baglanmadi) ogrenme yalniz QC puaniyla surer
}

// QC'den gelen tahmini puani gercek veriyle karistirir: 3 olculmus videoda gercek veri %70 agirlik alir.
function blend(qcPrior, real) {
  if (!real || !real.videos) return qcPrior;
  const w = 0.7 * Math.min(1, real.videos / 3);
  return qcPrior * (1 - w) + real.score * w;
}

module.exports = { VERSION, MIN_VIDEOS, videoScore, fromRows, scores, blend };
