// Mergen OS - F1 route'lari: uzak oturum (giris/cikis), Tailscale durumu, eslestirme kodu, mobil gunluk ozet.
const path = require('path');
const { db } = require('../core/db');
const safety = require('../core/safety');

const HUD_DIR = path.resolve(__dirname, '..', '..', 'apps', 'hud');

function summary(hud) {
  const g = require('../core/guard');
  const q = (sql, ...a) => { try { return db.prepare(sql).get(...a) || {}; } catch (e) { return {}; } };
  const all = (sql, ...a) => { try { return db.prepare(sql).all(...a); } catch (e) { return []; } };
  const pending = all("SELECT id, tool, reason, ts FROM approvals WHERE status='pending' ORDER BY id DESC LIMIT 5");
  const st = (() => { try { return hud.status(); } catch (e) { return {}; } })();
  return {
    testMode: safety.TEST_MODE, killSwitch: g.killed(),
    llm: st.llm || null, uptimeSec: st.uptimeSec || null,
    approvals: { pending: q("SELECT COUNT(*) n FROM approvals WHERE status='pending'").n || 0, top: pending },
    today: {
      workflowsRun: q("SELECT COUNT(*) n FROM audit WHERE actor='scheduler' AND date(ts)=date('now','localtime')").n || 0,
      toolCalls: q("SELECT COUNT(*) n FROM audit WHERE action LIKE 'tool:%' AND date(ts)=date('now','localtime')").n || 0,
      errors: q("SELECT COUNT(*) n FROM audit WHERE ok=0 AND date(ts)=date('now','localtime')").n || 0,
      contentReady: q("SELECT COUNT(*) n FROM content WHERE status='ready'").n || 0,
    },
    remoteSessions: hud.session ? hud.session.list().length : 0,
  };
}

module.exports = function register(router) {
  const hud = router.hud;
  router
    .add('GET', '/login', ({ req, res }) => {
      if (hud.session && hud.session.enabled && req.hudRemote) {
        const s = hud.session.current(req);
        if (s) {
          const next = new URL(req.url, 'http://localhost').searchParams.get('next') || '/';
          const target = (next.startsWith('/') && !next.startsWith('//')) ? next : '/';
          const headers = { Location: target, 'Cache-Control': 'no-store' };
          if (s.newCookies && s.newCookies.length) headers['Set-Cookie'] = s.newCookies;
          res.writeHead(302, headers);
          return res.end();
        }
      }
      hud.file(res, path.join(HUD_DIR, 'login.html'));
    })
    .add('GET', '/auth/status', ({ req, json }) => {
      const s = hud.session.enabled && req.hudRemote ? hud.session.current(req) : null;
      const isTrusted = !!(s && s.isTrustedDevice);
      json(200, {
        sessionEnabled: hud.session.enabled,
        remote: !!req.hudRemote,
        authenticated: !req.hudRemote || !hud.session.enabled || !!s,
        trustedDevice: isTrusted,
        idleTimeoutMin: isTrusted ? null : 15
      });
    })
    .add('POST', '/auth/login', async ({ req, res, body, json }) => {
      if (!hud.session.enabled || !req.hudRemote) return json(200, { ok: true, note: 'Yerel erisimde giris gerekmez.' });
      const b = await body().catch(() => ({}));
      const r = hud.session.login(req, b.code, { trust: !!b.trust || !!b.trustDevice, deviceName: b.deviceName });
      if (!r.ok) { hud.eventBus.emit('system:log', { message: '[HUD] Uzak giris denemesi reddedildi.' }); return json(r.status, { error: r.error }); }
      hud.eventBus.emit('system:log', { message: '[HUD] Uzak cihaz oturumu acildi.' + (b.trust ? ' (guvenilir cihaz olarak kaydedildi)' : '') });
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Set-Cookie': r.cookies });
      res.end(JSON.stringify({ ok: true }));
    })
    .add('POST', '/auth/logout', ({ req, res }) => {
      if (req.hudSession) hud.session.logout(req.hudSession);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Set-Cookie': hud.session.clearCookies(req) }); res.end('{"ok":true}');
    })
    .add('GET', '/remote', ({ res }) => hud.file(res, path.join(HUD_DIR, 'remote.html')), { local: true })
    .add('GET', '/api/remote/status', async ({ json }) => {
      const ts = await require('../tailscale').status(hud.port);
      json(200, { tailscale: ts, session: { enabled: hud.session.enabled, idleTimeoutMin: 15, absoluteHours: 12, active: hud.session.list() }, hud: { host: hud.host, port: hud.port } });
    }, { local: true })
    .add('POST', '/api/remote/pairing', async ({ json }) => {
      if (!hud.session.enabled) return json(400, { error: 'Oturum korumasi kapali (MERGEN_HUD_SESSION=0).' });
      const r = hud.session.createPairingCode(); hud.eventBus.emit('system:log', { message: '[HUD] Uzak erisim icin eslestirme kodu uretildi (5 dk).' });
      let lanIp = '127.0.0.1';
      let tailscaleIp = null;
      try {
        const os = require('os');
        const nets = os.networkInterfaces();
        const isVirtual = n => /^(vethernet|wsl|docker|vbox|vmnet|br-|virbr)/i.test(n);
        let physicalLan = null;
        for (const name of Object.keys(nets)) {
          for (const net of nets[name]) {
            if (net.family === 'IPv4' && !net.internal) {
              if (net.address.startsWith('100.')) {
                tailscaleIp = net.address;
              } else if (!isVirtual(name) && (!physicalLan || /^(wi-fi|ethernet|eth|wlan|en)/i.test(name))) {
                physicalLan = net.address;
              } else if (!lanIp || lanIp === '127.0.0.1') {
                lanIp = net.address;
              }
            }
          }
        }
        if (physicalLan) lanIp = physicalLan;
      } catch (e) {}
      json(200, { ...r, host: lanIp, tailscaleIp, port: hud.port });
    }, { local: true })
    .add('POST', '/api/remote/revoke', ({ json }) => { const n = hud.session.revokeAll(); hud.eventBus.emit('system:log', { message: `[HUD] ${n} uzak oturum iptal edildi.` }); json(200, { revoked: n }); }, { local: true })
    .add('GET', '/api/remote/trusted', ({ json }) => {
      json(200, { trusted: hud.session.listTrustedDevices(), max: 10 });
    }, { local: true })
    .add('POST', '/api/remote/trusted/revoke', async ({ body, json }) => {
      const b = await body().catch(() => ({}));
      if (!b.id) return json(400, { error: 'Cihaz ID gerekli.' });
      const ok = hud.session.revokeTrustedDevice(b.id);
      hud.eventBus.emit('system:log', { message: `[HUD] Güvenilir cihaz silindi (#${b.id}).` });
      json(200, { ok });
    }, { local: true })
    .add('GET', '/api/summary', ({ json }) => json(200, summary(hud)));
};
module.exports.summary = summary;
