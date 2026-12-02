// Mergen OS - Yerel (stdio) MCP sunuculari (mcp-stdio/0, K4a; kullanici karari 2026-10-24 "basla bakalim").
// Kullanicinin bilgisayarindaki bir MCP sunucusunu (ornek: dosya sistemi, git, veritabani sunuculari) alt surecle baslatir ve
// araclarini mevcut baglanti katmanina (services/connectors.js, kind 'stdio') verir. Ikinci bir baglayici sistemi kurmaz.
//   - Her sunucu ILK EKLEMEDE birebir onay (mcp_stdio_enable; ajana kapali, kalici izin verilemez). Onay tam komut satirina
//     (exe + argv + cwd ozeti) baglidir: komut ya da cozulen yol degisirse sunucu baslamaz, yeniden onay ister. Kaldirmak onayi siler.
//   - Kabuk yok; kabuk/betik yorumlayicilari (cmd, powershell, bash, wscript...) ve .cmd/.bat/.ps1 reddedilir. Yalin ad yalniz
//     bilinen baslaticilar icin (node, npx, uvx, uv, python, py, deno, bun, docker) ve PATH'te .exe olarak bulunursa.
//   - Argumanlarda gizli deger reddedilir; ortam safety.childEnv ile suzulur. Test modu ve kill switch baslatmayi durdurur.
//   - Araclar baglanti katmaninin kuralindan gecer: yalniz acikca salt-okunur araclar (readOnlyHint) alinir; ciktilar guvenilmeyen veri.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const VERSION = 'mcp-stdio/0';
const TOOL = 'mcp_stdio_enable';
const LIMITS = Object.freeze({ args: 40, argLen: 400, servers: 20 });
const LAUNCHERS = Object.freeze(['node', 'npx', 'uvx', 'uv', 'python', 'python3', 'py', 'deno', 'bun', 'docker']);
const SHELLS = /^(cmd|command|powershell|pwsh|bash|sh|zsh|fish|wsl|wscript|cscript|mshta|rundll32|regsvr32|msiexec|reg|schtasks|sc|netsh|bitsadmin|certutil|curl|wget)$/i;
const REASONS = Object.freeze({
  MCPS_NAME_INVALID: 'Name: 2-20 letters, digits or underscores.',
  MCPS_COMMAND_INVALID: 'Command: a launcher (node, npx, uvx, uv, python, py, deno, bun, docker) or the full path of an .exe.',
  MCPS_SHELL_FORBIDDEN: 'Shells and script hosts cannot be used as MCP servers.',
  MCPS_NOT_FOUND: 'The command was not found on this computer.',
  MCPS_ARGS_INVALID: 'Arguments: at most 40 short single-line values.',
  MCPS_SECRET: 'The command line contains a secret-like value. Keys are not passed on the command line.',
  MCPS_CWD_INVALID: 'Working folder: a full path to an existing folder.',
  MCPS_TOO_MANY: 'At most 20 local MCP servers.',
  MCPS_QUEUE_UNAVAILABLE: 'The approval queue is not available.',
  MCPS_APPROVAL_REQUIRED: 'This needs your one-time approval in Approvals.',
  MCPS_APPROVAL_MISMATCH: 'The server definition changed after the approval request. Ask again.',
  MCPS_NOT_APPROVED: 'This local MCP server is not approved (or its command changed). Add it again to approve.',
  MCPS_UNKNOWN: 'No such local MCP server.',
  KILL_SWITCH_ACTIVE: 'Paused: kill switch is on.',
  MCPS_TEST_MODE: 'Test mode: local MCP servers are off.',
});
const fail = (code, extra = {}) => Object.assign(new Error(code + ': ' + (REASONS[code] || code)), { code, mcpStdio: true, ...extra });
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
let dbRef = null; const D = () => dbRef || (dbRef = require('./core/db').db);
let tableReady = false; function table() { if (tableReady) return; D().exec(`CREATE TABLE IF NOT EXISTS mcp_stdio (name TEXT PRIMARY KEY, spec TEXT, spec_hash TEXT, approved_hash TEXT, approved_at TEXT, ts TEXT DEFAULT (datetime('now','localtime')))`); tableReady = true; }
function useDb(db) { dbRef = db; tableReady = false; }
let connectorsRef = null; function useConnectors(c) { if (c) connectorsRef = c; }
const isKilled = deps => { try { return deps.killed ? deps.killed() : require('./core/guard').killed(); } catch (e) { return true; } };
const testMode = deps => (deps.testMode !== undefined ? deps.testMode : require('./core/safety').TEST_MODE);

// PATH'te yalniz .exe (Windows) ya da calistirilabilir dosya; .cmd/.bat kabuk ister, reddedilir.
function which(name, deps = {}) {
  const env = deps.env || process.env; const dirs = String(env.PATH || env.Path || '').split(path.delimiter).filter(Boolean);
  const exts = process.platform === 'win32' ? ['.exe'] : [''];
  for (const d of dirs) for (const e of exts) { const p = path.join(d, name + e); try { if (fs.statSync(p).isFile()) return p; } catch (x) {} }
  return null;
}
function npxCli(exec = process.execPath) { const p = path.join(path.dirname(exec), 'node_modules', 'npm', 'bin', 'npx-cli.js'); try { return fs.statSync(p).isFile() ? p : null; } catch (e) { return null; } }

// Tanim -> cozulmus calistirma { exe, argv, cwd } + ozet. Durum degistirmez.
function resolve({ name, command, args = [], cwd = '' } = {}, deps = {}) {
  const n = String(name || '').toLowerCase(); if (!/^[a-z][a-z0-9_]{1,19}$/.test(n)) throw fail('MCPS_NAME_INVALID');
  const cmd = String(command || '').trim(); if (!cmd || cmd.length > 400 || /[\r\n\0"|&;<>^`]/.test(cmd)) throw fail('MCPS_COMMAND_INVALID');
  if (!Array.isArray(args) || args.length > LIMITS.args || args.some(a => typeof a !== 'string' || a.length > LIMITS.argLen || /[\r\n\0]/.test(a))) throw fail('MCPS_ARGS_INVALID');
  const base = path.basename(cmd).replace(/\.(exe|com)$/i, '');
  if (SHELLS.test(base) || /\.(cmd|bat|ps1|vbs|js|sh|py|msi|lnk)$/i.test(cmd)) throw fail('MCPS_SHELL_FORBIDDEN');
  let exe, pre = [];
  if (path.isAbsolute(cmd)) { let st; try { st = fs.statSync(cmd); } catch (e) { throw fail('MCPS_NOT_FOUND'); } if (!st.isFile()) throw fail('MCPS_NOT_FOUND'); if (process.platform === 'win32' && !/\.exe$/i.test(cmd)) throw fail('MCPS_COMMAND_INVALID'); exe = cmd; }
  else if (LAUNCHERS.includes(cmd.toLowerCase())) {
    const c = cmd.toLowerCase(); const node = deps.execPath || process.execPath;
    if (c === 'node') exe = node;
    else if (c === 'npx') { const cli = deps.npxCli !== undefined ? deps.npxCli : npxCli(node); if (!cli) throw fail('MCPS_NOT_FOUND'); exe = node; pre = [cli]; }
    else { exe = which(c, deps); if (!exe) throw fail('MCPS_NOT_FOUND'); }
  } else throw fail('MCPS_COMMAND_INVALID');
  const argv = [...pre, ...args.map(String)];
  if (require('./core/secret-scanner').scanText([cmd, ...args].join(' ')).length) throw fail('MCPS_SECRET');
  let dir = String(cwd || '').trim() || os.homedir(); if (!path.isAbsolute(dir)) throw fail('MCPS_CWD_INVALID'); try { if (!fs.statSync(dir).isDirectory()) throw new Error(); } catch (e) { throw fail('MCPS_CWD_INVALID'); }
  const spec = { exe, argv, cwd: dir };
  const display = [cmd, ...args].map(a => (/\s/.test(a) ? '"' + a + '"' : a)).join(' ');
  return { name: n, command: cmd, args: args.map(String), spec, display, hash: sha(JSON.stringify(spec)) };
}
function rows() { table(); return D().prepare('SELECT * FROM mcp_stdio ORDER BY name').all(); }
function row(name) { table(); return D().prepare('SELECT * FROM mcp_stdio WHERE name=?').get(String(name || '')); }

// Ekleme istegi (yerel HUD): tanim kaydedilir, onay ISTENIR. Onaydan once hicbir surec baslamaz.
function requestEnable(def, deps = {}) {
  if (isKilled(deps)) throw fail('KILL_SWITCH_ACTIVE'); if (testMode(deps)) throw fail('MCPS_TEST_MODE');
  if (typeof deps.requestApproval !== 'function') throw fail('MCPS_QUEUE_UNAVAILABLE');
  const r = resolve(def, deps); const old = row(r.name); if (!old && rows().length >= LIMITS.servers) throw fail('MCPS_TOO_MANY');
  const stored = JSON.stringify({ command: r.command, args: r.args, cwd: r.spec.cwd });
  D().prepare('INSERT INTO mcp_stdio(name,spec,spec_hash,approved_hash) VALUES (?,?,?,NULL) ON CONFLICT(name) DO UPDATE SET spec=excluded.spec, spec_hash=excluded.spec_hash, approved_hash=NULL, approved_at=NULL').run(r.name, stored, r.hash);
  const a = deps.requestApproval(TOOL, { name: r.name, specHash: r.hash, command: r.display, cwd: r.spec.cwd, reason: `Start the local MCP server "${r.name}" on this computer: ${r.display} (folder: ${r.spec.cwd}). It runs with your user account; only its read-only tools are added.` });
  try { require('./core/db').audit('user', 'mcp_stdio:request', `${r.name} ${sha(r.display).slice(0, 12)}`); } catch (e) {}
  return { name: r.name, command: r.display, cwd: r.spec.cwd, approvalId: a && a.id, state: 'awaiting_approval' };
}
// Onayli tanimin GUNCEL cozumu: kayitli komut yeniden cozulur; ozet onayliyla ayni degilse calismaz (fail-closed).
function approvedSpec(name, deps = {}) {
  const x = row(name); if (!x) throw fail('MCPS_UNKNOWN'); if (!x.approved_hash || x.approved_hash !== x.spec_hash) throw fail('MCPS_NOT_APPROVED');
  const s = JSON.parse(x.spec); const r = resolve({ name: x.name, command: s.command, args: s.args, cwd: s.cwd }, deps);
  if (r.hash !== x.approved_hash) throw fail('MCPS_NOT_APPROVED'); return r;
}
function client(name, deps = {}) { const r = approvedSpec(name, deps); const C = require('./core/mcp-stdio'); return new C(r.spec, { name: r.name, deps }); }

// Onay araci govdesi: yalniz onay karariyla (ctx.approved), kalici izin olmadan. Onayi kaydeder ve baglanti katmanina ekler.
async function enableTool(args = {}, ctx = {}, deps = {}) {
  if (ctx.approved !== true || ctx.standing === true) throw fail('MCPS_APPROVAL_REQUIRED');
  if (isKilled(deps)) throw fail('KILL_SWITCH_ACTIVE'); if (testMode(deps)) throw fail('MCPS_TEST_MODE');
  const x = row(args.name); if (!x) throw fail('MCPS_UNKNOWN'); if (x.spec_hash !== args.specHash) throw fail('MCPS_APPROVAL_MISMATCH');
  const s = JSON.parse(x.spec); const r = resolve({ name: x.name, command: s.command, args: s.args, cwd: s.cwd }, deps); if (r.hash !== x.spec_hash) throw fail('MCPS_APPROVAL_MISMATCH');
  D().prepare("UPDATE mcp_stdio SET approved_hash=?, approved_at=datetime('now','localtime') WHERE name=?").run(x.spec_hash, x.name);
  require('./connectors');   // connectors tablosu modul yuklenince olusur
  D().prepare("INSERT INTO connectors(name,url,kind) VALUES (?,?,'stdio') ON CONFLICT(name) DO UPDATE SET url=excluded.url, kind='stdio', active=1").run(x.name, 'stdio:' + x.name);
  try { require('./core/db').audit('user', 'mcp_stdio:enable', `${x.name} ${x.spec_hash.slice(0, 12)}`); } catch (e) {}
  const c = deps.connectors || connectorsRef; let out = { state: 'approved', name: x.name, connected: false };
  if (c && typeof c.connect === 'function') { try { const res = await c.connect(x.name); out = { ...out, connected: true, tools: res.tools, blocked: res.blocked }; } catch (e) { out.error = String(e.message || e).slice(0, 200); } }
  else out.note = 'Approved. It starts on the next Mergen restart.';
  return out;
}
// Kaldirma: onay silinir, surec kapanir, baglanti pasif olur. Yeniden eklemek yeniden onay ister.
function revoke(name) { const x = row(name); if (!x) throw fail('MCPS_UNKNOWN'); D().prepare('UPDATE mcp_stdio SET approved_hash=NULL, approved_at=NULL WHERE name=?').run(x.name); try { require('./core/db').audit('user', 'mcp_stdio:revoke', x.name); } catch (e) {} return { name: x.name, revoked: true }; }
function list() {
  const cx = {}; try { for (const c of D().prepare("SELECT name,active,tools,status FROM connectors WHERE kind='stdio'").all()) cx[c.name] = c; } catch (e) {}
  return rows().map(x => { const s = JSON.parse(x.spec || '{}'); const c = cx[x.name] || {}; const cl = connectorsRef && connectorsRef.clients && connectorsRef.clients[x.name];
    return { name: x.name, command: [s.command, ...(s.args || [])].join(' '), cwd: s.cwd, approved: !!x.approved_hash && x.approved_hash === x.spec_hash, approvedAt: x.approved_at, active: c.active === 1, tools: c.tools || 0, status: c.status || null, process: cl && cl.info ? cl.info() : null }; });
}
const TOOL_DEF = { name: TOOL, risk: 'write', internalOnly: true, description: 'Kullanicinin yerel HUD\'dan ekledigi yerel (stdio) MCP sunucusunu onaylar ve baslatir. Onay tam komut satirina baglidir; kabuk yok; yalniz salt-okunur araclar eklenir.',
  parameters: { type: 'object', required: ['name', 'specHash'], properties: { name: { type: 'string' }, specHash: { type: 'string' }, command: { type: 'string' }, cwd: { type: 'string' }, reason: { type: 'string' } } },
  run: (a, c) => enableTool(a, c) };
module.exports = { VERSION, TOOL, TOOL_DEF, LIMITS, LAUNCHERS, REASONS, resolve, requestEnable, approvedSpec, client, enableTool, revoke, list, useDb, useConnectors, which };
