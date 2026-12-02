// Mergen OS - Skill Factory v2 onayli arac govdesi (Faz 4): `skill_factory_draft` (core/tools.js, risk 'write').
// Mevcut onay mekanizmasi: 'write' riskli arac ajan tarafindan dogrudan calistirilamaz, onay kuyruguna duser.
// Ek savunma: bu govde yalniz ayni arac + ayni argumanlarla BEKLEYEN bir onay kaydi varken (agent.decide onay aninda) yazar.
// Yazdigi tek yer workspace/skill-drafts/<ad>/. skills/, kayit, workflow/schedule, izin/arac listesi, paket, ag, surec YOK.
'use strict';
const L = require('./lifecycle');
const G = require('./gap');

const TOOL = 'skill_factory_draft';

// Onay kanitini dogrular: ayni arac + birebir ayni argumanlarla bekleyen (karar anindaki) kayit
function approvalFor(args) {
  const { db } = require('../../core/db');
  const row = db.prepare("SELECT id FROM approvals WHERE tool=? AND status='pending' AND args=? ORDER BY id DESC LIMIT 1").get(TOOL, JSON.stringify(args));
  return row ? row.id : null;
}

async function run(args = {}, { root = L.draftsRoot(), now = () => new Date() } = {}) {
  let killed = false; try { killed = require('../../core/guard').killed(); } catch (e) { killed = true; }
  if (killed) throw new Error('Kill switch aktif; taslak olusturulmadi.');
  const id = approvalFor(args);
  if (!id) throw new Error('Onay gerekli: skill_factory_draft yalniz onay kuyrugundan onaylandiginda taslak yazar. Hicbir dosya yazilmadi.');
  if (typeof args.intent !== 'string' || args.intent.trim().length < 8) throw new Error('intent en az 8 karakter olmali');
  const d = require('./draft-v2').createDraft({ intent: args.intent, name: args.name || null, approvalRef: 'approval:' + id }, { root, now: now() });
  let evaluation = null, gate = null;
  try {
    const ev = await require('./evaluator').evaluateDraft(d.dir, { now });
    evaluation = { pass: ev.pass, timeout: ev.timeout, violations: ev.violations.length };
    if (ev.pass) { const g = require('../release-gate').draftGate(d.dir, { now }); gate = { pass: g.pass, failures: g.failures }; }
  } catch (e) { evaluation = evaluation || { pass: false, error: String(e.message).slice(0, 200) }; }
  const state = L.read(d.dir).state;
  return { message: G.STATUS_MESSAGE.join('\n'), draft: d.name, location: 'workspace/skill-drafts/' + d.name, state, evaluation, gate, approval: id,
    draftOnly: true, active: false, registered: false, promotion: 'Human promotion required (separate phase); no production promotion exists in this phase.',
    requestedRisksNotGranted: d.requestedRisks };
}

module.exports = { TOOL, run, approvalFor };
