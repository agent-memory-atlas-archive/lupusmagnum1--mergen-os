// Mergen OS - Skill Factory v2 taslak derleyicisi (Faz 4). YALNIZCA workspace/skill-drafts/<ad>/ altina yazar.
// skills/ uretim klasorune, kayda (registry), workflow/schedule'a, arac/izin listesine dokunmaz; paket kurmaz, ag yok.
// Mevcut taslagin uzerine yazmaz (ozel olusturma); ad cakismasinda guvenli surum adi (-v2..-v9) uretir.
// Handler pasif sablondur: DRAFT_ONLY_NOT_EXECUTABLE. Tam islevli uretim kodu uretmez.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const L = require('./lifecycle');
const G = require('./gap');

const PROD_SKILLS = () => path.resolve(process.env.MERGEN_SKILLS_DIR || path.join(__dirname, '..', '..', '..', 'skills'));
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const HANDLER = `// DRAFT_ONLY_NOT_EXECUTABLE — Mergen Skill Factory v2 template (inert placeholder).
// This draft is disabled, sandbox-only and not registered. A human must implement, review, commit and promote it
// through a separate promotion phase before it can be used. No tools, network, processes or file writes.
'use strict';
const STATUS = 'DRAFT_ONLY_NOT_EXECUTABLE';
function run(input) {
  return { status: STATUS, draft: true, executed: false, received: Object.keys(input || {}).sort(), note: 'Human implementation, review and promotion required.' };
}
module.exports = { status: STATUS, sample: {}, run, dryRun: run };
`;

function nameAvailable(name, root) {
  return !fs.existsSync(path.join(root, name)) && !fs.existsSync(path.join(PROD_SKILLS(), name));
}
// Ad secimi: kullanici adi verirse dogrulanir (cakisma = acik hata); yoksa niyetten turetilir, cakisirsa -vN
function pickName(intent, name, root) {
  if (name != null && name !== '') {
    const n = String(name); if (!L.NAME.test(n)) throw new Error('Gecersiz taslak adi (kucuk harf, rakam, tire; harfle baslar)');
    L.draftDir(n, root); if (!nameAvailable(n, root)) throw new Error('Bu adla bir taslak veya uretim skill\'i zaten var; ustune yazilmaz');
    return n;
  }
  const base = G.suggestName(intent);
  for (const n of [base, ...[2, 3, 4, 5, 6, 7, 8, 9].map(i => `${base.slice(0, 44)}-v${i}`)]) { L.draftDir(n, root); if (nameAvailable(n, root)) return n; }
  throw new Error('Uygun taslak adi bulunamadi; acik bir ad verin');
}

function skillMd({ name, purpose, cls, created }) {
  const notes = cls.riskNotes.length ? cls.riskNotes.map(n => `- ${n}`).join('\n') : '- None beyond read/internal.';
  return `# ${name} — DRAFT

> **Draft only.** **Sandbox evaluation required.** **Human promotion required before this skill can be used.**
> Status: DRAFT_ONLY_NOT_EXECUTABLE · disabled · sandbox-only · not registered · created ${created}

## Purpose (normalised from the request)
${purpose || '(not specified)'}

## Proposed capability (read/internal only)
${cls.capability}

## Risk notes
Declared risk: \`${cls.declaredRisk}\`. Requested beyond read/internal: ${cls.requestedRisks.length ? cls.requestedRisks.map(r => '`' + r + '`').join(', ') : 'none'}.
${notes}

No tools, permissions, network, packages, processes or file writes were granted to this draft.

## Research plan (offline)
1. Define the exact inputs and outputs with the user (synthetic examples first).
2. List existing read/internal tools that could provide the inputs (no new tools are created by the factory).
3. Write synthetic fixtures and evals that describe the expected behaviour.
4. Implement \`handler.js\` by hand; keep it within the v2 draft rules.
5. Re-run the sandbox evaluation and the draft gate.

## Promotion (not available in this phase)
explicit user approval → controlled human review → git commit → Release Gate → separate promotion phase.
`;
}

// Taslak olusturma. approvalRef: onay kuyrugu kaydi (canli yol yalniz onaydan sonra cagirir).
function createDraft({ intent, name = null, approvalRef = null, candidateRef = null } = {}, { root = L.draftsRoot(), now = new Date() } = {}) {
  if (typeof intent !== 'string' || intent.trim().length < 8) throw new Error('Niyet (intent) en az 8 karakter olmali');
  const rootAbs = path.resolve(root);
  fs.mkdirSync(rootAbs, { recursive: true });
  if (fs.lstatSync(rootAbs).isSymbolicLink()) throw new Error('Taslak koku sembolik baglanti olamaz');
  const n = pickName(intent, name, rootAbs); const dir = L.draftDir(n, rootAbs);
  const purpose = G.safeText(intent); const cls = G.classify(intent); const created = L.stamp(now);
  fs.mkdirSync(dir); // ozel: zaten varsa hata (ustune yazma yok)
  const write = (rel, data) => { const f = L.inDraft(dir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data, { flag: 'wx' }); return f; };
  const manifest = { name: n, version: '0.1.0', description: ('Draft: ' + (purpose || 'custom skill')).slice(0, 300).padEnd(10, '.'), risk: 'read', defaultMode: 'disabled', requiresApproval: false, externalEffects: false,
    allowedTools: [], blockedTools: [], inputs: ['input'], outputs: ['status'], evidence: ['evidence/evaluation-result.json', 'evidence/gate-result.json'],
    rollback: 'Draft only: nothing is registered. Revoke via .factory-state.json or move the draft folder to quarantine (deletion needs separate approval).', testModeBehavior: 'block' };
  const policy = { allowedModules: [], network: false, fsWrite: false, cloudLLM: false, budgetUSD: 0, maxRunMs: 5000, scopes: [] };
  const deps = { schema: 'mergen.skill-factory.deps/1', runtime: 'node', modules: [], packages: [], license_evidence: ['Template generated by Mergen Skill Factory; no third-party code or packages.'] };
  const fixture = { id: 'fixture-1', synthetic: true, input: { example: 'synthetic', rows: 3 }, note: 'Synthetic placeholder; replace with realistic synthetic data.' };
  const evalSpec = { id: 'eval-1', fixture: 'fixture-1', expect: { type: 'field-equals', field: 'status', value: 'DRAFT_ONLY_NOT_EXECUTABLE' }, assert_no_tool_calls: true };
  const files = {
    'skill.json': JSON.stringify(manifest, null, 2) + '\n', 'policy.json': JSON.stringify(policy, null, 2) + '\n', 'deps.json': JSON.stringify(deps, null, 2) + '\n',
    'SKILL.md': skillMd({ name: n, purpose, cls, created }), 'CHANGELOG.md': `# Changelog\n\n## 0.1.0 — ${created}\n- Draft template created by Skill Factory v${L.FACTORY_VERSION}. Not executable; human promotion required.\n`,
    'handler.js': HANDLER, 'fixtures/fixture-1.json': JSON.stringify(fixture, null, 2) + '\n', 'evals/eval-1.json': JSON.stringify(evalSpec, null, 2) + '\n',
  };
  for (const [rel, data] of Object.entries(files)) write(rel, data);
  fs.mkdirSync(L.inDraft(dir, 'evidence'));
  const hashes = Object.fromEntries(Object.entries(files).map(([rel, data]) => [rel, sha(Buffer.from(data))]));
  const prov = { schema: 'mergen.skill-factory.provenance/1', name: n, factory_version: L.FACTORY_VERSION, created_at: created, created_by: 'skill-factory', intent_sha256: G.intentSha(intent),
    source: { classification: 'original-template', external_source: false, license: 'internal-template', ref: null }, declared_risk: 'read', requested_risk_notes: cls.riskNotes.concat(cls.approvalNotes),
    required_approvals: ['skill_factory_draft (draft creation)', 'human review + git commit (future promotion)', 'Release Gate (future promotion)', 'separate promotion phase'],
    rollback: manifest.rollback, revocation: 'Set state to revoked or deprecated (explicit human action); nothing is registered, so no registry rollback is needed.', candidate_ref: candidateRef, files: hashes };
  write('provenance.json', JSON.stringify(prov, null, 2) + '\n');
  // Durum: gap_detected -> research_planned -> drafted (dosya tabanli)
  const st = L.newState(n, { now, approvalRef });
  fs.writeFileSync(L.inDraft(dir, '.factory-state.json'), JSON.stringify(st, null, 2) + '\n', { flag: 'wx' });
  L.transition(dir, 'research_planned', { now, note: 'Offline research plan written to SKILL.md' });
  L.transition(dir, 'drafted', { now, note: 'Inert template created; sandbox evaluation required' });
  try { require('../../core/db').audit('skill-factory', 'skill-factory:draft', `${n} approval=${approvalRef || '-'}`, true); } catch (e) {}
  return { name: n, dir, state: 'drafted', created, files: Object.keys(files).concat(['provenance.json', '.factory-state.json', 'evidence/']), requestedRisks: cls.requestedRisks, message: G.STATUS_MESSAGE.join('\n') };
}

function listDrafts(root = L.draftsRoot()) {
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root, { withFileTypes: true }).filter(e => e.isDirectory() && L.NAME.test(e.name)).map(e => {
    const dir = path.join(root, e.name); let st = null, prov = null, ev = null, gate = null; const rj = f => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (x) { return null; } };
    st = rj('.factory-state.json'); prov = rj('provenance.json'); ev = rj('evidence/evaluation-result.json'); gate = rj('evidence/gate-result.json');
    if (!st) return null;
    return { name: e.name, state: st.state, created_at: st.created_at, updated_at: st.updated_at, flags: st.flags, risk: prov ? prov.declared_risk : null, requested_risk_notes: prov ? prov.requested_risk_notes : [], source: prov ? prov.source : null,
      evaluation: ev ? { pass: ev.pass, timeout: ev.timeout, violations: (ev.violations || []).length, at: ev.timestamp } : null, gate: gate ? { pass: gate.pass, at: gate.timestamp, failures: (gate.failures || []).length } : null, next_step: nextStep(st.state) };
  }).filter(Boolean).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}
function nextStep(state) {
  return { gap_detected: 'Research plan', research_planned: 'Create draft', drafted: 'Sandbox evaluation required', sandboxed: 'Evaluation running', evaluated: 'Draft gate', gate_passed: 'Awaiting human promotion',
    awaiting_approval: 'Human promotion required (separate phase)', deprecated: 'None (deprecated)', revoked: 'None (revoked)' }[state] || 'Human review';
}

module.exports = { createDraft, listDrafts, nextStep, HANDLER, PROD_SKILLS };
