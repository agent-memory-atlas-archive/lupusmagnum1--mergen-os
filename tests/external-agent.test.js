// Harici kod ajani (external-agent/1): Claude Code / Codex gecici git calisma agacinda; sonuc Mergen Code degisiklik kumesine ve birebir onaya.
// Gercek Claude Code / Codex, ag ya da canli DB YOK: sahte surec (stdin'i okuyup calisma agacinda dosya degistirir), gecici git deposu, bellek deposu.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { EventEmitter } = require('events');
const MC = require('../services/devbridge/mergen-code');
const EA = require('../services/devbridge/external-agent');
const ROOT = path.join(__dirname, '..');
const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const mem = () => { const m = {}; return { get: k => (k in m ? JSON.parse(JSON.stringify(m[k])) : null), put: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, audit: () => {} }; };
const SECRET = 'ghp_' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8';
const git = (dir, args) => execFileSync('git', ['-c', 'core.autocrlf=false', '-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd: dir, encoding: 'utf8', windowsHide: true });
let hasGit = true; try { execFileSync('git', ['--version'], { windowsHide: true }); } catch (e) { hasGit = false; }

function repo() {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mg-ea-'))); git(d, ['init', '-q']); git(d, ['config', 'core.autocrlf', 'false']);
  fs.writeFileSync(path.join(d, 'a.txt'), 'one\ntwo\n'); fs.writeFileSync(path.join(d, 'c.txt'), 'gone\n'); git(d, ['add', '.']); git(d, ['commit', '-q', '-m', 'init']); return d;
}
// Sahte ajan: istemi stdin'den alir, act(cwd) ile calisma agacinda dosya degistirir, cikis kodu doner.
function fakeSpawn(act, exit = 0) { const calls = []; const spawn = (file, args, opts) => { const ch = new EventEmitter(); ch.stdout = new EventEmitter(); ch.stderr = new EventEmitter(); ch.pid = 0; ch.kill = () => {};
  ch.stdin = { end: data => setImmediate(() => { calls.push({ file, args, opts, prompt: String(data) }); act(opts.cwd); ch.stdout.emit('data', Buffer.from('edited files\n')); ch.emit('close', exit); }) }; return ch; }; return { calls, spawn }; }
function setup() { const s = mem(); MC.useStore(s); EA.useStore(s); MC._reset(); EA._reset(); const dir = repo(); MC.set({ enabled: true, projectDir: dir }); EA.set({ enabled: true }); return dir; }
function go(agent, act, extra = {}) {
  const events = [], approvals = []; const f = fakeSpawn(act, extra.exit);
  const done = new Promise(res => { const deps = { testMode: false, killed: () => false, spawn: f.spawn, detect: () => ({ claude: { installed: true, path: 'C:\\x\\claude.exe' }, codex: { installed: false, path: null } }),
    requestApproval: (n, a) => { approvals.push({ n, a }); return { id: 7 }; }, emit: e => { events.push(e); if (e.kind === 'agent-end') res(e); }, ...extra.deps };
    EA.useEmitter(deps.emit); MC.useEmitter(deps.emit); events.started = EA.start(agent, extra.prompt || 'Add a third line to a.txt and create b.txt', deps); });
  return done.then(end => ({ end, events, approvals, calls: f.calls }));
}

test('kapilar: kapali, bilinmeyen ajan, kurulu degil, kill switch, test modu, mesgul degil', { skip: !hasGit }, () => {
  setup(); const base = { testMode: false, killed: () => false, requestApproval: () => ({ id: 1 }), detect: () => ({ claude: { installed: true, path: 'claude.exe' }, codex: { installed: false } }) };
  const code = fn => { try { fn(); return 'OK'; } catch (e) { return e.code; } };
  assert.equal(code(() => EA.start('cursor', 'do it', base)), 'EA_AGENT_UNKNOWN');
  assert.equal(code(() => EA.start('codex', 'do it', base)), 'EA_NOT_INSTALLED');
  assert.equal(code(() => EA.start('claude', 'do it', { ...base, killed: () => true })), 'KILL_SWITCH_ACTIVE');
  assert.equal(code(() => EA.start('claude', 'do it', { ...base, testMode: true })), 'EA_TEST_MODE');
  assert.equal(code(() => EA.start('claude', 'token ' + SECRET, base)), 'MC_PROMPT_SECRET', 'gizli deger iceren istem ajana gitmez');
  EA.set({ enabled: false }); assert.equal(code(() => EA.start('claude', 'do it', base)), 'EA_OFF', 'varsayilan kapali; acmak bir sey baslatmaz');
});

test('mutlu yol: gecici agacta degisir, calisma kopyasi degismez, onay karti olusur, silme uygulanmaz, agac kaldirilir', { skip: !hasGit }, async () => {
  const dir = setup(); let wt = null;
  const r = await go('claude', cwd => { wt = cwd; fs.writeFileSync(path.join(cwd, 'a.txt'), 'one\ntwo\nthree\n'); fs.writeFileSync(path.join(cwd, 'b.txt'), 'new\n'); fs.unlinkSync(path.join(cwd, 'c.txt')); });
  assert.equal(r.end.ok, true, JSON.stringify(r.end)); assert.equal(r.end.files, 2); assert.deepEqual(r.end.deleted, ['c.txt']);
  assert.equal(r.approvals.length, 1); assert.equal(r.approvals[0].n, 'mergen_code_apply'); assert.match(r.approvals[0].a.reason, /Claude Code/); assert.match(r.approvals[0].a.files, /a\.txt \(\+1 -0\)/);
  assert.equal(fs.readFileSync(path.join(dir, 'a.txt'), 'utf8'), 'one\ntwo\n', 'kullanicinin calisma kopyasina onaysiz yazilmaz'); assert.ok(!fs.existsSync(path.join(dir, 'b.txt')));
  assert.ok(wt && wt !== dir && !fs.existsSync(wt), 'gecici calisma agaci kaldirildi'); assert.doesNotMatch(git(dir, ['worktree', 'list']), /mergen-agent-/);
  const c = r.calls[0]; assert.ok(!c.args.some(a => /third line/.test(a)), 'istem argumana girmez'); assert.match(c.prompt, /TEMPORARY copy/); assert.match(c.prompt, /third line/);
  assert.ok(c.args.includes('--disallowedTools') && c.args.includes('Bash') && c.args.includes('--strict-mcp-config'), 'komut, ag ve MCP kapali');
  for (const k of Object.keys(c.opts.env)) assert.doesNotMatch(k, /KEY|TOKEN|SECRET|AUTH/i, 'alt surece gizli deger adi gecmez: ' + k);
  // Uygulama yine Mergen Code'un birebir onayindan: onayla uygulaninca dosyalar yazilir
  const ch = MC.change(r.end.changeId); assert.equal(ch.files.length, 2);
  const a = r.approvals[0].a; const out = MC.apply(a, { approved: true }, { testMode: false, killed: () => false });
  assert.equal(out.state, 'applied'); assert.equal(fs.readFileSync(path.join(dir, 'a.txt'), 'utf8'), 'one\ntwo\nthree\n'); assert.equal(fs.readFileSync(path.join(dir, 'b.txt'), 'utf8'), 'new\n');
});

test('cakisma ve gizli deger: kaydedilmemis degisikligin ustune yazilmaz; gizli deger iceren dosya atlanir', { skip: !hasGit }, async () => {
  let dir = setup(); fs.writeFileSync(path.join(dir, 'a.txt'), 'one\nMY EDIT\n');
  let r = await go('claude', cwd => fs.writeFileSync(path.join(cwd, 'a.txt'), 'one\ntwo\nthree\n'));
  assert.deepEqual([r.end.ok, r.end.reason, r.end.conflicts], [false, 'MC_FILES_CHANGED', ['a.txt']]); assert.equal(r.approvals.length, 0); assert.equal(fs.readFileSync(path.join(dir, 'a.txt'), 'utf8'), 'one\nMY EDIT\n');
  dir = setup(); r = await go('claude', cwd => { fs.writeFileSync(path.join(cwd, 'k.js'), 'const t = "' + SECRET + '";\n'); fs.writeFileSync(path.join(cwd, '.env'), 'X=1\n'); });
  assert.equal(r.end.reason, 'EA_NO_CHANGES'); assert.ok(r.end.skipped.some(s => s.path === 'k.js' && s.why === 'MC_EDIT_SECRET')); assert.ok(r.end.skipped.some(s => s.path === '.env' && s.why === 'MC_PATH_PROTECTED')); assert.equal(r.approvals.length, 0);
  dir = setup(); r = await go('claude', () => {}, { exit: 1 }); assert.deepEqual([r.end.ok, r.end.reason], [false, 'EA_FAILED']);
});

test('komut kurulumu ve baglantilar: .cmd sarmalayici sabit argumanla; rotalar yalniz yerel; ajana arac yok; belge ve karar', require('./helpers/edition').needDoc('CLAUDE.md'), () => {
  const c = EA.command('C:\\npm\\codex.cmd', EA.AGENTS.codex.args);
  if (process.platform === 'win32') { assert.match(c.file, /cmd(\.exe)?$/i); assert.deepEqual(c.args.slice(0, 3), ['/d', '/s', '/c']); assert.equal(c.verbatim, true); assert.match(c.args[3], /^""C:\\npm\\codex\.cmd" exec --sandbox workspace-write/); }
  assert.deepEqual(EA.command('C:\\x\\claude.exe', ['-p']), { file: 'C:\\x\\claude.exe', args: ['-p'], verbatim: false });
  assert.ok(EA.AGENTS.codex.args.includes('workspace-write'));
  const ro = src('services/hud/routes-ops.js'); for (const p of ['status', 'settings', 'start', 'stop']) assert.match(ro, new RegExp("'/api/external-agent/" + p + "'[^\\n]*\\{ local: true \\}\\)"), p);
  const { byName } = require('../services/core/tools'); assert.ok(!Object.keys(byName).some(n => /external|claude|codex/i.test(n)), 'ajanin, zamanlayicinin, MCP\'nin cagirabilecegi arac yok');
  const js = src('services/devbridge/external-agent.js').split('\n').filter(l => !l.trim().startsWith('//')).join('\n'); assert.doesNotMatch(js, /\.claude[\\/]|\.codex[\\/]|auth\.json|\.credentials/i, 'oturum dosyalari okunmaz'); assert.match(js, /CC\.childEnv\(\)/);
  const st = EA.status({ detect: () => ({ claude: { installed: true }, codex: { installed: false } }) }); assert.deepEqual([st.readsCredentials, st.background, st.network, st.agents.codex.installed], [false, false, false, false]);
  assert.match(src('CLAUDE.md'), /external-agent/); assert.match(src('apps/hud/assets/hud-vnext.js'), /\/api\/external-agent\/start/);
});
