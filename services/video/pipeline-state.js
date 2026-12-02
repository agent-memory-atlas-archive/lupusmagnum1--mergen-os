// Mergen OS - Video hatti durumu (video-pipeline-state/1). Video hatti plani P2 (docs/VIDEO-HATTI-PLANI.md, 2026-10-17).
// Icerik kaydinin durumu + onay kuyrugu (render/yayin istegi) + kanal baglantisi + Studio kuyrugu -> TEK "simdi ne bekleniyor" cevabi.
// HUD (Content Pipeline paneli, Video Studio katmani) ve araclar (content_list) ayni fonksiyonu kullanir; boylece model durumu tahmin etmez.
// Gerekce (yeni dosya): bu bilgiler bes ayri yerde (content, approvals, youtube, studio, render-backlog) ve hicbiri digerine bakmiyordu.
// stateOf SAF; annotate yalniz OKUR (yazma, onay, render yok).
'use strict';
const VERSION = 'video-pipeline-state/1';
const L = (tr, en) => ({ tr, en });
const RENDERING = new Set(['queued', 'rendering', 'qc', 'qc_review']);
const NOT_SUBMITTED = new Set(['awaiting_approval', 'deferred', 'idea', 'planned', 'cancelled']);

// row: { id, status, error }. o: { renderApprovalId, publishApprovalId, connected, renderingNow }
function stateOf(row = {}, o = {}) {
  const s = String(row.status || ''), id = Number(row.id) || null;
  // next: kullaniciya/modele soylenecek cumle (TR); hint: arayuz icin TR/EN
  const out = (stage, label, action, hint, extra = {}) => ({ stage, label, action, next: hint.tr, hint, pendingApprovalId: extra.pendingApprovalId || null, contentId: id });
  const ra = o.renderApprovalId, pa = o.publishApprovalId, err = row.error ? ': ' + String(row.error).slice(0, 120) : '';
  if (ra) return out('render_approval', L('Render onayınızı bekliyor', 'Waiting for your render approval'), 'approve', L(`Onaylar ekranında #${ra} render onayınızı bekliyor.`, `Approval #${ra} is waiting for your render approval.`), { pendingApprovalId: ra });
  if (RENDERING.has(s) || o.renderingNow) return out('rendering', L('Render ediliyor', 'Rendering'), 'cancel', L('Render sırada ya da sürüyor; bitince Galeri\'de görünür.', 'Rendering is queued or running; it appears in the Gallery when done.'));
  if (s === 'ready' && pa) return out('publish_approval', L('Yayın onayınızı bekliyor', 'Waiting for your publish approval'), 'approve', L(`Onaylar ekranında #${pa} yayın onayınızı bekliyor.`, `Approval #${pa} is waiting for your publish approval.`), { pendingApprovalId: pa });
  if (s === 'ready') return o.connected ? out('ready', L('Hazır', 'Ready'), 'request_publish', L('Video hazır (Galeri). Yayın için onay istenebilir.', 'The video is ready (Gallery). You can request publish approval.'))
    : out('ready_no_channel', L('Hazır — kanal bağlı değil', 'Ready — no channel connected'), 'connect', L('Video hazır (Galeri). Yayın için önce YouTube kanalını Setup Center\'dan bağlayın.', 'The video is ready (Gallery). Connect your YouTube channel in Setup Center to publish.'));
  if (s === 'published') return out('published', L('Yayınlandı', 'Published'), 'open', L('Yayınlandı.', 'Published.'));
  if (s === 'archived') return out('archived', L('Arşivlendi', 'Archived'), null, L('Arşivlendi (silinmedi).', 'Archived (not deleted).'));
  if (s === 'failed') return out('error', L('Hata', 'Failed'), 'submit', L('Render başarısız' + err + '. Yeniden onaya sunulabilir.', 'Render failed' + err + '. You can submit it again.'));
  if (NOT_SUBMITTED.has(s)) return out('not_submitted', L('Onaya sunulmadı', 'Not submitted'), 'submit', L('Render için onay isteği yok. "Onaya sun" tek istek bırakır.', 'No render approval request yet. "Submit for approval" leaves one request.'));
  return out('unknown', L('Bilinmiyor', 'Unknown'), null, L('Durum: ' + s, 'Status: ' + s));
}

// Bekleyen onaylar: { render: {contentId: approvalId}, publish: {contentId: approvalId} }
function pendingApprovals(rows) {
  const out = { render: {}, publish: {} };
  for (const r of rows || []) { let a = null; try { a = typeof r.args === 'string' ? JSON.parse(r.args) : r.args; } catch (e) { continue; } const id = Number(a && a.id); if (!Number.isInteger(id) || id < 1) continue;
    const k = r.tool === 'youtube_publish' ? 'publish' : r.tool === 'video_studio_render' ? 'render' : null; if (k && out[k][id] === undefined) out[k][id] = r.id; }
  return out;
}

function annotate(rows, services = {}, deps = {}) {
  let pend = { render: {}, publish: {} };
  try { pend = pendingApprovals(deps.pending ? deps.pending() : require('../core/db').db.prepare("SELECT id, tool, args FROM approvals WHERE status='pending' AND tool IN ('video_studio_render','youtube_publish') ORDER BY id DESC LIMIT 200").all()); } catch (e) {}
  let current = null; try { const st = services.studio && services.studio.status(); current = st && st.current ? Number(st.current.id || st.current) : null; } catch (e) {}
  const yt = services.youtube; const conn = {}; const connected = ch => { const k = ch || 'mergen'; if (conn[k] === undefined) { try { conn[k] = !!(yt && yt.connected(k)); } catch (e) { conn[k] = false; } } return conn[k]; };
  return (rows || []).map(r => ({ ...r, pipeline: stateOf(r, { renderApprovalId: pend.render[r.id] || null, publishApprovalId: pend.publish[r.id] || null, connected: connected(r.channel), renderingNow: current === r.id }) }));
}

module.exports = { VERSION, stateOf, pendingApprovals, annotate };
