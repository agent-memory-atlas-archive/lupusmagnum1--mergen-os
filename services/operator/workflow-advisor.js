'use strict';
// Mergen OS - Workflow danismani (advisor/0; docs/MARKETPLACE-PLAN.md §10 madde 4, kullanici "devam et" 2026-10-24).
// "Tekrar eden isini bul, hedefine bagla, hazir workflow oner": LLM KULLANMAZ, disari CIKMAZ, HICBIR SEY KURMAZ.
//   - Tekrar: son 14 gunde en az 3 kez yapilan benzer istekler (skills/live.candidates; yalniz kullanicinin kendi mesajlari).
//   - Hedef: aylik gelir hedefi (revenue/goals) ayin bu gununde olmasi gerekenin gerisindeyse gelire hizmet eden sablonlar.
//   - Esleme: sablonun Turkce/Ingilizce anahtar sozcukleri (asagidaki KEYS) istekte geciyor mu. Kurulu/onayli olanlar onerilmez.
//   - Cikti yalniz oneri: magaza sayfasina baglanti. Kurmak yine kullanicinin tiklamasi + mevcut onaylar.
const VERSION = 'advisor/0';
const LIMITS = Object.freeze({ max: 5, minHits: 1 });
// Sablon -> anahtar sozcukler (kucuk harf, Turkce karakterler katlanir). Yeni sablon eklenince buraya yazilir; yoksa yalniz hedef kuralindan gelir.
const KEYS = Object.freeze({
  'inbox-triage': ['e posta', 'eposta', 'mail', 'gelen kutu', 'gmail', 'yanit', 'cevap'], 'morning-inbox-brief': ['e posta', 'mail', 'gelen kutu', 'sabah', 'okunmamis'],
  'morning-focus-plan': ['bugun', 'gunu planla', 'gun plani', 'sabah plani', 'ne yapmaliyim', 'oncelik'], 'plan-my-week': ['hafta', 'haftalik plan', 'haftami planla'],
  'weekly-review-coach': ['haftalik ozet', 'hafta nasil', 'bu hafta ne yaptim', 'gozden gecir'], 'weekly-report-flow': ['haftalik rapor', 'rapor hazirla', 'hafta raporu'],
  'daily-standup': ['dun ne yaptim', 'durum ozeti', 'standup', 'gunluk ozet'], 'catch-me-up': ['ne kacirdim', 'neler oldu', 'bildirim', 'ozetle beni'],
  'meeting-follow-up': ['toplanti', 'gorusme', 'kayit', 'dokum', 'takip maili'], 'after-meeting-follow-up': ['toplanti sonra', 'toplantidan sonra', 'takip maili', 'toplanti takip'],
  'meeting-follow-up-flow': ['toplanti kaydi', 'dokum', 'transkript'], 'meeting-prep-brief': ['toplanti hazirl', 'gorusmeye hazirl', 'kiminle gorus', 'toplantim var'],
  'call-prep-brief': ['arama hazirl', 'gorusme hazirl', 'bugunku toplanti'], 'crm-follow-ups': ['musteri', 'takip', 'crm', 'sponsor'], 'stale-deals-audit': ['firsat', 'anlasma', 'teklif', 'crm', 'musteri'],
  'lead-finder': ['musteri bul', 'potansiyel musteri', 'sponsor bul', 'lead'], 'competitor-watch': ['rakip', 'rakipler'], 'brand-mention-watch': ['adim geciyor', 'bahsed', 'marka', 'mention'],
  'feed-digest': ['reddit', 'hackernews', 'rss', 'akis', 'haber ozet'], 'hn-digest-to-notes': ['hackernews', 'teknoloji haber', 'hn'], 'weekly-news-brief': ['gundem', 'haber', 'manset'],
  'video-to-notes': ['youtube video', 'videoyu ozetle', 'video ozet', 'not cikar'], 'youtube-comment-digest': ['yorum', 'youtube yorum'], 'trend-to-ideas': ['trend', 'video fikri', 'icerik fikri'],
  'content-repurpose-pack': ['paylasim', 'sosyal medya', 'post', 'yeniden kullan'], 'link-summary': ['linki ozetle', 'baglanti', 'sayfayi ozetle', 'link'],
  'compare-options': ['karsilastir', 'hangisi daha iyi', 'fiyat karsilastir'], 'product-idea-check': ['urun fikri', 'dijital urun'], 'trip-planner': ['gezi', 'seyahat', 'tatil', 'bavul'],
  'money-check': ['harcama', 'gelir', 'para', 'butce'], 'monthly-money-report': ['aylik rapor', 'harcama', 'gelir gider'], 'money-leaks-and-returns': ['abonelik', 'iade', 'garanti', 'deneme sure'],
  'monthly-invoice-pack': ['fatura', 'muhasebe', 'muhasebeci'], 'pc-tidy-up': ['indirilenler', 'disk', 'temizle', 'bilgisayar yavas'], 'deep-focus-start': ['odaklan', 'odak', 'calisma oturumu', 'pomodoro'],
  'focus-and-energy-check': ['yorgun', 'tukenmis', 'mola'], 'document-action-items': ['belge', 'pdf', 'sozlesme', 'ekteki'], 'ci-failure-triage': ['test hata', 'build', 'derleme', 'ci'],
});
// Aylik gelir hedefine hizmet eden sablonlar (gerideyken onerilir)
const REVENUE = Object.freeze(['lead-finder', 'crm-follow-ups', 'stale-deals-audit', 'trend-to-ideas', 'content-repurpose-pack', 'youtube-comment-digest', 'competitor-watch', 'product-idea-check']);
const fold = s => String(s || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

function catalogItems(root) {
  const fs = require('fs'); const path = require('path'); const out = [];
  try { const c = JSON.parse(fs.readFileSync(path.join(root, 'marketplace', 'mergen-marketplace.json'), 'utf8')); for (const p of c.packages || []) out.push({ name: p.id, title: p.title, kind: 'recipe', schedule: p.schedule || null }); } catch (e) {}
  try { for (const t of require('./flows').templates()) out.push({ name: t.name, title: t.title, kind: 'flow', schedule: t.schedule || null }); } catch (e) {}
  return out;
}
// Saf cekirdek: veri -> oneriler (testte veri enjekte edilir)
function advise({ repeats = [], goal = null, items = [], installed = new Set(), now = new Date() } = {}) {
  const props = new Map(); const add = (it, why, score) => { if (installed.has(it.name)) return; const p = props.get(it.name) || { ...it, why: [], score: 0 }; p.why.push(why); p.score += score; props.set(it.name, p); };
  for (const r of repeats) { const text = ' ' + fold(r.request) + ' ';
    for (const it of items) { const keys = KEYS[it.name] || []; const hits = keys.filter(k => text.includes(' ' + fold(k)) || text.includes(fold(k) + ' ')); if (hits.length >= LIMITS.minHits) add(it, `Son iki haftada ${r.times} kez benzer bir istek: "${String(r.request).slice(0, 80)}"`, r.times * 10 + hits.reduce((n, k) => n + k.split(' ').length, 0)); } }   // cok sozcuklu (ozgul) eslesme daha agir
  if (goal && goal.goalSet && goal.behind) for (const it of items.filter(x => REVENUE.includes(x.name))) add(it, `Aylık gelir hedefi geride (%${goal.pct} gerçekleşti, ayın %${goal.expectedPct}'i geçti); bu workflow satış ve içerik hattını besler`, 5);
  return [...props.values()].sort((a, b) => b.score - a.score).slice(0, LIMITS.max).map(p => ({ name: p.name, title: p.title, kind: p.kind, schedule: p.schedule, why: p.why.slice(0, 2), score: p.score, href: '/store' }));
}
// Hedef durumu: gerceklesen / hedef < ayin gecen kismi - 10 puan ise geride
function goalState(now = new Date()) {
  try { const r = require('../revenue/goals').report({ now }); if (!r.goalSet) return { goalSet: false };
    const pct = Math.round(Number(r.percent != null ? r.percent : r.pct || 0)); const expectedPct = Math.round((r.day / r.daysInMonth) * 100);
    return { goalSet: true, pct, expectedPct, behind: pct < expectedPct - 10 }; } catch (e) { return { goalSet: false }; }
}
function installedNames() {
  const s = new Set(); try { for (const x of require('../skills/live').list()) if (x.status !== 'disabled') s.add(x.name); } catch (e) {}
  try { for (const f of require('./flows').list()) s.add(f.name); } catch (e) {} return s;
}
function report({ now = new Date() } = {}) {
  let repeats = []; try { repeats = require('../skills/live').candidates({ now }); } catch (e) {}
  const goal = goalState(now); const items = catalogItems(require('../core/paths').ROOT);
  return { version: VERSION, readOnly: true, usesLLM: false, goal, repeats: repeats.length, proposals: advise({ repeats, goal, items, installed: installedNames(), now }) };
}
module.exports = { VERSION, LIMITS, KEYS, REVENUE, fold, advise, goalState, report, catalogItems };
