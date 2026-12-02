// Business modulu P4 pipeline ve skorlama testleri
'use strict';
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const Pipeline = require('../services/business/pipeline');

test('P4: asama gecisleri, distribütor yan dali ve eski CRM eslemesi', () => {
  assert.equal(Pipeline.canTransition('lead', 'contacted').ok, true);
  assert.equal(Pipeline.canTransition('qualified', 'questionnaire_sent').ok, true);
  assert.equal(Pipeline.canTransition('agreement_draft', 'partner').ok, true);
  assert.equal(Pipeline.canTransition('negotiation', 'qualified').ok, true); // geri adim serbest
  assert.equal(Pipeline.canTransition('lead', 'disqualified').ok, true);
  assert.equal(Pipeline.canTransition('lead', 'bogus_stage').ok, false);

  assert.equal(Pipeline.toLegacyStage('partner'), 'won');
  assert.equal(Pipeline.toLegacyStage('questionnaire_sent'), 'negotiating');
  assert.equal(Pipeline.toLegacyStage('disqualified'), 'lost');
  assert.equal(Pipeline.isClosedStage('won'), true);
  assert.equal(Pipeline.isClosedStage('negotiation'), false);
});

test('P4: lead skoru 0-100 araliginda ve aciklamali doner', () => {
  const high = Pipeline.scoreLead({
    account: { priority: 1, kind: 'distributor', segment: 'hospital' },
    contact: { role: 'decision_maker' },
    market: { priority: 1 },
    lastActivityDays: 2,
  });
  assert.equal(high.score, 100);
  assert.ok(high.reasons.length >= 5);

  const low = Pipeline.scoreLead({
    account: { priority: 3, kind: 'prospect', segment: 'other' },
    contact: { role: 'influencer' },
    lastActivityDays: 45,
  });
  assert.ok(low.score < 30 && low.score >= 0);
  assert.ok(high.score > low.score);
});
