// Cok saglayicili LLM katmani (model-policy/2): esit saglayicilar, kalici secim, roller, ACIK yedek sirasi, Anthropic bagdastiricisi.
// Gercek ag cagrisi YOK (sahte fetch), gercek anahtar YOK (test degerleri), canli DB yazimi YOK (sahte depo).
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const policy = require('../services/core/model-policy');
const LLM = require('../services/core/llm');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const mem = () => { let v = null; const log = []; return { get: () => (v ? JSON.parse(JSON.stringify(v)) : null), put: x => { v = JSON.parse(JSON.stringify(x)); }, audit: (a, d) => log.push(a + ' ' + d), log }; };
const bus = () => { const ev = []; return { ev, emit: (e, d) => ev.push([e, d && d.message]) }; };
const code = fn => { try { fn(); return 'OK'; } catch (e) { return e.code || e.message; } };
const ENV = ['GOOGLE_API_KEY', 'GEMINI_API_KEY', 'OPENAI_API_KEY', 'OPENAI_MODEL', 'OPENAI_BASE_URL', 'ANTHROPIC_API_KEY', 'ANTHROPIC_MODEL', 'OPENAI_COMPAT_BASE_URL', 'OPENAI_COMPAT_MODEL', 'OPENAI_COMPAT_API_KEY', 'OLLAMA_BASE_URL', 'OLLAMA_MODEL', 'LOCAL_LLM_URL', 'LOCAL_LLM_MODEL', 'MERGEN_LLM_DEV', 'MERGEN_LLM_PROVIDER', 'VERTEX_API_KEY', 'VERTEX_MODEL', 'VERTEX_BASE_URL', 'VERTEX_MONTHLY_CREDIT_USD', 'GOOGLE_PAID_API_KEY'];
// Ortami ve fetch'i gecici degistirir; sonunda geri yukler
async function withEnv(vars, fetchImpl, fn) {
  const keep = {}; for (const k of ENV) { keep[k] = process.env[k]; delete process.env[k]; } Object.assign(process.env, vars); const f0 = global.fetch; if (fetchImpl) global.fetch = fetchImpl;
  try { return await fn(); } finally { for (const k of ENV) { if (keep[k] === undefined) delete process.env[k]; else process.env[k] = keep[k]; } global.fetch = f0; }
}
const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) });

test('saglayici kaydi: alti saglayici esit; anahtar degeri raporlanmaz; yerel = adresi bu bilgisayar olan', async () => {
  policy.useStore(mem());
  assert.deepEqual(Object.keys(policy.PROVIDERS), ['gemini', 'openai', 'anthropic', 'openai_compat', 'ollama', 'local']); assert.equal(policy.PROVIDERS.anthropic.defaultModel, 'claude-opus-5-5');
  await withEnv({ ANTHROPIC_API_KEY: 'test-value-not-a-real-key', OPENAI_COMPAT_BASE_URL: 'http://127.0.0.1:1234/v1', OPENAI_COMPAT_MODEL: 'local-model', OLLAMA_BASE_URL: 'http://192.168.1.50:11434' }, null, () => {
    const ps = Object.fromEntries(policy.providers().map(p => [p.id, p]));
    assert.deepEqual([ps.anthropic.configured, ps.anthropic.model, ps.gemini.configured, ps.openai.configured, ps.openai_compat.configured, ps.local.configured], [true, 'claude-opus-5-5', false, false, true, true]);
    assert.deepEqual([ps.local.local, ps.openai_compat.local, ps.ollama.local, ps.anthropic.local, ps.gemini.local], [true, true, false, false, false], 'uzak adresli Ollama yerel sayilmaz; loopback OpenAI-uyumlu uc yerel sayilir');
    assert.ok(!JSON.stringify(policy.summary()).includes('test-value-not-a-real-key'), 'anahtar degeri ozet ciktisinda yok'); assert.deepEqual(ps.anthropic.keyNames, ['ANTHROPIC_API_KEY']);
  });
  assert.equal(policy.MUSE.enabled, false, 'Muse kapali kalir'); assert.ok(!('claude_code' in policy.PROVIDERS) && !('muse' in policy.PROVIDERS));
});

test('kalici secim ve roller: dogrulama; oncelik sirasi; hassas kural yalniz yerele; yerelden buluta yedek yok', () => {
  const s = mem(); policy.useStore(s);
  for (const [sel, c] of [[{}, 'LLM_SELECTION_INVALID'], [{ default: 'muse' }, 'LLM_PROVIDER_UNKNOWN'], [{ default: { provider: 'openai', model: 'bad model; rm' } }, 'LLM_MODEL_INVALID'], [{ default: 'gemini', sensitive: 'anthropic' }, 'LLM_SENSITIVE_MUST_BE_LOCAL'],
    [{ default: 'gemini', fallback: ['openai', 'anthropic', 'local', 'ollama'] }, 'LLM_FALLBACK_TOO_LONG'], [{ default: 'gemini', fallback: ['gemini'] }, 'LLM_FALLBACK_DUPLICATE'], [{ default: 'local', fallback: ['gemini'] }, 'LLM_FALLBACK_LOCAL_TO_CLOUD']]) assert.equal(code(() => policy.setSelection(sel)), c, JSON.stringify(sel));
  assert.equal(policy.selection(), null); assert.deepEqual(policy.fallbackChain(), []);
  policy.setSelection({ default: { provider: 'anthropic', model: 'claude-sonnet-5-5' }, highReasoning: { provider: 'anthropic', model: 'claude-opus-5-5' }, sensitive: 'local', fallback: [{ provider: 'gemini' }] });
  assert.equal(policy.label(policy.resolve()), 'anthropic:claude-sonnet-5-5'); assert.equal(policy.label(policy.resolve({ tier: 'high_reasoning' })), 'anthropic:claude-opus-5-5 (high_reasoning)');
  assert.equal(policy.resolve({ sensitive: true }).provider, 'local'); assert.equal(policy.resolve({ sensitive: true, tier: 'high_reasoning' }).provider, 'local', 'hassas kural her seyden once');
  assert.equal(policy.label(policy.resolve({ override: { provider: 'openai', model: 'gpt-x' } })), 'openai:gpt-x', 'oturum secimi kalici secimden once');
  assert.deepEqual(policy.fallbackChain().map(policy.label), ['gemini:gemini-2.5-flash (fallback)']); assert.equal(policy.summary().autoFallback, false);
  assert.ok(s.log.some(l => /^llm_policy:select default=anthropic:claude-sonnet-5-5/.test(l)), 'secim denetim kaydina yazilir');
  policy.clearSelection(); assert.equal(policy.label(policy.resolve()), 'gemini:gemini-2.5-flash'); assert.equal(policy.label(policy.resolve({ tier: 'high_reasoning' })), 'gemini:gemini-2.5-pro (high_reasoning)');
});

test('karmaşıklık sınıflandırması basit görevleri ücretsiz modelde bırakır, geniş kapsamlı görevleri yükseltir', () => {
  assert.equal(policy.isComplexTask('Saat kaç?'), false);
  assert.equal(policy.isComplexTask('Add a small button to the settings page.'), false);
  assert.equal(policy.isComplexTask('This is a complex task.'), true);
  assert.equal(policy.isComplexTask('Bu karmaşık görev için yardım et.'), true);
  assert.equal(policy.isComplexTask('Mimariyi tasarla ve mevcut sistemi yeniden yapılandır.'), true);
  assert.equal(policy.isComplexTask('Refactor authentication across the app, add tests and preserve backward compatibility.'), true);
  assert.equal(policy.isComplexTask('İlk önce verileri incele. Ardından kök nedeni bul. Sonra düzeltme öner.'), true);
  assert.equal(policy.isComplexTask('Mergen yapılandırmasını 429 dışında karmaşık görevlerde de ücretliye yönlendir, Continueyi hazırla ve anahtarı ekle.'), true);
});

test('Anthropic bagdastiricisi: Messages API bicimi, arac kullanimi ve arac sonucu; ornekleme/dusunme/zorunlu arac/sunucu yedegi gonderilmez', async () => {
  policy.useStore(mem()); const calls = [];
  const fetchImpl = async (url, init) => { const body = JSON.parse(init.body); calls.push({ url, headers: init.headers, body });
    return reply(200, calls.length === 1 ? { content: [{ type: 'thinking', thinking: '', signature: 'sig' }, { type: 'text', text: 'Checking.' }, { type: 'tool_use', id: 'toolu_1', name: 'get_time', input: { zone: 'UTC' } }], stop_reason: 'tool_use', usage: { input_tokens: 10, output_tokens: 5 } }
      : { content: [{ type: 'text', text: 'It is noon.' }], stop_reason: 'end_turn', usage: { input_tokens: 20, output_tokens: 4, cache_read_input_tokens: 3 } }); };
  await withEnv({ ANTHROPIC_API_KEY: 'test-value-not-a-real-key' }, fetchImpl, async () => {
    policy.setSelection({ default: 'anthropic' }); const llm = new LLM(bus()); assert.equal(llm.isCloud(), true); const tools = [{ name: 'get_time', description: 'time', parameters: { type: 'object', properties: { zone: { type: 'string' } } } }];
    const r1 = await llm.chat({ system: 'sys', messages: [{ role: 'user', content: 'What time is it?' }], tools });
    assert.deepEqual([r1.provider, r1.model, r1.text, r1.toolCalls], ['anthropic', 'claude-opus-5-5', 'Checking.', [{ id: 'toolu_1', name: 'get_time', args: { zone: 'UTC' } }]]); assert.deepEqual(r1.usage, { in: 10, out: 5 });
    const c = calls[0]; assert.equal(c.url, 'https://api.anthropic.com/v1/messages'); assert.equal(c.headers['x-api-key'], 'test-value-not-a-real-key'); assert.equal(c.headers['anthropic-version'], '2023-06-01'); assert.ok(!('Authorization' in c.headers));
    assert.deepEqual(Object.keys(c.body).sort(), ['max_tokens', 'messages', 'model', 'system', 'tools']); for (const bad of ['temperature', 'top_p', 'thinking', 'tool_choice', 'fallbacks', 'stream']) assert.ok(!(bad in c.body), bad);
    assert.deepEqual(c.body.tools[0], { name: 'get_time', description: 'time', input_schema: tools[0].parameters }); assert.deepEqual(c.body.messages, [{ role: 'user', content: [{ type: 'text', text: 'What time is it?' }] }]);
    // ikinci tur: asistan icerigi AYNEN (dusunme blogu dahil), iki arac sonucu TEK kullanici mesajinda
    const r2 = await llm.chat({ system: 'sys', tools, messages: [{ role: 'user', content: 'What time is it?' }, { role: 'assistant', content: r1.text, toolCalls: r1.toolCalls, raw: r1.raw }, { role: 'tool', toolCallId: 'toolu_1', name: 'get_time', content: '12:00' }, { role: 'tool', toolCallId: 'toolu_2', name: 'get_time', content: '13:00' }] });
    const m = calls[1].body.messages; assert.equal(m.length, 3); assert.deepEqual(m[1].content[0], { type: 'thinking', thinking: '', signature: 'sig' }); assert.equal(m[1].content.length, 3);
    assert.deepEqual(m[2], { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_1', content: '12:00' }, { type: 'tool_result', tool_use_id: 'toolu_2', content: '13:00' }] });
    assert.deepEqual([r2.text, r2.usage], ['It is noon.', { in: 23, out: 4 }]);
    // baska saglayicidan kalan ham icerik (Gemini bicimi) yeniden kurulur
    await llm.chat({ messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b', raw: { role: 'model', parts: [{ text: 'b' }] } }, { role: 'user', content: 'c' }] });
    assert.deepEqual(calls[2].body.messages[1], { role: 'assistant', content: [{ type: 'text', text: 'b' }] });
  });
  // reddetme: yanit icerigi okunmaz, hata olarak doner (yedek yoksa gecis yok)
  await withEnv({ ANTHROPIC_API_KEY: 'test-value-not-a-real-key' }, async () => reply(200, { content: [], stop_reason: 'refusal', stop_details: { type: 'refusal', category: 'cyber' } }), async () => {
    const llm = new LLM(bus()); await assert.rejects(llm.chat({ messages: [{ role: 'user', content: 'x' }] }), /refusal: cyber/); });
  policy.clearSelection();
});

test('sessiz gecis yok: yedek tanimli degilse tek cagri ve hata; tanimliysa sirayla ve gorunur; yerel secimde buluta gidilmez', async () => {
  policy.useStore(mem()); let hits = [];
  const fetchImpl = async url => { hits.push(String(url)); if (/anthropic/.test(url)) return reply(529, { error: 'overloaded' }); if (/generativelanguage/.test(url)) return reply(200, { candidates: [{ content: { parts: [{ text: 'from gemini' }] } }], usageMetadata: {} });
    return reply(200, { choices: [{ message: { content: 'from local' } }], usage: {} }); };
  await withEnv({ ANTHROPIC_API_KEY: 'test-value-not-a-real-key', GEMINI_API_KEY: 'test-value-not-a-real-key-2' }, fetchImpl, async () => {
    policy.setSelection({ default: 'anthropic' }); let b = bus(); let llm = new LLM(b);
    await assert.rejects(llm.chat({ messages: [{ role: 'user', content: 'x' }] }), /LLM yanit vermedi \(anthropic:claude-opus-5-5\)/); assert.equal(hits.length, 1, 'baska saglayiciya gidilmedi'); assert.ok(b.ev.some(e => /otomatik fallback yok/.test(e[1] || '')));
    hits = []; policy.setSelection({ default: 'anthropic', fallback: ['gemini'] }); b = bus(); llm = new LLM(b);
    const r = await llm.chat({ messages: [{ role: 'user', content: 'x' }] }); assert.deepEqual([r.text, r.provider, r.fallbackFrom], ['from gemini', 'gemini', 'anthropic:claude-opus-5-5']); assert.equal(hits.length, 2);
    assert.ok(b.ev.some(e => e[0] === 'system:log' && /YEDEK MODELE GECILIYOR \(sizin tanimladiginiz sira\): anthropic:claude-opus-5-5 -> gemini:gemini-2\.5-flash/.test(e[1] || '')), 'gecis gunlukte gorunur');
    assert.equal(llm.policySummary().lastFallback.to, 'gemini:gemini-2.5-flash (fallback)');
    // hassas icerik kurali: yerel secilir; yerel basarisiz olursa bulut yedegine GECILMEZ
    hits = []; policy.setSelection({ default: 'anthropic', sensitive: 'local', fallback: ['gemini'] }); llm = new LLM(bus());
    const failLocal = async url => { hits.push(String(url)); if (/127\.0\.0\.1/.test(url)) return reply(500, { error: 'down' }); return reply(200, { candidates: [{ content: { parts: [{ text: 'LEAK' }] } }] }); }; global.fetch = failLocal;
    await assert.rejects(llm.chat({ sensitive: true, messages: [{ role: 'user', content: 'x' }] }), /LLM yanit vermedi \(local:/); assert.deepEqual(hits.map(u => /127\.0\.0\.1/.test(u)), [true], 'hassas icerik buluta gitmedi');
  });
  policy.clearSelection();
});

test('OpenRouter ucretsiz yonlendirici yalniz HTTP 429 durumunda tek ucretli yedegi dener', async () => {
  policy.useStore(mem());
  const free = 'openrouter/free', paid = 'deepseek/deepseek-v4-flash-0731', calls = [];
  await withEnv({ OPENAI_COMPAT_API_KEY: 'test-value-not-a-real-key', OPENAI_COMPAT_BASE_URL: 'https://openrouter.ai/api/v1', OPENAI_COMPAT_MODEL: free }, async (url, init) => {
    calls.push(JSON.parse(init.body).model);
    if (calls.length === 1) return reply(429, { error: { message: 'rate limited' } });
    return reply(200, { choices: [{ message: { content: 'paid fallback' } }], usage: { prompt_tokens: 3, completion_tokens: 2 } });
  }, async () => {
    const selection = { provider: 'openai_compat', model: free };
    policy.setSelection({ default: selection, highReasoning: selection, fallback: [{ provider: 'openai_compat', model: paid }] });
    const r = await new LLM(bus()).chat({ messages: [{ role: 'user', content: 'test' }] });
    assert.deepEqual(calls, [free, paid]); assert.equal(r.text, 'paid fallback'); assert.equal(r.model, paid);
  });
  await withEnv({ OPENAI_COMPAT_API_KEY: 'test-value-not-a-real-key', OPENAI_COMPAT_BASE_URL: 'https://openrouter.ai/api/v1', OPENAI_COMPAT_MODEL: free }, async (url, init) => {
    calls.push(JSON.parse(init.body).model); return reply(502, { error: { message: 'upstream unavailable' } });
  }, async () => {
    calls.length = 0;
    policy.setSelection({ default: { provider: 'openai_compat', model: free }, highReasoning: { provider: 'openai_compat', model: free }, fallback: [{ provider: 'openai_compat', model: paid }] });
    await assert.rejects(new LLM(bus()).chat({ messages: [{ role: 'user', content: 'test' }] }), /HTTP 502/);
    assert.deepEqual(calls, [free], '429 disi hatada ucretli yedek cagrilmaz');
  });
  // Kullanici karari (2026-10-16): Gemini yapilandirilmissa 429 sonrasi tek yedek otomatik Gemini'dir (gunluge 'otomatik' diye yazilir); ucretli yedege gidilmez.
  const urls = [], logs = []; const b2 = bus(); const emit0 = b2.emit; b2.emit = (n, d) => { if (n === 'system:log') logs.push(d.message); return emit0 ? emit0.call(b2, n, d) : undefined; };
  await withEnv({ OPENAI_COMPAT_API_KEY: 'test-value-not-a-real-key', OPENAI_COMPAT_BASE_URL: 'https://openrouter.ai/api/v1', OPENAI_COMPAT_MODEL: free, GEMINI_API_KEY: 'test-value-not-a-real-key-2' }, async (url) => {
    urls.push(new URL(String(url)).hostname); if (urls.length === 1) return reply(429, { error: { message: 'rate limited' } });
    return reply(200, { candidates: [{ content: { parts: [{ text: 'gemini yedek' }] } }], usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 2 } });
  }, async () => {
    policy.setSelection({ default: { provider: 'openai_compat', model: free }, highReasoning: { provider: 'openai_compat', model: free }, fallback: [{ provider: 'openai_compat', model: paid }] });
    const r = await new LLM(b2).chat({ messages: [{ role: 'user', content: 'test' }] });
    assert.equal(urls.length, 2, 'tek yedek'); assert.equal(urls[0], 'openrouter.ai'); assert.notEqual(urls[1], 'openrouter.ai', 'ucretli OpenRouter yedegi degil, Gemini'); assert.equal(r.text, 'gemini yedek');
    assert.ok(logs.some(m => /YEDEK MODELE GECILIYOR \(otomatik: ucretsiz model 429 dondu\)/.test(m)), 'gecis gunlukte gorunur');
  });
  await withEnv({ OPENAI_COMPAT_BASE_URL: 'https://openrouter.ai/api/v1' }, null, () => {
    assert.equal(code(() => policy.setSelection({ default: { provider: 'openai_compat', model: free }, fallback: [{ provider: 'gemini' }, { provider: 'anthropic' }] })), 'LLM_FREE_FALLBACK_INVALID');
  });
  policy.clearSelection();
});

test('zor görev doğrudan ücretli modele gider ve aynı model yedek olarak ikinci kez çağrılmaz', async () => {
  policy.useStore(mem());
  const free = 'openrouter/free', paid = 'deepseek/deepseek-v4-flash-0731', calls = [];
  await withEnv({ OPENAI_COMPAT_API_KEY: 'test-value-not-a-real-key', OPENAI_COMPAT_BASE_URL: 'https://openrouter.ai/api/v1', OPENAI_COMPAT_MODEL: free }, async (url, init) => {
    calls.push(JSON.parse(init.body).model);
    return reply(200, { choices: [{ message: { content: 'reasoned response' } }], usage: { prompt_tokens: 3, completion_tokens: 2 } });
  }, async () => {
    policy.setSelection({ default: { provider: 'openai_compat', model: free }, highReasoning: { provider: 'openai_compat', model: paid }, fallback: [{ provider: 'openai_compat', model: paid }] });
    const r = await new LLM(bus()).chat({ tier: 'high_reasoning', messages: [{ role: 'user', content: 'complex request' }] });
    assert.deepEqual(calls, [paid]); assert.equal(r.model, paid); assert.equal(r.text, 'reasoned response');
  });
  policy.clearSelection();
});

test('HUD zor-görev sağlayıcısından bağımsız model kimliğini korur', () => {
  const html = src('apps/hud/llm.html');
  assert.match(html, /id="cHrModel" value="\$\{esc\(S\.highReasoning&&S\.highReasoning\.model\|\|''\)\}"/);
  assert.match(html, /highReasoning:ent\('cHr','cHrModel'\)/);
});

test('yetenek denemesi ve baglantilar: arac cagrisi algilanir; yapilandirilmamis saglayici cagri yapmaz; uclar yalniz yerel; Claude Code saglayici degil', async () => {
  policy.useStore(mem()); let n = 0;
  await withEnv({ OPENAI_API_KEY: 'test-value-not-a-real-key', OPENAI_MODEL: 'gpt-x' }, async (url, init) => { n++; const b = JSON.parse(init.body); assert.equal(b.tools[0].function.name, 'ping'); return reply(200, { choices: [{ message: { content: '', tool_calls: [{ id: 'c1', function: { name: 'ping', arguments: '{"ok":true}' } }] } }], usage: {} }); }, async () => {
    const llm = new LLM(bus()); const ok = await llm.probe({ provider: 'openai' }); assert.deepEqual([ok.configured, ok.text, ok.tools, ok.error, ok.local, ok.model], [true, true, true, null, false, 'gpt-x']);
    const no = await llm.probe({ provider: 'anthropic' }); assert.deepEqual([no.configured, no.tools], [false, false]); assert.match(no.error, /Yapilandirilmamis/); assert.equal(n, 1, 'anahtarsiz saglayiciya cagri yok');
    await assert.rejects(llm.probe({ provider: 'muse' }), /Bilinmeyen saglayici/);
  });
  const ro = src('services/hud/routes-ops.js'); for (const p of ['select', 'configure', 'probe']) assert.match(ro, new RegExp("\\.add\\('POST', '/api/llm/" + p + "',[\\s\\S]{0,900}?\\{ local: true \\}\\)"), p);
  assert.match(ro, /'\/api\/llm\/configure'[\s\S]{0,200}x-mergen-confirm/, 'kalici secim onay basligi ister');
  const llmSrc = src('services/core/llm.js'); assert.doesNotMatch(llmSrc, /fallbacks:|server-side-fallback/, 'sunucu tarafi yedek kullanilmaz'); assert.doesNotMatch(llmSrc, /claude-code|devbridge/);
  assert.match(src('services/core/agent.js'), /cloudConsent !== true && \(!this\.llm\.isCloud \|\| this\.llm\.isCloud\(\)\) && \(sensitivity === 'sensitive' \|\| require\('\.\/model-policy'\)\.looksSensitive\(text\)\)/, 'gizli deger denetimi saglayicidan bagimsiz');
});

test('kullanici karari (2026-10-17): ucretsiz model bekleme suresinde yanit vermezse bir kez ucretli modele gecilir; gunlukte gorunur; gec yanit yok sayilir', async () => {
  policy.useStore(mem());
  const free = 'openrouter/free', paid = 'deepseek/deepseek-v4-flash-0731'; const wait = ms => new Promise(r => setTimeout(r, ms));
  const env = { OPENAI_COMPAT_API_KEY: 'test-value-not-a-real-key', OPENAI_COMPAT_BASE_URL: 'https://openrouter.ai/api/v1', OPENAI_COMPAT_MODEL: free };
  // 1) yavas ucretsiz -> zor gorev rolundeki ucretli model
  let calls = []; const logs = []; const b = bus(); const e0 = b.emit; b.emit = (n, d) => { if (n === 'system:log') logs.push(d.message); return e0.call(b, n, d); };
  await withEnv(env, async (url, init) => { const m = JSON.parse(init.body).model; calls.push(m); if (m === free) { await wait(150); return reply(200, { choices: [{ message: { content: 'gec ucretsiz' } }] }); }
    return reply(200, { choices: [{ message: { content: 'ucretli hizli' } }], usage: { prompt_tokens: 3, completion_tokens: 2 } }); }, async () => {
    policy.setSelection({ default: { provider: 'openai_compat', model: free }, highReasoning: { provider: 'openai_compat', model: paid } });
    const llm = new LLM(b); llm.freeTimeoutMs = { first: 20, full: 30 };
    const r = await llm.chat({ messages: [{ role: 'user', content: 'test' }] });
    assert.equal(r.text, 'ucretli hizli'); assert.deepEqual(calls, [free, paid]); assert.equal(r.fallbackFrom, 'openai_compat:openrouter/free');
    assert.ok(logs.some(m => /YEDEK MODELE GECILIYOR \(otomatik: ucretsiz model \d+ sn icinde yanit vermedi\)/.test(m)), 'gunlukte gorunur'); assert.equal(llm.lastFallback.reason, 'timeout');
    await wait(200);
  });
  // 2) zamaninda yanit veren ucretsiz modele dokunulmaz
  calls = []; await withEnv(env, async (url, init) => { calls.push(JSON.parse(init.body).model); return reply(200, { choices: [{ message: { content: 'ucretsiz' } }] }); }, async () => {
    policy.setSelection({ default: { provider: 'openai_compat', model: free }, highReasoning: { provider: 'openai_compat', model: paid } });
    const llm = new LLM(bus()); llm.freeTimeoutMs = { first: 200, full: 300 }; assert.equal((await llm.chat({ messages: [{ role: 'user', content: 'x' }] })).text, 'ucretsiz'); assert.deepEqual(calls, [free]);
  });
  // 3) ucretli aday yoksa gecis yok: beklenir
  calls = []; await withEnv(env, async (url, init) => { calls.push(JSON.parse(init.body).model); await wait(80); return reply(200, { choices: [{ message: { content: 'sabirli ucretsiz' } }] }); }, async () => {
    policy.setSelection({ default: { provider: 'openai_compat', model: free }, highReasoning: { provider: 'openai_compat', model: free } });
    const llm = new LLM(bus()); llm.freeTimeoutMs = { first: 10, full: 10 }; assert.equal((await llm.chat({ messages: [{ role: 'user', content: 'x' }] })).text, 'sabirli ucretsiz'); assert.deepEqual(calls, [free]);
  });
  // 4) kullanici karari 2026-11-05: basit iste hedef Gemini 2.5 Flash (zor gorev modeli degil); zor iste _paidFor yine zor gorev modelini secer
  calls = []; await withEnv({ ...env, GEMINI_API_KEY: 'test-value-not-a-real-key' }, async (url, init) => {
    if (/generativelanguage/.test(String(url))) { calls.push((String(url).match(/models\/([^:?]+)/) || [])[1]); return reply(200, { candidates: [{ content: { parts: [{ text: 'flash hizli' }] } }], usageMetadata: {} }); }
    const m = JSON.parse(init.body).model; calls.push(m); if (m === free) await wait(150); return reply(200, { choices: [{ message: { content: m === free ? 'gec ucretsiz' : 'pahali' } }] }); }, async () => {
    policy.setSelection({ default: { provider: 'openai_compat', model: free }, highReasoning: { provider: 'openai_compat', model: paid } });
    const llm = new LLM(bus()); llm.freeTimeoutMs = { first: 20, full: 30 };
    assert.equal((await llm.chat({ messages: [{ role: 'user', content: 'not al: süt' }] })).text, 'flash hizli'); assert.deepEqual(calls, [free, 'gemini-2.5-flash']);
    assert.equal(llm._paidFor({ provider: 'openai_compat', model: free }, 'high').pol.model, paid);
    assert.equal(llm._paidFor({ provider: 'openai_compat', model: free }, 'medium').pol.model, 'gemini-2.5-flash');
    await wait(200);
  });
  policy.clearSelection();
});

test('bekleme suresi: akis basladiysa gecilmez; butce doluysa gecilmez; sure ortamdan (5-300 sn, varsayilan 20)', async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms)); const pol = { provider: 'openai_compat', model: 'openrouter/free' }, paid = { pol: { provider: 'openai_compat', model: 'paid' }, p: {} };
  const llm = new LLM(bus()); llm.freeTimeoutMs = { first: 20, full: 20 }; const seen = [];
  llm._call = async (p, pl, req) => { if (pl === pol) { req.onText && req.onText('ilk '); await wait(80); req.onText && req.onText('parca'); return { text: 'ucretsiz akis' }; } seen.push('paid'); return { text: 'ucretli' }; };
  const out = []; const r = await llm._freeWithDeadline({}, pol, { onText: t => out.push(t) }, paid); assert.equal(r.text, 'ucretsiz akis'); assert.deepEqual(seen, [], 'akis basladi'); assert.equal(out.join(''), 'ilk parca');
  const CG = require('../services/operator/cost-guard'); const c0 = CG.check; CG.check = () => ({ allow: false, reason: 'BUDGET_EXCEEDED' });
  try { llm._call = async (p, pl) => { if (pl === pol) { await wait(60); return { text: 'yavas ama butce dolu' }; } seen.push('paid'); return { text: 'ucretli' }; };
    assert.equal((await llm._freeWithDeadline({}, pol, {}, paid)).text, 'yavas ama butce dolu'); assert.deepEqual(seen, []); } finally { CG.check = c0; }
  const l2 = new LLM(bus()); const k = process.env.MERGEN_FREE_TIMEOUT_SEC;
  try { delete process.env.MERGEN_FREE_TIMEOUT_SEC; assert.deepEqual(l2.freeDeadline(), { first: 20000, full: 40000 }); process.env.MERGEN_FREE_TIMEOUT_SEC = '30'; assert.equal(l2.freeDeadline().first, 30000); process.env.MERGEN_FREE_TIMEOUT_SEC = '1'; assert.equal(l2.freeDeadline().first, 20000, 'gecersiz deger'); }
  finally { if (k === undefined) delete process.env.MERGEN_FREE_TIMEOUT_SEC; else process.env.MERGEN_FREE_TIMEOUT_SEC = k; }
});

test('katmanli LLM sistemi: OpenRouter Free -> Gemini Free (flash -> flash-lite) -> Vertex AI $10/ay Pro Kredi -> Kullandikca Ode Google API', async () => {
  policy.useStore(mem());
  const CG = require('../services/operator/cost-guard');
  // 1) Gemini Free: gemini-2.5-flash HTTP 429 donerse otomatik gemini-2.5-flash-lite alt kademesine iner
  const gemUrls = [], logs = [];
  const b1 = bus(); b1.emit = (n, d) => { if (n === 'system:log') logs.push(d.message); };
  await withEnv({ GEMINI_API_KEY: 'test-gem-free-key' }, async url => {
    gemUrls.push(String(url));
    if (gemUrls.length === 1) return reply(429, { error: { message: 'quota exceeded for gemini-2.5-flash' } });
    return reply(200, { candidates: [{ content: { parts: [{ text: 'flash-lite yaniti' }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } });
  }, async () => {
    policy.clearSelection();
    const llm = new LLM(b1);
    const r = await llm.chat({ messages: [{ role: 'user', content: 'merhaba' }] });
    assert.equal(r.text, 'flash-lite yaniti');
    assert.equal(r.model, 'gemini-2.5-flash-lite');
    assert.equal(r.steppedDownFrom, 'gemini-2.5-flash');
    assert.equal(gemUrls.length, 2);
    assert.match(gemUrls[0], /gemini-2\.5-flash:generateContent/);
    assert.match(gemUrls[1], /gemini-2\.5-flash-lite:generateContent/);
    assert.ok(logs.some(m => /Gemini ucretsiz kota \(429\): gemini-2\.5-flash -> gemini-2\.5-flash-lite/.test(m)));
  });

  // 2) Karmasik gorev (high_reasoning): VERTEX_API_KEY ve $10 kredi varken once Vertex AI (gemini-2.5-pro) kullanilir
  const hrUrls = [];
  await withEnv({ GEMINI_API_KEY: 'test-gem-free', VERTEX_API_KEY: 'test-vertex-pro-key', VERTEX_MONTHLY_CREDIT_USD: '10' }, async url => {
    hrUrls.push(String(url));
    return reply(200, { candidates: [{ content: { parts: [{ text: 'vertex pro analizi' }] } }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 50 } });
  }, async () => {
    policy.clearSelection();
    const llm = new LLM(bus());
    const r = await llm.chat({ tier: 'high_reasoning', messages: [{ role: 'user', content: 'Mimarimizi derinlemesine analiz et' }] });
    assert.equal(r.text, 'vertex pro analizi');
    assert.equal(r.provider, 'vertex');
    assert.equal(r.model, 'gemini-3.5-flash');   // VERTEX_DEFAULT_MODEL (2026-10-23: Vertex'te 2.5 ailesi kaldirildi)
    assert.equal(hrUrls.length, 1);
    assert.match(hrUrls[0], /aiplatform\.googleapis\.com\/v1\/publishers\/google\/models\/gemini-3\.5-flash:generateContent/);
  });

  // 3) Tam 429 zinciri: OpenRouter Free (429) -> Gemini Flash (429) -> Gemini Flash-Lite (429) -> Vertex AI ($10 kredi, 429) -> Google Paid API (200)
  const chainCalls = [];
  await withEnv({
    OPENAI_COMPAT_API_KEY: 'test-or',
    OPENAI_COMPAT_BASE_URL: 'https://openrouter.ai/api/v1',
    OPENAI_COMPAT_MODEL: 'openrouter/free',
    GEMINI_API_KEY: 'test-gem-free',
    VERTEX_API_KEY: 'test-vertex',
    GOOGLE_PAID_API_KEY: 'test-google-paid',
  }, async (url, init) => {
    const u = String(url);
    const keyHdr = (init && init.headers && (init.headers['x-goog-api-key'] || init.headers.Authorization)) || '';
    chainCalls.push({ url: u, key: keyHdr });
    if (chainCalls.length <= 4) return reply(429, { error: { message: 'rate limit' } });
    return reply(200, { candidates: [{ content: { parts: [{ text: 'paid google kurtardi' }] } }], usageMetadata: { promptTokenCount: 8, candidatesTokenCount: 4 } });
  }, async () => {
    policy.setSelection({ default: { provider: 'openai_compat', model: 'openrouter/free' } });
    const llm = new LLM(bus());
    const r = await llm.chat({ messages: [{ role: 'user', content: 'acil gorev' }] });
    assert.equal(r.text, 'paid google kurtardi');
    assert.equal(chainCalls.length, 5);
    assert.match(chainCalls[0].url, /openrouter\.ai/);
    assert.match(chainCalls[1].url, /generativelanguage.*gemini-2\.5-flash:generateContent/);
    assert.match(chainCalls[2].url, /generativelanguage.*gemini-2\.5-flash-lite:generateContent/);
    assert.match(chainCalls[3].url, /aiplatform\.googleapis\.com/);
    assert.equal(chainCalls[4].key, 'test-google-paid');
  });

  // 4) Vertex $10 aylik kredi hesabi: $10 altindayken kredi karsilar, $10 ustunde asim raporlanir
  const vc1 = CG.vertexCreditStatus([{ provider: 'vertex', model: 'gemini-2.5-pro', tin: 1e6, tout: 0.5e6, calls: 5 }]); // 1.25 + 5.0 = $6.25
  assert.equal(vc1.spendUSD, 6.25);
  assert.equal(vc1.coveredUSD, 6.25);
  assert.equal(vc1.remainingUSD, 3.75);
  assert.equal(vc1.exhausted, false);
  const vc2 = CG.vertexCreditStatus([{ provider: 'vertex', model: 'gemini-2.5-pro', tin: 2e6, tout: 1e6, calls: 10 }]); // 2.5 + 10.0 = $12.50
  assert.equal(vc2.spendUSD, 12.5);
  assert.equal(vc2.coveredUSD, 10);
  assert.equal(vc2.overageUSD, 2.5);
  assert.equal(vc2.remainingUSD, 0);
  assert.equal(vc2.exhausted, true);
  policy.clearSelection();
});

test('kredi bitti (402): alt kademe yoksa hangi modelin kredisinin bittigi ve kredi sayfasi soylenir; ham JSON gitmez', async () => {
  policy.useStore(mem()); let hits = 0;
  await withEnv({ ANTHROPIC_API_KEY: 'test-value-not-a-real-key' }, async () => (hits++, reply(402, { error: { code: 402, message: 'Your prepayment credits are depleted.' } })), async () => {
    policy.setSelection({ default: 'anthropic' }); const llm = new LLM(bus());
    await assert.rejects(llm.chat({ messages: [{ role: 'user', content: 'x' }] }), e => /anthropic:claude-opus-5-5 modelinin kredisi bitti/.test(e.message) && /console\.anthropic\.com\/settings\/billing/.test(e.message) && !/prepayment/.test(e.message) && e.status === 402);
    assert.equal(hits, 1);
  });
  policy.clearSelection();
});

test('kredi bitti (402): bir alt kademeye inilir (yalniz 429 degil), gunlukte gorunur, yanit duyuruyu tasir (kullanici karari 2026-11-01)', async () => {
  policy.useStore(mem()); const hits = [];
  const fetchImpl = async url => { hits.push(String(url)); if (/anthropic/.test(url)) return reply(402, { error: { message: 'credit balance too low' } });
    return reply(200, { candidates: [{ content: { parts: [{ text: 'alt kademe yaniti' }] } }] }); };
  await withEnv({ ANTHROPIC_API_KEY: 'test-value-not-a-real-key', GEMINI_API_KEY: 'test-value-not-a-real-key-2' }, fetchImpl, async () => {
    policy.setSelection({ default: 'anthropic', fallback: ['gemini'] }); const b = bus(); const llm = new LLM(b);
    const r = await llm.chat({ messages: [{ role: 'user', content: 'x' }] });
    assert.equal(r.text, 'alt kademe yaniti'); assert.equal(hits.length, 2);
    assert.equal(r.creditOut.model, 'anthropic:claude-opus-5-5'); assert.equal(r.creditOut.url, 'https://console.anthropic.com/settings/billing');
    assert.match(llm.creditNotice.text, /anthropic:claude-opus-5-5 modelinin kredisi bitti; bu yanıt bir alt kademedeki gemini/);
    assert.ok(b.ev.some(e => /YEDEK MODELE GECILIYOR \(otomatik: anthropic:claude-opus-5-5 kredisi bitti \(402\)/.test(e[1] && e[1].message || e[1] || '')), 'gecis gunlukte');
  });
  policy.clearSelection();
});

test('kredi sayfasi: yalniz saglayicinin bilinen adresi; hata metnindeki yabanci adres onerilmez', () => {
  const CN = require('../services/core/credit-notice');
  assert.equal(CN.billingUrl({ provider: 'gemini' }, 'Please go to AI Studio at https://ai.studio/projects to manage'), 'https://ai.studio/projects');
  assert.equal(CN.billingUrl({ provider: 'gemini' }, 'go to https://evil.example/pay'), 'https://aistudio.google.com/');
  assert.equal(CN.billingUrl({ provider: 'vertex' }, ''), 'https://console.cloud.google.com/billing');
});
