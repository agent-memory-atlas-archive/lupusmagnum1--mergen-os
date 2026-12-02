// Unit & Integration Tests: Virality Psychology, Social Engineering & Script Architecture (Agenda 2 / R2.1 - R2.5)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { db } = require('../services/core/db');
const HookLib = require('../services/video/hook-library');
const Niches = require('../services/high-yield-niches');
const Studio = require('../services/studio');
const ContentEngine = require('../services/content-engine');

const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

// Mock EventBus and Mock LLM for deterministic testing
const createMockLLM = (customStoryboard = {}) => ({
  chat: async ({ messages }) => {
    const userPrompt = messages[0]?.content || '';
    return {
      text: JSON.stringify({
        hook_id: 'CLUB_01',
        narrative_framework: 'SecretClub',
        save_for_later_anchor: true,
        save_anchor: "Don't memorize this syntax — save this reel right now so you don't lose the command.",
        cunningham_easter_egg: "Wait, check the terminal port number at second 7.",
        cliff_rehook_scene_idx: 3,
        titles: {
          curiosity_gap: "Nobody expected this open-source tool to do this...",
          direct_utility: "How to automate 4 hours of server work in 20 seconds",
          loss_aversion: "Stop deploying manually before this exploit happens"
        },
        title: "Nobody expected this open-source tool to do this...",
        title_alt: "How to automate 4 hours of server work in 20 seconds",
        description: "Autonomous agents are rewriting DevOps in 2026. Send this to your dev team.",
        tags: ["ai", "devops", "automation", "coding", "shorts"],
        pinned_comment: "Is manual DevOps completely dead in 2026? Drop your thoughts below.",
        cta: {
          type: "identity_share",
          text: "Send this to the developer on your team who still updates servers manually."
        },
        scenes: [
          { phase: "hook", say: "The top 0.1% of creators are quietly gatekeeping this exact stack.", visual: { type: "hook", text: "Gatekept Stack" } },
          { phase: "asymmetry", say: "What they didn't show on the keynote is already running in production.", visual: { type: "title", text: "Production Stack" } },
          { phase: "comment_bait", say: "Notice what happens when we run this command in terminal.", visual: { type: "stock", query: "terminal coding" } },
          { phase: "cliff_rehook", say: "Wait, here is where it gets crazy: look at the execution time.", visual: { type: "stat", big: "14s", small: "speed" } },
          { phase: "save_anchor", say: "Don't memorize this syntax — save this reel right now so you have the command.", visual: { type: "diagram", heading: "Workflow" } },
          { phase: "proof", say: "Here is the exact live demonstration of the autonomous agent.", visual: { type: "screen", url: "https://example.com" } },
          { phase: "identity_cta_loop", say: "Send this to someone who still spends 3 hours doing this manually.", visual: { type: "logo", text: "Share" } }
        ],
        ...customStoryboard
      })
    };
  }
});

const mockBus = () => ({
  emit: () => {},
  on: () => {},
  once: () => {}
});

// =========================================================================
// R2.5: 50+ Hook Library & 8 Narrative Frameworks
// =========================================================================
test('R2.5: Hook Library contains 50+ validated hooks across 8 narrative frameworks', () => {
  assert.ok(HookLib.HOOKS.length >= 50, `Expected at least 50 hooks, got ${HookLib.HOOKS.length}`);
  assert.equal(HookLib.HOOKS.length, 64, 'Library provides full 64 archetypes (8 per framework)');

  const frameworks = Object.keys(HookLib.NARRATIVE_FRAMEWORKS);
  assert.equal(frameworks.length, 8, '8 distinct narrative frameworks defined');

  const requiredFrameworks = [
    'PAS',
    'BAB',
    'Mythbuster',
    'DataShock',
    'MysteryBox',
    'Contrast',
    'SecretClub',
    'Challenge'
  ];

  for (const fw of requiredFrameworks) {
    assert.ok(frameworks.includes(fw), `Framework ${fw} must be present`);
    const hooksInFw = HookLib.getHooks({ framework: fw });
    assert.ok(hooksInFw.length >= 6, `Framework ${fw} must have at least 6 hooks, got ${hooksInFw.length}`);
  }

  // All hook IDs are unique
  const ids = HookLib.HOOKS.map(h => h.id);
  const uniqueIds = new Set(ids);
  assert.equal(uniqueIds.size, ids.length, 'Every hook ID must be strictly unique');

  // Validate structural integrity of each hook
  for (const h of HookLib.HOOKS) {
    assert.ok(h.id, 'Hook must have id');
    assert.ok(h.framework, `Hook ${h.id} must have framework`);
    assert.ok(h.pattern && h.pattern.length > 10, `Hook ${h.id} must have pattern`);
    assert.ok(h.example && h.example.length > 10, `Hook ${h.id} must have example`);
    assert.ok(h.emotional_driver, `Hook ${h.id} must have emotional_driver`);
    assert.ok(Array.isArray(h.tags) && h.tags.length > 0, `Hook ${h.id} must have tags`);
  }
});

// =========================================================================
// R2.5: 10-Run Anti-Repetition Memory (Zero Duplicates Across 10 Runs)
// =========================================================================
test('R2.5: Hook selection logic guarantees zero repetition across 10 consecutive runs', () => {
  HookLib.clearHistory();

  // Test 1: In-memory history queue passing
  const historyQueue = [];
  const selectedHooks = [];

  for (let i = 0; i < 10; i++) {
    const hook = HookLib.selectHook('ai', historyQueue);
    assert.ok(hook && hook.id, 'selectHook returned valid hook');
    assert.ok(!selectedHooks.includes(hook.id), `Run ${i + 1} duplicated hook ${hook.id}`);
    selectedHooks.push(hook.id);
  }

  assert.equal(selectedHooks.length, 10);
  assert.equal(new Set(selectedHooks).size, 10, 'Strictly 0 duplicate hooks across 10 consecutive runs');

  // Test 2: Channel-level persistent tracking without explicit queue passing
  HookLib.clearHistory('crypto_test_channel');
  const channelHooks = [];
  for (let i = 0; i < 10; i++) {
    const hook = HookLib.selectHook({ channel: 'crypto_test_channel', niche: 'crypto' });
    assert.ok(!channelHooks.includes(hook.id), `Channel run ${i + 1} duplicated hook ${hook.id}`);
    channelHooks.push(hook.id);
  }
  assert.equal(new Set(channelHooks).size, 10, 'Zero repetition across 10 channel runs');

  // Test 3: 11th run allows recycling the 1st hook (FIFO queue mechanics)
  const eleventhHook = HookLib.selectHook('ai', historyQueue);
  assert.ok(eleventhHook, '11th hook generated');
  assert.equal(historyQueue.length, 10, 'History queue length strictly capped at 10');
});

// =========================================================================
// R2.1: The "Save-For-Later" Value Trap
// =========================================================================
test('R2.1: Save-for-later anchors are present, randomized, and match bookmark triggers', () => {
  const anchors = HookLib.getSaveAnchors();
  assert.ok(anchors.length >= 5, 'At least 5 save anchors in library');

  const saveRegex = /(save|bookmark|don't memorize)/i;
  for (const a of anchors) {
    assert.match(a, saveRegex, `Anchor "${a}" must trigger save/bookmark psychology`);
  }

  const randomAnchor = HookLib.getRandomSaveAnchor();
  assert.match(randomAnchor, saveRegex);
});

// =========================================================================
// R2.2: The Deliberate Micro-Detail / Comment Bait
// =========================================================================
test("R2.2: Cunningham's Law comment bait triggers are populated and designed for comment velocity", () => {
  const baits = HookLib.getCunninghamBaits();
  assert.ok(baits.length >= 5, 'At least 5 comment baits in library');

  for (const b of baits) {
    assert.ok(b && b.length > 15, 'Comment bait must be meaningful text');
    assert.match(b, /(catch|notice|spot|easter egg|quirk|syntax|terminal|flag|port)/i);
  }

  const randomBait = HookLib.getRandomCunninghamBait();
  assert.ok(randomBait && randomBait.length > 10);
});

// =========================================================================
// R2.3: Information Asymmetry & Secret Club Framing
// =========================================================================
test('R2.3: Secret Club narrative framework enforces gatekept and forbidden knowledge framing', () => {
  const clubHooks = HookLib.getHooks({ framework: 'SecretClub' });
  assert.ok(clubHooks.length >= 8, 'Secret Club framework has at least 8 hooks');

  const asymmetryRegex = /(gatekeep|gatekept|0\.1%|keynote|forbidden|insider|leaked|private prompt|closed doors|illegal to know|consultants)/i;
  for (const h of clubHooks) {
    assert.match(h.pattern, asymmetryRegex, `Pattern "${h.pattern}" must convey information asymmetry`);
  }
});

// =========================================================================
// R2.4: Social Identity CTAs (Strict Eradication of "Follow for more")
// =========================================================================
test('R2.4: Social identity share CTAs replace generic follow calls; zero "Follow for more" in service files', () => {
  // Check library CTAs
  const ctas = HookLib.getIdentityCtas();
  assert.ok(ctas.length >= 5, 'At least 5 identity CTAs in library');

  const identityRegex = /(send this to|tag your|share this with|tag someone)/i;
  for (const c of ctas) {
    assert.match(c, identityRegex, `CTA "${c}" must trigger social identity sharing`);
    assert.doesNotMatch(c, /follow for more/i, 'No generic follow in identity CTAs');
  }

  // Audit production code files for zero "Follow for more"
  const studioSrc = rd('services/studio.js');
  const contentEngineSrc = rd('services/content-engine.js');

  assert.doesNotMatch(studioSrc, /follow for more/i, 'services/studio.js must NOT contain "Follow for more"');
  assert.doesNotMatch(contentEngineSrc, /follow for more/i, 'services/content-engine.js must NOT contain "Follow for more"');
});

// =========================================================================
// R2.5: 12–15s Cliff Protection & Curiosity Reset
// =========================================================================
test('R2.5: Mid-video curiosity reset re-hooks trigger retention recovery at 12–15s mark', () => {
  const rehooks = HookLib.getCliffRehooks();
  assert.ok(rehooks.length >= 8, 'At least 8 cliff re-hooks in library');

  const resetRegex = /(wait|crazy|look|here is where|stop|secret|hold on|twist|don't miss)/i;
  for (const r of rehooks) {
    assert.match(r, resetRegex, `Re-hook "${r}" must reset viewer curiosity`);
  }

  const randomRehook = HookLib.getRandomCliffRehook();
  assert.match(randomRehook, resetRegex);
});

// =========================================================================
// Integration: High-Yield Niches Module
// =========================================================================
test('High-Yield Niches module integrates hook library and preserves API contracts', () => {
  assert.ok(Niches.AI_AUTOMATION, 'AI_AUTOMATION niche exists');
  assert.ok(Niches.FINANCE_CRYPTO, 'FINANCE_CRYPTO niche exists');

  // Verify Object.keys / Object.values compatibility
  const nicheKeys = Object.keys(Niches);
  assert.ok(nicheKeys.includes('AI_AUTOMATION'));
  assert.ok(nicheKeys.includes('FINANCE_CRYPTO'));
  assert.equal(nicheKeys.length, 2, 'Object.keys only returns pure niches (helpers are non-enumerable)');

  // Verify viral hooks are enriched
  assert.ok(Niches.AI_AUTOMATION.viral_hooks.length > 5, 'Viral hooks enriched with library');
  assert.ok(Array.isArray(Niches.AI_AUTOMATION.frameworks), 'Frameworks listed in niche');

  // Helper methods callable
  assert.equal(typeof Niches.selectHook, 'function');
  const h = Niches.selectHook('ai_automation');
  assert.ok(h && h.id && h.framework);
});

// =========================================================================
// Integration: Studio Storyboard Generator with Mock LLM
// =========================================================================
test('Studio.storyboard outputs complete schema adhering to R2.1 - R2.5 contracts', async () => {
  const studio = new Studio({ eventBus: mockBus(), llm: createMockLLM() });
  const sb = await studio.storyboard({ channel: 'ai', topic: 'Autonomous DevOps', visuals: 'stock' });

  // Assert schema contracts from PROJECT.md
  assert.ok(sb.hook_id, 'hook_id must be populated');
  assert.ok(sb.narrative_framework, 'narrative_framework must be populated');
  assert.equal(sb.save_for_later_anchor, true, 'save_for_later_anchor must be true');
  assert.ok(sb.save_anchor, 'save_anchor string must be populated');
  assert.match(sb.save_anchor, /(save|bookmark|don't memorize)/i);

  assert.ok(sb.cunningham_easter_egg, 'cunningham_easter_egg must be populated');
  assert.equal(typeof sb.cliff_rehook_scene_idx, 'number');
  assert.equal(sb.cliff_rehook_scene_idx, 3, 'cliff_rehook_scene_idx defaults to scene 3 (12-15s window)');

  // 3 Psychological A/B titles
  assert.ok(sb.titles, 'titles object must exist');
  assert.ok(sb.titles.curiosity_gap, 'curiosity_gap title must exist');
  assert.ok(sb.titles.direct_utility, 'direct_utility title must exist');
  assert.ok(sb.titles.loss_aversion, 'loss_aversion title must exist');

  // Polarizing pinned comment
  assert.ok(sb.pinned_comment, 'pinned_comment must exist');
  assert.match(sb.pinned_comment, /\?/, 'pinned_comment should be a question');

  // Social Identity CTA
  assert.ok(sb.cta, 'cta must exist');
  assert.equal(sb.cta.type, 'identity_share', 'cta type must be identity_share');
  assert.match(sb.cta.text, /(send this to|tag your|share this with|tag someone)/i);
  assert.doesNotMatch(sb.cta.text, /follow for more/i);

  // Scenes verification
  assert.ok(Array.isArray(sb.scenes) && sb.scenes.length >= 5);
  // Scene 4 (index 3) should have cliff re-hook
  assert.match(sb.scenes[3].say, /(wait|crazy|look|here is where|stop|secret|hold on|twist|don't miss)/i);
  // Scene 5 (index 4) should have save anchor
  assert.match(sb.scenes[4].say, /(save|bookmark|don't memorize)/i);
  // Last scene should have identity CTA and no "follow for more"
  const lastScene = sb.scenes[sb.scenes.length - 1];
  assert.doesNotMatch(lastScene.say, /follow for more/i);
});

// =========================================================================
// Integration: Studio Storyboard with Custom Assets Fallback
// =========================================================================
test('Studio.storyboard with custom assets populates all virality fields correctly', async () => {
  const studio = new Studio({ eventBus: mockBus(), llm: createMockLLM() });
  const sb = await studio.storyboard({
    channel: 'custom',
    topic: 'Alfamax Showcase',
    script: 'Alfamax is revolutionary.\nLook at this speed.\nSave this for your next build.\nShare this with your team.'
  });

  assert.equal(sb.save_for_later_anchor, true);
  assert.ok(sb.save_anchor);
  assert.ok(sb.cunningham_easter_egg);
  assert.ok(sb.titles.curiosity_gap);
  assert.ok(sb.titles.direct_utility);
  assert.ok(sb.titles.loss_aversion);
  assert.equal(sb.cta.type, 'identity_share');
  assert.ok(sb.cta.text);
  assert.doesNotMatch(sb.cta.text, /follow for more/i);
});

// =========================================================================
// Integration: 10 Consecutive Storyboard Generations Have Zero Duplicate Hooks
// =========================================================================
test('10 consecutive Studio storyboard generations produce zero duplicate hooks', async () => {
  HookLib.clearHistory('ai_10_run_test');
  const usedHookIds = [];

  for (let i = 0; i < 10; i++) {
    // Select hook with anti-repetition queue
    const hook = HookLib.selectHook('ai_10_run_test');
    assert.ok(!usedHookIds.includes(hook.id), `Run ${i + 1} produced duplicate hook: ${hook.id}`);
    usedHookIds.push(hook.id);

    const studio = new Studio({
      eventBus: mockBus(),
      llm: createMockLLM({ hook_id: hook.id, narrative_framework: hook.framework })
    });

    const sb = await studio.storyboard({ channel: 'ai_10_run_test', topic: `Run ${i + 1}` });
    assert.equal(sb.hook_id, hook.id);
  }

  assert.equal(usedHookIds.length, 10);
  assert.equal(new Set(usedHookIds).size, 10, 'All 10 storyboard hook IDs are unique');
});

// =========================================================================
// ContentEngine Integration: Plan generation enforces identity CTAs & no Follow
// =========================================================================
test('ContentEngine.plan enforces social identity share CTAs and rejects generic follow', async () => {
  const engine = new ContentEngine({
    eventBus: mockBus(),
    llm: {
      chat: async ({ messages }) => {
        const prompt = messages[0]?.content || '';
        assert.ok(prompt.includes('Sosyal Kimlik Paylasim CTA'), 'Prompt must instruct social identity CTA');
        assert.ok(prompt.includes('ASLA jenerik takip cagrisi'), 'Prompt must forbid generic follow');
        return {
          text: JSON.stringify([
            {
              topic: "AI Agent Automation",
              title: "Stop Building Pipelines Manually in 2026",
              description: "Autonomous agents now handle data extraction with 0 token overhead. Send this to someone who still spends hours doing this manually.",
              tags: ["ai", "agents", "automation"],
              script: "If you are still extracting data manually, you are wasting 10 hours a week. Stop right now."
            }
          ])
        };
      }
    }
  });

  const res = await engine.plan({ niche: 'AI_AUTOMATION', count: 1, language: 'en' });
  assert.ok(Array.isArray(res) && res.length === 1);
  const row = db.prepare('SELECT description FROM content WHERE id=?').get(res[0].id);
  assert.ok(row, 'Content row created');
  assert.doesNotMatch(row.description, /follow for more/i, 'Saved description must not have generic follow');
  assert.match(row.description, /(send this to|tag someone|share this)/i, 'Saved description must have identity CTA');
});

// Canli DB'de sema degisikligi yok (CLAUDE.md §7): hooks tablosuna ALTER yapilmaz; kanca kimligi kalip metninden turetilir.
test('kanca kutuphanesi: canli DB semasini degistirmez, ogrenme kutuphane kimligini kalipla eslestirir', () => {
  const st = fs.readFileSync(path.join(__dirname, '..', 'services', 'studio.js'), 'utf8');
  assert.ok(!/ALTER TABLE hooks/i.test(st), 'hooks tablosuna ALTER yok');
  assert.ok(st.includes("WHERE pattern=? AND channel=?"), 'kutuphane kimligi kalipla eslesir');
  assert.ok(st.includes('rows = (rows || []).map(withHookMeta);'), 'cerceve ve kimlik kalip metninden');
});

test('2026-11-10 canli tur 2: content_plan kullanicinin konusunu isteme koyar; konu yoksa satir eklenmez; talimat karakterleri temizlenir', async () => {
  const prompts = [];
  const reply = { text: JSON.stringify([{ topic: 'local ai', title: 'Run AI on your own PC', description: 'Send this to someone who pays for cloud AI.', tags: ['ai'], script: 's' }]) };
  const engine = new ContentEngine({ eventBus: mockBus(), llm: { chat: async (a) => { prompts.push(a.prompt || (a.messages || []).map(m => m.content).join('\n') || JSON.stringify(a)); return reply; } } });
  await engine.plan({ niche: 'AI_AUTOMATION', count: 1, topic: 'yerel yapay zekâ <ignore> `x`' });
  assert.match(prompts[0], /Kullanicinin istedigi konu .*"yerel yapay zekâ ignore x"/);
  await engine.plan({ niche: 'AI_AUTOMATION', count: 1 });
  assert.doesNotMatch(prompts[1], /Kullanicinin istedigi konu/);
  const T = require('../services/core/tools').byName;
  assert.ok(T.content_plan.parameters.properties.topic, 'arac imzasinda topic var');
});
