// Mergen OS - Revenue Attribution (Faz 5). Geliri icerige baglar; uc ayri etiketle:
//  confirmed : platformdan gelen ve icerikle dogrudan iliskili kayit (ornek: urun satisi platform_ids ile)
//  pending   : kullanicinin elle kaydettigi gelir (affiliate program toplami) — icerige DOGRUDAN bagli degil
//  estimated : pending/confirmed gelirin tiklama payina gore icerige DAGITILMASI (tahmin; her zaman boyle etiketlenir)
// Veri yoksa sayi uydurmaz.
const { db } = require('../core/db');
const all = (sql, ...a) => { try { return db.prepare(sql).all(...a); } catch (e) { return []; } };

function report({ days = 30 } = {}) {
  const d = Math.max(1, Math.min(365, days | 0));
  const clicks = all(`SELECT content_id, COUNT(*) n FROM aff_clicks WHERE content_id IS NOT NULL AND ts > datetime('now','localtime','-${d} days') GROUP BY content_id`);
  const total = clicks.reduce((a, c) => a + c.n, 0);
  const pending = all(`SELECT currency, SUM(amount) s FROM aff_revenue WHERE ts > datetime('now','localtime','-${d} days') GROUP BY currency`);
  const confirmedProducts = all("SELECT id, title, revenue, sales FROM products WHERE platform_ids IS NOT NULL AND platform_ids != '' AND revenue > 0");
  const titles = Object.fromEntries(all('SELECT id, title FROM content').map(r => [r.id, r.title]));
  const perContent = clicks.map(c => ({ contentId: c.content_id, title: titles[c.content_id] || null, clicks: c.n, clickShare: total ? +(c.n / total).toFixed(3) : 0,
    estimated: pending.map(p => ({ currency: p.currency || 'USD', amount: +((p.s || 0) * (total ? c.n / total : 0)).toFixed(2) })) })).sort((a, b) => b.clicks - a.clicks);
  return { periodDays: d,
    confirmed: confirmedProducts.length ? { items: confirmedProducts.map(p => ({ productId: p.id, title: p.title, revenueUSD: p.revenue, sales: p.sales })), note: 'Platform senkronu' } : { data: 'veri bagli degil' },
    pending: pending.length ? { totals: pending, note: 'Kullanici girisi; icerige dogrudan bagli degil, dogrulanmamis' } : { data: 'veri bagli degil' },
    estimated: perContent.length && pending.length ? { method: 'Affiliate tiklama payina gore dagitim (TAHMIN)', items: perContent } : { data: 'veri bagli degil', clicksTracked: total } };
}
module.exports = { report };
