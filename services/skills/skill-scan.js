// Mergen OS - Toplu SKILL.md ice aktarma (scan/0, Marketplace M0 eki; kullanici sirasi 2026-10-24, SESSION-HANDOFF §1.36).
// Claude Code, Codex ve Antigravity'nin bu bilgisayardaki skill klasorlerini YALNIZ OKUYARAK tarar ve tek listede onizler.
//   - Diske yazmaz, ag kullanmaz, komut calistirmaz; sembolik baglantilari izlemez; derinlik, dosya boyutu ve adet sinirli.
//   - Istemci yol gondermez: ice aktarma kimlikle (yolun ozeti) yapilir, dosya sunucuda taramadan yeniden bulunur ve okunur.
//   - Her secilen skill tek tek store.importSkillMd yolundan gecer (kalkan + gizli deger + kum havuzu + insan onayi). Canliya ALMAZ.
//   - scripts/ ve diger ek dosyalar alinmaz: yalniz talimat metni; kullaniciya "ek dosyalar alinmaz" diye gosterilir.
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const VERSION = 'scan/0';
const LIMITS = Object.freeze({ maxSkills: 300, maxDepth: 7, maxBatch: 10, maxSuggest: 3 });
const store = () => require('./store');
const fail = (code, msg) => Object.assign(new Error(code + ': ' + msg), { code });

// Kaynaklar: { id, label, dir, nested } — nested: alt agacta 'skills' klasorlerini arar (eklentiler).
function sources({ home = os.homedir(), root = require('../core/paths').ROOT } = {}) {
  const h = (...p) => path.join(home, ...p), r = (...p) => path.join(root, ...p);
  return [
    { id: 'claude_user', app: 'Claude Code', label: 'Claude Code (kullanıcı)', dir: h('.claude', 'skills') },
    { id: 'claude_project', app: 'Claude Code', label: 'Claude Code (bu proje)', dir: r('.claude', 'skills') },
    { id: 'claude_plugins', app: 'Claude Code', label: 'Claude Code eklentileri (kurulu)', dir: h('.claude', 'plugins', 'cache'), nested: true },
    { id: 'claude_market', app: 'Claude Code', label: 'Claude Code eklenti mağazası (kurulu değil)', dir: h('.claude', 'plugins', 'marketplaces'), nested: true },
    { id: 'codex_user', app: 'Codex', label: 'Codex (kullanıcı)', dir: h('.codex', 'skills') },
    { id: 'agents_user', app: 'Codex', label: 'Codex / .agents (kullanıcı)', dir: h('.agents', 'skills') },
    { id: 'agents_project', app: 'Codex', label: 'Codex / .agents (bu proje)', dir: r('.agents', 'skills') },
    { id: 'antigravity_user', app: 'Antigravity', label: 'Antigravity (kullanıcı)', dir: h('.gemini', 'antigravity', 'skills') },
    { id: 'antigravity_builtin', app: 'Antigravity', label: 'Antigravity (yerleşik)', dir: h('.gemini', 'antigravity', 'builtin', 'skills') },
    { id: 'antigravity_project', app: 'Antigravity', label: 'Antigravity (bu proje)', dir: r('.agent', 'skills') },
    // Vizyon #10 (2026-11-05): OpenClaw ve Hermes; Hermes skill'leri kategori klasorlerinde (<skills>/<kategori>/<ad>/SKILL.md) -> two
    { id: 'openclaw_workspace', app: 'OpenClaw', label: 'OpenClaw (çalışma alanı)', dir: h('.openclaw', 'workspace', 'skills') },
    { id: 'openclaw_user', app: 'OpenClaw', label: 'OpenClaw (kullanıcı)', dir: h('.openclaw', 'skills') },
    { id: 'hermes_user', app: 'Hermes', label: 'Hermes Agent (kullanıcı)', dir: h('.hermes', 'skills'), two: true },
  ];
}
const isDir = p => { try { const s = fs.lstatSync(p); return s.isDirectory() && !s.isSymbolicLink(); } catch (e) { return false; } };
const isFile = p => { try { const s = fs.lstatSync(p); return s.isFile() && !s.isSymbolicLink(); } catch (e) { return false; } };
const kids = p => { try { return fs.readdirSync(p, { withFileTypes: true }).filter(d => d.isDirectory() && !d.isSymbolicLink()).map(d => d.name).sort(); } catch (e) { return []; } };
const SKIP = new Set(['node_modules', '.git', '__pycache__', '.venv', 'venv']);

// Bir 'skills' klasorundeki skill dizinleri (<dir>/<ad>/SKILL.md).
function skillDirs(dir) { return kids(dir).map(n => path.join(dir, n)).filter(d => isFile(path.join(d, 'SKILL.md'))); }
function nestedSkillDirs(dir, depth = 0, out = []) {
  if (depth > LIMITS.maxDepth || out.length >= LIMITS.maxSkills) return out;
  for (const n of kids(dir)) { if (SKIP.has(n)) continue; const p = path.join(dir, n);
    if (n === 'skills') out.push(...skillDirs(p)); else nestedSkillDirs(p, depth + 1, out);
    if (out.length >= LIMITS.maxSkills) break; }
  return out;
}
const idOf = file => crypto.createHash('sha256').update(path.resolve(file).toLowerCase()).digest('hex').slice(0, 16);
const show = (file, home) => { const rel = path.relative(home, file); return rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? '~/' + rel.split(path.sep).join('/') : file.split(path.sep).join('/'); };
// Ek dosyalar (scripts/, references/ ...): alinmaz, yalniz sayilir.
function extras(dir) {
  let files = 0, scripts = false; const walk = (p, d) => { if (d > 3 || files > 500) return; let ents = []; try { ents = fs.readdirSync(p, { withFileTypes: true }); } catch (e) { return; }
    for (const e of ents) { if (e.isSymbolicLink()) continue; if (e.isDirectory()) { if (d === 0 && e.name === 'scripts') scripts = true; walk(path.join(p, e.name), d + 1); } else if (!(d === 0 && e.name === 'SKILL.md')) { files++; if (/\.(py|js|mjs|cjs|ts|sh|ps1|bat|cmd|rb)$/i.test(e.name)) scripts = true; } } };
  walk(dir, 0); return { files, scripts };
}

// Basit yerel arac onerisi (LLM yok): yalniz okuma araclari, adinin butun anlamli parcalari metinde geciyorsa. Kullanici yine kendisi secer.
const GENERIC = new Set(['get', 'set', 'list', 'read', 'run', 'scan', 'action', 'mergen', 'make', 'create', 'open', 'find', 'check', 'info', 'status', 'tool', 'data', 'add', 'new', 'all', 'web', 'app', 'text', 'use', 'do', 'window', 'component', 'updates', 'update']);   // B7: "window_list", "component_updates" alakasiz oneriliyordu
function suggestTools(text, choices) {
  const t = ' ' + String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ') + ' ';
  return choices.map(c => { const parts = c.name.split('_').filter(x => x.length > 2 && !GENERIC.has(x)); const hit = parts.filter(x => t.includes(' ' + x + ' ') || t.includes(' ' + x + 's '));
    return { name: c.name, score: parts.length ? hit.length / parts.length + hit.length * 0.1 : 0, risk: c.risk }; })
    .filter(x => x.score >= 1 && x.risk === 'read').sort((a, b) => b.score - a.score || (a.name < b.name ? -1 : 1)).slice(0, LIMITS.maxSuggest).map(x => x.name);
}

// Mergen'e uyum puani (0-100, yerel, LLM yok; kullanici karari 2026-10-24): betik calistirma, ek dosyalara dayanma, baska asistana
// ozgu kavramlar, Mergen karsiligi olmayan araclar, eslesen Mergen araci olmamasi ve uzunluk puani dusurur.
// ready = oldugu gibi alinir; easy = uyarlanarak alinir (skill-adapt.js); hard = uyarlama denenebilir ama sonuc zayif olabilir; no / blocked = alinmaz.
const FOREIGN_MAP = Object.freeze({ read: 'file_read', grep: 'file_find', glob: 'file_find', ls: 'file_list', webfetch: 'web_fetch', websearch: 'web_search', write: 'file_write', edit: 'file_write', multiedit: 'file_write', todowrite: 'todo_add' });
const RX = Object.freeze({
  runs: /\b(python3?|node|npx|bash|sh|pwsh|powershell|uv run|pip install|npm (install|run))\s+[\w./-]|\bscripts?\/[\w.-]+\.(py|js|sh|ts|ps1)\b|\brun (the|this) script\b/i,
  files: /\b(references?|assets?|templates?|examples?)\/[\w.-]+|\[[^\]]+\]\((?![a-z]+:)[\w./-]+\.(md|txt|json|ya?ml)\)/i,
  // B7 (U6): asistanin kendi bakimi ya da mesajlasma kanali; Mergen kullanicisina anlamsiz veya riskli (ctx-purge bilgi tabani siler)
  dev: /\b(knowledge base|purge|context[- ]mode|ctx[- ]\w+|discord|imessage|whatsapp|telegram (channel|bot)|pull requests?|git (commit|push|rebase)|code ?review|refactor(ing)?|repository|codebase|plugins? (marketplace|install))\b/i,
  host: /\b(sub-?agents?|task tool|slash commands?|hooks?|mcp( servers?)?|mcp__\w+|claude code|claude\.ai|codex cli|antigravity|plugin\.json|CLAUDE\.md|AGENTS\.md|settings\.json)\b/i,
});
function compat({ ok, injection, secret, tooLong, foreignTools, suggestedTools, scripts }, text, maxInstr) {
  if (!ok) return { score: 0, level: 'no', reasons: ['SKILL.md could not be read'] };
  if (injection.verdict === 'quarantine' || secret) return { score: 0, level: 'blocked', reasons: [secret ? 'contains a secret-like value' : 'looks like a prompt injection'] };
  let score = 100; const reasons = [], body = String(text || '');
  if (scripts || RX.runs.test(body)) { score -= 35; reasons.push('runs its own scripts or commands (Mergen does not run them)'); }
  if (RX.files.test(body)) { score -= 15; reasons.push('relies on extra files in its folder (not imported)'); }
  if (RX.dev.test(body)) { score -= 50; reasons.push('assistant upkeep or developer/messaging skill (not useful in Mergen)'); }   // tek basina "kolay" esiginin (55) altina iner
  if (RX.host.test(body)) { score -= 15; reasons.push('written for another assistant\'s features'); }
  const foreign = String(foreignTools || '').replace(/\([^)]*\)/g, ' ').split(/[,\s]+/).map(t => t.toLowerCase()).filter(t => /^[a-z][\w-]*$/.test(t));
  const unmapped = [...new Set(foreign.filter(t => !FOREIGN_MAP[t]))];
  if (unmapped.length) { score -= Math.min(30, unmapped.length * 10); reasons.push('tools with no Mergen match: ' + unmapped.slice(0, 4).join(', ')); }
  if (!suggestedTools.length) { score -= 20; reasons.push('no matching Mergen tool found'); }
  if (injection.verdict === 'suspicious') { score -= 10; reasons.push('has warning signs (needs your confirmation)'); }
  if (tooLong) { score -= 10; reasons.push('longer than ' + maxInstr + ' characters (will be shortened)'); }
  score = Math.max(0, Math.min(100, score));
  const level = score >= 80 && !tooLong && !reasons.length ? 'ready' : score >= 55 && suggestedTools.length && injection.verdict === 'clean' ? 'easy' : score >= 30 ? 'hard' : 'no';
  return { score, level, reasons, mapped: [...new Set(foreign.filter(t => FOREIGN_MAP[t]).map(t => FOREIGN_MAP[t]))] };
}

// Tarama: yol listesi (durum degistirmez). Her biri icin kimlik, kaynak ve dosya.
function locate(opts = {}) {
  const home = opts.home || os.homedir(); const seen = new Set(); const out = [];
  for (const s of (opts.sources || sources(opts))) {
    if (!isDir(s.dir)) continue;
    for (const d of (s.nested ? nestedSkillDirs(s.dir) : s.two ? skillDirs(s.dir).concat(kids(s.dir).filter(n => !SKIP.has(n)).flatMap(n => skillDirs(path.join(s.dir, n)))) : skillDirs(s.dir))) {
      const file = path.join(d, 'SKILL.md'); const id = idOf(file); if (seen.has(id)) continue; seen.add(id);
      out.push({ id, source: s.id, app: s.app, sourceLabel: s.label, dir: d, file, shown: show(file, home) });
      if (out.length >= LIMITS.maxSkills) return out;
    }
  }
  return out;
}
// Tek listede onizleme: store.preview (kalkan, gizli deger, uzunluk) + ek dosyalar + arac onerisi. Metnin govdesi donmez.
function scan(opts = {}) {
  const ST = store(); const choices = opts.choices || ST.toolChoices(); const max = ST.LIMITS.textMax;
  const found = (opts.sources || sources(opts)).map(s => ({ id: s.id, app: s.app, label: s.label, present: isDir(s.dir), count: 0 }));
  const maxI = require('./live').LIMITS.maxInstr - ST.IMPORT_PREFIX.length;
  const withCompat = (it, text) => { const c = compat(it, text, maxI); return { ...it, compat: c, adaptable: it.ok && (c.level === 'easy' || c.level === 'hard') }; };
  const items = locate(opts).map(x => {
    const base = { id: x.id, source: x.source, app: x.app, sourceLabel: x.sourceLabel, path: x.shown, ...extras(x.dir) };
    const src = found.find(f => f.id === x.source); if (src) src.count++;
    let text; try { const st = fs.statSync(x.file); if (st.size > max) return { ...base, ok: false, code: 'STORE_TEXT_INVALID', error: 'SKILL.md is larger than ' + max + ' bytes.' }; text = fs.readFileSync(x.file, 'utf8'); }
    catch (e) { return { ...base, ok: false, code: 'SCAN_READ_FAILED', error: 'Could not read the file.' }; }
    try { const p = ST.preview(text); const suggested = p.suggestedTools.length ? p.suggestedTools : suggestTools([p.name, p.description, text].join(' '), choices);
      return withCompat({ ...base, ok: true, name: p.name, title: p.title, description: p.description, instructionsChars: p.instructionsChars, tooLong: p.tooLong, tooShort: p.tooShort, injection: p.injection, secret: p.secret, foreignTools: p.foreignTools, suggestedTools: suggested, canImport: p.canImport, installed: installedNames(opts).has(p.name) }, text); }
    catch (e) { return { ...base, ok: false, code: e.code || 'STORE_FAILED', error: String(e.message || e).slice(0, 160) }; }
  });
  // B7 (U6): ayni skill iki kurulum yerinde varsa (ayni ad) bir kez listelenir; ilk bulunan kalir.
  const names = new Set(); const uniq = items.filter(it => { if (!it.ok || !it.name) return true; if (names.has(it.name)) return false; names.add(it.name); return true; });
  const L = require('./live').LIMITS;
  return { version: VERSION, local: true, network: false, readOnly: true, sources: found, items: uniq, duplicates: items.length - uniq.length, limits: { maxBatch: LIMITS.maxBatch, maxSkills: LIMITS.maxSkills, maxInstructions: L.maxInstr - ST.IMPORT_PREFIX.length, minInstructions: L.minInstr },
    rules: ['Folders are only read; nothing is written, run or uploaded', 'Only the SKILL.md instructions are imported; scripts and other files are not', 'Each selected skill goes through the shield, the sandbox and your approval'] };
}
function installedNames(opts) { if (opts._installed) return opts._installed; let s = new Set(); try { s = new Set(require('./live').list().map(x => x.name)); } catch (e) {} opts._installed = s; return s; }

// Toplu ice aktarma: [{ id, tools, acknowledge }] -> her biri store.importSkillMd. Biri basarisiz olursa digerleri surer.
async function importSelected(list, opts = {}, deps = {}) {
  if (!Array.isArray(list) || !list.length) throw fail('SCAN_NONE_SELECTED', 'Choose at least one skill.');
  if (list.length > LIMITS.maxBatch) throw fail('SCAN_TOO_MANY', 'At most ' + LIMITS.maxBatch + ' skills at once.');
  const byId = new Map(locate(opts).map(x => [x.id, x])); const results = [];
  for (const it of list) {
    const id = String((it && it.id) || ''); const x = byId.get(id);
    if (!x) { results.push({ id, ok: false, code: 'SCAN_UNKNOWN', error: 'Not found in the scanned folders.' }); continue; }
    try { const text = fs.readFileSync(x.file, 'utf8');
      const r = await store().importSkillMd({ text, tools: it.tools, dailyLimit: it.dailyLimit, acknowledge: it.acknowledge === true }, deps);
      results.push({ id, ok: true, name: r.name, state: r.state, source: x.source }); }
    catch (e) { results.push({ id, ok: false, code: e.code || 'STORE_FAILED', error: String(e.message || e).slice(0, 200), hits: e.hits });
      if (e.code === 'KILL_SWITCH_ACTIVE' || e.code === 'STORE_TEST_MODE') break; }
  }
  return { results, sent: results.filter(r => r.ok && r.state === 'awaiting_approval').length };
}
module.exports = { VERSION, LIMITS, sources, locate, scan, suggestTools, compat, importSelected };
