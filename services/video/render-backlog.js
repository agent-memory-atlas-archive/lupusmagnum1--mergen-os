// Mergen OS - Ertelenen icerik fikirleri (video-render-backlog/1): listele ve YENIDEN ONAYA SUN.
// Amac: gunluk tavan, "tek istek" kurali, kayip render bileti veya reddedilen/basarisiz render yuzunden bekleyen fikirlerin kaybolmamasi.
// Bu modul HICBIR SEY RENDER ETMEZ ve onay vermez. `resubmit` yalniz mevcut yollari yeniden calistirir:
//   - storyboard'u olmayan kisa senaryo -> BACKLOG_NEEDS_STUDIO (eski kisa video hatti 2026-10-17'de kaldirildi; model cagrilmaz)
//   - storyboard'u olan icerik    -> onay kuyruguna video_studio_render istegi (kalici izin varsa studio-render.authorize)
// Yazdigi tek sey: ertelenen icerigin durum/neden alani (`note`) ve yeniden sunma denetim kaydi.
'use strict';
const BACKLOG_VERSION = 'video-render-backlog/1';
const STATUSES = Object.freeze(['deferred', 'awaiting_approval', 'failed', 'cancelled', 'idea']);
// Toplu gozden gecirme (2026-10-17, §00a madde 2a): render edilmis, yayin bekleyen videolar da listede gorunur; yeniden sunulmaz, yalniz arsivlenir.
const REVIEW = Object.freeze(['ready']);
const BULK_MAX = 100;
// Yeniden denenebilir erteleme nedenleri (eski hattin durma kodlari; eski kayitlarda gorunur): icerik 'deferred' olarak isaretlenir
const RETRYABLE = Object.freeze(['AUTO_RENDER_REQUEST_PENDING', 'AUTO_RENDER_RENDER_RUNNING', 'AUTO_RENDER_DAILY_LIMIT']);
const REASONS = Object.freeze({
  BACKLOG_RESUBMITTED: 'The idea was submitted for approval again.',
  BACKLOG_NOT_FOUND: 'The content record was not found.',
  BACKLOG_NOT_WAITING: 'This content is not waiting (it is rendering, ready or published).',
  BACKLOG_NO_SCRIPT: 'This content has no script or storyboard to render.',
  BACKLOG_ALREADY_PENDING: 'An approval request for this content is already waiting.',
  BACKLOG_MODE_OFF: 'Local render mode is off. Turn it on in Permissions first.',
  BACKLOG_QUEUE_UNAVAILABLE: 'The approval queue is not available.',
  BACKLOG_ARCHIVED: 'Archived. Nothing was deleted; the video file stays on disk.',
  BACKLOG_NOT_ARCHIVABLE: 'Only waiting ideas and ready videos can be archived.',
  BACKLOG_BULK_EMPTY: 'Select at least one item.',
  BACKLOG_NEEDS_STUDIO: 'This idea has no storyboard yet. Ask Mergen to make it with Video Studio (content_render).',
});
const stop = (reasonCode, extra = {}) => ({ resubmitted: false, reasonCode, message: REASONS[reasonCode] || reasonCode, render: false, backlogVersion: BACKLOG_VERSION, ...extra });
const codeOf = error => { const m = /^([A-Z][A-Z0-9_]{3,60})\b/.exec(String(error || '')); return m ? m[1] : null; };
const kindOf = row => { if (!row.storyboard) return 'short_script'; try { return JSON.parse(row.storyboard).format === 'long' ? 'long' : 'studio'; } catch (e) { return 'studio'; } };

function dbIo() {
  const { db, audit } = require('../core/db');
  return { rows: limit => db.prepare(`SELECT c.id, c.niche, c.channel, c.title, c.status, c.error, c.ts, c.updated, c.storyboard, length(c.script) AS chars, (SELECT MAX(score) FROM longform_ideas i WHERE i.content_id = c.id) AS score
      FROM content c WHERE c.status IN (${STATUSES.concat(REVIEW).map(() => '?').join(',')}) AND (length(c.script) > 0 OR length(c.storyboard) > 0) ORDER BY c.id DESC LIMIT ?`).all(...STATUSES, ...REVIEW, limit),
    // Arsivleme: satir silinmez, video dosyasina dokunulmaz; onceki durum hata/not alanina yazilir (geri donus icin okunur)
    archive: (id, from) => db.prepare("UPDATE content SET status='archived', error=?, updated=datetime('now','localtime') WHERE id=? AND status=?").run('ARCHIVED_BY_USER: was ' + from, id, from),
    row: id => db.prepare('SELECT id, niche, channel, title, status, error, script, storyboard FROM content WHERE id=?').get(id) || null,
    pending: () => db.prepare("SELECT id, tool, args FROM approvals WHERE status='pending' AND tool='video_studio_render' ORDER BY id DESC LIMIT 100").all(),
    defer: (id, text) => db.prepare("UPDATE content SET status='deferred', error=?, updated=datetime('now','localtime') WHERE id=? AND status IN ('idea','deferred')").run(text, id),
    audit: (action, detail) => { try { audit('user', action, String(detail).slice(0, 200), true); } catch (e) {} } };
}
let io = null; const IO = () => io || (io = dbIo()); function useIo(x) { io = x; }

// Bekleyen onay istegi olan icerik kimlikleri: { contentId: approvalId }
function pendingMap(rows) {
  const out = {}; for (const r of rows || []) { let a = null; try { a = typeof r.args === 'string' ? JSON.parse(r.args) : r.args; } catch (e) { continue; } if (!a) continue;
    const id = Number(a.id); if (Number.isInteger(id) && id > 0 && out[id] === undefined) out[id] = r.id; }
  return out;
}

// Yeniden denenebilir bir nedenle bekleyen fikri isaretler: fikir 'deferred' olarak isaretlenir (kaybolmaz). Hata firlatmaz.
function note(contentId, reasonCode) {
  if (!RETRYABLE.includes(reasonCode)) return false; const id = Number(contentId); if (!Number.isInteger(id) || id < 1) return false;
  try { IO().defer(id, reasonCode + ': waiting; can be submitted for approval again'); return true; } catch (e) { return false; }
}

// Bekleyen fikirler: puani (varsa) yuksek olan, sonra yeni olan once. Metin tasimaz (yalniz baslik ve ozet alanlar).
function list({ limit = 50 } = {}) {
  const n = Math.max(1, Math.min(200, limit | 0 || 50)); let rows = [], pend = {}; try { rows = IO().rows(n); pend = pendingMap(IO().pending()); } catch (e) { return { backlogVersion: BACKLOG_VERSION, available: false, items: [], counts: {} }; }
  const items = rows.map(r => { const kind = kindOf(r); const reason = codeOf(r.error);
    return { id: r.id, title: String(r.title || '').slice(0, 140), channel: r.channel || null, niche: r.niche || null, status: r.status, kind, reasonCode: reason, retryable: !!reason && RETRYABLE.includes(reason), score: typeof r.score === 'number' ? r.score : null,
      scriptChars: r.chars || 0, since: r.updated || r.ts || null, pendingApprovalId: pend[r.id] || null, canResubmit: !pend[r.id] && !REVIEW.includes(r.status), canArchive: !pend[r.id] }; })
    .sort((a, b) => (b.score || 0) - (a.score || 0) || b.id - a.id);
  const counts = {}; for (const i of items) counts[i.status] = (counts[i.status] || 0) + 1;
  return { backlogVersion: BACKLOG_VERSION, available: true, items, counts, waitingForApproval: items.filter(i => i.pendingApprovalId).length };
}

// Yeniden onaya sun. ctx: { requestApproval, channel, studio }. deps yalniz testte. Hata firlatmaz; donus: { resubmitted, reasonCode, ... }.
function resubmit(contentId, ctx = {}, deps = {}) {
  const id = Number(contentId); if (!Number.isInteger(id) || id < 1) return stop('BACKLOG_NOT_FOUND');
  let row = null, pend = {}; try { row = IO().row(id); pend = pendingMap(IO().pending()); } catch (e) { return stop('BACKLOG_NOT_FOUND'); }
  if (!row) return stop('BACKLOG_NOT_FOUND'); if (!STATUSES.includes(row.status)) return stop('BACKLOG_NOT_WAITING', { status: row.status });
  if (pend[id]) return stop('BACKLOG_ALREADY_PENDING', { pendingApprovalId: pend[id] });
  if (typeof ctx.requestApproval !== 'function') return stop('BACKLOG_QUEUE_UNAVAILABLE');
  const kind = kindOf(row);
  // Storyboard yok: toplu yeniden sunma her fikir icin model cagirmasin; Studio ile uretim ayri, tek tek istenir
  if (kind === 'short_script') return stop(String(row.script || '').trim() ? 'BACKLOG_NEEDS_STUDIO' : 'BACKLOG_NO_SCRIPT', { kind });
  const SR = deps.studioRender || require('./studio-render'); if (!SR.modeOn()) return stop('BACKLOG_MODE_OFF', { kind });
  let a; try { a = ctx.requestApproval(SR.TOOL, { id, reason: 'Render: ' + String(row.title || '#' + id).slice(0, 120) + ' (resubmitted; local, no upload)' }, ctx.channel || 'hud'); } catch (e) { return stop('BACKLOG_QUEUE_UNAVAILABLE'); }
  IO().audit('render_backlog:resubmit', `#${id} ${kind} -> approval #${a && a.id}`);
  return { resubmitted: true, reasonCode: 'BACKLOG_RESUBMITTED', message: REASONS.BACKLOG_RESUBMITTED, contentId: id, kind, via: 'approval', approvalId: a && a.id, render: false, backlogVersion: BACKLOG_VERSION };
}

// Arsivle (vazgec): bekleyen fikir ya da hazir video listeden cikar. Bekleyen onay istegi olan icerik arsivlenmez (once Onaylar'da reddedilir).
function archive(contentId) {
  const id = Number(contentId); if (!Number.isInteger(id) || id < 1) return stop('BACKLOG_NOT_FOUND');
  let row = null, pend = {}; try { row = IO().row(id); pend = pendingMap(IO().pending()); } catch (e) { return stop('BACKLOG_NOT_FOUND'); }
  if (!row) return stop('BACKLOG_NOT_FOUND'); if (!STATUSES.includes(row.status) && !REVIEW.includes(row.status)) return stop('BACKLOG_NOT_ARCHIVABLE', { status: row.status });
  if (pend[id]) return stop('BACKLOG_ALREADY_PENDING', { pendingApprovalId: pend[id] });
  IO().archive(id, row.status); IO().audit('render_backlog:archive', `#${id} (${row.status})`);
  return { archived: true, reasonCode: 'BACKLOG_ARCHIVED', message: REASONS.BACKLOG_ARCHIVED, contentId: id, from: row.status, render: false, backlogVersion: BACKLOG_VERSION };
}

// Toplu islem: her kimlik tek tek ayni denetimlerden gecer (yeniden sunma yine yalniz onay istegi birakir). En cok 100 kimlik.
function bulk(action, ids, ctx = {}, deps = {}) {
  const list = [...new Set((Array.isArray(ids) ? ids : []).map(Number).filter(n => Number.isInteger(n) && n > 0))].slice(0, BULK_MAX);
  if (!list.length || !['resubmit', 'archive'].includes(action)) return { ok: false, reasonCode: 'BACKLOG_BULK_EMPTY', message: REASONS.BACKLOG_BULK_EMPTY, results: [], backlogVersion: BACKLOG_VERSION };
  const results = list.map(id => (action === 'archive' ? archive(id) : resubmit(id, ctx, deps)));
  const done = results.filter(r => r.archived || r.resubmitted).length;
  return { ok: true, action, done, skipped: results.length - done, results: results.map(r => ({ contentId: r.contentId || null, ok: !!(r.archived || r.resubmitted), reasonCode: r.reasonCode, approvalId: r.approvalId || null })), render: false, backlogVersion: BACKLOG_VERSION };
}

const TOOLS = [
  { name: 'content_backlog', risk: 'read', description: 'Bekleyen/ertelenen icerik fikirlerini listeler (ertelendi, onay bekliyor, basarisiz, iptal, hic istenmemis fikir): baslik, kanal, neden, puan, bekleyen onay. Yeniden onaya sunmak icin content_resubmit kullan.',
    parameters: { type: 'object', properties: { limit: { type: 'integer' } } }, run: a => list({ limit: (a && a.limit) || 30 }) },
  { name: 'content_resubmit', risk: 'internal', description: 'Bekleyen bir icerik fikrini (id) YENIDEN ONAYA sunar. Render BASLATMAZ ve onay vermez: yalniz onay kuyruguna istek birakir; video kullanici onaylayinca uretilir. Ayni icerik icin bekleyen istek varsa ikincisini acmaz.',
    parameters: { type: 'object', properties: { id: { type: 'integer' } }, required: ['id'] }, run: (a, c) => resubmit(a.id, { requestApproval: c.requestApproval, channel: c.channel }) },
];

module.exports = { BACKLOG_VERSION, STATUSES, REVIEW, RETRYABLE, REASONS, note, list, resubmit, archive, bulk, pendingMap, useIo, TOOLS };
