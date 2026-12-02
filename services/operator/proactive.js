'use strict';
// Mergen OS - Proaktif katman (proactive/1). Kullanici karari 2026-10-23 ("istedigin siralama ile hepsini kur").
// Yeni ozelliklerin (basari hafizasi, soz defteri, rutin avcisi, toplanti cantasi, olay kurallari, uyurken bolum, deger makbuzu) TEK
// bulusma noktasi. Ikinci zamanlayici/bildirim sistemi kurulmaz:
//   - Kartlar mevcut oneri sayfasina (suggestions.js) `proactive` kaynagi olarak girer (susturma/geri alma oradaki gibi calisir).
//   - Dürtmeler mevcut olaylarla gider: eventBus 'companion:nudge' (centik balonu) + core/push (telefon; abonelik varsa).
//   - Tur: modulun kendi unref'li araligi (health-scan deseni); test modunda baslamaz; kill switch ve sessiz saatlerde dürtmez.
// Her dürtme kimligiyle bir kez gider (data/proactive-state.json). Hicbir tur bir sey GONDERMEZ ya da onaysiz yazmaz: olay kurallari
// kendi guvenlik cizgisiyle calisir (event-rules.js), digerleri yalniz okur ve yerel taslak/fikir uretir.
// Gerekce (yeni dosya): yedi ozelligin zamanlama ve bildirim isini cekirdege dagitmamak icin tek yer.
const path = require('path');
const { DATA_DIR } = require('../core/db');
const Store = require('./tracker-store');

const VERSION = 'proactive/1';
const FILE = () => path.join(DATA_DIR, 'proactive-state.json');
const LIMITS = Object.freeze({ tickMs: 5 * 60e3, promiseScanH: 6, bagEveryH: 3, meetLeadMin: 12, promiseLeadH: 3, eveningHour: 20, sent: 300 });
const H = 3600e3;
const dayOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hm = iso => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const when = (iso, now) => { const d = new Date(iso); const days = Math.round((new Date(dayOf(d)) - new Date(dayOf(now))) / 864e5); return (days === 0 ? 'bugün' : days === 1 ? 'yarın' : days < 0 ? `${-days} gün önce` : `${days} gün sonra`) + ' ' + hm(iso); };
const state = () => Store.readJson(FILE()) || { sent: [], last: {} };
const put = s => Store.writeJson(FILE(), { ...s, sent: (s.sent || []).slice(-LIMITS.sent) });
const safe = (fn, d) => { try { const v = fn(); return v === undefined ? d : v; } catch (e) { return d; } };
const card = (kind, key, priority, title, detail, action) => ({ id: kind + (key ? ':' + key : ''), kind, priority, title, detail, action });

// ---- Kartlar (oneri sayfasi): saf okuma
function cards({ now = new Date() } = {}) {
  const out = [];
  // 1) Soz defteri: suresi 24 saat icinde dolan / gecikmis sozler
  for (const p of safe(() => require('./promises').dueSoon({ now }), []).slice(0, 3)) {
    if (p.direction === 'mine') {
      const f = safe(() => require('./promises').relatedFile(p), null);
      out.push(card('promise_mine', p.id, p.overdue ? 1 : 2, `${p.overdue ? 'Gecikti' : 'Söz yaklaşıyor'}: "${p.text.slice(0, 80)}"`, `Süre: ${when(p.due, now)}${p.dueGuessed ? ' (tarih yazılmamıştı, 3 gün varsaydım)' : ''}.${f ? ' İlgili dosya: ' + f : ''}`,
        { type: 'ask', prompt: `Şu sözümü yerine getirmeme yardım et: "${p.text}"${f ? ` (ilgili dosya: ${f})` : ''}. Gerekiyorsa e-posta taslağı hazırla ve onayıma sun. Bitince promises done id=${p.id}.`, label: 'Hazırla' }));
    } else if (p.overdue) {
      out.push(card('promise_theirs', p.id, 2, `${p.who || 'Karşı taraf'} sözünü tutmadı: "${p.text.slice(0, 80)}"`, `Süre ${when(p.due, now)} doldu. Nazik bir takip taslağı hazırlayabilirim; gönderme yine sizin onayınızla.`,
        { type: 'ask', prompt: `promises followup id=${p.id} ile nazik takip taslağı hazırla ve ${p.who || 'gönderene'} gidecek e-posta olarak onayıma sun.`, label: 'Takip taslağı' }));
    }
  }
  // 2) Toplanti cantasi: 3 saat icinde baslayan, hazirligi olan etkinlik
  for (const b of safe(() => require('./meeting-bag').last().bags, []).filter(b => { const t = Date.parse(b.start) - now.getTime(); return t > -15 * 60e3 && t < 3 * H && b.ready; }).slice(0, 2))
    out.push(card('meeting_bag', b.id, 2, `"${b.title}" ${when(b.start, now)}: çantası hazır`, `${b.files.length} dosya, ${b.mails.length} e-posta, ${b.promises.length} açık söz${b.openQuestions ? ' (' + b.openQuestions + ' tanesi karşı taraftan bekleniyor)' : ''}.`,
      { type: 'ask', prompt: `"${b.title}" toplantısının çantasını göster (meeting_bag last) ve kısa bir hazırlık özeti çıkar.`, label: 'Çantayı aç' }));
  // 3) Uyurken bolum
  const co = safe(() => require('../creator/overnight').card(now), null); if (co) out.push(co);
  // 4) Rutin avcisi
  for (const c of safe(() => require('./routine-miner').cards({ now }), [])) out.push(c);
  // 5) Basari hafizasi: bu hafta ogrenilen yollar
  const learned = safe(() => require('../core/success-paths').learnedThisWeek({ now: now.getTime() }), []);
  if (learned.length) out.push(card('paths_learned', dayOf(now).slice(0, 8) + learned.length, 3, `Bu hafta ${learned.length} işi nasıl yaptığınızı öğrendim`, `Aynısını yeniden istediğinizde planı modele kurdurmadan tek onayla sunacağım: ${learned.slice(0, 3).map(p => '"' + p.title + '"').join(', ')}. Yanlış öğrendiğim varsa unutturabilirsiniz.`,
    { type: 'ask', prompt: 'Öğrendiğin yolları listele (success_paths list).', label: 'Göster' }));
  // 7) Para kacagi avcisi (3. liste F)
  for (const c of safe(() => require('./money-leaks').cards({ now }), [])) out.push(c);
  // 10) Odak makbuzu ve verimli saatler (4. liste 5, 6)
  for (const c of safe(() => require('./work-rhythm').cards({ now }), [])) out.push(c);
  // 11) Ay sonu fatura paketi (4. liste 3)
  for (const c of safe(() => require('./invoice-pack').cards({ now }), [])) out.push(c);
  // 12) Indirilenler duzenleyici (4. liste 8)
  for (const c of safe(() => require('./digital-declutter').cards({ now }), [])) out.push(c);
  // 9) Yanitsiz e-posta radari (4. liste 4)
  for (const c of safe(() => require('./unanswered').cards({ now }), [])) out.push(c);
  // 13) Son tarih yakalama (vizyon #7, 2026-11-05): hatirlatici ONERISI; kart yalniz istegi tasir
  for (const c of safe(() => require('./deadlines').cards({ now }), [])) out.push(c);
  // 8) Iade ve garanti bekcisi (4. liste 2)
  for (const c of safe(() => require('./returns-watch').cards({ now }), [])) out.push(c);
  // 6) Deger makbuzu (aksam)
  if (now.getHours() >= LIMITS.eveningHour) { const v = safe(() => require('./receipt').report({ now }).value, null); if (v && v.minutes >= 5) out.push(card('value_receipt', dayOf(now), 3, `Bugün tahminen ~${v.minutes} dk kazandırdım`, 'Makbuzda ne yaptığım, ne harcadığım ve bilgisayardan dışarı ne çıktığı yan yana.', { type: 'open', href: '/receipt', label: 'Makbuz' })); }
  return out;
}

// Kisi radari (3. liste C): toplanti durtmesine karsi tarafin CRM sonraki adimi ve son e-posta konusu (cantada zaten var; yeni okuma yok)
function personLine(b) {
  const c = (b.crm || [])[0], m = (b.mails || [])[0]; const bits = [];
  if (c) bits.push(c.name + (c.next ? ': ' + String(c.next).slice(0, 60) : ''));
  if (m && m.subject) bits.push(`son e-posta "${String(m.subject).slice(0, 50)}"`);
  return bits.length ? ' ' + bits.join(' · ') + '.' : '';
}

// ---- Dürtmeler: kart degil, an (centik balonu + telefon). Saf: aday listesi
function nudges({ now = new Date() } = {}) {
  const out = [];
  for (const p of safe(() => require('./promises').open({ now }), [])) {
    if (p.direction === 'mine' && p.hoursLeft <= LIMITS.promiseLeadH && p.hoursLeft > -24) out.push({ id: 'p:' + p.id, text: `Söz: "${p.text.slice(0, 90)}" — ${when(p.due, now)}.`, href: '/suggestions' });
    if (p.direction === 'theirs' && p.overdue && p.hoursLeft > -72) out.push({ id: 't:' + p.id, text: `${p.who || 'Karşı taraf'} sözünü tutmadı: "${p.text.slice(0, 70)}". Takip taslağı hazır.`, href: '/suggestions' });
  }
  for (const b of safe(() => require('./meeting-bag').last().bags, [])) { const m = (Date.parse(b.start) - now.getTime()) / 60e3; if (b.ready && m > 0 && m <= LIMITS.meetLeadMin) out.push({ id: 'm:' + b.id + ':' + b.start, text: `"${b.title}" ${Math.round(m)} dk sonra. Çanta hazır: ${b.files.length} dosya, ${b.promises.length} açık söz.` + personLine(b), href: '/suggestions' }); }
  for (const l of safe(() => require('./money-leaks').scan({ now }), []).filter(l => l.kind === 'trial_ending')) out.push({ id: 'trial:' + (l.sub.id || l.sub.name) + ':' + l.days, text: l.text, href: '/suggestions' });
  for (const w of safe(() => require('./returns-watch').scan({ now }), []).filter(w => w.kind === 'return' && w.urgent)) out.push({ id: 'ret:' + w.id + ':' + w.daysLeft, text: w.text, href: '/suggestions' });
  const co = safe(() => require('../creator/overnight').card(now), null); if (co && now.getHours() >= 8 && now.getHours() < 12) out.push({ id: co.id, text: co.title, href: '/studio' });
  // Masayi topla (4. liste 1): aksam 21-23 arasi bir kez; tiklanirsa park istegi gider (pencere kapatilmaz)
  if (now.getHours() >= 21 && now.getHours() < 23 && safe(() => require('./context-restore').parked({ before: now }), null) == null) out.push({ id: 'park:' + dayOf(now), text: 'Günü kapatırken masanı park edeyim mi? Açık pencereleri yarın için kaydederim, hiçbirini kapatmam. Tıkla.', href: '/', prompt: 'Masamı topla (time_machine action=park).' });
  if (now.getHours() === LIMITS.eveningHour && now.getMinutes() >= 30) { const v = safe(() => require('./receipt').report({ now }).value, null); if (v && v.minutes >= 5) out.push({ id: 'v:' + dayOf(now), text: `Bugün tahminen ~${v.minutes} dk kazandırdım. Makbuz hazır.`, href: '/receipt' }); }
  return out;
}

async function tick({ services = {}, agent = null, eventBus = null, now = new Date(), log = () => {} } = {}) {
  try { if (require('../core/safety').TEST_MODE) return { ok: false, skipped: 'TEST_MODE' }; } catch (e) { return { ok: false }; }
  if (safe(() => require('../core/guard').killed(), true)) return { ok: false, skipped: 'KILLED' };
  const s = state(); s.last = s.last || {}; const ctx = { services, channel: 'workflow' }; const done = {};
  const every = (k, h) => !s.last[k] || now.getTime() - s.last[k] >= h * H;
  try { done.rules = await require('./event-rules').check({ agent, services: { ...services, eventBus }, ctx }); } catch (e) { log('[PROAKTIF] olay kurallari: ' + e.message); }
  // Sabit adimli workflow "takvim etkinligi bitti" tetikleyicisi (flows.js): en cok 10 dakikada bir
  if (every('flowcal', 1 / 6)) { s.last.flowcal = now.getTime(); try { done.flowcal = (await require('./flows').checkCalendar({ now, agent, services: { ...services, eventBus } })).fired; } catch (e) { log('[PROAKTIF] takvim workflow: ' + e.message); } }
  if (every('flowevt', 1 / 6)) { s.last.flowevt = now.getTime(); try { done.flowevt = (await require('./flows').checkEvents({ now, agent, services: { ...services, eventBus } })).fired; } catch (e) { log('[PROAKTIF] dosya/e-posta workflow: ' + e.message); } }
  if (every('promises', LIMITS.promiseScanH)) { s.last.promises = now.getTime(); try { done.promises = await require('./promises').scan({}, ctx); } catch (e) { log('[PROAKTIF] soz defteri: ' + e.message); } }
  if (every('deadlines', 12)) { s.last.deadlines = now.getTime(); try { done.deadlines = (await require('./deadlines').scanMail(ctx, { now })).added?.length; } catch (e) { log('[PROAKTIF] son tarih: ' + e.message); } }   // vizyon #7: yerel, modelsiz
  if (every('bag', LIMITS.bagEveryH)) { s.last.bag = now.getTime(); try { done.bag = (await require('./meeting-bag').build({ now }, ctx)).bags?.length; } catch (e) { log('[PROAKTIF] toplanti cantasi: ' + e.message); } }
  if (safe(() => require('./unanswered').due(now), false) && now.getHours() >= 8 && now.getHours() < 20) { try { done.unanswered = (await require('./unanswered').scan({ now }, ctx)).items?.length; } catch (e) { log('[PROAKTIF] yanitsiz e-posta: ' + e.message); } }
  try { done.overnight = await require('../creator/overnight').run({ services, ctx, now }); } catch (e) { log('[PROAKTIF] uyurken bolum: ' + e.message); }
  const quiet = safe(() => require('./quiet-hours').isQuiet(now), false);
  const sent = new Set(s.sent || []); const fresh = quiet ? [] : nudges({ now }).filter(n => !sent.has(n.id)).slice(0, 2);
  for (const n of fresh) {
    sent.add(n.id);
    try { eventBus && eventBus.emit('companion:nudge', { text: n.text, href: n.href, ...(n.prompt ? { prompt: n.prompt } : {}) }); } catch (e) {}
    if (!n.prompt) { try { await require('../core/push').send('Mergen', n.text, n.href, { fallback: true }); } catch (e) {} }   // tiklanip calisan oneriler yalniz centikte
  }
  // Bildirim guvenlik duvari (3. liste B): onemli olan hemen, digerleri molada tek satir (hold: centik dogal molayi bekler). Telefona gitmez.
  if (!quiet) { try { const ns = await require('./notif-shield').tick({ now }); done.notif = ns.fresh;
    for (const t of ns.alerts || []) { try { eventBus && eventBus.emit('companion:nudge', { text: t, href: '/' }); } catch (e) {} }
    if (ns.digest) { try { eventBus && eventBus.emit('companion:nudge', { text: ns.digest, hold: true }); } catch (e) {} } } catch (e) { log('[PROAKTIF] bildirim duvari: ' + e.message); } }
  s.sent = [...sent]; put(s);
  return { ok: true, quiet, nudged: fresh.map(n => n.id), done };
}

let timer = null;
function start({ services = {}, agent = null, eventBus = null, log = () => {}, intervalMs = LIMITS.tickMs } = {}) {
  if (timer) return false; try { if (require('../core/safety').TEST_MODE) return false; } catch (e) { return false; }
  const run = () => tick({ services, agent, eventBus, log }).catch(e => log('[PROAKTIF] tur hatasi: ' + e.message));
  timer = setInterval(run, intervalMs); if (timer.unref) timer.unref(); run(); return true;
}
function stop() { if (timer) clearInterval(timer); timer = null; }

module.exports = { VERSION, LIMITS, cards, nudges, personLine, tick, start, stop };
