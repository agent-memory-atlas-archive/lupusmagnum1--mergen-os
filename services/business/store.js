// Mergen OS - Business modulu veri deposu (SQLite, biz_* tablolari; crm_contacts / crm_events degismez)
'use strict';

const { db: defaultDb, audit } = require('../core/db');

const STAGES = Object.freeze([
  'lead', 'contacted', 'connected', 'replied', 'qualified',
  'catalog_sent', 'quote_sent', 'negotiation', 'won', 'lost', 'disqualified',
]);
const DISTRIBUTOR_STAGES = Object.freeze([
  'questionnaire_sent', 'agreement_draft', 'partner',
]);
const ALL_STAGES = Object.freeze([...STAGES, ...DISTRIBUTOR_STAGES]);

// Eski CRM okuyuculariyla (inbox-calendar-automator, meeting-bag, notif-shield) uyumlu esleme
const LEGACY_STAGE_MAP = Object.freeze({
  lead: 'lead',
  contacted: 'contacted',
  connected: 'contacted',
  replied: 'contacted',
  qualified: 'negotiating',
  catalog_sent: 'negotiating',
  quote_sent: 'negotiating',
  negotiation: 'negotiating',
  questionnaire_sent: 'negotiating',
  agreement_draft: 'negotiating',
  won: 'won',
  partner: 'won',
  lost: 'lost',
  disqualified: 'lost',
});

function toLegacyStage(stage) {
  return LEGACY_STAGE_MAP[String(stage || 'lead').toLowerCase()] || 'lead';
}

const toJson = (v, fallback = '[]') => {
  if (v == null) return fallback;
  if (typeof v === 'string') {
    try { JSON.parse(v); return v; } catch (e) { return fallback; }
  }
  try { return JSON.stringify(v); } catch (e) { return fallback; }
};

const fromJson = (s, fallback = []) => {
  if (s == null || s === '') return fallback;
  if (typeof s !== 'string') return s;
  try { return JSON.parse(s); } catch (e) { return fallback; }
};

const normStr = s => String(s == null ? '' : s).trim();
const normUpper = s => normStr(s).toUpperCase();
const normLower = s => normStr(s).toLowerCase();

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS crm_contacts (id INTEGER PRIMARY KEY, name TEXT, company TEXT, email TEXT, phone TEXT, source TEXT, stage TEXT DEFAULT 'lead', value REAL DEFAULT 0, notes TEXT, next_action TEXT, next_date TEXT, ts TEXT DEFAULT (datetime('now','localtime')), updated TEXT);
CREATE TABLE IF NOT EXISTS crm_events (id INTEGER PRIMARY KEY, contact_id INTEGER, kind TEXT, text TEXT, ts TEXT DEFAULT (datetime('now','localtime')));

CREATE TABLE IF NOT EXISTS biz_companies (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  legal_name TEXT DEFAULT '',
  website TEXT DEFAULT '',
  hq_city TEXT DEFAULT '',
  hq_country TEXT DEFAULT '',
  phone_public TEXT DEFAULT '',
  email_public TEXT DEFAULT '',
  tagline TEXT DEFAULT '',
  about_en TEXT DEFAULT '',
  about_tr TEXT DEFAULT '',
  usp_json TEXT DEFAULT '[]',
  references_json TEXT DEFAULT '[]',
  target_markets_json TEXT DEFAULT '[]',
  assets_dir TEXT DEFAULT '',
  active INTEGER DEFAULT 1,
  source TEXT DEFAULT 'manual',
  created TEXT DEFAULT (datetime('now','localtime')),
  updated TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS biz_product_families (
  id INTEGER PRIMARY KEY,
  company_id INTEGER NOT NULL,
  code TEXT NOT NULL,
  name_en TEXT DEFAULT '',
  name_tr TEXT DEFAULT '',
  summary_en TEXT DEFAULT '',
  summary_tr TEXT DEFAULT '',
  source TEXT DEFAULT 'manual',
  created TEXT DEFAULT (datetime('now','localtime')),
  updated TEXT DEFAULT (datetime('now','localtime')),
  UNIQUE(company_id, code)
);

CREATE TABLE IF NOT EXISTS biz_products (
  id INTEGER PRIMARY KEY,
  company_id INTEGER NOT NULL,
  family_id INTEGER,
  sku TEXT NOT NULL,
  name_en TEXT DEFAULT '',
  name_tr TEXT DEFAULT '',
  desc_en TEXT DEFAULT '',
  specs_json TEXT DEFAULT '{}',
  standards_json TEXT DEFAULT '[]',
  datasheet_path TEXT DEFAULT '',
  image_path TEXT DEFAULT '',
  manual_path TEXT DEFAULT '',
  status TEXT DEFAULT 'active',
  source TEXT DEFAULT 'manual',
  created TEXT DEFAULT (datetime('now','localtime')),
  updated TEXT DEFAULT (datetime('now','localtime')),
  UNIQUE(company_id, sku)
);

CREATE TABLE IF NOT EXISTS biz_certificates (
  id INTEGER PRIMARY KEY,
  company_id INTEGER NOT NULL,
  standard TEXT NOT NULL,
  number TEXT,
  issuer TEXT DEFAULT '',
  product_skus_json TEXT DEFAULT '[]',
  valid_from TEXT,
  valid_to TEXT,
  file_path TEXT DEFAULT '',
  verified INTEGER DEFAULT 0,
  source TEXT DEFAULT 'manual',
  created TEXT DEFAULT (datetime('now','localtime')),
  updated TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS biz_price_lists (
  id INTEGER PRIMARY KEY,
  company_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  kind TEXT DEFAULT 'list',
  currency TEXT DEFAULT 'USD',
  valid_from TEXT,
  valid_to TEXT,
  file_path TEXT DEFAULT '',
  verified INTEGER DEFAULT 0,
  note TEXT DEFAULT '',
  source TEXT DEFAULT 'manual',
  created TEXT DEFAULT (datetime('now','localtime')),
  updated TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS biz_price_items (
  id INTEGER PRIMARY KEY,
  company_id INTEGER NOT NULL,
  price_list_id INTEGER NOT NULL,
  sku TEXT NOT NULL,
  description TEXT DEFAULT '',
  unit TEXT DEFAULT 'pcs',
  amount REAL NOT NULL DEFAULT 0,
  currency TEXT DEFAULT 'USD',
  moq INTEGER DEFAULT 1,
  verified INTEGER DEFAULT 0,
  source_page TEXT DEFAULT '',
  source TEXT DEFAULT 'manual',
  created TEXT DEFAULT (datetime('now','localtime')),
  updated TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS biz_accounts (
  id INTEGER PRIMARY KEY,
  company_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  country TEXT DEFAULT '',
  city TEXT DEFAULT '',
  kind TEXT DEFAULT 'prospect',
  segment TEXT DEFAULT 'commercial',
  website TEXT DEFAULT '',
  linkedin_url TEXT DEFAULT '',
  size TEXT DEFAULT '',
  priority INTEGER DEFAULT 2,
  status TEXT DEFAULT 'prospect',
  owner_note TEXT DEFAULT '',
  tags_json TEXT DEFAULT '[]',
  source TEXT DEFAULT 'manual',
  created TEXT DEFAULT (datetime('now','localtime')),
  updated TEXT DEFAULT (datetime('now','localtime')),
  UNIQUE(company_id, name, country)
);

CREATE TABLE IF NOT EXISTS biz_contact_links (
  id INTEGER PRIMARY KEY,
  company_id INTEGER NOT NULL,
  contact_id INTEGER NOT NULL UNIQUE,
  account_id INTEGER,
  title TEXT DEFAULT '',
  linkedin_url TEXT DEFAULT '',
  country TEXT DEFAULT '',
  lang TEXT DEFAULT 'en',
  role TEXT DEFAULT 'influencer',
  connection_state TEXT DEFAULT 'none',
  consent_note TEXT DEFAULT '',
  source TEXT DEFAULT 'manual',
  created TEXT DEFAULT (datetime('now','localtime')),
  updated TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS biz_deals (
  id INTEGER PRIMARY KEY,
  company_id INTEGER NOT NULL,
  account_id INTEGER NOT NULL,
  primary_contact_id INTEGER,
  title TEXT NOT NULL,
  project_name TEXT DEFAULT '',
  country TEXT DEFAULT '',
  families_json TEXT DEFAULT '[]',
  stage TEXT DEFAULT 'lead',
  amount REAL DEFAULT 0,
  currency TEXT DEFAULT 'USD',
  probability INTEGER DEFAULT 10,
  expected_close TEXT DEFAULT '',
  next_step TEXT DEFAULT '',
  next_step_date TEXT DEFAULT '',
  lost_reason TEXT DEFAULT '',
  won_at TEXT,
  source TEXT DEFAULT 'manual',
  created TEXT DEFAULT (datetime('now','localtime')),
  updated TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS biz_activity_meta (
  id INTEGER PRIMARY KEY,
  company_id INTEGER NOT NULL,
  event_id INTEGER NOT NULL UNIQUE,
  deal_id INTEGER,
  account_id INTEGER,
  channel TEXT DEFAULT 'note',
  direction TEXT DEFAULT 'out',
  kind TEXT DEFAULT 'note',
  evidence_path TEXT DEFAULT '',
  source TEXT DEFAULT 'manual',
  created TEXT DEFAULT (datetime('now','localtime')),
  updated TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS biz_drafts (
  id INTEGER PRIMARY KEY,
  company_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  lang TEXT DEFAULT 'en',
  account_id INTEGER,
  contact_id INTEGER,
  deal_id INTEGER,
  subject TEXT DEFAULT '',
  body TEXT NOT NULL,
  status TEXT DEFAULT 'draft',
  model TEXT DEFAULT '',
  tokens INTEGER DEFAULT 0,
  social_draft_id INTEGER,
  source TEXT DEFAULT 'manual',
  created TEXT DEFAULT (datetime('now','localtime')),
  updated TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS biz_quotes (
  id INTEGER PRIMARY KEY,
  company_id INTEGER NOT NULL,
  deal_id INTEGER,
  number TEXT NOT NULL UNIQUE,
  currency TEXT DEFAULT 'USD',
  incoterm TEXT DEFAULT 'EXW',
  payment_terms TEXT DEFAULT '',
  validity_days INTEGER DEFAULT 30,
  lines_json TEXT DEFAULT '[]',
  total REAL DEFAULT 0,
  status TEXT DEFAULT 'draft',
  file_path TEXT DEFAULT '',
  source TEXT DEFAULT 'manual',
  created TEXT DEFAULT (datetime('now','localtime')),
  updated TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS biz_events (
  id INTEGER PRIMARY KEY,
  company_id INTEGER NOT NULL,
  kind TEXT DEFAULT 'fair',
  name TEXT NOT NULL,
  city TEXT DEFAULT '',
  country TEXT DEFAULT '',
  start_date TEXT DEFAULT '',
  end_date TEXT DEFAULT '',
  role TEXT DEFAULT 'visitor',
  url TEXT DEFAULT '',
  status TEXT DEFAULT 'planned',
  notes TEXT DEFAULT '',
  source TEXT DEFAULT 'manual',
  created TEXT DEFAULT (datetime('now','localtime')),
  updated TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS biz_markets (
  id INTEGER PRIMARY KEY,
  company_id INTEGER NOT NULL,
  country TEXT NOT NULL,
  priority INTEGER DEFAULT 2,
  status TEXT DEFAULT 'research',
  requirements_json TEXT DEFAULT '[]',
  channels_json TEXT DEFAULT '[]',
  notes TEXT DEFAULT '',
  source TEXT DEFAULT 'manual',
  created TEXT DEFAULT (datetime('now','localtime')),
  updated TEXT DEFAULT (datetime('now','localtime')),
  UNIQUE(company_id, country)
);
CREATE TABLE IF NOT EXISTS biz_samples (
  id INTEGER PRIMARY KEY,
  company_id INTEGER NOT NULL,
  account_id INTEGER,
  deal_id INTEGER,
  skus_json TEXT DEFAULT '[]',
  courier TEXT DEFAULT '',
  tracking_no TEXT DEFAULT '',
  shipped_date TEXT DEFAULT '',
  status TEXT DEFAULT 'shipped',
  notes TEXT DEFAULT '',
  created TEXT DEFAULT (datetime('now','localtime')),
  updated TEXT DEFAULT (datetime('now','localtime'))
);
`;

function ensureSchema(db = defaultDb) {
  db.exec(SCHEMA_SQL);
  try {
    const cols = db.prepare('PRAGMA table_info(biz_companies)').all().map(c => c.name);
    if (!cols.includes('profile_json')) {
      db.exec("ALTER TABLE biz_companies ADD COLUMN profile_json TEXT DEFAULT '{}'");
    }
  } catch (e) {}
  try {
    const pCols = db.prepare('PRAGMA table_info(biz_price_items)').all().map(c => c.name);
    if (!pCols.includes('tier')) {
      db.exec("ALTER TABLE biz_price_items ADD COLUMN tier TEXT DEFAULT 'project'");
    }
  } catch (e) {}
}

const DEFAULT_TIER_DISCOUNTS = { distributor: 20, integrator: 15, contractor: 10, end_user: 0 };

function hydrateCompany(r) {
  if (!r) return null;
  const rawProf = fromJson(r.profile_json, {});
  const rawExcl = (rawProf && rawProf.exclusivity_rules && typeof rawProf.exclusivity_rules === 'object')
    ? rawProf.exclusivity_rules
    : {};
  const profile = {
    address: '',
    tax_id: '',
    whatsapp_phone: r.phone_public || '',
    bank_name: '',
    iban: '',
    swift: '',
    logo_path: '',
    owner_name: '',
    report_author: '',
    export_terms: '',
    signature_en: '',
    signature_tr: '',
    sku_regex: '',
    default_payment_terms: '100% advance T/T',
    tier_discounts: { ...DEFAULT_TIER_DISCOUNTS },
    quote_bundles: [],
    exclusivity_rules: { full: [], fire: [], notes: {}, keywords: [] },
    catalog_map: { full: {}, fire_free: {} },
    objection_playbook: [],
    intro_templates: {},
    ...rawProf,
    tier_discounts: { ...DEFAULT_TIER_DISCOUNTS, ...(rawProf && rawProf.tier_discounts ? rawProf.tier_discounts : {}) },
    quote_bundles: Array.isArray(rawProf && rawProf.quote_bundles) ? rawProf.quote_bundles : [],
    exclusivity_rules: {
      full: Array.isArray(rawExcl.full) ? rawExcl.full : [],
      fire: Array.isArray(rawExcl.fire) ? rawExcl.fire : [],
      notes: (rawExcl.notes && typeof rawExcl.notes === 'object') ? rawExcl.notes : {},
      keywords: Array.isArray(rawExcl.keywords) ? rawExcl.keywords : [],
    },
    catalog_map: (rawProf && rawProf.catalog_map && typeof rawProf.catalog_map === 'object')
      ? rawProf.catalog_map
      : { full: {}, fire_free: {} },
    objection_playbook: Array.isArray(rawProf && rawProf.objection_playbook) ? rawProf.objection_playbook : [],
    intro_templates: (rawProf && rawProf.intro_templates && typeof rawProf.intro_templates === 'object') ? rawProf.intro_templates : {},
  };
  return {
    ...r,
    usp: fromJson(r.usp_json, []),
    references: fromJson(r.references_json, []),
    target_markets: fromJson(r.target_markets_json, []),
    profile,
  };
}

function hydrateProduct(r) {
  if (!r) return null;
  return {
    ...r,
    specs: fromJson(r.specs_json, {}),
    standards: fromJson(r.standards_json, []),
  };
}

function hydrateCert(r) {
  if (!r) return null;
  return { ...r, product_skus: fromJson(r.product_skus_json, []) };
}

function hydrateAccount(r) {
  if (!r) return null;
  return { ...r, tags: fromJson(r.tags_json, []) };
}

function hydrateDeal(r) {
  if (!r) return null;
  return { ...r, families: fromJson(r.families_json, []) };
}

function hydrateQuote(r) {
  if (!r) return null;
  return { ...r, lines: fromJson(r.lines_json, []) };
}

function hydrateMarket(r) {
  if (!r) return null;
  return {
    ...r,
    requirements: fromJson(r.requirements_json, []),
    channels: fromJson(r.channels_json, []),
  };
}

function createStore(db = defaultDb) {
  ensureSchema(db);

  // ---- Companies
  function upsertCompany(data = {}) {
    const slug = normLower(data.slug || data.name || '').replace(/[^a-z0-9_-]+/g, '-').replace(/^-|-$/g, '');
    if (!slug) throw new Error('company slug is required');
    const name = normStr(data.name || slug);
    const existing = db.prepare('SELECT * FROM biz_companies WHERE slug=?').get(slug);
    const vals = {
      name,
      legal_name: normStr(data.legal_name ?? existing?.legal_name ?? ''),
      website: normStr(data.website ?? existing?.website ?? ''),
      hq_city: normStr(data.hq_city ?? existing?.hq_city ?? ''),
      hq_country: normUpper(data.hq_country ?? existing?.hq_country ?? ''),
      phone_public: normStr(data.phone_public ?? existing?.phone_public ?? ''),
      email_public: normStr(data.email_public ?? existing?.email_public ?? ''),
      tagline: normStr(data.tagline ?? existing?.tagline ?? ''),
      about_en: normStr(data.about_en ?? existing?.about_en ?? ''),
      about_tr: normStr(data.about_tr ?? existing?.about_tr ?? ''),
      usp_json: toJson(data.usp ?? data.usp_json ?? existing?.usp_json, '[]'),
      references_json: toJson(data.references ?? data.references_json ?? existing?.references_json, '[]'),
      target_markets_json: toJson(data.target_markets ?? data.target_markets_json ?? existing?.target_markets_json, '[]'),
      assets_dir: normStr(data.assets_dir ?? existing?.assets_dir ?? ''),
      active: data.active != null ? (data.active ? 1 : 0) : (existing?.active ?? 1),
      source: normStr(data.source ?? existing?.source ?? 'manual'),
    };
    if (existing) {
      db.prepare(`UPDATE biz_companies SET name=?,legal_name=?,website=?,hq_city=?,hq_country=?,phone_public=?,email_public=?,tagline=?,about_en=?,about_tr=?,usp_json=?,references_json=?,target_markets_json=?,assets_dir=?,active=?,source=?,updated=datetime('now','localtime') WHERE id=?`)
        .run(vals.name, vals.legal_name, vals.website, vals.hq_city, vals.hq_country, vals.phone_public, vals.email_public, vals.tagline, vals.about_en, vals.about_tr, vals.usp_json, vals.references_json, vals.target_markets_json, vals.assets_dir, vals.active, vals.source, existing.id);
      return getCompany(existing.id);
    }
    const id = Number(db.prepare(`INSERT INTO biz_companies(slug,name,legal_name,website,hq_city,hq_country,phone_public,email_public,tagline,about_en,about_tr,usp_json,references_json,target_markets_json,assets_dir,active,source) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(slug, vals.name, vals.legal_name, vals.website, vals.hq_city, vals.hq_country, vals.phone_public, vals.email_public, vals.tagline, vals.about_en, vals.about_tr, vals.usp_json, vals.references_json, vals.target_markets_json, vals.assets_dir, vals.active, vals.source).lastInsertRowid);
    audit('business', 'company:create', slug);
    return getCompany(id);
  }

  function getCompany(idOrSlug) {
    if (idOrSlug == null || idOrSlug === '') return null;
    const r = typeof idOrSlug === 'number' || /^\d+$/.test(String(idOrSlug))
      ? db.prepare('SELECT * FROM biz_companies WHERE id=?').get(Number(idOrSlug))
      : db.prepare('SELECT * FROM biz_companies WHERE slug=?').get(normLower(idOrSlug));
    return hydrateCompany(r);
  }

  function listCompanies({ activeOnly = false } = {}) {
    const sql = activeOnly ? 'SELECT * FROM biz_companies WHERE active=1 ORDER BY id ASC' : 'SELECT * FROM biz_companies ORDER BY id ASC';
    return db.prepare(sql).all().map(hydrateCompany);
  }

  function getActiveCompany(preferredSlug = '') {
    if (preferredSlug) {
      const c = getCompany(preferredSlug);
      if (c) return c;
    }
    const r = db.prepare('SELECT * FROM biz_companies WHERE active=1 ORDER BY id ASC LIMIT 1').get();
    return hydrateCompany(r);
  }

  function updateCompanyProfile(companyId, data = {}) {
    const ex = getCompany(companyId);
    if (!ex) return null;
    const mergedProf = {
      ...(ex.profile || {}),
      ...(data.profile && typeof data.profile === 'object' ? data.profile : {}),
    };
    if (data.tier_discounts && typeof data.tier_discounts === 'object') {
      mergedProf.tier_discounts = { ...(mergedProf.tier_discounts || {}), ...data.tier_discounts };
    }
    if (Array.isArray(data.quote_bundles)) {
      mergedProf.quote_bundles = data.quote_bundles;
    }
    for (const k of ['address', 'tax_id', 'whatsapp_phone', 'bank_name', 'iban', 'swift', 'logo_path', 'default_payment_terms', 'owner_name', 'report_author', 'export_terms', 'signature_en', 'signature_tr', 'sku_regex']) {
      if (data[k] !== undefined) mergedProf[k] = normStr(data[k]);
    }
    if (data.exclusivity_rules && typeof data.exclusivity_rules === 'object') {
      mergedProf.exclusivity_rules = { ...(mergedProf.exclusivity_rules || {}), ...data.exclusivity_rules };
    }
    if (data.catalog_map && typeof data.catalog_map === 'object') {
      mergedProf.catalog_map = { ...(mergedProf.catalog_map || {}), ...data.catalog_map };
    }
    if (Array.isArray(data.objection_playbook)) {
      mergedProf.objection_playbook = data.objection_playbook;
    }
    if (data.intro_templates && typeof data.intro_templates === 'object') {
      mergedProf.intro_templates = { ...(mergedProf.intro_templates || {}), ...data.intro_templates };
    }
    db.prepare(`UPDATE biz_companies SET name=?,legal_name=?,website=?,hq_city=?,hq_country=?,phone_public=?,email_public=?,tagline=?,profile_json=?,updated=datetime('now','localtime') WHERE id=?`)
      .run(
        normStr(data.name ?? ex.name),
        normStr(data.legal_name ?? ex.legal_name),
        normStr(data.website ?? ex.website),
        normStr(data.hq_city ?? ex.hq_city),
        normUpper(data.hq_country ?? ex.hq_country),
        normStr(data.phone_public ?? ex.phone_public),
        normStr(data.email_public ?? ex.email_public),
        normStr(data.tagline ?? ex.tagline),
        toJson(mergedProf, '{}'),
        ex.id,
      );
    audit('business', 'company:profile', `id=${ex.id}`);
    return getCompany(ex.id);
  }

  // ---- Product families
  function upsertFamily(companyId, data = {}) {
    const code = normUpper(data.code);
    if (!companyId || !code) throw new Error('companyId and family code are required');
    const ex = db.prepare('SELECT * FROM biz_product_families WHERE company_id=? AND code=?').get(companyId, code);
    if (ex) {
      db.prepare(`UPDATE biz_product_families SET name_en=?,name_tr=?,summary_en=?,summary_tr=?,source=?,updated=datetime('now','localtime') WHERE id=?`)
        .run(normStr(data.name_en ?? ex.name_en), normStr(data.name_tr ?? ex.name_tr), normStr(data.summary_en ?? ex.summary_en), normStr(data.summary_tr ?? ex.summary_tr), normStr(data.source ?? ex.source), ex.id);
      return db.prepare('SELECT * FROM biz_product_families WHERE id=?').get(ex.id);
    }
    const id = Number(db.prepare(`INSERT INTO biz_product_families(company_id,code,name_en,name_tr,summary_en,summary_tr,source) VALUES (?,?,?,?,?,?,?)`)
      .run(companyId, code, normStr(data.name_en || code), normStr(data.name_tr || ''), normStr(data.summary_en || ''), normStr(data.summary_tr || ''), normStr(data.source || 'manual')).lastInsertRowid);
    return db.prepare('SELECT * FROM biz_product_families WHERE id=?').get(id);
  }

  function listFamilies(companyId) {
    return db.prepare('SELECT * FROM biz_product_families WHERE company_id=? ORDER BY code ASC').all(companyId);
  }

  // ---- Products
  function upsertProduct(companyId, data = {}) {
    const sku = normStr(data.sku);
    if (!companyId || !sku) throw new Error('companyId and sku are required');
    const ex = db.prepare('SELECT * FROM biz_products WHERE company_id=? AND sku=?').get(companyId, sku);
    const vals = {
      family_id: data.family_id !== undefined ? data.family_id : (ex?.family_id ?? null),
      name_en: normStr(data.name_en ?? ex?.name_en ?? sku),
      name_tr: normStr(data.name_tr ?? ex?.name_tr ?? ''),
      desc_en: normStr(data.desc_en ?? ex?.desc_en ?? ''),
      specs_json: toJson(data.specs ?? data.specs_json ?? ex?.specs_json, '{}'),
      standards_json: toJson(data.standards ?? data.standards_json ?? ex?.standards_json, '[]'),
      datasheet_path: normStr(data.datasheet_path ?? ex?.datasheet_path ?? ''),
      image_path: normStr(data.image_path ?? ex?.image_path ?? ''),
      manual_path: normStr(data.manual_path ?? ex?.manual_path ?? ''),
      status: normStr(data.status ?? ex?.status ?? 'active'),
      source: normStr(data.source ?? ex?.source ?? 'manual'),
    };
    if (ex) {
      db.prepare(`UPDATE biz_products SET family_id=?,name_en=?,name_tr=?,desc_en=?,specs_json=?,standards_json=?,datasheet_path=?,image_path=?,manual_path=?,status=?,source=?,updated=datetime('now','localtime') WHERE id=?`)
        .run(vals.family_id, vals.name_en, vals.name_tr, vals.desc_en, vals.specs_json, vals.standards_json, vals.datasheet_path, vals.image_path, vals.manual_path, vals.status, vals.source, ex.id);
      return getProduct(companyId, sku);
    }
    db.prepare(`INSERT INTO biz_products(company_id,family_id,sku,name_en,name_tr,desc_en,specs_json,standards_json,datasheet_path,image_path,manual_path,status,source) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(companyId, vals.family_id, sku, vals.name_en, vals.name_tr, vals.desc_en, vals.specs_json, vals.standards_json, vals.datasheet_path, vals.image_path, vals.manual_path, vals.status, vals.source);
    return getProduct(companyId, sku);
  }

  function getProduct(companyId, skuOrId) {
    const r = typeof skuOrId === 'number'
      ? db.prepare('SELECT * FROM biz_products WHERE company_id=? AND id=?').get(companyId, skuOrId)
      : db.prepare('SELECT * FROM biz_products WHERE company_id=? AND sku=?').get(companyId, normStr(skuOrId));
    return hydrateProduct(r);
  }

  function listProducts(companyId, { familyId, status, q, limit = 200 } = {}) {
    let sql = 'SELECT * FROM biz_products WHERE company_id=?';
    const args = [companyId];
    if (familyId != null) { sql += ' AND family_id=?'; args.push(familyId); }
    if (status) { sql += ' AND status=?'; args.push(status); }
    if (q) {
      sql += ' AND (sku LIKE ? OR name_en LIKE ? OR name_tr LIKE ? OR desc_en LIKE ?)';
      const pat = `%${q}%`;
      args.push(pat, pat, pat, pat);
    }
    sql += ' ORDER BY sku ASC LIMIT ?';
    args.push(Math.min(500, Math.max(1, Number(limit) || 200)));
    return db.prepare(sql).all(...args).map(hydrateProduct);
  }

  // ---- Certificates
  function addCertificate(companyId, data = {}) {
    const standard = normStr(data.standard);
    if (!companyId || !standard) throw new Error('companyId and standard are required');
    const filePath = normStr(data.file_path || '');
    if (filePath) {
      const ex = db.prepare('SELECT * FROM biz_certificates WHERE company_id=? AND file_path=?').get(companyId, filePath);
      if (ex) {
        db.prepare(`UPDATE biz_certificates SET standard=?,number=?,issuer=?,product_skus_json=?,valid_from=?,valid_to=?,verified=?,source=?,updated=datetime('now','localtime') WHERE id=?`)
          .run(standard, data.number ?? ex.number, normStr(data.issuer ?? ex.issuer), toJson(data.product_skus ?? data.product_skus_json ?? ex.product_skus_json, '[]'), data.valid_from ?? ex.valid_from, data.valid_to ?? ex.valid_to, data.verified != null ? (data.verified ? 1 : 0) : ex.verified, normStr(data.source ?? ex.source), ex.id);
        return hydrateCert(db.prepare('SELECT * FROM biz_certificates WHERE id=?').get(ex.id));
      }
    }
    const id = Number(db.prepare(`INSERT INTO biz_certificates(company_id,standard,number,issuer,product_skus_json,valid_from,valid_to,file_path,verified,source) VALUES (?,?,?,?,?,?,?,?,?,?)`)
      .run(companyId, standard, data.number ?? null, normStr(data.issuer || ''), toJson(data.product_skus ?? data.product_skus_json, '[]'), data.valid_from ?? null, data.valid_to ?? null, filePath, data.verified ? 1 : 0, normStr(data.source || 'manual')).lastInsertRowid);
    return hydrateCert(db.prepare('SELECT * FROM biz_certificates WHERE id=?').get(id));
  }

  function listCertificates(companyId, { standard, sku, verified } = {}) {
    let sql = 'SELECT * FROM biz_certificates WHERE company_id=?';
    const args = [companyId];
    if (standard) { sql += ' AND standard LIKE ?'; args.push(`%${standard}%`); }
    if (verified != null) { sql += ' AND verified=?'; args.push(verified ? 1 : 0); }
    const rows = db.prepare(sql + ' ORDER BY standard ASC, id ASC').all(...args).map(hydrateCert);
    if (sku) {
      const target = normUpper(sku);
      return rows.filter(r => r.product_skus.some(s => normUpper(s) === target));
    }
    return rows;
  }

  function verifyCertificate(id, verified = true) {
    db.prepare(`UPDATE biz_certificates SET verified=?,updated=datetime('now','localtime') WHERE id=?`).run(verified ? 1 : 0, id);
    return hydrateCert(db.prepare('SELECT * FROM biz_certificates WHERE id=?').get(id));
  }

  function updateCertificate(id, data = {}) {
    const ex = db.prepare('SELECT * FROM biz_certificates WHERE id=?').get(Number(id));
    if (!ex) return null;
    const standard = data.standard !== undefined ? normStr(data.standard) : ex.standard;
    if (!standard) throw new Error('certificate standard cannot be empty');
    const checkDate = (val, label) => {
      if (val === undefined) return undefined;
      if (val === null || val === '') return null;
      const s = normStr(val);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error(`invalid ${label} date: ${s}`);
      const d = new Date(s + 'T00:00:00');
      const pad = n => String(n).padStart(2, '0');
      if (!Number.isFinite(d.getTime()) || `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` !== s) {
        throw new Error(`invalid ${label} date: ${s}`);
      }
      return s;
    };
    const validFrom = checkDate(data.valid_from, 'valid_from');
    const validTo = checkDate(data.valid_to, 'valid_to');
    const number = data.number !== undefined ? (data.number === null || data.number === '' ? null : normStr(data.number)) : ex.number;
    const issuer = data.issuer !== undefined ? normStr(data.issuer) : ex.issuer;
    const verified = data.verified !== undefined ? (data.verified ? 1 : 0) : ex.verified;
    const productSkusJson = (data.product_skus !== undefined || data.product_skus_json !== undefined)
      ? toJson(data.product_skus ?? data.product_skus_json, '[]')
      : ex.product_skus_json;
    db.prepare(`UPDATE biz_certificates SET standard=?,number=?,issuer=?,product_skus_json=?,valid_from=?,valid_to=?,verified=?,updated=datetime('now','localtime') WHERE id=?`)
      .run(standard, number, issuer, productSkusJson, validFrom !== undefined ? validFrom : ex.valid_from, validTo !== undefined ? validTo : ex.valid_to, verified, ex.id);
    audit('business', 'certificate:update', `id=${ex.id} standard=${standard}`);
    return hydrateCert(db.prepare('SELECT * FROM biz_certificates WHERE id=?').get(ex.id));
  }

  // ---- Price lists & items
  function addPriceList(companyId, data = {}) {
    const name = normStr(data.name);
    if (!companyId || !name) throw new Error('companyId and price list name are required');
    const filePath = normStr(data.file_path || '');
    if (filePath) {
      const ex = db.prepare('SELECT * FROM biz_price_lists WHERE company_id=? AND file_path=?').get(companyId, filePath);
      if (ex) {
        db.prepare(`UPDATE biz_price_lists SET name=?,kind=?,currency=?,valid_from=?,valid_to=?,note=?,source=?,updated=datetime('now','localtime') WHERE id=?`)
          .run(name, normStr(data.kind ?? ex.kind), normUpper(data.currency ?? ex.currency), data.valid_from ?? ex.valid_from, data.valid_to ?? ex.valid_to, normStr(data.note ?? ex.note), normStr(data.source ?? ex.source), ex.id);
        return db.prepare('SELECT * FROM biz_price_lists WHERE id=?').get(ex.id);
      }
    }
    const id = Number(db.prepare(`INSERT INTO biz_price_lists(company_id,name,kind,currency,valid_from,valid_to,file_path,verified,note,source) VALUES (?,?,?,?,?,?,?,?,?,?)`)
      .run(companyId, name, normStr(data.kind || 'list'), normUpper(data.currency || 'USD'), data.valid_from ?? null, data.valid_to ?? null, filePath, data.verified ? 1 : 0, normStr(data.note || ''), normStr(data.source || 'manual')).lastInsertRowid);
    return db.prepare('SELECT * FROM biz_price_lists WHERE id=?').get(id);
  }

  function listPriceLists(companyId) {
    return db.prepare('SELECT * FROM biz_price_lists WHERE company_id=? ORDER BY id DESC').all(companyId);
  }

  function addPriceItem(companyId, priceListId, data = {}) {
    const sku = normStr(data.sku);
    if (!companyId || !priceListId || !sku) throw new Error('companyId, priceListId and sku are required');
    const id = Number(db.prepare(`INSERT INTO biz_price_items(company_id,price_list_id,sku,description,unit,amount,currency,moq,verified,source_page,source) VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
      .run(companyId, priceListId, sku, normStr(data.description || ''), normStr(data.unit || 'pcs'), Number(data.amount) || 0, normUpper(data.currency || 'USD'), Math.max(1, Number(data.moq) || 1), data.verified ? 1 : 0, normStr(data.source_page || ''), normStr(data.source || 'manual')).lastInsertRowid);
    return db.prepare('SELECT * FROM biz_price_items WHERE id=?').get(id);
  }

  function listPriceItems(companyId, { priceListId, sku, verified } = {}) {
    let sql = 'SELECT * FROM biz_price_items WHERE company_id=?';
    const args = [companyId];
    if (priceListId != null) { sql += ' AND price_list_id=?'; args.push(priceListId); }
    if (sku) { sql += ' AND sku=?'; args.push(normStr(sku)); }
    if (verified != null) { sql += ' AND verified=?'; args.push(verified ? 1 : 0); }
    return db.prepare(sql + ' ORDER BY sku ASC, id DESC').all(...args);
  }

  function verifyPriceItem(id, verified = true) {
    db.prepare(`UPDATE biz_price_items SET verified=?,updated=datetime('now','localtime') WHERE id=?`).run(verified ? 1 : 0, id);
    audit('business', 'price_item:verify', `id=${id} verified=${verified ? 1 : 0}`);
    return db.prepare('SELECT * FROM biz_price_items WHERE id=?').get(id);
  }

  function updatePriceItem(id, data = {}) {
    const ex = db.prepare('SELECT * FROM biz_price_items WHERE id=?').get(Number(id));
    if (!ex) return null;
    let amount = ex.amount;
    if (data.amount !== undefined) {
      amount = Number(data.amount);
      if (!Number.isFinite(amount) || amount < 0) throw new Error('invalid price amount');
    }
    let moq = ex.moq;
    if (data.moq !== undefined) {
      moq = Number(data.moq);
      if (!Number.isInteger(moq) || moq < 1) throw new Error('invalid moq');
    }
    const currency = data.currency !== undefined ? normUpper(data.currency) : ex.currency;
    if (!currency) throw new Error('invalid currency');
    const description = data.description !== undefined ? normStr(data.description) : ex.description;
    const unit = data.unit !== undefined ? (normStr(data.unit) || 'pcs') : ex.unit;
    const tier = data.tier !== undefined ? (String(data.tier).toLowerCase() === 'distributor' ? 'distributor' : 'project') : (ex.tier || 'project');
    // Fiyat duzenlemesi HER ZAMAN verified=0 sifirlar (Plan kurali); distributor asla verified olmaz
    db.prepare(`UPDATE biz_price_items SET description=?,unit=?,amount=?,currency=?,moq=?,tier=?,verified=0,updated=datetime('now','localtime') WHERE id=?`)
      .run(description, unit, amount, currency, moq, tier, ex.id);
    audit('business', 'price_item:update', `id=${ex.id} tier=${tier} verified=0`);
    return db.prepare('SELECT * FROM biz_price_items WHERE id=?').get(ex.id);
  }

  function classifyPriceTiers(companyId) {
    const items = db.prepare('SELECT * FROM biz_price_items WHERE company_id=? ORDER BY sku ASC, amount DESC, id ASC').all(companyId);
    const groups = new Map();
    for (const it of items) {
      const key = normStr(it.sku).toUpperCase() + '||' + normStr(it.description).toUpperCase();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(it);
    }
    let projectCount = 0;
    let distributorCount = 0;
    const upd = db.prepare(`UPDATE biz_price_items SET tier=?,verified=?,updated=datetime('now','localtime') WHERE id=?`);
    for (const grp of groups.values()) {
      // Highest amount is Project Price (verified=1); lower duplicate(s) are Distributor (verified=0, locked from Quotes)
      grp.sort((a, b) => Number(b.amount || 0) - Number(a.amount || 0) || a.id - b.id);
      grp.forEach((row, idx) => {
        if (idx === 0) {
          upd.run('project', 1, row.id);
          projectCount++;
        } else {
          upd.run('distributor', 0, row.id);
          distributorCount++;
        }
      });
    }
    audit('business', 'price_item:classify_tiers', `project=${projectCount} distributor=${distributorCount}`);
    return { projectCount, distributorCount, total: items.length };
  }

  function verifyPricesBulk(ids, verified = true, { companyId = null } = {}) {
    const cleanIds = [...new Set((Array.isArray(ids) ? ids : []).map(Number).filter(n => Number.isInteger(n) && n > 0))];
    if (!cleanIds.length) throw new Error('ids array is required');
    const ph = cleanIds.map(() => '?').join(',');
    const v = verified ? 1 : 0;
    const sqlWhere = `id IN (${ph})${companyId != null ? ' AND company_id=?' : ''}`;
    const whereArgs = companyId != null ? [...cleanIds, Number(companyId)] : cleanIds;
    db.prepare(`UPDATE biz_price_items SET verified=?,updated=datetime('now','localtime') WHERE ${sqlWhere}`).run(v, ...whereArgs);
    const items = db.prepare(`SELECT * FROM biz_price_items WHERE ${sqlWhere} ORDER BY sku ASC, id DESC`).all(...whereArgs);
    audit('business', 'price_item:verify_bulk', `count=${items.length} verified=${v}`);
    return { count: items.length, items };
  }

  function verifyPriceList(id, verified = true) {
    db.prepare(`UPDATE biz_price_lists SET verified=?,updated=datetime('now','localtime') WHERE id=?`).run(verified ? 1 : 0, id);
    return db.prepare('SELECT * FROM biz_price_lists WHERE id=?').get(id);
  }

  // ---- Accounts
  function upsertAccount(companyId, data = {}) {
    const exById = data.id ? db.prepare('SELECT * FROM biz_accounts WHERE id=? AND company_id=?').get(Number(data.id), companyId) : null;
    const name = normStr(data.name ?? exById?.name ?? '');
    const country = normUpper(data.country !== undefined ? data.country : (exById?.country ?? ''));
    if (!companyId || !name) throw new Error('companyId and account name are required');
    const ex = exById || db.prepare('SELECT * FROM biz_accounts WHERE company_id=? AND name=? AND country=?').get(companyId, name, country);
    const vals = {
      name,
      country,
      city: normStr(data.city ?? ex?.city ?? ''),
      kind: normStr(data.kind ?? ex?.kind ?? 'prospect'),
      segment: normStr(data.segment ?? ex?.segment ?? 'commercial'),
      website: normStr(data.website ?? ex?.website ?? ''),
      linkedin_url: normStr(data.linkedin_url ?? ex?.linkedin_url ?? ''),
      size: normStr(data.size ?? ex?.size ?? ''),
      priority: Math.min(3, Math.max(1, Number(data.priority ?? ex?.priority ?? 2) || 2)),
      status: normStr(data.status ?? ex?.status ?? 'prospect'),
      owner_note: normStr(data.owner_note ?? ex?.owner_note ?? ''),
      tags_json: toJson(data.tags ?? data.tags_json ?? ex?.tags_json, '[]'),
      source: normStr(data.source ?? ex?.source ?? 'manual'),
    };
    if (ex) {
      db.prepare(`UPDATE biz_accounts SET name=?,country=?,city=?,kind=?,segment=?,website=?,linkedin_url=?,size=?,priority=?,status=?,owner_note=?,tags_json=?,source=?,updated=datetime('now','localtime') WHERE id=?`)
        .run(vals.name, vals.country, vals.city, vals.kind, vals.segment, vals.website, vals.linkedin_url, vals.size, vals.priority, vals.status, vals.owner_note, vals.tags_json, vals.source, ex.id);
      return getAccount(ex.id);
    }
    const id = Number(db.prepare(`INSERT INTO biz_accounts(company_id,name,country,city,kind,segment,website,linkedin_url,size,priority,status,owner_note,tags_json,source) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(companyId, name, country, vals.city, vals.kind, vals.segment, vals.website, vals.linkedin_url, vals.size, vals.priority, vals.status, vals.owner_note, vals.tags_json, vals.source).lastInsertRowid);
    return getAccount(id);
  }

  function getAccount(id) {
    return hydrateAccount(db.prepare('SELECT * FROM biz_accounts WHERE id=?').get(id));
  }

  function updateAccount(id, data = {}) {
    const ex = db.prepare('SELECT * FROM biz_accounts WHERE id=?').get(Number(id));
    if (!ex) return null;
    if (data.name !== undefined && !normStr(data.name)) throw new Error('account name cannot be empty');
    const ALLOWED_KIND = ['distributor', 'contractor', 'consultant', 'end_user', 'integrator', 'agent', 'prospect'];
    const ALLOWED_SEGMENT = ['hospital', 'oil_gas', 'commercial', 'residential', 'government', 'other'];
    const ALLOWED_STATUS = ['prospect', 'active', 'partner', 'dormant', 'disqualified'];
    if (data.kind !== undefined && !ALLOWED_KIND.includes(data.kind)) throw new Error('invalid account kind: ' + data.kind);
    if (data.segment !== undefined && !ALLOWED_SEGMENT.includes(data.segment)) throw new Error('invalid account segment: ' + data.segment);
    if (data.status !== undefined && !ALLOWED_STATUS.includes(data.status)) throw new Error('invalid account status: ' + data.status);
    let priority = ex.priority;
    if (data.priority !== undefined) {
      const pr = Number(data.priority);
      if (!Number.isFinite(pr)) throw new Error('invalid account priority: ' + data.priority);
      priority = Math.min(3, Math.max(1, Math.round(pr)));
    }
    const website = data.website !== undefined ? normStr(data.website) : ex.website;
    const linkedinUrl = data.linkedin_url !== undefined ? normStr(data.linkedin_url) : ex.linkedin_url;
    if (/^(?:javascript|data|vbscript):/i.test(website) || /^(?:javascript|data|vbscript):/i.test(linkedinUrl)) {
      throw new Error('invalid url scheme');
    }
    const name = data.name !== undefined ? normStr(data.name) : ex.name;
    const country = data.country !== undefined ? normUpper(data.country) : ex.country;
    const city = data.city !== undefined ? normStr(data.city) : ex.city;
    const kind = data.kind !== undefined ? data.kind : ex.kind;
    const segment = data.segment !== undefined ? data.segment : ex.segment;
    const size = data.size !== undefined ? normStr(data.size) : ex.size;
    const status = data.status !== undefined ? data.status : ex.status;
    const ownerNote = data.owner_note !== undefined ? normStr(data.owner_note) : ex.owner_note;
    const tagsJson = (data.tags !== undefined || data.tags_json !== undefined)
      ? toJson(data.tags ?? data.tags_json, '[]')
      : ex.tags_json;
    db.prepare(`UPDATE biz_accounts SET name=?,country=?,city=?,kind=?,segment=?,website=?,linkedin_url=?,size=?,priority=?,status=?,owner_note=?,tags_json=?,updated=datetime('now','localtime') WHERE id=?`)
      .run(name, country, city, kind, segment, website, linkedinUrl, size, priority, status, ownerNote, tagsJson, ex.id);
    return getAccount(ex.id);
  }

  function listAccounts(companyId, { country, kind, segment, status, priority, q, limit = 200 } = {}) {
    let sql = 'SELECT * FROM biz_accounts WHERE company_id=?';
    const args = [companyId];
    if (country) { sql += ' AND country=?'; args.push(normUpper(country)); }
    if (kind) { sql += ' AND kind=?'; args.push(kind); }
    if (segment) { sql += ' AND segment=?'; args.push(segment); }
    if (status) { sql += ' AND status=?'; args.push(status); }
    if (priority != null && priority !== '' && Number.isFinite(Number(priority))) {
      sql += ' AND priority=?';
      args.push(Number(priority));
    }
    if (q) { sql += ' AND (name LIKE ? OR city LIKE ? OR owner_note LIKE ?)'; const p = `%${q}%`; args.push(p, p, p); }
    sql += ' ORDER BY priority ASC, id DESC LIMIT ?';
    args.push(Math.min(500, Math.max(1, Number(limit) || 200)));
    return db.prepare(sql).all(...args).map(hydrateAccount);
  }

  function getAccountTimeline(companyId, accountId, { order = 'asc', limit = 200 } = {}) {
    const account = getAccount(Number(accountId));
    if (!account || (companyId != null && account.company_id !== Number(companyId))) return null;
    const contacts = listContacts(account.company_id, { accountId: account.id, limit: 500 });
    const deals = listDeals(account.company_id, { accountId: account.id, limit: 500 });
    const dealIds = new Set(deals.map(d => d.id));
    const contactIds = new Set(contacts.map(c => c.id));
    const activities = listActivities(account.company_id, { limit: 500 })
      .filter(a => a.account_id === account.id || (a.deal_id != null && dealIds.has(a.deal_id)) || (a.contact_id > 0 && contactIds.has(a.contact_id)));
    const dir = order === 'desc' ? -1 : 1;
    activities.sort((a, b) => {
      const ta = String(a.ts || '');
      const tb = String(b.ts || '');
      if (ta !== tb) return ta < tb ? -dir : dir;
      return (a.id - b.id) * dir;
    });
    return {
      account,
      contacts,
      deals,
      activities: activities.slice(0, Math.min(500, Math.max(1, Number(limit) || 200))),
    };
  }

  // ---- Contacts (linked to crm_contacts; crm_contacts schema unchanged)
  function findDuplicateContact(companyId, { linkedin_url, email, name, account_id, country } = {}) {
    const li = normLower(linkedin_url).replace(/\/+$/, '');
    if (li) {
      const r = db.prepare(`SELECT l.contact_id, c.name, c.email, l.linkedin_url, l.account_id, l.country
        FROM biz_contact_links l JOIN crm_contacts c ON c.id=l.contact_id
        WHERE l.company_id=? AND lower(rtrim(l.linkedin_url,'/'))=?`).get(companyId, li);
      if (r) return { matchBy: 'linkedin_url', contact: r };
    }
    const em = normLower(email);
    if (em) {
      const r = db.prepare(`SELECT l.contact_id, c.name, c.email, l.linkedin_url, l.account_id, l.country
        FROM biz_contact_links l JOIN crm_contacts c ON c.id=l.contact_id
        WHERE l.company_id=? AND lower(c.email)=?`).get(companyId, em);
      if (r) return { matchBy: 'email', contact: r };
    }
    const nm = normLower(name);
    const co = normUpper(country || '');
    if (nm && account_id) {
      const r = db.prepare(`SELECT l.contact_id, c.name, c.email, l.linkedin_url, l.account_id, l.country
        FROM biz_contact_links l JOIN crm_contacts c ON c.id=l.contact_id
        WHERE l.company_id=? AND lower(c.name)=? AND l.account_id=? AND l.country=?`).get(companyId, nm, account_id, co);
      if (r) return { matchBy: 'name_account_country', contact: r };
    }
    return null;
  }

  function upsertContact(companyId, data = {}) {
    const name = normStr(data.name);
    if (!companyId || !name) throw new Error('companyId and contact name are required');
    const account = data.account_id ? getAccount(data.account_id) : null;
    const sellerCo = getCompany(companyId);
    const rawCo = normStr(data.contact_company || data.company || '');
    const isSellerSlug = sellerCo && rawCo && (rawCo.toLowerCase() === String(sellerCo.slug || '').toLowerCase());
    const companyName = isSellerSlug ? normStr(account?.name || '') : normStr(rawCo || account?.name || '');
    const stage = toLegacyStage(data.stage || 'lead');
    let contactId = data.contact_id ? Number(data.contact_id) : null;
    if (!contactId && !data.allowDuplicate) {
      const dup = findDuplicateContact(companyId, data);
      if (dup) contactId = dup.contact.contact_id;
    }
    if (contactId) {
      const exC = db.prepare('SELECT * FROM crm_contacts WHERE id=?').get(contactId);
      if (!exC) throw new Error('crm_contact not found: #' + contactId);
      db.prepare(`UPDATE crm_contacts SET name=?,company=?,email=?,phone=?,source=?,stage=?,notes=?,next_action=?,next_date=?,updated=datetime('now','localtime') WHERE id=?`)
        .run(name, companyName || exC.company, normStr(data.email ?? exC.email), normStr(data.phone ?? exC.phone), normStr(data.source ?? exC.source), data.stage ? stage : exC.stage, normStr(data.notes ?? exC.notes), normStr(data.next_action ?? exC.next_action), normStr(data.next_date ?? exC.next_date), contactId);
    } else {
      contactId = Number(db.prepare(`INSERT INTO crm_contacts(name,company,email,phone,source,stage,value,notes,next_action,next_date) VALUES (?,?,?,?,?,?,?,?,?,?)`)
        .run(name, companyName, normStr(data.email || ''), normStr(data.phone || ''), normStr(data.source || 'business'), stage, Number(data.value) || 0, normStr(data.notes || ''), normStr(data.next_action || ''), normStr(data.next_date || '')).lastInsertRowid);
    }
    const exL = db.prepare('SELECT * FROM biz_contact_links WHERE contact_id=?').get(contactId);
    const lVals = {
      account_id: data.account_id !== undefined ? data.account_id : (exL?.account_id ?? null),
      title: normStr(data.title ?? exL?.title ?? ''),
      linkedin_url: normStr(data.linkedin_url ?? exL?.linkedin_url ?? ''),
      country: normUpper(data.country ?? exL?.country ?? account?.country ?? ''),
      lang: normLower(data.lang ?? exL?.lang ?? 'en'),
      role: normStr(data.role ?? exL?.role ?? 'influencer'),
      connection_state: normStr(data.connection_state ?? exL?.connection_state ?? 'none'),
      consent_note: normStr(data.consent_note ?? exL?.consent_note ?? ''),
      source: normStr(data.source ?? exL?.source ?? 'manual'),
    };
    if (exL) {
      db.prepare(`UPDATE biz_contact_links SET company_id=?,account_id=?,title=?,linkedin_url=?,country=?,lang=?,role=?,connection_state=?,consent_note=?,source=?,updated=datetime('now','localtime') WHERE contact_id=?`)
        .run(companyId, lVals.account_id, lVals.title, lVals.linkedin_url, lVals.country, lVals.lang, lVals.role, lVals.connection_state, lVals.consent_note, lVals.source, contactId);
    } else {
      db.prepare(`INSERT INTO biz_contact_links(company_id,contact_id,account_id,title,linkedin_url,country,lang,role,connection_state,consent_note,source) VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
        .run(companyId, contactId, lVals.account_id, lVals.title, lVals.linkedin_url, lVals.country, lVals.lang, lVals.role, lVals.connection_state, lVals.consent_note, lVals.source);
    }
    return getContact(contactId);
  }

  function getContact(contactId) {
    return db.prepare(`SELECT c.id, c.name, c.company, c.email, c.phone, c.stage, c.value, c.notes, c.next_action, c.next_date, c.ts, c.updated,
      l.company_id, l.account_id, l.title, l.linkedin_url, l.country, l.lang, l.role, l.connection_state, l.consent_note, l.source AS biz_source
      FROM crm_contacts c JOIN biz_contact_links l ON l.contact_id=c.id WHERE c.id=?`).get(contactId) || null;
  }

  function updateContact(id, data = {}) {
    const ex = getContact(Number(id));
    if (!ex) return null;
    if (data.name !== undefined && !normStr(data.name)) throw new Error('contact name cannot be empty');
    if (data.connection_state !== undefined && !['none', 'invited', 'connected', 'replied'].includes(data.connection_state)) {
      throw new Error('invalid connection_state: ' + data.connection_state);
    }
    let nextAccountId = ex.account_id;
    let resolvedAccount = null;
    if (data.account_id !== undefined) {
      if (data.account_id === null || data.account_id === '') {
        nextAccountId = null;
      } else {
        resolvedAccount = getAccount(Number(data.account_id));
        if (!resolvedAccount || resolvedAccount.company_id !== ex.company_id) {
          throw new Error('account not found: #' + data.account_id);
        }
        nextAccountId = resolvedAccount.id;
      }
    }
    const linkedinUrl = data.linkedin_url !== undefined ? normStr(data.linkedin_url) : ex.linkedin_url;
    if (/^(?:javascript|data|vbscript):/i.test(linkedinUrl)) throw new Error('invalid url scheme');

    const name = data.name !== undefined ? normStr(data.name) : ex.name;
    const companyName = data.company !== undefined
      ? normStr(data.company)
      : (resolvedAccount ? resolvedAccount.name : ex.company);
    const email = data.email !== undefined ? normStr(data.email) : ex.email;
    const phone = data.phone !== undefined ? normStr(data.phone) : ex.phone;
    const stage = data.stage !== undefined ? toLegacyStage(data.stage) : ex.stage;
    const notes = data.notes !== undefined ? normStr(data.notes) : ex.notes;
    const nextAction = data.next_action !== undefined ? normStr(data.next_action) : ex.next_action;
    const nextDate = data.next_date !== undefined ? normStr(data.next_date) : ex.next_date;

    db.prepare(`UPDATE crm_contacts SET name=?,company=?,email=?,phone=?,stage=?,notes=?,next_action=?,next_date=?,updated=datetime('now','localtime') WHERE id=?`)
      .run(name, companyName, email, phone, stage, notes, nextAction, nextDate, ex.id);

    const title = data.title !== undefined ? normStr(data.title) : ex.title;
    const country = data.country !== undefined ? normUpper(data.country) : ex.country;
    const lang = data.lang !== undefined ? (normLower(data.lang) || ex.lang) : ex.lang;
    const role = data.role !== undefined ? (normStr(data.role) || ex.role) : ex.role;
    const connState = data.connection_state !== undefined ? data.connection_state : ex.connection_state;
    const consentNote = data.consent_note !== undefined ? normStr(data.consent_note) : ex.consent_note;

    db.prepare(`UPDATE biz_contact_links SET account_id=?,title=?,linkedin_url=?,country=?,lang=?,role=?,connection_state=?,consent_note=?,updated=datetime('now','localtime') WHERE contact_id=?`)
      .run(nextAccountId, title, linkedinUrl, country, lang, role, connState, consentNote, ex.id);

    return getContact(ex.id);
  }

  function listContacts(companyId, { accountId, country, connectionState, role, limit = 200 } = {}) {
    let sql = `SELECT c.id, c.name, c.company, c.email, c.phone, c.stage, c.value, c.notes, c.next_action, c.next_date, c.ts, c.updated,
      l.company_id, l.account_id, l.title, l.linkedin_url, l.country, l.lang, l.role, l.connection_state, l.consent_note
      FROM crm_contacts c JOIN biz_contact_links l ON l.contact_id=c.id WHERE l.company_id=?`;
    const args = [companyId];
    if (accountId != null) { sql += ' AND l.account_id=?'; args.push(accountId); }
    if (country) { sql += ' AND l.country=?'; args.push(normUpper(country)); }
    if (connectionState) { sql += ' AND l.connection_state=?'; args.push(connectionState); }
    if (role) { sql += ' AND l.role=?'; args.push(role); }
    sql += ' ORDER BY c.id DESC LIMIT ?';
    args.push(Math.min(500, Math.max(1, Number(limit) || 200)));
    return db.prepare(sql).all(...args);
  }

  // ---- Activities (reuses crm_events + biz_activity_meta)
  function logActivity(companyId, data = {}) {
    if (!companyId) throw new Error('companyId is required');
    const { ACTIVITY_KINDS, ACTIVITY_CHANNELS, resolveActivityTransitions, STAGE_PROBABILITIES } = require('./pipeline');
    const contactId = data.contact_id != null ? Number(data.contact_id) : 0;
    const kind = normLower(data.kind || 'note') || 'note';
    if (data.kind != null && !ACTIVITY_KINDS.includes(kind)) {
      throw new Error('invalid activity kind: ' + data.kind);
    }
    const channel = normLower(data.channel || 'note') || 'note';
    if (data.channel != null && !ACTIVITY_CHANNELS.includes(channel)) {
      throw new Error('invalid activity channel: ' + data.channel);
    }
    const direction = normLower(data.direction || (kind === 'reply' ? 'in' : 'out')) || 'out';
    if (direction !== 'in' && direction !== 'out') {
      throw new Error('invalid activity direction: ' + data.direction);
    }
    const dealId = data.deal_id != null ? Number(data.deal_id) : null;
    let accountId = data.account_id != null ? Number(data.account_id) : null;
    const contact = contactId > 0 ? getContact(contactId) : null;
    const deal = dealId ? getDeal(dealId) : null;
    if (accountId == null && deal) accountId = deal.account_id ?? null;
    if (accountId == null && contact) accountId = contact.account_id ?? null;

    const text = normStr(data.text || '').slice(0, 2000);
    const eventId = Number(db.prepare('INSERT INTO crm_events(contact_id,kind,text) VALUES (?,?,?)').run(contactId, kind, text).lastInsertRowid);
    db.prepare(`INSERT INTO biz_activity_meta(company_id,event_id,deal_id,account_id,channel,direction,kind,evidence_path,source) VALUES (?,?,?,?,?,?,?,?,?)`)
      .run(companyId, eventId, dealId, accountId, channel, direction, kind, normStr(data.evidence_path || ''), normStr(data.source || 'manual'));

    if (data.autoTransition !== false) {
      const { nextConnectionState, nextDealStage } = resolveActivityTransitions({
        kind,
        direction,
        connectionState: contact ? contact.connection_state : 'none',
        dealStage: deal ? deal.stage : null,
      });
      if (nextConnectionState && contact) {
        updateContact(contact.id, { connection_state: nextConnectionState });
      }
      if (nextDealStage && deal) {
        const nextProb = STAGE_PROBABILITIES[nextDealStage] ?? deal.probability;
        db.prepare(`UPDATE biz_deals SET stage=?,probability=?,updated=datetime('now','localtime') WHERE id=?`)
          .run(nextDealStage, nextProb, deal.id);
        if (deal.primary_contact_id) {
          db.prepare(`UPDATE crm_contacts SET stage=?,updated=datetime('now','localtime') WHERE id=?`)
            .run(toLegacyStage(nextDealStage), deal.primary_contact_id);
        }
      }
    }

    return db.prepare(`SELECT e.id, e.contact_id, e.kind, e.text, e.ts, m.company_id, m.deal_id, m.account_id, m.channel, m.direction, m.evidence_path,
      c.name AS contact_name, a.name AS account_name
      FROM crm_events e JOIN biz_activity_meta m ON m.event_id=e.id
      LEFT JOIN crm_contacts c ON c.id=e.contact_id
      LEFT JOIN biz_accounts a ON a.id=m.account_id
      WHERE e.id=?`).get(eventId);
  }

  function listActivities(companyId, { dealId, accountId, contactId, kind, channel, limit = 100 } = {}) {
    let sql = `SELECT e.id, e.contact_id, e.kind, e.text, e.ts, m.company_id, m.deal_id, m.account_id, m.channel, m.direction, m.evidence_path,
      c.name AS contact_name, a.name AS account_name
      FROM crm_events e JOIN biz_activity_meta m ON m.event_id=e.id
      LEFT JOIN crm_contacts c ON c.id=e.contact_id
      LEFT JOIN biz_accounts a ON a.id=m.account_id
      WHERE m.company_id=?`;
    const args = [companyId];
    if (dealId != null) { sql += ' AND m.deal_id=?'; args.push(dealId); }
    if (accountId != null) { sql += ' AND m.account_id=?'; args.push(accountId); }
    if (contactId != null) { sql += ' AND e.contact_id=?'; args.push(contactId); }
    if (kind) { sql += ' AND m.kind=?'; args.push(kind); }
    if (channel) { sql += ' AND m.channel=?'; args.push(channel); }
    sql += ' ORDER BY e.id DESC LIMIT ?';
    args.push(Math.min(500, Math.max(1, Number(limit) || 100)));
    return db.prepare(sql).all(...args);
  }

  // ---- Deals
  function upsertDeal(companyId, data = {}) {
    if (!companyId || !data.account_id || !normStr(data.title)) throw new Error('companyId, account_id and title are required');
    const stage = ALL_STAGES.includes(data.stage) ? data.stage : 'lead';
    if (data.id) {
      const ex = db.prepare('SELECT * FROM biz_deals WHERE id=? AND company_id=?').get(data.id, companyId);
      if (!ex) throw new Error('deal not found: #' + data.id);
      db.prepare(`UPDATE biz_deals SET account_id=?,primary_contact_id=?,title=?,project_name=?,country=?,families_json=?,stage=?,amount=?,currency=?,probability=?,expected_close=?,next_step=?,next_step_date=?,lost_reason=?,won_at=?,source=?,updated=datetime('now','localtime') WHERE id=?`)
        .run(data.account_id ?? ex.account_id, data.primary_contact_id !== undefined ? data.primary_contact_id : ex.primary_contact_id, normStr(data.title ?? ex.title), normStr(data.project_name ?? ex.project_name), normUpper(data.country ?? ex.country), toJson(data.families ?? data.families_json ?? ex.families_json, '[]'), data.stage ? stage : ex.stage, data.amount != null ? Number(data.amount) : ex.amount, normUpper(data.currency ?? ex.currency), data.probability != null ? Number(data.probability) : ex.probability, normStr(data.expected_close ?? ex.expected_close), normStr(data.next_step ?? ex.next_step), normStr(data.next_step_date ?? ex.next_step_date), normStr(data.lost_reason ?? ex.lost_reason), data.won_at !== undefined ? data.won_at : ex.won_at, normStr(data.source ?? ex.source), ex.id);
      return getDeal(ex.id);
    }
    const acc = getAccount(data.account_id);
    const wonAt = (stage === 'won' || stage === 'partner') ? (data.won_at || new Date().toISOString().slice(0, 19).replace('T', ' ')) : null;
    const id = Number(db.prepare(`INSERT INTO biz_deals(company_id,account_id,primary_contact_id,title,project_name,country,families_json,stage,amount,currency,probability,expected_close,next_step,next_step_date,lost_reason,won_at,source) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(companyId, data.account_id, data.primary_contact_id ?? null, normStr(data.title), normStr(data.project_name || ''), normUpper(data.country || acc?.country || ''), toJson(data.families ?? data.families_json, '[]'), stage, Number(data.amount) || 0, normUpper(data.currency || 'USD'), data.probability != null ? Number(data.probability) : 10, normStr(data.expected_close || ''), normStr(data.next_step || ''), normStr(data.next_step_date || ''), normStr(data.lost_reason || ''), wonAt, normStr(data.source || 'manual')).lastInsertRowid);
    return getDeal(id);
  }

  function getDeal(id) {
    return hydrateDeal(db.prepare('SELECT * FROM biz_deals WHERE id=?').get(id));
  }

  function listDeals(companyId, { stage, country, accountId, limit = 200 } = {}) {
    let sql = 'SELECT * FROM biz_deals WHERE company_id=?';
    const args = [companyId];
    if (stage) { sql += ' AND stage=?'; args.push(stage); }
    if (country) { sql += ' AND country=?'; args.push(normUpper(country)); }
    if (accountId != null) { sql += ' AND account_id=?'; args.push(accountId); }
    sql += ' ORDER BY id DESC LIMIT ?';
    args.push(Math.min(500, Math.max(1, Number(limit) || 200)));
    return db.prepare(sql).all(...args).map(hydrateDeal);
  }

  function setDealStage(dealId, newStage, { note = '', lostReason = '', nextStep, nextStepDate } = {}) {
    if (!ALL_STAGES.includes(newStage)) throw new Error('invalid stage: ' + newStage);
    const deal = getDeal(dealId);
    if (!deal) throw new Error('deal not found: #' + dealId);
    const wonAt = (newStage === 'won' || newStage === 'partner') ? (deal.won_at || new Date().toISOString().slice(0, 19).replace('T', ' ')) : deal.won_at;
    db.prepare(`UPDATE biz_deals SET stage=?,lost_reason=?,won_at=?,next_step=?,next_step_date=?,updated=datetime('now','localtime') WHERE id=?`)
      .run(newStage, lostReason || deal.lost_reason, wonAt, nextStep !== undefined ? normStr(nextStep) : deal.next_step, nextStepDate !== undefined ? normStr(nextStepDate) : deal.next_step_date, dealId);
    // Eski CRM okuyuculariyla uyum: primary_contact varsa crm_contacts.stage de guncellenir
    if (deal.primary_contact_id) {
      db.prepare(`UPDATE crm_contacts SET stage=?,updated=datetime('now','localtime') WHERE id=?`)
        .run(toLegacyStage(newStage), deal.primary_contact_id);
    }
    logActivity(deal.company_id, {
      contact_id: deal.primary_contact_id || 0,
      deal_id: deal.id,
      account_id: deal.account_id,
      channel: 'note',
      direction: 'out',
      kind: 'note',
      text: `stage: ${deal.stage} -> ${newStage}${note ? ' | ' + note : ''}${lostReason ? ' | reason: ' + lostReason : ''}`,
      source: 'stage_transition',
    });
    return getDeal(dealId);
  }

  function updateDeal(dealId, data = {}) {
    const ex = getDeal(Number(dealId));
    if (!ex) return null;
    if (data.title !== undefined && !normStr(data.title)) throw new Error('deal title cannot be empty');
    let amount = ex.amount;
    if (data.amount !== undefined) {
      const n = Number(data.amount);
      if (!Number.isFinite(n) || n < 0) throw new Error('invalid deal amount');
      amount = n;
    }
    let probability = ex.probability;
    if (data.probability !== undefined) {
      const p = Number(data.probability);
      if (!Number.isFinite(p)) throw new Error('invalid deal probability');
      probability = Math.min(100, Math.max(0, Math.round(p)));
    }
    const title = data.title !== undefined ? normStr(data.title) : ex.title;
    const projectName = data.project_name !== undefined ? normStr(data.project_name) : ex.project_name;
    const country = data.country !== undefined ? normUpper(data.country) : ex.country;
    const currency = data.currency !== undefined ? (normUpper(data.currency) || ex.currency) : ex.currency;
    const expectedClose = data.expected_close !== undefined ? normStr(data.expected_close) : ex.expected_close;
    const nextStep = data.next_step !== undefined ? normStr(data.next_step) : ex.next_step;
    const nextStepDate = data.next_step_date !== undefined ? normStr(data.next_step_date) : ex.next_step_date;
    const familiesJson = (data.families !== undefined || data.families_json !== undefined)
      ? toJson(data.families ?? data.families_json, '[]')
      : ex.families_json;
    db.prepare(`UPDATE biz_deals SET title=?,project_name=?,country=?,families_json=?,amount=?,currency=?,probability=?,expected_close=?,next_step=?,next_step_date=?,updated=datetime('now','localtime') WHERE id=?`)
      .run(title, projectName, country, familiesJson, amount, currency, probability, expectedClose, nextStep, nextStepDate, ex.id);
    audit('business', 'deal:update', `id=${ex.id} amount=${amount} ${currency}`);
    return getDeal(ex.id);
  }

  function listUnlinkedCrmContacts(companyId, { limit = 100 } = {}) {
    const sql = `SELECT c.* FROM crm_contacts c
      WHERE c.id NOT IN (SELECT contact_id FROM biz_contact_links WHERE company_id=?)
      ORDER BY c.id DESC LIMIT ?`;
    return db.prepare(sql).all(companyId, Math.min(200, Math.max(1, Number(limit) || 100)));
  }

  function linkCrmContact(companyId, contactId, data = {}) {
    const cid = Number(contactId);
    const crm = db.prepare('SELECT * FROM crm_contacts WHERE id=?').get(cid);
    if (!crm) throw new Error('crm_contact not found: #' + cid);
    const accId = data.account_id ? Number(data.account_id) : null;
    const acc = accId ? getAccount(accId) : null;
    const exL = db.prepare('SELECT * FROM biz_contact_links WHERE contact_id=?').get(cid);
    const vals = {
      account_id: acc ? acc.id : (exL?.account_id ?? null),
      title: normStr(data.title ?? exL?.title ?? ''),
      linkedin_url: normStr(data.linkedin_url ?? exL?.linkedin_url ?? ''),
      country: normUpper(data.country ?? acc?.country ?? exL?.country ?? ''),
      lang: normLower(data.lang ?? exL?.lang ?? (acc?.country === 'TR' ? 'tr' : 'en')),
      role: normStr(data.role ?? exL?.role ?? 'influencer'),
      connection_state: normStr(data.connection_state ?? exL?.connection_state ?? 'none'),
      consent_note: normStr(data.consent_note ?? exL?.consent_note ?? ''),
      source: 'crm:linked',
    };
    if (acc && !crm.company) {
      db.prepare(`UPDATE crm_contacts SET company=?,updated=datetime('now','localtime') WHERE id=?`).run(acc.name, cid);
    }
    if (exL) {
      db.prepare(`UPDATE biz_contact_links SET company_id=?,account_id=?,title=?,linkedin_url=?,country=?,lang=?,role=?,connection_state=?,consent_note=?,source=?,updated=datetime('now','localtime') WHERE contact_id=?`)
        .run(companyId, vals.account_id, vals.title, vals.linkedin_url, vals.country, vals.lang, vals.role, vals.connection_state, vals.consent_note, vals.source, cid);
    } else {
      db.prepare(`INSERT INTO biz_contact_links(company_id,contact_id,account_id,title,linkedin_url,country,lang,role,connection_state,consent_note,source) VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
        .run(companyId, cid, vals.account_id, vals.title, vals.linkedin_url, vals.country, vals.lang, vals.role, vals.connection_state, vals.consent_note, vals.source);
    }
    audit('business', 'crm:link', `company=${companyId} contact=${cid} account=${vals.account_id || 0}`);
    return getContact(cid);
  }

  // ---- Drafts
  function saveDraft(companyId, data = {}) {
    if (!companyId || !normStr(data.kind) || !normStr(data.body)) throw new Error('companyId, kind and body are required');
    const id = Number(db.prepare(`INSERT INTO biz_drafts(company_id,kind,lang,account_id,contact_id,deal_id,subject,body,status,model,tokens,social_draft_id,source) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(companyId, normStr(data.kind), normLower(data.lang || 'en'), data.account_id ?? null, data.contact_id ?? null, data.deal_id ?? null, normStr(data.subject || ''), String(data.body), normStr(data.status || 'draft'), normStr(data.model || ''), Number(data.tokens) || 0, data.social_draft_id ?? null, normStr(data.source || 'manual')).lastInsertRowid);
    return getDraft(id);
  }

  function getDraft(id) {
    return db.prepare('SELECT * FROM biz_drafts WHERE id=?').get(id) || null;
  }

  function updateDraft(id, data = {}) {
    const ex = getDraft(Number(id));
    if (!ex) return null;
    const subject = data.subject !== undefined ? normStr(data.subject) : ex.subject;
    const body = data.body !== undefined ? String(data.body) : ex.body;
    if (!normStr(body)) throw new Error('draft body cannot be empty');
    if (ex.kind === 'invite_note' && body.length > 300) {
      throw Object.assign(new Error('INVITE_TOO_LONG: invite_note 300 karakteri asamaz.'), { code: 'INVITE_TOO_LONG', status: 422 });
    }
    db.prepare(`UPDATE biz_drafts SET subject=?,body=?,updated=datetime('now','localtime') WHERE id=?`)
      .run(subject, body, ex.id);
    return getDraft(ex.id);
  }

  function listDrafts(companyId, { status, kind, dealId, contactId, limit = 100 } = {}) {
    let sql = 'SELECT * FROM biz_drafts WHERE company_id=?';
    const args = [companyId];
    if (status) { sql += ' AND status=?'; args.push(status); }
    if (kind) { sql += ' AND kind=?'; args.push(kind); }
    if (dealId != null) { sql += ' AND deal_id=?'; args.push(dealId); }
    if (contactId != null) { sql += ' AND contact_id=?'; args.push(contactId); }
    sql += ' ORDER BY id DESC LIMIT ?';
    args.push(Math.min(500, Math.max(1, Number(limit) || 100)));
    return db.prepare(sql).all(...args);
  }

  function deleteDraft(id) {
    const d = getDraft(Number(id));
    if (!d) return null;
    db.prepare('DELETE FROM biz_drafts WHERE id=?').run(d.id);
    audit('business', 'draft:delete', `id=${d.id} company=${d.company_id}`);
    return d;
  }

  function setDraftStatus(id, status) {
    const allowed = ['draft', 'approved', 'sent_manual', 'discarded'];
    if (!allowed.includes(status)) throw new Error('invalid draft status: ' + status);
    const d = getDraft(id);
    if (!d) throw new Error('draft not found: #' + id);
    db.prepare(`UPDATE biz_drafts SET status=?,updated=datetime('now','localtime') WHERE id=?`).run(status, id);
    if (status === 'sent_manual') {
      logActivity(d.company_id, {
        contact_id: d.contact_id || 0,
        deal_id: d.deal_id,
        account_id: d.account_id,
        channel: d.kind === 'email' ? 'email' : (d.kind === 'dm' || d.kind === 'invite_note' ? 'linkedin' : 'note'),
        direction: 'out',
        kind: d.kind === 'invite_note' ? 'invite' : (d.kind === 'dm' ? 'dm' : 'note'),
        text: `manual send (draft #${d.id}): ${d.subject || d.body.slice(0, 120)}`,
        source: 'draft_sent_manual',
      });
    }
    return getDraft(id);
  }

  // ---- Quotes
  function nextQuoteNumber(companyId, prefix = 'BIZ', year = new Date().getFullYear()) {
    const pfx = normUpper(prefix || 'BIZ').replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'BIZ';
    const pat = `${pfx}-Q-${year}-%`;
    const rows = db.prepare('SELECT number FROM biz_quotes WHERE company_id=? AND number LIKE ? ORDER BY number DESC LIMIT 1').all(companyId, pat);
    let seq = 1;
    if (rows.length) {
      const m = String(rows[0].number).match(/-(\d+)$/);
      if (m) seq = Number(m[1]) + 1;
    }
    return `${pfx}-Q-${year}-${String(seq).padStart(3, '0')}`;
  }

  function saveQuote(companyId, data = {}) {
    const number = normStr(data.number || nextQuoteNumber(companyId, data.prefix));
    const id = Number(db.prepare(`INSERT INTO biz_quotes(company_id,deal_id,number,currency,incoterm,payment_terms,validity_days,lines_json,total,status,file_path,source) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(companyId, data.deal_id ?? null, number, normUpper(data.currency || 'USD'), normUpper(data.incoterm || 'EXW'), normStr(data.payment_terms || ''), Math.max(1, Number(data.validity_days) || 30), toJson(data.lines ?? data.lines_json, '[]'), Number(data.total) || 0, normStr(data.status || 'draft'), normStr(data.file_path || ''), normStr(data.source || 'manual')).lastInsertRowid);
    return getQuote(id);
  }

  function getQuote(id) {
    return hydrateQuote(db.prepare('SELECT * FROM biz_quotes WHERE id=?').get(id));
  }

  function listQuotes(companyId, { dealId, status } = {}) {
    let sql = 'SELECT * FROM biz_quotes WHERE company_id=?';
    const args = [companyId];
    if (dealId != null) { sql += ' AND deal_id=?'; args.push(dealId); }
    if (status) { sql += ' AND status=?'; args.push(status); }
    return db.prepare(sql + ' ORDER BY id DESC').all(...args).map(hydrateQuote);
  }

  function setQuoteStatus(id, status) {
    const allowed = ['draft', 'approved', 'sent_manual', 'accepted', 'rejected'];
    if (!allowed.includes(status)) throw new Error('invalid quote status: ' + status);
    db.prepare(`UPDATE biz_quotes SET status=?,updated=datetime('now','localtime') WHERE id=?`).run(status, id);
    return getQuote(id);
  }

  // ---- Events (fairs / tenders / visits)
  function upsertEvent(companyId, data = {}) {
    const name = normStr(data.name);
    if (!companyId || !name) throw new Error('companyId and event name are required');
    if (data.id) {
      const ex = db.prepare('SELECT * FROM biz_events WHERE id=? AND company_id=?').get(data.id, companyId);
      if (!ex) throw new Error('event not found: #' + data.id);
      db.prepare(`UPDATE biz_events SET kind=?,name=?,city=?,country=?,start_date=?,end_date=?,role=?,url=?,status=?,notes=?,source=?,updated=datetime('now','localtime') WHERE id=?`)
        .run(normStr(data.kind ?? ex.kind), name, normStr(data.city ?? ex.city), normUpper(data.country ?? ex.country), normStr(data.start_date ?? ex.start_date), normStr(data.end_date ?? ex.end_date), normStr(data.role ?? ex.role), normStr(data.url ?? ex.url), normStr(data.status ?? ex.status), normStr(data.notes ?? ex.notes), normStr(data.source ?? ex.source), ex.id);
      return db.prepare('SELECT * FROM biz_events WHERE id=?').get(ex.id);
    }
    const id = Number(db.prepare(`INSERT INTO biz_events(company_id,kind,name,city,country,start_date,end_date,role,url,status,notes,source) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(companyId, normStr(data.kind || 'fair'), name, normStr(data.city || ''), normUpper(data.country || ''), normStr(data.start_date || ''), normStr(data.end_date || ''), normStr(data.role || 'visitor'), normStr(data.url || ''), normStr(data.status || 'planned'), normStr(data.notes || ''), normStr(data.source || 'manual')).lastInsertRowid);
    return db.prepare('SELECT * FROM biz_events WHERE id=?').get(id);
  }

  function listEvents(companyId, { kind, country, status } = {}) {
    let sql = 'SELECT * FROM biz_events WHERE company_id=?';
    const args = [companyId];
    if (kind) { sql += ' AND kind=?'; args.push(kind); }
    if (country) { sql += ' AND country=?'; args.push(normUpper(country)); }
    if (status) { sql += ' AND status=?'; args.push(status); }
    return db.prepare(sql + ' ORDER BY start_date ASC, id DESC').all(...args);
  }

  // ---- Markets
  function upsertMarket(companyId, data = {}) {
    const country = normUpper(data.country);
    if (!companyId || !country) throw new Error('companyId and market country are required');
    const ex = db.prepare('SELECT * FROM biz_markets WHERE company_id=? AND country=?').get(companyId, country);
    const vals = {
      priority: Math.min(3, Math.max(1, Number(data.priority ?? ex?.priority ?? 2) || 2)),
      status: normStr(data.status ?? ex?.status ?? 'research'),
      requirements_json: toJson(data.requirements ?? data.requirements_json ?? ex?.requirements_json, '[]'),
      channels_json: toJson(data.channels ?? data.channels_json ?? ex?.channels_json, '[]'),
      notes: normStr(data.notes ?? ex?.notes ?? ''),
      source: normStr(data.source ?? ex?.source ?? 'manual'),
    };
    if (ex) {
      db.prepare(`UPDATE biz_markets SET priority=?,status=?,requirements_json=?,channels_json=?,notes=?,source=?,updated=datetime('now','localtime') WHERE id=?`)
        .run(vals.priority, vals.status, vals.requirements_json, vals.channels_json, vals.notes, vals.source, ex.id);
      return getMarket(companyId, country);
    }
    db.prepare(`INSERT INTO biz_markets(company_id,country,priority,status,requirements_json,channels_json,notes,source) VALUES (?,?,?,?,?,?,?,?)`)
      .run(companyId, country, vals.priority, vals.status, vals.requirements_json, vals.channels_json, vals.notes, vals.source);
    return getMarket(companyId, country);
  }

  function getMarket(companyId, country) {
    return hydrateMarket(db.prepare('SELECT * FROM biz_markets WHERE company_id=? AND country=?').get(companyId, normUpper(country)));
  }

  function listMarkets(companyId, { status } = {}) {
    let sql = 'SELECT * FROM biz_markets WHERE company_id=?';
    const args = [companyId];
    if (status) { sql += ' AND status=?'; args.push(status); }
    return db.prepare(sql + ' ORDER BY priority ASC, country ASC').all(...args).map(hydrateMarket);
  }

  // ---- Bulk price % adjustment
  function adjustPricesBulk(companyId, ids = [], pct = 0) {
    const rate = 1 + (Number(pct) || 0) / 100;
    if (!Number.isFinite(rate) || rate <= 0) throw new Error('invalid percentage adjustment');
    const cleanIds = [...new Set((ids || []).map(Number).filter(n => Number.isInteger(n) && n > 0))];
    if (!cleanIds.length) return [];
    const updated = [];
    for (const id of cleanIds) {
      const row = db.prepare('SELECT * FROM biz_price_items WHERE id=? AND company_id=?').get(id, companyId);
      if (!row) continue;
      const nextAmt = Math.round(Number(row.amount || 0) * rate * 100) / 100;
      db.prepare(`UPDATE biz_price_items SET amount=?,verified=0,updated=datetime('now','localtime') WHERE id=?`).run(nextAmt, id);
      updated.push(db.prepare('SELECT * FROM biz_price_items WHERE id=?').get(id));
    }
    audit('business', 'prices:adjust_bulk', `company=${companyId} count=${updated.length} pct=${pct}`);
    return updated;
  }

  // ---- Samples / Demo Shipments
  function hydrateSample(r) {
    if (!r) return null;
    return { ...r, skus: fromJson(r.skus_json, []) };
  }

  function addSample(companyId, data = {}) {
    if (!companyId) throw new Error('companyId is required');
    const skus = Array.isArray(data.skus) ? data.skus : String(data.skus || '').split(',').map(s => s.trim()).filter(Boolean);
    const id = Number(db.prepare(`INSERT INTO biz_samples(company_id,account_id,deal_id,skus_json,courier,tracking_no,shipped_date,status,notes) VALUES (?,?,?,?,?,?,?,?,?)`)
      .run(companyId, data.account_id ? Number(data.account_id) : null, data.deal_id ? Number(data.deal_id) : null, toJson(skus, '[]'), normStr(data.courier || ''), normStr(data.tracking_no || ''), normStr(data.shipped_date || new Date().toISOString().slice(0, 10)), normStr(data.status || 'shipped'), normStr(data.notes || '')).lastInsertRowid);
    audit('business', 'sample:create', `id=${id} company=${companyId}`);
    return hydrateSample(db.prepare('SELECT * FROM biz_samples WHERE id=?').get(id));
  }

  function listSamples(companyId, { accountId, dealId } = {}) {
    let sql = 'SELECT * FROM biz_samples WHERE company_id=?';
    const args = [companyId];
    if (accountId != null) { sql += ' AND account_id=?'; args.push(Number(accountId)); }
    if (dealId != null) { sql += ' AND deal_id=?'; args.push(Number(dealId)); }
    return db.prepare(sql + ' ORDER BY id DESC LIMIT 100').all(...args).map(hydrateSample);
  }

  function updateSample(id, data = {}) {
    const ex = db.prepare('SELECT * FROM biz_samples WHERE id=?').get(Number(id));
    if (!ex) return null;
    const allowed = ['preparing', 'shipped', 'delivered', 'feedback_received', 'returned'];
    const st = data.status && allowed.includes(data.status) ? data.status : ex.status;
    db.prepare(`UPDATE biz_samples SET courier=?,tracking_no=?,shipped_date=?,status=?,notes=?,updated=datetime('now','localtime') WHERE id=?`)
      .run(normStr(data.courier ?? ex.courier), normStr(data.tracking_no ?? ex.tracking_no), normStr(data.shipped_date ?? ex.shipped_date), st, normStr(data.notes ?? ex.notes), ex.id);
    return hydrateSample(db.prepare('SELECT * FROM biz_samples WHERE id=?').get(ex.id));
  }

  function seedDemoCompany() {
    const existing = listCompanies();
    if (existing.length > 0) return existing[0];
    const co = upsertCompany({
      slug: 'demo-company',
      name: 'Demo Company',
      website: 'https://example.com',
      hq_city: 'Istanbul',
      hq_country: 'TR',
      phone_public: '+90 212 000 00 00',
      email_public: 'sales@example.com',
      tagline: 'Industrial Solutions & Export',
      about_en: 'Demo Company is a sample B2B export manufacturer profile created for Mergen OS onboarding.',
      about_tr: 'Demo Company, Mergen OS kurulumu için oluşturulmuş örnek bir B2B ihracat firma profilidir.',
      target_markets: ['DE', 'GB', 'US', 'SA', 'AE'],
      source: 'demo-seed',
    });
    return updateCompanyProfile(co.id, {
      owner_name: 'Sales Manager',
      report_author: 'Sales Manager · Export Department',
      export_terms: 'EXW Factory',
      signature_en: 'Sales Team | Export Department\nDemo Company\n+90 212 000 00 00 | sales@example.com',
      signature_tr: 'Satış Ekibi | İhracat Departmanı\nDemo Company\n+90 212 000 00 00 | sales@example.com',
      exclusivity_rules: { full: [], fire: [], notes: {}, keywords: [] },
      catalog_map: { full: {}, fire_free: {} },
      objection_playbook: [
        {
          key: 'obj_price',
          pattern: '(?:pahalı|expensive|too\\s+high|discount|indirim|cheaper|price\\s*list|fiyat\\s*listesi|best\\s*price|unit\\s*price)',
          title: '🛡️ İtiraz Radarı · Fiyat / İskonto',
          hint: 'Sabit fiyat listesi paylaşma. Önce proje BOQ veya adet bilgisi iste; yalnızca Project Price teklif et. Distributor fiyatı asla dışarı verilmez.',
          severity: 'warn',
          expanded: false,
        },
        {
          key: 'obj_incoterm',
          pattern: '\\b(?:cif|fob|ddp|dap|cfr)\\b|(?:kargo|nakliye|shipping\\s*cost|delivery\\s*term|teslim\\s*şart|freight)',
          title: '🛡️ İtiraz Radarı · Teslimat Şartı',
          hint: 'Standart ihracat teslim şartını (EXW Factory) hatırlat. Proforma sonrası koli/ağırlık bilgisi paylaşılabilir.',
          severity: 'warn',
          expanded: false,
        },
      ],
    });
  }

  return {
    db,
    ensureSchema: () => ensureSchema(db),
    upsertCompany, getCompany, listCompanies, getActiveCompany, updateCompanyProfile, seedDemoCompany,
    upsertFamily, listFamilies,
    upsertProduct, getProduct, listProducts,
    addCertificate, listCertificates, verifyCertificate, updateCertificate,
    addPriceList, listPriceLists, addPriceItem, listPriceItems, verifyPriceItem, verifyPriceList, updatePriceItem, verifyPricesBulk, adjustPricesBulk, classifyPriceTiers,
    upsertAccount, getAccount, updateAccount, listAccounts, getAccountTimeline,
    findDuplicateContact, upsertContact, getContact, updateContact, listContacts, listUnlinkedCrmContacts, linkCrmContact,
    logActivity, listActivities,
    upsertDeal, getDeal, updateDeal, listDeals, setDealStage,
    saveDraft, getDraft, updateDraft, deleteDraft, listDrafts, setDraftStatus,
    nextQuoteNumber, saveQuote, getQuote, listQuotes, setQuoteStatus,
    upsertEvent, listEvents,
    upsertMarket, getMarket, listMarkets,
    addSample, listSamples, updateSample,
  };
}

const defaultStore = createStore(defaultDb);

module.exports = {
  createStore,
  store: defaultStore,
  ensureSchema,
  STAGES,
  DISTRIBUTOR_STAGES,
  ALL_STAGES,
  LEGACY_STAGE_MAP,
  toLegacyStage,
  SCHEMA_SQL,
};
