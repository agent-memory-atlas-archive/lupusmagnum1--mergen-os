// Mergen OS - Faz 1 route'lari: Guvenlik Merkezi (kayma, secret taramasi, injection testi, politika simulatoru, kanit, saklama, yedek).
// Tumu salt-okunur; yazan islemler (kanit paketi, saklama karantinasi) yerel ve onayli.
const path = require('path');
const HUD_DIR = path.resolve(__dirname, '..', '..', 'apps', 'hud');
const ROOT = path.resolve(__dirname, '..', '..');

module.exports = function register(router) {
  const hud = router.hud;
  const safe = fn => async ctx => { try { await fn(ctx); } catch (e) { ctx.json(400, { error: e.message }); } };
  router
    .add('GET', '/safety', ({ res }) => hud.file(res, path.join(HUD_DIR, 'safety.html')))
    .add('GET', '/api/safety/drift', safe(async ({ json }) => { let ts = null; try { ts = await require('../tailscale').status(hud.port); } catch (e) {} json(200, { findings: require('../core/config-drift').check({ services: hud.services, tailscale: ts }) }); }))
    .add('POST', '/api/safety/secret-scan', safe(({ json }) => {
      const S = require('../core/secret-scanner'); const r = S.scanRepo(ROOT); const F = require('../core/security-findings');
      for (const f of r.findings) F.add({ kind: 'secret', source: 'repo', rule: f.rule, location: `${f.file}:${f.line}`, fingerprint: f.fingerprint, severity: 'high' });
      json(200, { scanned: r.scanned, findings: r.findings.map(f => ({ rule: f.rule, file: f.file, line: f.line, preview: f.preview })) });
    }), { local: true })
    .add('POST', '/api/safety/injection-test', safe(async ({ body, json }) => { const b = await body(); json(200, require('../core/injection-firewall').analyze(String(b.text || '').slice(0, 20000), 'hud-test')); }))
    .add('POST', '/api/safety/simulate', safe(async ({ body, json }) => { const b = await body(); json(200, require('../core/policy-simulator').simulate({ tool: b.tool, channel: b.channel || 'hud', tainted: !!b.tainted, via: b.via === 'crew' ? 'crew' : 'agent', services: hud.services })); }))
    .add('GET', '/api/safety/matrix', safe(({ json }) => json(200, require('../core/policy-simulator').matrix(hud.services))))
    .add('GET', '/api/safety/findings', safe(({ json }) => json(200, require('../core/security-findings').list(100))))
    .add('GET', '/api/safety/proofs', safe(({ json }) => json(200, require('../core/proof-pack').list())))
    .add('POST', '/api/safety/proofs', safe(async ({ body, json }) => json(200, require('../core/proof-pack').create(await body()))), { local: true })
    .add('GET', '/api/safety/retention', safe(({ json }) => { const R = require('../core/retention'); json(200, { plan: R.plan(), jobs: R.jobs() }); }))
    .add('POST', '/api/safety/retention/apply', safe(async ({ body, json }) => {
      const b = await body(); if (!hud.agent || !hud.agent.requestApproval) throw new Error('Onay kuyrugu hazir degil.');
      const a = hud.agent.requestApproval('retention_quarantine_files', { policy: String(b.policy || ''), reason: `Saklama: "${b.policy}" suresi dolan dosyalari karantinaya tasi (silinmez)` }, 'hud');
      json(200, { approvalId: a.id });
    }), { local: true })
    .add('GET', '/api/safety/backups', safe(({ json }) => json(200, require('../core/backup-catalog').list())))
    .add('POST', /^\/api\/safety\/backups\/([\w.-]+)\/verify$/, safe(({ m, json }) => json(200, require('../core/backup-catalog').verify(m[1]))), { local: true });
};
