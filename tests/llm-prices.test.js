// Dil modeli fiyatlari: yerlesik + kullanici girisi; bilinmeyen fiyat uydurulmaz ve gorunur raporlanir; anahtar girisi degeri geri dondurmez.
// Canli DB, ag veya gercek anahtar YOK.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const P = require('../services/core/llm-prices');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const code = fn => { try { fn(); return 'OK'; } catch (e) { return e.code; } };
const mem = (init = {}) => { let v = init; return { get: () => JSON.parse(JSON.stringify(v)), put: x => { v = JSON.parse(JSON.stringify(x)); } }; };
const TABLE = { 'gemini:gemini-2.5-flash': { in: 0.3, out: 2.5, basis: 'liste fiyati (tahmini)' } };

test('fiyat cozumu: kullanici girisi > yerlesik > yerel ucretsiz > bilinmiyor (null); fiyat uydurulmaz', () => {
  const user = { 'openai:model-x': { in: 2, out: 8 }, 'gemini:gemini-2.5-flash': { in: 0.1, out: 1 } };
  assert.deepEqual(P.priceFor('gemini', 'gemini-2.5-flash', { user: {}, table: TABLE }), { in: 0.3, out: 2.5, basis: 'liste fiyati (tahmini)', source: 'builtin' });
  assert.deepEqual(P.priceFor('gemini', 'gemini-2.5-flash', { user, table: TABLE }).source, 'user', 'kullanici girisi yerlesigin ustune yazar'); assert.deepEqual(P.priceFor('openai', 'model-x', { user, table: TABLE }), { in: 2, out: 8, basis: 'kullanici girisi', source: 'user' });
  for (const p of ['ollama', 'local']) assert.deepEqual(P.priceFor(p, 'any', { user: {}, table: TABLE }).source, 'local'); for (const [p, m] of [['anthropic', 'claude-opus-5-5'], ['openai', 'other'], ['openai_compat', 'x/y']]) assert.equal(P.priceFor(p, m, { user: {}, table: TABLE }), null, p);
  const c = P.cost([{ provider: 'gemini', model: 'gemini-2.5-flash', tin: 1e6, tout: 2e6, calls: 4 }, { provider: 'anthropic', model: 'claude-opus-5-5', tin: 5e6, tout: 1e6, calls: 9 }, { provider: 'ollama', model: 'q', tin: 9e9, tout: 9e9 }], { user: {}, table: TABLE });
  assert.equal(c.usd, 5.3); assert.deepEqual(c.unpriced, [{ provider: 'anthropic', model: 'claude-opus-5-5', calls: 9, tokens: 6e6 }], 'fiyati bilinmeyen harcama 0 sayilir ama listelenir');
  assert.equal(P.cost([{ provider: 'anthropic', model: 'claude-opus-5-5', tin: 1e6, tout: 1e6 }], { user: { 'anthropic:claude-opus-5-5': { in: 3, out: 7 } }, table: TABLE }).usd, 10); assert.deepEqual(P.cost([], {}).unpriced, []);
});

test('kayit: gecerli anahtar ve fiyat; sinirlar; silme; bozuk kayitlar yok sayilir', () => {
  const s = mem({ 'openai:ok': { in: 1, out: 2 }, 'bad key': { in: 1, out: 1 }, 'openai:neg': { in: -1, out: 1 }, 'openai:str': { in: '1', out: 1 }, 'openai:nul': null }); P.useStore(s);
  try { assert.deepEqual(P.overrides(), { 'openai:ok': { in: 1, out: 2 } });
    const l = P.set('anthropic:claude-opus-5-5', { in: 4, out: 20 }); assert.ok(l.prices.some(p => p.key === 'anthropic:claude-opus-5-5' && p.in === 4 && p.out === 20 && p.source === 'user')); assert.match(l.note, /does not look prices up/); assert.equal(l.unit, 'USD per 1M tokens');
    assert.deepEqual(P.set('openai:free-tier', { in: 0, out: 0 }).prices.find(p => p.key === 'openai:free-tier').in, 0, 'sifir gecerli bir fiyattir');
    for (const [k, v, c] of [['', { in: 1, out: 1 }, 'PRICE_KEY_INVALID'], ['nomodel', { in: 1, out: 1 }, 'PRICE_KEY_INVALID'], ['open ai:x', { in: 1, out: 1 }, 'PRICE_KEY_INVALID'], ['openai:x<script>', { in: 1, out: 1 }, 'PRICE_KEY_INVALID'], ['openai:x', { in: -1, out: 1 }, 'PRICE_VALUE_INVALID'], ['openai:x', { in: 1 }, 'PRICE_VALUE_INVALID'], ['openai:x', { in: 1, out: 1001 }, 'PRICE_VALUE_INVALID'], ['openai:x', { in: '1', out: 1 }, 'PRICE_VALUE_INVALID'], ['openai:x', undefined, 'PRICE_VALUE_INVALID']]) assert.equal(code(() => P.set(k, v)), c, k + ' ' + c);
    assert.ok(!P.set('anthropic:claude-opus-5-5', null).prices.some(p => p.key === 'anthropic:claude-opus-5-5'), 'silme'); assert.equal(P.priceFor('anthropic', 'claude-opus-5-5'), null);
    const full = mem(Object.fromEntries(Array.from({ length: P.LIMITS.entries }, (_, i) => ['openai:m' + i, { in: 1, out: 1 }]))); P.useStore(full); assert.equal(code(() => P.set('openai:one-more', { in: 1, out: 1 })), 'PRICE_TOO_MANY'); assert.equal(code(() => P.set('openai:m3', { in: 2, out: 2 })), 'OK', 'var olan guncellenebilir');
  } finally { P.useStore(null); }
});

test('baglantilar: pano ve butce korumasi fiyatsiz modeli gorunur kilar; uclar; anahtar girisi degeri gostermez ve kasaya onayla gider', () => {
  const dash = src('services/ops-dashboard.js'); assert.match(dash, /require\('\.\/core\/llm-prices'\)\.priceFor\(r\.provider, r\.model\)/); assert.match(dash, /unpricedModels: unpriced/); assert.match(dash, /butce korumasi onlari goremez/);
  const cg = src('services/operator/cost-guard.js'); assert.match(cg, /require\('\.\.\/core\/llm-prices'\)\.cost\(usage\(scope\)\)\.usd/); assert.match(cg, /Butce korumasi su modelleri goremiyor \(fiyat girilmedi\)/); assert.match(src('services/operator/workflow-cost.js'), /llm-prices'\)\.priceFor\(provider, model\)/);
  const G = require('../services/operator/cost-guard'); const w = G.check([{ scope: 'llm-daily', state: 'ok', limitUSD: 5, spendUSD: 0, unpricedModels: ['anthropic:claude-opus-5-5'] }]); assert.deepEqual([w.allow, /claude-opus-5-5/.test(w.warning)], [true, true]);
  assert.equal(G.check([{ scope: 'llm-daily', state: 'no-budget', limitUSD: null, unpricedModels: ['x:y'] }]).warning, null, 'butce yoksa uyari da yok'); assert.equal(G.check([{ scope: 'llm-daily', state: 'blocked', limitUSD: 1, spendUSD: 2 }]).allow, false);
  const ro = src('services/hud/routes-ops.js'); assert.match(ro, /\.add\('GET', '\/api\/llm\/prices',/); assert.match(ro, /\.add\('POST', '\/api\/llm\/prices',[^\n]*\{ local: true \}\)/);
  const hs = src('services/hud-server.js'); for (const n of ['GOOGLE_API_KEY', 'ANTHROPIC_MODEL', 'OPENAI_COMPAT_API_KEY', 'OPENAI_COMPAT_BASE_URL', 'OPENAI_COMPAT_MODEL', 'OLLAMA_MODEL', 'OLLAMA_BASE_URL', 'LOCAL_LLM_MODEL', 'LOCAL_LLM_URL']) assert.ok(hs.includes("'" + n + "'"), n);
  assert.match(hs, /if \(\/_\(BASE_\)\?URL\$\/\.test\(b\.name\) && !\/\^https\?:/, 'adres alanlari dogrulanir'); assert.match(hs, /url\.pathname === '\/api\/setup\/key' && req\.headers\['x-mergen-confirm'\] !== CONFIRM_SECRET/, 'onay basligi olmadan kayit yok');
  const every = require('../services/core/model-policy').providers().flatMap(x => [...x.keyNames, x.modelEnv, x.baseEnv]).filter(Boolean); for (const n of every) assert.ok(hs.includes("'" + n + "'"), n + ': saglayici ayar adi kurulum listesinde');
  const page = src('apps/hud/llm.html'); assert.match(page, /<input type="password" id="keyVal" autocomplete="off"/); assert.match(page, /'x-mergen-confirm':'SAVE_SECRET'/); assert.match(page, /\$\('keyVal'\)\.value=''/, 'kayittan sonra alan temizlenir'); assert.match(page, /MergenDialog\.confirm\(name\+' değeri şifreli kasaya kaydedilsin mi\?'\)/);
  assert.match(page, /Mergen fiyat aramaz ve uydurmaz/); assert.doesNotMatch(page, /localStorage|console\.log\(.*value/); const mod = src('services/core/llm-prices.js'); for (const bad of ['fetch(', 'http', 'process.env']) assert.ok(!mod.includes(bad), bad);
});
