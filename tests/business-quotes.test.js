// Business modulu P7 teklif ve datasheet paketi testleri
'use strict';
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { DATA_DIR } = require('../services/core/db');
const { store } = require('../services/business/store');
const Quotes = require('../services/business/quotes');

test('P7: dogrulanmamis fiyat (verified=0) teklifte acik hatayla reddedilir; verified=1 kabul edilir', () => {
  const co = store.upsertCompany({ slug: 'quote-co', name: 'Quote Demo Corp' });
  const pl = store.addPriceList(co.id, { name: '2026 Export', currency: 'USD' });
  const p1 = store.addPriceItem(co.id, pl.id, { sku: 'I-1001', description: 'Optical Detector', amount: 22.5, currency: 'USD', verified: 0 });

  // Dogrulanmamis fiyat reddedilmeli
  assert.throws(
    () => Quotes.draftQuote(co.id, { lines: [{ sku: 'I-1001', qty: 10 }] }),
    err => err.code === 'UNVERIFIED_PRICE',
  );

  // Dogruladiktan sonra teklif olusur ve data/exports/business/ altina yazilir
  store.verifyPriceItem(p1.id, true);
  const res = Quotes.draftQuote(co.id, {
    prefix: 'QDM',
    currency: 'USD',
    incoterm: 'FOB',
    lines: [{ sku: 'I-1001', qty: 10 }],
  });
  assert.equal(res.ok, true);
  assert.equal(res.quote.total, 225);
  assert.match(res.quote.number, /^QDM-Q-\d{4}-001$/);
  assert.ok(fs.existsSync(res.file_path));
  assert.ok(path.resolve(res.file_path).startsWith(path.resolve(DATA_DIR, 'exports', 'business')));
});

test('P7: datasheet paketi kaynak dosyalari degistirmeden kopyalar ve yol kacisini reddeder', () => {
  const srcDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mergen-biz-src-'));
  const dsFile = path.join(srcDir, 'I-1001.pdf');
  const certFile = path.join(srcDir, 'EN-54-7.pdf');
  fs.writeFileSync(dsFile, 'DATASHEET-BYTES');
  fs.writeFileSync(certFile, 'CERT-BYTES');

  const co = store.upsertCompany({ slug: 'pack-co', name: 'Pack Demo Corp' });
  store.upsertProduct(co.id, { sku: 'I-1001', datasheet_path: dsFile });
  store.addCertificate(co.id, { standard: 'EN 54-7', product_skus: ['I-1001'], file_path: certFile });

  const pack = Quotes.buildDatasheetPack(co.id, { pack_name: 'hospital-pack', skus: ['I-1001'] });
  assert.equal(pack.ok, true);
  assert.equal(pack.copied.length, 2);
  assert.ok(fs.existsSync(pack.indexPath));
  assert.ok(path.resolve(pack.packDir).startsWith(path.resolve(DATA_DIR, 'exports', 'business')));

  // Kaynak dosyalar dokunulmamis
  assert.equal(fs.readFileSync(dsFile, 'utf8'), 'DATASHEET-BYTES');
  assert.equal(fs.readFileSync(certFile, 'utf8'), 'CERT-BYTES');

  // Yol kacisi (../..) reddedilir
  assert.throws(
    () => Quotes.buildDatasheetPack(co.id, { pack_name: '../../evil', skus: ['I-1001'] }),
    err => err.code === 'PATH_ESCAPE_BLOCKED',
  );
  assert.throws(
    () => Quotes.safeExportPath(path.join(DATA_DIR, 'exports', 'business'), '..', 'outside.txt'),
    err => err.code === 'PATH_ESCAPE_BLOCKED',
  );
});
