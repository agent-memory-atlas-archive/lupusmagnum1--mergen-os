// Business modulu P6 HUD route ve guvenlik testleri (local-only 403, uzak kisi redaksiyonu, HTML/tema/dialog denetimi)
'use strict';
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const HudRouter = require('../services/hud/router');
const HUDServer = require('../services/hud-server');
const { store } = require('../services/business/store');

function createTestRouter(services = {}) {
  const mockHud = {
    services,
    body: async () => ({}),
    json: () => {},
    file: () => {},
  };
  const router = new HudRouter(mockHud);
  require('../services/hud/routes-business')(router);
  return router;
}

async function callRoute(router, method, pathStr, bodyObj = null, isRemote = false) {
  const url = new URL('http://127.0.0.1:3000' + pathStr);
  let resStatus = 200;
  let resBody = null;
  let resFile = null;
  let resRaw = '';
  const req = { method, headers: { host: '127.0.0.1:3000' }, hudRemote: isRemote };
  const res = {
    writeHead(code) { resStatus = code; },
    end(chunk) { resRaw = String(chunk || ''); },
  };
  router.hud.body = async () => bodyObj;
  router.hud.json = (_r, code, obj) => { resStatus = code; resBody = obj; };
  router.hud.file = (_r, f) => { resStatus = 200; resFile = f; };
  const handled = await router.handle(req, res, url);
  return { handled, status: resStatus, body: resBody, file: resFile, raw: resRaw };
}

test('P6: HUDServer business rotasini yukler ve /business HTML tema/dialog kurallarina uyar', () => {
  const hud = new HUDServer({ eventBus: bus(), agent: {}, port: 0, services: {} });
  assert.ok(hud.router.match('GET', '/business'), '/business rotasi HUDServer da kayitli olmali');
  assert.ok(hud.router.match('GET', '/api/business/companies'));

  const html = fs.readFileSync(path.join(__dirname, '..', 'apps/hud/business.html'), 'utf8');
  assert.match(html, /<meta charset="utf-8"><script src="\/assets\/hud-dialog\.js"><\/script><script src="\/assets\/hud-theme\.js"><\/script><link rel="stylesheet" href="\/assets\/hud-theme\.css">/);
  assert.ok(html.includes('/assets/hud-business.js'));
  assert.doesNotMatch(html, /\b(alert|confirm|prompt)\s*\(/);

  const js = fs.readFileSync(path.join(__dirname, '..', 'apps/hud/assets/hud-business.js'), 'utf8');
  assert.doesNotMatch(js, /\b(alert|confirm|prompt)\s*\(/);
});

test('P6: yerel uclar calisir, uzak (hudRemote=true) yazma/dogrulama/export 403 doner ve kisi iletisimi gizlenir', async () => {
  const co = store.upsertCompany({ slug: 'hud-co', name: 'HUD Demo Corp' });
  const pl = store.addPriceList(co.id, { name: '2026 List', currency: 'USD' });
  const pi = store.addPriceItem(co.id, pl.id, { sku: 'I-1001', amount: 15, currency: 'USD' });
  const acc = store.upsertAccount(co.id, { name: 'Demo Buyer', country: 'IQ' });
  store.upsertContact(co.id, { account_id: acc.id, name: 'Nadia Demo', email: 'nadia@buyer.example', phone: '+964 770 000 0000' });

  const router = createTestRouter();

  // Yerel GET /business
  const pg = await callRoute(router, 'GET', '/business');
  assert.equal(pg.handled, true);
  assert.equal(pg.status, 200);
  assert.ok(pg.file.endsWith('business.html'));

  // Yerel GET /api/business/companies
  const comp = await callRoute(router, 'GET', '/api/business/companies');
  assert.equal(comp.status, 200);
  assert.ok(comp.body.companies.some(c => c.slug === 'hud-co'));

  // Yerel POST fiyat dogrulama
  const ver = await callRoute(router, 'POST', `/api/business/prices/${pi.id}/verify`, { verified: true }, false);
  assert.equal(ver.status, 200);
  assert.equal(ver.body.item.verified, 1);

  // Yerel CSV disa aktarma
  const csv = await callRoute(router, 'GET', '/api/business/export.csv?company=hud-co', null, false);
  assert.equal(csv.status, 200);
  assert.match(csv.raw, /^id,title,stage/);

  // Uzak oturum (isRemote=true): local-only uclar 403
  for (const [method, p] of [
    ['POST', `/api/business/prices/${pi.id}/verify`],
    ['POST', '/api/business/import'],
    ['POST', '/api/business/quotes'],
    ['POST', '/api/business/packs'],
    ['GET', '/api/business/export.csv?company=hud-co'],
  ]) {
    const r = await callRoute(router, method, p, {}, true);
    assert.equal(r.status, 403, `uzaktan 403 beklenirdi: ${method} ${p}`);
  }

  // Uzak oturumda contacts: e-posta ve telefon YOK
  const rc = await callRoute(router, 'GET', '/api/business/contacts?company=hud-co', null, true);
  assert.equal(rc.status, 200);
  assert.equal(rc.body.contacts.length, 1);
  assert.equal(rc.body.contacts[0].name, 'Nadia Demo');
  assert.equal(rc.body.contacts[0].email, undefined);
  assert.equal(rc.body.contacts[0].phone, undefined);
});

test('G5-1: yeni arka plan uclari (followups done/snooze, activities, timeline, asset yol kacisi, fiyat duzeltme verified=0, verify-bulk, certs PATCH, uzak 403)', async () => {
  const os = require('os');
  const tmpAssets = fs.mkdtempSync(path.join(os.tmpdir(), 'mergen-biz-asset-'));
  fs.writeFileSync(path.join(tmpAssets, 'brochure.pdf'), '%PDF-1.4 fake');
  fs.writeFileSync(path.join(tmpAssets, 'script.exe'), 'MZ');

  const co = store.upsertCompany({ slug: 'g51-co', name: 'G51 Corp', assets_dir: tmpAssets });
  const acc = store.upsertAccount(co.id, { name: 'Alpha Buyer', country: 'AE', priority: 1 });
  const ct = store.upsertContact(co.id, { account_id: acc.id, name: 'Tariq Test', email: 'tariq@alpha.example', phone: '+971 50 000 0000' });
  const pl = store.addPriceList(co.id, { name: '2026 USD', currency: 'USD' });
  const pi1 = store.addPriceItem(co.id, pl.id, { sku: 'G51-100', amount: 40, currency: 'USD', verified: true });
  const pi2 = store.addPriceItem(co.id, pl.id, { sku: 'G51-200', amount: 55, currency: 'USD', verified: false });
  const cert = store.addCertificate(co.id, { standard: 'CE-01', issuer: 'TUV', valid_until: '2027-06-01', verified: false });

  const router = createTestRouter();

  // 1. Fiyat duzeltme (PATCH /api/business/prices/items/:id) verified=0'a sifirlar
  assert.equal(pi1.verified, 1);
  const pPatch = await callRoute(router, 'PATCH', `/api/business/prices/items/${pi1.id}`, { amount: 42.5 }, false);
  assert.equal(pPatch.status, 200);
  assert.equal(pPatch.body.item.amount, 42.5);
  assert.equal(pPatch.body.item.verified, 0, 'duzeltilen fiyat verified=0 olmali');

  // 2. Toplu fiyat dogrulama (POST /api/business/prices/verify-bulk)
  const pBulk = await callRoute(router, 'POST', '/api/business/prices/verify-bulk?company=g51-co', { ids: [pi1.id, pi2.id], verified: true }, false);
  assert.equal(pBulk.status, 200);
  assert.equal(pBulk.body.count, 2);
  assert.ok(pBulk.body.items.every(x => x.verified === 1));

  // 3. Sertifika PATCH
  const cPatch = await callRoute(router, 'PATCH', `/api/business/certs/${cert.id}`, { number: 'CERT-999', verified: true }, false);
  assert.equal(cPatch.status, 200);
  assert.equal(cPatch.body.certificate.verified, 1);

  // 4. Hesap & Kisi PATCH + Aktivite POST + Timeline GET (uzak oturumda iletisim gizli)
  const aPatch = await callRoute(router, 'PATCH', `/api/business/accounts/${acc.id}`, { priority: 2, notes: 'Guncellendi' }, false);
  assert.equal(aPatch.status, 200);
  assert.equal(aPatch.body.account.priority, 2);

  const ctPatch = await callRoute(router, 'PATCH', `/api/business/contacts/${ct.id}`, { connection_state: 'invited', role: 'decision_maker' }, false);
  assert.equal(ctPatch.status, 200);
  assert.equal(ctPatch.body.contact.connection_state, 'invited');

  const actPost = await callRoute(router, 'POST', '/api/business/activities?company=g51-co', { account_id: acc.id, contact_id: ct.id, kind: 'reply', channel: 'linkedin', text: 'Fiyat listesi istendi' }, false);
  assert.equal(actPost.status, 200);
  assert.equal(actPost.body.contact.connection_state, 'replied');

  const tlLocal = await callRoute(router, 'GET', `/api/business/accounts/${acc.id}/timeline?company=g51-co`, null, false);
  assert.equal(tlLocal.status, 200);
  assert.equal(tlLocal.body.contacts[0].email, 'tariq@alpha.example');
  assert.ok(tlLocal.body.activities.length >= 1);

  const tlRemote = await callRoute(router, 'GET', `/api/business/accounts/${acc.id}/timeline?company=g51-co`, null, true);
  assert.equal(tlRemote.status, 200);
  assert.equal(tlRemote.body.contacts[0].email, undefined);
  assert.equal(tlRemote.body.contacts[0].phone, undefined);

  // 5. Followups snooze (is gunu yuvarlama) ve done
  const fKey = encodeURIComponent(`hot_reply:${ct.id}`);
  const snz = await callRoute(router, 'POST', `/api/business/followups/${fKey}/snooze?company=g51-co`, { days: 1 }, false);
  assert.equal(snz.status, 200);
  assert.match(snz.body.until, /^\d{4}-\d{2}-\d{2}$/);

  const dn = await callRoute(router, 'POST', `/api/business/followups/${fKey}/done?company=g51-co`, { note: 'Yanit verildi' }, false);
  assert.equal(dn.status, 200);
  assert.equal(dn.body.ok, true);

  // 6. Asset guvenligi: yol kacisi ve yasak uzanti 400, uzak oturum 403
  const esc1 = await callRoute(router, 'GET', '/api/business/asset?company=g51-co&path=../secret.pdf', null, false);
  assert.equal(esc1.status, 400);
  assert.equal(esc1.body.code, 'PATH_ESCAPE_BLOCKED');

  const badExt = await callRoute(router, 'GET', '/api/business/asset?company=g51-co&path=script.exe', null, false);
  assert.equal(badExt.status, 400);
  assert.equal(badExt.body.code, 'OUTPUT_TYPE_REJECTED');

  // 7. Uzak oturumda tum yeni yazma/varlik uclari 403
  for (const [m, u] of [
    ['PATCH', `/api/business/prices/items/${pi1.id}`],
    ['POST', '/api/business/prices/verify-bulk'],
    ['PATCH', `/api/business/certs/${cert.id}`],
    ['PATCH', `/api/business/accounts/${acc.id}`],
    ['PATCH', `/api/business/contacts/${ct.id}`],
    ['POST', '/api/business/activities'],
    ['POST', `/api/business/followups/${fKey}/done`],
    ['POST', `/api/business/followups/${fKey}/snooze`],
    ['GET', '/api/business/asset?company=g51-co&path=brochure.pdf'],
  ]) {
    const r = await callRoute(router, m, u, {}, true);
    assert.equal(r.status, 403, `uzaktan 403 beklenirdi: ${m} ${u}`);
  }
});

test('v2: deals PATCH, CRM koprusu, rapor taslaklari, proforma HTML, ask ucu ve uzak 403', async () => {
  const co = store.upsertCompany({ slug: 'v2-co', name: 'V2 Corp' });
  const acc = store.upsertAccount(co.id, { name: 'V2 Buyer', country: 'SA' });
  const deal = store.upsertDeal(co.id, { account_id: acc.id, title: 'Riyadh Lighting', country: 'SA', stage: 'qualified', amount: 12000, currency: 'USD' });
  const pl = store.addPriceList(co.id, { name: '2026 V2', currency: 'USD' });
  store.addPriceItem(co.id, pl.id, { sku: 'V2-LED-1', amount: 120, currency: 'USD', verified: true });

  const router = createTestRouter();

  // 1. Deal PATCH
  const dPatch = await callRoute(router, 'PATCH', `/api/business/deals/${deal.id}`, {
    amount: 18500, probability: 75, next_step: 'Send sample', next_step_date: '2026-12-01',
  }, false);
  assert.equal(dPatch.status, 200);
  assert.equal(dPatch.body.deal.amount, 18500);
  assert.equal(dPatch.body.deal.probability, 75);
  assert.equal(dPatch.body.deal.next_step, 'Send sample');

  // 2. Rapor taslaklari GET (liste + JSON + MD download)
  const tpls = await callRoute(router, 'GET', '/api/business/reports/templates', null, false);
  assert.equal(tpls.status, 200);
  assert.equal(tpls.body.templates.length, 5);

  const tplJson = await callRoute(router, 'GET', '/api/business/reports/template/weekly_executive?company=v2-co&period=30d', null, false);
  assert.equal(tplJson.status, 200);
  assert.equal(tplJson.body.ok, true);
  assert.ok(tplJson.body.markdown.includes('V2 Corp'));

  const tplMd = await callRoute(router, 'GET', '/api/business/reports/template/catalog_readiness?company=v2-co&format=md', null, false);
  assert.equal(tplMd.status, 200);
  assert.ok(tplMd.raw.includes('V2 Corp'));

  // 3. Proforma HTML (quote olustur + print)
  const qRes = await callRoute(router, 'POST', '/api/business/quotes?company=v2-co', {
    account_id: acc.id, deal_id: deal.id, currency: 'USD', incoterm: 'CIF',
    payment_terms: '50% advance', validity_days: 20,
    lines: [{ sku: 'V2-LED-1', qty: 10 }],
  }, false);
  assert.equal(qRes.status, 200);
  const qPrint = await callRoute(router, 'GET', `/api/business/quotes/${qRes.body.quote.id}/print?company=v2-co`, null, false);
  assert.equal(qPrint.status, 200);
  assert.match(qPrint.raw, /<!doctype html>/i);
  assert.ok(qPrint.raw.includes('V2-LED-1'));

  // 4. CRM unlinked & link
  const unlinked = await callRoute(router, 'GET', '/api/business/crm/unlinked?company=v2-co', null, false);
  assert.equal(unlinked.status, 200);
  assert.ok(Array.isArray(unlinked.body.contacts));

  // 5. Ask Mergen
  const askRes = await callRoute(router, 'POST', '/api/business/ask?company=v2-co', { query: 'V2-LED-1' }, false);
  assert.equal(askRes.status, 200);
  assert.equal(askRes.body.ok, true);

  // 5b. Draft DELETE & HTML report print
  const dr = store.saveDraft(co.id, { kind: 'dm', lang: 'en', body: 'Temp draft to delete' });
  const drDelRemote = await callRoute(router, 'DELETE', `/api/business/drafts/${dr.id}`, null, true);
  assert.equal(drDelRemote.status, 403);
  const drDel = await callRoute(router, 'DELETE', `/api/business/drafts/${dr.id}`, null, false);
  assert.equal(drDel.status, 200);
  assert.equal(drDel.body.deletedId, dr.id);
  assert.equal(store.getDraft(dr.id), null);

  const tplHtml = await callRoute(router, 'GET', '/api/business/reports/template/weekly_executive?company=v2-co&lang=en&format=html', null, false);
  assert.equal(tplHtml.status, 200);
  assert.match(tplHtml.raw, /<!doctype html>/i);
  assert.ok(tplHtml.raw.includes('Weekly Export'));

  // 5c. v3: company profile PATCH, samples CRUD, account brief HTML, contacts/accounts CSV, bulk % price adjust
  const coPatch = await callRoute(router, 'PATCH', '/api/business/company?company=v2-co', {
    address: 'Istanbul, TR', iban: 'TR001234', swift: 'TESTTRIS', tier_discounts: { distributor: 22 },
  }, false);
  assert.equal(coPatch.status, 200);
  assert.equal(coPatch.body.company.profile.iban, 'TR001234');
  assert.equal(coPatch.body.company.profile.tier_discounts.distributor, 22);

  const smpPost = await callRoute(router, 'POST', '/api/business/samples?company=v2-co', {
    account_id: acc.id, deal_id: deal.id, skus: ['V2-LED-1'], courier: 'DHL', tracking_no: 'DHL-999',
  }, false);
  assert.equal(smpPost.status, 200);
  assert.equal(smpPost.body.sample.courier, 'DHL');

  const briefHtml = await callRoute(router, 'GET', `/api/business/accounts/${acc.id}/brief?company=v2-co&format=html`, null, false);
  assert.equal(briefHtml.status, 200);
  assert.ok(briefHtml.raw.includes('Call Prep'));

  const ctCsv = await callRoute(router, 'GET', '/api/business/export/contacts.csv?company=v2-co', null, false);
  assert.equal(ctCsv.status, 200);
  assert.match(ctCsv.raw, /^id,name,account/);

  const accCsv = await callRoute(router, 'GET', '/api/business/export/accounts.csv?company=v2-co', null, false);
  assert.equal(accCsv.status, 200);
  assert.match(accCsv.raw, /^id,name,country/);

  // 6. Uzak oturumda yeni local-only uclar 403
  for (const [m, u] of [
    ['PATCH', `/api/business/deals/${deal.id}`],
    ['GET', '/api/business/crm/unlinked?company=v2-co'],
    ['POST', '/api/business/crm/link?company=v2-co'],
    ['GET', `/api/business/quotes/${qRes.body.quote.id}/print?company=v2-co`],
    ['PATCH', '/api/business/company?company=v2-co'],
    ['POST', '/api/business/prices/adjust-bulk?company=v2-co'],
    ['POST', '/api/business/samples?company=v2-co'],
    ['GET', '/api/business/export/contacts.csv?company=v2-co'],
    ['GET', '/api/business/export/accounts.csv?company=v2-co'],
  ]) {
    const r = await callRoute(router, m, u, {}, true);
    assert.equal(r.status, 403, `uzaktan 403 beklenirdi: ${m} ${u}`);
  }
});
