'use strict';
// Mergen OS - Para kacagi avcisi (money-leaks/1). Kullanici karari 2026-10-23 ("ucuncu oneri listesinin tamamini isleyelim").
// Abonelik listesini (life-trackers 'subscriptions'; e-postadan mail_insights_scan doldurur) bilgisayar kullanimiyla birlestirir:
//   - kullanilmayan: en az 30 gunluk ortam izi varken abonelik adi 30+ gundur hicbir pencerede gorunmedi -> "N gundur acmadiniz, ayda X"
//   - deneme bitiyor: deneme bitisine 2 gun ya da daha az
//   - zam: fiyat gecmisinde son tutar oncekinden yuksek
//   - yillik yenileme: yillik abonelik 7 gun icinde yenilenecek
// Kart eylemi yalniz iptal sayfasi ARAMASIDIR (open_url arama, K0); hicbir sey iptal edilmez, odenmez, gonderilmez.
// Gizlilik: yerel; pencere basliklari disari cikmaz, yalniz "gorundu mu" sorulur. Gerekce (yeni dosya): saf kural + iki salt-okunur kaynak.
const VERSION = 'money-leaks/1';
const LIMITS = Object.freeze({ unusedDays: 30, trialDays: 2, yearlyDays: 7, minHistoryDays: 30, cards: 4 });
const DAY = 864e5;
const fold = s => String(s || '').toLocaleLowerCase('tr').replace(/[çğıöşü]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' })[c]);
const money = (a, c) => (a == null ? '' : `${Math.round(a * 100) / 100} ${c || 'TRY'}`);
const perMonth = s => (s.amount == null ? null : s.cycle === 'yearly' ? s.amount / 12 : s.cycle === 'weekly' ? s.amount * 4.33 : s.amount);
const days = (iso, now) => Math.ceil((Date.parse(iso) - now.getTime()) / DAY);

// Saf: abonelikler + kullanim ozeti -> bulgular. usage: { firstSeen: Date|null, lastSeenByKey: { 'netflix': Date } }
function findLeaks(subs = [], usage = {}, { now = new Date() } = {}) {
  const out = []; const histOk = usage.firstSeen && now.getTime() - usage.firstSeen.getTime() >= LIMITS.minHistoryDays * DAY;
  for (const s of subs) {
    if (!s || !s.name || s.active === false || s.cancelled) continue;
    const key = fold(s.name).split(/\s+/)[0]; const pm = perMonth(s);
    if (s.trialEndDate) { const d = days(s.trialEndDate, now); if (d >= 0 && d <= LIMITS.trialDays) out.push({ kind: 'trial_ending', sub: s, days: d, text: `${s.name} denemesi ${d === 0 ? 'bugün' : d + ' gün sonra'} bitiyor${s.amount != null ? '; sonra ' + money(s.amount, s.currency) + ' çekilecek' : ''}.` }); }
    const ph = Array.isArray(s.priceHistory) ? s.priceHistory : [];
    if (ph.length >= 2 && ph[ph.length - 1].amount > ph[ph.length - 2].amount) out.push({ kind: 'price_up', sub: s, text: `${s.name} zamlandı: ${money(ph[ph.length - 2].amount, s.currency)} → ${money(ph[ph.length - 1].amount, s.currency)}.` });
    if (s.cycle === 'yearly' && s.nextDate) { const d = days(s.nextDate, now); if (d >= 0 && d <= LIMITS.yearlyDays) out.push({ kind: 'yearly_renewal', sub: s, days: d, text: `${s.name} yıllık aboneliği ${d} gün sonra ${money(s.amount, s.currency)} ile yenilenecek.` }); }
    if (histOk && key.length > 2 && s.cycle !== 'trial') {   // deneme icin 'bitiyor' karti yeter
      const last = usage.lastSeenByKey ? usage.lastSeenByKey[key] : null; const idle = last ? Math.floor((now.getTime() - last.getTime()) / DAY) : Math.floor((now.getTime() - usage.firstSeen.getTime()) / DAY);
      if (idle >= LIMITS.unusedDays) out.push({ kind: 'unused', sub: s, days: idle, text: `${s.name} aboneliğini ${last ? idle + ' gündür' : 'kayıt tutulduğundan beri (' + idle + ' gün)'} bu bilgisayarda açmadınız${pm != null ? '; ayda ~' + money(pm, s.currency) : ''}.` });
    }
  }
  const order = { trial_ending: 0, yearly_renewal: 1, price_up: 2, unused: 3 };
  return out.sort((a, b) => order[a.kind] - order[b.kind]);
}

function usageFor(subs, { db } = {}) {
  const D = db || require('../core/db').db; const res = { firstSeen: null, lastSeenByKey: {} };
  try { const f = D.prepare('SELECT MIN(ts) t FROM activity').get(); res.firstSeen = f && f.t ? new Date(String(f.t).replace(' ', 'T')) : null; } catch (e) { return res; }
  for (const s of subs) {
    const key = fold(s.name).split(/\s+/)[0]; if (key.length < 3 || res.lastSeenByKey[key]) continue;
    try { const r = D.prepare("SELECT MAX(ts) t FROM activity WHERE title != '[gizli]' AND (lower(app) LIKE ? OR lower(title) LIKE ?)").get('%' + key + '%', '%' + key + '%'); if (r && r.t) res.lastSeenByKey[key] = new Date(String(r.t).replace(' ', 'T')); } catch (e) {}
  }
  return res;
}

function scan({ now = new Date(), db = null } = {}) {
  let subs = []; try { subs = require('./life-trackers').list('subscriptions'); } catch (e) {}
  return findLeaks(subs, usageFor(subs, { db }), { now });
}

function cards({ now = new Date() } = {}) {
  return scan({ now }).slice(0, LIMITS.cards).map(l => ({ id: `money_leak:${l.kind}:${l.sub.id || fold(l.sub.name)}`, kind: 'money_leak', priority: l.kind === 'trial_ending' ? 1 : 2,
    title: l.text, detail: l.kind === 'unused' ? 'İstemiyorsanız iptal sayfasını bulabilirim; iptali siz yaparsınız. Kullanıyorsanız kartı susturun.' : 'İptal ya da plan değişikliği için iptal sayfasını bulabilirim; hiçbir şeyi kendim iptal etmem.',
    action: { type: 'ask', prompt: `${l.sub.name} aboneliğinin iptal/yönetim sayfasını bul ve tarayıcıda aç (open_url arama); iptal etme, yalnız sayfayı aç.`, label: 'İptal sayfası' } }));
}

// Arac degil: life_tracker action 'leaks' (talimat butcesi: yeni arac adi yerine var olan araca eylem)
function report() { const l = scan(); return { version: VERSION, leaks: l.map(x => ({ kind: x.kind, name: x.sub.name, text: x.text })), note: l.length ? null : 'Kacak bulunmadi (ya da abonelik listesi bos: mail_insights_scan).' }; }

module.exports = { VERSION, LIMITS, findLeaks, scan, cards, report };
