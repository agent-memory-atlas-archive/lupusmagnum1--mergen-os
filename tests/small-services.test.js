'use strict';
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');

// Testte hic anilmayan kucuk servisler icin davranis testleri (ag/surec yok; sahte fetch ve sahte zamanlayici).

test('event-bus: on/off/once/emit; dinleyici hatasi digerlerini durdurmaz; emit asenkron', async () => {
  const Bus = require('../services/event-bus'); const b = new Bus(); const got = [];
  const off = b.on('x', v => got.push('a' + v)); b.on('x', () => { throw new Error('dinleyici hatasi'); }); b.on('x', v => got.push('c' + v));
  const origErr = console.error; console.error = () => {};
  try {
    b.emit('x', 1); assert.deepEqual(got, [], 'emit senkron calistirmaz');
    await new Promise(r => setTimeout(r, 20)); assert.deepEqual(got, ['a1', 'c1']);
    off(); b.emit('x', 2); await new Promise(r => setTimeout(r, 20)); assert.deepEqual(got, ['a1', 'c1', 'c2']);
    let n = 0; b.once('y', () => n++); b.emit('y'); b.emit('y'); await new Promise(r => setTimeout(r, 20)); assert.equal(n, 1);
  } finally { console.error = origErr; }
  assert.doesNotThrow(() => b.emit('hic-dinleyen-yok'));
});

test('llmkeys: OpenRouter/Anthropic anahtari OpenAI uyumlu zincire eslenir; kullanicinin kendi OPENAI ayari ezilmez', () => {
  const keys = ['OPENAI_API_KEY', 'OPENAI_BASE_URL', 'OPENAI_MODEL', 'OPENROUTER_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'LLM_CHAIN'];
  const saved = Object.fromEntries(keys.map(k => [k, process.env[k]])); const clear = () => keys.forEach(k => delete process.env[k]);
  try {
    const L = require('../services/core/llmkeys');
    clear(); process.env.OPENROUTER_API_KEY = 'sahte-or'; L.apply();
    assert.equal(process.env.OPENAI_BASE_URL, 'https://openrouter.ai/api/v1'); assert.equal(process.env.OPENAI_MODEL, 'openrouter/auto');
    assert.equal(process.env.LLM_CHAIN, 'openai,local');
    clear(); process.env.OPENAI_API_KEY = 'sahte-oa'; process.env.OPENROUTER_API_KEY = 'sahte-or'; process.env.GEMINI_API_KEY = 'sahte-g'; L.apply();
    assert.equal(process.env.OPENAI_API_KEY, 'sahte-oa'); assert.equal(process.env.OPENAI_BASE_URL, 'https://api.openai.com/v1'); assert.equal(process.env.LLM_CHAIN, 'gemini,openai,local');
    clear(); L.apply(); assert.equal(process.env.LLM_CHAIN, 'local');
  } finally { clear(); for (const k of keys) if (saved[k] !== undefined) process.env[k] = saved[k]; }
});

test('sentiment-sensor: aciliyet, hayal kirikligi, memnuniyet, merak; bos girdi notr', () => {
  const S = require('../services/voice/sentiment-sensor');
  assert.deepEqual(S.analyze(''), { urgency: 'normal', sentiment: 'neutral', voiceHint: '', speedModifier: 1.0 });
  assert.deepEqual(S.analyze(null).sentiment, 'neutral');
  const u = S.analyze('acil bir şey lazım'); assert.equal(u.urgency, 'high'); assert.equal(u.sentiment, 'urgent'); assert.ok(u.speedModifier > 1);
  assert.equal(S.analyze('bu yine olmuyor').sentiment, 'frustrated');
  assert.equal(S.analyze('acil ama çalışmıyor').sentiment, 'frustrated', 'hayal kirikligi aciliyetten once gelir');
  assert.equal(S.analyze('harika teşekkürler').sentiment, 'pleased');
  const c = S.analyze('bu neden böyle'); assert.equal(c.sentiment, 'curious'); assert.ok(c.speedModifier < 1);
  assert.equal(S.analyze('merhaba').sentiment, 'neutral');
});

test('market-monitor: sahte fetch ile veri okunur; veri yoksa uydurma deger uretilmez', async () => {
  const M = require('../services/market-monitor'); const events = []; const m = new M({ emit: (e, d) => events.push([e, d]) });
  assert.equal(m.getLatestDataString(), 'Piyasa verisi yok');
  const orig = global.fetch;
  try {
    global.fetch = async () => ({ json: async () => ({ lastPrice: '65000.456', priceChangePercent: '3.1' }) });
    await m.fetchOnce(); assert.equal(m.latest.btc, 65000.46); assert.equal(m.latest.trend, 'YUKSELIS'); assert.equal(events[0][0], 'market:data');
    assert.match(m.getLatestDataString(), /^BTC: \$65000\.46 \(3\.1% 24s\)$/);
    global.fetch = async () => ({ json: async () => ({}) }); await m.fetchOnce(); assert.equal(m.latest.btc, 65000.46, 'bos yanit eski veriyi bozmaz');
    global.fetch = async () => { throw new Error('ag yok'); }; await assert.doesNotReject(m.fetchOnce());
    global.fetch = async () => ({ json: async () => ({ lastPrice: '100', priceChangePercent: '-5' }) }); await m.fetchOnce(); assert.equal(m.latest.trend, 'DUSUS');
  } finally { global.fetch = orig; }
});

test('hardware-monitor: cpu/ram yuzdesi olay olarak yayilir, durdurulunca kesilir', (t) => {
  const HM = require('../services/hardware-monitor'); const ev = []; const h = new HM({ emit: (e, d) => ev.push([e, d]) });
  const ct = h.getCpuTimes(); assert.ok(ct.total >= ct.idle && ct.total > 0);
  t.mock.timers.enable({ apis: ['setInterval'] });
  h.startMonitoring(); t.mock.timers.tick(2000);
  assert.equal(ev.length, 1); assert.equal(ev[0][0], 'system:hardware');
  const { cpu, ram } = ev[0][1]; assert.ok(cpu >= 0 && cpu <= 100 && ram > 0 && ram <= 100);
  h.stopMonitoring(); t.mock.timers.tick(6000); assert.equal(ev.length, 1);
});

test('narration-contract: bos, ham metin, gizli deger, ses klonlama alanlari ve eksik canli durum reddedilir (fail-closed)', () => {
  const C = require('../services/video/narration-contract');
  for (const bad of [null, undefined, [], 'x', {}]) assert.equal(C.validate(bad, { manifestVerified: true, runtimeHealthy: true }).ok, false);
  assert.equal(C.validate({ text: 'tam senaryo' }).code, 'VIDEO_RAW_CONTENT_REJECTED');
  assert.equal(C.validate({ apiKey: 'x' }).code, 'VIDEO_RAW_CONTENT_REJECTED');
  assert.equal(C.validate({ voiceCloning: true }).code, 'VOICE_CLONING_BLOCKED');
  assert.equal(C.validate({ bilinmeyenAlan: 1 }).code, 'VIDEO_NARRATION_REQUEST_INVALID');
  const r = C.validate({}, {}); assert.equal(r.ok, false); assert.ok(r.reasons.includes('VOICE_MODEL_UNVERIFIED') && r.reasons.includes('VOICE_TRANSPORT_NOT_CONNECTED'));
  assert.equal(C.approvalValid(null, {}), false);
  assert.match(C.message('KILL_SWITCH_ACTIVE'), /kill switch/);
  assert.equal(C.bindingHash({ videoJobId: 1, scriptHash: 'a', titleHash: 'b', orderedChunkHashes: [] }), C.bindingHash({ videoJobId: 1, scriptHash: 'a', titleHash: 'b', orderedChunkHashes: [] }));
});
