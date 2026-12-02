// Mergen OS - Revenue Engine v1: funnel / link / telemetri cekirdegi (saf + bellek ici; ag, DB, LLM, dosya yazimi yok).
// UTM ve hedef dogrulamasi, gizlilik-guvenli olay sozlesmesi (revenue-telemetry/1), bellek ici olay havuzu ve gelir metrikleri.
// Mock veri hicbir zaman gercek gelir olarak raporlanmaz; saglayici dogrulamali kaynak yoksa gercek gelir "not_verified"dir.
const crypto = require('crypto');
const C = require('./claims');

const TELEMETRY_VERSION = 'revenue-telemetry/1';
const UTM_KEYS = ['source', 'medium', 'campaign', 'content', 'term'];
const UTM_RX = /^[a-z0-9][a-z0-9_.-]{0,63}$/;
const EVENT_TYPES = ['funnel_view', 'funnel_click', 'lead_magnet_view', 'checkout_started', 'checkout_completed', 'payment_verified', 'delivery_verified', 'refund'];
const CONSENT = ['granted', 'denied', 'unknown'];
const SOURCES = ['mock', 'manual_import', 'provider_verified'];
const CONFIDENCE = ['none', 'low', 'medium', 'high'];
const LANDING_STATES = ['draft', 'reviewed', 'approved_for_publish', 'published', 'retired'];
const EVENT_FIELDS = new Set(['type', 'productId', 'sessionSeed', 'consent', 'utm', 'source', 'attributionConfidence', 'amount', 'currency', 'now', 'seq']);
const SECRET_PARAM = /^(token|access_token|id_token|refresh_token|key|api_?key|secret|password|pass|pwd|auth|authorization|session|sid|sig|signature|code|e-?mail|phone|card)$/i;
const REDIRECT_PARAM = /^(url|redirect|redirect_uri|redirect_url|next|return|return_to|returnurl|dest|destination|target|goto|continue|r|u)$/i;
const fail = code => { const e = new Error(code); e.code = code; return e; };
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const SALT = crypto.randomBytes(16).toString('hex'); // surec basina; oturum ozetleri surecler arasi eslestirilemez

function validateUtm(utm) {
  const u = utm || {}; const problems = [];
  for (const k of Object.keys(u)) if (!UTM_KEYS.includes(k)) problems.push('UTM_FIELD_UNKNOWN:' + k);
  for (const k of ['source', 'medium', 'campaign']) if (!u[k]) problems.push('UTM_REQUIRED:' + k);
  for (const k of UTM_KEYS) if (u[k] != null && !UTM_RX.test(String(u[k]))) problems.push('UTM_INVALID:' + k);
  return { ok: problems.length === 0, problems };
}

const privateHost = host => { const x = host.toLowerCase().replace(/^\[|\]$/g, '');
  return x === 'localhost' || x.endsWith('.localhost') || x.endsWith('.local') || x.endsWith('.internal') || x.endsWith('.lan') || x.endsWith('.ts.net') || !x.includes('.') || x.includes(':') ||
    /^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(x) || /^\d+$/.test(x) || /^0x/i.test(x); };

// Hedef URL dogrulamasi: yalniz https; ic/yerel hedef, kimlik bilgisi, gizli deger tasiyan veya yonlendirme parametresi, dongu reddedilir.
function validateTarget(target, { ownHosts = [] } = {}) {
  const raw = String(target == null ? '' : target);
  if (!raw || raw.length > 500 || /[\s\x00-\x1f\\]/.test(raw)) return { ok: false, reason: 'TARGET_MALFORMED' };
  let u; try { u = new URL(raw); } catch (e) { return { ok: false, reason: 'TARGET_MALFORMED' }; }
  if (u.protocol !== 'https:') return { ok: false, reason: 'TARGET_SCHEME_UNSAFE' };
  if (u.username || u.password) return { ok: false, reason: 'TARGET_CREDENTIALS' };
  if (u.port && u.port !== '443') return { ok: false, reason: 'TARGET_PORT_UNSAFE' };
  if (privateHost(u.hostname)) return { ok: false, reason: 'TARGET_INTERNAL' };
  if (ownHosts.map(h => String(h).toLowerCase()).includes(u.hostname.toLowerCase())) return { ok: false, reason: 'TARGET_LOOP' };
  for (const [k, v] of u.searchParams) {
    if (SECRET_PARAM.test(k)) return { ok: false, reason: 'TARGET_SECRET_PARAM' };
    if (REDIRECT_PARAM.test(k) || /^(https?:)?\/\//i.test(v) || /%2f%2f/i.test(v)) return { ok: false, reason: 'TARGET_REDIRECT_ABUSE' };
    if (/^utm_/i.test(k)) return { ok: false, reason: 'TARGET_HAS_UTM' };
    if (C.secrets(v).length || /@/.test(v)) return { ok: false, reason: 'TARGET_SECRET_PARAM' };
  }
  if (u.hash && /javascript:|data:/i.test(u.hash)) return { ok: false, reason: 'TARGET_SCHEME_UNSAFE' };
  return { ok: true, reason: null, host: u.hostname.toLowerCase() };
}

// Izlenen baglanti. Genel hedef yoksa URL uretilmez (sahte canli URL yok).
function buildLink({ target, utm } = {}, opts = {}) {
  if (target == null) return { ok: false, state: 'connection_required', url: null, message: 'Connection required; no public deployment exists' };
  const t = validateTarget(target, opts); if (!t.ok) return { ok: false, state: 'rejected', url: null, reason: t.reason };
  const v = validateUtm(utm); if (!v.ok) return { ok: false, state: 'rejected', url: null, reason: v.problems[0] };
  const u = new URL(String(target)); for (const k of UTM_KEYS) if (utm[k]) u.searchParams.set('utm_' + k, utm[k]);
  return { ok: true, state: 'ready', url: u.toString() };
}

// Referrer: yalniz ana makine etiketi tutulur; yol, sorgu ve parca atilir.
function referrerLabel(ref) {
  if (!ref) return 'direct';
  try { const u = new URL(String(ref)); if (!/^https?:$/.test(u.protocol) || privateHost(u.hostname)) return 'unknown'; return u.hostname.toLowerCase().replace(/^www\./, '').slice(0, 80); } catch (e) { return 'unknown'; }
}

// Olay sozlesmesi. Bilinmeyen alan, kisisel veri veya gizli deger iceren girdi reddedilir.
function makeEvent(input = {}) {
  for (const k of Object.keys(input)) if (!EVENT_FIELDS.has(k)) throw fail('TELEMETRY_FIELD_REJECTED');
  const { type, productId, sessionSeed = null, consent = 'unknown', utm = null, source = 'mock', attributionConfidence = 'none', amount = null, currency = null, now = new Date().toISOString(), seq = 0 } = input;
  if (!Number.isInteger(seq) || seq < 0) throw fail('TELEMETRY_SEQ_INVALID');
  if (!EVENT_TYPES.includes(type)) throw fail('TELEMETRY_TYPE_INVALID');
  if (!/^[a-z][a-z0-9-]{1,48}$/.test(String(productId || ''))) throw fail('TELEMETRY_PRODUCT_INVALID');
  if (!CONSENT.includes(consent)) throw fail('TELEMETRY_CONSENT_INVALID');
  if (!SOURCES.includes(source)) throw fail('TELEMETRY_SOURCE_INVALID');
  if (!CONFIDENCE.includes(attributionConfidence)) throw fail('TELEMETRY_CONFIDENCE_INVALID');
  if (utm && !validateUtm(utm).ok) throw fail('TELEMETRY_UTM_INVALID');
  if (amount != null && (!Number.isFinite(amount) || amount < 0 || !/^[A-Z]{3}$/.test(String(currency || '')))) throw fail('TELEMETRY_AMOUNT_INVALID');
  if (sessionSeed != null && (typeof sessionSeed !== 'string' || /@|https?:|\d{1,3}(\.\d{1,3}){3}/.test(sessionSeed))) throw fail('TELEMETRY_SESSION_SEED_REJECTED');
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(String(now))) throw fail('TELEMETRY_TIME_INVALID');
  // Riza yoksa oturum ozeti ve kampanya etiketi tutulmaz
  const allowed = consent === 'granted';
  const sessionHash = allowed && sessionSeed ? sha(SALT + ':' + sessionSeed).slice(0, 24) : null;
  const campaign = allowed && utm ? { source: utm.source, medium: utm.medium, campaign: utm.campaign, content: utm.content || null, term: utm.term || null } : null;
  const body = { telemetryVersion: TELEMETRY_VERSION, type, productId, sessionHash, consent, campaign, source, attributionConfidence: allowed ? attributionConfidence : 'none', amount, currency: amount == null ? null : currency, ts: now };
  return { eventId: 'evt_' + sha(JSON.stringify(body) + ':' + seq).slice(0, 20), ...body }; // deterministik: ayni girdi ayni kimlik
}

// Bellek ici havuz. Disari gonderim yok. Saglayici dogrulamali kayit, dogrulayici yokken kabul edilmez.
class MemorySink {
  constructor({ verifier = null } = {}) { this.events = []; this.verifier = verifier; }
  record(e) {
    const keys = ['eventId', 'telemetryVersion', 'type', 'productId', 'sessionHash', 'consent', 'campaign', 'source', 'attributionConfidence', 'amount', 'currency', 'ts'];
    if (!e || Object.keys(e).some(k => !keys.includes(k)) || e.telemetryVersion !== TELEMETRY_VERSION) throw fail('TELEMETRY_FIELD_REJECTED');
    if (e.source === 'provider_verified' && !(typeof this.verifier === 'function' && this.verifier(e) === true)) throw fail('TELEMETRY_VERIFIED_SOURCE_UNAVAILABLE');
    if (['payment_verified', 'delivery_verified'].includes(e.type) && e.source !== 'provider_verified') throw fail('TELEMETRY_VERIFIED_TYPE_REQUIRES_PROVIDER');
    if (this.events.some(x => x.eventId === e.eventId)) return false; // ayni olay iki kez sayilmaz
    this.events.push(Object.freeze({ ...e })); return true;
  }
  metrics({ packages = [], listingsReady = 0, approvalsPending = 0, estimatedCost = 0, now = new Date().toISOString() } = {}) {
    const by = (src, type) => this.events.filter(e => e.source === src && e.type === type); const sum = a => +a.reduce((s, e) => s + (e.amount || 0), 0).toFixed(2);
    const verifiedPay = by('provider_verified', 'payment_verified'), verifiedRefund = by('provider_verified', 'refund'); const hasVerified = this.events.some(e => e.source === 'provider_verified');
    const gross = sum(verifiedPay), refunds = sum(verifiedRefund);
    const conf = this.events.filter(e => e.source === 'provider_verified').map(e => CONFIDENCE.indexOf(e.attributionConfidence));
    return { telemetryVersion: TELEMETRY_VERSION,
      product_drafts_completed: packages.length, quality_gates_passed: packages.filter(p => p.pass).length, quality_gates_failed: packages.filter(p => !p.pass).length,
      listings_ready_for_approval: listingsReady, listing_publish_approvals_pending: approvalsPending,
      mock_checkout_started: by('mock', 'checkout_started').length, mock_checkout_completed: by('mock', 'checkout_completed').length,
      mock_funnel_clicks: by('mock', 'funnel_click').length, mock_gross_amount: sum(by('mock', 'checkout_completed')), mock_note: 'Mock values are test data and are not revenue.',
      manual_import_events: this.events.filter(e => e.source === 'manual_import').length,
      verified_payment_events: verifiedPay.length, delivery_verification_events: by('provider_verified', 'delivery_verified').length,
      conversions: verifiedPay.length, gross_revenue: hasVerified ? gross : 0, refund_count: verifiedRefund.length, net_revenue: hasVerified ? +(gross - refunds).toFixed(2) : 0,
      revenue_status: hasVerified ? 'provider_verified' : 'not_verified',
      estimated_cost: estimatedCost, verified_cost: null, cost_status: 'estimated_only',
      attribution_confidence: conf.length ? CONFIDENCE[Math.min(...conf)] : 'none',
      data_source: hasVerified ? 'provider_verified' : this.events.some(e => e.source === 'manual_import') ? 'manual_import' : 'mock', last_updated: now };
  }
}

// Landing durumu: genel hedef yoksa "connection required"; canli URL uretilmez.
function landingStatus(landing) {
  const l = landing || {}; const texts = [...(l.sections || []).flatMap(s => [s.headline, s.body, s.cta]), ...(l.experiments || []).flatMap(x => [x.headline, x.cta])].filter(Boolean);
  const problems = []; if (!LANDING_STATES.includes(l.state)) problems.push('LANDING_STATE_INVALID');
  if ((l.experiments || []).length < 3) problems.push('LANDING_EXPERIMENTS_MISSING');
  const bad = texts.filter(t => C.claims(t).length || C.leaks(t).length); if (bad.length) problems.push('LANDING_PROHIBITED_CLAIM');
  if (texts.length && !C.english(texts.join(' ')).ok) problems.push('LANDING_NOT_ENGLISH');
  if (l.leadMagnet && l.leadMagnet.capture !== 'none') problems.push('LANDING_CAPTURE_NOT_ALLOWED');
  const target = l.publicTarget == null ? null : validateTarget(l.publicTarget);
  if (target && !target.ok) problems.push(target.reason);
  const live = !!(target && target.ok && l.state === 'published');
  return { ok: problems.length === 0, problems, state: LANDING_STATES.includes(l.state) ? l.state : 'draft', publicUrl: live ? String(l.publicTarget) : null, connection: live ? 'published' : 'connection_required',
    message: live ? 'Published' : 'Connection required; no public deployment exists', sections: (l.sections || []).length, experiments: (l.experiments || []).length,
    leadCapture: 'none', emailProvider: 'not_connected', consentCopyPending: /\[SELLER TO COMPLETE/.test(String(l.consentCopy || '')) };
}

module.exports = { TELEMETRY_VERSION, UTM_KEYS, EVENT_TYPES, CONSENT, SOURCES, CONFIDENCE, LANDING_STATES, validateUtm, validateTarget, buildLink, referrerLabel, makeEvent, MemorySink, landingStatus };
