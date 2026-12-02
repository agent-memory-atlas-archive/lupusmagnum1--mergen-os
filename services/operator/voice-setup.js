'use strict';
// Mergen OS - Sesli ilk kurulum (voice-setup/1; docs/ARAYUZ-SADELESTIRME-PLANI.md §10 V7).
// "Sesli kurulum" / "kuruluma devam" (modelsiz): eksik olan ilk adimi bulur ve sesle yurutur.
//   1) Dil modeli anahtari yoksa: dil modeli rehberi (rehberli eslik; adimlar sesli, Mergen alana yazmaz, dugmeye basmaz).
//   2) Telegram bagli degilse: isteğe bagli; "evet" rehberi baslatir, "gec" atlar.
//   3) "Beni tani": profil sorulari tek tek sorulur; yanit dogrudan profile yazilir (profile.set: gizli deger reddi orada). "gec" soruyu atlar.
// "Kurulumu bitir" durdurur. Yalniz okur ve rehber baslatir; onay vermez, anahtar istemez/yazmaz, arac calistirmaz.
// Durum yalniz bellekte; 5 dk sessizlikte duser (sonraki soz normal yola gider).
// Gerekce (yeni dosya): sihirbazin sesli karsiligi; voice-nav gibi saf ve test edilebilir hizli yol, mevcut rehber ve profil modullerini kullanir.
const VERSION = 'voice-setup/1';
const LIMITS = Object.freeze({ ttlMs: 5 * 60 * 1000, maxAnswer: 240, maxLen: 60 });
const fold = s => String(s || '').toLocaleLowerCase('tr').replace(/[çğıöşü]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' }[c])).normalize('NFD').replace(/[̀-ͯ]/g, '');
function norm(t) { return fold(t).replace(/['’`]/g, '').replace(/[.,!?;:"…]+/g, ' ').replace(/\b(hey\s+)?mergen\b/g, ' ').replace(/\b(lutfen|please)\b/g, ' ').replace(/\s+/g, ' ').trim(); }

const RX = {
  start: [/^(sesli kurulum|kurulum(u)? (baslat|yap|sesle yap|surdur)|beni kur|kuruluma devam( et)?|kurulum(a)? devam)$/, /^(voice setup|start( the)? setup|set me up|continue( the)? setup|resume setup)$/],
  stop: [/^(kurulumu (bitir|durdur|kapat)|kurulumdan cik)$/, /^(stop|end|quit) (the )?setup$/],
  skip: [/^(gec|atla|bunu gec|bunu atla|sonraki)$/, /^(skip|next|skip it)$/],
  yes: [/^(evet|olur|baslat|bagla)$/, /^(yes|ok|okay|start)$/],
};
const hit = (k, t) => RX[k][0].test(t) ? 'tr' : RX[k][1].test(t) ? 'en' : null;

let s = null;   // { step: 'llm'|'telegram'|'profile', field?, skipped: Set, lang, at }
function fresh(now) { return s && now - s.at < LIMITS.ttlMs ? s : null; }
// Komut mu: start/stop her zaman; skip/yes/yanit yalniz kurulum surerken.
function match(text, { now = Date.now() } = {}) {
  const t = norm(text); if (!t) return null;
  let l = hit('start', t); if (l && t.length <= LIMITS.maxLen) return { kind: 'start', lang: l };
  const cur = fresh(now); if (!cur) return null;
  if ((l = hit('stop', t))) return { kind: 'stop', lang: l };
  if ((l = hit('skip', t))) return { kind: 'skip', lang: l };
  if (cur.step === 'telegram' && (l = hit('yes', t))) return { kind: 'yes', lang: l };
  if (cur.step === 'profile' && String(text).trim().length <= LIMITS.maxAnswer && !/\?\s*$/.test(String(text))) return { kind: 'answer', text: String(text).trim(), lang: cur.lang };
  return null;
}

const W = {
  tr: { llm: 'Kurulum: önce Mergen\'in dil modeli. Rehber başladı; adımları sesle söylüyorum. Anahtarı siz yapıştırırsınız, ben alana yazmam. Bitince "kuruluma devam" deyin.',
    tg: 'Dil modeli hazır. İsteğe bağlı: onayları telefondan vermek için Telegram. Bağlamak için "evet", geçmek için "geç" deyin.',
    tgGo: 'Telegram rehberi başladı. Bitince "kuruluma devam" deyin.', who: 'Şimdi sizi tanıyayım; istemediğiniz soruda "geç" deyin.',
    done: 'Kurulum tamam. Bir yanıtı değiştirmek isterseniz "beni tanı" deyin.', stop: 'Sesli kurulumu durdurdum. Kaldığınız yerden "kuruluma devam" ile sürersiniz.',
    bad: { PROFILE_TIME_INVALID: 'Saati "dokuz" ya da "09:00" gibi söyleyin.', PROFILE_CHOICE_INVALID: 'Seçeneklerden birini söyleyin.', PROFILE_SECRET_REJECTED: 'Bu yanıt gizli bir değere benziyor; kaydetmedim.', other: 'Bunu kaydedemedim.' }, saved: 'Tamam.', guideFail: 'Rehber başlatılamadı; Kurulum sayfasından devam edebilirsiniz.' },
  en: { llm: 'Setup: first Mergen\'s language model. The guide has started and I read the steps aloud. You paste the key; I never type into the field. Say "continue setup" when done.',
    tg: 'The language model is ready. Optional: Telegram, to approve from your phone. Say "yes" to connect or "skip".',
    tgGo: 'The Telegram guide has started. Say "continue setup" when done.', who: 'Now let me get to know you; say "skip" for any question.',
    done: 'Setup is complete. Say "know me" to change an answer.', stop: 'Voice setup stopped. Say "continue setup" to pick up where you left off.',
    bad: { PROFILE_TIME_INVALID: 'Say a time like "nine" or "09:00".', PROFILE_CHOICE_INVALID: 'Please say one of the options.', PROFILE_SECRET_REJECTED: 'That looks like a secret value; I did not save it.', other: 'I could not save that.' }, saved: 'Got it.', guideFail: 'The guide could not start; continue from the Setup page.' },
};
// Sozlu saat: "dokuz" -> 09:00, "on dokuz otuz" gibi karmasiklar profile.normalize'a birakilir
const HOURS = ['sifir', 'bir', 'iki', 'uc', 'dort', 'bes', 'alti', 'yedi', 'sekiz', 'dokuz', 'on', 'on bir', 'on iki', 'on uc', 'on dort', 'on bes', 'on alti', 'on yedi', 'on sekiz', 'on dokuz', 'yirmi', 'yirmi bir', 'yirmi iki', 'yirmi uc'];
// Ingilizce: "nine", "at nine am", "seven pm", "seventeen o'clock"
const HOURS_EN = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty', 'twenty one', 'twenty two', 'twenty three'];
function spokenTime(v) { const t = norm(v).replace(/^saat /, '').replace(/ (gibi|civari|de|da|te|ta)$/, ''); const i = HOURS.indexOf(t); if (i >= 0) return String(i).padStart(2, '0') + ':00';
  const e = /^(?:at |around )?([a-z]+(?: (?:one|two|three))?|\d{1,2})(?: oclock)?(?: (am|pm|in the morning|in the evening|in the afternoon))?$/.exec(t.replace(/-/g, ' ')); if (!e) return v;
  let h = /^\d+$/.test(e[1]) ? Number(e[1]) : HOURS_EN.indexOf(e[1]); if (h < 0 || h > 23) return v; const pm = /pm|evening|afternoon/.test(e[2] || '');
  if (pm && h < 12) h += 12; if (e[2] === 'am' && h === 12) h = 0; return String(h).padStart(2, '0') + ':00'; }

function defaults(services = {}) {
  return {
    probe: () => require('../connections-overview').probe(services),
    guide: (id, lang) => { const G = require('./guides'); return G.start(id, { lang, source: 'voice' }, G.depsFrom(services)); },
    profile: require('./profile'),
  };
}
function ask(d, lang) {
  const P = d.profile; const m = P.missing().filter(f => !s.skipped.has(f));
  if (!m.length) { s = null; return W[lang].done; }
  const f = P.FIELDS.find(x => x.id === m[0]); s.step = 'profile'; s.field = f.id;
  const q = P.askOf ? P.askOf(f.id, lang) : { question: f.ask, choices: f.pick || null };   // soru kurulumun dilinde (profile.askOf)
  return q.question + (q.choices ? ' (' + q.choices.join(' / ') + ')' : '');
}
function advance(d, lang) {
  let p = {}; try { p = d.probe() || {}; } catch (e) { p = {}; } const w = W[lang];
  if (!p.llmReady && !s.skipped.has('llm')) { s.step = 'llm'; let r = null; try { r = d.guide('llm-openrouter', lang); } catch (e) { return w.guideFail; } return w.llm + (r && r.text ? ' ' + r.text : ''); }
  if (!(p.telegram && p.telegram.paired) && !s.skipped.has('telegram')) { s.step = 'telegram'; return w.tg; }
  if (s.step !== 'profile') { const q = ask(d, lang); return s ? w.who + ' ' + q : q; }
  return ask(d, lang);
}

// { reply }
function run(cmd, deps = {}) {
  const d = { ...defaults(deps.services), ...deps }; const now = d.now ? d.now() : Date.now(); const lang = cmd.lang === 'en' ? 'en' : 'tr';
  if (cmd.kind === 'start') { if (!fresh(now)) s = { step: null, skipped: new Set(), lang, at: now }; s.at = now; s.lang = lang; return { reply: advance(d, lang) }; }
  if (!fresh(now)) return null; const w = W[s.lang]; s.at = now;
  if (cmd.kind === 'stop') { s = null; return { reply: w.stop }; }
  if (cmd.kind === 'skip') { s.skipped.add(s.step === 'profile' ? s.field : s.step); return { reply: advance(d, s.lang) }; }
  if (cmd.kind === 'yes') { s.skipped.add('telegram'); let r = null; try { r = d.guide('telegram-bot', s.lang); } catch (e) { return { reply: w.guideFail }; } s.step = 'telegram-guide'; return { reply: w.tgGo + (r && r.text ? ' ' + r.text : '') }; }
  if (cmd.kind === 'answer') {
    const f = s.field; const P = d.profile; const def = P.FIELDS.find(x => x.id === f);
    try { P.set(f, def && def.time ? spokenTime(cmd.text) : cmd.text); }
    catch (e) { return { reply: (w.bad[e.code] || w.bad.other) + ' ' + ask(d, s.lang) }; }
    const L = s.lang; const q = ask(d, L); return { reply: w.saved + ' ' + q };
  }
  return null;
}
function state() { return s ? { step: s.step, field: s.field || null } : null; }
function reset() { s = null; }
module.exports = { VERSION, LIMITS, match, run, state, reset, norm, spokenTime };
