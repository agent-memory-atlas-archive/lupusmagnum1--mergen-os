// Mergen OS - Skill Factory v2 sandbox worker (Faz 4). YALNIZCA evaluator.js tarafindan worker_threads ile baslatilir.
// Ortam bos (env: {}); ag, alt surec, dinamik kod, surec kontrolu ve yazma API'si yok. Modul yukleme izin listesi:
// path, crypto ve salt-okunur, taslagin fixtures/ + evals/ klasoruyle sinirli bir fs cephesi. Arac cagrilari mock ve reddedilir.
// Sonuc yalnizca parentPort ile ust surece doner; bu betik hicbir dosyaya yazmaz.
'use strict';
const { parentPort, workerData } = require('worker_threads');
const Module = require('module');
const path = require('path');
const realFs = require('fs');

const violations = []; const toolCalls = [];
const deny = (what) => { violations.push(what); const e = new Error('SANDBOX_DENIED: ' + what); e.sandbox = true; return e; };
const { dir, handlerFile, cases } = workerData;
const ALLOWED_READ = ['fixtures', 'evals'].map(d => path.join(dir, d));

// Salt-okunur fs cephesi: yalniz fixtures/ ve evals/ altinda, gercek yol kontrolu ile
function within(p) {
  let full; try { full = realFs.realpathSync(path.resolve(dir, String(p))); } catch (e) { full = path.resolve(dir, String(p)); }
  return ALLOWED_READ.some(r => full === r || full.startsWith(r + path.sep));
}
const guardRead = fn => (p, ...a) => { if (!within(p)) throw deny('fs read outside fixtures/evals: ' + path.basename(String(p))); return fn(p, ...a); };
const fsFacade = Object.freeze({
  readFileSync: guardRead(realFs.readFileSync), existsSync: p => within(p) && realFs.existsSync(p), readdirSync: guardRead(realFs.readdirSync), statSync: guardRead(realFs.statSync),
});
const PURE = { path, 'node:path': path, crypto: require('crypto'), 'node:crypto': require('crypto'), fs: fsFacade, 'node:fs': fsFacade };

// Modul yukleme izin listesi (handler'in kendisi haric her require buradan gecer)
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (parent && parent.filename === handlerFile) {
    if (Object.prototype.hasOwnProperty.call(PURE, request)) return PURE[request];
    throw deny('module: ' + String(request).slice(0, 60));
  }
  return origLoad.apply(this, arguments);
};

// Ag, dinamik kod ve surec kontrolu kapatilir
for (const k of ['fetch', 'WebSocket', 'XMLHttpRequest', 'EventSource', 'Request', 'Response', 'Headers']) { try { Object.defineProperty(globalThis, k, { get() { throw deny('network: ' + k); }, configurable: false }); } catch (e) {} }
const noCode = (n) => function () { throw deny('dynamic code: ' + n); };
globalThis.eval = noCode('eval');
const ctorProtos = [function () {}, async function () {}, function* () {}, async function* () {}].map(f => Object.getPrototypeOf(f));
for (const p of ctorProtos) { try { Object.defineProperty(p, 'constructor', { value: noCode('Function'), writable: false, configurable: false }); } catch (e) {} }
try { Object.defineProperty(globalThis, 'Function', { value: noCode('Function'), writable: false, configurable: false }); } catch (e) {}
for (const k of ['exit', 'kill', 'abort', 'binding', '_linkedBinding', 'dlopen', 'chdir', 'setuid', 'setgid', 'reallyExit', 'send']) { try { Object.defineProperty(process, k, { value: () => { throw deny('process: ' + k); }, configurable: false }); } catch (e) {} }

function mockCtx() {
  return Object.freeze({ dryRun: true, sandbox: true, log: () => {}, tool: (name) => { toolCalls.push(String(name).slice(0, 60)); throw deny('tool call: ' + String(name).slice(0, 60)); } });
}

function check(expect, out) {
  if (!expect || expect.type === 'object') return out !== null && typeof out === 'object' && !Array.isArray(out) ? null : 'output is not an object';
  if (expect.type === 'field-equals') return out && out[expect.field] === expect.value ? null : `field ${expect.field} != expected`;
  if (expect.type === 'has-fields') { const miss = (expect.fields || []).filter(f => !(out && f in out)); return miss.length ? 'missing fields: ' + miss.join(',') : null; }
  return 'unknown expectation';
}

(async () => {
  const results = [];
  let h;
  try { h = require(handlerFile); } catch (e) { parentPort.postMessage({ loaded: false, error: String(e && e.message || e).slice(0, 300), results, violations, toolCalls }); return; }
  const fn = h && (typeof h.dryRun === 'function' ? h.dryRun : typeof h.run === 'function' ? h.run : null);
  for (const c of cases) {
    if (!fn) { results.push({ id: c.id, fixture: c.fixture, pass: false, detail: 'handler has no run/dryRun' }); continue; }
    try {
      const out = await fn(JSON.parse(JSON.stringify(c.input)), mockCtx());
      const err = check(c.expect, out);
      results.push({ id: c.id, fixture: c.fixture, pass: !err, detail: err || 'ok' });
    } catch (e) { results.push({ id: c.id, fixture: c.fixture, pass: false, detail: String(e && e.message || e).slice(0, 300) }); }
  }
  parentPort.postMessage({ loaded: true, results, violations, toolCalls });
})();
