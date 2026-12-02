// Trader acil durdurma: yalniz enabled=false, yalniz POST + yerel, kill switch acikken calisir, audit'li, idempotent,
// baska hicbir ayar degismez, trader'i acmanin yolu yok. Gercek borsa/paper emri yok (tick cagrilmaz, ag yok).
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const { db } = require('../services/core/db');
const Trader = require('../services/trader');
const R = require('../services/hud/routes-trade-safety');

function mkTrader() { const t = new Trader({ eventBus: bus() }); t.configure({ enabled: true }); return t; }
function capture(trader, remote = false) {
  const routes = [];
  const router = { hud: { services: { trader }, eventBus: bus() }, add(method, p, handler, opts) { routes.push({ method, p, handler, opts: opts || {} }); return this; } };
  R(router);
  return routes;
}
async function call(route, body) {
  let out = null; await route.handler({ json: (code, j) => { out = { code, j }; }, body: async () => body, req: { headers: {} } }); return out;
}
const snapshotState = () => Object.fromEntries(db.prepare('SELECT k,v FROM trade_state').all().map(r => [r.k, r.v]));
const auditRows = action => db.prepare('SELECT actor, action, detail FROM audit WHERE action=? ORDER BY id').all(action).map(r => ({ ...r }));

test('yalniz POST ve yalniz yerel; tek route; trader acma yolu yok', () => {
  const routes = capture(mkTrader());
  assert.equal(routes.length, 1);
  assert.equal(routes[0].method, 'POST'); assert.equal(routes[0].p, '/api/trade/emergency-disable'); assert.equal(routes[0].opts.local, true);
  const src = fs.readFileSync(path.join(__dirname, '..', 'services', 'hud', 'routes-trade-safety.js'), 'utf8').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(src, /enabled:\s*true/); assert.doesNotMatch(src, /body\(\)/, 'istek govdesi okunmaz');
  assert.doesNotMatch(src, /setMode|reset\(|strategy|symbol|gridPct|apiKey/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'services', 'hud-server.js'), 'utf8'), /ROUTE_MODULES = \[[^\]]*'trade-safety'/);
});

test('enabled=false uygular; trader.configure cagrilir; audit (trade:config + trade:emergency-disable) olusur', async () => {
  const t = mkTrader(); const spy = []; const orig = t.configure.bind(t); t.configure = a => { spy.push(a); return orig(a); };
  const before = auditRows('trade:config').length;
  const r = await call(capture(t)[0], { enabled: true, mode: 'live', strategy: 'dca', symbol: 'ETHUSDT', killSwitch: false });
  assert.equal(r.code, 200); assert.equal(r.j.enabled, false); assert.equal(r.j.previousEnabled, true); assert.equal(r.j.result, 'disabled');
  assert.deepEqual(spy, [{ enabled: false }], 'yalniz tek alan, sabit false; govde yok sayilir');
  assert.equal(t.cfg.enabled, false); assert.equal(t.cfg.mode, 'paper'); assert.equal(t.cfg.strategy.name, 'grid'); assert.equal(t.cfg.strategy.symbol, 'BTCUSDT');
  assert.equal(auditRows('trade:config').length, before + 1);
  const ed = auditRows('trade:emergency-disable').pop(); assert.equal(ed.actor, 'user'); assert.deepEqual(JSON.parse(ed.detail), { source: 'hud-local', previousEnabled: true, enabled: false, result: 'disabled' });
  for (const k of Object.keys(r.j)) assert.ok(['ok', 'enabled', 'previousEnabled', 'changed', 'mode', 'result'].includes(k), 'yanitta fazladan alan: ' + k);
});

test('enabled=true istegi trader i acamaz (govde ne olursa olsun)', async () => {
  const t = mkTrader(); const route = capture(t)[0];
  await call(route, { enabled: true });
  assert.equal(t.cfg.enabled, false);
  const r2 = await call(route, { enabled: true, action: 'enable' }); assert.equal(r2.j.enabled, false); assert.equal(t.cfg.enabled, false);
});

test('kill switch acikken calisir', async () => {
  const guard = require('../services/core/guard'); const orig = guard.killed; guard.killed = () => true;
  try { const t = mkTrader(); const r = await call(capture(t)[0]); assert.equal(r.code, 200); assert.equal(t.cfg.enabled, false); } finally { guard.killed = orig; }
});

test('idempotent: zaten kapaliysa config yazilmaz, yalniz sonuc kaydi', async () => {
  const t = mkTrader(); const route = capture(t)[0];
  await call(route);
  const cfgAudits = auditRows('trade:config').length; const state = snapshotState();
  const r = await call(route); assert.equal(r.code, 200); assert.equal(r.j.changed, false); assert.equal(r.j.result, 'already-disabled');
  assert.equal(auditRows('trade:config').length, cfgAudits, 'ikinci cagride configure yok');
  assert.deepEqual(snapshotState(), state, 'trade_state degismedi');
});

test('config disi alanlar ve portfoy/gecmis/emirler degismez', async () => {
  const t = mkTrader();
  db.prepare("INSERT INTO trade_orders(mode,strategy,symbol,side,qty,price,quote,note) VALUES ('paper','grid','BTCUSDT','sell',0.001,80000,80,'test')").run();
  const orders = db.prepare('SELECT * FROM trade_orders').all().map(r => ({ ...r }));
  const s0 = snapshotState(); const cfg0 = JSON.parse(s0.cfg);
  await call(capture(t)[0]);
  const s1 = snapshotState(); const cfg1 = JSON.parse(s1.cfg);
  assert.deepEqual({ ...cfg1, enabled: undefined }, { ...cfg0, enabled: undefined }, 'enabled disinda cfg ayni');
  assert.equal(cfg0.enabled, true); assert.equal(cfg1.enabled, false);
  for (const k of Object.keys(s0).filter(k => k !== 'cfg')) assert.equal(s1[k], s0[k], 'trade_state.' + k);
  assert.deepEqual(db.prepare('SELECT * FROM trade_orders').all().map(r => ({ ...r })), orders);
});

test('trader yuklenmemisse fail-closed hata; disabled sonrasi tick emir uretmez', async () => {
  const r = await call(capture(null)[0]); assert.equal(r.code, 500); assert.equal(r.j.ok, false);
  const t = mkTrader(); await call(capture(t)[0]);
  let priced = false; const T = require('../services/trader'); // tick enabled=false iken fiyat cekmeden/emir vermeden doner
  t.order = () => { throw new Error('emir uretilmemeli'); };
  global.__fetchCalled = false; await t.tick().catch(e => { if (/emir uretilmemeli/.test(e.message)) throw e; });
  void priced; void T;
  assert.equal(t.cfg.enabled, false);
});
