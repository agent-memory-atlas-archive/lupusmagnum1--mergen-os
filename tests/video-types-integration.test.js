// Integration Test Suite for Milestone M7: Autonomous Visual Planner, System Registrations, HUD 12-Language i18n, and Documentation
'use strict';
require('./helpers/env');

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const VP = require('../services/video/visual-planner');
const GV = require('../services/video/generated-visuals');
const Capabilities = require('../services/core/capabilities');
const Tools = require('../services/core/tools');
const Crew = require('../services/crew');
const Jobs = require('../services/core/jobs');
const I18n = require('../apps/hud/assets/hud-i18n');

const ROOT = path.resolve(__dirname, '..');
const readFile = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('Autonomous visual selection in visual-planner.js across representative scene prompts', () => {
  // 1. Metric / Numerical / Currency / Percentage data -> 'stat' or 'chart'
  const statScene = { say: 'Company revenue grew by 85% reaching $10M this quarter.' };
  const statInferred = VP.inferVisualType(statScene);
  assert.ok(statInferred, 'stat/chart should be inferred');
  assert.ok(statInferred.type === 'stat' || statInferred.type === 'chart', `expected stat or chart, got ${statInferred.type}`);
  if (statInferred.type === 'stat') {
    assert.ok(statInferred.big, 'stat should have big number');
  }

  const chartScene = { say: 'Here is the comparison chart of user growth across quarters.' };
  const chartInferred = VP.inferVisualType(chartScene);
  assert.equal(chartInferred.type, 'chart');
  assert.ok(Array.isArray(chartInferred.series), 'chart should have series array');

  // 2. Process / Architecture / Workflow / Steps -> 'diagram'
  const diagScene = { say: 'The 3-step pipeline architecture processes incoming data into finished reports.' };
  const diagInferred = VP.inferVisualType(diagScene);
  assert.equal(diagInferred.type, 'diagram');
  assert.ok(Array.isArray(diagInferred.nodes), 'diagram should have nodes');

  // 3. Short punchy slogan / opening / closing key takeaway -> 'kinetic'
  const kineticScene = { say: 'AI changes everything.' };
  const kineticInferred = VP.inferVisualType(kineticScene, { index: 0, total: 3 });
  assert.equal(kineticInferred.type, 'kinetic');
  assert.ok(kineticInferred.text.includes('AI changes everything'));

  const takeawayScene = { say: 'Remember this key takeaway for your daily routine.' };
  const takeawayInferred = VP.inferVisualType(takeawayScene);
  assert.equal(takeawayInferred.type, 'kinetic');

  // 4. Conceptual / Abstract / Algorithm / Code -> 'code_anim'
  const codeScene = { say: 'Inside the algorithm, a binary search function finds the target in logarithmic time.' };
  const codeInferred = VP.inferVisualType(codeScene);
  assert.equal(codeInferred.type, 'code_anim');
  assert.ok(codeInferred.code, 'code_anim should provide code snippet');

  // 5. Audio file provided with speech -> 'audiogram'
  const audioScene = { say: 'Discussion with the guest in today episode.', audio: 'guest_interview.mp3' };
  const audioInferred = VP.inferVisualType(audioScene);
  assert.equal(audioInferred.type, 'audiogram');
  assert.equal(audioInferred.audio, 'guest_interview.mp3');

  // 6. Software / UI tutorial -> 'screen_tutorial'
  const tutorScene = { say: 'Click on the settings button in the navigation bar to open user preferences.' };
  const tutorInferred = VP.inferVisualType(tutorScene);
  assert.equal(tutorInferred.type, 'screen_tutorial');
  assert.ok(Array.isArray(tutorInferred.steps), 'screen_tutorial should have steps array');

  // 7. Test integration directly inside plan(sb) in auto mode
  const sb = {
    title: 'Autonomous Tech Overview',
    channel: 'explains',
    scenes: [
      { say: 'AI will transform modern software engineering.' }, // kinetic slogan
      { say: 'Active users surged by 140% reaching 500k.' }, // stat / chart
      { say: 'The microservices architecture and deployment pipeline flow.' }, // diagram
      { say: 'Visualizing the recursive quicksort algorithm execution in memory.' }, // code_anim
      { say: 'Excerpts from the founder podcast audio session.', audio: 'podcast.mp3' }, // audiogram
      { say: 'How to install and configure dependencies in the terminal interface.' } // screen_tutorial
    ]
  };

  const planned = VP.plan(sb, { stock: true, image: true });
  assert.equal(planned.visuals, 'auto');
  assert.equal(planned.scenes[0].visual.type, 'kinetic');
  assert.ok(planned.scenes[1].visual.type === 'stat' || planned.scenes[1].visual.type === 'chart');
  assert.equal(planned.scenes[2].visual.type, 'diagram');
  assert.equal(planned.scenes[3].visual.type, 'code_anim');
  assert.equal(planned.scenes[4].visual.type, 'audiogram');
  assert.equal(planned.scenes[5].visual.type, 'screen_tutorial');
});

test('Estimated render time computation reflects new visual type weights', () => {
  // Check RENDER_COST_MINUTES constant values
  const W = VP.RENDER_COST_MINUTES;
  assert.equal(W.ai_image, 3.0);
  assert.equal(W.ai_video, 12.0);
  assert.equal(W.code_anim, 0.8);
  assert.equal(W.audiogram, 1.5);
  assert.equal(W.screen_tutorial, 1.5);
  assert.equal(W.kinetic, 0.05);
  assert.equal(W.chart, 0.05);
  assert.equal(W.diagram, 0.05);
  assert.equal(W.card, 0.02);
  assert.equal(W.stock, 0.05);

  // Helper check
  assert.equal(VP.renderCostOf('ai_image'), 3.0);
  assert.equal(VP.renderCostOf('ai_video'), 12.0);
  assert.equal(VP.renderCostOf('code_anim'), 0.8);
  assert.equal(VP.renderCostOf('audiogram'), 1.5);
  assert.equal(VP.renderCostOf('screen_tutorial'), 1.5);
  assert.equal(VP.renderCostOf('kinetic'), 0.05);
  assert.equal(VP.renderCostOf('chart'), 0.05);
  assert.equal(VP.renderCostOf('stat'), 0.05);
  assert.equal(VP.renderCostOf('diagram'), 0.05);
  assert.equal(VP.renderCostOf('card'), 0.02);
  assert.equal(VP.renderCostOf('title'), 0.02);
  assert.equal(VP.renderCostOf('stock'), 0.05);

  // Storyboard with explicit types to verify summation
  const testSb = {
    title: 'Render Cost Benchmark',
    scenes: [
      { say: 'Opening', visual: { type: 'ai_image', prompt: 'test' } },       // 3.0
      { say: 'Anim', visual: { type: 'code_anim', code: '<svg></svg>' } },      // 0.8
      { say: 'Audio', visual: { type: 'audiogram', audio: 'a.mp3' } },          // 1.5
      { say: 'Tutor', visual: { type: 'screen_tutorial', mode: 'web', steps: [{ say: 's' }] } }, // 1.5
      { say: 'Kinetic', visual: { type: 'kinetic', text: 'k' } },               // 0.05
      { say: 'Chart', visual: { type: 'chart', kind: 'bar', series: [1, 2] } }, // 0.05
      { say: 'Diagram', visual: { type: 'diagram', nodes: ['A', 'B'] } },       // 0.05
      { say: 'Card', visual: { type: 'title', text: 't' } },                    // 0.02
      { say: 'Stock', visual: { type: 'stock', query: 'q' } }                   // 0.05
    ]
  };

  const planned = VP.plan(testSb, { stock: true, image: true });
  // Expected = 3.0 + 0.8 + 1.5 + 1.5 + 0.05 + 0.05 + 0.05 + 0.02 + 0.05 = 7.02
  assert.equal(planned.estimated_render_minutes, 7.02);
  assert.equal(planned.visual_plan.estimated_render_minutes, 7.02);

  // PlanLong should also carry estimated_render_minutes
  const longSb = {
    title: 'Longform Render Cost Benchmark',
    chapters: [
      {
        title: 'Ch1',
        scenes: [
          { say: 'Code', visual: { type: 'code_anim', code: '<svg></svg>' } },
          { say: 'Audio', visual: { type: 'audiogram', audio: 'a.mp3' } }
        ]
      }
    ]
  };
  const plannedLong = VP.planLong(longSb, { stock: true, image: true });
  assert.equal(plannedLong.estimated_render_minutes, 2.3); // 0.8 + 1.5 = 2.3
});

test('Capabilities audit returns 0 bad issues and orchestrator tools <= 34', () => {
  const audit = Capabilities.audit({
    tools: Tools.tools,
    specialists: Crew.SPECIALISTS,
    orchestrator: Crew.ORCHESTRATOR_TOOLS,
    heavy: Object.keys(Jobs.HEAVY),
    route: Capabilities.ROUTE
  });

  assert.equal(audit.ok, true, 'capabilities audit must be ok');
  const badProblems = audit.problems.filter(p => p.level === 'bad');
  assert.deepEqual(badProblems, [], 'must have 0 bad audit problems');

  // Verify orchestrator limits
  assert.ok(Crew.ORCHESTRATOR_CORE.length <= 34, `Orchestrator core ${Crew.ORCHESTRATOR_CORE.length} must be <= 34`);
  assert.ok(audit.stats.orchestrator <= 34, `Stats orchestrator ${audit.stats.orchestrator} must be <= 34`);

  // Verify specialist limits
  for (const [role, count] of Object.entries(audit.stats.perSpecialist)) {
    assert.ok(count <= 40, `Specialist ${role} has ${count} tools, must be <= 40`);
  }

  // Verify video-types feature registration
  const videoFeature = Capabilities.FEATURES.find(f => f.id === 'video-types');
  assert.ok(videoFeature, 'video-types feature must be registered in FEATURES');
  assert.deepEqual(videoFeature.needs, ['video_studio_render', 'audiogram_make', 'visual-planner']);
  assert.match(videoFeature.text, /6 yeni video türü/i);
});

test('HUD 12-language i18n coverage in hud-i18n.js for all new video types', () => {
  assert.equal(I18n.LANGS.length, 12, 'must have exactly 12 languages');
  const requiredKeys = [
    'Kinetic Text',
    'Motion Infographic',
    'Diagram',
    'Code Animation',
    'Podcast Audiogram',
    'Screen Tutorial',
    'Infographic',
    'Audiogram',
    'Code Anim',
    'Screen Tutor',
    'Visual type',
    'Auto (Autonomous selection)'
  ];

  for (const key of requiredKeys) {
    const row = I18n.ROWS.find(r => r[0] === key);
    assert.ok(row, `i18n row for "${key}" must exist in ROWS`);
    assert.equal(row.length, 12, `i18n row for "${key}" must have exactly 12 columns`);
    for (let i = 0; i < 12; i++) {
      assert.ok(typeof row[i] === 'string' && row[i].trim().length > 0, `Column ${I18n.LANGS[i]} for "${key}" must be non-empty`);
    }
  }

  // Check specific language lookups
  assert.equal(I18n.t('Kinetic Text', 'tr'), 'Kinetik Yazı');
  assert.equal(I18n.t('Motion Infographic', 'es'), 'Infografía animada');
  assert.equal(I18n.t('Code Animation', 'ja'), 'コードアニメーション');
  assert.equal(I18n.t('Screen Tutorial', 'ko'), '화면 튜토리얼');
  assert.equal(I18n.t('Podcast Audiogram', 'zh-CN'), '播客音频图');
  assert.equal(I18n.t('Diagram', 'de'), 'Diagramm');
});

test('Documentation files reflect video types integration', () => {
  // 1. VIDEO-TYPES.md
  const videoTypesDoc = readFile('docs/VIDEO-TYPES.md');
  assert.match(videoTypesDoc, /## 7\. Faz ve Uygulama Durumu/);
  assert.match(videoTypesDoc, /V1.*Kinetik Yazı/);
  assert.match(videoTypesDoc, /V2.*Hareketli Grafik/);
  assert.match(videoTypesDoc, /V3.*Beyaz Tahta/);
  assert.match(videoTypesDoc, /V4.*Kod Animasyonu/);
  assert.match(videoTypesDoc, /V5.*Podcast Ses Kartı/);
  assert.match(videoTypesDoc, /V6.*Ekran Öğreticisi/);
  assert.match(videoTypesDoc, /V7.*Otonom Entegrasyon/);

  // 2. IMPLEMENTATION-STATUS.md (acik surumde ic belge yoktur)
  if (!fs.existsSync(path.join(ROOT, 'docs/IMPLEMENTATION-STATUS.md'))) return;
  const statusDoc = readFile('docs/IMPLEMENTATION-STATUS.md');
  assert.match(statusDoc, /2026-11-09 — Altı Yeni Video Türü ve Otonom Sistem Entegrasyonu/);
  assert.match(statusDoc, /V1 Kinetik Yazı/);
  assert.match(statusDoc, /V2 Hareketli Bilgi Grafiği/);
  assert.match(statusDoc, /V3 Beyaz Tahta/);
  assert.match(statusDoc, /V4 Kodla Çizilen Animasyon/);
  assert.match(statusDoc, /V5 Podcast Ses Kartı/);
  assert.match(statusDoc, /V6 Ekran Kaydı Öğreticisi/);
  assert.match(statusDoc, /V7 Mergen'e Öğretme ve Sistem Entegrasyonu/);

  // 3. CLAUDE.md §4
  const claudeDoc = readFile('CLAUDE.md');
  assert.match(claudeDoc, /6 video türü: kinetik yazı, hareketli grafik\/istatistik/);
  assert.match(claudeDoc, /docs\/VIDEO-TYPES\.md/);

  // 4. PROMPT_NOTE.auto in generated-visuals.js
  assert.match(GV.PROMPT_NOTE.auto, /Kinetik yazi/i);
  assert.match(GV.PROMPT_NOTE.auto, /Hareketli grafik/i);
  assert.match(GV.PROMPT_NOTE.auto, /Sema anlatimi/i);
  assert.match(GV.PROMPT_NOTE.auto, /Kod animasyonu/i);
  assert.match(GV.PROMPT_NOTE.auto, /Podcast ses karti/i);
  assert.match(GV.PROMPT_NOTE.auto, /Ekran ogreticisi/i);
});
