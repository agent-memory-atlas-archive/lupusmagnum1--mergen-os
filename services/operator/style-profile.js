'use strict';
// Mergen OS - Yazi uslubu profili (style-profile/1). Kullanici karari 2026-10-23 (3. oneri listesi E: "senin uslubunla bitir").
// Kullanicinin GONDERDIGI e-postalardan (bagli Gmail araci, `in:sent`; okuma serbest) YEREL ve modelsiz bir uslup ozeti cikarir:
// selamlama ve kapanis kalibi (yalniz bilinen kalip sozcukleri; ad/kisi bilgisi alinmaz), tipik uzunluk, sen/siz hitabi, unlem ve emoji
// sikligi. E-posta metni SAKLANMAZ ve modele gitmez: data/style-profile.json yalniz bu ozellikleri tutar. Centigin secim yardiminda
// "Uslubumla" eylemi ve mail_insights_scan kind=style bu ozeti modele kisa bir ipucu olarak verir.
// Gerekce (yeni dosya): saf ozellik cikarimi + kucuk durum dosyasi; arac yeni ad almaz (mail_insights_scan'e kind eklenir).
const path = require('path');
const { DATA_DIR } = require('../core/db');
const Store = require('./tracker-store');

const VERSION = 'style-profile/1';
const LIMITS = Object.freeze({ mails: 20, minMails: 3, maxAgeDays: 14 });
const QUERY = 'in:sent newer_than:90d';
const FILE = () => path.join(DATA_DIR, 'style-profile.json');
const GREET = ['merhaba', 'selam', 'selamlar', 'sayın', 'günaydın', 'iyi günler', 'iyi akşamlar', 'hello', 'hi', 'hey', 'dear', 'good morning'];
const CLOSE = ['saygılarımla', 'saygılar', 'iyi çalışmalar', 'kolay gelsin', 'teşekkürler', 'teşekkür ederim', 'görüşmek üzere', 'sevgiler', 'best regards', 'kind regards', 'regards', 'best', 'thanks', 'thank you', 'cheers'];
const low = s => String(s || '').toLocaleLowerCase('tr-TR');
const EMOJI = /\p{Extended_Pictographic}/gu;

// Saf: alintilanan onceki yaziyi ve imzanin altini atar.
function ownText(body) {
  const lines = String(body || '').replace(/\r/g, '').split('\n'); const out = [];
  for (const l of lines) {
    if (/^\s*>/.test(l)) continue;
    if (/^\s*(on .+ wrote:|.+ tarihinde .+ şunu yazdı:|-----\s*original message|-- ?$|from: )/i.test(l)) break;
    out.push(l);
  }
  return out.join('\n').trim();
}
const pickPhrase = (line, list) => { const l = low(line).replace(/[^\p{L}\s]/gu, ' ').replace(/\s+/g, ' ').trim(); return list.find(p => l === p || l.startsWith(p + ' ')) || null; };
const top = counts => { const e = Object.entries(counts).sort((a, b) => b[1] - a[1]); return e.length ? e[0][0] : null; };

// Saf: govdeler -> ozellikler (metin icermez)
function features(bodies) {
  const texts = (bodies || []).map(ownText).filter(t => t.length >= 10);
  if (texts.length < LIMITS.minMails) return null;
  const g = {}, c = {}, lens = []; let siz = 0, sen = 0, excl = 0, emoji = 0;
  for (const t of texts) {
    const ls = t.split('\n').map(x => x.trim()).filter(Boolean);
    const gp = pickPhrase(ls[0] || '', GREET); if (gp) g[gp] = (g[gp] || 0) + 1;
    const cp = ls.slice(-3).map(x => pickPhrase(x, CLOSE)).find(Boolean); if (cp) c[cp] = (c[cp] || 0) + 1;
    const w = low(t).match(/\p{L}+/gu) || []; lens.push(w.length);
    siz += w.filter(x => /^(siz|size|sizi|sizin|sizinle|sizden)$/.test(x) || (x.length > 6 && /(sınız|siniz|sunuz|sünüz|iniz|ınız|unuz|ünüz)$/.test(x))).length;
    sen += w.filter(x => /^(sen|sana|seni|senin|seninle|senden)$/.test(x)).length;
    excl += (t.match(/!/g) || []).length; emoji += (t.match(EMOJI) || []).length;
  }
  lens.sort((a, b) => a - b); const median = lens[Math.floor(lens.length / 2)];
  return { mails: texts.length, greeting: top(g), closing: top(c), words: median, address: siz > sen * 1.5 ? 'siz' : sen > siz * 1.5 ? 'sen' : 'karışık',
    exclamation: +(excl / texts.length).toFixed(1), emoji: +(emoji / texts.length).toFixed(1) };
}

function hint(p) {
  if (!p) return null;
  const len = p.words <= 40 ? `kısa (~${p.words} sözcük)` : p.words <= 120 ? `orta (~${p.words} sözcük)` : `uzun (~${p.words} sözcük)`;
  return [p.greeting && `selamlama "${p.greeting}"`, p.closing && `kapanış "${p.closing}"`, `hitap ${p.address}`, `uzunluk ${len}`,
    p.exclamation >= 1 ? 'ünlemi sık kullanır' : 'ünlem az', p.emoji >= 0.5 ? 'emoji kullanır' : 'emoji yok'].filter(Boolean).join('; ');
}

function get({ now = new Date() } = {}) { const s = Store.readJson(FILE()); if (!s || !s.profile) return null; return { ...s, stale: now - Date.parse(s.builtAt) > LIMITS.maxAgeDays * 864e5 }; }

// Gonderilmis e-postalardan profil kur (ya da tazeyse kayitliyi dondur). Model cagrilmaz.
async function build({ force = false, now = new Date() } = {}, ctx = {}) {
  const cur = get({ now }); if (cur && !cur.stale && !force) return { ok: true, cached: true, profile: cur.profile, hint: hint(cur.profile) };
  const MI = require('./mail-insights'); const s = MI.pickSearch();
  if (!s) return cur ? { ok: true, cached: true, profile: cur.profile, hint: hint(cur.profile), note: 'Gmail bağlı değil; eski profil.' } : { ok: false, error: 'GMAIL_NOT_CONNECTED', note: 'Gmail bağlı değil: Bağlantılar > Gmail (Composio) > Bağla.' };
  let mails = [];
  try { mails = MI.asList(await s.tool.run({ [MI.argKey(s.tool, ['query', 'q'])]: QUERY, [MI.argKey(s.tool, ['max_results', 'page_size'])]: LIMITS.mails }, ctx)).map(MI.mailOf); }
  catch (e) { return { ok: false, error: 'GMAIL_READ_FAILED', note: String(e.message).slice(0, 120) }; }
  const profile = features(mails.map(m => m.body));
  if (!profile) return { ok: false, error: 'TOO_FEW_SENT_MAILS', note: `Üslup için en az ${LIMITS.minMails} gönderilmiş e-posta gerekli.` };
  Store.writeJson(FILE(), { version: VERSION, builtAt: now.toISOString(), profile });
  return { ok: true, cached: false, profile, hint: hint(profile) };
}

module.exports = { VERSION, LIMITS, QUERY, ownText, features, hint, get, build };
