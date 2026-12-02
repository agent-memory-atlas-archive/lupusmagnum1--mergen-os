// MERGEN_TEST_MODE=1 altinda calisan alt surec: yeni modullerin pasif/salt-okunur kaldigini dogrular ve JSON rapor basar.
// Ust surec (f7-test-mode.test.js) semayi onceden normal modda olusturur; bu surec yalnizca okur.
const http = require('http');
global.fetch = async u => { throw new Error('TEST: ag yasak ' + String(u).replace(/\?.*/, '')); };
const out = {}; const bus = { logs: [], on() {}, emit(e, d) { this.logs.push(String((d && d.message) || '')); } };
const tryErr = async f => { try { await f(); return null; } catch (e) { return e.message; } };

(async () => {
  const safety = require('../../services/core/safety'); safety.attach(bus); out.testMode = safety.TEST_MODE;
  const Integrations = require('../../services/integrations'); const I = new Integrations({ eventBus: bus, services: {} });
  out.integrationTest = (await I.test('gmail')).mode;
  out.integrationsList = I.list().length;
  const PcUse = require('../../services/pcuse'); const P = new PcUse({ eventBus: bus, agent: null, services: {} });
  out.pcuseEnable = await tryErr(() => P.setEnabled(true));
  out.pcuseStatus = !!P.status();
  const LongForm = require('../../services/longform'); const Pipeline = require('../../services/longform-pipeline');
  const pl = new Pipeline({ eventBus: bus, llm: {}, studio: { enqueue() { throw new Error('render olmamali'); } }, longform: {} }); pl.startTimers();
  out.pipelineTimer = !!pl.timer;
  out.pipelineApprove = await tryErr(() => pl.approveRender(1));
  const LLM = require('../../services/core/llm'); const llm = new LLM(bus);
  const Social = require('../../services/social-drafts'); const so = new Social({ eventBus: bus, llm, services: {} });
  out.socialGenerate = await tryErr(() => so.generate({ platform: 'x', topic: 'x' }));
  out.opsExport = await tryErr(() => require('../../services/ops-dashboard').exportTo('json', {}, llm));
  out.opsCollect = !!require('../../services/ops-dashboard').collect({}, llm).pipeline;
  out.dbWrite = (() => { const r = require('../../services/core/db').db.prepare("INSERT INTO integrations(service) VALUES ('x')").run(); return r.changes; })();

  const HUDServer = require('../../services/hud-server');
  const hud = new HUDServer({ eventBus: bus, agent: { requestApproval() { throw new Error('onay olmamali'); } }, services: { integrations: I, pcuse: P, longformPipeline: pl, socialDrafts: so, llm }, port: 0 });
  hud.start(); await new Promise(r => hud.server.on('listening', r)); const port = hud.server.address().port;
  const call = (method, p, body) => new Promise(res => { const r = http.request({ host: '127.0.0.1', port, method, path: p, headers: { host: '127.0.0.1:' + port, 'content-type': 'application/json' } }, x => { let d = ''; x.on('data', c => d += c); x.on('end', () => res(x.statusCode)); }); if (body) r.write(JSON.stringify(body)); r.end(); });
  out.hud = {
    getIntegrations: await call('GET', '/api/integrations'), getOps: await call('GET', '/api/ops-dashboard'), getPcuse: await call('GET', '/api/pcuse/status'), getSocial: await call('GET', '/api/social-drafts'), getPipeline: await call('GET', '/api/pipeline'),
    postConnect: await call('POST', '/api/integrations/gmail/connect'), postIntegrationTest: await call('POST', '/api/integrations/gmail/test'), postPcuseEnable: await call('POST', '/api/pcuse/enable', { enabled: true }),
    postPipeline: await call('POST', '/api/pipeline', { title: 'x' }), postSocial: await call('POST', '/api/social-drafts/generate', { platform: 'x', topic: 'x' }), postExport: await call('POST', '/api/ops/export', { format: 'json' }), postLlmSelect: await call('POST', '/api/llm/select', { provider: 'local' }),
  };
  hud.server.close();
  out.testModeLogged = bus.logs.some(l => l.includes('[TEST-MODE]'));
  process.stdout.write(JSON.stringify(out));
  process.exit(0);
})().catch(e => { process.stdout.write(JSON.stringify({ fatal: e.stack })); process.exit(1); });
