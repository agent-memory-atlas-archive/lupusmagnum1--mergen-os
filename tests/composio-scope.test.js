// Composio oturum kapsami: 1000 arac siniri hatasinin duzeltmesi. Sahte SDK istemcisi; gercek Composio API/baglanti/arac cagrisi YOK.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const I = require('../services/integrations');
const ComposioHub = require('../services/composio');
const MS = require('../services/core/module-status');
const on = (level = 'approval') => ({ enabled: true, level });
const ALL = { notion: on(), github: on(), slack: on() };
const base = () => ({ toolkits: ['github'], tools: { github: { enable: ['GITHUB_GET_A_REPOSITORY'] } }, preload: { tools: ['GITHUB_GET_A_REPOSITORY'] }, manageConnections: false, sandbox: { enable: false } });

// Sahte SDK: create/use cagrilarini kaydeder, ag yok
function fakeHub({ createImpl } = {}) {
  const calls = { create: [], use: [], addDynamic: [] };
  const hub = new ComposioHub({ eventBus: bus(), connectors: { addDynamic: async (...a) => { calls.addDynamic.push(a); return { tools: 0, blocked: 0 }; } } });
  hub.sdk = async () => ({
    create: async (user, cfg) => { calls.create.push(cfg); if (createImpl) return createImpl(cfg); return { sessionId: 'sess_test', mcp: { url: 'https://example.invalid/mcp', headers: { 'x-test': '1' } } }; },
    use: async id => { calls.use.push(id); throw new Error('yok'); },
  });
  return { hub, calls };
}

test('1) unrestricted / direct_tools / preload "all" reddedilir', () => {
  assert.throws(() => I.validateComposioSessionConfig({ ...base(), sessionPreset: 'direct_tools' }), /sessionPreset/);
  assert.throws(() => I.validateComposioSessionConfig({ ...base(), preload: { tools: 'all' } }), /'all' yasak/);
  const noPre = base(); delete noPre.preload; assert.throws(() => I.validateComposioSessionConfig(noPre), /preload/);
  const noTk = base(); delete noTk.toolkits; assert.throws(() => I.validateComposioSessionConfig(noTk), /bos toolkit/);
  assert.throws(() => I.validateComposioSessionConfig({ ...base(), manageConnections: true }), /manageConnections/);
  assert.throws(() => I.validateComposioSessionConfig({ ...base(), sandbox: { enable: true } }), /sandbox/);
  const cfg = I.composioSessionConfig(ALL);
  assert.equal('sessionPreset' in cfg, false); assert.ok(Array.isArray(cfg.preload.tools));
});

test('2) Google toolkitleri Composio allowlistine giremez (2026-10-18: Gmail; 2026-10-23: Takvim ve Drive istisna)', () => {
  for (const g of ['googlesheets', 'googledocs', 'googletasks', 'googlemeet']) assert.throws(() => I.validateComposioSessionConfig({ ...base(), toolkits: ['github', g] }), /Google/);
  const cfg = I.composioSessionConfig(ALL);
  assert.ok(cfg.toolkits.every(t => !/google/.test(t) || ['googlecalendar', 'googledrive'].includes(t)));
  assert.ok(!I.COMPOSIO_ALLOWLIST.gcalcx.some(s => /DELETE|CLEAR|ACL/.test(s)) && !I.COMPOSIO_ALLOWLIST.gdrivecx.some(s => /DELETE|TRASH|PERMISSION|SHARING/.test(s)), 'Takvim/Drive: silme, cop, paylasim yok');
  assert.ok(Object.keys(I.COMPOSIO_ALLOWLIST).every(k => ['notion', 'github', 'slack', 'gmailcx', 'gcalcx', 'gdrivecx', 'instagram', 'linkedin', 'facebook', 'x', 'tiktok', 'reddit', 'pinterest', 'discord', 'youtubecx'].includes(k)));
  assert.ok(!I.COMPOSIO_ALLOWLIST.youtubecx.some(s => /UPLOAD|DELETE|UPDATE_VIDEO/.test(s)), 'YouTube yuklemesi Composio yolundan acilmaz (yayin kapisi)');
  for (const k of ['gmail', 'calendar', 'drive']) assert.equal(I.SERVICES[k].provider, 'workspace', 'Google yerel workspace-mcp yolunda kalir');
});

test('3) Notion/GitHub/Slack disi toolkit ve allowlist disi arac reddedilir', () => {
  assert.throws(() => I.validateComposioSessionConfig({ ...base(), toolkits: ['github', 'linear'] }), /izinsiz toolkit/);
  assert.throws(() => I.validateComposioSessionConfig({ ...base(), preload: { tools: ['HUBSPOT_LIST_CONTACTS'] } }), /allowlist disi/);
  assert.throws(() => I.validateComposioSessionConfig({ ...base(), preload: { tools: ['COMPOSIO_MULTI_EXECUTE_TOOL'] } }), /allowlist disi/);
  assert.throws(() => I.validateComposioSessionConfig({ ...base(), tools: { github: { enable: ['GITHUB_GET_AN_ISSUE'] } } }), /uyusmuyor/);
  // Kayit kancasi: backend allowlist disi arac sunsa da kaydedilmez
  assert.equal(I.composioTool('GITHUB_LIST_COMMITS'), null);
  assert.equal(I.composioTool('COMPOSIO_SEARCH_TOOLS'), null);
  assert.ok(I.composioTool('GITHUB_GET_A_REPOSITORY'));
});

test('4) bos / eksik / tamamen kapali yapilandirma fail-closed', async () => {
  assert.throws(() => I.composioSessionConfig({ notion: { enabled: false }, github: { enabled: false }, slack: { enabled: false } }), /bos toolkit/);
  assert.throws(() => I.composioSessionConfig({}), /bos toolkit/);
  assert.throws(() => I.validateComposioSessionConfig(null), /yapilandirma yok/);
  assert.throws(() => I.validateComposioSessionConfig({ ...base(), preload: { tools: [] } }), /bos arac/);
  // Hub: kapsam yoksa SDK hic cagrilmaz
  process.env.COMPOSIO_API_KEY = 'test-anahtari-gercek-degil';
  const orig = I.composioSessionConfig; I.composioSessionConfig = () => { throw new Error('bos toolkit listesi'); };
  try { const { hub, calls } = fakeHub(); assert.equal(await hub.start(), false); assert.equal(hub.err, 'disabled'); assert.equal(calls.create.length, 0); }
  finally { I.composioSessionConfig = orig; delete process.env.COMPOSIO_API_KEY; }
});

test('5) direct preload arac sayisi sinirin altinda; servis seviyesine gore daraltilir', () => {
  const cfg = I.composioSessionConfig(ALL);
  assert.ok(cfg.preload.tools.length <= I.COMPOSIO_MAX_TOOLS, String(cfg.preload.tools.length));
  assert.deepEqual(cfg.toolkits, ['notion', 'github', 'slack']);
  for (const [tk, v] of Object.entries(cfg.tools)) assert.ok(v.enable.every(s => cfg.preload.tools.includes(s)), tk);
  const many = Array.from({ length: I.COMPOSIO_MAX_TOOLS + 1 }, (_, i) => 'GITHUB_GET_X' + i);
  assert.throws(() => I.validateComposioSessionConfig({ ...base(), tools: { github: { enable: many } }, preload: { tools: many } }), new RegExp('en fazla ' + I.COMPOSIO_MAX_TOOLS));
  // readonly seviyede onay araclari oturuma hic girmez; kapali servis toolkit listesinde yok
  const ro = I.composioSessionConfig({ notion: on('readonly'), github: { enabled: false }, slack: on('readonly') });
  assert.deepEqual(ro.toolkits, ['notion', 'slack']);
  assert.ok(ro.preload.tools.every(s => I.classifyComposio(s).cls === 'read'));
  assert.ok(!ro.preload.tools.includes('SLACK_SEND_MESSAGE'));
});

test('6) write/send/create araclari onay gerektirir; delete/archive engellidir; readOnlyHint tek basina yetki degildir', () => {
  for (const s of Object.values(I.COMPOSIO_ALLOWLIST).flat()) {
    const c = I.classifyComposio(s); assert.ok(c, s);
    // Fiil toolkit adindan sonraki ilk sozcuktur (2026-10-20: FACEBOOK_GET_POST_INSIGHTS okumadir); X'in adi fiil tasimayan gonderi araci acik onayli
    if (/^[A-Z]+_(CREATE|SEND|UPDATE|POST|ADD|COMMENT|REPLY|PUBLISH|UPLOAD)_/.test(s) || s === 'TWITTER_CREATION_OF_A_POST' || s === 'GOOGLECALENDAR_QUICK_ADD') { assert.equal(c.cls, 'approval', s); assert.equal(c.risk, 'external', s); }
    else assert.equal(c.cls, 'read', s);
    assert.ok(!/_(DELETE|REMOVE|ARCHIVE|TRANSFER)_/.test(s), 'allowlistte yikici arac: ' + s);
  }
  assert.equal(I.classifyComposio('SLACK_SEND_MESSAGE', { readOnlyHint: true }).cls, 'approval', 'readOnlyHint fiili gecersiz kilmaz');
  assert.equal(I.classifyComposio('GITHUB_DELETE_A_REPOSITORY', { readOnlyHint: true }), null);
  assert.equal(I.classifyComposio('GITHUB_GET_A_REPOSITORY', { destructiveHint: true }), null);
  // 2026-10-18: onay kumesi core/risk.js'te (tek kaynak); agent.js onu kullanir
  assert.ok(require('../services/core/risk').APPROVAL_RISKS.has('external'), 'external riskli araclar onay kuyruguna gider');
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'services', 'core', 'agent.js'), 'utf8'), /const \{ APPROVAL_RISKS \} = require\('\.\/risk'\)/);
});

test('7) test modu Composio baslatmaz (uygulama ve modul duzeyinde)', async () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.match(app, /TEST_SKIP = new Set\(\[[^\]]*'composio\.start'/);
  const safety = require('../services/core/safety'); const orig = safety.blocked;
  safety.blocked = () => true; process.env.COMPOSIO_API_KEY = 'test-anahtari-gercek-degil';
  try { const { hub, calls } = fakeHub(); assert.equal(await hub.start(), false); assert.equal(hub.err, 'test-mode'); assert.equal(calls.create.length, 0); }
  finally { safety.blocked = orig; delete process.env.COMPOSIO_API_KEY; }
});

test('8) Composio baslatma hatasi uygulamayi dusurmez ve degraded durumu kaydedilir', async () => {
  process.env.COMPOSIO_API_KEY = 'test-anahtari-gercek-degil';
  try {
    const { hub, calls } = fakeHub({ createImpl: () => { throw new Error('400 preload.tools="all" supports up to 1000 tools'); } });
    const ok = await hub.start(); // throw etmez
    assert.equal(ok, false); assert.equal(hub.degraded, true); assert.equal(hub.session, null); assert.match(hub.err, /1000 tools/);
    assert.equal(calls.addDynamic.length, 0, 'basarisiz oturum baglayiciya eklenmez');
    // Gonderilen yapilandirma guvenli kapsamdir
    const sent = calls.create[0]; assert.equal(sent.mcp, true); assert.equal('sessionPreset' in sent, false); assert.ok(Array.isArray(sent.preload.tools)); assert.ok(sent.preload.tools.length <= I.COMPOSIO_MAX_TOOLS);
    const st = await hub.status(); assert.equal(st.degraded, true); assert.equal(st.ready, false);
    const integ = new I({ eventBus: bus(), services: { composio: hub } });
    const s = integ.status('github'); assert.equal(s.state, 'degraded'); assert.equal(s.stateLabel, MS.LABELS.degraded); assert.match(s.lastError, /1000 tools/);
    assert.ok(MS.STATES.includes('degraded'));
    // Basarili oturum: hazir log'u oturum URL'si/kimligi icermez
    const ok2 = fakeHub(); const logs = []; ok2.hub.eventBus = { emit: (e, d) => logs.push(d && d.message) };
    assert.equal(await ok2.hub.start(), true); assert.equal(ok2.hub.degraded, false);
    assert.ok(logs.every(l => !/sess_test|example\.invalid/.test(l || '')), 'log oturum kimligi/URL icermez');
  } finally { delete process.env.COMPOSIO_API_KEY; }
});

test('eski direct_tools oturumu yeniden kullanilmaz (kapsam surumu degisti)', async () => {
  process.env.COMPOSIO_API_KEY = 'test-anahtari-gercek-degil';
  const { db } = require('../services/core/db');
  db.prepare("INSERT OR REPLACE INTO profile(k,v) VALUES ('composio_session', ?), ('composio_scope', ?)").run(JSON.stringify('eski_oturum'), JSON.stringify('github,notion,slack'));
  try { const { hub, calls } = fakeHub(); await hub.start(); assert.equal(calls.use.length, 0, 'eski kapsamli oturum use() edilmez'); assert.equal(calls.create.length, 1); }
  finally { delete process.env.COMPOSIO_API_KEY; }
});

test('6) Gmail Composio uzerinden (kullanici karari 2026-10-18): okuma serbest, gonderme/yanit/taslak onayli, silme/iletme/filtre yok', () => {
  assert.equal(I.SERVICES.gmailcx.provider, 'composio'); assert.equal(I.SERVICES.gmailcx.toolkit, 'GMAIL'); assert.equal(I.SERVICES.gmail.provider, 'workspace', 'yerel Gmail yolu da durur');
  for (const s of ['GMAIL_FETCH_EMAILS', 'GMAIL_FETCH_MESSAGE_BY_MESSAGE_ID', 'GMAIL_FETCH_MESSAGE_BY_THREAD_ID', 'GMAIL_LIST_LABELS']) assert.deepEqual(I.classifyComposio(s), { service: 'gmailcx', cls: 'read', risk: 'read' }, s);
  for (const s of ['GMAIL_SEND_EMAIL', 'GMAIL_REPLY_TO_THREAD', 'GMAIL_CREATE_EMAIL_DRAFT']) assert.equal(I.classifyComposio(s).risk, 'external', s);
  for (const s of ['GMAIL_DELETE_MESSAGE', 'GMAIL_BATCH_DELETE_MESSAGES', 'GMAIL_MOVE_TO_TRASH', 'GMAIL_FORWARD_MESSAGE', 'GMAIL_CREATE_FILTER', 'GMAIL_UPDATE_VACATION_SETTINGS', 'GMAIL_GET_ATTACHMENT']) assert.equal(I.composioTool(s), null, s);
  const cfg = I.composioSessionConfig({ ...ALL, gmailcx: on() }); assert.ok(cfg.toolkits.includes('gmail')); assert.ok(cfg.preload.tools.length <= I.COMPOSIO_MAX_TOOLS);
  const ro = I.composioSessionConfig({ gmailcx: on('readonly') }); assert.deepEqual(ro.toolkits, ['gmail']); assert.ok(!ro.preload.tools.includes('GMAIL_SEND_EMAIL'));
  assert.throws(() => I.composioSessionConfig({ gmailcx: { enabled: false } }), /bos toolkit/);
});

test('7) Composio OAuth onaydan sonra izin sayfasini acar (2026-10-18)', async () => {
  const opened = []; const it = new I({ eventBus: bus(), services: { composio: { link: async tk => ({ url: 'https://connect.composio.dev/link/' + tk }) } } }); it.openUrl = u => opened.push(u);
  const safety = require('../services/core/safety'); const orig = safety.assertAllowed; safety.assertAllowed = () => {};
  try { const r = await it.startOAuth('gmailcx'); assert.equal(r.url, 'https://connect.composio.dev/link/gmail'); assert.deepEqual(opened, [r.url]); }
  finally { safety.assertAllowed = orig; }
});

test('8b) Composio servis listesi tek kaynaktan: Gmail araclari sayilir (2026-10-18: "0 arac" gorunuyordu)', () => {
  assert.deepEqual(I.composioServices().sort(), ['discord', 'facebook', 'gcalcx', 'gdrivecx', 'github', 'gmailcx', 'instagram', 'linkedin', 'notion', 'pinterest', 'reddit', 'slack', 'tiktok', 'x', 'youtubecx']);
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'services', 'connectors.js'), 'utf8');
  assert.ok(!/\['notion', 'github', 'slack'\]/.test(src), 'connectors.js sabit servis listesi kullanmaz');
});

test('9) Iris (mail uzmani) Composio Gmail araclarini da gorur; yetenek dokumu mail grubunu Iris\'e baglar (2026-10-18)', () => {
  const Crew = require('../services/crew'); const Cap = require('../services/core/capabilities');
  const d = [].concat(Crew.SPECIALISTS.mail.dynamic); assert.ok(d.includes('gw_') && d.includes('cx_composio_gmail_'));
  const names = ['cx_composio_gmail_fetch_emails', 'cx_composio_gmail_send_email', 'cx_composio_notion_fetch_data'];
  const idx = Cap.build({ tools: names.map(n => ({ name: n, risk: /send/i.test(n) ? 'external' : 'read' })), specialists: Crew.SPECIALISTS, dynamicNames: names });
  const mail = idx.rows.find(r => r.id === 'mail'); assert.ok(mail && mail.connected); assert.deepEqual(mail.tools.sort(), names.slice(0, 2).sort()); assert.equal(mail.approval, 'some');
  assert.equal(idx.roster.find(r => r.role === 'mail').dynamic, 2);
});

test('10) Google hesap izni yokken Iris yerel gw_ araclarini almaz, Composio Gmail\'i alir; izin gelince gw_ doner (kullanici karari 2026-10-18)', async () => {
  const Crew = require('../services/crew'); const { tools, byName } = require('../services/core/tools');
  const fake = ['gw_search_gmail_messages', 'gw_get_events', 'cx_composio_gmail_fetch_emails'];
  for (const n of fake) { const d = { name: n, risk: 'read', description: n, parameters: { type: 'object', properties: {} }, run: async () => 'ok' }; tools.push(d); byName[n] = d; }
  try {
    const run = async authorized => { const seen = []; const llm = { last: 'test', isCloud: () => false, chat: async req => { seen.push((req.tools || []).map(t => t.name)); return { text: 'ozet', toolCalls: [] }; } };
      const c = new Crew({ eventBus: bus(), llm, services: { workspace: { authorized: () => authorized } } }); await c.delegate('mail', 'son e-postalari ozetle', 'test-iris'); return seen[0] || []; };
    const off = await run(false); assert.ok(off.includes('cx_composio_gmail_fetch_emails')); assert.ok(!off.some(n => n.startsWith('gw_')), off.join(','));
    const on = await run(true); assert.ok(on.includes('gw_search_gmail_messages') && on.includes('cx_composio_gmail_fetch_emails'));
  } finally { for (const n of fake) { delete byName[n]; const i = tools.findIndex(t => t.name === n); if (i >= 0) tools.splice(i, 1); } }
});

test('11) Ana model talimati: Google izni yokken mail uzmani dokumunde gw_ yok, Composio Gmail var; eski "izin gerekli" yanitina dayanma kurali (2026-10-18)', () => {
  const Agent = require('../services/core/agent'); const { tools, byName } = require('../services/core/tools');
  const fake = ['gw_search_gmail_messages', 'cx_composio_gmail_fetch_emails'];
  for (const n of fake) { const d = { name: n, risk: 'read', description: n, parameters: { type: 'object', properties: {} }, run: async () => 'ok' }; tools.push(d); byName[n] = d; }
  try {
    new Agent({ llm: { chat: async () => ({ text: '' }) }, eventBus: bus(), services: { workspace: { authorized: () => false } } });
    // 2026-11-05: talimatta uzman yalniz rol + adla anilir; arac sayisi ayrintili dokumde (capabilities araci) denetlenir
    const C = require('../services/core/capabilities'); const Crew = require('../services/crew');
    const mailLine = auth => C.rosterText(C.build({ tools, specialists: Crew.SPECIALISTS, orchestrator: Crew.ORCHESTRATOR_TOOLS, dynamicNames: Crew.visibleDynamicNames({ workspace: { authorized: () => auth } }) })).split('\n').find(l => l.startsWith('- mail ')) || '';
    const p = Agent.systemPrompt();
    assert.match(mailLine(false), /(: |, )1 bagli uygulama araci/, 'izin yokken yalniz Composio Gmail sayilir'); assert.match(p, /eski "bagli degil\/izin gerekli" yanitina dayanma/); assert.match(p, /Gmail: Composio ya da yerel Google/);
    assert.match(p, /mail=Iris \(Mail & Calendar\)(?! \[hesap yok\])/, 'Composio Gmail varken hesap yok denmez');
    assert.match(mailLine(true), /(: |, )2 bagli uygulama araci/);
  } finally { for (const n of fake) { delete byName[n]; const i = tools.findIndex(t => t.name === n); if (i >= 0) tools.splice(i, 1); } }
});

test('12) Iris oneki gercek baglayici adlandirmasiyla eslesir (2026-10-18: buyuk harf onek hicbir araci tutmadi, Iris "Google bagli degil" dedi)', () => {
  const Connectors = require('../services/connectors'); const Crew = require('../services/crew');
  const prefixes = [].concat(Crew.SPECIALISTS.mail.dynamic).filter(p => p.startsWith('cx_'));
  for (const s of I.COMPOSIO_ALLOWLIST.gmailcx) { const tn = 'cx_composio_' + Connectors.toolSlug(s); assert.ok(prefixes.some(p => tn.startsWith(p)), tn); }
  assert.ok(!prefixes.some(p => ('cx_composio_' + Connectors.toolSlug('NOTION_FETCH_DATA')).startsWith(p)), 'Notion Iris\'e gitmez');
});

test('13) capabilities araci ve sistem talimati ayni dinamik listeyi gorur (borc haritasi 5)', async () => {
  const Crew = require('../services/crew'); const { tools, byName } = require('../services/core/tools');
  const fake = ['gw_search_gmail_messages', 'cx_composio_gmail_fetch_emails'];
  for (const n of fake) { const d = { name: n, risk: 'read', description: n, parameters: { type: 'object', properties: {} }, run: async () => 'ok' }; tools.push(d); byName[n] = d; }
  try {
    const sv = ok => ({ workspace: { authorized: () => ok } });
    assert.deepEqual(Crew.visibleDynamicNames(sv(false)).filter(n => fake.includes(n)), ['cx_composio_gmail_fetch_emails']);
    assert.deepEqual(Crew.visibleDynamicNames(sv(true)).filter(n => fake.includes(n)).sort(), fake.slice().sort());
    const out = await byName.capabilities.run({}, { services: sv(false) }); const mail = out.rows.find(r => r.id === 'mail');
    assert.deepEqual(mail.tools, ['cx_composio_gmail_fetch_emails'], 'capabilities araci izinsiz gw_ dokmez');
  } finally { for (const n of fake) { delete byName[n]; const i = tools.findIndex(t => t.name === n); if (i >= 0) tools.splice(i, 1); } }
});

test('14) servis ve toolkit listeleri SERVICES\'ten turetilir (borc haritasi 4)', async () => {
  assert.deepEqual(I.workspaceServices().sort(), ['calendar', 'drive', 'gmail']);
  assert.deepEqual(I.composioToolkitNames().sort(), ['discord', 'facebook', 'github', 'gmail', 'googlecalendar', 'googledrive', 'instagram', 'linkedin', 'notion', 'pinterest', 'reddit', 'slack', 'tiktok', 'twitter', 'youtube']);
  const hub = new ComposioHub({ eventBus: bus(), connectors: {} }); hub.session = { authorize: async tk => ({ redirectUrl: 'https://connect.composio.dev/' + tk }) }; hub.toolkits = ['gmail'];
  assert.equal((await hub.link('gmail')).url, 'https://connect.composio.dev/gmail');
  await assert.rejects(() => hub.link('linear'), /Yalnizca su uygulamalar/);
  assert.ok(I.composioToolkitNames().every(t => hub.popular().includes(t)), 'durum gorunumu izinli her toolkit\'i sorar');
  for (const f of ['services/connections-overview.js', 'services/workspace.js', 'services/composio.js']) {
    const src = fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); assert.ok(!/\['(notion|gmail)', '(github|calendar)'/.test(src), f + ' elle servis listesi tutmaz'); }
});

test('15) kadro tek kaynak (borc haritasi 9): e-posta araclari yalniz Iris\'te; dogrudan cagri adlari kadrodan', async () => {
  const Crew = require('../services/crew'); const Agent = require('../services/core/agent'); const { tools, byName } = require('../services/core/tools');
  const fake = ['cx_composio_gmail_send_email', 'cx_composio_slack_send_message'];
  for (const n of fake) { const d = { name: n, risk: 'external', description: n, parameters: { type: 'object', properties: {} }, run: async () => 'ok' }; tools.push(d); byName[n] = d; }
  try {
    const seen = []; const llm = { last: 'test', isCloud: () => false, chat: async req => { seen.push((req.tools || []).map(t => t.name)); return { text: 'tamam', toolCalls: [] }; } };
    await new Crew({ eventBus: bus(), llm, services: {} }).delegate('relay', 'slack ozeti', 'test-relay');
    assert.ok(seen[0].includes('cx_composio_slack_send_message')); assert.ok(!seen[0].includes('cx_composio_gmail_send_email'), 'Relay e-posta aracini gormez');
    const idx = require('../services/core/capabilities').build({ tools: fake.map(n => ({ name: n, risk: 'external' })), specialists: Crew.SPECIALISTS, dynamicNames: fake });
    assert.deepEqual(idx.rows.find(r => r.id === 'apps').tools, ['cx_composio_slack_send_message']);
  } finally { for (const n of fake) { delete byName[n]; const i = tools.findIndex(t => t.name === n); if (i >= 0) tools.splice(i, 1); } }
  for (const [t, r] of [["Atlas'a sor: hava", 'research'], ['Iris, son e-postalar', 'mail'], ['atlasa hava durumunu sor', 'research'], ['mintle gelir', null], ['echo bir sey', null], ["Relay'e slack", 'relay'], ["Core'a bak", null]]) assert.equal(Agent.directRole(t), r, t);
});

test('servis bazli degrade (borc haritasi 7): Composio bir slug\'i adiyla reddedince yalniz o servis cikar, digerleri calisir', async () => {
  process.env.COMPOSIO_API_KEY = 'test-anahtari-gercek-degil';
  try {
    const reject = cfg => { if (cfg.preload.tools.includes('NOTION_FETCH_DATA')) throw new Error('400 Tool NOTION_FETCH_DATA not found in toolkit notion'); return { sessionId: 'sess_test', mcp: { url: 'https://example.invalid/mcp' } }; };
    const { hub, calls } = fakeHub({ createImpl: reject });
    assert.equal(await hub.start(), true); assert.equal(hub.degraded, false);
    assert.equal(calls.create.length, 2, 'bir kez yeniden denenir');
    assert.ok(!calls.create[1].toolkits.includes('notion')); assert.ok(calls.create[1].toolkits.includes('github'));
    assert.deepEqual((await hub.status()).excluded, ['notion']);
    const integ = new I({ eventBus: bus(), services: { composio: hub } });
    const n = integ.status('notion'); assert.equal(n.state, 'degraded'); assert.match(n.lastError, /NOTION_FETCH_DATA/);
    assert.notEqual(integ.status('github').state, 'degraded');
    // Hata metninde servis adi gecmezse eskisi gibi butun modul degraded (fail-closed), yeniden deneme yok
    const f = fakeHub({ createImpl: () => { throw new Error('500 internal'); } });
    assert.equal(await f.hub.start(), false); assert.equal(f.hub.degraded, true); assert.equal(f.calls.create.length, 1);
    assert.deepEqual(I.composioServicesInError('x GMAIL_SEND_EMAIL y slack_send_message'), ['gmailcx', 'slack']);
  } finally { delete process.env.COMPOSIO_API_KEY; }
});
