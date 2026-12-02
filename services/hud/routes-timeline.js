// Mergen OS - Zaman Tüneli & Görsel Geri Alma Route'ları (routes-timeline.js)
// services/ops.js:timeline() ve services/operator/receipt.js:undoable() verilerini
// görsel zaman çizelgesinde birleştirir; tek tıkla geri alma (rollback) sağlar.
'use strict';

const path = require('path');
const HUD_DIR = path.resolve(__dirname, '..', '..', 'apps', 'hud');

module.exports = function register(router) {
  const hud = router.hud;
  const safe = fn => async ctx => {
    try {
      await fn(ctx);
    } catch (e) {
      ctx.json(400, { error: e.message, code: e.code || 'TIMELINE_ERROR' });
    }
  };

  router
    // Görünüm sayfası
    .add('GET', '/timeline', ({ res }) => hud.file(res, path.join(HUD_DIR, 'timeline.html')))

    // Zaman tüneli verisi
    .add('GET', '/api/timeline', safe(({ url, json }) => {
      const day = (url && url.searchParams && url.searchParams.get('day')) || new Date().toISOString().slice(0, 10);
      const from = (url && url.searchParams && url.searchParams.get('from')) || '00:00';
      const to = (url && url.searchParams && url.searchParams.get('to')) || '23:59';
      const query = (url && url.searchParams && url.searchParams.get('q')) || '';

      let tlData = null;
      if (hud.services && hud.services.ops && typeof hud.services.ops.timeline === 'function') {
        tlData = hud.services.ops.timeline(day, from, to, query);
      } else {
        const Ops = require('../ops');
        const opsInstance = new Ops();
        tlData = opsInstance.timeline(day, from, to, query);
      }

      let undoList = [];
      try {
        const receipt = require('../operator/receipt');
        undoList = receipt.undoable();
      } catch (_) {}

      // Konsolide zaman tüneli olayları
      const events = [];

      // 1. Geri alınabilir dosya ve eylemler
      for (const u of undoList) {
        events.push({
          id: 'undo_' + u.id,
          undoId: u.id,
          type: 'undoable',
          tool: u.tool,
          title: u.label || u.tool,
          diff: u.diff || null,
          time: u.at ? u.at.slice(11, 16) : '',
          ts: u.at ? new Date(u.at).getTime() : 0,
          canRollback: true
        });
      }

      // 2. Mergen araç çalıştırmaları
      if (tlData && Array.isArray(tlData.mergen)) {
        for (const m of tlData.mergen) {
          const mTime = m.slice(0, 5);
          const rest = m.slice(6);
          events.push({
            id: 'mergen_' + Math.random().toString(36).slice(2, 8),
            type: 'mergen_audit',
            title: rest,
            time: mTime,
            ts: new Date(`${day}T${mTime}:00`).getTime() || 0,
            canRollback: false
          });
        }
      }

      // 3. Kullanıcı mesajları
      if (tlData && Array.isArray(tlData.said)) {
        for (const s of tlData.said) {
          const sTime = s.slice(0, 5);
          const rest = s.slice(6);
          events.push({
            id: 'said_' + Math.random().toString(36).slice(2, 8),
            type: 'user_said',
            title: rest,
            time: sTime,
            ts: new Date(`${day}T${sTime}:00`).getTime() || 0,
            canRollback: false
          });
        }
      }

      // Zaman damgasına göre sırala (en yeniden eskiye)
      events.sort((a, b) => b.ts - a.ts);

      json(200, {
        day,
        from,
        to,
        query,
        apps: (tlData && tlData.apps) || [],
        windows: (tlData && tlData.windows) || [],
        undoable: undoList,
        events: events.slice(0, 100)
      });
    }))

    // Geri alma / Rollback tetikleme
    .add('POST', '/api/timeline/rollback', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      const receipt = require('../operator/receipt');
      let res;
      if (b.id != null) {
        res = receipt.rewind(b.id);
      } else {
        res = receipt.undoLast();
      }
      try {
        require('../core/db').audit('user', 'timeline:rollback', `id=${b.id || 'last'} tool=${res.tool || ''}`, res.undone);
      } catch (_) {}
      json(200, { ok: res.undone, result: res });
    }), { local: true });
};
