// Mergen OS - Runbook Library (Faz 6). Yerlesik runbook'lar repo `runbooks/` altinda, kullaniciya ait olanlar `workspace/runbooks/` altinda.
// Adimlar YALNIZCA gosterilir; hicbir komut calistirilmaz. Dizin bilgisi `runbooks` tablosuna yazilir (metadata).
const fs = require('fs');
const path = require('path');
const { db } = require('../core/db');
db.exec(`CREATE TABLE IF NOT EXISTS runbooks (name TEXT PRIMARY KEY, source TEXT, title TEXT, risk TEXT, requires_approval INTEGER, updated TEXT)`);

const ROOT = path.resolve(__dirname, '..', '..');
const DIRS = () => [{ source: 'builtin', dir: path.join(ROOT, 'runbooks') }, { source: 'user', dir: path.join(path.resolve(process.env.MERGEN_WORKSPACE || path.join(process.cwd(), 'workspace')), 'runbooks') }];

function parse(text) {
  const m = String(text).match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/); const meta = {}; let body = String(text);
  if (m) { for (const l of m[1].split(/\r?\n/)) { const kv = l.match(/^(\w+):\s*(.*)$/); if (kv) meta[kv[1]] = kv[2].trim(); } body = m[2]; }
  const steps = body.split(/\r?\n/).filter(l => /^\d+\.\s/.test(l)).map(l => l.replace(/^\d+\.\s/, ''));
  return { title: meta.title || 'Adsiz runbook', risk: meta.risk || 'unknown', requiresApproval: meta.requiresApproval !== 'false', body, steps };
}
function list() {
  const out = [];
  for (const { source, dir } of DIRS()) { if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.md'))) { const p = parse(fs.readFileSync(path.join(dir, f), 'utf8')); const name = `${source}:${f.replace(/\.md$/, '')}`;
      out.push({ name, source, title: p.title, risk: p.risk, requiresApproval: p.requiresApproval, steps: p.steps.length });
      try { db.prepare('INSERT OR REPLACE INTO runbooks(name,source,title,risk,requires_approval,updated) VALUES (?,?,?,?,?,?)').run(name, source, p.title, p.risk, p.requiresApproval ? 1 : 0, fs.statSync(path.join(dir, f)).mtime.toISOString()); } catch (e) {} } }
  return out;
}
function get(name) {
  const [source, base] = String(name || '').split(':'); const d = DIRS().find(x => x.source === source); if (!d || !/^\w[\w.-]*$/.test(base || '')) throw new Error('Gecersiz runbook adi');
  const f = path.join(d.dir, base + '.md'); if (!fs.existsSync(f)) throw new Error('Runbook bulunamadi');
  return { name, source, ...parse(fs.readFileSync(f, 'utf8')), executed: false, note: 'Adimlar yalnizca gosterilir; Mergen bu komutlari calistirmaz.' };
}
module.exports = { list, get, parse };
