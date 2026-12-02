// Mergen OS - Business modulu: firma profili, varlik bulucu ve bilgi soru-cevap (B1)
'use strict';

const path = require('path');
const { store: defaultStore } = require('./store');

const FAMILY_RULES = Object.freeze([
  { code: 'FIRE_ADDR', name_en: 'Addressable Fire Detection', name_tr: 'Adresli Yangın Algılama', rx: /^(I-\d{4}|AXDB\d{2})/i, pathRx: /addressable|adresli/i },
  { code: 'FIRE_CONV', name_en: 'Conventional Fire Detection', name_tr: 'Konvansiyonel Yangın Algılama', rx: /^C-\d{4}/i, pathRx: /conventional|konvansiyonel/i },
  { code: 'NCS_IP', name_en: 'IP Nurse Call System', name_tr: 'IP Hemşire Çağrı Sistemi', rx: /^AL\d{4}-[A-Z]+-IP/i, pathRx: /ncs|nurse|hemsire|hemşire/i },
  { code: 'NCS_CLASSIC', name_en: 'Classic Nurse Call System', name_tr: 'Klasik Hemşire Çağrı Sistemi', rx: /^HCS\d{4}/i, pathRx: /classic.*ncs|hcs/i },
  { code: 'EMERG_LIGHT', name_en: 'Emergency Lighting', name_tr: 'Acil Aydınlatma', rx: /^EL-\d+/i, pathRx: /emerg|acil/i },
  { code: 'GAS', name_en: 'Gas Detection', name_tr: 'Gaz Algılama', rx: /^GD-\d+/i, pathRx: /\bgas\b|\bgaz\b/i },
]);

function inferFamily(sku = '', relPath = '') {
  const s = String(sku || '');
  const p = String(relPath || '');
  for (const r of FAMILY_RULES) {
    if (s && r.rx.test(s)) return r;
  }
  for (const r of FAMILY_RULES) {
    if (p && r.pathRx.test(p)) return r;
  }
  return null;
}

function getProfileSummary(companyId, { store = defaultStore } = {}) {
  const company = store.getCompany(companyId);
  if (!company) return null;
  const families = store.listFamilies(company.id);
  const products = store.listProducts(company.id, { limit: 500 });
  const certificates = store.listCertificates(company.id);
  const priceLists = store.listPriceLists(company.id);
  const verifiedPrices = store.listPriceItems(company.id, { verified: true });
  const unverifiedPrices = store.listPriceItems(company.id, { verified: false });
  return {
    company,
    counts: {
      families: families.length,
      products: products.length,
      certificates: certificates.length,
      priceLists: priceLists.length,
      verifiedPriceItems: verifiedPrices.length,
      unverifiedPriceItems: unverifiedPrices.length,
    },
    families,
  };
}

// Yerel varlik bulucu (kopya yapmaz, yalniz kayitli dosya yollarini doner)
function findAssets(companyId, { sku, standard, kind, store = defaultStore } = {}) {
  const out = [];
  const wantKind = kind ? String(kind).toLowerCase() : null;
  if (!wantKind || ['datasheet', 'image', 'manual', 'product'].includes(wantKind)) {
    const prods = sku
      ? [store.getProduct(companyId, sku)].filter(Boolean)
      : store.listProducts(companyId, { limit: 500 });
    for (const p of prods) {
      if (p.datasheet_path && (!wantKind || wantKind === 'datasheet' || wantKind === 'product')) {
        out.push({ kind: 'datasheet', sku: p.sku, name: p.name_en || p.sku, path: p.datasheet_path });
      }
      if (p.image_path && (!wantKind || wantKind === 'image' || wantKind === 'product')) {
        out.push({ kind: 'image', sku: p.sku, name: p.name_en || p.sku, path: p.image_path });
      }
      if (p.manual_path && (!wantKind || wantKind === 'manual' || wantKind === 'product')) {
        out.push({ kind: 'manual', sku: p.sku, name: p.name_en || p.sku, path: p.manual_path });
      }
    }
  }
  if (!wantKind || wantKind === 'certificate' || wantKind === 'cert') {
    const certs = store.listCertificates(companyId, { standard, sku });
    for (const c of certs) {
      if (c.file_path) {
        out.push({ kind: 'certificate', standard: c.standard, skus: c.product_skus, verified: !!c.verified, path: c.file_path });
      }
    }
  }
  if (!wantKind || wantKind === 'price_list' || wantKind === 'price') {
    const pls = store.listPriceLists(companyId);
    for (const pl of pls) {
      if (pl.file_path) {
        out.push({ kind: 'price_list', name: pl.name, currency: pl.currency, verified: !!pl.verified, path: pl.file_path });
      }
    }
  }
  return out;
}

// Bilgi soru-cevap: files_ask'i sirket klasoruyle kapsar ve profil/katalog baglami ekler (uydurma yok)
function askKnowledge(companyId, query, { k = 6, store = defaultStore, filesIndex = null } = {}) {
  const q = String(query || '').trim();
  if (!q) throw new Error('query is required');
  const company = store.getCompany(companyId);
  if (!company) throw new Error('company not found');

  const fi = filesIndex || require('../files-index');
  let raw = { passages: [], indexedFiles: 0, note: '' };
  try {
    raw = fi.ask({ query: q, k: Math.max(k * 2, 12) });
  } catch (e) {
    raw = { passages: [], indexedFiles: 0, note: e.message };
  }

  let passages = Array.isArray(raw.passages) ? raw.passages : [];
  if (company.assets_dir) {
    const normRoot = path.resolve(company.assets_dir).toLowerCase();
    const scoped = passages.filter(p => path.resolve(String(p.file || '')).toLowerCase().startsWith(normRoot));
    if (scoped.length) passages = scoped;
  }
  passages = passages.slice(0, k);

  // Katalog ve sertifikalardan dogrudan eslesen kayitlar
  const tokens = q.split(/\s+/).filter(t => t.length >= 3).slice(0, 6);
  const matchedProducts = [];
  const seenSku = new Set();
  for (const tok of tokens) {
    for (const p of store.listProducts(company.id, { q: tok, limit: 10 })) {
      if (!seenSku.has(p.sku)) { seenSku.add(p.sku); matchedProducts.push(p); }
    }
  }
  const matchedCerts = [];
  const seenCert = new Set();
  for (const tok of tokens) {
    for (const c of store.listCertificates(company.id, { standard: tok })) {
      if (!seenCert.has(c.id)) { seenCert.add(c.id); matchedCerts.push(c); }
    }
  }
  for (const p of matchedProducts) {
    for (const c of store.listCertificates(company.id, { sku: p.sku })) {
      if (!seenCert.has(c.id)) { seenCert.add(c.id); matchedCerts.push(c); }
    }
  }

  const hasData = passages.length > 0 || matchedProducts.length > 0 || matchedCerts.length > 0;
  return {
    company: { id: company.id, slug: company.slug, name: company.name, usp: company.usp, target_markets: company.target_markets },
    query: q,
    passages,
    catalogMatches: matchedProducts.slice(0, 10).map(p => ({ sku: p.sku, name_en: p.name_en, standards: p.standards, datasheet_path: p.datasheet_path })),
    certificateMatches: matchedCerts.slice(0, 10).map(c => ({ standard: c.standard, number: c.number, skus: c.product_skus, verified: !!c.verified, file_path: c.file_path })),
    note: hasData
      ? 'Answer ONLY from the passages, catalogMatches and certificateMatches above. Cite filenames. Never invent specs, prices or certificate numbers.'
      : 'No matching indexed passage, product or certificate found. Say clearly that nothing was found; do not guess.',
  };
}

module.exports = {
  FAMILY_RULES,
  inferFamily,
  getProfileSummary,
  findAssets,
  askKnowledge,
};
