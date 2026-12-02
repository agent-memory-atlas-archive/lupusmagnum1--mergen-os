// Ö4 "kazandirdi" sayaci: modelsiz sohbet turlari + modelsiz zamanlanmis isler, ortalama model cagrisina gore tahmini sure ve maliyet.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('../services/core/db');
const S = require('../services/operator/savings');

const now = new Date(2026, 10, 11, 12, 0, 0);
test('record: yalniz modelsiz tur sayilir; uzman devri ve model cagrisi sayilmaz', () => {
  assert.equal(S.record({ calls: [], fast: 'saat', total: 20 }, { now }), true);
  assert.equal(S.record({ calls: [], fast: 'modelsiz', total: 30 }, { now }), true);
  assert.equal(S.record({ calls: [], fast: 'uzman', total: 9000 }, { now }), false);
  assert.equal(S.record({ calls: [{ ms: 1500 }], fast: null, total: 1600 }, { now }), false);
  assert.equal(S.record(null, { now }), false);
});

test('week: zamanlanmis hizli isler ve ortalama model cagrisiyla tahmin', () => {
  db.exec("CREATE TABLE IF NOT EXISTS llm_usage (day TEXT, provider TEXT, model TEXT, calls INTEGER, tin INTEGER, tout INTEGER, ms INTEGER, PRIMARY KEY(day, provider, model))");
  db.prepare('INSERT INTO llm_usage VALUES (?,?,?,?,?,?,?)').run('2026-11-10', 'gemini', 'gemini-2.5-pro', 10, 100000, 20000, 30000);
  db.prepare("INSERT INTO audit(actor,action,detail,ok,ts) VALUES ('scheduler','fast','#1 sabah',1,'2026-11-10 08:00:00')").run();
  db.prepare("INSERT INTO audit(actor,action,detail,ok,ts) VALUES ('scheduler','fast','#2 hata',0,'2026-11-10 09:00:00')").run();
  db.prepare("INSERT INTO audit(actor,action,detail,ok,ts) VALUES ('scheduler','fast','#3 eski',1,'2026-10-01 09:00:00')").run();
  const w = S.week({ now });
  assert.equal(w.turns, 2); assert.equal(w.scheduled, 1); assert.equal(w.count, 3); assert.equal(w.avgModelMs, 3000);
  assert.ok(w.usd > 0, 'Gemini Pro fiyatli: tasarruf > 0'); assert.ok(w.minutes > 0 && w.minutes < 1);
  assert.match(w.text, /3 iş dil modeli çağrılmadan/); assert.equal(w.estimate, true);
  assert.match(S.week({ now, lang: 'en' }).text, /3 tasks ran without a language model/);
});

test('eski gun kayitlari 14 gunden sonra silinir', () => {
  S.record({ calls: [], fast: 'x', total: 1 }, { now: new Date(2026, 9, 1) });
  S.record({ calls: [], fast: 'x', total: 1 }, { now });
  assert.equal(db.prepare("SELECT COUNT(*) n FROM ops_state WHERE k = 'savings:2026-10-01'").get().n, 0);
});

test('intent: yalniz "kazandirdin / tasarruf" kalibi eslesir; gelir sorusu ve uzun cumle modele kalir', async () => {
  for (const s of ['bu hafta ne kadar kazandırdın', 'Ne kadar kazandırdın?', 'bana ne kadar tasarruf ettirdin bu hafta', 'hey mergen, bu hafta ne kadar kazandirdin']) assert.equal((S.intent(s) || {}).lang, 'tr', s);
  assert.equal((S.intent('how much did you save me this week?') || {}).lang, 'en');
  for (const s of ['bu hafta ne kadar kazandım', 'bu ay ne kadar gelir kazandırdın', 'youtube bana ne kadar kazandırır', 'ne kadar kazandırdın ve bunu nasıl hesapladın anlat', '']) assert.equal(S.intent(s), null, s);
  const R = require('../services/operator/intent-router');
  const r = await R.route('bu hafta ne kadar kazandırdın', { channel: 'hud', persist: false }, {});
  assert.equal(r.fast, 'savings'); assert.equal(r.provider, null); assert.match(r.reply, /Bu hafta/);
});
