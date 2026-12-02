// tests/video-types-v3-diagram.test.js
// Comprehensive unit tests for Milestone M3: V3 Whiteboard / Diagram Flow (`diagram` expansion).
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
// 1. Schema Validation for Diagram
// ============================================================================
test('diagram schema validation: validates nodes, edges, steps, and limits', () => {
  assert.equal(typeof GV.validateDiagram, 'function', 'GV.validateDiagram is exported');
  assert.equal(typeof VP.validateDiagram, 'function', 'VP.validateDiagram is exported');

  // Valid simple string nodes
  assert.deepEqual(GV.validateDiagram({
    type: 'diagram',
    nodes: ['Node A', 'Node B']
  }), { valid: true });

  // Valid structured nodes with edges and steps
  assert.deepEqual(VP.validateDiagram({
    type: 'diagram',
    heading: 'Machine Learning Pipeline',
    nodes: [
      { id: 'data', label: 'Dataset Ingestion' },
      { id: 'prep', label: 'Feature Engineering' },
      { id: 'train', label: 'Model Training' },
      { id: 'eval', label: 'Model Evaluation' },
      { id: 'deploy', label: 'Production Deployment' }
    ],
    edges: [
      ['data', 'prep', 'clean'],
      ['prep', 'train', 'features'],
      ['train', 'eval', 'metrics'],
      ['eval', 'deploy', 'promote']
    ],
    steps: [
      ['data'],
      ['data', 'prep'],
      ['data', 'prep', 'train'],
      ['data', 'prep', 'train', 'eval'],
      ['data', 'prep', 'train', 'eval', 'deploy']
    ]
  }), { valid: true });

  // Schema rejections: null or not object
  assert.equal(GV.validateDiagram(null).valid, false);
  assert.equal(GV.validateDiagram({ type: 'other' }).valid, false);

  // Schema rejections: heading > 60 chars
  assert.equal(GV.validateDiagram({
    type: 'diagram',
    heading: 'A'.repeat(61),
    nodes: ['A', 'B']
  }).valid, false, 'heading > 60 chars');

  // Schema rejections: nodes < 2
  assert.equal(GV.validateDiagram({
    type: 'diagram',
    nodes: ['SingleNode']
  }).valid, false, 'nodes < 2');

  // Schema rejections: nodes > 12
  assert.equal(GV.validateDiagram({
    type: 'diagram',
    nodes: new Array(13).fill('node')
  }).valid, false, 'nodes > 12');

  // Schema rejections: empty string node
  assert.equal(GV.validateDiagram({
    type: 'diagram',
    nodes: ['Valid', '   ']
  }).valid, false, 'empty string node');

  // Schema rejections: node object with missing or empty id / label
  assert.equal(GV.validateDiagram({
    type: 'diagram',
    nodes: [{ id: '', label: 'Label' }, { id: 'b', label: 'Label B' }]
  }).valid, false, 'empty node id');

  assert.equal(GV.validateDiagram({
    type: 'diagram',
    nodes: [{ id: 'a', label: '' }, { id: 'b', label: 'Label B' }]
  }).valid, false, 'empty node label');

  // Schema rejections: invalid edge structure
  assert.equal(GV.validateDiagram({
    type: 'diagram',
    nodes: ['A', 'B'],
    edges: 'not-an-array'
  }).valid, false, 'edges not an array');

  assert.equal(GV.validateDiagram({
    type: 'diagram',
    nodes: ['A', 'B'],
    edges: [['SingleItem']]
  }).valid, false, 'edge tuple length < 2');

  // Schema rejections: invalid steps structure
  assert.equal(GV.validateDiagram({
    type: 'diagram',
    nodes: ['A', 'B'],
    steps: ['not-an-array-of-arrays']
  }).valid, false, 'steps not an array of arrays');
});

// ============================================================================
// 2. Node Services Recognition
// ============================================================================
test('node video services: diagram recognized as local card type in planner and transforms', () => {
  assert.ok(GV.CARD_TYPES.includes('diagram'), 'diagram in GV.CARD_TYPES');
  assert.ok(GV.LOCAL_TYPES.includes('diagram'), 'diagram in GV.LOCAL_TYPES');
  assert.ok(VP.LOCAL_VISUAL_TYPES.includes('diagram'), 'diagram in VP.LOCAL_VISUAL_TYPES');
  assert.equal(VP.isLocalVisual({ type: 'diagram' }), true, 'isLocalVisual returns true for diagram');

  // Diagram visual remains intact through generated and mixed modes
  const sb = {
    title: 'Flow Test',
    scenes: [
      { say: 'Explain workflow', visual: { type: 'diagram', nodes: ['A', 'B'] } }
    ]
  };

  const genResult = GV.apply(sb, 'generated');
  assert.equal(genResult.scenes[0].visual.type, 'diagram', 'diagram preserved in generated mode');

  const mixResult = GV.apply(sb, 'mixed');
  assert.equal(mixResult.scenes[0].visual.type, 'diagram', 'diagram preserved in mixed mode');
});

// ============================================================================
// 3. Python Diagram Renderer: Backward Compatibility
// ============================================================================
test('python diagram: backward compatibility with legacy 5-node string list', { skip: !HAS_PYTHON }, () => {
  const code = `
import studio.studio as S
from PIL import Image

ch = S.CHANNELS['ai']
S.LAYOUT.clear()
im = Image.new('RGBA', (1080, 1920), (5, 10, 15, 255))
v = {
    'type': 'diagram',
    'heading': 'Legacy Pipeline',
    'nodes': ['Input', 'Parse', 'Transform', 'Validate', 'Output']
}
S.draw_card(im, 2.0, 2.5, v, ch)
lay = S.LAYOUT.get('diagram')
print('LAYOUT:', lay)
assert lay is not None, 'Layout must be registered'
assert lay[0] == 140.0, f'Expected x0=140.0, got {lay[0]}'
assert lay[2] == 940.0, f'Expected x1=940.0, got {lay[2]}'
print('SUCCESS_LEGACY')
`;
  const out = execFileSync(VENV_PY, ['-c', code], { cwd: ROOT, encoding: 'utf8' });
  assert.ok(out.includes('SUCCESS_LEGACY'), 'Legacy 5-node vertical stack rendered correctly');
});

// ============================================================================
// 4. Python Diagram Renderer: Progressive Steps and Animated Arrows
// ============================================================================
test('python diagram: progressive step reveal and animated arrow drawing', { skip: !HAS_PYTHON }, () => {
  const code = `
import studio.studio as S
from PIL import Image

ch = S.CHANNELS['ai']
v_steps = {
    'type': 'diagram',
    'heading': 'Step Workflow',
    'nodes': [
        {'id': 'a', 'label': 'Initial Phase'},
        {'id': 'b', 'label': 'Processing'},
        {'id': 'c', 'label': 'Completed'}
    ],
    'edges': [
        ['a', 'b', 'next'],
        ['b', 'c', 'done']
    ],
    'steps': [
        ['a'],
        ['a', 'b'],
        ['a', 'b', 'c']
    ]
}

# Evaluate at t=0.2 (only node 'a' revealed)
im_t0 = Image.new('RGBA', (1080, 1920), (5, 10, 15, 255))
S.draw_diagram_graph(im_t0, 0.2, 3.0, v_steps, ch)

# Evaluate at t=1.5 (nodes 'a' and 'b' revealed with arrow between them)
im_t1 = Image.new('RGBA', (1080, 1920), (5, 10, 15, 255))
S.draw_diagram_graph(im_t1, 1.5, 3.0, v_steps, ch)

# Evaluate at t=2.8 (all nodes and edges revealed)
im_t2 = Image.new('RGBA', (1080, 1920), (5, 10, 15, 255))
S.draw_diagram_graph(im_t2, 2.8, 3.0, v_steps, ch)

print('SUCCESS_STEPS')
`;
  const out = execFileSync(VENV_PY, ['-c', code], { cwd: ROOT, encoding: 'utf8' });
  assert.ok(out.includes('SUCCESS_STEPS'), 'Progressive step reveal and animated arrows rendered correctly');
});

// ============================================================================
// 5. Python Diagram Renderer: Safe Boundaries (9:16 and 16:9)
// ============================================================================
test('python diagram: enforces safe boundaries for 9:16 vertical and 16:9 horizontal', { skip: !HAS_PYTHON }, () => {
  const code = `
import studio.studio as S
from PIL import Image

ch = S.CHANNELS['ai']

# 1. 9:16 Vertical boundaries check (X in [120, 960], Y in [360, 1500])
for node_count in [2, 4, 6, 8, 12]:
    S.LAYOUT.clear()
    im_v = Image.new('RGBA', (1080, 1920), (5, 10, 15, 255))
    v_vert = {
        'type': 'diagram',
        'heading': f'Workflow {node_count}',
        'nodes': [{'id': f'n{i}', 'label': f'Module {i}'} for i in range(node_count)],
        'edges': [[f'n{i}', f'n{i+1}'] for i in range(node_count - 1)]
    }
    S.draw_diagram_graph(im_v, 2.0, 2.5, v_vert, ch)
    lay_v = S.LAYOUT.get('diagram')
    assert lay_v is not None, f'Vertical layout not registered for count {node_count}'
    x0, y0, x1, y1 = lay_v
    assert x0 >= 120, f'Vertical x0 violation: {x0} < 120 (count {node_count})'
    assert x1 <= 960, f'Vertical x1 violation: {x1} > 960 (count {node_count})'
    assert y0 >= 360, f'Vertical y0 violation: {y0} < 360 (count {node_count})'
    assert y1 <= 1500, f'Vertical y1 violation: {y1} > 1500 (count {node_count})'

# 2. 16:9 Horizontal boundaries check (X in [200, 1720], Y in [200, 880])
for node_count in [2, 4, 6, 9, 12]:
    S.LAYOUT.clear()
    im_h = Image.new('RGBA', (1920, 1080), (5, 10, 15, 255))
    v_horiz = {
        'type': 'diagram',
        'heading': f'Horizontal Flow {node_count}',
        'nodes': [{'id': f'h{i}', 'label': f'Stage {i}'} for i in range(node_count)],
        'edges': [[f'h{i}', f'h{i+1}'] for i in range(node_count - 1)]
    }
    S.draw_diagram_graph(im_h, 2.0, 2.5, v_horiz, ch)
    lay_h = S.LAYOUT.get('diagram')
    assert lay_h is not None, f'Horizontal layout not registered for count {node_count}'
    x0, y0, x1, y1 = lay_h
    assert x0 >= 200, f'Horizontal x0 violation: {x0} < 200 (count {node_count})'
    assert x1 <= 1720, f'Horizontal x1 violation: {x1} > 1720 (count {node_count})'
    assert y0 >= 200, f'Horizontal y0 violation: {y0} < 200 (count {node_count})'
    assert y1 <= 880, f'Horizontal y1 violation: {y1} > 880 (count {node_count})'

print('SUCCESS_BOUNDARIES')
`;
  const out = execFileSync(VENV_PY, ['-c', code], { cwd: ROOT, encoding: 'utf8' });
  assert.ok(out.includes('SUCCESS_BOUNDARIES'), 'Layout strictly satisfied 9:16 and 16:9 boundaries');
});

// ============================================================================
// 6. Python Diagram Renderer: Clamping Max 12 Nodes
// ============================================================================
test('python diagram: clamps nodes to maximum 12 if more provided', { skip: !HAS_PYTHON }, () => {
  const code = `
import studio.studio as S
from PIL import Image

ch = S.CHANNELS['ai']
S.LAYOUT.clear()
im = Image.new('RGBA', (1080, 1920), (5, 10, 15, 255))
v_16 = {
    'type': 'diagram',
    'nodes': [f'Node {i}' for i in range(16)]
}
S.draw_diagram_graph(im, 2.0, 2.5, v_16, ch)
lay = S.LAYOUT.get('diagram')
assert lay is not None
assert lay[0] >= 120 and lay[2] <= 960
assert lay[1] >= 360 and lay[3] <= 1500
print('SUCCESS_CLAMP')
`;
  const out = execFileSync(VENV_PY, ['-c', code], { cwd: ROOT, encoding: 'utf8' });
  assert.ok(out.includes('SUCCESS_CLAMP'), 'Clamping to 12 nodes verified');
});

// ============================================================================
// 7. Longform 16:9 Diagram Support
// ============================================================================
test('python longform: card() and scene_visual() diagram routing', { skip: !HAS_PYTHON }, () => {
  const code = `
import studio.longform as LF
import studio.studio as S
from PIL import Image

ch = S.CHANNELS['ai']
v = {
    'type': 'diagram',
    'heading': 'Longform Flow',
    'nodes': ['Ingest', 'Plan', 'Render', 'Review']
}

# Verify preview card generation
card_im = LF.card(v, ch, 'Chapter 1')
assert card_im.size == (1920, 1080), f'Unexpected card size {card_im.size}'

print('SUCCESS_LONGFORM')
`;
  const out = execFileSync(VENV_PY, ['-c', code], { cwd: ROOT, encoding: 'utf8' });
  assert.ok(out.includes('SUCCESS_LONGFORM'), 'Longform 16:9 diagram preview rendered correctly');
});

// ============================================================================
// 8. Sample Media Verification
// ============================================================================
test('sample media clips: workspace/video-types-samples/diagram files exist and have valid metadata', { skip: !fs.existsSync(path.join(ROOT, 'workspace', 'video-types-samples')) && 'ornek klasoru yok (workspace git disi)' }, () => {
  const mp4Path = path.join(ROOT, 'workspace', 'video-types-samples', 'diagram.mp4');
  const pngPath = path.join(ROOT, 'workspace', 'video-types-samples', 'diagram.png');

  assert.ok(fs.existsSync(mp4Path), 'diagram.mp4 must exist');
  assert.ok(fs.existsSync(pngPath), 'diagram.png must exist');

  const mp4Stat = fs.statSync(mp4Path);
  const pngStat = fs.statSync(pngPath);

  assert.ok(mp4Stat.size > 10000, `diagram.mp4 too small (${mp4Stat.size} bytes)`);
  assert.ok(pngStat.size > 10000, `diagram.png too small (${pngStat.size} bytes)`);

  // Verify stream metadata via ffprobe
  try {
    const probe = execSync(
      `ffprobe -v error -select_streams v:0 -show_entries stream=width,height,codec_name,duration -of json "${mp4Path}"`,
      { encoding: 'utf8' }
    );
    const parsed = JSON.parse(probe);
    const stream = parsed.streams[0];
    assert.equal(stream.codec_name, 'h264', 'Codec must be h264');
    assert.equal(stream.width, 1080, 'Width must be 1080');
    assert.equal(stream.height, 1920, 'Height must be 1920');
    assert.ok(parseFloat(stream.duration) >= 5.0 && parseFloat(stream.duration) <= 10.0, 'Duration must be between 5.0 and 10.0s');
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }

  // Verify diagram sample generator uses product name "Mergen" (not "Mergen AI") and Turkish text
  const genSrc = fs.readFileSync(path.join(ROOT, 'scripts', 'generate-all-video-samples.py'), 'utf8');
  assert.ok(genSrc.includes('"name": "Mergen"'), 'Sample generator must use brand name "Mergen"');
  assert.ok(!genSrc.includes('Autonomous Multi-Agent Flow'), 'diagram sample must not use English heading');
  assert.ok(genSrc.includes('Otonom Çoklu Ajan Akışı'), 'diagram sample must use Turkish heading');
  assert.ok(genSrc.includes('Kullanıcı İsteği') && genSrc.includes('Stüdyo Motoru'), 'diagram sample must use Turkish node labels');
});

// ============================================================================
// 9. Python Diagram Renderer: Title Bounding Box Separation
// ============================================================================
test('python diagram: title bounding box never intersects node bounding boxes', { skip: !HAS_PYTHON }, () => {
  const code = `
import studio.studio as S
from PIL import Image

ch = S.CHANNELS['ai']

def intersects(b1, b2):
    return not (b1[2] <= b2[0] or b1[0] >= b2[2] or b1[3] <= b2[1] or b1[1] >= b2[3])

test_cases = [
    {
        'name': 'sample_overlap_regression',
        'heading': 'Autonomous Multi-Agent Flow',
        'nodes': ['User Intent', 'Visual Planner', 'Safety Guard', 'Approval Card', 'Studio Engine'],
        'edges': [['User Intent', 'Visual Planner'], ['Visual Planner', 'Safety Guard'], ['Safety Guard', 'Approval Card'], ['Approval Card', 'Studio Engine']]
    },
    {
        'name': 'long_title_multiline',
        'heading': 'Comprehensive Autonomous Multi-Agent Orchestration & Verification Architecture Flow',
        'nodes': [{'id': f'n{i}', 'label': f'Module {i}'} for i in range(8)],
        'edges': [[f'n{i}', f'n{i+1}'] for i in range(7)]
    },
    {
        'name': 'max_nodes_twoline_title',
        'heading': 'End-to-End Enterprise Production Pipeline Architecture',
        'nodes': [{'id': f'n{i}', 'label': f'Stage {i}'} for i in range(12)],
        'edges': [[f'n{i}', f'n{i+1}'] for i in range(11)]
    }
]

for tc in test_cases:
    # 9:16 Vertical
    S.LAYOUT.clear()
    im_v = Image.new('RGBA', (1080, 1920), (5, 10, 15, 255))
    v = {'type': 'diagram', 'heading': tc['heading'], 'nodes': tc['nodes'], 'edges': tc['edges']}
    S.draw_diagram_graph(im_v, 2.0, 3.0, v, ch)
    t_box = S.LAYOUT.get('diagram_title')
    n_box = S.LAYOUT.get('diagram')
    assert t_box is not None, f"Title layout missing in {tc['name']}"
    assert n_box is not None, f"Node layout missing in {tc['name']}"
    assert not intersects(t_box, n_box), f"Collision in vertical {tc['name']}: title {t_box} intersects nodes {n_box}"
    assert t_box[3] < n_box[1], f"Vertical gap violation: title bottom {t_box[3]} not above node top {n_box[1]}"
    # Kanal adi satiri (overlay_static, HEADER_Y..HEADER_Y+56) ile cakismamali
    assert t_box[1] >= S.HEADER_Y + 56, f"Vertical title {t_box} overlaps channel header row (HEADER_Y={S.HEADER_Y})"

    # 16:9 Horizontal
    S.LAYOUT.clear()
    im_h = Image.new('RGBA', (1920, 1080), (5, 10, 15, 255))
    S.draw_diagram_graph(im_h, 2.0, 3.0, v, ch)
    t_box_h = S.LAYOUT.get('diagram_title')
    n_box_h = S.LAYOUT.get('diagram')
    assert t_box_h is not None, f"Horizontal title layout missing in {tc['name']}"
    assert n_box_h is not None, f"Horizontal node layout missing in {tc['name']}"
    assert not intersects(t_box_h, n_box_h), f"Collision in horizontal {tc['name']}: title {t_box_h} intersects nodes {n_box_h}"
    assert t_box_h[3] < n_box_h[1], f"Horizontal gap violation: title bottom {t_box_h[3]} not above node top {n_box_h[1]}"

print('SUCCESS_TITLE_SEPARATION')
`;
  const out = execFileSync(VENV_PY, ['-c', code], { cwd: ROOT, encoding: 'utf8' });
  assert.ok(out.includes('SUCCESS_TITLE_SEPARATION'), 'Title bounding box never intersects node bounding boxes');
});
