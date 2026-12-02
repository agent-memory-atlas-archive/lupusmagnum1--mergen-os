// Mergen OS - Ayar katalogu route'lari (settings-catalog/1; docs/AYARLAR-SADELESTIRME-PLANI.md A1).
// Uc uc: eslesme (ust kutuya yazilani modelsiz tanir), katalog (tum ayarlar ve simdiki degerleri), degistirme (yalniz katalogdaki
// izinli degerler; ekran-yalniz ayarlar reddedilir). Hepsi yalniz bilgisayardaki HUD'den; gizli deger almaz, dondurmez.
const path = require('path');
const C = require('../core/settings-catalog');
const HUD_DIR = path.resolve(__dirname, '..', '..', 'apps', 'hud');
const langOf = url => (url.searchParams.get('lang') === 'tr' ? 'tr' : 'en');

module.exports = function register(router) {
  const hud = router.hud;
  router
    // U3 (docs/ARAYUZ-SADELESTIRME-PLANI.md §5): tek Ayarlar sayfasi; veri katalog ve baglanti ozeti uclarindan, degeri yine mevcut kod degistirir
    .add('GET', '/settings', ({ res }) => hud.file(res, path.join(HUD_DIR, 'settings.html')))
    .add('GET', '/api/settings/match', ({ url, json }) => {
      try { const m = C.match(String(url.searchParams.get('q') || '').slice(0, 200)); if (!m) return json(200, { match: null });        json(200, { match: { ...C.describe(C.byId(m.id), { services: hud.services }, langOf(url)), value: m.value, question: m.question } }); }
      catch (e) { json(200, { match: null }); }   // eslesme hatasi istegi Mergen'e birakir; kullaniciyi durdurmaz
    }, { local: true })
    // Sayfa kullanim raporu (plan A4 olcme): yalniz sayilar; System Hub sadelestirmesi bununla yapilir
    .add('POST', '/api/usage/hit', async ({ body, json }) => { let b = {}; try { b = (await body()) || {}; } catch (e) {} const U = require('../core/page-usage');
      json(200, { counted: b.setting ? U.hitSetting(String(b.setting)) : U.bump('pages', String(b.page || '')) }); }, { local: true })   // yalniz sayfa adi ya da ayar kimligi; yazilan metin gelmez
    .add('GET', '/api/usage/pages', ({ url, json }) => json(200, require('../core/page-usage').report({ days: Math.min(60, Math.max(1, Number(url.searchParams.get('days')) || 7)) })), { local: true })
    // Sesle gezinme (V3): HUD acik sayfayi bildirir ("bu sayfada ne var"); yalniz yol bicimi, bellekte tutulur
    .add('POST', '/api/nav/here', async ({ body, json }) => { let b = {}; try { b = (await body()) || {}; } catch (e) {} json(200, require('../operator/voice-nav').setHere(b.page)); }, { local: true })
    .add('GET', '/api/settings/catalog', ({ url, json }) => json(200, { version: C.VERSION, groups: C.catalog({ services: hud.services }, langOf(url)) }), { local: true })
    .add('POST', '/api/settings/set', async ({ body, json }) => {
      // confirmed: riskli ayarda (model, harcama tavanini yukseltmek) kullanici HUD onay penceresinde "evet" dedi
      const b = await body(); const r = C.apply(String((b && b.id) || ''), b ? b.value : undefined, { via: 'hud', services: hud.services, confirmed: !!(b && b.confirmed === true) });
      json(r.ok ? 200 : 400, r);
    }, { local: true });
};
