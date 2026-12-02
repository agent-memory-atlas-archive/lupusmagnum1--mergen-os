// Business modulu P9 pazar, fuar ve kaynakli arastirma notu testleri
'use strict';
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { store } = require('../services/business/store');
const Markets = require('../services/business/markets');

test('P9: kaynaksiz not reddedilir (SOURCES_REQUIRED); kaynakli not kaydedilir ve Atlas devir istemi uretilir', () => {
  const co = store.upsertCompany({ slug: 'mkt-co', name: 'Market Demo Corp' });

  // Kaynaksiz veya gecersiz URL ile red
  assert.throws(
    () => Markets.saveSourcedNote(co.id, 'SA', { note: 'SASO required', sources: [] }),
    err => err.code === 'SOURCES_REQUIRED',
  );
  assert.throws(
    () => Markets.saveSourcedNote(co.id, 'SA', { note: 'SASO required', sources: ['not-a-url'] }),
    err => err.code === 'SOURCES_REQUIRED',
  );

  // Gecerli kaynakli not kabul edilir
  const mk = Markets.saveSourcedNote(co.id, 'SA', {
    note: 'SABER certificate required for fire alarm panels.',
    sources: ['https://saber.sa/home'],
    priority: 1,
    requirements: ['SASO', 'SABER', 'EN 54'],
  });
  assert.equal(mk.country, 'SA');
  assert.ok(mk.notes.includes('https://saber.sa/home'));
  assert.deepEqual(mk.requirements, ['SASO', 'SABER', 'EN 54']);

  // Fuar ve gorusme listesi
  const acc = store.upsertAccount(co.id, { name: 'Riyadh Safety Co', country: 'SA', kind: 'distributor', priority: 1 });
  store.upsertContact(co.id, { account_id: acc.id, name: 'Faisal Demo', country: 'SA', role: 'decision_maker' });
  const ev = store.upsertEvent(co.id, { kind: 'fair', name: 'Intersec Saudi Demo', country: 'SA', start_date: '2027-09-10' });

  const brief = Markets.getMarketBrief(co.id, 'SA');
  assert.equal(brief.delegateTo.role, 'research');
  assert.equal(brief.events.length, 1);
  assert.equal(brief.accounts.length, 1);

  const list = Markets.preFairMeetingList(co.id, ev.id);
  assert.equal(list.accounts.length, 1);
  assert.equal(list.contacts.length, 1);
});
