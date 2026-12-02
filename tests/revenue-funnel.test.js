// Revenue Engine v1: funnel / UTM / telemetri. Bellek ici; ag yasak; yeni tablo yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const F = require('../services/revenue/funnel');
const P = require('../services/revenue/package');

let netCalls = 0; const prevFetch = global.fetch; global.fetch = async (...a) => { netCalls++; return prevFetch(...a); };
const utm = { source: 'x', medium: 'social', campaign: 'launch-v1', content: 'post-1' };
const NOW = '2026-10-04T12:00:00Z';

test('UTM sozlesmesi: source/medium/campaign zorunlu; yalniz guvenli etiketler; bilinmeyen alan reddedilir', () => {
  assert.deepEqual(F.UTM_KEYS, ['source', 'medium', 'campaign', 'content', 'term']);
  assert.equal(F.validateUtm(utm).ok, true);
  assert.ok(F.validateUtm({ medium: 'social', campaign: 'c' }).problems.includes('UTM_REQUIRED:source'));
  for (const bad of ['Has Space', 'a@b.c', 'https://x', '<script>', 'UPPER', '', 'a'.repeat(65), 'tok=1', 'a/b']) assert.equal(F.validateUtm({ ...utm, campaign: bad }).ok, false, bad);
  assert.ok(F.validateUtm({ ...utm, email: 'x' }).problems.includes('UTM_FIELD_UNKNOWN:email'));
});

test('hedef dogrulamasi: guvensiz sema, dosya, yerel/ic hedef, kimlik bilgisi, gizli parametre, yonlendirme, dongu, bozuk URL reddedilir', () => {
  const R = t => F.validateTarget(t, { ownHosts: ['hub.example.com'] }).reason;
  assert.equal(F.validateTarget('https://shop.example.com/p/ai-content-os').ok, true);
  for (const t of ['http://shop.example.com/x', 'javascript:alert(1)', 'data:text/html,x', 'ftp://example.com/x']) assert.equal(R(t), 'TARGET_SCHEME_UNSAFE', t);
  assert.equal(R('file:///C:/x'), 'TARGET_SCHEME_UNSAFE');
  for (const t of ['https://localhost/x', 'https://127.0.0.1/x', 'https://10.0.0.5/x', 'https://192.168.1.4/x', 'https://172.16.0.9/x', 'https://169.254.169.254/latest', 'https://[::1]/x', 'https://intranet/x', 'https://pc.local/x', 'https://node.tail1234.ts.net/x', 'https://100.100.1.1/x', 'https://2130706433/x'])
    assert.equal(R(t), 'TARGET_INTERNAL', t);
  assert.equal(R('https://user:pw@example.com/x'), 'TARGET_CREDENTIALS');
  assert.equal(R('https://example.com:8443/x'), 'TARGET_PORT_UNSAFE');
  for (const t of ['https://example.com/x?token=abc', 'https://example.com/x?api_key=abc', 'https://example.com/x?password=1', 'https://example.com/x?email=a', 'https://example.com/x?ref=a@b.co', 'https://example.com/x?sig=1']) assert.equal(R(t), 'TARGET_SECRET_PARAM', t);
  for (const t of ['https://example.com/x?redirect=https://evil.example', 'https://example.com/x?next=/y', 'https://example.com/x?q=//evil.example', 'https://example.com/x?u=1']) assert.equal(R(t), 'TARGET_REDIRECT_ABUSE', t);
  assert.equal(R('https://hub.example.com/x'), 'TARGET_LOOP');
  for (const t of ['', 'not a url', 'https://exa mple.com', 'https://example.com/\\x', null, 'https://' + 'a'.repeat(600) + '.com']) assert.equal(R(t), 'TARGET_MALFORMED', String(t).slice(0, 20));
  assert.equal(R('https://example.com/x?utm_source=a'), 'TARGET_HAS_UTM');
});

test('baglanti: genel hedef yoksa URL uretilmez; gecerli hedefte yalniz UTM eklenir', () => {
  const none = F.buildLink({ target: null, utm }); assert.equal(none.state, 'connection_required'); assert.equal(none.url, null); assert.equal(none.message, 'Connection required; no public deployment exists');
  const ok = F.buildLink({ target: 'https://shop.example.com/p/pack', utm }); assert.equal(ok.url, 'https://shop.example.com/p/pack?utm_source=x&utm_medium=social&utm_campaign=launch-v1&utm_content=post-1');
  assert.equal(F.buildLink({ target: 'http://shop.example.com', utm }).url, null); assert.equal(F.buildLink({ target: 'https://shop.example.com', utm: { source: 'x' } }).url, null);
  assert.equal(F.referrerLabel('https://www.example.com/path?q=secret#frag'), 'example.com'); assert.equal(F.referrerLabel(''), 'direct');
  for (const r of ['http://localhost:3000/x', 'file:///c:/x', 'javascript:1', 'nonsense']) assert.equal(F.referrerLabel(r), 'unknown', r);
});

test('olay sozlesmesi: gizlilik-guvenli alanlar; kisisel veri ve bilinmeyen alan reddedilir; riza yoksa oturum/kampanya tutulmaz; deterministik', () => {
  const e = F.makeEvent({ type: 'funnel_click', productId: 'ai-content-os', sessionSeed: 'visit-1', consent: 'granted', utm, source: 'mock', attributionConfidence: 'low', now: NOW });
  assert.deepEqual(Object.keys(e).sort(), ['amount', 'attributionConfidence', 'campaign', 'consent', 'currency', 'eventId', 'productId', 'sessionHash', 'source', 'telemetryVersion', 'ts', 'type']);
  assert.match(e.sessionHash, /^[0-9a-f]{24}$/); assert.notEqual(e.sessionHash, 'visit-1'); assert.equal(e.ts, NOW); assert.equal(e.campaign.campaign, 'launch-v1');
  assert.deepEqual(e, F.makeEvent({ type: 'funnel_click', productId: 'ai-content-os', sessionSeed: 'visit-1', consent: 'granted', utm, source: 'mock', attributionConfidence: 'low', now: NOW }));
  assert.notEqual(e.eventId, F.makeEvent({ type: 'funnel_click', productId: 'ai-content-os', sessionSeed: 'visit-1', consent: 'granted', utm, source: 'mock', attributionConfidence: 'low', now: NOW, seq: 1 }).eventId);
  for (const consent of ['denied', 'unknown']) { const d = F.makeEvent({ type: 'funnel_view', productId: 'ai-content-os', sessionSeed: 'visit-1', consent, utm, now: NOW }); assert.equal(d.sessionHash, null); assert.equal(d.campaign, null); assert.equal(d.attributionConfidence, 'none'); }
  for (const k of ['ip', 'email', 'url', 'query', 'token', 'password', 'payment', 'card', 'userAgent', 'content', 'referrer']) assert.throws(() => F.makeEvent({ type: 'funnel_view', productId: 'ai-content-os', now: NOW, [k]: 'x' }), /TELEMETRY_FIELD_REJECTED/, k);
  for (const seed of ['a@b.co', 'https://x.example/?q=1', '203.0.113.9']) assert.throws(() => F.makeEvent({ type: 'funnel_view', productId: 'ai-content-os', sessionSeed: seed, now: NOW }), /TELEMETRY_SESSION_SEED_REJECTED/, seed);
  assert.throws(() => F.makeEvent({ type: 'page_hack', productId: 'ai-content-os', now: NOW }), /TELEMETRY_TYPE_INVALID/);
  assert.throws(() => F.makeEvent({ type: 'funnel_view', productId: 'ai-content-os', source: 'real', now: NOW }), /TELEMETRY_SOURCE_INVALID/);
  assert.throws(() => F.makeEvent({ type: 'funnel_view', productId: 'ai-content-os', utm: { ...utm, campaign: 'a b' }, now: NOW }), /TELEMETRY_UTM_INVALID/);
  assert.doesNotMatch(JSON.stringify(e), /visit-1|@|https?:/);
});

test('metrikler: mock gelir asla gercek gelir degildir; saglayici dogrulamasi yoksa gercek gelir 0 / not_verified', () => {
  const sink = new F.MemorySink(); const ev = (type, extra = {}) => F.makeEvent({ type, productId: 'ai-content-os', consent: 'granted', sessionSeed: 's', utm, source: 'mock', now: NOW, ...extra });
  assert.equal(sink.record(ev('funnel_click')), true); assert.equal(sink.record(ev('funnel_click')), false, 'ayni olay iki kez sayilmaz');
  sink.record(ev('checkout_started')); sink.record(ev('checkout_completed', { amount: 12, currency: 'USD' })); sink.record(ev('checkout_completed', { amount: 12, currency: 'USD', seq: 1 }));
  const m = sink.metrics({ packages: [{ pass: true }, { pass: false }], listingsReady: 0, approvalsPending: 0, estimatedCost: 0, now: NOW });
  for (const k of ['product_drafts_completed', 'quality_gates_passed', 'quality_gates_failed', 'listings_ready_for_approval', 'listing_publish_approvals_pending', 'mock_checkout_started', 'mock_checkout_completed', 'verified_payment_events', 'delivery_verification_events', 'mock_funnel_clicks', 'conversions', 'gross_revenue', 'refund_count', 'estimated_cost', 'net_revenue', 'attribution_confidence', 'data_source', 'last_updated']) assert.ok(k in m, k);
  assert.equal(m.mock_checkout_completed, 2); assert.equal(m.mock_gross_amount, 24); assert.equal(m.mock_funnel_clicks, 1);
  assert.equal(m.gross_revenue, 0); assert.equal(m.net_revenue, 0); assert.equal(m.conversions, 0); assert.equal(m.verified_payment_events, 0); assert.equal(m.revenue_status, 'not_verified'); assert.equal(m.data_source, 'mock');
  assert.equal(m.verified_cost, null); assert.equal(m.cost_status, 'estimated_only'); assert.equal(m.product_drafts_completed, 2); assert.equal(m.quality_gates_passed, 1); assert.equal(m.quality_gates_failed, 1);
  // dogrulayici yokken "provider_verified" kaydi ve mock kaynakli "payment_verified" reddedilir
  assert.throws(() => sink.record(ev('payment_verified', { source: 'provider_verified', amount: 12, currency: 'USD' })), /TELEMETRY_VERIFIED_SOURCE_UNAVAILABLE/);
  assert.throws(() => sink.record(ev('payment_verified', { amount: 12, currency: 'USD' })), /TELEMETRY_VERIFIED_TYPE_REQUIRES_PROVIDER/);
  assert.throws(() => sink.record({ ...ev('funnel_view'), ip: '203.0.113.9' }), /TELEMETRY_FIELD_REJECTED/);
  assert.equal(sink.metrics({ now: NOW }).gross_revenue, 0);
  // yalniz dogrulayici olan havuzda (gelecekteki gercek adaptor) dogrulanmis gelir sayilir; mock tutar yine ayri kalir
  const v = new F.MemorySink({ verifier: () => true }); v.record(ev('checkout_completed', { amount: 12, currency: 'USD' }));
  v.record(ev('payment_verified', { source: 'provider_verified', amount: 12, currency: 'USD', attributionConfidence: 'medium' })); v.record(ev('refund', { source: 'provider_verified', amount: 12, currency: 'USD', attributionConfidence: 'medium' }));
  const mv = v.metrics({ now: NOW }); assert.equal(mv.gross_revenue, 12); assert.equal(mv.net_revenue, 0); assert.equal(mv.refund_count, 1); assert.equal(mv.mock_gross_amount, 12); assert.equal(mv.revenue_status, 'provider_verified'); assert.equal(mv.attribution_confidence, 'medium');
});

test('landing: taslak, genel hedef yok -> connection required; e-posta toplama yok; metin Ingilizce ve iddia kurallarina uygun', () => {
  const s = P.loadSource('ai-content-os', '1.0.0'); const st = F.landingStatus(s.landing);
  assert.equal(st.ok, true, st.problems.join(',')); assert.equal(st.state, 'draft'); assert.equal(st.publicUrl, null); assert.equal(st.connection, 'connection_required');
  assert.equal(st.message, 'Connection required; no public deployment exists'); assert.equal(st.experiments, 3); assert.equal(st.leadCapture, 'none'); assert.equal(st.emailProvider, 'not_connected'); assert.equal(st.consentCopyPending, true);
  assert.ok(F.landingStatus({ ...s.landing, leadMagnet: { ...s.landing.leadMagnet, capture: 'email' } }).problems.includes('LANDING_CAPTURE_NOT_ALLOWED'));
  assert.ok(F.landingStatus({ ...s.landing, state: 'live' }).problems.includes('LANDING_STATE_INVALID'));
  assert.ok(F.landingStatus({ ...s.landing, experiments: s.landing.experiments.slice(0, 2) }).problems.includes('LANDING_EXPERIMENTS_MISSING'));
  assert.ok(F.landingStatus({ ...s.landing, sections: [{ id: 'h', headline: 'Earn $900 a week', body: 'Guaranteed.' }] }).problems.includes('LANDING_PROHIBITED_CLAIM'));
  assert.ok(F.landingStatus({ ...s.landing, publicTarget: 'http://localhost:3000' }).problems.length > 0);
  assert.equal(F.landingStatus({ ...s.landing, publicTarget: 'https://shop.example.com/p' }).publicUrl, null, 'yayinlanmamis landing URL gostermez');
  const C = require('../services/revenue/claims'); assert.equal(C.check(s.leadMagnet).safe, true); assert.match(s.leadMagnet, /^# Before You Publish/);
  assert.doesNotMatch(JSON.stringify(s.landing), /https?:\/\//);
});

test('kaynak: ag, analitik saglayici, DB/tablo, dosya yazimi veya alt surec yok; test boyunca ag cagrisi 0', () => {
  const code = fs.readFileSync(path.join(__dirname, '..', 'services', 'revenue', 'funnel.js'), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(code, /fetch\(|sendBeacon|XMLHttpRequest|child_process|process\.env|CREATE TABLE|INSERT INTO|writeFile|appendFile|require\(['"](\.\.\/core\/(db|llm|agent|tools)|node:sqlite|http|https|net|fs)['"]\)|google-analytics|plausible|segment\.|mixpanel/i);
  assert.equal(netCalls, 0);
});
