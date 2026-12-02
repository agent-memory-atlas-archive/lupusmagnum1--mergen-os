// Business modulu P2 profil ve ice aktarici testleri (sahte klasor agaci, sahte veri; gercek Alfamax verisi yok)
'use strict';
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { store } = require('../services/business/store');
const Profile = require('../services/business/profile');
const Importers = require('../services/business/importers');

function mkFakeTree() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mergen-biz-assets-'));
  const files = [
    'Datasheet/Addressable System/I-1001_Optical_Detector.pdf',
    'Datasheet/Addressable System/I-1002-IZ_Heat_Detector.pdf',
    'Datasheet/Conventional System/C-1000-4_Panel.pdf',
    'Datasheet/NCS diagrams/AL0408-E-IP_Room_Unit.pdf',
    'Datasheet/random-readme.pdf',
    'Ürün Görselleri/FIRE/I-1001.png',
    'Sertifikalar/EN54/EN-54-7-I-1001.pdf',
    'Sertifikalar/CE Uygunluk Belgeleri/DEMO-CPR-001_I-1002-IZ.pdf',
    'Sertifikalar/ISO9001.pdf',
    'Fiyat Listeleri/2026_Export_USD.pdf',
    'Fiyat Listeleri/2026_Distributor_EUR.pdf',
  ];
  for (const rel of files) {
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, 'synthetic-placeholder');
  }
  return root;
}

test('P2: klasor tarama dryRun hicbir satir yazmaz; apply beklenen urun/sertifika/fiyat ve atanmamis sayisini yazar', () => {
  const root = mkFakeTree();
  const co = store.upsertCompany({ slug: 'synth-fire', name: 'Synth Fire Corp', assets_dir: root });

  // Varsayilan: dryRun=true
  const dry = Importers.scanAssetsDir(root, { companyId: co.id });
  assert.equal(dry.dryRun, true);
  assert.equal(dry.applied, false);
  assert.equal(dry.products.length, 4);
  assert.equal(dry.certificates.length, 3);
  assert.equal(dry.priceLists.length, 2);
  assert.deepEqual(dry.unassigned, ['Datasheet/random-readme.pdf']);

  // DB'ye hicbir sey yazilmadi
  assert.equal(store.listProducts(co.id).length, 0);
  assert.equal(store.listCertificates(co.id).length, 0);
  assert.equal(store.listPriceLists(co.id).length, 0);

  // Acik apply: true
  const applied = Importers.scanAssetsDir(root, { companyId: co.id, apply: true });
  assert.equal(applied.dryRun, false);
  assert.equal(applied.applied, true);
  assert.equal(store.listProducts(co.id).length, 4);
  assert.equal(store.listCertificates(co.id).length, 3);
  assert.equal(store.listPriceLists(co.id).length, 2);

  // I-1001 hem datasheet hem gorsel aldi
  const p1 = store.getProduct(co.id, 'I-1001');
  assert.ok(p1.datasheet_path.endsWith('I-1001_Optical_Detector.pdf'));
  assert.ok(p1.image_path.endsWith('I-1001.png'));

  // Sertifika ve fiyat listesi verified=0 baslar
  for (const c of store.listCertificates(co.id)) assert.equal(c.verified, 0);
  for (const pl of store.listPriceLists(co.id)) assert.equal(pl.verified, 0);

  // Varlik bulucu ve profil ozeti
  const assets = Profile.findAssets(co.id, { sku: 'I-1001' });
  assert.ok(assets.some(a => a.kind === 'datasheet'));
  assert.ok(assets.some(a => a.kind === 'image'));
  assert.ok(assets.some(a => a.kind === 'certificate' && a.standard === 'EN 54-7'));

  const summary = Profile.getProfileSummary(co.id);
  assert.equal(summary.counts.products, 4);
  assert.equal(summary.counts.certificates, 3);
});

test('P2: Markdown Set 1 tablo ice aktarici (dryRun, apply, dil cikarimi, cakisim)', () => {
  const co = store.upsertCompany({ slug: 'synth-md', name: 'Synth MD Corp' });
  const md = [
    '#### 1. Desert Shield Engineering *(Iraq - Hospital MEP)*',
    '| Ad Soyad | Unvan / Rol | Konum | LinkedIn Profili |',
    '|---|---|---|---|',
    '| Tariq Al-Noor | Procurement Director | Baghdad, Iraq | [Profil](https://linkedin.com/in/tariq-synth) |',
    '| Layla Hassan | Project Engineer | Erbil, Iraq | https://linkedin.com/in/layla-synth |',
    '',
    '#### 2. Anadolu Güvenlik A.Ş. *(Türkiye - Müteahhit)*',
    '| Ad Soyad | Unvan / Rol | Konum | LinkedIn Profili |',
    '|---|---|---|---|',
    '| Deniz Kaya | Genel Müdür | İstanbul, Türkiye | https://linkedin.com/in/deniz-synth |',
  ].join('\n');

  const dry = Importers.importMarkdownLeads(co.id, md);
  assert.equal(dry.dryRun, true);
  assert.equal(dry.accounts.length, 2);
  assert.equal(dry.contacts.length, 3);
  assert.equal(store.listAccounts(co.id).length, 0);
  assert.equal(store.listContacts(co.id).length, 0);

  const res = Importers.importMarkdownLeads(co.id, md, { apply: true });
  assert.equal(res.counts.added, 3);
  assert.equal(store.listAccounts(co.id).length, 2);
  const contacts = store.listContacts(co.id);
  assert.equal(contacts.length, 3);
  const deniz = contacts.find(c => c.name === 'Deniz Kaya');
  const tariq = contacts.find(c => c.name === 'Tariq Al-Noor');
  assert.equal(deniz.lang, 'tr');
  assert.equal(deniz.role, 'decision_maker');
  assert.equal(deniz.connection_state, 'invited');
  assert.equal(tariq.lang, 'en');
  assert.equal(tariq.country, 'IQ');

  // Ikinci kez ice aktarim: cakisim olarak raporlar, kopya eklemez
  const dup = Importers.importMarkdownLeads(co.id, md, { apply: true });
  assert.equal(dup.counts.added, 0);
  assert.equal(dup.counts.conflicts, 3);
});

test('P2+: Markdown Gonderilen Karar Verici bolumu varsa yalniz listedekiler invited, digerleri none olur', () => {
  const co = store.upsertCompany({ slug: 'synth-sent', name: 'Synth Sent Corp' });
  const md = [
    '### Gönderilen 2 Karar Verici (Test)',
    '- **Omega MEP (EN not):** Alice One',
    '- **Beta İnşaat (TR not):** Kemal İki',
    '',
    '---',
    '',
    '#### 1. Omega MEP *(Iraq)*',
    '| Ad Soyad | Unvan / Rol | Konum | LinkedIn Profili |',
    '|---|---|---|---|',
    '| Alice One | Director | Baghdad, Iraq | https://linkedin.com/in/alice-one |',
    '| Bob Two | Engineer | Baghdad, Iraq | https://linkedin.com/in/bob-two |',
    '',
    '#### 2. Beta İnşaat *(Türkiye)*',
    '| Ad Soyad | Unvan / Rol | Konum | LinkedIn Profili |',
    '|---|---|---|---|',
    '| Kemal İki | Genel Müdür | Ankara, Türkiye | https://linkedin.com/in/kemal-iki |',
    '| Selin Üç | Proje Müdürü | Ankara, Türkiye | https://linkedin.com/in/selin-uc |',
  ].join('\n');

  const res = Importers.importMarkdownLeads(co.id, md, { apply: true });
  assert.equal(res.counts.added, 4);
  const all = store.listContacts(co.id);
  const byName = Object.fromEntries(all.map(c => [c.name, c]));
  assert.equal(byName['Alice One'].connection_state, 'invited');
  assert.equal(byName['Kemal İki'].connection_state, 'invited');
  assert.equal(byName['Bob Two'].connection_state, 'none');
  assert.equal(byName['Selin Üç'].connection_state, 'none');
  assert.equal(byName['Bob Two'].stage, 'lead');
});

test('P2: CSV ice aktarici (kisiler ve fiyatlar verified=0) + askKnowledge', () => {
  const co = store.upsertCompany({ slug: 'synth-csv', name: 'Synth CSV Corp' });
  const csvPrices = 'SKU,Description,Unit,Price,Currency,MOQ\nI-1001,"Optical Detector, Addr",pcs,24.50,USD,10\nC-1000-4,4-Zone Panel,pcs,115.00,USD,2\n';

  const dry = Importers.importCsv(co.id, csvPrices, { kind: 'prices' });
  assert.equal(dry.dryRun, true);
  assert.equal(dry.totalRows, 2);
  assert.equal(store.listPriceItems(co.id).length, 0);

  const applied = Importers.importCsv(co.id, csvPrices, { kind: 'prices', apply: true });
  assert.equal(applied.counts.added, 2);
  const items = store.listPriceItems(co.id);
  assert.equal(items.length, 2);
  assert.ok(items.every(i => i.verified === 0), 'ice aktarilan fiyatlar verified=0 olmali');

  // askKnowledge sahte filesIndex ile
  store.upsertProduct(co.id, { sku: 'I-1001', name_en: 'Optical Smoke Detector', standards: ['EN 54-7'] });
  const fakeFi = {
    ask: ({ query }) => ({
      query,
      indexedFiles: 1,
      passages: [{ file: '/fake/I-1001.pdf', name: 'I-1001.pdf', text: 'I-1001 complies with EN 54-7.' }],
    }),
  };
  const ans = Profile.askKnowledge(co.id, 'I-1001 EN 54-7', { filesIndex: fakeFi });
  assert.equal(ans.passages.length, 1);
  assert.equal(ans.catalogMatches.length, 1);
  assert.equal(ans.catalogMatches[0].sku, 'I-1001');
});
