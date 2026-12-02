// Contextual Mind - aday hafiza cikarimi (LLM KULLANMAZ; maliyetsiz kural tabanli).
// Kullanici mesajindan tercih/profil/kural adaylari uretir. Acik "hatirla/remember" ifadesi -> kaynak 'user', aksi -> 'model' (cikarim).
const RULES = [
  { key: 'profile:name', type: 'semantic', rx: /\b(benim ad[ıi]m|ad[ıi]m|my name is)\s+([A-ZÇĞİÖŞÜ][\wçğıöşü]+)/i, text: m => `Kullanicinin adi: ${m[2]}` },
  { key: 'pref:language', type: 'semantic', rx: /\b(bana|always|her zaman)?\s*(türkçe|turkce|ingilizce|english)\s*(yanıt|yanit|cevap|answer|reply|konuş|konus)/i, text: m => `Yanit dili tercihi: ${/ingilizce|english/i.test(m[2]) ? 'Ingilizce' : 'Turkce'}` },
  { key: null, type: 'semantic', rx: /\b(tercihim|tercih ederim|i prefer|seviyorum|sevmiyorum|i like|i don't like|i do not like)\b[^.!?\n]{3,160}/i, text: m => m[0].trim() },
  { key: null, type: 'procedural', rx: /\b(her zaman|asla|always|never)\b[^.!?\n]{5,160}/i, text: m => m[0].trim() },
];
const EXPLICIT = /\b(hatırla|hatirla|unutma|aklında tut|aklinda tut|remember|note that|kaydet)\b/i;

function extract(text) {
  const s = String(text || '').slice(0, 4000); const out = []; const explicit = EXPLICIT.test(s);
  for (const r of RULES) { const m = s.match(r.rx); if (m) out.push({ key: r.key, type: r.type, content: r.text(m).slice(0, 300), sourceKind: explicit ? 'user' : 'model' }); }
  return out;
}
module.exports = { extract };
