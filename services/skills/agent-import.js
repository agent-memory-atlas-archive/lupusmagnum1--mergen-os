'use strict';
// Mergen OS - Ajan ice aktarma (agent-import/1; vizyon #10, kullanici onayi 2026-11-05: "Switch to Mergen in one minute").
// Claude Code, Codex, OpenClaw ve Hermes'in KULLANICIYA AIT talimat/hafiza dosyalarini YALNIZ OKUYARAK onizler; kullanici secer,
// secilenler Contextual Mind'in tek yazma kapisindan (gateway) gecer. Skill'ler bu modulde degil: mevcut skill-scan + store.importSkillMd
// (kalkan + kum havuzu + onay) yolundan; skill-scan kaynaklarina OpenClaw ve Hermes eklendi.
//  - Yalniz sabit listedeki .md dosyalari okunur. Oturum, kimlik, kimlik bilgisi, gecmis, ayar dosyalari (auth, token, session, cookie,
//    credentials, .env, history, settings, config) ASLA okunmaz; ad bu desene uyan dosya listede olsa bile atlanir. Sembolik baglanti izlenmez.
//  - Diske yazmaz (Mergen hafizasi disinda), ag kullanmaz, komut calistirmaz. Istemci yol ya da metin gondermez: ice aktarma kimlikle
//    (dosya + madde ozeti) yapilir; dosya sunucuda yeniden okunur.
//  - Her madde: gizli deger -> ALINMAZ (onizlemede redakte gorunur); injection karari 'quarantine' -> ALINMAZ; 'suspicious' -> karantinaya
//    (kullanici /mind sayfasindan serbest birakir); temiz -> etkin hafiza (kaynak 'legacy', etiket import). Hassas sinifi otomatik.
//  - Kill switch acikken ve test modunda ice aktarma yapilmaz; onizleme serbesttir.
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const VERSION = 'agent-import/1';
const LIMITS = Object.freeze({ fileBytes: 64 * 1024, itemsPerFile: 200, itemsTotal: 600, itemMin: 8, itemMax: 600, dailyFiles: 30, autoMemoryFiles: 60, batch: 300 });
// Kimlik/oturum/kimlik bilgisi/gecmis/ayar dosyalari: hicbir kosulda okunmaz (yol parcasi ya da dosya adi)
const DENY = /(auth|credential|secret|token|session|cookie|oauth|keychain|password|\.env|history|settings|config|\.jsonl?$|\.toml$|\.ya?ml$|\.db$|\.sqlite)/i;
const fail = (code, msg) => Object.assign(new Error(code + ': ' + msg), { code });

// Kaynaklar: files = sabit dosyalar; dir = klasordeki *.md (en yeni N); projects = Claude Code otomatik hafizasi (<projects>/<p>/memory/*.md)
function sources({ home = os.homedir() } = {}) {
  const h = (...p) => path.join(home, ...p);
  return [
    { id: 'claude_user', app: 'Claude Code', label: 'Claude Code: kişisel talimatlar (CLAUDE.md)', files: [h('.claude', 'CLAUDE.md')] },
    { id: 'claude_auto', app: 'Claude Code', label: 'Claude Code: otomatik hafıza', projects: h('.claude', 'projects') },
    { id: 'codex_user', app: 'Codex', label: 'Codex: kişisel talimatlar (AGENTS.md)', files: [h('.codex', 'AGENTS.md')] },
    { id: 'openclaw_memory', app: 'OpenClaw', label: 'OpenClaw: kullanıcı ve hafıza', files: [h('.openclaw', 'workspace', 'USER.md'), h('.openclaw', 'workspace', 'MEMORY.md')], dir: h('.openclaw', 'workspace', 'memory') },
    { id: 'hermes_memory', app: 'Hermes', label: 'Hermes Agent: hafıza ve kullanıcı', files: [h('.hermes', 'memories', 'MEMORY.md'), h('.hermes', 'memories', 'USER.md')] },
  ];
}
const isFile = p => { try { const s = fs.lstatSync(p); return s.isFile() && !s.isSymbolicLink(); } catch (e) { return false; } };
const isDir = p => { try { const s = fs.lstatSync(p); return s.isDirectory() && !s.isSymbolicLink(); } catch (e) { return false; } };
const mdIn = (dir, n) => { try { return fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isFile() && !d.isSymbolicLink() && /\.md$/i.test(d.name)).map(d => path.join(dir, d.name))
  .map(f => ({ f, t: fs.statSync(f).mtimeMs })).sort((a, b) => b.t - a.t).slice(0, n).map(x => x.f); } catch (e) { return []; } };
const allowed = (file, home) => { const rel = path.relative(home, file); return /\.md$/i.test(file) && !DENY.test(path.basename(file)) && !rel.split(path.sep).some(p => DENY.test(p) && !/^\.?(claude|codex|openclaw|hermes)$/i.test(p)); };
const show = (file, home) => { const rel = path.relative(home, file); return rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? '~/' + rel.split(path.sep).join('/') : file.split(path.sep).join('/'); };
const hash = (...p) => crypto.createHash('sha256').update(p.join('\u0000')).digest('hex').slice(0, 16);

function locate(opts = {}) {
  const home = opts.home || os.homedir(); const out = []; const seen = new Set();
  for (const s of (opts.sources || sources({ home }))) {
    let files = (s.files || []).filter(isFile);
    if (s.dir && isDir(s.dir)) files = files.concat(mdIn(s.dir, LIMITS.dailyFiles));
    if (s.projects && isDir(s.projects)) { let ps = []; try { ps = fs.readdirSync(s.projects, { withFileTypes: true }).filter(d => d.isDirectory() && !d.isSymbolicLink()).map(d => path.join(s.projects, d.name, 'memory')); } catch (e) {}
      for (const m of ps) if (isDir(m)) files = files.concat(mdIn(m, 20)); files = files.slice(0, LIMITS.autoMemoryFiles); }
    for (const f of files) { const id = hash(path.resolve(f).toLowerCase()); if (seen.has(id) || !allowed(f, home)) continue; seen.add(id); out.push({ id, source: s.id, app: s.app, label: s.label, file: f, shown: show(f, home) }); }
  }
  return out;
}

// Markdown -> maddeler: on bilgi ve kod bloklari atilir; basliklar madde degil; "-, *, +, 1." maddeleri ve paragraflar ayri madde;
// Hermes "§" ayiricisi desteklenir. Baglanti sozdizimi metne indirgenir.
function splitItems(text) {
  let s = String(text || '').replace(/^﻿/, '').replace(/\r\n/g, '\n');
  s = s.replace(/^---\n[\s\S]*?\n---\n?/, '').replace(/```[\s\S]*?```/g, '\n').replace(/<!--[\s\S]*?-->/g, '');
  const clean = t => t.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim();
  const out = []; const push = t => { const c = clean(t); if (c.length >= LIMITS.itemMin && c.length <= LIMITS.itemMax && !out.includes(c)) out.push(c); };
  for (const block of s.split(/\n\s*§\s*\n|^§$/m)) {
    let para = [];
    const flush = () => { if (para.length) push(para.join(' ')); para = []; };
    for (const line of block.split('\n')) {
      if (/^\s*$/.test(line) || /^\s*#{1,6}\s/.test(line) || /^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line) || /^\s*\|/.test(line)) { flush(); continue; }
      const b = /^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?(.*)$/.exec(line);
      if (b) { flush(); push(b[1]); continue; }
      if (/^\s{2,}\S/.test(line) && out.length && !para.length) { const last = out.pop(); push(last + ' ' + line.trim()); continue; }   // madde devami
      para.push(line.trim());
    }
    flush();
    if (out.length >= LIMITS.itemsPerFile) break;
  }
  return out.slice(0, LIMITS.itemsPerFile);
}

// Tek madde degerlendirmesi: gizli deger, injection, hassasiyet -> rota
function judge(text) {
  const R = require('../core/contextual-mind/memory-redaction'); const FW = require('../core/injection-firewall'); const P = require('../core/contextual-mind/memory-policy');
  const red = R.inspect(text); const fw = FW.analyze(text, 'agent_import');
  const route = red.blocked ? 'blocked_secret' : fw.verdict === 'quarantine' ? 'blocked_injection' : fw.verdict === 'suspicious' ? 'quarantine' : 'memory';
  return { route, verdict: fw.verdict, secret: red.blocked, sensitivity: P.classify(red.redacted), shown: red.redacted };
}

function read(x) { try { const st = fs.statSync(x.file); if (st.size > LIMITS.fileBytes) return { error: 'too_large' }; return { text: fs.readFileSync(x.file, 'utf8') }; } catch (e) { return { error: 'read_failed' }; } }

// Onizleme (durum degistirmez): dosyalar ve maddeleri; metin redakte, en cok 300 karakter
function preview(opts = {}) {
  const home = opts.home || os.homedir(); const srcs = opts.sources || sources({ home });
  const files = []; let total = 0;
  for (const x of locate({ ...opts, home, sources: srcs })) {
    const r = read(x); const base = { id: x.id, source: x.source, app: x.app, label: x.label, path: x.shown };
    if (r.error) { files.push({ ...base, ok: false, error: r.error, items: [] }); continue; }
    const items = splitItems(r.text).slice(0, Math.max(0, LIMITS.itemsTotal - total)).map(t => { const j = judge(t); return { id: hash(x.id, t), text: j.shown.slice(0, 300), route: j.route, verdict: j.verdict, sensitivity: j.sensitivity }; });
    total += items.length; files.push({ ...base, ok: true, items });
  }
  const count = r => files.reduce((n, f) => n + f.items.filter(i => i.route === r).length, 0);
  return { version: VERSION, local: true, network: false, readOnly: true,
    sources: srcs.map(s => ({ id: s.id, app: s.app, label: s.label, found: files.filter(f => f.source === s.id).length })), files,
    summary: { files: files.length, items: total, memory: count('memory'), quarantine: count('quarantine'), blocked: count('blocked_secret') + count('blocked_injection') },
    rules: ['Only your own instruction and memory files are read; login, session, token and settings files are never opened', 'Nothing is uploaded or run; only the items you select are saved to Mergen memory',
      'Items with a secret or a prompt injection are not imported; suspicious items wait in quarantine for your review', 'Skills are imported from the "skills on this computer" section (shield, sandbox, your approval)'] };
}

// Ice aktarma: secilen madde kimlikleri -> dosyalar yeniden okunur ve maddeler yeniden degerlendirilir (istemciye guvenilmez)
function importSelected(ids, { mind, home, sources: srcs, killed, testMode } = {}) {
  const isKilled = killed || (() => { try { return require('../core/guard').killed(); } catch (e) { return true; } });
  if (isKilled()) throw fail('KILL_SWITCH_ACTIVE', 'Paused: kill switch is on.');
  if (testMode !== undefined ? testMode : require('../core/safety').TEST_MODE) throw fail('IMPORT_TEST_MODE', 'Test mode: importing is off.');
  if (!mind || typeof mind.remember !== 'function') throw fail('MIND_NOT_READY', 'Mergen memory is not ready.');
  const want = new Set((Array.isArray(ids) ? ids : []).map(String).filter(x => /^[0-9a-f]{16}$/.test(x)));
  if (!want.size) throw fail('IMPORT_NONE_SELECTED', 'Choose at least one item.');
  if (want.size > LIMITS.batch) throw fail('IMPORT_TOO_MANY', 'At most ' + LIMITS.batch + ' items at once.');
  home = home || os.homedir(); const res = { memory: 0, quarantine: 0, duplicate: 0, skipped: [], byApp: {} };
  for (const x of locate({ home, sources: srcs })) {
    const r = read(x); if (r.error) continue;
    for (const t of splitItems(r.text)) {
      const id = hash(x.id, t); if (!want.has(id)) continue; want.delete(id);
      const j = judge(t); const ref = 'import:' + x.source + ':' + x.shown;
      if (j.route.startsWith('blocked')) { res.skipped.push({ id, reason: j.route }); continue; }
      if (j.route === 'quarantine') { const q = mind.quarantine && mind.quarantine.hold ? mind.quarantine.hold({ content: t, sourceKind: 'external', sourceRef: ref, workspace: mind.workspace }) : null; if (q) res.quarantine++; else res.skipped.push({ id, reason: 'quarantine_unavailable' }); continue; }
      const w = mind.remember({ content: t, type: 'semantic', key: 'import:' + id, sourceKind: 'legacy', sourceRef: ref, tags: 'import,' + x.app.toLowerCase().replace(/[^a-z]+/g, '-') });
      if (w && w.duplicate) res.duplicate++; else if (w && w.ok && !w.quarantined) { res.memory++; res.byApp[x.app] = (res.byApp[x.app] || 0) + 1; } else res.skipped.push({ id, reason: (w && w.blocked) || 'not_saved' });
    }
  }
  for (const id of want) res.skipped.push({ id, reason: 'not_found' });
  try { require('../core/db').audit('user', 'agent_import:memory', `hafiza=${res.memory} karantina=${res.quarantine} tekrar=${res.duplicate} atlanan=${res.skipped.length} ${Object.entries(res.byApp).map(([a, n]) => a + ':' + n).join(' ')}`); } catch (e) {}
  return res;
}

module.exports = { VERSION, LIMITS, DENY, sources, locate, splitItems, judge, preview, importSelected };
