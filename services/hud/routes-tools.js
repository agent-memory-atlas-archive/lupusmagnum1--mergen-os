// Mergen HUD - Hızlı Araçlar ve Yapım Günlüğü Rotaları (Zero-Upload Quick Tools & Build-in-Public)
'use strict';
const path = require('path');
const fs = require('fs');
const HUD_DIR = path.resolve(__dirname, '..', '..', 'apps', 'hud');
const quickTools = require('../operator/quick-tools');
const buildInPublic = require('../operator/build-in-public');

module.exports = function register(router) {
  const hud = router.hud;
  const safe = fn => async ctx => {
    try {
      await fn(ctx);
    } catch (e) {
      ctx.json(400, { ok: false, error: e.message });
    }
  };

  router
    // HTML Arayüzü: /tools
    .add('GET', '/tools', ({ res }) => hud.file(res, path.join(HUD_DIR, 'tools.html')))

    // 1. Ses & Video Transkripsiyon (Altyazi SRT/VTT ve TXT)
    .add('POST', '/api/tools/transcribe', safe(async ({ body, json }) => {
      const b = await body();
      const { file, language } = b || {};
      if (!file) return json(400, { ok: false, error: 'Dosya yolu (file) gereklidir.' });
      const result = await quickTools.transcribeMedia(file, { language });
      json(200, result);
    }), { local: true })

    // 2. Medya Dönüştürücü (Ses ayırma, sıkıştırma, GIF, 9:16 crop)
    .add('POST', '/api/tools/convert', safe(async ({ body, json }) => {
      const b = await body();
      const { file, action, options } = b || {};
      if (!file || !action) return json(400, { ok: false, error: 'Dosya (file) ve eylem (action) gereklidir.' });
      const result = await quickTools.convertMedia(file, action, options || {});
      json(200, result);
    }), { local: true })

    // 3. Akıllı Belge / PDF Metin Okuma
    .add('POST', '/api/tools/ocr', safe(async ({ body, json }) => {
      const b = await body();
      const { file } = b || {};
      if (!file) return json(400, { ok: false, error: 'Dosya yolu (file) gereklidir.' });
      const result = await quickTools.extractDocumentText(file);
      json(200, result);
    }), { local: true })

    // 4. Hızlı Araçlar Çıktı Dosyaları Listesi
    .add('GET', '/api/tools/files', safe(async ({ json }) => {
      const dir = quickTools.TOOLS_DIR;
      if (!fs.existsSync(dir)) return json(200, { ok: true, files: [] });
      const files = fs.readdirSync(dir)
        .map(name => {
          const p = path.join(dir, name);
          const st = fs.statSync(p);
          return {
            name,
            path: p,
            size: st.size,
            mtime: st.mtimeMs
          };
        })
        .sort((a, b) => b.mtime - a.mtime)
        .slice(0, 30);
      json(200, { ok: true, files });
    }))

    // 5. Build in Public - Haftalık Metrikler
    .add('GET', '/api/operator/build-in-public/metrics', safe(async ({ json }) => {
      const metrics = buildInPublic.getWeeklyMetrics();
      json(200, { ok: true, metrics });
    }))

    // 6. Build in Public - Gönderi Taslakları Üret
    .add('POST', '/api/operator/build-in-public/generate', safe(async ({ json }) => {
      const posts = buildInPublic.generatePosts();
      json(200, { ok: true, ...posts });
    }))

    // 7. Build in Public - Sosyal Taslaklara Kaydet
    .add('POST', '/api/operator/build-in-public/save-draft', safe(async ({ body, json }) => {
      const b = await body();
      const { title, content, platform } = b || {};
      if (!content) return json(400, { ok: false, error: 'İçerik gereklidir.' });
      const out = buildInPublic.saveDraft(title || 'Haftalık Yapım Günlüğü', content, platform || 'x');
      json(200, out);
    }))

    // 8. Build in Public - İlk Günden Bugüne 5 Günlük Tarihsel Seriler
    .add('GET', '/api/operator/build-in-public/all-periods', safe(async ({ json }) => {
      const periods = buildInPublic.getAllTime5DayPeriods();
      json(200, { ok: true, periods });
    }))

    // 9. Build in Public - Belirli Bir 5 Günlük Bölümü Taslak Olarak Kaydet
    .add('POST', '/api/operator/build-in-public/save-period', safe(async ({ body, json }) => {
      const b = await body();
      const { periodIndex, platform } = b || {};
      if (!periodIndex) return json(400, { ok: false, error: 'periodIndex gereklidir.' });
      const out = buildInPublic.savePeriodDraft(periodIndex, platform || 'x');
      json(200, out);
    }))

    // 10. Build in Public - Tüm 5 Günlük Seriyi Dizi Olarak Kaydet
    .add('POST', '/api/operator/build-in-public/save-all-periods', safe(async ({ body, json }) => {
      const b = await body();
      const { platform } = b || {};
      const out = buildInPublic.saveAllPeriodsDrafts(platform || 'x');
      json(200, out);
    }));
};
