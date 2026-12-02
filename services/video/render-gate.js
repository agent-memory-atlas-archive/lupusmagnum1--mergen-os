// Mergen OS - Video render kapisi (video-render-gate/1). Tum render/seslendirme giris noktalari icin ortak, fail-closed kontrol.
// Gecerli bir video seslendirme istegi + ayni istege bagli onay kaydi olmadan hicbir giris noktasi ilerleyemez.
// Genel render kapisi aciktir; canary'nin ayri yurutme kapilari ve yerel mod/onay/bilet kosullari degismez.
'use strict';
const Contract = require('./narration-contract');

const GATE_VERSION = 'video-render-gate/1';
const REAL_RENDER_ENABLED = true;
const ENTRY_POINTS = Object.freeze(['studio.create', 'studio.render', 'content.render', 'longform.create', 'longform.approve_render', 'longform_pipeline.start', 'longform_pipeline.approve_render', 'longform_pipeline.retry',
  'tool.content_render', 'tool.studio_create', 'tool.longform_create']);
// Yerel render modu (kullanici ayari) acikken ilerleyebilen girisler: senaryo/storyboard uretimi ve "render'i onayla" adimlari.
// Bunlar RENDER ETMEZ. Render'in kendisi (`studio.render`) bu listede YOKTUR: yalniz onaya bagli tek seferlik biletle calisir
// (render-ticket.js; bileti studio-render.authorize verir). REAL_RENDER_ENABLED kapali kalir.
const LOCAL_MODE_ENTRIES = Object.freeze(['studio.create', 'longform.create', 'longform.approve_render', 'longform_pipeline.start', 'longform_pipeline.approve_render', 'longform_pipeline.retry', 'tool.studio_create', 'tool.longform_create']);
const stop = (code, entry) => Object.freeze({ allowed: false, code, entry: entry || null, gateVersion: GATE_VERSION, message: Contract.message(code) });

// narration: { request, approval, facts:{manifestVerified, runtimeHealthy} } — hepsi cagirandan gelir; eksikse engelli.
function check({ entry, narration } = {}) {
  if (!ENTRY_POINTS.includes(entry)) return stop('VIDEO_NARRATION_APPROVAL_REQUIRED', entry);
  if ((!narration || typeof narration !== 'object' || !narration.request) && LOCAL_MODE_ENTRIES.includes(entry) && require('./studio-render').modeOn()) return Object.freeze({ allowed: true, code: 'VIDEO_LOCAL_RENDER_MODE', entry, gateVersion: GATE_VERSION, renderNeedsTicket: true });
  if (!narration || typeof narration !== 'object' || !narration.request) return stop('VIDEO_NARRATION_APPROVAL_REQUIRED', entry);
  const v = Contract.validate(narration.request, narration.facts || {}); if (!v.ok) return stop(v.code, entry);
  if (!Contract.approvalValid(narration.approval, narration.request)) return stop('VIDEO_JOB_APPROVAL_REQUIRED', entry);
  if (!REAL_RENDER_ENABLED) return stop('VIDEO_CANARY_RENDER_NOT_ENABLED', entry);
  return Object.freeze({ allowed: true, code: 'VIDEO_NARRATION_ALLOWED', entry, gateVersion: GATE_VERSION, bindingHash: v.bindingHash, locale: v.locale, voiceId: v.voiceId });
}

// Giris noktalari bunu cagirir. `module.exports.check` uzerinden cagrilir (yalniz test yardimcisi gecici olarak degistirebilir).
function assert(entry, opts) {
  const r = module.exports.check({ entry, narration: opts && opts.narration });
  if (!r.allowed) throw Object.assign(new Error(`${r.code}: ${r.message}`), { code: r.code, videoGate: true, entry });
  return r;
}
// Sinif metotlari icin: arguman listesindeki secenek nesnesinden (preflight tasiyan) `narration` alanini bulur.
function assertFromArgs(entry, args) {
  let opts = null; for (let i = (args ? args.length : 0) - 1; i >= 0; i--) { const a = args[i]; if (a && typeof a === 'object' && !Array.isArray(a) && ('preflight' in a || 'narration' in a)) { opts = a; break; } }
  return assert(entry, opts);
}

module.exports = { GATE_VERSION, REAL_RENDER_ENABLED, ENTRY_POINTS, LOCAL_MODE_ENTRIES, check, assert, assertFromArgs };
