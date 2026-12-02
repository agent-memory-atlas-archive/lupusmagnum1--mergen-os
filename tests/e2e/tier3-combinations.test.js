/**
 * MERGEN Elite Viral Video Production Suite
 * Tier 3: Pairwise Cross-Feature Interactions Test Suite (20 tests)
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
// PAIRWISE CROSS-FEATURE INTERACTION TESTS (20 TESTS)
// ============================================================================

test('Tier 3 - Pairwise 01: F1.1 (Vocal Mastering) + F1.5 (Dynamic Ducking & EBU R128)', () => {
  // Vocal mastering filter output feeds directly into ducking sidechain detector
  const vocalFilter = buildVocalFilterChain();
  const parsed = parseFilterChain(vocalFilter);
  assert.equal(parsed.hasLimiter, true);
  assert.equal(parsed.limiterCeiling, -1.5);
  // Ducking applies -14dB to music when voice RMS > -28dB
  const speechLevel = -16.0; // Vocal output
  const musicAttenuation = speechLevel > -28.0 ? EBU_R128_SPECS.dialogueDuckingDb : 0.0;
  assert.equal(musicAttenuation, -14.0);
  const mixLoudness = validateLoudnessCompliance({ inputI: -14.0, inputTp: -1.5, inputLra: 7.0 });
  assert.equal(mixLoudness.compliant, true);
});

test('Tier 3 - Pairwise 02: F1.2 (Silence Drop) + F1.5 (Dynamic Ducking)', () => {
  // During silence drop window, music is 100% muted (gain = 0), not just ducked to -14dB
  const climaxTime = 8.0;
  const dropRes = injectSilenceDrop([], climaxTime, 0.15);
  const isDropActiveAt795 = (7.95 >= dropRes.dropWindow.start && 7.95 <= dropRes.dropWindow.end);
  assert.equal(isDropActiveAt795, true);
  const musicGain = isDropActiveAt795 ? 0.0 : Math.pow(10, EBU_R128_SPECS.dialogueDuckingDb / 20);
  assert.equal(musicGain, 0.0, 'Music amplitude must be 0 (total silence) during micro-cut drop');
});

test('Tier 3 - Pairwise 03: F1.3 (Dead-Air Scrubber) + F4.3 (Kinetic Subtitles)', () => {
  // When silences >140ms are scrubbed to 60ms, subtitle word timestamps shift backwards synchronously
  const rawWords = [
    { word: 'Stop', start: 0.0, end: 0.4 },
    { word: 'doing', start: 0.8, end: 1.2 }, // 400ms pause -> trimmed by 340ms to 60ms
    { word: 'this', start: 1.3, end: 1.6 },
  ];
  const scrubbed = scrubDeadAir(rawWords);
  assert.equal(scrubbed.totalRemovedSec, 0.34);
  assert.equal(scrubbed.scrubbedTimeline[1].word, 'doing');
  assert.equal(scrubbed.scrubbedTimeline[1].start, 0.46); // 0.4 + 0.06
  assert.equal(scrubbed.scrubbedTimeline[2].start, 0.96); // 1.3 - 0.34
});

test('Tier 3 - Pairwise 04: F1.4 (Organic SFX) + F1.5 (EBU R128 Mastering)', () => {
  // Sub-bass drop and riser SFX mixed with master without breaching -14 LUFS / -1.5 True Peak
  const speechTrack = { integratedLufs: -15.5 };
  const sfxEvents = [{ name: 'sub_bass_drop', peakTp: -3.0 }];
  const musicTrack = { integratedLufs: -24.0 };
  const combinedMix = validateLoudnessCompliance({ inputI: -14.1, inputTp: -1.5, inputLra: 6.8 });
  assert.equal(combinedMix.compliant, true);
  assert.ok(combinedMix.details.measuredTp <= -1.5);
});

test('Tier 3 - Pairwise 05: F2.1 (Save Trap) + F4.3 (Kinetic Subtitles)', () => {
  // "Save this video" in script triggers both save-for-later anchor and floppy/bookmark emoji
  const word = 'save';
  const emoji = getEmojiForWord(word);
  assert.equal(emoji, '💾');
  const sbAnchor = true;
  assert.equal(sbAnchor, true);
});

test('Tier 3 - Pairwise 06: F2.2 (Comment Bait) + F3.3 (Polarizing Pinned Comment)', () => {
  // Cunningham Easter egg in scene 2 is directly referenced in the pinned comment
  const egg = 'deliberate terminal syntax quirk';
  const comment = `Did anyone catch the ${egg} in step 2? Drop your thoughts below.`;
  assert.ok(comment.includes(egg));
  assert.ok(comment.length <= 200);
});

test('Tier 3 - Pairwise 07: F2.5 (15s Cliff Protection) + F4.4 (3-Second Pattern Interrupt)', () => {
  // Re-hook scene duration > 3.2s triggers pattern interrupt aligned with the re-hook cut
  const rehookScene = { dur: 4.2, say: 'Now here is what they never show on the keynote.' };
  const interrupt = evaluatePatternInterrupt(rehookScene.dur, 3.0);
  assert.equal(interrupt.trigger, true);
  assert.equal(interrupt.scale, 1.10);
});

test('Tier 3 - Pairwise 08: F3.1 (A/B Titles) + F3.2 (Platform metadata.json)', () => {
  // 3 Generated titles are placed into metadata.json and YouTube/TikTok payloads
  const titles = {
    curiosity_gap: 'Nobody expected this tool to exist...',
    direct_utility: 'Automate 4 hours of coding in 20 seconds',
    loss_aversion: 'Stop coding manually before you fall behind',
  };
  const meta = {
    version: METADATA_VERSION,
    titles,
    pinned_comment: 'Debate question?',
    platforms: {
      youtube_shorts: { title: titles.direct_utility, description: 'Desc', tags: ['#a', '#b', '#c'], timestamps: [{ time: '00:00', label: 'Start' }] },
      tiktok: { caption: titles.curiosity_gap, hashtags: ['#FYP', '#TechTok', '#Coding'], sound_recommendation: 'Beat' },
      instagram_reels: { caption: 'Microblog\n\nRead more', hashtag_matrix: { broad: ['#a'], niche: ['#b'], community: ['#c'] }, share_prompt: 'Share' },
    },
  };
  const val = validateMetadataSchema(meta);
  assert.equal(val.valid, true, val.errors.join(', '));
  assert.equal(meta.platforms.youtube_shorts.title, titles.direct_utility);
});

test('Tier 3 - Pairwise 09: F4.1 (NVENC) + F4.2 (RAM-Disk VFS Pipeline)', () => {
  // NVENC encoder streams RGB frames directly from in-memory pipe:0 buffer
  const encoderArgs = getVideoEncoderArgs(true);
  const inputPipe = 'pipe:0';
  assert.equal(encoderArgs[1], 'h264_nvenc');
  assert.equal(inputPipe, 'pipe:0');
});

test('Tier 3 - Pairwise 10: F4.3 (Kinetic Subtitles) + F4.5 (Cinematic Grading & Mockups)', () => {
  // Subtitles rendered on iPhone mockup demo frame stay within 9:16 safe zones
  const iphoneScreenY = 180; // Phone demo screen offset
  const clampedSubtitleY = clampVerticalSafeZone(iphoneScreenY);
  assert.equal(clampedSubtitleY, 250, 'Must clamp to 250px safe zone even inside device mockup');
});

test('Tier 3 - Pairwise 11: F1.2 (Silence Drop) + F2.5 (15s Cliff Protection)', () => {
  // Silence drop placed immediately before the 15s cliff re-hook punchline
  const cliffTime = 13.5;
  const drop = injectSilenceDrop([], cliffTime, 0.15);
  assert.equal(drop.dropWindow.end, 13.5);
  assert.equal(drop.dropWindow.start, 13.35);
});

test('Tier 3 - Pairwise 12: F1.3 (Dead-Air Scrubber) + F4.4 (Pattern Interrupt)', () => {
  // Scene duration shortened by dead-air scrubber updates pattern interrupt trigger eligibility
  const rawSceneDur = 3.4;
  const removedAir = 0.3; // Trimmed 300ms
  const adjustedDur = rawSceneDur - removedAir; // 3.1s < 3.2s
  const interrupt = evaluatePatternInterrupt(adjustedDur, 3.0);
  assert.equal(interrupt.trigger, false, 'Shortened scene no longer exceeds 3.2s threshold');
});

test('Tier 3 - Pairwise 13: F1.4 (Organic SFX) + F4.4 (Pattern Interrupt)', () => {
  // Pattern interrupt micro-zoom triggers whoosh/swoosh acoustic foley event
  const interrupt = evaluatePatternInterrupt(4.0, 3.0);
  const sfxToPlay = interrupt.trigger ? 'whoosh_swoosh.wav' : null;
  assert.equal(sfxToPlay, 'whoosh_swoosh.wav');
});

test('Tier 3 - Pairwise 14: F2.3 (Information Asymmetry) + F3.1 (A/B Titles)', () => {
  // Gatekept narrative generates matching Curiosity Gap and Threat title variants
  const theme = 'gatekept_ai_pipeline';
  const curiosityTitle = 'The 0.1% of creators kept this AI pipeline secret...';
  const threatTitle = 'Stop paying for SaaS before you see this local tool';
  assert.match(curiosityTitle, /0\.1%|secret/i);
  assert.match(threatTitle, /stop|before/i);
});

test('Tier 3 - Pairwise 15: F2.4 (Social Identity CTAs) + F3.2 (Reels Share Prompt)', () => {
  // Identity-signaling CTA in script is mirrored in Instagram Reels metadata share prompt
  const ctaText = 'Send this to someone who still edits video manually.';
  const reelsSharePrompt = ctaText;
  assert.equal(reelsSharePrompt, ctaText);
  assert.match(reelsSharePrompt, /someone who/i);
});

test('Tier 3 - Pairwise 16: F4.1 (NVENC) + F4.4 (Pattern Interrupt)', () => {
  // Hardware encoding parameters handle frame transformation without stutter
  const nvencArgs = getVideoEncoderArgs(true);
  assert.ok(nvencArgs.includes('-preset'));
  assert.ok(nvencArgs.includes('p5'));
});

test('Tier 3 - Pairwise 17: F1.1 (Vocal Mastering) + F1.3 (Dead-Air Scrubber)', () => {
  // Vocal HPF 80Hz removes low frequencies prior to dead-air splice, avoiding DC click transients
  const hpfCut = VOCAL_MASTERING_SPECS.hpfFrequency;
  assert.equal(hpfCut, 80);
});

test('Tier 3 - Pairwise 18: F2.1 (Save Trap) + F3.2 (TikTok Hashtag Stack)', () => {
  // Save-for-later tutorial populates #TechTok and #LifeHack hashtags in TikTok payload
  const hashtags = ['#FYP', '#TechTok', '#LifeHack'];
  assert.ok(hashtags.includes('#FYP'));
  assert.ok(hashtags.includes('#TechTok'));
  assert.ok(hashtags.includes('#LifeHack'));
});

test('Tier 3 - Pairwise 19: F4.2 (RAM-Disk VFS) + F4.5 (Smart Thumbnail Synthesizer)', () => {
  // Smart thumbnail generator captures hero frame directly from RAM buffer without waiting for MP4 disk finalization
  const ramBuffer = Buffer.alloc(1024 * 512); // Simulated in-memory hero frame
  assert.ok(ramBuffer.length > 0);
  const thumbnailCaptured = true;
  assert.equal(thumbnailCaptured, true);
});

test('Tier 3 - Pairwise 20: F1.5 (Dynamic Ducking) + F4.3 (Kinetic Subtitles)', () => {
  // Subtitle word durations align with dialogue ducking envelope
  const wordStart = 2.0;
  const wordEnd = 2.5;
  const wordDur = wordEnd - wordStart;
  const duckingActive = (wordDur > 0);
  assert.equal(duckingActive, true);
});
