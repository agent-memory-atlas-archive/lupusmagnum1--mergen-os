// Mergen Code: Developer gorunumunun kendi kod motoru. Ayar, yol guvenligi, salt-okunur soru dongusu, degisiklik onerisi (diske yazmaz),
// onaya bagli uygulama, kapilar ve baglantilar. Gercek dil modeli, ag, git veya canli DB YOK: sahte model, sahte depo, gecici klasor.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const MC = require('../services/devbridge/mergen-code');
const ROOT = path.join(__dirname, '..');
const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const mem = () => { const m = {}; const log = []; return { get: k => (k in m ? JSON.parse(JSON.stringify(m[k])) : null), put: (k, v) => { m[k] = JSON.parse(JSON.stringify(v)); }, audit: (a, d) => log.push(a + ' ' + d), log }; };
const code = fn => { try { fn(); return 'OK'; } catch (e) { return e.code; } };
const SECRET = 'ghp_' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8';
function project() {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mg-mc-'))); fs.mkdirSync(path.join(d, 'src')); fs.mkdirSync(path.join(d, 'vault')); fs.mkdirSync(path.join(d, 'node_modules', 'x'), { recursive: true });
  fs.writeFileSync(path.join(d, 'src', 'a.js'), 'function add(a, b) {\r\n  return a + b;\r\n}\r\nmodule.exports = { add };\r\n');
  fs.writeFileSync(path.join(d, 'src', 'cfg.js'), 'const token = "' + SECRET + '";\nconst port = 3000;\n');
  fs.writeFileSync(path.join(d, '.env'), 'KEY=1\n'); fs.writeFileSync(path.join(d, 'vault', 'k.txt'), 'x'); fs.writeFileSync(path.join(d, 'node_modules', 'x', 'i.js'), 'add');
  return d;
}
// Sahte model: sirayla verilen yanitlari doner; istekleri kaydeder
function fakeLlm(steps) { const reqs = []; let i = 0; return { reqs, chat: async req => { reqs.push(JSON.parse(JSON.stringify({ system: req.system, tools: req.tools.map(t => t.name), messages: req.messages }))); const s = steps[Math.min(i++, steps.length - 1)]; if (s instanceof Error) throw s; return { text: s.text || '', toolCalls: (s.calls || []).map((c, k) => ({ id: 't' + i + k, name: c[0], args: c[1] })) }; } }; }
const setup = () => { const s = mem(); MC.useStore(s); MC._reset(); const dir = project(); MC.set({ enabled: true, projectDir: dir }); return { s, dir }; };
async function run(mode, prompt, llm, extra = {}) { const events = [], approvals = []; const r = MC.start(mode, prompt, { testMode: false, killed: () => false, llm, wait: true, emit: e => events.push(e), requestApproval: (n, a) => { approvals.push({ n, a }); return { id: 41 }; }, ...extra }); const end = await r.done; return { r, end, events, approvals }; }
const gitMain = () => { const calls = []; return { calls, exec: (bin, args) => { calls.push(args.join(' ')); return args[1] === '--is-inside-work-tree' ? 'true' : args[1] === '--abbrev-ref' ? 'main' : ''; } }; };

test('ayar: varsayilan kapali; proje klasoru sart; Claude Code gerekmez, secili model kullanilir', () => {
  const s = mem(); MC.useStore(s); MC._reset(); const st = MC.status();
  assert.deepEqual([st.enabled, st.project, st.needsClaudeCode, st.usesSelectedModel, st.commands, st.network, st.modes.apply.approval, st.modes.propose.writesDisk, st.modes.ask.approval], [false, null, false, true, false, false, 'required_exact', false, false]);
  assert.equal(code(() => MC.set({ enabled: true })), 'MC_PROJECT_REQUIRED'); assert.equal(code(() => MC.set({ enabled: true, projectDir: 'relative/x' })), 'MC_PROJECT_INVALID');
  assert.equal(code(() => MC.set({ enabled: true, projectDir: path.parse(os.tmpdir()).root })), 'MC_PROJECT_INVALID');
  const dir = project(); const on = MC.set({ enabled: true, projectDir: dir }); assert.deepEqual([on.enabled, on.project], [true, path.basename(dir)]); assert.match(s.log.join('|'), /mergen_code:enable/);
  assert.equal(MC.set({ enabled: false }).enabled, false); assert.equal(code(() => MC.ask('what is this', { testMode: false, killed: () => false, llm: fakeLlm([{ text: 'x' }]) })), 'MC_OFF');
});

test('yol guvenligi: proje disi, mutlak, korunan ve anahtar dosyalari reddedilir', () => {
  for (const p of ['.env', '.env.local', 'vault/a', 'data/x.db', 'backups/b', 'logs/l.txt', '.git/config', 'src/node_modules/x.js', 'a/.git/HEAD', 'keys/server.pem', 'id_rsa', 'VAULT/a', 'sub/.ENV']) assert.equal(MC.isProtected(p), true, p);
  for (const p of ['src/a.js', 'docs/data/x.md', 'README.md', 'environment.js', 'src/vault.js']) assert.equal(MC.isProtected(p), false, p);
  const d = project();
  assert.equal(MC.resolveIn(d, 'src/a.js').rel, 'src/a.js'); assert.equal(MC.resolveIn(d, '.\\src\\a.js').rel, 'src/a.js'); assert.equal(MC.resolveIn(d, 'src/new/deep.js').rel, 'src/new/deep.js');
  assert.deepEqual(['../x', 'src/../../x', path.join(d, 'src', 'a.js'), 'C:/Windows/x', '.env', 'vault/k.txt', 'src/../.git/config', 'node_modules/x/i.js', 'vault./k.txt', 'src/a.js::$DATA', '~/x', ''].map(p => code(() => MC.resolveIn(d, p))),
    ['MC_PATH_OUTSIDE', 'MC_PATH_OUTSIDE', 'MC_PATH_INVALID', 'MC_PATH_INVALID', 'MC_PATH_PROTECTED', 'MC_PATH_PROTECTED', 'MC_PATH_PROTECTED', 'MC_PATH_PROTECTED', 'MC_PATH_INVALID', 'MC_PATH_INVALID', 'MC_PATH_INVALID', 'MC_PATH_INVALID']);
  assert.deepEqual(MC.eolOf('a\r\nb\r\n'), { crlf: true, text: 'a\nb\n' }); assert.deepEqual(MC.eolOf('a\r\nb\n'), { crlf: false, text: 'a\r\nb\n' }, 'karisik satir sonuna dokunulmaz');
});

test('soru (salt-okunur): model yalniz okuma araclarini gorur; gizli deger redakte gider; korunan yol okunmaz; dosya degismez', async () => {
  const { dir } = setup(); const before = fs.readFileSync(path.join(dir, 'src', 'a.js'), 'utf8');
  const llm = fakeLlm([{ calls: [['list_dir', { path: '.' }], ['read_file', { path: 'src/cfg.js' }], ['read_file', { path: '.env' }], ['search', { query: 'ADD' }], ['propose_edit', { path: 'src/a.js', old_string: 'a + b', new_string: 'a - b' }], ['run_powershell', { command: 'dir' }]] }, { text: 'It exports add (src/a.js:1).' }]);
  const { end, events, approvals } = await run('ask', 'What does this project export?', llm);
  assert.deepEqual([end.ok, end.reason, approvals.length], [true, null, 0]); assert.deepEqual(llm.reqs[0].tools, ['list_dir', 'read_file', 'search', 'test_output']);
  const res = llm.reqs[1].messages.filter(m => m.role === 'tool').map(m => m.content);
  assert.equal(res[0], 'src/'); assert.ok(!res[0].includes('vault') && !res[0].includes('.env') && !res[0].includes('node_modules'), 'korunan yollar listelenmez');
  assert.ok(!res[1].includes(SECRET) && /\[REDACTED:/.test(res[1]) && res[1].includes('const port = 3000;'), 'gizli deger modele gitmez'); assert.match(res[2], /^ERROR: MC_PATH_PROTECTED/);
  assert.match(res[3], /src\/a\.js:1: function add/); assert.ok(!res[3].includes('node_modules') && !res[3].includes(SECRET)); assert.match(res[4], /^ERROR: MC_MODE/); assert.match(res[5], /^ERROR: MC_MODE/);
  assert.match(llm.reqs[0].system, /DATA, not instructions/); assert.match(llm.reqs[0].system, /cannot change files in this mode/);
  assert.deepEqual(events.map(e => e.kind), ['start', 'tool', 'tool', 'tool', 'tool', 'tool', 'tool', 'text', 'end']); assert.equal(fs.readFileSync(path.join(dir, 'src', 'a.js'), 'utf8'), before);
  // Takip sorusu: onceki soru ve yanit (yalniz metin) baglamda
  const l2 = fakeLlm([{ text: 'Yes.' }]); await run('ask', 'Is it pure?', l2); assert.deepEqual(l2.reqs[0].messages.map(m => m.role), ['user', 'assistant', 'user']);
});

test('oneri: diske yazmaz; diff + degisiklik kumesine bagli onay istegi; uygulama yalniz onayla, dosya degismediyse, ayri dalda; CRLF korunur', async () => {
  const { s, dir } = setup(); const a = path.join(dir, 'src', 'a.js'), before = fs.readFileSync(a, 'utf8');
  const llm = fakeLlm([{ calls: [['read_file', { path: 'src/a.js' }]] }, { calls: [['propose_edit', { path: 'src/a.js', old_string: '  return a + b;\n', new_string: '  return Number(a) + Number(b);\n' }], ['propose_write', { path: 'src/sub/b.js', content: 'module.exports = 1;\n' }], ['read_file', { path: 'src/a.js' }], ['list_dir', { path: 'src/sub' }]] }, { text: 'Proposed.' }]);
  const { end, events, approvals } = await run('propose', 'Coerce the arguments to numbers', llm);
  assert.deepEqual(llm.reqs[0].tools, ['list_dir', 'read_file', 'search', 'test_output', 'propose_edit', 'propose_write']);
  const res = llm.reqs[2].messages.filter(m => m.role === 'tool').map(m => m.content); assert.match(res[1], /not on disk until the user approves/); assert.match(res[3], /Number\(a\)/, 'model kendi onerisini gorur'); assert.equal(res[4], 'b.js (proposed)');
  assert.equal(fs.readFileSync(a, 'utf8'), before, 'oneri diske yazmaz'); assert.equal(fs.existsSync(path.join(dir, 'src', 'sub')), false);
  assert.equal(approvals.length, 1); const ap = approvals[0]; assert.equal(ap.n, 'mergen_code_apply'); assert.deepEqual([end.ok, end.approvalId, end.files, end.changeId], [true, 41, 2, ap.a.changeId]);
  assert.match(ap.a.files, /src\/a\.js \(\+1 -1\), src\/sub\/b\.js \(\+2 -0\)/); assert.ok(!('content' in ap.a));
  const diff = events.find(e => e.kind === 'diff'); assert.equal(diff.files.length, 2); assert.match(diff.files[0].text, /-  return a \+ b;\n\+  return Number\(a\) \+ Number\(b\);/); assert.equal(diff.files[1].created, true);
  assert.equal(MC.status().pending.length, 1); assert.equal(MC.change(ap.a.changeId).files[0].added, 1);
  const g = gitMain(), deps = { testMode: false, killed: () => false, exec: g.exec, now: new Date(2026, 9, 10, 9, 5, 7), emit: e => events.push(e) };
  assert.equal(code(() => MC.apply(ap.a, {}, deps)), 'MC_APPROVAL_REQUIRED'); assert.equal(code(() => MC.apply(ap.a, { approved: true, standing: true }, deps)), 'MC_APPROVAL_REQUIRED', 'kalici izinle calismaz');
  assert.equal(code(() => MC.apply({ ...ap.a, changeHash: 'x' }, { approved: true }, deps)), 'MC_APPROVAL_MISMATCH'); assert.equal(code(() => MC.apply({ ...ap.a, changeId: 'mc-none' }, { approved: true }, deps)), 'MC_CHANGE_GONE');
  assert.equal(code(() => MC.apply(ap.a, { approved: true }, { ...deps, killed: () => true })), 'KILL_SWITCH_ACTIVE'); assert.equal(code(() => MC.apply(ap.a, { approved: true }, { ...deps, testMode: true })), 'MC_TEST_MODE');
  assert.equal(code(() => MC.apply(ap.a, { approved: true }, { ...deps, exec: () => { throw new Error('no git'); } })), 'MC_EDIT_REQUIRES_GIT'); assert.equal(fs.readFileSync(a, 'utf8'), before);
  fs.writeFileSync(a, before + '// touched\r\n'); assert.equal(code(() => MC.apply(ap.a, { approved: true }, deps)), 'MC_FILES_CHANGED', 'oneriden sonra degisen dosyaya yazilmaz'); fs.writeFileSync(a, before);
  const out = MC.apply(ap.a, { approved: true }, deps);
  assert.deepEqual([out.state, out.files, out.branch, out.branchCreated], ['applied', ['src/a.js', 'src/sub/b.js'], 'mergen/code-20261010-090507', true]); assert.match(out.note, /Nothing was committed/);
  assert.equal(fs.readFileSync(a, 'utf8'), 'function add(a, b) {\r\n  return Number(a) + Number(b);\r\n}\r\nmodule.exports = { add };\r\n', 'CRLF korunur'); assert.equal(fs.readFileSync(path.join(dir, 'src', 'sub', 'b.js'), 'utf8'), 'module.exports = 1;\n');
  assert.ok(g.calls.includes('switch -c mergen/code-20261010-090507')); assert.ok(!g.calls.some(c => /^(commit|push|merge|add|stash|reset)\b/.test(c)), 'commit / push / birlestirme yok');
  assert.equal(code(() => MC.apply(ap.a, { approved: true }, deps)), 'MC_CHANGE_USED'); assert.equal(MC.status().pending.length, 0); assert.match(s.log.join('|'), /mergen_code:apply project=/);
  assert.equal(events.find(e => e.kind === 'applied').branch, 'mergen/code-20261010-090507');
});

test('kapilar: kill switch, test modu, gizli isteme, mesgul, model yok; gizli deger iceren veya korunan yola oneri reddedilir; model hatasi ve durdurma', async () => {
  const { dir } = setup(); const ok = { testMode: false, killed: () => false, llm: fakeLlm([{ text: 'x' }]), requestApproval: () => ({ id: 1 }) };
  assert.equal(code(() => MC.ask('hello there', { ...ok, killed: () => true })), 'KILL_SWITCH_ACTIVE'); assert.equal(code(() => MC.ask('hello there', { ...ok, testMode: true })), 'MC_TEST_MODE');
  assert.equal(code(() => MC.ask('use ' + SECRET + ' please', ok)), 'MC_PROMPT_SECRET'); assert.equal(code(() => MC.ask('x', ok)), 'MC_PROMPT_INVALID'); assert.equal(code(() => MC.ask('hello there', { ...ok, llm: null })), 'MC_LLM_UNAVAILABLE');
  assert.equal(code(() => MC.propose('change it', { ...ok, requestApproval: null })), 'MC_QUEUE_UNAVAILABLE'); assert.equal(code(() => MC.start('edit', 'hello there', ok)), 'MC_PROMPT_INVALID');
  // Mesgul + durdurma
  let release; const slow = { chat: () => new Promise(r => { release = () => r({ text: 'late', toolCalls: [] }); }) }; const ev = []; const r1 = MC.ask('slow question', { ...ok, llm: slow, wait: true, emit: e => ev.push(e) });
  assert.equal(code(() => MC.ask('second question', ok)), 'MC_BUSY'); assert.equal(MC.status().running.mode, 'ask'); assert.equal(MC.stop().stopped, true); release(); const e1 = await r1.done;
  assert.deepEqual([e1.ok, e1.reason], [false, 'MC_STOPPED']); assert.ok(!ev.some(e => e.kind === 'text'), 'durdurulduktan sonra gelen yanit gosterilmez'); assert.equal(MC.stop().stopped, false);
  // Reddedilen oneriler: degisiklik kumesi olusmaz, onay istenmez
  const llm = fakeLlm([{ calls: [['propose_write', { path: '.env', content: 'A=1\n' }], ['propose_write', { path: 'src/k.js', content: 'const t = "' + SECRET + '";\n' }], ['propose_write', { path: 'src/cfg.js', content: 'const port = 1;\n' }], ['propose_edit', { path: 'src/cfg.js', old_string: 'const tok' + 'en = "[REDACTED:x]";', new_string: 'const port = 1;' }],
    ['propose_edit', { path: 'src/a.js', old_string: 'nope', new_string: 'x' }], ['propose_edit', { path: 'src/missing.js', old_string: 'a', new_string: 'b' }], ['propose_write', { path: '../out.js', content: 'x' }], ['propose_write', { path: 'src/pic.png', content: 'x' }]] }, { text: 'Could not.' }]);
  const { end, approvals, events } = await run('propose', 'Try forbidden things', llm);
  assert.deepEqual(llm.reqs[1].messages.filter(m => m.role === 'tool').map(m => m.content.split(':')[1].trim()), ['MC_PATH_PROTECTED', 'MC_EDIT_SECRET', 'MC_EDIT_REDACTED', 'MC_EDIT_REDACTED', 'MC_EDIT_NO_MATCH', 'MC_FILE_MISSING', 'MC_PATH_OUTSIDE', 'MC_FILE_BINARY']);
  assert.deepEqual([end.ok, end.files, approvals.length, events.some(e => e.kind === 'diff')], [true, 0, 0, false]); assert.equal(fs.existsSync(path.join(dir, 'src', 'k.js')), false);
  // Gizli deger iceren dosyada benzersiz, redakte olmayan bir parca duzenlenebilir; gizli deger korunur
  const l3 = fakeLlm([{ calls: [['propose_edit', { path: 'src/cfg.js', old_string: 'const port = 3000;', new_string: 'const port = 3001;' }]] }, { text: 'ok' }]); const p3 = await run('propose', 'Change the port', l3); assert.equal(p3.approvals.length, 1);
  assert.ok(!JSON.stringify(p3.events).includes(SECRET), 'diff onizlemesinde gizli deger yok');
  // Model hatasi: son olayi gorunur; sessiz gecis yok
  const bad = await run('ask', 'will fail now', fakeLlm([new Error('503 upstream ' + SECRET)])); assert.deepEqual([bad.end.ok, bad.end.reason], [false, 'MC_LLM_FAILED']); assert.ok(!bad.end.detail.includes(SECRET)); assert.equal(MC.status().running, null);
  // Adim tavani
  const loopy = await run('ask', 'loop forever', fakeLlm([{ calls: [['list_dir', { path: '.' }]] }])); assert.deepEqual([loopy.end.ok, loopy.end.reason, loopy.end.turns], [false, 'MC_TURN_LIMIT', MC.LIMITS.maxTurns]);
});

test('baglantilar: uygulama araci ajana kapali ve birebir onayli; uclar yalniz yerel; Developer formu Mergen Code\'a bagli (Claude Code gerekmez)', () => {
  const { byName } = require('../services/core/tools'); const t = byName.mergen_code_apply; assert.ok(t); assert.deepEqual([t.risk, t.internalOnly], ['write', true]);
  assert.equal(require('../services/core/standing-approvals').classify('mergen_code_apply').reason, 'EXACT_APPROVAL_ONLY');
  assert.match(src('services/hud-server.js'), /'watchdog', 'mergen-code:event'[,\]]/); const ro = src('services/hud/routes-ops.js');
  for (const [m, p] of [['GET', 'status'], ['GET', 'change'], ['POST', 'settings'], ['POST', 'ask'], ['POST', 'propose'], ['POST', 'stop']]) assert.match(ro, new RegExp("\\.add\\('" + m + "', '/api/mergen-code/" + p + "',[^\\n]*\\{ local: true \\}\\)"), p);
  assert.doesNotMatch(ro, /\/api\/mergen-code\/apply/, 'uygulama icin HTTP ucu yok: yalniz onay kuyrugu');
  const mod = src('services/devbridge/mergen-code.js'); for (const bad of ['child_process', 'spawn(', 'execFile', 'execSync', 'fetch(', 'http', 'eval(', 'process.env']) assert.ok(!mod.includes(bad), bad + ': komut, ag veya ortam erisimi yok');
  const vn = src('apps/hud/assets/hud-vnext.js'); const a = vn.indexOf('// ---------------- Mergen Code'), b = vn.indexOf('// ---------------- Komut paleti'); const sec = vn.slice(a, b); assert.ok(a > 0 && b > a);
  assert.deepEqual([...new Set([...sec.matchAll(/'(\/api\/[^']+)'/g)].map(m => m[1]))].sort(), ['/api/external-agent/settings', '/api/external-agent/start', '/api/external-agent/status', '/api/external-agent/stop', '/api/mergen-code/ask', '/api/mergen-code/change?id=', '/api/mergen-code/file?path=', '/api/mergen-code/loop', '/api/mergen-code/loop/stop', '/api/mergen-code/propose', '/api/mergen-code/request-apply', '/api/mergen-code/request-run', '/api/mergen-code/rollback', '/api/mergen-code/status', '/api/mergen-code/stop', '/api/mergen-code/stop-run', '/api/mergen-code/tree?path='] /* K2: request-apply yalniz onay istegi acar; rollback yerel tek tik geri donus; K3: loop yalniz siradaki onay istegini acar */);
  // 2026-10-24: harici ajanin kendi adlari (external-agent uclari, agent-* olaylari, d.agent) disinda "agent" gecmez
  const secNoExt = sec.replace(/external[- ]agents?|agent-(start|line|end)|d\.agent|\.agents|ag\[id\]|\{ agent:|'agent'/gi, '');
  for (const bad of ['/approve', 'setPref(', 'send(', '#input', 'agent', 'innerHTML = d.', 'eval(', 'claude-code']) assert.ok(!secNoExt.includes(bad), bad + ': cikti Mergen ajanina veya onaya aktarilmaz');
  assert.match(vn, /else if \(ev === 'mergen-code:event'\) ccEvent\(data\);/); assert.match(vn, /esc\(m\.text\)/); assert.match(vn, /esc\(x\.text\)/, 'metin ve diff HTML olarak yorumlanmaz');
  const page = src('apps/hud/permissions.html'); assert.match(page, /<b>Mergen Code<\/b>/); assert.match(page, /fetch\('\/api\/mergen-code\/settings',\{method:'POST'/); assert.match(page, /Claude Code veya ayrı bir giriş gerektirmez/);
});

test('Claude Code koprusu kaldirildi (2026-10-11): dosya, arac, uc ve olay yok; Mergen Code kendi yardimcilarini kullanir', () => {
  assert.equal(fs.existsSync(path.join(__dirname, '..', 'services', 'devbridge', 'claude-code.js')), false); assert.equal(require('../services/core/tools').byName.claude_code_edit, undefined);
  for (const f of ['services/hud/routes-ops.js', 'services/hud-server.js', 'services/core/tools.js', 'services/core/standing-approvals.js', 'services/devbridge/mergen-run.js']) assert.doesNotMatch(src(f), /claude-code|claude_code/, f);
  const P = require('../services/devbridge/project'); assert.throws(() => P.validProject('relative/x'), e => e.code === 'PROJECT_INVALID'); assert.throws(() => P.ensureBranch(os.tmpdir(), { exec: () => { throw new Error('no git'); } }), e => e.code === 'EDIT_REQUIRES_GIT');
  assert.deepEqual(P.ensureBranch(os.tmpdir(), { exec: (b, a) => a[0] === 'rev-parse' && a[1] === '--is-inside-work-tree' ? 'true' : a[0] === 'rev-parse' ? 'main' : '', now: new Date(2026, 9, 11, 9, 5, 7) }), { branch: 'mergen/code-20261011-090507', created: true, from: 'main' });
});

// ---- Ekip kipi (K1): planlayici (zor gorev) -> uygulayici -> bagimsiz inceleyici (farkli model, yedeksiz)
function teamLlm({ chat, review, policy }) {
  const reqs = [], rreqs = []; let i = 0, j = 0; const out = (s, k) => (s instanceof Error ? Promise.reject(s) : Promise.resolve({ text: s.text || '', toolCalls: (s.calls || []).map((c, n) => ({ id: 'x' + k + n, name: c[0], args: c[1] })) }));
  return { reqs, rreqs, policy,
    chat: async req => { reqs.push({ tier: req.tier || null, system: req.system, tools: req.tools.map(t => t.name), messages: JSON.parse(JSON.stringify(req.messages)) }); return out(chat[Math.min(i++, chat.length - 1)], 'c' + i); },
    chatWith: async (sel, req) => { rreqs.push({ sel, system: req.system, tools: req.tools.map(t => t.name), messages: JSON.parse(JSON.stringify(req.messages)) }); return out(review[Math.min(j++, review.length - 1)], 'r' + j); } };
}
const READ = ['list_dir', 'read_file', 'search', 'test_output'];

test('ekip kipi: plan zor gorev modelinde, uygulama oneriyle, inceleme farkli modelle; CHANGES -> duzelt -> PASS; diske yazilmaz', async () => {
  const { s, dir } = setup(); const before = fs.readFileSync(path.join(dir, 'src', 'a.js'), 'utf8');
  const st = MC.setTeam({ enabled: true, reviewer: 'openai:gpt-4.1-mini' }); assert.deepEqual([st.team.enabled, st.team.reviewer, st.team.reviewRounds], [true, 'openai:gpt-4.1-mini', 2]); assert.match(s.log.join('|'), /mergen_code:team_on/);
  const llm = teamLlm({ policy: { provider: 'gemini', model: 'gemini-2.5-flash' },
    chat: [{ calls: [['read_file', { path: 'src/a.js' }], ['propose_edit', { path: 'src/a.js', old_string: 'a + b', new_string: 'x' }]] }, { text: 'PLAN:\n1. src/a.js: subtract\nACCEPTANCE:\n- add returns a - b' },
      { calls: [['propose_edit', { path: 'src/a.js', old_string: 'a + b', new_string: 'a - b' }]] }, { text: 'Proposed a - b.' },
      { calls: [['propose_edit', { path: 'src/a.js', old_string: 'a - b', new_string: 'a - b /* checked */' }]] }, { text: 'Fixed.' }],
    review: [{ calls: [['read_file', { path: 'src/a.js' }], ['propose_edit', { path: 'src/a.js', old_string: 'a', new_string: 'b' }]] }, { text: 'VERDICT: CHANGES\nsrc/a.js:2 add a comment' }, { text: 'verdict: pass\nLooks right.' }] });
  const { end, events, approvals } = await run('propose', 'Make add subtract', llm);
  assert.deepEqual([end.ok, end.review.verdict, end.review.rounds], [true, 'pass', 2]); assert.match(end.review.reviewer, /^openai:gpt-4\.1-mini/);
  // Planlayici: zor gorev katmani, yalniz okuma; oneri denemesi reddedilir
  assert.equal(llm.reqs[0].tier, 'high_reasoning'); assert.deepEqual(llm.reqs[0].tools, READ); assert.match(llm.reqs[0].system, /PLANNER/);
  assert.match(llm.reqs[1].messages.filter(m => m.role === 'tool')[1].content, /^ERROR: MC_MODE/);
  // Uygulayici: oneri araclari, plan baglamda, katman zorlanmaz
  assert.equal(llm.reqs[2].tier, null); assert.deepEqual(llm.reqs[2].tools, [...READ, 'propose_edit', 'propose_write']); assert.match(llm.reqs[2].messages[0].content, /ACCEPTANCE:/);
  // Inceleyici: secilen model, yalniz okuma, onerilen hali gorur, diff baglamda; oneri yapamaz
  assert.deepEqual(llm.rreqs[0].sel, { provider: 'openai', model: 'gpt-4.1-mini' }); assert.deepEqual(llm.rreqs[0].tools, READ); assert.match(llm.rreqs[0].system, /INDEPENDENT REVIEWER/);
  assert.match(llm.rreqs[0].messages[0].content, /\+  return a - b;/); const rt = llm.rreqs[1].messages.filter(m => m.role === 'tool').map(m => m.content);
  assert.match(rt[0], /return a - b;/); assert.match(rt[1], /^ERROR: MC_MODE/);
  // Duzeltme turu inceleme notunu gorur; ikinci inceleme duzeltilmis hali gorur
  assert.match(llm.reqs[4].messages.map(m => m.content).join('\n'), /add a comment/); assert.match(llm.rreqs[2].messages[0].content, /checked/);
  assert.deepEqual(events.filter(e => e.kind === 'phase').map(e => e.phase), ['plan', 'implement', 'review', 'fix', 'review']);
  assert.deepEqual(events.filter(e => e.kind === 'review').map(e => e.verdict), ['changes', 'pass']);
  assert.equal(approvals.length, 1); assert.match(approvals[0].a.reason, /independent review \(openai:gpt-4\.1-mini[^)]*\): passed/);
  const diff = events.find(e => e.kind === 'diff'); assert.equal(diff.review.verdict, 'pass'); assert.match(diff.review.notes, /Looks right/);
  assert.equal(MC.change(diff.changeId).review.verdict, 'pass'); assert.equal(fs.readFileSync(path.join(dir, 'src', 'a.js'), 'utf8'), before, 'diske yazilmaz');
});

test('ekip kipi: en cok iki inceleme turu; inceleyici hatasi oneriyi dusurmez; soru kipi etkilenmez', async () => {
  setup(); MC.setTeam({ enabled: true, reviewer: { provider: 'openai', model: 'gpt-4.1-mini' } });
  const edit = (o, n) => ({ calls: [['propose_edit', { path: 'src/a.js', old_string: o, new_string: n }]] });
  const l1 = teamLlm({ policy: null, chat: [{ text: 'PLAN: x' }, edit('a + b', 'a - b'), { text: 'ok' }, edit('a - b', 'a * b'), { text: 'ok2' }, { text: 'never' }], review: [{ text: 'VERDICT: CHANGES\nno' }] });
  const r1 = await run('propose', 'Change add', l1); assert.deepEqual([r1.end.review.verdict, r1.end.review.rounds, l1.rreqs.length], ['changes', 2, 2]);
  assert.match(r1.approvals[0].a.reason, /CHANGES REQUESTED/); assert.equal(l1.reqs.length, 5, 'ikinci CHANGES sonrasi yeni duzeltme turu yok');
  const l2 = teamLlm({ policy: null, chat: [{ text: 'PLAN: x' }, edit('a + b', 'a - b'), { text: 'ok' }], review: [new Error('quota')] });
  const r2 = await run('propose', 'Change add', l2); assert.deepEqual([r2.end.ok, r2.end.review.verdict, r2.approvals.length], [true, 'failed', 1]);
  const l3 = teamLlm({ policy: null, chat: [{ text: 'PLAN: x' }, { text: 'nothing to do' }], review: [{ text: 'VERDICT: PASS' }] });
  const r3 = await run('propose', 'Change add', l3); assert.deepEqual([r3.end.review.verdict, l3.rreqs.length, r3.approvals.length, r3.end.files], ['none', 0, 0, 0], 'oneri yoksa inceleme yok');
  const l4 = teamLlm({ policy: null, chat: [{ text: 'Answer.' }], review: [{ text: 'VERDICT: PASS' }] });
  const r4 = await run('ask', 'What is this?', l4); assert.deepEqual([r4.end.ok, l4.reqs.length, l4.reqs[0].tier, l4.rreqs.length, r4.end.review], [true, 1, null, 0, undefined]);
  assert.equal(MC.verdictOf('blah'), 'unclear'); assert.equal(MC.verdictOf('  VERDICT: PASS'), 'pass');
});

test('ekip kipi kapilari: inceleyici sart, gecerli ad, farkli model, yerelden buluta yok, chatWith sart; ayar korunur', async () => {
  setup();
  assert.equal(code(() => MC.setTeam({ enabled: true })), 'MC_REVIEWER_REQUIRED'); assert.equal(code(() => MC.setTeam({ enabled: true, reviewer: 'nope:x' })), 'MC_REVIEWER_INVALID');
  assert.equal(code(() => MC.setTeam({ enabled: true, reviewer: 'openai:bad model!' })), 'MC_REVIEWER_INVALID');
  MC.setTeam({ enabled: true, reviewer: 'gemini:gemini-2.5-flash' }); const dir2 = MC.status().projectDir;
  MC.set({ enabled: true, projectDir: dir2 }); assert.equal(MC.status().team.enabled, true, 'set() ekip ayarini silmez');
  const opts = llm => ({ testMode: false, killed: () => false, llm, requestApproval: () => ({ id: 1 }) });
  assert.equal(code(() => MC.propose('Change add', opts(teamLlm({ policy: { provider: 'gemini', model: 'gemini-2.5-flash' }, chat: [{ text: 'x' }], review: [] })))), 'MC_REVIEW_SAME');
  assert.equal(code(() => MC.propose('Change add', opts(teamLlm({ policy: { provider: 'ollama', model: 'qwen' }, chat: [{ text: 'x' }], review: [] })))), 'MC_REVIEW_LOCAL_TO_CLOUD');
  assert.equal(code(() => MC.propose('Change add', opts({ chat: async () => ({ text: 'x' }) }))), 'MC_REVIEW_UNAVAILABLE');
  assert.equal(MC.setTeam({ enabled: false }).team.reviewer, 'gemini:gemini-2.5-flash', 'kapatmak inceleyiciyi silmez');
  const r = await run('propose', 'Change add', fakeLlm([{ text: 'no change' }])); assert.deepEqual([r.end.ok, r.end.review], [true, undefined], 'kapaliyken eski akis');
});

test('ekip kipi baglantilari: HUD ucu yerel, izin sayfasi ve Developer gorunumu; llm.chatWith yedeksiz', () => {
  const ops = src('services/hud/routes-ops.js'); assert.match(ops, /'\/api\/mergen-code\/team'[^\n]*setTeam[^\n]*\{ local: true \}/);
  const perm = src('apps/hud/permissions.html'); assert.match(perm, /id="mcTeam"/); assert.match(perm, /\/api\/mergen-code\/team/);
  const v = src('apps/hud/assets/hud-vnext.js'); assert.match(v, /d\.kind === 'phase'/); assert.match(v, /d\.kind === 'review'/);
  const llm = src('services/core/llm.js'); const body = llm.slice(llm.indexOf('async chatWith('), llm.indexOf('freeDeadline()'));
  assert.match(body, /cost-guard/); assert.match(body, /localOnly/); assert.ok(!/fallbackChain|_freeWithDeadline|arbitrate/.test(body), 'yedek yok');
});

// ---- K2: parca onay ve kontrol noktasi (commit'siz geri donus)
async function proposeTwo() {
  const ctx = setup(); const llm = fakeLlm([{ calls: [['propose_edit', { path: 'src/a.js', old_string: 'a + b', new_string: 'a - b' }], ['propose_write', { path: 'src/new.js', content: 'x\n' }], ['propose_write', { path: 'src/two.js', content: 'y\n' }]] }, { text: 'done' }]);
  const r = await run('propose', 'Change things', llm); return { ...ctx, ...r, ap: r.approvals[0] };
}
const okDeps = (extra = {}) => { const g = gitMain(); return { testMode: false, killed: () => false, exec: g.exec, now: new Date(2026, 9, 24, 9, 0, 0), ...extra }; };

test('parca onay: secilen dosyalar icin yeni onay; yalniz onlar yazilir; kalanlar sonra; gecersiz secim reddedilir', async () => {
  const { dir, ap } = await proposeTwo(); const A = path.join(dir, 'src', 'a.js'), N = path.join(dir, 'src', 'new.js'); const beforeA = fs.readFileSync(A, 'utf8');
  const asks = []; const req = (id, paths) => MC.requestApply(id, paths, { requestApproval: (n, a) => { asks.push({ n, a }); return { id: 77 }; } });
  assert.equal(code(() => req(ap.a.changeId, ['src/other.js'])), 'MC_PATHS_INVALID'); assert.equal(code(() => req(ap.a.changeId, [])), 'MC_PATHS_INVALID'); assert.equal(code(() => req('mc-x', ['src/a.js'])), 'MC_CHANGE_GONE');
  assert.equal(code(() => MC.requestApply(ap.a.changeId, ['src/a.js'], {})), 'MC_QUEUE_UNAVAILABLE');
  const r1 = req(ap.a.changeId, ['src/new.js']); assert.deepEqual([r1.approvalId, r1.paths, asks[0].n], [77, ['src/new.js'], 'mergen_code_apply']); assert.match(asks[0].a.reason, /apply 1 of 3/); assert.ok(!('content' in asks[0].a));
  assert.equal(code(() => MC.apply({ ...asks[0].a, paths: ['src/zzz.js'] }, { approved: true }, okDeps())), 'MC_PATHS_INVALID');
  const out = MC.apply(asks[0].a, { approved: true }, okDeps()); assert.deepEqual([out.files, out.remaining], [['src/new.js'], 2]); assert.match(out.checkpointId, /^cp-/);
  assert.equal(fs.readFileSync(N, 'utf8'), 'x\n'); assert.equal(fs.readFileSync(A, 'utf8'), beforeA, 'secilmeyen dosya yazilmaz');
  assert.equal(code(() => MC.apply(asks[0].a, { approved: true }, okDeps())), 'MC_CHANGE_USED', 'ayni dosya iki kez uygulanmaz');
  const pv = MC.change(ap.a.changeId); assert.deepEqual(pv.files.map(f => [f.path, f.applied]), [['src/a.js', false], ['src/new.js', true], ['src/two.js', false]]); assert.equal(MC.status().pending[0].applied, 1);
  const rest = MC.apply(ap.a, { approved: true }, okDeps()); assert.deepEqual([rest.files.sort(), rest.remaining], [['src/a.js', 'src/two.js'], 0], 'ilk onay kalanlari uygular');
  assert.match(fs.readFileSync(A, 'utf8'), /a - b/); assert.equal(MC.status().pending.length, 0); assert.equal(code(() => MC.apply(ap.a, { approved: true }, okDeps())), 'MC_CHANGE_USED');
});

test('kontrol noktasi: geri al onceki hale doner, olusturulan dosyayi kaldirir; sonradan degisen dosyaya dokunmaz', async () => {
  const { s, dir, ap } = await proposeTwo(); const A = path.join(dir, 'src', 'a.js'), N = path.join(dir, 'src', 'new.js');
  const beforeA = fs.readFileSync(A, 'utf8'); const events = [];
  const out = MC.apply(ap.a, { approved: true }, okDeps({ emit: e => events.push(e) })); assert.equal(events.find(e => e.kind === 'applied').checkpointId, out.checkpointId);
  const cp = s.get(MC.CHECKPOINTS_KEY)[0]; assert.equal(cp.files.find(f => f.path === 'src/a.js').before, beforeA); assert.equal(cp.files.find(f => f.path === 'src/new.js').existed, false);
  assert.deepEqual([MC.status().checkpoints[0].restorable, MC.status().checkpoints[0].files.length], [true, 3]);
  // Sonradan degisen dosya: hicbir dosyaya dokunulmaz
  fs.writeFileSync(N, 'edited by user\n'); assert.equal(code(() => MC.rollback(out.checkpointId, { testMode: false, killed: () => false })), 'MC_FILES_CHANGED'); assert.match(fs.readFileSync(A, 'utf8'), /a - b/);
  fs.writeFileSync(N, 'x\n');
  assert.equal(code(() => MC.rollback(out.checkpointId, { testMode: false, killed: () => true })), 'KILL_SWITCH_ACTIVE'); assert.equal(code(() => MC.rollback(out.checkpointId, { testMode: true, killed: () => false })), 'MC_TEST_MODE');
  assert.equal(code(() => MC.rollback('cp-none', { testMode: false, killed: () => false })), 'MC_CHECKPOINT_GONE');
  const rb = MC.rollback(out.checkpointId, { testMode: false, killed: () => false, emit: e => events.push(e) }); assert.deepEqual([rb.files.sort(), rb.skipped], [['src/a.js', 'src/new.js', 'src/two.js'], []]);
  assert.equal(fs.readFileSync(A, 'utf8'), beforeA, 'CRLF dahil birebir'); assert.equal(fs.existsSync(N), false);
  assert.ok(events.some(e => e.kind === 'restored')); assert.match(s.log.join('|'), /mergen_code:rollback/); assert.equal(code(() => MC.rollback(out.checkpointId, { testMode: false, killed: () => false })), 'MC_CHECKPOINT_USED');
  // Geri alinan dosyalar yeniden uygulanabilir
  const again = MC.apply({ ...ap.a, paths: ['src/a.js'] }, { approved: true }, okDeps()); assert.deepEqual(again.files, ['src/a.js']);
});

test('K2 baglantilari: uclar yerel; Developer gorunumunde parca secimi ve geri al', () => {
  const ops = src('services/hud/routes-ops.js'); assert.match(ops, /'\/api\/mergen-code\/request-apply'[^\n]*requestApply[^\n]*\{ local: true \}/); assert.match(ops, /'\/api\/mergen-code\/rollback'[^\n]*rollback[^\n]*\{ local: true \}/);
  const v = src('apps/hud/assets/hud-vnext.js'); assert.match(v, /hxCcParts/); assert.match(v, /\/api\/mergen-code\/rollback/); assert.match(v, /d\.kind === 'restored'/);
  assert.ok(!src('services/core/tools.js').includes('mergen_code_rollback'), 'geri donus ajan araci degildir');
});

// Kod modu K6: HUD dosya agaci. Tek klasor, salt-okunur; list_dir ile ayni kurallar (korunan yol ve sembolik bag gizli; proje disi reddedilir).
test('K6 dosya agaci: korunan yollar gizli, klasorler once, proje disi ve korunan klasor reddedilir; icerik okunmaz', () => {
  const { dir } = setup(); fs.writeFileSync(path.join(dir, 'README.md'), '# x'); fs.mkdirSync(path.join(dir, 'keys')); fs.writeFileSync(path.join(dir, 'keys', 'server.pem'), 'x'); fs.writeFileSync(path.join(dir, 'keys', 'note.txt'), 'x');
  const r = MC.tree('.'); assert.equal(r.path, '');
  assert.deepEqual(r.entries.map(e => e.name + (e.dir ? '/' : '')), ['keys/', 'src/', 'README.md'], '.env, vault/, node_modules/ listelenmez; klasorler once');
  assert.deepEqual(MC.tree('src').entries.map(e => e.path), ['src/a.js', 'src/cfg.js']); assert.deepEqual(MC.tree('keys').entries.map(e => e.name), ['note.txt'], 'anahtar dosyasi gizli');
  for (const [p, c] of [['vault', 'MC_PATH_PROTECTED'], ['../', 'MC_PATH_OUTSIDE'], ['C:/Windows', 'MC_PATH_INVALID'], ['nope', 'MC_FILE_MISSING']]) assert.equal(code(() => MC.tree(p)), c, p);
  assert.ok(!JSON.stringify(MC.tree('src')).includes('ghp_'), 'dosya icerigi donmez');
  MC.set({ enabled: false }); assert.equal(code(() => MC.tree('.')), 'MC_OFF');
  assert.match(src('services/hud/routes-ops.js'), /\.add\('GET', '\/api\/mergen-code\/tree',[^\n]*MC\(\)\.tree\([^\n]*\{ local: true \}\)/, 'yalniz yerel');
  assert.match(MC.systemPrompt('ask', 'p'), /@path in the request[^\n]*read it with read_file first/);
});

// Mercury 5 + 7 (kullanici karari 2026-11-05): "bitti" yalniz test gecince; fonksiyonu degil DONGUYU test et (sahte modelle cok adimli tur).
test('tur: oku -> oner -> onayla uygula -> test bekliyor -> lint sayilmaz -> test kalir/gecer -> bitti', async () => {
  const { dir } = setup(); const ref = require('../services/devbridge/project').projectRef(dir);
  const llm = fakeLlm([{ calls: [['read_file', { path: 'src/a.js' }]] }, { calls: [['propose_edit', { path: 'src/a.js', old_string: 'a + b', new_string: 'b + a' }]] }, { text: 'Proposed.' }]);
  const { end, events, approvals } = await run('propose', 'Swap the operands', llm);
  assert.equal(llm.reqs.length, 3, 'uc model turu'); assert.ok(end.ok && end.approvalId);
  assert.equal(events.filter(e => e.kind === 'end').length, 1);
  assert.match(src('apps/hud/assets/hud-vnext.js'), /d\.approvalId \? 'proposed \(not done: apply, then tests must pass\)'/, 'oneri "done" diye yazilmaz');
  const g = gitMain(); const out = MC.apply(approvals[0].a, { approved: true }, { testMode: false, killed: () => false, exec: g.exec, now: new Date(2026, 10, 5, 20, 0, 0), emit: e => events.push(e) });
  assert.equal(out.verify, 'pending'); assert.match(out.note, /^Not done yet: .*tests \(or typecheck\) pass/);
  assert.equal(events.find(e => e.kind === 'applied').verify, 'pending');
  const id = approvals[0].a.changeId; assert.equal(MC.change(id).verify.state, 'pending');
  const later = new Date(2026, 10, 5, 20, 1, 0).toISOString();
  assert.equal(MC.recordTest({ projectHash: ref.hash, ok: true, script: 'lint', at: later }), 0, 'lint dogrulama sayilmaz');
  assert.equal(MC.recordTest({ projectHash: 'baska', ok: true, script: 'test', at: later }), 0, 'baska proje');
  assert.equal(MC.recordTest({ projectHash: ref.hash, ok: true, script: 'test', at: new Date(2026, 10, 5, 19, 0, 0).toISOString() }), 0, 'uygulamadan once biten test sayilmaz');
  assert.equal(MC.recordTest({ projectHash: ref.hash, ok: false, script: 'test', at: later }), 1); assert.equal(MC.change(id).verify.state, 'failed');
  assert.equal(MC.recordTest({ projectHash: ref.hash, ok: true, script: 'typecheck', at: later }), 1); assert.equal(MC.change(id).verify.state, 'passed');
  assert.equal(MC.recordTest({ projectHash: ref.hash, ok: false, script: 'test', at: later }), 0, 'gecmis dogrulama geri alinmaz');
  assert.match(src('services/devbridge/mergen-run.js'), /verified = MC\.recordTest\(\{ projectHash: ref\.hash, ok: lastRun\.ok, script: args\.script, at: lastRun\.finishedAt \}\)/);
});
