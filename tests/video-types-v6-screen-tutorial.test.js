// tests/video-types-v6-screen-tutorial.test.js
// Comprehensive unit tests for Milestone M6: V6 Screen Recording Tutorial (`screen_tutorial`).
// Validates web & desktop schema validation, single window gdigrab construction, strict rejection
// of full desktop capture (-i desktop), 1-to-1 confirmation card (risk 'write'), K0 allowlist enforcement,
// privacy auto-stop (PRIVATE_PROCS, password fields, Mergen Kasa), node video pipeline integration,
// Python rendering (9:16 and 16:9), and sample media clips.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execSync, execFileSync } = require('child_process');

const GV = require('../services/video/generated-visuals');
const VP = require('../services/video/visual-planner');
const ScreenTutor = require('../services/operator/screen-tutor');

const ROOT = path.join(__dirname, '..');
const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

// Studio ortami paths.venvPy ile bulunur (git calisma agacinda da kossun; eski goreli yol orada 14 testi atliyordu)
const VENV_PY = (() => { try { return require('../services/core/paths').venvPy('studio') || ''; } catch (e) { return ''; } })();
const HAS_PYTHON = fs.existsSync(VENV_PY);

// ============================================================================
// 1. Web vs Desktop Schema Validation in validateScreenTutorial
// ============================================================================
test('validateScreenTutorial: validates web and desktop tutorial schemas and enforces constraints', () => {
  assert.equal(typeof GV.validateScreenTutorial, 'function', 'GV.validateScreenTutorial is exported');
  assert.equal(typeof VP.validateScreenTutorial, 'function', 'VP.validateScreenTutorial is exported');
  assert.equal(typeof ScreenTutor.validateScreenTutorial, 'function', 'ScreenTutor.validateScreenTutorial is exported');

  // Valid web tutorial with point array
  assert.deepEqual(GV.validateScreenTutorial({
    type: 'screen_tutorial',
    mode: 'web',
    url: 'http://127.0.0.1:3000/',
    steps: [
      { title: 'Adım 1', say: 'Giriş butonuna tıklayın', point: [100, 200, 300, 80] }
    ]
  }), { valid: true });

  // Valid desktop tutorial with point object
  assert.deepEqual(VP.validateScreenTutorial({
    type: 'screen_tutorial',
    mode: 'desktop',
    windowTitle: 'Not Defteri',
    steps: [
      { title: 'Metin Yaz', say: 'Not Defterine metin girin', point: { x: 50, y: 120, w: 600, h: 400 } }
    ]
  }), { valid: true });

  // Valid step with optional action
  assert.deepEqual(ScreenTutor.validateScreenTutorial({
    type: 'screen_tutorial',
    mode: 'web',
    url: 'https://localhost:3000/app',
    steps: [
      { action: 'click', selector: '#btn-submit', say: 'Formu onaylayın' }
    ]
  }), { valid: true });

  // Rejection: Null or non-object
  assert.equal(GV.validateScreenTutorial(null).valid, false);
  assert.equal(GV.validateScreenTutorial(undefined).valid, false);
  assert.equal(GV.validateScreenTutorial('string').valid, false);

  // Rejection: Invalid type
  assert.equal(GV.validateScreenTutorial({ type: 'kinetic', mode: 'web', url: 'https://a.com', steps: [{}] }).valid, false);

  // Rejection: Invalid mode (not web or desktop)
  assert.equal(GV.validateScreenTutorial({ type: 'screen_tutorial', mode: 'mobile', url: 'https://a.com', steps: [{}] }).valid, false);
  assert.equal(GV.validateScreenTutorial({ type: 'screen_tutorial', mode: 'fullscreen', url: 'https://a.com', steps: [{}] }).valid, false);

  // Rejection: Web mode missing or empty url
  assert.equal(GV.validateScreenTutorial({ type: 'screen_tutorial', mode: 'web', steps: [{}] }).valid, false);
  assert.equal(GV.validateScreenTutorial({ type: 'screen_tutorial', mode: 'web', url: '', steps: [{}] }).valid, false);
  assert.equal(GV.validateScreenTutorial({ type: 'screen_tutorial', mode: 'web', url: '   ', steps: [{}] }).valid, false);

  // Rejection: Desktop mode missing or empty windowTitle
  assert.equal(GV.validateScreenTutorial({ type: 'screen_tutorial', mode: 'desktop', steps: [{}] }).valid, false);
  assert.equal(GV.validateScreenTutorial({ type: 'screen_tutorial', mode: 'desktop', windowTitle: '', steps: [{}] }).valid, false);
  assert.equal(GV.validateScreenTutorial({ type: 'screen_tutorial', mode: 'desktop', windowTitle: '   ', steps: [{}] }).valid, false);

  // Rejection: Empty or non-array steps
  assert.equal(GV.validateScreenTutorial({ type: 'screen_tutorial', mode: 'web', url: 'https://a.com', steps: [] }).valid, false);
  assert.equal(GV.validateScreenTutorial({ type: 'screen_tutorial', mode: 'web', url: 'https://a.com', steps: 'not-array' }).valid, false);

  // Rejection: Invalid point coordinates
  assert.equal(GV.validateScreenTutorial({
    type: 'screen_tutorial',
    mode: 'web',
    url: 'https://a.com',
    steps: [{ point: [10, 20] }] // less than 4 numbers
  }).valid, false);
  assert.equal(GV.validateScreenTutorial({
    type: 'screen_tutorial',
    mode: 'web',
    url: 'https://a.com',
    steps: [{ point: [10, 20, 30, NaN] }]
  }).valid, false);
  assert.equal(GV.validateScreenTutorial({
    type: 'screen_tutorial',
    mode: 'web',
    url: 'https://a.com',
    steps: [{ point: { x: 10, y: 20 } }] // missing w, h
  }).valid, false);
});

// ============================================================================
// 2. Single Window gdigrab Capture & Strict Rejection of -i desktop
// ============================================================================
test('gdigrab argument construction: single window title only; strictly rejects -i desktop', () => {
  assert.equal(typeof ScreenTutor.buildGdigrabArgs, 'function', 'ScreenTutor.buildGdigrabArgs is exported');

  // Valid single window capture argument construction
  const args = ScreenTutor.buildGdigrabArgs({
    windowTitle: 'Not Defteri',
    duration: 15,
    fps: 30,
    outFile: 'workspace/notepad_tutorial.mp4'
  });

  assert.ok(Array.isArray(args), 'buildGdigrabArgs returns argument array');
  assert.ok(args.includes('-f') && args[args.indexOf('-f') + 1] === 'gdigrab', 'Uses ffmpeg gdigrab device');
  assert.ok(args.includes('-i') && args[args.indexOf('-i') + 1] === 'title=Not Defteri', 'Uses title="Not Defteri"');
  assert.ok(args.includes('-t') && args[args.indexOf('-t') + 1] === '15.000', 'Sets duration correctly');
  assert.equal(args[args.length - 1], 'workspace/notepad_tutorial.mp4', 'Output file matches target');

  // Strict check: No "-i desktop" or "desktop" device argument
  const joined = args.join(' ');
  assert.equal(joined.includes('-i desktop'), false, 'Must strictly never contain "-i desktop"');
  assert.equal(joined.includes('desktop'), false, 'Must not reference full desktop');

  // Strict Rejection: desktop input is strictly forbidden
  assert.throws(() => {
    ScreenTutor.buildGdigrabArgs({ windowTitle: 'desktop' });
  }, /DESKTOP_CAPTURE_FORBIDDEN|Full desktop capture/);

  assert.throws(() => {
    ScreenTutor.buildGdigrabArgs({ windowTitle: 'Notepad', input: 'desktop' });
  }, /DESKTOP_CAPTURE_FORBIDDEN|Full desktop capture/);

  assert.throws(() => {
    ScreenTutor.buildGdigrabArgs({ windowTitle: '' });
  }, /WINDOW_TITLE_REQUIRED/);
});

// ============================================================================
// 3. Interactive Confirmation Card (Risk 'write')
// ============================================================================
test('confirmation card: desktop recording requires explicit 1-to-1 confirmation card with risk write', async () => {
  assert.equal(typeof ScreenTutor.buildConfirmationCard, 'function', 'ScreenTutor.buildConfirmationCard is exported');

  const card = ScreenTutor.buildConfirmationCard({
    windowTitle: 'Hesap Makinesi',
    processName: 'calc.exe',
    duration: 20,
    outFile: 'workspace/calc_tutorial.mp4',
    steps: [
      { title: 'Sayı Girin', say: '5 yazın' },
      { title: 'Topla', say: '+ butonuna basın' }
    ]
  });

  assert.ok(card, 'Confirmation card must be an object');
  assert.equal(card.risk, 'write', 'Screen recording risk classification must be write');
  assert.equal(card.windowTitle, 'Hesap Makinesi');
  assert.equal(card.processName, 'calc.exe');
  assert.equal(card.duration, 20);
  assert.equal(card.outFile, 'workspace/calc_tutorial.mp4');
  assert.ok(card.stepsSummary.includes('Adım 1: Sayı Girin'), 'Steps summary must be included in card');

  // Without user approval (ctx.approved !== true), recording must be blocked and return approvalRequired
  const unapprovedRes = await ScreenTutor.recordDesktopWindow({
    windowTitle: 'Hesap Makinesi',
    processName: 'calc.exe',
    duration: 10
  }, { approved: false });

  assert.equal(unapprovedRes.ok, false);
  assert.equal(unapprovedRes.approvalRequired, true);
  assert.equal(unapprovedRes.risk, 'write');
  assert.ok(unapprovedRes.card, 'Approval card must be returned for user review');

  // Request approval through ctx queue if present
  let queuedItem = null;
  const ctxWithQueue = {
    approved: false,
    requestApproval: (tool, data) => {
      queuedItem = { id: 'appr_123', tool, data };
      return queuedItem;
    }
  };

  const queuedRes = await ScreenTutor.recordDesktopWindow({
    windowTitle: 'Hesap Makinesi',
    processName: 'calc.exe',
    duration: 10
  }, ctxWithQueue);

  assert.equal(queuedRes.ok, false);
  assert.equal(queuedRes.queued, 'appr_123');
  assert.equal(queuedItem.tool, 'screen_tutorial_record');
  assert.equal(queuedItem.data.risk, 'write');
});

// ============================================================================
// 4. K0 Allowlist Enforcement
// ============================================================================
test('K0 allowlist enforcement: safe everyday applications permitted; all others rejected', async () => {
  assert.ok(Array.isArray(ScreenTutor.K0_APPS), 'K0_APPS array must exist');
  assert.equal(typeof ScreenTutor.isK0App, 'function', 'ScreenTutor.isK0App is exported');

  // Permitted K0 apps
  const permitted = [
    'notepad.exe',
    'calc.exe',
    'calculatorapp.exe',
    'mspaint.exe',
    'wordpad.exe',
    'write.exe',
    'explorer.exe'
  ];

  for (const app of permitted) {
    assert.equal(ScreenTutor.isK0App(app), true, `${app} must be recognized as safe K0 app`);
    assert.equal(ScreenTutor.isK0App(`C:\\Windows\\System32\\${app}`), true, `Path to ${app} must be recognized`);
    assert.equal(ScreenTutor.isK0App(app.toUpperCase()), true, `Case-insensitive ${app} check`);
  }

  // Disallowed applications (browsers, terminals, code editors, system registry)
  const disallowed = [
    'chrome.exe',
    'msedge.exe',
    'firefox.exe',
    'powershell.exe',
    'cmd.exe',
    'code.exe',
    'devenv.exe',
    'regedit.exe',
    'taskmgr.exe'
  ];

  for (const app of disallowed) {
    assert.equal(ScreenTutor.isK0App(app), false, `${app} must NOT be on K0 allowlist`);
    // Calling recordDesktopWindow with disallowed app must throw K0_DISALLOWED
    await assert.rejects(async () => {
      await ScreenTutor.recordDesktopWindow({
        windowTitle: 'Web Browser',
        processName: app
      }, { approved: true });
    }, /K0_DISALLOWED|not on safe K0 allowlist/);
  }
});

// ============================================================================
// 5. Privacy Guard & Auto-Stop (PRIVATE_PROCS, Password Fields, Mergen Kasa)
// ============================================================================
test('privacy auto-stop: immediate halt and SENSITIVE_ABORT on password managers, password fields, or Mergen Kasa', async () => {
  assert.ok(ScreenTutor.PRIVATE_PROCS instanceof Set, 'PRIVATE_PROCS set must exist');
  assert.equal(typeof ScreenTutor.isPrivateProcess, 'function', 'isPrivateProcess is exported');
  assert.equal(typeof ScreenTutor.isPrivacySensitive, 'function', 'isPrivacySensitive is exported');

  // Verify all specified private processes are registered
  const expectedPrivate = [
    '1password.exe',
    'bitwarden.exe',
    'keepass.exe',
    'keepassxc.exe',
    'lastpass.exe',
    'dashlane.exe',
    'enpass.exe',
    'nordpass.exe',
    'proton pass.exe',
    'credentialuibroker.exe',
    'consent.exe',
    'logonui.exe',
    'lockapp.exe'
  ];

  for (const p of expectedPrivate) {
    assert.equal(ScreenTutor.isPrivateProcess(p), true, `${p} must be recognized as private process`);
    assert.equal(ScreenTutor.isPrivacySensitive({ process: p }), true, `${p} must trigger privacy sensitive flag`);
  }

  // Password fields and Mergen Kasa
  assert.equal(ScreenTutor.isPrivacySensitive({ isPassword: true }), true, 'Password field must trigger privacy sensitivity');
  assert.equal(ScreenTutor.isPrivacySensitive({ title: 'Mergen Kasa - Hesaplar' }), true, 'Mergen Kasa window must trigger privacy sensitivity');
  assert.equal(ScreenTutor.isPrivacySensitive({ url: 'http://localhost:3000/accounts' }), true, 'Mergen /accounts route must trigger privacy sensitivity');
  assert.equal(ScreenTutor.isPrivacySensitive({ url: 'http://localhost:3000/vault' }), true, 'Mergen /vault route must trigger privacy sensitivity');

  // Auto-Stop execution during recordDesktopWindow
  const sensitiveRecord = await ScreenTutor.recordDesktopWindow({
    windowTitle: 'Hesap Makinesi',
    processName: 'calc.exe',
    duration: 10
  }, { approved: true }, {
    checkPrivacy: async () => ({ sensitive: true, reason: 'PRIVATE_PROCS_DETECTED' })
  });

  assert.equal(sensitiveRecord.ok, false);
  assert.equal(sensitiveRecord.aborted, true);
  assert.equal(sensitiveRecord.reason, 'SENSITIVE_ABORT');
  assert.equal(sensitiveRecord.status, 'SENSITIVE_ABORT');
  assert.equal(sensitiveRecord.sensitive, true);
});

// ============================================================================
// 6. Node Video Pipeline Planning & Mode Preservation
// ============================================================================
test('node video pipeline: screen_tutorial recognized as local card visual in planner and mode transformations', () => {
  assert.ok(GV.CARD_TYPES.includes('screen_tutorial'), 'screen_tutorial in GV.CARD_TYPES');
  assert.ok(GV.LOCAL_TYPES.includes('screen_tutorial'), 'screen_tutorial in GV.LOCAL_TYPES');
  assert.ok(VP.LOCAL_VISUAL_TYPES.includes('screen_tutorial'), 'screen_tutorial in VP.LOCAL_VISUAL_TYPES');
  assert.equal(VP.isLocalVisual({ type: 'screen_tutorial' }), true, 'isLocalVisual returns true for screen_tutorial');

  const sb = {
    title: 'Web Platform Tutorial',
    scenes: [
      {
        say: 'Welcome to this step by step tutorial walkthrough.',
        visual: {
          type: 'screen_tutorial',
          mode: 'web',
          url: 'http://127.0.0.1:3000/docs',
          steps: [
            { title: 'Adım 1', say: 'Arama kutusuna tıklayın', point: [120, 200, 400, 60] }
          ]
        }
      }
    ]
  };

  // Preserved in generated mode
  const genResult = GV.apply(sb, 'generated');
  assert.equal(genResult.scenes[0].visual.type, 'screen_tutorial', 'screen_tutorial preserved in generated mode');

  // Preserved in mixed mode
  const mixResult = GV.apply(sb, 'mixed');
  assert.equal(mixResult.scenes[0].visual.type, 'screen_tutorial', 'screen_tutorial preserved in mixed mode');

  // Planner routes screen_tutorial as local card visual
  const planned = VP.plan(sb, { stock: true, image: true });
  assert.equal(planned.scenes[0].visual.type, 'screen_tutorial', 'screen_tutorial preserved in plan');
  assert.equal(planned.visual_plan.decisions[0].source, 'card', 'decision source is card');
});

test('planner screen_tutorial: defaults to desktop Not Defteri mode when url is omitted, never mergen.local', () => {
  // 1. inferVisualType when say matches tutorial regex and url is omitted
  const inferred1 = VP.inferVisualType({ say: 'Click the menu item to configure application settings.' });
  assert.equal(inferred1.type, 'screen_tutorial');
  assert.equal(inferred1.mode, 'desktop');
  assert.equal(inferred1.windowTitle, 'Not Defteri');
  assert.equal(inferred1.url, undefined);
  assert.ok(!JSON.stringify(inferred1).includes('mergen.local'), 'Must never output mergen.local');

  // 2. inferVisualType when steps are provided without url
  const inferred2 = VP.inferVisualType({ steps: [{ title: 'Adım 1', say: 'Notları düzenleyin' }] });
  assert.equal(inferred2.type, 'screen_tutorial');
  assert.equal(inferred2.mode, 'desktop');
  assert.equal(inferred2.windowTitle, 'Not Defteri');
  assert.ok(!JSON.stringify(inferred2).includes('mergen.local'));

  // 3. inferVisualType when explicit windowTitle is provided without url
  const inferred3 = VP.inferVisualType({ windowTitle: 'Hesap Makinesi', steps: [{ title: 'Adım 1' }] });
  assert.equal(inferred3.type, 'screen_tutorial');
  assert.equal(inferred3.mode, 'desktop');
  assert.equal(inferred3.windowTitle, 'Hesap Makinesi');

  // 4. inferVisualType when url is explicitly provided
  const inferred4 = VP.inferVisualType({ url: 'http://127.0.0.1:3000/', steps: [{ title: 'Adım 1' }] });
  assert.equal(inferred4.type, 'screen_tutorial');
  assert.equal(inferred4.mode, 'web');
  assert.equal(inferred4.url, 'http://127.0.0.1:3000/');

  // 5. Full storyboard plan with tutorial scene lacking url
  const sb = {
    title: 'Notepad Tutorial',
    scenes: [
      { say: 'Follow these steps to configure settings in the desktop app.' }
    ]
  };
  const planned = VP.plan(sb);
  const scnVis = planned.scenes[0].visual;
  assert.equal(scnVis.type, 'screen_tutorial');
  assert.equal(scnVis.mode, 'desktop');
  assert.equal(scnVis.windowTitle, 'Not Defteri');
  assert.ok(!JSON.stringify(planned).includes('mergen.local'), 'Storyboard plan must not contain mergen.local');
});

// ============================================================================
// 7. Python ScreenTutorialBG, draw_screen_tutorial, and 16:9 Longform Rendering
// ============================================================================
test('python screen_tutorial: ScreenTutorialBG and draw_screen_tutorial frame rendering (9:16 and 16:9)', { skip: !HAS_PYTHON }, () => {
  const code = `
import sys
from PIL import Image
import studio.studio as S
import studio.longform as LF

ch = S.CHANNELS['ai']

# 1. Test build_gdigrab_cmd security in Python
try:
    S.build_gdigrab_cmd("desktop", duration=10)
    assert False, "Should have raised ValueError on desktop"
except ValueError as ex:
    assert "strictly forbidden" in str(ex)

# Test valid single window command
cmd = S.build_gdigrab_cmd("Not Defteri", duration=5, fps=30, out_path="test_win.mp4")
assert "-i" in cmd and "title=Not Defteri" in cmd[cmd.index("-i") + 1]
assert "-i desktop" not in " ".join(cmd)

# 2. Test is_k0_app and is_privacy_sensitive in Python
assert S.is_k0_app("notepad.exe") is True
assert S.is_k0_app("calc.exe") is True
assert S.is_k0_app("chrome.exe") is False

is_sens, reason = S.is_privacy_sensitive("1password.exe")
assert is_sens is True and reason == "PRIVATE_PROCESS"

is_sens_pw, reason_pw = S.is_privacy_sensitive(is_password=True)
assert is_sens_pw is True and reason_pw == "PASSWORD_FIELD"

# 3. Test ScreenTutorialBG for 9:16 vertical
v_vert = {
    'type': 'screen_tutorial',
    'mode': 'web',
    'url': 'http://127.0.0.1:3000/',
    'aspect': '9:16',
    'steps': [
        {'title': 'Adım 1', 'say': 'Menüye tıklayın', 'point': [120, 500, 300, 70]},
        {'title': 'Adım 2', 'say': 'Seçeneği belirleyin', 'point': [500, 700, 360, 75]}
    ]
}

bg_vert = S.ScreenTutorialBG(v_vert, dur=4.0, ch=ch, is_horiz=False)
f_vert0 = bg_vert.frame(0.5)
f_vert1 = bg_vert.frame(2.8)
bg_vert.close()

assert f_vert0.size == (1080, 1920), f"Expected 1080x1920, got {f_vert0.size}"
assert f_vert1.size == (1080, 1920), f"Expected 1080x1920, got {f_vert1.size}"
assert f_vert0.tobytes() != f_vert1.tobytes(), "Frames across steps must animate cursor and highlights"

# 4. Test ScreenTutorialBG for 16:9 horizontal
v_horiz = {
    'type': 'screen_tutorial',
    'mode': 'desktop',
    'windowTitle': 'Not Defteri',
    'aspect': '16:9',
    'steps': [
        {'title': 'Adım 1', 'say': 'Yeni dosya açın', 'point': [200, 300, 280, 60]}
    ]
}

bg_horiz = S.ScreenTutorialBG(v_horiz, dur=3.0, ch=ch, is_horiz=True)
f_horiz0 = bg_horiz.frame(1.0)
bg_horiz.close()
assert f_horiz0.size == (1920, 1080), f"Expected 1920x1080, got {f_horiz0.size}"

# 5. Test direct draw_screen_tutorial and verify realistic Windows 11 Notepad layout (no fake 'İşlemler', real text in step 2)
im_test = Image.new("RGBA", (1080, 1920), (10, 14, 22, 255))
S.draw_screen_tutorial(im_test, 1.2, 4.0, v_vert, ch=ch, is_horiz=False)
assert im_test.size == (1080, 1920)

# Verify desktop Notepad layout at Step 1 (t=1.0s) vs Step 2 (t=3.0s) in a 3-step 6s tutorial
v_notepad = {
    'type': 'screen_tutorial',
    'mode': 'desktop',
    'windowTitle': 'Not Defteri',
    'aspect': '9:16',
    'steps': [
        {'title': 'Yeni Belge Aç', 'say': 'Yeni bir metin belgesi oluşturun'},
        {'title': 'Notları Yaz', 'say': 'Toplantı notlarını belgeye ekleyin'},
        {'title': 'Belgeyi Kaydet', 'say': 'Dosyayı kaydedin'}
    ]
}
im_step1 = Image.new("RGBA", (1080, 1920), (10, 14, 22, 255))
im_step2 = Image.new("RGBA", (1080, 1920), (10, 14, 22, 255))
S.draw_screen_tutorial(im_step1, 1.0, 6.0, v_notepad, ch=ch, is_horiz=False)
S.draw_screen_tutorial(im_step2, 3.0, 6.0, v_notepad, ch=ch, is_horiz=False)
# Editor text region (x: 100..600, y: 690..860; pencere 2026-11-18 yatay) must have bright text pixels in Step 2 that are absent in Step 1
import numpy as np
arr1 = np.array(im_step1.crop((100, 690, 600, 860)).convert("L"))
arr2 = np.array(im_step2.crop((100, 690, 600, 860)).convert("L"))
bright1 = int((arr1 > 150).sum())
bright2 = int((arr2 > 150).sum())
assert bright2 > bright1 + 100, f"Step 2 must render typed text in editor area (bright1={bright1}, bright2={bright2})"

print("SUCCESS_SCREEN_TUTORIAL_RENDERING")
`;
  const out = execFileSync(VENV_PY, ['-c', code], { cwd: ROOT, encoding: 'utf8' });
  assert.ok(out.includes('SUCCESS_SCREEN_TUTORIAL_RENDERING'), 'Python screen tutorial rendering verified');

  // Verify studio.py does not contain fake button label 'İşlemler' in draw_screen_tutorial
  const pyStudio = src('studio/studio.py');
  assert.ok(!pyStudio.includes('"İşlemler"'), 'draw_screen_tutorial must not use fake button name İşlemler');
  assert.ok(pyStudio.includes('"Dosya"') && pyStudio.includes('"Düzenle"') && pyStudio.includes('"Görünüm"'), 'draw_screen_tutorial must render real Notepad menu bar');
});

// ============================================================================
// 8. Sample Media Clips Verification
// ============================================================================
test('sample media clips: screen_tutorial.mp4 and screen_tutorial.png exist with valid streams', { skip: !fs.existsSync(path.join(ROOT, 'workspace', 'video-types-samples')) && 'ornek klasoru yok (workspace git disi)' }, () => {
  const samplesDir = path.join(ROOT, 'workspace', 'video-types-samples');
  const mp4Path = path.join(samplesDir, 'screen_tutorial.mp4');
  const pngPath = path.join(samplesDir, 'screen_tutorial.png');

  assert.ok(fs.existsSync(mp4Path), 'Sample video screen_tutorial.mp4 must exist');
  assert.ok(fs.existsSync(pngPath), 'Hero frame screen_tutorial.png must exist');

  const mp4Size = fs.statSync(mp4Path).size;
  const pngSize = fs.statSync(pngPath).size;

  assert.ok(mp4Size > 10240, `screen_tutorial.mp4 size (${mp4Size}) must be > 10 KB`);
  assert.ok(pngSize > 10240, `screen_tutorial.png size (${pngSize}) must be > 10 KB`);

  // Verify streams via ffprobe
  const probeCmd = `ffprobe -v error -show_entries stream=index,codec_type,codec_name,width,height,duration -of json "${mp4Path}"`;
  const probeOut = execSync(probeCmd, { encoding: 'utf8' });
  const info = JSON.parse(probeOut);

  const vStream = info.streams.find(s => s.codec_type === 'video');

  assert.ok(vStream, 'Valid video stream must be present in screen_tutorial.mp4');
  assert.equal(vStream.codec_name, 'h264', 'Video stream codec must be h264');
  assert.equal(vStream.width, 1080, 'Video width must be 1080');
  assert.equal(vStream.height, 1920, 'Video height must be 1920');
  assert.ok(parseFloat(vStream.duration) >= 5.0 && parseFloat(vStream.duration) <= 10.0, 'Video duration must be between 5.0 and 10.0 seconds');
});
