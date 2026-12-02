// Mergen OS - Onayli Studio render bileti (video-render-ticket/1). Canary'deki tek seferlik kapi belirtecinin Studio / uzun video karsiligi.
// Uc kod kapisi (REAL_RENDER_ENABLED, EXECUTION_MODE, CANARY_BRIDGE_ENABLED) KAPALI kalir; Studio render'i yalniz gecerli bir biletle calisir.
// - Bilet YALNIZ `studio-render.authorize` tarafindan verilir (onayli arac calistirmasi veya yerel HUD'daki acik render onayi).
// - Bilet tam olarak (icerik kimligi + storyboard ozeti) ikilisine baglidir, TEK kullanimliktir ve suresi dolar. Yalniz bellektedir:
//   Mergen yeniden baslarsa bekleyen biletler kaybolur ve render ertelenir (yeniden onay gerekir).
// - Python tarafi (studio/render_ticket.py) ayni bileti ikinci kez dogrular: is klasorundeki isaret dosyasi + ortamdan gelen gizli deger.
// Ag, DB, alt surec YOK. Dosya yazimi yalniz `writeMarker` ile, cagiran render'in kendi is klasorune.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const TICKET_VERSION = 'video-render-ticket/1';
const TTL_MS = 6 * 3600 * 1000;          // kuyrukta bekleme payi (uzun video 15-40 dk surer; birkac is arka arkaya bekleyebilir)
const RUN_TTL_MS = 90 * 60 * 1000;       // Python tarafinda gecerlilik: render baslangicindan itibaren
const MARKER = 'render-ticket.json';
const ENV = 'MERGEN_RENDER_TICKET';
const sha = v => crypto.createHash('sha256').update(v).digest('hex');
const fail = code => Object.assign(new Error(code), { code, renderTicket: true });
const idOk = id => Number.isInteger(id) && id > 0;

let tickets = new Map();   // contentId -> { storyboardHash, by, issuedAt, expiresAt }
let clock = () => Date.now();

const storyboardHash = storyboard => sha(String(storyboard == null ? '' : storyboard));

function issue({ contentId, storyboard, by, approvalId = null } = {}) {
  if (!idOk(contentId) || typeof storyboard !== 'string' || !storyboard.trim()) throw fail('RENDER_TICKET_SCOPE_REQUIRED');
  if (!['approval', 'standing', 'hud'].includes(by)) throw fail('RENDER_TICKET_ISSUER_REQUIRED');
  const now = clock(); const t = { storyboardHash: storyboardHash(storyboard), by, approvalId: by === 'approval' && idOk(approvalId) ? approvalId : null, issuedAt: now, expiresAt: now + TTL_MS };   // approvalId: yayin koken kaydi icin (studio-provenance.js)
  tickets.set(contentId, t); return { contentId, storyboardHash: t.storyboardHash, by, expiresAt: new Date(t.expiresAt).toISOString(), ticketVersion: TICKET_VERSION };
}

// Tek kullanim: gecerliyse bileti TUKETIR ve Python icin tek seferlik gizli deger uretir. Gecersizse null (render ertelenir).
function redeem(contentId, storyboard) {
  const t = tickets.get(contentId); if (!t) return null; tickets.delete(contentId);
  if (clock() >= t.expiresAt || t.storyboardHash !== storyboardHash(storyboard)) return null;
  return { contentId, by: t.by, approvalId: t.approvalId, storyboardHash: t.storyboardHash, secret: crypto.randomBytes(24).toString('hex') };
}

// Is klasorune isaret dosyasi: Python gizli degerin ozetini, is dosyasinin ozetini ve bitis zamanini karsilastirir.
function writeMarker(dir, jobFile, redeemed) {
  if (!redeemed || !redeemed.secret) throw fail('RENDER_TICKET_REQUIRED');
  const marker = { ticketVersion: TICKET_VERSION, contentId: redeemed.contentId, ticketHash: sha(redeemed.secret), jobHash: sha(fs.readFileSync(jobFile)), expiresAt: Math.floor((clock() + RUN_TTL_MS) / 1000) };
  fs.writeFileSync(path.join(dir, MARKER), JSON.stringify(marker), 'utf-8'); return marker;
}
function clearMarker(dir) { try { fs.unlinkSync(path.join(dir, MARKER)); } catch (e) {} }

const pending = contentId => { const t = tickets.get(contentId); return !!t && clock() < t.expiresAt; };
const status = () => ({ ticketVersion: TICKET_VERSION, pending: [...tickets.keys()].filter(pending).length, persisted: false, ttlMinutes: TTL_MS / 60000, runTtlMinutes: RUN_TTL_MS / 60000 });
// Yalniz testler: saat ve durum sifirlama
function _reset(now) { tickets = new Map(); clock = typeof now === 'function' ? now : () => Date.now(); }

module.exports = { TICKET_VERSION, TTL_MS, RUN_TTL_MS, MARKER, ENV, storyboardHash, issue, redeem, writeMarker, clearMarker, pending, status, _reset };
