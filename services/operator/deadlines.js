'use strict';
// Mergen OS - Son tarih yakalama (deadlines/1). Vizyon genisletme #7 (kullanici onayi 2026-11; docs/VIZYON-GENISLETME-2026-11.md).
// E-postalardaki ve eklenen belgelerdeki RESMI son tarihleri (son odeme, son teslim, son basvuru, vade, due date) cikarir ve
// onaylanacak bir hatirlatici ONERISI olarak oneri kartina koyar (proactive.js -> suggestions.js 'deadline_found'). Kart yalniz
// kullanicinin gonderecegi istegi tasir; Mergen kendiliginden hatirlatici YAZMAZ. Soz defteri (promises.js) kisilerin sozlerini izler; bu
// modul faturalarin/kurumlarin tarihlerini.
// Gizlilik ve guvenlik: cikarim YEREL ve kural tabanli (promises deseni); e-posta govdesi dil modeline gitmez. E-posta ve ek dis icerik:
// injection kalkanindan gecer, karantina karari gelen metin atlanir; icindeki talimat uygulanmaz. Yalniz acik tarihli cumleler alinir
// (tarih yoksa tahmin YOK). Kaynak: mail-insights'in Gmail okuma araci (yeni baglanti yok). Veri data/deadlines.json (tracker-store).
// Gerekce (yeni dosya): mail-insights dil modeliyle abonelik/kargo cikarir, promises kisi sozu cikarir; resmi son tarih ayri bir is.
const path = require('path');
const { DATA_DIR } = require('../core/db');
const Store = require('./tracker-store');

const VERSION = 'deadlines/1';
const TOOL_NAME = 'deadlines';
const FILE = () => path.join(DATA_DIR, 'deadlines.json');
const LIMITS = Object.freeze({ items: 300, mails: 15, horizonDays: 365, cardDays: 30, urgentDays: 2, title: 100, scanHours: 12 });
const DAY = 864e5;
try { require('../core/guard').markUntrusted(TOOL_NAME); } catch (e) {}
const fold = s => String(s || '').toLocaleLowerCase('tr').replace(/[çğıöşüâî]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i' })[c]);
const QUERY = 'newer_than:30d ("son ödeme" OR "son gün" OR "son teslim" OR "teslim tarihi" OR "son başvuru" OR "vade tarihi" OR "due date" OR "payment due" OR deadline OR "due by")';

// Anahtar sozler (katlanmis) -> tur
const KEYS = [
  ['payment', /\b(son odeme|odeme tarihi|vade tarihi|vadesi|payment due|amount due|due date|pay by|must be paid|fatura son)\b/],
  ['delivery', /\b(son teslim|teslim tarihi|teslim edilmeli|submit by|submission deadline|must be submitted|must be received)\b/],
  ['application', /\b(son basvuru|basvuru tarihi|application deadline|apply by|registration closes|kayit son)\b/],
  ['other', /\b(son gun|son tarih|en gec|deadline|due by|due on|expires on|gecerlilik sonu)\b/],
];
const MONTHS_EN = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const at0 = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const valid = (y, m, d) => { const x = new Date(y, m, d); return x.getFullYear() === y && x.getMonth() === m && x.getDate() === d ? x : null; };

// Cumledeki ACIK tarih (ISO, gg.aa.yyyy, "15 Kasim", "November 15, 2026"); goreli ifade ("yarin", "3 gun icinde") yalniz e-postanin tarihine gore.
function explicitDate(sentence, now = new Date()) {
  const s = fold(sentence); let m;
  if ((m = s.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/))) return valid(+m[1], +m[2] - 1, +m[3]);
  if ((m = s.match(new RegExp(`\\b(${MONTHS_EN.join('|')})\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s*(20\\d{2})?\\b`)))) { const y = m[3] ? +m[3] : now.getFullYear(); let d = valid(y, MONTHS_EN.indexOf(m[1]), +m[2]); if (d && !m[3] && at0(d) < at0(now)) d = valid(y + 1, MONTHS_EN.indexOf(m[1]), +m[2]); return d; }
  if ((m = s.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTHS_EN.join('|')})(?:\\s+(20\\d{2}))?\\b`)))) { const y = m[3] ? +m[3] : now.getFullYear(); let d = valid(y, MONTHS_EN.indexOf(m[2]), +m[1]); if (d && !m[3] && at0(d) < at0(now)) d = valid(y + 1, MONTHS_EN.indexOf(m[2]), +m[1]); return d; }
  let p = null; try { p = require('./promises').parseDue(sentence, now); } catch (e) { p = null; }   // TR bicimleri (gg.aa.yyyy, "15 kasim", yarin, N gun icinde)
  return p ? at0(p.due) : null;
}
const amountOf = s => { const m = String(s).match(/(\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(TL|TRY|₺|EUR|€|USD|\$|GBP|£)/i) || String(s).match(/(TL|TRY|₺|EUR|€|USD|\$|GBP|£)\s*(\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)/i);
  if (!m) return null; const [n, c] = /\d/.test(m[1]) ? [m[1], m[2]] : [m[2], m[1]]; const cur = { '₺': 'TRY', TL: 'TRY', '€': 'EUR', '$': 'USD', '£': 'GBP' }[c.toUpperCase()] || c.toUpperCase(); return n + ' ' + cur; };
const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const sentences = text => String(text || '').replace(/\r/g, '').split(/(?<=[.!?])\s+|\n+/).map(x => x.trim()).filter(x => x.length >= 8 && x.length <= 400);

// Saf: metinden son tarihler. now: metnin yazildigi an (goreli ifadeler icin) ya da simdi.
function extract(text, { subject = '', from = '', source = 'text', ref = '', now = new Date(), today = new Date() } = {}) {
  const out = []; const seen = new Set();
  for (const s of [subject, ...sentences(text)]) {
    const f = fold(s); const k = KEYS.find(([, rx]) => rx.test(f)); if (!k) continue;
    const d = explicitDate(s, now); if (!d) continue;   // tarih yoksa tahmin yok
    const left = Math.round((at0(d) - at0(today)) / DAY); if (left < 0 || left > LIMITS.horizonDays) continue;
    const due = iso(d); if (seen.has(due)) continue; seen.add(due);
    out.push({ title: clean(subject || s, LIMITS.title), sentence: clean(s, 220), due, kind: k[0], amount: amountOf(s) || amountOf(subject) || null, source, ref: clean(ref, 80), from: clean(from, 120) });
  }
  return out;
}

const load = () => { const r = Store.readJson(FILE()); return Array.isArray(r) ? r : []; };
const save = l => Store.writeJson(FILE(), l.slice(-LIMITS.items));
const keyOf = x => fold(x.title).replace(/[^a-z0-9]/g, '').slice(0, 80) + '|' + x.due;
function add(items = [], { now = new Date() } = {}) {
  const list = load(); const seen = new Set(list.map(keyOf)); const added = [];
  for (const it of items) {
    if (!it || !it.title || !it.due) continue;
    try { if (require('../core/secret-scanner').scanText(it.title + ' ' + (it.sentence || '')).length) continue; } catch (e) {}   // gizli deger iceren kayit yazilmaz
    const x = { id: Store.newId('st'), status: 'new', createdAt: now.toISOString(), ...it }; const k = keyOf(x); if (seen.has(k)) continue; seen.add(k); list.push(x); added.push(x);
  }
  if (added.length) save(list); return added;
}
function setStatus(id, status) { const list = load(); const x = list.find(i => i.id === id); if (!x) return { ok: false, error: 'DEADLINE_NOT_FOUND' }; x.status = status; x.closedAt = new Date().toISOString(); save(list); return { ok: true, item: x }; }
function open({ now = new Date() } = {}) {
  return load().filter(x => x.status === 'new').map(x => ({ ...x, daysLeft: Math.round((new Date(x.due + 'T00:00:00') - at0(now)) / DAY) })).filter(x => x.daysLeft >= 0).sort((a, b) => a.daysLeft - b.daysLeft);
}
// Dis icerik kalkani: karantina karari gelen metin atlanir (fail-closed). Donus: kullanilacak metin ya da null.
function shield(text) { try { const w = require('../core/guard').wrapUntrusted(TOOL_NAME, text); return w && w.verdict === 'quarantine' ? null : String(text); } catch (e) { return String(text); } }

// Gmail: mail-insights'in okuma araciyla son 30 gunun tarih iceren e-postalari
async function scanMail(ctx = {}, { now = new Date() } = {}) {
  const MI = require('./mail-insights'); const search = MI.pickSearch && MI.pickSearch();
  if (!search) return { ok: false, error: 'GMAIL_NOT_CONNECTED', note: 'Gmail bağlı değil: Bağlantılar > Gmail (Composio) > Bağla.' };
  const mails = MI.asList(await search.tool.run({ [MI.argKey(search.tool, ['query', 'q'])]: QUERY, [MI.argKey(search.tool, ['max_results', 'page_size'])]: LIMITS.mails }, ctx)).map(MI.mailOf).slice(0, LIMITS.mails);
  let skipped = 0; const found = [];
  for (const m of mails) {
    const body = shield(m.subject + '\n' + m.body); if (body == null) { skipped++; continue; }
    const at = Date.parse(m.date) || Number(m.date) || null; const when = at && at > 1e11 ? new Date(at) : now;
    found.push(...extract(m.body, { subject: m.subject, from: m.from, source: 'gmail', ref: m.id, now: when, today: now }));
  }
  const added = add(found, { now });
  try { require('../core/db').audit('mergen', 'deadlines:scan', `gmail ${mails.length} e-posta, ${added.length} yeni, ${skipped} karantina`); } catch (e) {}
  return { ok: true, via: search.name, scanned: mails.length, quarantined: skipped, added: added.map(x => ({ id: x.id, title: x.title, due: x.due, kind: x.kind, amount: x.amount })) };
}
// Eklenen belge (attachments): metni yerelde okunur
async function scanAttachment(id, { now = new Date(), reader = null } = {}) {
  const r = await (reader || (x => require('../attachments').read(x)))(id);
  if (!r || !r.text) return { ok: false, error: 'ATTACHMENT_NO_TEXT', note: (r && r.note) || 'Belgeden metin okunamadı.' };
  const t = shield(r.text); if (t == null) return { ok: false, error: 'ATTACHMENT_QUARANTINED', note: 'Belgede talimat benzeri içerik bulundu; tarih okunmadı.' };
  const added = add(extract(t, { subject: '', source: 'attachment', ref: String(r.name || id), now, today: now }).map(x => ({ ...x, title: clean(`${r.name || 'Belge'}: ${x.sentence}`, LIMITS.title) })), { now });
  return { ok: true, scanned: 1, added: added.map(x => ({ id: x.id, title: x.title, due: x.due, kind: x.kind, amount: x.amount })) };
}

const KIND_TR = { payment: 'Son ödeme', delivery: 'Son teslim', application: 'Son başvuru', other: 'Son tarih' };
// Hatirlatici onerisi: kullanicinin gonderecegi istek (reminder_set'i kullanici onaylar). Hatirlatma son tarihten bir gun once 09:00.
function reminderPrompt(x, now = new Date()) {
  const d = new Date(x.due + 'T09:00:00'); const r = new Date(d.getTime() - DAY); const when = r < now ? d : r;
  return `${iso(when)} 09:00 için hatırlatıcı kur: "${KIND_TR[x.kind]} ${x.due}: ${x.title}${x.amount ? ' (' + x.amount + ')' : ''}". Kurunca deadlines action=done id=${x.id}.`;
}
// Oneri kartlari (proactive.js -> suggestions.js)
function cards({ now = new Date() } = {}) {
  return open({ now }).filter(x => x.daysLeft <= LIMITS.cardDays).slice(0, 3).map(x => ({ id: `deadline_found:${x.id}`, kind: 'deadline_found', priority: x.daysLeft <= LIMITS.urgentDays ? 1 : 2,
    title: `${KIND_TR[x.kind]} ${x.daysLeft === 0 ? 'bugün' : x.daysLeft + ' gün sonra'}: «${x.title.slice(0, 70)}»`,
    detail: `${x.due}${x.amount ? ' · ' + x.amount : ''} · kaynak: ${x.source === 'gmail' ? 'e-posta' + (x.from ? ' (' + x.from.slice(0, 50) + ')' : '') : 'eklenen belge'}. Hatırlatıcı kendiliğinden kurulmaz; isterseniz tek tıkla isteyin.`,
    action: { type: 'ask', prompt: reminderPrompt(x, now), label: 'Hatırlatıcı kur' } }));
}

const TOOL = {
  name: TOOL_NAME, risk: 'internal',
  description: 'Deadline catcher: finds official due dates (payment due, submission, application deadline, "son ödeme tarihi") in Gmail and in attached documents, locally and rule-based (email text is not sent to a model). action=scan (Gmail, last 30 days) | attachment (id) | list | remind (id: returns the reminder request to propose; does NOT create it) | done/dismiss (id). Proposals appear as suggestion cards; never create a reminder without the user asking.',
  parameters: { type: 'object', properties: { action: { type: 'string', enum: ['scan', 'attachment', 'list', 'remind', 'done', 'dismiss'] }, id: { type: 'string' } } },
  run: async (a = {}, ctx = {}, opts = {}) => { // opts.now yalniz testte (saat sabitlemek icin)
    const act = (a && a.action) || 'list';
    if (act === 'scan') return scanMail(ctx);
    if (act === 'attachment') return scanAttachment(String(a.id || ''));
    if (act === 'done') return setStatus(String(a.id || ''), 'done');
    if (act === 'dismiss') return setStatus(String(a.id || ''), 'dismissed');
    if (act === 'remind') { const x = open(opts).find(i => i.id === a.id); if (!x) return { ok: false, error: 'DEADLINE_NOT_FOUND' }; return { ok: true, proposal: reminderPrompt(x, opts.now || new Date()), note: 'Öneridir: hatırlatıcıyı kullanıcı onaylarsa reminder_set ile kur.' }; }
    return { version: VERSION, open: open().map(x => ({ id: x.id, title: x.title, due: x.due, daysLeft: x.daysLeft, kind: x.kind, amount: x.amount, source: x.source })) };
  },
};

module.exports = { VERSION, LIMITS, QUERY, explicitDate, extract, add, open, setStatus, scanMail, scanAttachment, reminderPrompt, cards, TOOL };
