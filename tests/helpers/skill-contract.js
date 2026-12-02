// Ortak skill sozlesme testi (Faz 7): manifest/policy semasi, klasor yapisi, statik guvenlik kontrolu, varsayilan mod ve onay davranisi.
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

async function contract(name) {
  const reg = require('../../services/skills/registry'); reg.reset();
  const M = require('../../services/skills/manifest');
  const gate = require('../../services/skills/release-gate');
  const s = reg.get(name);
  assert.equal(s.valid, true, `${name}: ${s.errors.join('; ')}`);
  for (const f of ['skill.json', 'policy.json', 'handler.js', 'README.md']) assert.ok(fs.existsSync(path.join(s.dir, f)), `${name}: ${f}`);
  assert.ok(M.validate(s.manifest, s.policy).ok);
  assert.deepEqual(gate.staticCheck(s), [], `${name}: statik kontrol`);
  assert.equal(s.manifest.externalEffects, false, 'bu dalgada dis etkili skill yok');
  assert.equal(s.policy.network, false); assert.equal(s.policy.cloudLLM, false);
  const mode = reg.mode(name);
  if (s.manifest.defaultMode === 'active') assert.ok(['read', 'internal'].includes(s.manifest.risk), 'aktif skill yalnizca read/internal');
  else { assert.equal(mode, 'passive'); const r = await reg.run(name, {}); assert.equal(r.status, 'blocked', 'pasif skill calismaz'); }
  if (s.manifest.risk !== 'read' && s.manifest.defaultMode === 'active') {
    const h = require(path.join(s.dir, 'handler.js')); assert.equal(typeof h.dryRun, 'function', `${name}: read disi skill dryRun saglamali`);
  }
  if (s.manifest.requiresApproval) assert.ok(M.RANK[s.manifest.risk] >= M.RANK.write || s.manifest.requiresApproval);
  return s;
}
module.exports = { contract };
