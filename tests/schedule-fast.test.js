// Mergen OS - Modelsiz zamanlanmis isler (operator/schedule-fast.js, Ö1 2026-11-11). Araclar sahtedir; GERCEK runTool gibi metin dondurur.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const SF = require('../services/operator/schedule-fast');
const { db } = require('../services/core/db');

const PROMPTS = {
  morning: 'Sabah brifingi hazirla: system_status, BTCUSDT fiyati, son 7 gunun kasa ozeti, bekleyen onaylar ve bugunku workflowlar. En fazla 8 satir.',
  crm: 'CRM takibi: crm_list due=true ile bugun/yarin takip edilecek kisileri getir. Varsa her biri icin kisa bir takip mesaji TASLAGI yaz (gonderme).',
  sweep: 'Yorum turu: engage_sweep cagir ve sonucu tek satirda ozetle. Bagli kanal yoksa sessizce bitir.',
  trade: "Kara'dan paper trading durumunu (P&L, mevcut pozisyonlar, bakiye) al ve Yasin'e raporla."
};

function deps(results, risks = {}) {
  const calls = []; const byName = {};
  for (const n of ['system_status', 'crypto_price', 'ledger_summary', 'crm_list', 'engage_sweep', 'trade_status', 'youtube_publish']) byName[n] = { name: n, risk: risks[n] || (n === 'engage_sweep' ? 'internal' : n === 'youtube_publish' ? 'external' : 'read') };
  return { calls, db, byName, now: new Date(), risk: (t) => (typeof t.risk === 'function' ? t.risk() : t.risk),
    runTool: async (n, a, c) => { calls.push({ n, a, c }); const r = results[n]; if (r instanceof Error) throw r; return typeof r === 'string' ? r : JSON.stringify(r); } };
}

test('eslesme istemin basina gore; degistirilmis istem modele kalir', () => {
  assert.equal(SF.match({ prompt: PROMPTS.morning }), 'morning_briefing');
  assert.equal(SF.match({ prompt: PROMPTS.crm }), 'crm_followups');
  assert.equal(SF.match({ prompt: PROMPTS.sweep }), 'comment_sweep');
  assert.equal(SF.match({ prompt: PROMPTS.trade }), 'trade_report');
  assert.equal(SF.match({ prompt: 'Sabah brifingi hazirla ama bu sefer haberleri de ekle' }), null);
  assert.equal(SF.match({ prompt: 'Haftalik dijital urun: product_ideas ile fikir uret' }), null);
});

test('sabah brifingi: model yok, sablon satirlari', async () => {
  const d = deps({ system_status: { ramUsedPct: 41, uptimeHours: 5.2 }, crypto_price: { symbol: 'BTCUSDT', price: 91234.5, change24hPct: -1.25 },
    ledger_summary: [{ currency: 'USD', source: 'yt', income: 10, expense: 2 }] });
  const r = await SF.run({ prompt: PROMPTS.morning }, d);
  assert.equal(r.id, 'morning_briefing');
  assert.match(r.text, /RAM %41/); assert.match(r.text, /BTC: 91\.235 \$/); assert.match(r.text, /USD gelir 10, gider 2, net 8/); assert.match(r.text, /onay/);
  assert.ok(r.text.split('\n').length <= 8);
  assert.ok(d.calls.every(c => c.c.channel === 'workflow'));
});

test('CRM: kisi yoksa sessiz, varsa modele birakir', async () => {
  assert.deepEqual(await SF.run({ prompt: PROMPTS.crm }, deps({ crm_list: { pipeline: [], contacts: [] } })), { silent: true, id: 'crm_followups' });
  assert.equal(await SF.run({ prompt: PROMPTS.crm }, deps({ crm_list: { pipeline: [], contacts: [{ id: 1 }] } })), null);
});

test('yorum turu: 0 ise sessiz, sayi varsa tek satir', async () => {
  assert.equal((await SF.run({ prompt: PROMPTS.sweep }, deps({ engage_sweep: { processed: 0 } }))).silent, true);
  assert.match((await SF.run({ prompt: PROMPTS.sweep }, deps({ engage_sweep: { processed: 3 } }))).text, /3 yorum/);
});

test('gunluk video: studio_create dogrudan (yalniz senaryo), hata olursa model yolu', async () => {
  const p = 'studio_create(channel="crypto") ile video üret; YouTube bağlıysa hazır videoyu youtube_publish için onay kuyruğuna ekle.';
  assert.equal(SF.match({ prompt: p }), 'daily_video');
  const d = deps({ studio_create: 'SIRAYA GIRDI (is #12)' }); d.byName.studio_create = { name: 'studio_create', risk: 'internal' };
  const r = await SF.run({ prompt: p }, d);
  assert.match(r.text, /crypto kanalı için senaryo/); assert.deepEqual(d.calls[0].a, { channel: 'crypto' });
  assert.ok(!d.calls.some(c => c.n === 'youtube_publish'), 'yayin bu yoldan cagrilmaz');
  const e = deps({ studio_create: 'BLOCKED: kota' }); e.byName.studio_create = { name: 'studio_create', risk: 'internal' };
  assert.equal(await SF.run({ prompt: p }, e), null);
});

test('trade raporu sablonu', async () => {
  const r = await SF.run({ prompt: PROMPTS.trade }, deps({ trade_status: { mode: 'paper', enabled: true, strategy: { name: 'grid', symbol: 'BTCUSDT' }, price: 90000, cash: 950, position: 0.001, equity: 1040, pnl: 40 } }));
  assert.match(r.text, /paper\): grid BTCUSDT/); assert.match(r.text, /K\/Z 40/);
});

test('duz hatirlatma modelsiz; arac/uzman adi gecen istem modele kalir', async () => {
  const r = await SF.run({ prompt: 'Kullanıcının dinleme özellikleri üzerinde çalışılması gerektiğini hatırlat.' }, deps({}));
  assert.match(r.text, /^⏰ Kullanıcının/);
  assert.equal(SF.match({ prompt: 'Kara, piyasayı hatırlat.' }), null);
  assert.equal(SF.match({ prompt: 'trade_status ile durumu hatırlat' }), null);
});

test('guvenlik: riskli arac calismaz; arac duserse model yoluna doner', async () => {
  const d = deps({ trade_status: {} }, { trade_status: 'write' });
  assert.equal(await SF.run({ prompt: PROMPTS.trade }, d), null); assert.equal(d.calls.length, 0);
  assert.equal(await SF.run({ prompt: PROMPTS.crm }, deps({ crm_list: new Error('db') })), null);
  assert.equal(await SF.run({ prompt: 'bilinmeyen is' }, deps({})), null);
});

test('zamanlayici baglantisi: rutin sonrasi, sabit akistan once; model yolu yedek', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'services', 'core', 'scheduler.js'), 'utf8');
  const a = src.indexOf("require('../operator/routines')"), b = src.indexOf("require('../operator/schedule-fast')"), c = src.indexOf("require('../operator/flows')"), d = src.indexOf('this.agent.handle(');
  assert.ok(a > 0 && a < b && b < c && c < d);
});
