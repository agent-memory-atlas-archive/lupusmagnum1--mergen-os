'use strict';
// Mergen OS - Gorunmez rutin avcisi (routine-miner/1). Kullanici karari 2026-10-23 ("hepsini kur").
// "Beni bir kez izle" (routines.startWatch) kullanicinin baslatmasini bekler; bu modul TERSI: kullanicinin her gun ayni saatte elle
// yaptigi isi kendisi fark eder ve "bundan sonra ben yapayim mi?" diye bir kez sorar.
// Kaynaklar (ikisi de zaten yerel, yeni toplama yok): `activity` tablosu (ops.sampleActivity: on plandaki uygulama, 5 dk; hassas
// pencereler zaten "[gizli]") ve `proofs` (Mergen'in calistirdigi app_open / open_url). Kural: son 14 gunde en az 4 farkli gun, ayni
// saat diliminde (±45 dk) ilk kez acilan uygulama ya da ayni adres. Var olan rutin/zamanlanmis isle cakisan oneri yapilmaz.
// Oneri yalniz karttir (proactive.js -> suggestions); kabul edilirse routine_create normal yoldan (modelsiz rutin) kurulur.
// Reddedilen oneri suggestions.snooze ile uzun sure susturulur. Hicbir sey kendiliginden kurulmaz.
// Gerekce (yeni dosya): saf madencilik fonksiyonu + iki salt-okunur sorgu; yeni tablo yok.
const VERSION = 'routine-miner/1';
const LIMITS = Object.freeze({ days: 14, minDays: 4, windowMin: 45, maxCards: 2 });
const IGNORE_APPS = /^(explorer|applicationframehost|searchhost|searchapp|shellexperiencehost|startmenuexperiencehost|lockapp|textinputhost|systemsettings|taskmgr|powershell|pwsh|cmd|windowsterminal|conhost|node|python|pythonw|electron|mergen|claude|code|idle|\[gizli\])$/i;
const DAY = 86400000;
const pad = n => String(n).padStart(2, '0');
const toDate = ts => new Date(String(ts).replace(' ', 'T'));

// Saf: gunluk ilk gorunme dakikalarindan tekrar eden aliskanliklar
function habits(events = [], { now = new Date() } = {}) {
  const since = now.getTime() - LIMITS.days * DAY; const first = new Map();   // key -> Map(gun -> ilk dakika)
  for (const e of events) {
    const d = toDate(e.ts); if (isNaN(d) || d.getTime() < since) continue;
    const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, min = d.getHours() * 60 + d.getMinutes();
    if (!first.has(e.key)) first.set(e.key, { meta: e, days: new Map() });
    const g = first.get(e.key).days; if (!g.has(day) || g.get(day) > min) g.set(day, min);
  }
  const out = [];
  for (const [key, { meta, days }] of first) {
    const mins = [...days.values()].sort((a, b) => a - b); if (mins.length < LIMITS.minDays) continue;
    let best = null;   // en kalabalik pencere
    for (const m of mins) { const inWin = mins.filter(x => Math.abs(x - m) <= LIMITS.windowMin); if (!best || inWin.length > best.length) best = inWin; }
    if (best.length < LIMITS.minDays) continue;
    const med = best[0]; const at = `${pad(Math.floor(med / 60))}:${pad(Math.floor(med / 15) * 15 % 60)}`;
    out.push({ key, kind: meta.kind, label: meta.label, target: meta.target, at, days: best.length, of: days.size });
  }
  return out.sort((a, b) => b.days - a.days);
}

function events({ db } = {}) {
  const D = db || require('../core/db').db; const ev = [];
  try { for (const r of D.prepare("SELECT app, ts FROM activity WHERE ts >= datetime('now','localtime','-15 days') AND title != '[gizli]'").all()) {
    const app = String(r.app || '').trim(); if (!app || IGNORE_APPS.test(app)) continue; ev.push({ key: 'app:' + app.toLowerCase(), kind: 'app', label: app, target: app, ts: r.ts }); } } catch (e) {}
  try { for (const r of D.prepare("SELECT tool, args, ts FROM proofs WHERE ok=1 AND tool IN ('app_open','open_url') AND origin != 'workflow' AND ts >= datetime('now','localtime','-15 days')").all()) {
    let a = {}; try { a = JSON.parse(r.args || '{}'); } catch (e) {}
    const target = String(a.app || a.url || a.query || '').trim().slice(0, 120); if (!target) continue;
    ev.push({ key: (r.tool === 'app_open' ? 'app:' : 'url:') + target.toLowerCase(), kind: r.tool === 'app_open' ? 'app' : 'url', label: target, target, ts: r.ts }); } } catch (e) {}
  return ev;
}

function existing({ db } = {}) {
  const D = db || require('../core/db').db;
  try { return D.prepare('SELECT name, prompt FROM schedules WHERE enabled=1').all().map(r => (String(r.name || '') + ' ' + String(r.prompt || '')).toLowerCase()); } catch (e) { return []; }
}

// Kart listesi (suggestions bicimi): her aliskanlik icin bir kez "ben yapayim mi?"
function cards({ db, now = new Date() } = {}) {
  const have = existing({ db });
  return habits(events({ db }), { now }).filter(h => !have.some(s => s.includes(String(h.target).toLowerCase()))).slice(0, LIMITS.maxCards).map(h => {
    const what = h.kind === 'app' ? `${h.label} uygulamasını açıyorsunuz` : `"${h.label}" adresini açıyorsunuz`;
    const prompt = h.kind === 'app' ? `Her gün ${h.at}'de ${h.label} uygulamasını açan bir rutin kur (routine_create, app_open).` : `Her gün ${h.at}'de "${h.label}" adresini açan bir rutin kur (routine_create, open_url).`;
    return { id: 'routine_habit:' + h.key.replace(/[^a-z0-9:._-]/gi, '').slice(0, 60), kind: 'routine_habit', priority: 3,
      title: `Son ${LIMITS.days} günün ${h.days}'ünde ${h.at} civarı ${what}`,
      detail: 'Bundan sonra bunu ben yapayım mı? Kabul ederseniz model çağırmadan çalışan bir rutin kurulur; istemezseniz kartı uzun süre susturun, bir daha sormam.',
      action: { type: 'ask', prompt, label: 'Evet, rutin kur' } };
  });
}

module.exports = { VERSION, LIMITS, habits, events, cards };
