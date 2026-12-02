// Parametrik Composio testi (borc haritasi 10, 2026-10-18): allowlist'teki HER arac gercek kayit yolundan
// (connectors.addDynamic -> MCP istemcisi -> integrations.composioTool) gecer; ad, risk ve uzman atamasi elle yazilmadan denetlenir.
// Sahte sunucu yalniz 127.0.0.1; gercek Composio cagrisi yok.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const FakeMCP = require('./helpers/fake-mcp');
const I = require('../services/integrations');
const Connectors = require('../services/connectors');
const Crew = require('../services/crew');
const { byName } = require('../services/core/tools');

// Yalniz bu dosyada yerel (127.0.0.1) sahte sunucuya istek serbest
global.__allowLocalFetch = true;

const ALL = Object.entries(I.COMPOSIO_ALLOWLIST).flatMap(([svc, list]) => list.map(slug => ({ svc, slug })));

test('allowlist: her arac gercek kayit yolundan beklenen ad, risk ve uzmanla gecer; meta ve allowlist disi araclar engellenir', async () => {
  const extra = ['GITHUB_DELETE_A_REPOSITORY', 'GMAIL_MOVE_TO_TRASH', 'SLACK_LIST_ALL_USERS'];
  const srv = await FakeMCP.start({ tools: ALL.map(a => FakeMCP.composioTool(a.slug)).concat(extra.map(FakeMCP.composioTool)), pageSize: 4 });
  const C = new Connectors({ eventBus: bus() });
  for (const s of I.composioServices()) I.enable(s);   // 2026-10-20: yeni servisler varsayilan kapali; kullanici Bagla deyince acilir
  try {
    const r = await C.addDynamic('composio', srv.url, {}, 'composio');
    assert.equal(r.tools, ALL.length, 'allowlist kadar arac kaydedilir (sayfalama dahil)');
    const blocked = new Map(r.blockedTools.map(b => [b.tool, b.why]));
    for (const m of FakeMCP.META) assert.equal(blocked.get(m.name), 'COMPOSIO_META');
    for (const s of extra) assert.ok(blocked.has(s), 'allowlist disi engellenir: ' + s);
    const mail = Crew.SPECIALISTS.mail.dynamic, relay = Crew.SPECIALISTS.relay.dynamic;
    const match = (d, n) => [].concat(d).some(p => n.startsWith(p));
    for (const { svc, slug } of ALL) {
      const name = 'cx_composio_' + Connectors.toolSlug(slug); const t = byName[name];
      assert.ok(t, 'kayitli: ' + name);
      assert.equal(t.risk, I.classifyComposio(slug).risk, 'risk: ' + slug);
      assert.ok(match(['gmailcx', 'gcalcx', 'gdrivecx'].includes(svc) ? mail : relay, name), 'uzman atamasi: ' + name);
      if (I.classifyComposio(slug).cls === 'approval') assert.equal(t.risk, 'external', 'yazma araci onaya gider: ' + slug);
    }
    for (const svc of I.composioServices()) assert.ok((I.COMPOSIO_ALLOWLIST[svc] || []).length, 'her Composio servisinin allowlist girdisi var: ' + svc);
  } finally { C.remove('composio'); await srv.close(); }
});

test('uzun hata govdesi kesilmez: arac hata dondurunce tam metin e.full ile tasinir', async () => {
  const long = 'Authorization URL: https://example.invalid/auth?scope=' + 'a%20'.repeat(400) + '&state=x';
  const slug = I.COMPOSIO_ALLOWLIST.gmailcx[0];
  const srv = await FakeMCP.start({ tools: [FakeMCP.composioTool(slug)], onCall: () => ({ text: long, isError: true }) });
  const C = new Connectors({ eventBus: bus() });
  try {
    await C.addDynamic('composio', srv.url, {}, 'composio');
    const err = await byName['cx_composio_' + Connectors.toolSlug(slug)].run({}).catch(e => e);
    assert.ok(err.message.length <= 500); assert.equal(err.full, long);
  } finally { C.remove('composio'); await srv.close(); }
});
