// Mergen OS — Unified Memory Index (SQLite FTS5 + sqlite-vec Hybrid RRF)
// Indexes: vault/meetings/*.md, biz_activity_meta+crm_events, biz_accounts,
//          goals/schedules (tasks), chat_summaries (messages), and active memories.
// Used by: HUD Chat (agent.js), Nixy Notch (routes-companion.js), Ask Mergen (routes-business.js).
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..', '..');
const MEETINGS_DIR = path.join(ROOT, 'vault', 'meetings');
const VEC_DIM = 128;
const SYNC_TTL_MS = 3 * 60 * 1000; // 3 minutes throttle for auto-sync

let _schemaReady = false;
let _ftsReady = false;
let _vecReady = false;
let _lastSyncAt = 0;

function getDbMod() {
  return require('./db');
}

function getConceptGroups() {
  try {
    const MR = require('./contextual-mind/memory-retriever');
    return {
      fold: MR.fold,
      tokens: MR.tokens,
      expandTokens: MR.expandTokens,
      groups: MR.CONCEPT_GROUPS || [],
    };
  } catch (_) {
    const fold = s => String(s || '').toLowerCase()
      .replace(/[çğıöşü]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' }[c]))
      .normalize('NFKD').replace(/[^\w\s]/g, ' ');
    const tokens = s => [...new Set(fold(s).split(/\s+/).filter(w => w.length > 2))];
    return { fold, tokens, expandTokens: w => ({ base: tokens(w), synonyms: [], all: tokens(w) }), groups: [] };
  }
}

function redactText(text) {
  let s = String(text || '');
  try {
    const sc = require('./secret-scanner');
    if (sc && typeof sc.redact === 'function') s = sc.redact(s);
  } catch (_) {}
  return s;
}

function hashContent(str) {
  return crypto.createHash('sha1').update(String(str || '')).digest('hex').slice(0, 16);
}

// Fast FNV-1a 32-bit hash for deterministic feature hashing
function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// Deterministic 128-dim local semantic embedding:
// combines folded word unigrams, char 3-4 grams (morphological robustness for TR/EN),
// and CONCEPT_GROUPS semantic buckets. L2-normalized Float32Array.
function embedText(text, dim = VEC_DIM) {
  const vec = new Float32Array(dim);
  const { fold, tokens, groups } = getConceptGroups();
  const folded = fold(text);
  const words = tokens(folded);
  if (!words.length) return vec;

  const addFeature = (key, weight) => {
    const h = fnv1a(key);
    const idx = h % dim;
    const sign = ((h >>> 16) & 1) ? 1 : -1;
    vec[idx] += sign * weight;
  };

  for (const w of words) {
    addFeature('w:' + w, 1.8);
    // Prefix stem (Turkish/English suffix tolerance)
    if (w.length >= 4) addFeature('p:' + w.slice(0, 4), 0.9);
    // Character 3-grams
    if (w.length >= 4) {
      const padded = '_' + w + '_';
      for (let i = 0; i <= padded.length - 3; i++) {
        addFeature('g:' + padded.slice(i, i + 3), 0.35);
      }
    }
    // Semantic concept bucket
    for (let gi = 0; gi < groups.length; gi++) {
      const g = groups[gi];
      if (g.some(x => x === w || (w.length >= 4 && (x.startsWith(w) || w.startsWith(x))))) {
        addFeature('c:' + gi, 1.4);
      }
    }
  }

  // L2 normalize
  let norm = 0;
  for (let i = 0; i < dim; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm);
  if (norm > 1e-8) {
    for (let i = 0; i < dim; i++) vec[i] /= norm;
  }
  return vec;
}

function vecToBuffer(f32) {
  return new Uint8Array(f32.buffer, f32.byteOffset, f32.byteLength);
}

function cosineSim(a, b) {
  let dot = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) dot += a[i] * b[i];
  return dot;
}

function ensureSchema(customDb = null, customVecLoaded = null) {
  const mod = getDbMod();
  const db = customDb || mod.db;
  const vecLoaded = customVecLoaded !== null ? customVecLoaded : !!mod.vecLoaded;
  if (_schemaReady && !customDb) return { ftsReady: _ftsReady, vecReady: _vecReady };

  let ftsReady = false;
  let vecReady = false;

  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS unified_memory (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        source_type TEXT NOT NULL,
        source_key TEXT NOT NULL UNIQUE,
        title TEXT DEFAULT '',
        content TEXT NOT NULL,
        tags TEXT DEFAULT '',
        company_id INTEGER DEFAULT NULL,
        sensitivity TEXT DEFAULT 'internal',
        content_hash TEXT DEFAULT '',
        source_ts TEXT DEFAULT (datetime('now','localtime')),
        updated_at TEXT DEFAULT (datetime('now','localtime'))
      );
      CREATE INDEX IF NOT EXISTS idx_unified_memory_type ON unified_memory(source_type);
      CREATE INDEX IF NOT EXISTS idx_unified_memory_company ON unified_memory(company_id);
    `);
  } catch (_) {}

  try {
    db.exec(`
      CREATE VIRTUAL TABLE IF NOT EXISTS unified_memory_fts USING fts5(
        title, content, tags, source_type,
        content='unified_memory', content_rowid='id',
        tokenize='unicode61 remove_diacritics 2'
      );
      CREATE TRIGGER IF NOT EXISTS unified_memory_ai AFTER INSERT ON unified_memory BEGIN
        INSERT INTO unified_memory_fts(rowid, title, content, tags, source_type)
        VALUES (new.id, new.title, new.content, new.tags, new.source_type);
      END;
      CREATE TRIGGER IF NOT EXISTS unified_memory_ad AFTER DELETE ON unified_memory BEGIN
        INSERT INTO unified_memory_fts(unified_memory_fts, rowid, title, content, tags, source_type)
        VALUES ('delete', old.id, old.title, old.content, old.tags, old.source_type);
      END;
      CREATE TRIGGER IF NOT EXISTS unified_memory_au AFTER UPDATE ON unified_memory BEGIN
        INSERT INTO unified_memory_fts(unified_memory_fts, rowid, title, content, tags, source_type)
        VALUES ('delete', old.id, old.title, old.content, old.tags, old.source_type);
        INSERT INTO unified_memory_fts(rowid, title, content, tags, source_type)
        VALUES (new.id, new.title, new.content, new.tags, new.source_type);
      END;
    `);
    ftsReady = true;
  } catch (_) {
    ftsReady = false;
  }

  if (vecLoaded) {
    try {
      db.exec(`
        CREATE VIRTUAL TABLE IF NOT EXISTS unified_memory_vec USING vec0(
          mem_id INTEGER PRIMARY KEY,
          embedding float[${VEC_DIM}]
        );
      `);
      vecReady = true;
    } catch (_) {
      vecReady = false;
    }
  }

  if (!customDb) {
    _schemaReady = true;
    _ftsReady = ftsReady;
    _vecReady = vecReady;
  }
  return { ftsReady, vecReady };
}

function upsert(item, opts = {}) {
  const mod = getDbMod();
  const db = opts.db || mod.db;
  const { vecReady } = ensureSchema(opts.db || null, opts.vecLoaded !== undefined ? opts.vecLoaded : null);

  const sourceType = String(item.sourceType || item.source_type || 'memory').trim();
  const sourceKey = String(item.sourceKey || item.source_key || '').trim();
  const title = redactText(String(item.title || '')).trim().slice(0, 240);
  const content = redactText(String(item.content || '')).trim().slice(0, 6000);
  const tags = redactText(String(item.tags || '')).trim().slice(0, 400);
  const companyId = item.companyId !== undefined && item.companyId !== null ? Number(item.companyId) : null;
  const sensitivity = String(item.sensitivity || 'internal');
  const sourceTs = String(item.sourceTs || item.source_ts || new Date().toISOString().replace('T', ' ').slice(0, 19));

  if (!sourceKey || !content) return { ok: false, skipped: true };
  if (sensitivity === 'secret') return { ok: false, skipped: true, reason: 'secret' };

  const cHash = hashContent(`${title}\n${content}\n${tags}\n${companyId || ''}`);
  try {
    const existing = db.prepare('SELECT id, content_hash FROM unified_memory WHERE source_key = ?').get(sourceKey);
    let rowId;
    if (existing) {
      if (existing.content_hash === cHash && !opts.force) {
        return { ok: true, id: existing.id, unchanged: true };
      }
      db.prepare(`
        UPDATE unified_memory
        SET source_type = ?, title = ?, content = ?, tags = ?, company_id = ?,
            sensitivity = ?, content_hash = ?, source_ts = ?, updated_at = datetime('now','localtime')
        WHERE id = ?
      `).run(sourceType, title, content, tags, companyId, sensitivity, cHash, sourceTs, existing.id);
      rowId = existing.id;
    } else {
      const r = db.prepare(`
        INSERT INTO unified_memory (source_type, source_key, title, content, tags, company_id, sensitivity, content_hash, source_ts)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(sourceType, sourceKey, title, content, tags, companyId, sensitivity, cHash, sourceTs);
      rowId = Number(r && r.lastInsertRowid ? r.lastInsertRowid : 0);
    }

    if (vecReady && rowId > 0) {
      try {
        const emb = embedText(`${title} ${content} ${tags}`);
        const buf = vecToBuffer(emb);
        const bigId = BigInt(rowId);
        db.prepare('DELETE FROM unified_memory_vec WHERE mem_id = ?').run(bigId);
        db.prepare('INSERT INTO unified_memory_vec(mem_id, embedding) VALUES (?, ?)').run(bigId, buf);
      } catch (_) {}
    }
    return { ok: true, id: rowId, unchanged: false };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function indexMeetings(opts = {}) {
  const dir = opts.meetingsDir || MEETINGS_DIR;
  let indexed = 0, unchanged = 0;
  if (!fs.existsSync(dir)) return { indexed, unchanged };
  let files = [];
  try { files = fs.readdirSync(dir).filter(f => f.endsWith('.md')); } catch (_) { return { indexed, unchanged }; }

  for (const f of files) {
    try {
      const full = path.join(dir, f);
      const raw = fs.readFileSync(full, 'utf8');
      if (!raw.trim()) continue;
      const heading = (raw.match(/^#\s+(.+)$/m) || [])[1] || f.replace(/\.md$/i, '');
      const dateMatch = f.match(/^(\d{4}-\d{2}-\d{2})/);
      const stat = fs.statSync(full);
      const ts = dateMatch ? `${dateMatch[1]} 12:00:00` : stat.mtime.toISOString().replace('T', ' ').slice(0, 19);
      const r = upsert({
        sourceType: 'meeting',
        sourceKey: 'meeting:' + f,
        title: heading.trim(),
        content: raw.slice(0, 5500),
        tags: 'meeting,toplanti,' + f.replace(/\.md$/i, ''),
        sourceTs: ts,
      }, opts);
      if (r.ok && !r.unchanged) indexed++;
      else if (r.unchanged) unchanged++;
    } catch (_) {}
  }
  return { indexed, unchanged };
}

function indexBizAccounts(opts = {}) {
  const db = opts.db || getDbMod().db;
  let indexed = 0, unchanged = 0;
  try {
    const rows = db.prepare(`
      SELECT id, company_id, name, country, city, kind, segment, status, priority, owner_note, tags_json, updated, created
      FROM biz_accounts
    `).all();
    for (const a of rows) {
      let tagStr = '';
      try { const arr = JSON.parse(a.tags_json || '[]'); if (Array.isArray(arr)) tagStr = arr.join(','); } catch (_) {}
      const body = [
        `Account: ${a.name}`,
        a.country ? `Country: ${a.country}${a.city ? ' / ' + a.city : ''}` : '',
        a.segment ? `Segment: ${a.segment}` : '',
        a.status ? `Status: ${a.status} (P${a.priority || 3})` : '',
        a.owner_note ? `Notes: ${a.owner_note}` : '',
      ].filter(Boolean).join(' | ');
      const r = upsert({
        sourceType: 'biz_account',
        sourceKey: 'biz_account:' + a.id,
        title: `${a.name}${a.country ? ' (' + a.country + ')' : ''}`,
        content: body,
        tags: ['account', 'musteri', a.country || '', a.segment || '', a.status || '', tagStr].filter(Boolean).join(','),
        companyId: a.company_id,
        sourceTs: a.updated || a.created,
      }, opts);
      if (r.ok && !r.unchanged) indexed++;
      else if (r.unchanged) unchanged++;
    }
  } catch (_) {}
  return { indexed, unchanged };
}

function indexBizActivities(opts = {}) {
  const db = opts.db || getDbMod().db;
  let indexed = 0, unchanged = 0;
  try {
    const rows = db.prepare(`
      SELECT m.id, m.company_id, m.channel, m.direction, m.kind, m.created,
             e.text AS event_text, e.ts AS event_ts,
             a.name AS account_name, a.country AS account_country,
             d.title AS deal_title
      FROM biz_activity_meta m
      LEFT JOIN crm_events e ON e.id = m.event_id
      LEFT JOIN biz_accounts a ON a.id = m.account_id
      LEFT JOIN biz_deals d ON d.id = m.deal_id
      ORDER BY m.id DESC LIMIT 500
    `).all();
    for (const row of rows) {
      const text = String(row.event_text || '').trim();
      if (!text) continue;
      // Never index Distributor pricing leaks
      if (/\bdistributor\b.*\b(price|fiyat|eur|usd)\b/i.test(text)) continue;
      const title = [row.account_name || 'B2B Activity', row.channel || row.kind || ''].filter(Boolean).join(' · ');
      const body = [
        row.account_name ? `Account: ${row.account_name}${row.account_country ? ' (' + row.account_country + ')' : ''}` : '',
        row.deal_title ? `Deal: ${row.deal_title}` : '',
        `Channel: ${row.channel || '-'} (${row.direction || '-'})`,
        text,
      ].filter(Boolean).join(' | ');
      const r = upsert({
        sourceType: 'biz_activity',
        sourceKey: 'biz_activity:' + row.id,
        title,
        content: body,
        tags: ['activity', 'crm', row.channel || '', row.kind || '', row.account_country || ''].filter(Boolean).join(','),
        companyId: row.company_id,
        sourceTs: row.event_ts || row.created,
      }, opts);
      if (r.ok && !r.unchanged) indexed++;
      else if (r.unchanged) unchanged++;
    }
  } catch (_) {}
  return { indexed, unchanged };
}

function indexTasks(opts = {}) {
  const db = opts.db || getDbMod().db;
  let indexed = 0, unchanged = 0;
  try {
    const goals = db.prepare('SELECT id, text, status, note, updated FROM goals ORDER BY id DESC LIMIT 100').all();
    for (const g of goals) {
      const r = upsert({
        sourceType: 'task',
        sourceKey: 'goal:' + g.id,
        title: `Goal #${g.id} (${g.status || 'active'})`,
        content: [g.text, g.note].filter(Boolean).join(' — '),
        tags: 'goal,task,gorev,' + (g.status || ''),
        sourceTs: g.updated,
      }, opts);
      if (r.ok && !r.unchanged) indexed++;
      else if (r.unchanged) unchanged++;
    }
  } catch (_) {}

  try {
    const scheds = db.prepare('SELECT id, name, prompt, daily_at, every_minutes, ts FROM schedules WHERE enabled = 1 ORDER BY id DESC LIMIT 100').all();
    for (const s of scheds) {
      const r = upsert({
        sourceType: 'task',
        sourceKey: 'schedule:' + s.id,
        title: `Schedule: ${s.name || '#' + s.id}`,
        content: `${s.name || ''} — ${s.prompt || ''}`.trim(),
        tags: 'schedule,task,gorev,otomasyon',
        sourceTs: s.ts,
      }, opts);
      if (r.ok && !r.unchanged) indexed++;
      else if (r.unchanged) unchanged++;
    }
  } catch (_) {}
  return { indexed, unchanged };
}

function indexChatSummaries(opts = {}) {
  const db = opts.db || getDbMod().db;
  let indexed = 0, unchanged = 0;
  try {
    // Group recent 600 user/assistant HUD messages by day into compact daily summaries
    const rows = db.prepare(`
      SELECT substr(ts, 1, 10) AS day, channel, role, content, ts
      FROM messages
      WHERE channel IN ('hud', 'telegram', 'voice', 'companion')
        AND length(trim(content)) > 12
        AND content NOT LIKE '[Gizli%'
      ORDER BY id DESC LIMIT 600
    `).all();
    const byDay = new Map();
    for (const r of rows) {
      const key = `${r.day || 'unknown'}:${r.channel || 'hud'}`;
      if (!byDay.has(key)) byDay.set(key, { day: r.day, channel: r.channel, lines: [], ts: r.ts });
      const bucket = byDay.get(key);
      if (bucket.lines.length < 18) {
        const clean = String(r.content || '').replace(/\s+/g, ' ').trim().slice(0, 220);
        bucket.lines.push(`${r.role === 'user' ? 'U' : 'A'}: ${clean}`);
      }
    }
    for (const [key, b] of byDay.entries()) {
      const r = upsert({
        sourceType: 'chat_summary',
        sourceKey: 'chat:' + key,
        title: `Chat Summary ${b.day} (${b.channel})`,
        content: b.lines.reverse().join('\n'),
        tags: 'chat,sohbet,' + (b.channel || 'hud') + ',' + (b.day || ''),
        sourceTs: b.ts,
      }, opts);
      if (r.ok && !r.unchanged) indexed++;
      else if (r.unchanged) unchanged++;
    }
  } catch (_) {}
  return { indexed, unchanged };
}

function indexMemories(opts = {}) {
  const db = opts.db || getDbMod().db;
  let indexed = 0, unchanged = 0;
  try {
    const cm = db.prepare(`
      SELECT id, type, key, content, tags, sensitivity, updated, created
      FROM context_memories
      WHERE status = 'active' AND (sensitivity IS NULL OR sensitivity != 'secret')
      ORDER BY id DESC LIMIT 300
    `).all();
    for (const m of cm) {
      const r = upsert({
        sourceType: 'memory',
        sourceKey: 'cm:' + m.id,
        title: m.key ? `Memory: ${m.key}` : `Memory #${m.id}`,
        content: m.content,
        tags: ['memory', 'hafiza', m.type || '', m.tags || ''].filter(Boolean).join(','),
        sensitivity: m.sensitivity || 'internal',
        sourceTs: m.updated || m.created,
      }, opts);
      if (r.ok && !r.unchanged) indexed++;
      else if (r.unchanged) unchanged++;
    }
  } catch (_) {}

  try {
    const legacy = db.prepare(`
      SELECT id, text, tags, ts FROM memories
      WHERE (tags IS NULL OR tags NOT LIKE '%unutuldu%')
      ORDER BY id DESC LIMIT 200
    `).all();
    for (const l of legacy) {
      const r = upsert({
        sourceType: 'memory',
        sourceKey: 'mem:' + l.id,
        title: `Memory #${l.id}`,
        content: l.text,
        tags: ['memory', 'hafiza', l.tags || ''].filter(Boolean).join(','),
        sourceTs: l.ts,
      }, opts);
      if (r.ok && !r.unchanged) indexed++;
      else if (r.unchanged) unchanged++;
    }
  } catch (_) {}
  return { indexed, unchanged };
}

function syncAll(opts = {}) {
  const t0 = Date.now();
  ensureSchema(opts.db || null, opts.vecLoaded !== undefined ? opts.vecLoaded : null);
  const stats = {
    meetings: indexMeetings(opts),
    biz_accounts: indexBizAccounts(opts),
    biz_activities: indexBizActivities(opts),
    tasks: indexTasks(opts),
    chat_summaries: indexChatSummaries(opts),
    memories: indexMemories(opts),
  };
  if (!opts.db) _lastSyncAt = Date.now();
  const totalIndexed = Object.values(stats).reduce((a, s) => a + s.indexed, 0);
  const totalUnchanged = Object.values(stats).reduce((a, s) => a + s.unchanged, 0);
  return { ok: true, durationMs: Date.now() - t0, totalIndexed, totalUnchanged, stats };
}

function ensureSynced(opts = {}) {
  if (opts.db) return;
  if (!_lastSyncAt || (Date.now() - _lastSyncAt) > SYNC_TTL_MS) {
    try { syncAll(); } catch (_) {}
  }
}

function buildFtsQuery(rawQuery) {
  const { expandTokens } = getConceptGroups();
  const { base, synonyms } = expandTokens(rawQuery);
  const terms = [...base.slice(0, 6), ...synonyms.slice(0, 4)]
    .map(w => w.replace(/[^a-z0-9_]/gi, ''))
    .filter(w => w.length >= 2);
  if (!terms.length) return '';
  return terms.map(w => `"${w}"*`).join(' OR ');
}

function search(query, opts = {}) {
  const q = String(query || '').trim();
  if (!q) return [];
  const mod = getDbMod();
  const db = opts.db || mod.db;
  const { ftsReady, vecReady } = ensureSchema(opts.db || null, opts.vecLoaded !== undefined ? opts.vecLoaded : null);
  if (!opts.skipAutoSync) ensureSynced(opts);

  const limit = Math.max(1, Math.min(30, Number(opts.limit) || 8));
  const candidateK = Math.max(20, limit * 4);
  const sourceTypes = Array.isArray(opts.sourceTypes) && opts.sourceTypes.length ? new Set(opts.sourceTypes) : null;
  const companyId = opts.companyId !== undefined && opts.companyId !== null ? Number(opts.companyId) : null;

  const scores = new Map(); // id -> { ftsRank, vecRank, vecDist, ftsScore }
  const ensureEntry = id => {
    if (!scores.has(id)) scores.set(id, { ftsRank: null, vecRank: null, vecDist: null });
    return scores.get(id);
  };

  // 1) FTS5 BM25 lexical search
  if (ftsReady) {
    const ftsQ = buildFtsQuery(q);
    if (ftsQ) {
      try {
        const ftsRows = db.prepare(`
          SELECT rowid AS id, bm25(unified_memory_fts, 2.0, 1.0, 1.2, 0.5) AS rank
          FROM unified_memory_fts
          WHERE unified_memory_fts MATCH ?
          ORDER BY rank ASC
          LIMIT ?
        `).all(ftsQ, candidateK);
        ftsRows.forEach((r, idx) => {
          const e = ensureEntry(Number(r.id));
          e.ftsRank = idx + 1;
        });
      } catch (_) {}
    }
  }

  // 2) sqlite-vec k-NN semantic search
  const qVec = embedText(q);
  if (vecReady) {
    try {
      const vecRows = db.prepare(`
        SELECT mem_id AS id, distance
        FROM unified_memory_vec
        WHERE embedding MATCH ? AND k = ?
        ORDER BY distance ASC
      `).all(vecToBuffer(qVec), BigInt(candidateK));
      vecRows.forEach((r, idx) => {
        const e = ensureEntry(Number(r.id));
        e.vecRank = idx + 1;
        e.vecDist = Number(r.distance);
      });
    } catch (_) {}
  }

  // 3) Fallback if both FTS5 and sqlite-vec returned nothing (e.g. non-FTS environment or very short query)
  if (!scores.size) {
    try {
      const all = db.prepare(`
        SELECT id, title, content, tags FROM unified_memory
        WHERE sensitivity != 'secret'
        ORDER BY updated_at DESC LIMIT 200
      `).all();
      const scored = all.map(row => ({
        id: row.id,
        sim: cosineSim(qVec, embedText(`${row.title} ${row.content} ${row.tags}`)),
      })).filter(x => x.sim > 0.12).sort((a, b) => b.sim - a.sim).slice(0, candidateK);
      scored.forEach((r, idx) => {
        const e = ensureEntry(Number(r.id));
        e.vecRank = idx + 1;
      });
    } catch (_) {}
  }

  if (!scores.size) return [];

  // Hydrate candidate rows & apply RRF fusion
  const ids = [...scores.keys()];
  const placeholders = ids.map(() => '?').join(',');
  let rows = [];
  try {
    rows = db.prepare(`
      SELECT id, source_type, source_key, title, content, tags, company_id, sensitivity, source_ts
      FROM unified_memory
      WHERE id IN (${placeholders}) AND sensitivity != 'secret'
    `).all(...ids);
  } catch (_) {
    return [];
  }

  const RRF_K = 60;
  const results = [];
  for (const row of rows) {
    if (sourceTypes && !sourceTypes.has(row.source_type)) continue;
    if (companyId !== null && row.company_id !== null && Number(row.company_id) !== companyId) continue;

    const sc = scores.get(Number(row.id));
    // Require either FTS hit or reasonably close vector hit (distance < 1.32 on unit vectors => cosine > 0.13)
    if (sc.ftsRank === null && sc.vecDist !== null && sc.vecDist > 1.32) continue;

    let rrf = 0;
    if (sc.ftsRank !== null) rrf += 1.25 / (RRF_K + sc.ftsRank);
    if (sc.vecRank !== null) rrf += 1.0 / (RRF_K + sc.vecRank);

    // Slight recency boost
    const tsMs = Date.parse(String(row.source_ts || '').replace(' ', 'T'));
    if (Number.isFinite(tsMs)) {
      const ageDays = Math.max(0, (Date.now() - tsMs) / 86400000);
      rrf += Math.max(0, 0.004 - ageDays * 0.00002);
    }

    const snippet = String(row.content || '').replace(/\s+/g, ' ').trim().slice(0, 260);
    results.push({
      id: row.id,
      sourceType: row.source_type,
      sourceKey: row.source_key,
      title: row.title,
      snippet,
      content: row.content,
      tags: row.tags,
      companyId: row.company_id,
      sourceTs: row.source_ts,
      score: Number(rrf.toFixed(5)),
      matchedBy: [
        sc.ftsRank !== null ? 'fts5' : null,
        sc.vecRank !== null ? 'vec' : null,
      ].filter(Boolean),
    });
  }

  return results.sort((a, b) => b.score - a.score).slice(0, limit);
}

function status(opts = {}) {
  const mod = getDbMod();
  const db = opts.db || mod.db;
  const { ftsReady, vecReady } = ensureSchema(opts.db || null, opts.vecLoaded !== undefined ? opts.vecLoaded : null);
  let total = 0;
  const byType = {};
  try {
    const rows = db.prepare('SELECT source_type, COUNT(*) AS n FROM unified_memory GROUP BY source_type').all();
    for (const r of rows) {
      byType[r.source_type] = Number(r.n);
      total += Number(r.n);
    }
  } catch (_) {}
  return {
    ok: true,
    ftsReady,
    vecReady,
    vecLoaded: !!mod.vecLoaded,
    vecDim: VEC_DIM,
    total,
    byType,
    lastSyncAt: _lastSyncAt ? new Date(_lastSyncAt).toISOString() : null,
  };
}

function formatForPrompt(hits, maxChars = 700) {
  if (!Array.isArray(hits) || !hits.length) return '';
  const labels = {
    meeting: 'Toplantı',
    biz_account: 'Hesap',
    biz_activity: 'Aktivite',
    task: 'Görev',
    chat_summary: 'Sohbet',
    memory: 'Hafıza',
  };
  let out = '';
  for (const h of hits) {
    const line = `- [${labels[h.sourceType] || h.sourceType}] ${h.title ? h.title + ': ' : ''}${h.snippet.slice(0, 150)}\n`;
    if (out.length + line.length > maxChars) break;
    out += line;
  }
  return out.trim();
}

module.exports = {
  VEC_DIM,
  embedText,
  ensureSchema,
  upsert,
  syncAll,
  ensureSynced,
  search,
  status,
  formatForPrompt,
};
