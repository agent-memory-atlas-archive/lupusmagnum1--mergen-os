'use strict';
// G5-2 .. G5-9: Business Komuta Merkezi on yuz, SVG grafikler (hud-biz-charts.js),
// 12 dil i18n kapsami ve Playwright tarayici dumani (gecici DB + uydurma veri, konsol hatasi 0, Arapca RTL, koyu/acik tema).
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const Charts = require('../apps/hud/assets/hud-biz-charts');
const HUDServer = require('../services/hud-server');
const { store } = require('../services/business/store');

test('G5-2: hud-biz-charts.js funnel, hbar ve sparkline SVG + erisilebilir metin (.chart-cap) uretir (NaN/sabit renk yok)', () => {
  const fHtml = Charts.funnel([
    { label: 'DAVET', count: 20, pct: 100 },
    { label: 'KABUL', count: 10, pct: 50 },
    { label: 'YANIT', count: 5, pct: 50 },
    { label: 'NİTELİKLİ', count: 3, pct: 60 },
  ]);
  assert.match(fHtml, /<svg[^>]+role="img"/);
  assert.match(fHtml, /class="chart-cap mono"/);
  assert.match(fHtml, /→50%|→%50/);
  assert.doesNotMatch(fHtml, /NaN|undefined|#[0-9a-f]{3,8}/i);

  const hHtml = Charts.hbar([{ label: 'AE', count: 5 }, { label: 'DE', count: 3 }]);
  assert.match(hHtml, /AE 5 \((highest|en yüksek)\)/);
  assert.doesNotMatch(hHtml, /NaN|undefined|#[0-9a-f]{3,8}/i);

  const sHtml = Charts.sparkline([{ label: 'H1', count: 4 }, { label: 'H8', count: 12 }]);
  assert.match(sHtml, /<polyline/);
  assert.match(sHtml, /H8: 12/);
  assert.doesNotMatch(sHtml, /NaN|undefined|#[0-9a-f]{3,8}/i);
});

test('G5-9: business.html 11 sekme, 12 dil i18n kapsami (0 eksik) ve tema belirteci kurallarina uyar', () => {
  const cov = require('../scripts/i18n-coverage').pageReport('business.html');
  assert.equal(cov.loadsI18n, true);
  for (const [lang, missCount] of Object.entries(cov.missing)) {
    assert.equal(missCount, 0, `business.html icinde ${lang} dilinde eksik ceviri olmamali`);
  }
  const tok = require('../scripts/hud-subpage-tokens').run({ apply: false, log: () => {} });
  assert.equal(tok.literalsLeft, 0);
  assert.equal(tok.darkEquivalent, true);
});

test('G5-2..G5-9: Playwright tarayici dumani (11 sekme, konsol hatasi 0, takip Yapildi, hesap/aktivite/asama/taslak, Arapca RTL, koyu ve acik tema)', async () => {
  const { chromium } = require('playwright');
  const co = store.upsertCompany({ slug: 'smoke-co', name: 'Smoke Export Corp', hq_country: 'TR' });
  const acc = store.upsertAccount(co.id, { name: 'Crescent Smoke Buyer', country: 'AE', kind: 'distributor', segment: 'hospital', priority: 1, linkedin_url: 'https://linkedin.com/company/crescent-smoke' });
  const ct = store.upsertContact(co.id, { account_id: acc.id, name: 'Tariq Smoke', title: 'Director', country: 'AE', lang: 'en', role: 'decision_maker', connection_state: 'connected', linkedin_url: 'https://linkedin.com/in/tariq-smoke' });
  const today = new Date().toISOString().slice(0, 10);
  store.upsertDeal(co.id, { account_id: acc.id, primary_contact_id: ct.id, title: 'Dubai Smoke Project', stage: 'qualified', amount: 40000, currency: 'USD', next_step: 'Send quote', next_step_date: today });
  const pl = store.addPriceList(co.id, { name: '2026 USD', currency: 'USD' });
  store.upsertProduct(co.id, { sku: 'SMK-100', name_en: 'Optical Detector', name_tr: 'Optik Dedektör' });
  store.addPriceItem(co.id, pl.id, { sku: 'SMK-100', name: 'Optical Detector', amount: 24.5, currency: 'USD', verified: true });
  store.addPriceItem(co.id, pl.id, { sku: 'SMK-200', name: 'Panel', amount: 180, currency: 'USD', verified: false });
  store.addCertificate(co.id, { standard: 'EN 54-7', number: 'CERT-01', issuer: 'TUV', valid_until: '2027-01-01', product_skus: ['SMK-100'], verified: true });
  store.upsertMarket(co.id, { country: 'AE', priority: 1, notes: 'Civil Defence required' });
  store.saveDraft(co.id, { account_id: acc.id, contact_id: ct.id, kind: 'dm', lang: 'en', body: 'Hello Tariq, following up on SMK-100.', status: 'draft' });

  const fakeLlm = {
    async chat() {
      return { text: 'Hello Tariq, thank you for reviewing SMK-100 technical specs.' };
    },
  };
  const http = require('node:http');
  const HudRouter = require('../services/hud/router');
  const hudDir = path.join(ROOT, 'apps', 'hud');
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
  const mockHud = {
    services: { llm: fakeLlm },
    body: req => new Promise(resolve => { let b = ''; req.on('data', c => { b += c; }); req.on('end', () => { try { resolve(JSON.parse(b || '{}')); } catch (e) { resolve({}); } }); }),
    json: (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); },
    file: (res, f) => { res.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'text/plain' }); res.end(fs.readFileSync(f)); },
  };
  const router = new HudRouter(mockHud);
  require('../services/hud/routes-business')(router);
  const srv = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname.startsWith('/assets/')) {
      const fp = path.join(hudDir, url.pathname);
      if (fs.existsSync(fp)) return mockHud.file(res, fp);
    }
    if (!(await router.handle(req, res, url))) { res.writeHead(404); res.end(); }
  });
  await new Promise(resolve => srv.listen(0, '127.0.0.1', resolve));
  const port = srv.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errs = [];
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('pageerror', e => errs.push(e.message));

    await page.goto(`${baseUrl}/business?company=smoke-co`, { waitUntil: 'networkidle' });

    // 1. 11 sekmenin tamami acilir ve ikili Pipeline KPI gorunur
    const tabs = page.locator('#tabs [role="tab"]');
    assert.equal(await tabs.count(), 11);
    assert.match(await page.locator('#view').innerText(), /Weighted.*Total|Ağırlıklı.*Toplam/s);
    assert.match(await page.locator('#tabFollowups').getAttribute('title'), /today \+ overdue|bugün \+ geciken/i);

    for (let i = 0; i < 11; i++) {
      await tabs.nth(i).click();
    }

    // 2. Takipler -> Done
    await page.locator('[data-tab="followups"]').click();
    const doneBtn = page.locator('[data-fu-done]').first();
    if (await doneBtn.count()) {
      await Promise.all([
        page.waitForResponse(r => r.url().includes('/followups/') && r.url().includes('/done')),
        doneBtn.click(),
      ]);
    }

    // 3. Hesaplar -> Yeni Hesap + Cekmece + Hizli Aktivite
    await page.locator('[data-tab="accounts"]').click();
    await page.locator('[data-acc-view="accounts"]').click();
    await page.locator('#btnNewAccount').click();
    await page.locator('#accName').fill('Nordic Smoke AB');
    await page.locator('#accCountry').fill('SE');
    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/business/accounts') && r.request().method() === 'POST'),
      page.locator('#formNewAccount button[type="submit"]').click(),
    ]);
    assert.match(await page.locator('#view').innerText(), /Nordic Smoke AB/);

    await page.locator('tr:has-text("Crescent Smoke Buyer")').first().click();
    await page.locator('#drawer.open').waitFor({ state: 'visible' });
    assert.ok((await page.locator('#drawer a[href*="linkedin.com"]').count()) >= 1);
    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/business/activities') && r.request().method() === 'POST'),
      page.locator('#drawer [data-qact="dm"]').click(),
    ]);
    await page.keyboard.press('Escape');

    // 4. Kanban -> Asama degistir
    await page.locator('[data-tab="kanban"]').click();
    const stageSel = page.locator('select.k-stage').first();
    await Promise.all([
      page.waitForResponse(r => r.url().includes('/stage') && r.request().method() === 'POST'),
      stageSel.selectOption('quote_sent'),
    ]);

    // 5. Taslak Studyosu -> Arapca RTL + Sahte LLM ile Uret + Kayitli Taslaklar
    await page.locator('[data-tab="drafts"]').click();
    await page.locator('#dLang').selectOption('ar');
    assert.equal(await page.locator('#dText').getAttribute('dir'), 'rtl');
    await page.locator('#dLang').selectOption('en');
    await Promise.all([
      page.waitForResponse(r => r.url().includes('/api/business/drafts') && r.request().method() === 'POST'),
      page.locator('#btnGenDraft').click(),
    ]);
    await page.waitForTimeout(60);
    assert.match(await page.locator('#dText').inputValue(), /SMK-100/);

    // 6. Acik tema gecisi
    await page.locator('#btnTheme').click();
    assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-theme')), 'light');

    assert.deepEqual(errs, [], 'Playwright konsol/sayfa hatasi 0 olmali');
    await context.close();
  } finally {
    await browser.close();
    await new Promise(resolve => srv.close(resolve));
  }
});
