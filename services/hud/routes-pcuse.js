// Mergen OS - F6 route'lari: PC Use durum, ac/kapat, oturum, kanitlar. Yurutme yalnizca onay kuyrugundan.
const path = require('path');
const fs = require('fs');
const HUD_DIR = path.resolve(__dirname, '..', '..', 'apps', 'hud');
const CONFIRM_PCUSE = 'ENABLE_PCUSE';
const CONFIRM_PERMISSIONS = 'PCUSE_PERMISSIONS';
const CONFIRM_FOLDER = 'PCUSE_FOLDER_SCOPE';
const CONFIRM_BROWSER_CLOUD = 'PCUSE_BROWSER_CLOUD';

module.exports = function register(router) {
  const hud = router.hud;
  const P = () => { const x = hud.services.pcuse; if (!x) throw new Error('PC Use modulu yuklenmedi.'); return x; };
  const safe = fn => async ctx => { try { await fn(ctx); } catch (e) { ctx.json(400, { error: e.message }); } };
  router
    .add('GET', '/pcuse', ({ res }) => hud.file(res, path.join(HUD_DIR, 'pcuse.html')))
    .add('GET', '/api/pcuse/status', safe(({ json }) => json(200, P().status())), { local: true })
    .add('POST', '/api/pcuse/enable', safe(async ({ req, body, json }) => {
      const on = !!(await body()).enabled;
      if (on && req.headers['x-mergen-confirm'] !== CONFIRM_PCUSE) return json(428, { confirmRequired: CONFIRM_PCUSE, message: 'PC Use acilsin mi? Masaustu izinleri ayri ayri yonetilir ve her kontrol girdisi ayri onay ister.' });
      json(200, P().setEnabled(on));
    }), { local: true })
    .add('POST', '/api/pcuse/permissions', safe(async ({ req, body, json }) => {
      const b = await body();
      if (Object.values(b).some(Boolean) && req.headers['x-mergen-confirm'] !== CONFIRM_PERMISSIONS) return json(428, { confirmRequired: CONFIRM_PERMISSIONS, message: 'Masaustu erisim izni verilsin mi? Ekran izni yerel goruntuye, kontrol izni aktif masaustu oturumuna erisir; uygulama bazli izolasyon saglamaz.' });
      json(200, { permissions: P().setPermissions(b) });
    }), { local: true })
    .add('POST', '/api/pcuse/folders/grant', safe(async ({ req, body, json }) => {
      if (req.headers['x-mergen-confirm'] !== CONFIRM_FOLDER) return json(428, { confirmRequired: CONFIRM_FOLDER, message: 'Bu klasor PC Use kapsaminda acilsin mi? Yazma izni varsa duzenlemeler yine diff, yedek ve ayri onay ister.' });
      const b = await body(); json(200, { folderScopes: P().grantFolder(b.path, b.write === true) });
    }), { local: true })
    .add('POST', '/api/pcuse/folders/revoke', safe(async ({ body, json }) => json(200, { folderScopes: P().revokeFolder((await body()).path) })), { local: true })
    .add('POST', '/api/pcuse/pick-folder', safe(async ({ json }) => {
      if (process.platform !== 'win32') return json(200, { ok: false, error: 'Yalnizca Windows desteklenir.' });
      const { execFile } = require('child_process');
      const psScript = 'Add-Type -AssemblyName System.Windows.Forms; $dlg = New-Object System.Windows.Forms.FolderBrowserDialog; $dlg.Description = "PC Use icin klasor secin"; $dlg.ShowNewFolderButton = $true; if ($dlg.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $dlg.SelectedPath }';
      const r = await new Promise(resolve => {
        execFile('powershell', ['-NoProfile', '-NonInteractive', '-Command', psScript], { windowsHide: false, timeout: 60000 }, (err, stdout) => {
          if (err) return resolve({ ok: false, error: err.message });
          const p = (stdout || '').trim();
          if (!p) return resolve({ ok: false, cancelled: true });
          resolve({ ok: true, path: p });
        });
      });
      json(200, r);
    }), { local: true })
    .add('GET', '/api/pcuse/common-folders', safe(async ({ json }) => {
      const os = require('os');
      const home = os.homedir();
      const ws = path.resolve(__dirname, '..', '..', 'workspace');
      json(200, {
        documents: path.join(home, 'Documents'),
        downloads: path.join(home, 'Downloads'),
        desktop: path.join(home, 'Desktop'),
        workspace: fs.existsSync(ws) ? ws : path.join(home, 'workspace')
      });
    }), { local: true })
    .add('POST', '/api/pcuse/browser-cloud-sharing', safe(async ({ req, body, json }) => {
      const on = !!(await body()).enabled;
      if (on && req.headers['x-mergen-confirm'] !== CONFIRM_BROWSER_CLOUD) return json(428, {
        confirmRequired: CONFIRM_BROWSER_CLOUD,
        message: 'Mergen tarayicisindaki oturum acilmis sayfalar dahil sayfa icerigi, secili bulut AI saglayicisina onaysiz aktarilabilsin mi?'
      });
      json(200, P().setBrowserCloudSharing(on));
    }), { local: true })
    // Durdurma bir guvenlik eylemidir: telefondan (oturumlu) da yapilabilir
    .add('POST', '/api/pcuse/stop', safe(({ json }) => { P().stopAll('kullanici durdurdu'); json(200, P().status()); }))
    .add('POST', '/api/pcuse/session', safe(async ({ body, json }) => json(200, P().startSession((await body()).purpose || ''))), { local: true })
    .add('POST', /^\/api\/pcuse\/session\/(\d+)\/end$/, safe(({ m, json }) => json(200, P().endSession(Number(m[1])))))
    .add('POST', '/api/pcuse/propose', safe(async ({ body, json }) => {
      const b = await body(); const x = P();
      if (b.kind === 'screenshot') return json(200, await x.proposeScreenshot(b.reason));
      if (b.kind === 'browser') return json(200, x.proposeBrowser(b.url, b.steps, b.reason));
      throw new Error('kind: screenshot | browser (dosya islemleri sohbet uzerinden onerilir)');
    }), { local: true })
    .add('GET', '/api/pcuse/evidence', safe(({ res, url }) => {
      const f = P().evidenceFile(url.searchParams.get('f')); const ext = path.extname(f).toLowerCase();
      if (!['.png', '.jpg', '.jpeg'].includes(ext)) throw new Error('Yalnizca ekran goruntusu kanitlari gosterilir.');
      res.writeHead(200, { 'Content-Type': ext === '.png' ? 'image/png' : 'image/jpeg', 'Cache-Control': 'no-store' }); fs.createReadStream(f).pipe(res);
    }), { local: true });
};
