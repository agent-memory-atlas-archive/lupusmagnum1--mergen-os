// Mergen OS - Harici kod ajani (external-agent/1). Kullanici karari 2026-10-24: Claude Code ve Codex Mergen icinden acilabilir
// (2026-10-11'deki "kopru kaldirildi" kararini kullanici degistirdi; sinirlar docs/HARNESS-TERMS-CHECK.md).
// - Varsayilan KAPALI; yalniz kullanici, yalniz yerel HUD'dan (Developer gorunumu) acar ve baslatir. Ajanin, zamanlayicinin, MCP'nin,
//   workflow'un ya da Telegram'in cagirabilecegi bir arac YOKTUR (abonelik "olagan bireysel kullanim" varsayar; arka planda dongu yok).
// - Program degistirilmez; giris kullanicinin kendi terminalinde, programin kendi akisiyla yapilir. Mergen ~/.claude, ~/.codex gibi
//   oturum dosyalarini OKUMAZ; alt surece gizli deger gecmez (safety.childEnv; ANTHROPIC_API_KEY/OPENAI_API_KEY de elenir).
// - Yalitim: is projenin HEAD'inden acilan GECICI git calisma agacinda yapilir; kullanicinin calisma kopyasina dokunulmaz. Bittiginde
//   degisen dosyalar Mergen Code'un degisiklik kumesine girer (proposeExternal) ve yine BIREBIR onay, kontrol noktasi, geri al yolundan
//   gecer; commit, birlestirme, push yok. Silinen dosyalar uygulanmaz (yalniz bildirilir). Gecici agac her durumda kaldirilir.
// - Kisitli kip: Claude Code yalniz dosya okuma/duzenleme araclariyla (Bash, WebFetch, WebSearch ve MCP kapali); Codex
//   `exec --sandbox workspace-write` (ag kapali). Sure siniri, Durdur ve kill switch surec agacini sonlandirir. Test modunda calismaz.
// - Cikti gizli deger taramasindan gecip Developer gorunumune akar; Mergen'in ajanina, araclarina veya hafizasina girdi olmaz.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile, execFileSync } = require('child_process');
const MC = require('./mergen-code');
const CC = require('./project');

const VERSION = 'external-agent/1';
const KEY = 'externalAgent';
// Sabit argumanlar: kullanici metni argumana girmez (istem stdin'den gider).
const AGENTS = Object.freeze({
  claude: { label: 'Claude Code', bin: 'claude', args: ['-p', '--permission-mode', 'acceptEdits', '--allowedTools', 'Read', 'Edit', 'Write', 'Glob', 'Grep', '--disallowedTools', 'Bash', 'WebFetch', 'WebSearch', '--strict-mcp-config', '--no-session-persistence', '--output-format', 'text'] },
  codex: { label: 'Codex', bin: 'codex', args: ['exec', '--sandbox', 'workspace-write', '--skip-git-repo-check', '--color', 'never', '-'] },
});
const LIMITS = Object.freeze({ runMs: 15 * 60 * 1000, tail: 20000, lineMax: 400, killPollMs: 1500, files: 40, fileMax: 400 * 1024, detectMs: 60000 });
const REASONS = Object.freeze({
  EA_OFF: 'External agents are off. Turn them on in the Developer view first.',
  EA_AGENT_UNKNOWN: 'Unknown agent. Choose Claude Code or Codex.',
  EA_NOT_INSTALLED: 'This program is not installed on this PC. Install it and sign in from your own terminal first.',
  EA_BUSY: 'An external agent is already running. Wait or press Stop.',
  EA_TEST_MODE: 'External agents do not run in test mode.',
  EA_NOT_GIT: 'The project must be a git repository with at least one commit.',
  EA_WORKTREE_FAILED: 'Could not create the temporary working copy.',
  EA_SPAWN_FAILED: 'The program could not be started.',
  EA_TIMEOUT: 'The agent took too long and was stopped.',
  EA_STOPPED: 'Stopped.',
  EA_FAILED: 'The agent ended with an error. Read its output above.',
  EA_NO_CHANGES: 'The agent finished without changing any file.',
  KILL_SWITCH_ACTIVE: 'Kill switch is on; nothing was started.',
});
const fail = (code, extra = {}) => Object.assign(new Error(code), { code, externalAgent: true, ...extra });
const sha = v => crypto.createHash('sha256').update(String(v), 'utf8').digest('hex');
let redactor = null; const redact = s => { try { redactor = redactor || require('../core/secret-scanner'); return redactor.redact(String(s)); } catch (e) { return String(s); } };

function dbStore() {
  const { db } = require('../core/db'); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  return { get: k => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(k); return r ? JSON.parse(r.v) : null; } catch (e) { return null; } },
    put: (k, v) => db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, JSON.stringify(v)) };
}
let store = null; const S = () => store || (store = dbStore()); function useStore(s) { store = s; }
const read = () => { const s = S().get(KEY); return s && typeof s === 'object' ? s : { enabled: false }; };
// Yalniz yerel HUD'dan (rota { local: true }). Acmak bir sey baslatmaz.
function set({ enabled } = {}, { now = new Date() } = {}) { const s = { enabled: enabled === true, changedAt: now.toISOString() }; S().put(KEY, s); try { MC._audit('external_agent:settings', `enabled=${s.enabled}`); } catch (e) {} return status(); }

// Kurulu mu: PATH'te ara (salt-okunur). Sonuc bir dakika onbellekte.
let found = { at: 0, map: {} };
function detect(deps = {}) {
  if (!deps.exec && Date.now() - found.at < LIMITS.detectMs) return found.map;
  const exec = deps.exec || execFileSync, map = {};
  for (const [id, a] of Object.entries(AGENTS)) {
    let p = null; try { const out = String(exec(process.platform === 'win32' ? 'where.exe' : 'which', [a.bin], { encoding: 'utf8', windowsHide: true, timeout: 5000, env: CC.childEnv(), stdio: ['ignore', 'pipe', 'ignore'] })).split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      p = out.find(x => /\.(exe|cmd|bat)$/i.test(x)) || out[0] || null; } catch (e) {}
    map[id] = { installed: !!p, path: p };
  }
  if (!deps.exec) found = { at: Date.now(), map }; return map;
}

let current = null, lastRun = null, emitter = null, seq = 0;
function useEmitter(fn) { emitter = typeof fn === 'function' ? fn : null; }
const emit = (deps, ev) => { try { (deps.emit || emitter || (() => {}))(ev); } catch (e) {} };
const isKilled = deps => { try { return deps.killed ? !!deps.killed() : require('../core/guard').killed(); } catch (e) { return true; } };
function killTree(child) { try { if (process.platform === 'win32' && child.pid) execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, () => {}); else child.kill('SIGKILL'); } catch (e) { try { child.kill(); } catch (x) {} } }
const gitIn = (dir, deps) => args => String((deps.exec || execFileSync)('git', args, { cwd: dir, env: CC.childEnv(), encoding: 'utf8', windowsHide: true, timeout: 60000, maxBuffer: 16 * 1024 * 1024 }));

// .cmd/.bat sarmalayicilari (npm global kurulumu) kabuksuz baslatilamaz: sabit argumanlarla cmd.exe /d /s /c; istem yine stdin'den.
function command(binPath, args) {
  if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(binPath)) return { file: process.env.ComSpec || 'cmd.exe', args: ['/d', '/s', '/c', '"' + ['"' + binPath + '"', ...args].join(' ') + '"'], verbatim: true };
  return { file: binPath, args, verbatim: false };
}
const brief = (prompt, label) => `You are ${label}, started by Mergen OS in a TEMPORARY copy of the user's project (current folder). Make the requested change by editing files in this folder only. Do not run commands, do not commit, do not touch .env or secret files. When done, reply with a short summary of what you changed.\n\nTask:\n${prompt}`;

// Calisma degisikliklerini topla: degisen/yeni dosyalar (silinenler ayri), HEAD'deki halleriyle.
function collect(wt, deps) {
  const git = gitIn(wt, deps); const raw = git(['status', '--porcelain=v1', '-z', '-uall', '--no-renames']);
  const entries = [], deleted = [], skipped = [];
  for (const rec of raw.split('\0').filter(Boolean)) {
    const code = rec.slice(0, 2), rel = rec.slice(3).replace(/\\/g, '/'); if (!rel) continue;
    if (code.includes('D')) { deleted.push(rel); continue; }
    if (entries.length >= LIMITS.files) { skipped.push({ path: rel, why: 'EA_FILE_LIMIT' }); continue; }
    const abs = path.join(wt, rel); let next; try { const st = fs.statSync(abs); if (!st.isFile() || st.size > LIMITS.fileMax) { skipped.push({ path: rel, why: 'MC_FILE_TOO_LARGE' }); continue; } next = fs.readFileSync(abs, 'utf8'); } catch (e) { skipped.push({ path: rel, why: 'MC_FILE_MISSING' }); continue; }
    let head = null; if (!code.includes('?') && code !== 'A ') { try { head = git(['show', 'HEAD:' + rel]); } catch (e) { head = null; } }
    entries.push({ path: rel, head, next });
  }
  return { entries, deleted, skipped };
}
function removeWorktree(root, wt, deps) {
  try { gitIn(root, deps)(['worktree', 'remove', '--force', wt]); } catch (e) { try { fs.rmSync(wt, { recursive: true, force: true }); } catch (x) {} try { gitIn(root, deps)(['worktree', 'prune']); } catch (x) {} }
}

// Baslat (yalniz yerel HUD). deps: { requestApproval, emit, killed, testMode, spawn, exec, tmpdir, runMs, detect }
function start(agent, prompt, deps = {}) {
  if (read().enabled !== true) throw fail('EA_OFF'); const a = AGENTS[agent]; if (!a) throw fail('EA_AGENT_UNKNOWN');
  if (isKilled(deps)) throw fail('KILL_SWITCH_ACTIVE'); if (deps.testMode !== undefined ? deps.testMode : require('../core/safety').TEST_MODE) throw fail('EA_TEST_MODE');
  if (current) throw fail('EA_BUSY'); if (typeof deps.requestApproval !== 'function') throw fail('MC_QUEUE_UNAVAILABLE');
  const mc = MC.status(); if (!mc.enabled) throw fail('MC_OFF'); if (!mc.projectDir) throw fail('MC_PROJECT_REQUIRED');
  const text = MC.checkPrompt(prompt); const root = CC.validProject(mc.projectDir), ref = CC.projectRef(root);
  const where = (deps.detect || detect)(deps)[agent]; if (!where || !where.installed) throw fail('EA_NOT_INSTALLED');
  const git = gitIn(root, deps); try { if (git(['rev-parse', '--is-inside-work-tree']).trim() !== 'true') throw new Error('x'); git(['rev-parse', '--verify', 'HEAD']); } catch (e) { throw fail('EA_NOT_GIT'); }
  const runId = 'ea-' + (++seq) + '-' + Date.now().toString(36); const wt = path.join(deps.tmpdir || os.tmpdir(), 'mergen-agent-' + sha(runId + root).slice(0, 10));
  try { git(['worktree', 'add', '--detach', wt, 'HEAD']); } catch (e) { throw fail('EA_WORKTREE_FAILED'); }
  const cmd = command(where.path, a.args); let child;
  try { child = (deps.spawn || spawn)(cmd.file, cmd.args, { cwd: wt, env: CC.childEnv(), windowsHide: true, shell: false, windowsVerbatimArguments: cmd.verbatim, stdio: ['pipe', 'pipe', 'pipe'] }); }
  catch (e) { removeWorktree(root, wt, deps); throw fail('EA_SPAWN_FAILED'); }
  const run = current = { runId, agent, child, startedAt: Date.now(), done: false }; let tail = '', buf = '';
  try { MC._audit('external_agent:run', `${agent} project=${ref.name} prompt=${sha(text).slice(0, 12)} chars=${text.length}`); } catch (e) {}
  emit(deps, { kind: 'agent-start', mode: 'external', runId, agent, label: a.label, project: ref.name });
  const feed = chunk => { buf += chunk; let i; while ((i = buf.indexOf('\n')) >= 0) { const { line, ansi } = CC.termLine(buf.slice(0, i), redact, LIMITS.lineMax); buf = buf.slice(i + 1); tail = (tail + line + '\n').slice(-LIMITS.tail); emit(deps, { kind: 'agent-line', mode: 'external', runId, line, ...(ansi ? { ansi } : {}) }); } };   // K9: renk yalniz gorunume
  const finish = (code, why) => {
    if (run.done) return; run.done = true; clearTimeout(run.timer); clearInterval(run.poll); if (buf) feed('\n');
    let end = { ok: false, reason: why || (code === 0 ? null : 'EA_FAILED'), exitCode: code };
    if (!why && code === 0) {
      try { const c = collect(wt, deps); const r = c.entries.length ? MC.proposeExternal(c.entries, { label: a.label, prompt: text, runId }, { requestApproval: deps.requestApproval, emit: deps.emit }) : { files: 0, skipped: [] };
        end = { ok: r.files > 0, reason: r.files > 0 ? null : 'EA_NO_CHANGES', exitCode: code, files: r.files, changeId: r.changeId || null, approvalId: r.approvalId || null, deleted: c.deleted, skipped: [...c.skipped, ...(r.skipped || [])] }; }
      catch (e) { end = { ok: false, reason: e.code || 'EA_FAILED', exitCode: code, ...(e.conflicts ? { conflicts: e.conflicts } : {}) }; }
    }
    removeWorktree(root, wt, deps); if (current === run) current = null;
    lastRun = { runId, agent, project: ref.name, ...end, seconds: Math.round((Date.now() - run.startedAt) / 1000), finishedAt: new Date().toISOString(), output: tail };
    try { MC._audit('external_agent:end', `${agent} project=${ref.name} ok=${end.ok} reason=${end.reason || '-'} files=${end.files || 0}`); } catch (e) {}
    emit(deps, { kind: 'agent-end', mode: 'external', runId, agent, ...end, message: end.reason ? (REASONS[end.reason] || null) : null, seconds: lastRun.seconds });
  };
  const stopNow = why => { killTree(child); finish(null, why); }; run.stop = stopNow;
  run.timer = setTimeout(() => stopNow('EA_TIMEOUT'), deps.runMs || LIMITS.runMs); run.poll = setInterval(() => { if (isKilled(deps)) stopNow('KILL_SWITCH_ACTIVE'); }, LIMITS.killPollMs); if (run.timer.unref) run.timer.unref(); if (run.poll.unref) run.poll.unref();
  child.stdout.on('data', d => feed(d.toString('utf8'))); child.stderr.on('data', d => feed(d.toString('utf8')));
  child.on('error', () => finish(null, 'EA_SPAWN_FAILED')); child.on('close', code => finish(code, null));
  try { child.stdin.end(brief(text, a.label), 'utf8'); } catch (e) {}
  return { started: true, runId, agent, label: a.label, project: ref.name };
}
function stop() { if (!current) return { stopped: false }; const id = current.runId; current.stop('EA_STOPPED'); return { stopped: true, runId: id }; }
function status(deps = {}) {
  let agents = {}; try { const d = (deps.detect || detect)(deps); agents = Object.fromEntries(Object.entries(AGENTS).map(([id, a]) => [id, { label: a.label, installed: !!(d[id] && d[id].installed) }])); } catch (e) {}
  const l = lastRun; return { version: VERSION, enabled: read().enabled === true, agents, running: current ? { runId: current.runId, agent: current.agent, seconds: Math.round((Date.now() - current.startedAt) / 1000) } : null,
    last: l ? { agent: l.agent, ok: l.ok, reason: l.reason, files: l.files || 0, approvalId: l.approvalId || null, seconds: l.seconds, finishedAt: l.finishedAt } : null,
    isolation: 'temporary_git_worktree', apply: 'mergen_code_exact_approval', commands: { claude: false, codex: 'sandbox_workspace_write' }, network: false, readsCredentials: false, background: false };
}

module.exports = { VERSION, KEY, AGENTS, LIMITS, REASONS, set, detect, start, stop, status, collect, command, useStore, useEmitter,
  _reset() { if (current) { try { current.stop('EA_STOPPED'); } catch (e) {} } current = null; lastRun = null; found = { at: 0, map: {} }; } };
