// Mergen OS - Su ve mola kocu (vitality-coach/2). 2026-10-23: eski surum sabit "750 ml su, 85 dk ekran, durus puani 82" ile
// basliyordu; hicbiri olculmuyordu. Simdi yalniz gercek veri:
//   - Su: kullanicinin "bir bardak su ictim" kayitlari (gun gun data/life/vitality.json); hedef kullanicinin ayari (varsayilan 2000 ml).
//   - Ekran/calisma suresi: Odak Kalkani'ndaki (focus-shield) aktif oturumun gecen suresi ve son molanin zamani. Oturum yoksa "bilinmiyor".
//   - Durus olcumu yok; uydurulmaz.
'use strict';
const path = require('path');
const { DATA_DIR, audit } = require('../core/db');
const Store = require('./tracker-store');

const FILE = () => path.join(DATA_DIR, 'life', 'vitality.json');
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const read = () => { const r = Store.readJson(FILE()); return r && typeof r === 'object' && !Array.isArray(r) ? r : { targetMl: 2000, days: {} }; };

function logHydration({ ml = 250 } = {}) {
  const amount = Math.max(50, Math.min(2000, Math.round(Number(ml) || 250)));
  const s = read(); const k = dayKey(); const d = s.days[k] || { ml: 0, logs: [] };
  d.ml += amount; d.logs.push(new Date().toISOString()); s.days[k] = d;
  const keys = Object.keys(s.days).sort(); while (keys.length > 60) delete s.days[keys.shift()];   // 60 gun sakla
  Store.writeJson(FILE(), s);
  try { audit('user', 'vitality:water', `+${amount} ml (bugun ${d.ml} ml)`); } catch (e) {}
  return { todayMl: d.ml, targetMl: s.targetMl, progressPct: Math.round(d.ml / s.targetMl * 100) };
}

function setTarget({ ml } = {}) {
  const v = Math.round(Number(ml)); if (!Number.isFinite(v) || v < 500 || v > 6000) throw new Error('VITALITY_TARGET_INVALID: 500-6000 ml');
  const s = read(); s.targetMl = v; Store.writeJson(FILE(), s); return { targetMl: v };
}

function getVitalityStatus({ now = new Date() } = {}) {
  const s = read(); const d = s.days[dayKey(now)] || { ml: 0, logs: [] };
  const last = d.logs.length ? new Date(d.logs[d.logs.length - 1]) : null;
  const minutesSinceWater = last ? Math.round((now - last) / 60000) : null;
  let focus = null; try { focus = require('./focus-shield').getStatus(); } catch (e) {}
  const session = focus && focus.activeSession;
  const lastBreak = session && session.breaks && session.breaks.length ? session.breaks[session.breaks.length - 1].timestamp : null;
  const workMin = session ? Math.round((now.getTime() - (lastBreak || session.startedAt)) / 60000) : null;
  const tips = [];
  if (workMin != null && workMin >= 50) tips.push(`${workMin} dakikadır molasız çalışıyorsunuz; 5 dakikalık mola iyi gelir (20-20-20: 20 dakikada bir, 20 saniye, 6 metre uzağa bakın).`);
  if (minutesSinceWater != null && minutesSinceWater >= 120 && now.getHours() >= 8 && now.getHours() < 23) tips.push(`Son su kaydınızdan beri ${minutesSinceWater} dakika geçti.`);
  if (!d.logs.length && now.getHours() >= 11) tips.push('Bugün su kaydı yok. İçtikçe "bir bardak su içtim" demeniz yeterli.');
  if (now.getHours() >= 23 || now.getHours() < 5) tips.push('Gece geç saat; uyku düzeni için ara vermeyi düşünün.');
  return { todayMl: d.ml, targetMl: s.targetMl, progressPct: Math.round(d.ml / s.targetMl * 100), waterLogs: d.logs.length, minutesSinceWater,
    workMinutesWithoutBreak: workMin, focusSession: session ? { task: session.task, elapsedMin: session.elapsedMin } : null,
    tips, note: workMin == null ? 'Çalışma süresi yalnız Odak Kalkanı oturumu açıkken ölçülür.' : undefined };
}

const TOOL = {
  name: 'vitality_coach', risk: 'internal',
  description: 'Su ve mola kocu. action: status (bugunku su, hedef, molasiz calisma suresi ve oneriler; varsayilan), water (ml ile su kaydi, varsayilan 250), target (gunluk su hedefi ml). Calisma suresi yalniz Odak Kalkani oturumu acikken olculur; durus/biyometri olcumu yoktur.',
  parameters: { type: 'object', properties: { action: { type: 'string', enum: ['status', 'water', 'target'] }, ml: { type: 'integer' } } },
  run: (a = {}) => a.action === 'water' ? logHydration(a) : a.action === 'target' ? setTarget(a) : getVitalityStatus(),
};

module.exports = { logHydration, setTarget, getVitalityStatus, TOOL };
