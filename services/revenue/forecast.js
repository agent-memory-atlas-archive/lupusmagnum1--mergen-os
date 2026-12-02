// Mergen OS - Gelir tahmini (revenue-forecast/1). 2026-10-23: time-projection.js ("Monte Carlo" diye sabit 8500 goruntulenme ve
// uydurma abone sayisi) ve temporal-reality.js (sabit formulle "paralel evren" geliri) yerine. SAF hesap + salt-okunur okuma.
// Kaynak: kasa defteri (ledger; kullanicinin girdigi gelir/gider kayitlari, platformla dogrulanmamis) ve aylik gelir hedefi (goals.js).
// Yontem acik: son 30 gunun gunluk ortalamasi ile dogrusal tahmin; onceki 30 gunle karsilastirilan egilim yalniz bilgi olarak verilir.
// Yeterli kayit yoksa sayi uretmez ("veri yok").
'use strict';
const MIN_RECORDS = 5;
const r2 = v => Math.round(v * 100) / 100;

// Saf: charts.build ciktisindan (90 gunluk seri) tahmin. months: 1-12
function project(series, { months = 3 } = {}) {
  const m = Math.max(1, Math.min(12, Math.round(Number(months) || 3)));
  if (!series || (series.records || 0) < MIN_RECORDS) return { available: false, reason: 'NOT_ENOUGH_DATA', records: series ? series.records || 0 : 0, need: MIN_RECORDS,
    note: `Tahmin için en az ${MIN_RECORDS} kasa kaydı gerekir; gelir/gider kayıtları ledger_add ile girilir. Sayı uydurulmaz.` };
  const out = { available: true, months: m, method: 'Son 30 günün günlük ortalaması × gün (doğrusal). Eğilim yalnız bilgi amaçlı.', currencies: {} };
  for (const cur of new Set([...Object.keys(series.income || {}), ...Object.keys(series.expense || {})])) {
    const inc = (series.income || {})[cur] || [], exp = (series.expense || {})[cur] || [];
    const sum = (a, from, to) => r2(a.slice(from, to).reduce((x, y) => x + y, 0));
    const n = Math.max(inc.length, exp.length);
    const inc30 = sum(inc, n - 30, n), incPrev = sum(inc, n - 60, n - 30), exp30 = sum(exp, n - 30, n);
    const dailyNet = (inc30 - exp30) / 30;
    out.currencies[cur] = {
      last30: { income: inc30, expense: exp30, net: r2(inc30 - exp30) },
      prev30Income: incPrev,
      trend: incPrev > 0 ? `${inc30 >= incPrev ? '+' : ''}${Math.round((inc30 - incPrev) / incPrev * 100)}%` : null,
      projection: Array.from({ length: m }, (_, i) => ({ month: i + 1, income: r2(inc30 * (i + 1)), net: r2(dailyNet * 30 * (i + 1)) })),
    };
  }
  if (series.goal && series.goal.monthly) {
    const c = out.currencies[series.goal.currency];
    out.goal = { monthly: series.goal.monthly, currency: series.goal.currency, realizedThisMonth: series.goal.realized, percent: series.goal.percent,
      onTrack: c ? c.last30.income >= series.goal.monthly : false, gap: c ? r2(series.goal.monthly - c.last30.income) : series.goal.monthly };
  }
  out.notes = ['Kasa kayıtları sizin girdiğiniz değerlerdir; platform verisiyle doğrulanmamıştır.', 'Gelecek garanti değildir; bu yalnız geçmiş 30 günün devamı varsayımıdır.'];
  return out;
}

function forecast({ months = 3, now = new Date() } = {}) {
  const series = require('./charts').series({ days: 90, now });
  return project(series, { months });
}

const TOOLS = [{
  name: 'revenue_forecast', risk: 'read',
  description: 'Kasa kayitlarina (ledger) gore 1-12 aylik gelir ve net tahmini: son 30 gunun gunluk ortalamasiyla dogrusal; onceki 30 gune gore egilim ve aylik hedefe uzaklik. Yeterli kayit yoksa sayi uretmez.',
  parameters: { type: 'object', properties: { months: { type: 'integer', description: '1-12 (varsayilan 3)' } } },
  run: a => forecast({ months: (a || {}).months }),
}];

module.exports = { project, forecast, MIN_RECORDS, TOOLS };
