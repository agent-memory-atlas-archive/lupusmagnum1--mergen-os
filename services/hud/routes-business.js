// Mergen OS - Business modulu HUD rotalari (P6)
// Yazma, ice aktarma, disa aktarma ve fiyat dogrulama uclari { local: true }.
// Uzak oturumlara (req.hudRemote) kisi e-posta/telefon bilgisi GITMEZ.
'use strict';

const fs = require('fs');
const path = require('path');
const HUD_DIR = path.resolve(__dirname, '..', '..', 'apps', 'hud');

const B = () => require('../business');
const tryLoad = p => { try { return require(p); } catch (e) { return null; } };

function csvEscape(v) {
  const s = String(v == null ? '' : v);
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

const ASSET_MIME = Object.freeze({
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
});

function getInterruptedCount() {
  try {
    const IW = tryLoad('../core/interrupted-work');
    return IW && typeof IW.list === 'function' ? IW.list().length : 0;
  } catch (e) {
    return 0;
  }
}

function decodeParam(raw) {
  try {
    return decodeURIComponent(String(raw || ''));
  } catch (e) {
    throw Object.assign(new Error('Gecersiz URL parametresi'), { status: 400 });
  }
}

function streamSecureFile(res, absPath, mime, size, disposition = 'inline') {
  res.writeHead(200, {
    'Content-Type': mime,
    'Content-Length': size,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'private, max-age=60',
    'Content-Disposition': `${disposition}; filename*=UTF-8''${encodeURIComponent(path.basename(absPath))}`,
  });
  fs.createReadStream(absPath).pipe(res);
}

module.exports = function register(router) {
  const hud = router.hud;
  const safe = fn => async ctx => {
    try { await fn(ctx); } catch (e) { ctx.json(e.status || 400, { error: e.message || 'Business API error', ...(e.code ? { code: e.code } : {}) }); }
  };

  function pickCompany(url, bodyObj) {
    const store = B().store;
    const qId = url && url.searchParams && url.searchParams.get('company_id');
    const qSlug = url && url.searchParams && url.searchParams.get('company');
    const bId = bodyObj && bodyObj.company_id;
    const bSlug = bodyObj && (bodyObj.company_slug || bodyObj.slug || bodyObj.company);
    if (qId) return store.getCompany(Number(qId));
    if (qSlug) return store.getCompany(qSlug);
    if (bId) return store.getCompany(Number(bId));
    if (bSlug) {
      const hit = store.getCompany(bSlug);
      if (hit) return hit;
    }
    return store.getActiveCompany();
  }

  router
    .add('GET', '/business', ({ res }) => hud.file(res, path.join(HUD_DIR, 'business.html')))

    // ---- Companies
    .add('GET', '/api/business/companies', safe(({ json }) => {
      const store = B().store;
      const companies = store.listCompanies();
      const active = store.getActiveCompany();
      json(200, { companies, activeId: active ? active.id : null });
    }))
    .add('GET', /^\/api\/business\/company\/([a-z0-9_-]+)$/i, safe(({ m, json }) => {
      const store = B().store;
      const co = store.getCompany(m[1]);
      if (!co) return json(404, { error: 'Firma bulunamadi' });
      json(200, B().profile.getProfileSummary(co.id, { store }));
    }))
    .add('POST', '/api/business/companies', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      json(200, { ok: true, company: B().store.upsertCompany(b) });
    }), { local: true })
    .add('PATCH', '/api/business/company', safe(async ({ url, body, json }) => {
      const b = (await body()) || {};
      const co = pickCompany(url, b);
      if (!co) return json(404, { error: 'No active company' });
      const updated = B().store.updateCompanyProfile(co.id, b);
      json(200, { ok: true, company: updated });
    }), { local: true })
    .add('POST', '/api/business/ask', safe(async ({ url, body, json }) => {
      const b = (await body()) || {};
      const co = pickCompany(url, b);
      if (!co) return json(400, { error: 'Aktif firma yok' });
      const q = String(b.query || '').trim();
      if (!q) return json(400, { error: 'Soru metni (query) gerekli' });
      const kb = B().profile.askKnowledge(co.id, q, { k: Number(b.k) || 6, store: B().store });
      const mc = tryLoad('../operator/meeting-companion');
      const meetingMatches = (mc && typeof mc.searchPastMeetings === 'function') ? mc.searchPastMeetings(q, 5) : [];
      const um = tryLoad('../core/unified-memory');
      const unifiedMatches = (um && typeof um.search === 'function')
        ? um.search(q, { limit: Number(b.k) || 6, companyId: co.id }).map(h => ({
            id: h.id, sourceType: h.sourceType, sourceKey: h.sourceKey, title: h.title,
            snippet: h.snippet, score: h.score, sourceTs: h.sourceTs, matchedBy: h.matchedBy,
          }))
        : [];
      json(200, { ok: true, ...kb, meetingMatches, unifiedMatches });
    }))

    // ---- Catalog, certs, prices
    .add('GET', '/api/business/catalog', safe(({ url, json }) => {
      const store = B().store;
      const co = pickCompany(url);
      if (!co) return json(200, { families: [], products: [], catalogPdf: null, gtipPdf: null });
      const q = url.searchParams.get('q') || undefined;
      const rawProducts = store.listProducts(co.id, { q });
      const catPdf = tryLoad('../business/catalog-pdf');
      let catalogPdf = null;
      let gtipPdf = null;
      let pagesBySku = {};
      if (catPdf && co.assets_dir) {
        const info = catPdf.findCatalogPages(co.assets_dir, rawProducts.map(p => p.sku));
        catalogPdf = info.catalogRelPath || null;
        pagesBySku = info.pagesBySku || {};
        const gtip = typeof catPdf.findGtipPdf === 'function' ? catPdf.findGtipPdf(co.assets_dir) : null;
        gtipPdf = gtip ? gtip.rel : null;
      }
      const products = rawProducts.map(p => ({ ...p, catalog_page: pagesBySku[p.sku] || null }));
      json(200, { company: co.slug, families: store.listFamilies(co.id), products, catalogPdf, gtipPdf });
    }))
    .add('GET', '/api/business/certs', safe(({ url, json }) => {
      const store = B().store;
      const co = pickCompany(url);
      if (!co) return json(200, { certificates: [] });
      json(200, { company: co.slug, certificates: store.listCertificates(co.id) });
    }))
    .add('PATCH', /^\/api\/business\/certs\/(\d+)$/, safe(async ({ m, body, json }) => {
      const b = (await body()) || {};
      const certificate = B().store.updateCertificate(Number(m[1]), b);
      if (!certificate) return json(404, { error: 'Sertifika bulunamadi' });
      json(200, { ok: true, certificate });
    }), { local: true })
    .add('GET', '/api/business/prices', safe(({ url, json }) => {
      const store = B().store;
      const co = pickCompany(url);
      if (!co) return json(200, { lists: [], items: [] });
      json(200, { company: co.slug, lists: store.listPriceLists(co.id), items: store.listPriceItems(co.id) });
    }))
    .add('POST', /^\/api\/business\/prices\/(\d+)\/verify$/, safe(async ({ m, body, json }) => {
      const b = (await body()) || {};
      const item = B().store.verifyPriceItem(Number(m[1]), b.verified !== false);
      if (!item) return json(404, { error: 'Fiyat kalemi bulunamadi' });
      json(200, { ok: true, item });
    }), { local: true })
    .add('PATCH', /^\/api\/business\/prices\/items\/(\d+)$/, safe(async ({ m, body, json }) => {
      const b = (await body()) || {};
      const item = B().store.updatePriceItem(Number(m[1]), b);
      if (!item) return json(404, { error: 'Fiyat kalemi bulunamadi' });
      json(200, { ok: true, item });
    }), { local: true })
    .add('POST', '/api/business/prices/verify-bulk', safe(async ({ url, body, json }) => {
      const b = (await body()) || {};
      if (!Array.isArray(b.ids) || !b.ids.length) {
        return json(400, { error: 'ids dizisi zorunlu' });
      }
      const co = pickCompany(url, b);
      const resBulk = B().store.verifyPricesBulk(b.ids, b.verified !== false, { companyId: co ? co.id : null });
      if (!resBulk.count) return json(404, { error: 'Fiyat kalemi bulunamadi' });
      json(200, { ok: true, count: resBulk.count, items: resBulk.items });
    }), { local: true })
    .add('GET', '/api/business/asset', safe(({ url, json, res }) => {
      const co = pickCompany(url);
      if (!co || !co.assets_dir) {
        return json(400, { error: 'Firma varlik klasoru tanimli degil', code: 'ASSETS_DIR_MISSING' });
      }
      const rawPath = url.searchParams.get('path') || '';
      if (!rawPath || rawPath.length > 1000 || rawPath.includes('\0') || /^(?:\\\\|\/\/)/.test(rawPath) || /^[a-zA-Z]:(?![/\\])/.test(rawPath)) {
        return json(400, { error: 'Yol kacisi engellendi', code: 'PATH_ESCAPE_BLOCKED' });
      }
      if (rawPath.split(/[/\\]+/).includes('..')) {
        return json(400, { error: 'Yol kacisi engellendi', code: 'PATH_ESCAPE_BLOCKED' });
      }

      let baseReal;
      try {
        baseReal = fs.realpathSync(path.resolve(co.assets_dir));
      } catch (e) {
        return json(404, { error: 'Varlik klasoru bulunamadi', code: 'ASSETS_DIR_NOT_FOUND' });
      }

      const isWin = process.platform === 'win32';
      const normPath = p => (isWin ? p.toLowerCase() : p);
      let candidate;
      if (path.isAbsolute(rawPath)) {
        const resolvedRaw = path.resolve(rawPath);
        if (normPath(path.parse(resolvedRaw).root) !== normPath(path.parse(baseReal).root)) {
          return json(400, { error: 'Yol kacisi engellendi', code: 'PATH_ESCAPE_BLOCKED' });
        }
        candidate = resolvedRaw;
      } else {
        candidate = path.resolve(baseReal, rawPath);
      }

      const basePrefix = baseReal.endsWith(path.sep) ? baseReal : baseReal + path.sep;
      if (!normPath(candidate).startsWith(normPath(basePrefix))) {
        return json(400, { error: 'Yol kacisi engellendi', code: 'PATH_ESCAPE_BLOCKED' });
      }

      if (!ASSET_MIME[path.extname(candidate).toLowerCase()]) {
        return json(400, { error: 'Desteklenmeyen dosya turu', code: 'OUTPUT_TYPE_REJECTED' });
      }

      let realFile;
      try {
        realFile = fs.realpathSync(candidate);
      } catch (e) {
        return json(404, { error: 'Dosya bulunamadi', code: 'ASSET_NOT_FOUND' });
      }

      if (!normPath(realFile).startsWith(normPath(basePrefix))) {
        return json(400, { error: 'Sembolik bag kacisi engellendi', code: 'PATH_ESCAPE_BLOCKED' });
      }

      const mime = ASSET_MIME[path.extname(realFile).toLowerCase()];
      if (!mime) return json(400, { error: 'Desteklenmeyen dosya turu', code: 'OUTPUT_TYPE_REJECTED' });

      let st;
      try {
        st = fs.statSync(realFile);
      } catch (e) {
        return json(404, { error: 'Dosya bulunamadi', code: 'ASSET_NOT_FOUND' });
      }
      if (!st.isFile()) return json(404, { error: 'Dosya bulunamadi', code: 'ASSET_NOT_FOUND' });

      streamSecureFile(res, realFile, mime, st.size, 'inline');
    }), { local: true })

    // ---- Accounts, contacts, deals
    .add('GET', '/api/business/accounts', safe(({ url, json }) => {
      const store = B().store;
      const co = pickCompany(url);
      if (!co) return json(200, { accounts: [] });
      const prioRaw = url.searchParams.get('priority');
      const limitRaw = url.searchParams.get('limit');
      json(200, {
        company: co.slug,
        accounts: store.listAccounts(co.id, {
          country: url.searchParams.get('country') || undefined,
          kind: url.searchParams.get('kind') || undefined,
          segment: url.searchParams.get('segment') || undefined,
          status: url.searchParams.get('status') || undefined,
          priority: prioRaw !== null && prioRaw !== '' && Number.isFinite(Number(prioRaw)) ? Number(prioRaw) : undefined,
          q: url.searchParams.get('q') || undefined,
          limit: limitRaw !== null && limitRaw !== '' ? Number(limitRaw) : undefined,
        }),
      });
    }))
    .add('POST', '/api/business/accounts', safe(async ({ url, body, json }) => {
      const b = (await body()) || {};
      const co = pickCompany(url, b);
      if (!co) return json(400, { error: 'Aktif firma yok' });
      json(200, { ok: true, account: B().store.upsertAccount(co.id, b) });
    }), { local: true })
    .add('PATCH', /^\/api\/business\/accounts\/(\d+)$/, safe(async ({ m, body, json }) => {
      const b = (await body()) || {};
      const account = B().store.updateAccount(Number(m[1]), b);
      if (!account) return json(404, { error: 'Hesap bulunamadi' });
      json(200, { ok: true, account });
    }), { local: true })
    .add('GET', /^\/api\/business\/accounts\/(\d+)\/timeline$/, safe(({ req, m, url, json }) => {
      const store = B().store;
      const co = pickCompany(url);
      if (!co) return json(404, { error: 'Aktif firma yok' });
      const tl = store.getAccountTimeline(co.id, Number(m[1]), {
        order: url.searchParams.get('order') || 'asc',
        limit: url.searchParams.get('limit') || 200,
      });
      if (!tl) return json(404, { error: 'Hesap bulunamadi' });
      const contacts = req.hudRemote
        ? tl.contacts.map(c => ({ id: c.id, account_id: c.account_id, name: c.name, company: c.company, title: c.title, country: c.country, lang: c.lang, role: c.role, connection_state: c.connection_state, next_action: c.next_action, next_date: c.next_date }))
        : tl.contacts;
      json(200, { company: co.slug, account: tl.account, contacts, deals: tl.deals, activities: tl.activities });
    }))

    .add('GET', '/api/business/contacts', safe(({ req, url, json }) => {
      const store = B().store;
      const co = pickCompany(url);
      if (!co) return json(200, { contacts: [] });
      const rows = store.listContacts(co.id);
      // Uzak oturuma e-posta / telefon gitmez (Plan §6)
      const contacts = req.hudRemote
        ? rows.map(c => ({ id: c.id, name: c.name, company: c.company, title: c.title, country: c.country, lang: c.lang, role: c.role, connection_state: c.connection_state, next_action: c.next_action, next_date: c.next_date }))
        : rows;
      json(200, { company: co.slug, contacts });
    }))
    .add('POST', '/api/business/contacts', safe(async ({ url, body, json }) => {
      const b = (await body()) || {};
      const co = pickCompany(url, b);
      if (!co) return json(400, { error: 'Aktif firma yok' });
      json(200, { ok: true, contact: B().store.upsertContact(co.id, b) });
    }), { local: true })
    .add('PATCH', /^\/api\/business\/contacts\/(\d+)$/, safe(async ({ m, body, json }) => {
      const b = (await body()) || {};
      const contact = B().store.updateContact(Number(m[1]), b);
      if (!contact) return json(404, { error: 'Kisi bulunamadi' });
      json(200, { ok: true, contact });
    }), { local: true })
    .add('GET', '/api/business/crm/unlinked', safe(({ url, json }) => {
      const co = pickCompany(url);
      if (!co) return json(200, { contacts: [] });
      json(200, { company: co.slug, contacts: B().store.listUnlinkedCrmContacts(co.id) });
    }), { local: true })
    .add('POST', '/api/business/crm/link', safe(async ({ url, body, json }) => {
      const b = (await body()) || {};
      const co = pickCompany(url, b);
      if (!co) return json(400, { error: 'Aktif firma yok' });
      if (!b.contact_id) return json(400, { error: 'contact_id zorunlu' });
      const contact = B().store.linkCrmContact(co.id, Number(b.contact_id), b);
      json(200, { ok: true, contact });
    }), { local: true })

    .add('GET', '/api/business/activities', safe(({ url, json }) => {
      const store = B().store;
      const co = pickCompany(url);
      if (!co) return json(200, { activities: [] });
      const dealIdRaw = url.searchParams.get('deal_id');
      const accIdRaw = url.searchParams.get('account_id');
      const contactIdRaw = url.searchParams.get('contact_id');
      const limitRaw = url.searchParams.get('limit');
      const activities = store.listActivities(co.id, {
        dealId: dealIdRaw !== null && dealIdRaw !== '' ? Number(dealIdRaw) : undefined,
        accountId: accIdRaw !== null && accIdRaw !== '' ? Number(accIdRaw) : undefined,
        contactId: contactIdRaw !== null && contactIdRaw !== '' ? Number(contactIdRaw) : undefined,
        kind: url.searchParams.get('kind') || undefined,
        channel: url.searchParams.get('channel') || undefined,
        limit: limitRaw !== null && limitRaw !== '' ? Number(limitRaw) : 100,
      });
      json(200, { company: co.slug, activities });
    }))
    .add('POST', '/api/business/activities', safe(async ({ url, body, json }) => {
      const b = (await body()) || {};
      const co = pickCompany(url, b);
      if (!co) return json(400, { error: 'Aktif firma yok' });
      if (!b.kind || !String(b.text || '').trim()) {
        return json(400, { error: 'kind ve text alanlari zorunlu' });
      }
      const store = B().store;
      const activity = store.logActivity(co.id, b);
      const contact = activity.contact_id > 0 ? store.getContact(activity.contact_id) : null;
      const deal = activity.deal_id ? store.getDeal(activity.deal_id) : null;
      json(200, { ok: true, activity, contact, deal });
    }), { local: true })

    .add('GET', '/api/business/deals', safe(({ url, json }) => {
      const store = B().store;
      const co = pickCompany(url);
      if (!co) return json(200, { deals: [], stages: B().ALL_STAGES });
      json(200, { company: co.slug, deals: store.listDeals(co.id), stages: B().ALL_STAGES });
    }))
    .add('POST', '/api/business/deals', safe(async ({ url, body, json }) => {
      const b = (await body()) || {};
      const co = pickCompany(url, b);
      if (!co) return json(400, { error: 'Aktif firma yok' });
      json(200, { ok: true, deal: B().store.upsertDeal(co.id, b) });
    }), { local: true })
    .add('PATCH', /^\/api\/business\/deals\/(\d+)$/, safe(async ({ m, body, json }) => {
      const b = (await body()) || {};
      const deal = B().store.updateDeal(Number(m[1]), b);
      if (!deal) return json(404, { error: 'Firsat bulunamadi' });
      json(200, { ok: true, deal });
    }), { local: true })
    .add('POST', /^\/api\/business\/deals\/(\d+)\/stage$/, safe(async ({ m, body, json }) => {
      const b = (await body()) || {};
      const store = B().store;
      const ex = store.getDeal(Number(m[1]));
      if (!ex) return json(404, { error: 'Firsat bulunamadi' });
      if (b.stage === 'lost' && !String(b.lost_reason || '').trim()) {
        return json(400, { error: 'Kayip nedeni (lost_reason) zorunlu' });
      }
      const deal = store.setDealStage(ex.id, b.stage, { note: b.note, lostReason: b.lost_reason, nextStep: b.next_step, nextStepDate: b.next_step_date });
      json(200, { ok: true, deal });
    }), { local: true })

    // ---- Followups & brief
    .add('GET', '/api/business/followups', safe(({ req, url, json }) => {
      const co = pickCompany(url);
      const isRemote = !!req.hudRemote;
      const interruptedCount = getInterruptedCount();
      if (!co) return json(200, { items: [], isRemote, interruptedCount });
      const F = tryLoad('../business/followups');
      const data = F ? F.evaluateCompany(co.id, { store: B().store }) : { company: co.slug, items: [] };
      json(200, { ...data, isRemote, interruptedCount });
    }))
    .add('GET', '/api/business/brief', safe(({ req, url, json }) => {
      const co = pickCompany(url);
      const isRemote = !!req.hudRemote;
      const interruptedCount = getInterruptedCount();
      if (!co) return json(200, { empty: true, note: 'Aktif firma yok.', isRemote, interruptedCount });
      const F = tryLoad('../business/followups');
      const data = F ? F.buildBrief(co.id, { store: B().store }) : { company: co.slug };
      json(200, { ...data, isRemote, interruptedCount });
    }))
    .add('POST', /^\/api\/business\/followups\/([^/]+)\/done$/, safe(async ({ m, url, body, json }) => {
      const key = decodeParam(m[1]);
      const b = (await body()) || {};
      const co = pickCompany(url, b);
      if (!co) return json(400, { error: 'Aktif firma yok' });
      const F = tryLoad('../business/followups');
      if (!F || typeof F.markDone !== 'function') return json(501, { error: 'Takip motoru yuklu degil' });
      json(200, F.markDone(co.id, key, { note: b.note, store: B().store }));
    }), { local: true })
    .add('POST', /^\/api\/business\/followups\/([^/]+)\/snooze$/, safe(async ({ m, url, body, json }) => {
      const key = decodeParam(m[1]);
      const b = (await body()) || {};
      const co = pickCompany(url, b);
      if (!co) return json(400, { error: 'Aktif firma yok' });
      const F = tryLoad('../business/followups');
      if (!F || typeof F.snoozeFollowup !== 'function') return json(501, { error: 'Takip motoru yuklu degil' });
      json(200, F.snoozeFollowup(co.id, key, { until: b.until, days: b.days, note: b.note, store: B().store }));
    }), { local: true })

    // ---- Drafts
    .add('GET', '/api/business/drafts', safe(({ url, json }) => {
      const store = B().store;
      const co = pickCompany(url);
      if (!co) return json(200, { drafts: [] });
      json(200, { company: co.slug, drafts: store.listDrafts(co.id, { status: url.searchParams.get('status') || undefined }) });
    }))
    .add('POST', '/api/business/drafts', safe(async ({ url, body, json }) => {
      const b = (await body()) || {};
      const co = pickCompany(url, b);
      if (!co) return json(400, { error: 'Aktif firma yok' });
      if (b.generate) {
        const D = require('../business/drafts');
        const res = await D.generateDraft(co.id, b, { store: B().store, llm: hud.services && hud.services.llm, services: hud.services });
        return json(res.ok ? 200 : 422, res);
      }
      json(200, { ok: true, draft: B().store.saveDraft(co.id, b) });
    }), { local: true })
    .add('PATCH', /^\/api\/business\/drafts\/(\d+)$/, safe(async ({ m, body, json }) => {
      const b = (await body()) || {};
      const store = B().store;
      const ex = store.getDraft(Number(m[1]));
      if (!ex) return json(404, { error: 'Taslak bulunamadi' });
      const nextBody = b.body !== undefined ? String(b.body) : ex.body;
      const nextSubject = b.subject !== undefined ? String(b.subject).trim() : ex.subject;
      if (!nextBody.trim()) return json(400, { error: 'Taslak metni bos olamaz' });
      const co = store.getCompany(ex.company_id) || {};
      const D = tryLoad('../business/drafts');
      if (D && typeof D.validateDraft === 'function') {
        const check = D.validateDraft({
          kind: ex.kind,
          body: nextBody,
          subject: nextSubject,
          company: co,
          allowedContext: `${nextSubject}\n${nextBody}`,
        });
        if (!check.ok) {
          return json(422, { ok: false, blocked: true, reasons: check.reasons, error: check.reasons.join(', ') });
        }
      } else if (ex.kind === 'invite_note' && nextBody.length > 300) {
        return json(422, { ok: false, blocked: true, reasons: [`INVITE_TOO_LONG:${nextBody.length}>300`], error: 'invite_note 300 karakteri asamaz' });
      }
      const draft = store.updateDraft(ex.id, { subject: nextSubject, body: nextBody });
      json(200, { ok: true, draft });
    }), { local: true })
    .add('POST', /^\/api\/business\/drafts\/(\d+)\/status$/, safe(async ({ m, body, json }) => {
      const b = (await body()) || {};
      json(200, { ok: true, draft: B().store.setDraftStatus(Number(m[1]), b.status) });
    }), { local: true })
    .add('DELETE', /^\/api\/business\/drafts\/(\d+)$/, safe(({ m, json }) => {
      const deleted = B().store.deleteDraft(Number(m[1]));
      if (!deleted) return json(404, { error: 'Draft not found' });
      json(200, { ok: true, deletedId: deleted.id });
    }), { local: true })

    // ---- Import (local only, dryRun default)
    .add('POST', '/api/business/import', safe(async ({ url, body, json }) => {
      const b = (await body()) || {};
      const co = pickCompany(url, b);
      if (!co) return json(400, { error: 'Aktif firma yok' });
      const apply = b.apply === true;
      const Imp = B().importers;
      if (b.mode === 'assets_dir') {
        return json(200, Imp.scanAssetsDir(b.path || co.assets_dir, { companyId: co.id, apply, store: B().store }));
      }
      const content = b.text != null ? String(b.text) : (b.path && fs.existsSync(b.path) ? fs.readFileSync(b.path, 'utf8') : '');
      if (!content) return json(400, { error: 'Ice aktarilacak metin veya gecerli dosya yolu gerekli' });
      if (b.mode === 'markdown') return json(200, Imp.importMarkdownLeads(co.id, content, { apply, store: B().store }));
      if (b.mode === 'csv') return json(200, Imp.importCsv(co.id, content, { kind: b.csv_kind || 'contacts', apply, store: B().store }));
      json(400, { error: 'Gecersiz ice aktarma kipi' });
    }), { local: true })

    // ---- Quotes & packs (local only)
    .add('GET', '/api/business/quotes', safe(({ url, json }) => {
      const co = pickCompany(url);
      if (!co) return json(200, { quotes: [] });
      json(200, { company: co.slug, quotes: B().store.listQuotes(co.id) });
    }))
    .add('POST', '/api/business/quotes', safe(async ({ url, body, json }) => {
      const b = (await body()) || {};
      const co = pickCompany(url, b);
      if (!co) return json(400, { error: 'Aktif firma yok' });
      const Q = tryLoad('../business/quotes');
      if (!Q) return json(501, { error: 'Teklif motoru henuz yuklu degil' });
      json(200, Q.draftQuote(co.id, b, { store: B().store }));
    }), { local: true })
    .add('POST', /^\/api\/business\/quotes\/(\d+)\/status$/, safe(async ({ m, body, json }) => {
      const b = (await body()) || {};
      const store = B().store;
      const ex = store.getQuote(Number(m[1]));
      if (!ex) return json(404, { error: 'Teklif bulunamadi' });
      const quote = store.setQuoteStatus(ex.id, b.status);
      json(200, { ok: true, quote });
    }), { local: true })
    .add('GET', /^\/api\/business\/quotes\/(\d+)\/file$/, safe(({ m, url, json, res }) => {
      const store = B().store;
      const co = pickCompany(url);
      const quote = store.getQuote(Number(m[1]));
      if (!quote || (co && quote.company_id !== co.id) || !quote.file_path) {
        return json(404, { error: 'Teklif dosyasi bulunamadi' });
      }
      const quoteCo = store.getCompany(quote.company_id);
      if (!quoteCo) return json(404, { error: 'Firma bulunamadi' });
      const Q = tryLoad('../business/quotes');
      if (!Q || typeof Q.resolveExportFile !== 'function') return json(501, { error: 'Teklif motoru yuklu degil' });
      let f;
      try {
        f = Q.resolveExportFile(quoteCo.slug, quote.file_path);
      } catch (e) {
        if (e.code === 'EXPORT_NOT_FOUND') return json(404, { error: e.message, code: e.code });
        throw e;
      }
      const disp = url.searchParams.get('inline') === '1' ? 'inline' : 'attachment';
      streamSecureFile(res, f.abs, f.mime, f.bytes, disp);
    }), { local: true })
    .add('GET', /^\/api\/business\/quotes\/(\d+)\/print$/, safe(({ m, url, json, res }) => {
      const store = B().store;
      const co = pickCompany(url);
      const quote = store.getQuote(Number(m[1]));
      if (!quote || (co && quote.company_id !== co.id)) return json(404, { error: 'Teklif bulunamadi' });
      const quoteCo = store.getCompany(quote.company_id);
      if (!quoteCo) return json(404, { error: 'Firma bulunamadi' });
      const Q = tryLoad('../business/quotes');
      if (!Q || typeof Q.renderQuotePrintHtml !== 'function') return json(501, { error: 'Teklif motoru yuklu degil' });
      const deal = quote.deal_id ? store.getDeal(quote.deal_id) : null;
      const account = deal && deal.account_id ? store.getAccount(deal.account_id) : null;
      const html = Q.renderQuotePrintHtml(quote, quoteCo, deal, account);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(html);
    }), { local: true })
    .add('POST', '/api/business/packs', safe(async ({ url, body, json }) => {
      const b = (await body()) || {};
      const co = pickCompany(url, b);
      if (!co) return json(400, { error: 'Aktif firma yok' });
      const Q = tryLoad('../business/quotes');
      if (!Q) return json(501, { error: 'Paket motoru henuz yuklu degil' });
      json(200, Q.buildDatasheetPack(co.id, b, { store: B().store }));
    }), { local: true })
    .add('GET', '/api/business/exports', safe(({ url, json }) => {
      const co = pickCompany(url);
      if (!co) return json(200, { files: [] });
      const Q = tryLoad('../business/quotes');
      if (!Q || typeof Q.listExports !== 'function') return json(501, { error: 'Export modulu yuklu degil' });
      json(200, { company: co.slug, files: Q.listExports(co.slug) });
    }), { local: true })
    .add('GET', '/api/business/exports/file', safe(({ url, json, res }) => {
      const co = pickCompany(url);
      if (!co) return json(404, { error: 'Aktif firma yok' });
      const Q = tryLoad('../business/quotes');
      if (!Q || typeof Q.resolveExportFile !== 'function') return json(501, { error: 'Export modulu yuklu degil' });
      let f;
      try {
        f = Q.resolveExportFile(co.slug, url.searchParams.get('path') || '');
      } catch (e) {
        if (e.code === 'EXPORT_NOT_FOUND') return json(404, { error: e.message, code: e.code });
        throw e;
      }
      const disp = url.searchParams.get('inline') === '1' ? 'inline' : 'attachment';
      streamSecureFile(res, f.abs, f.mime, f.bytes, disp);
    }), { local: true })

    // ---- Markets & events
    .add('GET', '/api/business/markets', safe(({ url, json }) => {
      const co = pickCompany(url);
      if (!co) return json(200, { markets: [], events: [] });
      json(200, { company: co.slug, markets: B().store.listMarkets(co.id), events: B().store.listEvents(co.id) });
    }))
    .add('POST', '/api/business/markets', safe(async ({ url, body, json }) => {
      const b = (await body()) || {};
      const co = pickCompany(url, b);
      if (!co) return json(400, { error: 'Aktif firma yok' });
      json(200, { ok: true, market: B().store.upsertMarket(co.id, b) });
    }), { local: true })
    .add('POST', '/api/business/events', safe(async ({ url, body, json }) => {
      const b = (await body()) || {};
      const co = pickCompany(url, b);
      if (!co) return json(400, { error: 'Aktif firma yok' });
      json(200, { ok: true, event: B().store.upsertEvent(co.id, b) });
    }), { local: true })
    .add('GET', /^\/api\/business\/events\/(\d+)\/meetings$/, safe(({ m, url, json }) => {
      const co = pickCompany(url);
      if (!co) return json(404, { error: 'Aktif firma yok' });
      const M = tryLoad('../business/markets');
      if (!M || typeof M.preFairMeetingList !== 'function') return json(501, { error: 'Pazar modulu yuklu degil' });
      try {
        const data = M.preFairMeetingList(co.id, Number(m[1]), { store: B().store });
        json(200, { company: co.slug, ...data });
      } catch (e) {
        if (/event not found/i.test(e.message)) return json(404, { error: 'Etkinlik bulunamadi' });
        throw e;
      }
    }))

    // ---- Report & CSV export (export local only)
    .add('GET', '/api/business/report', safe(({ req, url, json }) => {
      const co = pickCompany(url);
      const isRemote = !!req.hudRemote;
      const interruptedCount = getInterruptedCount();
      if (!co) return json(200, { empty: true, isRemote, interruptedCount });
      const R = tryLoad('../business/reports');
      if (R && typeof R.generateReport === 'function') {
        const rep = R.generateReport(co.id, { period: url.searchParams.get('period') || '30d', store: B().store });
        return json(200, { ...rep, isRemote, interruptedCount });
      }
      json(200, { company: co.slug, accounts: B().store.listAccounts(co.id).length, deals: B().store.listDeals(co.id).length, isRemote, interruptedCount });
    }))
    .add('GET', '/api/business/reports/templates', safe(({ url, json }) => {
      const R = tryLoad('../business/reports');
      const lang = url.searchParams.get('lang') || 'en';
      const templates = R && typeof R.getReportTemplates === 'function'
        ? R.getReportTemplates(lang)
        : ((R && R.REPORT_TEMPLATES) || []);
      json(200, { templates });
    }))
    .add('GET', /^\/api\/business\/reports\/template\/([a-z0-9_-]+)$/i, safe(({ m, url, json, res }) => {
      const co = pickCompany(url);
      if (!co) return json(404, { error: 'No active company' });
      const R = tryLoad('../business/reports');
      if (!R || typeof R.generateTemplateReport !== 'function') return json(501, { error: 'Report template engine not loaded' });
      const data = R.generateTemplateReport(co.id, m[1], {
        period: url.searchParams.get('period') || '30d',
        country: url.searchParams.get('country') || '',
        lang: url.searchParams.get('lang') || 'en',
        store: B().store,
      });
      const fmt = url.searchParams.get('format') || '';
      if (fmt === 'md') {
        const fname = `business-${co.slug}-${m[1]}.md`;
        res.writeHead(200, {
          'Content-Type': 'text/markdown; charset=utf-8',
          'Content-Disposition': `attachment; filename="${fname}"`,
        });
        return res.end(data.markdown);
      }
      if (fmt === 'html') {
        const html = typeof R.renderReportPrintHtml === 'function' ? R.renderReportPrintHtml(data) : `<pre>${data.markdown}</pre>`;
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(html);
      }
      json(200, data);
    }))
    .add('GET', '/api/business/export.csv', safe(({ url, res }) => {
      const co = pickCompany(url);
      const R = tryLoad('../business/reports');
      let csv = 'id,title,stage,amount,currency,country\n';
      if (co) {
        if (R && typeof R.exportDealsCsv === 'function') {
          csv = R.exportDealsCsv(co.id, { store: B().store });
        } else {
          for (const d of B().store.listDeals(co.id)) {
            csv += [d.id, d.title, d.stage, d.amount, d.currency, d.country].map(csvEscape).join(',') + '\n';
          }
        }
      }
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="business-${co ? co.slug : 'empty'}.csv"` });
      res.end(csv);
    }), { local: true })
    .add('GET', '/api/business/export/contacts.csv', safe(({ url, res }) => {
      const co = pickCompany(url);
      const R = tryLoad('../business/reports');
      const csv = (co && R && typeof R.exportContactsCsv === 'function') ? R.exportContactsCsv(co.id, { store: B().store }) : 'id,name,account\n';
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="contacts-${co ? co.slug : 'empty'}.csv"` });
      res.end(csv);
    }), { local: true })
    .add('GET', '/api/business/export/accounts.csv', safe(({ url, res }) => {
      const co = pickCompany(url);
      const R = tryLoad('../business/reports');
      const csv = (co && R && typeof R.exportAccountsCsv === 'function') ? R.exportAccountsCsv(co.id, { store: B().store }) : 'id,name,country\n';
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="accounts-${co ? co.slug : 'empty'}.csv"` });
      res.end(csv);
    }), { local: true })
    .add('POST', '/api/business/prices/adjust-bulk', safe(async ({ url, body, json }) => {
      const b = (await body()) || {};
      const co = pickCompany(url, b);
      if (!co) return json(400, { error: 'No active company' });
      const items = B().store.adjustPricesBulk(co.id, b.ids || [], Number(b.pct || 0));
      json(200, { ok: true, count: items.length, items });
    }), { local: true })
    .add('GET', /^\/api\/business\/accounts\/(\d+)\/brief$/, safe(({ m, url, json, res }) => {
      const co = pickCompany(url);
      if (!co) return json(404, { error: 'No active company' });
      const R = tryLoad('../business/reports');
      const brief = R.generateAccountBrief(co.id, Number(m[1]), { store: B().store });
      if (url.searchParams.get('format') === 'html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(R.renderReportPrintHtml(brief));
      }
      json(200, brief);
    }))
    .add('GET', '/api/business/samples', safe(({ url, json }) => {
      const co = pickCompany(url);
      if (!co) return json(200, { samples: [] });
      const accountId = url.searchParams.get('account_id');
      const dealId = url.searchParams.get('deal_id');
      json(200, { samples: B().store.listSamples(co.id, { accountId: accountId ? Number(accountId) : undefined, dealId: dealId ? Number(dealId) : undefined }) });
    }))
    .add('POST', '/api/business/samples', safe(async ({ url, body, json }) => {
      const b = (await body()) || {};
      const co = pickCompany(url, b);
      if (!co) return json(400, { error: 'No active company' });
      const sample = B().store.addSample(co.id, b);
      json(200, { ok: true, sample });
    }), { local: true })
    .add('PATCH', /^\/api\/business\/samples\/(\d+)$/, safe(async ({ m, body, json }) => {
      const b = (await body()) || {};
      const sample = B().store.updateSample(Number(m[1]), b);
      if (!sample) return json(404, { error: 'Sample not found' });
      json(200, { ok: true, sample });
    }), { local: true })

    // ---- Price tier classification (Project=verified, Distributor=locked)
    .add('POST', '/api/business/prices/classify-tiers', safe(async ({ url, body, json }) => {
      const b = (await body()) || {};
      const co = pickCompany(url, b);
      if (!co) return json(400, { error: 'No active company' });
      const res = B().store.classifyPriceTiers(co.id);
      json(200, { ok: true, ...res });
    }), { local: true })

    // ---- System health: takip_sync + latest DB backup + 1-click backup
    .add('GET', '/api/business/system/status', safe(({ url, json }) => {
      const co = pickCompany(url);
      const repoDir = path.resolve(__dirname, '..', '..');
      let lastBackup = null;
      try {
        const manDir = path.join(repoDir, 'backups', 'manual');
        if (fs.existsSync(manDir)) {
          const dirs = fs.readdirSync(manDir).filter(d => !d.startsWith('.')).sort().reverse();
          if (dirs.length) lastBackup = dirs[0];
        }
      } catch (_) {}
      let lastSync = null;
      try {
        if (co && co.assets_dir) {
          const stFile = path.join(co.assets_dir, '_Takip', 'sync', 'state.json');
          if (fs.existsSync(stFile)) {
            const st = fs.statSync(stFile);
            lastSync = st.mtime.toISOString();
          }
        }
      } catch (_) {}
      const mc = tryLoad('../operator/meeting-companion');
      const meeting = mc && typeof mc.status === 'function' ? mc.status() : { isRecording: false };
      json(200, { ok: true, lastBackup, lastSync, meeting });
    }))
    .add('POST', '/api/business/system/backup', safe(async ({ json }) => {
      const { execFileSync } = require('child_process');
      const repoDir = path.resolve(__dirname, '..', '..');
      const out = execFileSync(process.execPath, [path.join(repoDir, 'scripts', 'db-backup.js')], { cwd: repoDir, encoding: 'utf8', timeout: 25000 });
      let parsed = null;
      try { parsed = JSON.parse(out); } catch (_) {}
      json(200, { ok: true, backup: parsed || { raw: out.slice(0, 300) } });
    }), { local: true })

    // ---- 1-click Customer Kit generator (country exclusivity + lang + valid certs + intro text)
    .add('GET', '/api/business/customer-kit', safe(({ url, json }) => {
      const co = pickCompany(url);
      if (!co) return json(404, { error: 'No active company' });
      const prof = co.profile || {};
      const excl = prof.exclusivity_rules || {};
      const fullList = Array.isArray(excl.full) ? excl.full.map(x => String(x).toUpperCase()) : [];
      const fireList = Array.isArray(excl.fire) ? excl.fire.map(x => String(x).toUpperCase()) : [];
      const country = String(url.searchParams.get('country') || 'SA').trim().toUpperCase();
      const lang = String(url.searchParams.get('lang') || 'en').trim().toLowerCase();
      const isFullExcl = fullList.includes(country);
      const isFireExcl = !isFullExcl && fireList.includes(country);
      const mode = isFullExcl ? 'blocked_full_exclusive' : (isFireExcl ? 'fire_free' : 'full');

      const catalogMap = (prof.catalog_map && typeof prof.catalog_map === 'object') ? prof.catalog_map : {};
      let catalogRel = null;
      if (mode !== 'blocked_full_exclusive') {
        const modeMap = catalogMap[mode] || {};
        const cand = modeMap[lang] || modeMap.en || null;
        if (cand && co.assets_dir && fs.existsSync(path.join(co.assets_dir, cand))) catalogRel = cand;
        else if (modeMap.en && co.assets_dir && fs.existsSync(path.join(co.assets_dir, modeMap.en))) catalogRel = modeMap.en;
      }

      const todayIso = new Date().toISOString().slice(0, 10);
      const allCerts = B().store.listCertificates(co.id) || [];
      const validCerts = allCerts.filter(c => {
        if (c.valid_to && String(c.valid_to) < todayIso) return false;
        if (isFireExcl && /CPR|EN 54|ESL/i.test(String(c.standard || ''))) return false;
        return true;
      }).map(c => ({ id: c.id, standard: c.standard, number: c.number, valid_to: c.valid_to, file: c.file_path ? path.basename(c.file_path) : '' }));

      const coName = co.name || 'Company';
      const coTag = co.tagline ? ` — ${co.tagline}` : '';
      const exportTerms = prof.export_terms || 'EXW';
      const sigEn = prof.signature_en || `${coName}\n${[co.phone_public, co.email_public].filter(Boolean).join(' | ')}`;
      const tpl = prof.intro_templates || {};
      const customTpl = (tpl[mode] && (tpl[mode][lang] || tpl[mode].en)) || null;

      let introText = customTpl;
      if (!introText) {
        if (isFullExcl) {
          const note = (excl.notes && excl.notes[country]) || '';
          introText = note || `Thank you for your inquiry. In ${country}, ${coName} product lines are exclusively represented by our authorized regional distributor. We will gladly connect you with them directly.`;
        } else {
          const scopeText = isFireExcl
            ? ((excl.notes && excl.notes[country]) || 'our non-exclusive product lines')
            : (co.about_en || coName);
          introText = `Hello,\n\nWe are ${coName}${coTag}. ${scopeText}\n\nPlease find our product catalog attached. All export deliveries are ${exportTerms}. Share your project BOQ or requirements and we will prepare a tailored Project Price quotation.\n\nBest regards,\n${sigEn}`;
        }
      }

      json(200, {
        ok: true,
        country,
        lang,
        mode,
        catalogRel,
        catalogUrl: catalogRel ? `/api/business/asset?company=${encodeURIComponent(co.slug)}&path=${encodeURIComponent(catalogRel)}&inline=1` : null,
        validCertsCount: validCerts.length,
        validCerts: validCerts.slice(0, 15),
        introText,
      });
    }))

    // ---- Clean Management Weekly Export Summary (zero internal AI notes / file paths!)
    .add('GET', '/api/business/reports/weekly-management', safe(({ url, res }) => {
      const co = pickCompany(url);
      if (!co) { res.writeHead(404); return res.end('No active company'); }
      const store = B().store;
      const deals = store.listDeals(co.id) || [];
      const accounts = store.listAccounts(co.id) || [];
      const certs = store.listCertificates(co.id) || [];
      const samples = store.listSamples(co.id) || [];
      const todayIso = new Date().toISOString().slice(0, 10);
      const in90 = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10);
      const expiringCerts = certs.filter(c => c.valid_to && String(c.valid_to) <= in90);
      const escH = s => String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
      const cleanNote = s => String(s || '').replace(/Rapor:\s*[^\s]+/gi, '').replace(/[A-Z]:\\[^\s]+/g, '').trim();

      const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${escH(co.name)} — Haftalık İhracat Özeti (${todayIso})</title>
<style>body{font-family:Segoe UI,Arial,sans-serif;max-width:900px;margin:28px auto;padding:0 20px;color:#111;line-height:1.5}
h1{font-size:22px;border-bottom:2px solid #0f172a;padding-bottom:8px;display:flex;justify-content:space-between;align-items:baseline}
h2{font-size:15px;margin-top:22px;color:#0f172a;text-transform:uppercase;letter-spacing:.4px}
table{width:100%;border-collapse:collapse;margin-top:8px;font-size:13px}
th,td{border:1px solid #cbd5e1;padding:7px 9px;text-align:left}th{background:#f1f5f9}
.kpi{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:14px 0}
.k{border:1px solid #cbd5e1;border-radius:6px;padding:10px;background:#f8fafc}.k b{font-size:20px;display:block}
.badge{display:inline-block;padding:2px 7px;border-radius:4px;font-size:11px;font-weight:600;background:#e2e8f0}
.warn{background:#fef3c7;color:#92400e}.bad{background:#fee2e2;color:#991b1b}
@media print{.noprint{display:none}}</style></head><body>
<h1><span>${escH(co.name)} — Haftalık İhracat Özeti</span><span style="font-size:13px;font-weight:400">${todayIso}</span></h1>
<div class="noprint" style="margin:10px 0"><button onclick="window.print()" style="padding:7px 14px;cursor:pointer">🖨️ Yazdır / PDF Kaydet</button></div>
<div class="kpi">
  <div class="k"><span>Aktif Fırsatlar</span><b>${deals.length}</b></div>
  <div class="k"><span>Kayıtlı Firmalar</span><b>${accounts.length}</b></div>
  <div class="k"><span>Numune Takipleri</span><b>${samples.length}</b></div>
  <div class="k"><span>Yenileme Bekleyen Belge</span><b>${expiringCerts.length}</b></div>
</div>
<h2>1. Aktif İhracat Fırsatları</h2>
<table><thead><tr><th>Fırsat / Proje</th><th>Ülke</th><th>Aşama</th><th>Sonraki Adım</th><th>Tarih</th></tr></thead><tbody>
${deals.map(d => `<tr><td><strong>${escH(d.title)}</strong></td><td>${escH(d.country)}</td><td><span class="badge">${escH(d.stage)}</span></td><td>${escH(cleanNote(d.next_step))}</td><td>${escH(d.next_step_date || '—')}</td></tr>`).join('') || '<tr><td colspan="5">Açık fırsat yok</td></tr>'}
</tbody></table>
<h2>2. Belge & Sertifika Takip Durumu</h2>
<table><thead><tr><th>Standart</th><th>Belge No</th><th>Geçerlilik</th><th>Durum</th></tr></thead><tbody>
${expiringCerts.map(c => {
  const exp = String(c.valid_to) < todayIso;
  return `<tr><td>${escH(c.standard)}</td><td>${escH(c.number || '—')}</td><td>${escH(c.valid_to)}</td><td><span class="badge ${exp ? 'bad' : 'warn'}">${exp ? 'Süresi Dolmuş' : 'Yenileme Yaklaşıyor'}</span></td></tr>`;
}).join('') || '<tr><td colspan="4">90 gün içinde yenileme gereken belge yok.</td></tr>'}
</tbody></table>
<p style="margin-top:26px;font-size:12px;color:#475569">${escH([((co.profile && (co.profile.report_author || co.profile.owner_name)) ? 'Hazırlayan: ' + (co.profile.report_author || co.profile.owner_name) : co.name), co.email_public, co.phone_public].filter(Boolean).join(' · '))}</p>
</body></html>`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
    }))

    // ---- Demo company seed (clean onboarding)
    .add('POST', '/api/business/demo/seed', safe(({ json }) => {
      const co = B().store.seedDemoCompany();
      json(200, { ok: true, company: co });
    }), { local: true })

    // ---- Live Meeting Companion (BT WASAPI sidecar start/stop + status)
    .add('POST', '/api/business/meeting/start', safe(async ({ url, body, json }) => {
      const b = (await body()) || {};
      const co = pickCompany(url, b);
      const mc = tryLoad('../operator/meeting-companion');
      if (!mc) return json(500, { error: 'meeting-companion modulu yuklenemedi' });
      const res = mc.startSession({
        title: b.title || (co ? `${co.name} B2B Görüşme` : 'B2B Görüşme'),
        language: b.language || 'auto',
        accountId: b.account_id ? Number(b.account_id) : null,
        dealId: b.deal_id ? Number(b.deal_id) : null,
        companySlug: co ? co.slug : '',
        startAudio: b.startAudio !== false,
      });
      json(200, res);
    }), { local: true })
    .add('POST', '/api/business/meeting/stop', safe(async ({ body, json }) => {
      const b = (await body()) || {};
      const mc = tryLoad('../operator/meeting-companion');
      if (!mc) return json(500, { error: 'meeting-companion modulu yuklenemedi' });
      const res = await mc.stopSession(b.sessionId || null);
      json(200, res);
    }), { local: true })
    .add('GET', '/api/business/meeting/status', safe(({ json }) => {
      const mc = tryLoad('../operator/meeting-companion');
      json(200, mc && typeof mc.status === 'function' ? mc.status() : { isRecording: false });
    }));
};
