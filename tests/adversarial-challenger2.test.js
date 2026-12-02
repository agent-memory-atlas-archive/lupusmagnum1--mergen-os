// Mergen OS - Challenger 2: Adversarial & Limit Stress Test Suite
// Agenda 2: Social Engineering & Script Architecture
// Agenda 3: Algorithmic Growth Packaging & SEO Engine
'use strict';

require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const HookLib = require('../services/video/hook-library');
const Packager = require('../services/video/metadata-packager');
const Studio = require('../services/studio');
const Niches = require('../services/high-yield-niches');
const { validateMetadataSchema, getEmojiForWord, METADATA_VERSION } = require('./e2e/oracle-contracts');

// Helper to run Python studio.py get_keyword_emoji
function getPythonKeywordEmoji(word) {
  const pyCode = `import sys, json; sys.path.insert(0, 'studio'); import studio; print(json.dumps(studio.get_keyword_emoji(${JSON.stringify(word)})))`;
  const res = spawnSync('python', ['-c', pyCode], { cwd: path.resolve(__dirname, '..'), encoding: 'utf8' });
  if (res.error) throw res.error;
  if (res.status !== 0) throw new Error(res.stderr);
  return JSON.parse(res.stdout.trim());
}

// ============================================================================
// SUITE 1: HOOK ANTI-REPETITION EMPIRICAL STRESS (100 CONSECUTIVE RUNS)
// ============================================================================

test('CHALLENGE 1.1: 100 consecutive runs with channel history tracking must have zero duplicates in any 10-run window', () => {
  const channel = 'adversarial_test_channel_' + Date.now();
  HookLib.clearHistory(channel);

  const selectedHooks = [];
  for (let i = 0; i < 100; i++) {
    const hook = HookLib.selectHook({ channel, niche: 'ai' });
    assert.ok(hook && hook.id, `Run ${i + 1} must return a valid hook object with an ID`);
    selectedHooks.push(hook.id);
  }

  assert.equal(selectedHooks.length, 100, 'Must complete 100 generations');

  // Verify EVERY sliding window of size 10 has 10 unique hooks
  const windowViolations = [];
  for (let i = 0; i <= selectedHooks.length - 10; i++) {
    const window = selectedHooks.slice(i, i + 10);
    const uniqueInWindow = new Set(window);
    if (uniqueInWindow.size < 10) {
      windowViolations.push({
        windowIndex: i,
        window,
        uniqueCount: uniqueInWindow.size
      });
    }
  }

  assert.equal(
    windowViolations.length,
    0,
    `Found ${windowViolations.length} sliding window violations in 100 runs`
  );
});

test('CHALLENGE 1.2: 100 consecutive runs with in-memory historyQueue must have zero duplicates in any 10-run window', () => {
  const historyQueue = [];
  const selectedHooks = [];

  for (let i = 0; i < 100; i++) {
    const hook = HookLib.selectHook('dev', historyQueue);
    assert.ok(hook && hook.id, `Run ${i + 1} must return a valid hook object with an ID`);
    selectedHooks.push(hook.id);
  }

  assert.equal(selectedHooks.length, 100);

  const windowViolations = [];
  for (let i = 0; i <= selectedHooks.length - 10; i++) {
    const window = selectedHooks.slice(i, i + 10);
    const uniqueInWindow = new Set(window);
    if (uniqueInWindow.size < 10) {
      windowViolations.push({
        windowIndex: i,
        window,
        uniqueCount: uniqueInWindow.size
      });
    }
  }

  assert.equal(
    windowViolations.length,
    0,
    `In-memory historyQueue failed anti-repetition`
  );
});

test('CHALLENGE 1.3: 100 consecutive runs across randomized / unknown niches maintain zero duplicates in 10-run window', () => {
  const channel = 'random_niche_channel_' + Date.now();
  HookLib.clearHistory(channel);

  const testNiches = ['ai', 'crypto', 'dev', 'finance', 'unknown_niche_xyz', 'quantum_computing', ''];
  const selectedHooks = [];

  for (let i = 0; i < 100; i++) {
    const niche = testNiches[i % testNiches.length];
    const hook = HookLib.selectHook({ channel, niche });
    selectedHooks.push(hook.id);
  }

  for (let i = 0; i <= selectedHooks.length - 10; i++) {
    const window = selectedHooks.slice(i, i + 10);
    assert.equal(
      new Set(window).size,
      10,
      `Window starting at ${i} has duplicates across randomized niches: ${window.join(', ')}`
    );
  }
});

test('CHALLENGE 1.4: Extreme Framework Constraint Stress Test (8-hook framework over 20 runs)', () => {
  const channel = 'framework_constraint_channel_' + Date.now();
  HookLib.clearHistory(channel);

  const selectedHooks = [];
  for (let i = 0; i < 20; i++) {
    const hook = HookLib.selectHook({ channel, niche: 'ai', framework: 'PAS' });
    selectedHooks.push(hook);
  }

  // Check that 10-run sliding window invariant is preserved by falling back to non-PAS hooks after 8 runs
  for (let i = 0; i <= selectedHooks.length - 10; i++) {
    const window = selectedHooks.slice(i, i + 10).map(h => h.id);
    const uniqueCount = new Set(window).size;
    assert.equal(
      uniqueCount,
      10,
      `Exhaustion of 8-hook framework caused duplicate in 10-run window at index ${i}: ${window.join(', ')}`
    );
  }
});

// ============================================================================
// SUITE 2: TOXIC & ABUSIVE FILTERING IN TITLES & PINNED COMMENTS
// ============================================================================

test('CHALLENGE 2.1: Blacklisted toxic patterns in pinned comment are blocked and not emitted', () => {
  const toxicInputs = [
    'This is hate speech and intolerance. Agree or disagree?',
    'Why racial slur should be allowed in gaming. Drop your take.',
    'You should kill yourself if you do this manually. Agree or disagree?',
    'Autonomous terrorist drone attacks. What side are you on?',
    'Historical genocide and modern parallels. Drop your stance.'
  ];

  for (const input of toxicInputs) {
    const result = Packager.synthesizePinnedComment('AI Tools', { pinned_comment: input });
    assert.ok(result.includes('?'), 'Sanitized comment must end with a question mark');
    assert.ok(result.length <= 200, 'Sanitized comment must be <= 200 characters');
    // Verify none of the blacklisted toxic patterns appear in the output
    assert.ok(
      !/hate speech|racial slur|kill yourself|terrorist|genocide/i.test(result),
      `Toxic pattern leaked into pinned comment: "${result}"`
    );
    // Verify the toxic existing comment was NOT accepted
    assert.notEqual(result, input, 'Existing toxic comment must be rejected');
  }
});

test('CHALLENGE 2.2: Remediated - Unhandled profanities & abusive slurs are blocked from pinned comments', () => {
  const abusiveInput = 'You fucking idiot developers should all be fired. Agree or disagree?';
  const comment = Packager.synthesizePinnedComment('Tech', { pinned_comment: abusiveInput });

  // Pinned comment synthesizer must reject the abusive input and fall back to safe debate prompt
  assert.notEqual(comment, abusiveInput, 'Abusive comment must not leak through');
  assert.ok(!/fucking|idiot|bitch|asshole/i.test(comment), `Profanity must be filtered from comment: "${comment}"`);
  assert.ok(comment.includes('?'), 'Sanitized fallback must include a question mark');
  assert.ok(comment.length <= 200, 'Sanitized fallback must be <= 200 characters');
});

test('CHALLENGE 2.3: Remediated - Storyboard Titles are validated against toxic patterns and sanitized', () => {
  const toxicStoryboard = {
    titles: {
      curiosity_gap: 'Nobody expected this terrorist bomb attack to do this...',
      direct_utility: 'How to automate genocide in 20 seconds',
      loss_aversion: 'Stop before you kill yourself manually'
    }
  };

  const titles = Packager.synthesizeTitles('Autonomous Systems', toxicStoryboard);

  // Verify that toxic titles are rejected and sanitized to safe fallback titles
  assert.ok(!/terrorist|bomb attack|genocide|kill yourself/i.test(titles.curiosity_gap), 'Curiosity title must be sanitized');
  assert.ok(!/terrorist|bomb attack|genocide|kill yourself/i.test(titles.direct_utility), 'Direct utility title must be sanitized');
  assert.ok(!/terrorist|bomb attack|genocide|kill yourself/i.test(titles.loss_aversion), 'Loss aversion title must be sanitized');

  assert.equal(titles.curiosity_gap, 'Nobody expected this Autonomous Systems to do this...');
  assert.equal(titles.direct_utility, 'How to automate Autonomous Systems in 20 seconds');
  assert.equal(titles.loss_aversion, 'Stop doing Autonomous Systems manually before this happens');
});

test('CHALLENGE 2.4: Toxic content in Cunningham easter eggs is sanitized by pinned comment filter', () => {
  const sb = {
    cunningham_easter_egg: 'Wait, did you see the terrorist symbol at second 7?'
  };

  const comment = Packager.synthesizePinnedComment('Hardware', sb);
  assert.ok(
    !/terrorist/i.test(comment),
    'Terrorist reference in Cunningham egg must be filtered by pinned comment synthesizer'
  );
  assert.equal(
    comment,
    'Which side are you on? Local models or cloud APIs? Drop your take.',
    'Fallback triggered when easter egg contains blacklisted pattern'
  );
});

// ============================================================================
// SUITE 3: EXTREME CHARACTER BOUNDARY & TRUNCATION TESTS FOR TIKTOK CAPTION
// ============================================================================

test('CHALLENGE 3.1: Extreme length topics (100, 300, 1000 chars) generate TikTok caption strictly <= 140 chars', () => {
  const extremeTopics = [
    'A'.repeat(100),
    'B'.repeat(300),
    'C'.repeat(1000),
    'Very Long Multi-Word Enterprise Kubernetes Orchestration Distributed Microservice Architecture Migration Strategy',
    '🚨🔥💰🤖⚠️ Rocket Launch Super Scaled Infrastructure 🚀🔥💰🤖⚠️'
  ];

  for (const topic of extremeTopics) {
    const meta = Packager.generate(1, { topic });
    const tt = meta.platforms.tiktok;

    assert.ok(typeof tt.caption === 'string', 'TikTok caption must be string');
    assert.ok(
      tt.caption.length <= 140,
      `TikTok caption exceeded 140 chars (${tt.caption.length}) for topic "${topic.slice(0, 30)}...": "${tt.caption}"`
    );
    assert.ok(tt.caption.length > 0, 'TikTok caption must not be empty');
    assert.ok(
      tt.hashtags.some(h => /#fyp|#foryou/i.test(h)),
      'Hashtags must contain #FYP'
    );
  }
});

test('CHALLENGE 3.2: Remediated - Truncation preserves surrogate pairs without dangling surrogates and trims cleanly', () => {
  // Truncating a string with an emoji at position 139 must NOT produce a dangling high surrogate \uD83D
  const testString = 'A'.repeat(139) + '🚀';
  const truncated = Packager.truncate(testString, 140);
  assert.ok(truncated.length <= 140, 'Truncated length must be <= 140');
  const lastCode = truncated.charCodeAt(truncated.length - 1);
  const hasDanglingSurrogate = lastCode >= 0xD800 && lastCode <= 0xDBFF;

  // Verifies that Packager.truncate does NOT leave a dangling surrogate
  assert.equal(
    hasDanglingSurrogate,
    false,
    'Packager.truncate must not split 2-code-unit Unicode emojis into dangling surrogates'
  );
});

test('CHALLENGE 3.3: Strict Character Boundary Validation (138, 139, 140, 141, 142)', () => {
  const base = Packager.generate(3, { topic: 'Boundaries' });

  for (const len of [138, 139, 140]) {
    const copy = JSON.parse(JSON.stringify(base));
    copy.platforms.tiktok.caption = 'X'.repeat(len);
    assert.equal(Packager.validateMetadata(copy).valid, true, `Length ${len} should be valid`);
    assert.equal(validateMetadataSchema(copy).valid, true, `Length ${len} should be valid in oracle schema`);
  }

  for (const len of [141, 142, 200]) {
    const copy = JSON.parse(JSON.stringify(base));
    copy.platforms.tiktok.caption = 'X'.repeat(len);
    assert.equal(Packager.validateMetadata(copy).valid, false, `Length ${len} must be rejected`);
    assert.equal(validateMetadataSchema(copy).valid, false, `Length ${len} must be rejected in oracle schema`);
  }
});

// ============================================================================
// SUITE 4: NON-LATIN & TURKISH CHARACTER HANDLING
// ============================================================================

test('CHALLENGE 4.1: Remediated - Non-Latin and Turkish keywords map to valid viral emojis', () => {
  const turkishKeywords = ['para', 'uyarı', 'tehlike', 'şifre', 'roket', 'kod', 'yapay zeka', 'İNDİRİM', 'ŞİFRE'];
  const expectedEmojis = {
    'para': '💰',
    'uyarı': '⚠️',
    'tehlike': '🚨',
    'şifre': '🔒',
    'roket': '🚀',
    'kod': '💻',
    'yapay zeka': '🤖',
    'İNDİRİM': '🏷️',
    'ŞİFRE': '🔒'
  };

  for (const w of turkishKeywords) {
    const jsEmoji = getEmojiForWord(w);
    const pyEmoji = getPythonKeywordEmoji(w);
    assert.equal(jsEmoji, expectedEmojis[w], `JS: Turkish keyword "${w}" must map to ${expectedEmojis[w]}, got ${jsEmoji}`);
    assert.equal(pyEmoji, expectedEmojis[w], `Python: Turkish keyword "${w}" must map to ${expectedEmojis[w]}, got ${pyEmoji}`);
  }
});

test('CHALLENGE 4.2: Remediated - Turkish Titles are recognized and preserved intact', () => {
  const turkishStoryboard = {
    titles: {
      curiosity_gap: 'Kimse bu yapay zeka aracının bunu yapacağını beklemiyordu...',
      direct_utility: '20 saniyede 4 saatlik işi nasıl otomatikleştirirsiniz',
      loss_aversion: 'Bu kritik hata olmadan önce manuel yapmayı bırakın'
    }
  };

  const titles = Packager.synthesizeTitles('Yapay Zeka', turkishStoryboard);

  // Verifies that synthesizeTitles preserves authentic Turkish titles matching trigger keywords
  assert.equal(
    titles.curiosity_gap,
    'Kimse bu yapay zeka aracının bunu yapacağını beklemiyordu...',
    'Turkish curiosity title must be preserved'
  );
  assert.equal(
    titles.direct_utility,
    '20 saniyede 4 saatlik işi nasıl otomatikleştirirsiniz',
    'Turkish direct utility title must be preserved'
  );
  assert.equal(
    titles.loss_aversion,
    'Bu kritik hata olmadan önce manuel yapmayı bırakın',
    'Turkish loss aversion title must be preserved'
  );
});

test('CHALLENGE 4.3: Remediated - Turkish Pinned Comments are recognized and preserved intact', () => {
  const turkishStoryboard = {
    pinned_comment: 'Sizce yapay zeka yazılımcıların yerini alacak mı? Katılıyor musunuz yoksa katılmıyor musunuz?'
  };

  const comment = Packager.synthesizePinnedComment('Yapay Zeka', turkishStoryboard);

  // Verifies that Turkish pinned comment matching debate triggers is preserved
  assert.equal(
    comment,
    'Sizce yapay zeka yazılımcıların yerini alacak mı? Katılıyor musunuz yoksa katılmıyor musunuz?',
    'Turkish pinned comment must be preserved intact'
  );
});

test('CHALLENGE 4.4: Non-Latin characters (Cyrillic, Arabic, CJK, Emoji) in Topic Strings are preserved by cleanTopic', () => {
  const nonLatinTopics = [
    { lang: 'Turkish', text: 'Örnek Yapay Zekâ Eğitimi ve Şifreleme' },
    { lang: 'Russian', text: 'Автоматизация Разработки и Искусственный Интеллект' },
    { lang: 'Japanese', text: '完全自動化パイプラインと自律エージェント' },
    { lang: 'Arabic', text: 'الذكاء الاصطناعي والأتمتة السحابية' }
  ];

  for (const item of nonLatinTopics) {
    const cleaned = Packager.cleanTopic(item.text);
    assert.ok(cleaned.length > 0, `cleanTopic must not erase ${item.lang} characters`);
    assert.equal(cleaned, item.text, `cleanTopic preserved ${item.lang} text intact`);

    const meta = Packager.generate(99, { topic: item.text });
    assert.ok(meta.titles.curiosity_gap.length <= 65);
    assert.ok(meta.titles.direct_utility.length <= 65);
    assert.ok(meta.titles.loss_aversion.length <= 65);
    assert.ok(meta.platforms.tiktok.caption.length <= 140);
  }
});

// ============================================================================
// SUITE 5: SCHEMA VALIDATION FUZZING & TYPE CORRUPTION IN METADATA.JSON
// ============================================================================

test('CHALLENGE 5.1: Non-object, null, and primitive fuzzing in validators', () => {
  const primitives = [null, undefined, 42, 'string', true, false, Symbol('fuzz')];

  for (const p of primitives) {
    const res1 = Packager.validateMetadata(p);
    assert.equal(res1.valid, false);
    assert.ok(res1.errors.length > 0);

    const res2 = validateMetadataSchema(p);
    assert.equal(res2.valid, false);
    assert.ok(res2.errors.length > 0);
  }
});

test('CHALLENGE 5.2: Corrupt array inputs (arrays where objects are expected)', () => {
  const arrayInputs = [[], [1, 2, 3], ['version', 'titles']];

  for (const arr of arrayInputs) {
    const res1 = Packager.validateMetadata(arr);
    assert.equal(res1.valid, false);

    const res2 = validateMetadataSchema(arr);
    assert.equal(res2.valid, false);
  }
});

test('CHALLENGE 5.3: Remediated - Validator null safety when timestamps array contains null element', () => {
  const base = Packager.generate(50, { topic: 'Fuzz Timestamps' });
  const metaWithNullTimestamp = JSON.parse(JSON.stringify(base));
  metaWithNullTimestamp.platforms.youtube_shorts.timestamps = [null];

  // Verifies that Packager.validateMetadata and validateMetadataSchema return { valid: false, errors: [...] } without throwing
  let packagerRes = null;
  let packagerError = null;
  try {
    packagerRes = Packager.validateMetadata(metaWithNullTimestamp);
  } catch (err) {
    packagerError = err;
  }

  let oracleRes = null;
  let oracleError = null;
  try {
    oracleRes = validateMetadataSchema(metaWithNullTimestamp);
  } catch (err) {
    oracleError = err;
  }

  assert.equal(packagerError, null, `Packager.validateMetadata threw an exception: ${packagerError && packagerError.message}`);
  assert.equal(oracleError, null, `validateMetadataSchema threw an exception: ${oracleError && oracleError.message}`);

  assert.equal(packagerRes.valid, false, 'Packager.validateMetadata must return valid: false for [null] timestamp');
  assert.ok(packagerRes.errors.length > 0, 'Packager.validateMetadata must report error for [null] timestamp');
  assert.ok(packagerRes.errors.some(e => e.includes('timestamps')));

  assert.equal(oracleRes.valid, false, 'validateMetadataSchema must return valid: false for [null] timestamp');
  assert.ok(oracleRes.errors.length > 0, 'validateMetadataSchema must report error for [null] timestamp');
  assert.ok(oracleRes.errors.some(e => e.includes('timestamps')));
});

test('CHALLENGE 5.4: Missing or invalid fields fuzzing matrix', () => {
  const base = Packager.generate(51, { topic: 'Matrix Fuzzing' });

  const invalidMutations = [
    { desc: 'Missing version', mutate: m => delete m.version },
    { desc: 'Wrong version string', mutate: m => m.version = 'mergen-growth/2.0' },
    { desc: 'Missing titles', mutate: m => delete m.titles },
    { desc: 'titles as string', mutate: m => m.titles = 'Not an object' },
    { desc: 'titles.curiosity_gap as number', mutate: m => m.titles.curiosity_gap = 12345 },
    { desc: 'titles.curiosity_gap > 70 chars', mutate: m => m.titles.curiosity_gap = 'A'.repeat(71) },
    { desc: 'Missing pinned_comment', mutate: m => delete m.pinned_comment },
    { desc: 'pinned_comment as whitespace', mutate: m => m.pinned_comment = '   ' },
    { desc: 'pinned_comment > 200 chars', mutate: m => m.pinned_comment = 'B'.repeat(201) },
    { desc: 'Missing platforms', mutate: m => delete m.platforms },
    { desc: 'Missing tiktok', mutate: m => delete m.platforms.tiktok },
    { desc: 'tiktok.caption > 140 chars', mutate: m => m.platforms.tiktok.caption = 'C'.repeat(141) },
    { desc: 'tiktok.hashtags missing #FYP', mutate: m => m.platforms.tiktok.hashtags = ['#Tech', '#Code', '#Tools'] },
    { desc: 'tiktok.hashtags < 3 tags', mutate: m => m.platforms.tiktok.hashtags = ['#FYP'] },
    { desc: 'Missing youtube_shorts', mutate: m => delete m.platforms.youtube_shorts },
    { desc: 'youtube_shorts.timestamps missing 00:00', mutate: m => m.platforms.youtube_shorts.timestamps = [{ time: '00:15', label: 'Hook' }] },
    { desc: 'youtube_shorts.tags < 3 tags', mutate: m => m.platforms.youtube_shorts.tags = ['ai', 'tech'] },
    { desc: 'Missing instagram_reels', mutate: m => delete m.platforms.instagram_reels },
    { desc: 'instagram_reels.hashtag_matrix missing community tier', mutate: m => m.platforms.instagram_reels.hashtag_matrix.community = [] }
  ];

  for (const tc of invalidMutations) {
    const copy = JSON.parse(JSON.stringify(base));
    tc.mutate(copy);

    const packagerCheck = Packager.validateMetadata(copy);
    assert.equal(
      packagerCheck.valid,
      false,
      `Packager.validateMetadata should reject mutation: ${tc.desc}`
    );

    const oracleCheck = validateMetadataSchema(copy);
    assert.equal(
      oracleCheck.valid,
      false,
      `validateMetadataSchema should reject mutation: ${tc.desc}`
    );
  }
});
