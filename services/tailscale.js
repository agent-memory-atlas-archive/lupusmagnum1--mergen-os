// Mergen OS - Tailscale durum okuyucu (F1). YALNIZCA okur; hicbir Tailscale/sistem ayarini degistirmez.
// Kurulum ve geri alma komutlari HUD'de metin olarak gosterilir; kullanici kendisi calistirir.
// Cihaz adlari maskelenir (<cihaz>.ts.net); Funnel acik ise kirmizi uyari uretilir.
const { execFile } = require('child_process');
const fs = require('fs');

const EXE_CANDIDATES = [process.env.TAILSCALE_EXE, 'C:\\Program Files\\Tailscale\\tailscale.exe', 'tailscale'].filter(Boolean);
const mask = s => String(s || '').replace(/[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.ts\.net/g, '<cihaz>.ts.net');

// `tailscale serve status --json` ciktisini sade bir modele cevirir (test edilebilir saf fonksiyon)
function parseServeJson(j, hudPort = 3000) {
  const out = { funnel: false, entries: [], hudExposedTailnet: false, hudExposedPublic: false };
  if (!j || typeof j !== 'object') return out;
  const funnelHosts = Object.entries(j.AllowFunnel || {}).filter(([, v]) => v).map(([k]) => k);
  out.funnel = funnelHosts.length > 0;
  for (const [hostPort, web] of Object.entries(j.Web || {})) {
    const port = Number(String(hostPort).split(':').pop()) || 443;
    const isFunnel = funnelHosts.includes(hostPort);
    for (const [p, h] of Object.entries((web && web.Handlers) || {})) {
      const target = h && (h.Proxy || h.Path || h.Text) || '';
      const toHud = new RegExp(`^https?://(127\\.0\\.0\\.1|localhost):${hudPort}/?$`).test(String(target));
      out.entries.push({ port, path: p, target: mask(target), funnel: isFunnel, hud: toHud });
      if (toHud && isFunnel) out.hudExposedPublic = true; else if (toHud) out.hudExposedTailnet = true;
    }
  }
  return out;
}

function guide(hudPort = 3000, httpsPort = 8443) {
  return {
    enable: `tailscale serve --bg --https=${httpsPort} http://127.0.0.1:${hudPort}`,
    status: 'tailscale serve status',
    rollback: `tailscale serve --https=${httpsPort} off`,
    funnelCheck: 'tailscale funnel status',
    funnelOff: 'tailscale funnel --https=443 off',
    rules: [
      'HUD her zaman 127.0.0.1 uzerinde dinler; disariya yalnizca Tailscale Serve (tailnet only) ile acilir.',
      'Tailscale Funnel (herkese acik internet) KULLANILMAZ. Funnel acik gorunurse hemen kapatin.',
      'Telefon, ayni Tailscale hesabina (tailnet) bagli olmali. Ilk giriste bu bilgisayardaki HUD > Uzak Erisim sayfasindan tek kullanimlik kod alin.',
    ],
  };
}

let cache = { t: 0, v: null };
function run(exe, args) {
  return new Promise(resolve => execFile(exe, args, { timeout: 6000, windowsHide: true, env: require('./core/safety').childEnv() }, (err, stdout) => resolve(err ? { err } : { out: String(stdout) })));
}
async function status(hudPort = 3000) {
  if (cache.v && Date.now() - cache.t < 30e3) return cache.v;
  const exe = EXE_CANDIDATES.find(e => !e.includes('\\') || fs.existsSync(e));
  let v;
  if (!exe) v = { installed: false, error: 'Tailscale bulunamadi.' };
  else {
    const r = await run(exe, ['serve', 'status', '--json']);
    if (r.err) v = { installed: true, error: 'Tailscale durumu okunamadi (servis calismiyor olabilir).' };
    else { let j = null; try { j = JSON.parse(r.out || '{}'); } catch (e) {} v = { installed: true, ...parseServeJson(j, hudPort) }; }
  }
  v.guide = guide(hudPort);
  v.warning = v.funnel ? 'UYARI: Tailscale Funnel ACIK. Bir hizmet herkese acik internete yayinlaniyor. Kapatmak icin: ' + v.guide.funnelOff : '';
  cache = { t: Date.now(), v }; return v;
}

module.exports = { status, parseServeJson, guide, mask };
