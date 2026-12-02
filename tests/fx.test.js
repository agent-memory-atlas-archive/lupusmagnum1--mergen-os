// Doviz cevirme (fx/1, vizyon #8): ECB/TCMB ayristirma, gun ici onbellek, altinda "kaynak yok", hizli yol ve yonlendirme. Sahte fetch; gercek ag yok.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const FX = require('../services/operator/fx');

const ECB = `<?xml version="1.0"?><gesmes:Envelope><Cube><Cube time='2026-11-04'><Cube currency='USD' rate='1.1000'/><Cube currency='JPY' rate='160.00'/><Cube currency='TRY' rate='40.0000'/><Cube currency='GBP' rate='0.8500'/></Cube></Cube></gesmes:Envelope>`;
const TCMB = `<?xml version="1.0"?><Tarih_Date Tarih="05.11.2026" Date="11/05/2026" Bulten_No="2026/210">
<Currency CrossOrder="0" Kod="USD" CurrencyCode="USD"><Unit>1</Unit><Isim>ABD DOLARI</Isim><ForexBuying>36.00</ForexBuying><ForexSelling>36.20</ForexSelling></Currency>
<Currency CrossOrder="9" Kod="EUR" CurrencyCode="EUR"><Unit>1</Unit><Isim>EURO</Isim><ForexBuying>39.90</ForexBuying><ForexSelling>40.10</ForexSelling></Currency>
<Currency CrossOrder="5" Kod="JPY" CurrencyCode="JPY"><Unit>100</Unit><Isim>JAPON YENI</Isim><ForexBuying>24.00</ForexBuying><ForexSelling>24.20</ForexSelling></Currency>
<Currency CrossOrder="18" Kod="XDR" CurrencyCode="XDR"><Unit>1</Unit><Isim>OZEL CEKME HAKKI</Isim><ForexBuying>48.5</ForexBuying><ForexSelling></ForexSelling></Currency></Tarih_Date>`;
const fake = ({ tcmbOk = true } = {}) => { const urls = []; global.fetch = async u => { urls.push(String(u));
  if (String(u).includes('tcmb')) return tcmbOk ? { ok: true, text: async () => TCMB } : { ok: false, status: 503 };
  if (String(u).includes('ecb.europa.eu')) return { ok: true, text: async () => ECB };
  if (String(u).includes('PAXGUSDT')) return { ok: true, json: async () => ({ symbol: 'PAXGUSDT', price: '3110.34768' }) }; throw new Error('beklenmeyen adres ' + u); }; return urls; };

test('ayristiricilar: ECB EUR tabanli, TCMB birim ve bos satis', () => {
  const e = FX.parseEcb(ECB); assert.equal(e.date, '2026-11-04'); assert.equal(e.perEur.TRY, 40); assert.equal(e.perEur.EUR, 1);
  const t = FX.parseTcmb(TCMB); assert.equal(t.date, '2026-11-05'); assert.equal(t.perTry.EUR.mid, 40); assert.ok(Math.abs(t.perTry.JPY.mid - 0.241) < 1e-9); assert.equal(t.perTry.XDR, undefined, 'satis yoksa atlanir');
  assert.throws(() => FX.parseEcb('<x/>'), /FX_SOURCE_BAD/); assert.throws(() => FX.parseTcmb('<x/>'), /FX_SOURCE_BAD/);
});

test('tutar ve para birimi adlari', () => {
  for (const [s, n] of [['1250', 1250], ['1.250', 1250], ['1.250,50', 1250.5], ['1,250.50', 1250.5], ['12,5', 12.5], ['5 bin', 5000], ['2k', 2000]]) assert.equal(FX.amountOf(s), n, s);
  for (const [s, c] of [['euro', 'EUR'], ['avro', 'EUR'], ['doları', 'USD'], ['TL', 'TRY'], ['Türk lirası', 'TRY'], ['sterlin', 'GBP'], ['kanada doları', 'CAD'], ['€', 'EUR'], ['usd', 'USD']]) assert.equal(FX.code(s), c, s);
});

test('1250 euro kac TL: tek istek, TCMB, kaynak ve kur tarihi; ayni gun onbellek', async () => {
  const f0 = global.fetch; FX._reset(); const urls = fake();
  try {
    const r = await FX.convert({ amount: 1250, from: 'euro', to: 'TL' });
    assert.equal(r.ok, true); assert.equal(r.source, 'tcmb'); assert.equal(r.rateDate, '2026-11-05'); assert.equal(r.result, 50000); assert.equal(r.buy, 39.9); assert.equal(r.sell, 40.1);
    assert.match(r.text, /TCMB/); assert.match(r.text, /2026-11-05/);
    const r2 = await FX.convert({ amount: 10, from: 'USD', to: 'TRY' }); assert.equal(r2.cached, true); assert.equal(urls.length, 1, 'gun ici onbellek: ikinci istek indirmez');
    const r3 = await FX.convert({ amount: 110, from: 'USD', to: 'EUR' }); assert.equal(r3.source, 'ecb'); assert.equal(r3.result, 100);
    const next = await FX.convert({ amount: 1, from: 'EUR', to: 'TRY' }, { now: Date.now() + 7 * 3600e3 }); assert.equal(next.cached, false, '6 saatten eski onbellek yenilenir');
  } finally { global.fetch = f0; }
});

test('TCMB yanit vermezse ECB; gumus icin kaynak yok (istek yok, deger uydurulmaz); bilinmeyen para birimi', async () => {
  const f0 = global.fetch; FX._reset(); const urls = fake({ tcmbOk: false });
  try {
    const r = await FX.convert({ amount: 100, from: 'EUR', to: 'TRY' }); assert.equal(r.source, 'ecb'); assert.equal(r.result, 4000); assert.match(r.text, /ECB/);
    const n = urls.length; const g = await FX.convert({ amount: 1, from: 'gümüş', to: 'TL' });
    assert.equal(g.ok, false); assert.equal(g.error, 'FX_NO_SOURCE'); assert.match(g.note, /Kaynak yok/); assert.equal(urls.length, n, 'gumus icin ag istegi yok'); assert.equal(g.result, undefined);
    await assert.rejects(() => FX.convert({ amount: 1, from: 'ZZZ', to: 'EUR' }), /FX_CURRENCY_UNKNOWN/);
    await assert.rejects(() => FX.convert({ amount: 'abc', from: 'EUR' }), /FX_AMOUNT_INVALID/);
  } finally { global.fetch = f0; }
});

test('altin (2026-11-06): gram varsayilan, ons ayri; ons USD fiyati resmi kurla cevrilir; yaklasik notu; kaynak yoksa uydurmaz', async () => {
  const f0 = global.fetch; FX._reset(); fake();
  try {
    // 1 ons = 3110.34768 USD -> 1 gram = 100 USD; TCMB USD ortasi 36.10 -> 1 gram = 3610 TL
    const g = await FX.convert({ amount: 2, from: 'gram altın', to: 'TL' });
    assert.equal(g.ok, true); assert.equal(g.unit, 'g'); assert.equal(g.perUnit, 3610); assert.equal(g.result, 7220); assert.match(g.text, /PAXG/); assert.match(g.text, /TCMB/); assert.match(g.text, /Yaklaşık has altın/);
    const o = await FX.convert({ amount: 1, from: 'ons altın', to: 'USD', lang: 'en' }); assert.equal(o.unit, 'oz'); assert.equal(o.result, 3110.35); assert.match(o.text, /Approximate/);
    const back = await FX.convert({ amount: 3610, from: 'TL', to: 'gram altın' }); assert.equal(back.result, 1, 'paradan altina');
    assert.equal(FX.intent('gram altın kaç TL'), null, 'altin hizli yoldan gecmez, modele gider');
    global.fetch = async u => { if (String(u).includes('PAXG')) return { ok: false, status: 451 }; throw new Error('x'); }; FX._reset();
    const down = await FX.convert({ amount: 1, from: 'gram altın', to: 'TL' }); assert.equal(down.ok, false); assert.equal(down.result, undefined); assert.match(down.note, /uydurmuyorum/);
  } finally { global.fetch = f0; }
});

test('dis istek sayaca yazilir (icerik degil, yalniz sayac)', async () => {
  const E = require('../services/core/egress-log'); const mem = {}; E.useStore({ get: k => mem[k] || null, put: (k, v) => { mem[k] = v; } });
  const f0 = global.fetch; FX._reset(); fake();
  try { await FX.convert({ amount: 1, from: 'EUR', to: 'TRY' }); const d = E.day(); assert.ok(d.rows.some(r => r.dest === 'tcmb' && r.kind === 'fx_rates' && r.requests === 1)); }
  finally { global.fetch = f0; }
});

test('hizli yol niyeti: kesin doviz sorusu eslesir, belirsiz cumle ve altin eslesmez', () => {
  assert.deepEqual(FX.intent('1250 euro kaç TL'), { amount: 1250, from: 'EUR', to: 'TRY', lang: 'tr' });
  assert.deepEqual(FX.intent('100 dolar kaç euro eder?'), { amount: 100, from: 'USD', to: 'EUR', lang: 'tr' });
  assert.equal(FX.intent('dolar kaç tl').amount, 1);
  assert.equal(FX.intent('How much is 50 GBP in EUR?').lang, 'en');
  for (const s of ['saat kaç', 'bugün hava kaç derece', 'gram altın kaç tl', 'euro neden düştü', 'tl kaç tl']) assert.equal(FX.intent(s), null, s);
});

test('ajan: "1250 euro kac TL" model cagrilmadan tek arac yoluyla doner', async () => {
  const Agent = require('../services/core/agent'); const f0 = global.fetch; FX._reset(); const urls = fake();
  let llmCalls = 0; const llm = { last: 'test', isCloud: () => false, chat: async () => { llmCalls++; return { text: 'x', toolCalls: [] }; } };
  try {
    const r = await new Agent({ llm, eventBus: bus(), services: {} }).handle('1250 euro kaç TL', { channel: 'fx-test' });
    assert.equal(r.fast, 'fx'); assert.deepEqual(r.trace.tools, ['fx_convert'], 'canli deneme hizli yolu gorur'); assert.equal(llmCalls, 0, 'model cagrilmaz'); assert.match(r.reply, /50\.000/); assert.match(r.reply, /TCMB/); assert.equal(urls.length, 1);
  } finally { global.fetch = f0; }
});

test('yonlendirme: fx alani ana Mergen\'de; Markets fiat kurunda web_search degil fx_convert kullanir', () => {
  const C = require('../services/core/capabilities'); const Crew = require('../services/crew');
  assert.equal(C.ROUTE.fx, 'self'); assert.ok(C.GROUPS.find(g => g.id === 'fx').tools.includes('fx_convert'));
  assert.ok(Crew.ORCHESTRATOR_CORE.includes('fx_convert'), 'tam semayla her turda'); assert.ok(Crew.ORCHESTRATOR_TOOLS.includes('fx_convert'));
  const { byName } = require('../services/core/tools'); assert.equal(byName.fx_convert.risk, 'read'); assert.match(byName.fx_convert.description, /do NOT web_search/);
  if (Crew.SPECIALISTS.markets) { assert.ok(Crew.SPECIALISTS.markets.tools.includes('fx_convert')); assert.match(Crew.SPECIALISTS.markets.brief, /exchange rates \(USD\/TRY[^;]*use fx_convert/); assert.doesNotMatch(Crew.SPECIALISTS.markets.brief, /exchange rates \(USD\/TRY[^;]*use web_search/); }
});
