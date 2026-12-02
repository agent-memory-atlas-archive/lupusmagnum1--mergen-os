// Mergen OS - Voice Foundation (Faz 1A / dilim 1): benchmark harness (YALNIZ gelistirme/test raporu).
// Gercek saglayici cagrisi, ag ve dosya yazimi YOK; kuyruk olcumleri sahte adaptorle yapilir ve gercek saglayici
// gecikmesini TEMSIL ETMEZ. Sonuclar makineye gore degisir; siki duvar-saati esigi olarak kullanilmamalidir.
'use strict';
const Policy = require('./policy');
const Chunker = require('./chunker');
const CacheKey = require('./cache-key');
const { PreviewQueue } = require('./queue');
const { createFakeAdapter } = require('./fake-adapter');

const LABEL = 'DEVELOPMENT/TEST ONLY — fake adapter, no network; does not represent real provider latency';
const METRICS = Object.freeze(['input_normalization_ms', 'chunk_planning_ms', 'policy_evaluation_ms', 'cache_key_generation_ms', 'queue_time_to_ready_ms', 'cancellation_latency_ms', 'failure_to_idle_recovery_ms']);
const stats = xs => { const s = xs.slice().sort((a, b) => a - b); const at = p => s[Math.min(s.length - 1, Math.floor(p * s.length))]; return { n: s.length, median: at(0.5), p95: at(0.95), max: s[s.length - 1] }; };
const time = fn => { const t = performance.now(); fn(); return performance.now() - t; };

async function run({ fixture, iterations = 20 } = {}) {
  if (!fixture || !Array.isArray(fixture.samples) || !fixture.samples.length) throw new Error('VOICE_BENCH_FIXTURE_REQUIRED');
  const n = Math.max(1, Math.min(200, iterations | 0)); const m = Object.fromEntries(METRICS.map(k => [k, []]));
  const base = s => ({ provider: 'fake_test', source: 'internal_test', useContext: 'internal_test', explicitUserIntent: true, sessionId: 'bench', text: s.text, locale: s.locale, voice: 'fake-voice' });
  for (let i = 0; i < n; i++) for (const s of fixture.samples) {
    m.input_normalization_ms.push(time(() => Chunker.normalizeForSpeech(s.text)));
    m.chunk_planning_ms.push(time(() => Chunker.planChunks(s.text, { locale: s.locale })));
    m.policy_evaluation_ms.push(time(() => Policy.evaluate({ ...base(s), interactive: true })));
    m.cache_key_generation_ms.push(time(() => CacheKey.computeKey({ provider: 'fake_test', voice: 'fake-voice', locale: s.locale, text: s.text, rate: 1, pitch: 0, format: 'none', policyVersion: Policy.POLICY_VERSION, chunkerVersion: Chunker.CHUNKER_VERSION })));
  }
  for (let i = 0; i < Math.min(n, 10); i++) {
    const s = fixture.samples[i % fixture.samples.length];
    // Kuyruk: hazir olana kadar gecen sure (sahte adaptor)
    { const q = new PreviewQueue({ adapters: { fake_test: createFakeAdapter() } }); const t = performance.now(); const j = q.request(base(s)); while (!['ready', 'playing', 'completed', 'failed', 'cancelled', 'blocked'].includes(j.state)) await new Promise(r => setImmediate(r)); m.queue_time_to_ready_ms.push(performance.now() - t); await j.done; }
    // Iptal gecikmesi: hazirlik surerken iptal -> is sonlanana kadar
    { const q = new PreviewQueue({ adapters: { fake_test: createFakeAdapter({ prepareMs: 50 }) } }); const j = q.request(base(s)); while (j.state === 'queued') await new Promise(r => setImmediate(r)); const t = performance.now(); q.cancel('bench'); await j.done; m.cancellation_latency_ms.push(performance.now() - t); }
    // Hatadan idle'a donus
    { const q = new PreviewQueue({ adapters: { fake_test: createFakeAdapter({ failPrepareAt: 0 }) } }); const t = performance.now(); const j = q.request(base(s)); await j.done; if (q.state('bench') !== 'idle') throw new Error('VOICE_BENCH_RECOVERY_FAILED'); m.failure_to_idle_recovery_ms.push(performance.now() - t); }
  }
  return { label: LABEL, developmentOnly: true, realProvider: false, network: false, fixture: fixture.id || null, iterations: n, environment: { node: process.version, platform: process.platform, arch: process.arch },
    metrics: Object.fromEntries(METRICS.map(k => [k, stats(m[k])])) };
}

module.exports = { LABEL, METRICS, run };
