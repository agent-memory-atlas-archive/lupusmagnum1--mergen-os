process.env.MERGEN_EDITION = 'competition';
require('./helpers/env');

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { execFileSync } = require('node:child_process');
const Edition = require('../services/core/edition');
const ToolRegistry = require('../services/core/tools');
const Crew = require('../services/crew');

test('competition edition excludes trading tools, delegation, and capability rows', require('./helpers/edition').needTrade, async () => {
  assert.deepEqual(Edition.publicInfo(), { name: 'competition', trade: false });
  assert.equal(Edition.filterTools([{ name: 'trade_status' }, { name: 'weather' }]).length, 1);
  assert.equal(ToolRegistry.byName.trade_status, undefined);
  assert.equal(ToolRegistry.byName.crypto_price, undefined);
  for (const modulePath of ['../services/trader', '../services/trade/backtest', '../services/trade/demo-report']) {
    assert.equal(require.cache[require.resolve(modulePath)], undefined, `${modulePath} should not load in competition edition`);
  }
  assert.equal(Crew.SPECIALISTS.markets, undefined);

  const delegate = ToolRegistry.byName.delegate_to;
  assert.ok(!delegate.parameters.properties.role.enum.includes('markets'));
  const capabilities = require('../services/core/capabilities').build({
    tools: ToolRegistry.tools,
    specialists: Crew.SPECIALISTS,
    orchestrator: Crew.ORCHESTRATOR_TOOLS,
  });
  assert.ok(!capabilities.rows.some(row => row.id === 'markets'));
  assert.ok(!require('../services/capability-matrix').build().rows.some(row => row.id === 'trade'));
  assert.ok(!require('../services/value').all().minutes.trade);
  const report = await ToolRegistry.byName.performance_report.run({ days: 7 }, {
    services: { perf: { snapshot: async () => {}, series: () => ({ trade_pnl: [1], yt_views: [2] }), insights: () => ({}) } },
  });
  assert.deepEqual(report.series, { yt_views: [2] });
});

test('default profile preserves trading for the development launcher', require('./helpers/edition').needTrade, () => {
  const result = execFileSync(process.execPath, ['-e', "console.log(require('./services/core/edition').publicInfo().trade)"], {
    cwd: process.cwd(),
    env: { ...process.env, MERGEN_EDITION: 'full' },
    encoding: 'utf8',
  });
  assert.equal(result.trim(), 'true');
  assert.equal(require('../package.json').scripts['start:competition'], 'node scripts/start-competition.js');
});

test('competition trade route matcher rejects every trading API surface only', () => {
  for (const path of ['/trade', '/api/trade/status', '/api/trade-safety/disable', '/api/setup/trade', '/api/trader/status', '/api/creator/paper-trading']) {
    assert.equal(Edition.isTradeRoute(path), true, path);
  }
  for (const path of ['/api/overview', '/api/activation/status', '/api/creator/quality/5', '/api/setup', '/api/perf']) {
    assert.equal(Edition.isTradeRoute(path), false, path);
  }
});

test('competition HUD removes trade status data and blocks trade endpoints', async t => {
  const HUDServer = require('../services/hud-server');
  const bus = { on() {}, emit() {} };
  const hud = new HUDServer({
    eventBus: bus,
    agent: { decide: async () => { throw new Error('approval should be inaccessible'); } },
    status: () => ({ ready: true, trade: { mode: 'paper' } }),
    services: {
      overview: async () => ({ ready: true, trade: { mode: 'paper' } }),
      youtube: { configured: () => false, slots: () => [] },
    },
    port: 0,
  });
  hud.start();
  await new Promise(resolve => hud.server.once('listening', resolve));
  t.after(() => new Promise(resolve => hud.server.close(resolve)));

  const request = (pathname, method = 'GET', body = '') => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: hud.server.address().port, path: pathname, method,
      headers: body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {} }, res => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(body || '{}') }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });

  const get = pathname => request(pathname);
  const edition = await get('/api/edition');
  assert.deepEqual(edition.body, { name: 'competition', trade: false });
  const overview = await get('/api/overview');
  assert.equal(overview.status, 200);
  assert.equal('trade' in overview.body, false);
  const status = await get('/api/status');
  assert.equal('trade' in status.body, false);
  const setup = await get('/api/setup');
  assert.equal('trade' in setup.body, false);
  assert.equal((await get('/api/trade/status')).status, 404);
  assert.equal((await get('/api/creator/paper-trading')).status, 404);
  assert.equal((await request('/api/setup/trade', 'POST', JSON.stringify({ mode: 'demo', enabled: true }))).status, 404);

  const { db } = require('../services/core/db');
  const tradeApproval = db.prepare("INSERT INTO approvals(tool,args,reason,channel) VALUES (?,?,?,?)")
    .run('trade_paper_session', '{}', 'profile isolation test', 'hud').lastInsertRowid;
  const approvals = await get('/api/approvals');
  assert.ok(!approvals.body.some(row => row.tool === 'trade_paper_session'));
  assert.equal((await request(`/api/approvals/${tradeApproval}/approve`, 'POST', '{}')).status, 404);
});
