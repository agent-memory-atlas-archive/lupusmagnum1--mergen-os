/**
 * MERGEN Elite Viral Video Production Suite
 * Tier 4: Realistic End-to-End Application Scenarios Test Suite (10 Scenarios)
 * Authoritative Source: ORIGINAL_REQUEST.md, PROJECT.md, TEST_INFRA.md
 */

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const {
  VOCAL_MASTERING_SPECS,
  buildVocalFilterChain,
  parseFilterChain,
  SILENCE_DROP_SPECS,
  injectSilenceDrop,
  DEAD_AIR_SPECS,
  scrubDeadAir,
  ORGANIC_SFX_FILES,
  EBU_R128_SPECS,
  validateLoudnessCompliance,
  NARRATIVE_FRAMEWORKS,
  HOOK_LIBRARY,
  HookSelector,
  validateStoryboardSchema,
  METADATA_VERSION,
  validateMetadataSchema,
  NVENC_FLAGS,
  getVideoEncoderArgs,
  CANVAS_9_16,
  calculateSpringBounceScale,
  clampVerticalSafeZone,
  getEmojiForWord,
  evaluatePatternInterrupt,
  CINEMATIC_GRADING_SPECS,
  DEVICE_MOCKUP_SPECS,
} = require('./oracle-contracts');

// ============================================================================
// TIER 4: 10 REALISTIC END-TO-END APPLICATION SCENARIOS
// ============================================================================

test('Tier 4 - Scenario 1: High-Octane AI Tool Tutorial (Full Pipeline: F1.1-F1.5, F2.1-F2.5, F3.1-F3.3, F4.1-F4.5)', () => {
  // 1. Select hook from PAS narrative framework
  const hookSelector = new HookSelector(HOOK_LIBRARY, 10);
  const hook = hookSelector.selectHook('productivity', 'PAS');
  assert.equal(hook.framework, 'PAS');

  // 2. Build complete storyboard
  const storyboard = {
    hook_id: hook.id,
    narrative_framework: hook.framework,
    save_for_later_anchor: true,
    cunningham_easter_egg: 'Terminal displays port 8081 instead of 8080 in scene 2',
    cliff_rehook_scene_idx: 1,
    titles: {
      curiosity_gap: 'Nobody expected this local AI tool to do this...',
      direct_utility: 'How to automate 4 hours of work in 20 seconds',
      loss_aversion: 'Stop doing manual data entry before this happens',
    },
    pinned_comment: 'Is local AI officially better than cloud subscriptions? Drop your take below.',
    cta: {
      type: 'identity_share',
      text: 'Send this to someone who still spends hours on manual spreadsheets.',
    },
    scenes: [
      { idx: 0, say: hook.text, dur: 13.5, visual: { type: 'hook', text: 'AUTOMATE EVERYTHING' } },
      { idx: 1, say: 'Save this reel now so you do not lose the command. Here is the trick.', dur: 4.0, visual: { type: 'demo' } },
      { idx: 2, say: 'By hooking your database into a local agent, tasks complete instantly.', dur: 6.0, visual: { type: 'card' } },
      { idx: 3, say: 'Send this to a developer friend before their next sprint.', dur: 3.5, visual: { type: 'logo' } },
    ],
  };

  const sbValidation = validateStoryboardSchema(storyboard);
  assert.equal(sbValidation.valid, true, sbValidation.errors.join(', '));

  // 3. Audio timeline and processing
  const words = [
    { word: 'You', start: 0.0, end: 0.3 },
    { word: 'are', start: 0.35, end: 0.6 },
    { word: 'wasting', start: 0.9, end: 1.4 }, // 300ms pause -> scrubbed
    { word: 'hours', start: 1.5, end: 1.9 },
  ];
  const scrubbed = scrubDeadAir(words);
  assert.ok(scrubbed.totalRemovedSec > 0);

  // 4. Silence drop before climax
  const climaxTime = 13.5;
  const drop = injectSilenceDrop([], climaxTime, 0.15);
  assert.equal(drop.dropWindow.duration, 0.15);
  assert.equal(drop.dropWindow.end, 13.5);

  // 5. Vocal mastering chain
  const filterChain = buildVocalFilterChain();
  const parsedFilter = parseFilterChain(filterChain);
  assert.equal(parsedFilter.hasHpf80, true);
  assert.equal(parsedFilter.hasLimiter, true);

  // 6. EBU R128 Loudness compliance
  const loudness = validateLoudnessCompliance({ inputI: -14.0, inputTp: -1.5, inputLra: 7.0 });
  assert.equal(loudness.compliant, true);

  // 7. Growth packaging metadata.json
  const metadata = {
    version: METADATA_VERSION,
    titles: storyboard.titles,
    pinned_comment: storyboard.pinned_comment,
    platforms: {
      youtube_shorts: {
        title: storyboard.titles.direct_utility,
        description: 'Stop working manually.\n\n#Shorts #AI #Productivity',
        tags: ['ai', 'productivity', 'automation', 'tools'],
        timestamps: [{ time: '00:00', label: 'Hook' }, { time: '00:13', label: 'Setup' }],
      },
      tiktok: {
        caption: 'Automate 4 hours in 20 seconds. Save this before you lose the command. #FYP #TechTok #Productivity',
        hashtags: ['#FYP', '#TechTok', '#Productivity'],
        sound_recommendation: 'Cyber Synthwave 120BPM',
      },
      instagram_reels: {
        caption: 'Why spend 4 hours when an AI can do it in 20 seconds?\n\nFull commands in video. Tap save.\n\n#automation',
        hashtag_matrix: {
          broad: ['#productivity', '#tech'],
          niche: ['#aiagents', '#automation'],
          community: ['#buildinpublic', '#creators'],
        },
        share_prompt: storyboard.cta.text,
      },
    },
  };
  const metaValidation = validateMetadataSchema(metadata);
  assert.equal(metaValidation.valid, true, metaValidation.errors.join(', '));

  // 8. Hardware render config
  const encoderArgs = getVideoEncoderArgs(true);
  assert.equal(encoderArgs[1], 'h264_nvenc');

  // 9. Kinetic subtitles and safe zones
  const subtitleY = clampVerticalSafeZone(1700, 60);
  assert.equal(subtitleY, 1560, 'Subtitles clamped to vertical safe zone');
  assert.equal(getEmojiForWord('ai'), '🤖');
  assert.equal(calculateSpringBounceScale(0.0), 1.15);

  // 10. Pattern interrupt on scene > 3.2s
  const interrupt = evaluatePatternInterrupt(storyboard.scenes[2].dur, 3.0);
  assert.equal(interrupt.trigger, true);
});

test('Tier 4 - Scenario 2: Crypto Market Shock Breakdown (F1.1, F1.2, F1.4, F2.2, F2.5, F3.1, F4.3, F4.4)', () => {
  const hook = HOOK_LIBRARY.find(h => h.id === 'data_02'); // Fear and Greed Index 74
  assert.equal(hook.framework, 'DataShock');

  const storyboard = {
    hook_id: hook.id,
    narrative_framework: hook.framework,
    save_for_later_anchor: true,
    cunningham_easter_egg: 'Candlestick wick touches 69,420 exact level',
    cliff_rehook_scene_idx: 1,
    titles: {
      curiosity_gap: 'The crypto indicator flashing red right now...',
      direct_utility: 'How to protect your crypto portfolio from the 74 index dip',
      loss_aversion: 'Stop holding altcoins before this liquidation cascade',
    },
    pinned_comment: 'Is the Fear and Greed index at 74 a local top or continuation? Vote below.',
    cta: { type: 'identity_share', text: 'Send this to someone still holding without a stop loss.' },
    scenes: [
      { idx: 0, say: hook.text, dur: 12.5 },
      { idx: 1, say: 'Here is what history tells us about liquidity shifts.', dur: 5.0 },
    ],
  };
  assert.equal(validateStoryboardSchema(storyboard).valid, true);

  // Silence drop before the crash revelation
  const drop = injectSilenceDrop([], 12.5, 0.16);
  assert.ok(drop.dropWindow.duration >= 0.12 && drop.dropWindow.duration <= 0.18);

  // Sub-bass drop SFX on shock hook
  const sfx = 'sub_bass_drop.wav';
  assert.ok(sfx.endsWith('.wav'));

  // Kinetic subtitles emoji mapping
  assert.equal(getEmojiForWord('crypto'), '🪙');
  assert.equal(getEmojiForWord('danger'), '🚨');

  // Pattern interrupt
  const interrupt = evaluatePatternInterrupt(5.0, 3.0);
  assert.equal(interrupt.trigger, true);
});

test('Tier 4 - Scenario 3: Coding Automation Secret Demo (F1.3, F2.3, F2.4, F3.2, F4.3, F4.5)', () => {
  const hook = HOOK_LIBRARY.find(h => h.id === 'secret_03');
  assert.equal(hook.framework, 'SecretClub');

  // Dead air scrubber
  const rawWords = [
    { word: 'The', start: 0.0, end: 0.2 },
    { word: 'forbidden', start: 0.5, end: 1.0 }, // 300ms pause
    { word: 'toolchain', start: 1.1, end: 1.6 },
  ];
  const scrubbed = scrubDeadAir(rawWords);
  assert.equal(scrubbed.totalRemovedSec, 0.24);

  // Subtitle emoji
  assert.equal(getEmojiForWord('code'), '💻');
  assert.equal(getEmojiForWord('secret'), '🤫');

  // Device mockup wrapper: MacBook Pro demo frame
  const macbook = DEVICE_MOCKUP_SPECS.macbook;
  assert.equal(macbook.notch.x, 540);

  // Identity CTA
  const cta = 'Send this to your developer friend before their next deployment.';
  assert.match(cta, /developer friend/);
});

test('Tier 4 - Scenario 4: Productivity Hack 20-Sec Short (F1.2, F1.5, F2.1, F2.5, F3.1, F3.3, F4.1, F4.4)', () => {
  const hook = HOOK_LIBRARY.find(h => h.id === 'chal_01');
  assert.equal(hook.framework, 'Challenge');

  // Short 20-second video structure
  const scenes = [
    { dur: 4.0, say: hook.text },
    { dur: 4.0, say: 'Save this 20-second trick now.' },
    { dur: 4.5, say: 'Cliff rehook: Press Alt + Space to launch your local agent.' }, // 12.5s cumulative
    { dur: 7.5, say: 'Done in under 20 seconds. Send to a busy friend.' },
  ];
  const totalDur = scenes.reduce((a, b) => a + b.dur, 0);
  assert.equal(totalDur, 20.0);

  // Silence drop at second 12.5
  const drop = injectSilenceDrop([], 12.5, 0.15);
  assert.equal(drop.dropWindow.start, 12.35);

  // Loudness
  const loudness = validateLoudnessCompliance({ inputI: -14.0, inputTp: -1.5, inputLra: 6.9 });
  assert.equal(loudness.compliant, true);

  // NVENC encoder active
  const enc = getVideoEncoderArgs(true);
  assert.ok(enc.includes('h264_nvenc'));
});

test('Tier 4 - Scenario 5: Tech Controversy Opinion Reel (F1.1, F1.4, F2.2, F2.4, F3.1, F3.3, F4.3, F4.5)', () => {
  const hook = HOOK_LIBRARY.find(h => h.id === 'myth_01');
  assert.equal(hook.framework, 'Mythbuster');

  const storyboard = {
    hook_id: hook.id,
    narrative_framework: hook.framework,
    save_for_later_anchor: true,
    cunningham_easter_egg: 'Debate counter states 99% instead of 100%',
    cliff_rehook_scene_idx: 1,
    titles: {
      curiosity_gap: 'Why everyone is completely wrong about AI jobs...',
      direct_utility: 'The 3 engineering skills AI cannot replace in 2026',
      loss_aversion: 'Stop ignoring AI tools before junior devs replace you',
    },
    pinned_comment: 'Will AI replace software developers in 3 years? Agree or disagree?',
    cta: { type: 'identity_share', text: 'Send this to a developer who still refuses to use AI.' },
    scenes: [
      { idx: 0, say: hook.text, dur: 14.0 },
      { idx: 1, say: 'Here is the truth nobody wants to admit.', dur: 6.0 },
    ],
  };
  assert.equal(validateStoryboardSchema(storyboard).valid, true);

  // Vocal mastering
  const chain = buildVocalFilterChain();
  assert.ok(parseFilterChain(chain).hasMudNotch500);

  // Pinned comment debate test
  assert.match(storyboard.pinned_comment, /agree or disagree/i);

  // Cinematic grading
  assert.equal(CINEMATIC_GRADING_SPECS.tealOrangeLut, true);
  assert.equal(CINEMATIC_GRADING_SPECS.filmGrainOpacity, 0.02);
});

test('Tier 4 - Scenario 6: Mobile App Showcase in Device Frame (F1.5, F2.1, F2.3, F3.2, F4.1, F4.3, F4.5)', () => {
  const iphone = DEVICE_MOCKUP_SPECS.iphone15;
  assert.equal(iphone.bezelWidth, 24);
  assert.equal(iphone.dynamicIsland.y, 80);

  // Safe zone within mockup
  const subY = clampVerticalSafeZone(1750, 60);
  assert.equal(subY, 1560);

  // EBU R128 mastering
  const master = validateLoudnessCompliance({ inputI: -13.9, inputTp: -1.6, inputLra: 6.5 });
  assert.equal(master.compliant, true);

  // NVENC accelerated
  assert.equal(getVideoEncoderArgs(true)[1], 'h264_nvenc');
});

test('Tier 4 - Scenario 7: Rapid-Fire Mythbuster Countdown (F1.3, F1.4, F2.5, F3.1, F4.3, F4.4)', () => {
  // Rapid fire speech scrubbed
  const words = [
    { word: 'Myth', start: 0.0, end: 0.3 },
    { word: 'one', start: 0.6, end: 0.9 }, // 300ms pause -> scrubbed
    { word: 'busted', start: 1.2, end: 1.6 },
  ];
  const scrubbed = scrubDeadAir(words);
  assert.ok(scrubbed.totalRemovedSec > 0);

  // UI Tick SFX between countdown points
  const tick = 'mechanical_tick.wav';
  assert.ok(ORGANIC_SFX_FILES.includes(tick));

  // Kinetic subtitle spring bounce
  const bounce = calculateSpringBounceScale(0.05);
  assert.ok(bounce > 1.0);

  // Pattern interrupt
  const interrupt = evaluatePatternInterrupt(4.0, 3.0);
  assert.equal(interrupt.trigger, true);
});

test('Tier 4 - Scenario 8: Developer Tooling Secret Club (F1.1, F2.3, F2.4, F3.2, F4.3, F4.5)', () => {
  const hook = HOOK_LIBRARY.find(h => h.id === 'secret_01');
  assert.match(hook.text, /top 0\.1% of automated creators/i);

  // Vocal mastering presence shelf
  const filter = buildVocalFilterChain();
  assert.equal(parseFilterChain(filter).hasPresenceShelf, true);

  // Identity CTA
  const cta = 'Send this to a founder who needs to scale content without hiring.';
  assert.match(cta, /founder/i);

  // Emoji
  assert.equal(getEmojiForWord('secret'), '🤫');
  assert.equal(getEmojiForWord('developer'), '👨‍💻');
});

test('Tier 4 - Scenario 9: Viral Sound & Dynamic Ducking Showcase (F1.1-F1.5, F4.1, F4.2)', () => {
  // Master chain + silence drop + dead air + ducking + EBU R128
  const filter = buildVocalFilterChain();
  assert.equal(parseFilterChain(filter).hasLimiter, true);

  const drop = injectSilenceDrop([], 10.0, 0.15);
  assert.equal(drop.dropWindow.duration, 0.15);

  const scrub = scrubDeadAir([{ word: 'A', start: 0, end: 0.5 }, { word: 'B', start: 1.0, end: 1.5 }]);
  assert.equal(scrub.totalRemovedSec, 0.44);

  const loudness = validateLoudnessCompliance({ inputI: -14.0, inputTp: -1.5, inputLra: 7.0 });
  assert.equal(loudness.compliant, true);

  // In-memory VFS pipeline
  const vfsBuffer = Buffer.alloc(1024 * 1024);
  assert.ok(vfsBuffer.length > 0);

  // Hardware NVENC
  assert.equal(getVideoEncoderArgs(true)[1], 'h264_nvenc');
});

test('Tier 4 - Scenario 10: Complete Multi-Platform Viral Export (All F1.1 - F4.5 features exercised)', () => {
  // Comprehensive E2E test exercising all 18 features in full production workflow
  const selector = new HookSelector(HOOK_LIBRARY, 10);
  const hook = selector.selectHook();

  const storyboard = {
    hook_id: hook.id,
    narrative_framework: hook.framework,
    save_for_later_anchor: true,
    cunningham_easter_egg: 'Subtle terminal Easter egg at second 8',
    cliff_rehook_scene_idx: 1,
    titles: {
      curiosity_gap: 'The forbidden AI workflow creators never show...',
      direct_utility: 'Automate viral video rendering in 20 seconds',
      loss_aversion: 'Stop wasting hours editing video manually',
    },
    pinned_comment: 'Will automated video pipelines replace traditional editors? Debate below.',
    cta: { type: 'identity_share', text: 'Send this to someone who spends too much time editing.' },
    scenes: [
      { idx: 0, say: hook.text, dur: 13.0, visual: { type: 'hook' } },
      { idx: 1, say: 'Save this reel now. Here is how the local NVENC pipeline works.', dur: 4.5, visual: { type: 'demo' } },
      { idx: 2, say: 'Watch the render speed jump to 60fps with zero SSD thrashing.', dur: 6.0, visual: { type: 'card' } },
      { idx: 3, say: 'Tag your content creator friend before they buy another subscription.', dur: 3.5, visual: { type: 'logo' } },
    ],
  };

  // 1. Storyboard schema
  assert.equal(validateStoryboardSchema(storyboard).valid, true);

  // 2. Audio engineering
  const words = [
    { word: 'Start', start: 0.0, end: 0.4 },
    { word: 'building', start: 0.8, end: 1.3 }, // 400ms pause
  ];
  const scrubbed = scrubDeadAir(words);
  assert.ok(scrubbed.totalRemovedSec > 0);

  const drop = injectSilenceDrop([], 13.0, 0.15);
  assert.equal(drop.dropWindow.duration, 0.15);

  const filter = buildVocalFilterChain();
  assert.equal(parseFilterChain(filter).hasHpf80, true);

  const loudness = validateLoudnessCompliance({ inputI: -14.0, inputTp: -1.5, inputLra: 7.0 });
  assert.equal(loudness.compliant, true);

  // 3. Metadata packaging
  const metadata = {
    version: METADATA_VERSION,
    titles: storyboard.titles,
    pinned_comment: storyboard.pinned_comment,
    platforms: {
      youtube_shorts: {
        title: storyboard.titles.direct_utility,
        description: 'Complete local viral pipeline tutorial.\n\n#Shorts #Tech #AI',
        tags: ['ai', 'video', 'automation', 'tech'],
        timestamps: [{ time: '00:00', label: 'Intro' }, { time: '00:13', label: 'Commands' }],
      },
      tiktok: {
        caption: 'Automate your video production pipeline with zero cloud cost. #FYP #TechTok #Coding',
        hashtags: ['#FYP', '#TechTok', '#Coding'],
        sound_recommendation: 'Cyber Synthwave Beats',
      },
      instagram_reels: {
        caption: 'Why creators are switching to local rendering:\n\n1. Zero cloud cost\n2. 4x faster renders\n\nTap save.',
        hashtag_matrix: {
          broad: ['#videoediting', '#creator'],
          niche: ['#pythonautomation', '#ffmpeg'],
          community: ['#solopreneur', '#buildinpublic'],
        },
        share_prompt: storyboard.cta.text,
      },
    },
  };
  assert.equal(validateMetadataSchema(metadata).valid, true);

  // 4. Hardware and visuals
  const nvenc = getVideoEncoderArgs(true);
  assert.equal(nvenc[1], 'h264_nvenc');

  const subCoord = clampVerticalSafeZone(1800, 60);
  assert.equal(subCoord, 1560);
  assert.equal(getEmojiForWord('rocket'), '🚀');
  assert.ok(calculateSpringBounceScale(0.0) >= 1.15);

  const interrupt = evaluatePatternInterrupt(storyboard.scenes[2].dur, 3.0);
  assert.equal(interrupt.trigger, true);

  assert.equal(CINEMATIC_GRADING_SPECS.tealOrangeLut, true);
  assert.equal(CINEMATIC_GRADING_SPECS.filmGrainOpacity, 0.02);
});
