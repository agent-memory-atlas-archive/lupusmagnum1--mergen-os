// Mergen OS - Business modulu cephe (facade) ve arac tanimlari (P1-P9)
// Tum araclar 'read' veya 'internal' risklidir; 'external'/'money' veya dis gonderme YOKTUR.
'use strict';

const fs = require('fs');
const { createStore, store, ensureSchema, STAGES, DISTRIBUTOR_STAGES, ALL_STAGES, LEGACY_STAGE_MAP, toLegacyStage } = require('./store');
const Profile = require('./profile');
const Importers = require('./importers');

function resolveCompany(a = {}, ctx = {}) {
  if (a && a.company_id != null) {
    const c = store.getCompany(Number(a.company_id));
    if (c) return c;
  }
  if (a && a.company) {
    const c = store.getCompany(a.company);
    if (c) return c;
  }
  const biz = ctx && ctx.services && ctx.services.business;
  if (biz && typeof biz.getActiveCompany === 'function') {
    const c = biz.getActiveCompany();
    if (c) return c;
  }
  return store.getActiveCompany();
}

function needCompany(a, ctx) {
  const c = resolveCompany(a, ctx);
  if (!c) throw new Error('Aktif firma profili bulunamadi. Once biz_company_set ile firma olusturun.');
  return c;
}

function tryLoad(rel) {
  try { return require(rel); } catch (e) { return null; }
}

function createBusiness({ eventBus, llm, services } = {}) {
  ensureSchema();
  return {
    store,
    profile: Profile,
    importers: Importers,
    eventBus: eventBus || null,
    llm: llm || null,
    services: services || null,
    getActiveCompany(slug) {
      let pref = slug || '';
      if (!pref) {
        try {
          const ops = services && services.ops;
          if (ops && typeof ops.getState === 'function') pref = ops.getState('business.activeCompany') || '';
        } catch (e) {}
      }
      return store.getActiveCompany(pref);
    },
  };
}

const TOOLS = [
  // ---- Okuma araclari (read)
  {
    name: 'biz_brief',
    risk: 'read',
    description: 'Is gunu ihracat/B2B brifingi: vadesi gelen takipler, sicak yanitlar, hazir taslaklar ve dogrulanmamis fiyatlar. Yalniz okur.',
    parameters: { type: 'object', properties: { company: { type: 'string' } } },
    run: (a, c) => {
      const co = resolveCompany(a, c);
      if (!co) return { ok: true, empty: true, note: 'Henuz kayitli firma profili yok.' };
      const followupsMod = tryLoad('./followups');
      if (followupsMod && typeof followupsMod.buildBrief === 'function') {
        return followupsMod.buildBrief(co.id, { store });
      }
      const deals = store.listDeals(co.id);
      const drafts = store.listDrafts(co.id, { status: 'draft' });
      const unverifiedPrices = store.listPriceItems(co.id, { verified: false });
      return {
        company: { id: co.id, slug: co.slug, name: co.name },
        openDeals: deals.filter(d => !['won', 'lost', 'disqualified', 'partner'].includes(d.stage)).length,
        pendingDrafts: drafts.length,
        unverifiedPriceItems: unverifiedPrices.length,
      };
    },
  },
  {
    name: 'biz_ask',
    risk: 'read',
    description: 'Firma bilgi bankasinda (dosya dizini + katalog + sertifikalar) soru-cevap. Yanit yalniz kayitli belgelere ve kataloga dayanir.',
    parameters: { type: 'object', required: ['query'], properties: { query: { type: 'string' }, company: { type: 'string' }, k: { type: 'integer' } } },
    run: (a, c) => {
      const co = needCompany(a, c);
      return Profile.askKnowledge(co.id, a.query, { k: a.k || 6, store });
    },
  },
  {
    name: 'biz_asset_find',
    risk: 'read',
    description: 'SKU, standart veya ture gore yerel varlik yollarini (datasheet, gorsel, sertifika, fiyat listesi) bulur. Kopya yapmaz.',
    parameters: { type: 'object', properties: { company: { type: 'string' }, sku: { type: 'string' }, standard: { type: 'string' }, kind: { type: 'string' } } },
    run: (a, c) => {
      const co = needCompany(a, c);
      return { company: co.slug, assets: Profile.findAssets(co.id, { sku: a.sku, standard: a.standard, kind: a.kind, store }) };
    },
  },
  {
    name: 'biz_company_get',
    risk: 'read',
    description: 'Aktif veya belirtilen firma profilini ve katalog/sertifika/fiyat sayilarini okur.',
    parameters: { type: 'object', properties: { company: { type: 'string' } } },
    run: (a, c) => {
      const co = resolveCompany(a, c);
      if (!co) return { companies: store.listCompanies(), note: 'Aktif firma yok.' };
      return Profile.getProfileSummary(co.id, { store });
    },
  },
  {
    name: 'biz_catalog_list',
    risk: 'read',
    description: 'Firma urun ailelerini ve urun katalogunu listeler (SKU/arama/durum filtreli).',
    parameters: { type: 'object', properties: { company: { type: 'string' }, q: { type: 'string' }, status: { type: 'string' }, limit: { type: 'integer' } } },
    run: (a, c) => {
      const co = needCompany(a, c);
      return { company: co.slug, families: store.listFamilies(co.id), products: store.listProducts(co.id, { q: a.q, status: a.status, limit: a.limit }) };
    },
  },
  {
    name: 'biz_cert_list',
    risk: 'read',
    description: 'Firma sertifikalarini (EN 54, CE-CPR, ISO 9001, TSE vb.) listeler.',
    parameters: { type: 'object', properties: { company: { type: 'string' }, standard: { type: 'string' }, sku: { type: 'string' }, verified: { type: 'boolean' } } },
    run: (a, c) => {
      const co = needCompany(a, c);
      return { company: co.slug, certificates: store.listCertificates(co.id, { standard: a.standard, sku: a.sku, verified: a.verified }) };
    },
  },
  {
    name: 'biz_price_list',
    risk: 'read',
    description: 'Firma fiyat listelerini ve fiyat kalemlerini okur (dogrulanmis/dogrulanmamis durumuyla).',
    parameters: { type: 'object', properties: { company: { type: 'string' }, sku: { type: 'string' }, verified: { type: 'boolean' } } },
    run: (a, c) => {
      const co = needCompany(a, c);
      return { company: co.slug, lists: store.listPriceLists(co.id), items: store.listPriceItems(co.id, { sku: a.sku, verified: a.verified }) };
    },
  },
  {
    name: 'biz_account_list',
    risk: 'read',
    description: 'B2B musteri/aday hesaplarini (ulke, tur, segment, oncelik, arama) listeler.',
    parameters: { type: 'object', properties: { company: { type: 'string' }, country: { type: 'string' }, kind: { type: 'string' }, segment: { type: 'string' }, status: { type: 'string' }, q: { type: 'string' }, limit: { type: 'integer' } } },
    run: (a, c) => {
      const co = needCompany(a, c);
      return { company: co.slug, accounts: store.listAccounts(co.id, a || {}) };
    },
  },
  {
    name: 'biz_deal_list',
    risk: 'read',
    description: 'Satis firsatlarini/projeleri (asama, ulke, hesap) listeler.',
    parameters: { type: 'object', properties: { company: { type: 'string' }, stage: { type: 'string' }, country: { type: 'string' }, accountId: { type: 'integer' }, limit: { type: 'integer' } } },
    run: (a, c) => {
      const co = needCompany(a, c);
      return { company: co.slug, deals: store.listDeals(co.id, a || {}) };
    },
  },
  {
    name: 'biz_followups',
    risk: 'read',
    description: 'Vadesi gelen takipleri, duragan firsatlari ve dogrulanmamis fiyat uyarilarini listeler (LLM yok).',
    parameters: { type: 'object', properties: { company: { type: 'string' } } },
    run: (a, c) => {
      const co = needCompany(a, c);
      const followupsMod = tryLoad('./followups');
      if (followupsMod && typeof followupsMod.evaluateCompany === 'function') {
        return followupsMod.evaluateCompany(co.id, { store });
      }
      return { company: co.slug, items: [] };
    },
  },
  {
    name: 'biz_report',
    risk: 'read',
    description: 'Pipeline hunisi, ulke dagilimi, aktivite ve kazanilan/kaybedilen satis raporu (salt-okunur).',
    parameters: { type: 'object', properties: { company: { type: 'string' }, period: { type: 'string' } } },
    run: (a, c) => {
      const co = needCompany(a, c);
      const reportsMod = tryLoad('./reports');
      if (reportsMod && typeof reportsMod.generateReport === 'function') {
        return reportsMod.generateReport(co.id, { period: a.period, store });
      }
      return { company: co.slug, accounts: store.listAccounts(co.id).length, deals: store.listDeals(co.id).length };
    },
  },
  {
    name: 'biz_market_brief',
    risk: 'read',
    description: 'Hedef ulke pazar kartini ve kayitli fuar/gereksinim notlarini getirir; arastirma gerekiyorsa kaynakli not eklenir.',
    parameters: { type: 'object', required: ['country'], properties: { company: { type: 'string' }, country: { type: 'string' } } },
    run: (a, c) => {
      const co = needCompany(a, c);
      const marketsMod = tryLoad('./markets');
      if (marketsMod && typeof marketsMod.getMarketBrief === 'function') {
        return marketsMod.getMarketBrief(co.id, a.country, { store });
      }
      return { company: co.slug, market: store.getMarket(co.id, a.country), events: store.listEvents(co.id, { country: a.country }) };
    },
  },

  // ---- Yazma / ic islem araclari (internal; dis gonderme YOK)
  {
    name: 'biz_company_set',
    risk: 'internal',
    description: 'Firma profilini olusturur veya gunceller (yerel DB).',
    parameters: { type: 'object', required: ['slug', 'name'], properties: { slug: { type: 'string' }, name: { type: 'string' }, legal_name: { type: 'string' }, website: { type: 'string' }, hq_city: { type: 'string' }, hq_country: { type: 'string' }, phone_public: { type: 'string' }, email_public: { type: 'string' }, tagline: { type: 'string' }, about_en: { type: 'string' }, about_tr: { type: 'string' }, usp: { type: 'array', items: { type: 'string' } }, target_markets: { type: 'array', items: { type: 'string' } }, assets_dir: { type: 'string' } } },
    run: a => store.upsertCompany(a || {}),
  },
  {
    name: 'biz_account_upsert',
    risk: 'internal',
    description: 'B2B hesap (firma) ekler veya gunceller (yerel DB).',
    parameters: { type: 'object', required: ['name'], properties: { company: { type: 'string' }, name: { type: 'string' }, country: { type: 'string' }, city: { type: 'string' }, kind: { type: 'string' }, segment: { type: 'string' }, website: { type: 'string' }, linkedin_url: { type: 'string' }, priority: { type: 'integer' }, status: { type: 'string' }, owner_note: { type: 'string' } } },
    run: (a, c) => store.upsertAccount(needCompany(a, c).id, a || {}),
  },
  {
    name: 'biz_contact_upsert',
    risk: 'internal',
    description: 'Kisi ekler veya gunceller (mevcut crm_contacts + biz_contact_links; tekillestirme yapar).',
    parameters: { type: 'object', required: ['name'], properties: { company: { type: 'string' }, account_id: { type: 'integer' }, name: { type: 'string' }, title: { type: 'string' }, email: { type: 'string' }, phone: { type: 'string' }, linkedin_url: { type: 'string' }, country: { type: 'string' }, lang: { type: 'string' }, role: { type: 'string' }, connection_state: { type: 'string' }, notes: { type: 'string' } } },
    run: (a, c) => store.upsertContact(needCompany(a, c).id, a || {}),
  },
  {
    name: 'biz_deal_upsert',
    risk: 'internal',
    description: 'Satis firsati/proje ekler veya gunceller.',
    parameters: { type: 'object', required: ['account_id', 'title'], properties: { company: { type: 'string' }, id: { type: 'integer' }, account_id: { type: 'integer' }, primary_contact_id: { type: 'integer' }, title: { type: 'string' }, project_name: { type: 'string' }, country: { type: 'string' }, families: { type: 'array', items: { type: 'string' } }, stage: { type: 'string' }, amount: { type: 'number' }, currency: { type: 'string' }, probability: { type: 'integer' }, next_step: { type: 'string' }, next_step_date: { type: 'string' } } },
    run: (a, c) => store.upsertDeal(needCompany(a, c).id, a || {}),
  },
  {
    name: 'biz_stage_set',
    risk: 'internal',
    description: 'Firsat asamasini gunceller, crm_contacts asamasini uyumlu esler ve aktivite notu yazar.',
    parameters: { type: 'object', required: ['deal_id', 'stage'], properties: { deal_id: { type: 'integer' }, stage: { type: 'string' }, note: { type: 'string' }, lost_reason: { type: 'string' }, next_step: { type: 'string' }, next_step_date: { type: 'string' } } },
    run: a => store.setDealStage(a.deal_id, a.stage, { note: a.note, lostReason: a.lost_reason, nextStep: a.next_step, nextStepDate: a.next_step_date }),
  },
  {
    name: 'biz_activity_log',
    risk: 'internal',
    description: 'Musteri/firsat aktivitesi (davet, DM, katalog, teklif, toplanti, yanit) kaydeder.',
    parameters: { type: 'object', required: ['kind', 'text'], properties: { company: { type: 'string' }, contact_id: { type: 'integer' }, deal_id: { type: 'integer' }, account_id: { type: 'integer' }, channel: { type: 'string' }, direction: { type: 'string' }, kind: { type: 'string' }, text: { type: 'string' }, evidence_path: { type: 'string' } } },
    run: (a, c) => store.logActivity(needCompany(a, c).id, a || {}),
  },
  {
    name: 'biz_import',
    risk: 'internal',
    description: 'Modelsiz ice aktarici (assets_dir klasor tarama, markdown tablo, CSV). dryRun varsayilandir; yazmak icin apply=true gerekir.',
    parameters: { type: 'object', required: ['mode'], properties: { company: { type: 'string' }, mode: { type: 'string', enum: ['assets_dir', 'markdown', 'csv'] }, path: { type: 'string' }, text: { type: 'string' }, csv_kind: { type: 'string', enum: ['contacts', 'accounts', 'prices'] }, apply: { type: 'boolean' } } },
    run: (a, c) => {
      const co = needCompany(a, c);
      const apply = a.apply === true;
      if (a.mode === 'assets_dir') {
        return Importers.scanAssetsDir(a.path || co.assets_dir, { companyId: co.id, apply, store });
      }
      const content = a.text != null ? String(a.text) : (a.path && fs.existsSync(a.path) ? fs.readFileSync(a.path, 'utf8') : '');
      if (!content) throw new Error('import content or valid file path is required');
      if (a.mode === 'markdown') return Importers.importMarkdownLeads(co.id, content, { apply, source: a.path ? 'import:' + a.path : 'import:markdown', store });
      if (a.mode === 'csv') return Importers.importCsv(co.id, content, { kind: a.csv_kind || 'contacts', apply, source: a.path ? 'import:' + a.path : 'import:csv', store });
      throw new Error('unsupported import mode: ' + a.mode);
    },
  },
  {
    name: 'biz_draft',
    risk: 'internal',
    description: 'Cok dilli satis taslagi uretir (invite_note <=300 karakter, dm, followup, email, post, quote_cover). Hicbir sey gondermez.',
    parameters: { type: 'object', required: ['kind'], properties: { company: { type: 'string' }, kind: { type: 'string' }, lang: { type: 'string' }, account_id: { type: 'integer' }, contact_id: { type: 'integer' }, deal_id: { type: 'integer' }, topic: { type: 'string' }, notes: { type: 'string' } } },
    run: (a, c) => {
      const co = needCompany(a, c);
      const draftsMod = tryLoad('./drafts');
      if (!draftsMod || typeof draftsMod.generateDraft !== 'function') {
        throw new Error('Taslak motoru henuz yuklu degil.');
      }
      const llm = (c && c.services && c.services.llm) || null;
      return draftsMod.generateDraft(co.id, a || {}, { store, llm, services: c && c.services });
    },
  },
  {
    name: 'biz_quote_draft',
    risk: 'internal',
    description: 'Yalniz dogrulanmis (verified=1) fiyatlarla teklif/proforma taslagi olusturur (data/exports/business/ altina).',
    parameters: { type: 'object', required: ['lines'], properties: { company: { type: 'string' }, deal_id: { type: 'integer' }, currency: { type: 'string' }, incoterm: { type: 'string' }, payment_terms: { type: 'string' }, validity_days: { type: 'integer' }, lines: { type: 'array', items: { type: 'object' } } } },
    run: (a, c) => {
      const co = needCompany(a, c);
      const quotesMod = tryLoad('./quotes');
      if (!quotesMod || typeof quotesMod.draftQuote !== 'function') throw new Error('Teklif motoru henuz yuklu degil.');
      return quotesMod.draftQuote(co.id, a || {}, { store });
    },
  },
  {
    name: 'biz_datasheet_pack',
    risk: 'internal',
    description: 'Secili SKU larin datasheet ve sertifika PDF lerini data/exports/business/ altina kopyalar (kaynak degismez).',
    parameters: { type: 'object', required: ['skus'], properties: { company: { type: 'string' }, deal_id: { type: 'integer' }, pack_name: { type: 'string' }, skus: { type: 'array', items: { type: 'string' } } } },
    run: (a, c) => {
      const co = needCompany(a, c);
      const quotesMod = tryLoad('./quotes');
      if (!quotesMod || typeof quotesMod.buildDatasheetPack !== 'function') throw new Error('Paket motoru henuz yuklu degil.');
      return quotesMod.buildDatasheetPack(co.id, a || {}, { store });
    },
  },
  {
    name: 'biz_market_set',
    risk: 'internal',
    description: 'Hedef ulke pazar karti (oncelik, gereksinimler, kanallar, notlar) kaydeder.',
    parameters: { type: 'object', required: ['country'], properties: { company: { type: 'string' }, country: { type: 'string' }, priority: { type: 'integer' }, status: { type: 'string' }, requirements: { type: 'array', items: { type: 'string' } }, channels: { type: 'array', items: { type: 'string' } }, notes: { type: 'string' } } },
    run: (a, c) => store.upsertMarket(needCompany(a, c).id, a || {}),
  },
  {
    name: 'biz_event_upsert',
    risk: 'internal',
    description: 'Fuar, ihale veya ziyaret etkinligi ekler/gunceller.',
    parameters: { type: 'object', required: ['name'], properties: { company: { type: 'string' }, id: { type: 'integer' }, kind: { type: 'string' }, name: { type: 'string' }, city: { type: 'string' }, country: { type: 'string' }, start_date: { type: 'string' }, end_date: { type: 'string' }, role: { type: 'string' }, url: { type: 'string' }, status: { type: 'string' }, notes: { type: 'string' } } },
    run: (a, c) => store.upsertEvent(needCompany(a, c).id, a || {}),
  },
];

module.exports = createBusiness;
module.exports.createBusiness = createBusiness;
module.exports.createStore = createStore;
module.exports.store = store;
module.exports.profile = Profile;
module.exports.importers = Importers;
module.exports.TOOLS = TOOLS;
module.exports.STAGES = STAGES;
module.exports.DISTRIBUTOR_STAGES = DISTRIBUTOR_STAGES;
module.exports.ALL_STAGES = ALL_STAGES;
module.exports.LEGACY_STAGE_MAP = LEGACY_STAGE_MAP;
module.exports.toLegacyStage = toLegacyStage;
