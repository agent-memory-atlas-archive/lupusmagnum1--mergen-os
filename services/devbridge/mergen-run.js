// Mergen OS - Mergen Code icin onayli test/komut calistirma (mergen-run/1). Kullanici karari: 2026-10-10.
// Mergen Code'un onerdigi kodun SINANABILMESI icin, secili proje klasorunde YALNIZ projenin package.json dosyasinda tanimli ve
// izinli adlardaki npm betiklerini (test, lint, typecheck, check) calistirir.
// - HER calistirma onay kuyrugundan gecer; onay betigin ADINA, package.json'daki KOMUT METNINE ve projeye BAGLIDIR. Kalici izin verilemez.
//   Onaydan sonra package.json'daki komut degismisse calismaz (MR_APPROVAL_MISMATCH).
// - Serbest komut YOKTUR: model veya kullanici komut metni yazamaz; yalniz betik adi secilir. Kabuk bu modulde kullanilmaz
//   (node + npm-cli.js dogrudan baslatilir); betigin kendisi npm tarafindan projenin tanimladigi sekilde calistirilir.
// - Alt surece gizli deger GECMEZ (safety.childEnv: KEY/TOKEN/SECRET adli degiskenler elenir). Ag ENGELLENMEZ: test betigi ne yapiyorsa onu yapar;
//   bu yuzden onay ekrani komut metnini gosterir ve calistirilan kod kullanicinin kendi projesidir.
// - Sure siniri, durdurma ve kill switch surec agacini sonlandirir. Test modunda calismaz. Ajan bu araci cagiramaz (internalOnly).
// - Cikti gizli deger taramasindan gecirilerek Developer gorunumune akar ve son calistirmanin ozeti bellekte tutulur (Mergen Code okuyabilir: VERI olarak).
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawn, execFile } = require('child_process');
const MC = require('./mergen-code');
const CC = require('./project');

const VERSION = 'mergen-run/1';
const TOOL = 'mergen_code_run';
const SCRIPTS = Object.freeze(['test', 'lint', 'typecheck', 'check']);
const LIMITS = Object.freeze({ commandMax: 400, runMs: 10 * 60 * 1000, tail: 20000, lineMax: 400, emitLines: 400, killPollMs: 1500, packageMax: 512 * 1024 });
const REASONS = Object.freeze({
  MR_OFF: 'Mergen Code is off. Turn it on in Permissions first.',
  MR_PROJECT_REQUIRED: 'Choose a project folder first.',
  MR_SCRIPT_NOT_ALLOWED: 'Only these package.json scripts can be run: ' + SCRIPTS.join(', ') + '.',
  MR_NO_PACKAGE: 'The project has no readable package.json.',
  MR_SCRIPT_MISSING: 'This script is not defined in the project package.json.',
  MR_COMMAND_INVALID: 'The script command is empty or too long.',
  MR_QUEUE_UNAVAILABLE: 'The approval queue is not available.',
  MR_APPROVAL_REQUIRED: 'Running a script needs an approval.',
  MR_APPROVAL_MISMATCH: 'The approved request no longer matches the script in package.json or the project.',
  MR_BUSY: 'A script is already running. Wait for it to finish or stop it.',
  MR_TEST_MODE: 'Test mode: scripts are not run.',
  MR_NPM_NOT_FOUND: 'npm was not found next to Node.js.',
  MR_SPAWN_FAILED: 'The script could not be started.',
  MR_TIMEOUT: 'The script took too long and was stopped.',
  MR_STOPPED: 'Stopped.',
  KILL_SWITCH_ACTIVE: 'Paused: kill switch is on.',
});
const fail = (code, extra = {}) => Object.assign(new Error(code + ': ' + (REASONS[code] || code)), { code, mergenRun: true, ...extra });
const sha = v => crypto.createHash('sha256').update(String(v), 'utf8').digest('hex');
const redact = s => require('../core/secret-scanner').redact(s);

function project() { const st = MC.status(); if (st.enabled !== true) throw fail('MR_OFF'); if (!st.projectDir) throw fail('MR_PROJECT_REQUIRED'); let dir; try { dir = CC.validProject(st.projectDir); } catch (e) { throw fail('MR_PROJECT_REQUIRED'); } return { dir, ref: CC.projectRef(dir) }; }
// package.json'dan izinli betikler: { ad: komut }. Dosya okunamazsa bos.
function scripts(dir) {
  const out = {}; let j; try { const f = path.join(dir, 'package.json'); if (fs.statSync(f).size > LIMITS.packageMax) return out; j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; }
  const s = j && j.scripts && typeof j.scripts === 'object' ? j.scripts : {}; for (const n of SCRIPTS) if (typeof s[n] === 'string' && s[n].trim()) out[n] = s[n].trim(); return out;
}
function commandFor(dir, script) {
  if (!SCRIPTS.includes(script)) throw fail('MR_SCRIPT_NOT_ALLOWED'); const all = scripts(dir); if (all === null) throw fail('MR_NO_PACKAGE'); const cmd = all[script]; if (!cmd) throw fail('MR_SCRIPT_MISSING');
  if (cmd.length > LIMITS.commandMax || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(cmd)) throw fail('MR_COMMAND_INVALID'); return cmd;
}
// Onay istegi (yerel HUD). Hicbir sey calistirmaz.
function requestRun(script, { requestApproval } = {}) {
  const { dir, ref } = project(); const command = commandFor(dir, script); if (typeof requestApproval !== 'function') throw fail('MR_QUEUE_UNAVAILABLE');
  const a = requestApproval(TOOL, { script, command, commandHash: sha(command), project: ref.name, projectHash: ref.hash, reason: `Mergen Code: run "npm run ${script}" in "${ref.name}" -> ${command}` });
  return { requested: true, approvalId: a && a.id, script, command, project: ref.name, started: false };
}
function npmCli(exec = process.execPath) { const p = path.join(path.dirname(exec), 'node_modules', 'npm', 'bin', 'npm-cli.js'); try { return fs.statSync(p).isFile() ? p : null; } catch (e) { return null; } }
// K9 (kullanici karari 2026-10-25): test ciktisi renkli (FORCE_COLOR=1); renk kodlari yalniz HUD gorunumune gider, ozet ve baglam duz metin.
function childEnv() { return require('../core/safety').childEnv({ extra: { CI: '1', FORCE_COLOR: '1', npm_config_update_notifier: 'false', npm_config_fund: 'false', npm_config_audit: 'false' } }); }
// Surec agacini sonlandir (Windows'ta npm'in baslattigi alt surecler icin taskkill /T)
function killTree(child) { try { if (process.platform === 'win32' && child.pid) execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, () => {}); else child.kill('SIGKILL'); } catch (e) { try { child.kill(); } catch (x) {} } }

let current = null, lastRun = null, emitter = null, seq = 0;
function useEmitter(fn) { emitter = typeof fn === 'function' ? fn : null; }
const emit = (deps, ev) => { try { (deps.emit || emitter || (() => {}))(ev); } catch (e) {} };
const isKilled = deps => { try { return deps.killed ? !!deps.killed() : require('../core/guard').killed(); } catch (e) { return true; } };

// Arac govdesi: yalniz onay karariyla ve kalici izin OLMADAN. deps yalniz testte: { spawn, npm, node, killed, testMode, emit, kill }
function runTool(args = {}, ctx = {}, deps = {}) {
  if (ctx.approved !== true || ctx.standing === true) throw fail('MR_APPROVAL_REQUIRED'); if (isKilled(deps)) throw fail('KILL_SWITCH_ACTIVE');
  if (deps.testMode !== undefined ? deps.testMode : require('../core/safety').TEST_MODE) throw fail('MR_TEST_MODE');
  const { dir, ref } = project(); let command; try { command = commandFor(dir, args.script); } catch (e) { throw fail(e.code === 'MR_SCRIPT_NOT_ALLOWED' ? e.code : 'MR_APPROVAL_MISMATCH'); }
  if (args.command !== command || args.commandHash !== sha(command) || args.projectHash !== ref.hash || args.project !== ref.name) throw fail('MR_APPROVAL_MISMATCH');
  if (current) throw fail('MR_BUSY'); const node = deps.node || process.execPath, cli = deps.npm !== undefined ? deps.npm : npmCli(node); if (!cli) throw fail('MR_NPM_NOT_FOUND');
  let child; try { child = (deps.spawn || spawn)(node, [cli, 'run', args.script], { cwd: dir, env: childEnv(), windowsHide: true, shell: false, stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { throw fail('MR_SPAWN_FAILED'); }
  const runId = 'mr-' + (++seq) + '-' + Date.now().toString(36); const run = current = { runId, script: args.script, child, startedAt: Date.now(), done: false }; let tail = '', buf = '', lines = 0;
  const kill = deps.kill || killTree;
  const finish = (code, why) => { if (run.done) return; run.done = true; clearTimeout(run.timer); clearInterval(run.poll); if (current === run) current = null; if (buf) feed('\n');
    lastRun = { runId, script: args.script, command, project: ref.name, exitCode: code, ok: code === 0 && !why, reason: why || null, seconds: Math.round((Date.now() - run.startedAt) / 1000), finishedAt: new Date().toISOString(), output: tail.slice(-LIMITS.tail) };
    try { MC._audit('mergen_code:script', `project=${ref.name} script=${args.script} exit=${code} ${why || ''}`); } catch (e) {}
    let verified = 0; try { verified = MC.recordTest({ projectHash: ref.hash, ok: lastRun.ok, script: args.script, at: lastRun.finishedAt }); } catch (e) {}   // "bitti" yalniz test gecince
    emit(deps, { kind: 'run-end', mode: 'run', runId, script: args.script, verified, ok: lastRun.ok, exitCode: code, reason: why || null, message: why ? (REASONS[why] || null) : null, seconds: lastRun.seconds }); };
  const feed = chunk => { buf += chunk; let i; while ((i = buf.indexOf('\n')) >= 0) { const { line, ansi } = CC.termLine(buf.slice(0, i), redact, LIMITS.lineMax); buf = buf.slice(i + 1); tail = (tail + line + '\n').slice(-LIMITS.tail * 2); if (line.trim() && lines++ < LIMITS.emitLines) emit(deps, { kind: 'run-output', mode: 'run', runId, text: line, ...(ansi ? { ansi } : {}) }); } };   // K9: renk yalniz gorunume (ansi); tail duz
  const stop = why => { kill(child); finish(null, why); }; run.stop = stop;
  run.timer = setTimeout(() => stop('MR_TIMEOUT'), deps.runMs || LIMITS.runMs); run.poll = setInterval(() => { if (isKilled(deps)) stop('KILL_SWITCH_ACTIVE'); }, LIMITS.killPollMs); if (run.timer.unref) run.timer.unref(); if (run.poll.unref) run.poll.unref();
  emit(deps, { kind: 'run-start', mode: 'run', runId, script: args.script, command, project: ref.name });
  child.stdout.on('data', d => feed(d.toString('utf8'))); child.stderr.on('data', d => feed(d.toString('utf8')));
  child.on('error', () => finish(null, 'MR_SPAWN_FAILED')); child.on('close', code => finish(code, null));
  return { state: 'started', runId, script: args.script, command, project: ref.name, note: 'The script is running. Follow the output in the Developer view; the result is also available to Mergen Code.' };
}
function stop() { if (!current) return { stopped: false }; const id = current.runId; current.stop('MR_STOPPED'); return { stopped: true, runId: id }; }
// Son calistirmanin ozeti (Mergen Code ve HUD icin). Cikti zaten redakte edilmistir.
function last({ chars = 8000 } = {}) { return lastRun ? { ...lastRun, output: lastRun.output.slice(-Math.max(200, Math.min(LIMITS.tail, chars))) } : null; }
function status() { let avail = null, dir = null; try { dir = project().dir; avail = scripts(dir); } catch (e) {} const l = last({ chars: 2000 });
  return { version: VERSION, allowedScripts: [...SCRIPTS], available: avail ? Object.entries(avail).map(([name, command]) => ({ name, command: command.slice(0, LIMITS.commandMax) })) : [], hasPackage: avail !== null && dir !== null,
    running: current ? { runId: current.runId, script: current.script, seconds: Math.round((Date.now() - current.startedAt) / 1000) } : null, last: l ? { script: l.script, ok: l.ok, exitCode: l.exitCode, reason: l.reason, seconds: l.seconds, finishedAt: l.finishedAt } : null,
    approval: 'required_exact', freeCommands: false, secretsInEnv: false, networkBlocked: false }; }

const TOOL_DEF = { name: TOOL, risk: 'write', internalOnly: true, description: 'Secili proje klasorunde package.json\'daki izinli bir npm betigini (test, lint, typecheck, check) calistirir. Yalniz yerel HUD\'dan olusan; betik adina, komut metnine ve projeye bagli onay istegiyle calisir. Serbest komut calistirmaz.',
  parameters: { type: 'object', required: ['script', 'command', 'commandHash', 'project', 'projectHash'], properties: { script: { type: 'string', enum: [...SCRIPTS] }, command: { type: 'string' }, commandHash: { type: 'string' }, project: { type: 'string' }, projectHash: { type: 'string' }, reason: { type: 'string' } } },
  run: (a, c) => runTool(a, c) };

module.exports = { VERSION, TOOL, SCRIPTS, LIMITS, REASONS, scripts, commandFor, requestRun, runTool, stop, last, status, npmCli, childEnv, useEmitter, TOOL_DEF,
  _reset() { if (current) { try { current.stop('MR_STOPPED'); } catch (e) {} } current = null; lastRun = null; } };
