// Revenue Engine v1: sahte listing / checkout / teslim sozlesmesi. Ag yasak (helpers/env); gercek saglayici yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const P = require('../services/revenue/package');
const V = require('../services/revenue/provider');

const input = () => { const s = P.loadSource('ai-content-os', '1.0.0'); const b = P.assemble(s); return { manifest: b.manifest, files: b.files, marketing: s.marketing, listing: { visibility: 'draft' } }; };
let netCalls = 0; const prevFetch = global.fetch; global.fetch = async (...a) => { netCalls++; return prevFetch(...a); };

test('saglayici durumu: bagli degil; durum kumesi sozlesmedeki on durumdur; genel checkout URL yok', () => {
  assert.deepEqual(V.STATES, ['not_connected', 'setup_required', 'connected_readonly', 'ready_for_approval', 'listing_draft_created', 'listing_published', 'checkout_verified', 'delivery_verified', 'disabled', 'error']);
  const s = V.providerState(); assert.equal(s.state, 'not_connected'); assert.equal(s.realAdapterInstalled, false); assert.equal(s.provider, null); assert.equal(s.publicCheckoutUrl, null);
});

test('listing dogrulamasi: kalite kapisi, baslik/aciklama, fiyat/para birimi, envanter, lisans, aciklamalar, iade/destek, gorunurluk', () => {
  const ok = V.validateListing(input()); assert.equal(ok.ok, true, ok.problems.join(','));
  assert.deepEqual(ok.pendingHuman.sort(), ['LISTING_PRODUCT_NOT_APPROVED', 'LISTING_SELLER_PLACEHOLDERS_OPEN']);
  const real = V.validateListing(input(), { mode: 'real' }); assert.equal(real.ok, false); assert.ok(real.problems.includes('LISTING_PRODUCT_NOT_APPROVED') && real.problems.includes('LISTING_SELLER_PLACEHOLDERS_OPEN'));
  const bad = (mut, code) => { const i = input(); mut(i); const r = V.validateListing(i); assert.ok(r.problems.includes(code), code + ' <- ' + r.problems.join(',')); };
  bad(i => { i.manifest = { ...i.manifest, quality: { pass: false, checks: [] } }; }, 'LISTING_QUALITY_GATE_NOT_PASSED');
  bad(i => { i.listing.title = 'x'; }, 'LISTING_TITLE_INVALID');
  bad(i => { i.listing.description = 'short'; }, 'LISTING_DESCRIPTION_INVALID');
  bad(i => { i.listing.description = 'Guaranteed income for every buyer of this pack. '.repeat(3); }, 'LISTING_PROHIBITED_CLAIM');
  bad(i => { i.listing.price = 0; }, 'LISTING_PRICE_INVALID');
  bad(i => { i.listing.currency = 'usd'; }, 'LISTING_CURRENCY_INVALID');
  bad(i => { i.files = i.files.slice(1); }, 'LISTING_INVENTORY_MISMATCH');
  bad(i => { i.manifest = { ...i.manifest, files: [] }; }, 'LISTING_INVENTORY_EMPTY');
  bad(i => { i.manifest = { ...i.manifest, references: { ...i.manifest.references, license: null } }; }, 'LISTING_LICENSE_MISSING');
  bad(i => { i.marketing = { ...i.marketing, disclosures: [] }; }, 'LISTING_DISCLOSURES_MISSING');
  bad(i => { i.marketing = { ...i.marketing, refundPlaceholder: null }; }, 'LISTING_REFUND_POLICY_MISSING');
  bad(i => { i.marketing = { ...i.marketing, supportPlaceholder: null }; }, 'LISTING_SUPPORT_CONTACT_MISSING');
  bad(i => { i.listing.visibility = 'everyone'; }, 'LISTING_VISIBILITY_INVALID');
  assert.equal(V.validateListing({}).ok, false);
});

test('uctan uca sahte akis: listing -> yayin -> checkout -> odeme -> teslim -> webhook; hepsi mock, dogrulanmamis, URL yok', () => {
  const p = new V.MockProvider(); const l = p.createListing(input());
  assert.equal(l.ok, true); assert.equal(l.state, 'listing_draft_created'); assert.match(l.listingId, /^mock_lst_[0-9a-f]{12}$/);
  assert.equal(p.startCheckout({ listingId: l.listingId }).reasonCode, 'MOCK_LISTING_NOT_PUBLISHED');
  const pub = p.publishListing(l.listingId); assert.equal(pub.state, 'listing_published'); assert.equal(pub.publicUrl, null);
  const c = p.startCheckout({ listingId: l.listingId }); assert.equal(c.state, 'started'); assert.equal(c.amount, 12); assert.equal(c.currency, 'USD'); assert.equal(c.checkoutUrl, null);
  assert.equal(p.deliver(c.checkoutId).reasonCode, 'MOCK_DELIVERY_PAYMENT_REQUIRED');
  const pay = p.completeCheckout(c.checkoutId); assert.equal(pay.state, 'completed'); assert.equal(p.completeCheckout(c.checkoutId).reasonCode, 'MOCK_CHECKOUT_ALREADY_COMPLETED');
  const d = p.deliver(c.checkoutId); assert.equal(d.state, 'delivered'); assert.equal(d.files, 10); assert.equal(d.downloadUrl, null); assert.equal(d.accessToken, null);
  assert.deepEqual(p.events.map(e => e.type), ['mock.listing.created', 'mock.listing.published', 'mock.checkout.started', 'mock.payment.succeeded', 'mock.delivery.completed']);
  for (const r of [l, pub, c, pay, d, ...p.events]) { assert.equal(r.source, 'mock'); assert.equal(r.verified, false); assert.equal(r.mock, true); assert.equal(r.publicUrl, null); assert.equal(V.isVerified(r), false); }
  assert.doesNotMatch(JSON.stringify([l, pub, c, pay, d, p.events]), /https?:\/\//, 'hicbir URL uretilmez');
  for (const e of p.events) assert.equal(p.receiveWebhook(e).accepted, true);
  assert.equal(p.receiveWebhook({ ...p.events[3], data: { ...p.events[3].data, amount: 9999 } }).reasonCode, 'MOCK_WEBHOOK_SIGNATURE_INVALID');
  assert.equal(p.receiveWebhook({ ...p.events[3], source: 'provider_verified', mock: false }).reasonCode, 'MOCK_WEBHOOK_REJECTED');
  assert.equal(p.receiveWebhook({ type: 'payment.succeeded', source: 'provider_verified', verified: true }).reasonCode, 'MOCK_WEBHOOK_REJECTED');
  assert.equal(p.refund(c.checkoutId).state, 'refunded');
});

test('sahte akis sinirlari: gecersiz listing, kurcalanmis envanter, kisisel veri, bilinmeyen kimlik', () => {
  const p = new V.MockProvider(); const bad = input(); bad.listing.price = -1;
  assert.equal(p.createListing(bad).reasonCode, 'MOCK_LISTING_INVALID'); assert.equal(p.listings.size, 0);
  const i = input(); const l = p.createListing(i); p.publishListing(l.listingId);
  for (const buyer of [{ email: 'a' }, { card: '1' }, { name: 'x' }, { password: 'x' }, { ip: '1' }]) assert.equal(p.startCheckout({ listingId: l.listingId, buyer }).reasonCode, 'MOCK_CHECKOUT_PII_REJECTED');
  assert.equal(p.startCheckout({ listingId: 'nope' }).reasonCode, 'MOCK_LISTING_NOT_FOUND'); assert.equal(p.completeCheckout('nope').reasonCode, 'MOCK_CHECKOUT_NOT_FOUND');
  const c = p.startCheckout({ listingId: l.listingId }); p.completeCheckout(c.checkoutId);
  p.listings.get(l.listingId).files = i.files.map(f => f.path === 'guide.md' ? { path: f.path, data: Buffer.from('tampered') } : f);
  assert.equal(p.deliver(c.checkoutId).reasonCode, 'MOCK_DELIVERY_INVENTORY_MISMATCH');
});

test('deterministik olay ornekleri: ayni girdi ayni olaylar', () => {
  const a = V.fixtures(input()), b = V.fixtures(input()); assert.equal(a.ok, true); assert.equal(a.events.length, 5); assert.deepEqual(a.events, b.events);
  for (const e of a.events) { assert.match(e.eventId, /^mock_evt_[0-9a-f]{16}$/); assert.match(e.signature, /^mock-[0-9a-f]{24}$/); assert.equal(e.at, '2026-01-01T00:00:00Z'); }
});

test('onay onerisi: hedef cozulmeden onay istenemez; tum alanlar cozulunce yalniz oneri doner (kuyruga yazmaz)', () => {
  const now = V.approvalProposal(input()); assert.equal(now.canRequest, false); assert.equal(now.reasonCode, 'LISTING_TARGET_UNRESOLVED');
  for (const c of ['LISTING_PROVIDER_NOT_CONNECTED', 'LISTING_TARGET_PROVIDER_UNRESOLVED', 'LISTING_TARGET_ACCOUNT_UNRESOLVED', 'LISTING_ROLLBACK_TARGET_UNRESOLVED', 'LISTING_PRODUCT_NOT_APPROVED', 'LISTING_SELLER_PLACEHOLDERS_OPEN']) assert.ok(now.unresolved.includes(c), c);
  const state = { provider: 'example', state: 'connected_readonly', realAdapterInstalled: true };
  const full = input(); full.manifest = { ...full.manifest, listingStatus: 'approved_for_listing', sellerPlaceholders: [] }; full.target = { provider: 'example', accountRef: 'acct-ref', rollbackTarget: 'unpublish-listing' };
  const ok = V.approvalProposal(full, { state }); assert.equal(ok.canRequest, true); assert.match(ok.payloadHash, /^[0-9a-f]{64}$/); assert.equal(ok.payload.price, 12); assert.equal(ok.payload.visibility, 'draft');
  for (const drop of ['accountRef', 'rollbackTarget', 'provider']) { const t = { ...full, target: { ...full.target, [drop]: null } }; assert.equal(V.approvalProposal(t, { state }).canRequest, false, drop); }
  assert.equal(V.approvalProposal(full, { state: { ...state, state: 'not_connected' } }).canRequest, false);
  assert.equal(V.approvalProposal(full).canRequest, false, 'varsayilan durumda saglayici bagli degil');
});

test('gercek yazma kapisi: onay yoksa reddedilir; onay olsa da bagli saglayici yoksa reddedilir; hicbir kosulda dis cagri yok', () => {
  const hash = 'a'.repeat(64); const approval = { id: 1, status: 'approved', tool: 'revenue_listing_publish', payloadHash: hash };
  for (const a of V.REAL_ACTIONS) assert.equal(V.realAction(a).reasonCode, 'REVENUE_APPROVAL_REQUIRED', a);
  assert.equal(V.realAction('listing_publish', { approval: { ...approval, status: 'pending' }, payloadHash: hash }).reasonCode, 'REVENUE_APPROVAL_REQUIRED');
  assert.equal(V.realAction('listing_publish', { approval, payloadHash: 'b'.repeat(64) }).reasonCode, 'REVENUE_APPROVAL_REQUIRED', 'onay baska bir icerik icin');
  assert.equal(V.realAction('listing_publish', { approval: { ...approval, tool: 'revenue_listing_create' }, payloadHash: hash }).reasonCode, 'REVENUE_APPROVAL_REQUIRED');
  assert.equal(V.realAction('listing_publish', { approval, payloadHash: hash }).reasonCode, 'REVENUE_PROVIDER_NOT_CONNECTED');
  assert.equal(V.realAction('listing_publish', { approval, payloadHash: hash, state: { state: 'connected_readonly', realAdapterInstalled: true } }).reasonCode, 'REVENUE_REAL_ADAPTER_NOT_IMPLEMENTED');
  assert.equal(V.realAction('payout').reasonCode, 'REVENUE_ACTION_UNKNOWN');
  assert.equal(V.isVerified({ source: 'provider_verified', verified: true, contractVersion: V.CONTRACT_VERSION, mock: true }), false);
  assert.equal(V.isVerified({ source: 'mock', verified: true, contractVersion: V.CONTRACT_VERSION }), false);
});

test('kaynak: ag, gercek uc nokta, odeme SDK, DB, onay kuyrugu, ortam degiskeni veya alt surec yok; test boyunca ag cagrisi 0', () => {
  const code = fs.readFileSync(path.join(__dirname, '..', 'services', 'revenue', 'provider.js'), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(code, /fetch\(|https?:\/\/|child_process|process\.env|requestApproval|gumroad|stripe|lemon|paypal|require\(['"](\.\.\/core\/(db|llm|agent|tools)|node:sqlite|http|https|net|fs)['"]\)/i);
  assert.equal(netCalls, 0);
});
