// Business modulu P5 taslak motoru testleri (sahte LLM; gercek ag/gonderme YOK)
'use strict';
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('../services/core/db');
const { store } = require('../services/business/store');
const Drafts = require('../services/business/drafts');

const fakeLlm = text => ({
  calls: [],
  async chat(req) {
    this.calls.push(req);
    return { text, model: 'fake-test-model', tokens: 42 };
  },
});

test('P5: invite_note <=300 karakter sert sinir ve cok dilli taslaklar (en/tr/ar/fr/ru)', async () => {
  const co = store.upsertCompany({
    slug: 'draft-co',
    name: 'Synth Safety',
    email_public: 'export@synth.example',
    phone_public: '+90 212 555 0100',
    usp: ['EN 54 certified', '60+ hospital projects'],
  });
  const acc = store.upsertAccount(co.id, { name: 'Gulf MEP', country: 'IQ', kind: 'contractor', segment: 'hospital' });
  const ct = store.upsertContact(co.id, { account_id: acc.id, name: 'Omar Demo', title: 'Director', lang: 'ar' });

  // 420 karakterlik davet notu -> 300 karakter sinirina kirpilir
  const longText = 'Hello Omar, we are Synth Safety, EN 54 certified manufacturer with 60+ hospital projects. '.repeat(5);
  const llm = fakeLlm(longText);
  const r = await Drafts.generateDraft(co.id, { kind: 'invite_note', contact_id: ct.id, lang: 'en' }, { llm });
  assert.equal(r.ok, true);
  assert.ok(r.draft.body.length <= 300, 'invite_note 300 karakteri asmamali: ' + r.draft.body.length);
  assert.equal(r.draft.status, 'draft');

  // Arapca RTL bayragi ve diger diller
  for (const lang of ['tr', 'ar', 'fr', 'ru']) {
    const r2 = await Drafts.generateDraft(co.id, { kind: 'dm', contact_id: ct.id, lang }, { llm: fakeLlm('Synth Safety EN 54 info.') });
    assert.equal(r2.ok, true);
    assert.equal(r2.draft.lang, lang);
    assert.equal(r2.rtl, lang === 'ar');
  }
});

test('P5: kisisel telefon/e-posta sizintisi, yasak ifade ve kayitsiz rakam reddedilir', async () => {
  const co = store.upsertCompany({
    slug: 'filter-co',
    name: 'Filter Corp',
    email_public: 'info@filter.example',
    phone_public: '+90 212 555 0199',
    usp: ['60+ hospitals'],
  });

  // 1. Kisisel e-posta sizintisi -> red
  const badEmail = await Drafts.generateDraft(co.id, { kind: 'dm', lang: 'en' }, {
    llm: fakeLlm('Contact me at personal.name@gmail.example for details.'),
  });
  assert.equal(badEmail.ok, false);
  assert.equal(badEmail.blocked, true);
  assert.ok(badEmail.reasons.some(r => r.startsWith('PERSONAL_EMAIL_LEAK')));

  // 2. Kisisel telefon sizintisi -> red
  const badPhone = await Drafts.generateDraft(co.id, { kind: 'dm', lang: 'en' }, {
    llm: fakeLlm('Call my mobile +90 532 999 88 77 anytime.'),
  });
  assert.equal(badPhone.ok, false);
  assert.ok(badPhone.reasons.includes('PERSONAL_PHONE_LEAK'));

  // 3. Kamuya acik firma e-posta/telefonu -> kabul
  const okPub = await Drafts.generateDraft(co.id, { kind: 'dm', lang: 'en' }, {
    llm: fakeLlm('Reach Filter Corp at info@filter.example or +90 212 555 0199. 60+ hospitals trust us.'),
  });
  assert.equal(okPub.ok, true);

  // 4. Kayitli olmayan rakam/iddia (950 hospitals) -> red
  const badClaim = await Drafts.generateDraft(co.id, { kind: 'dm', lang: 'en' }, {
    llm: fakeLlm('We delivered 950 hospital projects worldwide.'),
  });
  assert.equal(badClaim.ok, false);
  assert.ok(badClaim.reasons.some(r => r.startsWith('UNREGISTERED_CLAIM:950')));

  // 5. Yasak ifade ("cheapest") -> red
  const badPhrase = await Drafts.generateDraft(co.id, { kind: 'dm', lang: 'en' }, {
    llm: fakeLlm('We offer the cheapest fire detectors.'),
  });
  assert.equal(badPhrase.ok, false);
  assert.ok(badPhrase.reasons.includes('FORBIDDEN_PHRASE'));
});

test('P5: LinkedIn sirket postu social_drafts tablosuna yazilir + kill switch engeli', async () => {
  const co = store.upsertCompany({ slug: 'post-co', name: 'Post Corp', usp: ['EN 54'] });
  const r = await Drafts.generateDraft(co.id, { kind: 'post', lang: 'en', topic: 'Hospital fire safety' }, {
    llm: fakeLlm('Hospital fire safety with EN 54 certified detectors from Post Corp.'),
  });
  assert.equal(r.ok, true);
  assert.ok(r.social_draft_id > 0);
  const sdRow = db.prepare('SELECT * FROM social_drafts WHERE id=?').get(r.social_draft_id);
  assert.equal(sdRow.platform, 'linkedin');
  assert.equal(sdRow.status, 'draft');
  assert.equal(r.draft.social_draft_id, r.social_draft_id);

  // Kill switch acikken taslak uretimi reddedilir
  await assert.rejects(
    () => Drafts.generateDraft(co.id, { kind: 'dm', lang: 'en' }, { llm: fakeLlm('Hi'), guard: { killed: () => true } }),
    /KILL_SWITCH_ACTIVE/,
  );
});
