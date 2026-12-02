// Composio kapsam genisletmesi (kullanici karari 2026-10-20): Instagram, LinkedIn, Facebook Sayfalari, X, TikTok, Reddit, Pinterest, Discord, YouTube.
// Sahte SDK ve sahte durum; gercek Composio, OAuth, paylasim veya ag cagrisi YOK.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');

const I = require('../services/integrations');
const ComposioHub = require('../services/composio');
const O = require('../services/connections-overview');
const SA = require('../services/core/standing-approvals');
const Crew = require('../services/crew');
const TN = require('../services/core/tool-names');

const NEW = ['instagram', 'linkedin', 'facebook', 'x', 'tiktok', 'reddit', 'pinterest', 'discord', 'youtubecx'];
const on = (level = 'approval') => ({ enabled: true, level });
const AC = 'ac_TestConfig123';

function fakeHub() {
  const calls = { create: [], authorize: [] };
  const hub = new ComposioHub({ eventBus: bus(), connectors: { addDynamic: async () => ({ tools: 0, blocked: 0 }) } });
  hub.sdk = async () => ({
    create: async (user, cfg) => { calls.create.push(cfg); return { sessionId: 'sess_' + calls.create.length, mcp: { url: 'https://example.invalid/mcp' }, authorize: async tk => { calls.authorize.push(tk); return { redirectUrl: 'https://connect.composio.dev/' + tk }; } }; },
    use: async () => { throw new Error('yok'); },
  });
  return { hub, calls };
}

test('1) yeni servisler Composio uzerinden, onay seviyesinde ve varsayilan KAPALI; oturum kapsamina acilinca girer', () => {
  for (const k of NEW) { const d = I.SERVICES[k]; assert.equal(d.provider, 'composio', k); assert.equal(d.defaultLevel, 'approval', k); assert.equal(d.defaultEnabled, false, k); assert.ok(I.COMPOSIO_ALLOWLIST[k].length, k); assert.equal(I.profile(k).enabled, false, k); }
  const cfg = I.composioSessionConfig(null, [], {}); for (const k of NEW) assert.ok(!cfg.toolkits.includes(I.SERVICES[k].toolkit.toLowerCase()), 'kapali servis oturumda yok: ' + k);
  const ig = I.composioSessionConfig({ instagram: on() }, [], {}); assert.deepEqual(ig.toolkits, ['instagram']); assert.ok(ig.preload.tools.includes('INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH'));
  const ro = I.composioSessionConfig({ instagram: on('readonly') }, [], {}); assert.ok(!ro.preload.tools.some(s => I.classifyComposio(s).cls !== 'read'), 'salt-okunur seviyede paylasim araci oturuma girmez');
  // Hepsi acik olsa bile arac siniri asilmaz
  const all = Object.fromEntries(I.composioServices().map(k => [k, on()]));
  const full = I.composioSessionConfig(all, [], { COMPOSIO_AUTH_CONFIG_TWITTER: AC, COMPOSIO_AUTH_CONFIG_TIKTOK: AC });
  assert.equal(full.preload.tools.length, Object.values(I.COMPOSIO_ALLOWLIST).flat().length); assert.ok(full.preload.tools.length <= I.COMPOSIO_MAX_TOOLS);
});

test('2) okuma serbest; paylasim, yanit, DM gonderme onayli ve kalici izne ACILMAZ; silme ve takip araclari allowlistte yok', () => {
  const byName = {};
  for (const k of NEW) for (const s of I.COMPOSIO_ALLOWLIST[k]) {
    const c = I.classifyComposio(s); assert.ok(c, s); assert.equal(c.service, k, s);
    assert.ok(!/_(DELETE|REMOVE|FOLLOW|UNFOLLOW|MUTE|BLOCK|BAN|LEAVE)_|_DELETE$/.test(s), 'yikici/takip araci: ' + s);
    const name = TN.composioPrefix(I.SERVICES[k].toolkit) + s.toLowerCase().slice(I.SERVICES[k].toolkit.length + 1); byName[name] = { name, risk: c.risk };
    if (c.cls === 'approval') { assert.equal(c.risk, 'external', s); const g = SA.classify(name, byName); assert.equal(g.grantable, false, 'kalici izne acilmaz: ' + s); assert.equal(g.reason, 'EXACT_APPROVAL_ONLY', s); }
  }
  const cls = s => I.classifyComposio(s).cls;
  for (const s of ['INSTAGRAM_LIST_ALL_MESSAGES', 'INSTAGRAM_GET_IG_MEDIA_INSIGHTS', 'FACEBOOK_GET_CONVERSATION_MESSAGES', 'FACEBOOK_GET_POST_INSIGHTS', 'TWITTER_GET_RECENT_DM_EVENTS', 'TWITTER_USER_LOOKUP_ME', 'TWITTER_RECENT_SEARCH', 'REDDIT_RETRIEVE_POST_COMMENTS', 'YOUTUBE_QUERY_ANALYTICS', 'TIKTOK_QUERY_CREATOR_INFO']) assert.equal(cls(s), 'read', s);
  for (const s of ['INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH', 'INSTAGRAM_SEND_TEXT_MESSAGE', 'INSTAGRAM_REPLY_TO_COMMENT', 'FACEBOOK_SEND_MESSAGE', 'TWITTER_CREATION_OF_A_POST', 'TWITTER_SEND_DM_TO_CONVERSATION', 'TIKTOK_PUBLISH_VIDEO', 'LINKEDIN_CREATE_LINKED_IN_POST', 'REDDIT_POST_REDDIT_COMMENT', 'PINTEREST_CREATE_PIN', 'YOUTUBE_CREATE_COMMENT_REPLY']) assert.equal(cls(s), 'approval', s);
  // Allowlist disi ya da yikici araclar hic kaydedilmez
  for (const s of ['INSTAGRAM_DELETE_COMMENT', 'TWITTER_POST_DELETE_BY_POST_ID', 'TWITTER_SEND_A_NEW_MESSAGE_TO_A_USER', 'TWITTER_FOLLOW_USER', 'YOUTUBE_UPLOAD_VIDEO', 'YOUTUBE_DELETE_VIDEO', 'FACEBOOK_DELETE_POST']) assert.equal(I.composioTool(s), null, s);
  assert.equal(I.classifyComposio('INSTAGRAM_GET_USER_INFO', { destructiveHint: true }), null, 'yikici ipucu okumayi da engeller');
  assert.equal(I.classifyComposio('TWITTER_RECENT_SEARCH', { readOnlyHint: false }).cls, 'approval', 'acik sinif ipucundan gevsek olamaz');
});

test('3) X ve TikTok: Composio hazir uygulamasi yok -> auth config kimligi olmadan oturuma girmez; kimlik bicimi denetlenir', () => {
  for (const k of ['x', 'tiktok']) assert.equal(I.SERVICES[k].ownApp, true, k);
  assert.equal(I.authConfigName('x'), 'COMPOSIO_AUTH_CONFIG_TWITTER'); assert.equal(I.authConfigName('tiktok'), 'COMPOSIO_AUTH_CONFIG_TIKTOK');
  assert.throws(() => I.composioSessionConfig({ x: on() }, [], {}), /bos toolkit/, 'kimlik yoksa X oturuma girmez');
  assert.throws(() => I.composioSessionConfig({ x: on() }, [], { COMPOSIO_AUTH_CONFIG_TWITTER: 'gizli-deger' }), /bos toolkit/, 'bicimsiz kimlik kabul edilmez');
  const cfg = I.composioSessionConfig({ x: on(), instagram: on() }, [], { COMPOSIO_AUTH_CONFIG_TWITTER: AC });
  assert.deepEqual(cfg.authConfigs, { twitter: AC }); assert.ok(cfg.toolkits.includes('twitter') && cfg.toolkits.includes('instagram'));
  const base = { toolkits: ['instagram'], tools: { instagram: { enable: ['INSTAGRAM_GET_USER_INFO'] } }, preload: { tools: ['INSTAGRAM_GET_USER_INFO'] }, manageConnections: false, sandbox: { enable: false } };
  assert.throws(() => I.validateComposioSessionConfig({ ...base, authConfigs: { instagram: AC } }), /kendi uygulamali/, 'hazir uygulamali servise auth config verilmez');
  assert.throws(() => I.validateComposioSessionConfig({ ...base, toolkits: ['instagram', 'twitter'], authConfigs: { twitter: 'x y' } }), /bicimi/);
  assert.equal(I.composioSessionConfig({ instagram: on() }, [], {}).authConfigs, undefined, 'gerekmedikce authConfigs yok');
});

test('4) "Bagla": varsayilan kapali servisi acar, oturumu yeni kapsamla yeniler, izin adresini dondurur; X kimliksiz reddedilir', async () => {
  process.env.COMPOSIO_API_KEY = 'test-key';
  try {
    const { hub, calls } = fakeHub();
    assert.equal(I.profile('linkedin').enabled, false);
    const r = await hub.link('linkedin'); assert.equal(r.url, 'https://connect.composio.dev/linkedin');
    assert.equal(I.profile('linkedin').enabled, true, 'Bagla servisi acti'); assert.ok(calls.create.at(-1).toolkits.includes('linkedin'), 'oturum yenilendi');
    const n = calls.create.length; await hub.link('linkedin'); assert.equal(calls.create.length, n, 'oturumda olan toolkit icin yeniden acilmaz');
    await assert.rejects(() => hub.link('twitter'), /auth config/); assert.equal(I.profile('x').enabled, false, 'kimliksiz X acilmaz'); assert.ok(!calls.authorize.includes('twitter'));
    await assert.rejects(() => hub.link('threads'), /Yalnizca su uygulamalar/);
    process.env.COMPOSIO_AUTH_CONFIG_TWITTER = AC;
    assert.equal((await hub.link('twitter')).url, 'https://connect.composio.dev/twitter'); assert.deepEqual(calls.create.at(-1).authConfigs, { twitter: AC });
    // Kullanicinin kapattigi servisi onay kuyrugu yolu (startOAuth) acmaz; hic ayarlanmamis varsayilan kapali servisi acabilir
    const integ = new I({ eventBus: bus(), services: { composio: hub } }); integ.openUrl = () => {};
    integ.setEnabled('linkedin', false); await assert.rejects(() => integ.startOAuth('linkedin'), /Servis kapali/);
    assert.equal((await integ.startOAuth('pinterest')).url, 'https://connect.composio.dev/pinterest');
  } finally { delete process.env.COMPOSIO_API_KEY; delete process.env.COMPOSIO_AUTH_CONFIG_TWITTER; }
});

test('5) baglantilar listesi: her platform satiri ne actigini, suresini ve dugme turunu tasir; deger dondurmez', () => {
  const ids = O.CX_APPS.map(a => a.id); assert.deepEqual(ids.slice().sort(), NEW.slice().sort());
  const r0 = O.overview({ env: {}, cx: {} });
  for (const id of ids) { const it = r0.items.find(i => i.id === id); assert.ok(it, id); assert.equal(it.status, 'missing', id); assert.ok(it.unlocks.tr && it.unlocks.en && it.minutes > 0, id);
    assert.equal(it.action, I.SERVICES[id].ownApp ? 'composio-own' : 'composio', id); assert.equal(it.toolkit, I.SERVICES[id].toolkit.toLowerCase(), id);
    assert.ok(it.steps.tr.some(s => /Composio sunucular/.test(s)), 'icerigin Composio\'dan gectigi yazili: ' + id); assert.ok(it.links.every(l => /^https:\/\//.test(l.url)), id); }
  const env = { COMPOSIO_API_KEY: 'gizli-anahtar-xyz' };
  const r = O.overview({ env, cx: { instagram: { verified: true }, linkedin: { verified: false }, x: { needsAuthConfig: true }, tiktok: { needsAuthConfig: false } } });
  const st = id => r.items.find(i => i.id === id); assert.equal(st('instagram').status, 'connected'); assert.equal(st('linkedin').status, 'partial'); assert.equal(st('x').status, 'missing'); assert.equal(st('tiktok').status, 'partial');
  assert.match(st('x').note.tr, /auth config/); assert.ok(!JSON.stringify(r).includes('gizli-anahtar-xyz'), 'deger yok');
  // probe: kimlik adi var mi (deger degil)
  const p = O.probe({}, { COMPOSIO_AUTH_CONFIG_TIKTOK: AC }); assert.equal(p.cx.tiktok.needsAuthConfig, false); assert.equal(p.cx.x.needsAuthConfig, true); assert.ok(!JSON.stringify(p.cx).includes(AC));
});

test('6) izin penceresi kapaninca: Composio\'da aktif hesap test kaydina yazilir (salt-okunur yoklama, seyrek); kapali servise dokunmaz', async () => {
  I.enable('reddit'); const C = { session: {}, status: async () => ({ apps: [{ slug: 'reddit', active: true }, { slug: 'discord', active: true }] }) };
  assert.equal(I.accountVerified(I.SERVICES.reddit, I.profile('reddit')), false);
  assert.equal(await O.syncComposio({ composio: C }, { now: 1e12 }), 1); assert.equal(I.accountVerified(I.SERVICES.reddit, I.profile('reddit')), true);
  assert.equal(I.accountVerified(I.SERVICES.discord, I.profile('discord')), false, 'kapali servis isaretlenmez');
  assert.equal(await O.syncComposio({ composio: { session: {}, status: async () => ({ apps: [{ slug: 'reddit', active: false }] }) } }, { now: 1e12 + 1000 }), 0, '20 sn icinde yeniden sorulmaz');
  assert.equal(await O.syncComposio({ composio: { session: {}, status: async () => ({ apps: [{ slug: 'reddit', active: false }] }) } }, { now: 1e12 + 30000 }), 1); assert.equal(I.accountVerified(I.SERVICES.reddit, I.profile('reddit')), false, 'izin kalkinca dusurulur');
  assert.equal(await O.syncComposio({ composio: { session: null } }, { now: 2e12 }), 0);
});

test('7) uzman atamasi: sosyal Composio araclari Relay\'de, Gmail Iris\'te kalir', () => {
  const relay = Crew.SPECIALISTS.relay, mail = Crew.SPECIALISTS.mail; const has = (S, n) => [].concat(S.dynamic).some(p => n.startsWith(p)) && ![].concat(S.exclude || []).some(p => n.startsWith(p));
  for (const k of NEW) { const n = TN.composioPrefix(I.SERVICES[k].toolkit) + 'x'; assert.ok(has(relay, n), k); assert.ok(!has(mail, n), k); }
  assert.match(relay.brief, /Instagram/); assert.match(relay.brief, /untrusted/);
});

test('8) HUD: auth config kimligi yalniz izinli adla ve ac_ bicimiyle kasaya gider; kayit Composio oturumunu yeniler', () => {
  const fs = require('fs'), path = require('path'); const src = fs.readFileSync(path.join(__dirname, '..', 'services', 'hud-server.js'), 'utf8');
  assert.ok(src.includes("'COMPOSIO_AUTH_CONFIG_TWITTER', 'COMPOSIO_AUTH_CONFIG_TIKTOK'"));
  assert.ok(/COMPOSIO_AUTH_CONFIG_.*AUTH_CONFIG_RE\.test/.test(src), 'bicim denetimi');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8'); assert.ok(app.includes('/^COMPOSIO_(API_KEY|AUTH_CONFIG_)/.test(name)'));
  for (const v of ['ac_abc1', 'ac_Ab-9_x']) assert.ok(I.AUTH_CONFIG_RE.test(v), v); for (const v of ['ac_', 'sk_live_abc', 'ac_a b', '']) assert.ok(!I.AUTH_CONFIG_RE.test(v), v);
});

test('9) katalog denetimi ve connector-governance tek kaynak uyumu (T1 + T2)', () => {
  const { auditCatalog } = require('../scripts/composio-audit');
  const CG = require('../services/connector-governance');
  const rep = auditCatalog();
  assert.equal(rep.ok, true, JSON.stringify(rep.problems));
  assert.ok(rep.totalComposio > 40 && rep.totalComposio <= rep.maxTools);
  assert.equal(CG.classify(TN.connectorName(TN.COMPOSIO, 'REDDIT_RETRIEVE_REDDIT_POST')), 'read');
  assert.equal(CG.classify(TN.connectorName(TN.COMPOSIO, 'TWITTER_CREATION_OF_A_POST')), 'communication');
  assert.equal(CG.classify('cx_custom_delete_all'), 'destructive');
});
