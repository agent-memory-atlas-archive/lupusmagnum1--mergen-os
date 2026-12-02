// Ayar katalogu (settings-catalog/1, plan A1): modelsiz yerel eslesme, izinli deger denetimi, ekran-yalniz ayarlar, arac ve HUD baglantisi.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const C = require('../services/core/settings-catalog');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('yerel eslesme: kisa ayar cumleleri dogru ayara ve degere gider', () => {
  const cases = [
    ['koyu tema', 'hud.theme', 'dark'], ['Temayı açık yap', 'hud.theme', 'light'], ['koyu moda geç', 'hud.theme', 'dark'],
    ['odak modunu aç', 'ops.focus', 'focus'], ['odak modunu kapat', 'ops.focus', 'normal'], ['gece modu', 'ops.focus', 'night'],
    ['sessiz saatleri kapat', 'ops.quiet_hours', false], ['sadece yerel modu aç', 'safety.local_only', true],
    ['geliştirici görünümü', 'hud.view', 'developer'], ['sık yoğunluk', 'hud.density', 'dense'], ['animasyonları azalt', 'hud.motion', 'reduced'],
    ['kill switch kapat', 'safety.kill_switch', false],
  ];
  for (const [t, id, v] of cases) { const m = C.match(t); assert.ok(m, t); assert.equal(m.id, id, t); assert.equal(m.value, v, t); }
  assert.equal(C.match('yoğunluk').value, undefined, 'ifadenin kendi sozcugu deger sayilmaz');
  assert.equal(C.match('tema ayarları').id, 'hud.theme', 'dizin en son secenek');
  assert.equal(C.match('ayarlar').id, 'settings.index');
});

test('yerel eslesme: is istekleri ve baglama komutlari Mergen\'e birakilir; durum yalniz soruda yanitlanir', () => {
  for (const t of ['telegram botunu bağla', 'YouTube kanalımı bağla', 'YouTube da şarkı çal', 'bugün hava nasıl', 'harcama raporu hazırla ve bana gönder',
    'odak modunu aç ve sabah özetimi hazırlayıp bana telegramdan gönder']) assert.equal(C.match(t), null, t);
  const q = C.match('Telegram bağlı mı?'); assert.equal(q.id, 'connection.telegram'); assert.equal(q.question, true);
  assert.equal(C.match('koyu tema mı daha iyi?').value, undefined, 'soru degistirmez');
});

test('degistirme: yalniz izinli degerler; ekran-yalniz ayarlar aractan ve HUD\'dan reddedilir', () => {
  assert.equal(C.apply('hud.theme', 'mor').error, 'INVALID_VALUE');
  assert.equal(C.apply('yok.boyle', true).error, 'UNKNOWN_SETTING');
  assert.equal(C.apply('cost.status', true).error, 'INVALID_VALUE');
  // kill switch: kapatmak hicbir yoldan olmaz (yalniz kendi dugmesi); yerel modu kapatmak yalniz kullanicinin HUD istegiyle
  assert.equal(C.apply('safety.kill_switch', false, { via: 'tool' }).error, 'SCREEN_ONLY');
  assert.equal(C.apply('safety.kill_switch', false, { via: 'hud' }).error, 'SCREEN_ONLY');
  assert.equal(C.apply('safety.local_only', false, { via: 'tool' }).error, 'SCREEN_ONLY');
  const G = require('../services/core/guard');
  assert.equal(C.apply('safety.local_only', 'true', { via: 'tool' }).ok, true, 'metin true kabul edilir'); assert.equal(G.localOnly(), true);
  assert.equal(C.apply('safety.local_only', false, { via: 'hud' }).ok, true); assert.equal(G.localOnly(), false);
  const qh = C.apply('ops.quiet_hours', true, { via: 'tool' }); assert.equal(qh.ok, true); assert.equal(require('../services/operator/quiet-hours').get().enabled, true);
  const ops = { _m: 'normal', mode() { return { name: this._m }; }, setMode(n) { this._m = n; } };
  const f = C.apply('ops.focus', 'focus', { via: 'tool', services: { ops } }); assert.equal(f.ok, true); assert.equal(f.before, 'normal'); assert.equal(ops._m, 'focus');
});

test('HUD tercihi aractan degisince olay yayilir; kart ozeti gizli deger icermez', () => {
  const G = require('../services/core/guard'); const seen = []; const old = G.eventBus; G.eventBus = { emit: (e, d) => seen.push([e, d]) };
  try { assert.equal(C.apply('hud.theme', 'light', { via: 'tool' }).ok, true); } finally { G.eventBus = old; }
  assert.deepEqual(seen, [['hud:pref', { key: 'theme', value: 'light' }]]);
  process.env.TELEGRAM_BOT_TOKEN = 'cok-gizli-deger-123';
  try { const all = JSON.stringify(C.catalog({ services: {} }, 'tr')); assert.ok(!all.includes('cok-gizli-deger-123')); assert.match(all, /Telegram/); }
  finally { delete process.env.TELEGRAM_BOT_TOKEN; }
  const out = JSON.parse(C.TOOLS[0].run({ action: 'find', query: 'koyu tema' }, { services: {} })); assert.equal(out.match.id, 'hud.theme'); assert.equal(out.suggestedValue, 'dark');
});

test('kablolama: arac kayitli ve Mergen\'e atanmis; route yalniz yerel; HUD ust kutusu yerel eslesmeyi once dener', () => {
  const risk = require('../services/core/tools').byName.settings.risk; assert.equal(typeof risk, 'function', 'risk cagriya gore (V1)');
  assert.equal(risk({}, { action: 'find', query: 'tema' }), 'internal'); assert.equal(risk({}, { action: 'set', id: 'hud.theme', value: 'dark' }), 'internal');
  assert.equal(risk({}, { action: 'set', id: 'llm.default', value: 'gemini' }), 'write', 'model degistirmek onay kuyruguna gider');
  assert.ok(require('../services/crew').ORCHESTRATOR_TOOLS.includes('settings'));
  const r = src('services/hud/routes-settings.js'); assert.equal((r.match(/\{ local: true \}/g) || []).length, 6, 'eslesme, kullanim sayaci ve raporu, katalog, degistirme, acik sayfa (V3): hepsi yerel');
  assert.match(src('services/hud-server.js'), /'revenue', 'settings', 'voice-pack'/); assert.match(src('services/hud-server.js'), /STREAM_EVENTS = \[[^\]]*'hud:pref'[^\]]*\]/);
  const idx = src('apps/hud/index.html'); assert.match(idx, /MergenSettings\.tryLocal\(text\)/); assert.match(idx, /assets\/hud-settings\.js/);
  assert.match(src('apps/hud/assets/hud-vnext.js'), /ev === 'hud:pref'/);
  const hs = src('apps/hud/assets/hud-settings.js'); assert.doesNotMatch(hs, /#[0-9a-fA-F]{3,6}\b/, 'sabit renk yok');
});

// ---- V1 (2026-10-24, docs/ARAYUZ-SADELESTIRME-PLANI.md §10): ayar katalogu butun kullanici ayarlarina; sesle de yonetilir
test('V1 eslesme: model, harcama tavani, centik, ses, dil ve sayfalar; diger dillerde de', () => {
  const cases = [
    ['Hey Mergen, varsayılan modeli Gemini yap', 'llm.default', 'gemini'], ['claude modeline geç', 'llm.default', 'anthropic'],
    ['harcama tavanı günlük 2 dolar', 'cost.limit', 'llm-daily:2'], ['aylık bütçe 20 dolar olsun', 'cost.limit', 'llm-monthly:20'], ['weekly budget 5', 'cost.limit', 'llm-weekly:5'],
    ['çentiği kapat', 'companion.enabled', false], ['notch on', 'companion.enabled', true], ['yanıt sesi kadın 2', 'voice.style', 'F2'], ['yanıt sesini değiştir', 'voice.style', undefined],
    ['dili türkçe yap', 'hud.lang', 'tr'], ['language español', 'hud.lang', 'es'], ['язык русский', 'hud.lang', 'ru'], ['言語を日本語に', 'hud.lang', 'ja'],
    ['thème sombre', 'hud.theme', 'dark'], ['hafızayı aç', 'page.mind', undefined], ['mağaza', 'page.store', undefined], ['güvenilir uygulamalar', 'page.permissions', undefined],
  ];
  for (const [t, id, v] of cases) { const m = C.match(t); assert.ok(m, t); assert.equal(m.id, id, t); assert.equal(m.value, v, t); }
  assert.equal(C.match('Telegram bağlı mı').id, 'connection.telegram');
  assert.equal(C.match('harcama tavanı ne?').question, true); assert.equal(C.match('harcama ne kadar?').id, 'cost.status');
  for (const t of ['bunu hafızana kaydet', 'beni tanı', 'otomasyon kur haftalık rapor', 'mağazadan bir skill bul ve kur']) assert.equal(C.match(t), null, t + ' Mergen\'e gider');
});

test('V1 riskli ayarlar: model ve harcama tavanini yukseltmek HUD\'da onay penceresi, aracta onay kuyrugu; dusurmek serbest', () => {
  const MP = require('../services/core/model-policy'); const CG = require('../services/operator/cost-guard');
  const old = process.env.GEMINI_API_KEY; process.env.GEMINI_API_KEY = 'test-anahtari';
  try {
    assert.equal(C.apply('llm.default', 'anthropic', { via: 'hud' }).error, 'NOT_CONFIGURED', 'anahtari girilmemis model secilemez');
    assert.equal(C.apply('llm.default', 'gemini', { via: 'tool' }).error, 'NEEDS_APPROVAL');
    const h = C.apply('llm.default', 'gemini', { via: 'hud' }); assert.equal(h.error, 'NEEDS_CONFIRM'); assert.match(h.summary.tr, /Varsayılan dil modeli: Google Gemini/);
    const ok = C.apply('llm.default', 'gemini', { via: 'hud', confirmed: true }); assert.equal(ok.ok, true); assert.equal(MP.selection().default.provider, 'gemini');
    assert.ok(C.describe(C.byId('llm.default'), {}, 'tr').options.every(o => o.value !== 'anthropic'), 'secenekler yalniz hazir modeller');
    const run = (a, c) => JSON.parse(C.TOOLS[0].run(a, c || {}));
    assert.equal(run({ action: 'set', id: 'llm.default', value: 'gemini' }, { approved: true }).ok, true, 'onay kuyrugundan gelince uygulanir');
  } finally { if (old === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = old; try { MP.clearSelection(); } catch (e) {} }
  CG.setBudget('llm-daily', 1);
  const down = C.apply('cost.limit', '0.5', { via: 'tool' }); assert.equal(down.ok, true, 'dusurmek serbest'); assert.equal(down.before, 'llm-daily:1'); assert.equal(down.labels.tr, 'Günlük $0.5');
  assert.equal(C.apply('cost.limit', 'llm-daily:3', { via: 'tool' }).error, 'NEEDS_APPROVAL', 'yukseltmek onayli');
  assert.equal(require('../services/core/tools').byName.settings.risk({}, { action: 'set', id: 'cost.limit', value: '3' }), 'write');
  assert.equal(require('../services/core/tools').byName.settings.risk({}, { action: 'set', id: 'cost.limit', value: '0.2' }), 'internal');
  assert.equal(C.apply('cost.limit', 'llm-daily:3', { via: 'tool', approved: true }).ok, true); assert.equal(CG.budgets().find(b => b.scope === 'llm-daily').limit_usd, 3);
  assert.equal(C.apply('cost.limit', 'llm-daily:5000', { via: 'hud', confirmed: true }).error, 'INVALID_VALUE', 'ust sinir 1000 $');
  assert.equal(C.apply('cost.limit', 'cok', { via: 'hud' }).error, 'INVALID_VALUE');
});

test('V1 diger ayarlar: centik mevcut calisma zamanindan, dil HUD tercihi, ses yalniz kuruluysa; kill switch kurali degismedi', () => {
  const comp = { on: true, enabled() { return this.on; }, setEnabled(v) { this.on = v; return Promise.resolve(); } };
  const r = C.apply('companion.enabled', 'false', { via: 'tool', services: { companion: comp } }); assert.equal(r.ok, true); assert.equal(comp.on, false); assert.equal(r.before, true);
  assert.equal(C.apply('hud.lang', 'tr', { via: 'hud' }).client.pref, 'lang'); assert.equal(C.apply('hud.lang', 'xx').error, 'INVALID_VALUE');
  const v = C.apply('voice.style', 'F2', { via: 'hud' }); assert.ok(v.ok || v.error === 'NOT_INSTALLED', JSON.stringify(v));
  assert.equal(C.apply('safety.kill_switch', false, { via: 'hud', confirmed: true }).error, 'SCREEN_ONLY', 'onay bayragi ekran-yalniz kurali asmaz');
  for (const e of C.ENTRIES) if (!e.connection) { assert.ok(e.label && e.label.tr && e.label.en, e.id + ' etiket'); assert.ok(e.words.length, e.id); }
});

test('V1 kapsam: tepsideki her ayar sayfasi katalogda; HUD riskli ayari onaylatir ve sesle soruldugunda karti okur', () => {
  const idx = src('apps/hud/index.html'); const sys = idx.slice(idx.indexOf('>SYSTEM<'), idx.indexOf('</ul>', idx.indexOf('>SYSTEM<')));
  const pages = [...sys.matchAll(/<a href="(\/[a-z-]+)" data-sheet=/g)].map(m => m[1]); assert.ok(pages.length >= 20);
  const gos = new Set(C.ENTRIES.map(e => e.go)); for (const p of pages) assert.ok(gos.has(p), p + ' katalogda');
  const hs = src('apps/hud/assets/hud-settings.js'); assert.match(hs, /error !== 'NEEDS_CONFIRM'/); assert.match(hs, /confirmed: confirmed === true/); assert.match(hs, /__mergenMicTake/);
  const vt = src('apps/hud/assets/hud-voice-tr.js'); assert.match(vt, /win\.__mergenMicTake = function/); assert.match(vt, /win\.__mergenSpeak = function/);
  assert.match(src('services/hud/routes-settings.js'), /confirmed: !!\(b && b\.confirmed === true\)/);
  // Ana betik IIFE icinde: kartin kullandigi islevler pencereye acik olmali (yoksa kart sessizce hic gorunmez; 2026-10-24 canlida bulundu)
  assert.match(idx, /window\.addMsg = addMsg; window\.openDrawer = openDrawer;/); assert.match(idx, /window\.VR\s*=|function VR\(/);
});

require('node:test')('2026-11-11 canli tur 3: "yaşadığım şehri X olarak ayarla" sehir ayarina eslesir', () => {
  const assert = require('node:assert'); const S = require('../services/core/settings-catalog');
  assert.deepEqual(S.match('yaşadığım şehri Denizli olarak ayarla'), { id: 'profile.city', value: 'Denizli', question: false });
  assert.equal(S.match('yaşadığım yeri İzmir yap').value, 'İzmir');
});
