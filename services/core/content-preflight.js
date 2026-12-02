// Mergen OS - Icerik uygunluk on kontrolu (content eligibility preflight / maliyet kapisi). Voice activation stabilization.
// AMAC: bir icerik adayi (ozellikle video) storyboard/LLM/render/TTS/publish asamasina GECMEDEN once, ucuz ve
// deterministik bicimde durdurmak. SAF karar: ag yok, LLM yok, DB yok, dosya yok, arac/connector cagrisi yok.
// Hata veya eksik baglam = fail-closed. Kaynak metni loglanmaz (yalniz ozet). Gizli deger alinmaz.
// Karar bir "bilet" ile doner; asagi akis giris noktalari bileti dogrulamadan calismaz (CONTENT_PREFLIGHT_REQUIRED).
'use strict';
const crypto = require('crypto');
const VoicePolicy = require('../voice/policy');

const PREFLIGHT_VERSION = 'content-preflight/1';
const OUTPUT_TYPES = Object.freeze(['video', 'text_briefing', 'research_candidate']);
const ORIGINS = Object.freeze(['trend_radar', 'workflow', 'manual', 'other']);
const NARRATION = Object.freeze(['required', 'optional', 'none']);
const COST = Object.freeze(['none', 'low', 'medium', 'high']);
const BUDGET = Object.freeze(['ok', 'uncertain', 'blocked']);
const SECRET_FIELD = /(api[-_]?key|token|secret|passw|authorization|cookie|credential|bearer|private[-_]?key)/i;
const FIELDS = Object.freeze(['candidateId', 'outputType', 'origin', 'channels', 'narrationRequirement', 'selectedProvider', 'useContext', 'renderIntent', 'exportIntent', 'publishIntent',
  'interactiveUserIntent', 'background', 'killSwitch', 'budgetState', 'policyVersion', 'locale']);
const MESSAGES = Object.freeze({
  CONTENT_ALLOWED: 'Allowed.',
  CONTENT_NARRATION_PROVIDER_REQUIRED: 'Video generation deferred: narration provider required. No storyboard, render, or publish attempt was made.',
  VIDEO_LOCALE_NOT_SUPPORTED: 'Video generation deferred: video narration is available in English only. No storyboard, render, or publish attempt was made.',
  CONTENT_VIDEO_PIPELINE_POLICY_BLOCKED: 'Video generation deferred by policy. No storyboard, render, or publish attempt was made.',
  CONTENT_PREFLIGHT_REQUIRED: 'A valid content preflight result is required before this step.',
  CONTENT_PREFLIGHT_INVALID: 'The content preflight request is not valid.',
  CONTENT_KILL_SWITCH_ACTIVE: 'Paused: kill switch is on.',
  CONTENT_BUDGET_UNCERTAIN: 'Paused: no explicit cost budget allows model usage.',
  CONTENT_BUDGET_BLOCKED: 'Paused: cost budget is exhausted.',
  CONTENT_OUTPUT_NOT_PUBLISHABLE: 'This output cannot be rendered, exported or published.',
});
const SECRET = crypto.randomBytes(32);            // surec basina; bilet baska surecte/yeniden baslatmada gecersizdir
const sign = o => crypto.createHmac('sha256', SECRET).update(JSON.stringify([o.candidateId, o.outputType, o.origin, o.decision, o.reasonCode, o.policyVersion, o.preflightVersion, o.estimatedCostClass, o.downstream])).digest('hex');
const sourceHash = s => crypto.createHash('sha256').update(String(s == null ? '' : s)).digest('hex').slice(0, 16);

// Video seslendirme yetenegi: render/export baglaminda izinli bir ses saglayicisi var mi? (bugun: yok)
function narrationCapability() {
  // Yerel render modu (kullanici ayari): Ingilizce video seslendirmesi yerel Kokoro ile, yalniz onaya bagli render biletiyle yapilir.
  try { if (require('../video/studio-render').modeOn()) return { available: true, providers: ['kokoro_local'], checked: ['kokoro_local'], policyVersion: VoicePolicy.POLICY_VERSION, via: 'local_render_mode' }; } catch (e) {}
  const providers = Object.keys(VoicePolicy.PROVIDERS).filter(p => !VoicePolicy.PROVIDERS[p].testOnly);
  const usable = providers.filter(p => VoicePolicy.narrationDecision(p, 'video_narration').allowed === true);
  return { available: usable.length > 0, providers: usable, checked: providers, policyVersion: VoicePolicy.POLICY_VERSION };
}

function result(input, decision, reasonCode, estimatedCostClass, downstream) {
  const o = { preflightVersion: PREFLIGHT_VERSION, candidateId: String(input.candidateId), outputType: input.outputType, origin: input.origin, decision, reasonCode,
    policyVersion: VoicePolicy.POLICY_VERSION, estimatedCostClass, downstream: Object.freeze(downstream), autoRetry: false, message: MESSAGES[reasonCode] };
  o.sig = sign(o); return Object.freeze(o);
}
const invalid = why => Object.freeze({ preflightVersion: PREFLIGHT_VERSION, candidateId: null, outputType: null, origin: null, decision: 'blocked', reasonCode: 'CONTENT_PREFLIGHT_INVALID', policyVersion: VoicePolicy.POLICY_VERSION,
  estimatedCostClass: 'none', downstream: Object.freeze([]), autoRetry: false, message: MESSAGES.CONTENT_PREFLIGHT_INVALID, detail: why, sig: null });

// Saf karar. input: FIELDS. killSwitch ve budgetState cagiran tarafindan verilir (bu fonksiyon hicbir sey okumaz).
function evaluate(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return invalid('input');
  for (const k of Object.keys(input)) { if (SECRET_FIELD.test(k)) return invalid('secret-bearing field'); if (!FIELDS.includes(k)) return invalid('unknown field'); }
  if (typeof input.candidateId !== 'string' || !/^[A-Za-z0-9:_-]{4,80}$/.test(input.candidateId)) return invalid('candidateId');
  if (!OUTPUT_TYPES.includes(input.outputType)) return invalid('outputType');
  if (!ORIGINS.includes(input.origin)) return invalid('origin');
  if (typeof input.killSwitch !== 'boolean') return invalid('killSwitch');
  if (input.policyVersion !== VoicePolicy.POLICY_VERSION) return invalid('policyVersion');
  if (input.outputType === 'video') {
    if (!NARRATION.includes(input.narrationRequirement)) return invalid('narrationRequirement');
    // Video: seslendirme fiilen zorunlu. Secilen saglayici (varsa) render baglaminda izinli olmali; edge_tts/kokoro_local/bilinmeyen = degil.
    const cap = narrationCapability();
    const sel = input.selectedProvider;
    const selOk = sel == null ? cap.available : (typeof sel === 'string' && cap.providers.includes(sel));
    if (input.narrationRequirement === 'none') return result(input, 'deferred', 'CONTENT_VIDEO_PIPELINE_POLICY_BLOCKED', 'none', []);   // sessiz video hatti yok
    // Dil beyan edilmisse ve video seslendirme o dilde tanimli degilse (yalniz en-US / en-GB): ertelenir.
    if (input.locale !== undefined && input.locale !== null && !VoicePolicy.videoCapability(input.locale).available) return result(input, 'deferred', 'VIDEO_LOCALE_NOT_SUPPORTED', 'none', []);
    if (!selOk) return result(input, 'deferred', 'CONTENT_NARRATION_PROVIDER_REQUIRED', 'none', []);
    if (input.killSwitch) return result(input, 'blocked', 'CONTENT_KILL_SWITCH_ACTIVE', 'none', []);
    if (input.budgetState !== 'ok') return result(input, 'blocked', input.budgetState === 'blocked' ? 'CONTENT_BUDGET_BLOCKED' : 'CONTENT_BUDGET_UNCERTAIN', 'none', []);
    return result(input, 'allowed', 'CONTENT_ALLOWED', 'high', ['storyboard', 'render']);
  }
  // Metin ciktilari: asla render/export/publish asamasina gecemez
  if (input.renderIntent || input.exportIntent || input.publishIntent) return result(input, 'blocked', 'CONTENT_OUTPUT_NOT_PUBLISHABLE', 'none', []);
  if (input.killSwitch) return result(input, 'blocked', 'CONTENT_KILL_SWITCH_ACTIVE', 'none', []);
  if (!BUDGET.includes(input.budgetState)) return invalid('budgetState');
  if (input.budgetState !== 'ok') return result(input, 'blocked', input.budgetState === 'blocked' ? 'CONTENT_BUDGET_BLOCKED' : 'CONTENT_BUDGET_UNCERTAIN', 'none', []);
  return result(input, 'allowed', 'CONTENT_ALLOWED', 'low', ['text']);
}

// Bilet dogrulama: eksik, baska surecten, degistirilmis veya beklenen turle uyusmayan sonuc gecersizdir
function verify(pf, { outputType } = {}) {
  if (!pf || typeof pf !== 'object' || typeof pf.sig !== 'string' || pf.preflightVersion !== PREFLIGHT_VERSION) return false;
  let good = false; try { const a = Buffer.from(sign(pf), 'hex'), b = Buffer.from(pf.sig, 'hex'); good = a.length === b.length && crypto.timingSafeEqual(a, b); } catch (e) { good = false; }
  if (!good || pf.policyVersion !== VoicePolicy.POLICY_VERSION) return false;
  return outputType ? pf.outputType === outputType : true;
}
const fail = (code, extra) => Object.assign(new Error(`${code}: ${MESSAGES[code] || code}`), { code, contentPreflight: true, deferred: /NARRATION_PROVIDER_REQUIRED|VIDEO_PIPELINE_POLICY_BLOCKED/.test(code), ...(extra || {}) });

// Asagi akis giris noktalari (storyboard, render, video motoru) bunu cagirir. Gecerli + 'allowed' + istenen adim yoksa durur.
function requireVideo(pf, step) {
  if (!verify(pf, { outputType: 'video' })) throw fail('CONTENT_PREFLIGHT_REQUIRED');
  if (pf.decision !== 'allowed') throw fail(pf.reasonCode);
  if (step && !pf.downstream.includes(step)) throw fail('CONTENT_PREFLIGHT_REQUIRED');
  return true;
}
function requireText(pf) {
  if (!verify(pf) || pf.outputType === 'video') throw fail('CONTENT_PREFLIGHT_REQUIRED');
  if (pf.decision !== 'allowed' || !pf.downstream.includes('text')) throw fail(pf.reasonCode);
  return true;
}

// Canli sarmalayici: kill switch ve butce durumunu OKUR (yazmaz) ve saf karari verir. Okuma hatasi = fail-closed.
function liveState() {
  let killSwitch = true; try { killSwitch = !!require('./guard').killed(); } catch (e) { killSwitch = true; }
  let budgetState = 'uncertain';
  try { const st = require('../operator/cost-guard').status(); if (st.some(x => x.state === 'blocked')) budgetState = 'blocked'; else if (st.length && st.every(x => x.state === 'ok' || x.state === 'warning') && st.some(x => x.state === 'ok')) budgetState = 'ok'; } catch (e) { budgetState = 'uncertain'; }
  return { killSwitch, budgetState };
}
function forVideo({ candidateId, origin, channels = [], selectedProvider = null, background = true, interactiveUserIntent = false, locale } = {}) {
  return evaluate({ candidateId, outputType: 'video', origin, channels, narrationRequirement: 'required', selectedProvider, useContext: 'video_narration', renderIntent: true, exportIntent: true, publishIntent: false,
    interactiveUserIntent, background, ...liveState(), policyVersion: VoicePolicy.POLICY_VERSION, ...(locale === undefined || locale === null ? {} : { locale }) });
}
function forResearch({ candidateId, origin = 'trend_radar' } = {}) {
  return evaluate({ candidateId, outputType: 'research_candidate', origin, channels: [], renderIntent: false, exportIntent: false, publishIntent: false, interactiveUserIntent: false, background: true, ...liveState(), policyVersion: VoicePolicy.POLICY_VERSION });
}
// Kullaniciya/araca donen guvenli "ertelendi" yaniti (hata degil; yan etki yok)
const deferredReply = pf => ({ deferred: true, decision: pf.decision, reasonCode: pf.reasonCode, message: pf.message, autoRetry: false, storyboard: false, render: false, publish: false, policyVersion: pf.policyVersion });

module.exports = { PREFLIGHT_VERSION, OUTPUT_TYPES, ORIGINS, NARRATION, COST, BUDGET, MESSAGES, FIELDS, sourceHash, narrationCapability, evaluate, verify, requireVideo, requireText, liveState, forVideo, forResearch, deferredReply, fail };
