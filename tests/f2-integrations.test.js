// F2: Baglantilar katmani. Gercek Google/Composio/OAuth cagrisi YOK; MCP istemcisi sahte.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

// Sahte MCP istemcisi: connectors.js require etmeden once modul onbellegine konur
const mcpPath = require.resolve('../services/core/mcp');
let FAKE_TOOLS = [];
require.cache[mcpPath] = { id: mcpPath, filename: mcpPath, loaded: true, exports: class FakeMCP { constructor(url, o) { this.o = o; } async tools() { return FAKE_TOOLS; } async call() { throw new Error('test: gercek cagri yok'); } } };

const Integrations = require('../services/integrations');
const { tools, byName } = require('../services/core/tools');
const { classifyComposio: cc, classifyWorkspace: cw } = Integrations;

test('Composio siniflandirma: bilinmeyen, meta ve yikici araclar engellenir', () => {
  assert.deepEqual(cc('NOTION_SEARCH_NOTION_PAGE'), { service: 'notion', cls: 'read', risk: 'read' });
  assert.equal(cc('NOTION_CREATE_NOTION_PAGE').cls, 'approval');
  assert.equal(cc('GITHUB_CREATE_AN_ISSUE').risk, 'external');
  assert.equal(cc('SLACK_SEND_MESSAGE').cls, 'approval');
  assert.equal(cc('GITHUB_DELETE_A_REPOSITORY'), null);
  assert.equal(cc('SLACK_ARCHIVE_A_PUBLIC_OR_PRIVATE_CHANNEL'), null);
  assert.equal(cc('GITHUB_FORK_A_REPOSITORY'), null, 'tabloda olmayan fiil');
  assert.equal(cc('COMPOSIO_MULTI_EXECUTE_TOOL'), null, 'meta arac');
  assert.equal(cc('LINEAR_LIST_ISSUES'), null, 'kapsam disi toolkit');
  assert.equal(cc('GITHUB_LIST_REPOS', { destructiveHint: true }), null);
  assert.equal(cc('GITHUB_GET_REPO', { readOnlyHint: false }).cls, 'approval', 'daha kati olan secilir');
});

test('Google (yerel workspace-mcp) siniflandirma ve OAuth araci kapali', () => {
  assert.equal(cw('search_gmail_messages').cls, 'read');
  assert.deepEqual(cw('draft_gmail_message'), { service: 'gmail', cls: 'draft', risk: 'internal' });
  assert.equal(cw('send_gmail_message').risk, 'external');
  assert.equal(cw('manage_event').cls, 'approval');
  assert.equal(cw('create_drive_file').cls, 'approval');
  assert.equal(cw('start_google_auth'), null);
  assert.equal(cw('delete_everything'), null);
});

test('seviye ve kapatma araclari kayittan dusurur', () => {
  const I = new Integrations({ eventBus: bus(), services: {} });
  assert.ok(Integrations.workspaceTool('draft_gmail_message'));
  I.setLevel('gmail', 'readonly');
  assert.equal(Integrations.workspaceTool('draft_gmail_message'), null);
  assert.ok(Integrations.workspaceTool('search_gmail_messages'));
  I.setEnabled('gmail', false);
  assert.equal(Integrations.workspaceTool('search_gmail_messages'), null);
  I.setEnabled('gmail', true); I.setLevel('gmail', 'approval');
  assert.throws(() => I.setLevel('gmail', 'active'));
});

test('varsayilan durumlar: hesap/anahtar yokken unconfigured, kapaliyken disabled', () => {
  const I = new Integrations({ eventBus: bus(), services: { workspace: { status: () => ({ installed: false }) } } });
  for (const s of I.list()) { assert.equal(s.state, Integrations.SERVICES[s.id].defaultEnabled === false ? 'disabled' : 'unconfigured', s.id); assert.ok(s.nextStep, s.id + ' sonraki adim'); assert.notEqual(s.state, 'active'); }
  I.setEnabled('notion', false); assert.equal(I.status('notion').state, 'disabled'); I.setEnabled('notion', true);
});

test('Composio baglayicisi yalnizca eslesen araclari dogru riskle kaydeder', async () => {
  process.env.COMPOSIO_API_KEY = 'test-anahtari-gercek-degil';
  FAKE_TOOLS = [
    { name: 'NOTION_SEARCH_NOTION_PAGE', annotations: { readOnlyHint: true } }, { name: 'NOTION_CREATE_NOTION_PAGE' },
    { name: 'GITHUB_DELETE_A_REPOSITORY' }, { name: 'COMPOSIO_SEARCH_TOOLS' }, { name: 'SLACK_SEND_MESSAGE' }, { name: 'HUBSPOT_LIST_CONTACTS' },
  ];
  const Connectors = require('../services/connectors');
  const C = new Connectors({ eventBus: bus() });
  const r = await C.addDynamic('composio', 'https://example.invalid/mcp', { 'x-test': '1' }, 'composio');
  assert.equal(r.tools, 3); assert.equal(r.blocked, 3);
  assert.equal(byName.cx_composio_notion_search_notion_page.risk, 'read');
  assert.equal(byName.cx_composio_notion_create_notion_page.risk, 'external');
  assert.equal(byName.cx_composio_slack_send_message.risk, 'external');
  assert.equal(byName.cx_composio_github_delete_a_repository, undefined);
  assert.equal(byName.cx_composio_composio_search_tools, undefined);
  // Ozel (custom) baglayici: yalnizca acikca salt-okunur araclar
  FAKE_TOOLS = [{ name: 'list_things', annotations: { readOnlyHint: true } }, { name: 'do_things' }];
  require('../services/core/db').db.prepare("INSERT INTO connectors(name,url,kind) VALUES ('ozel','https://example.invalid','custom')").run();
  const r2 = await C.connect('ozel'); assert.equal(r2.tools, 1); assert.equal(r2.blocked, 1);
  // Kesme: servisin araclari kaldirilir
  const I = new Integrations({ eventBus: bus(), services: {} });
  I.disconnect('notion');
  assert.equal(byName.cx_composio_notion_search_notion_page, undefined);
  assert.ok(byName.cx_composio_slack_send_message);
  I.setEnabled('notion', true); delete process.env.COMPOSIO_API_KEY;
});

test('Slack taslagi yerelde kalir; salt-okunur seviyede reddedilir', () => {
  const I = new Integrations({ eventBus: bus(), services: {} });
  const d = I.draft('slack', { target: '#genel', text: 'Merhaba' }); assert.equal(d.status, 'draft');
  assert.equal(I.drafts('slack')[0].text, 'Merhaba');
  I.setLevel('slack', 'readonly'); assert.throws(() => I.draft('slack', { text: 'x' }), /taslak izni kapali/); I.setLevel('slack', 'approval');
});

test('onay sinifi sikilastirmalari ve LLM\'e kapali araclar', () => {
  for (const n of ['youtube_connect', 'integration_connect']) assert.equal(byName[n].risk, 'external', n);
  for (const n of [...(require('./helpers/edition').TRADE ? ['trade_configure', 'trade_mode', 'trade_reset'] : []), 'self_improve', 'integration_quarantine_credentials', 'browser_capture_secret']) assert.equal(byName[n].risk, 'write', n);
  const Agent = require('../services/core/agent');
  const a = new Agent({ llm: {}, eventBus: bus(), services: {} });
  const names = [...a.allSpecs, ...a.toolSpecs].map(t => t.name);
  assert.ok(!names.includes('integration_connect') && !names.includes('integration_quarantine_credentials'));
});

test('HUD: baglanti istegi onay kuyruguna gider; OAuth uclari onay penceresi ister', async () => {
  const http = require('http');
  const HUDServer = require('../services/hud-server');
  const reqs = [];
  const agent = { requestApproval: (tool, args) => { reqs.push({ tool, args }); return { id: 77 }; } };
  const hud = new HUDServer({ eventBus: bus(), agent, services: { integrations: new Integrations({ eventBus: bus(), services: {} }) }, port: 0 });
  hud.start(); await new Promise(r => hud.server.on('listening', r)); const port = hud.server.address().port;
  const call = (method, p, body) => new Promise(res => { const r = http.request({ host: '127.0.0.1', port, method, path: p, headers: { host: '127.0.0.1:' + port, 'content-type': 'application/json' } }, x => { let d = ''; x.on('data', c => d += c); x.on('end', () => res({ status: x.statusCode, json: JSON.parse(d || '{}') })); }); if (body) r.write(JSON.stringify(body)); r.end(); });
  try {
    const l = await call('GET', '/api/integrations'); assert.equal(l.status, 200); assert.equal(l.json.services.length, 18);   // 2026-10-18: + Gmail (Composio); 2026-10-20: + 9 sosyal/populer Composio uygulamasi; 2026-10-23: + Takvim, Drive (Composio)
    const c = await call('POST', '/api/integrations/gmail/connect'); assert.equal(c.json.approvalId, 77); assert.equal(reqs[0].tool, 'integration_connect');
    assert.equal((await call('POST', '/api/integrations/nope/connect')).status, 400);
    assert.equal((await call('POST', '/api/workspace/auth')).status, 428);
    assert.equal((await call('POST', '/api/composio', { toolkit: 'notion' })).status, 428);
  } finally { hud.server.close(); }
});

test('Faz 4: her servis veri yolunu ve saglik durumunu acikca bildirir', () => {
  const I = new Integrations({ eventBus: bus(), services: { workspace: { status: () => ({ installed: false }) } } });
  const g = I.status('gmail'); assert.match(g.dataPath, /Composio uzerinden gecmez/); assert.equal(g.health, 'untested');
  const n = I.status('notion'); assert.match(n.dataPath, /Composio bulutu/);
});
