// Mergen OS - Onboarding: ilk acilista kisisellestirme. Profil -> hafiza + ayarlar (etkilesim, deger sayaci, modlar, kanallar).
const { db, audit } = require('./core/db');
db.exec(`CREATE TABLE IF NOT EXISTS profile (k TEXT PRIMARY KEY, v TEXT)`);
const get = k => { const r = db.prepare('SELECT v FROM profile WHERE k=?').get(k); return r ? JSON.parse(r.v) : null; };
const put = (k, v) => db.prepare('INSERT OR REPLACE INTO profile(k,v) VALUES (?,?)').run(k, JSON.stringify(v));
const AUTONOMY = {
  careful: { label: 'Careful', autoReply: false, perHour: 4, perDay: 20 },
  balanced: { label: 'Balanced', autoReply: true, perHour: 12, perDay: 60 },
  bold: { label: 'Bold', autoReply: true, perHour: 25, perDay: 150 },
};
// Konusma dili adlari (hafiza notu icin; sihirbaz 12 dil sunar)
const LANG_NAMES = { en: 'Ingilizce', tr: 'Turkce', es: 'Ispanyolca', fr: 'Fransizca', de: 'Almanca', it: 'Italyanca', pt: 'Portekizce', ru: 'Rusca', ar: 'Arapca', ja: 'Japonca', ko: 'Korece', 'zh-CN': 'Cince (basitlestirilmis)' };
// Otomatik algilama (yalniz oneri; sihirbaz kullanici onaylamadan kaydetmez): Windows hesap adindan ad onerisi, sistem dili ve saat dilimi.
// Genel hesap adlari (user, admin, owner...) oneri uretmez. Yalniz yerel HUD ucu cagirir (routes-ops.js, { local: true }).
const GENERIC = /^(user|users|admin|administrator|owner|guest|pc|desktop|laptop|kullanici|kullanıcı|yonetici|default|test|windows|microsoft|home|me)$/i;
function suggestName(username) {
  const u = String(username || '').split(/[\\/@]/).pop().replace(/[._\-]+/g, ' ').replace(/\d+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!u || u.length < 2 || u.length > 30 || GENERIC.test(u.replace(/\s/g, ''))) return null;
  const first = u.split(' ')[0]; if (first.length < 2 || GENERIC.test(first)) return null;
  return first[0].toLocaleUpperCase('tr') + first.slice(1).toLocaleLowerCase('tr');
}
function detect({ os = require('os'), intl = Intl } = {}) {
  let name = null; try { name = suggestName(os.userInfo().username); } catch (e) {}
  let locale = null, timeZone = null; try { const o = intl.DateTimeFormat().resolvedOptions(); locale = o.locale || null; timeZone = o.timeZone || null; } catch (e) {}
  return { name, locale, timeZone };
}
module.exports = {
  LANG_NAMES, suggestName, detect,
  get() { return { done: !!get('done'), profile: get('profile') || {}, autonomy: AUTONOMY }; },
  profile() { return get('profile') || {}; },
  save(p, services) {
    const prof = { ...(get('profile') || {}), ...p }; delete prof.finish; delete prof.trade; put('profile', prof);
    if (p.finish) {
      put('done', true); audit('user', 'onboarding', JSON.stringify(prof).slice(0, 500));
      const mem = []; if (prof.name) mem.push(`Kullanicinin adi: ${prof.name}.`); if (prof.role) mem.push(`Kullanici: ${prof.role}.`);
      if (prof.goals && prof.goals.length) mem.push(`Oncelikli hedefleri: ${prof.goals.join(', ')}.`); if (prof.hoursStart) mem.push(`Calisma saatleri ${prof.hoursStart}-${prof.hoursEnd}; bu saatler disinda sadece acil bildirim.`);
      if (prof.style) mem.push(`Iletisim tercihi: ${prof.style}.`); if (prof.chatLang) mem.push(`Varsayilan konusma dili ${LANG_NAMES[prof.chatLang] || 'Turkce'}; kullanici baska dilde yazar ya da konusursa o dilde yanit ver.`);
      if (prof.timeZone && /^[A-Za-z_]+(?:\/[A-Za-z0-9_+\-]+){0,2}$/.test(String(prof.timeZone))) mem.push(`Kullanicinin saat dilimi: ${prof.timeZone}.`);
      for (const m of mem) { try { db.prepare('INSERT INTO memories(text,tags) VALUES (?,?)').run(m, 'onboarding'); } catch (e) {} }
      try { const a = AUTONOMY[prof.autonomy || 'balanced']; services.engage.setCfg({ autoReply: a.autoReply, perHour: a.perHour, perDay: a.perDay }); } catch (e) {}
      try { require('./value').setCfg({ rate: prof.rate, currency: prof.currency }); } catch (e) {}
      // Trade sihirbazdan cikarildi (2026-10-11): sihirbaz islem laboratuvarinin durumuna dokunmaz.
      if (prof.city) { try { require('./operator/profile').set('city', prof.city); } catch (e) {} }
      if (Array.isArray(p.indexFolders) && p.indexFolders.length) { try { require('./files-index').setFolders(p.indexFolders); } catch (e) { prof.indexFoldersError = String(e.code || e.message).slice(0, 60); put('profile', prof); } }
      if (typeof p.companion === 'boolean' && services.companion && services.companion.setEnabled) { try { Promise.resolve(services.companion.setEnabled(p.companion)).catch(() => {}); } catch (e) {} }
      try { db.prepare('INSERT OR REPLACE INTO ops_state(k,v) VALUES (?,?)').run('nightAuto', JSON.stringify(prof.quietNights !== false)); } catch (e) {}
      try { const off = ['ai', 'crypto', 'mergen'].filter(c => !(prof.channels || ['ai', 'crypto', 'mergen']).includes(c)); const names = { ai: 'Daily AI video', crypto: 'Daily Markets video', mergen: 'Daily Mergen OS video' };
        for (const c of ['ai', 'crypto', 'mergen']) db.prepare('UPDATE schedules SET enabled=? WHERE name=?').run(off.includes(c) ? 0 : 1, names[c]); } catch (e) {}
    }
    return this.get();
  },
};
