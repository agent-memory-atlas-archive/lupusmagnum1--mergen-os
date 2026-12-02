'use strict';
// Mergen OS - Yanitsiz e-posta radari (unanswered/1). Kullanici karari 2026-10-23 (4. oneri listesi 4).
// Gonderdiginiz ve yanit bekleyen (soru/rica iceren) e-postalardan 3–14 gun once gidip hala yanit gelmeyenleri bulur. Kaynak bagli Gmail
// araci (okuma serbest): `in:sent` ve gelen kutusu. Yanit sayilan: ayni konusmadan (threadId) ya da alicinin adresinden gonderimden SONRA
// gelen herhangi bir e-posta. Model cagrilmaz; e-posta GONDERILMEZ. Kart "uslubumla nazik takip taslagi hazirla" der; taslak ve gonderme
// mevcut onayli yoldan (mail_send_draft) gecer. Saklanan: alici, konu, tarih (data/unanswered.json; govde yok).
// Gerekce (yeni dosya): saf eslestirme + gunluk durum; arac yeni ad almaz (mail_insights_scan kind 'unanswered').
const path = require('path');
const { DATA_DIR } = require('../core/db');
const Store = require('./tracker-store');

const VERSION = 'unanswered/1';
const LIMITS = Object.freeze({ minDays: 3, maxDays: 14, sent: 25, inbox: 60, items: 8, everyH: 24 });
const FILE = () => path.join(DATA_DIR, 'unanswered.json');
const ASKS = /\?|rica|lütfen|lutfen|dönüş|donus|haber ver|bekliyorum|bilgi verir|could you|can you|would you|let me know|please|looking forward|waiting for/i;
const addr = s => { const m = String(s || '').match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g); return m ? m.map(x => x.toLowerCase()) : []; };
const tsOf = v => { const n = Number(v); if (Number.isFinite(n) && n > 1e11) return n; const t = Date.parse(String(v || '')); return Number.isFinite(t) ? t : null; };
const me = m => ({ id: String(m.messageId || m.id || ''), thread: String(m.threadId || m.thread_id || ''), from: String(m.sender || m.from || ''), to: String(m.to || m.recipient || m.recipients || ''),
  subject: String(m.subject || '').slice(0, 160), ts: tsOf(m.messageTimestamp || m.internalDate || m.date), body: String(m.messageText || m.preview || m.snippet || m.body || '').slice(0, 1500) });

// Saf: gonderilen + gelen -> yanitsizlar
function match(sent = [], inbox = [], { now = Date.now() } = {}) {
  const out = [];
  for (const s of sent) {
    if (!s.ts) continue; const days = (now - s.ts) / 864e5; if (days < LIMITS.minDays || days > LIMITS.maxDays) continue;
    if (!ASKS.test(s.subject + ' ' + s.body.split(/\n\s*(>|On .+ wrote:)/)[0])) continue;
    const to = addr(s.to); if (!to.length) continue;
    const replied = inbox.some(r => r.ts && r.ts > s.ts && ((s.thread && r.thread === s.thread) || addr(r.from).some(a => to.includes(a))));
    if (!replied) out.push({ id: s.id, to: to[0], subject: s.subject || '(konu yok)', sentAt: new Date(s.ts).toISOString().slice(0, 10), days: Math.floor(days) });
  }
  return out.sort((a, b) => b.days - a.days).slice(0, LIMITS.items);
}

async function scan({ now = new Date() } = {}, ctx = {}) {
  const MI = require('./mail-insights'); const s = MI.pickSearch();
  if (!s) return { ok: false, error: 'GMAIL_NOT_CONNECTED', note: 'Gmail bağlı değil: Bağlantılar > Gmail (Composio) > Bağla.' };
  const q = (query, n) => s.tool.run({ [MI.argKey(s.tool, ['query', 'q'])]: query, [MI.argKey(s.tool, ['max_results', 'page_size'])]: n }, ctx).then(o => MI.asList(o).map(me));
  let sent, inbox;
  try { sent = await q(`in:sent newer_than:${LIMITS.maxDays}d older_than:${LIMITS.minDays}d`, LIMITS.sent); inbox = await q(`-in:sent newer_than:${LIMITS.maxDays + 1}d`, LIMITS.inbox); }
  catch (e) { return { ok: false, error: 'GMAIL_READ_FAILED', note: String(e.message).slice(0, 120) }; }
  const items = match(sent, inbox, { now: now.getTime() });
  Store.writeJson(FILE(), { at: now.toISOString(), items });
  return { ok: true, scanned: sent.length, items, note: items.length ? 'Takip için: "şu e-postaya üslubumla nazik takip taslağı hazırla" deyin; gönderme yine onayınızla.' : 'Yanıt bekleyen e-posta yok.' };
}
function last() { return Store.readJson(FILE()) || { at: null, items: [] }; }
const due = (now = new Date()) => { const l = last(); return !l.at || now - Date.parse(l.at) >= LIMITS.everyH * 3600e3; };

function cards({ now = new Date() } = {}) {
  const l = last(); if (!l.items || !l.items.length || now - Date.parse(l.at) > 48 * 3600e3) return [];
  const top = l.items[0];
  return [{ id: 'unanswered:' + l.items.map(x => x.id).join(',').slice(0, 60), kind: 'unanswered_mail', priority: 2, title: `${l.items.length} e-postanız yanıt bekliyor`,
    detail: l.items.slice(0, 3).map(x => `${x.to} — "${x.subject.slice(0, 50)}" (${x.days} gün)`).join('; ') + '.',
    action: { type: 'ask', prompt: `${top.to} adresine ${top.sentAt} tarihinde gönderdiğim "${top.subject}" e-postasına yanıt gelmedi. Önce mail_insights_scan kind=style ile üslubumu al, sonra kısa ve nazik bir takip taslağı hazırla ve göndermeden önce onayıma sun.`, label: 'Takip taslağı' } }];
}

module.exports = { VERSION, LIMITS, match, scan, last, due, cards };
