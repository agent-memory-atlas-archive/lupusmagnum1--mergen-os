// Mergen OS - Revenue Engine v1 route'lari: Revenue Launch (YALNIZ GET, salt-okunur).
// POST/PUT/DELETE ucu YOKTUR: listeleme, checkout, odeme, yayin, e-posta, gonderi, baglanti veya onay istegi baslatilamaz.
// Uclar depodaki surumlu kaynagi okur ve bellekte derler; DB, onay kuyrugu, ag, LLM veya dosya yazimi yoktur.
const path = require('path');
const HUD_DIR = path.resolve(__dirname, '..', '..', 'apps', 'hud');
const L = () => require('../revenue/launch');

module.exports = function register(router) {
  const hud = router.hud;
  const safe = fn => async ctx => { try { await fn(ctx); } catch (e) { ctx.json(400, { error: String(e.code || 'REVENUE_LAUNCH_UNAVAILABLE') }); } };
  router
    .add('GET', '/launch', ({ res }) => hud.file(res, path.join(HUD_DIR, 'revenue-launch.html')))
    .add('GET', '/api/revenue-launch/status', safe(({ json }) => json(200, L().status())))
    .add('GET', '/api/revenue-launch/manifest', safe(({ json }) => json(200, L().manifest())))
    .add('GET', '/api/revenue-launch/marketing', safe(({ json }) => json(200, L().marketing())))
    .add('GET', '/api/revenue-launch/drafts', safe(({ json }) => json(200, L().drafts())))
    .add('GET', '/api/revenue-launch/connections', safe(({ json }) => json(200, L().connections())));
};
