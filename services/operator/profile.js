// Mergen OS - "Beni tani" profili (profile/1). Kullanici karari 2026-10-11.
// Mergen'in kullaniciyi tanimasi icin kisa bir soru listesi: her seferinde TEK soru sorulur, yanit kaydedilir ve gunluk islerde kullanilir
// (gune basla ozetindeki sehir, hitap, calisma saatleri). Kayit: kurulum sihirbazinin profili (ayni kayit; ikinci bir profil deposu yok) + hafiza satiri.
// Gizli deger bicimi iceren yanit kaydedilmez. Kullanicinin kendi soyledigi tercih, model cikarimindan ustundur (hafiza kurali).
// Gerekce (yeni dosya): sihirbaz yalniz ilk acilista calisir; bu modul ayni profili sohbetten doldurmayi ve sonradan duzeltmeyi saglar.
'use strict';
const VERSION = 'profile/1';
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const clean = (s, n = 120) => String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const fail = code => Object.assign(new Error(code), { code });
// Sorular sirayla sorulur. memory: hafizaya yazilan cumle (bos donerse yazilmaz)
const FIELDS = Object.freeze([
// en: Ingilizce soru ve secenek etiketleri (secenek etiketi ayni sirayla pick degerine eslenir; kayit hep pick degeridir).
  { id: 'name', ask: 'Size nasil hitap edeyim? (ad ya da lakap)', en: { ask: 'What should I call you? (name or nickname)' }, max: 40, memory: v => `Kullanicinin adi: ${v}.` },
  { id: 'address', ask: 'Sizinle "sen" diye mi, "siz" diye mi konusayim?', en: { ask: 'Should I talk to you casually or formally?', pick: ['casual', 'formal'] }, pick: ['sen', 'siz'], memory: v => `Kullaniciya "${v}" diye hitap et.` },
  { id: 'city', ask: 'Hangi sehirde yasiyorsunuz? (hava durumu ve yerel bilgiler icin)', en: { ask: 'Which city do you live in? (for weather and local info)' }, max: 60, memory: v => `Kullanici ${v} sehrinde yasiyor.` },
  { id: 'role', ask: 'Ne is yapiyorsunuz?', en: { ask: 'What do you do for work?' }, max: 100, memory: v => `Kullanici: ${v}.` },
  { id: 'hoursStart', ask: 'Gun icinde saat kacta ise baslarsiniz? (ornek 09:00)', en: { ask: 'What time do you usually start work? (e.g. 09:00)' }, time: true },
  { id: 'hoursEnd', ask: 'Saat kacta birakirsiniz? (ornek 19:00)', en: { ask: 'What time do you usually stop? (e.g. 19:00)' }, time: true, memory: (v, p) => (p.hoursStart ? `Calisma saatleri ${p.hoursStart}-${v}; bu saatler disinda yalniz acil bildirim.` : '') },
  { id: 'style', ask: 'Yanitlarim kisa ve net mi olsun, yoksa gerekcesiyle ayrintili mi?', en: { ask: 'Should my answers be short and to the point, or detailed with reasons?', pick: ['short', 'detailed'] }, pick: ['kisa', 'ayrintili'], memory: v => `Iletisim tercihi: ${v === 'kisa' ? 'kisa ve net' : 'gerekcesiyle ayrintili'}.` },
  { id: 'interests', ask: 'Hangi konulari yakindan takip ediyorsunuz? (gundem ve oneriler icin; virgulle ayirin)', en: { ask: 'Which topics do you follow closely? (for news and suggestions; separate with commas)' }, max: 200, memory: v => `Kullanicinin ilgi alanlari: ${v}.` },
  { id: 'priorities', ask: 'Bu aralar en onemli iki uc isiniz nedir?', en: { ask: 'What are your two or three most important tasks these days?' }, max: 240, memory: v => `Kullanicinin su anki oncelikleri: ${v}.` },
]);
const BY = Object.fromEntries(FIELDS.map(f => [f.id, f]));

function dbStore() { const { db } = require('../core/db'); db.exec('CREATE TABLE IF NOT EXISTS profile (k TEXT PRIMARY KEY, v TEXT)');
  return { get: () => { try { const r = db.prepare("SELECT v FROM profile WHERE k='profile'").get(); return r ? JSON.parse(r.v) : {}; } catch (e) { return {}; } }, put: p => db.prepare("INSERT OR REPLACE INTO profile(k,v) VALUES ('profile',?)").run(JSON.stringify(p)),
    remember: (tag, text) => { try { db.prepare('DELETE FROM memories WHERE tags=?').run(tag); if (text) db.prepare('INSERT INTO memories(text,tags) VALUES (?,?)').run(text, tag); } catch (e) {} },
    city: v => { try { db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)'); db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run('homeCity', JSON.stringify(v)); } catch (e) {} } }; }
let store = null; const S = () => store || (store = dbStore()); function useStore(s) { store = s; }

function normalize(field, value) {
  const f = BY[field]; if (!f) throw Object.assign(fail('PROFILE_FIELD_UNKNOWN'), { allowed: FIELDS.map(x => x.id) }); let v = clean(value, f.max || 40);
  if (f.time) { const m = /^(\d{1,2})[:.](\d{2})$/.exec(v) || /^(\d{1,2})$/.exec(v); if (m) v = String(m[1]).padStart(2, '0') + ':' + (m[2] || '00'); if (!TIME.test(v)) throw fail('PROFILE_TIME_INVALID'); return v; }
  if (f.pick) { const low = v.toLocaleLowerCase('tr').replace(/ı/g, 'i'); const ei = f.en && f.en.pick ? f.en.pick.findIndex(p => low === p || low.startsWith(p)) : -1; if (ei >= 0) return f.pick[ei];
    const alias = { sen: /^(informal|casual)/, siz: /^(formal|polite)/, kisa: /^(brief|concise|to the point)/, ayrintili: /^(detail|long|in depth)/ }; const ah = f.pick.find(p => alias[p] && alias[p].test(low)); if (ah) return ah;
    const hit = f.pick.find(p => low === p || low.startsWith(p) || (p === 'ayrintili' && /detay|uzun|ayrinti/.test(low)) || (p === 'kisa' && /kisa|net|oz/.test(low))); if (!hit) throw Object.assign(fail('PROFILE_CHOICE_INVALID'), { allowed: f.pick }); return hit; }
  if (v.length < 2) throw fail('PROFILE_VALUE_REQUIRED'); let secret = true; try { secret = require('../core/secret-scanner').scanText(v).length > 0; } catch (e) {} if (secret) throw fail('PROFILE_SECRET_REJECTED'); return v;
}
function get() { const p = S().get() || {}; const out = {}; for (const f of FIELDS) if (p[f.id] !== undefined && p[f.id] !== null && String(p[f.id]).trim() !== '') out[f.id] = p[f.id]; return out; }
function missing() { const p = get(); return FIELDS.filter(f => p[f.id] === undefined).map(f => f.id); }
// Soruyu dile gore verir: { question, choices } (en yoksa Turkce; choices dilin etiketleri)
function askOf(field, lang = 'tr') { const f = BY[field]; if (!f) return null; const e = lang === 'en' && f.en ? f.en : null;
  return { question: (e && e.ask) || f.ask, choices: f.pick ? ((e && e.pick) || f.pick) : null }; }
function next() { const m = missing(); const f = m.length ? BY[m[0]] : null; return { done: !f, answered: FIELDS.length - m.length, total: FIELDS.length, ...(f ? { field: f.id, question: f.ask, choices: f.pick || null } : {}),
  note: f ? 'Ask exactly this one question in the user\'s language, wait for the answer, then call know_me with action "set". Do not ask several questions at once. The user may skip a question.' : 'The profile is complete. Offer to change any answer.' }; }
function set(field, value) {
  const v = normalize(field, value); const all = { ...(S().get() || {}), [field]: v }; S().put(all); const f = BY[field];
  if (f.memory) { const line = f.memory(v, all); if (line) S().remember('profile:' + field, line); } if (field === 'city') S().city(v);
  return { saved: field, value: v, ...next() };
}
const TOOL = { name: 'know_me', risk: 'internal', description: '"Beni tani" gorusmesi ve kullanici profili. action: "next" siradaki TEK soruyu verir (kullanici "beni tani", "kendimi tanitayim" dediginde ya da profil eksikken uygun bir anda kullan); "set" bir yaniti kaydeder (field, value); "show" kayitli profili gosterir. Kullanici bir bilgisini duzeltirse ("artik Izmir\'deyim") "set" ile guncelle.',
  parameters: { type: 'object', required: ['action'], properties: { action: { type: 'string', enum: ['next', 'set', 'show'] }, field: { type: 'string', enum: FIELDS.map(f => f.id) }, value: { type: 'string' } } },
  run: a => { const act = String((a && a.action) || 'next'); if (act === 'set') return set(a.field, a.value); if (act === 'show') return { profile: get(), missing: missing() }; return next(); } };
module.exports = { VERSION, FIELDS, normalize, askOf, get, missing, next, set, useStore, TOOL };
