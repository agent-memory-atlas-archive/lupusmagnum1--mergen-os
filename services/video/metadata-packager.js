// Mergen OS - Algorithmic Growth Packaging, SEO & Engagement Engine (Agenda 3 / R3.1 - R3.3)
// Synthesizes 3-pronged psychological A/B titles, platform-native metadata packages (YouTube Shorts,
// TikTok <140 chars, Instagram Reels micro-blog format), and polarizing pinned comments.
// Strict compliance with ORIGINAL_REQUEST.md, PROJECT.md, and oracle-contracts.js.
'use strict';

const fs = require('fs');
const path = require('path');

const METADATA_VERSION = 'mergen-growth/1.0';

// Cognitive bias and psychological trigger classifications for R3.1
const COGNITIVE_BIAS_MAP = Object.freeze({
  curiosity_gap: {
    trigger: 'curiosity',
    cognitive_bias: 'information_gap',
    description: 'Exploits the neurological drive to resolve missing information.'
  },
  direct_utility: {
    trigger: 'utility',
    cognitive_bias: 'roi_maximization',
    description: 'Appeals to immediate time/money savings and high-leverage efficiency.'
  },
  loss_aversion: {
    trigger: 'fear',
    cognitive_bias: 'loss_aversion',
    description: 'Kahneman-Tversky loss framing: fear of falling behind or fatal mistakes.'
  }
});

// Sound recommendations for vertical video platforms (R3.2)
const VIRAL_AUDIO_RECOMMENDATIONS = Object.freeze([
  'Cyber Synthwave 120BPM (Low Distortion)',
  'Trending Tech Ambient / Synthwave Tension Beat (Low BPM)',
  'Minimal Dark Techno Pulse (Sub-Bass Focused)',
  'Punchy Cyberpunk Lo-Fi Chill',
  'Deep House Minimal Riser Beat'
]);

// Toxic/hate speech safety filter words
const TOXIC_PATTERNS = Object.freeze([
  /hate speech/i,
  /racial slur/i,
  /kill yourself/i,
  /terrorist/i,
  /genocide/i,
  /fuck/i,
  /shit/i,
  /idiot/i,
  /bitch/i,
  /asshole/i,
  /bomb attack/i,
  /suicide/i,
  /\bslur\b/i
]);

function isToxic(text) {
  if (!text || typeof text !== 'string') return false;
  return TOXIC_PATTERNS.some(p => p.test(text));
}

/**
 * Normalizes a topic string into a clean, concise phrase.
 */
function cleanTopic(rawTopic) {
  if (!rawTopic || typeof rawTopic !== 'string') return 'this AI workflow';
  const clean = rawTopic
    .replace(/[#*`_]/g, '')
    .replace(/^STUDIO_/i, '')
    .replace(/^(AI_|FINANCE_|TECH_)/i, '')
    .replace(/[-_]/g, ' ')
    .trim();
  return clean || 'this AI workflow';
}

/**
 * Truncates text cleanly at word boundaries if possible without splitting surrogate pairs.
 */
function truncate(text, maxLength) {
  if (!text || typeof text !== 'string') return '';
  if (text.length <= maxLength) return text;

  // Use Array.from to handle full code points without splitting surrogate pairs
  const chars = Array.from(text);
  let cut = '';
  for (const ch of chars) {
    if ((cut + ch).length > maxLength) break;
    cut += ch;
  }

  // Ensure no trailing high surrogate
  if (cut.length > 0) {
    const lastCode = cut.charCodeAt(cut.length - 1);
    if (lastCode >= 0xD800 && lastCode <= 0xDBFF) {
      cut = cut.slice(0, -1);
    }
  }

  const lastSpace = cut.lastIndexOf(' ');
  if (lastSpace > maxLength * 0.7) {
    return cut.slice(0, lastSpace).trim();
  }
  return cut.trim();
}

/**
 * R3.1: Synthesizes 3 psychologically distinct title variants (each <=65 chars).
 * A: Curiosity Gap, B: Direct Utility / ROI, C: Loss Aversion. The storyboard's own (LLM) titles win when safe;
 * keyword templates ("Nobody expected...", "How to automate...", "Stop doing...") are only the last fallback.
 */
function synthesizeTitles(topic, storyboard = {}) {
  const topicName = cleanTopic(topic || storyboard.topic || storyboard.title);
  const existing = storyboard.titles || {};
  // Dil modelinin yazdigi baslik onceliklidir: zararsizsa kabul edilir (anahtar kelime sarti yok; uzunsa kelime sinirinda kesilir).
  // Yoksa senaryonun kendi basliklari, en son sablon. Sablon her videoda ayni kalibi tekrarladigi icin yalniz yedektir.
  const pick = (...c) => { for (const x of c) { if (typeof x !== 'string') continue; const t = x.trim(); if (t.length >= 8 && !isToxic(t)) return truncate(t, 65); } return ''; };
  const tpl = (text, short) => (text.length <= 65 ? text : short);
  const curiosity = pick(existing.curiosity_gap, storyboard.title) || tpl(`Nobody expected this ${topicName} to do this...`, 'Nobody expected this tool to do this...');
  const utility = pick(existing.direct_utility, storyboard.title_alt) || tpl(`How to automate ${topicName} in 20 seconds`, 'How to automate 4 hours of work in 20 seconds');
  const threat = pick(existing.loss_aversion) || tpl(`Stop doing ${topicName} manually before this happens`, 'Stop doing X manually before this happens');
  return {
    curiosity_gap: truncate(isToxic(curiosity) ? 'Nobody expected this tool to do this...' : curiosity, 65),
    direct_utility: truncate(isToxic(utility) ? 'How to automate 4 hours of work in 20 seconds' : utility, 65),
    loss_aversion: truncate(isToxic(threat) ? 'Stop doing X manually before this happens' : threat, 65)
  };
}

/**
 * Returns psychological trigger and cognitive bias metadata for titles.
 */
function classifyTitles(titles) {
  return {
    curiosity_gap: {
      text: titles.curiosity_gap,
      trigger: COGNITIVE_BIAS_MAP.curiosity_gap.trigger,
      cognitive_bias: COGNITIVE_BIAS_MAP.curiosity_gap.cognitive_bias
    },
    direct_utility: {
      text: titles.direct_utility,
      trigger: COGNITIVE_BIAS_MAP.direct_utility.trigger,
      cognitive_bias: COGNITIVE_BIAS_MAP.direct_utility.cognitive_bias
    },
    loss_aversion: {
      text: titles.loss_aversion,
      trigger: COGNITIVE_BIAS_MAP.loss_aversion.trigger,
      cognitive_bias: COGNITIVE_BIAS_MAP.loss_aversion.cognitive_bias
    }
  };
}

/**
 * R3.3: Synthesizes a polarizing pinned comment to ignite debate.
 * Must contain a question mark (?), length <= 200 chars, pass safety checks,
 * and stimulate debate (e.g. "Agree or disagree?", "Drop your take.").
 */
function synthesizePinnedComment(topic, storyboard = {}) {
  const topicName = cleanTopic(topic || storyboard.topic || storyboard.title);
  const existing = storyboard.pinned_comment;
  const egg = storyboard.cunningham_easter_egg;

  let candidate = '';

  // Check if existing pinned comment is valid
  if (existing && typeof existing === 'string') {
    const trimmed = existing.trim();
    if (trimmed.includes('?') && trimmed.length <= 200 && !TOXIC_PATTERNS.some(p => p.test(trimmed))) {
      if (/agree or disagree|drop your take|what side are you on|drop your stance|thoughts\?|katılıyor musunuz|fikriniz ne|yorumlar|hangi taraf/i.test(trimmed)) {
        candidate = trimmed;
      }
    }
  }

  // If Cunningham easter egg is provided, bridge it directly
  if (!candidate && egg && typeof egg === 'string' && egg.trim()) {
    const eggClean = egg.replace(/^[Ww]ait,?\s*/, '').replace(/[.!?]+$/, '').trim();
    const eggComment = `Did anyone else spot the ${eggClean.toLowerCase()} or was it just me? Drop your take below.`;
    if (eggComment.length <= 200) {
      candidate = eggComment;
    }
  }

  // Default debate synthesis
  if (!candidate) {
    const templates = [
      `Most people waste 4 hours on ${topicName} because of ego, not quality. Agree or disagree?`,
      `Hot take: Manual ${topicName} will be completely obsolete by Q4. What side are you on?`,
      `Is spending $50/mo on cloud tools for ${topicName} a total scam when local scripts exist? Drop your take.`,
      `Would you let an autonomous AI agent manage your ${topicName} unattended? Agree or disagree?`
    ];
    // Find one that fits in 200 chars
    for (const t of templates) {
      if (t.length <= 200) {
        candidate = t;
        break;
      }
    }
  }

  if (!candidate || candidate.length > 200) {
    candidate = 'Most developers refuse to use AI because of ego, not quality. Agree or disagree?';
  }

  // Safety filter
  for (const pat of TOXIC_PATTERNS) {
    if (pat.test(candidate)) {
      candidate = 'Which side are you on? Local models or cloud APIs? Drop your take.';
      break;
    }
  }

  return candidate.slice(0, 200);
}

/**
 * Extracts and synthesizes timestamps for YouTube Shorts.
 */
function synthesizeTimestamps(scenes = [], totalDuration = 40) {
  if (!Array.isArray(scenes) || scenes.length === 0) {
    return [
      { time: '00:00', label: 'The Secret Tool' },
      { time: '00:12', label: 'Why It Matters' },
      { time: '00:25', label: 'One-Click Setup' }
    ];
  }

  const timestamps = [{ time: '00:00', label: 'Intro Hook' }];
  let elapsed = 0;
  const avgDur = totalDuration / Math.max(1, scenes.length);

  for (let i = 0; i < scenes.length; i++) {
    const dur = Number(scenes[i].dur) || avgDur;
    elapsed += dur;
    const mins = Math.floor(elapsed / 60);
    const secs = Math.floor(elapsed % 60);
    const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    if (i === 1 && elapsed < totalDuration * 0.4) {
      timestamps.push({ time: timeStr, label: 'The Secret Breakdown' });
    } else if (i === Math.floor(scenes.length / 2)) {
      timestamps.push({ time: timeStr, label: 'Live Demonstration' });
    } else if (i === scenes.length - 2) {
      timestamps.push({ time: timeStr, label: 'Key Revelation' });
    }
  }

  if (!timestamps.some(t => t.time === '00:00' || t.time === '0:00')) {
    timestamps.unshift({ time: '00:00', label: 'Intro Hook' });
  }

  return timestamps;
}

/**
 * R3.2: Synthesizes platform-native packages for YouTube Shorts, TikTok, and Instagram Reels.
 */
function synthesizePlatforms({ topic, storyboard, titles, pinnedComment, renderResult }) {
  const topicName = cleanTopic(topic || storyboard.topic || storyboard.title);
  const channel = storyboard.channel || 'ai';
  const scenes = storyboard.scenes || [];
  const duration = (renderResult && renderResult.duration) || 40;
  const saveAnchor = storyboard.save_anchor || "Don't memorize this syntax — bookmark this video before your next build.";
  const identityCta = (storyboard.cta && storyboard.cta.text) || "Send this to someone who still does this manually.";

  // --------------------------------------------------------------------------
  // 1. YouTube Shorts Payload
  // --------------------------------------------------------------------------
  const ytTitle = titles.curiosity_gap || titles.direct_utility;
  const timestamps = synthesizeTimestamps(scenes, duration);
  const tsFormatted = timestamps.map(t => `${t.time} ${t.label}`).join('\n');

  const ytTags = [
    'ai',
    'automation',
    'coding',
    'productivity',
    'tech',
    'shorts',
    channel.toLowerCase()
  ].filter((v, i, a) => a.indexOf(v) === i);

  const ytDescription = [
    saveAnchor,
    '',
    `Here is how autonomous agents are automating ${topicName} in 2026.`,
    '',
    tsFormatted,
    '',
    '#AI #Automation #Coding #TechTok #Shorts',
    '',
    `📌 Pinned comment below for debate!`
  ].join('\n');

  const youtube_shorts = {
    title: truncate(ytTitle, 70),
    description: ytDescription,
    tags: ytTags,
    timestamps
  };

  // --------------------------------------------------------------------------
  // 2. TikTok Payload (Strictly < 140 chars!)
  // --------------------------------------------------------------------------
  const ttHashtags = ['#FYP', '#TechTok', '#CodingTok', '#MergenOS'];

  // Calculate budget: 140 chars total
  const ttTagsStr = ttHashtags.join(' ');
  const budgetForCaptionText = 138 - ttTagsStr.length;

  let baseTtText = `The 0.1% secretly automate ${topicName}. Save before it's patched 👀`;
  if (baseTtText.length > budgetForCaptionText) {
    baseTtText = `Automate ${topicName} in 20s. Save before it's gone 👀`;
  }
  if (baseTtText.length > budgetForCaptionText) {
    baseTtText = `Save this automation tool 👀`;
  }

  let ttCaption = `${baseTtText} ${ttTagsStr}`;
  if (ttCaption.length > 140) {
    ttCaption = truncate(ttCaption, 140);
  }

  const tiktok = {
    caption: ttCaption,
    hashtags: ttHashtags,
    sound_recommendation: VIRAL_AUDIO_RECOMMENDATIONS[0],
    debate_question: `Would you let an AI automate ${topicName} completely? Drop your stance 👇`
  };

  // --------------------------------------------------------------------------
  // 3. Instagram Reels Payload (Micro-blog formatted for "Read More" retention)
  // --------------------------------------------------------------------------
  const hashtagMatrix = {
    broad: ['#softwareengineering', '#artificialintelligence', '#technology'],
    niche: ['#automationtools', '#devops', '#codinglife'],
    community: ['#devcommunity', '#solopreneur', '#mergenos']
  };

  const igCaption = [
    `The 0.1% of builders are quietly gatekeeping this workflow.`,
    `.`,
    `.`,
    `If you're still doing ${topicName} manually in 2026, you are burning 5+ hours every single sprint.`,
    ``,
    `Here is what changes today:`,
    `🔹 Local AI models scan every step in real-time`,
    `🔹 Zero cloud subscription cost`,
    `🔹 One-command automation pipeline`,
    ``,
    saveAnchor,
    ``,
    identityCta,
    `.`,
    `.`,
    [...hashtagMatrix.broad, ...hashtagMatrix.niche, ...hashtagMatrix.community].join(' ')
  ].join('\n');

  const instagram_reels = {
    caption: igCaption,
    hashtag_matrix: hashtagMatrix,
    share_prompt: identityCta
  };

  return {
    youtube_shorts,
    tiktok,
    instagram_reels
  };
}

/**
 * Validates a metadata object against the schema specification.
 */
function validateMetadata(meta) {
  const errors = [];
  if (!meta || typeof meta !== 'object') {
    return { valid: false, errors: ['Metadata must be a valid JSON object'] };
  }

  if (meta.version !== METADATA_VERSION) {
    errors.push(`version must be "${METADATA_VERSION}"`);
  }

  // Titles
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

  // YouTube Shorts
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

  // TikTok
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

  // Instagram Reels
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
    errors
  };
}

/**
 * Generates the complete growth metadata package for a given video/storyboard.
 */
function generate(contentOrId, opts = {}) {
  let content = contentOrId;

  if (typeof contentOrId === 'number' || (typeof contentOrId === 'string' && /^\d+$/.test(contentOrId))) {
    try {
      const { db } = require('../core/db');
      content = db.prepare('SELECT id, title, channel, niche, topic, script, storyboard FROM content WHERE id=?').get(Number(contentOrId));
    } catch (e) {
      content = null;
    }
  }

  content = content || {};
  let sb = {};
  if (content.storyboard) {
    try {
      sb = typeof content.storyboard === 'string' ? JSON.parse(content.storyboard) : content.storyboard;
    } catch (e) {
      sb = {};
    }
  } else if (opts.storyboard) {
    sb = typeof opts.storyboard === 'string' ? JSON.parse(opts.storyboard) : opts.storyboard;
  }

  const topic = opts.topic || content.topic || sb.topic || content.title || sb.title || 'AI Automation';
  const channel = opts.channel || content.channel || sb.channel || 'ai';
  const renderResult = opts.renderResult || null;

  // 1. Synthesize A/B Titles
  const titles = synthesizeTitles(topic, sb);

  // 2. Synthesize Pinned Comment
  const pinnedComment = synthesizePinnedComment(topic, sb);

  // 3. Synthesize Platform Payloads
  const platforms = synthesizePlatforms({
    topic,
    storyboard: sb,
    titles,
    pinnedComment,
    renderResult
  });

  const metadata = {
    version: METADATA_VERSION,
    content_id: content.id || (typeof contentOrId === 'number' ? contentOrId : null),
    generated_at: new Date().toISOString(),
    topic,
    channel,
    titles,
    title_metadata: classifyTitles(titles),
    pinned_comment: pinnedComment,
    platforms,
    engagement: {
      polarizing_pinned_comment: pinnedComment,
      cunninghams_law_bait: sb.cunningham_easter_egg || null,
      save_anchor: sb.save_anchor || "Save this reel now.",
      identity_cta: (sb.cta && sb.cta.text) || "Send this to someone who needs this."
    }
  };

  return metadata;
}

/**
 * Writes the metadata package to `<outDir>/metadata.json`.
 */
function emit(metadata, outDir) {
  if (!outDir || typeof outDir !== 'string') {
    throw new Error('EMIT_METADATA_OUTDIR_REQUIRED: Target directory path must be provided');
  }
  fs.mkdirSync(outDir, { recursive: true });
  const targetPath = path.join(outDir, 'metadata.json');
  fs.writeFileSync(targetPath, JSON.stringify(metadata, null, 2), 'utf-8');
  return {
    success: true,
    path: targetPath,
    metadata
  };
}

/**
 * Convenience helper: generates and writes `metadata.json` for a content ID.
 */
function emitForContent(contentId, opts = {}) {
  const meta = generate(contentId, opts);
  let outDir = opts.outDir;
  if (!outDir) {
    if (opts.videoUrl) {
      // Yalniz mutlak video yolu: goreli yol ("v.mp4") calisma klasorune (depo koku) yazardi; o durumda dosya yazilmaz.
      if (!path.isAbsolute(String(opts.videoUrl))) return { success: false, skipped: 'VIDEO_PATH_NOT_ABSOLUTE', metadata: meta };
      outDir = path.dirname(opts.videoUrl);
    } else {
      const ROOT = path.join(__dirname, '..', '..');
      const OUT_ROOT = process.env.STUDIO_OUT || path.join(ROOT, 'data', 'videos');
      outDir = path.join(OUT_ROOT, String(contentId));
    }
  }
  return emit(meta, outDir);
}

module.exports = {
  METADATA_VERSION,
  COGNITIVE_BIAS_MAP,
  VIRAL_AUDIO_RECOMMENDATIONS,
  cleanTopic,
  truncate,
  synthesizeTitles,
  classifyTitles,
  synthesizePinnedComment,
  synthesizeTimestamps,
  synthesizePlatforms,
  validateMetadata,
  generate,
  emit,
  emitForContent
};
