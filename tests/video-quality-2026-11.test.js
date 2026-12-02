'use strict';
// Gorsel kalite paketi (2026-11-04): sahneye ozel yedek kart, alinti/zaman cizelgesi kartlari, Mergen HUD ekran kaydi,
// uzun video uretim butcesi ve varsayilan kapali bulut gorseli.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const VP = require('../services/video/visual-planner');
const CI = require('../services/video/cloud-image');
const src = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

test('yedek kart videonun basligini tekrarlamaz: sahnenin anlatimindan baslik, donusumlu alinti', () => {
  const sb = { title: 'How AI agents work', channel: 'ai', scenes: [
    { say: 'A man types on a laptop.', visual: { type: 'stock', query: 'man laptop' } },
    { say: 'Agents break a goal into steps. Each step is checked before it runs.', visual: { type: 'stock', query: 'steps' } },
    { say: 'Memory keeps what worked. The next run starts from there and gets faster.', visual: { type: 'stock', query: 'memory' } }] };
  const p = VP.plan(sb, { stock: false, image: true }, { maxImages: 1 });
  const cards = p.scenes.slice(1).map(s => s.visual);
  assert.deepEqual(cards.map(v => v.type), ['title', 'quote']);
  assert.equal(cards[0].text, 'Agents break a goal into steps');
  assert.ok(!cards.some(v => v.text === sb.title));
  assert.equal(VP.headline('', 'Fallback'), 'Fallback');
});

test('Mergen videosunda kart yerine izinli HUD sayfasi; baska videoda asla', () => {
  assert.deepEqual(VP.fallbackCard({ say: 'Everything stays private and local-first.' }, { title: 'How I built Mergen' }, 0), { type: 'mergen_screen', page: 'privacy' });
  assert.equal(VP.MERGEN_PAGES.safety, undefined, 'canli guvenlik gunlugu videoya girmez');
  assert.equal(VP.fallbackCard({ say: 'The kill switch stops everything at once.' }, { title: 'How brakes work' }, 0).type, 'title');
  // Node ve Python izin listeleri ayni
  const py = src('studio/longform.py'); const m = py.match(/MERGEN_PAGES = \(([^)]*)\)/); assert.ok(m);
  assert.deepEqual(m[1].split(',').map(x => x.trim().replace(/"/g, '')).filter(Boolean).sort(), Object.keys(VP.MERGEN_PAGES).sort());
  assert.match(py, /if page not in MERGEN_PAGES: raise/); assert.match(py, /"http:\/\/127\.0\.0\.1:%d\/%s"/);
});

test('python: yeni kartlar, ayni baslik tekrarinda alinti, buyuk gorsel ve eski boyutla yedek deneme', () => {
  const py = src('studio/longform.py');
  for (const rx of [/elif t == "quote":/, /elif t == "timeline":/, /if tk in seen_titles/, /LONG_IMG_W", "1024"/, /"896", "512"   # yedek deneme/, /flags=lanczos/, /startswith\("cloud_"\)/]) assert.match(py, rx);
  assert.match(src('services/longform.js'), /"type":"quote"/);
});

test('uzun video uretim butcesi 16 gorsel / 60 dakika', () => {
  assert.deepEqual([VP.LONG_DEFAULTS.maxImages, VP.LONG_DEFAULTS.maxMinutes, VP.LIMITS.maxImages], [16, 60, 20]);
});

test('bulut gorseli: varsayilan kapali, anahtar yoksa ve gizli deger varsa gonderilmez; basarida sahne yerel dosyaya doner', async () => {
  assert.equal(CI.enabled(), false);
  const calls = []; const fakeFetch = async (url, o) => { calls.push({ url, body: JSON.parse(o.body), key: o.headers['x-goog-api-key'] }); return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: Buffer.from('png').toString('base64') } }] } }] }) }; };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-'));
  assert.equal((await CI.generate('a city', path.join(dir, 'a.png'), { fetchImpl: fakeFetch, env: {} })).code, 'CLOUD_IMAGE_NO_KEY');
  const secret = ['Ab3xY9kLm2Qw8Rt5', 'Zp1Vn7Hs4Jd6Gf0Ck3', 'Bx8Mz2Nq5Wr9Ty1Ue4Io7Pa0Sd'].join('');   // sahte; parcali yazilir ki tarama takilmasin
  assert.equal((await CI.generate('city ' + secret, path.join(dir, 'b.png'), { fetchImpl: fakeFetch, env: { VERTEX_API_KEY: 'k' } })).code, 'CLOUD_IMAGE_SECRET_BLOCKED');
  assert.equal(calls.length, 0);
  const r = await CI.generate('a glowing city', path.join(dir, 'c.png'), { fetchImpl: fakeFetch, env: { VERTEX_API_KEY: 'k' } });
  assert.ok(r.ok); assert.equal(fs.readFileSync(r.file, 'utf8'), 'png'); assert.equal(calls[0].key, 'k'); assert.match(calls[0].url, /aiplatform/);
  assert.equal(calls[0].body.contents[0].parts.length, 1, 'yalniz tarif gider');
  // Kapaliyken is dokunulmaz; acikken en cok MAX sahne
  const job = { chapters: [{ scenes: [1, 2, 3].map(i => ({ say: 's' + i, visual: { type: 'ai_image', prompt: 'p' + i } })) }] };
  assert.equal((await CI.applyToLongJob(job, dir, { isOn: () => false })).used, 0);
  const prev = process.env.VERTEX_API_KEY; process.env.VERTEX_API_KEY = 'k';
  try { const res = await CI.applyToLongJob(job, dir, { isOn: () => true, gen: async (p, f) => ({ ok: true, file: f, provider: 'vertex' }) });
    assert.equal(res.used, CI.MAX); assert.deepEqual(job.chapters[0].scenes.map(s => s.visual.type), ['image', 'image', 'ai_image']); }
  finally { if (prev === undefined) delete process.env.VERTEX_API_KEY; else process.env.VERTEX_API_KEY = prev; }
});

test('bulut gorseli: Google hata verirse OpenRouter ucuncu kaynak; yalniz openrouter.ai adresinde; hepsi duserse kod doner', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-or-'));
  const env = { VERTEX_API_KEY: 'v', OPENAI_COMPAT_API_KEY: 'o', OPENAI_COMPAT_BASE_URL: 'https://openrouter.ai/api/v1' };
  assert.deepEqual(CI.endpoints(env).map(e => e.provider), ['vertex', 'openrouter']);
  assert.deepEqual(CI.endpoints({ ...env, OPENAI_COMPAT_BASE_URL: 'https://example.com/v1' }).map(e => e.provider), ['vertex'], 'baska uyumlu uca gorsel istegi gitmez');
  const calls = []; const png = Buffer.from('png').toString('base64');
  const fake = async (url, o) => { const b = JSON.parse(o.body); calls.push({ url, b, auth: o.headers.authorization });
    if (/aiplatform/.test(url)) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { images: [{ image_url: { url: 'data:image/png;base64,' + png } }] } }] }) }; };
  const r = await CI.generate('a glowing city', path.join(dir, 'a.png'), { fetchImpl: fake, env });
  assert.ok(r.ok); assert.equal(r.provider, 'openrouter'); assert.deepEqual(r.failed, ['vertex:CLOUD_IMAGE_HTTP_404']);
  assert.equal(fs.readFileSync(r.file, 'utf8'), 'png'); assert.equal(calls[1].auth, 'Bearer o'); assert.match(calls[1].url, /openrouter\.ai\/api\/v1\/chat\/completions$/);
  assert.equal(calls[1].b.messages.length, 1, 'yalniz tarif gider'); assert.equal(calls[1].b.model, CI.OR_MODEL);
  const down = async () => ({ ok: false, status: 500, json: async () => ({}) });
  const d = await CI.generate('a city', path.join(dir, 'b.png'), { fetchImpl: down, env });
  assert.equal(d.ok, false); assert.equal(d.code, 'CLOUD_IMAGE_HTTP_500'); assert.equal(d.failed.length, 2);
});

test('uzun video kart dengesi: duz baslik kartlari gorsele doner, bilgi kartlari ve ekran sahnesi kalir; kaynak yoksa dokunulmaz', () => {
  const sc = (type, extra = {}) => ({ say: 'I wrote the first lines of code late at night in my small office.', visual: { type, ...extra } });
  const scenes = [...Array(8)].map((_, i) => sc('title', { text: 'Card ' + i })).concat([sc('stat', { big: '49', small: 'days' }), sc('screen', { url: 'https://github.com/' })]);
  const sb = { title: 'T', chapters: [{ title: 'A', scenes }] };
  const p = VP.planLong(sb, { stock: true, image: true });
  const v = p.chapters[0].scenes.map(s => s.visual);
  assert.equal(p.visual_plan.counts.rebalanced, 5, '10 sahnenin %50si gorsel olmali');
  assert.equal(v.filter(x => x.type === 'title').length, 3);
  assert.equal(v[8].type, 'stat'); assert.equal(v[9].type, 'screen');
  for (const x of v.filter(x => ['stock', 'ai_image'].includes(x.type))) { assert.equal(x.overlay.type, 'title'); assert.match(x.overlay.text, /^Card /); if (x.type === 'stock') assert.ok(x.query, 'stok sahnesinin arama sozcugu olur'); }
  assert.equal(VP.planLong(sb, { stock: false, image: false }).visual_plan.counts.rebalanced, undefined);
  assert.equal(VP.planLong(sb, { stock: true, image: true }, { minVisualShare: 0 }).visual_plan.counts.rebalanced, undefined);
});

test('alinti karti tam cumle alir (cumle ortasinda kesilmez)', () => {
  const py = src('studio/longform.py');
  assert.match(py, /def quote_of\(say\)/); assert.match(py, /"type": "quote", "text": quote_of\(say\)/);
  assert.doesNotMatch(py, /"type": "quote", "text": " "\.join\(say\.split\(\)\[:20\]\)/);
});

test('bulut gorseli ayari yalniz yerel HUD\'dan degisir', () => {
  const e = require('../services/core/settings-catalog').ENTRIES.find(x => x.id === 'studio.cloudImages');
  assert.ok(e); assert.equal(e.can, 'hud');
});
