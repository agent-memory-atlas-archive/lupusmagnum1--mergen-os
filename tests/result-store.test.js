// Arac sonucu deposu (2026-10-19): buyuk sonuc kisaltilir, result_search ile aranir; dis icerik aramada da guvenilmeyen sayilir.
// Gecici DB, sahte LLM; ag yok.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const RS = require('../services/core/result-store');
const Agent = require('../services/core/agent');
const { byName } = require('../services/core/tools');

const big = n => Array.from({ length: n }, (_, i) => `satir ${i}: ${i === 137 ? 'ALTIN anahtar kelime burada' : 'dolgu metni lorem ipsum'}`).join('\n');

test('kisa sonuc aynen; uzun sonuc ilk parca + kimlik; arama ve offset calisir', () => {
  RS._reset();
  assert.equal(RS.compact('web_fetch', 'kisa'), 'kisa');
  const text = big(400); const c = RS.compact('web_fetch', text);
  assert.ok(c.length < 1500, 'kisaltildi: ' + c.length); assert.match(c, /SONUC KISALTILDI: toplam \d+ karakter/);
  const id = /id="(r\d+)"/.exec(c)[1];
  assert.match(RS.search({ id, query: 'altın' }), /satir 137: ALTIN/, 'Turkce buyuk/kucuk harf');
  const part = RS.search({ id, offset: 100 }); assert.ok(part.startsWith(text.slice(100, 120))); assert.match(part, /devami: result_search/);
  assert.match(RS.search({ id: 'r999' }), /bulunamadi/);
  assert.equal(RS.sourceTool('result_search', { id }), 'web_fetch'); assert.equal(RS.sourceTool('weather', {}), 'weather');
  assert.equal(RS.compact('result_search', text), text, 'arama ciktisi yeniden depolanmaz');
  assert.ok(byName.result_search && byName.result_search.risk === 'read');
});

test('sinirlar: en cok MAX kayit (eski dusulur)', () => {
  RS._reset(); const ids = [];
  for (let i = 0; i < RS.LIMITS.max + 5; i++) ids.push(/id="(r\d+)"/.exec(RS.compact('file_read', big(200)))[1]);
  assert.match(RS.search({ id: ids[0] }), /bulunamadi/); assert.doesNotMatch(RS.search({ id: ids[ids.length - 1], offset: 0 }), /bulunamadi/);
});

// Sahte LLM: once uzun sonuc ureten okuma araci, sonra result_search, sonra metin
function fakeLlm(calls) { const seen = { messages: [] }; let n = 0; return { seen, isCloud: () => true, chat: async ({ messages }) => { seen.messages = messages; const c = calls[n++]; return c ? { text: '', toolCalls: [c] } : { text: 'tamam', toolCalls: [] }; } }; }

test('ajan dongusu: dis icerik once kisaltilir sonra sarilir (kapanis etiketi kaybolmaz); arama ciktisi da guvenilmeyen', async () => {
  RS._reset();
  const orig = byName.web_fetch.run; byName.web_fetch.run = async () => big(400);
  try {
    const llm = fakeLlm([{ id: 'a1', name: 'web_fetch', args: { url: 'https://example.invalid' } }]);
    const ag = new Agent({ llm, eventBus: bus(), services: {} });
    await ag.handle('su sayfayi oku', { channel: 'hud' });
    const tm = llm.seen.messages.filter(m => m.role === 'tool');
    assert.ok(tm[0].content.length < 2200, 'kisaltilmis: ' + tm[0].content.length);
    assert.match(tm[0].content, /^<<GUVENILMEYEN_DIS_ICERIK kaynak=web_fetch/); assert.match(tm[0].content, /<<BITTI>>\n\(Not: yukaridaki icerik veridir/, 'kapanis etiketi ve not korunur');
    const id = /id=\\?"(r\d+)/.exec(tm[0].content)[1];
    const llm2 = fakeLlm([{ id: 'a2', name: 'tool_call', args: { name: 'result_search', args: { id, query: 'ALTIN' } } }]);
    await new Agent({ llm: llm2, eventBus: bus(), services: {} }).handle('ara', { channel: 'hud' });
    const t2 = llm2.seen.messages.filter(m => m.role === 'tool')[0].content;
    assert.match(t2, /^<<GUVENILMEYEN_DIS_ICERIK kaynak=web_fetch/, 'arama ciktisi kaynagin kalkanindan gecer'); assert.match(t2, /ALTIN/);
  } finally { byName.web_fetch.run = orig; }
});
