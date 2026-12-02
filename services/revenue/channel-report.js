// Mergen OS - Haftalik kanal karnesi (channel-report/1). 2026-10-23, kullanici karari ("onerilen ozellikler eklensin").
// Kaynaklar (hepsi yerel, salt-okunur, LLM'siz): perf_daily (perf.js'in 3 saatte bir aldigi YouTube kanal sayaclari), video_perf
// (video basina izlenme/begeni/yorum/tiklama), aff_clicks, ledger (gelir), aylik hedef (goals.js) ve icerik performans dongusu (review.performance).
// Hesap acik: son 7 gun ile onceki 7 gunun farki. Veri yoksa "veri yok" der; oneri yalniz veriden (en iyi kanal ve kanca) cikarilir.
'use strict';
const pad = n => String(n).padStart(2, '0');
const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function dbIo() {
  const { db } = require('../core/db'); const q = (sql, ...a) => { try { return db.prepare(sql).all(...a); } catch (e) { return []; } };
  return {
    daily: from => q("SELECT day, metric, value FROM perf_daily WHERE day >= ? AND (metric LIKE 'yt_subs_%' OR metric LIKE 'yt_views_%') ORDER BY day", from),
    videos: () => q('SELECT yt_id, channel, title, hook, views, likes, comments, clicks FROM video_perf ORDER BY views DESC LIMIT 200'),
    clicks: from => q("SELECT COUNT(*) n FROM aff_clicks WHERE ts >= ?", from)[0] || { n: 0 },
    income: from => q("SELECT source, currency, SUM(amount) s FROM ledger WHERE kind='income' AND ts >= ? GROUP BY source, currency", from),
  };
}
let injected = null; const IO = () => injected || dbIo(); function useIo(io) { injected = io; }

// Saf: girdilerden karne
function build({ daily = [], videos = [], clicks7 = 0, income7 = [], goal = null, perf = null }, { now = new Date() } = {}) {
  const d7 = dayKey(new Date(now.getTime() - 7 * 864e5)), d14 = dayKey(new Date(now.getTime() - 14 * 864e5));
  const series = {}; for (const r of daily) (series[r.metric] = series[r.metric] || []).push(r);
  const at = (arr, day) => { let v = null; for (const r of arr || []) if (r.day <= day) v = r.value; return v; };   // o gune kadarki son deger
  const last = arr => (arr && arr.length ? arr[arr.length - 1].value : null);
  const slots = [...new Set(Object.keys(series).map(k => k.replace(/^yt_(subs|views)_/, '')))];
  const channels = slots.map(s => {
    const subs = series['yt_subs_' + s], views = series['yt_views_' + s];
    const subsNow = last(subs), views7 = at(views, d7), views14 = at(views, d14), viewsNow = last(views), subs7 = at(subs, d7);
    return { channel: s, subscribers: subsNow, subscribersGained7d: subsNow != null && subs7 != null ? subsNow - subs7 : null,
      viewsGained7d: viewsNow != null && views7 != null ? viewsNow - views7 : null, viewsGainedPrev7d: views7 != null && views14 != null ? views7 - views14 : null };
  });
  const top = videos.slice(0, 3).map(v => ({ title: v.title, channel: v.channel, views: v.views, likes: v.likes, hook: v.hook || null }));
  const recs = [];
  const best = channels.filter(c => c.viewsGained7d != null).sort((a, b) => b.viewsGained7d - a.viewsGained7d)[0];
  if (best && best.viewsGained7d > 0) recs.push(`Bu hafta en çok izlenme kazanan kanal: ${best.channel} (+${best.viewsGained7d}). Gelecek hafta bu kanala bir video daha ayırmak mantıklı.`);
  for (const c of channels) if (c.viewsGained7d != null && c.viewsGainedPrev7d > 0 && c.viewsGained7d < c.viewsGainedPrev7d * 0.7) recs.push(`${c.channel} kanalında izlenme kazancı önceki haftaya göre %${Math.round((1 - c.viewsGained7d / c.viewsGainedPrev7d) * 100)} düştü.`);
  if (top[0] && top[0].hook) recs.push(`En iyi videonun kancası: "${String(top[0].hook).slice(0, 120)}" — benzer açılış denenebilir.`);
  if (perf && perf.available && perf.ideas && perf.ideas.length) recs.push(`Performans döngüsü ${perf.ideas.length} fikrin önceliğini ayarlamayı öneriyor (idea_performance).`);
  const incomeTotals = {}; for (const r of income7) incomeTotals[r.currency || 'TRY'] = Math.round(((incomeTotals[r.currency || 'TRY'] || 0) + r.s) * 100) / 100;
  const hasData = channels.length || videos.length || income7.length;
  return { week: { from: d7, to: dayKey(now) }, available: !!hasData, channels, topVideos: top, affiliateClicks7d: clicks7, income7d: { bySource: income7.map(r => ({ source: r.source, currency: r.currency, amount: Math.round(r.s * 100) / 100 })), totals: incomeTotals },
    goal, recommendations: recs, notes: hasData ? ['Gelir kasa kayıtlarıdır (sizin girişiniz); platformla doğrulanmamıştır.', 'YouTube sayaçları 3 saatte bir alınır.'] : ['Veri yok: YouTube kanalı bağlı değil ya da henüz sayaç alınmadı; kasa kaydı yok. Sayı uydurulmaz.'] };
}

function report({ now = new Date() } = {}) {
  const io = IO(); const d14 = dayKey(new Date(now.getTime() - 14 * 864e5)); const t7 = `${dayKey(new Date(now.getTime() - 7 * 864e5))} 00:00:00`;
  let goal = null; try { const g = require('./goals').report({ now }); if (g.goalSet) goal = { monthly: g.monthly, currency: g.currency, realized: g.realized, percent: g.percent, daysLeft: g.daysLeft }; } catch (e) {}
  let perf = null; try { const R = require('../operator/review'); const d = R.collect(); perf = R.performance({ videos: d.videos, ideas: d.ideas }); } catch (e) {}
  return build({ daily: io.daily(d14), videos: io.videos(), clicks7: io.clicks(t7).n || 0, income7: io.income(t7), goal, perf }, { now });
}

const TOOLS = [{
  name: 'channel_report', risk: 'read',
  description: 'Haftalik kanal karnesi: YouTube kanallarinin son 7 gunde kazandigi abone/izlenme (onceki haftayla), en iyi videolar ve kancalari, affiliate tiklamalari, 7 gunluk gelir (kasa), aylik hedef durumu ve veriden cikan oneriler. Veri yoksa uydurmaz.',
  parameters: { type: 'object', properties: {} },
  run: () => report(),
}];

module.exports = { build, report, useIo, TOOLS };
