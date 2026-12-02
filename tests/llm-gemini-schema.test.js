// Gemini/Vertex arac semasi temizligi (2026-10-31 canli bulgu: "$schema" / "additionalProperties" HTTP 400). Ag yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { geminiSchema } = require('../services/core/llm');

test('JSON Schema alanlari temizlenir; tip dizisi nullable olur; const enum olur; girdi degismez', () => {
  const s = { $schema: 'http://json-schema.org/draft-07/schema#', type: 'object', additionalProperties: false, required: ['a', 'gone'],
    properties: { a: { type: ['string', 'null'], description: 'x', default: 'y' }, b: { type: 'array', items: { type: 'object', additionalProperties: true, properties: { c: { const: 'k' } } } } } };
  const copy = JSON.parse(JSON.stringify(s));
  const g = geminiSchema(s);
  assert.deepEqual(s, copy, 'girdi degismez');
  const txt = JSON.stringify(g); for (const bad of ['$schema', 'additionalProperties', 'default', '"const"']) assert.ok(!txt.includes(bad), bad);
  assert.deepEqual(g.required, ['a']); assert.equal(g.properties.a.type, 'string'); assert.equal(g.properties.a.nullable, true);
  assert.deepEqual(g.properties.b.items.properties.c.enum, ['k']);
  assert.deepEqual(geminiSchema({ type: 'object', properties: {} }), { type: 'object', properties: {} });
});

test('asistan turu: Gemini raw korunur, baska saglayicinin turu functionCall ile kurulur, imzasiz ilk cagriya atlama imzasi', () => {
  const { geminiTurn } = require('../services/core/llm');
  const own = { raw: { role: 'model', parts: [{ functionCall: { name: 'a', args: {} }, thoughtSignature: 'GERCEK' }] } };
  assert.equal(geminiTurn(own).parts[0].thoughtSignature, 'GERCEK');
  const other = { content: 'bakiyorum', toolCalls: [{ id: '1', name: 'screen_read', args: { window: 'Paint' } }, { id: '2', name: 'app_list', args: {} }], raw: { role: 'assistant', content: [] } };
  const t = geminiTurn(other); assert.equal(t.role, 'model'); assert.equal(t.parts[0].text, 'bakiyorum');
  assert.deepEqual(t.parts[1].functionCall, { name: 'screen_read', args: { window: 'Paint' } }); assert.equal(t.parts[1].thoughtSignature, 'skip_thought_signature_validator');
  assert.equal(t.parts[2].thoughtSignature, undefined, 'yalniz ilk cagri');
  assert.deepEqual(geminiTurn({ content: 'merhaba' }), { role: 'model', parts: [{ text: 'merhaba' }] });
  assert.ok(!('thoughtSignature' in own.raw.parts[0]) || own.raw.parts[0].thoughtSignature === 'GERCEK', 'girdi degismez');
});

test('dusunce imzasi modele ozel: baska Gemini modelinin imzasi silinir, atlama imzasi eklenir (Vertex "Invalid thought signature")', () => {
  const { geminiTurn } = require('../services/core/llm');
  const pro = { raw: { role: 'model', _model: 'gemini-2.5-pro', parts: [{ text: 'dusunce', thought: true }, { functionCall: { name: 'a', args: {} }, thoughtSignature: 'PRO_IMZA' }] } };
  assert.equal(geminiTurn(pro, 'gemini-2.5-pro').parts[1].thoughtSignature, 'PRO_IMZA', 'ayni model: aynen');
  const t = geminiTurn(pro, 'gemini-3.5-flash-lite');
  assert.equal(t.parts.length, 1, 'dusunce parcasi gonderilmez');
  assert.equal(t.parts[0].thoughtSignature, 'skip_thought_signature_validator');
  assert.equal(pro.raw.parts[1].thoughtSignature, 'PRO_IMZA', 'girdi degismez');
});

test('ayni turdaki arac yanitlari Gemini/Vertex istegine tek icerikte gider (cagri sayisi = yanit sayisi)', async () => {
  const LLM = require('../services/core/llm'); let body = null;
  const old = global.fetch; global.fetch = async (url, o) => { body = JSON.parse(o.body); return { ok: true, status: 200, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: 'tamam' }] } }] }) }; };
  const oldKey = process.env.GEMINI_API_KEY; process.env.GEMINI_API_KEY = 'test-value-not-a-real-key';
  try {
    const p = LLM.gemini('gemini-2.5-flash');
    await p.chat({ messages: [{ role: 'user', content: 'x' }, { role: 'assistant', content: '', toolCalls: [{ id: '1', name: 'a', args: {} }, { id: '2', name: 'b', args: {} }] },
      { role: 'tool', name: 'a', content: 'A' }, { role: 'tool', name: 'b', content: 'B' }] });
    const c = body.contents; assert.equal(c.length, 3, 'user, model, tek arac-yaniti icerigi');
    assert.deepEqual(c[2].parts.map(p => p.functionResponse.name), ['a', 'b']);
  } finally { global.fetch = old; if (oldKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = oldKey; }
});
