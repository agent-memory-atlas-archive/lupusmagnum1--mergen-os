// YALNIZ TEST: video hatti testlerinin (uzun video, studio) hattin geri kalanini sinayabilmesi icin, ses politikasini gecici
// olarak "render icin onayli saglayici var" durumuna getirir ve gecerli bir 'allowed' icerik on kontrol bileti uretir.
// Bu test yardimcisi uretim ses politikasini degistirmez; her testten sonra uretim render kapisini geri yukler.
const VoicePolicy = require('../../services/voice/policy');
const Preflight = require('../../services/core/content-preflight');

const RenderGate = require('../../services/video/render-gate');

const original = VoicePolicy.narrationDecision;
const originalGate = RenderGate.check;
function approveNarrationForTest(provider = 'kokoro_local') {
  VoicePolicy.narrationDecision = (p, ctx) => (p === provider ? Object.freeze({ allowed: true, code: 'TEST_ONLY_ALLOWED', provider: p, useContext: ctx, policyVersion: VoicePolicy.POLICY_VERSION }) : original(p, ctx));
  // Asama 2: testte render kapisi gecici olarak acilir; uretim kapisi genel render icin acik olsa da onayli istek zorunludur.
  RenderGate.check = ({ entry } = {}) => Object.freeze({ allowed: true, code: 'TEST_ONLY_ALLOWED', entry: entry || null, gateVersion: RenderGate.GATE_VERSION });
  return () => { VoicePolicy.narrationDecision = original; RenderGate.check = originalGate; };
}
// Test izinlerini geri alir (idempotent). Gercek Studio/render yolu sinanmadan once ve finally icinde cagrilir.
function restoreNarrationForTest() { VoicePolicy.narrationDecision = original; RenderGate.check = originalGate; }
function allowedTicket(over = {}) {
  return Preflight.evaluate({ candidateId: 'test:video', outputType: 'video', origin: 'manual', channels: [], narrationRequirement: 'required', selectedProvider: null, useContext: 'video_narration', renderIntent: true, exportIntent: true,
    publishIntent: false, interactiveUserIntent: true, background: false, killSwitch: false, budgetState: 'ok', policyVersion: VoicePolicy.POLICY_VERSION, ...over });
}
// Nesnenin video giris metotlarini, bilet otomatik eklenecek sekilde sarar (testteki mevcut cagri bicimleri degismesin diye)
function withVideoPreflight(obj, methods = ['start', 'approveRender', 'retry', 'create']) {
  approveNarrationForTest();
  for (const m of methods) {
    if (typeof obj[m] !== 'function' || (m === 'create' && obj.constructor && obj.constructor.name === 'LongformPipeline')) continue;
    const fn = obj[m].bind(obj); const arity = m === 'create' ? 1 : 1;
    obj[m] = (...a) => { const args = a.slice(0, arity); while (args.length < arity) args.push(undefined); return fn(...args, { preflight: allowedTicket() }); };
  }
  return obj;
}
module.exports = { approveNarrationForTest, restoreNarrationForTest, allowedTicket, withVideoPreflight };
