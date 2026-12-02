// Mergen OS - Kisisel takip listeleri (life-trackers/1). 2026-10-23, kullanici karari: "B grubundakileri gercek veriye cevirelim".
// Eski dokuz modul (abonelik, mutfak, evcil hayvan, bakim, ozel gunler, kargo, butce, ekstre, randevu) ilk acilista uydurma kayit
// yaziyor ve sahte sonuc uretiyordu (sabit market fiyatlari, uydurma kargo durumu, ekstre okunamayinca 4500 TL borc...).
// Kurallar:
//   - Veri yalniz kullanicidan (sohbet/HUD), e-postadan (abonelik ve kargo tarayicisi) ya da kasadan (ledger) gelir. Ornek kayit yok.
//   - Hesaplar gercek tarihlere dayanir; bilinmeyen deger "bilinmiyor" kalir, tahmin uydurulmaz (kargo durumu, teslim tarihi, fiyat).
//   - Her liste data/life/<ad>.json dosyasindadir (tracker-store: atomik yazma, test modunda yazmaz).
'use strict';
const path = require('path');
const { DATA_DIR, db, audit } = require('../core/db');
const Store = require('./tracker-store');

const DIR = path.join(DATA_DIR, 'life');
const DAY = 86400000;
const MAX_ITEMS = 500;

const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const iso = d => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const parseDate = v => { if (!v) return null; const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return null; const d = new Date(+m[1], +m[2] - 1, +m[3]); return isNaN(d) ? null : d; };
const daysUntil = d => Math.round((d - today()) / DAY);
const clampInt = (v, lo, hi, d) => { const n = Math.round(Number(v)); return v == null || v === '' || !Number.isFinite(n) ? d : Math.max(lo, Math.min(hi, n)); };
const str = (v, n = 120) => String(v == null ? '' : v).trim().slice(0, n);
const num = v => { const n = Number(String(v == null ? '' : v).replace(',', '.')); return Number.isFinite(n) ? n : null; };
const money = n => Math.round(n * 100) / 100;

// Ayin belirli gunu (31 -> o ayin son gunu): abonelik yenileme gunu icin
function monthDay(year, month, day) { const last = new Date(year, month + 1, 0).getDate(); return new Date(year, month, Math.min(day, last)); }
// Yillik tarih (MM-DD ya da YYYY-MM-DD) icin bir sonraki gelis; 29 Subat artik olmayan yilda 28 Subat
function nextAnnual(v) {
  const m = String(v || '').match(/^(?:\d{4}-)?(\d{2})-(\d{2})$/); if (!m) return null;
  const t = today(); let d = monthDay(t.getFullYear(), +m[1] - 1, +m[2]);
  if (d < t) d = monthDay(t.getFullYear() + 1, +m[1] - 1, +m[2]);
  return d;
}

// ---- Kargo sirketi tahmini (takip numarasi bicimine gore; kesin degil) ve resmi takip sayfasi
const CARRIERS = [
  { name: 'Trendyol Express', re: /^TY[0-9A-Z]{6,}$/i, url: 'https://kargotakip.trendyol.com/?trackingCode=' },
  { name: 'PTT Kargo', re: /^(?:KP\d{11}|[A-Z]{2}\d{9}TR)$/i, url: 'https://gonderitakip.ptt.gov.tr/Track/Verify?q=' },
  { name: 'Kolay Gelsin', re: /^KG[0-9A-Z]{6,}$/i, url: 'https://kolaygelsin.com/takip/' },
  { name: 'Yurtiçi Kargo', re: /^\d{12}$/, url: 'https://www.yurticikargo.com/tr/online-servisler/gonderi-sorgula?code=' },
  { name: 'Aras Kargo', re: /^\d{13,14}$/, url: 'https://kargotakip.araskargo.com.tr/?code=' },
];
function detectCarrier(code, override) {
  const c = str(code, 60).replace(/\s+/g, '');
  if (override) { const hit = CARRIERS.find(x => x.name.toLowerCase().startsWith(String(override).toLowerCase().slice(0, 4))); if (hit) return { name: hit.name, url: hit.url + encodeURIComponent(c), guessed: false }; return { name: str(override, 40), url: null, guessed: false }; }
  const hit = CARRIERS.find(x => x.re.test(c));
  return hit ? { name: hit.name, url: hit.url + encodeURIComponent(c), guessed: true } : { name: 'Bilinmiyor', url: null, guessed: true };
}

// ---- Ekstre satiri ayristirma: yalniz gercekten okunan satirlar; okunamazsa hata (uydurma toplam yok)
const CATEGORY_WORDS = [
  ['Market', /market|gida|gıda|migros|carrefour|bim|a101|şok|sok |file |macro/i],
  ['Yeme-içme', /cafe|kafe|kahve|starbucks|restoran|restaurant|yemek|burger|pizza|döner|doner|getir yemek|yemeksepeti/i],
  ['Abonelik ve yazılım', /netflix|spotify|youtube|google|apple|icloud|amazon prime|disney|exxen|blutv|openai|anthropic|microsoft|adobe|github/i],
  ['Ulaşım', /akaryakit|akaryakıt|opet|shell|petrol ofisi|bp |taksi|uber|bitaksi|otopark|hgs|ogs|metro|istanbulkart/i],
  ['Faturalar', /elektrik|doğalgaz|dogalgaz|su idaresi|turkcell|vodafone|türk telekom|turk telekom|superonline|internet/i],
  ['Alışveriş', /trendyol|hepsiburada|n11|amazon|zara|lc waikiki|defacto|boyner|ikea|teknosa|mediamarkt/i],
  ['Sağlık', /eczane|hastane|klinik|doktor|optik/i],
];
const categoryOf = desc => (CATEGORY_WORDS.find(([, re]) => re.test(desc)) || ['Diğer'])[0];
function parseStatementText(raw) {
  const out = [];
  for (const line of String(raw || '').split(/\r?\n/)) {
    const m = line.match(/(\d{2})[./-](\d{2})[./-](\d{2,4})\s+(.+?)\s+(-?\d{1,3}(?:[.\s]\d{3})*(?:,\d{2})|-?\d+(?:[.,]\d{2})?)\s*(?:TL|TRY|₺)?\s*$/i);
    if (!m) continue;
    let amt = m[5].replace(/\s/g, ''); amt = /,\d{2}$/.test(amt) ? amt.replace(/\./g, '').replace(',', '.') : amt;
    const n = Number(amt); if (!Number.isFinite(n) || n === 0) continue;
    const y = m[3].length === 2 ? '20' + m[3] : m[3];
    const desc = str(m[4], 100);
    out.push({ date: `${y}-${m[2]}-${m[1]}`, description: desc, amount: money(n), category: categoryOf(desc) });
  }
  return out;
}

// ---- Liste tanimlari: alanlar (temizleme) ve durum hesabi
const T = {
  subscriptions: {
    label: 'Abonelikler',
    clean: a => ({ name: str(a.name, 80), amount: num(a.amount), currency: str(a.currency || 'TRY', 5).toUpperCase(), cycle: ['monthly', 'yearly', 'weekly', 'trial'].includes(a.cycle) ? a.cycle : 'monthly',
      renewalDay: a.renewalDay != null ? Math.max(1, Math.min(31, Math.round(num(a.renewalDay) || 1))) : null, nextDate: parseDate(a.nextDate) ? iso(parseDate(a.nextDate)) : null,
      trialEndDate: parseDate(a.trialEndDate) ? iso(parseDate(a.trialEndDate)) : null, cancelUrl: /^https:\/\//.test(String(a.cancelUrl || '')) ? str(a.cancelUrl, 300) : null, source: str(a.source || 'manual', 20), note: str(a.note, 200) }),
    required: ['name'],
    nextCharge(s) {
      if (s.cycle === 'trial') return parseDate(s.trialEndDate);
      const nd = parseDate(s.nextDate); const t = today();
      if (nd) { let d = nd; const step = s.cycle === 'yearly' ? 'y' : s.cycle === 'weekly' ? 'w' : 'm'; let guard = 0;
        while (d < t && guard++ < 600) d = step === 'y' ? new Date(d.getFullYear() + 1, d.getMonth(), d.getDate()) : step === 'w' ? new Date(d.getTime() + 7 * DAY) : monthDay(d.getFullYear(), d.getMonth() + 1, nd.getDate());
        return d; }
      if (s.renewalDay && s.cycle === 'monthly') { let d = monthDay(t.getFullYear(), t.getMonth(), s.renewalDay); if (d < t) d = monthDay(t.getFullYear(), t.getMonth() + 1, s.renewalDay); return d; }
      return null;
    },
    status(items, { daysAhead = 7 } = {}) {
      const upcoming = [], trials = [], unknown = [], increases = []; const monthly = {};
      for (const s of items) {
        const d = this.nextCharge(s);
        if (s.cycle === 'trial') { if (d) { const n = daysUntil(d); if (n >= 0 && n <= daysAhead) trials.push({ id: s.id, name: s.name, daysLeft: n, date: iso(d), cancelUrl: s.cancelUrl }); } else unknown.push(s.name); continue; }
        if (d) { const n = daysUntil(d); if (n >= 0 && n <= daysAhead) upcoming.push({ id: s.id, name: s.name, amount: s.amount, currency: s.currency, date: iso(d), daysLeft: n }); } else unknown.push(s.name);
        if (s.amount != null) monthly[s.currency] = money((monthly[s.currency] || 0) + (s.cycle === 'yearly' ? s.amount / 12 : s.cycle === 'weekly' ? s.amount * 52 / 12 : s.amount));
        const h = (s.priceHistory || []).filter(x => x && x.amount != null);
        if (h.length >= 2 && h[h.length - 1].amount > h[h.length - 2].amount) increases.push({ name: s.name, from: h[h.length - 2].amount, to: h[h.length - 1].amount, currency: s.currency, date: h[h.length - 1].date });
      }
      upcoming.sort((a, b) => a.daysLeft - b.daysLeft);
      return { count: items.length, monthlyTotals: monthly, upcoming, trialsEnding: trials, priceIncreases: increases, ...(unknown.length ? { noDateKnown: unknown } : {}) };
    },
  },
  pantry: {
    label: 'Mutfak',
    clean: a => ({ name: str(a.name, 80), quantity: num(a.quantity), unit: str(a.unit || 'adet', 15), minQuantity: num(a.minQuantity), expiry: parseDate(a.expiry) ? iso(parseDate(a.expiry)) : null, note: str(a.note, 120) }),
    required: ['name'],
    status(items, { daysAhead = 5 } = {}) {
      const low = items.filter(i => i.quantity != null && i.minQuantity != null && i.quantity < i.minQuantity);
      const expiring = items.filter(i => i.expiry && daysUntil(parseDate(i.expiry)) <= daysAhead).map(i => ({ name: i.name, expiry: i.expiry, daysLeft: daysUntil(parseDate(i.expiry)) }));
      return { count: items.length, shoppingList: low.map(i => ({ name: i.name, need: money(i.minQuantity - i.quantity), unit: i.unit })), expiringSoon: expiring.sort((a, b) => a.daysLeft - b.daysLeft),
        note: 'Fiyat karşılaştırması yapılmaz (gerçek fiyat verisi yok); istenirse web_search ile güncel fiyat aranır.' };
    },
  },
  maintenance: {
    label: 'Bakım takvimi',
    clean: a => ({ name: str(a.name, 80), lastDone: parseDate(a.lastDone) ? iso(parseDate(a.lastDone)) : null, everyDays: a.everyDays != null ? Math.max(1, Math.round(num(a.everyDays) || 0)) : null,
      nextDue: parseDate(a.nextDue) ? iso(parseDate(a.nextDue)) : null, note: str(a.note, 200) }),
    required: ['name'],
    due(t) { const nd = parseDate(t.nextDue); if (nd) return nd; const ld = parseDate(t.lastDone); return ld && t.everyDays ? new Date(ld.getTime() + t.everyDays * DAY) : null; },
    status(items, { daysAhead = 30 } = {}) {
      const rows = items.map(t => { const d = this.due(t); return { id: t.id, name: t.name, due: d ? iso(d) : null, daysLeft: d ? daysUntil(d) : null }; });
      return { count: items.length, overdue: rows.filter(r => r.daysLeft != null && r.daysLeft < 0), upcoming: rows.filter(r => r.daysLeft != null && r.daysLeft >= 0 && r.daysLeft <= daysAhead).sort((a, b) => a.daysLeft - b.daysLeft),
        ...(rows.some(r => r.due == null) ? { noDateKnown: rows.filter(r => r.due == null).map(r => r.name) } : {}) };
    },
    // "yaptim" denince: son yapilma bugun, bir sonraki tarih aralikla yeniden hesaplanir
    done(t) { return { ...t, lastDone: iso(today()), nextDue: t.everyDays ? iso(new Date(today().getTime() + t.everyDays * DAY)) : null }; },
  },
  milestones: {
    label: 'Özel günler',
    clean: a => ({ person: str(a.person, 80), event: str(a.event || 'Doğum günü', 60), date: /^(?:\d{4}-)?\d{2}-\d{2}$/.test(String(a.date || '')) ? String(a.date) : null,
      interests: (Array.isArray(a.interests) ? a.interests : String(a.interests || '').split(',')).map(x => str(x, 40)).filter(Boolean).slice(0, 10), note: str(a.note, 200) }),
    required: ['person', 'date'],
    status(items, { daysAhead = 14 } = {}) {
      const up = items.map(m => { const d = nextAnnual(m.date); return d ? { id: m.id, person: m.person, event: m.event, date: iso(d), daysLeft: daysUntil(d), interests: m.interests } : null; })
        .filter(x => x && x.daysLeft <= daysAhead).sort((a, b) => a.daysLeft - b.daysLeft);
      return { count: items.length, upcoming: up, note: up.length ? 'Hediye fikri istenirse ilgi alanlarına göre sohbette önerilir.' : undefined };
    },
  },
  pets: {
    label: 'Evcil hayvanlar',
    clean: a => ({ name: str(a.name, 60), species: str(a.species, 30), birthDate: parseDate(a.birthDate) ? iso(parseDate(a.birthDate)) : null, vet: str(a.vet, 120),
      reminders: (Array.isArray(a.reminders) ? a.reminders : []).slice(0, 20).map(r => ({ task: str(r.task, 80), dueDate: parseDate(r.dueDate) ? iso(parseDate(r.dueDate)) : null, everyDays: r.everyDays != null ? Math.max(1, Math.round(num(r.everyDays) || 0)) : null })).filter(r => r.task) }),
    required: ['name'],
    status(items, { daysAhead = 14 } = {}) {
      const due = [];
      for (const p of items) for (const r of p.reminders || []) { const d = parseDate(r.dueDate); if (d && daysUntil(d) <= daysAhead) due.push({ pet: p.name, task: r.task, date: r.dueDate, daysLeft: daysUntil(d) }); }
      return { count: items.length, due: due.sort((a, b) => a.daysLeft - b.daysLeft), ...(items.some(p => !(p.reminders || []).length) ? { note: 'Hatırlatıcısı olmayan hayvanlar için aşı/ilaç tarihlerini ekleyebilirsiniz.' } : {}) };
    },
  },
  packages: {
    label: 'Kargolar',
    clean: a => { const c = detectCarrier(a.trackingNumber, a.carrier); return { trackingNumber: str(a.trackingNumber, 60).replace(/\s+/g, ''), carrier: c.name, carrierGuessed: c.guessed, trackingUrl: c.url,
      description: str(a.description, 120), status: str(a.status || 'bilinmiyor', 60), statusText: str(a.statusText, 200), expected: parseDate(a.expected) ? iso(parseDate(a.expected)) : null, source: str(a.source || 'manual', 20), delivered: a.delivered === true,
      // Iade ve garanti bekcisi (4. liste 2): teslim tarihi (teslim isaretlenince bugun), cayma suresi 14 gun, garanti 24 ay varsayilan
      deliveredAt: parseDate(a.deliveredAt) ? iso(parseDate(a.deliveredAt)) : a.delivered === true ? iso(today()) : null,
      returnDays: clampInt(a.returnDays, 0, 90, 14), warrantyMonths: clampInt(a.warrantyMonths, 0, 120, 24) }; },
    required: ['trackingNumber'],
    status(items) {
      const open = items.filter(p => !p.delivered);
      return { count: items.length, open: open.length, arrivingToday: open.filter(p => p.expected === iso(today())).map(p => p.description || p.trackingNumber),
        packages: open.map(p => ({ id: p.id, description: p.description, carrier: p.carrier + (p.carrierGuessed ? ' (tahmin)' : ''), status: p.status, expected: p.expected, trackingUrl: p.trackingUrl })),
        note: 'Durum yalnız e-postadan ya da sizden gelir; kargo sitesi sorgulanmaz. Güncel durum için takip bağlantısını açın.' };
    },
  },
  budget: {
    label: 'Bütçe limitleri',
    clean: a => ({ category: str(a.category, 40), monthlyLimit: num(a.monthlyLimit), currency: str(a.currency || 'TRY', 5).toUpperCase() }),
    required: ['category'],
    status(items, { month } = {}) {
      const m = /^\d{4}-\d{2}$/.test(String(month || '')) ? month : iso(today()).slice(0, 7);
      const spent = {};
      try { for (const r of db.prepare("SELECT source, SUM(amount) s FROM ledger WHERE kind='expense' AND currency='TRY' AND strftime('%Y-%m', ts)=? GROUP BY source").all(m)) spent[r.source || 'Diğer'] = money((spent[r.source || 'Diğer'] || 0) + r.s); } catch (e) {}
      for (const st of list('statements')) for (const t of st.transactions || []) if (String(t.date).startsWith(m) && t.amount > 0) spent[t.category] = money((spent[t.category] || 0) + t.amount);
      const rows = items.map(b => { const s = spent[b.category] || 0; return { category: b.category, limit: b.monthlyLimit, spent: s, pct: b.monthlyLimit ? Math.round(s / b.monthlyLimit * 100) : null }; });
      const unbudgeted = Object.keys(spent).filter(k => !items.some(b => b.category === k)).map(k => ({ category: k, spent: spent[k] }));
      return { month: m, categories: rows, warnings: rows.filter(r => r.pct != null && r.pct >= 80).map(r => `${r.category}: limitin %${r.pct}'i kullanıldı`), unbudgeted,
        totalSpent: money(Object.values(spent).reduce((a, b) => a + b, 0)), source: 'kasa (ledger) giderleri + içe aktarılan ekstreler' };
    },
  },
  statements: {
    label: 'Kart ekstreleri',
    clean: a => ({ bank: str(a.bank || a.bankName || 'Banka', 40), period: /^\d{4}-\d{2}$/.test(String(a.period || '')) ? a.period : null, totalDue: num(a.totalDue), dueDate: parseDate(a.dueDate) ? iso(parseDate(a.dueDate)) : null, transactions: Array.isArray(a.transactions) ? a.transactions.slice(0, 1000) : [] }),
    required: ['bank'],
    status(items) {
      return { count: items.length, statements: items.slice(0, 12).map(s => ({ id: s.id, bank: s.bank, period: s.period, totalDue: s.totalDue, dueDate: s.dueDate, daysToDue: s.dueDate ? daysUntil(parseDate(s.dueDate)) : null, transactions: (s.transactions || []).length })) };
    },
  },
  appointments: {
    label: 'Randevular',
    clean: a => ({ service: str(a.service || a.serviceName, 80), contact: str(a.contact || a.contactPerson, 80), when: str(a.when, 60), preferredDates: (Array.isArray(a.preferredDates) ? a.preferredDates : []).map(x => str(x, 40)).slice(0, 5),
      status: ['draft', 'requested', 'confirmed', 'done', 'cancelled'].includes(a.status) ? a.status : 'draft', note: str(a.note, 200) }),
    required: ['service'],
    status(items) {
      return { count: items.length, open: items.filter(i => !['done', 'cancelled'].includes(i.status)).map(i => ({ id: i.id, service: i.service, contact: i.contact, when: i.when, status: i.status, draftMessage: draftMessage(i) })) };
    },
  },
};
function draftMessage(i) {
  const dates = (i.preferredDates || []).length ? ` ${i.preferredDates.join(' veya ')} için` : '';
  return `Merhaba${i.contact ? ' ' + i.contact : ''},${dates} ${i.service} randevusu almak istiyorum. Uygun saatinizi yazabilir misiniz? Teşekkürler.`;
}

const file = name => path.join(DIR, name + '.json');
function list(name) { const r = Store.readJson(file(name)); return Array.isArray(r) ? r : []; }
function save(name, items) { return Store.writeJson(file(name), items.slice(0, MAX_ITEMS)); }

function add(name, item = {}) {
  const def = T[name]; if (!def) throw new Error('LIFE_TRACKER_UNKNOWN');
  const clean = def.clean(item);
  for (const k of def.required) if (clean[k] == null || clean[k] === '') throw new Error(`LIFE_FIELD_REQUIRED: ${k}`);
  const items = list(name); if (items.length >= MAX_ITEMS) throw new Error('LIFE_TRACKER_FULL');
  const row = { id: Store.newId(name.slice(0, 4)), ...clean, createdAt: new Date().toISOString() };
  if (name === 'subscriptions' && row.amount != null) row.priceHistory = [{ date: iso(today()), amount: row.amount }];
  items.push(row); save(name, items);
  audit('user', 'life:add', `${name} ${row.id}`);
  return row;
}
function update(name, id, patch = {}) {
  const def = T[name]; if (!def) throw new Error('LIFE_TRACKER_UNKNOWN');
  const items = list(name); const i = items.findIndex(x => x.id === id); if (i < 0) throw new Error('LIFE_ITEM_NOT_FOUND');
  const prev = items[i];
  let next = { ...prev, ...Object.fromEntries(Object.entries(def.clean({ ...prev, ...patch })).filter(([k]) => k in patch || k in prev)), updatedAt: new Date().toISOString() };
  if (name === 'maintenance' && patch.done === true) next = def.done(next);
  if (name === 'subscriptions' && next.amount != null && next.amount !== prev.amount) next.priceHistory = [...(prev.priceHistory || []), { date: iso(today()), amount: next.amount }].slice(-24);
  items[i] = next; save(name, items);
  audit('user', 'life:update', `${name} ${id}`);
  return next;
}
function remove(name, id) {
  if (!T[name]) throw new Error('LIFE_TRACKER_UNKNOWN');
  const items = list(name); const left = items.filter(x => x.id !== id); if (left.length === items.length) throw new Error('LIFE_ITEM_NOT_FOUND');
  save(name, left); audit('user', 'life:remove', `${name} ${id}`);
  return { removed: id };
}
function status(name, opts = {}) { const def = T[name]; if (!def) throw new Error('LIFE_TRACKER_UNKNOWN'); return { tracker: name, label: def.label, ...def.status(list(name), opts) }; }

// Ekstre metnini ice aktar: okunan satir yoksa HATA (eski surum 4500 TL uyduruyordu). Ayni ekstre (banka+donem+satir ozeti) iki kez eklenmez.
function importStatement({ rawText, bank, bankName, period, totalDue, dueDate } = {}) {
  const tx = parseStatementText(rawText);
  if (!tx.length) throw new Error('STATEMENT_NO_LINES: Metinde "GG.AA.YYYY açıklama tutar" biçiminde satır bulunamadı. PDF ise önce metnini çıkarın (attachment_read).');
  const sig = require('crypto').createHash('sha1').update(JSON.stringify(tx)).digest('hex').slice(0, 16);
  if (list('statements').some(s => s.sig === sig)) throw new Error('STATEMENT_DUPLICATE: Bu ekstre zaten içe aktarılmış.');
  const row = add('statements', { bank: bank || bankName, period: period || tx[0].date.slice(0, 7), totalDue, dueDate, transactions: tx });
  const items = list('statements'); const i = items.findIndex(x => x.id === row.id); items[i].sig = sig; save('statements', items);
  const byCat = {}; for (const t of tx) if (t.amount > 0) byCat[t.category] = money((byCat[t.category] || 0) + t.amount);
  return { id: row.id, bank: row.bank, period: row.period, transactions: tx.length, totalSpent: money(tx.filter(t => t.amount > 0).reduce((a, t) => a + t.amount, 0)), byCategory: byCat, totalDue: row.totalDue, dueDate: row.dueDate };
}

// Eski modullerin dosyalarindaki ornek kayitlar bir kez temizlenir; kullanicinin ekledigi kayit varsa yeni listeye tasinir.
const LEGACY = {
  subscriptions: { file: 'subscriptions.json', seeds: ['sub-netflix', 'sub-spotify', 'sub-cloud-trial'], map: x => ({ name: x.name, amount: x.amount, currency: x.currency, cycle: x.isTrial ? 'trial' : x.billingCycle, renewalDay: x.renewalDay, trialEndDate: x.trialEndDate, cancelUrl: x.cancelUrl }) },
  pantry: { file: 'pantry-inventory.json', seeds: ['pantry-coffee', 'pantry-milk', 'pantry-olive-oil', 'pantry-eggs'], map: x => ({ name: x.name, quantity: x.quantity, unit: x.unit, minQuantity: x.minThreshold }) },
  pets: { file: 'pets.json', seeds: ['pet-tarcin'], map: x => ({ name: x.name, species: x.type || x.species, vet: x.vetContact }) },
  maintenance: { file: 'maintenance-tasks.json', seeds: ['maint-kombi', 'maint-car-inspection', 'maint-ac-filter'], map: x => ({ name: x.name || x.title, lastDone: x.lastDone, everyDays: x.intervalDays, nextDue: x.nextDue || x.dueDate }) },
  milestones: { file: 'milestones.json', seeds: ['mile-anniversary', 'mile-best-friend'], map: x => ({ person: x.person, event: x.event, date: x.date, interests: x.interests }) },
  packages: { file: 'packages.json', seeds: ['pkg-trendyol-1', 'pkg-amazon-1'], map: x => ({ trackingNumber: x.trackingNumber, carrier: x.carrier, description: x.description }) },
  statements: { file: 'bank-statements.json', seeds: ['stmt-isbank-sample'], map: null },
  appointments: { file: 'concierge-bookings.json', seeds: ['booking-barber'], map: x => ({ service: x.serviceName || x.service, contact: x.contactPerson, preferredDates: x.preferredDates }) },
};
let migrated = false;
function migrateLegacy() {
  if (migrated) return; migrated = true;
  if (require('../core/safety').TEST_MODE) return;
  for (const [name, L] of Object.entries(LEGACY)) {
    const f = path.join(DATA_DIR, L.file);
    const left = Store.loadList(f, L.seeds);
    if (!left.length || !L.map || list(name).length) continue;
    for (const x of left) { try { add(name, { ...L.map(x), source: 'legacy' }); } catch (e) {} }
  }
}

const NAMES = Object.keys(T);
const TOOL = {
  name: 'life_tracker', risk: 'internal',
  description: 'Kisisel takip listeleri (action leaks: para kacagi - acilmayan abonelik, biten deneme, zam; iptal etmez; action returns: teslim edilen kargolarin iade son gunu ve garanti bitisi; action invoices: ayin fatura dosyalari + tek onayli paket plani): subscriptions (abonelik/deneme), pantry (mutfak stogu), maintenance (kombi, arac muayenesi gibi bakimlar), milestones (dogum gunu/yildonumu), pets (asi/ilac hatirlatma), packages (kargo), budget (aylik kategori limiti; harcama kasadan ve ekstrelerden hesaplanir), statements (kart ekstresi), appointments (randevu taslagi). action: status (ozet; varsayilan), list, add, update (id + item; bakim icin item.done=true "yaptim" demektir), remove (id), import_statement (item.rawText ekstre metni). Ornek veri yoktur; bilinmeyen deger uydurulmaz.',
  parameters: { type: 'object', properties: {
    tracker: { type: 'string', enum: NAMES }, action: { type: 'string', enum: ['status', 'list', 'add', 'update', 'remove', 'import_statement', 'leaks', 'returns', 'invoices'] }, month: { type: 'string', description: 'invoices icin YYYY-MM' },
    id: { type: 'string' }, item: { type: 'object', description: 'Eklenecek/guncellenecek alanlar (ornek abonelik: name, amount, currency, cycle monthly|yearly|weekly|trial, renewalDay ya da nextDate YYYY-MM-DD, trialEndDate, cancelUrl).' },
    daysAhead: { type: 'integer' } }, required: ['tracker'] },
  run: (a = {}) => {
    migrateLegacy();
    const name = String(a.tracker || ''); const act = a.action || 'status';
    if (act === 'list') return { tracker: name, items: (T[name] ? list(name) : (() => { throw new Error('LIFE_TRACKER_UNKNOWN'); })()) };
    if (act === 'add') return add(name, a.item || {});
    if (act === 'update') return update(name, String(a.id || ''), a.item || {});
    if (act === 'remove') return remove(name, String(a.id || ''));
    if (act === 'import_statement') return importStatement(a.item || {});
    if (act === 'invoices') return require('./invoice-pack').find({ month: a.month });   // ay sonu fatura paketi (4. liste 3): plan dondurur, kendisi dokunmaz
    if (act === 'returns') return require('./returns-watch').report();   // iade ve garanti bekcisi (4. liste 2)
    if (act === 'leaks') return require('./money-leaks').report();   // para kacagi (2026-10-23): kullanilmayan abonelik, biten deneme, zam, yillik yenileme
    return status(name, { daysAhead: a.daysAhead });
  },
};

module.exports = { NAMES, TOOL, list, add, update, remove, status, importStatement, detectCarrier, parseStatementText, categoryOf, nextAnnual, migrateLegacy, _T: T };
