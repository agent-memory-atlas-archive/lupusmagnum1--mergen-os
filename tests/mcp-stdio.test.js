// Yerel (stdio) MCP sunuculari (K4a): komut cozumu ve kabuk/gizli deger reddi, onaya baglanma, onaysiz/degisen komutla
// baslamama, gercek alt surecle (sahte sunucu, ag yok) baglanma, yalniz salt-okunur arac, suzulmus ortam, sunucu isteginin
// reddi, kaldirmada onayin silinmesi, kill switch. Gecici DB (helpers/env).
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const MS = require('../services/mcp-stdio');
const Client = require('../services/core/mcp-stdio');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const code = fn => { try { fn(); return 'OK'; } catch (e) { return e.code || e.message; } };
const FAKE = path.join(__dirname, 'fixtures', 'fake-mcp-server.js');
const live = { testMode: false, killed: () => false };
const bus = () => ({ logs: [], on() {}, emit(e, d) { this.logs.push(e + ' ' + ((d && d.message) || '')); } });

test('komut cozumu: baslaticilar ve tam yol; kabuk, betik, gizli deger, gecersiz ad/arguman/klasor reddedilir', () => {
  const r = MS.resolve({ name: 'Files', command: 'node', args: [FAKE] }); assert.deepEqual([r.name, r.spec.exe, r.spec.argv, r.spec.cwd], ['files', process.execPath, [FAKE], os.homedir()]); assert.match(r.hash, /^[0-9a-f]{64}$/);
  const npx = MS.resolve({ name: 'fs', command: 'npx', args: ['-y', 'pkg'] }, { npxCli: '/x/npx-cli.js' }); assert.deepEqual([npx.spec.exe, npx.spec.argv], [process.execPath, ['/x/npx-cli.js', '-y', 'pkg']]);
  assert.equal(MS.resolve({ name: 'abs', command: process.execPath }).spec.exe, process.execPath);
  for (const [def, c] of [
    [{ name: 'x', command: 'node' }, 'MCPS_NAME_INVALID'], [{ name: '../a', command: 'node' }, 'MCPS_NAME_INVALID'],
    [{ name: 'sh1', command: 'powershell' }, 'MCPS_SHELL_FORBIDDEN'], [{ name: 'sh2', command: 'C:\\Windows\\System32\\cmd.exe' }, 'MCPS_SHELL_FORBIDDEN'],
    [{ name: 'sh3', command: 'C:\\tools\\run.bat' }, 'MCPS_SHELL_FORBIDDEN'], [{ name: 'sh4', command: 'node & calc' }, 'MCPS_COMMAND_INVALID'],
    [{ name: 'un', command: 'notepad' }, 'MCPS_COMMAND_INVALID'], [{ name: 'nf', command: path.join(os.tmpdir(), 'nope-mergen.exe') }, 'MCPS_NOT_FOUND'],
    [{ name: 'ar', command: 'node', args: ['a\nb'] }, 'MCPS_ARGS_INVALID'], [{ name: 'ar2', command: 'node', args: Array(41).fill('a') }, 'MCPS_ARGS_INVALID'],
    [{ name: 'sec', command: 'node', args: ['--token', 'ghp_' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8'] }, 'MCPS_SECRET'],
    [{ name: 'cw', command: 'node', cwd: 'relative/dir' }, 'MCPS_CWD_INVALID'], [{ name: 'cw2', command: 'node', cwd: path.join(os.tmpdir(), 'no-such-mergen-dir') }, 'MCPS_CWD_INVALID'],
  ]) assert.equal(code(() => MS.resolve(def, { npxCli: null })), c, JSON.stringify(def));
  assert.equal(code(() => MS.resolve({ name: 'nx', command: 'npx' }, { npxCli: null })), 'MCPS_NOT_FOUND');
});

test('onay: ekleme yalniz onay ister; onaysiz ve degisen komut baslamaz; onay araci kalici izinle ve uyusmayan ozetle calismaz', async () => {
  const asked = []; const deps = { ...live, requestApproval: (n, a) => { asked.push({ n, a }); return { id: 7 }; } };
  assert.equal(code(() => MS.requestEnable({ name: 'notes', command: 'node', args: [FAKE] }, { ...live })), 'MCPS_QUEUE_UNAVAILABLE');
  assert.equal(code(() => MS.requestEnable({ name: 'notes', command: 'node', args: [FAKE] }, { ...deps, killed: () => true })), 'KILL_SWITCH_ACTIVE');
  assert.equal(code(() => MS.requestEnable({ name: 'notes', command: 'node', args: [FAKE] }, { ...deps, testMode: true })), 'MCPS_TEST_MODE');
  const r = MS.requestEnable({ name: 'notes', command: 'node', args: [FAKE] }, deps);
  assert.deepEqual([r.state, r.approvalId, asked.length, asked[0].n], ['awaiting_approval', 7, 1, 'mcp_stdio_enable']); assert.match(asked[0].a.reason, /fake-mcp-server\.js/); assert.match(asked[0].a.reason, /read-only tools/);
  assert.equal(code(() => MS.client('notes')), 'MCPS_NOT_APPROVED', 'onaydan once surec yok');
  await assert.rejects(MS.enableTool({ name: 'notes', specHash: asked[0].a.specHash }, { approved: true, standing: true }, deps), e => e.code === 'MCPS_APPROVAL_REQUIRED');
  await assert.rejects(MS.enableTool({ name: 'notes', specHash: 'f'.repeat(64) }, { approved: true }, deps), e => e.code === 'MCPS_APPROVAL_MISMATCH');
  const first = asked[0].a.specHash; MS.requestEnable({ name: 'notes', command: 'node', args: [FAKE, '--x'] }, deps);
  await assert.rejects(MS.enableTool({ name: 'notes', specHash: first }, { approved: true }, deps), e => e.code === 'MCPS_APPROVAL_MISMATCH', 'eski onay yeni komutu acmaz');
  const ok = await MS.enableTool({ name: 'notes', specHash: asked[1].a.specHash }, { approved: true }, { ...deps, connectors: { connect: async () => ({ tools: 1, blocked: 2 }) } });
  assert.deepEqual([ok.state, ok.connected, ok.tools], ['approved', true, 1]); assert.equal(MS.list().find(s => s.name === 'notes').approved, true);
  assert.ok(MS.client('notes', { ...live }) instanceof Client);
  MS.revoke('notes'); assert.equal(code(() => MS.client('notes')), 'MCPS_NOT_APPROVED', 'kaldirma onayi siler');
  const T = require('../services/core/tools').byName.mcp_stdio_enable; assert.deepEqual([T.risk, T.internalOnly], ['write', true]);
  assert.match(src('services/core/standing-approvals.js'), /'mcp_stdio_enable'/, 'kalici izin verilemez');
});

test('gercek alt surec: baglanti katmani yalniz salt-okunur araci ekler; ortam suzulur; sunucu istegi reddedilir; kaldirma sureci kapatir', async () => {
  process.env.FAKE_SECRET_TOKEN = 'should-not-pass';
  const asked = []; const deps = { ...live, requestApproval: (n, a) => { asked.push(a); return { id: 1 }; } };
  const C = new (require('../services/connectors'))({ eventBus: bus() });
  MS.requestEnable({ name: 'fakesrv', command: 'node', args: [FAKE] }, deps);
  const res = await MS.enableTool({ name: 'fakesrv', specHash: asked[0].specHash }, { approved: true }, { ...deps, connectors: C });
  try {
    assert.deepEqual([res.connected, res.tools, res.blocked], [true, 1, 2], JSON.stringify(res));
    const { byName } = require('../services/core/tools'); const names = Object.keys(byName).filter(n => n.includes('fakesrv'));
    assert.equal(names.length, 1); const t = byName[names[0]]; assert.equal(t.risk, 'read'); assert.match(t.description, /^\[fakesrv\] Reads a note/);
    const out = await t.run({ id: 'n1' }); assert.equal(out, 'note:n1 env-secret:none', 'token benzeri ortam degiskeni alt surece gecmez');
    const cl = C.clients.fakesrv; await new Promise(r => setTimeout(r, 150)); assert.match(cl.info().stderr, /-32601/, 'sunucu istegi reddedildi'); assert.equal(cl.info().running, true);
    assert.equal(C.list().find(c => c.name === 'fakesrv').kind, 'stdio');
  } finally { C.remove('fakesrv'); delete process.env.FAKE_SECRET_TOKEN; }
  assert.equal(code(() => MS.client('fakesrv')), 'MCPS_NOT_APPROVED'); assert.ok(!Object.keys(require('../services/core/tools').byName).some(n => n.includes('fakesrv')), 'araclar kaldirildi');
});

test('istemci: test modu ve kill switch baslatmaz; kill switch calisan sureci kapatir; yanit yoksa zaman asimi', async () => {
  const spec = { exe: process.execPath, argv: [FAKE], cwd: os.tmpdir() };
  await assert.rejects(new Client(spec, { name: 't1', deps: { testMode: true } }).tools(), /test mode/);
  await assert.rejects(new Client(spec, { name: 't2', deps: { testMode: false, killed: () => true } }).tools(), /kill switch/);
  let killed = false; const c = new Client(spec, { name: 't3', deps: { testMode: false, killed: () => killed } });
  assert.equal((await c.tools()).length, 3); killed = true; await new Promise(r => setTimeout(r, 1300)); assert.equal(c.info().running, false, 'kill switch sureci kapatti');
  const silent = new Client({ exe: process.execPath, argv: ['-e', 'setInterval(()=>{},1000)'], cwd: os.tmpdir() }, { name: 't4', deps: { testMode: false, killed: () => false, rpcMs: 300 } });
  try { await assert.rejects(silent.tools(), /no answer/); } finally { silent.close(); }
});

test('HUD: uclar yerel; Setup Center bolumu yalniz onay istegi acar; modul kabuk kullanmaz', () => {
  const r = src('services/hud/routes-ops.js'); for (const u of ['/api/mcp-stdio', '/api/mcp-stdio/request', '/api/mcp-stdio/remove']) assert.match(r, new RegExp("'" + u.replace(/\//g, '\\/') + "'[^\\n]*\\{ local: true \\}"), u);
  const page = src('apps/hud/setup.html'); assert.match(page, /\/api\/mcp-stdio\/request/); assert.match(page, /one-time approval/); assert.ok(!/mcp_stdio_enable|\/approve\b/.test(page), 'sayfa onay vermez');
  const cl = src('services/core/mcp-stdio.js'); assert.match(cl, /shell: false/); assert.ok(!/shell: true|exec\(/.test(cl));
  assert.match(src('services/connectors.js'), /c\.kind === 'stdio' \? require\('\.\/mcp-stdio'\)\.client\(name\)/);
});

test('K4b: yazan araclar sunucu basina ve yalniz "her cagrida sor" ile; external risk (kalici izin ve plan onayi yok); yikici araclar engelli', async () => {
  const asked = []; const deps = { ...live, requestApproval: (n, a) => { asked.push(a); return { id: 1 }; } };
  const Cx = require('../services/connectors'); const C = new Cx({ eventBus: bus() });
  MS.requestEnable({ name: 'writesrv', command: 'node', args: [FAKE] }, deps);
  await MS.enableTool({ name: 'writesrv', specHash: asked[0].specHash }, { approved: true }, { ...deps, connectors: C });
  try {
    const { byName } = require('../services/core/tools'); const mine = () => Object.keys(byName).filter(n => n.includes('writesrv'));
    assert.equal(mine().length, 1, 'varsayilan: yalniz salt-okunur'); assert.equal(Cx.writeMode('writesrv'), 'off'); assert.equal(C.list().find(c => c.name === 'writesrv').writeMode, 'off');
    assert.throws(() => Cx.setWriteMode('writesrv', 'always'), /mode/);
    assert.deepEqual(Cx.setWriteMode('writesrv', 'approve_each'), { name: 'writesrv', writeMode: 'approve_each' }); const res = await C.connect('writesrv');
    assert.deepEqual([res.tools, res.blocked, res.blockedTools.map(b => b.why)], [2, 1, ['DESTRUCTIVE']]);
    const w = byName[mine().find(n => /write_note/.test(n))]; assert.equal(w.risk, 'external'); assert.match(w.description, /asks for approval every call/);
    const SA = require('../services/core/standing-approvals'); assert.equal(SA.classify(w.name).grantable, false, 'kalici izin verilemez');
    assert.equal(require('../services/core/plan-approval').stepCheck({ tool: w.name, args: {} }).ok, false, 'plan onayina giremez');
    assert.ok(require('../services/core/risk').APPROVAL_RISKS.has('external'), 'her cagri onay ister');
    Cx.setWriteMode('writesrv', 'off'); assert.equal((await C.connect('writesrv')).tools, 1, 'kapatinca yazan arac kalkar');
    const { db } = require('../services/core/db'); db.prepare("INSERT INTO connectors(name,url,kind) VALUES ('cpx','https://example.invalid/mcp','composio') ON CONFLICT(name) DO NOTHING").run();
    assert.throws(() => Cx.setWriteMode('cpx', 'approve_each'), /Composio/);
  } finally { C.remove('writesrv'); }
  assert.match(src('services/hud/routes-ops.js'), /'\/api\/connectors\/write-mode'[^\n]*\{ local: true \}/); assert.match(src('apps/hud/setup.html'), /write tools \(ask every call\)/);
});
