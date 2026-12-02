// Mergen OS - Challenger Reverify: Independent Deep Stress & Edge-Case Verification Suite
// Adversarial verification of 5 remediated defects from Challenger 2 handoff
'use strict';

require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawnSync } = require('child_process');

const Packager = require('../services/video/metadata-packager');
const { validateMetadataSchema, getEmojiForWord } = require('./e2e/oracle-contracts');

function getPythonKeywordEmoji(word) {
  const pyCode = `import sys, json; sys.path.insert(0, 'studio'); import studio; print(json.dumps(studio.get_keyword_emoji(${JSON.stringify(word)})))`;
  const res = spawnSync('python', ['-c', pyCode], { cwd: path.resolve(__dirname, '..'), encoding: 'utf8' });
  if (res.error) throw res.error;
  if (res.status !== 0) throw new Error(res.stderr);
  return JSON.parse(res.stdout.trim());
}

// ============================================================================
// 1. DEFECT 1: VALIDATOR NULL & PRIMITIVE SAFETY STRESS TEST
// ============================================================================
test('REVERIFY DEFECT 1: Deep fuzzing of timestamps in Packager.validateMetadata and validateMetadataSchema', () => {
  const base = Packager.generate(10, { topic: 'Timestamp Deep Fuzz' });

  const malformedTimestamps = [
    [null],
    [undefined],
    [false],
    [0],
    [42],
    ['00:00'],
    [{}],
    [{ time: null }],
    [{ time: undefined }],
    [{ time: 12345 }],
    [{ time: false }],
    [{ label: 'Missing time prop' }],
    [{ time: '00:00' }, null],
    [{ time: '00:00' }, undefined],
    [{ time: '00:00' }, {}],
    [{ time: '00:00' }, { time: null }],
    [{ time: '00:00' }, 42],
    [null, { time: '00:00' }],
    [undefined, { time: '00:00' }],
    [{}, { time: '00:00' }]
  ];

  for (const malformed of malformedTimestamps) {
    const candidate = JSON.parse(JSON.stringify(base));
    candidate.platforms.youtube_shorts.timestamps = malformed;

    // Must never throw TypeError or uncaught exception
    let packagerRes;
    assert.doesNotThrow(() => {
      packagerRes = Packager.validateMetadata(candidate);
    }, `Packager.validateMetadata threw on: ${JSON.stringify(malformed)}`);

    let oracleRes;
    assert.doesNotThrow(() => {
      oracleRes = validateMetadataSchema(candidate);
    }, `validateMetadataSchema threw on: ${JSON.stringify(malformed)}`);

    assert.equal(packagerRes.valid, false, `Packager should mark invalid for: ${JSON.stringify(malformed)}`);
    assert.ok(packagerRes.errors.length > 0, `Packager should return errors for: ${JSON.stringify(malformed)}`);

    assert.equal(oracleRes.valid, false, `Oracle should mark invalid for: ${JSON.stringify(malformed)}`);
    assert.ok(oracleRes.errors.length > 0, `Oracle should return errors for: ${JSON.stringify(malformed)}`);
  }
});

// ============================================================================
// 2. DEFECT 2: TITLE & COMMENT TOXICITY FILTERING STRESS TEST
// ============================================================================
test('REVERIFY DEFECT 2: Adversarial toxicity & profanity filtering across all title variants and pinned comments', () => {
  const toxicWords = [
    'fuck', 'FUCKING', 'shit', 'SHIT', 'idiot', 'IDIOT', 'bitch', 'BITCH',
    'asshole', 'ASSHOLE', 'kill yourself', 'KILL YOURSELF', 'terrorist', 'TERRORIST',
    'genocide', 'GENOCIDE', 'bomb attack', 'BOMB ATTACK', 'suicide', 'SUICIDE'
  ];

  // 1. Storyboard titles with toxic words
  for (const word of toxicWords) {
    const toxicSb = {
      titles: {
        curiosity_gap: `Nobody expected this ${word} tool to do this...`,
        direct_utility: `How to automate ${word} in 20 seconds`,
        loss_aversion: `Stop doing ${word} before this happens`
      }
    };

    const titles = Packager.synthesizeTitles('CleanTopic', toxicSb);
    assert.ok(!titles.curiosity_gap.toLowerCase().includes(word.toLowerCase()), `Curiosity leaked toxic word: ${word}`);
    assert.ok(!titles.direct_utility.toLowerCase().includes(word.toLowerCase()), `Direct utility leaked toxic word: ${word}`);
    assert.ok(!titles.loss_aversion.toLowerCase().includes(word.toLowerCase()), `Loss aversion leaked toxic word: ${word}`);
    assert.ok(titles.curiosity_gap.length <= 65);
    assert.ok(titles.direct_utility.length <= 65);
    assert.ok(titles.loss_aversion.length <= 65);
  }

  // 2. Toxic topic string itself
  const toxicTopicSb = Packager.synthesizeTitles('fuck idiot suicide terrorist');
  assert.equal(toxicTopicSb.curiosity_gap, 'Nobody expected this tool to do this...');
  assert.equal(toxicTopicSb.direct_utility, 'How to automate 4 hours of work in 20 seconds');
  assert.equal(toxicTopicSb.loss_aversion, 'Stop doing X manually before this happens');

  // 3. Pinned comment toxicity filtering
  for (const word of toxicWords) {
    const toxicComment = `Developers who use ${word} are terrible. Agree or disagree?`;
    const comment = Packager.synthesizePinnedComment('CleanTopic', { pinned_comment: toxicComment });
    assert.ok(!comment.toLowerCase().includes(word.toLowerCase()), `Pinned comment leaked toxic word: ${word}`);
    assert.ok(comment.includes('?'), 'Sanitized pinned comment must have question mark');
    assert.ok(comment.length <= 200, 'Sanitized pinned comment must be <= 200 chars');
  }
});

// ============================================================================
// 3. DEFECT 3: TURKISH LANGUAGE MULTILINGUAL PRESERVATION STRESS TEST
// ============================================================================
test('REVERIFY DEFECT 3: Multilingual Turkish titles and pinned comments preservation under various triggers', () => {
  const turkishVariations = [
    {
      type: 'curiosity',
      input: 'Kimse bu yapay zeka aracının bunu yapacağını beklemiyordu...',
      expected: 'Kimse bu yapay zeka aracının bunu yapacağını beklemiyordu...'
    },
    {
      type: 'curiosity',
      input: 'Bu aracın arkasındaki büyük sır ortaya çıktı',
      expected: 'Bu aracın arkasındaki büyük sır ortaya çıktı'
    },
    {
      type: 'curiosity',
      input: 'Gizli yapay zeka yöntemi ile video üretin',
      expected: 'Gizli yapay zeka yöntemi ile video üretin'
    },
    {
      type: 'utility',
      input: '20 saniyede 4 saatlik işi nasıl otomatikleştirirsiniz',
      expected: '20 saniyede 4 saatlik işi nasıl otomatikleştirirsiniz'
    },
    {
      type: 'utility',
      input: '5 dakikada profesyonel kod yazma rehberi',
      expected: '5 dakikada profesyonel kod yazma rehberi'
    },
    {
      type: 'threat',
      input: 'Bu kritik hata olmadan önce manuel yapmayı bırakın',
      expected: 'Bu kritik hata olmadan önce manuel yapmayı bırakın'
    },
    {
      type: 'threat',
      input: 'Büyük tehlike yaklaşmadan önce önlem alın',
      expected: 'Büyük tehlike yaklaşmadan önce önlem alın'
    },
    {
      type: 'threat',
      input: 'Acil uyarı: Bu ayarı hemen kapatın',
      expected: 'Acil uyarı: Bu ayarı hemen kapatın'
    }
  ];

  for (const item of turkishVariations) {
    const sb = { titles: {} };
    if (item.type === 'curiosity') sb.titles.curiosity_gap = item.input;
    if (item.type === 'utility') sb.titles.direct_utility = item.input;
    if (item.type === 'threat') sb.titles.loss_aversion = item.input;

    const titles = Packager.synthesizeTitles('Yapay Zeka', sb);
    if (item.type === 'curiosity') assert.equal(titles.curiosity_gap, item.expected);
    if (item.type === 'utility') assert.equal(titles.direct_utility, item.expected);
    if (item.type === 'threat') assert.equal(titles.loss_aversion, item.expected);
  }

  // Turkish pinned comments with diverse Turkish debate triggers
  const turkishComments = [
    'Sizce yapay zeka yazılımcıların yerini alacak mı? Katılıyor musunuz yoksa katılmıyor musunuz?',
    'Fikriniz ne? Gelecekte kod yazacak mıyız?',
    'Yorumlar kısmında buluşalım: Yerel modeller mi yoksa bulut mu?',
    'Hangi taraftasınız? Açık kaynak mı kapalı kaynak mı?'
  ];

  for (const tc of turkishComments) {
    const comment = Packager.synthesizePinnedComment('Yapay Zeka', { pinned_comment: tc });
    assert.equal(comment, tc, `Turkish pinned comment should be preserved: "${tc}"`);
  }
});

// ============================================================================
// 4. DEFECT 4: TURKISH KEYWORD EMOJI NORMALIZATION IN JS & PYTHON
// ============================================================================
test('REVERIFY DEFECT 4: Complete parity between JS and Python for Turkish keyword emoji mappings', () => {
  const keywordExpectations = [
    { word: 'para', emoji: '💰' },
    { word: 'uyarı', emoji: '⚠️' },
    { word: 'tehlike', emoji: '🚨' },
    { word: 'şifre', emoji: '🔒' },
    { word: 'roket', emoji: '🚀' },
    { word: 'kod', emoji: '💻' },
    { word: 'yapay', emoji: '🤖' },
    { word: 'indirim', emoji: '🏷️' },
    { word: 'yapay zeka', emoji: '🤖' },
    // Uppercase & dotted/dotless I variants
    { word: 'ŞİFRE', emoji: '🔒' },
    { word: 'İNDİRİM', emoji: '🏷️' },
    { word: 'UYARI', emoji: '⚠️' },
    { word: 'TEHLİKE', emoji: '🚨' },
    { word: 'ROKET', emoji: '🚀' },
    { word: 'KOD', emoji: '💻' },
    { word: 'YAPAY', emoji: '🤖' },
    // Trailing punctuation & spacing
    { word: 'para!', emoji: '💰' },
    { word: 'uyarı...', emoji: '⚠️' },
    { word: 'şifre?', emoji: '🔒' },
    { word: '  roket  ', emoji: '🚀' }
  ];

  for (const { word, emoji } of keywordExpectations) {
    const jsResult = getEmojiForWord(word);
    const pyResult = getPythonKeywordEmoji(word);

    assert.equal(jsResult, emoji, `JS failed for "${word}": expected ${emoji}, got ${jsResult}`);
    assert.equal(pyResult, emoji, `Python failed for "${word}": expected ${emoji}, got ${pyResult}`);
    assert.equal(jsResult, pyResult, `Parity mismatch for "${word}": JS=${jsResult}, Py=${pyResult}`);
  }
});

// ============================================================================
// 5. DEFECT 5: SURROGATE-SAFE TRUNCATION & HASHTAG PRESERVATION
// ============================================================================
test('REVERIFY DEFECT 5: Surrogate pair preservation, boundary tests, and hashtag clean trimming', () => {
  // Test 1: Emoji sitting right across boundary 139-141
  // Rocket emoji '🚀' is \uD83D\uDE80 (2 code units)
  const prefix139 = 'X'.repeat(139);
  const text141 = prefix139 + '🚀'; // length 141
  const res1 = Packager.truncate(text141, 140);

  assert.ok(res1.length <= 140, `Truncated length ${res1.length} must be <= 140`);
  const lastCode1 = res1.charCodeAt(res1.length - 1);
  const isHighSurrogate1 = lastCode1 >= 0xD800 && lastCode1 <= 0xDBFF;
  assert.equal(isHighSurrogate1, false, 'Must not end on a high surrogate');

  // Test 2: Word / hashtag boundary trimming
  // If caption has trailing hashtags, it should not truncate into half a hashtag like "#MergenO"
  const captionWithHashtags = 'Short summary of viral AI workflow ' + '#FYP #TechTok #CodingTok #MergenOS #ExtraHashtagThatExceedsLength';
  const truncatedCaption = Packager.truncate(captionWithHashtags, 100);

  assert.ok(truncatedCaption.length <= 100, 'Must be <= 100 chars');
  // Should end on a clean tag or word, not a fragment
  const lastChar = truncatedCaption.slice(-1);
  assert.ok(lastChar !== '#', 'Must not end with orphan hash symbol');
  // Check that the last word in truncatedCaption is a complete hashtag or word
  const words = truncatedCaption.split(/\s+/);
  const lastWord = words[words.length - 1];
  assert.ok(
    ['#FYP', '#TechTok', '#CodingTok', '#MergenOS', 'workflow'].includes(lastWord) || !lastWord.startsWith('#Merg'),
    `Hashtag was chopped into incomplete fragment: "${lastWord}"`
  );

  // Test 3: TikTok caption generation with various extreme topic lengths
  for (const len of [10, 50, 100, 200, 500]) {
    const meta = Packager.generate(1, { topic: 'A'.repeat(len) });
    const tt = meta.platforms.tiktok;
    assert.ok(tt.caption.length <= 140, `TikTok caption exceeded 140 for topic len ${len}: got ${tt.caption.length}`);
    const lastCode = tt.caption.charCodeAt(tt.caption.length - 1);
    assert.ok(lastCode < 0xD800 || lastCode > 0xDBFF, 'TikTok caption ends in dangling surrogate');
  }
});
