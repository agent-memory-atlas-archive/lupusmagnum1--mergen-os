// Mergen OS — System Modules & Sidecar Supervisor routes
'use strict';

module.exports = function register(router) {
  const hud = router.hud;
  router
    .add('GET', '/api/system/modules', ({ json }) => {
      const M = require('../core/modules');
      json(200, { ok: true, ...M.getConfig(), profiles: M.PROFILES, catalog: M.MODULE_META });
    })
    .add('POST', '/api/system/modules', async ({ body, json }) => {
      const M = require('../core/modules');
      const b = (await body()) || {};
      const saved = M.saveConfig(b);
      if (b.seedDemo && saved.modules && saved.modules.b2b_export) {
        try {
          const biz = require('../business');
          if (biz && biz.store && typeof biz.store.seedDemoCompany === 'function') biz.store.seedDemoCompany();
        } catch (_) {}
      }
      json(200, { ok: true, ...saved, profiles: M.PROFILES, catalog: M.MODULE_META });
    }, { local: true })
    .add('GET', '/api/system/sidecars', ({ json }) => {
      const { supervisor } = require('../core/sidecar-supervisor');
      try {
        const comp = hud.services && hud.services.companion;
        if (comp && typeof comp.status === 'function') {
          const cs = comp.status();
          supervisor.report('companion', {
            status: cs.running ? 'running' : (cs.state === 'failed' ? 'crashed' : cs.state || 'stopped'),
            restarts: cs.restarts || 0,
            lastError: cs.lastError || null,
            startedAt: cs.startedAt || null,
          });
        }
      } catch (_) {}
      json(200, supervisor.status());
    })
    .add('GET', '/api/system/memory/status', ({ json }) => {
      const UM = require('../core/unified-memory');
      json(200, UM.status());
    })
    .add('GET', '/api/system/memory/search', ({ url, json }) => {
      const UM = require('../core/unified-memory');
      const q = String(url.searchParams.get('q') || '').trim();
      if (!q) return json(400, { ok: false, error: 'q parametresi gerekli' });
      const limit = Math.max(1, Math.min(30, Number(url.searchParams.get('limit')) || 8));
      const typesRaw = String(url.searchParams.get('types') || '').trim();
      const sourceTypes = typesRaw ? typesRaw.split(',').map(s => s.trim()).filter(Boolean) : null;
      const results = UM.search(q, { limit, sourceTypes }).map(h => ({
        id: h.id, sourceType: h.sourceType, sourceKey: h.sourceKey,
        title: h.title, snippet: h.snippet, score: h.score,
        sourceTs: h.sourceTs, matchedBy: h.matchedBy,
      }));
      json(200, { ok: true, query: q, count: results.length, results });
    })
    .add('POST', '/api/system/memory/sync', async ({ body, json }) => {
      const UM = require('../core/unified-memory');
      const b = (await body()) || {};
      const res = UM.syncAll({ force: !!b.force });
      json(200, { ...res, status: UM.status() });
    }, { local: true })
    .add('GET', '/api/system/promo-autopublish', ({ json }) => {
      const SA = require('../core/standing-approvals');
      json(200, { ok: true, ...SA.getSocialPromo(), supportedPlatforms: Object.keys(SA.PROMO_PLATFORMS) });
    })
    .add('POST', '/api/system/promo-autopublish', async ({ body, json }) => {
      const SA = require('../core/standing-approvals');
      const b = (await body()) || {};
      const saved = SA.setSocialPromo(b);
      json(200, { ok: true, ...saved, supportedPlatforms: Object.keys(SA.PROMO_PLATFORMS) });
    }, { local: true });
};
