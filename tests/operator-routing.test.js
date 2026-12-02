'use strict';
// Bilgisayar operatoru yonlendirmesi (kullanici karari 2026-11-09): "Bilgisayar Vertex oncelikli yonlendirilsin, Vertex de yavas
// kaliyorsa parali API Gemini'ye gitsin." Canli denemede ucretsiz model arac cagirmada zayif kaldi (Not Defteri'ne yazmak yerine not,
// arac cagrisini metin olarak dokme). Sahte anahtar; ag yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const KEYS = ['GOOGLE_API_KEY', 'GEMINI_API_KEY', 'OPENAI_COMPAT_API_KEY', 'OPENAI_COMPAT_BASE_URL', 'OPENAI_COMPAT_MODEL', 'VERTEX_API_KEY', 'GOOGLE_PAID_API_KEY', 'LLM_PROVIDER', 'LLM_MODEL'];
function withEnv(env, fn) {
  const P = require('../services/core/model-policy'); const old = Object.fromEntries(KEYS.map(k => [k, process.env[k]]));
  for (const k of KEYS) delete process.env[k]; Object.assign(process.env, env); P.useStore({ get: () => null, put() {}, audit() {} });
  try { return fn(P); } finally { for (const k of KEYS) { if (old[k] === undefined) delete process.env[k]; else process.env[k] = old[k]; } P.useStore(null); }
}

test('operator: Vertex hazirsa once Vertex, yedek kullandikca ode Gemini 2.5 Flash', () => withEnv({ GEMINI_API_KEY: 'x', VERTEX_API_KEY: 'x', GOOGLE_PAID_API_KEY: 'x' }, P => {
  const a = P.arbitrate({ text: 'Not Defterine merhaba yaz', taskKind: 'pc_operator' });
  assert.equal(a.candidate.provider, 'vertex'); assert.equal(a.candidate.selectedBy, 'auto_operator_vertex'); assert.equal(a.layer, 'vertex_credit');
  assert.deepEqual([a.fallbacks[0].provider, a.fallbacks[0].model, a.fallbacks[0].selectedBy], ['gemini', 'gemini-2.5-flash', 'paid_tier']);
  const plain = P.arbitrate({ text: 'Not Defterine merhaba yaz' });
  assert.notEqual(plain.candidate && plain.candidate.selectedBy, 'auto_operator_vertex', 'etiketsiz is eski kademede');
}));

test('operator: Vertex yoksa dogrudan kullandikca ode Flash; ikisi de yoksa eski kademe', () => {
  withEnv({ GEMINI_API_KEY: 'x', GOOGLE_PAID_API_KEY: 'x' }, P => {
    const a = P.arbitrate({ text: 'Hesap Makinesini ac', taskKind: 'pc_operator' });
    assert.deepEqual([a.candidate.provider, a.candidate.model, a.candidate.selectedBy, a.layer], ['gemini', 'gemini-2.5-flash', 'paid_tier', 'google_paid']);
  });
  withEnv({ GEMINI_API_KEY: 'x' }, P => {
    const a = P.arbitrate({ text: 'Hesap Makinesini ac', taskKind: 'pc_operator' });
    assert.notEqual(a.layer, 'google_paid'); assert.notEqual(a.layer, 'vertex_credit');
  });
});

test('operator: zor is ve acik high_reasoning Tier 3te kalir', () => withEnv({ GEMINI_API_KEY: 'x', VERTEX_API_KEY: 'x', GOOGLE_PAID_API_KEY: 'x' }, P => {
  assert.equal(P.arbitrate({ text: 'ekrandaki pencereyi duzenle', taskKind: 'pc_operator', tier: 'high_reasoning' }).layer, 'google_paid');
}));

test('operator: kod baglantilari (uzman etiketi, Vertex bekleme suresi, gunluk metni)', () => {
  const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const crew = src('services/crew.js'); assert.equal((crew.match(/role === 'operator' \? \{ taskKind: 'pc_operator' \}/g) || []).length, 1);
  assert.equal((crew.match(/tools: (specs|\[\]), \.\.\.route \}\)/g) || []).length, 2);   // 2026-11-11: tek route nesnesi, iki uzman cagrisi (crew-user-route.test.js)
  const llm = src('services/core/llm.js');
  assert.match(llm, /first\.selectedBy === 'auto_operator_vertex'\) \? this\._paidOperator\(\)/);
  assert.match(llm, /pol\.provider === 'vertex' \? 'Vertex' : 'ucretsiz model'/);
});

test('operator: Vertex bekleme suresini asarsa kullandikca ode Flasha bir kez gecer (gunlukte gorunur)', async () => {
  const L = require('../services/core/llm'); const LLM = L.LLM || L;
  const logs = []; const bus = { emit: (e, d) => { if (e === 'system:log') logs.push(d.message); } };
  const inst = Object.create(LLM.prototype); inst.eventBus = bus; inst.freeTimeoutMs = { first: 30, full: 30 };
  const slow = { chat: () => new Promise(r => setTimeout(() => r({ text: 'gec', toolCalls: [] }), 400)) };
  const fast = { pol: { provider: 'gemini', model: 'gemini-2.5-flash', tier: 'fallback', selectedBy: 'paid_tier' }, p: { chat: async () => ({ text: 'hizli', toolCalls: [] }) } };
  inst._call = async (p, pol, req) => p.chat(req);
  const r = await inst._freeWithDeadline(slow, { provider: 'vertex', model: 'gemini-2.5-flash' }, { messages: [] }, fast);
  assert.equal(r.text, 'hizli'); assert.ok(logs.some(m => /YEDEK MODELE GECILIYOR \(otomatik: Vertex \d+ sn icinde yanit vermedi\)/.test(m)), logs.join('\n'));
});
