// Mergen OS - Faz 2 route'lari: "Mergen Ne Biliyor?", zaman cizelgesi, duzeltme/unutma/karantina, veri sinirlari, baglam hata ayiklama.
const path = require('path');
const HUD_DIR = path.resolve(__dirname, '..', '..', 'apps', 'hud');

module.exports = function register(router) {
  const hud = router.hud;
  const M = () => { const x = hud.services.mind; if (!x) throw new Error('Baglamsal zihin yuklenmedi.'); return x; };
  const safe = fn => async ctx => { try { await fn(ctx); } catch (e) { ctx.json(400, { error: e.message }); } };
  const id = m => Number(m[1]);
  router
    .add('GET', '/mind', ({ res }) => hud.file(res, path.join(HUD_DIR, 'mind.html')))
    // Uzak (telefon) oturumda hassas ogeler gosterilmez
    .add('GET', '/api/mind/knows', safe(({ req, url, json }) => json(200, M().knows({ includeSensitive: !req.hudRemote && url.searchParams.get('sensitive') === '1' }))))
    .add('GET', '/api/mind/timeline', safe(({ url, json }) => json(200, M().timeline({ from: url.searchParams.get('from') || '0000', to: url.searchParams.get('to') || '9999', asOf: url.searchParams.get('asOf') || null }))))
    .add('GET', '/api/mind/boundaries', safe(({ json }) => json(200, M().boundaries())))
    .add('GET', '/api/mind/quarantine', safe(({ json }) => json(200, M().quarantine.list({}))))
    .add('POST', '/api/mind/debug', safe(async ({ body, json }) => { const b = await body(); const d = M().debug(String(b.query || '').slice(0, 2000), { cloud: b.cloud !== false }); json(200, d); }), { local: true })
    .add('POST', '/api/mind/remember', safe(async ({ body, json }) => { const b = await body(); json(200, M().remember({ content: b.content, type: b.type || 'semantic', key: b.key || null, sourceKind: 'user', userConfirmed: true, tags: b.tags || '' })); }), { local: true })
    .add('POST', /^\/api\/mind\/(\d+)\/confirm$/, safe(({ m, json }) => json(200, M().confirm(id(m)))), { local: true })
    .add('POST', /^\/api\/mind\/(\d+)\/correct$/, safe(async ({ m, body, json }) => json(200, M().correct(id(m), (await body()).content))), { local: true })
    .add('POST', /^\/api\/mind\/(\d+)\/forget$/, safe(async ({ m, body, json }) => json(200, M().forget(id(m), (await body()).reason || 'kullanici istegi'))))
    .add('POST', /^\/api\/mind\/(\d+)\/purge$/, safe(({ m, json }) => {
      if (!hud.agent || !hud.agent.requestApproval) throw new Error('Onay kuyrugu hazir degil.');
      const a = hud.agent.requestApproval('context_purge_step1', { id: id(m), reason: `Hafiza #${id(m)} KALICI silme (1/2)` }, 'hud'); json(200, { approvalId: a.id, note: 'Iki ayri onay gerekir.' });
    }), { local: true })
    .add('POST', /^\/api\/mind\/quarantine\/(\d+)\/release$/, safe(({ m, json }) => json(200, M().quarantine.release(id(m)))), { local: true })
    .add('POST', /^\/api\/mind\/quarantine\/(\d+)\/reject$/, safe(({ m, json }) => json(200, M().quarantine.reject(id(m)))), { local: true })
    .add('GET', '/api/mind/summary', safe(({ json }) => json(200, { text: M().memorySummary(), due: M().maintenanceDue() })))
    .add('POST', '/api/mind/maintenance', safe(({ json }) => json(200, M().maintain())), { local: true })
    .add('POST', '/api/mind/retention/apply', safe(({ json }) => json(200, M().applyRetention())), { local: true });
};
