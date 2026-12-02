// Mergen OS - Skill Factory v2 sandbox degerlendiricisi (Faz 4).
// Once statik tarama (yasak modul/ag/surec/dinamik kod/paket kurulumu/kayit-route-workflow mutasyonu/uretim yolu yazma/gizli deger);
// temizse taslak handler'i Node worker_threads icinde (env bos, kaynak sinirli, 10 sn ust sinir) yalniz sentetik fixture'larla
// ve mock baglamla calistirir. Gercek arac cagrisi yok; zaman asimi, istisna veya politika ihlali FAIL-CLOSED.
// Cikti yalnizca taslagin evidence/ klasorune yazilir. Yeni servis, Python, paket, port veya yeniden baslatma yok.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Worker } = require('worker_threads');
const L = require('./lifecycle');
const V2 = require('../manifest-v2');

const MAX_TIMEOUT_MS = 10000;
const WORKER = path.join(__dirname, 'sandbox-worker.js');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');

// Statik kurallar: [regex, kod]. Yorumlar ayiklanmis kaynaga uygulanir.
const STATIC_RULES = [
  [/\b(child_process|worker_threads|cluster|inspector|node:vm|['"]vm['"]|['"]net['"]|['"]tls['"]|['"]dgram['"]|['"]https?['"]|['"]http2['"]|['"]dns['"]|['"]module['"]|['"]v8['"]|['"]os['"])/, 'forbidden-module'],
  [/\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b|\bEventSource\b|\bundici\b|\baxios\b|\bnavigator\.sendBeacon\b/, 'network'],
  [/\b(spawn|spawnSync|exec|execSync|execFile|execFileSync|fork)\s*\(/, 'process-spawn'],
  [/\beval\s*\(|\bFunction\s*\(|\bconstructor\s*\.\s*constructor\b|\[\s*['"]constructor['"]\s*\]/, 'dynamic-code'],
  [/\bimport\s*\(|^\s*import\s[^;]*\bfrom\b|^\s*import\s+['"]/m, 'dynamic-import'],
  [/\bprocess\s*\.\s*(exit|kill|abort|binding|_linkedBinding|dlopen|chdir|setuid|setgid|env|mainModule|reallyExit)\b|\bprocess\s*\[/, 'process-control'],
  [/\brequire\s*\.\s*(cache|resolve|main)\b|\bmodule\s*\.\s*(constructor|parent|require|children)\b|\bModule\s*\._/, 'module-escape'],
  [/\brequire\s*\(\s*[^'"\s)]/, 'dynamic-require'],
  [/\b(python3?|pip3?|npm|npx|yarn|pnpm|powershell|pwsh|cmd\.exe|bash|\/bin\/sh)\b/i, 'shell-or-package'],
  [/\b(npm|pip)\s+install\b|\bpackage(-lock)?\.json\b|\brequirements\.txt\b/i, 'package-install'],
  [/\b(ROUTE_MODULES|router\s*\.\s*add|registerTool|byName\s*\[|tools\s*\.\s*push|setMode|released_version|gate_verdict|createWorkflow|workflows?\s*\.\s*(insert|add|create)|scheduler\s*\.|next_run|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DROP\s+TABLE)/i, 'registry-route-workflow-mutation'],
  [/\bfs\s*\.\s*(writeFile|writeFileSync|appendFile|appendFileSync|rm|rmSync|unlink|unlinkSync|rename|renameSync|mkdir|mkdirSync|copyFile|copyFileSync|rmdir|rmdirSync|cp|cpSync|symlink|symlinkSync|createWriteStream|open|openSync)\b|\bfs\s*\.\s*promises\b/, 'fs-write'],
  [/(['"`])[^'"`]*(\.\.[\\/]|^[A-Za-z]:[\\/]|\\\\\\\\|\/etc\/|skills[\\/]|services[\\/]|data[\\/]|vault[\\/]|\.env\b)/m, 'production-or-outside-path'],
];
const TEXT_FILE = /\.(js|cjs|mjs|json|md|txt|csv|ya?ml)$/i;

function walkFiles(dir, rel = '') {
  const out = [];
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (e.isSymbolicLink()) out.push({ rel: r, link: true }); else if (e.isDirectory()) { if (r !== 'evidence') out.push(...walkFiles(dir, r)); } else out.push({ rel: r });
  }
  return out;
}

// Statik tarama: tum taslak dosyalari (evidence haric). Kod kurallari .js dosyalarina, gizli deger taramasi tum metin dosyalarina.
function staticScan(dir) {
  const issues = []; let scanText = null; try { scanText = require('../../core/secret-scanner').scanText; } catch (e) {}
  if (!scanText) issues.push({ file: '*', rule: 'secret-scanner-unavailable' });
  for (const f of walkFiles(dir)) {
    if (f.link) { issues.push({ file: f.rel, rule: 'symlink' }); continue; }
    if (V2.FORBIDDEN_FILES.test(path.basename(f.rel))) { issues.push({ file: f.rel, rule: 'forbidden-file-type' }); continue; }
    if (!TEXT_FILE.test(f.rel)) { issues.push({ file: f.rel, rule: 'non-text-file' }); continue; }
    const text = fs.readFileSync(path.join(dir, f.rel), 'utf8');
    if (scanText) for (const s of scanText(text, { allowTestValues: false })) issues.push({ file: f.rel, rule: 'secret:' + s.rule, line: s.line });
    if (/\.(c|m)?js$/i.test(f.rel)) { const src = strip(text); for (const [rx, rule] of STATIC_RULES) if (rx.test(src)) issues.push({ file: f.rel, rule }); }
  }
  return { ok: issues.length === 0, issues };
}

function hashTree(dir, skip = 'evidence') {
  const h = crypto.createHash('sha256'); const walk = rel => { const p = path.join(dir, rel); if (!fs.existsSync(p)) return; for (const e of fs.readdirSync(p, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) { const r = rel ? rel + '/' + e.name : e.name; if (r === skip || r === '.factory-state.json' || r === '.factory-state.json.tmp') continue; if (e.isDirectory()) walk(r); else { h.update(r); h.update(fs.readFileSync(path.join(dir, r))); } } };
  walk(''); return h.digest('hex');
}

function loadCases(dir) {
  const fixtures = {}; const refs = []; const cases = [];
  for (const f of fs.readdirSync(path.join(dir, 'fixtures')).filter(x => x.endsWith('.json')).sort()) {
    const buf = fs.readFileSync(path.join(dir, 'fixtures', f)); const x = JSON.parse(buf); refs.push({ ref: 'fixtures/' + f, id: x.id, sha256: sha(buf), synthetic: x.synthetic === true });
    if (x.synthetic === true) fixtures[x.id] = x;
  }
  for (const f of fs.readdirSync(path.join(dir, 'evals')).filter(x => x.endsWith('.json')).sort()) {
    const buf = fs.readFileSync(path.join(dir, 'evals', f)); const x = JSON.parse(buf); refs.push({ ref: 'evals/' + f, id: x.id, sha256: sha(buf) });
    if (fixtures[x.fixture]) cases.push({ id: x.id, fixture: x.fixture, input: fixtures[x.fixture].input || {}, expect: x.expect });
  }
  return { refs, cases };
}

// Worker icinde calistirma; zaman asimi -> terminate, fail-closed
function runWorker(dir, cases, timeoutMs) {
  return new Promise(resolve => {
    let done = false; const t0 = Date.now();
    const finish = r => { if (done) return; done = true; clearTimeout(timer); resolve({ ...r, duration_ms: Date.now() - t0 }); };
    let w;
    try {
      w = new Worker(WORKER, { workerData: { dir, handlerFile: path.join(dir, 'handler.js'), cases }, env: {}, argv: [], execArgv: [], stdout: true, stderr: true,
        resourceLimits: { maxOldGenerationSizeMb: 64, maxYoungGenerationSizeMb: 16, codeRangeSizeMb: 16, stackSizeMb: 4 } });
    } catch (e) { return resolve({ error: 'worker start failed: ' + e.message, timeout: false, duration_ms: 0 }); }
    w.stdout.resume(); w.stderr.resume();
    const timer = setTimeout(() => { w.terminate(); finish({ error: 'timeout', timeout: true }); }, timeoutMs);
    w.once('message', m => { finish({ ...m, timeout: false }); w.terminate(); });
    w.once('error', e => finish({ error: String(e && e.message || e).slice(0, 300), timeout: false }));
    w.once('exit', code => finish({ error: 'worker exited without result (code ' + code + ')', timeout: false }));
  });
}

function writeEvidence(dir, name, obj) {
  const f = L.inDraft(dir, 'evidence/' + name); const tmp = f + '.tmp';
  if (fs.existsSync(path.dirname(f)) && fs.lstatSync(path.dirname(f)).isSymbolicLink()) throw new Error('evidence/ sembolik baglanti olamaz');
  fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(tmp, JSON.stringify(obj, null, 2) + '\n'); fs.renameSync(tmp, f); return f;
}

// Taslagi degerlendirir (durum: drafted). Basari -> gate (cagirana birakilir); hata -> drafted.
async function evaluateDraft(dir, { timeoutMs = MAX_TIMEOUT_MS, now = () => new Date(), prodSkillsDir = null } = {}) {
  const name = path.basename(dir); const st = L.read(dir);
  if (st.state !== 'drafted') throw new Error(`Degerlendirme yalniz 'drafted' durumunda baslar (simdi: ${st.state})`);
  const limit = Math.max(1, Math.min(Number(timeoutMs) || MAX_TIMEOUT_MS, MAX_TIMEOUT_MS));
  const prodDir = prodSkillsDir || require('./draft-v2').PROD_SKILLS();
  const prodBefore = fs.existsSync(prodDir) ? hashTree(prodDir, null) : null; const draftBefore = hashTree(dir);
  L.transition(dir, 'sandboxed', { now: now(), note: 'Static scan + worker_threads sandbox' });
  const schema = V2.validateDraft(dir); const scan = staticScan(dir);
  let refs = [], cases = [];
  try { ({ refs, cases } = loadCases(dir)); } catch (e) { scan.issues.push({ file: 'fixtures/evals', rule: 'unreadable' }); scan.ok = false; }
  let run = { skipped: true, reason: 'static scan or schema failed; handler not executed', results: [], violations: [], toolCalls: [], timeout: false, duration_ms: 0 };
  if (schema.ok && scan.ok && cases.length) run = await runWorker(dir, cases, limit);
  const draftAfter = hashTree(dir); const prodAfter = prodBefore == null ? null : hashTree(prodDir, null);
  const violations = [...scan.issues.map(i => `${i.rule} (${i.file})`), ...(run.violations || []), ...(run.error && !run.timeout ? ['error: ' + run.error] : [])];
  const evalPass = !run.skipped && (run.results || []).length === cases.length && (run.results || []).every(r => r.pass);
  const assertions = { no_tool_calls: (run.toolCalls || []).length === 0, no_write_outside_sandbox: draftBefore === draftAfter && prodBefore === prodAfter, draft_files_unchanged: draftBefore === draftAfter, production_skills_unchanged: prodBefore === prodAfter, network_available: false, executed_in: run.skipped ? 'not-executed' : 'worker_threads', env_vars_exposed: 0 };
  const pass = schema.ok && scan.ok && evalPass && !run.timeout && !run.error && violations.length === 0 && assertions.no_tool_calls && assertions.no_write_outside_sandbox;
  const handlerSha = sha(fs.readFileSync(path.join(dir, 'handler.js')));
  const result = { schema: 'mergen.skill-factory.evaluation/1', name, timestamp: L.stamp(now()), pass, timeout: !!run.timeout, timeout_limit_ms: limit, duration_ms: run.duration_ms || 0,
    schema_result: { ok: schema.ok, errors: schema.errors }, static_scan: scan, fixtures: refs, evals: run.results || [], violations, assertions, handler_sha256: handlerSha, draft_sha256: draftBefore, factory_version: L.FACTORY_VERSION };
  writeEvidence(dir, 'evaluation-result.json', result);
  const summary = { pass, timeout: result.timeout, violations: violations.length, at: result.timestamp, handler_sha256: handlerSha };
  L.transition(dir, 'evaluated', { now: now(), note: pass ? 'Evaluation passed' : 'Evaluation failed (fail-closed)', patch: { evaluation: summary } });
  if (!pass) L.transition(dir, 'drafted', { now: now(), note: 'Back to drafted after failed evaluation' });
  try { require('../../core/db').audit('skill-factory', 'skill-factory:evaluate', `${name} pass=${pass} timeout=${result.timeout} violations=${violations.length}`, pass); } catch (e) {}
  return result;
}

module.exports = { evaluateDraft, staticScan, hashTree, writeEvidence, runWorker, STATIC_RULES, MAX_TIMEOUT_MS, WORKER };
