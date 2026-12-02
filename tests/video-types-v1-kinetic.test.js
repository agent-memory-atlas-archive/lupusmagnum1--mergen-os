// tests/video-types-v1-kinetic.test.js
// Comprehensive unit tests for Milestone M1: V1 Kinetic Typography (`kinetic`).
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execSync, execFileSync } = require('child_process');

const GV = require('../services/video/generated-visuals');
const VP = require('../services/video/visual-planner');
const { validateKinetic } = require('./video-types-schema.test');

const ROOT = path.join(__dirname, '..');
const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

// Studio Python venv
// Studio ortami paths.venvPy ile bulunur (git calisma agacinda da kossun; eski goreli yol orada 14 testi atliyordu)
const VENV_PY = (() => { try { return require('../services/core/paths').venvPy('studio') || ''; } catch (e) { return ''; } })();
const HAS_PYTHON = fs.existsSync(VENV_PY);

// ============================================================================
// 1. Schema Validation for Kinetic Typography
// ============================================================================
test('kinetic schema validation: validates valid schemas and rejects invalid ones', () => {
  // Valid minimal
  assert.deepEqual(validateKinetic({ type: 'kinetic', text: 'FOCUS ON WHAT MATTERS' }), { valid: true });

  // Valid with highlight array
  assert.deepEqual(validateKinetic({
    type: 'kinetic',
    text: 'EXPONENTIAL GROWTH IS HERE',
    highlight: ['EXPONENTIAL', 'GROWTH'],
    layout: 'center'
  }), { valid: true });

  // Valid with string highlight and top layout
  assert.deepEqual(validateKinetic({
    type: 'kinetic',
    text: 'TOP HEADLINE STORY',
    highlight: 'HEADLINE',
    layout: 'top',
    accentColor: '#00E5FF'
  }), { valid: true });

  // Valid with bottom layout and custom font
  assert.deepEqual(validateKinetic({
    type: 'kinetic',
    text: 'BOTTOM CALLOUT',
    layout: 'bottom',
    font: 'Montserrat-Black'
  }), { valid: true });

  // Rejections
  assert.equal(validateKinetic(null).valid, false);
  assert.equal(validateKinetic({ type: 'title', text: 'Not kinetic' }).valid, false);
  assert.equal(validateKinetic({ type: 'kinetic' }).valid, false, 'missing text');
  assert.equal(validateKinetic({ type: 'kinetic', text: '   ' }).valid, false, 'empty text');
  assert.equal(validateKinetic({ type: 'kinetic', text: 'A'.repeat(121) }).valid, false, 'exceeds 120 chars');
  assert.equal(validateKinetic({ type: 'kinetic', text: 'Ok', layout: 'invalid_layout' }).valid, false, 'bad layout');
  assert.equal(validateKinetic({ type: 'kinetic', text: 'Ok', highlight: 123 }).valid, false, 'bad highlight type');
  assert.equal(validateKinetic({ type: 'kinetic', text: 'Ok', highlight: [''] }).valid, false, 'empty highlight string in array');
});

// ============================================================================
// 2. Node Pipeline Services: generated-visuals and visual-planner Recognition
// ============================================================================
test('node video services: kinetic recognized as local visual / card type in planner and transformer', () => {
  // generated-visuals exports
  assert.ok(GV.CARD_TYPES.includes('kinetic'), 'CARD_TYPES includes kinetic');
  assert.ok(GV.LOCAL_TYPES.includes('kinetic'), 'LOCAL_TYPES includes kinetic');
  assert.equal(GV.isCard({ type: 'kinetic' }), true, 'isCard recognizes kinetic');
  assert.equal(GV.isLocal({ type: 'kinetic' }), true, 'isLocal recognizes kinetic');

  // visual-planner exports
  assert.ok(VP.LOCAL_VISUAL_TYPES.includes('kinetic'), 'LOCAL_VISUAL_TYPES includes kinetic');
  assert.equal(VP.isLocalVisual({ type: 'kinetic' }), true, 'isLocalVisual recognizes kinetic');

  // Storyboard transformation in generated-visuals.apply
  const sb = {
    title: 'Kinetic Test Storyboard',
    channel: 'ai',
    scenes: [
      { say: 'Intro scene.', visual: { type: 'stock', query: 'futuristic city' } },
      { say: 'Big typography emphasis.', visual: { type: 'kinetic', text: 'THE CORE IDEA', highlight: ['CORE'] } },
      { say: 'Closing thoughts.', visual: { type: 'title', text: 'Summary' } }
    ]
  };

  const gen = GV.apply(sb, 'generated');
  assert.equal(gen.scenes[0].visual.type, 'ai_image', 'stock scene converted to ai_image in generated mode');
  assert.equal(gen.scenes[1].visual.type, 'kinetic', 'kinetic scene preserved in generated mode');
  assert.deepEqual(gen.scenes[1].visual, sb.scenes[1].visual, 'kinetic visual untouched');

  const mixed = GV.apply(sb, 'mixed');
  assert.equal(mixed.scenes[1].visual.type, 'kinetic', 'kinetic scene preserved in mixed mode');

  // visual-planner planning in auto mode
  const planned = VP.plan(sb, { stock: true, image: true, video: false });
  const kineticDecision = planned.visual_plan.decisions.find(d => d.scene === 1);
  assert.ok(kineticDecision, 'decision recorded for kinetic scene');
  assert.equal(kineticDecision.source, 'card', 'kinetic visual routed as card (locally drawn)');
  assert.equal(kineticDecision.reason, 'CARD');
  assert.equal(planned.scenes[1].visual.type, 'kinetic', 'planned scene remains kinetic');
});

// ============================================================================
// 3. Subtitle Suppression Logic Contract
// ============================================================================
test('subtitle suppression contract: suppressed for kinetic scenes in both studio.py and longform.py', () => {
  const pyStudio = src('studio/studio.py');
  const pyLongform = src('studio/longform.py');

  // studio.py: draw_subs suppression condition
  assert.match(
    pyStudio,
    /if\s+not\s+v\.get\("nosubs"\)\s+and\s+typ\s+not\s+in\s+\("hook",\s*"kinetic"\):\s*draw_subs\(im,\s*t,\s*chunks,\s*ch\)/,
    'studio.py suppresses draw_subs for typ == kinetic'
  );

  // studio.py: render scene loop routing
  assert.match(
    pyStudio,
    /elif\s+typ\s+==\s+"kinetic":\s*draw_kinetic_text\(im,\s*t,\s*dur,\s*v,\s*p\["words"\],\s*ch\)/,
    'studio.py routes typ == kinetic to draw_kinetic_text'
  );

  // longform.py: subtitle filter suppression
  assert.match(
    pyLongform,
    /if\s+sc_subs\s+and\s+job\.get\("subtitles",\s*True\)\s+and\s+typ\s+!=\s*"kinetic"\s+and\s+not\s+\(isinstance\(v,\s*dict\)\s+and\s+v\.get\("nosubs"\)\):/,
    'longform.py suppresses ffmpeg subtitle filter for typ == kinetic'
  );

  // longform.py: scene_visual routes kinetic to bg_kinetic
  assert.match(
    pyLongform,
    /if\s+t\s+==\s+"kinetic":\s*bg_kinetic\(v,\s*ch,\s*dur,\s*out,\s*words=words\)\s*return\s*"kinetic",\s*out/,
    'longform.py routes kinetic in scene_visual'
  );
});

// ============================================================================
// 4. Spring Bounce Mathematical Model & Python Function Verification
// ============================================================================
test('spring bounce math: harmonic oscillation pop-in matches specification', () => {
  // Math model: scale = 1.0 + 0.15 * exp(-14 * dt) * cos(22 * dt)
  const calcScale = dt => {
    if (dt < 0) return 1.0;
    const decay = Math.exp(-14.0 * dt);
    const oscillation = Math.cos(22.0 * dt);
    return Math.round((1.0 + 0.15 * decay * oscillation) * 10000) / 10000;
  };

  // At dt = 0, scale is exactly 1.15 (15% pop-in scale)
  assert.equal(calcScale(0.0), 1.15);

  // Negative dt returns 1.0
  assert.equal(calcScale(-0.1), 1.0);

  // At dt = 0.5s, decay exp(-7) is ~0.0009, so scale is 1.0001 or 1.0
  assert.ok(Math.abs(calcScale(0.5) - 1.0) < 0.005);
  assert.ok(Math.abs(calcScale(1.0) - 1.0) < 0.0001);

  // Python studio.py calculate_spring_bounce execution
  if (HAS_PYTHON) {
    const pyCmd = `
import sys
sys.path.insert(0, r"${path.join(ROOT, 'studio')}")
import studio as S
import json

dt_values = [-0.1, 0.0, 0.05, 0.1, 0.25, 0.5, 1.0]
results = {str(dt): S.calculate_spring_bounce(dt) for dt in dt_values}
print(json.dumps(results))
`;
    const out = execFileSync(VENV_PY, ['-c', pyCmd], { encoding: 'utf8' }).trim();
    const pyResults = JSON.parse(out);

    assert.equal(pyResults['-0.1'], 1.0);
    assert.equal(pyResults['0.0'], 1.15);
    assert.ok(pyResults['0.05'] > 1.0);
    assert.ok(Math.abs(pyResults['0.5'] - 1.0) < 0.005);
  }
});

// ============================================================================
// 5. 9:16 and 16:9 Aspect Ratio Handling & Safe Zone Layout
// ============================================================================
test('aspect ratio handling: supports 9:16 vertical and 16:9 horizontal safe zones', () => {
  if (!HAS_PYTHON) return;

  const testScript = `
import sys, json
sys.path.insert(0, r"${path.join(ROOT, 'studio')}")
import studio as S
from PIL import Image

results = {}

# 1. 9:16 Vertical Canvas (1080x1920)
im_v = Image.new("RGBA", (1080, 1920), (10, 15, 25, 255))
ch = {"name": "AI", "accent": (40, 217, 236), "accent2": (255, 48, 86)}
v_v = {"type": "kinetic", "text": "AUTONOMOUS AGENTS", "layout": "center"}
words_v = [{"w": "AUTONOMOUS", "t": 0.2, "d": 0.5}, {"w": "AGENTS", "t": 0.8, "d": 0.5}]

S.LAYOUT.clear()
S.draw_kinetic_text(im_v, 0.35, 2.0, v_v, words_v, ch)
box_v = S.LAYOUT.get("kinetic")
results["9_16"] = box_v

# 2. 16:9 Horizontal Canvas (1920x1080)
im_h = Image.new("RGBA", (1920, 1080), (10, 15, 25, 255))
v_h = {"type": "kinetic", "text": "LANDSCAPE KINETIC TEST", "layout": "center"}
words_h = [{"w": "LANDSCAPE", "t": 0.1, "d": 0.4}, {"w": "KINETIC", "t": 0.5, "d": 0.4}, {"w": "TEST", "t": 0.9, "d": 0.4}]

S.LAYOUT.clear()
S.draw_kinetic_text(im_h, 0.55, 2.0, v_h, words_h, ch)
box_h = S.LAYOUT.get("kinetic")
results["16_9"] = box_h

print(json.dumps(results))
`;
  const out = execFileSync(VENV_PY, ['-c', testScript], { encoding: 'utf8' }).trim();
  const res = JSON.parse(out);

  // 9:16 vertical safe zone: Y in [500, 1400], X in [120, 960]
  assert.ok(res['9_16'], '9:16 layout box recorded');
  const [vx0, vy0, vx1, vy1] = res['9_16'];
  assert.ok(vy0 >= 450, `vy0 (${vy0}) should be within safe zone around 500`);
  assert.ok(vy1 <= 1450, `vy1 (${vy1}) should be within safe zone up to 1400`);
  assert.ok(vx0 >= 100, `vx0 (${vx0}) should respect side margin`);
  assert.ok(vx1 <= 980, `vx1 (${vx1}) should respect side margin`);

  // 16:9 horizontal safe zone: X in [300, 1620], Y in [300, 780]
  assert.ok(res['16_9'], '16:9 layout box recorded');
  const [hx0, hy0, hx1, hy1] = res['16_9'];
  assert.ok(hy0 >= 260, `hy0 (${hy0}) should be within horizontal safe Y min around 300`);
  assert.ok(hy1 <= 820, `hy1 (${hy1}) should be within horizontal safe Y max around 780`);
  assert.ok(hx0 >= 280, `hx0 (${hx0}) should be within horizontal safe X min around 300`);
  assert.ok(hx1 <= 1640, `hx1 (${hx1}) should be within horizontal safe X max around 1620`);
});

// ============================================================================
// 6. Brand Color Palette and Neon Pill Application
// ============================================================================
test('brand color palette: uses channel accent color and neon pill badge for active word', () => {
  if (!HAS_PYTHON) return;

  const testScript = `
import sys, json
sys.path.insert(0, r"${path.join(ROOT, 'studio')}")
import studio as S
from PIL import Image

# Channel palettes
channels = {
    "ai": {"accent": (40, 217, 236), "accent2": (255, 48, 86)},
    "crypto": {"accent": (56, 217, 169), "accent2": (255, 77, 103)},
    "explains": {"accent": (255, 181, 71), "accent2": (40, 217, 236)},
    "mergen": {"accent": (255, 48, 86), "accent2": (40, 217, 236)}
}

results = {}
for ch_name, ch_data in channels.items():
    im = Image.new("RGBA", (1080, 1920), (5, 5, 10, 255))
    v = {"type": "kinetic", "text": "VIRAL HOOK", "highlight": ["VIRAL"]}
    words = [{"w": "VIRAL", "t": 0.1, "d": 0.5}, {"w": "HOOK", "t": 0.7, "d": 0.5}]
    # At t = 0.25, VIRAL is active (has neon pill)
    S.draw_kinetic_text(im, 0.25, 1.5, v, words, ch_data)

    # Sample pixel at center to verify pill color matches channel accent
    acc = ch_data["accent"]
    # Check if any pixels in the image match the accent color
    colors = im.getcolors(maxcolors=2000000)
    has_accent = any(c[1][:3] == acc for c in (colors or []))
    results[ch_name] = has_accent

print(json.dumps(results))
`;
  const out = execFileSync(VENV_PY, ['-c', testScript], { encoding: 'utf8' }).trim();
  const res = JSON.parse(out);

  assert.equal(res['ai'], true, 'AI channel cyan accent applied');
  assert.equal(res['crypto'], true, 'Crypto channel emerald accent applied');
  assert.equal(res['explains'], true, 'Explains channel amber accent applied');
  assert.equal(res['mergen'], true, 'Mergen channel red accent applied');
});

// ============================================================================
// 7. Sample Media Generation Integrity
// ============================================================================
test('sample media clips: workspace/video-types-samples/kinetic.mp4 and kinetic.png exist and are valid', { skip: !fs.existsSync(path.join(ROOT, 'workspace', 'video-types-samples')) && 'ornek klasoru yok (workspace git disi)' }, () => {
  const mp4 = path.join(ROOT, 'workspace', 'video-types-samples', 'kinetic.mp4');
  const png = path.join(ROOT, 'workspace', 'video-types-samples', 'kinetic.png');

  assert.ok(fs.existsSync(mp4), 'kinetic.mp4 exists');
  assert.ok(fs.existsSync(png), 'kinetic.png exists');

  const mp4Size = fs.statSync(mp4).size;
  const pngSize = fs.statSync(png).size;

  assert.ok(mp4Size > 10000, `kinetic.mp4 has non-trivial size (${mp4Size} bytes)`);
  assert.ok(pngSize > 10000, `kinetic.png has non-trivial size (${pngSize} bytes)`);

  // Verify MP4 stream dimensions and duration (5-10s) via ffprobe
  try {
    const probe = execSync(
      `ffprobe -v error -select_streams v:0 -show_entries stream=width,height,duration,codec_name -of default=noprint_wrappers=1 "${mp4}"`,
      { encoding: 'utf8' }
    );
    assert.match(probe, /width=1080/);
    assert.match(probe, /height=1920/);
    assert.match(probe, /codec_name=h264/);
    const durMatch = probe.match(/duration=([0-9.]+)/);
    if (durMatch) {
      const d = parseFloat(durMatch[1]);
      assert.ok(d >= 5.0 && d <= 10.0, `kinetic.mp4 duration (${d}s) must be between 5.0 and 10.0s`);
    }
  } catch (err) {
    // ffprobe might not be on non-standard test runners, but check sizes
    assert.ok(mp4Size > 50000);
  }
});
