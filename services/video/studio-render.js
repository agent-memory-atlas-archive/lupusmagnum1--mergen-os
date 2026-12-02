// Mergen OS - Studio / uzun video render yetkilendirmesi (video-studio-render/1).
// Studio 2.0 (kisa, 9:16) ve uzun video (16:9) hatlarini yerel render moduna baglar. Kendisi RENDER ETMEZ: kosullari denetler,
// tek seferlik render bileti verir (render-ticket.js) ve icerigi mevcut Studio kuyruguna alir.
// Yetki yollari (yalniz bunlar):
//   1) `video_studio_render` araci: risk 'write' -> onay kuyrugu VEYA kullanicinin verdigi kalici izin (gunluk tavanli).
//   2) Yerel HUD'daki acik "Render'i onayla" eylemi (uzun video sayfalari; onay penceresi + yalniz yerel POST); onay kuyruguna kapanmis kayit yazar.
// Kosullar: yerel render modu acik, kill switch kapali, gunluk render tavani dolmamis, senaryo Ingilizce, iddia/gizli deger denetimi temiz.
// Canary'den farki (kullanici karari 2026-10-09): Studio render'i AG kullanir (stok gorsel arama/indirme, canli piyasa verisi, site kaydi).
// Yukleme/yayin YOKTUR; ayri onaya baglidir. Uc kod kapisi kapali kalir.
'use strict';
const Ticket = require('./render-ticket');

const RENDER_VERSION = 'video-studio-render/1';
const TOOL = 'video_studio_render';
// Video dili yalniz Ingilizce (eski video/auto-render.js'ten tasindi, 2026-10-17)
const NON_ENGLISH = /[ğĞşŞıİ]|[^\p{Script=Latin}\P{L}]/u;
const RENDERABLE = Object.freeze(['awaiting_approval', 'deferred', 'failed', 'cancelled']);
const REASONS = Object.freeze({
  STUDIO_RENDER_QUEUED: 'Render was authorized and queued. Nothing is uploaded or published.',
  STUDIO_RENDER_MODE_OFF: 'Local render mode is off. Turn it on in Permissions first.',
  STUDIO_RENDER_APPROVAL_REQUIRED: 'This render needs an approval or a standing permission.',
  STUDIO_RENDER_DAILY_LIMIT: 'The daily render limit is reached.',
  STUDIO_RENDER_CONTENT_NOT_FOUND: 'The content record was not found or has no storyboard.',
  STUDIO_RENDER_STATE_INVALID: 'This content is not waiting for a render.',
  STUDIO_RENDER_UNAVAILABLE: 'The video studio is not loaded.',
  KILL_SWITCH_ACTIVE: 'Paused: kill switch is on.',
  VIDEO_LOCALE_NOT_SUPPORTED: 'Video narration is English only; this script is not English.',
  VIDEO_CLAIM_SAFETY_FAILED: 'The title or script contains a claim that is not allowed.',
  VIDEO_RAW_CONTENT_REJECTED: 'The title or script contains a secret-like value.',
});
const fail = (code, extra = {}) => Object.assign(new Error(code + ': ' + (REASONS[code] || code)), { code, studioRender: true, ...extra });

// Yerel render modu acik mi? (kapilarin ve on kontrolun ortak sorusu; okunamazsa kapali sayilir)
function modeOn() { try { return require('./render-mode').enabled() === true && require('../core/guard').killed() !== true; } catch (e) { return false; } }

function contentRow(id) { const { db } = require('../core/db'); return db.prepare('SELECT id, title, channel, niche, script, storyboard, status FROM content WHERE id=?').get(id) || null; }
function markQueued(id) { const { db, audit } = require('../core/db'); db.prepare("UPDATE content SET status='queued', error=NULL, updated=datetime('now','localtime') WHERE id=?").run(id); return audit; }

// Denetimler (yan etkisiz). Donus: { row, format }. Hata: kodlu istisna.
function check(contentId, deps = {}) {
  const RM = deps.renderMode || require('./render-mode'); const id = Number(contentId);
  if (!Number.isInteger(id) || id < 1) throw fail('STUDIO_RENDER_CONTENT_NOT_FOUND');
  let killed = true; try { killed = deps.killed ? !!deps.killed() : require('../core/guard').killed(); } catch (e) { killed = true; }
  if (killed) throw fail('KILL_SWITCH_ACTIVE');
  if (!RM.enabled()) throw fail('STUDIO_RENDER_MODE_OFF');
  const st = RM.status(); if (st.remainingToday <= 0) throw fail('STUDIO_RENDER_DAILY_LIMIT', { dailyLimit: st.dailyLimit, usedToday: st.usedToday });
  let row = null; try { row = (deps.contentRow || contentRow)(id); } catch (e) { row = null; }
  if (!row || typeof row.storyboard !== 'string' || !row.storyboard.trim()) throw fail('STUDIO_RENDER_CONTENT_NOT_FOUND');
  if (!RENDERABLE.includes(row.status)) throw fail('STUDIO_RENDER_STATE_INVALID', { status: row.status });
  const text = String(row.title || '') + '\n' + String(row.script || '');
  if (NON_ENGLISH.test(text)) throw fail('VIDEO_LOCALE_NOT_SUPPORTED');
  const Claims = require('../revenue/claims');
  if (Claims.secrets(text).length) throw fail('VIDEO_RAW_CONTENT_REJECTED');
  if (Claims.claims(text).length) throw fail('VIDEO_CLAIM_SAFETY_FAILED');
  let format = 'short'; try { format = JSON.parse(row.storyboard).format === 'long' ? 'long' : 'short'; } catch (e) { throw fail('STUDIO_RENDER_CONTENT_NOT_FOUND'); }
  return { row, format, id };
}

// HUD'daki acik "Render'i onayla" (onay penceresi + yalniz yerel POST) onay kuyruguna KAPANMIS, tek kullanimlik bir kayit olarak yazilir:
// insan karari kayda gecer ve bilet onay no tasir; boylece yayin koken kaydi kurulabilir (2026-10-17 duzeltmesi: once onay kaydi yoktu,
// yayin kapisi bu videolari reddediyordu). Kayit hicbir araci CALISTIRMAZ.
// Kullanici karari (2026-10-17): "Mergen otonom video uretip paylasabilen bir asistan olacak; yalniz yayinlama icin izin istesin."
// Kalici izinle (standing; kullanicinin /permissions'ta verdigi, gunluk tavanli izin) yapilan render da ayni bicimde kayda gecer
// (sonuc STANDING_GRANT). YAYIN degismez: youtube_publish her video icin birebir onay ister ve kalici izne acilmaz (standing-approvals EXACT_BOUND).
function recordHudApproval(contentId, kind = 'hud') {
  const { db } = require('../core/db'); const standing = kind === 'standing';
  return Number(db.prepare("INSERT INTO approvals(tool,args,reason,channel,status,result,decided_ts) VALUES (?,?,?,?,'done',?,datetime('now','localtime'))")
    .run(TOOL, JSON.stringify({ id: Number(contentId) }), standing ? 'Kalici izin (gunluk tavanli): yerel render' : "HUD: Render'i onayla (onay penceresi, yerel)", standing ? 'standing' : 'hud', standing ? 'STANDING_GRANT' : 'HUD_CONFIRMED').lastInsertRowid);
}

// Yetkilendirme: bilet + gunluk sayac + kuyruk. by: 'approval' | 'standing' | 'hud'. enqueue: cagiran verir (studio.enqueue).
function authorize(contentId, { by, enqueue, approvalId = null } = {}, deps = {}) {
  if (!['approval', 'standing', 'hud'].includes(by)) throw fail('STUDIO_RENDER_APPROVAL_REQUIRED');
  if (typeof enqueue !== 'function') throw fail('STUDIO_RENDER_UNAVAILABLE');
  const RM = deps.renderMode || require('./render-mode'); const { row, format, id } = check(contentId, deps);
  if (by === 'hud' || by === 'standing') approvalId = (deps.recordHud || recordHudApproval)(id, by);   // denetimler gectikten sonra; basarisiz istek kayit birakmaz
  const t = Ticket.issue({ contentId: id, storyboard: row.storyboard, by: by !== 'approval' && approvalId > 0 ? 'approval' : by, approvalId });
  try { RM.noteStart(); } catch (e) {}   // gunluk sayac: basarisiz render da sayilir
  const audit = (deps.markQueued || markQueued)(id); try { if (typeof audit === 'function') audit(by === 'hud' ? 'user' : 'mergen', 'studio_render:authorize', `#${id} ${format} by=${by}`, true); } catch (e) {}
  enqueue(id);
  const studio = deps.studio;
  if (studio && typeof studio.waitFor === 'function') {
    try {
      studio.waitFor(id).then(r => {
        if (r && r.ok) {
          try {
            const packager = deps.metadataPackager || require('./metadata-packager');
            packager.emitForContent(id, { renderResult: r, videoUrl: r.video });
          } catch (e) {}
        }
      }).catch(() => {});
    } catch (e) {}
  }
  return { state: 'queued', code: 'STUDIO_RENDER_QUEUED', message: REASONS.STUDIO_RENDER_QUEUED, contentId: id, title: String(row.title || '').slice(0, 100), format, authorizedBy: by, ticketExpiresAt: t.expiresAt, upload: false, publicPublish: false, renderVersion: RENDER_VERSION };
}

// `video_studio_render` arac govdesi. ctx.approved yalniz onay karari veya kalici izinle gelir (agent.runTool).
function run(args = {}, ctx = {}, deps = {}) {
  if (ctx.approved !== true) throw fail('STUDIO_RENDER_APPROVAL_REQUIRED');
  const studio = deps.studio || (ctx.services && ctx.services.studio); if (!studio || typeof studio.enqueue !== 'function') throw fail('STUDIO_RENDER_UNAVAILABLE');
  const out = authorize(args.id, { by: ctx.standing === true ? 'standing' : 'approval', approvalId: ctx.standing === true ? null : ctx.approvalId, enqueue: id => studio.enqueue(id) }, deps);
  // Is seridinden (ctx.signal) cagrildiysa render bitene kadar bekler: serit render'i gosterir, /dur N, Iptal ve kill switch render'i durdurur.
  if (!ctx.signal || typeof studio.waitFor !== 'function') return out;
  return studio.waitFor(out.contentId, ctx.signal).then(r => {
    const state = r && r.ok ? 'rendered' : r && r.error === 'iptal' ? 'cancelled' : 'failed';
    if (state === 'cancelled') throw Object.assign(new Error('Render iptal edildi.'), { code: 'JOB_CANCELLED' });
    if (state === 'failed') throw Object.assign(new Error('Render basarisiz: ' + String((r && r.error) || 'bilinmiyor').slice(0, 200)), { code: 'STUDIO_RENDER_FAILED' });
    let metadata = null;
    try {
      const packager = deps.metadataPackager || require('./metadata-packager');
      metadata = packager.emitForContent(out.contentId, { renderResult: r, videoUrl: r.video });
    } catch (e) {}
    return { ...out, state, video: r.video || null, duration: r.duration || null, metadata };
  });
}

// Video hatti plani P1 (docs/VIDEO-HATTI-PLANI.md; 2026-10-17): Studio / uzun video olusturma bittiginde TEK render yolu.
// Once modelin ayri bir arac (video_studio_render, yalniz Nova'da) cagirmasi gerekiyordu; cagirmadan "gonderdim" diyebiliyordu ve 36 video
// onaylanacak kaydi olmadan "onay bekliyor" kaldi. Simdi: yerel render modu acik ve kill switch kapaliysa
//   - kalici izin varsa (gunluk tavan) render dogrudan siraya girer (kullanici karari: otonom uretim; yayin yine birebir onay);
//   - yoksa onay kuyruguna TEK istek birakilir (ayni icerik icin bekleyen istek varsa ikincisi acilmaz).
// Hata firlatmaz; donus araca eklenir: { state: queued|awaiting_approval|not_submitted|mode_off|blocked|error, approvalId?, message }.
function afterCreate(contentId, ctx = {}, deps = {}) {
  const id = Number(contentId); if (!Number.isInteger(id) || id < 1) return null;
  const say = (state, message, extra = {}) => ({ state, message, contentId: id, ...extra });
  try {
    const killed = deps.killed ? deps.killed() : require('../core/guard').killed(); if (killed) return say('blocked', 'Kill switch acik: render istenmedi.');
    if (!(deps.modeOn || modeOn)()) return say('mode_off', 'Yerel render modu kapali: video hazir ama render baslamaz. Izinler sayfasindan acin.');
    const { row } = check(id, deps);
    const pend = (deps.pending || (() => require('./render-backlog').pendingMap(require('../core/db').db.prepare("SELECT id, tool, args FROM approvals WHERE status='pending' AND tool=? ORDER BY id DESC LIMIT 100").all(TOOL))))();
    if (pend[id]) return say('awaiting_approval', `Render onayi zaten bekliyor: Onaylar #${pend[id]}.`, { approvalId: pend[id] });
    const SA = deps.standing || require('../core/standing-approvals');
    const studio = deps.studio || (ctx.services && ctx.services.studio);
    if (studio && typeof studio.enqueue === 'function' && SA.take(TOOL, { killed: false })) {
      authorize(id, { by: 'standing', enqueue: i => studio.enqueue(i) }, deps);
      return say('queued', 'Kalici izinle render ONAY BEKLEMEDEN basladi: onay karti yok, kullaniciya "onaya sunuldu" deme, "render basladi" de (yukleme yok; yayin icin ayrica onay istenir).', { via: 'standing' });
    }
    if (typeof ctx.requestApproval !== 'function') return say('not_submitted', 'Onay kuyrugu kullanilamadi; Content Pipeline panelinden "Onaya sun" deyin.');
    const a = ctx.requestApproval(TOOL, { id, reason: 'Render: ' + String(row.title || '#' + id).slice(0, 120) + ' (yerel, yukleme yok)' });
    return say('awaiting_approval', `Render onayi istendi: Onaylar #${a && a.id}. Onaylayinca render baslar.`, { approvalId: a && a.id });
  } catch (e) { return say('error', 'Render istenemedi: ' + String(e.code || e.message).slice(0, 120), { code: e.code || null }); }
}

// Arac yaniti: olusturma sonucu 'awaiting_approval' ise afterCreate calisir; modele eski "video_studio_render iste" notu gitmez.
const withRender = (promise, ctx = {}, deps = {}) => Promise.resolve(promise).then(r => { if (!r || !r.id || r.status !== 'awaiting_approval') return r; const { next, ...rest } = r; const render = afterCreate(r.id, ctx, deps); return { ...rest, status: render && render.state === 'queued' ? 'queued' : r.status, render }; });

function status() { let rm = null; try { rm = require('./render-mode').status(); } catch (e) {} return { renderVersion: RENDER_VERSION, tool: TOOL, active: !!(rm && rm.enabled), connected: ['studio_create', 'longform_create', 'longform_pipeline'], retired: ['create_video'], network: true, upload: false, tickets: Ticket.status(), renderMode: rm }; }

function emitMetadata(contentId, opts = {}, deps = {}) {
  const packager = deps.metadataPackager || require('./metadata-packager');
  return packager.emitForContent(contentId, opts);
}

module.exports = { RENDER_VERSION, TOOL, RENDERABLE, REASONS, modeOn, check, authorize, recordHudApproval, afterCreate, withRender, run, status, emitMetadata };

