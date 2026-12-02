// Mergen OS - Content Repurposer (Faz 5). Bir uzun video/icerikten TASLAK turevler uretir: Shorts klip fikirleri,
// sosyal paylasim taslaklari, blog ana hatlari, bulten paragrafi. LLM kullanmaz (deterministik); asla yayinlamaz.
const { db } = require('../core/db');
db.exec(`CREATE TABLE IF NOT EXISTS content_derivatives (id INTEGER PRIMARY KEY, source_kind TEXT, source_id INTEGER, kind TEXT, title TEXT, body TEXT, status TEXT DEFAULT 'draft', created TEXT DEFAULT (datetime('now','localtime')))`);

function sourceOf({ pipelineJobId, contentId }) {
  if (pipelineJobId) { const r = db.prepare('SELECT id, title, data FROM pipeline_jobs WHERE id=?').get(Number(pipelineJobId)); if (!r) throw new Error('Is bulunamadi'); const d = JSON.parse(r.data || '{}'); return { kind: 'pipeline', id: r.id, title: (d.script && d.script.title) || r.title, chapters: (d.script && d.script.chapters) || [], description: (d.script && d.script.description) || '', sources: d.sources || [] }; }
  const c = db.prepare('SELECT id, title, description, storyboard FROM content WHERE id=?').get(Number(contentId)); if (!c) throw new Error('Icerik bulunamadi');
  let sb = {}; try { sb = JSON.parse(c.storyboard || '{}'); } catch (e) {} return { kind: 'content', id: c.id, title: c.title, chapters: sb.chapters || (sb.scenes ? [{ title: c.title, scenes: sb.scenes }] : []), description: c.description || '', sources: [] };
}

function plan(src) {
  const ch = src.chapters.filter(c => c.scenes && c.scenes.length && !/^intro$/i.test(c.title));
  const shorts = ch.slice(0, 3).map((c, i) => ({ kind: 'short', title: `${c.title} (${i + 1}/3)`.slice(0, 70), body: `Kanca: ${String(c.scenes[0].say).slice(0, 140)}\nIcerik: ${c.scenes.slice(1, 4).map(s => s.say).join(' ').slice(0, 400)}\nKapanis: Tam video kanalda.` }));
  const social = [{ kind: 'social-x', title: 'X taslagi', body: `${src.title} — ${ch.slice(0, 3).map(c => c.title).join(', ')}.`.slice(0, 270) },
    { kind: 'social-instagram', title: 'Instagram taslagi', body: `${src.title}\n\n${ch.map(c => '• ' + c.title).join('\n')}`.slice(0, 2000) }];
  const blog = { kind: 'blog-outline', title: src.title, body: ch.map((c, i) => `${i + 1}. ${c.title}\n   - ${c.scenes.slice(0, 2).map(s => String(s.say).slice(0, 120)).join('\n   - ')}`).join('\n') + (src.sources.length ? '\n\nKaynaklar:\n' + src.sources.map(s => `- ${s.title} (${s.url})`).join('\n') : '') };
  const newsletter = { kind: 'newsletter', title: src.title, body: `${src.description || src.title}\n\nBu hafta: ${ch.slice(0, 4).map(c => c.title).join(' · ')}` };
  return [...shorts, ...social, blog, newsletter];
}

function create(opts) {
  const src = sourceOf(opts); const items = plan(src); const ins = db.prepare('INSERT INTO content_derivatives(source_kind,source_id,kind,title,body) VALUES (?,?,?,?,?)');
  const ids = items.map(it => Number(ins.run(src.kind, src.id, it.kind, it.title, it.body).lastInsertRowid));
  return { source: { kind: src.kind, id: src.id, title: src.title }, created: ids.length, ids, items, note: 'Tumu TASLAK; hicbiri yayinlanmadi/paylasilmadi.' };
}
function list(limit = 50) { try { return db.prepare('SELECT * FROM content_derivatives ORDER BY id DESC LIMIT ?').all(limit); } catch (e) { return []; } }
module.exports = { create, list, plan, sourceOf };
