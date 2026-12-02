// Mergen OS - Business modulu: teklif/proforma taslagi ve datasheet/sertifika paketi (B6 / P7)
// KURALLAR:
// - Yalniz verified=1 fiyat kalemleri teklife girer; dogrulanmamis fiyat acik hatayla reddedilir.
// - Cikti YALNIZ data/exports/business/<firma>/ altina yazilir (yol kacisi engelli).
// - Kaynak dosyalar kopyalanir, ASLA degistirilmez/tasinmaz/silinmez. Yeni npm paketi yok.
'use strict';

const fs = require('fs');
const path = require('path');
const { DATA_DIR } = require('../core/db');
const { store: defaultStore } = require('./store');

function safeSegment(raw, fallback = 'item') {
  const s = String(raw == null ? '' : raw).trim();
  if (s.includes('..') || /[/\\:]/.test(s)) {
    throw Object.assign(new Error('PATH_ESCAPE_BLOCKED: Gecersiz yol parcasi.'), { code: 'PATH_ESCAPE_BLOCKED' });
  }
  const clean = s.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^[._-]+|[._-]+$/g, '');
  return clean || fallback;
}

function safeExportPath(baseExportsDir, ...segments) {
  const root = path.resolve(baseExportsDir);
  for (const seg of segments) {
    if (String(seg || '').includes('..') || path.isAbsolute(String(seg || ''))) {
      throw Object.assign(new Error('PATH_ESCAPE_BLOCKED: data/exports disina yazma reddedildi.'), { code: 'PATH_ESCAPE_BLOCKED' });
    }
  }
  const target = path.resolve(root, ...segments);
  const rel = path.relative(root, target);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw Object.assign(new Error('PATH_ESCAPE_BLOCKED: data/exports disina yazma reddedildi.'), { code: 'PATH_ESCAPE_BLOCKED' });
  }
  return target;
}

function exportsBase(dataDir = DATA_DIR) {
  return path.resolve(dataDir, 'exports', 'business');
}

const EXPORT_MIME = Object.freeze({
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf',
});

function resolveExportFile(companySlug, rawPath, { dataDir = DATA_DIR } = {}) {
  const safeSlug = safeSegment(companySlug, 'company');
  const companyRoot = safeExportPath(exportsBase(dataDir), safeSlug);
  const raw = typeof rawPath === 'string' ? rawPath.trim() : '';
  if (!raw || raw.length > 1000 || raw.includes('\0') || /^(?:\\\\|\/\/)/.test(raw) || /^[a-zA-Z]:(?![/\\])/.test(raw)) {
    throw Object.assign(new Error('PATH_ESCAPE_BLOCKED: Gecersiz export yolu.'), { code: 'PATH_ESCAPE_BLOCKED' });
  }
  if (raw.split(/[/\\]+/).includes('..')) {
    throw Object.assign(new Error('PATH_ESCAPE_BLOCKED: Yol kacisi engellendi.'), { code: 'PATH_ESCAPE_BLOCKED' });
  }

  const isWin = process.platform === 'win32';
  const norm = p => (isWin ? p.toLowerCase() : p);

  let candidate;
  if (path.isAbsolute(raw)) {
    const resolvedRaw = path.resolve(raw);
    if (norm(path.parse(resolvedRaw).root) !== norm(path.parse(companyRoot).root)) {
      throw Object.assign(new Error('PATH_ESCAPE_BLOCKED: Farkli surucu reddedildi.'), { code: 'PATH_ESCAPE_BLOCKED' });
    }
    candidate = resolvedRaw;
  } else {
    candidate = path.resolve(companyRoot, raw);
  }

  const companyPrefix = companyRoot.endsWith(path.sep) ? companyRoot : companyRoot + path.sep;
  if (!norm(candidate).startsWith(norm(companyPrefix))) {
    throw Object.assign(new Error('PATH_ESCAPE_BLOCKED: Firma export klasoru disina erisim engellendi.'), { code: 'PATH_ESCAPE_BLOCKED' });
  }

  const preExt = path.extname(candidate).toLowerCase();
  if (!EXPORT_MIME[preExt]) {
    throw Object.assign(new Error('OUTPUT_TYPE_REJECTED: Desteklenmeyen export dosya turu.'), { code: 'OUTPUT_TYPE_REJECTED' });
  }

  let baseReal;
  try {
    baseReal = fs.realpathSync(companyRoot);
  } catch (e) {
    throw Object.assign(new Error('EXPORT_NOT_FOUND: Export klasoru bulunamadi.'), { code: 'EXPORT_NOT_FOUND' });
  }
  let realFile;
  try {
    realFile = fs.realpathSync(candidate);
  } catch (e) {
    throw Object.assign(new Error('EXPORT_NOT_FOUND: Export dosyasi bulunamadi.'), { code: 'EXPORT_NOT_FOUND' });
  }

  const realPrefix = baseReal.endsWith(path.sep) ? baseReal : baseReal + path.sep;
  if (!norm(realFile).startsWith(norm(realPrefix))) {
    throw Object.assign(new Error('PATH_ESCAPE_BLOCKED: Sembolik bag kacisi engellendi.'), { code: 'PATH_ESCAPE_BLOCKED' });
  }

  const mime = EXPORT_MIME[path.extname(realFile).toLowerCase()];
  if (!mime) {
    throw Object.assign(new Error('OUTPUT_TYPE_REJECTED: Desteklenmeyen export dosya turu.'), { code: 'OUTPUT_TYPE_REJECTED' });
  }
  let st;
  try {
    st = fs.statSync(realFile);
  } catch (e) {
    throw Object.assign(new Error('EXPORT_NOT_FOUND: Export dosyasi bulunamadi.'), { code: 'EXPORT_NOT_FOUND' });
  }
  if (!st.isFile()) {
    throw Object.assign(new Error('EXPORT_NOT_FOUND: Export dosyasi bulunamadi.'), { code: 'EXPORT_NOT_FOUND' });
  }

  return {
    abs: realFile,
    rel: path.relative(baseReal, realFile).replace(/\\/g, '/'),
    mime,
    bytes: st.size,
  };
}

function listExports(companySlug, { dataDir = DATA_DIR } = {}) {
  const safeSlug = safeSegment(companySlug, 'company');
  const companyRoot = safeExportPath(exportsBase(dataDir), safeSlug);
  if (!fs.existsSync(companyRoot)) return [];
  let baseReal;
  try {
    baseReal = fs.realpathSync(companyRoot);
  } catch (e) {
    return [];
  }
  const isWin = process.platform === 'win32';
  const norm = p => (isWin ? p.toLowerCase() : p);
  const realPrefix = baseReal.endsWith(path.sep) ? baseReal : baseReal + path.sep;
  const out = [];
  const stack = [{ dir: baseReal, depth: 0 }];
  while (stack.length) {
    const { dir, depth } = stack.pop();
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { continue; }
    for (const ent of entries) {
      if (ent.name.startsWith('.')) continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (depth < 3) stack.push({ dir: full, depth: depth + 1 });
      } else if (ent.isFile()) {
        const ext = path.extname(ent.name).toLowerCase();
        if (!EXPORT_MIME[ext]) continue;
        let realFile;
        try { realFile = fs.realpathSync(full); } catch (e) { continue; }
        if (!norm(realFile).startsWith(norm(realPrefix))) continue;
        let st;
        try { st = fs.statSync(realFile); } catch (e) { continue; }
        if (!st.isFile()) continue;
        const rel = path.relative(baseReal, realFile).replace(/\\/g, '/');
        out.push({
          rel,
          name: ent.name,
          kind: rel.startsWith('quotes/') ? 'quote' : 'pack',
          bytes: st.size,
          mtime: st.mtime.toISOString(),
        });
      }
    }
  }
  out.sort((a, b) => a.rel.localeCompare(b.rel));
  return out;
}

function draftQuote(companyId, opts = {}, { store = defaultStore, dataDir = DATA_DIR, year = new Date().getFullYear() } = {}) {
  const company = store.getCompany(companyId);
  if (!company) throw new Error('company not found');
  const reqLines = Array.isArray(opts.lines) ? opts.lines : [];
  if (!reqLines.length) throw new Error('lines is required (at least one SKU + qty)');

  const currency = String(opts.currency || 'USD').toUpperCase();
  const incoterm = String(opts.incoterm || 'EXW').toUpperCase();
  const paymentTerms = String(opts.payment_terms || (company.profile && company.profile.default_payment_terms) || '100% advance T/T').trim();
  const validityDays = Math.max(1, Number(opts.validity_days) || 30);
  const discountPct = Math.max(0, Math.min(90, Number(opts.discount_pct) || 0));
  const freight = Math.max(0, Number(opts.freight) || 0);
  const fxRate = Number(opts.exchange_rate) > 0 ? Number(opts.exchange_rate) : 1;

  const prodList = store.listProducts(company.id, { limit: 500 });
  const prodBySku = new Map(prodList.map(p => [p.sku, p]));

  const resolvedLines = [];
  let subtotal = 0;

  for (const l of reqLines) {
    const sku = String(l.sku || '').trim();
    const qty = Math.max(1, Number(l.qty) || 1);
    if (!sku) throw new Error('line sku is required');

    // ONLY verified=1 price items are accepted
    const verifiedItems = store.listPriceItems(company.id, { sku, verified: true });
    const match = verifiedItems.find(i => i.currency === currency) || verifiedItems[0];
    if (!match) {
      throw Object.assign(
        new Error(`UNVERIFIED_PRICE: No verified (verified=1) price found for SKU ${sku}. Verify the price first.`),
        { code: 'UNVERIFIED_PRICE', sku },
      );
    }
    const needsFx = match.currency !== currency && fxRate !== 1;
    const rawUnit = Number(match.amount);
    const unitPrice = Math.round((needsFx ? rawUnit * fxRate : rawUnit) * 100) / 100;
    const lineTotal = Math.round(unitPrice * qty * 100) / 100;
    subtotal = Math.round((subtotal + lineTotal) * 100) / 100;
    const prod = prodBySku.get(sku);
    resolvedLines.push({
      sku,
      description: match.description || (prod && prod.name_en) || sku,
      hs_code: (prod && prod.specs && prod.specs.hs_code) || '',
      unit: match.unit || 'pcs',
      qty,
      unit_price: unitPrice,
      base_currency: match.currency,
      currency,
      fx_rate: needsFx ? fxRate : 1,
      line_total: lineTotal,
      price_item_id: match.id,
    });
  }

  const discountAmt = Math.round(subtotal * (discountPct / 100) * 100) / 100;
  const total = Math.round((subtotal - discountAmt + freight) * 100) / 100;
  // Store commercial summary metadata in a special non-line meta object if discount/freight/fx applied, or on first line meta
  if (discountPct > 0 || freight > 0 || fxRate !== 1) {
    resolvedLines[0]._meta = { subtotal, discount_pct: discountPct, discount_amount: discountAmt, freight, fx_rate: fxRate };
  }

  const prefix = String(opts.prefix || company.slug.slice(0, 3) || 'BIZ').toUpperCase();
  const number = store.nextQuoteNumber(company.id, prefix, year);

  const safeSlug = safeSegment(company.slug, 'company');
  const outDir = safeExportPath(exportsBase(dataDir), safeSlug, 'quotes');
  const outFile = safeExportPath(exportsBase(dataDir), safeSlug, 'quotes', `${safeSegment(number)}.md`);
  fs.mkdirSync(outDir, { recursive: true });

  const md = [
    `# PROFORMA / QUOTATION DRAFT: ${number}`,
    '',
    `- **Company:** ${company.name}`,
    `- **Currency:** ${currency}${fxRate !== 1 ? ` (FX rate: ${fxRate})` : ''}`,
    `- **Incoterm:** ${incoterm}`,
    `- **Payment Terms:** ${paymentTerms}`,
    `- **Validity:** ${validityDays} days`,
    `- **Status:** DRAFT (not sent)`,
    '',
    '| SKU | Description | HS Code | Qty | Unit | Unit Price | Line Total |',
    '|---|---|---|---:|---|---:|---:|',
    ...resolvedLines.map(r => `| ${r.sku} | ${r.description} | ${r.hs_code || '—'} | ${r.qty} | ${r.unit} | ${r.unit_price.toFixed(2)} | ${r.line_total.toFixed(2)} |`),
    '',
    ...(discountPct > 0 ? [`- **Subtotal:** ${subtotal.toFixed(2)} ${currency}`, `- **Discount (${discountPct}%):** -${discountAmt.toFixed(2)} ${currency}`] : []),
    ...(freight > 0 ? [`- **Freight / Shipping:** ${freight.toFixed(2)} ${currency}`] : []),
    `**TOTAL:** ${total.toFixed(2)} ${currency}`,
    '',
    '> *Generated from verified price items only. Review before sending manually.*',
    '',
  ].join('\n');
  fs.writeFileSync(outFile, md, 'utf8');

  const quote = store.saveQuote(company.id, {
    deal_id: opts.deal_id ?? null,
    number,
    currency,
    incoterm,
    payment_terms: paymentTerms,
    validity_days: validityDays,
    lines: resolvedLines,
    total,
    status: 'draft',
    file_path: outFile,
    source: 'biz_quote_draft',
  });

  // Optional: sync linked deal amount & stage -> quote_sent
  let syncedDeal = null;
  if (opts.sync_deal && opts.deal_id) {
    try {
      store.updateDeal(Number(opts.deal_id), { amount: total, currency });
      const curD = store.getDeal(Number(opts.deal_id));
      if (curD && !['quote_sent', 'negotiation', 'won', 'partner', 'lost'].includes(curD.stage)) {
        syncedDeal = store.setDealStage(curD.id, 'quote_sent');
      } else {
        syncedDeal = curD;
      }
    } catch (e) {}
  }

  return {
    ok: true,
    quote,
    syncedDeal,
    file_path: outFile,
    note: 'Quote draft created from verified prices only; not sent automatically.',
  };
}

function buildDatasheetPack(companyId, opts = {}, { store = defaultStore, dataDir = DATA_DIR } = {}) {
  const company = store.getCompany(companyId);
  if (!company) throw new Error('company not found');
  const skus = Array.isArray(opts.skus) ? opts.skus.map(s => String(s || '').trim()).filter(Boolean) : [];
  if (!skus.length) throw new Error('skus array is required');

  const rawPack = opts.pack_name != null ? String(opts.pack_name) : (opts.deal_id ? `deal-${opts.deal_id}` : `pack-${Date.now()}`);
  const safeSlug = safeSegment(company.slug, 'company');
  const safePack = safeSegment(rawPack, 'pack');
  const packDir = safeExportPath(exportsBase(dataDir), safeSlug, 'packs', safePack);
  fs.mkdirSync(packDir, { recursive: true });

  const copied = [];
  const missing = [];
  const seenSrc = new Set();

  const copyOnce = (kind, label, srcPath) => {
    if (!srcPath || !fs.existsSync(srcPath)) {
      missing.push({ kind, label, path: srcPath || null });
      return;
    }
    const resolved = path.resolve(srcPath);
    if (seenSrc.has(resolved)) return;
    seenSrc.add(resolved);
    const destName = safeSegment(path.basename(resolved), 'file.pdf');
    const dest = safeExportPath(packDir, destName);
    fs.copyFileSync(resolved, dest);
    copied.push({ kind, label, source: resolved, file: destName, dest });
  };

  for (const sku of skus) {
    const prod = store.getProduct(company.id, sku);
    if (prod && prod.datasheet_path) copyOnce('datasheet', sku, prod.datasheet_path);
    else missing.push({ kind: 'datasheet', label: sku, path: prod ? prod.datasheet_path : null });

    const certs = store.listCertificates(company.id, { sku });
    for (const c of certs) {
      if (c.file_path) copyOnce('certificate', `${c.standard} (${sku})`, c.file_path);
    }
  }

  const indexPath = safeExportPath(packDir, 'INDEX.md');
  const indexMd = [
    `# Datasheet & Certificate Pack: ${safePack}`,
    `- Company: ${company.name}`,
    `- SKUs: ${skus.join(', ')}`,
    '',
    '## Included Files',
    ...(copied.length ? copied.map(c => `- [${c.kind}] ${c.label}: \`${c.file}\``) : ['- (none)']),
    '',
    ...(missing.length ? ['## Missing Files', ...missing.map(m => `- [${m.kind}] ${m.label}`), ''] : []),
  ].join('\n');
  fs.writeFileSync(indexPath, indexMd, 'utf8');

  return {
    ok: true,
    packDir,
    indexPath,
    copied,
    missing,
    note: 'Kaynak dosyalar salt-okunur kopyalandi; orijinal klasor degistirilmedi.',
  };
}

function agencyAgreementNotice() {
  return 'Acente sözleşmesi şablonu yalnız alan doldurma taslağıdır. Hukuki metin değiştirilmez; gönderimden önce hukuki kontrol gerekir.';
}

function renderQuotePrintHtml(quote, company, deal = null, account = null) {
  const esc = v => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const lines = Array.isArray(quote.lines) ? quote.lines : [];
  const meta = (lines[0] && lines[0]._meta) || {};
  const prof = (company && company.profile) || {};
  const logoHtml = prof.logo_path
    ? `<img src="/api/business/asset?company=${encodeURIComponent(company.slug)}&path=${encodeURIComponent(prof.logo_path)}" alt="${esc(company.name)}" style="max-height:48px;max-width:180px;object-fit:contain;margin-bottom:6px;display:block">`
    : '';
  const rows = lines.map(r => `<tr>
    <td><code>${esc(r.sku)}</code></td>
    <td>${esc(r.description || r.sku)}</td>
    <td><code>${esc(r.hs_code || '—')}</code></td>
    <td style="text-align:right">${Number(r.qty || 1)}</td>
    <td>${esc(r.unit || 'pcs')}</td>
    <td style="text-align:right">${Number(r.unit_price || 0).toFixed(2)}</td>
    <td style="text-align:right"><strong>${Number(r.line_total || 0).toFixed(2)}</strong></td>
  </tr>`).join('');

  const bankBlock = (prof.bank_name || prof.iban || prof.swift)
    ? `<div class="box" style="margin-top:16px"><strong>Seller Bank Details</strong>
        ${prof.bank_name ? `<div>Bank: ${esc(prof.bank_name)}</div>` : ''}
        ${prof.iban ? `<div>IBAN: <code>${esc(prof.iban)}</code></div>` : ''}
        ${prof.swift ? `<div>SWIFT / BIC: <code>${esc(prof.swift)}</code></div>` : ''}
      </div>`
    : '';

  const totalsHtml = [
    meta.discount_pct > 0 ? `<div>Subtotal: ${Number(meta.subtotal || 0).toFixed(2)} ${esc(quote.currency)}</div>` : '',
    meta.discount_pct > 0 ? `<div>Discount (${Number(meta.discount_pct)}%): -${Number(meta.discount_amount || 0).toFixed(2)} ${esc(quote.currency)}</div>` : '',
    meta.freight > 0 ? `<div>Freight / Shipping: ${Number(meta.freight).toFixed(2)} ${esc(quote.currency)}</div>` : '',
    `<div style="font-size:17px;margin-top:4px"><strong>GRAND TOTAL: ${Number(quote.total || 0).toFixed(2)} ${esc(quote.currency)}</strong></div>`,
    meta.fx_rate && meta.fx_rate !== 1 ? `<div style="font-size:11.5px;color:#555">Applied exchange rate: ${meta.fx_rate}</div>` : '',
  ].filter(Boolean).join('');

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Proforma ${esc(quote.number)}</title>
<style>
  body{font:13.5px/1.5 Inter,system-ui,-apple-system,"Segoe UI",sans-serif;color:#111;margin:28px auto;max-width:940px;padding:0 16px}
  .hdr{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0891b2;padding-bottom:12px;margin-bottom:18px}
  .meta{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:18px;font-size:13px}
  .box{border:1px solid #d0d5dd;border-radius:8px;padding:10px 12px}
  table{width:100%;border-collapse:collapse;margin-top:10px;font-size:12.5px}
  th,td{border:1px solid #d0d5dd;padding:7px 8px;text-align:left}
  th{background:#f5f7fa;font-size:11.5px;text-transform:uppercase;letter-spacing:.05em}
  .tot{margin-top:14px;text-align:right;font-size:13.5px}
  .foot{margin-top:24px;font-size:12px;color:#555;border-top:1px solid #d0d5dd;padding-top:10px}
  .noprint{margin-bottom:16px;text-align:right}
  .noprint button{padding:7px 14px;border-radius:6px;border:1px solid #0891b2;background:#0891b2;color:#fff;cursor:pointer;font-weight:600}
  @media print{.noprint{display:none}body{margin:0;max-width:none}}
</style></head><body>
<div class="noprint"><button onclick="window.print()">Print / Save as PDF</button></div>
<div class="hdr">
  <div>${logoHtml}<h1 style="margin:0;font-size:20px">${esc(company.legal_name || company.name)}</h1><div>${esc(company.tagline || '')}</div>
    ${prof.address ? `<div style="font-size:12px;color:#444">${esc(prof.address)}</div>` : ''}
    <div style="font-size:12px;color:#444">${[company.website, company.email_public, company.phone_public || prof.whatsapp_phone, prof.tax_id ? ('Tax ID: ' + prof.tax_id) : ''].filter(Boolean).map(esc).join(' · ')}</div>
  </div>
  <div style="text-align:right"><div style="font-size:18px;font-weight:700;color:#0f172a">PROFORMA INVOICE</div><div><strong>No:</strong> ${esc(quote.number)}</div><div><strong>Date:</strong> ${esc(String(quote.created || '').slice(0, 10))}</div><div><strong>Status:</strong> ${esc(quote.status)}</div></div>
</div>
<div class="meta">
  <div class="box"><strong>Buyer / Project</strong><div>${esc((account && account.name) || '—')}</div><div>${esc((deal && deal.title) || '')}</div><div>${esc((account && account.country) || (deal && deal.country) || '')}</div></div>
  <div class="box"><strong>Commercial Terms</strong><div>Incoterm: <strong>${esc(quote.incoterm)}</strong></div><div>Currency: <strong>${esc(quote.currency)}</strong></div><div>Payment: <strong>${esc(quote.payment_terms || '100% advance T/T')}</strong></div><div>Validity: <strong>${Number(quote.validity_days || 30)} days</strong></div></div>
</div>
<table><thead><tr><th>SKU</th><th>Description</th><th>HS Code</th><th style="text-align:right">Qty</th><th>Unit</th><th style="text-align:right">Unit Price</th><th style="text-align:right">Line Total</th></tr></thead><tbody>${rows}</tbody></table>
<div class="tot">${totalsHtml}</div>
${bankBlock}
<div class="foot">Generated from verified price items only. Review before sending manually.</div>
</body></html>`;
}

module.exports = {
  safeSegment,
  safeExportPath,
  exportsBase,
  EXPORT_MIME,
  resolveExportFile,
  listExports,
  draftQuote,
  buildDatasheetPack,
  renderQuotePrintHtml,
  agencyAgreementNotice,
};
