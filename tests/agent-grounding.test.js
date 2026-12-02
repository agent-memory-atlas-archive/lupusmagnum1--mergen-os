// Ana sohbette Lens dayanak denetimi (kullanici karari 2026-11-04): Mergen kendi okuma aracini kullandiysa yanittaki kesin olgular
// (sayi, e-posta, adres) arac sonucunda aranir. Dogru yanit dokunulmadan gider (rozet yok); uyusmazlikta model bir kez yeniden yazar,
// yine tutmazsa kisa not eklenir.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
require('../services/core/llm');
const Agent = require('../services/core/agent');
const T = require('../services/core/tools').byName;

const scripted = steps => { const calls = []; return { calls, last: 'test', isCloud: () => false, chat: async req => { calls.push(req); const s = steps[Math.min(calls.length - 1, steps.length - 1)]; return { text: s.text || '', toolCalls: s.toolCalls || [] }; } }; };
const withTool = async fn => { T.__gr_r = { name: '__gr_r', risk: 'read', description: 'x', parameters: { type: 'object', properties: {} }, run: () => 'USD/TRY: 41,25 (kaynak: ornek.com)' }; try { await fn(); } finally { delete T.__gr_r; } };
const call = { toolCalls: [{ id: '1', name: '__gr_r', args: {} }] };

test('kaynaga dayanan yanit degismeden gider, rozet eklenmez, ek model cagrisi yok', () => withTool(async () => {
  const llm = scripted([call, { text: 'Dolar 41,25 TL.' }]);
  const r = await new Agent({ llm, eventBus: bus(), services: {} }).handle('dolar kaç', { channel: 'gr-a' });
  assert.equal(r.reply, 'Dolar 41,25 TL.'); assert.equal(llm.calls.length, 2);
}));

test('kaynakta olmayan sayi: bir kez yeniden yazilir; duzelirse not yok', () => withTool(async () => {
  const llm = scripted([call, { text: 'Dolar 43,80 TL.' }, { text: 'Dolar 41,25 TL.' }]);
  const r = await new Agent({ llm, eventBus: bus(), services: {} }).handle('dolar kaç', { channel: 'gr-b' });
  assert.equal(r.reply, 'Dolar 41,25 TL.'); assert.equal(llm.calls.length, 3);
  assert.match(llm.calls[2].messages[llm.calls[2].messages.length - 1].content, /43,80/);
}));

test('yeniden yazim da tutmazsa kisa not eklenir', () => withTool(async () => {
  const llm = scripted([call, { text: 'Dolar 43,80 TL.' }, { text: 'Dolar 43,80 TL civarı.' }]);
  const r = await new Agent({ llm, eventBus: bus(), services: {} }).handle('dolar kaç', { channel: 'gr-c' });
  assert.match(r.reply, /⚠️ Bu bilgi kaynakta yok: 43,80/);
}));

test('arac kullanilmayan sohbette denetim calismaz', async () => {
  const llm = scripted([{ text: 'Yılda 365 gün var.' }]);
  const r = await new Agent({ llm, eventBus: bus(), services: {} }).handle('yılda kaç gün var', { channel: 'gr-d' });
  assert.equal(r.reply, 'Yılda 365 gün var.'); assert.equal(llm.calls.length, 1);
});

test('duzeltme turunda model kaynagi acmak icin araci yeniden kullanabilir', async () => {
  let n = 0; T.__gr_s = { name: '__gr_s', risk: 'read', description: 'x', parameters: { type: 'object', properties: {} }, run: () => (++n === 1 ? 'doviz.com: guncel kur sayfasi' : 'USD/TRY 41,25') };
  try {
    const s = { toolCalls: [{ id: '1', name: '__gr_s', args: {} }] };
    const llm = scripted([s, { text: 'Dolar 40,48 TL.' }, { toolCalls: [{ id: '2', name: '__gr_s', args: { page: 1 } }] }, { text: 'Dolar 41,25 TL.' }]);
    const r = await new Agent({ llm, eventBus: bus(), services: {} }).handle('dolar kaç', { channel: 'gr-e' });
    assert.equal(r.reply, 'Dolar 41,25 TL.'); assert.equal(n, 2);
  } finally { delete T.__gr_s; }
});
