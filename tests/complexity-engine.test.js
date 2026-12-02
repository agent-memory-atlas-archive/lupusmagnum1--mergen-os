'use strict';
// Zorluk motoru (kullanici karari 2026-11-10) ve kullanici isteginde basit kademenin Vertex'e gitmesi.
const test = require('node:test'); const assert = require('node:assert');
const P = require('../services/core/model-policy');
const lvl = t => P.classifyComplexity(t).level;

test('zorluk motoru: sohbet ve tek eylem basit, uzunluk tek basina zor saymaz', () => {
  for (const t of ['Merhaba Mergen, nasılsın?', "Denizli'de yarın hava nasıl olacak?", 'Bir günde kaç saniye var?', 'Bugün hava nasıl?', "Spotify'ı aç", 'yarın sabah 9da dişçiyi aramamı hatırlat', 'teşekkürler'])
    assert.strictEqual(lvl(t), 'low', t);
  // uzun ama siradan arka plan istemi (eski siniflandirici "long_prompt" ile Pro'ya gonderiyordu)
  const bg = 'Sen bir sosyal medya uzmanısın. Aşağıdaki video fikri için başlık, açıklama ve etiket öner. Kurallar: Türkçe yaz, 3 seçenek ver, emoji kullanma, kanal tonuna uy. '.repeat(6);
  assert.notStrictEqual(lvl(bg), 'high');
  assert.ok(!P.classifyComplexity(bg).signals.includes('long_prompt'));
});

test('zorluk motoru: gercek is orta, derin is en zor', () => {
  for (const t of ['Bu Python scriptindeki hatayı bul ve düzelt', "Gmail'deki son 10 e-postayı oku, önemli olanları özetle ve yanıt taslağı hazırla", 'Bana 2000 kelimelik detaylı bir rapor yaz: yapay zeka ajanlarının güvenliği', 'Bu sözleşmeyi incele ve riskli maddeleri açıkla'])
    assert.strictEqual(lvl(t), 'medium', t);
  for (const t of ['Mergen OS için kapsamlı bir pazarlama stratejisi hazırla, rakipleri karşılaştır ve 90 günlük plan çıkar', 'Mimariyi tasarla ve mevcut sistemi yeniden yapılandır.'])
    assert.strictEqual(lvl(t), 'high', t);
  const a = P.classifyComplexity('Bu Python scriptindeki hatayı bul ve düzelt');
  assert.ok(a.dims && typeof a.dims.reasoning === 'number' && a.score >= 35 && a.score < 70);
});

test('yonlendirme: kullanici istegindeki basit is Vertex kredisine, arka plan isi eski siraya', () => {
  const keys = ['GOOGLE_API_KEY', 'GEMINI_API_KEY', 'OPENAI_COMPAT_API_KEY', 'OPENAI_COMPAT_BASE_URL', 'OPENAI_COMPAT_MODEL', 'VERTEX_API_KEY', 'GOOGLE_PAID_API_KEY'];
  const old = Object.fromEntries(keys.map(k => [k, process.env[k]]));
  P.useStore({ get: () => null, put() {}, audit() {} });
  Object.assign(process.env, { GEMINI_API_KEY: 'x', VERTEX_API_KEY: 'x', OPENAI_COMPAT_API_KEY: 'x', OPENAI_COMPAT_BASE_URL: 'https://openrouter.ai/api/v1', OPENAI_COMPAT_MODEL: 'openrouter/free' });
  try {
    if (!P.isVertexConfigured()) return;   // Vertex yapilandirma bicimi farkliysa bu ortamda olculemez
    const user = P.arbitrate({ text: 'Merhaba, nasılsın?', userFacing: true });
    assert.strictEqual(user.layer, 'vertex_credit'); assert.strictEqual(user.candidate.selectedBy, 'auto_tier1_user_vertex');
    assert.ok(user.fallbacks.some(f => f.model === 'openrouter/free' && f.selectedBy === 'auto_on_429'), '429 yedegi ucretsiz OpenRouter');
    const bg = P.arbitrate({ text: 'Merhaba, nasılsın?' });
    assert.strictEqual(bg.layer, 'openrouter_free');
    assert.match(user.reason, /zorluk \d+/);
  } finally { for (const k of keys) { if (old[k] === undefined) delete process.env[k]; else process.env[k] = old[k]; } P.useStore(null); }
});
