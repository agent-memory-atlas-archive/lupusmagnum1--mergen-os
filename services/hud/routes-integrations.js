// Mergen OS - F2 route'lari: Baglantilar (Gmail, Calendar, Drive, Notion, GitHub, Slack).
// Tum degistiren islemler yalnizca bilgisayardaki HUD'den (local). OAuth baslatma her zaman onay kuyruguna gider.
const path = require('path');
const HUD_DIR = path.resolve(__dirname, '..', '..', 'apps', 'hud');

module.exports = function register(router) {
  const hud = router.hud;
  const I = () => { const x = hud.services.integrations; if (!x) throw new Error('Baglantilar modulu yuklenmedi.'); return x; };
  const svc = m => { const s = m[1]; if (!require('../integrations').SERVICES[s]) throw new Error('Bilinmeyen servis: ' + s); return s; };
  const safe = fn => async ctx => { try { await fn(ctx); } catch (e) { ctx.json(400, { error: e.message }); } };

  router
    .add('GET', '/integrations', ({ res }) => hud.file(res, path.join(HUD_DIR, 'integrations.html')))
    .add('GET', '/api/integrations', safe(({ json }) => json(200, { services: I().list(), levels: require('../integrations').LEVELS, drafts: I().drafts().length })))
    .add('GET', '/api/integrations/drafts', safe(({ json, url }) => json(200, I().drafts(url.searchParams.get('service') || null))))
    .add('POST', /^\/api\/integrations\/([a-z]+)\/level$/, safe(async ({ m, body, json }) => json(200, I().setLevel(svc(m), (await body()).level))), { local: true })
    .add('POST', /^\/api\/integrations\/([a-z]+)\/enable$/, safe(async ({ m, body, json }) => json(200, I().setEnabled(svc(m), !!(await body()).enabled))), { local: true })
    .add('POST', /^\/api\/integrations\/([a-z]+)\/test$/, safe(async ({ m, json }) => json(200, await I().test(svc(m)))), { local: true })
    .add('POST', /^\/api\/integrations\/([a-z]+)\/disconnect$/, safe(({ m, json }) => json(200, I().disconnect(svc(m)))), { local: true })
    .add('POST', /^\/api\/integrations\/([a-z]+)\/revoke-local$/, safe(({ m, json }) => {
      const s = svc(m); const r = I().revokeLocal(s);
      if (require('../integrations').SERVICES[s].provider === 'workspace' && hud.agent && hud.agent.requestApproval) {
        const a = hud.agent.requestApproval('integration_quarantine_credentials', { reason: 'Google kimlik dosyalarini karantinaya al (silinmez)' }, 'hud'); r.approvalId = a.id;
      }
      json(200, r);
    }), { local: true })
    .add('POST', /^\/api\/integrations\/([a-z]+)\/connect$/, safe(({ m, json }) => {
      const s = svc(m); const def = require('../integrations').SERVICES[s];
      if (!hud.agent || !hud.agent.requestApproval) throw new Error('Onay kuyrugu hazir degil.');
      const a = hud.agent.requestApproval('integration_connect', { service: s, reason: `${def.label} hesap baglantisi (OAuth) baslatilsin mi?` }, 'hud');
      json(200, { approvalId: a.id, note: 'OAuth istegi onay kuyruguna eklendi. Onaylarsaniz izin sayfasi bu bilgisayarda acilir.' });
    }), { local: true });
};
