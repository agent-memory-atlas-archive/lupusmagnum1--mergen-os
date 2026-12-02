// Mergen OS - Revenue Engine v1: Revenue Launch durumu (HUD icin salt-okunur toplu gorunum).
// Her cagri depodaki surumlu kaynagi okur ve paketi BELLEKTE derler; dosya, DB, onay kuyrugu, ag veya LLM yazimi/cagrisi yoktur.
// "Launch-ready" = yalniz insan adimlari kaldi; "revenue-active" DEGILDIR.
const P = require('./package');
const V = require('./provider');
const F = require('./funnel');
const D = require('./distribution');
const W = require('./connections');

const SELECTED = { productId: 'ai-content-os', version: '1.0.0' };
const ENGINE_VERSION = 'revenue-engine/1';

function status({ productId = SELECTED.productId, version = SELECTED.version, now = new Date().toISOString() } = {}) {
  const src = P.loadSource(productId, version); const built = P.assemble(src); const m = built.manifest;
  const input = { manifest: m, files: built.files, marketing: src.marketing, listing: { visibility: 'draft' } };
  const provider = V.providerState(); const mockCheck = V.validateListing(input, { mode: 'mock' }); const proposal = V.approvalProposal(input, { state: provider });
  const landing = F.landingStatus(src.landing); const dist = D.load(productId, version);
  const metrics = new F.MemorySink().metrics({ packages: [{ pass: built.gate.pass }], listingsReady: proposal.canRequest ? 1 : 0, approvalsPending: 0, estimatedCost: 0, now });
  const done = { package: built.gate.pass, reviewed: ['reviewed', 'approved_for_listing', 'listed'].includes(m.listingStatus), placeholders: m.sellerPlaceholders.length === 0 };
  const checklist = [
    { id: 'package', who: 'mergen', done: done.package, text: 'Product package assembled and quality gate passed' },
    { id: 'drafts', who: 'mergen', done: dist.ok, text: 'Listing copy, landing copy and distribution drafts prepared' },
    { id: 'review', who: 'you', done: done.reviewed, text: 'Content read and confirmed by you' },
    { id: 'placeholders', who: 'you', done: done.placeholders, text: 'Support contact and refund policy filled in' },
    { id: 'cover', who: 'you', done: false, text: 'Cover and preview images prepared (original or licensed)' },
    { id: 'account', who: 'you', done: false, text: 'Sales platform account, identity verification and payout completed' },
    { id: 'provider', who: 'you', done: provider.state !== 'not_connected', text: 'Listing created by hand, or provider connected through an approved flow' },
    { id: 'listing', who: 'you', done: false, text: 'Listing target, price, inventory and visibility reviewed and approved' },
    { id: 'funnel', who: 'you', done: landing.connection === 'published', text: 'Public link target set (optional for the first sale)' },
    { id: 'post', who: 'you', done: false, text: 'First distribution post approved and published by you' },
    { id: 'payment', who: 'you', done: metrics.verified_payment_events > 0, text: 'First provider-verified payment event confirmed' },
  ];
  return { engineVersion: ENGINE_VERSION, readiness: 'launch_ready_not_revenue_active', revenueActive: false, generatedAt: now,
    product: { productId: m.productId, version: m.version, title: m.title, subtitle: m.subtitle, audience: m.audience, priceRecommendation: m.priceRecommendation, currency: m.currency, language: m.language, listingStatus: m.listingStatus, sourceLabel: m.sourceLabel },
    package: { assembled: true, writtenToDisk: false, files: m.files.length, packageHash: m.packageHash, sellerPlaceholders: m.sellerPlaceholders, note: 'Assembled in memory for this view; nothing was written.' },
    qualityGate: { pass: built.gate.pass, total: built.gate.checks.length, failed: built.gate.checks.filter(c => !c.pass).map(c => c.id) },
    provider: { ...provider, mockAvailable: true, mockListingValid: mockCheck.ok, pendingHuman: mockCheck.pendingHuman },
    listingApproval: { canRequest: proposal.canRequest, reasonCode: proposal.reasonCode, unresolved: proposal.unresolved || [], explanation: proposal.explanation || null, pendingApprovals: 0 },
    funnel: landing,
    distribution: { ok: dist.ok, total: dist.total, counts: dist.counts, draftsOnly: true, autoPublish: false },
    revenue: metrics,
    humanSteps: W.SHORTEST_PATH,
    checklist,
    policy: { edgeTts: 'disabled', kokoro: 'preview_only', videoNarration: 'blocked', videoExport: 'blocked', videoPublish: 'blocked', video: 'deferred', videoReason: 'CONTENT_NARRATION_PROVIDER_REQUIRED', trendRadar: 'see /api/content-preflight/status' },
    notDone: ['No real listing', 'No checkout', 'No payment or payout', 'No e-mail capture or sending', 'No public hosting', 'No social post or direct message', 'No sign-in or provider connection'] };
}

function manifest({ productId = SELECTED.productId, version = SELECTED.version } = {}) { const b = P.assemble(P.loadSource(productId, version)); return { manifest: b.manifest, writtenToDisk: false }; }
function drafts({ productId = SELECTED.productId, version = SELECTED.version } = {}) { return D.load(productId, version); }
function marketing({ productId = SELECTED.productId, version = SELECTED.version } = {}) { const s = P.loadSource(productId, version); return { marketing: s.marketing, landing: s.landing, leadMagnet: s.leadMagnet, status: 'draft' }; }

module.exports = { ENGINE_VERSION, SELECTED, status, manifest, drafts, marketing, connections: W.guide };
