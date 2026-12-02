'use strict';
require('./helpers/env');
// Canli olcumde (2026-11-11, HUD /command, 20 cumle) bulunan modelsiz yol hatalarinin gerileme testleri.
const test = require('node:test');
const assert = require('node:assert');

const SQ = require('../services/operator/system-quick');
const CQ = require('../services/operator/calc-quick');
const FX = require('../services/operator/fx');
const IC = require('../services/operator/inbox-cal-quick');
const WQ = require('../services/operator/weather-quick');
const MQ = require('../services/operator/market-quick');
const { REGISTRY } = require('../services/operator/intent-router');
const TT = require('../services/core/turn-timing');

// Gercek agent.runTool nesneyi JSON METNI olarak dondurur; testler bunu taklit eder.
const stringAgent = obj => ({ runTool: async () => JSON.stringify(obj) });

test('note_add: soru cumlesi not sayilmaz ("not almak ... mi")', () => {
  assert.strictEqual(SQ.noteAddIntent('not almak hafızayı güçlendirir mi'), null);
  assert.strictEqual(SQ.noteAddIntent('hızlı notlar nasıl tutulur'), null);
  assert.strictEqual(SQ.noteAddIntent('bunu not etmek gerekir mi'), null);
  assert.deepStrictEqual(SQ.noteAddIntent('not al: süt al'), { text: 'süt al' });
  assert.deepStrictEqual(SQ.noteAddIntent('not al yarın toplantı var'), { text: 'yarın toplantı var' });
  assert.deepStrictEqual(SQ.noteAddIntent('bunu not et kapı kodu değişti'), { text: 'kapı kodu değişti' });
});

test('math: duz dort islem uygulamasiz yerelde hesaplanir', () => {
  assert.strictEqual(CQ.mathReply(CQ.mathIntent('125 çarpı 4 kaç eder')), '125 × 4 = 500');
  assert.strictEqual(CQ.mathReply(CQ.mathIntent('3,5 artı 2?')), '3,5 + 2 = 5,5');
  assert.strictEqual(CQ.mathReply(CQ.mathIntent('10 bölü 0')), 'Sıfıra bölme tanımsızdır.');
  for (const t of ['2026-11-10', 'hesap makinesinde 5 artı 3', '125 çarpı 4 yapıp kaydet', 'saat 3 artı', 'yüzde kaç']) assert.strictEqual(CQ.mathIntent(t), null, t);
});

test('fx: hedefsiz kur sorusu TL\'ye cevrilir; ilgisiz "ne kadar" eslesmez', () => {
  assert.deepStrictEqual(FX.intent('dolar ne kadar'), { amount: 1, from: 'USD', to: 'TRY', lang: 'tr' });
  assert.deepStrictEqual(FX.intent('euro kaç'), { amount: 1, from: 'EUR', to: 'TRY', lang: 'tr' });
  for (const t of ['benim maaşım ne kadar', 'araba ne kadar', 'dolar yükselirse ne olur sence']) assert.strictEqual(FX.intent(t), null, t);
});

test('email: "son maillerim" ve "son e-postalarım neler" listeler; ozet/yazma modele gider', () => {
  for (const t of ['son e-postalarım neler', 'son mailler', 'son maillerim', 'maillerimi oku']) assert.strictEqual((IC.emailIntent(t) || {}).kind, 'mail_list', t);
  for (const t of ['son e-postalarımı özetle', 'son maillere cevap yaz', 'e-posta taslağı yaz patronuma']) assert.strictEqual(IC.emailIntent(t), null, t);
});

test('weather-quick: arac JSON metni dondurse de yanit uretir', async () => {
  const rep = { place: 'İstanbul', now: { temperatureC: 14, sky: 'bulutlu' }, days: [{ max: 16, rainChance: 20, sky: 'bulutlu' }] };
  const r = await WQ.quick({ place: 'istanbul', day: 'today', umbrella: false, lang: 'tr' }, stringAgent(rep));
  assert.match(r.reply, /İstanbul 14°, bulutlu/);
});

test('market-quick: kripto araci JSON metni dondurse de yanit uretir', async () => {
  const it = MQ.intent('bitcoin ne kadar');
  assert.ok(it && it.kind === 'crypto', 'bitcoin niyeti');
  const r = await MQ.quick(it, stringAgent({ price: 65000, change24hPct: 1.5 }));
  assert.match(r.reply, /65\.000/);
});

test('router: canli olcumdeki 10 eslesmemeli cumle modele gider', () => {
  const ctx = { opts: { channel: 'hud' }, deps: {} };
  const N = ['saatimi tamir ettirmem lazım ne önerirsin', 'dolar yükselirse ne olur sence', 'hava durumu uygulaması yazalım mı',
    'e-posta yazmanın püf noktaları neler', 'takvim tutmak neden faydalı', 'dosya silmek geri alınabilir mi', 'bana iki satırlık bir şiir yaz',
    'not almak hafızayı güçlendirir mi', 'youtube kanalım için bir video fikri ver', 'bildirimler dikkati neden dağıtır'];
  for (const t of N) {
    const hit = REGISTRY.find(e => { try { return e.intent(t, ctx); } catch (err) { return false; } });
    assert.strictEqual(hit, undefined, t + ' -> ' + (hit && hit.id));
  }
});

test('turn-timing: dogrudan uzman devri "modelsiz" sayilmaz', () => {
  const t = TT.start('hud'); t.tool('delegate_to');
  assert.strictEqual(t.finish({}).fast, 'uzman');
  const u = TT.start('hud');
  assert.strictEqual(u.finish({}).fast, 'modelsiz');
});

require('node:test')('2026-11-11 canli tur 3: Ingilizce hava sorusunda "in <sehir>" yakalanir; kayitli sehre dusmez', () => {
  const assert = require('node:assert'); const W = require('../services/operator/weather-quick');
  const ctx = { deps: { db: { prepare: () => ({ get: () => ({ v: JSON.stringify('Denizli') }) }) } } };
  assert.equal(W.intent("what's the weather in Berlin tomorrow", ctx).place, 'Berlin');
  assert.equal(W.intent('will I need an umbrella in London', ctx).place, 'London');
  assert.equal(W.intent('weather for the weekend', ctx).place, 'Denizli');
  assert.equal(W.intent('hava nasıl', ctx).place, 'Denizli');
});
