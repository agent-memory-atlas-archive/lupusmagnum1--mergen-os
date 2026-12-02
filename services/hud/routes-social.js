// Mergen OS - F5 route'lari: sosyal medya durum, analiz, taslak ve icerik takvimi. Paylasim/yayin yok.
const path = require('path');
const HUD_DIR = path.resolve(__dirname, '..', '..', 'apps', 'hud');

module.exports = function register(router) {
  const hud = router.hud;
  const S = () => { const x = hud.services.socialDrafts; if (!x) throw new Error('Sosyal taslak modulu yuklenmedi.'); return x; };
  const safe = fn => async ctx => { try { await fn(ctx); } catch (e) { ctx.json(400, { error: e.message }); } };
  router
    .add('GET', '/social', ({ res }) => hud.file(res, path.join(HUD_DIR, 'social.html')))
    .add('GET', '/api/social-drafts', safe(({ url, json }) => json(200, { platforms: S().platforms(), analytics: S().analytics(), drafts: S().drafts({ platform: url.searchParams.get('platform') || undefined }), calendar: S().calendar() })))
    .add('POST', '/api/social-drafts/generate', safe(async ({ body, json }) => json(200, await S().generate(await body()))), { local: true })
    .add('POST', /^\/api\/social-drafts\/(\d+)\/schedule$/, safe(async ({ m, body, json }) => json(200, S().schedule(Number(m[1]), (await body()).when || null))), { local: true })
    .add('POST', /^\/api\/social-drafts\/(\d+)\/archive$/, safe(({ m, json }) => json(200, S().archive(Number(m[1])))), { local: true })
    .add('POST', /^\/api\/social-drafts\/(\d+)\/prepare-publish$/, safe(async ({ m, json }) => {
      const id = Number(m[1]);
      const draft = S().drafts().find(d => d.id === id);
      if (!draft) return json(404, { error: 'Taslak bulunamadı' });
      const { db, audit } = require('../core/db');
      const info = db.prepare('INSERT INTO approvals(tool, args, reason, channel, status) VALUES (?,?,?,?,?)')
        .run('social_publish', JSON.stringify({ draftId: draft.id, platform: draft.platform, caption: draft.caption, hashtags: draft.hashtags }), `Sosyal taslak #${draft.id} yayına hazırlandı: ${draft.platform} gönderisi olarak incelenip yayınlansın mı?`, draft.platform, 'pending');
      try { audit('user', 'social:prepare_publish', `#${draft.id} ${draft.platform} yayına hazırlandı, onay kuyruğuna aktarıldı (#${info.lastInsertRowid})`, true); } catch (e) {}
      return json(200, { ok: true, approvalId: info.lastInsertRowid, message: `Taslak #${draft.id} yayına hazırlandı ve Onay Kuyruğuna (#${info.lastInsertRowid}) aktarıldı.` });
    }), { local: true });
};
