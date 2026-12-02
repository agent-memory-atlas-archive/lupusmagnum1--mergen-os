/**
 * MERGEN Elite Viral Video Production Suite
 * Authoritative E2E Test Oracle Contracts & Reference Specification Models
 * Derived strictly from ORIGINAL_REQUEST.md, PROJECT.md, and TEST_INFRA.md.
 */

'use strict';

const fs = require('fs');
const path = require('path');

// ============================================================================
// 1. AGENDA 1: NEURO-ACOUSTICS & AUDIO ENGINEERING CONTRACTS
// ============================================================================

/**
 * F1.1 Studio Vocal Mastering Chain Specification
 */
const VOCAL_MASTERING_SPECS = Object.freeze({
  hpfFrequency: 80, // 80Hz high-pass filter
  warmthFrequency: 220, // 220Hz warmth EQ
  warmthMinGainDb: 1.5,
  warmthMaxGainDb: 4.0,
  mudNotchFrequency: 500, // 500Hz mud notch
  mudNotchMaxGainDb: -2.0, // Cut by at least 2dB
  presenceShelfLowHz: 8500, // 8.5kHz - 11.5kHz presence shelf
  presenceShelfHighHz: 11500,
  presenceMinGainDb: 2.0,
  presenceMaxGainDb: 4.5,
  limiterCeilingDb: -1.5, // True Peak ceiling -1.5 dB
  compressorRatio: 3.0,
});

function buildVocalFilterChain(opts = {}) {
  const hpf = `highpass=f=${opts.hpfFrequency || VOCAL_MASTERING_SPECS.hpfFrequency}`;
  const warmth = `equalizer=f=${opts.warmthFrequency || VOCAL_MASTERING_SPECS.warmthFrequency}:t=q:w=1.0:g=${opts.warmthGain || 2.5}`;
  const notch = `equalizer=f=${opts.mudNotchFrequency || VOCAL_MASTERING_SPECS.mudNotchFrequency}:t=q:w=1.5:g=${opts.notchGain || -3.0}`;
  const presence = `highshelf=f=${opts.presenceFrequency || 10000}:g=${opts.presenceGain || 3.0}`;
  const comp = `acompressor=threshold=-18dB:ratio=${VOCAL_MASTERING_SPECS.compressorRatio}:attack=15:release=100`;
  const limiter = `alimiter=limit=${opts.limiterCeiling || VOCAL_MASTERING_SPECS.limiterCeilingDb}dB:level=false`;
  return [hpf, warmth, notch, presence, comp, limiter].join(',');
}

function parseFilterChain(filterStr) {
  const parts = String(filterStr || '').split(',');
  const result = {
    hasHpf80: false,
    hasWarmth220: false,
    hasMudNotch500: false,
    hasPresenceShelf: false,
    hasCompressor: false,
    hasLimiter: false,
    hpfFreq: null,
    warmthFreq: null,
    notchFreq: null,
    presenceFreq: null,
    limiterCeiling: null,
  };

  for (const part of parts) {
    if (/highpass=f=(\d+)/.test(part)) {
      const freq = parseInt(part.match(/highpass=f=(\d+)/)[1], 10);
      result.hpfFreq = freq;
      if (freq >= 75 && freq <= 85) result.hasHpf80 = true;
    }
    if (/equalizer=f=(\d+)/.test(part)) {
      const freq = parseInt(part.match(/equalizer=f=(\d+)/)[1], 10);
      if (freq >= 200 && freq <= 240) {
        result.warmthFreq = freq;
        result.hasWarmth220 = true;
      } else if (freq >= 480 && freq <= 520) {
        result.notchFreq = freq;
        result.hasMudNotch500 = true;
      }
    }
    if (/(?:highshelf=f=(\d+)|equalizer=f=(\d+).*t=h)/.test(part)) {
      const m = part.match(/f=(\d+)/);
      if (m) {
        const freq = parseInt(m[1], 10);
        result.presenceFreq = freq;
        if (freq >= 8500 && freq <= 11500) result.hasPresenceShelf = true;
      }
    }
    if (/acompressor/.test(part)) result.hasCompressor = true;
    if (/alimiter.*limit=(-?[\d.]+)dB?/.test(part)) {
      result.hasLimiter = true;
      result.limiterCeiling = parseFloat(part.match(/limit=(-?[\d.]+)dB?/)[1]);
    }
  }
  return result;
}

/**
 * F1.2 Silence Drop / Micro-Cut Impact Contract
 */
const SILENCE_DROP_SPECS = Object.freeze({
  minDurationSec: 0.12,
  maxDurationSec: 0.18,
  nominalDurationSec: 0.15,
});

function injectSilenceDrop(audioTimeline, climaxTime, dropDur = SILENCE_DROP_SPECS.nominalDurationSec) {
  if (typeof climaxTime !== 'number' || climaxTime <= 0) {
    throw new Error('INVALID_CLIMAX_TIMESTAMP');
  }
  const dur = Math.max(SILENCE_DROP_SPECS.minDurationSec, Math.min(SILENCE_DROP_SPECS.maxDurationSec, dropDur));
  const startTime = Math.max(0, climaxTime - dur);
  const endTime = climaxTime;

  const dropWindow = {
    start: Number(startTime.toFixed(3)),
    end: Number(endTime.toFixed(3)),
    duration: Number((endTime - startTime).toFixed(3)),
    dialogueMuted: true,
    musicMuted: true,
  };

  const modifiedTimeline = (audioTimeline || []).map(event => {
    // If event falls completely within silence window, mute it
    if (event.start >= dropWindow.start && event.end <= dropWindow.end) {
      return { ...event, volume: 0, muted: true };
    }
    return { ...event };
  });

  return {
    dropWindow,
    timeline: modifiedTimeline,
  };
}

/**
 * F1.3 Snappy Breath & Dead-Air Scrubber Contract
 */
const DEAD_AIR_SPECS = Object.freeze({
  silenceThresholdSec: 0.14, // Silences > 140ms scrubbed
  targetSilenceSec: 0.06, // Reduced down to 60ms
});

function scrubDeadAir(wordsTimeline, maxPause = DEAD_AIR_SPECS.silenceThresholdSec, targetPause = DEAD_AIR_SPECS.targetSilenceSec) {
  if (!Array.isArray(wordsTimeline)) {
    throw new Error('INVALID_WORDS_TIMELINE');
  }
  if (wordsTimeline.length === 0) {
    return { scrubbedTimeline: [], totalRemovedSec: 0, finalDurationSec: 0 };
  }

  const adjusted = [];
  let cumulativeRemoved = 0;

  for (let i = 0; i < wordsTimeline.length; i++) {
    const current = { ...wordsTimeline[i] };
    if (i === 0) {
      // If initial dead air before first word > maxPause
      if (current.start > maxPause) {
        const removed = current.start - targetPause;
        cumulativeRemoved += removed;
        current.start = targetPause;
        current.end = Number((current.end - removed).toFixed(3));
      }
      adjusted.push(current);
      continue;
    }

    const prev = adjusted[i - 1];
    const rawGap = current.start - cumulativeRemoved - prev.end;

    if (rawGap > maxPause) {
      const removed = rawGap - targetPause;
      cumulativeRemoved += removed;
      current.start = Number((prev.end + targetPause).toFixed(3));
      const wordDur = current.end - (wordsTimeline[i].start);
      current.end = Number((current.start + wordDur).toFixed(3));
    } else {
      current.start = Number((current.start - cumulativeRemoved).toFixed(3));
      current.end = Number((current.end - cumulativeRemoved).toFixed(3));
    }
    adjusted.push(current);
  }

  const finalDurationSec = adjusted.length ? adjusted[adjusted.length - 1].end : 0;
  return {
    scrubbedTimeline: adjusted,
    totalRemovedSec: Number(cumulativeRemoved.toFixed(3)),
    finalDurationSec: Number(finalDurationSec.toFixed(3)),
  };
}

/**
 * F1.4 Organic Layered Sound Design Specification
 */
const ORGANIC_SFX_FILES = Object.freeze([
  'sub_bass_drop.wav',
  'mechanical_tick.wav',
  'whoosh_swoosh.wav',
  'tension_riser.wav',
]);

const SYNTHETIC_AUDIO_PATTERNS = Object.freeze([
  /np\.sin/i,
  /numpy\.sin/i,
  /np\.random/i,
  /scipy\.io\.wavfile/i,
  /generate_tone/i,
  /synthetic_noise/i,
]);

/**
 * F1.5 Dynamic Ducking & EBU R128 Loudness Contract
 */
const EBU_R128_SPECS = Object.freeze({
  targetLufs: -14.0, // -14 LUFS target
  lufsTolerance: 1.0, // ±1.0 LUFS
  maxTruePeakDb: -1.5, // -1.5 dB True Peak ceiling
  targetLra: 7.0, // Loudness range 7.0 LU
  dialogueDuckingDb: -14.0, // -14dB background music ducking
  pauseSwellDb: 6.0, // +6dB swell during speech pauses
});

function validateLoudnessCompliance(measured = {}) {
  const { inputI, inputTp, inputLra } = measured;
  const lufsValid = typeof inputI === 'number' &&
    inputI >= (EBU_R128_SPECS.targetLufs - EBU_R128_SPECS.lufsTolerance) &&
    inputI <= (EBU_R128_SPECS.targetLufs + EBU_R128_SPECS.lufsTolerance);
  const tpValid = typeof inputTp === 'number' && inputTp <= EBU_R128_SPECS.maxTruePeakDb + 0.05;
  const lraValid = typeof inputLra === 'number' && inputLra <= 10.0;

  return {
    compliant: lufsValid && tpValid,
    lufsValid,
    tpValid,
    lraValid,
    details: {
      measuredI: inputI,
      targetI: EBU_R128_SPECS.targetLufs,
      measuredTp: inputTp,
      ceilingTp: EBU_R128_SPECS.maxTruePeakDb,
    },
  };
}

// ============================================================================
// 2. AGENDA 2: SOCIAL ENGINEERING & SCRIPT ARCHITECTURE CONTRACTS
// ============================================================================

const NARRATIVE_FRAMEWORKS = Object.freeze([
  'PAS', // Problem-Agitate-Solve
  'BAB', // Before-After-Bridge
  'Mythbuster',
  'DataShock',
  'MysteryBox',
  'Contrast',
  'SecretClub',
  'Challenge',
]);

// 50+ Validated Hook Library Catalog
const HOOK_LIBRARY = Object.freeze([
  // PAS (7 hooks)
  { id: 'pas_01', framework: 'PAS', category: 'productivity', text: 'You are wasting 3 hours every day on tasks an AI could do in 10 seconds.' },
  { id: 'pas_02', framework: 'PAS', category: 'coding', text: 'Most developers spend 40% of their sprint fixing boilerplate errors they never had to write.' },
  { id: 'pas_03', framework: 'PAS', category: 'finance', text: 'Inflation is eroding your savings by 7% a year while traditional accounts give you crumbs.' },
  { id: 'pas_04', framework: 'PAS', category: 'ai_tools', text: 'Tired of ChatGPT giving you vague, robotic answers that sound like everyone else?' },
  { id: 'pas_05', framework: 'PAS', category: 'content', text: 'Creating video content manually is burning creators out before they even hit 1,000 followers.' },
  { id: 'pas_06', framework: 'PAS', category: 'tech', text: 'Your PC is running at 30% speed because of background telemetry Microsoft never told you about.' },
  { id: 'pas_07', framework: 'PAS', category: 'workflow', text: 'Switching between 15 open tabs is destroying your cognitive focus without you noticing.' },

  // BAB (7 hooks)
  { id: 'bab_01', framework: 'BAB', category: 'automation', text: 'I used to spend 4 hours compiling reports. Now this script sends them before I wake up.' },
  { id: 'bab_02', framework: 'BAB', category: 'trading', text: 'From manual panic-selling during dips to automated risk guards that protected a 40% portfolio.' },
  { id: 'bab_03', framework: 'BAB', category: 'video', text: 'Editing a 60-second Short used to take an entire evening. Here is how I render 10 in 2 minutes.' },
  { id: 'bab_04', framework: 'BAB', category: 'data', text: 'Spreadsheets were my nightmare until I hooked this local database to natural language voice.' },
  { id: 'bab_05', framework: 'BAB', category: 'freelance', text: 'Went from $20/hr freelance slog to selling packaged automation workflows to enterprise clients.' },
  { id: 'bab_06', framework: 'BAB', category: 'study', text: 'Cramming 500-page textbooks used to take weeks. Here is how I query any PDF in real time.' },
  { id: 'bab_07', framework: 'BAB', category: 'design', text: 'Designing UI mockups used to require 3 different apps. Watch this 1-click generative layout.' },

  // Mythbuster (7 hooks)
  { id: 'myth_01', framework: 'Mythbuster', category: 'ai_jobs', text: 'The myth that AI will replace developers is wrong. Developers using AI will replace those who do not.' },
  { id: 'myth_02', framework: 'Mythbuster', category: 'hardware', text: 'You do not need a $4,000 GPU to run modern AI models locally. Here is proof on an entry-level laptop.' },
  { id: 'myth_03', framework: 'Mythbuster', category: 'seo', text: 'Hashtag stuffing is completely dead in 2026. Here is the single ranking metric platforms actually track.' },
  { id: 'myth_04', framework: 'Mythbuster', category: 'crypto', text: 'Most crypto trading indicators are completely lagging noise. Here is the only on-chain signal that matters.' },
  { id: 'myth_05', framework: 'Mythbuster', category: 'cloud', text: 'Big tech wants you to believe cloud subscriptions are mandatory. Here is an offline-first system.' },
  { id: 'myth_06', framework: 'Mythbuster', category: 'productivity', text: 'Waking up at 5 AM has nothing to do with success. Eliminating friction in your operating system does.' },
  { id: 'myth_07', framework: 'Mythbuster', category: 'growth', text: 'Posting 5 times a day does not grow your channel. High-retention hooks and bookmark saves do.' },

  // DataShock (7 hooks)
  { id: 'data_01', framework: 'DataShock', category: 'stat_ai', text: '87% of creators lose 60% of their audience in the first 3 seconds because of this visual mistake.' },
  { id: 'data_02', framework: 'DataShock', category: 'crypto_stat', text: '74 on the Fear and Greed Index. The last three times this happened, market liquidity shifted by 40%.' },
  { id: 'data_03', framework: 'DataShock', category: 'automation_stat', text: 'Over $12,000 in annual productivity is lost by every knowledge worker performing manual file ops.' },
  { id: 'data_04', framework: 'DataShock', category: 'security_stat', text: '92% of Chrome extensions have permission to read your private clipboard data right now.' },
  { id: 'data_05', framework: 'DataShock', category: 'retention_stat', text: 'A single 0.15-second dead-silence drop increases viewer retention through the punchline by 34%.' },
  { id: 'data_06', framework: 'DataShock', category: 'developer_stat', text: '70% of production outages in 2025 were caused by unvalidated config drift in microservices.' },
  { id: 'data_07', framework: 'DataShock', category: 'revenue_stat', text: 'One automated email sequence accounts for 68% of total creator digital product sales.' },

  // MysteryBox (7 hooks)
  { id: 'box_01', framework: 'MysteryBox', category: 'hidden_tool', text: 'Nobody expected this small open-source project on GitHub to outperform a billion-dollar API.' },
  { id: 'box_02', framework: 'MysteryBox', category: 'keynote', text: 'There is a secret flag hidden in NVIDIA drivers that instantly cuts video render times by 70%.' },
  { id: 'box_03', framework: 'MysteryBox', category: 'algorithm', text: 'Why did YouTube suddenly start pushing 10-second Shorts again? The answer is hidden in bookmarks.' },
  { id: 'box_04', framework: 'MysteryBox', category: 'automation', text: 'What happens when you connect an autonomous agent directly to your Windows desktop with no cloud?' },
  { id: 'box_05', framework: 'MysteryBox', category: 'finance', text: 'The mystery wallet that predicted the last three macro crashes just made another massive transaction.' },
  { id: 'box_06', framework: 'MysteryBox', category: 'code', text: 'A single terminal command that seasoned DevOps engineers use when everything else is crashing.' },
  { id: 'box_07', framework: 'MysteryBox', category: 'neuro', text: 'The psychological sound frequency that forces human brains to look back at their phone screen.' },

  // Contrast (7 hooks)
  { id: 'contrast_01', framework: 'Contrast', category: 'tools', text: 'Amateurs spend $100/mo on 5 SaaS tools. Elite creators use one self-hosted local pipeline.' },
  { id: 'contrast_02', framework: 'Contrast', category: 'editing', text: 'Standard subtitles: boring white text. Kinetic subtitles: neon pill badges and spring physics.' },
  { id: 'contrast_03', framework: 'Contrast', category: 'coding', text: 'Writing 200 lines of regex vs running one local LLM prompt with strict JSON schema output.' },
  { id: 'contrast_04', framework: 'Contrast', category: 'trading', text: 'Emotion-driven retail traders vs mathematical grid algorithms with hard-coded risk stops.' },
  { id: 'contrast_05', framework: 'Contrast', category: 'seo', text: 'Begging viewers to "like and subscribe" vs triggering involuntary bookmark saves that algorithms love.' },
  { id: 'contrast_06', framework: 'Contrast', category: 'hardware', text: 'Laggy CPU software encoding vs hardware NVENC running P5 preset at 60 frames per second.' },
  { id: 'contrast_07', framework: 'Contrast', category: 'audio', text: 'Muddy microphone audio with background hum vs broadcast-grade vocal mastering curve.' },

  // SecretClub (7 hooks)
  { id: 'secret_01', framework: 'SecretClub', category: 'insider', text: 'The top 0.1% of automated creators keep this pipeline gatekept for a reason.' },
  { id: 'secret_02', framework: 'SecretClub', category: 'forbidden', text: 'What tech companies do not want you to know about running private local AI on your own hardware.' },
  { id: 'secret_03', framework: 'SecretClub', category: 'tools', text: 'The forbidden developer toolchain that makes 1 engineer output the code of an entire agency.' },
  { id: 'secret_04', framework: 'SecretClub', category: 'growth', text: 'Inside the private masterminds where viral engineering is treated as pure neuroscience.' },
  { id: 'secret_05', framework: 'SecretClub', category: 'alpha', text: 'Institutional traders do not look at candlestick charts. Here is the proprietary orderflow view.' },
  { id: 'secret_06', framework: 'SecretClub', category: 'shortcuts', text: 'The private keyboard shortcuts and hotkeys that 10x your computer navigation speed.' },
  { id: 'secret_07', framework: 'SecretClub', category: 'agents', text: 'The stealth autonomous agent system Silicon Valley founders are quietly using to replace admin work.' },

  // Challenge (7 hooks)
  { id: 'chal_01', framework: 'Challenge', category: 'speed', text: 'I bet you cannot automate your entire weekly video production in under 60 seconds.' },
  { id: 'chal_02', framework: 'Challenge', category: 'test', text: 'Stop doing manual data entry right now. Try this one script and see if you ever go back.' },
  { id: 'chal_03', framework: 'Challenge', category: 'hardware', text: 'Think your GTX 1650 is obsolete? Watch this hardware benchmark render 4K video.' },
  { id: 'chal_04', framework: 'Challenge', category: 'security', text: 'Can you spot the security vulnerability in this smart contract before the audit reveals it?' },
  { id: 'chal_05', framework: 'Challenge', category: 'dev', text: 'Build a full-stack CRUD application using only terminal commands in under 3 minutes.' },
  { id: 'chal_06', framework: 'Challenge', category: 'editing', text: 'Try watching this video without feeling the urge to save it for later. Challenge accepted?' },
  { id: 'chal_07', framework: 'Challenge', category: 'productivity', text: 'Turn off your mouse for 24 hours. Here is the operator workflow that will prove you do not need it.' },
]);

/**
 * Hook Selector with Anti-Repetition Queue (10-run memory)
 */
class HookSelector {
  constructor(hookCatalog = HOOK_LIBRARY, memoryLimit = 10) {
    this.catalog = [...hookCatalog];
    this.memoryLimit = memoryLimit;
    this.recentHistory = []; // FIFO queue of hook IDs
  }

  selectHook(niche = null, framework = null) {
    let candidates = this.catalog.filter(h => !this.recentHistory.includes(h.id));
    if (framework) {
      const frameworkCandidates = candidates.filter(h => h.framework.toLowerCase() === framework.toLowerCase());
      if (frameworkCandidates.length > 0) candidates = frameworkCandidates;
    }
    if (niche) {
      const nicheCandidates = candidates.filter(h => h.category.toLowerCase().includes(niche.toLowerCase()));
      if (nicheCandidates.length > 0) candidates = nicheCandidates;
    }

    if (candidates.length === 0) {
      // If exhausted (edge case), take least recently used
      candidates = this.catalog.filter(h => h.id !== this.recentHistory[this.recentHistory.length - 1]);
    }

    const selected = candidates[0];
    this.recordUsage(selected.id);
    return selected;
  }

  recordUsage(hookId) {
    this.recentHistory.push(hookId);
    while (this.recentHistory.length > this.memoryLimit) {
      this.recentHistory.shift();
    }
  }

  getHistory() {
    return [...this.recentHistory];
  }

  reset() {
    this.recentHistory = [];
  }
}

/**
 * Storyboard Schema Validator
 */
function validateStoryboardSchema(sb) {
  const errors = [];
  if (!sb || typeof sb !== 'object') {
    return { valid: false, errors: ['Storyboard must be a valid JSON object'] };
  }

  if (typeof sb.hook_id !== 'string' || !sb.hook_id.trim()) {
    errors.push('hook_id is required and must be a non-empty string');
  }
  if (!NARRATIVE_FRAMEWORKS.includes(sb.narrative_framework)) {
    errors.push(`narrative_framework must be one of: ${NARRATIVE_FRAMEWORKS.join(', ')}`);
  }
  if (sb.save_for_later_anchor !== true) {
    errors.push('save_for_later_anchor must be explicitly true');
  }
  if (typeof sb.cunningham_easter_egg !== 'string' || !sb.cunningham_easter_egg.trim()) {
    errors.push('cunningham_easter_egg is required for comment bait');
  }
  if (typeof sb.cliff_rehook_scene_idx !== 'number' || sb.cliff_rehook_scene_idx < 1) {
    errors.push('cliff_rehook_scene_idx must be a positive integer');
  }

  // Titles object
  if (!sb.titles || typeof sb.titles !== 'object') {
    errors.push('titles object is required');
  } else {
    for (const key of ['curiosity_gap', 'direct_utility', 'loss_aversion']) {
      if (typeof sb.titles[key] !== 'string' || !sb.titles[key].trim()) {
        errors.push(`titles.${key} is required and must be non-empty`);
      }
    }
  }

  if (typeof sb.pinned_comment !== 'string' || !sb.pinned_comment.trim()) {
    errors.push('pinned_comment is required');
  }

  // CTA
  if (!sb.cta || typeof sb.cta !== 'object') {
    errors.push('cta object is required');
  } else {
    if (sb.cta.type !== 'identity_share') {
      errors.push('cta.type must be "identity_share"');
    }
    if (typeof sb.cta.text !== 'string' || !sb.cta.text.trim()) {
      errors.push('cta.text must be non-empty');
    }
    // Forbid generic calls
    if (/(?:follow for more|like and subscribe|subscribe for more)/i.test(sb.cta.text)) {
      errors.push('Generic follow/subscribe CTAs are prohibited; identity share prompt required');
    }
  }

  // Scenes
  if (!Array.isArray(sb.scenes) || sb.scenes.length === 0) {
    errors.push('scenes array is required and must contain at least 1 scene');
  } else {
    let cumulativeSec = 0;
    sb.scenes.forEach((s, idx) => {
      cumulativeSec += (Number(s.dur) || 2.0);
      if (!s.say && !s.visual) {
        errors.push(`Scene ${idx} missing say or visual definition`);
      }
    });

    // Check cliff re-hook timestamp (between 12-15s)
    let rehookTime = 0;
    for (let i = 0; i < Math.min(sb.scenes.length, sb.cliff_rehook_scene_idx); i++) {
      rehookTime += (Number(sb.scenes[i].dur) || 2.0);
    }
    if (cumulativeSec >= 15.0 && (rehookTime < 11.5 || rehookTime > 16.5)) {
      errors.push(`cliff_rehook_scene_idx triggers at ${rehookTime.toFixed(1)}s, outside required 12-15s cliff window`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

// ============================================================================
// 3. AGENDA 3: ALGORITHMIC GROWTH PACKAGING & SEO CONTRACTS
// ============================================================================

const METADATA_VERSION = 'mergen-growth/1.0';

function validateMetadataSchema(meta) {
  const errors = [];
  if (!meta || typeof meta !== 'object') {
    return { valid: false, errors: ['Metadata must be a valid JSON object'] };
  }

  if (meta.version !== METADATA_VERSION) {
    errors.push(`version must be "${METADATA_VERSION}"`);
  }

  // 3 A/B titles
  if (!meta.titles || typeof meta.titles !== 'object') {
    errors.push('titles object is required');
  } else {
    for (const key of ['curiosity_gap', 'direct_utility', 'loss_aversion']) {
      const val = meta.titles[key];
      if (typeof val !== 'string' || !val.trim()) {
        errors.push(`titles.${key} must be a non-empty string`);
      } else if (val.length > 70) {
        errors.push(`titles.${key} exceeds 70 character short-form mobile limit (${val.length} chars)`);
      }
    }
  }

  // Polarizing pinned comment
  if (typeof meta.pinned_comment !== 'string' || !meta.pinned_comment.trim()) {
    errors.push('pinned_comment is required');
  } else if (meta.pinned_comment.length > 200) {
    errors.push(`pinned_comment exceeds 200 character limit (${meta.pinned_comment.length} chars)`);
  }

  // Platforms
  if (!meta.platforms || typeof meta.platforms !== 'object') {
    errors.push('platforms object is required');
    return { valid: false, errors };
  }

  // 1) YouTube Shorts
  const yt = meta.platforms.youtube_shorts;
  if (!yt || typeof yt !== 'object') {
    errors.push('platforms.youtube_shorts is required');
  } else {
    if (typeof yt.title !== 'string' || !yt.title.trim()) errors.push('youtube_shorts.title required');
    if (typeof yt.description !== 'string' || !yt.description.trim()) errors.push('youtube_shorts.description required');
    if (!Array.isArray(yt.tags) || yt.tags.length < 3) errors.push('youtube_shorts.tags must contain >= 3 tags');
    if (!Array.isArray(yt.timestamps) || yt.timestamps.length < 1) {
      errors.push('youtube_shorts.timestamps array required with at least intro timestamp');
    } else {
      const hasInvalidItem = yt.timestamps.some(t => !t || typeof t !== 'object' || typeof t.time !== 'string');
      if (hasInvalidItem) {
        errors.push('youtube_shorts.timestamps elements must be valid objects with time string');
      } else if (!yt.timestamps.some(t => t && (t.time === '00:00' || t.time === '0:00'))) {
        errors.push('youtube_shorts.timestamps must include 00:00 start mark');
      }
    }
  }

  // 2) TikTok
  const tt = meta.platforms.tiktok;
  if (!tt || typeof tt !== 'object') {
    errors.push('platforms.tiktok is required');
  } else {
    if (typeof tt.caption !== 'string') {
      errors.push('tiktok.caption must be string');
    } else if (tt.caption.length > 140) {
      errors.push(`tiktok.caption must be < 140 chars for ultra-concise viral format (got ${tt.caption.length})`);
    }
    if (!Array.isArray(tt.hashtags) || tt.hashtags.length < 3) {
      errors.push('tiktok.hashtags must contain 3-tier hashtag stack (>=3 tags)');
    } else if (!tt.hashtags.some(h => /#fyp|#foryou/i.test(h))) {
      errors.push('tiktok.hashtags must include #FYP anchor');
    }
    if (typeof tt.sound_recommendation !== 'string' || !tt.sound_recommendation.trim()) {
      errors.push('tiktok.sound_recommendation required');
    }
  }

  // 3) Instagram Reels
  const ig = meta.platforms.instagram_reels;
  if (!ig || typeof ig !== 'object') {
    errors.push('platforms.instagram_reels is required');
  } else {
    if (typeof ig.caption !== 'string' || !ig.caption.trim()) {
      errors.push('instagram_reels.caption required');
    }
    if (!ig.hashtag_matrix || typeof ig.hashtag_matrix !== 'object') {
      errors.push('instagram_reels.hashtag_matrix object required');
    } else {
      for (const tier of ['broad', 'niche', 'community']) {
        if (!Array.isArray(ig.hashtag_matrix[tier]) || ig.hashtag_matrix[tier].length === 0) {
          errors.push(`instagram_reels.hashtag_matrix.${tier} array must contain tags`);
        }
      }
    }
    if (typeof ig.share_prompt !== 'string' || !ig.share_prompt.trim()) {
      errors.push('instagram_reels.share_prompt required');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

// ============================================================================
// 4. AGENDA 4: HARDWARE ACCELERATION & KINETIC GRAPHICS CONTRACTS
// ============================================================================

const NVENC_FLAGS = Object.freeze([
  '-c:v', 'h264_nvenc',
  '-preset', 'p5',
  '-cq', '21',
  '-pix_fmt', 'yuv420p',
]);

const CPU_FALLBACK_FLAGS = Object.freeze([
  '-c:v', 'libx264',
  '-preset', 'veryfast',
  '-crf', '20',
  '-pix_fmt', 'yuv420p',
]);

function getVideoEncoderArgs(hasNvencGpu = false) {
  return hasNvencGpu ? [...NVENC_FLAGS] : [...CPU_FALLBACK_FLAGS];
}

/**
 * Hormozi / MrBeast Kinetic Subtitles Math
 */
const CANVAS_9_16 = Object.freeze({
  width: 1080,
  height: 1920,
  safeZoneTopY: 250, // Top margin >250px
  safeZoneBottomY: 1620, // Bottom margin >300px from 1920 (1920 - 300 = 1620)
});

/**
 * Spring bounce equation: 1.0 + 0.15 * exp(-14 * dt) * cos(22 * dt)
 */
function calculateSpringBounceScale(dt) {
  if (dt < 0) return 1.0;
  const decay = Math.exp(-14 * dt);
  const oscillation = Math.cos(22 * dt);
  const scale = 1.0 + 0.15 * decay * oscillation;
  return Number(scale.toFixed(4));
}

/**
 * Clamp vertical Y coordinate strictly into safe zones
 */
function clampVerticalSafeZone(y, elementHeight = 60) {
  const minY = CANVAS_9_16.safeZoneTopY;
  const maxY = CANVAS_9_16.safeZoneBottomY - elementHeight;
  return Math.min(maxY, Math.max(minY, y));
}

/**
 * Keyword to Emoji Mapping Dictionary
 */
const KEYWORD_EMOJI_MAP = Object.freeze({
  money: '💰',
  cash: '💵',
  ai: '🤖',
  robot: '🤖',
  rocket: '🚀',
  warning: '⚠️',
  fire: '🔥',
  growth: '📈',
  danger: '🚨',
  crypto: '🪙',
  automation: '⚡',
  code: '💻',
  secret: '🤫',
  star: '⭐',
  time: '⏱️',
  save: '💾',
  bookmark: '🔖',
  hack: '🔓',
  lock: '🔒',
  brain: '🧠',
  developer: '👨‍💻',
  chart: '📊',
  fast: '⚡',
  slow: '🐢',
  error: '❌',
  success: '✅',
  // Turkish keyword synonyms
  para: '💰',
  uyari: '⚠️',
  tehlike: '🚨',
  sifre: '🔒',
  roket: '🚀',
  kod: '💻',
  yapay: '🤖',
  indirim: '🏷️',
  yapayzeka: '🤖',
});

function transliterateTurkish(str) {
  if (!str || typeof str !== 'string') return '';
  return str
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .replace(/ı/g, 'i')
    .replace(/Ğ/g, 'g')
    .replace(/ğ/g, 'g')
    .replace(/Ü/g, 'u')
    .replace(/ü/g, 'u')
    .replace(/Ş/g, 's')
    .replace(/ş/g, 's')
    .replace(/Ö/g, 'o')
    .replace(/ö/g, 'o')
    .replace(/Ç/g, 'c')
    .replace(/ç/g, 'c');
}

function getEmojiForWord(rawWord) {
  if (!rawWord || typeof rawWord !== 'string') return null;
  const transliterated = transliterateTurkish(rawWord).toLowerCase();
  const clean = transliterated.replace(/[^a-z0-9]/g, '');
  if (KEYWORD_EMOJI_MAP[clean]) return KEYWORD_EMOJI_MAP[clean];
  const words = transliterated.split(/[^a-z0-9]+/).filter(Boolean);
  for (const w of words) {
    if (KEYWORD_EMOJI_MAP[w]) return KEYWORD_EMOJI_MAP[w];
  }
  return null;
}

/**
 * 3-Second Pattern Interrupt Manager
 */
const PATTERN_INTERRUPT_SPECS = Object.freeze({
  triggerThresholdSec: 3.2,
  triggerTimeOffsetSec: 3.0,
  minZoomScale: 1.05,
  maxZoomScale: 1.15,
});

function evaluatePatternInterrupt(sceneDuration, elapsedTime = 3.0) {
  if (sceneDuration > PATTERN_INTERRUPT_SPECS.triggerThresholdSec && elapsedTime >= 2.9) {
    return {
      trigger: true,
      type: 'micro_zoom',
      scale: 1.10,
      timestamp: 3.0,
      ambientTextureActive: true,
    };
  }
  return {
    trigger: false,
    type: null,
    scale: 1.0,
    timestamp: null,
    ambientTextureActive: false,
  };
}

/**
 * Cinematic Grading & Device Mockup Geometry
 */
const CINEMATIC_GRADING_SPECS = Object.freeze({
  tealOrangeLut: true,
  filmGrainOpacity: 0.02, // 2% organic grain
  vignetteFalloff: 0.25,
});

const DEVICE_MOCKUP_SPECS = Object.freeze({
  iphone15: {
    bezelWidth: 24,
    cornerRadius: 48,
    dynamicIsland: { x: 540, y: 80, width: 220, height: 60 },
  },
  macbook: {
    bezelWidth: 32,
    cornerRadius: 16,
    notch: { x: 540, y: 35, width: 180, height: 35 },
  },
});

module.exports = {
  // Agenda 1
  VOCAL_MASTERING_SPECS,
  buildVocalFilterChain,
  parseFilterChain,
  SILENCE_DROP_SPECS,
  injectSilenceDrop,
  DEAD_AIR_SPECS,
  scrubDeadAir,
  ORGANIC_SFX_FILES,
  SYNTHETIC_AUDIO_PATTERNS,
  EBU_R128_SPECS,
  validateLoudnessCompliance,

  // Agenda 2
  NARRATIVE_FRAMEWORKS,
  HOOK_LIBRARY,
  HookSelector,
  validateStoryboardSchema,

  // Agenda 3
  METADATA_VERSION,
  validateMetadataSchema,

  // Agenda 4
  NVENC_FLAGS,
  CPU_FALLBACK_FLAGS,
  getVideoEncoderArgs,
  CANVAS_9_16,
  calculateSpringBounceScale,
  clampVerticalSafeZone,
  KEYWORD_EMOJI_MAP,
  getEmojiForWord,
  PATTERN_INTERRUPT_SPECS,
  evaluatePatternInterrupt,
  CINEMATIC_GRADING_SPECS,
  DEVICE_MOCKUP_SPECS,
};
