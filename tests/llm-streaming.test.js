// Akisli yanit tum saglayicilarda (2026-10-16): OpenAI uyumlu (OpenRouter, OpenAI, Ollama, yerel) ve Anthropic suruculeri onText verilince akitir.
// Gercek ag YOK (sahte fetch ve sahte SSE govdesi), gercek anahtar YOK, canli DB yazimi YOK (sahte depo).
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const policy = require('../services/core/model-policy');
const LLM = require('../services/core/llm');

const mem = () => { let v = null; return { get: () => (v ? JSON.parse(JSON.stringify(v)) : null), put: x => { v = JSON.parse(JSON.stringify(x)); }, audit: () => {} }; };
const bus = () => ({ emit: () => {} });
const ENV = ['GOOGLE_API_KEY', 'GEMINI_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'ANTHROPIC_MODEL', 'OPENAI_COMPAT_BASE_URL', 'OPENAI_COMPAT_MODEL', 'OPENAI_COMPAT_API_KEY', 'OLLAMA_BASE_URL', 'OLLAMA_MODEL', 'LOCAL_LLM_URL', 'LOCAL_LLM_MODEL'];
async function withEnv(vars, fetchImpl, fn) {
  const keep = {}; for (const k of ENV) { keep[k] = process.env[k]; delete process.env[k]; } Object.assign(process.env, vars); const f0 = global.fetch; global.fetch = fetchImpl;
  try { return await fn(); } finally { for (const k of ENV) { if (keep[k] === undefined) delete process.env[k]; else process.env[k] = keep[k]; } global.fetch = f0; }
}
// SSE govdesi: verilen satirlari rastgele yerlerden bolunmus parcalar halinde akitir (satir ortasinda bolunme de denenir)
const sse = (events, cut = 7) => { const raw = events.map(e => (typeof e === 'string' ? e : 'data: ' + JSON.stringify(e)) + '\n\n').join(''); const enc = new TextEncoder();
  return { ok: true, status: 200, body: { async *[Symbol.asyncIterator]() { for (let i = 0; i < raw.length; i += cut) yield enc.encode(raw.slice(i, i + cut)); } } }; };
const json = (status, body) => ({ ok: status < 300, status, text: async () => JSON.stringify(body) });
const OR = { OPENAI_COMPAT_API_KEY: 'test-value-not-a-real-key', OPENAI_COMPAT_BASE_URL: 'https://openrouter.ai/api/v1', OPENAI_COMPAT_MODEL: 'openrouter/free' };
const pick = () => policy.setSelection({ default: { provider: 'openai_compat', model: 'openrouter/free' } });

test('OpenAI uyumlu akis: metin parca parca gelir, <think> gizlenir, arac cagrisi birlesir, kullanim sayilir', async () => {
  policy.useStore(mem()); const sent = [];
  const chunks = [': OPENROUTER PROCESSING', { choices: [{ delta: { content: '<thi' } }] }, { choices: [{ delta: { content: 'nk>gizli</think>Mer' } }] }, { choices: [{ delta: { content: 'haba, ' } }] },
    { choices: [{ delta: { content: 'saat on iki.' } }] }, { choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'get_time', arguments: '{"zo' } }] } }] },
    { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'ne":"UTC"}' } }] } }] }, { choices: [], usage: { prompt_tokens: 11, completion_tokens: 6 } }, 'data: [DONE]'];
  await withEnv(OR, async (url, init) => { sent.push({ url, body: JSON.parse(init.body) }); return sse(chunks); }, async () => {
    pick(); const parts = []; const r = await new LLM(bus()).chat({ messages: [{ role: 'user', content: 'saat kac' }], onText: t => parts.push(t) });
    assert.equal(parts.join(''), 'Merhaba, saat on iki.', 'dusunme blogu akista da gorunmez'); assert.ok(parts.length >= 3, 'parca parca');
    assert.equal(r.text, 'Merhaba, saat on iki.'); assert.deepEqual(r.toolCalls, [{ id: 'c1', name: 'get_time', args: { zone: 'UTC' } }]); assert.deepEqual(r.usage, { in: 11, out: 6 });
    assert.equal(r.model, 'openrouter/free'); assert.equal(sent.length, 1); assert.equal(sent[0].body.stream, true); assert.deepEqual(sent[0].body.stream_options, { include_usage: true });
  });
});

test('OpenAI uyumlu: onText yoksa akissiz (eski davranis); akisi desteklemeyen uc ayni modelle akissiz denenir', async () => {
  policy.useStore(mem()); const sent = [];
  await withEnv(OR, async (url, init) => { const b = JSON.parse(init.body); sent.push(b); return json(200, { choices: [{ message: { content: 'tamam' } }] }); }, async () => {
    pick(); const r = await new LLM(bus()).chat({ messages: [{ role: 'user', content: 'x' }] }); assert.equal(r.text, 'tamam'); assert.equal(sent[0].stream, false);
  });
  sent.length = 0;
  await withEnv(OR, async (url, init) => { const b = JSON.parse(init.body); sent.push(b); return b.stream ? json(400, { error: { message: 'stream not supported' } }) : json(200, { choices: [{ message: { content: 'akissiz yanit' } }] }); }, async () => {
    pick(); const parts = []; const r = await new LLM(bus()).chat({ messages: [{ role: 'user', content: 'x' }], onText: t => parts.push(t) });
    assert.equal(r.text, 'akissiz yanit'); assert.deepEqual(sent.map(b => [b.model, b.stream]), [['openrouter/free', true], ['openrouter/free', false]], 'ayni model, baska modele gecis yok');
  });
});

test('OpenAI uyumlu akis: 429 hata kodu korunur (ucretsiz model yedegi akista da calisir); yerel/Ollama ucuna stream_options gonderilmez', async () => {
  policy.useStore(mem()); const sent = [];
  await withEnv(OR, async (url, init) => { sent.push(JSON.parse(init.body)); return json(429, { error: { message: 'rate limited' } }); }, async () => {
    pick(); await assert.rejects(new LLM(bus()).chat({ messages: [{ role: 'user', content: 'x' }], onText: () => {} }), /HTTP 429/); assert.equal(sent.length, 1, '429 akissiz tekrar denenmez');
  });
  sent.length = 0;
  await withEnv({ OLLAMA_BASE_URL: 'http://127.0.0.1:11434', OLLAMA_MODEL: 'qwen3:4b' }, async (url, init) => { sent.push(JSON.parse(init.body)); return sse([{ choices: [{ delta: { content: 'yerel' } }] }]); }, async () => {
    policy.setSelection({ default: { provider: 'ollama', model: 'qwen3:4b' } }); const parts = []; const r = await new LLM(bus()).chat({ messages: [{ role: 'user', content: 'x' }], onText: t => parts.push(t) });
    assert.equal(r.text, 'yerel'); assert.equal(sent[0].stream, true); assert.ok(!('stream_options' in sent[0]));
  });
});

test('Anthropic akis: metin parcalari, dusunme blogu imzasiyla aynen, parca parca arac girdisi, durma nedeni ve kullanim', async () => {
  policy.useStore(mem()); const sent = [];
  const ev = [{ type: 'message_start', message: { usage: { input_tokens: 20, cache_read_input_tokens: 2 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'dusun' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'sig-1' } }, { type: 'content_block_stop', index: 0 },
    { type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'Bakı' } },
    { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'yorum.' } }, { type: 'content_block_stop', index: 1 },
    { type: 'content_block_start', index: 2, content_block: { type: 'tool_use', id: 'toolu_1', name: 'get_time', input: {} } }, { type: 'content_block_delta', index: 2, delta: { type: 'input_json_delta', partial_json: '{"zone"' } },
    { type: 'content_block_delta', index: 2, delta: { type: 'input_json_delta', partial_json: ':"UTC"}' } }, { type: 'content_block_stop', index: 2 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 9 } }, { type: 'message_stop' }];
  await withEnv({ ANTHROPIC_API_KEY: 'test-value-not-a-real-key' }, async (url, init) => { sent.push(JSON.parse(init.body)); return sse(ev, 11); }, async () => {
    policy.setSelection({ default: 'anthropic' }); const parts = []; const r = await new LLM(bus()).chat({ messages: [{ role: 'user', content: 'saat' }], tools: [{ name: 'get_time', description: 't', parameters: { type: 'object', properties: {} } }], onText: t => parts.push(t) });
    assert.deepEqual(parts, ['Bakı', 'yorum.']); assert.equal(r.text, 'Bakıyorum.'); assert.deepEqual(r.toolCalls, [{ id: 'toolu_1', name: 'get_time', args: { zone: 'UTC' } }]);
    assert.equal(r.stopReason, 'tool_use'); assert.deepEqual(r.usage, { in: 22, out: 9 }); assert.equal(sent[0].stream, true);
    assert.deepEqual(r.raw.content[0], { type: 'thinking', thinking: 'dusun', signature: 'sig-1' }, 'sonraki istekte aynen geri gonderilir'); assert.deepEqual(r.raw.content[2].input, { zone: 'UTC' }); assert.ok(!('_json' in r.raw.content[2]));
  });
});
