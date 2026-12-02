// Mergen OS - Research Intelligence (Faz 5/7). Arastirma calismasi: soru + kaynak manifestosu (provenance, lisans, kullanim).
// Bu modul web'den VERI CEKMEZ ve kaynak UYDURMAZ: yalnizca kullanicinin/hattin verdigi kaynaklari dogrular ve kaydeder.
// Cikti: research_runs kaydi + workspace/research/<id>-<slug>.json manifest (Git disi calisma alani).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { db } = require('../core/db');
db.exec(`CREATE TABLE IF NOT EXISTS research_runs (id INTEGER PRIMARY KEY, question TEXT, sources INTEGER, manifest TEXT, sha256 TEXT, status TEXT DEFAULT 'draft', created TEXT DEFAULT (datetime('now','localtime')))`);
const DIR = () => path.join(path.resolve(process.env.MERGEN_WORKSPACE || path.join(process.cwd(), 'workspace')), 'research');
const DEFAULT_LICENSE = 'Bilinmiyor: yalnizca bilgi kaynagi (referans). Metin/gorsel kopyalanmaz.';

function normalizeSources(list = []) {
  const out = []; const seen = new Set();
  for (const s of (Array.isArray(list) ? list : [])) {
    const url = String((s && s.url) || s || '').trim(); if (!/^https?:\/\/[^\s]+$/i.test(url) || seen.has(url)) continue; seen.add(url);
    out.push({ id: 's' + (out.length + 1), url, title: String((s && s.title) || url.replace(/^https?:\/\//, '')).slice(0, 160), license: String((s && s.license) || DEFAULT_LICENSE).slice(0, 200), usage: 'reference-only', addedBy: (s && s.addedBy) || 'kullanici', retrieved: (s && s.retrieved) || null });
  }
  return out;
}

function create({ question, sources = [], notes = '' }) {
  require('../core/safety').assertAllowed('arastirma manifesti yazma');
  if (!String(question || '').trim()) throw new Error('Arastirma sorusu gerekli.');
  const src = normalizeSources(sources); if (!src.length) throw new Error('En az bir gecerli kaynak URL\'si gerekli; Mergen kaynak uydurmaz.');
  const manifest = { question: String(question).slice(0, 500), created: new Date().toISOString(), sources: src, notes: require('../core/secret-scanner').redact(String(notes)).slice(0, 4000), provenance: { generator: 'mergen research-intelligence', fetched: false, note: 'Kaynak icerigi cekilmedi; iddialar kaynaklarla elle dogrulanmali.' } };
  const json = JSON.stringify(manifest, null, 2); const sha = crypto.createHash('sha256').update(json).digest('hex');
  const id = Number(db.prepare('INSERT INTO research_runs(question,sources,manifest,sha256) VALUES (?,?,?,?)').run(manifest.question, src.length, '', sha).lastInsertRowid);
  fs.mkdirSync(DIR(), { recursive: true });
  const slug = manifest.question.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'arastirma';
  const file = path.join(DIR(), `${id}-${slug}.json`); fs.writeFileSync(file, json); db.prepare('UPDATE research_runs SET manifest=? WHERE id=?').run(path.basename(file), id);
  return { id, file: path.join('workspace', 'research', path.basename(file)), sha256: sha, sources: src.length };
}
function list() { try { return db.prepare('SELECT id, question, sources, manifest, sha256, status, created FROM research_runs ORDER BY id DESC LIMIT 50').all(); } catch (e) { return []; } }
module.exports = { create, list, normalizeSources };
