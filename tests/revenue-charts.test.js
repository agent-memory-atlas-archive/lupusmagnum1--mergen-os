// Gelir ve maliyet grafik serileri (revenue-charts/1): saf hesap, sahte veri; canli DB, ag veya LLM yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../services/revenue/charts');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const NOW = new Date(2026, 9, 10, 15, 0, 0);   // 2026-10-10 yerel

test('seriler: gun gun toplanir, aralik disi ve gecersiz kayit sayilmaz, para birimleri ayri tutulur, veri yoksa sifir', () => {
  const ledger = [{ kind: 'income', amount: 100, currency: 'USD', ts: '2026-10-10 09:00:00' }, { kind: 'income', amount: 50.555, currency: 'usd', ts: '2026-10-10 18:00:00' }, { kind: 'income', amount: 20, currency: 'USD', ts: '2026-10-04 10:00:00' },
    { kind: 'income', amount: 900, currency: 'TRY', ts: '2026-10-09 10:00:00' }, { kind: 'expense', amount: 30, currency: 'USD', ts: '2026-10-08 10:00:00' }, { kind: 'income', amount: 999, currency: 'USD', ts: '2026-09-01 10:00:00' },
    { kind: 'income', amount: -5, currency: 'USD', ts: '2026-10-10 10:00:00' }, { kind: 'income', amount: 'x', currency: 'USD', ts: '2026-10-10 10:00:00' }, { kind: 'transfer', amount: 70, currency: 'USD', ts: '2026-10-10 10:00:00' }, { kind: 'income', amount: 5, currency: '??', ts: '2026-10-10 10:00:00' }];
  const d = C.build(ledger, [], { days: 7, now: NOW });
  assert.equal(d.version, 'revenue-charts/1'); assert.equal(d.days, 7); assert.deepEqual(d.labels, ['2026-10-04', '2026-10-05', '2026-10-06', '2026-10-07', '2026-10-08', '2026-10-09', '2026-10-10']);
  assert.deepEqual(d.income.USD, [20, 0, 0, 0, 0, 0, 150.56]); assert.deepEqual(d.income.TRY, [0, 0, 0, 0, 0, 900, 5], 'gecersiz para birimi kodu TRY sayilir (defterin varsayilani)'); assert.deepEqual(d.expense.USD, [0, 0, 0, 0, 30, 0, 0]);
  assert.deepEqual(d.totals, { income: { USD: 170.56, TRY: 905 }, expense: { USD: 30 } }); assert.equal(d.records, 6); assert.equal(d.currency, 'USD', 'grafik en cok gelir gunu olan para biriminde cizilir');
  const empty = C.build([], [], { days: 7, now: NOW }); assert.deepEqual(empty.income, {}); assert.equal(empty.currency, null); assert.equal(empty.llm.totalCalls, 0); assert.deepEqual(empty.llm.usd, [0, 0, 0, 0, 0, 0, 0], 'veri yoksa sayi uydurulmaz');
  assert.equal(C.build(null, null, { days: 3, now: NOW }).days, 7, 'en az 7 gun'); assert.equal(C.build([], [], { days: 9999, now: NOW }).days, 90); assert.equal(C.build([], [], { days: 'abc', now: NOW }).days, 30);
});

test('dil modeli: cagri sayisi gun gun; maliyet fiyat tablosundan tahmin, fiyatsiz model ayrica listelenir; fiyat islevi hata verirse sifir', () => {
  const llm = [{ day: '2026-10-10', provider: 'gemini', model: 'gemini-2.5-flash', calls: 12, tin: 1e6, tout: 5e5 }, { day: '2026-10-10', provider: 'local', model: 'x', calls: 3, tin: 10, tout: 10 }, { day: '2026-10-08', provider: 'gemini', model: 'gemini-2.5-flash', calls: 4, tin: 2e6, tout: 0 }, { day: '2026-08-01', provider: 'gemini', model: 'm', calls: 99, tin: 1, tout: 1 }];
  const cost = rows => ({ usd: rows.filter(r => r.provider === 'gemini').reduce((a, r) => a + r.tin / 1e6 * 0.3 + r.tout / 1e6 * 2.5, 0), unpriced: rows.filter(r => r.provider !== 'gemini').map(r => ({ provider: r.provider, model: r.model })) });
  const d = C.build([], llm, { days: 7, now: NOW, cost });
  assert.deepEqual(d.llm.calls, [0, 0, 0, 0, 4, 0, 15]); assert.deepEqual(d.llm.usd, [0, 0, 0, 0, 0.6, 0, 1.55]); assert.equal(d.llm.totalCalls, 19); assert.equal(d.llm.totalUsd, 2.15); assert.deepEqual(d.llm.unpriced, ['local:x']);
  assert.deepEqual(C.build([], llm, { days: 7, now: NOW, cost: () => { throw new Error('x'); } }).llm.usd, [0, 0, 0, 0, 0, 0, 0]); assert.match(d.notes.cost, /Estimated/); assert.match(d.notes.money, /not verified/);
});

test('okuma katmani ve sayfa: yalniz SELECT; uc salt-okunur GET; grafik kutuphanesi yok; metinler kacislanir; 10 dilde basliklar', () => {
  const calls = []; C.useIo({ ledger: from => { calls.push('ledger ' + from); return [{ kind: 'income', amount: 10, currency: 'USD', ts: '2026-10-10 10:00:00' }]; }, llm: from => { calls.push('llm ' + from); return []; } });
  try { const d = C.series({ days: 30, now: NOW }); assert.deepEqual(calls, ['ledger 2026-09-11 00:00:00', 'llm 2026-09-11']); assert.equal(d.labels.length, 30); assert.equal(d.totals.income.USD, 10); assert.ok('goal' in d); } finally { C.useIo(null); }
  const js = src('services/revenue/charts.js').replace(/^\s*\/\/.*$/gm, ''); assert.doesNotMatch(js, /INSERT|UPDATE|DELETE|CREATE TABLE|fetch\(|require\('http/i, 'yazma ve ag yok'); assert.equal((js.match(/SELECT /g) || []).length, 2);
  const routes = src('services/hud/routes-ops.js'); assert.ok(routes.includes(".add('GET', '/api/revenue/charts', safe(({ url, json }) => json(200, require('../revenue/charts').series({ days: parseInt(url.searchParams.get('days') || '30', 10) }))))")); assert.ok(!routes.includes(".add('POST', '/api/revenue/charts'"));
  const page = src('apps/hud/operations.html'); assert.ok(page.includes("fetch('/api/revenue/charts?days='+encodeURIComponent(days))")); assert.doesNotMatch(page, /chart\.js|cdn\.|https?:\/\//i, 'dis kaynak yok'); assert.ok(page.includes("return nd('bu aralıkta veri yok')"), 'veri yoksa cubuk cizilmez');
  const fn = page.slice(page.indexOf('function bars('), page.indexOf('document.querySelectorAll(\'button[data-cd]\')')); assert.ok(fn.includes('esc(labels[i])') && fn.includes('esc(c.name)') || fn.includes('row(c.name'), 'etiketler kacislanir'); assert.doesNotMatch(fn, /method:\s*'POST'/);
  const pairs = require('../apps/hud/assets/hud-i18n-pages.js'); for (const t of ['Gelir ve maliyet grafikleri', 'Günlük gelir', 'Günlük gider', 'Dil modeli çağrısı (günlük)', 'Dil modeli maliyeti (tahmini, USD)', 'Hedefe göre ilerleme (bu ay)']) { const i = pairs.findIndex(p => p[0] === t); assert.ok(i >= 0, t);
    for (const l of ['es', 'fr', 'de', 'it', 'pt', 'ru', 'ar', 'ja', 'ko', 'zh-CN']) { const L = require('../apps/hud/assets/hud-i18n-pages-' + l + '.js'); assert.ok(typeof L[i] === 'string' && L[i].length > 0, t + ' ' + l); } }
});
