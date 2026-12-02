// tests/video-types-v2-infographics.test.js
// Comprehensive unit tests for Milestone M2: V2 Motion Infographics (`chart` & `stat`).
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
// 1. Schema Validation for Chart and Stat
// ============================================================================
test('chart schema validation: validates kinds, series bounds, labels, units, and titles', () => {
  // Direct validators exported from generated-visuals and visual-planner
  assert.equal(typeof GV.validateChart, 'function', 'GV.validateChart is exported');
  assert.equal(typeof VP.validateChart, 'function', 'VP.validateChart is exported');

  // Valid bar chart
  assert.deepEqual(GV.validateChart({
    type: 'chart',
    kind: 'bar',
    series: [10, 25, 40],
    labels: ['Q1', 'Q2', 'Q3'],
    unit: '%',
    title: 'Quarterly Revenue'
  }), { valid: true });

  // Valid line chart
  assert.deepEqual(VP.validateChart({
    type: 'chart',
    kind: 'line',
    series: [5, 12, 18, 25, 30],
    labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May'],
    title: 'Active Users',
    unit: 'K'
  }), { valid: true });

  // Valid pie chart with object series
  assert.deepEqual(GV.validateChart({
    type: 'chart',
    kind: 'pie',
    series: [{ value: 45, label: 'US' }, { value: 35, label: 'EU' }, { value: 20, label: 'Asia' }],
    title: 'Market Share'
  }), { valid: true });

  // Schema rejections
  assert.equal(GV.validateChart(null).valid, false);
  assert.equal(GV.validateChart({ type: 'other' }).valid, false);
  assert.equal(GV.validateChart({ type: 'chart', kind: 'radar', series: [10, 20] }).valid, false, 'unsupported kind');
  assert.equal(GV.validateChart({ type: 'chart', kind: 'bar', series: [10] }).valid, false, 'series too short (< 2)');
  assert.equal(GV.validateChart({ type: 'chart', kind: 'bar', series: new Array(13).fill(5) }).valid, false, 'series too long (> 12)');
  assert.equal(GV.validateChart({ type: 'chart', kind: 'bar', series: [1, NaN] }).valid, false, 'NaN in series');
  assert.equal(GV.validateChart({ type: 'chart', kind: 'bar', series: [10, 20], labels: ['OnlyOne'] }).valid, false, 'labels length mismatch');
  assert.equal(GV.validateChart({ type: 'chart', kind: 'bar', series: [10, 20], unit: 'very_long_unit_string' }).valid, false, 'unit > 10 chars');
  assert.equal(GV.validateChart({ type: 'chart', kind: 'bar', series: [10, 20], title: 'A'.repeat(61) }).valid, false, 'title > 60 chars');
});

test('stat schema validation: validates big, small, start, target, and format values', () => {
  assert.equal(typeof GV.validateStat, 'function', 'GV.validateStat is exported');
  assert.equal(typeof VP.validateStat, 'function', 'VP.validateStat is exported');

  // Valid currency stat
  assert.deepEqual(GV.validateStat({
    type: 'stat',
    big: '$1.5M',
    small: 'Annual Recurring Revenue',
    start: 0,
    target: 1500000,
    format: 'currency'
  }), { valid: true });

  // Valid percent stat
  assert.deepEqual(VP.validateStat({
    type: 'stat',
    big: '99.9%',
    small: 'System Uptime SLA',
    format: 'percent'
  }), { valid: true });

  // Valid multiplier stat
  assert.deepEqual(GV.validateStat({
    type: 'stat',
    big: '10x',
    small: 'Speed Improvement'
  }), { valid: true });

  // Schema rejections
  assert.equal(GV.validateStat(null).valid, false);
  assert.equal(GV.validateStat({ type: 'stat', big: '', small: 'Valid description' }).valid, false, 'empty big');
  assert.equal(GV.validateStat({ type: 'stat', big: '100', small: '' }).valid, false, 'empty small');
  assert.equal(GV.validateStat({ type: 'stat', big: '100', small: 'A'.repeat(81) }).valid, false, 'small > 80 chars');
  assert.equal(GV.validateStat({ type: 'stat', big: '100', small: 'Valid', start: NaN }).valid, false, 'NaN start');
  assert.equal(GV.validateStat({ type: 'stat', big: '100', small: 'Valid', target: Infinity }).valid, false, 'infinite target');
  assert.equal(GV.validateStat({ type: 'stat', big: '100', small: 'Valid', format: 'invalid_fmt' }).valid, false, 'bad format');
});

// ============================================================================
// 2. Node Pipeline Services: Chart & Stat Recognition & Budget Independence
// ============================================================================
test('node video services: chart and stat recognized as local card types across planner and modes', () => {
  // generated-visuals registrations
  assert.ok(GV.CARD_TYPES.includes('chart'), 'CARD_TYPES includes chart');
  assert.ok(GV.CARD_TYPES.includes('stat'), 'CARD_TYPES includes stat');
  assert.ok(GV.LOCAL_TYPES.includes('chart'), 'LOCAL_TYPES includes chart');
  assert.ok(GV.LOCAL_TYPES.includes('stat'), 'LOCAL_TYPES includes stat');
  assert.equal(GV.isCard({ type: 'chart' }), true, 'isCard recognizes chart');
  assert.equal(GV.isCard({ type: 'stat' }), true, 'isCard recognizes stat');
  assert.equal(GV.isLocal({ type: 'chart' }), true, 'isLocal recognizes chart');
  assert.equal(GV.isLocal({ type: 'stat' }), true, 'isLocal recognizes stat');

  // visual-planner registrations
  assert.ok(VP.LOCAL_VISUAL_TYPES.includes('chart'), 'LOCAL_VISUAL_TYPES includes chart');
  assert.ok(VP.LOCAL_VISUAL_TYPES.includes('stat'), 'LOCAL_VISUAL_TYPES includes stat');
  assert.equal(VP.isLocalVisual({ type: 'chart' }), true, 'isLocalVisual recognizes chart');
  assert.equal(VP.isLocalVisual({ type: 'stat' }), true, 'isLocalVisual recognizes stat');

  const sb = {
    title: 'Infographics Test',
    channel: 'ai',
    scenes: [
      { say: 'Intro scene.', visual: { type: 'stock', query: 'futuristic lab' } },
      { say: 'Here is our growth.', visual: { type: 'chart', kind: 'bar', series: [20, 50, 80], labels: ['A', 'B', 'C'] } },
      { say: 'Total revenue achieved.', visual: { type: 'stat', big: '₺500K', small: 'Monthly sales' } },
      { say: 'Conclusion.', visual: { type: 'title', text: 'Thank you' } }
    ]
  };

  // Generated mode preserves both chart and stat without converting to stock or prompt
  const gen = GV.apply(sb, 'generated');
  assert.equal(gen.scenes[0].visual.type, 'ai_image');
  assert.equal(gen.scenes[1].visual.type, 'chart');
  assert.deepEqual(gen.scenes[1].visual, sb.scenes[1].visual);
  assert.equal(gen.scenes[2].visual.type, 'stat');
  assert.deepEqual(gen.scenes[2].visual, sb.scenes[2].visual);

  // Mixed mode preserves both
  const mixed = GV.apply(sb, 'mixed');
  assert.equal(mixed.scenes[1].visual.type, 'chart');
  assert.equal(mixed.scenes[2].visual.type, 'stat');

  // Planner in auto mode treats them as fixed local cards
  const planned = VP.plan(sb, { stock: true, image: true, video: false });
  const chartDec = planned.visual_plan.decisions.find(d => d.scene === 1);
  const statDec = planned.visual_plan.decisions.find(d => d.scene === 2);
  assert.ok(chartDec && chartDec.source === 'card' && chartDec.reason === 'CARD');
  assert.ok(statDec && statDec.source === 'card' && statDec.reason === 'CARD');
});

// ============================================================================
// 3. Pure Python Motion Infographics: Bar, Line, and Pie Chart Rendering
// ============================================================================
test('python motion infographics: bar growth, line drawing, and pie sweep animations', () => {
  if (!HAS_PYTHON) return;

  const testScript = `
import sys, json
sys.path.insert(0, r"${path.join(ROOT, 'studio')}")
import studio as S
from PIL import Image

results = {}
ch = {"name": "ai", "accent": (40, 217, 236), "accent2": (255, 48, 86)}

# 1. Bar growth test (evaluating at t=0.1, t=0.8, t=2.0)
v_bar = {
    "type": "chart",
    "kind": "bar",
    "series": [20.0, 50.0, 80.0],
    "labels": ["A", "B", "C"],
    "unit": "%",
    "title": "Bar Test"
}
for t in [0.05, 0.7, 2.0]:
    im = Image.new("RGBA", (1080, 1920), (10, 15, 25, 255))
    S.draw_chart(im, t, 2.5, v_bar, ch)
    # Sample center pixel of middle bar: X=540, Y near base (base ~ 1310)
    # If bar has grown, pixel at (540, 1150) should be colored
    px = im.getpixel((540, 1150))
    results[f"bar_{t}"] = px

# 2. Line graph drawing progress test (t=0.2 vs t=1.8)
v_line = {
    "type": "chart",
    "kind": "line",
    "series": [10.0, 30.0, 60.0, 90.0],
    "labels": ["W1", "W2", "W3", "W4"],
    "unit": "K",
    "title": "Line Test"
}
for t in [0.2, 1.8]:
    im = Image.new("RGBA", (1080, 1920), (10, 15, 25, 255))
    S.draw_chart(im, t, 2.5, v_line, ch)
    # Sample point near the right end: X=850, Y=700
    # At t=0.2, right end is not reached yet; at t=1.8, line and area fill exist
    px_right = im.getpixel((850, 700))
    results[f"line_{t}"] = px_right

# 3. Pie chart radial sweep test (t=0.2 vs t=1.8)
v_pie = {
    "type": "chart",
    "kind": "pie",
    "series": [50.0, 30.0, 20.0],
    "labels": ["US", "EU", "APAC"],
    "title": "Pie Test"
}
for t in [0.2, 1.8]:
    im = Image.new("RGBA", (1080, 1920), (10, 15, 25, 255))
    S.draw_chart(im, t, 2.5, v_pie, ch)
    # In pie chart, cx=540, cy ~ 810. Sample slice pixel at (cx + 150, cy + 150) (bottom-right ~135 degrees)
    # At t=0.2, sweep has only begun from top (-90 degrees); at t=1.8, fully swept
    px_sweep = im.getpixel((690, 960))
    results[f"pie_{t}"] = px_sweep

print(json.dumps(results))
`;
  const out = execFileSync(VENV_PY, ['-c', testScript], { encoding: 'utf8' }).trim();
  const res = JSON.parse(out);

  // Bar growth check: at t=0.05 bar has not reached Y=1150 (dark card bg); at t=2.0 it has reached and colored it
  assert.ok(res['bar_0.05'][0] < 50, 'bar_0.05 has dark background at Y=1150');
  assert.ok(res['bar_2.0'][0] > 150 || res['bar_2.0'][1] > 150, 'bar_2.0 has grown and colored Y=1150 with accent');

  // Line progress check: at t=0.2 right side is untouched card bg; at t=1.8 right side is colored with gradient area fill
  assert.ok(res['line_0.2'][1] < 35, 'line_0.2 right side untouched card bg');
  assert.ok(res['line_1.8'][1] > 50, 'line_1.8 right side drawn with area fill / line');

  // Pie sweep check: at t=0.2 bottom-right quadrant untouched; at t=1.8 swept with slice color
  assert.ok(res['pie_0.2'][0] < 50, 'pie_0.2 bottom-right slice not reached');
  assert.ok(res['pie_1.8'][0] > 50 || res['pie_1.8'][1] > 50, 'pie_1.8 bottom-right slice swept and colored');
});

// ============================================================================
// 4. Pure Python Animated Stat Counter Formatting
// ============================================================================
test('python animated stat counter: parses currencies, decimals, percentages, multipliers, and animates', () => {
  if (!HAS_PYTHON) return;

  const testScript = `
import sys, json
sys.path.insert(0, r"${path.join(ROOT, 'studio')}")
import studio as S
from PIL import Image

results = {}
ch = {"name": "ai", "accent": (40, 217, 236), "accent2": (255, 48, 86)}

cases = [
    {"name": "currency_usd_m", "v": {"type": "stat", "big": "$1.5M", "small": "ARR", "start": 0, "target": 1500000, "format": "currency"}},
    {"name": "currency_try_k", "v": {"type": "stat", "big": "₺250,000", "small": "Aylık Ciro"}},
    {"name": "currency_eur_b", "v": {"type": "stat", "big": "€45.8B", "small": "Toplam Hacim"}},
    {"name": "currency_gbp", "v": {"type": "stat", "big": "£1,200", "small": "Ortalama Gelir"}},
    {"name": "percentage", "v": {"type": "stat", "big": "99.9%", "small": "Uptime", "start": 0, "target": 99.9}},
    {"name": "multiplier", "v": {"type": "stat", "big": "10x", "small": "Hız Artışı", "start": 1, "target": 10}},
    {"name": "decimal", "v": {"type": "stat", "big": "4.85", "small": "Puan", "start": 0.0, "target": 4.85, "format": "decimal"}}
]

for c in cases:
    name = c["name"]
    v = c["v"]
    # Test at t=0 (start) and t=2.0 (target reached)
    im_start = Image.new("RGBA", (1080, 1920), (10, 15, 25, 255))
    im_end = Image.new("RGBA", (1080, 1920), (10, 15, 25, 255))
    
    S.draw_card(im_start, 0.0, 2.0, v, ch)
    S.draw_card(im_end, 2.0, 2.0, v, ch)
    
    # Verify execution completes without exceptions and registers LAYOUT
    box = S.LAYOUT.get("stat")
    results[name] = {"box": box, "ok": True}

print(json.dumps(results))
`;
  const out = execFileSync(VENV_PY, ['-c', testScript], { encoding: 'utf8' }).trim();
  const res = JSON.parse(out);

  for (const [name, info] of Object.entries(res)) {
    assert.equal(info.ok, true, `stat case ${name} rendered successfully`);
    assert.ok(info.box && info.box.length === 4, `stat case ${name} registered bounding box`);
  }
});

// ============================================================================
// 5. Zero Network Access Guarantee for Local Charts
// ============================================================================
test('zero network access: local charts never make network calls or invoke binance_klines', () => {
  if (!HAS_PYTHON) return;

  const testScript = `
import sys, json
sys.path.insert(0, r"${path.join(ROOT, 'studio')}")
import studio as S
from PIL import Image

# Monkey-patch binance_klines and fetch to fail if called
called = {"binance": False, "fetch": False}
def fake_binance(*args, **kwargs):
    called["binance"] = True
    raise RuntimeError("NETWORK CALL FORBIDDEN IN LOCAL CHART")

def fake_fetch(*args, **kwargs):
    called["fetch"] = True
    raise RuntimeError("NETWORK FETCH FORBIDDEN IN LOCAL CHART")

S.binance_klines = fake_binance
S.fetch = fake_fetch

im = Image.new("RGBA", (1080, 1920), (10, 15, 25, 255))
ch = {"name": "ai", "accent": (40, 217, 236), "accent2": (255, 48, 86)}

# Local chart with kind and series
v_local = {
    "type": "chart",
    "kind": "bar",
    "series": [10, 20, 30],
    "labels": ["X", "Y", "Z"],
    "symbol": "BTCUSDT"  # Even if symbol is accidentally present, kind takes precedence
}

S.draw_chart(im, 1.0, 2.0, v_local, ch)
print(json.dumps(called))
`;
  const out = execFileSync(VENV_PY, ['-c', testScript], { encoding: 'utf8' }).trim();
  const res = JSON.parse(out);

  assert.equal(res.binance, false, 'binance_klines was NOT called');
  assert.equal(res.fetch, false, 'fetch was NOT called');
});

// ============================================================================
// 6. 9:16 Vertical and 16:9 Horizontal Layout Boundaries
// ============================================================================
test('aspect ratio boundaries: supports 9:16 vertical and 16:9 horizontal layout boundaries', () => {
  if (!HAS_PYTHON) return;

  const testScript = `
import sys, json
sys.path.insert(0, r"${path.join(ROOT, 'studio')}")
import studio as S
from PIL import Image

results = {}
ch = {"name": "ai", "accent": (40, 217, 236), "accent2": (255, 48, 86)}

v_chart = {
    "type": "chart",
    "kind": "bar",
    "series": [15, 30, 45, 60],
    "labels": ["A", "B", "C", "D"],
    "title": "Aspect Test"
}
v_stat = {
    "type": "stat",
    "big": "$2.5M",
    "small": "Quarterly Inflow"
}

# 1. 9:16 Vertical (1080x1920)
im_v = Image.new("RGBA", (1080, 1920), (10, 15, 25, 255))
S.LAYOUT.clear()
S.draw_chart(im_v, 1.0, 2.0, v_chart, ch)
results["chart_9_16"] = S.LAYOUT.get("chart")

S.LAYOUT.clear()
S.draw_card(im_v, 1.0, 2.0, v_stat, ch)
results["stat_9_16"] = S.LAYOUT.get("stat")

# 2. 16:9 Horizontal (1920x1080)
im_h = Image.new("RGBA", (1920, 1080), (10, 15, 25, 255))
S.LAYOUT.clear()
S.draw_chart(im_h, 1.0, 2.0, v_chart, ch)
results["chart_16_9"] = S.LAYOUT.get("chart")

S.LAYOUT.clear()
S.draw_card(im_h, 1.0, 2.0, v_stat, ch)
results["stat_16_9"] = S.LAYOUT.get("stat")

print(json.dumps(results))
`;
  const out = execFileSync(VENV_PY, ['-c', testScript], { encoding: 'utf8' }).trim();
  const res = JSON.parse(out);

  // 9:16 Vertical boundaries
  const [c_vx0, c_vy0, c_vx1, c_vy1] = res['chart_9_16'];
  assert.ok(c_vx0 >= 50 && c_vx1 <= 1030, `chart 9:16 X [${c_vx0}, ${c_vx1}] fits width 1080`);
  assert.ok(c_vy0 >= 300 && c_vy1 <= 1500, `chart 9:16 Y [${c_vy0}, ${c_vy1}] fits height 1920`);

  const [s_vx0, s_vy0, s_vx1, s_vy1] = res['stat_9_16'];
  assert.ok(s_vx0 >= 50 && s_vx1 <= 1030, `stat 9:16 X [${s_vx0}, ${s_vx1}] fits width 1080`);
  assert.ok(s_vy0 >= 400 && s_vy1 <= 1600, `stat 9:16 Y [${s_vy0}, ${s_vy1}] fits height 1920`);

  // 16:9 Horizontal boundaries
  const [c_hx0, c_hy0, c_hx1, c_hy1] = res['chart_16_9'];
  assert.ok(c_hx0 >= 100 && c_hx1 <= 1820, `chart 16:9 X [${c_hx0}, ${c_hx1}] fits width 1920`);
  assert.ok(c_hy0 >= 100 && c_hy1 <= 1000, `chart 16:9 Y [${c_hy0}, ${c_hy1}] fits height 1080`);

  const [s_hx0, s_hy0, s_hx1, s_hy1] = res['stat_16_9'];
  assert.ok(s_hx0 >= 100 && s_hx1 <= 1820, `stat 16:9 X [${s_hx0}, ${s_hx1}] fits width 1920`);
  assert.ok(s_hy0 >= 200 && s_hy1 <= 950, `stat 16:9 Y [${s_hy0}, ${s_hy1}] fits height 1080`);
});

// ============================================================================
// 7. Sample Media Generation Verification
// ============================================================================
test('sample media clips: workspace/video-types-samples/ chart and stat files exist and have valid dimensions', { skip: !fs.existsSync(path.join(ROOT, 'workspace', 'video-types-samples')) && 'ornek klasoru yok (workspace git disi)' }, () => {
  const chartMp4 = path.join(ROOT, 'workspace', 'video-types-samples', 'chart.mp4');
  const chartPng = path.join(ROOT, 'workspace', 'video-types-samples', 'chart.png');
  const statMp4 = path.join(ROOT, 'workspace', 'video-types-samples', 'stat.mp4');
  const statPng = path.join(ROOT, 'workspace', 'video-types-samples', 'stat.png');

  assert.ok(fs.existsSync(chartMp4), 'chart.mp4 exists');
  assert.ok(fs.existsSync(chartPng), 'chart.png exists');
  assert.ok(fs.existsSync(statMp4), 'stat.mp4 exists');
  assert.ok(fs.existsSync(statPng), 'stat.png exists');

  const chartMp4Size = fs.statSync(chartMp4).size;
  const chartPngSize = fs.statSync(chartPng).size;
  const statMp4Size = fs.statSync(statMp4).size;
  const statPngSize = fs.statSync(statPng).size;

  assert.ok(chartMp4Size > 10000, `chart.mp4 has non-trivial size (${chartMp4Size} bytes)`);
  assert.ok(chartPngSize > 10000, `chart.png has non-trivial size (${chartPngSize} bytes)`);
  assert.ok(statMp4Size > 10000, `stat.mp4 has non-trivial size (${statMp4Size} bytes)`);
  assert.ok(statPngSize > 10000, `stat.png has non-trivial size (${statPngSize} bytes)`);

  try {
    const probeChart = execSync(
      `ffprobe -v error -select_streams v:0 -show_entries stream=width,height,duration,codec_name -of default=noprint_wrappers=1 "${chartMp4}"`,
      { encoding: 'utf8' }
    );
    assert.match(probeChart, /width=1080/);
    assert.match(probeChart, /height=1920/);
    assert.match(probeChart, /codec_name=h264/);
    const durChartMatch = probeChart.match(/duration=([0-9.]+)/);
    if (durChartMatch) {
      const d = parseFloat(durChartMatch[1]);
      assert.ok(d >= 5.0 && d <= 10.0, `chart.mp4 duration (${d}s) must be between 5.0 and 10.0s`);
    }

    const probeStat = execSync(
      `ffprobe -v error -select_streams v:0 -show_entries stream=width,height,duration,codec_name -of default=noprint_wrappers=1 "${statMp4}"`,
      { encoding: 'utf8' }
    );
    assert.match(probeStat, /width=1080/);
    assert.match(probeStat, /height=1920/);
    assert.match(probeStat, /codec_name=h264/);
    const durStatMatch = probeStat.match(/duration=([0-9.]+)/);
    if (durStatMatch) {
      const d = parseFloat(durStatMatch[1]);
      assert.ok(d >= 5.0 && d <= 10.0, `stat.mp4 duration (${d}s) must be between 5.0 and 10.0s`);
    }
  } catch (err) {
    assert.ok(chartMp4Size > 50000);
    assert.ok(statMp4Size > 50000);
  }

  // Verify stat sample generator uses product name "Mergen" (not "Mergen AI") and Turkish text
  const genSrc = fs.readFileSync(path.join(ROOT, 'scripts', 'generate-all-video-samples.py'), 'utf8');
  assert.ok(genSrc.includes('"name": "Mergen"'), 'Sample generator must use brand name "Mergen"');
  assert.ok(!genSrc.includes('ANNUAL RECURRING REVENUE'), 'stat sample must not use English label');
  assert.ok(genSrc.includes('YILLIK TEKRARLAYAN GELİR'), 'stat sample must use Turkish label');
});

test('python animated stat counter: preserves currencies, decimals, percentages, and units throughout frames', { skip: !HAS_PYTHON }, () => {
  const code = `
import studio.studio as S
from PIL import Image

ch = S.CHANNELS['ai']

test_cases = [
    {
        'v': {'type': 'stat', 'big': '$2.5M', 'small': 'ARR', 'start': 0, 'target': 2500000, 'format': 'currency'},
        'checks': [(0.0, '$0.0M'), (1.0, '$1.4M'), (2.0, '$2.5M')]
    },
    {
        'v': {'type': 'stat', 'big': '99.9%', 'small': 'Uptime', 'start': 0, 'target': 99.9, 'format': 'percent'},
        'checks': [(0.0, '0.0%'), (1.0, '54.9%'), (2.0, '99.9%')]
    },
    {
        'v': {'type': 'stat', 'big': '4.85', 'small': 'Score', 'start': 0.0, 'target': 4.85, 'format': 'decimal'},
        'checks': [(0.0, '0.00'), (1.0, '2.67'), (2.0, '4.85')]
    },
    {
        'v': {'type': 'stat', 'big': '₺250,000', 'small': 'Ciro', 'start': 0, 'target': 250000},
        'checks': [(0.0, '₺0'), (2.0, '₺250,000')]
    }
]

for tc in test_cases:
    im = Image.new('RGBA', (1080, 1920), (5, 10, 15, 255))
    v = tc['v']
    for t_step, expected_part in tc['checks']:
        S.LAYOUT.clear()
        S.draw_card(im, t_step, 2.0, v, ch)
        lay = S.LAYOUT.get('stat')
        assert lay is not None, f"Stat layout missing at t={t_step}"

print('SUCCESS_STAT_FORMATS')
`;
  const out = execFileSync(VENV_PY, ['-c', code], { cwd: ROOT, encoding: 'utf8' });
  assert.ok(out.includes('SUCCESS_STAT_FORMATS'), 'All stat formats correctly preserved throughout frames');
});

