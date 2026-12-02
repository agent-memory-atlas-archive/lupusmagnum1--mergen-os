// Ekip durumu: salt-okunur ozet; calisan uzman kaydi gorev bitince silinir; uc yalniz yerel.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Crew = require('../services/crew');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('ekip durumu: 11 uzman, ad ve uzmanlik ayri, bagli olmayan uzman durustce isaretli, hicbir sey calistirmaz', () => {
  const c = new Crew({ eventBus: { emit() {} }, llm: { chat() { throw new Error('LLM cagrilmamali'); } }, services: {} });
  const s = c.status(); assert.equal(s.crewVersion, 'crew-status/1'); assert.equal(s.members.length, require('./helpers/edition').TRADE ? 12 : 11);
  const by = Object.fromEntries(s.members.map(m => [m.role, m]));
  assert.deepEqual([by.studio.name, by.studio.specialty], ['Nova', 'Video Studio']); assert.ok(by.studio.tools > 0); assert.equal(by.studio.available, true);
  for (const m of s.members) { assert.equal(typeof m.tasks, 'number'); assert.ok(!/·/.test(m.name)); }
  if (!by.mail.available) assert.equal(by.mail.needs, 'google'); if (!by.relay.available) assert.equal(by.relay.needs, 'apps');
  assert.deepEqual(s.active, []); assert.ok(Array.isArray(s.recent)); assert.equal(typeof s.today, 'number'); assert.equal(typeof s.week, 'number');
});

test('calisan uzman: gorev surerken gorunur, bitince ve hata verince silinir; gizli deger maskelenir', async () => {
  let release; const gate = new Promise(r => { release = r; });
  const c = new Crew({ eventBus: { emit() {} }, llm: { chat: async () => { await gate; return { text: 'tamam', toolCalls: [] }; } }, services: {} });
  const p = c.delegate('research', 'Rakipleri arastir', 'hud'); await new Promise(r => setImmediate(r));
  const a = c.status().active; assert.equal(a.length, 1); assert.equal(a[0].role, 'research'); assert.equal(a[0].task, 'Rakipleri arastir');
  release(); await p; assert.deepEqual(c.status().active, []);
  const bad = new Crew({ eventBus: { emit() {} }, llm: { chat: async () => { throw new Error('model yok'); } }, services: {} });
  await assert.rejects(bad.delegate('research', 'x', 'hud')); assert.deepEqual(bad.status().active, [], 'hata sonrasi kayit kalmaz');
  await assert.rejects(bad.delegate('yok', 'x', 'hud')); assert.deepEqual(bad.status().active, []);
  const sec = 'sk-' + 'A'.repeat(48); bad.active = { k: { role: 'research', task: 'anahtar ' + sec, since: 'x' } }; assert.ok(!JSON.stringify(bad.status()).includes(sec), 'gizli deger disari cikmaz');
});

test('uc: yalniz GET, yalniz yerel; durum ozeti yazma veya arac calistirma icermez', () => {
  assert.match(src('services/hud/routes-ops.js'), /\.add\('GET', '\/api\/crew\/status', safe\(\(\{ json \}\) => json\(200, hud\.services\.crew\.status\(\)\)\), \{ local: true \}\)/);
  const s = src('services/crew.js'); const fn = s.slice(s.indexOf('Crew.prototype.status = function'), s.indexOf('Crew.prototype.roster'));
  assert.doesNotMatch(fn, /INSERT|UPDATE|DELETE|\.run\(|requestApproval|llm\.|delegate\(/);
});

test('X2 Konsey kipi (deliberate) ve X7 Akilli Model Hakemi (arbitrate): capraz uzman munazarasi ve karmasiklik siniflamasi', async () => {
  const P = require('../services/core/model-policy');
  const low = P.classifyComplexity('Bugun hava nasil?');
  assert.equal(low.level, 'low');
  assert.equal(low.recommendedTier, 'default');
  // Orta kademe esigi 40 (2026-10-23): kisa istekte tek eylem sozcugu ucretsiz/varsayilan modelde kalir
  for (const t of ['Bu dosyayi oku', 'Bitcoin fiyati ne?', 'Bana kisa bir not yaz']) assert.equal(P.classifyComplexity(t).level, 'low', t);
  assert.equal(P.classifyComplexity('Son bir haftanin kripto piyasasini arastir, onemli haberleri ve fiyat hareketlerini kisaca ozetle, bir de yarin icin dikkat edilecekleri listele lutfen').level, 'medium');
  // Kademeler (kullanici karari 2026-10-23): basit -> OpenRouter ucretsiz, orta -> Vertex, en zor -> Gemini 2.5 Pro
  {
    const keys = ['GOOGLE_API_KEY', 'GEMINI_API_KEY', 'OPENAI_COMPAT_API_KEY', 'OPENAI_COMPAT_BASE_URL', 'OPENAI_COMPAT_MODEL', 'VERTEX_API_KEY', 'GOOGLE_PAID_API_KEY'];
    const old = Object.fromEntries(keys.map(k => [k, process.env[k]]));
    P.useStore({ get: () => null, put() {}, audit() {} });
    Object.assign(process.env, { GEMINI_API_KEY: 'x', OPENAI_COMPAT_API_KEY: 'x', OPENAI_COMPAT_BASE_URL: 'https://openrouter.ai/api/v1', OPENAI_COMPAT_MODEL: 'openrouter/free' });
    try {
      const simple = P.arbitrate({ text: 'Bu dosyayi oku' });
      assert.equal(simple.layer, 'openrouter_free'); assert.equal(simple.candidate.model, 'openrouter/free');
      assert.equal(simple.fallbacks[0].provider, 'gemini', '429 yedegi Gemini');
      delete process.env.OPENAI_COMPAT_API_KEY;
      assert.equal(P.arbitrate({ text: 'Bu dosyayi oku' }).layer, 'gemini_flash', 'OpenRouter anahtari yoksa Gemini Flash');
    } finally { for (const k of keys) { if (old[k] === undefined) delete process.env[k]; else process.env[k] = old[k]; } P.useStore(null); }
  }
  const high = P.classifyComplexity('Sistem genelinde konsey munazarasi ile mimariyi yeniden yapilandir ve karsilastir', { taskKind: 'council' });
  assert.equal(high.level, 'high');
  assert.equal(high.recommendedTier, 'high_reasoning');
  const arb = P.arbitrate({ text: 'Konsey munazarasi baslat', taskKind: 'council', auto: true });
  assert.equal(arb.complexity, 'high');
  assert.equal(arb.tier, 'high_reasoning');
  assert.ok(P.arbitratorLog().length >= 1);

  const c = new Crew({
    eventBus: { emit() {} },
    llm: {
      chat: async ({ system }) => {
        if (system.includes('Atlas')) return { text: 'DURUŞ: DESTEK\nBULGULAR: Pazarda talep yuksek.\nRİSK: Rekabet hizli artiyor.', toolCalls: [] };
        if (system.includes('Mint')) return { text: 'DURUŞ: ŞARTLI\nBULGULAR: Abonelik modeli uygun.\nRİSK: Ilk ay musteri edinme maliyeti.', toolCalls: [] };
        return { text: 'DURUŞ: DESTEK\nBULGULAR: Mevcut altyapi yeterli.\nRİSK: Dokumantasyon eksigi.', toolCalls: [] };
      },
    },
    services: {},
  });
  const card = await c.deliberate('Yeni AI otomasyon sablon paketi cikaralim mi?', ['research', 'revenue', 'review'], 'hud', { structured: true });
  assert.equal(card.members.length, 3);
  assert.match(card.consensus, /2 Destek · 1 Şartlı · 0 Karşı/);
  assert.equal(card.divergences.length, 3);
  assert.ok(c.councilHistory().some(h => h.id === card.id));
});
