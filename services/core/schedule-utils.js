function pad(n) { return String(n).padStart(2, '0'); }
function fmt(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; }
// daily_at: "SS:DD" (her gun; eski bicim, degismedi) ya da gunlu bicim (2026-10-24, hazir workflow'lar icin):
// "fri 17:00", "mon,wed 09:00", "weekdays 08:30", "weekend 10:00", aylik "day 1 09:00". Gunler Ingilizce kisaltma; tablo degismez.
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
function parseWhen(s) {
  // Aylik: "day 1 09:00" (her ayin 1'i; gun 1-28, ay sonu kaymasi olmasin)
  const mo = /^\s*day\s+(\d{1,2})\s+(\d{1,2}):(\d{2})\s*$/i.exec(String(s || ''));
  if (mo) { const dom = Number(mo[1]), h = Number(mo[2]), min = Number(mo[3]); return dom >= 1 && dom <= 28 && h <= 23 && min <= 59 ? { h, m: min, days: null, dom } : null; }
  const m = /^\s*(?:([a-z,]+)\s+)?(\d{1,2}):(\d{2})\s*$/i.exec(String(s || '')); if (!m) return null;
  const h = Number(m[2]), min = Number(m[3]); if (h > 23 || min > 59) return null;
  let days = null;
  if (m[1]) { const set = new Set();
    for (const p of m[1].toLowerCase().split(',').filter(Boolean)) { if (p === 'weekdays') [1, 2, 3, 4, 5].forEach(d => set.add(d)); else if (p === 'weekend') [0, 6].forEach(d => set.add(d)); else if (p === 'daily') [0, 1, 2, 3, 4, 5, 6].forEach(d => set.add(d)); else { const i = DAYS.indexOf(p); if (i < 0) return null; set.add(i); } }
    if (!set.size) return null; days = [...set].sort(); if (days.length === 7) days = null; }
  return { h, m: min, days };
}
function computeNextRun({ daily_at, every_minutes }, from = new Date()) {
  if (every_minutes) return fmt(new Date(from.getTime() + every_minutes * 60000));
  const w = parseWhen(daily_at); const [h, m] = w ? [w.h, w.m] : daily_at.split(':').map(Number);
  const d = new Date(from); d.setHours(h, m, 0, 0);
  if (w && w.dom) { d.setDate(w.dom); if (d <= from) d.setMonth(d.getMonth() + 1, w.dom); return fmt(d); }
  if (d <= from) d.setDate(d.getDate() + 1);
  if (w && w.days) for (let i = 0; i < 7 && !w.days.includes(d.getDay()); i++) d.setDate(d.getDate() + 1);
  return fmt(d);
}
module.exports = { computeNextRun, fmt, parseWhen, DAYS };
