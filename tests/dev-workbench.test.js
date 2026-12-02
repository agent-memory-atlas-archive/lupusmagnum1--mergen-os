// Tests for Dev Workbench and Mergen Code routes (dev-workbench.test.js)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const MC = require('../services/devbridge/mergen-code');

test('dev-workbench: dev.html yonlendirmesi ve in-HUD Developer gorunumu dogrulamasi', () => {
  const devPath = path.resolve(__dirname, '..', 'apps', 'hud', 'dev.html');
  const vnextPath = path.resolve(__dirname, '..', 'apps', 'hud', 'assets', 'hud-vnext.js');

  assert.ok(fs.existsSync(devPath), 'apps/hud/dev.html bulunamadi');

  const devContent = fs.readFileSync(devPath, 'utf8');
  assert.match(devContent, /view=developer/);
  assert.match(devContent, /MERGEN.*CODE/i);

  const vnextContent = fs.readFileSync(vnextPath, 'utf8');
  // Preview sekmesi, Ctrl+P, Alt+P ve dosya onizleme motoru
  assert.match(vnextContent, /data-dt="prev"/);
  assert.match(vnextContent, /hxCcPrev/);
  assert.match(vnextContent, /ccPreviewFile/);
  assert.match(vnextContent, /Ctrl\+P/);
  assert.match(vnextContent, /Alt\+P/);
  assert.match(vnextContent, /MergenTerm\.mount/);
});

test('dev-workbench: routes-ops.js /dev ve /api/mergen-code/file tanimlarini icerir', () => {
  const routesPath = path.resolve(__dirname, '..', 'services', 'hud', 'routes-ops.js');
  const code = fs.readFileSync(routesPath, 'utf8');

  assert.ok(code.includes("'/dev'"), 'routes-ops.js /dev rotasini icermelidir');
  assert.ok(code.includes("'/api/mergen-code/file'"), 'routes-ops.js /api/mergen-code/file rotasini icermelidir');
  assert.match(code, /\.add\('GET', '\/api\/mergen-code\/file', safe\([^\n]+\), \{ local: true \}\)/, 'mergen-code file ucu yerel HUD ile sinirli olmali');
  assert.ok(code.includes("'/api/mobile/telemetry'"), 'routes-ops.js /api/mobile/telemetry rotasini icermelidir');
});

test('dev-workbench: mergen-code file() guvenli okuma ve korunan yol engelleme', () => {
  // Mergen Code kapalıyken veya proje yokken hata fırlatmalı
  assert.throws(() => MC.file('test.js'), /MC_OFF|MC_PROJECT_REQUIRED/);

  // Gecici bir git deposu ve proje klasoru olusturalim
  const tmpDir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'mergen-mc-'));
  fs.mkdirSync(path.join(tmpDir, '.git'));
  fs.writeFileSync(path.join(tmpDir, 'hello.js'), 'console.log("hello world");\n');
  fs.writeFileSync(path.join(tmpDir, '.env'), 'SECRET_KEY=supersecret\n');

  try {
    MC.set({ enabled: true, projectDir: tmpDir });

    // Gecerli dosya okuma
    const f = MC.file('hello.js');
    assert.equal(f.path, 'hello.js');
    assert.match(f.content, /hello world/);
    assert.equal(f.ext, '.js');
    assert.ok(f.lines >= 1);

    // Korunan dosya okuma (.env) engellenmeli
    assert.throws(() => MC.file('.env'), /MC_PATH_PROTECTED/);

    // Dizin disina cikma denemesi (path traversal) engellenmeli
    assert.throws(() => MC.file('../../../secret.txt'), /MC_PATH_INVALID|MC_PATH_OUTSIDE/);
  } finally {
    MC.set({ enabled: false, projectDir: null });
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (e) {}
  }
});

test('cyberpunk-unification: meeting, timeline ve developer gorunumu kara-kizil ve kesikli buton standartlarina uyar', () => {
  const meetingPath = path.resolve(__dirname, '..', 'apps', 'hud', 'meeting.html');
  const timelinePath = path.resolve(__dirname, '..', 'apps', 'hud', 'timeline.html');
  const cssPath = path.resolve(__dirname, '..', 'apps', 'hud', 'assets', 'hud-vnext.css');

  assert.ok(fs.existsSync(meetingPath), 'apps/hud/meeting.html bulunamadi');
  assert.ok(fs.existsSync(timelinePath), 'apps/hud/timeline.html bulunamadi');

  const meetingContent = require('./helpers/hud-colors').dark(fs.readFileSync(meetingPath, 'utf8'));
  assert.match(meetingContent, /#030508/, 'meeting.html derin siyah zemin icermeli');
  assert.match(meetingContent, /24px 24px/, 'meeting.html CRT scanline icermeli');
  assert.match(meetingContent, /meetingBgfx/, 'meeting.html parcali arka plan canvas icermeli');
  assert.match(meetingContent, /clip-path:\s*polygon/, 'meeting.html kesikli buton icermeli');
  assert.match(meetingContent, /href="\/\?full=1"/, 'meeting.html ana HUD baglantisi ?full=1 icermeli');
  assert.doesNotMatch(meetingContent, /MERGEN::OS/, 'meeting.html cift nokta kaldirilmali');

  const timelineContent = require('./helpers/hud-colors').dark(fs.readFileSync(timelinePath, 'utf8'));
  assert.match(timelineContent, /#030508/, 'timeline.html derin siyah zemin icermeli');
  assert.match(timelineContent, /24px 24px/, 'timeline.html CRT scanline icermeli');
  assert.match(timelineContent, /timelineBgfx/, 'timeline.html parcali arka plan canvas icermeli');
  assert.match(timelineContent, /clip-path:\s*polygon/, 'timeline.html kesikli buton icermeli');
  assert.match(timelineContent, /href="\/\?full=1"/, 'timeline.html ana HUD baglantisi ?full=1 icermeli');
  assert.doesNotMatch(timelineContent, /MERGEN::OS/, 'timeline.html cift nokta kaldirilmali');

  const cssContent = fs.readFileSync(cssPath, 'utf8');
  assert.match(cssContent, /body\.hx-v-developer\s*\.stage\s*\{[^}]*width:\s*calc\(100vw\s*-\s*20px\)/, 'developer view genis ekran kokpit genislemesi');
  assert.match(cssContent, /\.btn-cyber-cut/);
  assert.match(cssContent, /\.hx-panel[^}]*clip-path:\s*polygon/, 'hud-vnext.css kesikli panel kurali icermeli');

  const indexPath = path.resolve(__dirname, '..', 'apps', 'hud', 'index.html');
  const indexContent = fs.readFileSync(indexPath, 'utf8');
  assert.match(indexContent, /\.panel[^}]*clip-path:\s*polygon/, 'index.html kesikli panel kurali icermeli');
  assert.match(indexContent, /\.msg\.user\s+\.bub[^}]*clip-path:\s*polygon/, 'index.html kullanici balonu kesikli olmali');
  assert.match(indexContent, /\.msg\.ai\s+\.bub[^}]*clip-path:\s*polygon/, 'index.html AI balonu kesikli olmali');

  const mPath = path.resolve(__dirname, '..', 'apps', 'hud', 'm.html');
  const mContent = fs.readFileSync(mPath, 'utf8');
  assert.match(mContent, /\.cyber-card[^}]*clip-path:\s*polygon/, 'm.html cyber-card kesikli olmali');
  assert.match(mContent, /\.chat-msg[^}]*clip-path:\s*polygon/, 'm.html chat-msg kesikli olmali');
  assert.match(mContent, /\.btn-appr-ok[^}]*clip-path:\s*polygon/, 'm.html onay butonu kesikli olmali');
  assert.match(mContent, /\.btn-appr-no[^}]*clip-path:\s*polygon/, 'm.html red butonu kesikli olmali');

  const sfPath = path.resolve(__dirname, '..', 'apps', 'hud', 'assets', 'hud-surface.css');
  const sfContent = fs.readFileSync(sfPath, 'utf8');
  assert.match(sfContent, /html\.hx-embed\s+\.card[^}]*clip-path:\s*polygon/, 'hud-surface.css gomulu kartlar kesikli olmali');
  assert.match(sfContent, /html\.hx-embed\s+button[^}]*clip-path:\s*polygon/, 'hud-surface.css gomulu butonlar kesikli olmali');

  const prodPath = path.resolve(__dirname, '..', 'apps', 'hud', 'products.html');
  const prodContent = fs.readFileSync(prodPath, 'utf8');
  assert.match(prodContent, /\.card[^}]*clip-path:\s*polygon/, 'products.html kartlar kesikli olmali');
  assert.match(prodContent, /\.pr\s+img[^}]*clip-path:\s*polygon/, 'products.html urun gorseli kesikli olmali');

  const appPath = path.resolve(__dirname, '..', 'apps', 'hud', 'approvals.html');
  const appContent = fs.readFileSync(appPath, 'utf8');
  assert.match(appContent, /\.card[^}]*clip-path:\s*polygon/, 'approvals.html kartlar kesikli olmali');
  assert.match(appContent, /button[^}]*clip-path:\s*polygon/, 'approvals.html onay/red butonlari kesikli olmali');

  const crPath = path.resolve(__dirname, '..', 'apps', 'hud', 'creator.html');
  const crContent = fs.readFileSync(crPath, 'utf8');
  assert.match(crContent, /\.opp-prep-btn[^}]*clip-path:\s*polygon/, 'creator.html firsat radari butonu kesikli olmali');

  // Timeline & Meeting chamfer assertions
  assert.match(timelineContent, /\.timeline-card[^}]*clip-path:\s*polygon/, 'timeline.html timeline karti kesikli olmali');
  assert.match(timelineContent, /\.cyber-panel[^}]*clip-path:\s*polygon/, 'timeline.html cyber panel kesikli olmali');
  assert.match(meetingContent, /\.speech-bubble[^}]*clip-path:\s*polygon/, 'meeting.html konusma balonu kesikli olmali');
  assert.match(meetingContent, /\.action-card[^}]*clip-path:\s*polygon/, 'meeting.html aksiyon karti kesikli olmali');

  // Longform ideas & videos chamfer assertions
  const lfPath = path.resolve(__dirname, '..', 'apps', 'hud', 'longform.html');
  const lfContent = fs.readFileSync(lfPath, 'utf8');
  assert.match(lfContent, /\.idea[^}]*clip-path:\s*polygon/, 'longform.html fikir kutusu kesikli olmali');
  assert.match(lfContent, /\.vid[^}]*clip-path:\s*polygon/, 'longform.html video kutusu kesikli olmali');
  assert.match(sfContent, /html\.hx-embed\s+\.idea[^}]*clip-path:\s*polygon/, 'hud-surface.css tum gomulu fikir kutulari kesikli olmali');

  // DevOps & Skills & Revenue Launch chamfer assertions
  const doContent = fs.readFileSync(path.resolve(__dirname, '..', 'apps', 'hud', 'devops.html'), 'utf8');
  assert.match(doContent, /\.card[^}]*clip-path:\s*polygon/, 'devops.html kartlar kesikli olmali');
  const skContent = fs.readFileSync(path.resolve(__dirname, '..', 'apps', 'hud', 'skills.html'), 'utf8');
  assert.match(skContent, /\.card[^}]*clip-path:\s*polygon/, 'skills.html kartlar kesikli olmali');
  assert.match(skContent, /\.st-active[^}]*clip-path:\s*polygon/, 'skills.html aktif badge kesikli olmali');
  const rlContent = fs.readFileSync(path.resolve(__dirname, '..', 'apps', 'hud', 'revenue-launch.html'), 'utf8');
  assert.match(rlContent, /\.card[^}]*clip-path:\s*polygon/, 'revenue-launch.html kartlar kesikli olmali');

  // Toggle & Hub & Tray chamfer assertions
  const vnCssPath = path.resolve(__dirname, '..', 'apps', 'hud', 'assets', 'hud-vnext.css');
  const vnCssContent = fs.readFileSync(vnCssPath, 'utf8');
  assert.match(vnCssContent, /\.hx-trayh[^}]*clip-path:\s*polygon/, 'hud-vnext.css tepsi tutamak kesikli olmali');
  assert.match(vnCssContent, /\.hx-hubok[^}]*clip-path:\s*polygon/, 'hud-vnext.css hub ok kesikli olmali');
  assert.match(vnCssContent, /\.hx-hcard[^}]*clip-path:\s*polygon/, 'hud-vnext.css hub kartlar kesikli olmali');
  assert.match(sfContent, /\.hx-toggle[^}]*clip-path:\s*polygon/, 'hud-surface.css toggle track kesikli olmali');
  assert.match(sfContent, /\.hx-toggle::before[^}]*clip-path:\s*polygon/, 'hud-surface.css toggle knob kesikli olmali');
});
