// Mergen OS - Business modulu: modelsiz ice aktarici (klasor tarama, Markdown tablo, CSV) - B1 & B3
// KURAL: assets_dir SALT-OKUNURDUR (yazma/tasima/silme yok). dryRun varsayilandir; yazma yalniz apply:true ile.
'use strict';

const fs = require('fs');
const path = require('path');
const { store: defaultStore } = require('./store');
const { inferFamily } = require('./profile');

// Plan B1 SKU desenleri (modelsiz; dosya adlarindaki _ ve - ayiricilariyla da eslesir)
const SKU_RX = /(?<![A-Z0-9])(I-\d{4}(?:-[A-Z0-9]+)*|C-\d{4}(?:-[A-Z0-9]+)*|AL\d{4}-[A-Z]+-IP|AXDB\d{2}[A-Z0-9-]*|HCS\d{4}[A-Z0-9-]*)(?![A-Z0-9])/gi;

function extractSkus(str) {
  const s = String(str || '');
  const found = [];
  const seen = new Set();
  for (const m of s.matchAll(SKU_RX)) {
    const sku = m[1].toUpperCase();
    if (!seen.has(sku)) { seen.add(sku); found.push(sku); }
  }
  return found;
}

function extractStandard(relPath) {
  const p = String(relPath || '').replace(/\\/g, '/');
  const en54 = p.match(/EN[-_\s]?54[-_\s]?(\d+(?:[-.]\d+)?)/i);
  if (en54) return 'EN 54-' + en54[1];
  if (/CE[\s_-]*Uygunluk|CPR[-_\s]?\d+|CE[-_\s]?CPR/i.test(p)) return 'CE-CPR';
  const iso = p.match(/ISO[-_\s]?9001(?:[:_-](\d{4}))?/i);
  if (iso) return iso[1] ? `ISO 9001:${iso[1]}` : 'ISO 9001';
  if (/(?:^|[/_\s-])TSE(?:[/_\s.-]|$)/i.test(p)) return 'TSE';
  if (/(?:^|[/_\s-])ESL(?:[/_\s.-]|$)/i.test(p)) return 'ESL';
  if (/(?:^|[/_\s-])LVT(?:[/_\s.-]|$)/i.test(p)) return 'LVT';
  return null;
}

function extractNameFromFilename(sku, base) {
  const cleanBase = String(base || '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  const escaped = String(sku || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let rest = cleanBase
    .replace(new RegExp(`\\(${escaped}\\)`, 'ig'), '')
    .replace(new RegExp(`^(?:[IC]-\\d{4}(?:-[A-Z0-9]+)*\\s+)*${escaped}\\b[:\\s-]*`, 'i'), '')
    .replace(/\bdatasheet\b/ig, '')
    .replace(/\.(?:png|jpg|jpeg|pdf|webp)$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (/^[\d\s_-]+$/.test(rest)) return '';
  return rest.length >= 3 ? rest : '';
}

function extractCertMeta(relPath) {
  const base = path.basename(String(relPath || ''), path.extname(String(relPath || '')));
  let number = null;
  let issuer = '';
  const cpr = base.match(/(?:^|[\s_-])([A-Z]+-CPR-\d+|CPR-\d+|ESL-\d{2}-\d+)(?:$|[\s_-])/i);
  if (cpr) number = cpr[1].toUpperCase();
  if (/\bESL\b/i.test(base)) issuer = 'ESL';
  else if (/\bTSE\b/i.test(relPath)) issuer = 'TSE';
  else if (/\bCE[\s_-]*Uygunluk|\bCPR\b/i.test(relPath)) issuer = 'CE / CPR';
  return { number, issuer };
}

function walkReadOnly(rootDir, maxFiles = 5000) {
  const files = [];
  const stack = [path.resolve(rootDir)];
  while (stack.length && files.length < maxFiles) {
    const dir = stack.pop();
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { continue; }
    for (const ent of entries) {
      if (ent.name.startsWith('.')) continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) stack.push(full);
      else if (ent.isFile()) files.push(full);
    }
  }
  return files.sort();
}

function scanAssetsDir(rootDir, { companyId, apply = false, store = defaultStore } = {}) {
  if (!rootDir || !fs.existsSync(rootDir)) throw new Error('assets_dir not found: ' + rootDir);
  if (apply && !companyId) throw new Error('companyId is required when apply=true');

  const resolvedRoot = path.resolve(rootDir);
  const allFiles = walkReadOnly(resolvedRoot);

  const productsMap = new Map(); // sku -> { sku, familyCode, datasheet_path, image_path, manual_path }
  const certificates = [];
  const priceLists = [];
  const unassigned = [];

  const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg']);
  const DOC_EXT = new Set(['.pdf', '.docx', '.doc']);

  for (const full of allFiles) {
    const rel = path.relative(resolvedRoot, full).replace(/\\/g, '/');
    const ext = path.extname(full).toLowerCase();
    const base = path.basename(full, ext);
    const lowRel = rel.toLowerCase();

    // 1. Fiyat listeleri
    if (/fiyat\s*list|price\s*list/i.test(lowRel) && ext === '.pdf') {
      const cur = /\bEUR\b/i.test(base) ? 'EUR' : /\bTRY\b|\bTL\b/i.test(base) ? 'TRY' : 'USD';
      const kind = /dist/i.test(base) ? 'distributor' : /proj/i.test(base) ? 'project' : 'list';
      priceLists.push({ name: base, kind, currency: cur, file_path: full, verified: 0 });
      continue;
    }

    // 2. Sertifikalar
    const isCertDir = /sertifika|certificat|ce\s*uygunluk|en\s*54|lvt\s*test/i.test(lowRel);
    const std = extractStandard(rel);
    if ((isCertDir || std) && DOC_EXT.has(ext) && (std || isCertDir)) {
      if (std) {
        const skus = extractSkus(rel);
        const meta = extractCertMeta(rel);
        certificates.push({ standard: std, number: meta.number, issuer: meta.issuer, product_skus: skus, file_path: full, verified: 0 });
        continue;
      }
    }

    // 3. Urun datasheet / gorsel / kilavuz (SKU eslesmesi zorunlu, tahmin yok)
    const skus = extractSkus(base);
    if (skus.length > 0 && (DOC_EXT.has(ext) || IMAGE_EXT.has(ext))) {
      for (const sku of skus) {
        const cur = productsMap.get(sku) || { sku, name_en: '', family: inferFamily(sku, rel), datasheet_path: '', image_path: '', manual_path: '' };
        const parsedName = extractNameFromFilename(sku, base);
        if (parsedName && (!cur.name_en || !IMAGE_EXT.has(ext))) {
          cur.name_en = parsedName;
        }
        if (IMAGE_EXT.has(ext)) {
          if (!cur.image_path) cur.image_path = full;
        } else if (/manual|kilavuz|kılavuz|user.?guide/i.test(lowRel)) {
          if (!cur.manual_path) cur.manual_path = full;
        } else {
          if (!cur.datasheet_path) cur.datasheet_path = full;
        }
        productsMap.set(sku, cur);
      }
      continue;
    }

    unassigned.push(rel);
  }

  const products = [...productsMap.values()];
  const counts = { added: 0, updated: 0, skipped: 0, unassigned: unassigned.length };

  if (apply) {
    const familyCache = new Map();
    const ensureFamilyId = fam => {
      if (!fam) return null;
      if (familyCache.has(fam.code)) return familyCache.get(fam.code);
      const row = store.upsertFamily(companyId, { code: fam.code, name_en: fam.name_en, name_tr: fam.name_tr, source: 'import:assets_dir' });
      familyCache.set(fam.code, row.id);
      return row.id;
    };

    for (const p of products) {
      const ex = store.getProduct(companyId, p.sku);
      store.upsertProduct(companyId, {
        family_id: ensureFamilyId(p.family),
        sku: p.sku,
        name_en: (p.name_en && (!ex || !ex.name_en || ex.name_en === p.sku)) ? p.name_en : undefined,
        datasheet_path: p.datasheet_path || undefined,
        image_path: p.image_path || undefined,
        manual_path: p.manual_path || undefined,
        source: 'import:assets_dir',
      });
      if (ex) counts.updated++; else counts.added++;
    }
    for (const c of certificates) {
      store.addCertificate(companyId, {
        standard: c.standard,
        number: c.number || undefined,
        issuer: c.issuer || undefined,
        product_skus: c.product_skus,
        file_path: c.file_path,
        verified: 0,
        source: 'import:assets_dir',
      });
      counts.added++;
    }
    for (const pl of priceLists) {
      store.addPriceList(companyId, {
        name: pl.name,
        kind: pl.kind,
        currency: pl.currency,
        file_path: pl.file_path,
        verified: 0,
        source: 'import:assets_dir',
      });
      counts.added++;
    }
  }

  return {
    dryRun: !apply,
    applied: !!apply,
    rootDir: resolvedRoot,
    totalFiles: allFiles.length,
    products,
    certificates,
    priceLists,
    unassigned,
    counts,
  };
}

// ---- Markdown Set 1 tablo ayristirici (saf, modelsiz)
// Bicim:
//   #### 1. Firma Adi *(aciklama / ulke)*
//   | Ad Soyad | Unvan / Rol | Konum | LinkedIn Profili |
const COUNTRY_HINTS = [
  ['TR', /\b(turkey|türkiye|turkiye|istanbul|ankara|izmir|bursa|kocaeli)\b/i],
  ['IQ', /\b(iraq|irak|baghdad|erbil|basra)\b/i],
  ['LY', /\b(libya|tripoli|benghazi)\b/i],
  ['AZ', /\b(azerbaijan|azerbaycan|baku|bakü)\b/i],
  ['UZ', /\b(uzbekistan|özbekistan|tashkent)\b/i],
  ['KZ', /\b(kazakhstan|kazakistan|almaty|astana)\b/i],
  ['AE', /\b(uae|dubai|abu dhabi|emirates)\b/i],
  ['SA', /\b(saudi|riyadh|jeddah|ksa)\b/i],
  ['QA', /\b(qatar|doha)\b/i],
  ['EG', /\b(egypt|cairo|mısır)\b/i],
  ['JO', /\b(jordan|amman|ürdün)\b/i],
];

function inferCountry(text) {
  const s = String(text || '');
  for (const [code, rx] of COUNTRY_HINTS) if (rx.test(s)) return code;
  return '';
}

function inferRole(title) {
  const t = String(title || '').toLowerCase();
  if (/(ceo|cto|coo|owner|founder|partner|director|gm|general manager|managing|vp|head|chief|müdür|direktör|kurucu|ortak)/i.test(t)) return 'decision_maker';
  if (/(procurement|purchasing|buyer|supply|satın\s*alma|tedarik)/i.test(t)) return 'procurement';
  if (/(engineer|technical|project|mühendis|teknik|proje)/i.test(t)) return 'technical';
  return 'influencer';
}

function cleanMdLink(cell) {
  const s = String(cell || '').trim();
  const m = s.match(/\((https?:\/\/[^)\s]+)\)/);
  if (m) return m[1];
  const u = s.match(/(https?:\/\/[^\s|]+)/);
  return u ? u[1] : '';
}

function normPersonName(s) {
  return String(s || '').replace(/\*+/g, '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('tr');
}

// "### Gönderilen N Karar Verici ..." bolumu varsa yalniz orada adi gecenleri cikarir
function extractInvitedNames(markdown) {
  const lines = String(markdown || '').replace(/\r/g, '').split('\n');
  let inSent = false;
  let foundSection = false;
  const names = new Set();
  for (const raw of lines) {
    const line = raw.trim();
    if (/^#{2,4}\s+.*(gönderilen|gonderilen|invited|sent\s+invites?).*(karar\s*verici|contacts?|leads?)?/i.test(line)) {
      inSent = true;
      foundSection = true;
      continue;
    }
    if (inSent) {
      if (!line) continue;
      if (/^#{1,4}\s+/.test(line) || /^-{3,}$/.test(line)) { inSent = false; continue; }
      const m = line.match(/^[-*]\s+[^:]+:\s*(.+)$/);
      if (m) {
        const listStr = m[1].replace(/\*\*?/g, '');
        for (const part of listStr.split(/[,;]+/)) {
          const clean = normPersonName(part.replace(/\([^)]*\)/g, ''));
          if (clean.length >= 2) names.add(clean);
        }
      }
    }
  }
  return foundSection && names.size > 0 ? names : null;
}

function parseMarkdownLeads(markdown) {
  const lines = String(markdown || '').replace(/\r/g, '').split('\n');
  const invitedSet = extractInvitedNames(markdown);
  const groups = [];
  let cur = null;
  let inTable = false;

  for (const raw of lines) {
    const line = raw.trim();
    const h = line.match(/^#{2,4}\s+(?:\d+[.)]\s+)?(.+?)(?:\s*\*?\(([^)]+)\)\*?)?\s*$/);
    if (h) {
      const name = h[1].replace(/\*+/g, '').trim();
      const note = (h[2] || '').replace(/\*+/g, '').trim();
      cur = { accountName: name, note, country: inferCountry(name + ' ' + note), contacts: [] };
      groups.push(cur);
      inTable = false;
      continue;
    }
    if (!cur) continue;
    if (/^\|.*\|$/.test(line)) {
      const cells = line.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      if (cells.every(c => /^:?-{2,}:?$/.test(c))) { inTable = true; continue; }
      if (!inTable && /(ad\s*soyad|name)/i.test(cells[0] || '')) { continue; }
      if (inTable && cells.length >= 2 && cells[0]) {
        const name = cells[0].replace(/\*+/g, '').trim();
        const title = (cells[1] || '').replace(/\*+/g, '').trim();
        const loc = (cells[2] || '').replace(/\*+/g, '').trim();
        const linkedin = cleanMdLink(cells[3] || '');
        const country = inferCountry(loc) || cur.country;
        const lang = country === 'TR' ? 'tr' : 'en';
        const connState = invitedSet ? (invitedSet.has(normPersonName(name)) ? 'invited' : 'none') : 'invited';
        cur.contacts.push({
          name,
          title,
          location: loc,
          country,
          lang,
          role: inferRole(title),
          linkedin_url: linkedin,
          connection_state: connState,
        });
        if (!cur.country && country) cur.country = country;
      }
    } else {
      inTable = false;
    }
  }
  return groups.filter(g => g.contacts.length > 0);
}

function importMarkdownLeads(companyId, markdown, { apply = false, source = 'import:markdown', store = defaultStore } = {}) {
  if (apply && !companyId) throw new Error('companyId is required when apply=true');
  const groups = parseMarkdownLeads(markdown);
  const report = {
    dryRun: !apply,
    applied: !!apply,
    accounts: groups.map(g => ({ name: g.accountName, country: g.country, contactCount: g.contacts.length })),
    contacts: groups.flatMap(g => g.contacts.map(c => ({ ...c, account: g.accountName }))),
    conflicts: [],
    counts: { added: 0, updated: 0, skipped: 0, conflicts: 0 },
  };

  for (const g of groups) {
    let accId = null;
    if (apply) {
      const acc = store.upsertAccount(companyId, {
        name: g.accountName,
        country: g.country,
        owner_note: g.note,
        source,
      });
      accId = acc.id;
    }
    for (const c of g.contacts) {
      const dup = companyId ? store.findDuplicateContact(companyId, { linkedin_url: c.linkedin_url, name: c.name, account_id: accId, country: c.country }) : null;
      if (dup) {
        report.conflicts.push({ name: c.name, account: g.accountName, matchBy: dup.matchBy, existingContactId: dup.contact.contact_id });
        report.counts.conflicts++;
        report.counts.skipped++;
        continue;
      }
      if (apply) {
        store.upsertContact(companyId, {
          account_id: accId,
          name: c.name,
          title: c.title,
          country: c.country,
          lang: c.lang,
          role: c.role,
          linkedin_url: c.linkedin_url,
          connection_state: c.connection_state || 'none',
          stage: c.connection_state === 'invited' ? 'contacted' : 'lead',
          source,
        });
        report.counts.added++;
      }
    }
  }
  return report;
}

// ---- CSV ayristirici ve ice aktarici (modelsiz)
function parseCsv(text) {
  const s = String(text || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQ = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQ) {
      if (ch === '"' && s[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') inQ = false;
      else field += ch;
    } else if (ch === '"') {
      inQ = true;
    } else if (ch === ',' || ch === ';') {
      row.push(field.trim()); field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(field.trim()); field = '';
      if (row.some(c => c !== '')) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field.trim());
    if (row.some(c => c !== '')) rows.push(row);
  }
  if (!rows.length) return { headers: [], records: [] };
  const headers = rows[0];
  const records = rows.slice(1).map(r => {
    const obj = {};
    headers.forEach((h, idx) => { obj[h] = r[idx] != null ? r[idx] : ''; });
    return obj;
  });
  return { headers, records };
}

function suggestCsvMapping(headers, kind = 'contacts') {
  const map = {};
  const rules = kind === 'prices'
    ? [['sku', /sku|code|kod/i], ['description', /desc|name|urun|ürün|aciklama/i], ['amount', /price|amount|fiyat|tutar/i], ['currency', /curr|para|doviz/i], ['unit', /unit|birim/i], ['moq', /moq|min/i]]
    : kind === 'accounts'
      ? [['name', /company|account|firma|name/i], ['country', /country|ulke|ülke/i], ['city', /city|sehir|şehir/i], ['kind', /kind|type|tur|tür/i], ['segment', /segment|sector/i], ['website', /web|site|url/i]]
      : [['name', /^name$|full.?name|ad.?soyad|contact/i], ['account', /company|account|firma/i], ['title', /title|unvan|role|position/i], ['email', /email|e-?posta|mail/i], ['country', /country|ulke|ülke|location|konum/i], ['linkedin_url', /linkedin/i], ['lang', /lang|dil/i]];
  for (const h of headers) {
    for (const [target, rx] of rules) {
      if (!map[target] && rx.test(h)) { map[target] = h; break; }
    }
  }
  return map;
}

function importCsv(companyId, csvText, { kind = 'contacts', mapping = null, priceListName = 'CSV Price List', apply = false, source = 'import:csv', store = defaultStore } = {}) {
  if (apply && !companyId) throw new Error('companyId is required when apply=true');
  const { headers, records } = parseCsv(csvText);
  const col = mapping || suggestCsvMapping(headers, kind);
  const val = (rec, key) => String(col[key] ? (rec[col[key]] || '') : '').trim();

  const report = {
    dryRun: !apply,
    applied: !!apply,
    kind,
    headers,
    mapping: col,
    totalRows: records.length,
    preview: records.slice(0, 5),
    conflicts: [],
    counts: { added: 0, updated: 0, skipped: 0, conflicts: 0 },
  };

  let priceListId = null;
  if (apply && kind === 'prices') {
    priceListId = store.addPriceList(companyId, { name: priceListName, verified: 0, source }).id;
  }

  for (const rec of records) {
    if (kind === 'prices') {
      const sku = val(rec, 'sku');
      const amount = Number(val(rec, 'amount').replace(/[^0-9.-]/g, ''));
      if (!sku || !Number.isFinite(amount)) { report.counts.skipped++; continue; }
      if (apply) {
        store.addPriceItem(companyId, priceListId, {
          sku,
          description: val(rec, 'description'),
          unit: val(rec, 'unit') || 'pcs',
          amount,
          currency: val(rec, 'currency') || 'USD',
          moq: Number(val(rec, 'moq')) || 1,
          verified: 0, // Ice aktarilan fiyat HER ZAMAN verified=0 baslar
          source,
        });
        report.counts.added++;
      }
    } else if (kind === 'accounts') {
      const name = val(rec, 'name');
      if (!name) { report.counts.skipped++; continue; }
      if (apply) {
        store.upsertAccount(companyId, {
          name,
          country: val(rec, 'country') || inferCountry(val(rec, 'city')),
          city: val(rec, 'city'),
          kind: val(rec, 'kind') || 'prospect',
          segment: val(rec, 'segment') || 'commercial',
          website: val(rec, 'website'),
          source,
        });
        report.counts.added++;
      }
    } else {
      const name = val(rec, 'name');
      if (!name) { report.counts.skipped++; continue; }
      const accName = val(rec, 'account');
      const country = val(rec, 'country').length === 2 ? val(rec, 'country').toUpperCase() : inferCountry(val(rec, 'country'));
      const linkedin = val(rec, 'linkedin_url');
      const email = val(rec, 'email');
      const dup = companyId ? store.findDuplicateContact(companyId, { linkedin_url: linkedin, email, name, country }) : null;
      if (dup) {
        report.conflicts.push({ name, matchBy: dup.matchBy, existingContactId: dup.contact.contact_id });
        report.counts.conflicts++;
        report.counts.skipped++;
        continue;
      }
      if (apply) {
        let accId = null;
        if (accName) accId = store.upsertAccount(companyId, { name: accName, country, source }).id;
        store.upsertContact(companyId, {
          account_id: accId,
          name,
          title: val(rec, 'title'),
          email,
          country,
          lang: val(rec, 'lang') || (country === 'TR' ? 'tr' : 'en'),
          role: inferRole(val(rec, 'title')),
          linkedin_url: linkedin,
          source,
        });
        report.counts.added++;
      }
    }
  }
  return report;
}

module.exports = {
  SKU_RX,
  extractSkus,
  extractStandard,
  scanAssetsDir,
  parseMarkdownLeads,
  importMarkdownLeads,
  parseCsv,
  suggestCsvMapping,
  importCsv,
};
