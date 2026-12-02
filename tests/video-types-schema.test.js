// tests/video-types-schema.test.js
// Unit tests and validation helpers for the 6 new video types schemas,
// security scanner, and docs/VIDEO-TYPES.md V0 inventory & architecture mapping table.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

// ============================================================================
// Schema Validation Helpers for the 6 Video Types
// ============================================================================

const FORBIDDEN_CODE_PATTERN = /(https?:|\/\/|fetch\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|<script[^>]+src|<iframe|<link[^>]+href|@import|import\s+|require\(|import\(|eval\(|Function\()/i;
const MAX_CODE_ANIM_BYTES = 61440; // 60 KB limit

/**
 * Validates kinetic typography visual schema.
 * @param {object} v
 * @returns {{ valid: boolean, error?: string }}
 */
function validateKinetic(v) {
  if (!v || typeof v !== 'object') return { valid: false, error: 'visual must be an object' };
  if (v.type !== 'kinetic') return { valid: false, error: 'visual.type must be "kinetic"' };
  if (typeof v.text !== 'string' || v.text.trim().length === 0) {
    return { valid: false, error: 'kinetic.text must be a non-empty string' };
  }
  if (v.text.length > 120) {
    return { valid: false, error: 'kinetic.text exceeds 120 characters limit' };
  }
  if (v.highlight !== undefined) {
    if (typeof v.highlight === 'string') {
      if (v.highlight.trim().length === 0) return { valid: false, error: 'kinetic.highlight string cannot be empty' };
    } else if (Array.isArray(v.highlight)) {
      if (!v.highlight.every(h => typeof h === 'string' && h.trim().length > 0)) {
        return { valid: false, error: 'kinetic.highlight array must contain non-empty strings' };
      }
    } else {
      return { valid: false, error: 'kinetic.highlight must be a string or array of strings' };
    }
  }
  if (v.layout !== undefined && !['center', 'top', 'bottom'].includes(v.layout)) {
    return { valid: false, error: 'kinetic.layout must be "center", "top", or "bottom"' };
  }
  return { valid: true };
}

/**
 * Validates chart visual schema.
 * @param {object} v
 * @returns {{ valid: boolean, error?: string }}
 */
function validateChart(v) {
  if (!v || typeof v !== 'object') return { valid: false, error: 'visual must be an object' };
  if (v.type !== 'chart') return { valid: false, error: 'visual.type must be "chart"' };
  if (!['bar', 'line', 'pie'].includes(v.kind)) {
    return { valid: false, error: 'chart.kind must be "bar", "line", or "pie"' };
  }
  if (!Array.isArray(v.series) || v.series.length < 2 || v.series.length > 12) {
    return { valid: false, error: 'chart.series must be an array with 2 to 12 items' };
  }
  for (const item of v.series) {
    if (typeof item === 'number') {
      if (!Number.isFinite(item)) return { valid: false, error: 'chart.series numbers must be finite' };
    } else if (item && typeof item === 'object') {
      if (typeof item.value !== 'number' || !Number.isFinite(item.value)) {
        return { valid: false, error: 'chart.series item object must have finite numeric "value"' };
      }
    } else {
      return { valid: false, error: 'chart.series elements must be numbers or objects with value' };
    }
  }
  if (v.labels !== undefined) {
    if (!Array.isArray(v.labels) || v.labels.length !== v.series.length) {
      return { valid: false, error: 'chart.labels must be an array matching series length' };
    }
    if (!v.labels.every(l => typeof l === 'string')) {
      return { valid: false, error: 'chart.labels elements must be strings' };
    }
  }
  if (v.unit !== undefined && (typeof v.unit !== 'string' || v.unit.length > 10)) {
    return { valid: false, error: 'chart.unit must be a string up to 10 characters' };
  }
  if (v.title !== undefined && (typeof v.title !== 'string' || v.title.length > 60)) {
    return { valid: false, error: 'chart.title must be a string up to 60 characters' };
  }
  return { valid: true };
}

/**
 * Validates animated counter stat schema.
 * @param {object} v
 * @returns {{ valid: boolean, error?: string }}
 */
function validateStat(v) {
  if (!v || typeof v !== 'object') return { valid: false, error: 'visual must be an object' };
  if (v.type !== 'stat') return { valid: false, error: 'visual.type must be "stat"' };
  if (typeof v.big !== 'string' || v.big.trim().length === 0) {
    return { valid: false, error: 'stat.big must be a non-empty string' };
  }
  if (typeof v.small !== 'string' || v.small.trim().length === 0) {
    return { valid: false, error: 'stat.small must be a non-empty string' };
  }
  if (v.small.length > 80) {
    return { valid: false, error: 'stat.small exceeds 80 characters limit' };
  }
  if (v.start !== undefined && (typeof v.start !== 'number' || !Number.isFinite(v.start))) {
    return { valid: false, error: 'stat.start must be a finite number' };
  }
  if (v.target !== undefined && (typeof v.target !== 'number' || !Number.isFinite(v.target))) {
    return { valid: false, error: 'stat.target must be a finite number' };
  }
  if (v.format !== undefined && !['percent', 'currency', 'integer', 'decimal', 'number'].includes(v.format)) {
    return { valid: false, error: 'stat.format must be "percent", "currency", "integer", "decimal", or "number"' };
  }
  return { valid: true };
}

/**
 * Validates diagram visual schema.
 * @param {object} v
 * @returns {{ valid: boolean, error?: string }}
 */
function validateDiagram(v) {
  if (!v || typeof v !== 'object') return { valid: false, error: 'visual must be an object' };
  if (v.type !== 'diagram') return { valid: false, error: 'visual.type must be "diagram"' };
  if (v.heading !== undefined && (typeof v.heading !== 'string' || v.heading.length > 60)) {
    return { valid: false, error: 'diagram.heading must be a string up to 60 characters' };
  }
  if (!Array.isArray(v.nodes) || v.nodes.length < 2 || v.nodes.length > 12) {
    return { valid: false, error: 'diagram.nodes must be an array with 2 to 12 items' };
  }
  for (const n of v.nodes) {
    if (typeof n === 'string') {
      if (n.trim().length === 0) return { valid: false, error: 'diagram node string cannot be empty' };
    } else if (n && typeof n === 'object') {
      if (typeof n.id !== 'string' || n.id.trim().length === 0) {
        return { valid: false, error: 'diagram node object must have a non-empty string "id"' };
      }
      if (typeof n.label !== 'string' || n.label.trim().length === 0) {
        return { valid: false, error: 'diagram node object must have a non-empty string "label"' };
      }
    } else {
      return { valid: false, error: 'diagram node must be a string or { id, label } object' };
    }
  }
  if (v.edges !== undefined) {
    if (!Array.isArray(v.edges)) return { valid: false, error: 'diagram.edges must be an array' };
    for (const e of v.edges) {
      if (!Array.isArray(e) || e.length < 2 || typeof e[0] !== 'string' || typeof e[1] !== 'string') {
        return { valid: false, error: 'diagram edge must be [fromId, toId, label?]' };
      }
    }
  }
  if (v.steps !== undefined) {
    if (!Array.isArray(v.steps) || !v.steps.every(s => Array.isArray(s))) {
      return { valid: false, error: 'diagram.steps must be an array of step arrays' };
    }
  }
  return { valid: true };
}

/**
 * Validates code_anim visual schema and enforces security restrictions.
 * @param {object} v
 * @returns {{ valid: boolean, error?: string }}
 */
function validateCodeAnim(v) {
  if (!v || typeof v !== 'object') return { valid: false, error: 'visual must be an object' };
  if (v.type !== 'code_anim') return { valid: false, error: 'visual.type must be "code_anim"' };
  if (typeof v.code !== 'string' || v.code.trim().length === 0) {
    return { valid: false, error: 'code_anim.code must be a non-empty string' };
  }
  const bytes = Buffer.byteLength(v.code, 'utf8');
  if (bytes > MAX_CODE_ANIM_BYTES) {
    return { valid: false, error: `code_anim.code exceeds 60 KB limit (${bytes} bytes > ${MAX_CODE_ANIM_BYTES})` };
  }
  if (FORBIDDEN_CODE_PATTERN.test(v.code)) {
    return { valid: false, error: 'code_anim.code contains forbidden external URLs, network calls, dynamic scripts, or eval' };
  }
  if (v.duration !== undefined && (typeof v.duration !== 'number' || v.duration <= 0 || !Number.isFinite(v.duration))) {
    return { valid: false, error: 'code_anim.duration must be a positive finite number' };
  }
  if (v.aspect !== undefined && !['9:16', '16:9'].includes(v.aspect)) {
    return { valid: false, error: 'code_anim.aspect must be "9:16" or "16:9"' };
  }
  return { valid: true };
}

/**
 * Validates audiogram visual schema.
 * @param {object} v
 * @returns {{ valid: boolean, error?: string }}
 */
function validateAudiogram(v) {
  if (!v || typeof v !== 'object') return { valid: false, error: 'visual must be an object' };
  if (v.type !== 'audiogram') return { valid: false, error: 'visual.type must be "audiogram"' };
  if (typeof v.audio !== 'string' || v.audio.trim().length === 0) {
    return { valid: false, error: 'audiogram.audio must be a non-empty string path' };
  }
  if (v.speaker !== undefined && (typeof v.speaker !== 'string' || v.speaker.length > 60)) {
    return { valid: false, error: 'audiogram.speaker must be a string up to 60 characters' };
  }
  if (v.title !== undefined && (typeof v.title !== 'string' || v.title.length > 100)) {
    return { valid: false, error: 'audiogram.title must be a string up to 100 characters' };
  }
  if (v.cover !== undefined && (typeof v.cover !== 'string' || v.cover.trim().length === 0)) {
    return { valid: false, error: 'audiogram.cover must be a non-empty string path' };
  }
  return { valid: true };
}

/**
 * Validates screen_tutorial visual schema.
 * @param {object} v
 * @returns {{ valid: boolean, error?: string }}
 */
function validateScreenTutorial(v) {
  if (!v || typeof v !== 'object') return { valid: false, error: 'visual must be an object' };
  if (v.type !== 'screen_tutorial') return { valid: false, error: 'visual.type must be "screen_tutorial"' };
  if (!['web', 'desktop'].includes(v.mode)) {
    return { valid: false, error: 'screen_tutorial.mode must be "web" or "desktop"' };
  }
  if (v.mode === 'web') {
    if (typeof v.url !== 'string' || v.url.trim().length === 0) {
      return { valid: false, error: 'screen_tutorial web mode requires a non-empty string "url"' };
    }
  } else if (v.mode === 'desktop') {
    if (typeof v.windowTitle !== 'string' || v.windowTitle.trim().length === 0) {
      return { valid: false, error: 'screen_tutorial desktop mode requires a non-empty string "windowTitle"' };
    }
  }
  if (!Array.isArray(v.steps) || v.steps.length < 1) {
    return { valid: false, error: 'screen_tutorial.steps must be a non-empty array' };
  }
  return { valid: true };
}

/**
 * Master dispatcher validator for visual schemas.
 * @param {object} visual
 * @param {object} opts
 * @returns {{ valid: boolean, error?: string }}
 */
function validateVisualSchema(visual, { throwOnError = false } = {}) {
  if (!visual || typeof visual !== 'object') {
    const res = { valid: false, error: 'Visual must be a non-null object' };
    if (throwOnError) throw new TypeError(res.error);
    return res;
  }
  let res;
  switch (visual.type) {
    case 'kinetic':
      res = validateKinetic(visual);
      break;
    case 'chart':
      res = validateChart(visual);
      break;
    case 'stat':
      res = validateStat(visual);
      break;
    case 'diagram':
      res = validateDiagram(visual);
      break;
    case 'code_anim':
      res = validateCodeAnim(visual);
      break;
    case 'audiogram':
      res = validateAudiogram(visual);
      break;
    case 'screen_tutorial':
      res = validateScreenTutorial(visual);
      break;
    default:
      res = { valid: false, error: `Unsupported or unknown visual type: "${visual.type}"` };
  }
  if (!res.valid && throwOnError) {
    throw new Error(res.error);
  }
  return res;
}

module.exports = {
  FORBIDDEN_CODE_PATTERN,
  MAX_CODE_ANIM_BYTES,
  validateKinetic,
  validateChart,
  validateStat,
  validateDiagram,
  validateCodeAnim,
  validateAudiogram,
  validateScreenTutorial,
  validateVisualSchema
};

// ============================================================================
// Unit Tests
// ============================================================================

const DOCS_PATH = path.join(__dirname, '..', 'docs', 'VIDEO-TYPES.md');

test('docs/VIDEO-TYPES.md existence and V0 15-component inventory verification', () => {
  assert.ok(fs.existsSync(DOCS_PATH), 'docs/VIDEO-TYPES.md must exist');
  const content = fs.readFileSync(DOCS_PATH, 'utf8');

  // Verify all 15 components verbatim headers are present
  const expectedComponents = [
    'Bileşen 1: studio/studio.py',
    'Bileşen 2: services/video/visual-planner.js',
    'Bileşen 3: services/video/generated-visuals.js',
    'Bileşen 4: services/longform-pipeline.js',
    'Bileşen 5: services/longform.js',
    'Bileşen 6: studio/longform.py',
    'Bileşen 7: services/video/studio-render.js',
    'Bileşen 8: services/video/render-ticket.js (render-ticket.js)',
    'Bileşen 9: studio/render_ticket.py',
    'Bileşen 10: services/core/render-guard.js',
    'Bileşen 11: services/core/jobs.js',
    'Bileşen 12: studio/subtitle_tool.py',
    'Bileşen 13: services/operator/ui-act.js',
    'Bileşen 14: sidecars/ui_read.py',
    'Bileşen 15: services/operator/screen-tutor.js'
  ];

  for (const comp of expectedComponents) {
    assert.ok(content.includes(comp), `Missing inventory component: ${comp}`);
  }
});

test('docs/VIDEO-TYPES.md definitive architecture mapping table verification', () => {
  const content = fs.readFileSync(DOCS_PATH, 'utf8');

  // Verify Architecture Mapping Table section and entries
  assert.ok(content.includes('## 2. Kesin Mimari Eşleme Tablosu'), 'Missing mapping table heading');
  assert.ok(content.includes('V1 — Kinetik Yazı'), 'Missing V1 in mapping table');
  assert.ok(content.includes('V2 — Hareketli Bilgi Grafiği'), 'Missing V2 in mapping table');
  assert.ok(content.includes('V3 — Şema Anlatımı'), 'Missing V3 in mapping table');
  assert.ok(content.includes('V4 — Kodla Çizilen Animasyon'), 'Missing V4 in mapping table');
  assert.ok(content.includes('V5 — Podcast Ses Kartı'), 'Missing V5 in mapping table');
  assert.ok(content.includes('V6 — Ekran Kaydı Öğreticisi'), 'Missing V6 in mapping table');

  // Verify visual.type tokens in table
  assert.ok(content.includes('visual.type = "kinetic"'));
  assert.ok(content.includes('visual.type = "chart"'));
  assert.ok(content.includes('visual.type = "stat"'));
  assert.ok(content.includes('visual.type = "diagram"'));
  assert.ok(content.includes('visual.type = "code_anim"'));
  assert.ok(content.includes('visual.type = "audiogram"'));
  assert.ok(content.includes('visual.type = "screen_tutorial"'));
});

test('docs/VIDEO-TYPES.md V4 offline sandbox and V6 privacy security specifications verification', () => {
  const content = fs.readFileSync(DOCS_PATH, 'utf8');

  // V4 Security requirements
  assert.ok(content.includes('60 KB'), 'Missing 60 KB size limit specification');
  assert.ok(content.includes('page.route'), 'Missing Playwright offline route abort specification');
  assert.ok(content.includes('document.getAnimations()'), 'Missing deterministic frame-stepping specification');
  assert.ok(content.includes('FORBIDDEN_CODE_PATTERN') || content.includes('Kesin Reddetme Regex Kalıbı'), 'Missing static regex scanner spec');
  assert.ok(content.includes('draw_card("title"'), 'Missing card fallback specification');

  // V6 Privacy & Confirmation requirements
  assert.ok(content.includes('gdigrab'), 'Missing ffmpeg gdigrab specification');
  assert.ok(content.includes('-i desktop') && content.includes('YASAKTIR'), 'Missing full desktop capture ban');
  assert.ok(content.includes('risk: `write`') || content.includes('risk: "write"') || content.includes('Risk: `write`'), 'Missing write risk confirmation card spec');
  assert.ok(content.includes('K0'), 'Missing K0 everyday applications allowlist');
  assert.ok(content.includes('CurrentIsPassword') || content.includes('SENSITIVE_ABORT'), 'Missing privacy auto-stop on password/vault');
});

test('validateKinetic: validates valid and invalid kinetic schemas', () => {
  // Valid schemas
  assert.deepEqual(validateKinetic({ type: 'kinetic', text: 'Yapay zeka ile otonom üretim' }), { valid: true });
  assert.deepEqual(validateKinetic({ type: 'kinetic', text: 'Vurgulu metin', highlight: 'Vurgulu', layout: 'top' }), { valid: true });
  assert.deepEqual(validateKinetic({ type: 'kinetic', text: 'Çoklu vurgu', highlight: ['Çoklu', 'vurgu'], layout: 'bottom' }), { valid: true });

  // Invalid schemas
  assert.equal(validateKinetic(null).valid, false);
  assert.equal(validateKinetic({ type: 'other', text: 'Test' }).valid, false);
  assert.equal(validateKinetic({ type: 'kinetic', text: '' }).valid, false);
  assert.equal(validateKinetic({ type: 'kinetic', text: 'a'.repeat(121) }).valid, false);
  assert.equal(validateKinetic({ type: 'kinetic', text: 'Test', highlight: [''] }).valid, false);
  assert.equal(validateKinetic({ type: 'kinetic', text: 'Test', layout: 'invalid' }).valid, false);
});

test('validateChart: validates bar, line, and pie chart schemas', () => {
  // Valid schemas
  assert.deepEqual(validateChart({ type: 'chart', kind: 'bar', series: [10, 20, 30] }), { valid: true });
  assert.deepEqual(validateChart({ type: 'chart', kind: 'line', series: [5, 15], labels: ['A', 'B'], unit: '₺', title: 'Gelir' }), { valid: true });
  assert.deepEqual(validateChart({ type: 'chart', kind: 'pie', series: [{ value: 40, label: 'X' }, { value: 60, label: 'Y' }] }), { valid: true });

  // Invalid schemas
  assert.equal(validateChart({ type: 'chart', kind: 'scatter', series: [1, 2] }).valid, false);
  assert.equal(validateChart({ type: 'chart', kind: 'bar', series: [10] }).valid, false); // < 2
  assert.equal(validateChart({ type: 'chart', kind: 'bar', series: new Array(13).fill(1) }).valid, false); // > 12
  assert.equal(validateChart({ type: 'chart', kind: 'bar', series: [1, 2], labels: ['OnlyOne'] }).valid, false); // mismatch
  assert.equal(validateChart({ type: 'chart', kind: 'bar', series: [1, NaN] }).valid, false);
  assert.equal(validateChart({ type: 'chart', kind: 'bar', series: [1, 2], title: 'a'.repeat(61) }).valid, false);
});

test('validateStat: validates animated counter stat schemas', () => {
  // Valid schemas
  assert.deepEqual(validateStat({ type: 'stat', big: '40%', small: 'otomasyon oranı' }), { valid: true });
  assert.deepEqual(validateStat({ type: 'stat', big: '$1.5M', small: 'yıllık gelir', start: 0, target: 1500000, format: 'currency' }), { valid: true });

  // Invalid schemas
  assert.equal(validateStat({ type: 'stat', big: '', small: 'açıklama' }).valid, false);
  assert.equal(validateStat({ type: 'stat', big: '40%', small: '' }).valid, false);
  assert.equal(validateStat({ type: 'stat', big: '40%', small: 'a'.repeat(81) }).valid, false);
  assert.equal(validateStat({ type: 'stat', big: '40%', small: 'açıklama', format: 'unknown_format' }).valid, false);
  assert.equal(validateStat({ type: 'stat', big: '40%', small: 'açıklama', start: NaN }).valid, false);
});

test('validateDiagram: validates node, edge, and step schemas with 12 nodes limit', () => {
  // Valid schemas
  assert.deepEqual(validateDiagram({ type: 'diagram', nodes: ['A', 'B'] }), { valid: true });
  assert.deepEqual(validateDiagram({
    type: 'diagram',
    heading: 'Akış Şeması',
    nodes: [
      { id: 'start', label: 'Başlangıç' },
      { id: 'process', label: 'İşlem' },
      { id: 'end', label: 'Bitiş' }
    ],
    edges: [['start', 'process', 'adım 1'], ['process', 'end', 'tamam']],
    steps: [['start'], ['start', 'process'], ['start', 'process', 'end']]
  }), { valid: true });

  // Invalid schemas
  assert.equal(validateDiagram({ type: 'diagram', nodes: ['SingleNode'] }).valid, false); // < 2
  assert.equal(validateDiagram({ type: 'diagram', nodes: new Array(13).fill('node') }).valid, false); // > 12 nodes
  assert.equal(validateDiagram({ type: 'diagram', nodes: [{ id: '', label: 'Label' }] }).valid, false);
  assert.equal(validateDiagram({ type: 'diagram', nodes: ['A', 'B'], edges: [['A']] }).valid, false); // invalid edge tuple
  assert.equal(validateDiagram({ type: 'diagram', nodes: ['A', 'B'], heading: 'a'.repeat(61) }).valid, false);
});

test('validateCodeAnim: validates code schemas and strictly rejects security risks & size overruns', () => {
  // Valid clean SVG/CSS animation
  const cleanCode = '<svg viewBox="0 0 1080 1920"><style>@keyframes f{0%{opacity:0}100%{opacity:1}}.c{animation:f 1s infinite}</style><circle class="c" cx="540" cy="960" r="100" fill="#28d9ec"/></svg>';
  assert.deepEqual(validateCodeAnim({ type: 'code_anim', code: cleanCode, duration: 4.5, aspect: '9:16' }), { valid: true });

  // Rejection: Size limit exceeded (> 60 KB)
  const oversizedCode = '<svg>' + '<!-- padding -->'.repeat(4500) + '</svg>';
  assert.ok(Buffer.byteLength(oversizedCode, 'utf8') > 61440, 'Must exceed 60 KB');
  const sizeRes = validateCodeAnim({ type: 'code_anim', code: oversizedCode });
  assert.equal(sizeRes.valid, false);
  assert.match(sizeRes.error, /exceeds 60 KB limit/i);

  // Rejection: External URLs & Protocols
  assert.equal(validateCodeAnim({ type: 'code_anim', code: '<script src="https://evil.com/payload.js"></script>' }).valid, false);
  assert.equal(validateCodeAnim({ type: 'code_anim', code: '<img src="http://evil.com/leak.png" />' }).valid, false);
  assert.equal(validateCodeAnim({ type: 'code_anim', code: '<link rel="stylesheet" href="//cdn.com/style.css" />' }).valid, false);

  // Rejection: Network APIs
  assert.equal(validateCodeAnim({ type: 'code_anim', code: '<script>fetch("data")</script>' }).valid, false);
  assert.equal(validateCodeAnim({ type: 'code_anim', code: '<script>new XMLHttpRequest()</script>' }).valid, false);
  assert.equal(validateCodeAnim({ type: 'code_anim', code: '<script>new WebSocket("ws://localhost")</script>' }).valid, false);
  assert.equal(validateCodeAnim({ type: 'code_anim', code: '<script>new EventSource("/sse")</script>' }).valid, false);
  assert.equal(validateCodeAnim({ type: 'code_anim', code: '<script>navigator.sendBeacon("/log")</script>' }).valid, false);

  // Rejection: Embedding & Imports
  assert.equal(validateCodeAnim({ type: 'code_anim', code: '<iframe src="page.html"></iframe>' }).valid, false);
  assert.equal(validateCodeAnim({ type: 'code_anim', code: '<style>@import url("fonts.css");</style>' }).valid, false);
  assert.equal(validateCodeAnim({ type: 'code_anim', code: '<script>import { a } from "b";</script>' }).valid, false);
  assert.equal(validateCodeAnim({ type: 'code_anim', code: '<script>require("fs")</script>' }).valid, false);
  assert.equal(validateCodeAnim({ type: 'code_anim', code: '<script>import("dynamic")</script>' }).valid, false);

  // Rejection: Dynamic Execution & eval
  assert.equal(validateCodeAnim({ type: 'code_anim', code: '<script>eval("alert(1)")</script>' }).valid, false);
  assert.equal(validateCodeAnim({ type: 'code_anim', code: '<script>new Function("return 1")()</script>' }).valid, false);
});

test('validateAudiogram: validates local audio paths and metadata', () => {
  // Valid schemas
  assert.deepEqual(validateAudiogram({ type: 'audiogram', audio: 'workspace/audio/speech.wav' }), { valid: true });
  assert.deepEqual(validateAudiogram({
    type: 'audiogram',
    audio: 'workspace/audio/speech.mp3',
    speaker: 'Yasin',
    title: 'Bölüm 1',
    cover: 'workspace/images/cover.jpg'
  }), { valid: true });

  // Invalid schemas
  assert.equal(validateAudiogram({ type: 'audiogram', audio: '' }).valid, false);
  assert.equal(validateAudiogram({ type: 'audiogram', audio: '   ' }).valid, false);
  assert.equal(validateAudiogram({ type: 'audiogram', audio: 'valid.wav', speaker: 'a'.repeat(61) }).valid, false);
  assert.equal(validateAudiogram({ type: 'audiogram', audio: 'valid.wav', title: 'a'.repeat(101) }).valid, false);
});

test('validateScreenTutorial: validates web and desktop tutorial modes with privacy/approval prerequisites', () => {
  // Valid web tutorial
  assert.deepEqual(validateScreenTutorial({
    type: 'screen_tutorial',
    mode: 'web',
    url: 'http://localhost:3000/demo',
    steps: [{ action: 'click', selector: '#btn', say: 'Tıklayın' }]
  }), { valid: true });

  // Valid desktop tutorial
  assert.deepEqual(validateScreenTutorial({
    type: 'screen_tutorial',
    mode: 'desktop',
    windowTitle: 'Not Defteri',
    steps: [{ action: 'type', text: 'Mergen OS', say: 'Metni yazın' }]
  }), { valid: true });

  // Invalid schemas
  assert.equal(validateScreenTutorial({ type: 'screen_tutorial', mode: 'web', steps: [{}] }).valid, false); // missing url
  assert.equal(validateScreenTutorial({ type: 'screen_tutorial', mode: 'desktop', steps: [{}] }).valid, false); // missing windowTitle
  assert.equal(validateScreenTutorial({ type: 'screen_tutorial', mode: 'mobile', steps: [{}] }).valid, false); // invalid mode
  assert.equal(validateScreenTutorial({ type: 'screen_tutorial', mode: 'web', url: 'http://localhost', steps: [] }).valid, false); // empty steps
});

test('validateVisualSchema dispatcher: routes correctly and throws on throwOnError', () => {
  // Valid dispatches
  assert.equal(validateVisualSchema({ type: 'kinetic', text: 'Valid kinetic' }).valid, true);
  assert.equal(validateVisualSchema({ type: 'chart', kind: 'bar', series: [10, 20] }).valid, true);
  assert.equal(validateVisualSchema({ type: 'stat', big: '10', small: 'test' }).valid, true);
  assert.equal(validateVisualSchema({ type: 'diagram', nodes: ['A', 'B'] }).valid, true);
  assert.equal(validateVisualSchema({ type: 'code_anim', code: '<svg></svg>' }).valid, true);
  assert.equal(validateVisualSchema({ type: 'audiogram', audio: 'a.wav' }).valid, true);
  assert.equal(validateVisualSchema({ type: 'screen_tutorial', mode: 'web', url: 'http://a', steps: [{}] }).valid, true);

  // Unknown type
  assert.equal(validateVisualSchema({ type: 'unknown_type' }).valid, false);

  // throwOnError option
  assert.throws(() => {
    validateVisualSchema({ type: 'kinetic', text: '' }, { throwOnError: true });
  }, /kinetic\.text/);

  assert.throws(() => {
    validateVisualSchema(null, { throwOnError: true });
  }, TypeError);
});
