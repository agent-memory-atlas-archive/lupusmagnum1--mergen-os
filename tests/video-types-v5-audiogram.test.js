// tests/video-types-v5-audiogram.test.js
// Comprehensive unit tests for Milestone M5: V5 Podcast Audio Card & Audiogram (`audiogram`).
// Validates tool registration, job classification, crew assignment, capabilities limits,
// schema validation, node video pipeline integration, subtitle suppression,
// Python waveform math & frame rendering (9:16 and 16:9), and sample media clips.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execSync, execFileSync } = require('child_process');

const GV = require('../services/video/generated-visuals');
const VP = require('../services/video/visual-planner');
const Tools = require('../services/core/tools');
const Jobs = require('../services/core/jobs');
const Crew = require('../services/crew');
const Capabilities = require('../services/core/capabilities');

const ROOT = path.join(__dirname, '..');
const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

// Studio ortami paths.venvPy ile bulunur (git calisma agacinda da kossun; eski goreli yol orada 14 testi atliyordu)
const VENV_PY = (() => { try { return require('../services/core/paths').venvPy('studio') || ''; } catch (e) { return ''; } })();
const HAS_PYTHON = fs.existsSync(VENV_PY);

// ============================================================================
// 1. Tool Registration in services/core/tools.js
// ============================================================================
test('audiogram_make tool: registered in tools.js with risk internal and valid parameters', () => {
  const tool = Tools.byName['audiogram_make'];
  assert.ok(tool, 'audiogram_make tool must be registered in Tools.byName');
  assert.equal(tool.name, 'audiogram_make');
  assert.equal(tool.risk, 'internal', 'audiogram_make risk level must be internal');
  assert.equal(typeof tool.run, 'function', 'audiogram_make must have a run() function');

  // Verify parameters schema
  const params = tool.parameters;
  assert.ok(params, 'Tool parameters schema must exist');
  assert.equal(params.type, 'object');
  assert.deepEqual(params.required, ['audio'], 'audio must be a required parameter');

  const props = params.properties;
  assert.ok(props.audio, 'audio property must be defined');
  assert.equal(props.audio.type, 'string');

  assert.ok(props.speaker, 'speaker property must be defined');
  assert.equal(props.speaker.type, 'string');

  assert.ok(props.title, 'title property must be defined');
  assert.equal(props.title.type, 'string');

  assert.ok(props.cover, 'cover property must be defined');
  assert.equal(props.cover.type, 'string');

  assert.ok(props.aspect, 'aspect property must be defined');
  assert.deepEqual(props.aspect.enum, ['9:16', '16:9'], 'aspect must accept 9:16 or 16:9');
  assert.equal(props.aspect.default, '9:16');

  assert.ok(props.waveformColor, 'waveformColor property must be defined');
  assert.equal(props.waveformColor.type, 'string');
});

// ============================================================================
// 2. Job Classification in services/core/jobs.js
// ============================================================================
test('audiogram_make job: registered in jobs.js HEAVY table as render with gpu: false', () => {
  assert.ok(Jobs.HEAVY, 'Jobs.HEAVY must exist');
  const heavyEntry = Jobs.HEAVY['audiogram_make'];
  assert.ok(heavyEntry, 'audiogram_make must be present in HEAVY table');
  assert.equal(heavyEntry.kind, 'render', 'audiogram_make job kind must be render');
  assert.equal(heavyEntry.gpu, false, 'audiogram_make job gpu must be false');
});

// ============================================================================
// 3. Crew & Capabilities Limit Compliance in services/crew.js
// ============================================================================
test('crew assignment & capabilities: audiogram_make in studio specialist; orchestrator limits preserved', () => {
  const studioSpecialist = Crew.SPECIALISTS && Crew.SPECIALISTS.studio;
  assert.ok(studioSpecialist, 'studio specialist must exist in Crew.SPECIALISTS');
  assert.ok(
    studioSpecialist.tools.includes('audiogram_make'),
    'audiogram_make must be assigned to studio specialist tools'
  );

  // Orchestrator isolation: audiogram_make must NOT be in ORCHESTRATOR_CORE or ORCHESTRATOR_TOOLS
  assert.equal(
    Crew.ORCHESTRATOR_CORE.includes('audiogram_make'),
    false,
    'audiogram_make must NOT be in ORCHESTRATOR_CORE'
  );
  assert.equal(
    Crew.ORCHESTRATOR_TOOLS.includes('audiogram_make'),
    false,
    'audiogram_make must NOT be in ORCHESTRATOR_TOOLS'
  );

  // Strict limits check from capabilities.js
  const L = Capabilities.LIMITS;
  assert.ok(
    Crew.ORCHESTRATOR_CORE.length <= L.orchestrator,
    `Orchestrator core (${Crew.ORCHESTRATOR_CORE.length}) must be <= ${L.orchestrator}`
  );
  assert.ok(
    Crew.ORCHESTRATOR_TOOLS.length <= L.catalog,
    `Orchestrator catalog (${Crew.ORCHESTRATOR_TOOLS.length}) must be <= ${L.catalog}`
  );
  assert.ok(
    studioSpecialist.tools.length <= L.specialist,
    `Studio specialist tools (${studioSpecialist.tools.length}) must be <= ${L.specialist}`
  );
});

// ============================================================================
// 4. Schema Validation: validateAudiogram in generated-visuals & visual-planner
// ============================================================================
test('validateAudiogram: validates audiogram schema and enforces constraints', () => {
  assert.equal(typeof GV.validateAudiogram, 'function', 'GV.validateAudiogram is exported');
  assert.equal(typeof VP.validateAudiogram, 'function', 'VP.validateAudiogram is exported');

  // Valid minimal
  assert.deepEqual(GV.validateAudiogram({
    type: 'audiogram',
    audio: 'podcast/sample.mp3'
  }), { valid: true });

  // Valid complete 9:16
  assert.deepEqual(VP.validateAudiogram({
    type: 'audiogram',
    audio: 'podcast/sample.wav',
    speaker: 'Dr. Jane Doe',
    title: 'Ep. 42: Foundations of AI Agents',
    cover: 'podcast/cover.jpg',
    aspect: '9:16',
    waveformColor: '#28d9ec'
  }), { valid: true });

  // Valid 16:9 horizontal
  assert.deepEqual(GV.validateAudiogram({
    type: 'audiogram',
    audio: 'podcast/interview.mp3',
    speaker: 'Host & Guest',
    title: 'Deep Dive Discussion',
    aspect: '16:9'
  }), { valid: true });

  // Rejection: Null or non-object
  assert.equal(GV.validateAudiogram(null).valid, false);
  assert.equal(GV.validateAudiogram(undefined).valid, false);
  assert.equal(GV.validateAudiogram('string').valid, false);

  // Rejection: Invalid type
  assert.equal(GV.validateAudiogram({ type: 'kinetic', audio: 'sample.mp3' }).valid, false);
  assert.equal(GV.validateAudiogram({ audio: 'sample.mp3' }).valid, false);

  // Rejection: Missing or empty audio path
  assert.equal(GV.validateAudiogram({ type: 'audiogram' }).valid, false);
  assert.equal(GV.validateAudiogram({ type: 'audiogram', audio: '' }).valid, false);
  assert.equal(GV.validateAudiogram({ type: 'audiogram', audio: '   ' }).valid, false);
  assert.equal(GV.validateAudiogram({ type: 'audiogram', audio: 12345 }).valid, false);

  // Rejection: Speaker exceeding 60 characters
  assert.equal(GV.validateAudiogram({
    type: 'audiogram',
    audio: 'sample.mp3',
    speaker: 'A'.repeat(61)
  }).valid, false);

  // Rejection: Title exceeding 100 characters
  assert.equal(GV.validateAudiogram({
    type: 'audiogram',
    audio: 'sample.mp3',
    title: 'T'.repeat(101)
  }).valid, false);

  // Rejection: Invalid cover
  assert.equal(GV.validateAudiogram({
    type: 'audiogram',
    audio: 'sample.mp3',
    cover: '   '
  }).valid, false);
  assert.equal(GV.validateAudiogram({
    type: 'audiogram',
    audio: 'sample.mp3',
    cover: 123
  }).valid, false);

  // Rejection: Invalid aspect ratio
  assert.equal(GV.validateAudiogram({
    type: 'audiogram',
    audio: 'sample.mp3',
    aspect: '4:3'
  }).valid, false);
  assert.equal(GV.validateAudiogram({
    type: 'audiogram',
    audio: 'sample.mp3',
    aspect: '1:1'
  }).valid, false);
});

// ============================================================================
// 5. Node Video Services Recognition & Pipeline Planning
// ============================================================================
test('node video services: audiogram recognized as local card visual in planner and transforms', () => {
  assert.ok(GV.CARD_TYPES.includes('audiogram'), 'audiogram in GV.CARD_TYPES');
  assert.ok(GV.LOCAL_TYPES.includes('audiogram'), 'audiogram in GV.LOCAL_TYPES');
  assert.ok(VP.LOCAL_VISUAL_TYPES.includes('audiogram'), 'audiogram in VP.LOCAL_VISUAL_TYPES');
  assert.equal(VP.isLocalVisual({ type: 'audiogram' }), true, 'isLocalVisual returns true for audiogram');

  const sb = {
    title: 'Podcast Highlights',
    scenes: [
      {
        say: 'Welcome to the podcast summary episode.',
        visual: {
          type: 'audiogram',
          audio: 'audio/speech.mp3',
          speaker: 'Podcast Host',
          title: 'The AI Revolution'
        }
      }
    ]
  };

  // Preserved in generated mode
  const genResult = GV.apply(sb, 'generated');
  assert.equal(genResult.scenes[0].visual.type, 'audiogram', 'audiogram preserved in generated mode');

  // Preserved in mixed mode
  const mixResult = GV.apply(sb, 'mixed');
  assert.equal(mixResult.scenes[0].visual.type, 'audiogram', 'audiogram preserved in mixed mode');

  // Planner routes audiogram as local card visual
  const planned = VP.plan(sb, { stock: true, image: true });
  assert.equal(planned.scenes[0].visual.type, 'audiogram', 'audiogram preserved in plan');
  assert.equal(planned.visual_plan.decisions[0].source, 'card', 'decision source is card');
});

// ============================================================================
// 6. Subtitle Suppression Logic Contract
// ============================================================================
test('subtitle suppression contract: audiogram scenes suppress external subtitles in studio.py & longform.py', () => {
  const pyStudio = src('studio/studio.py');
  const pyLongform = src('studio/longform.py');

  // studio.py: draw_subs suppression condition includes audiogram
  assert.match(
    pyStudio,
    /if\s+typ\s+!=\s*"audiogram":\s*\r?\n\s*if\s+not\s+v\.get\("nosubs"\)/,
    'studio.py suppresses draw_subs for typ == audiogram'
  );

  // studio.py: draw_card routing includes audiogram
  assert.match(
    pyStudio,
    /elif\s+typ\s+==\s+"audiogram":\s*draw_audiogram\(/,
    'studio.py routes typ == audiogram to draw_audiogram'
  );

  // longform.py: subtitle filter suppression condition includes audiogram
  assert.match(
    pyLongform,
    /if\s+typ\s+!=\s*"audiogram":\s*\r?\n\s*if\s+sc_subs/,
    'longform.py suppresses ffmpeg subtitle filter for audiogram'
  );

  // longform.py: scene_visual routes audiogram to bg_audiogram
  assert.match(
    pyLongform,
    /if\s+t\s+==\s+"audiogram":\s*bg_audiogram\(v,\s*ch,\s*dur,\s*out,\s*words=words(?:,\s*say=say)?\)/,
    'longform.py routes audiogram in scene_visual'
  );
});

// ============================================================================
// 7. Python Waveform Computation and Audio Reactivity
// ============================================================================
test('python audiogram: compute_audio_waveform and AudiogramBG frame rendering (9:16 and 16:9)', { skip: !HAS_PYTHON }, () => {
  const code = `
import sys
import numpy as np
from PIL import Image
import studio.studio as S
import studio.longform as LF

ch = S.CHANNELS['ai']

# 1. Test waveform computation with dummy audio path (triggers procedural harmonic fallback)
dur = 3.0
num_bars = 48
fps = 30
wf = S.compute_audio_waveform("nonexistent_test_audio.mp3", dur=dur, num_bars=num_bars, fps=fps)

assert isinstance(wf, np.ndarray), "Waveform must be numpy ndarray"
expected_frames = int(dur * fps)
assert wf.shape == (expected_frames, num_bars), f"Expected shape ({expected_frames}, {num_bars}), got {wf.shape}"
assert np.all(wf >= 0.0) and np.all(wf <= 1.0), "Waveform energy must be normalized in [0.0, 1.0]"

# 2. Test AudiogramBG for 9:16 vertical
v_vert = {
    'type': 'audiogram',
    'speaker': 'Host John',
    'title': 'AI Horizons Podcast',
    'aspect': '9:16'
}
words = [
    {'word': 'Welcome', 'start': 0.0, 'end': 0.5},
    {'word': 'to', 'start': 0.5, 'end': 0.8},
    {'word': 'the', 'start': 0.8, 'end': 1.1},
    {'word': 'show', 'start': 1.1, 'end': 1.8}
]
bg_vert = S.AudiogramBG(v_vert, dur=dur, ch=ch, words=words, is_horiz=False)
f_vert0 = bg_vert.frame(0.2)
f_vert1 = bg_vert.frame(1.2)
bg_vert.close()

assert f_vert0.size == (1080, 1920), f"Expected 1080x1920, got {f_vert0.size}"
assert f_vert1.size == (1080, 1920), f"Expected 1080x1920, got {f_vert1.size}"
assert f_vert0.tobytes() != f_vert1.tobytes(), "Frames at different times must vary due to waveform and subtitle animation"

# 3. Test AudiogramBG for 16:9 horizontal
v_horiz = {
    'type': 'audiogram',
    'speaker': 'Guest Speaker',
    'title': 'Deep Learning Breakthroughs',
    'aspect': '16:9'
}
bg_horiz = S.AudiogramBG(v_horiz, dur=dur, ch=ch, words=words, is_horiz=True)
f_horiz0 = bg_horiz.frame(0.2)
bg_horiz.close()
assert f_horiz0.size == (1920, 1080), f"Expected 1920x1080, got {f_horiz0.size}"

# 4. Test draw_audiogram helper directly
im_test = Image.new("RGBA", (1080, 1920), (10, 15, 25, 255))
S.draw_audiogram(im_test, 0.6, dur, v_vert, words=words, ch=ch, is_horiz=False)
assert im_test.size == (1080, 1920)

# 5. Test longform card preview
im_lf_card = LF.card(v_horiz, ch, chapter="Audiogram Chapter")
assert im_lf_card.size == (1920, 1080), f"Expected 1920x1080 longform card, got {im_lf_card.size}"

print("SUCCESS_AUDIOGRAM_RENDERING")
`;
  const out = execFileSync(VENV_PY, ['-c', code], { cwd: ROOT, encoding: 'utf8' });
  assert.ok(out.includes('SUCCESS_AUDIOGRAM_RENDERING'), 'Python audiogram rendering & waveform math verified');
});

// ============================================================================
// 8. Sample Media Clips Verification
// ============================================================================
test('sample media clips: audiogram.mp4 and audiogram.png exist with valid streams', { skip: !fs.existsSync(path.join(ROOT, 'workspace', 'video-types-samples')) && 'ornek klasoru yok (workspace git disi)' }, () => {
  const samplesDir = path.join(ROOT, 'workspace', 'video-types-samples');
  const mp4Path = path.join(samplesDir, 'audiogram.mp4');
  const pngPath = path.join(samplesDir, 'audiogram.png');

  assert.ok(fs.existsSync(mp4Path), 'Sample video audiogram.mp4 must exist');
  assert.ok(fs.existsSync(pngPath), 'Hero frame audiogram.png must exist');

  const mp4Size = fs.statSync(mp4Path).size;
  const pngSize = fs.statSync(pngPath).size;

  assert.ok(mp4Size > 10240, `audiogram.mp4 size (${mp4Size}) must be > 10 KB`);
  assert.ok(pngSize > 10240, `audiogram.png size (${pngSize}) must be > 10 KB`);

  // Verify streams via ffprobe
  const probeCmd = `ffprobe -v error -show_entries stream=index,codec_type,codec_name,width,height,duration,sample_rate,channels -of json "${mp4Path}"`;
  const probeOut = execSync(probeCmd, { encoding: 'utf8' });
  const info = JSON.parse(probeOut);

  const vStream = info.streams.find(s => s.codec_type === 'video');
  const aStream = info.streams.find(s => s.codec_type === 'audio');

  assert.ok(vStream, 'Valid video stream must be present in audiogram.mp4');
  assert.equal(vStream.codec_name, 'h264', 'Video stream codec must be h264');
  assert.equal(vStream.width, 1080, 'Video width must be 1080');
  assert.equal(vStream.height, 1920, 'Video height must be 1920');
  assert.ok(parseFloat(vStream.duration) >= 5.0 && parseFloat(vStream.duration) <= 10.0, 'Video duration must be between 5.0 and 10.0 seconds');

  assert.ok(aStream, 'Valid audio stream must be present in audiogram.mp4');
  assert.equal(aStream.codec_name, 'aac', 'Audio stream codec must be aac');
  assert.ok(parseInt(aStream.sample_rate, 10) >= 22050, 'Audio sample rate must be >= 22050 Hz');
});
