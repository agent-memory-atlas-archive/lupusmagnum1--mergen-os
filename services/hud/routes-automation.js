// Mergen OS - Faz 3 route'lari: Otomasyon ADAYLARI (yalniz oneri). Workflow/schedule/skill olusturmaz, arac calistirmaz,
// onay kuyruguna yazmaz. GET'ler salt-okunur. POST'lar yalnizca bilgisayardaki HUD'den; yalnizca yerel aday tablosunu
// ve audit kaydini degistirir; kill switch aktifken reddedilir (fail-closed).
// Etkinlestirme (kullanici karari 2026-10-25): onizleme salt-okunur; etkinlestir yalniz yerel HUD'dan, onizlemenin ozetiyle (automation/promote.js).
const path = require('path');
const HUD_DIR = path.resolve(__dirname, '..', '..', 'apps', 'hud');
const E = () => require('../automation/candidate-engine');
const ID = /^\/api\/automation\/candidates\/(ac-[0-9a-f]{16})\/(dismiss|restore)$/;
const PR = /^\/api\/automation\/candidates\/(ac-[0-9a-f]{16})\/(preview|enable)$/;
const P = () => require('../automation/promote');

module.exports = function register(router) {
  const hud = router.hud;
  const safe = fn => async ctx => { try { await fn(ctx); } catch (e) { ctx.json(400, { error: e.message }); } };
  const promoteRoute = async ({ m, body, json }) => {
    try { const b = (await body()) || {}; if (m[2] === 'preview') return json(200, P().preview(m[1]));
      const ag = hud.agent; json(200, await P().enable(m[1], { hash: String(b.hash || ''), when: b.when ? String(b.when).slice(0, 40) : null }, { agent: ag, requestApproval: ag && typeof ag.requestApproval === 'function' ? (n, a) => ag.requestApproval(n, a, 'hud') : null })); }
    catch (e) { json(e.code === 'KILL_SWITCH_ACTIVE' ? 423 : 400, { error: e.message, code: e.code || 'AP_FAILED' }); }
  };
  router
    .add('GET', '/automation', ({ res }) => hud.file(res, path.join(HUD_DIR, 'automation.html')))
    .add('GET', '/api/automation/status', safe(({ json }) => json(200, E().status())))
    .add('GET', '/api/automation/candidates', safe(({ url, json }) => {
      const st = url && url.searchParams ? url.searchParams.get('status') : null;
      json(200, { proposalOnly: true, items: E().list({ status: ['new', 'dismissed', 'promoted', 'expired', 'all'].includes(st) ? st : 'all' }) });
    }))
    .add('POST', '/api/automation/scan', safe(({ json }) => { const r = E().scan({ by: 'user' }); json(r.blocked ? 423 : 200, r); }), { local: true })
    .add('POST', ID, safe(({ m, json }) => json(200, m[2] === 'dismiss' ? E().dismiss(m[1]) : E().restore(m[1]))), { local: true })
    .add('POST', PR, promoteRoute, { local: true });
};
