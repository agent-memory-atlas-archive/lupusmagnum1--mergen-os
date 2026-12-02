// Business modulu P1 depo katmani testleri (gecici DB, sahte veri)
'use strict';
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('../services/core/db');
const Business = require('../services/business');

const { store, ALL_STAGES, LEGACY_STAGE_MAP, toLegacyStage } = Business;

test('P1: tum biz_* tablolari olusur ve crm_contacts semasi bozulmaz', () => {
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'biz_%'").all().map(r => r.name);
  const expected = [
    'biz_companies', 'biz_product_families', 'biz_products', 'biz_certificates',
    'biz_price_lists', 'biz_price_items', 'biz_accounts', 'biz_contact_links',
    'biz_deals', 'biz_activity_meta', 'biz_drafts', 'biz_quotes', 'biz_events', 'biz_markets',
  ];
  for (const t of expected) assert.ok(tables.includes(t), 'eksik tablo: ' + t);

  const crmCols = db.prepare('PRAGMA table_info(crm_contacts)').all().map(c => c.name);
  assert.deepEqual(crmCols, ['id', 'name', 'company', 'email', 'phone', 'source', 'stage', 'value', 'notes', 'next_action', 'next_date', 'ts', 'updated']);
});

test('P1: firma, urun ailesi, urun, sertifika ve fiyat listesi CRUD + UNIQUE', () => {
  const c1 = store.upsertCompany({
    slug: 'demo-fire',
    name: 'Demo Fire Systems',
    hq_country: 'tr',
    usp: ['EN 54 certified', '60+ hospitals'],
    target_markets: ['IQ', 'LY'],
  });
  assert.equal(c1.slug, 'demo-fire');
  assert.equal(c1.hq_country, 'TR');
  assert.deepEqual(c1.usp, ['EN 54 certified', '60+ hospitals']);

  // Ayni slug upsert gunceller, yeni satir acmaz
  const c1b = store.upsertCompany({ slug: 'demo-fire', name: 'Demo Fire Systems Ltd' });
  assert.equal(c1b.id, c1.id);
  assert.equal(c1b.name, 'Demo Fire Systems Ltd');

  // Dogrudan UNIQUE ihlali veritabani tarafindan reddedilir
  assert.throws(() => {
    db.prepare("INSERT INTO biz_companies(slug,name) VALUES ('demo-fire','Dup')").run();
  });

  const fam = store.upsertFamily(c1.id, { code: 'fire_addr', name_en: 'Addressable Fire' });
  assert.equal(fam.code, 'FIRE_ADDR');

  const p1 = store.upsertProduct(c1.id, { family_id: fam.id, sku: 'X-1001', name_en: 'Optical Detector', standards: ['EN 54-7'] });
  assert.equal(p1.sku, 'X-1001');
  assert.deepEqual(p1.standards, ['EN 54-7']);
  assert.throws(() => {
    db.prepare('INSERT INTO biz_products(company_id,sku) VALUES (?,?)').run(c1.id, 'X-1001');
  });

  const cert = store.addCertificate(c1.id, { standard: 'EN 54-7', product_skus: ['X-1001'], file_path: '/fake/en54-7.pdf' });
  assert.equal(cert.verified, 0);
  const certV = store.verifyCertificate(cert.id, true);
  assert.equal(certV.verified, 1);

  const pl = store.addPriceList(c1.id, { name: '2026 Export List', currency: 'usd', file_path: '/fake/prices.pdf' });
  assert.equal(pl.verified, 0);
  assert.equal(pl.currency, 'USD');
  const item = store.addPriceItem(c1.id, pl.id, { sku: 'X-1001', amount: 18.5, currency: 'USD', moq: 50 });
  assert.equal(item.verified, 0);
  const itemV = store.verifyPriceItem(item.id, true);
  assert.equal(itemV.verified, 1);
});

test('P1: hesap, crm_contacts bagli kisi, tekillestirme, firsat ve eski asama eslemesi', () => {
  const co = store.upsertCompany({ slug: 'acme-b2b', name: 'Acme B2B' });
  const acc = store.upsertAccount(co.id, { name: 'Northwind Engineering', country: 'iq', kind: 'contractor', segment: 'hospital', priority: 1 });
  assert.equal(acc.country, 'IQ');
  assert.throws(() => {
    db.prepare('INSERT INTO biz_accounts(company_id,name,country) VALUES (?,?,?)').run(co.id, 'Northwind Engineering', 'IQ');
  });

  const ct = store.upsertContact(co.id, {
    account_id: acc.id,
    name: 'Samir Al-Mansoor',
    title: 'Procurement Director',
    email: 'samir@northwind.example',
    linkedin_url: 'https://linkedin.com/in/samir-demo/',
    lang: 'en',
    role: 'decision_maker',
    connection_state: 'invited',
  });
  assert.ok(ct.id > 0);
  assert.equal(ct.company, 'Northwind Engineering');
  assert.equal(ct.stage, 'lead');

  // crm_contacts icinde gercek satir var
  const rawCrm = db.prepare('SELECT * FROM crm_contacts WHERE id=?').get(ct.id);
  assert.equal(rawCrm.name, 'Samir Al-Mansoor');

  // Tekillestirme LinkedIn URL ile yakalar
  const dup = store.findDuplicateContact(co.id, { linkedin_url: 'https://linkedin.com/in/samir-demo' });
  assert.equal(dup.matchBy, 'linkedin_url');
  assert.equal(dup.contact.contact_id, ct.id);

  // Firsat olustur ve asama gecir -> crm_contacts.stage eski degerlere eslenir + crm_events kaydi duser
  const deal = store.upsertDeal(co.id, {
    account_id: acc.id,
    primary_contact_id: ct.id,
    title: 'Baghdad General Hospital Fire',
    families: ['FIRE_ADDR', 'NCS_IP'],
    amount: 45000,
    currency: 'USD',
  });
  assert.equal(deal.stage, 'lead');

  store.setDealStage(deal.id, 'catalog_sent', { note: 'Sent catalog PDF' });
  assert.equal(db.prepare('SELECT stage FROM crm_contacts WHERE id=?').get(ct.id).stage, 'negotiating');

  store.setDealStage(deal.id, 'won', { note: 'PO received' });
  assert.equal(db.prepare('SELECT stage FROM crm_contacts WHERE id=?').get(ct.id).stage, 'won');
  assert.ok(store.getDeal(deal.id).won_at);

  const acts = store.listActivities(co.id, { dealId: deal.id });
  assert.equal(acts.length, 2);
  assert.match(acts[0].text, /won/);

  // Tum yeni asamalar gecerli eski asamalara eslenir
  const legacyAllowed = new Set(['lead', 'contacted', 'negotiating', 'won', 'lost']);
  for (const s of ALL_STAGES) {
    assert.ok(legacyAllowed.has(toLegacyStage(s)), `eslesmeyen asama: ${s}`);
    assert.ok(LEGACY_STAGE_MAP[s]);
  }
});

test('P1: taslaklar, teklif sayaci, fuarlar, pazarlar ve coklu firma izolasyonu', () => {
  const cA = store.upsertCompany({ slug: 'co-alpha', name: 'Alpha' });
  const cB = store.upsertCompany({ slug: 'co-beta', name: 'Beta' });

  const d1 = store.saveDraft(cA.id, { kind: 'invite_note', lang: 'en', body: 'Hello from Alpha.' });
  const d1s = store.setDraftStatus(d1.id, 'sent_manual');
  assert.equal(d1s.status, 'sent_manual');
  assert.equal(store.listActivities(cA.id).length, 1);
  assert.equal(store.listDrafts(cB.id).length, 0);

  const q1 = store.saveQuote(cA.id, { prefix: 'ALF', currency: 'EUR', lines: [{ sku: 'X-1001', qty: 10, unit_price: 20 }], total: 200 });
  const q2 = store.saveQuote(cA.id, { prefix: 'ALF', currency: 'EUR', lines: [], total: 0 });
  assert.match(q1.number, /^ALF-Q-\d{4}-001$/);
  assert.match(q2.number, /^ALF-Q-\d{4}-002$/);

  const ev = store.upsertEvent(cA.id, { kind: 'fair', name: 'Intersec Demo', country: 'ae', start_date: '2027-01-14' });
  assert.equal(ev.country, 'AE');
  assert.equal(store.listEvents(cB.id).length, 0);

  const mk = store.upsertMarket(cA.id, { country: 'sa', priority: 1, requirements: ['SASO', 'SABER'] });
  assert.equal(mk.country, 'SA');
  assert.deepEqual(mk.requirements, ['SASO', 'SABER']);
  assert.equal(store.listMarkets(cB.id).length, 0);
});
