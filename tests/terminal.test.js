// Gomulu terminal (terminal/1, K4c): node-pty ayri alt surecte; yalniz yerel HUD; Mergen terminale yazmaz, ciktiyi saklamaz.
// Gercek kabuk ACILMAZ: alt surec gercekten fork edilir ama node-pty yerine sahte pty modulu yuklenir (girdiyi geri yansitir).
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const MC = require('../services/devbridge/mergen-code');
const TM = require('../services/devbridge/terminal');
const ROOT = path.join(__dirname, '..');
const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const mem = () => { const m = {}; return { get: k => (k in m ? m[k] : null), put: (k, v) => { m[k] = v; }, audit: () => {} }; };
MC.useStore(mem());

const DIR = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mg-term-')));
const PROJECT = path.join(DIR, 'proj'); fs.mkdirSync(PROJECT);
// Sahte pty: spawn bilgisini ilk satirda yazar, girdiyi yansitir; "exit\r" gelince 7 koduyla kapanir. Ortamdaki gizli adlari da bildirir.
const FAKE = path.join(DIR, 'fake-pty.js');
fs.writeFileSync(FAKE, `module.exports.spawn = (file, args, o) => {
  let d = () => {}, x = () => {}, dead = false;
  const secret = Object.keys(o.env).filter(k => /TOKEN|SECRET|_KEY/.test(k));
  setTimeout(() => d('SPAWN ' + JSON.stringify({ file, args, cwd: o.cwd, cols: o.cols, rows: o.rows, secret, term: o.env.TERM }) + '\\n'), 5);
  return { pid: 1, onData: f => { d = f; }, onExit: f => { x = f; },
    write: s => { if (dead) throw new Error('dead'); d('ECHO ' + s + '\\n'); if (s === 'exit\\r') { dead = true; setTimeout(() => x({ exitCode: 7 }), 5); } },
    resize: (c, r) => d('RESIZE ' + c + 'x' + r + '\\n'), kill: () => { if (dead) throw new Error('second kill'); dead = true; } };
};`);
const deps = { testMode: false, killed: () => false, projectDir: PROJECT, lib: FAKE };
const wait = (pred, ms = 5000) => new Promise((ok, no) => { const t0 = Date.now(); const i = setInterval(() => { if (pred()) { clearInterval(i); ok(); } else if (Date.now() - t0 > ms) { clearInterval(i); no(new Error('timeout')); } }, 10); });
const code = fn => { try { fn(); return null; } catch (e) { return e.code; } };

test('terminal: acilis kapilari (test modu, kill switch, proje, bilinmeyen kabuk/program)', () => {
  TM._reset();
  assert.equal(code(() => TM.open({}, { ...deps, testMode: true })), 'TERM_TEST_MODE');
  assert.equal(code(() => TM.open({}, { ...deps, killed: () => true })), 'KILL_SWITCH_ACTIVE');
  assert.equal(code(() => TM.open({}, { ...deps, projectDir: null })), 'TERM_PROJECT_REQUIRED');
  assert.equal(code(() => TM.open({ shell: 'bash -c' }, deps)), 'TERM_SHELL_UNKNOWN');
  assert.equal(code(() => TM.open({ launch: 'rm -rf' }, deps)), 'TERM_LAUNCH_UNKNOWN');
  assert.equal(code(() => TM.input('nope', 'x')), 'TERM_NOT_OPEN');
  assert.equal(TM.status().open, false);
});

test('terminal: ayri surec, girdi/cikti, boyut, gizli ortam yok, tek terminal, cikis', async () => {
  TM._reset(); process.env.MERGEN_FAKE_TOKEN = 'x'.repeat(30);
  const r = TM.open({ shell: 'powershell', cols: 90, rows: 20 }, deps); delete process.env.MERGEN_FAKE_TOKEN;
  assert.equal(r.reused, false); assert.match(r.id, /^[0-9a-f]{32}$/);
  let out = ''; const evs = []; TM.subscribe(r.id, ev => { evs.push(ev.t); if (ev.t === 'out') out += ev.d; });
  await wait(() => /SPAWN/.test(out));
  const sp = JSON.parse(out.match(/SPAWN (.*)\n/)[1]);
  assert.equal(sp.file, 'powershell.exe'); assert.deepEqual(sp.args, ['-NoLogo']); assert.equal(sp.cwd, PROJECT);
  assert.equal(sp.cols, 90); assert.equal(sp.rows, 20); assert.deepEqual(sp.secret, []); assert.equal(sp.term, 'xterm-256color');
  assert.ok(evs.includes('ready'));
  // ikinci acis yeniden baglanir; program baslatmak isteyen ikinci acis reddedilir
  assert.equal(TM.open({}, deps).reused, true); assert.equal(code(() => TM.open({ launch: 'claude' }, deps)), 'TERM_BUSY');
  assert.equal(code(() => TM.input(r.id, 'x'.repeat(TM.LIMITS.inMax + 1))), 'TERM_INPUT_INVALID');
  TM.input(r.id, 'dir\r'); TM.resize(r.id, 9999, 1);
  await wait(() => /ECHO dir/.test(out) && /RESIZE 400x5/.test(out));
  TM.input(r.id, 'exit\r');
  await wait(() => evs.includes('exit'));
  assert.equal(TM.status().open, false); assert.equal(TM.status().last.exitCode, 7);
  assert.equal(code(() => TM.input(r.id, 'x')), 'TERM_NOT_OPEN');
});

test('terminal: Claude Code sabit argumanla; kapat tek kill, alt surec biter', async () => {
  TM._reset();
  const r = TM.open({ shell: 'cmd', launch: 'claude' }, deps); assert.equal(r.launch, 'claude');
  let out = '', exited = null; TM.subscribe(r.id, ev => { if (ev.t === 'out') out += ev.d; if (ev.t === 'exit') exited = ev; });
  await wait(() => /SPAWN/.test(out));
  assert.deepEqual(JSON.parse(out.match(/SPAWN (.*)\n/)[1]).args, ['/k', 'claude']);
  assert.equal(TM.close(r.id).closed, true); assert.equal(exited.reason, 'TERM_CLOSED'); assert.equal(TM.status().open, false);
  assert.equal(TM.close(r.id).closed, false);
});

test('terminal: kill switch acilinca kapanir', async () => {
  TM._reset(); let k = false;
  const r = TM.open({}, { ...deps, killed: () => k }); let ex = null; TM.subscribe(r.id, ev => { if (ev.t === 'exit') ex = ev; });
  k = true; await wait(() => ex, 4000); assert.equal(ex.reason, 'KILL_SWITCH_ACTIVE');
});

test('terminal: guvenlik sinirlari (kaynak denetimi)', () => {
  const host = src('services/devbridge/terminal-host.js'), man = src('services/devbridge/terminal.js'), ui = src('apps/hud/assets/hud-terminal.js'), routes = src('services/hud/routes-ops.js');
  assert.ok(!/require\(['"]node-pty['"]\)/.test(man), 'node-pty ana surecte yuklenmez'); assert.match(host, /'node-pty'/);
  assert.match(man, /safety'\)\.childEnv/); assert.match(man, /stdio: \['ignore', 'ignore', 'ignore', 'ipc'\]/);
  // butun terminal uclari ve vendor dosyalari yalniz yerel
  const block = routes.slice(routes.indexOf('// Gomulu terminal'), routes.indexOf(".add('GET', '/api/render-mode'"));
  assert.equal((block.match(/\.add\(/g) || []).length, 7); assert.equal((block.match(/\{ local: true \}\)/g) || []).length, 7);
  assert.equal((routes.match(/\/api\/terminal\//g) || []).length, 6, 'terminal uclari yalniz bu blokta');
  // cikti saklanmaz/gunluge gitmez; arac, ajan, zamanlayici, MCP, Telegram erisemez
  assert.ok(!/eventBus|emit\(|console\.|appendFile|writeFile/.test(man), 'cikti olay yoluna/gunluge/dosyaya gitmez');
  assert.deepEqual([...man.matchAll(/\baudit\('([^']+)'/g)].map(x => x[1]).sort(), ['terminal:close', 'terminal:open']);
  for (const f of ['services/core/tools.js', 'services/crew.js', 'services/telegram-bridge.js', 'services/core/scheduler.js', 'services/operator/flows.js']) assert.ok(!/devbridge\/terminal|api\/terminal/.test(src(f)), f);
  for (const f of fs.readdirSync(path.join(ROOT, 'services')).filter(f => /^mcp/.test(f))) assert.ok(!/devbridge\/terminal|api\/terminal/.test(src('services/' + f)), f);
  // arayuz: girdi yalniz xterm onData'dan; ana HUD katmani terminale yazmaz
  assert.equal((ui.replace(/^\s*\/\/.*$/gm, '').match(/\/api\/terminal\/input/g) || []).length, 1); assert.match(ui, /onData\(function \(d\)/);
  assert.ok(!/api\/terminal/.test(src('apps/hud/assets/hud-vnext.js')));
});

test.after(() => { TM._reset(); try { fs.rmSync(DIR, { recursive: true, force: true }); } catch (e) {} });

// K4(b): canli akis seridi (yalniz gorunum). Durdur yalniz mevcut Durdur dugmesine basar; yeni uc ya da istek yok.
test('canli akis seridi: baslangicta acilir, bitiste kapanir, yeni istek gondermez', () => {
  const v = src('apps/hud/assets/hud-vnext.js'); const body = v.slice(v.indexOf('function liveSet'), v.indexOf('function deckPush'));
  assert.ok(body.length > 200); assert.ok(!/fetch\(|ccPost\(|getJSON\(|\/api\//.test(body), 'serit istek gondermez');
  assert.match(body, /ccBtn\('hxCcStop'\)/);
  const has = (k, call) => v.split("d.kind === '" + k + "') {").slice(1).some(p => p.split('}')[0].includes(call));
  for (const k of ['start', 'run-start', 'agent-start']) assert.ok(has(k, "liveSet('"), k);
  for (const k of ['end', 'run-end', 'agent-end']) assert.ok(has(k, 'liveSet(null)'), k);
  assert.match(v, /if \(deck\.follow\) l\.scrollTop = l\.scrollHeight/);
});
