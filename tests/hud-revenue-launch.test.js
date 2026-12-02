// Revenue Engine v1 HUD: Revenue Launch yuzeyi. Statik + yerel HUD sunucusu (gecici DB, gecici calisma alani). Yalniz GET.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const http = require('http');

const HUD = path.join(__dirname, '..', 'apps', 'hud');
const PAGE = fs.readFileSync(path.join(HUD, 'revenue-launch.html'), 'utf8'); const JS = PAGE.slice(PAGE.lastIndexOf('<script>'));
const ROUTES = fs.readFileSync(path.join(__dirname, '..', 'services', 'hud', 'routes-revenue.js'), 'utf8');
const I = require('../apps/hud/assets/hud-i18n.js');
const P = require('../services/revenue/package');

test('sayfa: uc banner, yasak eylem kontrolu yok, yalniz GET; tek dugme devre disi ve aciklamali', () => {
  for (const b of ['Mock only', 'No real payment', 'Human approval required']) assert.match(PAGE, new RegExp('<span class="banner">' + b + '</span>'));
  assert.match(PAGE, /Launch-ready, not revenue-active\. Nothing is listed, sold or published\./);
  assert.doesNotMatch(PAGE, /Pay now|Create account|Connect OAuth|Sign in with|credit card|Start KYC|Publish product|Send e-?mail|Send DM|Post now|Launch ads|Enable trad|Enable TTS|Enable video|Payment confirmed|Buy now|Checkout now/i);
  assert.doesNotMatch(PAGE, /<form|<input|<textarea|type="password"|type="submit"/i, 'form veya giris alani yok');
  assert.doesNotMatch(JS, /method\s*:|POST|PUT|DELETE|PATCH|sendBeacon|XMLHttpRequest|WebSocket|localStorage\.setItem|window\.open|location\.(href|assign|replace)|https?:\/\//, 'yalniz GET; dis adres yok');
  const urls = [...PAGE.matchAll(/(?:fetch|get)\('([^']+)'\)|data-src="([^"]+)"/g)].map(m => m[1] || m[2]);
  assert.deepEqual([...new Set(urls)].sort(), ['/api/content-preflight/status', '/api/revenue-launch/connections', '/api/revenue-launch/drafts', '/api/revenue-launch/manifest', '/api/revenue-launch/status']);
  const buttons = [...PAGE.matchAll(/<button[^>]*>/g)].map(m => m[0]); assert.equal(buttons.length, 1);
  assert.match(buttons[0], /id="reqListing" disabled aria-disabled="true" aria-describedby="reqWhy"/); assert.doesNotMatch(JS, /reqListing'\)\.(onclick|addEventListener|disabled\s*=\s*false)/);
  assert.match(JS, /'Disabled: the listing target is not resolved\. Connect a sales platform and complete the human steps first\.'/);
  const loadFn = JS.slice(JS.indexOf('async function load()')); assert.match(loadFn, /r\.status===404/); assert.match(loadFn, /'Revenue Launch activates after the next Mergen restart\.'/);
  // ayrinti uclari yalniz kullanici actiginda okunur
  assert.match(loadFn, /addEventListener\('toggle',\(\)=>\{ if\(d\.open\) open\(d\); \}\)/); assert.doesNotMatch(loadFn, /revenue-launch\/(manifest|drafts|connections)/);
  assert.match(PAGE, /body\{[^}]*overflow-x:hidden\}/); assert.match(PAGE, /\.card\{[^}]*min-width:0;overflow:hidden;overflow-wrap:anywhere\}/); assert.match(PAGE, /\.en\{direction:ltr;text-align:left;unicode-bidi:isolate\}/);
});

test('i18n: sayfadaki her anahtar 12 dilde dolu; cekirdek guvenlik metinleri Turkce ve Arapca; RTL', () => {
  const keys = new Set([...JS.matchAll(/T\('([^']+)'\)/g)].map(m => m[1]).concat([...JS.matchAll(/badge\('[a-z]+',(?:[^,)]*\?)?'([^']+)'(?::'([^']+)')?\)/g)].flatMap(m => [m[1], m[2]].filter(Boolean)))
    .concat(['Revenue Launch', 'Launch-ready, not revenue-active. Nothing is listed, sold or published.', 'Mock only', 'No real payment', 'Human approval required', 'Trend Radar active', 'Trend Radar paused', 'Passed', 'Failed', 'Done', 'Open', 'Disabled', 'Not connected']));
  assert.ok(keys.size >= 40);
  for (const k of keys) { const row = I.ROWS.find(r => r[0] === k); assert.ok(row && row.length === 12 && row.every(Boolean), k); }
  assert.equal(I.t('Mock only', 'tr'), 'Yalnız simülasyon'); assert.equal(I.t('No real payment', 'ar'), 'لا دفع حقيقي'); assert.equal(I.t('Human approval required', 'tr'), 'İnsan onayı gerekli');
  assert.equal(I.t('Not verified', 'ar'), 'غير مؤكد'); assert.equal(I.t('Video narration, export and publish blocked', 'tr'), 'Video seslendirme, dışa aktarma ve yayın engelli'); assert.equal(I.dir('ar'), 'rtl');
});

test('route modulu: yalniz GET; yazma, onay, ag veya DB yolu yok; hud-server kaydi', () => {
  const methods = [...ROUTES.matchAll(/\.add\('([A-Z]+)'/g)].map(m => m[1]); assert.equal(methods.length, 6); assert.ok(methods.every(m => m === 'GET'));
  assert.doesNotMatch(ROUTES.replace(/^\s*\/\/.*$/gm, ''), /requestApproval|body\(\)|fetch\(|core\/db|writeFile|child_process|process\.env/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'services', 'hud-server.js'), 'utf8'), /ROUTE_MODULES = \[[^\]]*'revenue'/);
  assert.match(fs.readFileSync(path.join(HUD, 'products.html'), 'utf8'), /<a href="\/launch">Revenue Launch<\/a>/);
});

test('yerel HUD sunucusu: GET uclari dogru durumu verir; POST yolu yok; hicbir yazim, onay istegi veya ag cagrisi olmaz', async () => {
  const asked = []; let net = 0; const prevFetch = global.fetch; global.fetch = async (...a) => { net++; return prevFetch(...a); };
  const HUDServer = require('../services/hud-server');
  const hud = new HUDServer({ eventBus: bus(), agent: { requestApproval(...a) { asked.push(a); return { id: 1 }; } }, services: {}, port: 0 });
  hud.start(); await new Promise(r => hud.server.on('listening', r)); const port = hud.server.address().port;
  const req = (method, p, body) => new Promise(res => { const r = http.request({ host: '127.0.0.1', port, path: p, method, headers: { host: '127.0.0.1:' + port, 'content-type': 'application/json' } }, x => { let d = ''; x.on('data', c => d += c); x.on('end', () => res({ code: x.statusCode, d })); }); if (body) r.write(JSON.stringify(body)); r.end(); });
  const { db } = require('../services/core/db'); const tables = () => db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE type='table'").get().n; const rows = t => db.prepare('SELECT COUNT(*) n FROM ' + t).get().n;
  const before = { tables: tables(), approvals: rows('approvals'), audit: rows('audit'), delivery: fs.existsSync(P.deliveryRoot()) };
  try {
    const page = await req('GET', '/launch'); assert.equal(page.code, 200); assert.match(page.d, /Revenue Launch/);
    const s = JSON.parse((await req('GET', '/api/revenue-launch/status')).d);
    assert.equal(s.readiness, 'launch_ready_not_revenue_active'); assert.equal(s.revenueActive, false);
    assert.equal(s.product.title, 'The Solo Creator AI Content OS'); assert.equal(s.product.priceRecommendation, 12); assert.equal(s.product.listingStatus, 'draft'); assert.equal(s.product.sourceLabel, 'local_draft');
    assert.equal(s.qualityGate.pass, true); assert.deepEqual(s.qualityGate.failed, []); assert.equal(s.package.writtenToDisk, false); assert.equal(s.package.files, 10);
    assert.equal(s.provider.state, 'not_connected'); assert.equal(s.provider.realAdapterInstalled, false); assert.equal(s.provider.publicCheckoutUrl, null);
    assert.equal(s.listingApproval.canRequest, false); assert.equal(s.listingApproval.reasonCode, 'LISTING_TARGET_UNRESOLVED'); assert.ok(s.listingApproval.unresolved.includes('LISTING_PROVIDER_NOT_CONNECTED')); assert.equal(s.listingApproval.pendingApprovals, 0);
    assert.equal(s.funnel.connection, 'connection_required'); assert.equal(s.funnel.publicUrl, null); assert.equal(s.funnel.leadCapture, 'none');
    assert.equal(s.revenue.gross_revenue, 0); assert.equal(s.revenue.revenue_status, 'not_verified'); assert.equal(s.revenue.verified_payment_events, 0); assert.equal(s.revenue.mock_checkout_completed, 0); assert.equal(s.revenue.data_source, 'mock');
    assert.equal(s.distribution.total, 20); assert.equal(s.distribution.autoPublish, false); assert.equal(s.humanSteps.length, 8);
    assert.deepEqual(s.checklist.filter(c => c.done).map(c => c.id), ['package', 'drafts']); assert.ok(s.checklist.filter(c => !c.done).every(c => c.who === 'you'));
    assert.deepEqual(s.policy, { edgeTts: 'disabled', kokoro: 'preview_only', videoNarration: 'blocked', videoExport: 'blocked', videoPublish: 'blocked', video: 'deferred', videoReason: 'CONTENT_NARRATION_PROVIDER_REQUIRED', trendRadar: 'see /api/content-preflight/status' });
    assert.doesNotMatch(JSON.stringify(s), /https?:\/\//);
    const m = JSON.parse((await req('GET', '/api/revenue-launch/manifest')).d); assert.equal(m.writtenToDisk, false); assert.equal(m.manifest.files.length, 10); assert.equal(m.manifest.quality.pass, true);
    const d = JSON.parse((await req('GET', '/api/revenue-launch/drafts')).d); assert.equal(d.ok, true); assert.equal(d.drafts.length, 20); assert.ok(d.drafts.every(x => x.status === 'manual_review_required' && x.autoPublish === false));
    const g = JSON.parse((await req('GET', '/api/revenue-launch/connections')).d); assert.equal(g.items.length, 8); assert.equal(g.startsOAuth, false);
    const mk = JSON.parse((await req('GET', '/api/revenue-launch/marketing')).d); assert.equal(mk.marketing.headlines.length, 3); assert.equal(mk.marketing.ctas.length, 3); assert.equal(mk.marketing.benefits.length, 5); assert.equal(mk.status, 'draft');
    for (const p of ['/api/revenue-launch/status', '/api/revenue-launch/listing', '/api/revenue-launch/checkout', '/api/revenue-launch/publish', '/api/revenue-launch/approve', '/api/revenue-launch/drafts', '/launch'])
      for (const method of ['POST', 'PUT', 'DELETE']) { const r = await req(method, p, { x: 1 }); assert.notEqual(r.code, 200, method + ' ' + p); }
    assert.deepEqual({ tables: tables(), approvals: rows('approvals'), audit: rows('audit'), delivery: fs.existsSync(P.deliveryRoot()) }, before, 'GET ve reddedilen yazma istekleri hicbir sey degistirmez');
    assert.equal(asked.length, 0); assert.equal(net, 0);
  } finally { hud.stop ? hud.stop() : hud.server.close(); global.fetch = prevFetch; }
});
