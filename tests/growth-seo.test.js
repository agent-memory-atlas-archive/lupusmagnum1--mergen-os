// Unit & Integration Tests: Algorithmic Growth Packaging, SEO & Engagement Engine (Agenda 3 / R3.1 - R3.3)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const Packager = require('../services/video/metadata-packager');
const StudioRender = require('../services/video/studio-render');
const Crew = require('../services/crew');
const { validateMetadataSchema, METADATA_VERSION } = require('./e2e/oracle-contracts');

// Helper to create a clean temporary test directory
function createTempDir(prefix = 'mergen-m3-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

// ============================================================================
// 1. R3.1: 3-Pronged Psychological A/B Titles
// ============================================================================

test('R3.1: Synthesizes 3 distinct psychological title variants (Curiosity, Utility, Threat)', () => {
  const titles = Packager.synthesizeTitles('Autonomous DevOps');

  assert.ok(titles.curiosity_gap, 'Curiosity gap title must exist');
  assert.ok(titles.direct_utility, 'Direct utility title must exist');
  assert.ok(titles.loss_aversion, 'Loss aversion title must exist');

  // Title A: Curiosity Gap
  assert.match(
    titles.curiosity_gap,
    /nobody expected|the secret reason|what happens when/i,
    'Title A must exploit curiosity gap'
  );
  assert.ok(titles.curiosity_gap.length <= 65, `Title A length (${titles.curiosity_gap.length}) must be <= 65 chars`);

  // Title B: Direct Utility / ROI
  assert.match(
    titles.direct_utility,
    /how to|automate|seconds|minutes|guide/i,
    'Title B must promise direct utility / ROI'
  );
  assert.ok(titles.direct_utility.length <= 65, `Title B length (${titles.direct_utility.length}) must be <= 65 chars`);

  // Title C: Loss Aversion / Threat
  assert.match(
    titles.loss_aversion,
    /stop|before|mistake|losing|danger|warning/i,
    'Title C must activate loss aversion / threat bias'
  );
  assert.ok(titles.loss_aversion.length <= 65, `Title C length (${titles.loss_aversion.length}) must be <= 65 chars`);
});

test('R3.1: Mobile feed character limit strictly <= 65 characters across diverse niches', () => {
  const topics = [
    'Ultra-High-Frequency Bitcoin Orderbook Flow and Volatility Arbitrage',
    'Full-Stack Next.js 15 Server Components and Distributed Edge Database Architecture',
    'Python Asyncio Concurrency Bottlenecks',
    'AI Video Prompt Engineering'
  ];

  for (const topic of topics) {
    const titles = Packager.synthesizeTitles(topic);
    for (const [key, title] of Object.entries(titles)) {
      assert.ok(
        title.length <= 65,
        `Title variant ${key} for "${topic}" exceeds 65 chars (${title.length}): "${title}"`
      );
      assert.ok(title.length >= 10, `Title variant ${key} is too short: "${title}"`);
    }
  }
});

test('R3.1: Psychological trigger metadata correctly classifies each cognitive bias', () => {
  const titles = {
    curiosity_gap: 'Nobody expected this AI tool to do this...',
    direct_utility: 'How to automate 4 hours of work in 20 seconds',
    loss_aversion: 'Stop doing X manually before this happens'
  };

  const classified = Packager.classifyTitles(titles);

  assert.equal(classified.curiosity_gap.trigger, 'curiosity');
  assert.equal(classified.curiosity_gap.cognitive_bias, 'information_gap');
  assert.equal(classified.curiosity_gap.text, titles.curiosity_gap);

  assert.equal(classified.direct_utility.trigger, 'utility');
  assert.equal(classified.direct_utility.cognitive_bias, 'roi_maximization');
  assert.equal(classified.direct_utility.text, titles.direct_utility);

  assert.equal(classified.loss_aversion.trigger, 'fear');
  assert.equal(classified.loss_aversion.cognitive_bias, 'loss_aversion');
  assert.equal(classified.loss_aversion.text, titles.loss_aversion);
});

test('R3.1: Preserves high-quality titles from storyboard when compliant with triggers and limits', () => {
  const sb = {
    titles: {
      curiosity_gap: 'The secret reason developers are switching to local LLMs',
      direct_utility: 'How to automate code reviews in 20 seconds',
      loss_aversion: 'Stop deploying on Friday before this crash happens'
    }
  };

  const titles = Packager.synthesizeTitles('Local AI', sb);
  assert.equal(titles.curiosity_gap, sb.titles.curiosity_gap);
  assert.equal(titles.direct_utility, sb.titles.direct_utility);
  assert.equal(titles.loss_aversion, sb.titles.loss_aversion);
});

// ============================================================================
// 2. R3.2: Platform-Native Packages in metadata.json
// ============================================================================

test('R3.2: Generated metadata validates 100% against authoritative oracle schema', () => {
  const sampleStoryboard = {
    topic: 'Automated Git Workflows',
    channel: 'ai',
    save_anchor: "Don't memorize this command — save this reel for your next deploy.",
    cunningham_easter_egg: 'Wait, did you notice the typo in the commit hash at second 7?',
    cta: {
      type: 'identity_share',
      text: 'Send this to the developer on your team who still updates servers manually.'
    },
    scenes: [
      { say: 'The top 0.1% of creators use this workflow.', dur: 3.5 },
      { say: 'Here is what nobody expects.', dur: 4.0 },
      { say: 'Watch the execution time.', dur: 5.0 },
      { say: 'Full automation complete in seconds.', dur: 4.5 }
    ]
  };

  const metadata = Packager.generate(42, {
    topic: 'Automated Git Workflows',
    storyboard: sampleStoryboard,
    renderResult: { duration: 38 }
  });

  assert.equal(metadata.version, METADATA_VERSION);

  // Validate via internal packager validator
  const internalValidation = Packager.validateMetadata(metadata);
  assert.equal(internalValidation.valid, true, internalValidation.errors.join(', '));

  // Validate via authoritative E2E oracle contract validator
  const oracleValidation = validateMetadataSchema(metadata);
  assert.equal(oracleValidation.valid, true, oracleValidation.errors.join(', '));
});

test('R3.2: YouTube Shorts payload contains high-CTR title, hook description, tags, and timestamps', () => {
  const metadata = Packager.generate(10, { topic: 'Autonomous Code Review' });
  const yt = metadata.platforms.youtube_shorts;

  assert.ok(yt.title && yt.title.length > 5, 'Shorts title must be non-empty');
  assert.ok(yt.title.length <= 70, 'Shorts title must not exceed 70 chars');
  assert.ok(yt.description && yt.description.length > 20, 'Shorts description must be detailed');
  assert.match(yt.description, /#shorts/i, 'Description must include #shorts hashtag');
  assert.match(yt.description, /pinned comment/i, 'Description must direct viewer to pinned comment');

  assert.ok(Array.isArray(yt.tags) && yt.tags.length >= 3, 'Must include >= 3 tags');
  assert.ok(Array.isArray(yt.timestamps) && yt.timestamps.length >= 2, 'Must include timestamps');
  assert.equal(yt.timestamps[0].time, '00:00', 'Timestamps must start at 00:00');
});

test('R3.2: TikTok caption is strictly <= 140 chars with #FYP and 3-tier hashtag stack', () => {
  const metadata = Packager.generate(11, { topic: 'Enterprise Database Migrations' });
  const tt = metadata.platforms.tiktok;

  assert.ok(typeof tt.caption === 'string');
  assert.ok(
    tt.caption.length <= 140,
    `TikTok caption must strictly satisfy <= 140 character constraint (got ${tt.caption.length})`
  );
  assert.ok(Array.isArray(tt.hashtags) && tt.hashtags.length >= 3, 'Hashtags must contain >= 3 tags');
  assert.ok(tt.hashtags.some(h => /#fyp|#foryou/i.test(h)), 'Hashtags must include #FYP anchor');
  assert.ok(tt.sound_recommendation && tt.sound_recommendation.length > 5, 'Sound recommendation required');
  assert.match(tt.debate_question, /\?/, 'Debate question must end in ?');
});

test('R3.2: TikTok caption length boundary testing (139 valid, 140 valid, 141 invalid)', () => {
  const base = Packager.generate(12, { topic: 'Testing Boundaries' });

  // 139 chars
  const meta139 = JSON.parse(JSON.stringify(base));
  meta139.platforms.tiktok.caption = 'A'.repeat(139);
  assert.equal(Packager.validateMetadata(meta139).valid, true);
  assert.equal(validateMetadataSchema(meta139).valid, true);

  // 140 chars
  const meta140 = JSON.parse(JSON.stringify(base));
  meta140.platforms.tiktok.caption = 'A'.repeat(140);
  assert.equal(Packager.validateMetadata(meta140).valid, true);
  assert.equal(validateMetadataSchema(meta140).valid, true);

  // 141 chars
  const meta141 = JSON.parse(JSON.stringify(base));
  meta141.platforms.tiktok.caption = 'A'.repeat(141);
  assert.equal(Packager.validateMetadata(meta141).valid, false);
  assert.equal(validateMetadataSchema(meta141).valid, false);
});

test('R3.2: Instagram Reels payload provides micro-blog formatted caption and 3-tier hashtag matrix', () => {
  const metadata = Packager.generate(13, { topic: 'Autonomous Agent Architecture' });
  const ig = metadata.platforms.instagram_reels;

  assert.ok(ig.caption && ig.caption.length > 50, 'Micro-blog caption required');
  assert.match(ig.caption, /\n\n|\n\.\n/, 'Caption must include paragraph breaks for "Read More" retention');

  assert.ok(ig.hashtag_matrix && typeof ig.hashtag_matrix === 'object');
  assert.ok(Array.isArray(ig.hashtag_matrix.broad) && ig.hashtag_matrix.broad.length > 0);
  assert.ok(Array.isArray(ig.hashtag_matrix.niche) && ig.hashtag_matrix.niche.length > 0);
  assert.ok(Array.isArray(ig.hashtag_matrix.community) && ig.hashtag_matrix.community.length > 0);

  assert.ok(ig.share_prompt && ig.share_prompt.length > 10, 'Share prompt required');
  assert.match(ig.share_prompt, /send this to|tag/i, 'Share prompt must be identity-signaling');
});

// ============================================================================
// 3. R3.3: Polarizing Pinned Comment Synthesizer
// ============================================================================

test('R3.3: Pinned comment stimulates debate, contains question mark, and respects <= 200 chars', () => {
  const comment = Packager.synthesizePinnedComment('AI Automation Tools');

  assert.ok(typeof comment === 'string' && comment.length > 10);
  assert.ok(comment.length <= 200, `Pinned comment length (${comment.length}) must be <= 200 chars`);
  assert.ok(comment.includes('?'), 'Pinned comment must ask a question');
  assert.match(
    comment,
    /agree or disagree|drop your take|what side are you on|drop your stance|thoughts\?/i,
    'Pinned comment must explicitly solicit audience stance'
  );
});

test('R3.3: Pinned comment bridges to Cunningham Easter egg when present', () => {
  const sb = {
    cunningham_easter_egg: 'Wait, did anyone catch the flag syntax error at second 7?'
  };

  const comment = Packager.synthesizePinnedComment('CLI Tools', sb);
  assert.match(comment, /flag syntax error/i);
  assert.ok(comment.includes('?'));
  assert.ok(comment.length <= 200);
});

test('R3.3: Toxic language is blocked and falls back to safe provocative question', () => {
  const sb = {
    pinned_comment: 'This is pure hate speech and slur. Agree or disagree?'
  };

  const comment = Packager.synthesizePinnedComment('Safety Test', sb);
  assert.ok(!/hate speech|slur/i.test(comment), 'Toxic words must be filtered out');
  assert.ok(comment.includes('?'));
  assert.match(comment, /agree or disagree|drop your take|what side are you on/i);
});

test('R3.3: Empty or whitespace-only pinned comment is rejected by validator', () => {
  const base = Packager.generate(14, { topic: 'Testing Empty Comment' });

  const metaEmpty = JSON.parse(JSON.stringify(base));
  metaEmpty.pinned_comment = '   ';
  assert.equal(Packager.validateMetadata(metaEmpty).valid, false);
  assert.equal(validateMetadataSchema(metaEmpty).valid, false);
});

// ============================================================================
// 4. File Emission & Integration Tests
// ============================================================================

test('File Emission: Packager.emit writes valid metadata.json to disk', () => {
  const tmpDir = createTempDir('mergen-emit-');
  const metadata = Packager.generate(55, { topic: 'Disk Emission Test' });

  const result = Packager.emit(metadata, tmpDir);
  assert.equal(result.success, true);
  assert.ok(fs.existsSync(result.path));

  const readBack = JSON.parse(fs.readFileSync(result.path, 'utf8'));
  assert.equal(readBack.version, METADATA_VERSION);
  assert.equal(readBack.content_id, 55);
  assert.equal(validateMetadataSchema(readBack).valid, true);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('StudioRender Integration: emitMetadata writes metadata.json alongside render', () => {
  const tmpDir = createTempDir('mergen-render-');
  const fakeVideoPath = path.join(tmpDir, 'video.mp4');
  fs.writeFileSync(fakeVideoPath, 'fake mp4 content');

  const emitResult = StudioRender.emitMetadata(99, {
    videoUrl: fakeVideoPath,
    topic: 'Studio Render Integration'
  });

  const expectedMetaPath = path.join(tmpDir, 'metadata.json');
  assert.ok(fs.existsSync(expectedMetaPath), 'metadata.json must exist in video directory');

  const loaded = JSON.parse(fs.readFileSync(expectedMetaPath, 'utf8'));
  assert.equal(loaded.content_id, 99);
  assert.equal(validateMetadataSchema(loaded).valid, true);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Crew crossPack Alignment: crossPack copies metadata.json and produces platform-native captions', () => {
  const tmpDir = createTempDir('mergen-crew-');
  const videoDir = path.join(tmpDir, 'videos', '77');
  fs.mkdirSync(videoDir, { recursive: true });

  const videoFile = path.join(videoDir, 'video.mp4');
  fs.writeFileSync(videoFile, 'fake video');

  // Pre-generate metadata.json in video directory
  const preMeta = Packager.generate(77, { topic: 'CrossPack Alignment Demo' });
  fs.writeFileSync(path.join(videoDir, 'metadata.json'), JSON.stringify(preMeta, null, 2));

  // Setup mock content service in Crew
  const mockContentService = {
    get: id => ({
      id,
      title: 'CrossPack Alignment Demo',
      video_url: videoFile,
      tags: JSON.stringify(['ai', 'crosspack', 'growth'])
    })
  };

  const crew = new Crew({
    services: {
      content: mockContentService,
      affiliate: { base: () => 'https://mergen.ai' }
    }
  });

  // Override DATA_DIR temporarily for crossPack
  const crosspostTarget = path.join(tmpDir, 'crosspost');
  const originalCrossPack = crew.crossPack;

  const result = crew.crossPack(77);
  assert.ok(result.dir, 'Output directory returned');
  assert.ok(fs.existsSync(result.dir), 'Output directory exists');

  // Assert metadata.json was copied/emitted into crosspost directory
  const crossMetaPath = path.join(result.dir, 'metadata.json');
  assert.ok(fs.existsSync(crossMetaPath), 'metadata.json must exist in crosspost folder');

  // Assert captions.json has platform-native payloads
  const captionsPath = path.join(result.dir, 'captions.json');
  assert.ok(fs.existsSync(captionsPath));
  const captions = JSON.parse(fs.readFileSync(captionsPath, 'utf8'));

  assert.equal(captions.tiktok, preMeta.platforms.tiktok.caption);
  assert.equal(captions.instagram, preMeta.platforms.instagram_reels.caption);
  assert.ok(captions.youtube_shorts.includes(preMeta.platforms.youtube_shorts.title));
  assert.equal(captions.pinned_comment, preMeta.pinned_comment);
  assert.deepEqual(captions.ab_titles, preMeta.titles);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});
