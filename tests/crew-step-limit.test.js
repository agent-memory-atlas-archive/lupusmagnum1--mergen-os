// Mergen OS - Uzman adim siniri (gece denemesi 2026-11-05): 8 tur arac cagrisiyla bitince uzman aracsiz son turda elindekiyle yanit verir;
// yanit da gelmezse orkestratore "sonuc bilinmiyor, tahmin etme" der (bosluk uydurmayla doldurulmasin). Dil modeli sahtedir.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const Crew = require('../services/crew');

const looping = (final) => ({ chat: async ({ tools }) => (tools && tools.length) ? { text: '', toolCalls: [{ id: 'c' + Math.random(), name: 'result_search', args: { id: 'r1' } }] } : (final ? { text: final, toolCalls: [] } : { text: '', toolCalls: [] }) });

test('adim siniri: aracsiz son tur elde olanla yanit verir', async () => {
  const out = await new Crew({ eventBus: { emit() {} }, llm: looping('Bir is akisi sorunlu: mergen_weekly_op_deck.'), services: {} }).delegate('system', 'is akislarini denetle', 'test');
  assert.match(out, /mergen_weekly_op_deck/); assert.doesNotMatch(out, /yanit uretilemedi/);
});

test('adim siniri: son tur da bossa sonuc bilinmiyor denir', async () => {
  const out = await new Crew({ eventBus: { emit() {} }, llm: looping(null), services: {} }).delegate('system', 'is akislarini denetle', 'test');
  assert.match(out, /yanit uretilemedi/); assert.match(out, /tahmin etme/);
});
