// Business modulu P8 raporlama, CSV ve revenue/goals export kanali testleri
'use strict';
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { store } = require('../services/business/store');
const Reports = require('../services/business/reports');
const Goals = require('../services/revenue/goals');

test('P8: pipeline raporu huni, ulke dagilimi, donusum orani ve agirlikli deger hesaplar', () => {
  const co = store.upsertCompany({ slug: 'rep-co', name: 'Report Corp' });
  const a1 = store.upsertAccount(co.id, { name: 'Buyer IQ', country: 'IQ', kind: 'contractor' });
  const a2 = store.upsertAccount(co.id, { name: 'Buyer LY', country: 'LY', kind: 'distributor' });
  store.upsertContact(co.id, { account_id: a1.id, name: 'C1', connection_state: 'replied' });
  store.upsertContact(co.id, { account_id: a2.id, name: 'C2', connection_state: 'invited' });

  const d1 = store.upsertDeal(co.id, { account_id: a1.id, title: 'Hospital 1', country: 'IQ', stage: 'quote_sent', amount: 10000, currency: 'USD', probability: 50 });
  const d2 = store.upsertDeal(co.id, { account_id: a2.id, title: 'Dist Deal', country: 'LY', stage: 'won', amount: 25000, currency: 'USD', won_at: '2026-11-15 10:00:00' });
  const d3 = store.upsertDeal(co.id, { account_id: a1.id, title: 'Lost Bid', country: 'IQ', stage: 'lost', amount: 8000, currency: 'USD', lost_reason: 'price' });
  store.logActivity(co.id, { deal_id: d1.id, kind: 'quote_sent', text: 'Sent quote' });

  const rep = Reports.generateReport(co.id, { period: '30d', now: new Date('2026-11-21T12:00:00') });
  assert.equal(rep.totals.deals, 3);
  assert.equal(rep.totals.won, 1);
  assert.equal(rep.totals.lost, 1);
  assert.equal(rep.conversion.winRatePct, 50);
  assert.equal(rep.conversion.replyRatePct, 50);
  assert.equal(rep.pipelineValue.USD.unweighted, 10000);
  assert.equal(rep.pipelineValue.USD.weighted, 5000);
  assert.equal(rep.lostReasons.price, 1);
  assert.equal(rep.byCountry.IQ.deals, 2);
  assert.equal(rep.activities.quote_sent, 1);

  const csv = Reports.exportDealsCsv(co.id);
  assert.match(csv, /^id,title,stage,amount/);
  assert.ok(csv.includes('Hospital 1'));

  // revenue/goals export kanali (salt-okunur besleme)
  assert.equal(Goals.CHANNELS.export, 'Export / B2B');
  assert.equal(Goals.channelOf('export'), 'export');
  const wonRows = Reports.wonExportRows('2026-11-01 00:00:00', '2026-12-01 00:00:00');
  assert.equal(wonRows.length, 1);
  assert.equal(wonRows[0].amount, 25000);
  assert.equal(wonRows[0].source, 'export');
  assert.ok(d2.id > 0 && d3.id > 0);
});

test('v2: 5 hazir rapor taslagi (REPORT_TEMPLATES + generateTemplateReport) calisir', () => {
  const co = store.upsertCompany({ slug: 'tpl-co', name: 'Template Corp' });
  const a1 = store.upsertAccount(co.id, { name: 'Iraq Hospital', country: 'IQ', kind: 'contractor' });
  store.upsertContact(co.id, { account_id: a1.id, name: 'Ali Hassan', connection_state: 'replied' });
  store.upsertDeal(co.id, { account_id: a1.id, title: 'Basra Project', country: 'IQ', stage: 'quote_sent', amount: 15000, currency: 'USD', probability: 60 });
  store.upsertProduct(co.id, { sku: 'TPL-01', family: 'illuminators', name_en: 'Test Lamp' });

  assert.equal(Reports.REPORT_TEMPLATES.length, 5);
  for (const tpl of Reports.REPORT_TEMPLATES) {
    const out = Reports.generateTemplateReport(co.id, tpl.id, { period: '30d', country: 'IQ', now: new Date('2026-11-21T12:00:00') });
    assert.equal(out.ok, true, `template ${tpl.id} ok olmali`);
    assert.equal(out.template.id, tpl.id);
    assert.ok(typeof out.markdown === 'string' && out.markdown.length > 40, `template ${tpl.id} markdown uretmeli`);
    assert.ok(out.markdown.includes('Template Corp'));
  }

  assert.throws(() => Reports.generateTemplateReport(co.id, 'nonexistent_tpl'), /unknown report template/);

  // v2.1: English HTML print rendering
  const enRep = Reports.generateTemplateReport(co.id, 'weekly_executive', { period: '30d', lang: 'en', now: new Date('2026-11-21T12:00:00') });
  assert.ok(enRep.markdown.includes('Weekly Export & Sales Summary'));
  const html = Reports.renderReportPrintHtml(enRep);
  assert.match(html, /<!doctype html>/i);
  assert.ok(html.includes('Print / Save as PDF'));
  assert.ok(html.includes('Template Corp'));
});
