// Sprint: Kokoro otomatik baslatma, yetenek manifestosu, YouTube yukleme baglama + amac sablonlari, paper oturum sozlesmesi.
// Gercek surec, ag, OAuth, yukleme, emir veya dis yazma YOK: sahte spawn/fetch, gecici dizin, saf sozlesmeler.
const { tmp } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const K = require('../services/kokoro-runtime');
const P = require('./helpers/edition').TRADE ? require('../services/paper-trade-contract') : null;
const M = require('../services/capability-matrix');
const MF = require('../scripts/capability-manifesto');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// Sahte surec + sahte saglik ucu. healthy(): o anki saglik yaniti.
function rig(over = {}) {
  const r = { spawns: [], children: [], healthy: false, logs: [] };
  r.spawnImpl = (file, args, opts) => { const c = new EventEmitter(); c.stdout = new EventEmitter(); c.stderr = new EventEmitter(); c.killed = []; c.kill = s => { c.killed.push(s || 'default'); if (!r.ignoreTerm || s === 'SIGKILL') setImmediate(() => c.emit('exit', null)); return true; };
    r.spawns.push({ file, args, opts }); r.children.push(c); if (r.onSpawn) r.onSpawn(c); return c; };
  r.fetchImpl = async () => ({ ok: r.healthy, json: async () => ({ ok: true, provider: 'kokoro_local' }) });
  const py = path.join(tmp, 'py.exe'), script = path.join(tmp, 'voice.py'); fs.writeFileSync(py, ''); fs.writeFileSync(script, '');
  r.rt = new K({ log: m => r.logs.push(m), killed: () => false, spawnImpl: r.spawnImpl, fetchImpl: r.fetchImpl, testMode: false, enabled: true, python: py, script, logDir: path.join(tmp, 'logs-' + Math.random().toString(16).slice(2)),
    sleep: () => new Promise(x => setImmediate(x)), limits: { pollMs: 1, cooldownMs: 1, stopGraceMs: 1, startTimeoutMs: 2000 }, ...over });
  return r;
}
const settle = async (n = 20) => { for (let i = 0; i < n; i++) await new Promise(x => setImmediate(x)); };

test('Kokoro: baslatma, saglik, sabit komut, yalniz izinli ortam, log dosyasi', async () => {
  const r = rig(); r.onSpawn = () => { r.healthy = true; };
  const s = await r.rt.start(); assert.equal(s.state, 'ready'); assert.equal(s.managed, true); assert.equal(s.fallback, false); assert.equal(r.spawns.length, 1);
  assert.deepEqual(r.spawns[0].args.map(a => path.basename(a)), ['-u', 'voice.py', 'serve']); assert.equal(r.spawns[0].opts.shell, undefined); assert.equal(r.spawns[0].opts.env.MERGEN_VOICE_PORT, '8769');
  assert.equal(Object.keys(r.spawns[0].opts.env).some(k => /KEY|TOKEN|SECRET|PASSWORD/i.test(k)), false);
  r.children[0].stdout.emit('data', Buffer.from('hazir\n')); await settle(); assert.ok(fs.existsSync(r.rt.logFile));
  assert.equal((await r.rt.start()).state, 'ready'); assert.equal(r.spawns.length, 1, 'ikinci baslatma yeni surec acmaz');
  assert.equal((await r.rt.stop()).state, 'stopped'); await settle(); assert.equal(r.spawns.length, 1, 'durdurulan sunucu yeniden baslatilmaz');
});

test('Kokoro: zaten calisan sunucu, test modu, kill switch, kapali ayar ve eksik kurulumda surec acilmaz', async () => {
  let r = rig(); r.healthy = true; assert.equal((await r.rt.start()).state, 'external'); assert.equal(r.spawns.length, 0);
  r = rig({ testMode: true }); assert.equal((await r.rt.start()).lastError, 'TEST_MODE'); assert.equal(r.spawns.length, 0);
  r = rig({ killed: () => true }); assert.equal((await r.rt.start()).lastError, 'KILL_SWITCH_ACTIVE'); assert.equal(r.spawns.length, 0);
  r = rig({ enabled: false }); assert.equal((await r.rt.start()).state, 'disabled'); assert.equal(r.spawns.length, 0);
  r = rig({ python: path.join(tmp, 'yok.exe') }); assert.equal((await r.rt.start()).lastError, 'KOKORO_RUNTIME_NOT_INSTALLED'); assert.equal(r.spawns.length, 0);
});

test('Kokoro: cokme -> en cok 3 yeniden baslatma, sonra durur; nazik durdurma SIGTERM sonra SIGKILL', async () => {
  const r = rig(); r.onSpawn = c => { r.healthy = true; setImmediate(() => { r.healthy = false; c.emit('exit', 1); }); };
  await r.rt.start(); await settle(200);
  assert.equal(r.spawns.length, 1 + K.LIMITS.maxRestarts); assert.equal(r.rt.status().state, 'failed'); assert.equal(r.rt.status().lastError, 'KOKORO_RESTART_LIMIT_REACHED');
  await settle(50); assert.equal(r.spawns.length, 4, 'sinirdan sonra yeniden baslatma yok');
  const g = rig(); g.onSpawn = () => { g.healthy = true; }; g.ignoreTerm = true; await g.rt.start(); await g.rt.stop();
  assert.deepEqual(g.children[0].killed, ['SIGTERM', 'SIGKILL']);
  assert.deepEqual([K.LIMITS.maxRestarts, K.LIMITS.cooldownMs, K.LIMITS.stopGraceMs, K.LIMITS.logMaxBytes, K.LIMITS.logFiles], [3, 10000, 5000, 10 * 1024 * 1024, 5]);
});

test('Kokoro: log dondurme ve app.js baglantisi; matris otomatik baslatma durumunu gosterir', () => {
  const d = path.join(tmp, 'rot'); fs.mkdirSync(d); const f = path.join(d, 'kokoro-server.log'); fs.writeFileSync(f, 'x'.repeat(50)); fs.writeFileSync(f + '.1', 'eski');
  assert.equal(K.rotate(f, 10, 5), true); assert.equal(fs.existsSync(f), false); assert.equal(fs.readFileSync(f + '.1', 'utf8').length, 50); assert.equal(fs.readFileSync(f + '.2', 'utf8'), 'eski'); assert.equal(K.rotate(f, 10, 5), false);
  const app = src('app.js'); assert.match(app, /bootStep\('kokoro', \(\) => services\.kokoroRuntime\.start\(\)\)/); assert.match(app, /'patterns', 'kokoro'/); assert.match(app, /kokoroRuntime\.stopNow\(\)/);
  const code = src('services/kokoro-runtime.js').replace(/^\s*\/\/.*$/gm, ''); assert.doesNotMatch(code, /schtasks|shell:\s*true|exec\(|0\.0\.0\.0|edge|chatterbox/i);
  const row = M.build({ kokoro: false, kokoroRuntime: 'failed' }).rows.find(x => x.id === 'kokoro'); assert.match(row.blocker, /auto-start: failed/);
  assert.equal(M.build({ kokoro: true, kokoroRuntime: 'ready' }).rows.find(x => x.id === 'kokoro').state, 'ACTIVE');
});

test('manifesto: gecerli Markdown, matrisle tutarli, durum degismediyse dosya degismez', () => {
  const m = M.build({ kokoro: true, ffprobe: true, pcUse: true, costGuardrails: 'enforcing', workflows: { enabled: 18, total: 82 }, connectors: { total: 34, read: 24, write: 5, communication: 5 }, youtube: { configured: true }, budget: [{ scope: 'llm-daily', state: 'ok', limitUSD: 1 }] });
  const a = MF.update(m, { existing: '', date: '2026-10-06', commit: 'abc1234' }); assert.equal(a.changed, true);
  for (const h of ['# Mergen Yetenek Manifestosu', '## 1. Özet', '## 2. Yetenek matrisi', '## 3. Yapabildikleri', '## 4. Sınırlı olanlar ve yapamadıkları', '## 5. Dış bağımlılıklar', '## 6. Onay kapıları', '## 7. Güvenlik sınırları', '## 8. Güncelleme geçmişi']) assert.ok(a.text.includes(h), h);
  const table = a.text.split('\n').filter(l => /^\| .* \| `[A-Z_]+` \|/.test(l)); assert.equal(table.length, m.rows.length); for (const r of m.rows) assert.ok(table.some(l => l.includes('`' + r.state + '`') && l.startsWith('| ' + r.name + ' |')), r.id);
  for (const l of table) assert.equal(l.split('|').length, 6, 'tablo sutunlari bozulmadi');
  if (require('./helpers/edition').TRADE) assert.match(a.text, /Live execution not implemented/); assert.match(a.text, /ilk üretim/); assert.doesNotMatch(a.text, /[A-Za-z]:\\|undefined|\[object/);
  const b = MF.update(m, { existing: a.text, date: '2026-10-07', commit: 'def5678' }); assert.equal(b.changed, false); assert.equal(b.text, a.text);
  const m2 = M.build({ kokoro: false, ffprobe: true }); const c = MF.update(m2, { existing: a.text, date: '2026-10-07' }); assert.equal(c.changed, true);
  assert.equal(MF.readHistory(c.text).lines.length, 2); assert.match(c.text, /Kokoro: ACTIVE → READY_BUT_EXTERNAL_DEPENDENCY_MISSING/);
  const s = src('scripts/capability-manifesto.js'); assert.doesNotMatch(s, /git', \['(commit|add|push)|method:\s*'POST'/); assert.match(s, /yalniz yerel HUD adresi/);
});

// YouTube baglama sozlesmesi (services/youtube-binding.js) eski kisa video hattiyla 2026-10-17'de kaldirildi.
test('paper oturum sozlesmesi: risk sinirlari, birebir tek kullanimlik onay, live her durumda reddedilir', require('./helpers/edition').needTrade, () => {
  const REQ = o => ({ mode: 'paper', target: 'local_paper', symbol: 'BTCUSDT', strategy: 'grid', risk: P.riskPolicy(), budgetCapUSD: 0, ...o });
  const p = P.sessionProposal(REQ(), { killSwitch: false }); assert.equal(p.ok, true); assert.equal(p.risk, 'money'); assert.equal(p.args.realMoney, false); assert.equal(p.args.liveExecution, 'not_implemented'); assert.equal(p.args.singleUse, true);
  assert.ok(p.display.includes('Live execution not implemented')); assert.ok(p.display.includes('Daily loss limit 3%'));
  const D = (o, code) => { const x = P.sessionProposal(REQ(o), { killSwitch: false }); assert.equal(x.ok, false); assert.ok(x.reasonCode === code || (x.problems || []).includes(code), code + ' <- ' + x.reasonCode); };
  D({ mode: 'live' }, 'PAPER_LIVE_EXECUTION_NOT_IMPLEMENTED'); D({ target: 'binance_live' }, 'PAPER_TARGET_INVALID'); D({ mode: 'demo' }, 'PAPER_TARGET_INVALID'); D({ symbol: 'btc' }, 'PAPER_SYMBOL_INVALID');
  D({ risk: P.riskPolicy({ maxDailyLossPct: 9 }) }, 'PAPER_DAILY_LOSS_LIMIT_INVALID'); D({ risk: P.riskPolicy({ maxPositionPct: 80 }) }, 'PAPER_POSITION_CAP_INVALID'); D({ risk: P.riskPolicy({ maxOrders: 500 }) }, 'PAPER_ORDER_COUNT_INVALID');
  D({ risk: { ...P.riskPolicy(), killSwitchStopsSession: false } }, 'PAPER_STOP_RULES_REQUIRED'); D({ budgetCapUSD: 5 }, 'PAPER_BUDGET_CAP_MUST_BE_ZERO'); D({ apiKey: 'x' }, 'PAPER_SECRET_FIELD_REJECTED');
  assert.equal(P.sessionProposal(REQ()).reasonCode, 'PAPER_KILL_SWITCH_ACTIVE');
  assert.equal(P.sessionProposal(REQ({ mode: 'demo', target: 'binance_demo' }), { killSwitch: false }).ok, true);
  assert.equal(P.sessionDecision(REQ(), null, { killSwitch: false }).reasonCode, 'PAPER_SESSION_APPROVAL_REQUIRED');
  assert.equal(P.sessionDecision(REQ(), { id: 7, bindingHash: p.bindingHash, consumed: false }, { killSwitch: false }).ok, true);
  assert.equal(P.sessionDecision(REQ(), { id: 7, bindingHash: p.bindingHash, consumed: true }, { killSwitch: false }).ok, false, 'tuketilmis onay');
  assert.equal(P.sessionDecision(REQ({ symbol: 'ETHUSDT' }), { id: 7, bindingHash: p.bindingHash }, { killSwitch: false }).ok, false, 'degisen istek');
  if (require('./helpers/edition').TRADE) assert.doesNotMatch(src('services/paper-trade-contract.js').replace(/^\s*\/\/.*$/gm, ''), /fetch\(|INSERT |trade_orders|require\('\.\/trader'\)/);
});

test('Kokoro: model dogrulanamazsa hazir sayilmaz, surec durdurulur, yeniden denenmez; MERGEN_HOME aktarilmaz', async () => {
  const r = rig(); r.fetchImpl = async () => ({ ok: r.healthy, json: async () => ({ ok: true, provider: 'kokoro_local', model_verified: false }) }); r.rt.fetchImpl = r.fetchImpl; r.onSpawn = () => { r.healthy = true; };
  const s = await r.rt.start(); assert.equal(s.state, 'failed'); assert.equal(s.lastError, 'VOICE_MODEL_UNVERIFIED'); await settle(50); assert.equal(r.spawns.length, 1);
  assert.equal('MERGEN_HOME' in r.spawns[0].opts.env && r.spawns[0].opts.env.KOKORO_DIR === undefined, false, 'model koku ortamdaki MERGEN_HOME a birakilmaz');
  assert.equal(src('services/kokoro-runtime.js').includes("'MERGEN_HOME'"), false);
});

test('workflow maliyet atfi: yalniz workflow baglamindaki cagrilar yazilir; sure, hata ve fiyatsiz cagri sayilir; olcum workflow u bozmaz', async () => {
  const W = require('../services/operator/workflow-cost'); const mem = new Map();
  W.useStore({ get: k => mem.get(k) || null, put: (k, v) => mem.set(k, v), keys: () => [...mem.keys()], del: k => mem.delete(k) });
  assert.equal(W.recordLLM('gemini', 'gemini-2.5-flash', 100, 50), false, 'baglam yokken atif yok'); assert.equal(mem.size, 0);
  let t = 1000; const now = () => t; const D = '2026-10-06';
  const out = await W.run({ id: 3, name: 'Opportunity scan' }, async () => { W.recordLLM('gemini', 'gemini-2.5-flash', 1000000, 1000000); await new Promise(r => setImmediate(r)); W.recordLLM('unknown', 'model-x', 10, 10); t += 2500; return 'ok'; }, { now, day: D });
  assert.equal(out, 'ok');
  await assert.rejects(() => W.run({ id: 8, name: 'Daily video' }, async () => { W.recordLLM('gemini', 'gemini-2.5-flash', 10, 10); t += 400; throw new Error('x'); }, { now, day: D }), /x/);
  await Promise.all([W.run({ id: 1, name: 'A' }, async () => { await new Promise(r => setImmediate(r)); W.recordLLM('unknown', 'm', 1, 1); }, { now, day: D }), W.run({ id: 2, name: 'B' }, async () => { W.recordLLM('unknown', 'm', 2, 2); }, { now, day: D })]);
  const s = W.summary(D); const by = id => s.rows.find(r => r.id === String(id));
  assert.equal(by(3).runs, 1); assert.equal(by(3).llmCalls, 2); assert.equal(by(3).tokensIn, 1000010); assert.equal(by(3).unpricedCalls, 1); assert.equal(by(3).lastDurationMs, 2500); assert.ok(by(3).estCostUSD > 0);
  assert.equal(by(8).failures, 1); assert.equal(by(8).durationMs, 400); assert.equal(by(1).tokensIn, 1, 'es zamanli workflowlar karismaz'); assert.equal(by(2).tokensIn, 2);
  assert.equal(s.rows[0].id, '3'); assert.equal(s.totals.llmCalls, 5); assert.equal(s.readOnly, true);
  W.useStore({ get: () => { throw new Error('db'); }, put: () => { throw new Error('db'); }, keys: () => [], del: () => {} });
  assert.equal(await W.run({ id: 9, name: 'Z' }, async () => { W.recordLLM('gemini', 'gemini-2.5-flash', 1, 1); return 7; }, { day: D }), 7, 'depolama hatasi workflow u bozmaz'); assert.deepEqual(W.summary(D).rows, []);
  assert.ok(src('services/core/scheduler.js').includes("workflow-cost').run({ id: s.id, name: s.name }")); assert.ok(src('services/core/llm.js').includes("workflow-cost').recordLLM(p.name, p.model, u.in, u.out)"));
  assert.ok(src('services/hud/routes-ops.js').includes("'/api/workflow-cost'")); const wc = src('services/operator/workflow-cost.js'); assert.equal(wc.includes('throw new Error'), false); assert.equal((wc.match(/CREATE TABLE/g) || []).length, 1); assert.ok(wc.includes('CREATE TABLE IF NOT EXISTS ops_state'));
});
