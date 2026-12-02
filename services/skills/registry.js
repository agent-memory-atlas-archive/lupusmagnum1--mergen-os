// Mergen OS - Skill platformu kaydi (Faz 7). `skills/<ad>/{skill.json, policy.json, handler.js, README.md}` yukler, dogrular ve calistirir.
// Ikinci bir arac/onay sistemi DEGILDIR: skill'ler yalnizca mevcut arac kaydindaki (core/tools.js) izinli read/internal araclari cagirabilir;
// onay gerektiren skill'ler mevcut onay kuyruguna (agent.requestApproval -> 'skill_run_approved') duser. Bilinmeyen skill/arac = fail-closed.
const fs = require('fs');
const path = require('path');
const { db, audit } = require('../core/db');
const safety = require('../core/safety');
const M = require('./manifest');
const ledger = require('./trust-ledger');

db.exec(`CREATE TABLE IF NOT EXISTS skills (name TEXT PRIMARY KEY, version TEXT, risk TEXT, default_mode TEXT, mode TEXT, valid INTEGER, errors TEXT, gate_verdict TEXT, gate_report TEXT, gate_ts TEXT, released_version TEXT, released_ts TEXT, workspace TEXT DEFAULT 'personal', updated TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS skill_runs (id INTEGER PRIMARY KEY, skill TEXT, version TEXT, mode TEXT, status TEXT, ms INTEGER, channel TEXT, input_summary TEXT, output_summary TEXT, error TEXT, tool_calls TEXT, workspace TEXT DEFAULT 'personal', ts TEXT DEFAULT (datetime('now','localtime')));
CREATE INDEX IF NOT EXISTS idx_skill_runs_skill ON skill_runs(skill, ts);`);

const ROOT = path.resolve(__dirname, '..', '..');
const DIR = () => path.resolve(process.env.MERGEN_SKILLS_DIR || path.join(ROOT, 'skills'));
const readJSON = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return undefined; } };
const redact = s => require('../core/secret-scanner').redact(String(s ?? '')).slice(0, 400);
const MODE_RANK = { disabled: 0, passive: 1, 'draft-only': 2, active: 3 };
let cache = null; let approvalAgent = null;

function load() {
  const out = new Map(); const dir = DIR();
  if (fs.existsSync(dir)) for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue; const d = path.join(dir, e.name); const mf = path.join(d, 'skill.json'); if (!fs.existsSync(mf)) continue;
    const manifest = readJSON(mf); const policy = readJSON(path.join(d, 'policy.json'));
    const v = M.validate(manifest, policy); const errors = [...v.errors];
    if (manifest && manifest.name !== e.name) errors.push('klasor adi ile manifest.name ayni olmali');
    for (const f of ['handler.js', 'README.md']) if (!fs.existsSync(path.join(d, f))) errors.push(`eksik dosya: ${f}`);
    out.set(e.name, { name: e.name, dir: d, manifest: manifest || {}, policy: policy || {}, valid: errors.length === 0, errors });
  }
  for (const s of out.values()) {
    try { db.prepare(`INSERT INTO skills(name,version,risk,default_mode,valid,errors) VALUES (?,?,?,?,?,?) ON CONFLICT(name) DO UPDATE SET version=excluded.version, risk=excluded.risk, default_mode=excluded.default_mode, valid=excluded.valid, errors=excluded.errors, updated=datetime('now','localtime')`)
      .run(s.name, s.manifest.version || null, s.manifest.risk || null, s.manifest.defaultMode || null, s.valid ? 1 : 0, JSON.stringify(s.errors)); } catch (e) {}
  }
  cache = out; return out;
}
const all = () => cache || load();
function row(name) { try { return db.prepare('SELECT * FROM skills WHERE name=?').get(name) || {}; } catch (e) { return {}; } }
function get(name) { const s = all().get(String(name || '')); if (!s) throw new Error('Bilinmeyen skill: ' + String(name).slice(0, 60)); return s; }
function mode(name) { const s = get(name); if (!s.valid) return 'disabled'; const r = row(name); return M.MODES.includes(r.mode) ? r.mode : s.manifest.defaultMode; }

function list() {
  const trust = Object.fromEntries(ledger.summary().map(t => [t.subject, t]));
  return [...all().values()].map(s => { const r = row(s.name); return { name: s.name, version: s.manifest.version, description: s.manifest.description, risk: s.manifest.risk, defaultMode: s.manifest.defaultMode, mode: mode(s.name), requiresApproval: !!s.manifest.requiresApproval, externalEffects: !!s.manifest.externalEffects, valid: s.valid, errors: s.errors, gate: r.gate_verdict || null, released: r.released_version || null, trust: trust[s.name] || null }; })
    .sort((a, b) => (MODE_RANK[b.mode] - MODE_RANK[a.mode]) || a.name.localeCompare(b.name));
}

// Mod degisikligi: yukseltme icin Skill Release Gate sonucu gerekir. Varsayilan pasif skill en fazla draft-only olur.
// Kullanici acikca onayladiginda (confirmed=true / x-mergen-confirm) draft-only skill'ler de active moduna yukseltilebilir.
function setMode(name, target, { by = 'user', confirmed = false, force = false } = {}) {
  const s = get(name); if (!M.MODES.includes(target)) throw new Error('Gecersiz mod');
  if (!s.valid && target !== 'disabled') throw new Error('Gecersiz manifest; yalnizca disabled olabilir');
  const cur = mode(name);
  if (MODE_RANK[target] > MODE_RANK[cur]) {
    const cap = s.manifest.defaultMode === 'active' ? 'active' : 'draft-only';
    if (!confirmed && !force && MODE_RANK[target] > MODE_RANK[cap]) throw new Error(`Bu skill en fazla '${cap}' moduna alinabilir`);
    const r = row(name); if (!['ready-for-approval', 'released'].includes(r.gate_verdict)) throw new Error('Once Skill Release Gate calistirilmali ve gecmeli');
  }
  db.prepare("UPDATE skills SET mode=?, updated=datetime('now','localtime') WHERE name=?").run(target, name);
  audit(by, 'skill:mode', `${name} ${cur} -> ${target}`);
  return { name, from: cur, to: target };
}

// Skill'e verilen dar baglam: yalnizca izinli, mevcut ve read/internal araclar; her cagri kaydedilir.
function context(s, { services = {}, channel = 'skill', dryRun = false, draftOnly = false } = {}) {
  const calls = [];
  return {
    services, dryRun, draftOnly, channel, workspace: 'personal', calls,
    async tool(name, args = {}) {
      const { byName } = require('../core/tools'); const t = byName[name];
      const deny = why => { calls.push({ tool: name, denied: why }); throw new Error(`Skill araci engellendi (${name}): ${why}`); };
      if (!(s.manifest.allowedTools || []).includes(name)) deny('allowedTools disinda');
      if ((s.manifest.blockedTools || []).includes(name) || M.FORBIDDEN_TOOLS.test(name)) deny('engelli arac');
      if (!t) deny('bilinmeyen arac');
      const risk = typeof t.risk === 'function' ? t.risk(services) : t.risk;
      if (!require('../core/risk').isFree(risk)) deny(`risk ${risk}: onay kuyrugu gerekir`);
      if (dryRun && risk !== 'read') { calls.push({ tool: name, dryRun: true }); return { dryRun: true, tool: name }; }
      calls.push({ tool: name }); return t.run(args, { services, channel: 'skill:' + s.name });
    },
  };
}

function logRun(s, { status, ms = 0, channel, input, output, error, calls, m }) {
  try { db.prepare('INSERT INTO skill_runs(skill,version,mode,status,ms,channel,input_summary,output_summary,error,tool_calls) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(s.name, s.manifest.version, m, status, ms, channel, redact(JSON.stringify(input || {})), output == null ? null : redact(JSON.stringify(output)), error ? redact(error) : null, JSON.stringify(calls || [])); } catch (e) {}
}

async function run(name, input = {}, { services = {}, channel = 'hud', approved = false, dryRun = false } = {}) {
  const s = get(name); const m = mode(name);
  const blocked = why => { logRun(s, { status: 'blocked', channel, input, error: why, m }); ledger.record({ subject: name, event: 'blocked', note: why }); return { skill: name, status: 'blocked', reason: why }; };
  if (!s.valid) return blocked('gecersiz manifest: ' + s.errors.join('; '));
  if (m === 'disabled' || m === 'passive') return blocked(`skill modu '${m}'; HUD > Skill'ler uzerinden etkinlestirilmeli`);
  if (require('../core/guard').killed()) return blocked('kill switch aktif');
  if (safety.TEST_MODE && !dryRun) {
    if (s.manifest.testModeBehavior === 'block' || (s.manifest.testModeBehavior === 'run' && s.manifest.risk !== 'read')) return blocked('[TEST-MODE] skill test modunda calistirilmaz');
    if (s.manifest.testModeBehavior === 'mock') { const h = require(path.join(s.dir, 'handler.js')); logRun(s, { status: 'mock', channel, input, m }); return { skill: name, status: 'mock', output: h.sample ? { sampleInput: h.sample } : null, note: '[TEST-MODE] sahte sonuc' }; }
  }
  if (s.manifest.requiresApproval && !approved && !dryRun) {
    const agent = services.agent || approvalAgent; if (!agent || !agent.requestApproval) return blocked('onay gerekli ama onay kuyrugu yok');
    const a = agent.requestApproval('skill_run_approved', { name, input, reason: `Skill: ${name} (${s.manifest.risk})` }, channel);
    logRun(s, { status: 'approval', channel, input, m }); return { skill: name, status: 'approval-required', approvalId: a.id };
  }
  const ctx = context(s, { services, channel, dryRun, draftOnly: m === 'draft-only' });
  const h = require(path.join(s.dir, 'handler.js')); const fn = dryRun && typeof h.dryRun === 'function' ? h.dryRun : h.run;
  if (typeof fn !== 'function') return blocked('handler.run tanimli degil');
  if (dryRun && fn === h.run && s.manifest.risk !== 'read') return blocked('dryRun tanimli degil; read disi skill dry-run edilemez');
  const t0 = Date.now(); let timer;
  try {
    const out = await Promise.race([Promise.resolve(fn(input || {}, ctx)), new Promise((_, rej) => { timer = setTimeout(() => rej(new Error(`zaman asimi (${s.policy.maxRunMs} ms)`)), s.policy.maxRunMs); })]);
    clearTimeout(timer); const ms = Date.now() - t0;
    logRun(s, { status: dryRun ? 'dry-run' : 'ok', ms, channel, input, output: out, calls: ctx.calls, m });
    if (!dryRun) ledger.record({ subject: name, event: 'success', ok: true, durationMs: ms, costUSD: 0 });
    return { skill: name, version: s.manifest.version, status: dryRun ? 'dry-run' : 'ok', mode: m, draft: m === 'draft-only' || undefined, ms, output: out, toolCalls: ctx.calls };
  } catch (e) {
    clearTimeout(timer); const ms = Date.now() - t0;
    logRun(s, { status: 'failed', ms, channel, input, error: e.message, calls: ctx.calls, m });
    if (!dryRun) ledger.record({ subject: name, event: 'failure', ok: false, durationMs: ms, note: e.message });
    return { skill: name, status: 'failed', error: e.message, toolCalls: ctx.calls };
  }
}

function runs(name = null, limit = 30) { try { return db.prepare(`SELECT * FROM skill_runs ${name ? 'WHERE skill=?' : ''} ORDER BY id DESC LIMIT ?`).all(...(name ? [name] : []), Math.min(200, limit)); } catch (e) { return []; } }
function detail(name) {
  const s = get(name); let readme = ''; try { readme = fs.readFileSync(path.join(s.dir, 'README.md'), 'utf8'); } catch (e) {}
  return { ...list().find(x => x.name === name), manifest: s.manifest, policy: s.policy, readme, runs: runs(name, 20), gateReport: (() => { try { return JSON.parse(row(name).gate_report || 'null'); } catch (e) { return null; } })() };
}
// Onay kuyrugundan gelen skill kararlarini Trust Ledger'a isle
function attach(eventBus, agent = null) {
  if (agent && agent.requestApproval) approvalAgent = agent;
  if (!eventBus || !eventBus.on) return;
  eventBus.on('approval:decided', d => { try { const r = db.prepare('SELECT tool,args FROM approvals WHERE id=?').get(d.id); if (!r || r.tool !== 'skill_run_approved') return; const a = JSON.parse(r.args || '{}');
    ledger.record({ subject: String(a.name || '?'), event: 'approval', approval: d.status === 'rejected' ? 'rejected' : 'accepted', ok: d.status === 'done' }); } catch (e) {} });
}
module.exports = { load, list, get, mode, setMode, run, runs, detail, context, attach, DIR, reset: () => { cache = null; } };
