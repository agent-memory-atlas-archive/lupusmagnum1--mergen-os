// tests/companion-lang.test.js — Milestone M3 (Bölüm 10a): Nixy Dil İzolasyonu ve Sabitleme Doğrulaması
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../apps/hud/assets/hud-i18n');
const RC = require('../services/hud/routes-companion');
const HudRouter = require('../services/hud/router');
const { db } = require('../services/core/db');

test('apply(): sayfa yuklendiginde companion dilini /api/companion/lang uzerinden ezmez (fetch cagrilmaz)', () => {
  const origFetch = global.fetch;
  const calls = [];
  global.fetch = async (url, opts) => {
    calls.push({ url, opts });
    return { ok: true, json: async () => ({}) };
  };

  try {
    const attrs = {};
    const doc = {
      documentElement: {
        setAttribute: (k, v) => { attrs[k] = v; },
        getAttribute: (k) => attrs[k] || null
      },
      body: {
        nodeType: 1,
        hasAttribute: () => false,
        closest: () => null
      }
    };

    // apply() degisik dillerle calistirilir
    assert.equal(I.apply('ar', doc), 'ar');
    assert.equal(attrs.lang, 'ar');
    assert.equal(attrs.dir, 'rtl');
    assert.equal(calls.length, 0, 'apply("ar") fetch cagrisi yapmamalidir');

    assert.equal(I.apply('ja', doc), 'ja');
    assert.equal(attrs.lang, 'ja');
    assert.equal(attrs.dir, 'ltr');
    assert.equal(calls.length, 0, 'apply("ja") fetch cagrisi yapmamalidir');

    assert.equal(I.apply('en', doc), 'en');
    assert.equal(attrs.lang, 'en');
    assert.equal(calls.length, 0, 'apply("en") fetch cagrisi yapmamalidir');
  } finally {
    global.fetch = origFetch;
  }
});

test('setUserLang(): kullanici acikca dil sectiginde POST /api/companion/lang atar ve tercihi kaydeder', () => {
  const origFetch = global.fetch;
  const origStorage = global.localStorage;
  const calls = [];
  global.fetch = async (url, opts) => {
    calls.push({ url, opts });
    return { ok: true, json: async () => ({ ok: true, lang: JSON.parse(opts.body).lang }) };
  };

  const store = {};
  global.localStorage = {
    getItem: k => store[k] || null,
    setItem: (k, v) => { store[k] = String(v); }
  };

  try {
    const attrs = {};
    const doc = {
      documentElement: {
        setAttribute: (k, v) => { attrs[k] = v; },
        getAttribute: (k) => attrs[k] || null
      },
      body: {
        nodeType: 1,
        hasAttribute: () => false,
        closest: () => null
      }
    };

    // 1. Kullanici acikca Arapca secer
    const resAr = I.setUserLang('ar', doc);
    assert.equal(resAr, 'ar');
    assert.equal(I.current(), 'ar');
    assert.equal(attrs.lang, 'ar');
    assert.equal(attrs.dir, 'rtl');
    assert.equal(calls.length, 1, 'setUserLang bir kez fetch cagirmalidir');
    assert.equal(calls[0].url, '/api/companion/lang');
    assert.equal(calls[0].opts.method, 'POST');
    assert.deepEqual(JSON.parse(calls[0].opts.body), { lang: 'ar' });
    assert.ok(store['mergen.hud.prefs'] && store['mergen.hud.prefs'].includes('"lang":"ar"'), 'tercih localStorage icine yazilmalidir');

    // 2. Kullanici acikca Turkceye geri doner
    const resTr = I.setUserLang('tr', doc);
    assert.equal(resTr, 'tr');
    assert.equal(I.current(), 'tr');
    assert.equal(attrs.lang, 'tr');
    assert.equal(attrs.dir, 'ltr');
    assert.equal(calls.length, 2, 'setUserLang("tr") ikinci fetch cagirir');
    assert.equal(calls[1].url, '/api/companion/lang');
    assert.equal(calls[1].opts.method, 'POST');
    assert.deepEqual(JSON.parse(calls[1].opts.body), { lang: 'tr' });
    assert.ok(store['mergen.hud.prefs'] && store['mergen.hud.prefs'].includes('"lang":"tr"'));
  } finally {
    global.fetch = origFetch;
    if (origStorage !== undefined) global.localStorage = origStorage;
    else delete global.localStorage;
  }
});

test('GET ve POST /api/companion/lang: baslangicta ve test sonunda kesinlikle "tr"; apply() companion dilini bozmaz', async () => {
  const router = new HudRouter({
    json: (res, code, obj) => { res.statusCode = code; res.body = obj; },
    body: async (req) => req.body
  });
  RC(router);

  // 1. Baslangicta companion dili 'tr' olarak hazirlanir
  RC.setLang(null, 'tr');

  // 2. Baslangic durumu: GET /api/companion/lang cagrisi 'tr' doner
  let res = {};
  await router.handle({ method: 'GET' }, res, new URL('http://127.0.0.1/api/companion/lang'));
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.lang, 'tr', 'Baslangicta companion dili "tr" olmalidir');
  assert.ok(Array.isArray(res.body.langs) && res.body.langs.includes('tr'));

  // 3. Bir HUD sayfasinin DOM'da apply('ar') veya apply('en') calistirmasi companion dilini DEGISTIRMEZ
  const attrs = {};
  const doc = {
    documentElement: { setAttribute: (k, v) => { attrs[k] = v; } },
    body: { nodeType: 1, hasAttribute: () => false, closest: () => null }
  };
  I.apply('ar', doc);
  I.apply('en', doc);

  res = {};
  await router.handle({ method: 'GET' }, res, new URL('http://127.0.0.1/api/companion/lang'));
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.lang, 'tr', 'apply() sonrasi companion dili bozulmadan "tr" kalmalidir');

  // 4. Kullanici acikca ayarlar veya UI uzerinden dil degistirdiginde (POST /api/companion/lang) guncellenir
  res = {};
  await router.handle({ method: 'POST', body: { lang: 'de' } }, res, new URL('http://127.0.0.1/api/companion/lang'));
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.lang, 'de');
  assert.equal(RC.getLang(), 'de');

  // 5. Gecersiz dil reddedilir
  res = {};
  await router.handle({ method: 'POST', body: { lang: 'gecersiz_dil' } }, res, new URL('http://127.0.0.1/api/companion/lang'));
  assert.equal(res.statusCode, 400);

  // 6. Test sonunda dili kesinlikle "tr"ye geri al ve GET /api/companion/lang ile dogrula
  res = {};
  await router.handle({ method: 'POST', body: { lang: 'tr' } }, res, new URL('http://127.0.0.1/api/companion/lang'));
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.lang, 'tr');
  assert.equal(RC.getLang(), 'tr');

  // 7. Test bitiminde GET /api/companion/lang ciktisinin "tr" oldugu kesin olarak dogrulanir
  res = {};
  await router.handle({ method: 'GET' }, res, new URL('http://127.0.0.1/api/companion/lang'));
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.lang, 'tr', 'Test bitiminde GET /api/companion/lang ciktisi "tr" olmalidir');

  // 8. Veritabanindaki ops_state kaydini dogrudan SQL ile kontrol et
  const row = db.prepare("SELECT v FROM ops_state WHERE k='hud:lang'").get();
  assert.ok(row && row.v, 'ops_state icinde hud:lang kaydi bulunmalidir');
  const parsed = JSON.parse(row.v);
  assert.equal(parsed.lang, 'tr', 'Veritabaninda hud:lang degeri kesinlikle "tr" olmalidir');
});
