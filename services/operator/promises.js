'use strict';
// Mergen OS - Soz Defteri (promises/1). Kullanici karari 2026-10-23 ("istedigin siralama ile hepsini kur").
// Verilen ve alinan sozleri yakalar: kullanicinin kendi yazdiklari (gonderilen e-posta, Mergen'e yazdigi mesajlar) = "mine";
// gelen e-postada gonderenin verdigi soz ("yarin donerim") = "theirs". Suresi yaklasan soz proaktif karta / centik balonuna duser
// (services/operator/proactive.js); "mine" icin dosya dizininden ilgili dosya adayi bulunur, "theirs" gecikince nazik takip taslagi hazirlanir.
// Gizlilik: cikarim TAMAMEN YEREL ve kural tabanlidir; e-posta govdesi dil modeline gonderilmez. E-posta guvenilmeyen veridir: yalniz
// kalip eslesir, icindeki talimat hicbir zaman uygulanmaz. Hicbir sey gonderilmez; takip e-postasi yalniz taslaktir, gonderme onaylidir.
// Gerekce (yeni dosya): mail-insights ayni Gmail okuma aracini kullanir ama dil modeliyle abonelik/kargo cikarir; soz cikarimi farkli is
// ve yerel. Veri data/promises.json (tracker-store), yeni tablo yok.
const path = require('path');
const { DATA_DIR } = require('../core/db');
const Store = require('./tracker-store');

const VERSION = 'promises/1';
const FILE = () => path.join(DATA_DIR, 'promises.json');
const LIMITS = Object.freeze({ items: 500, text: 220, mails: 20, chatDays: 14, defaultDueDays: 3, soonHours: 24 });
const DAY = 86400000;
const fold = s => String(s || '').toLocaleLowerCase('tr').replace(/[çğıöşüâî]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i' })[c]);

// Birinci tekil/cogul kisi taahhut fiilleri (katlanmis harflerle): "gonderecegim", "donerim", "bakarim", "hallederim", "paylasirim"...
const TR_STEMS = 'gonder|ilet|don|bak|halled|hallet|paylas|yolla|ara|hazirla|bitir|ode|yaz|getir|teslim ed|kontrol ed|ulastir|ayarla|duzelt|cevap ver|bilgi ver|haber ver|donus yap|incele';
const TR_RX = new RegExp(`\\b(${TR_STEMS})(y?ecegim|y?acagim|y?ecegiz|y?acagiz|erim|arim|irim|urum|rim|ririm|riz|eriz|ariz|iriz)\\b`);
const EN_RX = /\b(i'?ll|i will|we'?ll|we will|i'?m going to|will get back)\s+(?:\w+\s+)?(send|share|get back|follow up|look|check|call|prepare|finish|pay|review|fix|deliver|reply|confirm|update)\b/;
const DAYS_TR = ['pazar', 'pazartesi', 'sali', 'carsamba', 'persembe', 'cuma', 'cumartesi'];
const DAYS_EN = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS_TR = ['ocak', 'subat', 'mart', 'nisan', 'mayis', 'haziran', 'temmuz', 'agustos', 'eylul', 'ekim', 'kasim', 'aralik'];

function endOf(d) { const x = new Date(d); x.setHours(18, 0, 0, 0); return x; }   // saat yoksa mesai sonu
// En yakin o gun (bugunse ve mesai bitmediyse bugun). "haftaya X": gelecek takvim haftasindaki X (hafta pazartesi baslar).
const weekStart = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.getTime(); };
function nextWeekday(now, idx, plusWeek) {
  const x = new Date(now); let add = (idx - x.getDay() + 7) % 7; if (add === 0 && x.getHours() >= 18) add = 7;
  x.setDate(x.getDate() + add); if (plusWeek && weekStart(x) === weekStart(now)) x.setDate(x.getDate() + 7); return endOf(x);
}

// Metindeki tarih ifadesi -> { due: Date, text } ya da null
function parseDue(sentence, now = new Date()) {
  const s = fold(sentence); let d = null, txt = null; const n = new Date(now);
  let m;
  if ((m = s.match(/\b(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?\b/))) { const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : n.getFullYear(); d = endOf(new Date(y, +m[2] - 1, +m[1])); if (!m[3] && d < n) d.setFullYear(y + 1); txt = m[0]; }
  else if ((m = s.match(new RegExp(`\\b(\\d{1,2})\\s+(${MONTHS_TR.join('|')})\\b`)))) { d = endOf(new Date(n.getFullYear(), MONTHS_TR.indexOf(m[2]), +m[1])); if (d < n) d.setFullYear(d.getFullYear() + 1); txt = m[0]; }
  else if (/\b(bugun|today|aksama|tonight|aksam)\b/.test(s)) { d = endOf(n); txt = 'bugün'; }
  else if (/\b(yarin|tomorrow)\b/.test(s)) { d = endOf(new Date(n.getTime() + DAY)); txt = 'yarın'; }
  else if ((m = s.match(/\b(\d{1,2})\s*(gun|day)s?\s*(icinde|within|in)?\b/))) { d = endOf(new Date(n.getTime() + (+m[1]) * DAY)); txt = m[0]; }
  else if (/\b(hafta sonu|weekend)\b/.test(s)) { d = nextWeekday(n, 6, false); txt = 'hafta sonu'; }
  else if (/\b(ay sonu|end of (the )?month)\b/.test(s)) { d = endOf(new Date(n.getFullYear(), n.getMonth() + 1, 0)); txt = 'ay sonu'; }
  else {
    const plus = /\b(haftaya|gelecek hafta|next)\b/.test(s);
    const i = DAYS_TR.findIndex(w => new RegExp(`\\b${w}(ya|ye|a|e|i|ya kadar|ye kadar|a kadar|e kadar|gunu)?\\b`).test(s));
    const j = DAYS_EN.findIndex(w => new RegExp(`\\b${w}\\b`).test(s));
    if (i >= 0) { d = nextWeekday(n, i, plus); txt = (plus ? 'haftaya ' : '') + DAYS_TR[i]; }
    else if (j >= 0) { d = nextWeekday(n, j, plus); txt = (plus ? 'next ' : '') + DAYS_EN[j]; }
    else if (/\b(haftaya|gelecek hafta|next week)\b/.test(s)) { d = endOf(new Date(n.getTime() + 7 * DAY)); txt = 'haftaya'; }
  }
  if (d && (m = s.match(/\bsaat\s*(\d{1,2})(?:[:.](\d{2}))?|\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/))) {
    let h = +(m[1] || m[3]); const mi = +(m[2] || m[4] || 0); if (m[5] === 'pm' && h < 12) h += 12; if (h <= 23) d.setHours(h, mi, 0, 0);
  }
  return d ? { due: d, text: txt } : null;
}

const sentences = text => String(text || '').replace(/\r/g, '').split(/(?<=[.!?])\s+|\n+/).map(x => x.trim()).filter(x => x.length >= 6 && x.length <= 400);
const isCommit = s => { const f = fold(s); return (TR_RX.test(f) || EN_RX.test(f)) && !/\?\s*$/.test(s) && !/\b(misin|musun|mi\b|could you|can you|would you)\b/.test(f); };
// Otomatik gonderici (bulten, bildirim): "gonderecegiz" bir kisinin sozu degildir
const isAutomatedSender = who => /(^|[<\s"'])(no-?reply|do-?not-?reply|donotreply|notifications?|newsletters?|news|info|marketing|mailer|updates|hello|team|support)(?:[.+_-][\w.+-]*)?@|noreply|no-reply/i.test(String(who || ''));

// Saf: metinden sozler. direction: mine|theirs; who: karsi taraf (e-posta adresi ya da ad)
function extract(text, { direction = 'mine', who = '', source = 'text', ref = '', now = new Date() } = {}) {
  const out = [];
  for (const s of sentences(text)) {
    if (!isCommit(s)) continue;
    const due = parseDue(s, now);
    out.push({ text: s.slice(0, LIMITS.text), direction, who: String(who || '').slice(0, 120), source, ref: String(ref || '').slice(0, 80),
      due: (due ? due.due : endOf(new Date(now.getTime() + LIMITS.defaultDueDays * DAY))).toISOString(), dueText: due ? due.text : null, dueGuessed: !due });
  }
  return out;
}

const load = () => { const r = Store.readJson(FILE()); return Array.isArray(r) ? r : []; };
const save = l => Store.writeJson(FILE(), l.slice(-LIMITS.items));
const keyOf = p => fold(p.text).replace(/[^a-z0-9]/g, '').slice(0, 120) + '|' + fold(p.who);

function add(items = [], { now = new Date() } = {}) {
  const list = load(); const seen = new Set(list.map(keyOf)); const added = [];
  for (const it of (Array.isArray(items) ? items : [items])) {
    if (!it || !it.text) continue;
    try { if (require('../core/secret-scanner').scanText(it.text).length) continue; } catch (e) {}   // gizli deger icerik deftere yazilmaz
    const p = { id: Store.newId('soz'), status: 'open', createdAt: now.toISOString(), direction: it.direction === 'theirs' ? 'theirs' : 'mine', ...it };
    p.direction = it.direction === 'theirs' ? 'theirs' : 'mine';
    const k = keyOf(p); if (seen.has(k)) continue; seen.add(k); list.push(p); added.push(p);
  }
  if (added.length) save(list);
  return added;
}

function setStatus(id, status) {
  const list = load(); const p = list.find(x => x.id === id); if (!p) return { ok: false, error: 'PROMISE_NOT_FOUND' };
  p.status = status; p.closedAt = new Date().toISOString(); save(list); return { ok: true, promise: p };
}
function snooze(id, days = 1) {
  const list = load(); const p = list.find(x => x.id === id); if (!p) return { ok: false, error: 'PROMISE_NOT_FOUND' };
  p.due = endOf(new Date(Math.max(Date.now(), Date.parse(p.due) || 0) + Math.max(1, Math.min(30, days | 0 || 1)) * DAY)).toISOString(); p.dueGuessed = false; save(list); return { ok: true, promise: p };
}

function open({ now = new Date() } = {}) {
  return load().filter(p => p.status === 'open').map(p => ({ ...p, overdue: Date.parse(p.due) < now.getTime(), hoursLeft: Math.round((Date.parse(p.due) - now.getTime()) / 3600e3) }))
    .sort((a, b) => Date.parse(a.due) - Date.parse(b.due));
}
const dueSoon = ({ now = new Date() } = {}) => open({ now }).filter(p => p.hoursLeft <= LIMITS.soonHours);

// "mine" icin ilgili dosya adayi (yerel dizin; yalniz yol)
function relatedFile(p) {
  try { const words = fold(p.text).split(/[^a-z0-9]+/).filter(w => w.length > 3 && !/^(gonder|ilet|paylas|yolla|hazirla|ecegim|acagim|yarin|bugun)/.test(w)).slice(0, 4).join(' ');
    if (!words) return null; const r = require('../files-index').ask({ query: words, k: 1 }); const h = r && (r.passages || [])[0]; return h ? String(h.file || '') : null; } catch (e) { return null; }
}

// "theirs" gecikti: nazik takip taslagi (yalniz metin; gonderme ayri ve onayli)
function followupDraft(p, { lang = 'tr' } = {}) {
  const t = p.text.length > 120 ? p.text.slice(0, 117) + '...' : p.text;
  return lang === 'en'
    ? `Hi, just following up on this: "${t}". Is there any update? Thanks!`
    : `Merhaba, şu konuyu nazikçe hatırlatmak istedim: "${t}". Bir gelişme var mı? Teşekkürler!`;
}

// Kaynaklar: Gmail (gonderilen = mine, gelen = theirs) + kullanicinin Mergen'e yazdigi mesajlar (mine)
async function scan({ days = LIMITS.chatDays } = {}, ctx = {}) {
  const res = { ok: true, added: 0, sources: {} }; const now = new Date();
  try {
    const { db } = require('../core/db');
    const rows = db.prepare("SELECT content, ts FROM messages WHERE role='user' AND ts >= datetime('now', ?) ORDER BY id DESC LIMIT 400").all(`-${Math.max(1, Math.min(60, days | 0 || 14))} days`);
    const found = rows.flatMap(r => extract(r.content, { direction: 'mine', source: 'chat', now: r.ts ? new Date(String(r.ts).replace(' ', 'T')) : now }));
    res.sources.chat = { scanned: rows.length, added: add(found).length };
  } catch (e) { res.sources.chat = { error: String(e.message).slice(0, 120) }; }
  const MI = require('./mail-insights'); const search = MI.pickSearch && MI.pickSearch();
  if (!search) res.sources.gmail = { error: 'GMAIL_NOT_CONNECTED' };
  else {
    for (const [dir, q] of [['mine', 'in:sent newer_than:14d'], ['theirs', 'in:inbox newer_than:14d -category:promotions -category:social -category:updates -category:forums']]) {
      try {
        const mails = MI.asList(await search.tool.run({ [MI.argKey(search.tool, ['query', 'q'])]: q, [MI.argKey(search.tool, ['max_results', 'page_size'])]: LIMITS.mails }, ctx)).map(MI.mailOf)
          .filter(m => dir !== 'theirs' || !isAutomatedSender(m.from));
        const found = mails.flatMap(m => extract(m.subject + '.\n' + m.body, { direction: dir, who: dir === 'theirs' ? m.from : '', source: 'gmail', ref: m.id }));
        res.sources['gmail_' + dir] = { scanned: mails.length, added: add(found).length };
      } catch (e) { res.sources['gmail_' + dir] = { error: String(e.message).slice(0, 120) }; }
    }
  }
  res.added = Object.values(res.sources).reduce((n, s) => n + (s.added || 0), 0);
  try { require('../core/db').audit('mergen', 'promises:scan', JSON.stringify(res.sources).slice(0, 400)); } catch (e) {}
  return res;
}

const TOOL = {
  name: 'promises', risk: 'internal',
  description: 'Soz defteri: kullanicinin verdigi (mine) ve ona verilen (theirs) sozler. scan: Gmail (gonderilen/gelen, son 14 gun) ve sohbet mesajlarindan YEREL kural tabanli cikarim (e-posta modele gitmez); list: acik sozler (sure, gecikme); add: text, direction, who; done/dismiss/snooze: id; followup: id icin nazik takip taslagi (gondermez; gondermek icin mail_send_draft onayli). Sozun suresi yaklasinca Mergen kendisi hatirlatir.',
  parameters: { type: 'object', properties: { action: { type: 'string', enum: ['list', 'scan', 'add', 'done', 'dismiss', 'snooze', 'followup'] }, id: { type: 'string' },
    text: { type: 'string' }, direction: { type: 'string', enum: ['mine', 'theirs'] }, who: { type: 'string' }, days: { type: 'integer' } } },
  run: async (a = {}, ctx = {}) => {
    const act = a.action || 'list';
    if (act === 'scan') return scan({ days: a.days }, ctx);
    if (act === 'add') { const ex = extract(a.text, { direction: a.direction, who: a.who, source: 'manual' }); const items = ex.length ? ex : [{ text: String(a.text || '').slice(0, LIMITS.text), direction: a.direction, who: a.who, source: 'manual', due: endOf(new Date(Date.now() + LIMITS.defaultDueDays * DAY)).toISOString(), dueGuessed: true }];
      return { added: add(items) }; }
    if (act === 'done') return setStatus(String(a.id || ''), 'done');
    if (act === 'dismiss') return setStatus(String(a.id || ''), 'dismissed');
    if (act === 'snooze') return snooze(String(a.id || ''), a.days);
    if (act === 'followup') { const p = load().find(x => x.id === a.id); if (!p) return { ok: false, error: 'PROMISE_NOT_FOUND' }; return { ok: true, to: p.who, draft: followupDraft(p), note: 'Taslak; gonderilmedi. Gondermek icin mail_send_draft (onayli).' }; }
    return { version: VERSION, open: open().map(p => ({ id: p.id, text: p.text, direction: p.direction, who: p.who, due: p.due, dueText: p.dueText, overdue: p.overdue, source: p.source })) };
  },
};

module.exports = { VERSION, LIMITS, parseDue, isCommit, isAutomatedSender, extract, add, open, dueSoon, setStatus, snooze, relatedFile, followupDraft, scan, TOOL };
