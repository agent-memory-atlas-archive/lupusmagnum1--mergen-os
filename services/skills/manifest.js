// Mergen OS - Skill manifest/policy dogrulayici (Faz 7). Bilinmeyen alan/deger = gecersiz (fail-closed).
const RISKS = require('../core/risk').RISKS;   // tek kaynak (borc haritasi 2)
const MODES = ['active', 'draft-only', 'passive', 'disabled'];
const TEST_BEHAVIORS = ['run', 'mock', 'block'];
const REQUIRED = ['name', 'version', 'description', 'risk', 'defaultMode', 'requiresApproval', 'externalEffects', 'allowedTools', 'blockedTools', 'inputs', 'outputs', 'evidence', 'rollback', 'testModeBehavior'];
const POLICY_KEYS = ['allowedModules', 'network', 'fsWrite', 'cloudLLM', 'budgetUSD', 'maxRunMs', 'scopes'];
// Hicbir skill'in allowedTools listesine giremeyecek araclar (yayin, gonderim, para, sistem, eski kabuk yollari)
const FORBIDDEN_TOOLS = /^(youtube_publish|youtube_upload|instagram_|tiktok_|x_post|social_publish|product_publish|trade_|send_|gw_send|telegram_send|slack_send|run_powershell|shell|exec|pc_control|openclaw|schedule_create|schedule_delete|self_improve|kill_switch)/;
const NAME = /^[a-z][a-z0-9-]{1,48}$/;
const SEMVER = /^\d+\.\d+\.\d+$/;
const RANK = Object.fromEntries(RISKS.map((r, i) => [r, i]));

function validate(m, p) {
  const errors = [];
  if (!m || typeof m !== 'object') return { ok: false, errors: ['manifest nesne degil'] };
  for (const k of REQUIRED) if (!(k in m)) errors.push(`eksik alan: ${k}`);
  for (const k of Object.keys(m)) if (!REQUIRED.includes(k)) errors.push(`bilinmeyen alan: ${k}`);
  if ('name' in m && !NAME.test(String(m.name))) errors.push('name: kucuk harf, rakam ve tire');
  if ('version' in m && !SEMVER.test(String(m.version))) errors.push('version: x.y.z');
  if ('description' in m && (typeof m.description !== 'string' || m.description.length < 10)) errors.push('description en az 10 karakter');
  if ('risk' in m && !RISKS.includes(m.risk)) errors.push(`risk: ${RISKS.join('|')}`);
  if ('defaultMode' in m && !MODES.includes(m.defaultMode)) errors.push(`defaultMode: ${MODES.join('|')}`);
  if ('testModeBehavior' in m && !TEST_BEHAVIORS.includes(m.testModeBehavior)) errors.push(`testModeBehavior: ${TEST_BEHAVIORS.join('|')}`);
  for (const k of ['requiresApproval', 'externalEffects']) if (k in m && typeof m[k] !== 'boolean') errors.push(`${k}: boolean`);
  for (const k of ['allowedTools', 'blockedTools', 'inputs', 'outputs', 'evidence']) if (k in m && !Array.isArray(m[k])) errors.push(`${k}: dizi`);
  if ('rollback' in m && (typeof m.rollback !== 'string' || !m.rollback.trim())) errors.push('rollback: aciklama gerekli');
  // Tutarlilik kurallari
  if (RANK[m.risk] >= RANK.write && m.requiresApproval !== true) errors.push('risk write/external/money ise requiresApproval=true olmali');
  if (m.externalEffects === true && (m.requiresApproval !== true || RANK[m.risk] < RANK.external)) errors.push('externalEffects=true ise risk>=external ve requiresApproval=true olmali');
  if (m.defaultMode === 'active' && (RANK[m.risk] > RANK.internal || m.externalEffects)) errors.push('yalnizca read/internal ve dis etkisiz skill varsayilan active olabilir');
  for (const t of m.allowedTools || []) { if (FORBIDDEN_TOOLS.test(String(t))) errors.push(`yasak arac allowedTools icinde: ${t}`); if ((m.blockedTools || []).includes(t)) errors.push(`arac hem izinli hem engelli: ${t}`); }
  if (p !== undefined) {
    if (!p || typeof p !== 'object') errors.push('policy nesne degil');
    else {
      for (const k of POLICY_KEYS) if (!(k in p)) errors.push(`policy eksik alan: ${k}`);
      for (const k of Object.keys(p)) if (!POLICY_KEYS.includes(k)) errors.push(`policy bilinmeyen alan: ${k}`);
      if (!Array.isArray(p.allowedModules)) errors.push('policy.allowedModules: dizi');
      if (p.network !== false) errors.push('policy.network: false olmali (skill dogrudan ag kullanamaz)');
      if (p.cloudLLM !== false) errors.push('policy.cloudLLM: false olmali (LLM cagrisi mevcut yonlendirici ve onay uzerinden)');
      if (!(p.fsWrite === false || (typeof p.fsWrite === 'string' && /^(data\/(proofs|exports|skill-packages)|workspace\/(research|runbooks|skill-drafts))$/.test(p.fsWrite)))) errors.push('policy.fsWrite: false veya izinli yerel cikti klasoru');
      if (typeof p.budgetUSD !== 'number' || p.budgetUSD < 0) errors.push('policy.budgetUSD: >=0 sayi');
      if (!Number.isInteger(p.maxRunMs) || p.maxRunMs < 100 || p.maxRunMs > 120000) errors.push('policy.maxRunMs: 100..120000');
      if (!Array.isArray(p.scopes)) errors.push('policy.scopes: dizi');
    }
  }
  return { ok: errors.length === 0, errors };
}
module.exports = { validate, RISKS, MODES, REQUIRED, POLICY_KEYS, FORBIDDEN_TOOLS, RANK };
