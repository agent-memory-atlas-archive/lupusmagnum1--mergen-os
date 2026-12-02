'use strict';
// Mergen OS - Sesli onay (voice-approve/1; docs/ARAYUZ-SADELESTIRME-PLANI.md §10 V2; tasarim kullanici onayli 2026-10-24).
// Akis: "Hey Mergen, onayla" (ya da "ikinciyi onayla", "12 numarayi onayla") -> Mergen isi okur ve onayi KURAR (karar vermez).
//   Tek adimli is (standing-approvals.twoStep false): suresi icinde "Hey Mergen, evet onayla".
//   Iki adimli (geri alinamaz) is: Mergen rastgele iki haneli bir kod soyler; kullanici "Hey Mergen, dort yedi" der. Hoparlorden
//   calinan kayitli ses kodu bilemez. Yanlis kod kurulu onayi duser (tek deneme).
// Sinirlar: yalniz uyandirma sozcugu yolu (origin 'wake', yerel adres) ve TAZE uyandirma: yanit sonrasi dinleme penceresinde
// (followup) duyulan soz karar sayilmaz, cunku Mergen'in kendi sesi (kod dahil) mikrofona geri donebilir. Kill switch ve test modu
// her adimda gecerli (karar yine agent.decide'dan gecer). Para, trade, guvenlik duzlemi, parola doldurma ve bilinmeyen arac sesle
// HIC onaylanmaz; dis icerik sonrasi kuyruga girmis is her zaman kodla onaylanir. Reddetmek ("ikinciyi reddet") tek adimdir.
// Durum yalniz bellekte (tek kurulu onay); Mergen kapaninca duser. Gunlukte karar "[voice]" ile gorunur.
// Gerekce (yeni dosya): voice-nav gibi modelsiz hizli yol; onay guvenligi kurallari tek, saf ve test edilebilir yerde dursun.
const crypto = require('crypto');
const VERSION = 'voice-approve/1';
const LIMITS = Object.freeze({ ttlMs: 20 * 1000, speakMsPerChar: 60, speakMaxMs: 15 * 1000, staleMs: 2 * 60 * 1000, maxLen: 60, label: 120, detail: 200, result: 220 });
const NEVER = /^(trade_|browser_fill_password$|kill_switch$|api_key_)/;

const fold = s => String(s || '').toLocaleLowerCase('tr').replace(/[çğıöşü]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' }[c])).normalize('NFD').replace(/[̀-ͯ]/g, '');
function norm(t) { return fold(t).replace(/['’`#]/g, '').replace(/[.,!?;:"…-]+/g, ' ').replace(/\b(hey\s+)?mergen\b/g, ' ').replace(/\b(lutfen|please|tamam|ok|okay)\b/g, ' ').replace(/\s+/g, ' ').trim(); }

const DIG = { tr: ['sifir', 'bir', 'iki', 'uc', 'dort', 'bes', 'alti', 'yedi', 'sekiz', 'dokuz'], en: ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'] };
const TENS = { tr: ['', 'on', 'yirmi', 'otuz', 'kirk', 'elli', 'altmis', 'yetmis', 'seksen', 'doksan'], en: ['', 'ten', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'] };
const SPOKEN = { tr: ['sıfır', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'], en: DIG.en };
// "47", "4 7", "dort yedi", "kirk yedi", "forty seven", "four seven", "kod 47" -> "47"; baska sey -> null
function digitsOf(t) {
  const s = String(t || '').replace(/^(kod(u)?|code|the code is|kod su)\s+/, '').trim(); if (!s) return null;
  if (/^\d\s?\d$/.test(s)) return s.replace(/\s/g, '');
  const w = s.split(' '); let out = '';
  for (let i = 0; i < w.length; i++) {
    const x = w[i]; let d = DIG.tr.indexOf(x); if (d < 0) d = DIG.en.indexOf(x);
    if (d >= 0) { out += d; continue; }
    let t10 = TENS.tr.indexOf(x); if (t10 < 1) t10 = TENS.en.indexOf(x); if (t10 < 1) return null;
    const nx = w[i + 1]; let u = nx == null ? -1 : DIG.tr.indexOf(nx); if (u < 0 && nx != null) u = DIG.en.indexOf(nx);
    if (u > 0) { out += String(t10 * 10 + u); i++; } else out += String(t10 * 10);
  }
  return /^\d{2}$/.test(out) ? out : null;
}

// Sira/hedef: "" | "bunu" | "son" -> en yeni; "ikinciyi" -> 2; "12 numarali" -> #12
const ORD = { tr: ['birinci', 'ikinci', 'ucuncu', 'dorduncu', 'besinci'], en: ['first', 'second', 'third', 'fourth', 'fifth'] };
function targetOf(pre, lang) {
  const p = String(pre || '').replace(/\b(onay(i|u)?|isi|is|the|one|approval|item)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (!p || /^(bunu|onu|son(uncu(yu)?|u)?|this|that|it|last|latest)$/.test(p)) return { n: 1 };
  let m = p.match(/^(\d{1,9}) ?(numara(li|yi)?)?$/) || p.match(/^(?:number )?(\d{1,9})$/); if (m) return { id: Number(m[1]) };
  for (let i = 0; i < 5; i++) { const s = ORD.tr[i]; if (p.startsWith(s) && p.length - s.length <= 4) return { n: i + 1 }; if (p === ORD.en[i]) return { n: i + 1 }; }
  if (lang === 'tr' && /^ilk(ini|i)?$/.test(p)) return { n: 1 };
  return null;
}

// Sozun komutu (yoksa null). Hepsi TAM soz: "onaylarimi oku ve onayla" eslesmez.
function parse(text) {
  const t = norm(text); if (!t || t.length > LIMITS.maxLen) return null;
  if (/^(evet onayla|evet onayliyorum|onayliyorum|evet eminim onayla)$/.test(t)) return { kind: 'confirm', lang: 'tr' };
  if (/^(yes approve( it)?|yes i approve|i approve|yes confirm|confirm( it)?)$/.test(t)) return { kind: 'confirm', lang: 'en' };
  if (/^(hayir|vazgec|vazgectim|iptal|bosver|onaylama)$/.test(t)) return { kind: 'cancel', lang: 'tr' };
  if (/^(no|cancel|never mind|dont approve|do not approve)$/.test(t)) return { kind: 'cancel', lang: 'en' };
  let m = t.match(/^(?:(.+?) )?(onayla|reddet)$/);
  if (m) { const g = targetOf(m[1], 'tr'); if (g) return { kind: m[2] === 'onayla' ? 'arm' : 'reject', lang: 'tr', ...g }; }
  m = t.match(/^(approve|reject)(?: (.+))?$/);
  if (m) { const g = targetOf(m[2], 'en'); if (g) return { kind: m[1] === 'approve' ? 'arm' : 'reject', lang: 'en', ...g }; }
  const d = digitsOf(t); if (d) return { kind: 'code', code: d, lang: 'tr' };   // dil kurulu onaydan alinir
  return null;
}

let armed = null;   // { id, tool, twoStep, code, lang, at, until }
function live(now) { return armed && now <= armed.until ? armed : null; }
// Hizli yola dusecek mi: arm/reject/cancel her zaman; confirm/code yalniz kurulu (ya da az once suresi dolmus) onay varken.
function match(text, { now = Date.now() } = {}) {
  const p = parse(text); if (!p) return null;
  if ((p.kind === 'confirm' || p.kind === 'code' || p.kind === 'cancel') && !(armed && now - armed.at < LIMITS.staleMs)) return null;
  return p;
}

const short = (s, n) => { const x = String(s || '').replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n - 1) + '…' : x; };
const W = {
  tr: { none: 'Onay bekleyen iş yok.', noPick: n => `Listede ${n}. sırada onay yok.`, noId: id => `${id} numaralı bekleyen onay yok.`,
    never: 'Bu iş sesle onaylanamaz (para, güvenlik ya da parola). Onaylar sayfasını açtım; oradan onaylayın.',
    killed: 'Kill switch açık; onay verilmez.', notWake: 'Sesli onay yalnız "Hey Mergen" ile çalışır.',
    one: (lbl, eff, rb, sec) => `${lbl}. ${eff} Geri alınır mı: ${rb} Onaylamak için ${sec} saniye içinde "Hey Mergen, evet onayla" deyin; vazgeçmek için "vazgeç".`,
    two: (lbl, eff, rb, sec, code) => `${lbl}. ${eff} Geri alınır mı: ${rb} Bu iş için kod gerekiyor. Onaylamak için ${sec} saniye içinde "Hey Mergen" deyip şu kodu söyleyin: ${code}.`,
    needWake: 'Onay için önce "Hey Mergen" deyin, sonra yeniden söyleyin.', needCode: code => `Bu iş kodla onaylanır. "Hey Mergen" deyip kodu söyleyin: ${code}.`,
    wrong: 'Kod tutmadı; onay verilmedi. Yeniden denemek için "onayla" deyin.', expired: 'Süre doldu; onay verilmedi. Yeniden denemek için "onayla" deyin.',
    gone: 'Bu onay artık beklemiyor.', cancelled: 'Vazgeçtim; onay verilmedi.', done: (id, r) => `Onaylandı (#${id}). ${r}`, failed: (id, r) => `Onaylandı ama iş başarısız oldu (#${id}). ${r}`,
    held: r => r, rejected: id => `Reddedildi (#${id}).` },
  en: { none: 'Nothing is waiting for approval.', noPick: n => `There is no approval number ${n} in the list.`, noId: id => `There is no pending approval with number ${id}.`,
    never: 'This cannot be approved by voice (money, security or password). I opened the Approvals page; approve it there.',
    killed: 'The kill switch is on; nothing will be approved.', notWake: 'Voice approval only works with "Hey Mergen".',
    one: (lbl, eff, rb, sec) => `${lbl}. ${eff} Can it be undone: ${rb} To approve, say "Hey Mergen, yes approve" within ${sec} seconds; say "cancel" to stop.`,
    two: (lbl, eff, rb, sec, code) => `${lbl}. ${eff} Can it be undone: ${rb} This needs a code. To approve, say "Hey Mergen" and then this code within ${sec} seconds: ${code}.`,
    needWake: 'Say "Hey Mergen" first, then say it again.', needCode: code => `This one needs the code. Say "Hey Mergen" and then the code: ${code}.`,
    wrong: 'The code did not match; nothing was approved. Say "approve" to try again.', expired: 'Time is up; nothing was approved. Say "approve" to try again.',
    gone: 'This approval is no longer waiting.', cancelled: 'Cancelled; nothing was approved.', done: (id, r) => `Approved (#${id}). ${r}`, failed: (id, r) => `Approved, but the job failed (#${id}). ${r}`,
    held: r => r, rejected: id => `Rejected (#${id}).` },
};
const EN_EFFECT = { read: 'Read only.', internal: 'Changes Mergen\'s own data.', write: 'Changes files or settings on this computer.', external: 'Sends data out or changes an account.', money: 'Involves money.' };

// Varsayilan bagimliliklar (testte deps ile degistirilir).
function defaults(services = {}) {
  return {
    pending: () => require('./approval-explainer').pending().filter(a => !a.error),
    explain: id => require('./approval-explainer').explain(id),
    twoStep: tool => require('../core/standing-approvals').twoStep(tool),
    killed: () => require('../core/guard').killed(),
    decide: (id, ok, o) => services.agent ? services.agent.decide(id, ok, o) : Promise.reject(new Error('ajan yok')),
    listed: () => { try { const l = require('./voice-nav').lastList(); return l && l.kind === 'approvals' ? l.ids : null; } catch (e) { return null; } },
    audit: (action, detail) => { try { require('../core/db').db.prepare('INSERT INTO audit(actor,action,detail,ok) VALUES (?,?,?,1)').run('user', action, String(detail).slice(0, 300)); } catch (e) {} },
    emit: () => {}, code: () => String(crypto.randomInt(10, 100)), now: () => Date.now(),
  };
}
// Sesle onaylanamaz mi: para/trade, guvenlik duzlemi, parola, bilinmeyen arac.
function never(a) {
  if (!a || !a.tool || /^Bilinmeyen/.test(String(a.whatItDoes || ''))) return true;
  if (a.risk === 'money' || NEVER.test(a.tool)) return true;
  try { if (require('../core/standing-approvals').SAFETY_PLANE.has(a.tool)) return true; } catch (e) { return true; }
  return false;
}
function pick(cmd, d) {
  let rows = []; try { rows = d.pending() || []; } catch (e) { rows = []; }
  if (cmd.id != null) return rows.find(r => r.id === cmd.id) || { missing: 'id' };
  if (!rows.length) return { missing: 'none' };
  const ids = d.listed(); if (ids && ids.length) { const id = ids[cmd.n - 1]; if (id == null) return { missing: 'n' }; return rows.find(r => r.id === id) || { missing: 'gone' }; }
  return rows[cmd.n - 1] || { missing: 'n' };
}
const spoken = (code, lang) => code.split('').map(c => SPOKEN[lang][Number(c)]).join(', ');

// Komutu yerine getirir: { reply, decided?, armed? }. ctx: { wake: true|false, followup: bool }
async function run(cmd, ctx = {}, deps = {}) {
  const d = { ...defaults(deps.services), ...deps }; const now = d.now(); const lang = cmd.lang === 'en' ? 'en' : 'tr'; const w = W[lang];
  if (ctx.wake !== true) return { reply: w.notWake };
  if (cmd.kind === 'arm' || cmd.kind === 'reject') {
    const a = pick(cmd, d);
    if (a.missing) return { reply: a.missing === 'none' ? w.none : a.missing === 'id' ? w.noId(cmd.id) : a.missing === 'gone' ? w.gone : w.noPick(cmd.n) };
    if (cmd.kind === 'reject') { armed = null; const r = await d.decide(a.id, false, { via: 'voice' }); return { reply: r && r.status === 'rejected' ? w.rejected(a.id) : w.gone, decided: 'rejected' }; }
    if (d.killed()) { armed = null; return { reply: w.killed }; }
    if (never(a)) { armed = null; d.audit('voice-approve:refused', `#${a.id} ${a.tool}`); try { d.emit('hud:nav', { go: '/approvals', title: lang === 'tr' ? 'Onaylar' : 'Approvals' }); } catch (e) {} return { reply: w.never, nav: '/approvals' }; }
    let two = true; try { two = d.twoStep(a.tool) !== false; } catch (e) { two = true; }
    if (/\[dis icerik sonrasi\]/.test(String(a.reason || ''))) two = true;
    const code = two ? String(d.code()) : null; if (two && !/^[1-9]\d$/.test(code)) return { reply: w.killed };   // kod uretilemezse fail-closed
    const lbl = short(`#${a.id} ${a.reason || a.whatItDoes || a.tool}`, LIMITS.label);
    const eff = short(lang === 'tr' ? a.effect : (EN_EFFECT[a.risk] || ''), LIMITS.detail); const rb = short(a.rollback, LIMITS.detail);
    const sec = Math.round(LIMITS.ttlMs / 1000); const reply = two ? w.two(lbl, eff, rb, sec, spoken(code, lang)) : w.one(lbl, eff, rb, sec);
    // Sure, Mergen yaniti sesle bitirdikten sonra baslar (yaklasik okuma suresi eklenir).
    armed = { id: a.id, tool: a.tool, twoStep: two, code, lang, at: now, until: now + LIMITS.ttlMs + Math.min(LIMITS.speakMaxMs, reply.length * LIMITS.speakMsPerChar) };
    d.audit('voice-approve:armed', `#${a.id} ${a.tool}${two ? ' kod' : ''}`);
    return { reply, armed: { id: a.id, twoStep: two } };
  }
  const s = armed; const wa = s ? W[s.lang] : w;
  if (!s) return null;
  if (cmd.kind === 'cancel') { armed = null; d.audit('voice-approve:cancel', `#${s.id}`); return { reply: wa.cancelled }; }
  if (!live(now)) { armed = null; return { reply: wa.expired }; }
  if (ctx.followup === true) return { reply: wa.needWake };   // Mergen'in kendi sesi geri donmus olabilir: karar sayilmaz, kurulu kalir
  if (s.twoStep && cmd.kind === 'confirm') return { reply: wa.needCode(spoken(s.code, s.lang)) };
  if (s.twoStep && cmd.kind === 'code' && !crypto.timingSafeEqual(Buffer.from(cmd.code.padEnd(2)), Buffer.from(s.code))) { armed = null; d.audit('voice-approve:wrong-code', `#${s.id} ${s.tool}`); return { reply: wa.wrong }; }
  if (!s.twoStep && cmd.kind === 'code') return null;   // tek adimli iste sayi soylemek onay degildir; soz modele kalir
  armed = null;
  if (d.killed()) return { reply: wa.killed };
  let a = null; try { a = d.explain(s.id); } catch (e) { a = null; }
  if (!a || a.status !== 'pending' || a.tool !== s.tool) return { reply: wa.gone };
  if (never(a)) return { reply: wa.never };
  const r = await d.decide(s.id, true, { via: 'voice' }) || {}; const res = short(r.result, LIMITS.result);
  if (r.status === 'done') return { reply: wa.done(s.id, res), decided: 'done' };
  if (r.status === 'failed') return { reply: wa.failed(s.id, res), decided: 'failed' };
  return { reply: wa.held(res || wa.gone), decided: r.status || null };
}

function state() { return armed ? { id: armed.id, twoStep: armed.twoStep, until: armed.until } : null; }
function reset() { armed = null; }

module.exports = { VERSION, LIMITS, parse, match, run, digitsOf, never, state, reset, norm };
