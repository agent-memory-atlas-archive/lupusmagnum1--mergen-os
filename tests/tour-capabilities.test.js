// Tour ve Capabilities HUD sayfalari testleri:
// 1. Tour: En cok 8 durak, her durakta tek net aciklama ve gecerli HUD sayfasina giden Goster (Show) butonu.
// 2. Capabilities: 5 ana kategori (Gunluk, Uretim, Guvenlik, Bilgisayar & Telefon, Gelistirici), 25 Ekim 2026 sonrasi yetenekler.
// 3. i18n 12 dil destegi ve HUD guvenlik kurallari (GET-only, token uyumu).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const I = require('../apps/hud/assets/hud-i18n.js');

const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('tour.html: en cok 8 durak, her durakta aciklama ve gecerli rotaya giden Goster butonu', () => {
  const page = src('apps/hud/tour.html');

  // Script icerisindeki STOPS tanimini kontrol et
  const stopsMatch = page.match(/const\s+STOPS\s*=\s*(\[[\s\S]*?\]);/);
  assert.ok(stopsMatch, 'STOPS dizisi tour.html icerisinde tanimli olmali');

  const stopsCode = stopsMatch[1];
  const stops = new Function(`return ${stopsCode}`)();

  assert.ok(Array.isArray(stops), 'STOPS bir dizi olmali');
  assert.ok(stops.length > 0 && stops.length <= 8, `Durak sayisi 1-8 arasinda olmali (mevcut: ${stops.length})`);
  assert.equal(stops.length, 8, 'Tam olarak 8 durak hedeflendi');

  const EXPECTED_TITLES = [
    'Welcome to Mergen',
    'Core & Chat',
    'Approvals',
    'Nixy',
    'Video Studio',
    'Mergen Vault',
    'Daily Receipt',
    'Guided Companion'
  ];

  const EXPECTED_ROUTES = [
    '/welcome',
    '/',
    '/approvals',
    '/remote',
    '/longform',
    '/accounts',
    '/receipt',
    '/integrations'
  ];

  stops.forEach((stop, idx) => {
    assert.equal(stop.title, EXPECTED_TITLES[idx], `Durak ${idx + 1} basligi ${EXPECTED_TITLES[idx]} olmali`);
    assert.ok(stop.desc && stop.desc.length > 10, `Durak ${idx + 1} aciklamasi bulunmali`);
    assert.equal(stop.route, EXPECTED_ROUTES[idx], `Durak ${idx + 1} rotasi ${EXPECTED_ROUTES[idx]} olmali`);
    assert.ok(stop.route.startsWith('/'), `Durak ${idx + 1} gecerli bir kok rotaya isaret etmeli`);
  });

  // HTML render butonlarinin ve Goster/Show eyleminin varligi
  assert.ok(page.includes('id="showBtn"'), 'Goster butonu id="showBtn" bulunmali');
  assert.ok(page.includes('data-route='), 'Goster butonu data-route niteligi tasimali');
  assert.ok(page.includes("T('Show')") || page.includes('T("Show")'), 'Goster butonu i18n Show anahtarini kullanmali');

  // Tema tokenleri: sert kodlanmis hex renkler yerine semantik CSS degiskenleri
  assert.doesNotMatch(page, /color:\s*#[0-9a-fA-F]{3,6}/, 'Sert kodlanmis hex renk icermemeli');
  assert.ok(page.includes('var(--s-'), 'Semantik tema tokenleri kullanilmali');
});

test('capabilities.html: 5 ana kategori ve 25 Ekim 2026 sonrasi yetenekler', () => {
  const page = src('apps/hud/capabilities.html');

  // Script icerisindeki CATEGORIES tanimini kontrol et
  const catMatch = page.match(/const\s+CATEGORIES\s*=\s*(\[[\s\S]*?\]);\s*const/);
  assert.ok(catMatch, 'CATEGORIES dizisi capabilities.html icerisinde tanimli olmali');

  const categories = new Function(`return ${catMatch[1]}`)();
  assert.equal(categories.length, 5, 'Tam olarak 5 kategori olmali');

  // 5 ana kategorinin varligi
  const EXPECTED_CATEGORIES = [
    'Daily',
    'Creation & Production',
    'Security & Sovereignty',
    'PC & Mobile',
    'Developer & Automation'
  ];

  assert.deepEqual(categories.map(c => c.name), EXPECTED_CATEGORIES, '5 ana kategori sirasi ve isimleri eslesmeli');

  // 25 Ekim 2026 sonrasi eklenen kilit yeteneklerin CATEGORIES icindeki varligi
  const allItemNames = categories.flatMap(c => c.items.map(i => i.name));
  const EXPECTED_CAPABILITIES = [
    'Daily receipt & undo',
    'Media controller',
    'Windows notifications',
    'Currency converter & price watch',
    'Deadlines & reminders',
    'Long & short video studio',
    'Image generation & gallery',
    'Social media & channel drafts',
    'Product & idea factory',
    'Mergen vault & password tracking',
    'Plan approval & permissions',
    'Kill switch & security shield',
    'Migration pack & secure backup',
    'Multi-tier LLM & budget guardrails',
    'Screen companion Nixy & program tutor',
    'Voice & 12-language onboarding',
    'Guided companion',
    'Phone approvals & Mobile HUD',
    'Controlled PC use',
    'Mergen Code & developer terminal',
    'External code agents',
    'Job lanes & queue management',
    'Fixed-step workflows',
    'Signed store & skill platform',
    'Signed updates & health scan'
  ];

  EXPECTED_CAPABILITIES.forEach(cap => {
    assert.ok(allItemNames.includes(cap), `Yetenek "${cap}" CATEGORIES icinde bulunmali`);
  });

  // Guvenlik ve HUD sozlesmeleri (capability-matrix.test.js ile tam uyumlu)
  assert.doesNotMatch(page, /method\s*:|<button|<form|setInterval/, 'capabilities.html buton/form/setInterval icermemeli');
  assert.equal((page.match(/fetch\(/g) || []).length, 1, 'Sadece 1 adet fetch(/api/capabilities) olmali');
  assert.ok(page.includes('T(r.name)'), 'Matris satirlari T(r.name) ile i18n desteklemeli');
  assert.ok(page.includes('T(cat.name)'), 'Kategori basliklari T(cat.name) ile i18n desteklemeli');
  assert.ok(page.includes('T(item.name)'), 'Yetenek basliklari T(item.name) ile i18n desteklemeli');
});

test('hud-i18n.js: 12 dilde tour ve capabilities anahtarlari eksiksiz', () => {
  const REQUIRED_LANGS = ['en', 'tr', 'es', 'fr', 'de', 'it', 'pt', 'ru', 'ar', 'ja', 'ko', 'zh-CN'];
  assert.deepEqual(I.LANGS, REQUIRED_LANGS, 'Desteklenen 12 dil eksiksiz olmali');

  const KEYS = [
    'Tour',
    'Show',
    'Welcome to Mergen',
    'Core & Chat',
    'Approvals',
    'Nixy',
    'Video Studio',
    'Mergen Vault',
    'Daily Receipt',
    'Guided Companion',
    'Daily',
    'Creation & Production',
    'Security & Sovereignty',
    'PC & Mobile',
    'Developer & Automation',
    'Daily receipt & undo',
    'Media controller',
    'Windows notifications',
    'Currency converter & price watch',
    'Deadlines & reminders',
    'Long & short video studio',
    'Image generation & gallery',
    'Social media & channel drafts',
    'Product & idea factory',
    'Mergen vault & password tracking',
    'Plan approval & permissions',
    'Kill switch & security shield',
    'Migration pack & secure backup',
    'Multi-tier LLM & budget guardrails',
    'Screen companion Nixy & program tutor',
    'Voice & 12-language onboarding',
    'Phone approvals & Mobile HUD',
    'Controlled PC use',
    'Mergen Code & developer terminal',
    'External code agents',
    'Job lanes & queue management',
    'Fixed-step workflows',
    'Signed store & skill platform',
    'Signed updates & health scan'
  ];

  KEYS.forEach(key => {
    REQUIRED_LANGS.forEach(lang => {
      const translated = I.t(key, lang);
      assert.ok(translated && translated.length > 0, `"${key}" anahtari "${lang}" dilinde bos olamaz`);
      if (lang === 'tr') {
        assert.notEqual(translated, '', `"${key}" tr dilinde bos olamaz`);
      }
    });
  });
});
