// Mergen OS - Yanitsiz e-posta radari (4. liste 4, 2026-10-23): soru/rica iceren, 3-14 gun once gonderilen ve yanit gelmeyenler.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const U = require('../services/operator/unanswered');

const now = Date.parse('2026-10-23T10:00:00Z'); const ago = d => now - d * 864e5;
const sent = [
  { id: 's1', thread: 't1', to: 'Ali <ali@acme.com>', subject: 'Teklif', body: 'Teklifi inceleyip dönüş yapabilir misiniz?', ts: ago(5) },
  { id: 's2', thread: 't2', to: 'veli@x.com', subject: 'Fatura', body: 'Ekte fatura var, bilginize.', ts: ago(5) },                 // soru yok
  { id: 's3', thread: 't3', to: 'ayse@y.com', subject: 'Toplantı?', body: 'Perşembe uygun mu?', ts: ago(6) },                        // yanitlandi (ayni konusma)
  { id: 's4', thread: 't4', to: 'can@z.com', subject: 'Rica', body: 'Lütfen raporu gönderin.', ts: ago(1) },                       // henuz erken
  { id: 's5', thread: '', to: 'deniz@q.com', subject: 'Soru', body: 'Fiyat nedir?', ts: ago(4) },                                 // adresten yanit geldi
];
const inbox = [{ thread: 't3', from: 'ayse@y.com', ts: ago(5) }, { thread: 'tx', from: 'Deniz <deniz@q.com>', ts: ago(2) }, { thread: 't1', from: 'ali@acme.com', ts: ago(9) }];

test('eslestirme: yalniz soru/rica iceren, 3-14 gunluk ve sonrasinda yanit gelmeyen', () => {
  assert.deepEqual(U.match(sent, inbox, { now }).map(x => [x.id, x.to, x.days]), [['s1', 'ali@acme.com', 5]], 'gonderimden ONCE gelen yanit sayilmaz');
});

test('arac ve kart: Gmail bagli degilse durust; bagliysa iki okuma, model yok, gonderme yok; kart uslupla takip taslagi ister', async () => {
  const tools = require('../services/core/tools'); const t = tools.byName.mail_insights_scan;
  assert.ok(t.parameters.properties.kind.enum.includes('unanswered'));
  assert.equal((await t.run({ kind: 'unanswered' }, {})).error, 'GMAIL_NOT_CONNECTED');
  const TN = require('../services/core/tool-names'); const name = TN.composioTool('GMAIL_FETCH_EMAILS'); const qs = [];
  const real = Date.now(); const raw = (id, thread, to, subject, text, d) => ({ messageId: id, threadId: thread, to, sender: 'ben@me.com', subject, messageText: text, messageTimestamp: new Date(real - d * 864e5).toISOString() });
  tools.byName[name] = { name, parameters: { properties: { query: {}, max_results: {} } }, run: async a => { qs.push(a.query); return a.query.startsWith('in:sent') ? { messages: [raw('m1', 'tA', 'ali@acme.com', 'Teklif', 'Dönüş yapar mısınız?', 4)] } : { messages: [] }; } };
  try {
    const r = await t.run({ kind: 'unanswered' }, {});
    assert.equal(r.ok, true); assert.equal(r.items.length, 1); assert.equal(qs.length, 2); assert.match(qs[0], /^in:sent newer_than:14d older_than:3d/);
    const c = U.cards({ now: new Date() }); assert.equal(c[0].kind, 'unanswered_mail'); assert.match(c[0].action.prompt, /kind=style.*onayıma sun/);
    assert.equal(U.due(new Date()), false, 'gunde bir tarama');
  } finally { delete tools.byName[name]; }
});
