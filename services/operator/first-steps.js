// Mergen OS - Ilk 5 dakika (first-steps/1): kurulum sihirbazindan sonra sohbette gorunen bes adimlik ilk kullanim listesi.
// Salt-okunur ve LLM'siz: her adimin tamamlanmasi mevcut kayitlardan OLCULUR (model secimi, mesajlar, not/hatirlatici/yapilacak,
// onay kuyrugu, uyandirma gunlugu). Arac calistirmaz, onay vermez, mesaj gondermez. Tek yazdigi sey "listeyi kapat" bayragidir (ops_state).
// Metinler tr/en; diger HUD dillerinde en gosterilir (on iki dil cevirisi ertelenen dil paketinde).
'use strict';
const fs = require('fs');
const path = require('path');

const VERSION = 'first-steps/1';
const KEY = 'firstSteps:dismissed';
const STEPS = Object.freeze([
  { id: 'model', go: '/llm', label: { tr: 'Dil modelini seçin', en: 'Pick a language model' },
    hint: { tr: 'Language models sayfasında sağlayıcıyı seçin; anahtarı yalnız siz girersiniz.', en: 'Choose a provider on the Language models page; only you enter the key.' } },
  { id: 'chat', label: { tr: 'İlk sorunuzu sorun', en: 'Ask your first question' },
    try: { tr: 'Bugün benim için neler yapabilirsin?', en: 'What can you do for me today?' } },
  { id: 'note', label: { tr: 'Bir hatırlatıcı ya da not ekleyin', en: 'Add a reminder or a note' },
    try: { tr: 'Yarın saat 9\'da su içmemi hatırlat.', en: 'Remind me to drink water tomorrow at 9.' } },
  { id: 'approval', label: { tr: 'Bir onay kartı görün', en: 'See an approval card' },
    hint: { tr: 'Mergen dosya yazmak gibi işlerden önce sorar: Onayla ya da Reddet.', en: 'Mergen asks before things like writing a file: Approve or Reject.' },
    try: { tr: 'Masaüstüne deneme.txt dosyası yaz.', en: 'Write a file named test.txt to my desktop.' } },
  { id: 'voice', label: { tr: '"Hey Mergen" deyin', en: 'Say "Hey Mergen"' },
    hint: { tr: 'Mikrofon açıkken söyleyin, sonra sorunuzu sorun.', en: 'Say it with the microphone on, then ask your question.' } },
]);

function dbStore() {
  const { db } = require('../core/db'); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  return { get: k => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(k); return r ? JSON.parse(r.v) : null; } catch (e) { return null; } },
    put: (k, v) => db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, JSON.stringify(v)) };
}
let store = null; const S = () => store || (store = dbStore()); function useStore(s) { store = s; }

// Uyandirma gunlugunun yalniz son 256 KB'i okunur; dosya yoksa "henuz yok".
function wakeSeen(file) {
  try { const st = fs.statSync(file); const n = Math.min(st.size, 256 * 1024); const fd = fs.openSync(file, 'r');
    try { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, st.size - n); return /Uyandirma algilandi/.test(b.toString('utf8')); } finally { fs.closeSync(fd); } } catch (e) { return false; }
}

// Canli kayitlardan yoklama (hata firlatmaz; olculemeyen adim "yapilmadi" sayilir).
function probe(env = process.env) {
  const t = fn => { try { return fn(); } catch (e) { return undefined; } };
  const { db } = require('../core/db'); const n = q => t(() => db.prepare(q).get().n) || 0;
  const MP = t(() => require('../core/model-policy'));
  const llmReady = !!t(() => { const sel = MP.selection && MP.selection(); return MP.configured((sel && sel.default && sel.default.provider) || 'gemini'); });
  const daily = ['notes', 'reminders', 'todos'].reduce((a, k) => a + (t(() => { const v = S().get(k); return Array.isArray(v) ? v.length : 0; }) || 0), 0);
  const onboarding = t(() => require('../onboarding').get()) || {};
  return { onboardingDone: onboarding.done === true, llmReady,
    userMessages: n("SELECT COUNT(*) n FROM messages WHERE role='user' AND channel IN ('hud','telegram')"),
    dailyItems: daily,
    approvalsSeen: n("SELECT COUNT(*) n FROM approvals WHERE channel IN ('hud','telegram')"),
    wake: wakeSeen(path.join(env.MERGEN_LOGS_DIR || path.join(__dirname, '..', '..', 'logs'), 'wake-sidecar.log')) };
}

// Saf: yoklama + kapatma bayragi -> liste. show: kurulum bitti, kapatilmadi ve en az bir adim eksik.
function build(p = {}, dismissed = false) {
  const done = { model: p.llmReady === true, chat: p.userMessages > 0, note: p.dailyItems > 0, approval: p.approvalsSeen > 0, voice: p.wake === true };
  const steps = STEPS.map(s => ({ id: s.id, label: s.label, hint: s.hint || null, try: s.try || null, go: s.go || null, done: done[s.id] === true }));
  const n = steps.filter(s => s.done).length;
  return { version: VERSION, readOnly: true, onboardingDone: p.onboardingDone === true, dismissed: dismissed === true, steps, done: n, total: steps.length,
    title: { tr: 'İlk 5 dakika', en: 'Your first 5 minutes' }, show: p.onboardingDone === true && dismissed !== true && n < steps.length };
}

function status() { const d = S().get(KEY); return build(probe(), !!(d && d.at)); }
function dismiss() { S().put(KEY, { at: new Date().toISOString() }); return status(); }

module.exports = { VERSION, KEY, STEPS, build, probe, status, dismiss, wakeSeen, useStore };
