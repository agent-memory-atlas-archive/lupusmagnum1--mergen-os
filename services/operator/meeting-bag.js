'use strict';
// Mergen OS - Toplanti cantasi (meeting-bag/1). Kullanici karari 2026-10-23 ("hepsini kur").
// Yaklasan her etkinlik icin tek sayfalik hazirlik: ilgili yerel dosyalar (files-index, yalniz yol), ayni kisi/konudaki son e-postalarin
// konu satirlari (Gmail bagliysa; govde okunmaz/saklanmaz), o kisiyle acik sozler (promises.js) ve CRM kaydi. Proaktif katman
// (proactive.js) aksam ertesi gunun cantasini hazirlar ve toplantidan ~10 dk once centige "hazir" der.
// Gizlilik: dil modeli cagrilmaz; dosya icerigi disari cikmaz; e-posta yalniz konu + gonderen. Hicbir sey gonderilmez.
// Gerekce (yeni dosya): takvim okumasi inbox-calendar-automator.upcomingEvents ile ortak; veri data/meeting-bags.json (tracker-store).
const path = require('path');
const { DATA_DIR } = require('../core/db');
const Store = require('./tracker-store');

const VERSION = 'meeting-bag/1';
const FILE = () => path.join(DATA_DIR, 'meeting-bags.json');
const LIMITS = Object.freeze({ files: 3, mails: 3, events: 8, hours: 36 });
const fold = s => String(s || '').toLocaleLowerCase('tr').replace(/[çğıöşü]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' })[c]);
const STOP = new Set('toplanti gorusme meeting call sync haftalik weekly gunluk daily ile ve icin the and with for online zoom meet teams'.split(' '));
const words = t => [...new Set(fold(t).split(/[^a-z0-9]+/).filter(w => w.length > 2 && !STOP.has(w)))].slice(0, 5);
const people = ev => (ev.attendees || []).map(a => fold(a)).filter(a => a && !/noreply|calendar|resource/.test(a));

// Saf: etkinlik + kaynaklar -> canta
function assemble(ev, { files = [], mails = [], promises = [], crm = [] } = {}) {
  const ppl = people(ev); const w = words(ev.title);
  const related = p => ppl.some(x => fold(p.who).includes(x.split('@')[0]) || x.includes(fold(p.who).split('@')[0] || '\u0000')) || w.some(x => fold(p.text).includes(x));
  const prom = promises.filter(p => p.status === 'open' && related(p)).map(p => ({ id: p.id, text: p.text, direction: p.direction, due: p.due }));
  return { id: String(ev.id), title: ev.title, start: new Date(ev.start).toISOString(), source: ev.source, attendees: ev.attendees || [],
    files: files.slice(0, LIMITS.files), mails: mails.slice(0, LIMITS.mails), promises: prom, crm: crm.slice(0, 3),
    openQuestions: prom.filter(p => p.direction === 'theirs').length, ready: !!(files.length || mails.length || prom.length || crm.length) };
}

function filesFor(ev) {
  const q = words(ev.title).join(' '); if (!q) return [];
  try { const r = require('../files-index').ask({ query: q, k: LIMITS.files }); return [...new Set(((r && r.passages) || []).map(h => String(h.file || '')).filter(Boolean))].slice(0, LIMITS.files); } catch (e) { return []; }
}
async function mailsFor(ev, ctx) {
  const MI = require('./mail-insights'); const s = MI.pickSearch && MI.pickSearch(); if (!s) return [];
  const ppl = people(ev).filter(x => x.includes('@')).slice(0, 3); const w = words(ev.title).slice(0, 3);
  const q = 'newer_than:30d ' + (ppl.length ? '(' + ppl.map(p => 'from:' + p + ' OR to:' + p).join(' OR ') + ')' : w.length ? '(' + w.map(x => 'subject:' + x).join(' OR ') + ')' : ''); if (q.trim() === 'newer_than:30d') return [];
  try { return MI.asList(await s.tool.run({ [MI.argKey(s.tool, ['query', 'q'])]: q, [MI.argKey(s.tool, ['max_results', 'page_size'])]: LIMITS.mails }, ctx)).map(MI.mailOf).map(m => ({ from: m.from, subject: m.subject, date: m.date })).slice(0, LIMITS.mails); } catch (e) { return []; }
}
function crmFor(ev) {
  try { const { db } = require('../core/db'); const ppl = people(ev).map(x => x.split('@')[0]).filter(x => x.length > 2);
    const mails = people(ev).filter(x => x.includes('@'));
    const rows = db.prepare('SELECT name, email, next_action, next_date, notes FROM crm_contacts').all();
    return rows.filter(r => { const n = fold(r.name); return (r.email && mails.includes(fold(r.email))) || ppl.some(p => n.includes(p) || p.includes(n.split(' ')[0] || '\u0000')) || words(ev.title).some(w => n.includes(w)); })
      .map(r => ({ name: r.name, next: r.next_action || null, notes: String(r.notes || '').slice(0, 160) })); } catch (e) { return []; }
}

async function build({ hours = LIMITS.hours, now = new Date() } = {}, ctx = {}) {
  const A = require('./inbox-calendar-automator');
  const up = await A.upcomingEvents({ daysAhead: Math.max(1, Math.ceil(hours / 24)), now }, ctx);
  if (!up.ok) return { ok: false, error: up.error };
  const until = now.getTime() + hours * 3600e3; const proms = require('./promises').open({ now });
  const evs = up.events.filter(e => e.start.getTime() <= until).slice(0, LIMITS.events);
  const bags = [];
  for (const ev of evs) bags.push(assemble(ev, { files: filesFor(ev), mails: await mailsFor(ev, ctx), promises: proms, crm: crmFor(ev) }));
  Store.writeJson(FILE(), { builtAt: now.toISOString(), bags });
  return { ok: true, version: VERSION, sources: up.sources, calendarConnected: up.sources.length > 0, bags };
}
// Kisi radari (3. liste C, 2026-10-23): bir kisi icin CRM kaydi + acik sozler + son e-posta konulari + bu kisiyle son/siradaki toplanti.
// Ayni kaynaklar, ayni gizlilik (model yok, govde okunmaz, hicbir sey gonderilmez). who: ad ya da e-posta.
async function person({ who = '', now = new Date() } = {}, ctx = {}) {
  const w = String(who || '').replace(/[<>"']/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120); if (w.length < 2) return { ok: false, error: 'WHO_REQUIRED' };
  const ev = { id: 'person', title: w.includes('@') ? '' : w, attendees: [w], start: now };
  const bag = assemble(ev, { mails: await mailsFor({ ...ev, title: w }, ctx), promises: require('./promises').open({ now }), crm: crmFor({ ...ev, title: w }) });
  const me = x => people({ attendees: x.attendees || [] }).some(p => { const a = fold(w), l = a.split('@')[0]; return p === a || (l.length > 2 && p.includes(l)) || (a.length > 2 && fold(x.title).includes(a)); }) || (w.length > 2 && fold(x.title).includes(fold(w)));
  const bags = last().bags.filter(me).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const nextMeet = bags.find(b => Date.parse(b.start) >= now.getTime()) || null, lastMeet = [...bags].reverse().find(b => Date.parse(b.start) < now.getTime()) || null;
  const pick = b => b && { title: b.title, start: b.start };
  return { ok: true, who: w, crm: bag.crm, promises: bag.promises, mails: bag.mails, nextMeeting: pick(nextMeet), lastMeeting: pick(lastMeet), empty: !(bag.crm.length || bag.promises.length || bag.mails.length || nextMeet || lastMeet) };
}
function last() { const r = Store.readJson(FILE()); return r && Array.isArray(r.bags) ? r : { builtAt: null, bags: [] }; }

const TOOL = {
  name: 'meeting_bag', risk: 'internal',
  description: 'Toplanti cantasi: onumuzdeki etkinlikler (Google Takvim + CRM + yerel) icin hazirlik: ilgili yerel dosyalar, ayni kisiyle son e-postalarin konu satirlari, o kisiyle acik sozler ve CRM notu. Model cagirmaz, hicbir sey gondermez. build: hazirla (hours, varsayilan 36); last: son hazirlanan canta; person: kisi radari (who: ad/e-posta; CRM, acik sozler, son e-postalar, toplantilar).',
  parameters: { type: 'object', properties: { action: { type: 'string', enum: ['build', 'last', 'person'] }, hours: { type: 'integer' }, who: { type: 'string' } } },
  run: (a = {}, ctx = {}) => (a.action === 'last' ? last() : a.action === 'person' ? person({ who: a.who }, ctx) : build({ hours: Math.max(1, Math.min(168, a.hours | 0 || LIMITS.hours)) }, ctx)),
};

module.exports = { VERSION, LIMITS, assemble, build, last, person, TOOL };
