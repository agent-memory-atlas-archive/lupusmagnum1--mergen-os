// Business modulu P4 takip motoru, is gunu yuvarlama ve suggestions karti testleri (sahte saat)
'use strict';
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const Followups = require('../services/business/followups');
const Suggestions = require('../services/operator/suggestions');
const Settings = require('../services/core/settings-catalog');
const { store } = require('../services/business/store');

test('P4: is gunu yuvarlama ve is gunu sayimi (degisken 2 gunluk calisma takvimi)', () => {
  // Ornek: Sali (2) ve Persembe (4) calisma gunleri
  const wd = [2, 4];
  // 2026-11-23 Pazartesi -> Sali 2026-11-24
  assert.equal(Followups.nextWorkday('2026-11-23', wd), '2026-11-24');
  // 2026-11-24 Sali -> ayni gun
  assert.equal(Followups.nextWorkday('2026-11-24', wd), '2026-11-24');
  // 2026-11-25 Carsamba -> Persembe 2026-11-26
  assert.equal(Followups.nextWorkday('2026-11-25', wd), '2026-11-26');

  // 2026-11-16 (Pzt) -> 2026-11-26 (Per): 17(Sal), 19(Per), 24(Sal), 26(Per) = 4 is gunu
  assert.equal(Followups.businessDaysBetween('2026-11-16', '2026-11-26', wd), 4);
});

test('P4: her takip kurali sahte saatle dogru tetiklenir', () => {
  const now = new Date('2026-11-25T10:00:00');
  const items = Followups.evaluate({
    now,
    workdays: [1, 2, 3, 4, 5],
    deals: [
      { id: 1, account_id: 10, title: 'Hospital A', stage: 'qualified', next_step: 'Call GM', next_step_date: '2026-11-25', updated: '2026-11-24 10:00:00' },
      { id: 2, account_id: 11, title: 'Mall B', stage: 'catalog_sent', updated: '2026-11-19 10:00:00' }, // 4 is gunu
      { id: 3, account_id: 12, title: 'Tower C', stage: 'quote_sent', updated: '2026-11-15 10:00:00' }, // 10 gun
      { id: 4, account_id: 13, title: 'Old Project D', stage: 'negotiation', updated: '2026-10-30 10:00:00' }, // 26 gun -> stale
      { id: 5, account_id: 14, title: 'Won Deal E', stage: 'won', updated: '2026-09-01 10:00:00' }, // kapali -> yok
    ],
    contacts: [
      { id: 21, account_id: 10, name: 'Ali Demo', company: 'Co A', connection_state: 'connected', updated: '2026-11-20 10:00:00' },
      { id: 22, account_id: 11, name: 'Sara Demo', company: 'Co B', connection_state: 'invited', updated: '2026-11-05 10:00:00' },
    ],
    activities: [],
    quotes: [
      { id: 31, deal_id: 3, number: 'SYN-Q-2026-001', total: 12000, currency: 'USD', validity_days: 30, status: 'sent_manual', updated: '2026-10-28 10:00:00' }, // 2 gun kaldi
    ],
    priceItems: [
      { id: 41, sku: 'I-1001', verified: 0 },
    ],
  });

  const rules = new Set(items.map(i => i.rule));
  assert.ok(rules.has('next_step_due'), 'next_step_due eksik');
  assert.ok(rules.has('catalog_followup'), 'catalog_followup eksik');
  assert.ok(rules.has('quote_followup'), 'quote_followup eksik');
  assert.ok(rules.has('stale_deal'), 'stale_deal eksik');
  assert.ok(rules.has('quote_expiring'), 'quote_expiring eksik');
  assert.ok(rules.has('first_dm'), 'first_dm eksik');
  assert.ok(rules.has('invite_stale'), 'invite_stale eksik');
  assert.ok(rules.has('unverified_price'), 'unverified_price eksik');
  assert.ok(!items.some(i => i.dealId === 5), 'kapali firsat takip uretmemeli');
});

test('P4: suggestions kartlari yalniz open(...) eylemi tasir + settings business.workdays', () => {
  assert.ok(Suggestions.KINDS.includes('biz_followup'));
  assert.ok(Suggestions.KINDS.includes('biz_stale_deal'));
  assert.ok(Suggestions.KINDS.includes('biz_unverified_price'));

  const cards = Suggestions.rules({
    business: [
      { kind: 'biz_followup', rule: 'next_step_due', dealId: 7, priority: 1, title: 'Bugün: Demo', detail: 'Ara', href: '/business?tab=followups&deal=7' },
      { kind: 'biz_stale_deal', rule: 'stale_deal', dealId: 8, priority: 2, title: 'Durağan', detail: '21 gün', href: '/business?tab=deals&deal=8' },
      { kind: 'biz_unverified_price', rule: 'unverified_price', priority: 2, title: '3 fiyat', detail: 'Doğrula', href: '/business?tab=prices' },
    ],
  }, new Date('2026-11-25T10:00:00'));

  assert.equal(cards.length, 3);
  for (const c of cards) {
    assert.equal(c.action.type, 'open', 'kart eylemi yalniz open olmali');
    assert.ok(c.action.href.startsWith('/business'));
  }

  // settings-catalog business.workdays ayari
  const res = Settings.apply('business.workdays', '2,4', { via: 'hud' });
  assert.equal(res.ok, true);
  assert.equal(Settings.current(Settings.byId('business.workdays')), '2,4');

  // buildBrief calisir
  const co = store.upsertCompany({ slug: 'brief-demo', name: 'Brief Demo' });
  const brief = Followups.buildBrief(co.id, { now: new Date('2026-11-25T10:00:00') });
  assert.equal(brief.company.slug, 'brief-demo');
  assert.deepEqual(brief.workdays, [2, 4]);
});
