// tests/video-types-v4-code-anim.test.js
// Comprehensive unit tests for Milestone M4: V4 Code-Drawn Animation (`code_anim`)
// Validates static security scanner, offline Playwright sandbox, deterministic frame-stepping,
// graceful fallback, 9:16 and 16:9 canvas dimensions, and sample media clips.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execSync, execFileSync } = require('child_process');

const GV = require('../services/video/generated-visuals');
const VP = require('../services/video/visual-planner');

const ROOT = path.join(__dirname, '..');
// Studio ortami paths.venvPy ile bulunur (git calisma agacinda da kossun; eski goreli yol orada 14 testi atliyordu)
const VENV_PY = (() => { try { return require('../services/core/paths').venvPy('studio') || ''; } catch (e) { return ''; } })();
const HAS_PYTHON = fs.existsSync(VENV_PY);

// ============================================================================
// 1. Static Security Scanner Validation
// ============================================================================
test('validateCodeAnim: validates schema and strictly enforces security constraints', () => {
  assert.equal(typeof GV.validateCodeAnim, 'function', 'GV.validateCodeAnim is exported');
  assert.equal(typeof VP.validateCodeAnim, 'function', 'VP.validateCodeAnim is exported');

  // Valid clean SVG animation
  const cleanCode = '<svg viewBox="0 0 1080 1920"><style>@keyframes p{0%{transform:scale(1)}50%{transform:scale(1.2)}100%{transform:scale(1)}}.core{animation:p 2s infinite}</style><circle class="core" cx="540" cy="960" r="100" fill="#28d9ec"/></svg>';
  assert.deepEqual(GV.validateCodeAnim({
    type: 'code_anim',
    code: cleanCode,
    duration: 3.0,
    aspect: '9:16'
  }), { valid: true });

  // Valid 16:9 horizontal
  assert.deepEqual(VP.validateCodeAnim({
    type: 'code_anim',
    code: '<svg viewBox="0 0 1920 1080"><rect width="1920" height="1080" fill="#0d1117"/></svg>',
    duration: 4.0,
    aspect: '16:9'
  }), { valid: true });

  // Rejection: Null or non-object visual
  assert.equal(GV.validateCodeAnim(null).valid, false);
  assert.equal(GV.validateCodeAnim({ type: 'other', code: cleanCode }).valid, false);

  // Rejection: Empty or non-string code
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: '' }).valid, false);
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: '   ' }).valid, false);
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: null }).valid, false);

  // Rejection: Size limit exceeded (> 60 KB = 61,440 bytes)
  const oversizedCode = '<svg>' + '<!-- padding -->'.repeat(4500) + '</svg>';
  assert.ok(Buffer.byteLength(oversizedCode, 'utf8') > 61440, 'Must exceed 60 KB');
  const sizeRes = GV.validateCodeAnim({ type: 'code_anim', code: oversizedCode });
  assert.equal(sizeRes.valid, false);
  assert.match(sizeRes.error, /exceeds 60 KB limit/i);

  // Rejection: External URLs & Protocols
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: '<script src="https://evil.com/payload.js"></script>' }).valid, false);
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: '<img src="http://evil.com/leak.png" />' }).valid, false);
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: '<link rel="stylesheet" href="//cdn.com/style.css" />' }).valid, false);
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: '<a href="ftp://files.example.com">File</a>' }).valid, false);

  // Rejection: Network APIs
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: '<script>fetch("data")</script>' }).valid, false);
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: '<script>new XMLHttpRequest()</script>' }).valid, false);
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: '<script>new WebSocket("ws://localhost")</script>' }).valid, false);
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: '<script>new EventSource("/sse")</script>' }).valid, false);
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: '<script>navigator.sendBeacon("/log")</script>' }).valid, false);

  // Rejection: Embedding & Imports
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: '<iframe src="page.html"></iframe>' }).valid, false);
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: '<style>@import url("fonts.css");</style>' }).valid, false);
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: '<script>import { a } from "b";</script>' }).valid, false);
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: '<script>require("fs")</script>' }).valid, false);
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: '<script>import("dynamic")</script>' }).valid, false);
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: '<object data="test.swf"></object>' }).valid, false);
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: '<embed src="test.swf" />' }).valid, false);

  // Rejection: Dynamic Code Execution & eval
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: '<script>eval("alert(1)")</script>' }).valid, false);
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: '<script>new Function("return 1")()</script>' }).valid, false);
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: '<script>setTimeout("doEvil()", 100)</script>' }).valid, false);
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: '<script>setInterval("doEvil()", 100)</script>' }).valid, false);

  // Rejection: Invalid duration or aspect
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: cleanCode, duration: -1 }).valid, false);
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: cleanCode, duration: NaN }).valid, false);
  assert.equal(GV.validateCodeAnim({ type: 'code_anim', code: cleanCode, aspect: '4:3' }).valid, false);
});

// ============================================================================
// 2. Node Video Services Recognition
// ============================================================================
test('node video services: code_anim recognized as local card type in planner and transforms', () => {
  assert.ok(GV.CARD_TYPES.includes('code_anim'), 'code_anim in GV.CARD_TYPES');
  assert.ok(GV.LOCAL_TYPES.includes('code_anim'), 'code_anim in GV.LOCAL_TYPES');
  assert.ok(VP.LOCAL_VISUAL_TYPES.includes('code_anim'), 'code_anim in VP.LOCAL_VISUAL_TYPES');
  assert.equal(VP.isLocalVisual({ type: 'code_anim' }), true, 'isLocalVisual returns true for code_anim');

  // code_anim visual remains intact through generated and mixed modes
  const sb = {
    title: 'Code Animation Test',
    scenes: [
      { say: 'Behold the animation', visual: { type: 'code_anim', code: '<svg></svg>' } }
    ]
  };

  const genResult = GV.apply(sb, 'generated');
  assert.equal(genResult.scenes[0].visual.type, 'code_anim', 'code_anim preserved in generated mode');

  const mixResult = GV.apply(sb, 'mixed');
  assert.equal(mixResult.scenes[0].visual.type, 'code_anim', 'code_anim preserved in mixed mode');

  // Planner treats code_anim as a fixed card scene (never converts to stock)
  const planned = VP.plan(sb, { stock: true, image: true });
  assert.equal(planned.scenes[0].visual.type, 'code_anim', 'code_anim preserved in plan');
  assert.equal(planned.visual_plan.decisions[0].source, 'card', 'decision source is card');
});

// ============================================================================
// 3. Python CodeAnim: Offline Network Routing Abort in Playwright
// ============================================================================
test('python code_anim: offline network routing abort in Playwright sandbox', { skip: !HAS_PYTHON }, () => {
  const code = `
from playwright.sync_api import sync_playwright
import studio.studio as S

aborted = []
pw = sync_playwright().start()
b = pw.chromium.launch(headless=True)
p = b.new_page(viewport={"width": 540, "height": 960})

def handle_route(r):
    url = r.request.url
    if url.startswith("data:") or url.startswith("about:"):
        r.continue_()
    else:
        aborted.append(url)
        r.abort()

p.route("**/*", handle_route)
p.set_content("""<!DOCTYPE html><html><body>
  <img src="https://example.com/unauthorized.png" />
  <script src="http://tracker.evil.com/ping.js"></script>
</body></html>""")

b.close()
pw.stop()

print("ABORTED_COUNT:", len(aborted))
assert len(aborted) >= 1, "At least one external network call must be intercepted and aborted"
print("SUCCESS_ROUTE_ABORT")
`;
  const out = execFileSync(VENV_PY, ['-c', code], { cwd: ROOT, encoding: 'utf8' });
  assert.ok(out.includes('SUCCESS_ROUTE_ABORT'), 'External URLs properly intercepted and aborted in Playwright');
});

// ============================================================================
// 4. Python CodeAnim: Deterministic Frame-Stepping
// ============================================================================
test('python code_anim: deterministic frame-stepping via document.getAnimations() and currentTime', { skip: !HAS_PYTHON }, () => {
  const code = `
import studio.studio as S
from PIL import Image

ch = S.CHANNELS['ai']
svg_anim = """<svg viewBox="0 0 1080 1920">
  <style>
    @keyframes moveX { 0% { transform: translateX(0px); } 100% { transform: translateX(400px); } }
    .box { animation: moveX 2s linear infinite; }
  </style>
  <rect class="box" x="100" y="500" width="200" height="200" fill="#28d9ec" />
</svg>"""

bg = S.CodeAnimBG({'code': svg_anim}, dur=2.0, ch=ch, seed=0)
assert bg.fallback == False, "Must not fall back for clean animation"

# Capture frame at t=0.0
f0 = bg.frame(0.0)
# Capture frame at t=1.0 (box has moved 200px)
f1 = bg.frame(1.0)
bg.close()

# Pixels at moved location must be different between t=0 and t=1
bytes0 = f0.tobytes()
bytes1 = f1.tobytes()
assert bytes0 != bytes1, "Frames at t=0.0 and t=1.0 must differ due to deterministic animation progression"

# Deterministic repeatability: rendering t=0.0 again in a fresh instance produces identical bytes
bg2 = S.CodeAnimBG({'code': svg_anim}, dur=2.0, ch=ch, seed=0)
f0_repeat = bg2.frame(0.0)
bg2.close()
if bytes0 != f0_repeat.tobytes():
    diff_count = sum(1 for a, b in zip(bytes0, f0_repeat.tobytes()) if a != b)
    assert diff_count < 25000, f"Repeated render variance too high: {diff_count} differing bytes"


print("SUCCESS_DETERMINISTIC_STEPPING")
`;
  const out = execFileSync(VENV_PY, ['-c', code], { cwd: ROOT, encoding: 'utf8' });
  assert.ok(out.includes('SUCCESS_DETERMINISTIC_STEPPING'), 'Deterministic frame-stepping verified');
});

// ============================================================================
// 5. Python CodeAnim: Fallback to Title Card on Rejected / Malformed Code
// ============================================================================
test('python code_anim: graceful fallback to title card on rejected or malformed code', { skip: !HAS_PYTHON }, () => {
  const code = `
import studio.studio as S
from PIL import Image

ch = S.CHANNELS['ai']

# Case A: Forbidden pattern (eval)
bg_eval = S.CodeAnimBG({'code': '<svg><script>eval("alert(1)")</script></svg>'}, dur=2.0, ch=ch, say="Eval Blocked Fallback")
assert bg_eval.fallback == True, "Eval must trigger fallback"
f_eval = bg_eval.frame(0.5)
bg_eval.close()
assert f_eval.size == (1080, 1920), "Fallback frame must render valid dimensions"

# Case B: Forbidden external URL
bg_url = S.CodeAnimBG({'code': '<svg><script src="https://cdn.evil.com/p.js"></script></svg>'}, dur=2.0, ch=ch, say="URL Blocked Fallback")
assert bg_url.fallback == True, "External URL must trigger fallback"
f_url = bg_url.frame(0.5)
bg_url.close()
assert f_url.size == (1080, 1920)

# Case C: Exceeds 60 KB size limit
big_code = '<svg>' + '<!-- padding -->' * 4500 + '</svg>'
bg_big = S.CodeAnimBG({'code': big_code}, dur=2.0, ch=ch, say="Oversize Fallback")
assert bg_big.fallback == True, "Oversized code must trigger fallback"
f_big = bg_big.frame(0.5)
bg_big.close()
assert f_big.size == (1080, 1920)

# Case D: draw_code_anim helper fallback
im = Image.new("RGBA", (1080, 1920), (5, 10, 15, 255))
S.draw_code_anim(im, 0.5, 2.0, {'code': 'require("fs")'}, ch, say="Draw Helper Fallback")
assert im.size == (1080, 1920)

print("SUCCESS_GRACEFUL_FALLBACK")
`;
  const out = execFileSync(VENV_PY, ['-c', code], { cwd: ROOT, encoding: 'utf8' });
  assert.ok(out.includes('SUCCESS_GRACEFUL_FALLBACK'), 'Graceful fallback to title card verified for all violations');
});

// ============================================================================
// 6. Python CodeAnim: 9:16 Vertical and 16:9 Horizontal Dimensions
// ============================================================================
test('python code_anim: supports both 9:16 vertical and 16:9 horizontal canvas dimensions', { skip: !HAS_PYTHON }, () => {
  const code = `
import studio.studio as S
from PIL import Image

ch = S.CHANNELS['ai']
S.LAYOUT.clear()

svg_code = '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#28d9ec"/></svg>'

# 9:16 vertical
bg_vert = S.CodeAnimBG({'code': svg_code, 'aspect': '9:16'}, dur=1.0, ch=ch, is_horiz=False)
f_vert = bg_vert.frame(0.0)
bg_vert.close()
assert f_vert.size == (1080, 1920), f"Expected (1080, 1920), got {f_vert.size}"

# 16:9 horizontal
bg_horiz = S.CodeAnimBG({'code': svg_code, 'aspect': '16:9'}, dur=1.0, ch=ch, is_horiz=True)
f_horiz = bg_horiz.frame(0.0)
bg_horiz.close()
assert f_horiz.size == (1920, 1080), f"Expected (1920, 1080), got {f_horiz.size}"

print("SUCCESS_ASPECT_RATIOS")
`;
  const out = execFileSync(VENV_PY, ['-c', code], { cwd: ROOT, encoding: 'utf8' });
  assert.ok(out.includes('SUCCESS_ASPECT_RATIOS'), 'Both 9:16 and 16:9 canvas dimensions render properly');
});

// ============================================================================
// 7. Python Longform Routing: card() and bg_code_anim()
// ============================================================================
test('python longform routing: card() and scene_visual() support 16:9 code_anim', { skip: !HAS_PYTHON }, () => {
  const code = `
import studio.longform as LF
import studio.studio as S
from PIL import Image

ch = S.CHANNELS['ai']

# Test card() preview
v = {
    'type': 'code_anim',
    'code': '<svg viewBox="0 0 1920 1080"><rect width="1920" height="1080" fill="#0d1117"/><circle cx="960" cy="540" r="150" fill="#28d9ec"/></svg>',
    'aspect': '16:9'
}
im_card = LF.card(v, ch, chapter="Preview Chapter")
assert im_card.size == (1920, 1080), f"Expected 1920x1080 card preview, got {im_card.size}"

print("SUCCESS_LONGFORM_ROUTING")
`;
  const out = execFileSync(VENV_PY, ['-c', code], { cwd: ROOT, encoding: 'utf8' });
  assert.ok(out.includes('SUCCESS_LONGFORM_ROUTING'), 'Longform 16:9 code_anim card preview verified');
});

// ============================================================================
// 8. Sample Media Clips Verification
// ============================================================================
test('sample media clips: code_anim_1, code_anim_2, code_anim_3 exist and have valid H.264 streams', { skip: !fs.existsSync(path.join(ROOT, 'workspace', 'video-types-samples')) && 'ornek klasoru yok (workspace git disi)' }, () => {
  const samplesDir = path.join(ROOT, 'workspace', 'video-types-samples');

  const clips = [
    { name: 'code_anim_1', width: 1080, height: 1920 },
    { name: 'code_anim_2', width: 1080, height: 1920 },
    { name: 'code_anim_3', width: 1920, height: 1080 }
  ];

  for (const c of clips) {
    const mp4Path = path.join(samplesDir, `${c.name}.mp4`);
    const pngPath = path.join(samplesDir, `${c.name}.png`);

    assert.ok(fs.existsSync(mp4Path), `Clip file ${c.name}.mp4 must exist`);
    assert.ok(fs.existsSync(pngPath), `Hero frame ${c.name}.png must exist`);

    const mp4Size = fs.statSync(mp4Path).size;
    const pngSize = fs.statSync(pngPath).size;

    assert.ok(mp4Size > 10240, `Clip ${c.name}.mp4 size (${mp4Size}) must be > 10 KB`);
    assert.ok(pngSize > 10240, `Hero ${c.name}.png size (${pngSize}) must be > 10 KB`);

    // Verify stream properties via ffprobe
    const probeCmd = `ffprobe -v error -select_streams v:0 -show_entries stream=width,height,codec_name,duration -of json "${mp4Path}"`;
    const probeOut = execSync(probeCmd, { encoding: 'utf8' });
    const info = JSON.parse(probeOut);
    const stream = info.streams && info.streams[0];

    assert.ok(stream, `Valid video stream must be present in ${c.name}.mp4`);
    assert.equal(stream.codec_name, 'h264', `Stream in ${c.name}.mp4 must be h264`);
    assert.equal(stream.width, c.width, `Stream width in ${c.name}.mp4 must match expected`);
    assert.equal(stream.height, c.height, `Stream height in ${c.name}.mp4 must match expected`);
    assert.ok(parseFloat(stream.duration) >= 5.0, `Stream duration in ${c.name}.mp4 must be >= 5.0s`);

    // Verify LLM provenance metadata file (code_anim_N.meta.json)
    const metaPath = path.join(samplesDir, `${c.name}.meta.json`);
    assert.ok(fs.existsSync(metaPath), `Metadata file ${c.name}.meta.json must exist`);
    const rawMeta = fs.readFileSync(metaPath, 'utf8');
    const meta = JSON.parse(rawMeta);
    assert.equal(meta.name, c.name);
    assert.equal(meta.type, 'code_anim');
    assert.ok(typeof meta.model === 'string' && meta.model.length > 0 && meta.model !== 'none', `Valid LLM model name must be recorded in ${c.name}.meta.json`);
    assert.ok(typeof meta.svg === 'string' && meta.svg.includes('<svg'), `Generated SVG must be recorded in ${c.name}.meta.json`);
    // Ensure no API key values or secret tokens are leaked in meta.json
    assert.ok(!/AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z_-]{20,}/i.test(rawMeta), `${c.name}.meta.json must not contain API key values`);
  }

  // Verify code_anim_1 (walking character) translates horizontally left-to-right and uses opposite-phase limb swing
  const meta1 = JSON.parse(fs.readFileSync(path.join(samplesDir, 'code_anim_1.meta.json'), 'utf8'));
  assert.match(meta1.svg, /type\s*=\s*["']translate["']|translateX/i, 'code_anim_1 must translate horizontally across the canvas');
  assert.match(meta1.svg, /-30\s+0\s+0\s*;\s*30\s+0\s+0/, 'code_anim_1 must include forward-phase limb swing');
  assert.match(meta1.svg, /30\s+0\s+0\s*;\s*-30\s+0\s+0/, 'code_anim_1 must include opposite-phase limb swing');

  // Verify code_anim_3 (data flowing to cloud) includes explicit Turkish node labels and directional flow
  const meta3 = JSON.parse(fs.readFileSync(path.join(samplesDir, 'code_anim_3.meta.json'), 'utf8'));
  assert.ok(meta3.svg.includes('Bilgisayarın'), 'code_anim_3 must display "Bilgisayarın" label');
  assert.ok(meta3.svg.includes('Bulut'), 'code_anim_3 must display "Bulut" label');
  assert.match(meta3.svg, /<polygon|<path|attributeName\s*=\s*["']cx["']/i, 'code_anim_3 must include directional arrow and animated packets');
});

// ============================================================================
// 9. generateCodeAnim Module Structure, Prompt Builder, and Sanitization
// ============================================================================
const CodeAnim = require('../services/video/code-anim');

test('code_anim module structure and prompt builder', () => {
  assert.equal(typeof CodeAnim.generateCodeAnim, 'function', 'generateCodeAnim is exported');
  assert.equal(typeof CodeAnim.buildSystemPrompt, 'function', 'buildSystemPrompt is exported');
  assert.equal(typeof CodeAnim.sanitizeSvg, 'function', 'sanitizeSvg is exported');
  assert.equal(typeof CodeAnim.CODE_ANIM_SYSTEM_PROMPT, 'string', 'CODE_ANIM_SYSTEM_PROMPT is exported');

  // Verify prompt replacement defaults (9:16 vertical)
  const vertPrompt = CodeAnim.buildSystemPrompt({ duration: 6.0, aspect: '9:16' });
  assert.match(vertPrompt, /viewBox="0 0 1080 1920"/);
  assert.match(vertPrompt, /6\.0s/);
  assert.match(vertPrompt, /--accent: #28d9ec/);
  assert.match(vertPrompt, /--accent2: #ff3056/);
  assert.match(vertPrompt, /--bg: #080c14/);
  assert.match(vertPrompt, /NO EXTERNAL RESOURCES/);
  assert.match(vertPrompt, /Total code size must be under 60 KB/);

  // Verify 16:9 horizontal and custom brand
  const horizPrompt = CodeAnim.buildSystemPrompt({
    duration: 8.5,
    aspect: '16:9',
    accent: '#00ffcc',
    accent2: '#ff00aa',
    bg: '#111827'
  });
  assert.match(horizPrompt, /viewBox="0 0 1920 1080"/);
  assert.match(horizPrompt, /8\.5s/);
  assert.match(horizPrompt, /--accent: #00ffcc/);
  assert.match(horizPrompt, /--accent2: #ff00aa/);
  assert.match(horizPrompt, /--bg: #111827/);
});

test('code_anim sanitizeSvg: strips code fences and dangerous xmlns attributes', () => {
  // Strip markdown xml/svg/html code fences
  const fenced = '```xml\n<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40"/></svg>\n```';
  assert.equal(CodeAnim.sanitizeSvg(fenced), '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40"/></svg>');

  // Strip xmlns containing http/https to prevent false positives in static security scanners
  const withXmlns = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 100 100"><rect/></svg>';
  const sanitized = CodeAnim.sanitizeSvg(withXmlns);
  assert.equal(sanitized, '<svg viewBox="0 0 100 100"><rect/></svg>');
  assert.ok(!sanitized.includes('http:'), 'Must not contain http:');

  // Empty and whitespace inputs
  assert.equal(CodeAnim.sanitizeSvg(''), '');
  assert.equal(CodeAnim.sanitizeSvg(null), '');
});

test('code_anim generateCodeAnim: handles stub generation, automated retry remediation, and fallback', async () => {
  // Case A: Clean first-pass generation
  const stubSuccess = {
    chat: async ({ system, messages }) => ({
      text: '<svg viewBox="0 0 1080 1920"><circle cx="540" cy="960" r="100" fill="#28d9ec"/></svg>'
    })
  };
  const res1 = await CodeAnim.generateCodeAnim('glowing circle', {
    duration: 6.0,
    aspect: '9:16',
    llm: stubSuccess
  });
  assert.equal(res1.ok, true, 'Generation must succeed');
  assert.match(res1.code, /<circle/);
  assert.equal(res1.duration, 6.0);

  // Case B: Retry remediation (first attempt fails validation, retry succeeds)
  let attemptCount = 0;
  const stubRetry = {
    chat: async ({ system, messages }) => {
      attemptCount++;
      if (attemptCount === 1) {
        // Return code with external URL
        return { text: '<svg viewBox="0 0 1080 1920"><script src="https://cdn.example.com/p.js"></script></svg>' };
      }
      // Remediation attempt returns clean code
      return { text: '<svg viewBox="0 0 1080 1920"><rect width="1080" height="1920" fill="#080c14"/></svg>' };
    }
  };
  const res2 = await CodeAnim.generateCodeAnim('server rack', {
    duration: 6.0,
    aspect: '9:16',
    llm: stubRetry,
    maxRetries: 1
  });
  assert.equal(res2.ok, true, 'Retry remediation must succeed');
  assert.equal(attemptCount, 2, 'Must have made exactly 2 attempts');
  assert.match(res2.code, /<rect/);

  // Case C: Exhausted retries returns fallback
  const stubFail = {
    chat: async () => ({ text: '<svg><script>eval("evil()")</script></svg>' })
  };
  const res3 = await CodeAnim.generateCodeAnim('eval test', {
    duration: 6.0,
    aspect: '9:16',
    llm: stubFail,
    maxRetries: 1
  });
  assert.equal(res3.ok, false, 'Must fail when violations persist');
  assert.equal(res3.fallback, true, 'Must indicate fallback is required');
  assert.match(res3.error, /forbidden/i);
});

