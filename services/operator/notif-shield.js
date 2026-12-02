'use strict';
// Mergen OS - Bildirim guvenlik duvari (notif-shield/1). Kullanici karari 2026-10-23 (3. oneri listesi B).
// Windows bildirim merkezini (notifications.js, salt-okunur) proaktif turda okur ve ikiye ayirir:
//   - ONEMLI: CRM kisisi, acik sozun karsi tarafi, 2 saat icindeki toplantinin adi ya da "acil/urgent" gecen bildirim -> hemen centik balonu.
//   - DIGERI: yalniz uygulama basina sayilir; en cok saatte bir, centigin dogal molasinda (onay kalkaniyla ayni mola) tek satir ozet.
// Windows'un kendi bildirimleri gizlenmez/silinmez (sistem ayari degistirilmez); "Rahatsiz etmeyin" acikken onemliyi delip gecirmek icin
// kullanilir. Bildirim metni dis icerik: komut sayilmaz, hafizaya yazilmaz, telefona gonderilmez. Saklanan tek sey gorulen bildirimlerin
// karmasi ve uygulama sayaclari (data/notif-shield.json). Hassas uygulamalarin icerigi notifications.filter'da zaten gizlenir; onem
// eslemesine de girmez. Gerekce (yeni dosya): siniflama + sayac durumu; okuma notifications.js'te, zamanlama proactive.js'te kalir.
const path = require('path');
const crypto = require('crypto');
const { DATA_DIR } = require('../core/db');
const Store = require('./tracker-store');

const VERSION = 'notif-shield/1';
const LIMITS = Object.freeze({ seen: 400, digestEveryMin: 60, meetingH: 2, nameMin: 3, important: 2, text: 140 });
const URGENT = /\b(acil|urgent|asap|hemen|ivedi|emergency|kritik)\b/i;
const FILE = () => path.join(DATA_DIR, 'notif-shield.json');
const fold = s => String(s || '').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');
const words = s => fold(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const safe = (fn, d) => { try { const v = fn(); return v === undefined ? d : v; } catch (e) { return d; } };
const keyOf = r => crypto.createHash('sha1').update(`${r.app}|${r.at}|${r.title}|${r.body}`).digest('hex').slice(0, 16);

// Onem kaynaklari (yerel, salt-okunur): CRM adlari, acik sozlerin karsi tarafi, yakin toplanti basliklari.
function watchlist({ now = new Date() } = {}) {
  const names = new Set(), meetings = [];
  // "Ahmet Yilmaz <ahmet@x.com>" -> "ahmet yilmaz" ve ilk ad "ahmet" (bildirimler cogu kez yalniz ilk adi gosterir; en az 4 harf)
  const add = n => { let f = words(String(n || '').replace(/<[^>]*>/g, ' ')); if (!f && String(n).includes('@')) f = words(String(n).split('@')[0]); if (f.length >= LIMITS.nameMin) names.add(f); const first = f.split(' ')[0]; if (first.length >= 4 && first !== f) names.add(first); };
  safe(() => require('../core/db').db.prepare('SELECT name FROM crm_contacts').all(), []).forEach(r => add(r.name));
  safe(() => require('./promises').open({ now }), []).forEach(p => p.who && add(p.who));
  safe(() => require('./meeting-bag').last().bags, []).forEach(b => { const m = (Date.parse(b.start) - now.getTime()) / 3600e3; const t = words(b.title); if (m > -0.5 && m < LIMITS.meetingH && t.length >= 4) meetings.push(t); });
  return { names: [...names], meetings };
}

// Saf: satir -> neden (onemliyse) ya da null. Eslesme tam sozcuk sinirinda ("ali" "kalite"de eslesmez).
function reason(r, wl = { names: [], meetings: [] }) {
  if (!r || r.hidden) return null;
  const hay = ' ' + words(`${r.title} ${r.body}`) + ' ';
  const who = wl.names.find(n => hay.includes(' ' + n + ' ')); if (who) return 'kişi: ' + who;
  if (wl.meetings.some(m => hay.includes(' ' + m + ' '))) return 'toplantı';
  if (URGENT.test(hay)) return 'acil';
  return null;
}

function classify(rows, wl) {
  const important = [], other = [];
  for (const r of rows || []) { const why = reason(r, wl); (why ? important : other).push(why ? { ...r, why } : r); }
  return { important, other };
}

const short = (s, n = LIMITS.text) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
function digestLine(counts) {
  const list = Object.entries(counts || {}).sort((a, b) => b[1] - a[1]); const n = list.reduce((a, [, c]) => a + c, 0);
  if (!n) return null;
  return `Sen odaktayken ${n} bildirim geldi, önemli yok: ` + list.slice(0, 4).map(([a, c]) => `${a} ${c}`).join(', ') + (list.length > 4 ? ', …' : '') + '.';
}

// Tur: yeni bildirimleri ayir; onemlileri balon metnine cevir, digerlerini say; saatte bir ozet. Okuma hatasinda sessiz.
async function tick({ now = new Date(), read = null, wl = null } = {}) {
  let out; try { out = await (read ? read() : require('./notifications').run({ limit: 40 })); } catch (e) { return { ok: false, error: e.code || e.message }; }
  if (!out || out.ok === false) return { ok: false, error: out && out.code };
  const N = require('./notifications'); const rows = N.filter(out, { limit: N.LIMITS.max });
  const s = Store.readJson(FILE()) || { seen: [], counts: {}, lastDigest: 0 }; const seen = new Set(s.seen || []);
  const fresh = rows.filter(r => !seen.has(keyOf(r))); fresh.forEach(r => seen.add(keyOf(r)));
  const { important, other } = classify(fresh, wl || watchlist({ now }));
  const counts = { ...(s.counts || {}) }; for (const r of other) counts[r.app] = (counts[r.app] || 0) + 1;
  const alerts = important.slice(0, LIMITS.important).map(r => `Önemli bildirim (${r.why}) — ${r.app}: ${short([r.title, r.body].filter(Boolean).join(' — '))}`);
  let digest = null;
  if (now.getTime() - (s.lastDigest || 0) >= LIMITS.digestEveryMin * 60e3) { digest = digestLine(counts); if (digest) { s.lastDigest = now.getTime(); for (const k of Object.keys(counts)) delete counts[k]; } }
  Store.writeJson(FILE(), { seen: [...seen].slice(-LIMITS.seen), counts, lastDigest: s.lastDigest || 0 });
  return { ok: true, alerts, digest, fresh: fresh.length };
}

module.exports = { VERSION, LIMITS, watchlist, reason, classify, digestLine, tick, keyOf };
