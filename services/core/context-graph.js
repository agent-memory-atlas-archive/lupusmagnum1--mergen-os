// Mergen OS - Context Graph & Aktif Bağlam Motoru (context-graph/1)
// SQLite tabloları (cg_nodes, cg_edges) ile kişi, proje, dosya, fatura ilişkilerini hafızada tutan yerel bilgi grafiği.
'use strict';

const { db } = require('./db');

function initSchema(targetDb = db) {
  try {
    targetDb.exec(`
      CREATE TABLE IF NOT EXISTS cg_nodes (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        label TEXT NOT NULL,
        meta TEXT,
        updated_at TEXT DEFAULT (datetime('now','localtime'))
      );
      CREATE TABLE IF NOT EXISTS cg_edges (
        source TEXT NOT NULL,
        target TEXT NOT NULL,
        relation TEXT NOT NULL,
        weight REAL DEFAULT 1.0,
        meta TEXT,
        updated_at TEXT DEFAULT (datetime('now','localtime')),
        PRIMARY KEY (source, target, relation)
      );
    `);
  } catch (e) {
    // Test modunda veya readOnly durumunda hata fırlatmaz
  }
}

try {
  initSchema(db);
} catch (e) {}

function parseMeta(m) {
  if (!m) return {};
  if (typeof m === 'object') return m;
  try { return JSON.parse(m); } catch (e) { return {}; }
}

function addNode(id, kind, label, meta = {}, targetDb = db) {
  if (!id || typeof id !== 'string') throw new Error('NODE_ID_REQUIRED: id string olmalıdır');
  const cleanId = id.trim();
  const cleanKind = String(kind || 'general').trim();
  const cleanLabel = String(label || cleanId).trim();
  const metaStr = JSON.stringify(parseMeta(meta));

  targetDb.prepare(`
    INSERT INTO cg_nodes (id, kind, label, meta, updated_at)
    VALUES (?, ?, ?, ?, datetime('now','localtime'))
    ON CONFLICT(id) DO UPDATE SET
      kind = excluded.kind,
      label = excluded.label,
      meta = excluded.meta,
      updated_at = datetime('now','localtime')
  `).run(cleanId, cleanKind, cleanLabel, metaStr);

  return { id: cleanId, kind: cleanKind, label: cleanLabel, meta: parseMeta(meta) };
}

function getNode(id, targetDb = db) {
  if (!id) return null;
  const row = targetDb.prepare('SELECT id, kind, label, meta, updated_at FROM cg_nodes WHERE id = ?').get(String(id).trim());
  if (!row) return null;
  return {
    id: row.id,
    kind: row.kind,
    label: row.label,
    meta: parseMeta(row.meta),
    updated_at: row.updated_at
  };
}

function removeNode(id, targetDb = db) {
  if (!id) return false;
  const cleanId = String(id).trim();
  targetDb.prepare('DELETE FROM cg_edges WHERE source = ? OR target = ?').run(cleanId, cleanId);
  const res = targetDb.prepare('DELETE FROM cg_nodes WHERE id = ?').run(cleanId);
  return (res.changes || 0) > 0;
}

function link(source, target, relation, meta = {}, weight = 1.0, targetDb = db) {
  if (!source || !target || !relation) {
    throw new Error('EDGE_PARAMS_REQUIRED: source, target ve relation zorunludur');
  }
  let w = 1.0;
  let m = meta;
  if (typeof meta === 'number') {
    w = meta;
    m = {};
  } else if (typeof weight === 'number' && !isNaN(weight)) {
    w = weight;
  }
  const s = String(source).trim();
  const t = String(target).trim();
  const rel = String(relation).trim();
  const metaStr = JSON.stringify(parseMeta(m));

  targetDb.prepare(`
    INSERT INTO cg_edges (source, target, relation, weight, meta, updated_at)
    VALUES (?, ?, ?, ?, ?, datetime('now','localtime'))
    ON CONFLICT(source, target, relation) DO UPDATE SET
      weight = cg_edges.weight + excluded.weight,
      meta = excluded.meta,
      updated_at = datetime('now','localtime')
  `).run(s, t, rel, w, metaStr);

  return { source: s, target: t, relation: rel, weight: w, meta: parseMeta(m) };
}

function unlink(source, target, relation = null, targetDb = db) {
  if (!source || !target) return false;
  const s = String(source).trim();
  const t = String(target).trim();
  let res;
  if (relation) {
    res = targetDb.prepare('DELETE FROM cg_edges WHERE source = ? AND target = ? AND relation = ?').run(s, t, String(relation).trim());
  } else {
    res = targetDb.prepare('DELETE FROM cg_edges WHERE (source = ? AND target = ?) OR (source = ? AND target = ?)').run(s, t, t, s);
  }
  return (res.changes || 0) > 0;
}

function neighbors(id, { relation = null, direction = 'both' } = {}, targetDb = db) {
  if (!id) return [];
  const cleanId = String(id).trim();
  const results = [];

  // Outgoing edges
  if (direction === 'outgoing' || direction === 'both') {
    let sql = `
      SELECT e.source, e.target, e.relation, e.weight, e.meta, n.kind, n.label, n.meta as node_meta, n.updated_at
      FROM cg_edges e
      JOIN cg_nodes n ON e.target = n.id
      WHERE e.source = ?
    `;
    const params = [cleanId];
    if (relation) {
      sql += ' AND e.relation = ?';
      params.push(String(relation).trim());
    }
    const outRows = targetDb.prepare(sql).all(...params);
    for (const r of outRows) {
      results.push({
        direction: 'outgoing',
        relation: r.relation,
        weight: r.weight,
        meta: parseMeta(r.meta),
        node: {
          id: r.target,
          kind: r.kind,
          label: r.label,
          meta: parseMeta(r.node_meta),
          updated_at: r.updated_at
        }
      });
    }
  }

  // Incoming edges
  if (direction === 'incoming' || direction === 'both') {
    let sql = `
      SELECT e.source, e.target, e.relation, e.weight, e.meta, n.kind, n.label, n.meta as node_meta, n.updated_at
      FROM cg_edges e
      JOIN cg_nodes n ON e.source = n.id
      WHERE e.target = ?
    `;
    const params = [cleanId];
    if (relation) {
      sql += ' AND e.relation = ?';
      params.push(String(relation).trim());
    }
    const inRows = targetDb.prepare(sql).all(...params);
    for (const r of inRows) {
      results.push({
        direction: 'incoming',
        relation: r.relation,
        weight: r.weight,
        meta: parseMeta(r.meta),
        node: {
          id: r.source,
          kind: r.kind,
          label: r.label,
          meta: parseMeta(r.node_meta),
          updated_at: r.updated_at
        }
      });
    }
  }

  return results;
}

function activeContext({ limit = 5 } = {}, targetDb = db) {
  let recentActivities = [];
  try {
    recentActivities = targetDb.prepare(`
      SELECT app, title, ts FROM activity
      ORDER BY id DESC LIMIT ?
    `).all(Math.min(20, limit));
  } catch (e) {
    recentActivities = [];
  }

  let activeApp = null;
  let activeTitle = null;
  let activeProject = null;
  let activeFile = null;

  if (recentActivities.length > 0) {
    const latest = recentActivities[0];
    activeApp = latest.app;
    activeTitle = latest.title;

    // Detect file pattern
    const fileMatch = String(latest.title || '').match(/([\w.\-]+\.(?:dwg|pdf|docx?|xlsx?|pptx?|md|txt|csv|json|py|js|ts|html|css|sql))\b/i);
    if (fileMatch) activeFile = fileMatch[1];

    // Detect project from separators or filename
    const parts = String(latest.title || '').split(/\s+[-—·|]\s+/).map(s => s.trim()).filter(Boolean);
    if (parts.length >= 3) {
      activeProject = parts[parts.length - 2];
    } else if (parts.length === 2) {
      // If second part is file, project is base name of file or parts[0] if parts[0] is not an app name
      const p1Base = parts[1].replace(/\.[^.]+$/, '');
      if (activeFile && parts[1].includes(activeFile) && p1Base.length > 2) {
        activeProject = p1Base;
      } else {
        activeProject = parts[0];
      }
    } else if (parts.length === 1 && activeFile) {
      activeProject = activeFile.replace(/\.[^.]+$/, '');
    }
  }

  // Check if Mergen Code has an active project
  try {
    const MC = require('../devbridge/mergen-code');
    const st = MC.status();
    if (st && st.projectDir) {
      const path = require('path');
      activeProject = activeProject || path.basename(st.projectDir);
    }
  } catch (e) {}

  // Gather neighbors from context graph if activeProject or activeFile exists
  const relatedNodes = [];
  if (activeProject) {
    const pNode = getNode('proj:' + activeProject, targetDb);
    if (pNode) {
      const nbs = neighbors('proj:' + activeProject, { direction: 'both' }, targetDb);
      relatedNodes.push(...nbs.map(nb => nb.node));
    }
  }
  if (activeFile) {
    const fNode = getNode('file:' + activeFile, targetDb);
    if (fNode) {
      const nbs = neighbors('file:' + activeFile, { direction: 'both' }, targetDb);
      relatedNodes.push(...nbs.map(nb => nb.node));
    }
  }

  // Check upcoming or ongoing calendar events
  let activeCalendarEvent = null;
  try {
    const today = new Date().toISOString().slice(0, 10);
    const ev = targetDb.prepare(`
      SELECT id, title, start_time, end_time FROM calendar_events
      WHERE start_time LIKE ? OR start_time >= datetime('now', 'localtime')
      ORDER BY start_time ASC LIMIT 1
    `).get(today + '%');
    if (ev) {
      activeCalendarEvent = {
        id: ev.id,
        title: ev.title,
        startTime: ev.start_time,
        endTime: ev.end_time
      };
      const evNode = getNode('event:' + ev.id, targetDb);
      if (evNode) {
        const nbs = neighbors('event:' + ev.id, { direction: 'both' }, targetDb);
        relatedNodes.push(...nbs.map(nb => nb.node));
      }
    }
  } catch (e) {
    activeCalendarEvent = null;
  }

  // Synthesize readable summary
  let summary = 'Şu an boşta görünüyorsun.';
  if (activeProject && activeFile) {
    summary = `Şu an ${activeProject} projesinde ${activeFile} dosyasıyla meşgulsün.`;
  } else if (activeProject && activeApp) {
    summary = `Şu an ${activeApp} üzerinde ${activeProject} projesiyle çalışıyorsun.`;
  } else if (activeApp && activeTitle && activeTitle !== '[gizli]') {
    summary = `Şu an ${activeApp} (${activeTitle}) üzerinde çalışıyorsun.`;
  } else if (activeApp) {
    summary = `Şu an ${activeApp} uygulamasını kullanıyorsun.`;
  }

  if (activeCalendarEvent) {
    const timeStr = activeCalendarEvent.startTime ? activeCalendarEvent.startTime.slice(11, 16) : '';
    const calNote = timeStr ? `${activeCalendarEvent.title} (${timeStr})` : activeCalendarEvent.title;
    summary += ` (Yaklaşan Takvim: ${calNote})`;
  }

  return {
    activeApp,
    activeTitle,
    activeProject,
    activeFile,
    calendarEvent: activeCalendarEvent,
    recentTasks: recentActivities.slice(0, 5),
    relatedNodes,
    summary,
    timestamp: new Date().toISOString()
  };
}

module.exports = {
  initSchema,
  addNode,
  getNode,
  removeNode,
  link,
  unlink,
  neighbors,
  activeContext
};
