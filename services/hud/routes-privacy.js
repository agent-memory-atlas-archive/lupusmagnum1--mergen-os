// Mergen OS - Faz 8 route'lari: workspace namespace, surum yetenek manifestleri, Offline Survival, veri politikasi, yerel export, yerel skill paketleri.
// Tum POST'lar yalnizca yerel oturumda; namespace degisimi ve export acik onay basligi ister. Hicbir sey disari gonderilmez.
const path = require('path');
const HUD_DIR = path.resolve(__dirname, '..', '..', 'apps', 'hud');
const CONFIRM_WORKSPACE = 'WORKSPACE_CHANGE';
const CONFIRM_EXPORT = 'LOCAL_EXPORT';
const P = n => require('../privacy/' + n);

module.exports = function register(router) {
  const hud = router.hud;
  const safe = fn => async ctx => { try { await fn(ctx); } catch (e) { ctx.json(400, { error: e.message }); } };
  router
    .add('GET', '/privacy', ({ res }) => hud.file(res, path.join(HUD_DIR, 'privacy.html')))
    .add('GET', '/api/privacy/workspaces', safe(({ json }) => json(200, { active: P('workspaces').active(), ...P('workspaces').isolation() })))
    .add('POST', '/api/privacy/workspaces', safe(async ({ body, json }) => json(200, P('workspaces').create(await body()))), { local: true })
    .add('POST', '/api/privacy/workspaces/active', safe(async ({ req, body, json }) => {
      const b = await body(); if (req.headers['x-mergen-confirm'] !== CONFIRM_WORKSPACE) return json(428, { confirmRequired: CONFIRM_WORKSPACE, message: `Aktif namespace '${String(b.name).slice(0, 40)}' olacak. Hafiza ve ciktilar bu namespace altinda tutulur; yeniden baslatmadan sonra gecerli olur. Onayliyor musunuz?` });
      json(200, P('workspaces').setActive(String(b.name || '')));
    }), { local: true })
    .add('GET', '/api/privacy/editions', safe(({ json }) => json(200, { editions: P('entitlements').editions(), matrix: P('entitlements').matrix() })))
    .add('GET', '/api/privacy/offline', safe(({ json }) => json(200, { ...P('offline-survival').status(hud.services), deferredItems: P('offline-survival').deferred().slice(-50) })))
    .add('GET', '/api/privacy/policy', safe(({ json }) => json(200, P('data-policy').policy())))
    .add('POST', '/api/privacy/export', safe(async ({ req, body, json }) => {
      const b = await body(); if (b.dryRun) return json(200, P('data-policy').exportBundle(b, { dryRun: true }));
      if (req.headers['x-mergen-confirm'] !== CONFIRM_EXPORT) return json(428, { confirmRequired: CONFIRM_EXPORT, message: 'Redakte bir veri exportu YEREL olarak data/exports altina yazilacak. Gizli degerler dahil edilmez, hicbir yere gonderilmez. Onayliyor musunuz?' });
      json(200, P('data-policy').exportBundle(b));
    }), { local: true })
    .add('GET', '/api/privacy/packages', safe(({ json }) => json(200, { items: P('packager').list() })))
    .add('POST', '/api/privacy/packages', safe(async ({ body, json }) => { const b = await body(); json(200, P('packager').pack(String(b.name || ''), { dryRun: !!b.dryRun })); }), { local: true });
};
