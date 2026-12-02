// Mergen OS - Gomulu terminal (terminal/1). Kullanici karari 2026-10-25: Developer gorunumunde Terminal sekmesi (K4c).
// - Yalniz kullanici, yalniz yerel HUD'dan acar (rotalar { local: true }). Ajanin, zamanlayicinin, MCP'nin, workflow'un ya da
//   Telegram'in cagirabilecegi bir arac YOKTUR. Test modunda ve kill switch acikken acilmaz; kill switch acilinca kapanir.
// - Kabuk Mergen Code'un secili proje klasorunde, kullanicinin kendi kabugu (PowerShell ya da cmd). Mergen terminale YAZMAZ:
//   girdi yalniz kullanicinin klavyesinden (POST input) gelir. "Claude Code'a gec" kabugu sabit argumanla baslatir (-NoExit -Command claude).
// - Cikti yalniz o anda bagli HUD sekmesine (SSE) akar; Mergen ciktiyi okumaz, saklamaz, gunluge yazmaz, modele gondermez.
//   Denetim kaydina yalniz ac/kapat ve kabuk adi yazilir (icerik yok).
// - node-pty ayri Node alt surecinde (terminal-host.js): cokerse Mergen dusmez. Alt surece gizli deger iceren ortam degiskeni gecmez.
//   Mergen kapanirsa IPC kopar ve kabuk kapanir. Ayni anda tek terminal.
'use strict';
const path = require('path');
const crypto = require('crypto');
const { fork, execFile } = require('child_process');
const MC = require('./mergen-code');
const CC = require('./project');

const VERSION = 'terminal/1';
const HOST = path.join(__dirname, 'terminal-host.js');
const SHELLS = Object.freeze({
  powershell: { label: 'PowerShell', file: 'powershell.exe', args: ['-NoLogo'], run: c => ['-NoLogo', '-NoExit', '-Command', c] },
  cmd: { label: 'Command Prompt', file: 'cmd.exe', args: [], run: c => ['/k', c] },
});
// Sabit baslatma komutlari: kullanici metni argumana girmez.
const LAUNCH = Object.freeze({ claude: 'claude', codex: 'codex' });
const LIMITS = Object.freeze({ inMax: 64 * 1024, subs: 4, killPollMs: 1500, closeMs: 2000 });
const REASONS = Object.freeze({
  TERM_TEST_MODE: 'The terminal does not open in test mode.',
  TERM_PROJECT_REQUIRED: 'Choose a project folder for Mergen Code first.',
  TERM_SHELL_UNKNOWN: 'Unknown shell. Choose PowerShell or Command Prompt.',
  TERM_LAUNCH_UNKNOWN: 'Unknown program. Choose Claude Code or Codex.',
  TERM_BUSY: 'A terminal is already open. Close it first.',
  TERM_NOT_OPEN: 'The terminal is not open.',
  TERM_INPUT_INVALID: 'Input is too long.',
  TERM_PTY_MISSING: 'The terminal package is not installed.',
  TERM_SPAWN_FAILED: 'The shell could not be started.',
  TERM_TOO_MANY_VIEWERS: 'The terminal is already shown in too many tabs.',
  TERM_CLOSED: 'Terminal closed.',
  KILL_SWITCH_ACTIVE: 'Kill switch is on; nothing was started.',
});
const fail = code => Object.assign(new Error(code), { code, terminal: true });
const isKilled = deps => { try { return deps.killed ? !!deps.killed() : require('../core/guard').killed(); } catch (e) { return true; } };
const childEnv = () => require('../core/safety').childEnv({ extra: { TERM: 'xterm-256color', COLORTERM: 'truecolor' } });
const audit = (a, d) => { try { MC._audit(a, d); } catch (e) {} };
function killTree(child) { try { if (process.platform === 'win32' && child.pid) execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, () => {}); else child.kill('SIGKILL'); } catch (e) { try { child.kill(); } catch (x) {} } }

let cur = null, last = null;
const deliver = (s, ev) => { for (const fn of s.subs) { try { fn(ev); } catch (e) {} } };
function end(s, why, code) {
  if (s.done) return; s.done = true; clearInterval(s.poll); clearTimeout(s.force);
  if (cur === s) cur = null;
  last = { shell: s.shell, launch: s.launch, reason: why || null, exitCode: code === undefined ? null : code, seconds: Math.round((Date.now() - s.startedAt) / 1000), endedAt: new Date().toISOString() };
  audit('terminal:close', `shell=${s.shell} reason=${why || 'exit'} seconds=${last.seconds}`);
  deliver(s, { t: 'exit', code: last.exitCode, reason: why || null, message: why ? (REASONS[why] || null) : null });
  s.subs.clear();
}
const clampN = (v, lo, hi, d) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

// Ac (yalniz yerel HUD). deps: { fork, killed, testMode, lib (sahte pty modulu; yalniz test), projectDir }
function open({ shell = 'powershell', launch = null, cols, rows } = {}, deps = {}) {
  const sh = SHELLS[shell]; if (!sh) throw fail('TERM_SHELL_UNKNOWN');
  if (launch !== null && launch !== undefined && launch !== '' && !LAUNCH[launch]) throw fail('TERM_LAUNCH_UNKNOWN');
  const run = launch ? LAUNCH[launch] : null;
  if (isKilled(deps)) throw fail('KILL_SWITCH_ACTIVE');
  if (deps.testMode !== undefined ? deps.testMode : require('../core/safety').TEST_MODE) throw fail('TERM_TEST_MODE');
  if (cur) { if (run) throw fail('TERM_BUSY'); return { id: cur.id, reused: true, shell: cur.shell, launch: cur.launch, project: cur.project }; }
  let root; try { root = CC.validProject(deps.projectDir !== undefined ? deps.projectDir : MC.status().projectDir); } catch (e) { throw fail('TERM_PROJECT_REQUIRED'); }
  let child; try { child = (deps.fork || fork)(HOST, [], { cwd: root, env: childEnv(), execArgv: [], windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc'] }); }
  catch (e) { throw fail('TERM_SPAWN_FAILED'); }
  const s = cur = { id: crypto.randomBytes(16).toString('hex'), child, shell, launch: run, project: path.basename(root), startedAt: Date.now(), subs: new Set(), done: false, ready: false };
  child.on('message', m => {
    if (!m || typeof m !== 'object' || s.done) return;
    if (m.t === 'out' && typeof m.d === 'string') deliver(s, { t: 'out', d: m.d });
    else if (m.t === 'ready') { s.ready = true; deliver(s, { t: 'ready' }); }
    else if (m.t === 'exit') end(s, null, m.code);
    else if (m.t === 'error') end(s, REASONS[m.code] ? m.code : 'TERM_SPAWN_FAILED');
  });
  child.on('error', () => end(s, 'TERM_SPAWN_FAILED'));
  child.on('exit', () => end(s, null));
  s.poll = setInterval(() => { if (isKilled(deps)) close(s.id, 'KILL_SWITCH_ACTIVE'); }, LIMITS.killPollMs); if (s.poll.unref) s.poll.unref();
  try { child.send({ t: 'open', file: sh.file, args: run ? sh.run(run) : sh.args, cwd: root, cols: clampN(cols, 20, 400, 100), rows: clampN(rows, 5, 200, 30), ...(deps.lib ? { lib: deps.lib } : {}) }); }
  catch (e) { killTree(child); end(s, 'TERM_SPAWN_FAILED'); throw fail('TERM_SPAWN_FAILED'); }
  audit('terminal:open', `shell=${shell} launch=${run || '-'} project=${s.project}`);
  return { id: s.id, reused: false, shell, launch: run, project: s.project };
}
const live = id => { if (!cur || typeof id !== 'string' || id !== cur.id || cur.done) throw fail('TERM_NOT_OPEN'); return cur; };
const tell = (s, m) => { try { if (s.child.connected) s.child.send(m); } catch (e) {} };
// Girdi yalniz kullanicinin klavyesinden (HUD). Mergen bu yolu kendisi cagirmaz.
function input(id, data) { const s = live(id); if (typeof data !== 'string' || data.length > LIMITS.inMax) throw fail('TERM_INPUT_INVALID'); if (data) tell(s, { t: 'in', d: data }); return { ok: true }; }
function resize(id, cols, rows) { const s = live(id); tell(s, { t: 'resize', cols: clampN(cols, 20, 400, 100), rows: clampN(rows, 5, 200, 30) }); return { ok: true }; }
function close(id, why) {
  if (!cur || (id !== undefined && id !== cur.id)) return { closed: false };
  const s = cur; tell(s, { t: 'kill' });
  s.force = setTimeout(() => { if (s.child.exitCode === null) killTree(s.child); }, LIMITS.closeMs); if (s.force.unref) s.force.unref();
  end(s, why || 'TERM_CLOSED'); return { closed: true };
}
// Cikti dinleyicisi (yalniz yerel SSE). Donen islev aboneligi kaldirir. Cikti tamponlanmaz.
function subscribe(id, fn) { const s = live(id); if (s.subs.size >= LIMITS.subs) throw fail('TERM_TOO_MANY_VIEWERS'); s.subs.add(fn); if (s.ready) { try { fn({ t: 'ready' }); } catch (e) {} } return () => s.subs.delete(fn); }
function status() {
  return { version: VERSION, open: !!cur, ...(cur ? { shell: cur.shell, launch: cur.launch, project: cur.project, seconds: Math.round((Date.now() - cur.startedAt) / 1000) } : {}),
    last, shells: Object.fromEntries(Object.entries(SHELLS).map(([k, v]) => [k, v.label])), launch: Object.keys(LAUNCH),
    isolation: 'separate_node_process', writesToTerminal: false, readsOutput: false, storesOutput: false, localOnly: true };
}
process.on('exit', () => { if (cur) { try { cur.child.kill(); } catch (e) {} } });

module.exports = { VERSION, SHELLS, LAUNCH, LIMITS, REASONS, HOST, open, input, resize, close, subscribe, status,
  _reset() { if (cur) { try { killTree(cur.child); } catch (e) {} end(cur, 'TERM_CLOSED'); } cur = null; last = null; } };
