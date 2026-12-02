// Revenue Engine v1: dagitim taslaklari + baglanti rehberi. Yalniz taslak/salt-okunur; ag yasak.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const D = require('../services/revenue/distribution');
const W = require('../services/revenue/connections');
const C = require('../services/revenue/claims');

let netCalls = 0; const prevFetch = global.fetch; global.fetch = async (...a) => { netCalls++; return prevFetch(...a); };
const doc = () => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'revenue', 'ai-content-os', '1.0.0', 'distribution.json'), 'utf8'));
const code = f => fs.readFileSync(path.join(__dirname, '..', 'services', 'revenue', f), 'utf8').replace(/^\s*\/\/.*$/gm, '');

test('taslak sayilari: X 5, LinkedIn 3, Reddit 3, YouTube Community 3, Instagram/TikTok 3 aciklama + 3 brief; her turden en az 3', () => {
  const r = D.load('ai-content-os', '1.0.0'); assert.equal(r.ok, true, r.problems.join(','));
  assert.equal(r.total, 20); assert.deepEqual(r.counts, { x: 5, linkedin: 3, reddit: 3, youtube_community: 3, instagram_tiktok: 6 });
  const ig = r.drafts.filter(d => d.platform === 'instagram_tiktok'); assert.equal(ig.filter(d => d.format === 'caption').length, 3); assert.equal(ig.filter(d => /brief$/.test(d.format)).length, 3);
  for (const t of ['announcement', 'educational', 'problem_insight', 'soft_cta']) assert.ok(r.byType[t] >= 3, t);
  assert.equal(r.draftsOnly, true); assert.equal(r.autoPublish, false);
});

test('her taslak: zorunlu alanlar, Ingilizce, elle inceleme, otomatik yayin yok, surum etiketi, guvenli baglanti yer tutucusu', () => {
  for (const d of D.load('ai-content-os', '1.0.0').drafts) {
    for (const k of ['platform', 'targetAudience', 'hook', 'body', 'disclosureRequirement', 'claimSafety', 'status', 'productId', 'productVersion']) assert.ok(d[k] != null && d[k] !== '', d.id + ':' + k);
    assert.equal(d.status, 'manual_review_required'); assert.equal(d.autoPublish, false); assert.equal(d.productId, 'ai-content-os'); assert.equal(d.productVersion, '1.0.0'); assert.equal(d.language, 'en');
    assert.equal(d.claimSafety.safe, true, d.id + ' ' + d.claimSafety.findings.join(','));
    const text = [d.hook, d.body, d.cta].join(' '); assert.equal(C.english(text).ok, true, d.id); assert.doesNotMatch(text, /https?:\/\/|@[a-z0-9_]{2,}|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/i, d.id);
    if (d.cta) { assert.equal(d.linkPlaceholder, '[LINK: add after the listing is approved]'); assert.match(d.disclosureRequirement, /own paid product/); } else assert.equal(d.linkPlaceholder, null);
    assert.match(d.reviewNote, /first-person statement is true/);
    if (d.platform === 'x') assert.ok(text.length <= 280, d.id + ' ' + text.length);
  }
});

test('reddedilenler: yasak iddia, spam/etkilesim tuzagi, toplu DM, sahte kitlik, kisisel veri, baglanti, Ingilizce olmayan metin, eksik sayi', () => {
  const base = doc(); const withDraft = extra => D.validate({ ...base, drafts: [...base.drafts.slice(1), { ...base.drafts[0], ...extra }] });
  for (const [body, code] of [['You will earn $900 a week with this routine and the pack.', 'income_guarantee'], ['Your posts will go viral with this one routine for you.', 'performance_guarantee'], ['Trusted by 5,000 creators and it is the best for you.', 'fake_social_proof'],
    ['Only 3 copies left, act now and get the pack for you.', 'fake_scarcity'], ['Comment YES below and I will send the pack to you.', 'engagement_bait'], ['DM me and I will send you the link to the pack.', 'mass_dm'], ['Tag 3 friends and follow for more of the posts.', 'engagement_bait'],
    ['Put the link in the first comment to avoid the spam filter for it.', 'platform_bypass'], ['Write to me at seller@example.com and get the pack for you.', 'personal_data_or_link'], ['See https://example.com/pack and get the pack for you.', 'personal_data_or_link'],
    ['Bu paket içerik üretimi için hazırlanmış bir rehberdir ve çok faydalıdır.', 'not_english']]) {
    const r = withDraft({ body }); assert.equal(r.ok, false, body); assert.ok(r.problems.some(p => p.includes(code)), code + ' <- ' + r.problems.join(','));
  }
  assert.ok(withDraft({ cta: 'Details:', disclosure: 'none' }).problems.some(p => p.includes('cta_without_disclosure')));
  assert.ok(withDraft({ body: 'The loop is a method you can repeat. '.repeat(12) }).problems.some(p => p.includes('too_long')));
  assert.ok(D.validate({ ...base, drafts: base.drafts.filter(d => d.platform !== 'reddit') }).problems.includes('DISTRIBUTION_COUNT:reddit'));
  assert.ok(D.validate({ ...base, drafts: base.drafts.filter(d => d.type !== 'announcement') }).problems.includes('DISTRIBUTION_TYPE_COUNT:announcement'));
  assert.ok(D.validate({ ...base, linkPlaceholder: 'https://shop.example.com/p' }).problems.includes('DISTRIBUTION_LINK_PLACEHOLDER_INVALID'));
  assert.ok(D.validate({ ...base, drafts: [...base.drafts, base.drafts[0]] }).problems.includes('DISTRIBUTION_DUPLICATE_ID'));
});

test('dagitim modulu: yayin, DM, e-posta, API, tarayici, zamanlama veya yazma yolu yok; surumlu kaynak altinda durur', () => {
  const src = code('distribution.js');
  assert.doesNotMatch(src, /fetch\(|https?:\/\/[a-z]|child_process|playwright|puppeteer|process\.env|requestApproval|writeFile|appendFile|INSERT INTO|social_drafts|schedule|sendMail|smtp|telegram|slack|publish\(|\.post\(/i);
  assert.deepEqual(Object.keys(D).sort(), ['LIMITS', 'PLATFORMS', 'TYPES', 'load', 'normalize', 'validate']);
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'revenue', 'ai-content-os', '1.0.0', 'distribution.json')));
  assert.equal(netCalls, 0);
});

test('baglanti rehberi: sekiz entegrasyon oncelik sirasinda; her biri icin zorunlu alanlar; durumlar bagli degil', () => {
  const g = W.guide();
  assert.deepEqual(g.items.map(i => i.id), ['sales_platform', 'listing_provider', 'funnel_hosting', 'youtube_google', 'email_provider', 'affiliate_programs', 'social_platforms', 'exchange_readonly']);
  assert.deepEqual(g.items.map(i => i.priority), [1, 2, 3, 4, 5, 6, 7, 8]);
  for (const i of g.items) {
    for (const k of ['why', 'risk', 'title']) assert.ok(typeof i[k] === 'string' && i[k].length > 10, i.id + ':' + k);
    for (const k of ['mergenPrepares', 'userOnly', 'scopes', 'afterConnection', 'dataShared', 'revoke']) assert.ok(Array.isArray(i[k]) && i[k].length >= 1 && i[k].every(x => typeof x === 'string' && x), i.id + ':' + k);
    assert.ok(['not_connected', 'disabled'].includes(i.state), i.id);
  }
  assert.equal(g.items.find(i => i.id === 'exchange_readonly').state, 'disabled');
  for (const u of ['Passwords', 'CAPTCHA', 'SMS / two-factor codes', 'Identity verification (KYC)', 'Payment, payout and bank details', 'Tax information', 'Accepting legal agreements']) assert.ok(g.userOnlyAlways.includes(u), u);
  assert.equal(g.shortestPath.length, 8); assert.ok(g.shortestPath.every(s => s.who === 'you'));
  assert.match(g.note, /No timeline or income outcome is promised/);
});

test('baglanti rehberi: OAuth baslatmaz, tarayici acmaz, kimlik bilgisi saklamaz, dis istek yapmaz; URL veya gizli deger icermez', () => {
  const g = W.guide(); assert.equal(g.localOnly, true); assert.equal(g.readOnly, true); assert.equal(g.startsOAuth, false); assert.equal(g.opensBrowser, false); assert.equal(g.storesCredentials, false); assert.equal(g.externalRequests, false);
  const all = JSON.stringify(g); assert.doesNotMatch(all, /https?:\/\/|oauth2?\/|client_id|client_secret|redirect_uri/i); assert.equal(C.secrets(all).length, 0); assert.equal(C.claims(all).length, 0);
  const src = code('connections.js');
  assert.doesNotMatch(src, /fetch\(|require\(|child_process|process\.env|window\.|writeFile|localStorage|INSERT INTO/);
  g.items[0].state = 'connected_readonly'; assert.equal(W.guide().items[0].state, 'not_connected', 'rehber verisi disaridan degistirilemez');
  assert.equal(netCalls, 0);
});
