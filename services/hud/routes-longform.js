// Mergen OS - F4 route'lari: uzun video hatti (olustur, baslat, render onayi, iptal, tekrar dene, detay).
// Degistiren her islem yalnizca bilgisayardaki HUD'den; render onayi ayrica onay penceresi ister.
const CONFIRM_RENDER = 'START_RENDER';

module.exports = function register(router) {
  const hud = router.hud;
  const P = () => { const x = hud.services.longformPipeline; if (!x) throw new Error('Uzun video hatti yuklenmedi.'); return x; };
  const safe = fn => async ctx => { try { await fn(ctx); } catch (e) { ctx.json(400, { error: e.message }); } };
  const id = m => Number(m[1]);

  router
    .add('GET', '/api/pipeline', safe(({ json }) => json(200, { jobs: P().list(), stages: require('../longform-pipeline').STAGES, niches: Object.entries(require('../longform').NICHES).map(([k, v]) => ({ key: k, label: v.label })) })))
    .add('GET', /^\/api\/pipeline\/(\d+)$/, safe(({ m, json }) => json(200, P().detail(id(m)))))
    .add('POST', '/api/pipeline', safe(async ({ body, json }) => json(200, P().create(await body()))), { local: true })
    .add('POST', /^\/api\/pipeline\/(\d+)\/start$/, safe(({ m, json }) => { const PF = require('../core/content-preflight'); const pf = PF.forVideo({ candidateId: 'pipeline:' + id(m), origin: 'manual', background: false, interactiveUserIntent: true }); if (pf.decision !== 'allowed') return json(409, PF.deferredReply(pf)); json(200, P().start(id(m), { preflight: pf })); }), { local: true })
    .add('POST', /^\/api\/pipeline\/(\d+)\/approve-render$/, safe(({ req, m, json }) => {
      if (req.headers['x-mergen-confirm'] !== CONFIRM_RENDER) { const e = P().estimate(P().get(id(m))); return json(428, { confirmRequired: CONFIRM_RENDER, message: `Render baslatilsin mi? Tahmini sure: ${e.renderMinutes ? e.renderMinutes + ' dk' : e.renderBasis}; gereken disk ~${e.needGB} GB (bos ${e.freeGB ?? '?'} GB). Bilgisayar bu surede yogun calisir. YouTube'a yukleme YAPILMAZ.` }); }
      const PF = require('../core/content-preflight'); const pf = PF.forVideo({ candidateId: 'pipeline:' + id(m), origin: 'manual', background: false, interactiveUserIntent: true }); if (pf.decision !== 'allowed') return json(409, PF.deferredReply(pf));
      json(200, P().approveRender(id(m), { preflight: pf }));
    }), { local: true })
    .add('POST', /^\/api\/pipeline\/(\d+)\/cancel$/, safe(({ m, json }) => json(200, P().cancel(id(m)))), { local: true })
    .add('POST', /^\/api\/pipeline\/(\d+)\/retry$/, safe(({ m, json }) => { const PF = require('../core/content-preflight'); const pf = PF.forVideo({ candidateId: 'pipeline:' + id(m), origin: 'manual', background: false, interactiveUserIntent: true }); if (pf.decision !== 'allowed') return json(409, PF.deferredReply(pf)); json(200, P().retry(id(m), { preflight: pf })); }), { local: true });
};
