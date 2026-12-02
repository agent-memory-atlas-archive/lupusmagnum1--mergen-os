// Mergen OS - Faz 6 route'lari: Developer & Ops Copilot (Repo Guardian, Release Readiness Gate, Runbook Library, salt-okunur tani).
// Tumu GET/salt-okunur: otomatik duzeltme, paket guncelleme, migration, deploy veya kabuk komutu yoktur.
const path = require('path');
const HUD_DIR = path.resolve(__dirname, '..', '..', 'apps', 'hud');
const D = n => require('../devops/' + n);

async function readiness(hud) {
  let ts = null; try { ts = await require('../tailscale').status(hud.port); } catch (e) {}
  let drift = []; try { drift = require('../core/config-drift').check({ services: hud.services, tailscale: ts }); } catch (e) {}
  const repo = D('repo-guardian').report();
  return { repo, drift, gate: D('release-gate').evaluate({ repo, drift, restartPending: true }) };
}

module.exports = function register(router) {
  const hud = router.hud;
  const safe = fn => async ctx => { try { await fn(ctx); } catch (e) { ctx.json(400, { error: e.message }); } };
  router
    .add('GET', '/devops', ({ res }) => hud.file(res, path.join(HUD_DIR, 'devops.html')))
    .add('GET', '/api/devops/repo', safe(({ json }) => json(200, D('repo-guardian').report())), { local: true })
    .add('GET', '/api/devops/release', safe(async ({ json }) => { const r = await readiness(hud); json(200, { gate: r.gate, drift: r.drift }); }), { local: true })
    .add('GET', '/api/devops/diagnostics', safe(({ json }) => json(200, D('diagnostics').report())), { local: true })
    .add('GET', '/api/devops/runbooks', safe(({ json }) => json(200, { items: D('runbooks').list() })))
    .add('GET', '/api/devops/nightly', safe(({ json }) => json(200, require('../self-dev').nightlyDigest())), { local: true })
    .add('GET', /^\/api\/devops\/runbooks\/([\w.:%+-]+)$/, safe(({ m, json }) => {
      const name = decodeURIComponent(m[1]);
      const rb = D('runbooks').get(name);
      if (!rb) return json(404, { error: 'Runbook not found' });
      return json(200, rb);
    }));
};
module.exports.readiness = readiness;
