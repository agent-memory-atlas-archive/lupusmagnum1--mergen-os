// Mergen OS - Gelir hedefleri (revenue-goals/1) - MASTER-PLAN B10: hedef, gerceklesen, kanal bazinda.
// - Hedef: kullanicinin belirledigi AYLIK tutar (tek para birimi) ve istege bagli kanal dagilimi. Kayit ops_state icinde; yeni tablo yok.
// - Gerceklesen: mevcut kasa defterindeki (ledger) BU AYIN gelir kayitlari. Bu kayitlar kullanici girisidir ve DOGRULANMAMISTIR; rapor bunu soyler.
// - Kanal: kaydin "source" metninden kural tabanli eslesme (Mergen AI / Markets / OS / Explains); eslesmeyen "other".
// - Para birimi cevrilmez: hedef para birimindeki gelir sayilir; diger birimler ayri listelenir.
// - "Gidisat" yalniz dogrusal uzatmadir (bugune kadarki gunluk ortalama x ayin gun sayisi); TAHMIN DEGIL, gelir vaadi degildir. Mergen gelir tahmini yapmaz.
// - Salt-okunur rapor; hedefi yalniz kullanici istegiyle degistirir. Dis servise cikmaz.
'use strict';

const VERSION = 'revenue-goals/1';
const KEY = 'revenueGoals';
const CHANNELS = Object.freeze({ ai: 'Mergen AI', crypto: 'Mergen Markets', mergen: 'Mergen OS', explains: 'Mergen Explains', export: 'Export / B2B', other: 'Other' });
const RULES = Object.freeze([['explains', /explain/i], ['crypto', /market|crypto|kripto/i], ['ai', /\bai\b|mergen ai|yapay zeka/i], ['export', /export|ihracat|b2b|business/i], ['mergen', /mergen os|\bos\b|mergen(?! (ai|market|explain))/i]]);
const LIMITS = Object.freeze({ maxAmount: 1e9 });
const fail = code => Object.assign(new Error(code), { code });
const r2 = v => Math.round(v * 100) / 100;
const okAmount = v => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= LIMITS.maxAmount;
const channelOf = source => { const s = String(source || ''); for (const [id, rx] of RULES) if (rx.test(s)) return id; return 'other'; };

function dbIo() {
  const { db } = require('../core/db'); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  return { get: () => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(KEY); return r ? JSON.parse(r.v) : null; } catch (e) { return null; } },
    put: v => db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(KEY, JSON.stringify(v)),
    income: (from, to) => {
      const ledgerRows = db.prepare("SELECT amount, currency, source, ts FROM ledger WHERE kind='income' AND ts >= ? AND ts < ? ORDER BY ts").all(from, to);
      let exportRows = [];
      try { exportRows = require('../business/reports').wonExportRows(from, to); } catch (e) {}
      return ledgerRows.concat(exportRows);
    } };
}
let injected = null; function useIo(io) { injected = io; } const IO = () => injected || dbIo();

// Hedef kaydi: { monthly, currency, byChannel? }. Kanal hedefleri toplami aylik hedefi asamaz.
function validGoals(g = {}) {
  if (!okAmount(g.monthly)) throw fail('GOAL_AMOUNT_INVALID'); const currency = String(g.currency || 'USD').toUpperCase(); if (!/^[A-Z]{3}$/.test(currency)) throw fail('GOAL_CURRENCY_INVALID');
  const by = {}; if (g.byChannel !== undefined && g.byChannel !== null) { if (typeof g.byChannel !== 'object' || Array.isArray(g.byChannel)) throw fail('GOAL_CHANNEL_INVALID');
    for (const [k, v] of Object.entries(g.byChannel)) { if (!Object.prototype.hasOwnProperty.call(CHANNELS, k) || !okAmount(v)) throw fail('GOAL_CHANNEL_INVALID'); by[k] = r2(v); }
    if (Object.values(by).reduce((a, b) => a + b, 0) > g.monthly + 0.005) throw fail('GOAL_CHANNEL_SUM_EXCEEDS'); }
  return { monthly: r2(g.monthly), currency, byChannel: by };
}
function set(g, { now = new Date() } = {}) { const v = { ...validGoals(g), setAt: now.toISOString() }; IO().put(v); return report({ now }); }
function clear({ now = new Date() } = {}) { IO().put(null); return report({ now }); }

const pad = n => String(n).padStart(2, '0'); const day = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// Rapor (saf): rows = bu ayin gelir kayitlari
function build(rows, goals, now) {
  const y = now.getFullYear(), m = now.getMonth(), daysInMonth = new Date(y, m + 1, 0).getDate(), dayNo = now.getDate(), daysLeft = daysInMonth - dayNo;
  const base = { version: VERSION, month: `${y}-${pad(m + 1)}`, day: dayNo, daysInMonth, daysLeft, incomeSource: 'Ledger income records entered by the user; not verified against any platform.' };
  const list = (Array.isArray(rows) ? rows : []).filter(r => r && typeof r.amount === 'number' && Number.isFinite(r.amount) && r.amount > 0);
  const totals = {}; for (const r of list) { const c = String(r.currency || 'TRY').toUpperCase(); totals[c] = r2((totals[c] || 0) + r.amount); }
  if (!goals || !okAmount(goals.monthly)) return { ...base, goalSet: false, realizedByCurrency: totals, records: list.length, note: 'No monthly goal is set.' };
  const cur = goals.currency, mine = list.filter(r => String(r.currency || 'TRY').toUpperCase() === cur), realized = r2(mine.reduce((a, r) => a + r.amount, 0));
  const per = {}; for (const id of Object.keys(CHANNELS)) per[id] = 0; for (const r of mine) per[channelOf(r.source)] += r.amount;
  const channels = Object.keys(CHANNELS).filter(id => per[id] > 0 || goals.byChannel[id]).map(id => { const target = goals.byChannel[id] || null; return { id, name: CHANNELS[id], realized: r2(per[id]), target, percent: target ? r2(per[id] / target * 100) : null }; });
  const other = Object.fromEntries(Object.entries(totals).filter(([c]) => c !== cur)), remaining = r2(Math.max(0, goals.monthly - realized)), expectedByNow = r2(goals.monthly * dayNo / daysInMonth);
  return { ...base, goalSet: true, currency: cur, target: goals.monthly, realized, percent: r2(realized / goals.monthly * 100), remaining, reached: realized >= goals.monthly, records: mine.length,
    expectedByNow, behindBy: r2(Math.max(0, expectedByNow - realized)), neededPerDay: daysLeft > 0 ? r2(remaining / daysLeft) : null,
    linearPace: { value: r2(realized / dayNo * daysInMonth), note: 'Straight-line extension of the month so far. Not a forecast and not a promise of income.' },
    channels, otherCurrencies: other, otherCurrenciesNote: Object.keys(other).length ? 'Income in other currencies is listed separately and is not converted.' : '' };
}
function report({ now = new Date() } = {}) {
  const io = IO(), from = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01 00:00:00`, nx = new Date(now.getFullYear(), now.getMonth() + 1, 1), to = `${day(nx)} 00:00:00`;
  let rows = [], available = true; try { rows = io.income(from, to); } catch (e) { available = false; } let goals = null; try { goals = io.get(); } catch (e) {}
  return { ...build(rows, goals, now), ledgerAvailable: available };
}

// Modele giden bicim (canli tur 3: yanit uzundu ve ic alan adi 'goalSet: false' sizdi). Hedef yokken yalniz hazir ozet;
// hedef varken ozet + sayilar. HUD ve pano report() ile ayni nesneyi almaya devam eder.
function forModel(r) {
  const tot = Object.entries(r.realizedByCurrency || {}).map(([c, v]) => `${v} ${c}`).join(', ');
  if (!r.goalSet) return { ozet: 'Aylık gelir hedefi belirlenmemiş.' + (tot ? ` Bu ay kasa defterinde kayıtlı gelir: ${tot}.` : ' Bu ay kasa defterinde gelir kaydı yok.') + ' Hedef koymak için tutarı söylemeniz yeterli.', yanit_kurali: 'Ozeti bir iki cumleyle aynen aktar; alan adi yazma, tahmin ekleme.' };
  const ozet = `Aylık hedef ${r.target} ${r.currency}; bu ay gerçekleşen ${r.realized} ${r.currency} (%${r.percent}), kalan ${r.remaining} ${r.currency}` + (r.neededPerDay != null && !r.reached ? `, günde gereken ${r.neededPerDay} ${r.currency}` : '') + (r.reached ? '. Hedefe ulaşıldı.' : '.');
  const { goalSet, version, ...rest } = r;
  return { ozet, yanit_kurali: 'Once ozeti soyle; kullanici ayrinti istemediyse kanal dokumunu ekleme; alan adi yazma.', ...rest };
}

const TOOLS = [
  { name: 'revenue_goal_report', risk: 'read', description: 'Aylik gelir hedefi raporu: hedef, bu ay gerceklesen (kasa defterindeki gelir kayitlari; kullanici girisi, dogrulanmamis), yuzde, kalan, gunde gereken, kanal bazinda dokum (Mergen AI / Markets / OS / Explains). Gelir tahmini yapmaz; "gidisat" yalniz dogrusal uzatmadir.', parameters: { type: 'object', properties: {} }, run: () => forModel(report()) },
  { name: 'revenue_goal_set', risk: 'internal', description: 'Aylik gelir hedefini kaydeder (yalniz kullanici isterse). monthly: tutar; currency: USD/TRY/EUR gibi 3 harf; byChannel: istege bagli kanal hedefleri {ai, crypto, mergen, explains, other} (toplami aylik hedefi asamaz). Hedef yalniz bir olcudur; hicbir islemi baslatmaz.',
    parameters: { type: 'object', required: ['monthly'], properties: { monthly: { type: 'number' }, currency: { type: 'string' }, byChannel: { type: 'object' } } }, run: a => set(a || {}) },
];
module.exports = { VERSION, KEY, CHANNELS, channelOf, validGoals, build, report, set, clear, useIo, forModel, TOOLS };
