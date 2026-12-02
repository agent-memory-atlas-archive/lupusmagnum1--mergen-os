// Mergen OS - Revenue Engine v1: saglayicidan bagimsiz listing / checkout / teslim sozlesmesi (revenue-provider/1).
// Bu dilimde GERCEK saglayici adaptoru YOKTUR: yalniz bellek ici MockProvider vardir. Ag, DB, LLM, dosya yazimi yok.
// Her mock sonucu `source: 'mock'`, `verified: false` tasir; genel URL uretilmez. Gercek eylem yolu fail-closed'dur:
// onay kaydi yoksa REVENUE_APPROVAL_REQUIRED, onay olsa bile bagli saglayici yoksa REVENUE_PROVIDER_NOT_CONNECTED.
const crypto = require('crypto');
const P = require('./package');
const C = require('./claims');

const CONTRACT_VERSION = 'revenue-provider/1';
const STATES = ['not_connected', 'setup_required', 'connected_readonly', 'ready_for_approval', 'listing_draft_created', 'listing_published', 'checkout_verified', 'delivery_verified', 'disabled', 'error'];
const VISIBILITY = ['draft', 'unlisted', 'public'];
const REAL_ACTIONS = ['listing_create', 'listing_publish', 'listing_update', 'listing_retire', 'delivery_write'];
const PII_KEYS = /^(e-?mail|name|address|phone|card|cardnumber|cvc|cvv|iban|tax|ssn|password|token|ip)$/i;
const h = (...a) => crypto.createHash('sha256').update(a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join('\n')).digest('hex');
const deny = (code, extra = {}) => ({ ok: false, reasonCode: code, source: null, verified: false, ...extra });

// Bagli gercek saglayici yok. Durum yalniz okunur; ortam degiskeni, token veya ag sorgulanmaz.
function providerState() {
  return { contractVersion: CONTRACT_VERSION, provider: null, state: 'not_connected', realAdapterInstalled: false, publicCheckoutUrl: null,
    message: 'No sales platform is connected. Listing, checkout and delivery are available in mock mode only.' };
}

// Listing dogrulamasi. mode 'mock': insan adimlari `pendingHuman` olarak raporlanir. mode 'real': hepsi sorun sayilir.
function validateListing({ manifest, files, marketing, listing } = {}, { mode = 'mock' } = {}) {
  const problems = [], pendingHuman = []; const m = manifest || {}, l = listing || {}, mk = marketing || {};
  const human = (code) => (mode === 'real' ? problems : pendingHuman).push(code);
  if (!m.productId || !m.version) problems.push('LISTING_MANIFEST_MISSING');
  if (!m.quality || m.quality.pass !== true) problems.push('LISTING_QUALITY_GATE_NOT_PASSED');
  if (m.listingStatus !== 'approved_for_listing') human('LISTING_PRODUCT_NOT_APPROVED');
  const title = String(l.title || m.title || ''), desc = String(l.description || mk.longCopy || m.longDescription || '');
  if (title.length < 5 || title.length > 80) problems.push('LISTING_TITLE_INVALID');
  if (desc.length < 80) problems.push('LISTING_DESCRIPTION_INVALID');
  if (C.claims(title + '\n' + desc).length) problems.push('LISTING_PROHIBITED_CLAIM');
  const price = l.price == null ? m.priceRecommendation : l.price, cur = l.currency || m.currency;
  if (!Number.isFinite(price) || price <= 0 || price > 999) problems.push('LISTING_PRICE_INVALID');
  if (!/^[A-Z]{3}$/.test(String(cur || ''))) problems.push('LISTING_CURRENCY_INVALID');
  if (!Array.isArray(m.files) || !m.files.length) problems.push('LISTING_INVENTORY_EMPTY');
  else if (!files || !P.verify(m, files).ok) problems.push('LISTING_INVENTORY_MISMATCH');
  const ref = m.references || {};
  for (const k of ['license', 'disclaimer', 'support']) if (!ref[k] || !(m.files || []).some(f => f.path === ref[k])) problems.push('LISTING_' + k.toUpperCase() + '_MISSING');
  if (!(mk.disclosures || []).length) problems.push('LISTING_DISCLOSURES_MISSING');
  if (!mk.refundPlaceholder && !mk.refundPolicy) problems.push('LISTING_REFUND_POLICY_MISSING');
  if (!mk.supportPlaceholder && !mk.supportContact) problems.push('LISTING_SUPPORT_CONTACT_MISSING');
  if ((m.sellerPlaceholders || []).length) human('LISTING_SELLER_PLACEHOLDERS_OPEN');
  const vis = l.visibility || 'draft'; if (!VISIBILITY.includes(vis)) problems.push('LISTING_VISIBILITY_INVALID');
  return { ok: problems.length === 0, problems, pendingHuman, resolved: { title, price, currency: cur, visibility: vis, descriptionHash: h(desc).slice(0, 16), inventoryHash: m.packageHash || null } };
}

// Gercek saglayici eylemi icin onay ONERISI. Hedef hesap, urun, fiyat, metin, envanter, gorunurluk, aciklamalar ve
// geri alma hedefi cozulmeden onay onerilmez. Bu fonksiyon onay kuyruguna YAZMAZ; yalniz karar dondurur.
function approvalProposal(input = {}, { state = providerState() } = {}) {
  const v = validateListing(input, { mode: 'real' }); const t = input.target || {}; const unresolved = [...v.problems];
  if (!state || !['connected_readonly', 'ready_for_approval'].includes(state.state) || !state.realAdapterInstalled) unresolved.push('LISTING_PROVIDER_NOT_CONNECTED');
  if (!t.provider || (state && state.provider !== t.provider)) unresolved.push('LISTING_TARGET_PROVIDER_UNRESOLVED');
  if (!t.accountRef) unresolved.push('LISTING_TARGET_ACCOUNT_UNRESOLVED');
  if (!t.rollbackTarget) unresolved.push('LISTING_ROLLBACK_TARGET_UNRESOLVED');
  if (!(input.marketing && (input.marketing.disclosures || []).length)) unresolved.push('LISTING_DISCLOSURES_UNRESOLVED');
  if (unresolved.length) return { canRequest: false, reasonCode: 'LISTING_TARGET_UNRESOLVED', unresolved: [...new Set(unresolved)], explanation: 'Listing approval cannot be requested until the provider, account, product, price, copy, inventory, visibility, disclosures and rollback target are all resolved.' };
  const payload = { action: 'listing_create', provider: t.provider, accountRef: t.accountRef, productId: input.manifest.productId, version: input.manifest.version, ...v.resolved, disclosures: input.marketing.disclosures, rollbackTarget: t.rollbackTarget };
  return { canRequest: true, reasonCode: 'LISTING_READY_FOR_APPROVAL', payload, payloadHash: h(payload) };
}

// Gercek yazma kapisi. Bu surumde hicbir kosulda dis cagri yapmaz.
function realAction(action, { approval = null, payloadHash = null, state = providerState() } = {}) {
  if (!REAL_ACTIONS.includes(action)) return deny('REVENUE_ACTION_UNKNOWN');
  if (!approval || approval.status !== 'approved' || !approval.id || approval.tool !== 'revenue_' + action || !payloadHash || approval.payloadHash !== payloadHash) return deny('REVENUE_APPROVAL_REQUIRED');
  if (!state || !state.realAdapterInstalled || state.state === 'not_connected' || state.state === 'disabled') return deny('REVENUE_PROVIDER_NOT_CONNECTED');
  return deny('REVENUE_REAL_ADAPTER_NOT_IMPLEMENTED');
}

// Bir sonuc yalniz gercek adaptorden gelen, saglayici dogrulamali kayit ise "verified" sayilir. Mock asla sayilmaz.
const isVerified = r => !!r && r.source === 'provider_verified' && r.verified === true && r.contractVersion === CONTRACT_VERSION && r.mock !== true;

// Bellek ici sahte saglayici. Kimlikler girdiden turetilir (deterministik); saat disaridan verilir.
class MockProvider {
  constructor({ now = () => '2026-01-01T00:00:00Z' } = {}) { this.now = now; this.listings = new Map(); this.checkouts = new Map(); this.deliveries = new Map(); this.events = []; this.state = 'not_connected'; }
  _mark(o) { return { contractVersion: CONTRACT_VERSION, source: 'mock', verified: false, mock: true, publicUrl: null, ...o }; }
  _event(type, data) { const e = this._mark({ eventId: 'mock_evt_' + h(type, data, this.events.length).slice(0, 16), type, data, at: this.now() }); e.signature = 'mock-' + h(e.eventId, e.type, e.data).slice(0, 24); this.events.push(e); return e; }
  createListing(input) {
    const v = validateListing(input, { mode: 'mock' }); if (!v.ok) return deny('MOCK_LISTING_INVALID', { problems: v.problems });
    const listingId = 'mock_lst_' + h(input.manifest.productId, input.manifest.version, v.resolved).slice(0, 12);
    const l = this._mark({ ok: true, listingId, state: 'listing_draft_created', productId: input.manifest.productId, version: input.manifest.version, ...v.resolved, pendingHuman: v.pendingHuman });
    this.listings.set(listingId, { ...l, manifest: input.manifest, files: input.files }); this.state = 'listing_draft_created'; this._event('mock.listing.created', { listingId }); return l;
  }
  publishListing(listingId) {
    const l = this.listings.get(listingId); if (!l) return deny('MOCK_LISTING_NOT_FOUND');
    l.state = 'listing_published'; this.state = 'listing_published'; this._event('mock.listing.published', { listingId });
    return this._mark({ ok: true, listingId, state: 'listing_published', note: 'Mock only: nothing was published and no public URL exists.' });
  }
  startCheckout({ listingId, buyer } = {}) {
    const l = this.listings.get(listingId); if (!l) return deny('MOCK_LISTING_NOT_FOUND');
    if (l.state !== 'listing_published') return deny('MOCK_LISTING_NOT_PUBLISHED');
    if (buyer && typeof buyer === 'object' && Object.keys(buyer).some(k => PII_KEYS.test(k))) return deny('MOCK_CHECKOUT_PII_REJECTED');
    const checkoutId = 'mock_chk_' + h(listingId, this.checkouts.size).slice(0, 12);
    const c = this._mark({ ok: true, checkoutId, listingId, state: 'started', amount: l.price, currency: l.currency, checkoutUrl: null });
    this.checkouts.set(checkoutId, c); this._event('mock.checkout.started', { checkoutId, listingId }); return c;
  }
  completeCheckout(checkoutId) {
    const c = this.checkouts.get(checkoutId); if (!c) return deny('MOCK_CHECKOUT_NOT_FOUND'); if (c.state === 'completed') return deny('MOCK_CHECKOUT_ALREADY_COMPLETED');
    c.state = 'completed'; const e = this._event('mock.payment.succeeded', { checkoutId, listingId: c.listingId, amount: c.amount, currency: c.currency });
    return this._mark({ ok: true, checkoutId, state: 'completed', amount: c.amount, currency: c.currency, eventId: e.eventId, note: 'Mock payment: no money moved and this is not revenue.' });
  }
  deliver(checkoutId) {
    const c = this.checkouts.get(checkoutId); if (!c) return deny('MOCK_CHECKOUT_NOT_FOUND'); if (c.state !== 'completed') return deny('MOCK_DELIVERY_PAYMENT_REQUIRED');
    const l = this.listings.get(c.listingId); const check = P.verify(l.manifest, l.files || []); if (!check.ok) return deny('MOCK_DELIVERY_INVENTORY_MISMATCH', { problems: check.problems });
    const deliveryId = 'mock_dlv_' + h(checkoutId, l.manifest.packageHash).slice(0, 12);
    const d = this._mark({ ok: true, deliveryId, checkoutId, state: 'delivered', files: l.manifest.files.length, packageHash: l.manifest.packageHash, downloadUrl: null, accessToken: null });
    this.deliveries.set(deliveryId, d); this._event('mock.delivery.completed', { deliveryId, checkoutId, packageHash: l.manifest.packageHash }); return d;
  }
  refund(checkoutId) { const c = this.checkouts.get(checkoutId); if (!c || c.state !== 'completed') return deny('MOCK_REFUND_NOT_ALLOWED'); c.state = 'refunded'; this._event('mock.payment.refunded', { checkoutId, amount: c.amount, currency: c.currency }); return this._mark({ ok: true, checkoutId, state: 'refunded' }); }
  // Sahte webhook dogrulamasi: yalniz bu surecte uretilmis mock olaylarini kabul eder; asla "verified" dondurmez.
  receiveWebhook(e) {
    if (!e || e.source !== 'mock' || e.mock !== true || !/^mock\./.test(String(e.type || ''))) return deny('MOCK_WEBHOOK_REJECTED');
    if (e.signature !== 'mock-' + h(e.eventId, e.type, e.data).slice(0, 24)) return deny('MOCK_WEBHOOK_SIGNATURE_INVALID');
    return this._mark({ ok: true, accepted: true, eventId: e.eventId, type: e.type });
  }
}

// Deterministik olay ornekleri (belge ve testler icin). Ayni girdi ayni olaylari uretir.
function fixtures(input) {
  const p = new MockProvider(); const l = p.createListing(input); if (!l.ok) return { ok: false, problems: l.problems, events: [] };
  p.publishListing(l.listingId); const c = p.startCheckout({ listingId: l.listingId }); p.completeCheckout(c.checkoutId); p.deliver(c.checkoutId);
  return { ok: true, events: p.events };
}

module.exports = { CONTRACT_VERSION, STATES, VISIBILITY, REAL_ACTIONS, providerState, validateListing, approvalProposal, realAction, isVerified, MockProvider, fixtures };
