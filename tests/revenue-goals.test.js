// Gelir hedefleri (B10): hedef kaydi, bu ayin gerceklesen geliri, kanal dokumu. Sahte defter; canli DB, platform veya ag YOK.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const G = require('../services/revenue/goals');
const NOW = new Date(2026, 9, 10, 12, 0, 0);   // 10 Ekim 2026; ay 31 gun
const code = fn => { try { fn(); return 'OK'; } catch (e) { return e.code; } };
const mem = rows => { let v = null; const calls = []; return { get: () => v, put: x => { v = x; }, income: (from, to) => { calls.push([from, to]); return rows; }, calls }; };
const ROWS = [{ amount: 120, currency: 'USD', source: 'Gumroad - Mergen AI prompt pack' }, { amount: 30, currency: 'usd', source: 'Mergen Markets affiliate' }, { amount: 50, currency: 'USD', source: 'YouTube - Mergen Explains' }, { amount: 100, currency: 'USD', source: 'Mergen OS license' },
  { amount: 10, currency: 'USD', source: 'consulting' }, { amount: 900, currency: 'TRY', source: 'Mergen AI danismanlik' }, { amount: -5, currency: 'USD', source: 'bad' }, { amount: 'x', currency: 'USD', source: 'bad' }];

test('hedef dogrulama: tutar, para birimi, kanal hedefleri; kanal toplami aylik hedefi asamaz', () => {
  assert.deepEqual(G.validGoals({ monthly: 1000 }), { monthly: 1000, currency: 'USD', byChannel: {} }); assert.deepEqual(G.validGoals({ monthly: 5000.555, currency: 'try', byChannel: { ai: 2000, explains: 1000 } }), { monthly: 5000.56, currency: 'TRY', byChannel: { ai: 2000, explains: 1000 } });
  for (const [g, c] of [[{}, 'GOAL_AMOUNT_INVALID'], [{ monthly: 0 }, 'GOAL_AMOUNT_INVALID'], [{ monthly: -5 }, 'GOAL_AMOUNT_INVALID'], [{ monthly: '1000' }, 'GOAL_AMOUNT_INVALID'], [{ monthly: 1e12 }, 'GOAL_AMOUNT_INVALID'], [{ monthly: 100, currency: 'DOLLAR' }, 'GOAL_CURRENCY_INVALID'],
    [{ monthly: 100, byChannel: { tiktok: 10 } }, 'GOAL_CHANNEL_INVALID'], [{ monthly: 100, byChannel: { constructor: 10 } }, 'GOAL_CHANNEL_INVALID'], [{ monthly: 100, byChannel: { ai: -1 } }, 'GOAL_CHANNEL_INVALID'], [{ monthly: 100, byChannel: [] }, 'GOAL_CHANNEL_INVALID'], [{ monthly: 100, byChannel: { ai: 80, crypto: 30 } }, 'GOAL_CHANNEL_SUM_EXCEEDS']]) assert.equal(code(() => G.validGoals(g)), c, c);
  assert.deepEqual(['Mergen AI pack', 'Mergen Markets affiliate', 'kripto bulteni', 'YouTube Mergen Explains', 'Mergen OS license', 'Mergen abonelik', 'consulting', '', null].map(G.channelOf), ['ai', 'crypto', 'crypto', 'explains', 'mergen', 'mergen', 'other', 'other', 'other']);
});

test('rapor: hedef yokken yalniz gerceklesen; hedef varken yuzde, kalan, gunde gereken, kanal dokumu; para birimi cevrilmez', () => {
  const none = G.build(ROWS, null, NOW); assert.deepEqual([none.goalSet, none.month, none.day, none.daysInMonth, none.daysLeft, none.records], [false, '2026-10', 10, 31, 21, 6]); assert.deepEqual(none.realizedByCurrency, { USD: 310, TRY: 900 }); assert.match(none.incomeSource, /not verified/);
  const r = G.build(ROWS, G.validGoals({ monthly: 1000, currency: 'USD', byChannel: { ai: 400, explains: 100, crypto: 200 } }), NOW);
  assert.deepEqual([r.goalSet, r.currency, r.target, r.realized, r.percent, r.remaining, r.reached, r.records], [true, 'USD', 1000, 310, 31, 690, false, 5]);
  assert.deepEqual([r.expectedByNow, r.behindBy, r.neededPerDay, r.linearPace.value], [322.58, 12.58, 32.86, 961]); assert.match(r.linearPace.note, /Not a forecast and not a promise/);
  assert.deepEqual(r.channels, [{ id: 'ai', name: 'Mergen AI', realized: 120, target: 400, percent: 30 }, { id: 'crypto', name: 'Mergen Markets', realized: 30, target: 200, percent: 15 }, { id: 'mergen', name: 'Mergen OS', realized: 100, target: null, percent: null }, { id: 'explains', name: 'Mergen Explains', realized: 50, target: 100, percent: 50 }, { id: 'other', name: 'Other', realized: 10, target: null, percent: null }]);
  assert.deepEqual(r.otherCurrencies, { TRY: 900 }); assert.match(r.otherCurrenciesNote, /not converted/);
  const done = G.build([{ amount: 1500, currency: 'USD', source: 'x' }], G.validGoals({ monthly: 1000 }), NOW); assert.deepEqual([done.reached, done.remaining, done.percent, done.behindBy, done.neededPerDay], [true, 0, 150, 0, 0]);
  const last = G.build([], G.validGoals({ monthly: 1000 }), new Date(2026, 9, 31, 23, 0, 0)); assert.deepEqual([last.daysLeft, last.neededPerDay, last.realized, last.channels], [0, null, 0, []], 'ayin son gunu ve veri yok: uydurma yok');
});

test('kayit ve okuma: hedef ops_state\'e yazilir; defter bu ayin araligiyla sorulur; defter okunamazsa rapor yine doner', () => {
  const io = mem(ROWS); G.useIo(io);
  try { assert.equal(G.report({ now: NOW }).goalSet, false); assert.deepEqual(io.calls[0], ['2026-10-01 00:00:00', '2026-11-01 00:00:00']);
    const r = G.set({ monthly: 2000, currency: 'usd', byChannel: { ai: 500 } }, { now: NOW }); assert.deepEqual([r.goalSet, r.target, r.realized, r.ledgerAvailable], [true, 2000, 310, true]); assert.equal(io.get().setAt, NOW.toISOString());
    assert.equal(code(() => G.set({ monthly: -1 }, { now: NOW })), 'GOAL_AMOUNT_INVALID'); assert.equal(io.get().monthly, 2000, 'gecersiz istek hedefi degistirmez'); assert.equal(G.clear({ now: NOW }).goalSet, false);
    G.useIo({ get: () => ({ monthly: 100, currency: 'USD', byChannel: {} }), put: () => {}, income: () => { throw new Error('no table'); } }); const broken = G.report({ now: NOW }); assert.deepEqual([broken.ledgerAvailable, broken.realized, broken.goalSet], [false, 0, true]);
    assert.deepEqual(G.report({ now: new Date(2026, 11, 15) }).month, '2026-12');
  } finally { G.useIo(null); }
});

test('baglantilar: rapor salt-okunur, hedef kaydi ic islem; pano ve uc; modul gelir tahmini yapmaz, deftere yazmaz, aga cikmaz', () => {
  const { byName } = require('../services/core/tools'); assert.equal(byName.revenue_goal_report.risk, 'read'); assert.equal(byName.revenue_goal_set.risk, 'internal'); assert.match(byName.revenue_goal_report.description, /Gelir tahmini yapmaz/);
  const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); const mod = src('services/revenue/goals.js');
  for (const bad of ['INSERT INTO ledger', 'UPDATE ledger', 'DELETE ', 'fetch(', 'http', 'llm', 'forecast(', 'predict']) assert.ok(!mod.includes(bad), bad); assert.deepEqual([...mod.matchAll(/INSERT INTO (\w+)/g)].map(m => m[1]), ['ops_state']);
  assert.match(src('services/ops-dashboard.js'), /goals: \(\(\) => \{ try \{ return require\('\.\/revenue\/goals'\)\.report\(\); \}/); const ro = src('services/hud/routes-ops.js'); assert.match(ro, /\.add\('GET', '\/api\/revenue-goals',/); assert.match(ro, /\.add\('POST', '\/api\/revenue-goals',[^\n]*\{ local: true \}\)/);
});

test('revenue-goals: arac ciktisi modele ic alan adi vermez, hazir ozet tasir (canli tur 3)', () => {
  const G = require('../services/revenue/goals');
  const prev = { get: () => null, put: () => {}, income: () => [] };
  G.useIo(prev);
  const tool = G.TOOLS.find(t => t.name === 'revenue_goal_report');
  const none = tool.run(); assert.match(none.ozet, /Aylık gelir hedefi belirlenmemiş/); assert.doesNotMatch(JSON.stringify(none), /goalSet/);
  G.useIo({ get: () => ({ monthly: 1000, currency: 'USD', byChannel: {} }), put: () => {}, income: () => [{ amount: 250, currency: 'USD', source: 'x' }] });
  const set = tool.run(); assert.match(set.ozet, /Aylık hedef 1000 USD; bu ay gerçekleşen 250 USD \(%25\)/); assert.doesNotMatch(JSON.stringify(set), /goalSet/); assert.equal(set.target, 1000);
  assert.equal(G.report().goalSet, true, 'HUD ve pano icin report() degismez');
});
