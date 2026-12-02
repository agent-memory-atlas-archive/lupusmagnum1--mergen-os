// Mergen OS - Faz 5 route'lari: Creator & Revenue (kalite kapisi, turevler, firsat radari, gelir atfi, teklif taslagi,
// paper trading analizi, arastirma manifestosu). Tumu taslak/salt-okunur; hicbir sey yayinlanmaz, emir verilmez.
const path = require('path');
const HUD_DIR = path.resolve(__dirname, '..', '..', 'apps', 'hud');
const C = n => require('../creator/' + n);

module.exports = function register(router) {
  const hud = router.hud;
  const safe = fn => async ctx => { try { await fn(ctx); } catch (e) { ctx.json(400, { error: e.message }); } };
  router
    .add('GET', '/creator', ({ res }) => hud.file(res, path.join(HUD_DIR, 'creator.html')))
    .add('GET', /^\/api\/creator\/quality\/(\d+)$/, safe(({ m, json }) => { const P = hud.services.longformPipeline; if (!P) throw new Error('Uzun video hatti yok'); json(200, C('quality-gate').forPipelineJob(P.get(Number(m[1])))); }))
    .add('POST', '/api/creator/quality', safe(async ({ body, json }) => json(200, C('quality-gate').evaluate(await body()))))
    .add('POST', '/api/creator/repurpose', safe(async ({ body, json }) => json(200, C('repurposer').create(await body()))), { local: true })
    .add('GET', '/api/creator/derivatives', safe(({ json }) => json(200, C('repurposer').list())))
    .add('GET', '/api/creator/opportunities', safe(({ json }) => json(200, C('opportunity-radar').scan())))
    .add('POST', '/api/creator/opportunities/produce', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      const title = String(b.title || '').trim();
      const channel = String(b.channel || 'crypto').trim();
      if (!title) return json(400, { error: 'Başlık boş olamaz' });
      const { db, audit } = require('../core/db');
      const ins = db.prepare("INSERT INTO ideas(channel, title, score, source, status) VALUES (?,?,?,?,?)")
        .run(channel, title, 10, 'opportunity_radar', 'approved');
      const app = db.prepare("INSERT INTO approvals(tool, args, reason, channel, status) VALUES (?,?,?,?,?)")
        .run('video_studio_render', JSON.stringify({ ideaId: ins.lastInsertRowid, title, channel }), `Fırsat radarından içerik üretimi: "${title}" videosu render edilip yayına hazırlansın mı?`, channel, 'pending');
      try { audit('user', 'creator:produce_opportunity', `Fırsat #${ins.lastInsertRowid} "${title}" yayına hazırlandı, Onay Kuyruğuna (#${app.lastInsertRowid}) aktarıldı`, true); } catch (e) {}
      return json(200, { ok: true, ideaId: ins.lastInsertRowid, approvalId: app.lastInsertRowid, message: `"${title}" içeriği üretim hattına alındı ve Onay Kuyruğuna (#${app.lastInsertRowid}) aktarıldı.` });
    }), { local: true })
    .add('GET', '/api/creator/attribution', safe(({ url, json }) => json(200, C('revenue-attribution').report({ days: Number(url.searchParams.get('days')) || 30 }))))
    .add('POST', '/api/creator/offer', safe(async ({ body, json }) => json(200, C('offer-builder').build(await body()))), { local: true })
    .add('POST', '/api/creator/sprint', safe(async ({ body, json }) => json(200, C('offer-builder').launchSprint((await body()) || {}))), { local: true })
    .add('GET', '/api/creator/paper-trading', safe(({ json }) => json(200, { report: C('paper-trading-analyst').report(), whatIf: C('paper-trading-analyst').whatIf() })))
    .add('GET', '/api/creator/research', safe(({ json }) => json(200, C('research').list())))
    .add('POST', '/api/creator/research', safe(async ({ body, json }) => json(200, C('research').create(await body()))), { local: true });
};
