// Faz 4 / 1: Skill Factory v2 taslak dizini standardi ve dogrulayicisi. Uretim skill'leri (v1) etkilenmez.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const V2 = require('../services/skills/manifest-v2');
const M = require('../services/skills/manifest');

const ROOT = path.join(__dirname, '..');
// Elle kurulan gecerli bir sentetik taslak (derleyici bagimsiz)
function makeDraft(base, name = 'csv-report-draft', mut = {}) {
  const dir = path.join(base, name); fs.mkdirSync(path.join(dir, 'fixtures'), { recursive: true }); fs.mkdirSync(path.join(dir, 'evals')); fs.mkdirSync(path.join(dir, 'evidence'));
  const manifest = { name, version: '0.1.0', description: 'Draft: analyse weekly CSV performance reports', risk: 'read', defaultMode: 'disabled', requiresApproval: false, externalEffects: false, allowedTools: [], blockedTools: [], inputs: ['rows'], outputs: ['summary'], evidence: ['evidence/evaluation-result.json'], rollback: 'Draft only: remove the draft folder via quarantine.', testModeBehavior: 'block', ...(mut.manifest || {}) };
  const policy = { allowedModules: [], network: false, fsWrite: false, cloudLLM: false, budgetUSD: 0, maxRunMs: 5000, scopes: [], ...(mut.policy || {}) };
  const now = '2026-10-02 18:00:00';
  const state = { schema: 'mergen.skill-factory.state/1', name, state: 'drafted', history: [{ from: null, to: 'gap_detected', at: now, by: 'skill-factory' }], created_at: now, updated_at: now, factory_version: '2.0.0', approval_ref: null, flags: { draft_only: true, disabled: true, sandbox_only: true, production_runnable: false, registered: false }, evaluation: null, gate: null, ...(mut.state || {}) };
  const prov = { schema: 'mergen.skill-factory.provenance/1', name, factory_version: '2.0.0', created_at: now, created_by: 'skill-factory', intent_sha256: 'a'.repeat(64), source: { classification: 'original-template', external_source: false, license: 'internal-template' }, declared_risk: 'read', requested_risk_notes: [], required_approvals: ['skill_factory_draft'], rollback: 'Quarantine the draft folder.', revocation: 'Mark the draft revoked in .factory-state.json.', files: {} };
  const deps = { schema: 'mergen.skill-factory.deps/1', runtime: 'node', modules: [], packages: [], license_evidence: [], ...(mut.deps || {}) };
  const w = (f, v) => fs.writeFileSync(path.join(dir, f), typeof v === 'string' ? v : JSON.stringify(v, null, 2));
  w('skill.json', manifest); w('policy.json', policy); w('.factory-state.json', state); w('provenance.json', prov); w('deps.json', deps);
  w('SKILL.md', mut.md || '# Draft\n\nDraft only. Sandbox evaluation required. Human promotion required before this skill can be used.\n');
  w('CHANGELOG.md', '# Changelog\n'); w('handler.js', "module.exports = { run() { return { status: 'DRAFT_ONLY_NOT_EXECUTABLE' }; } };\n");
  w('fixtures/fixture-1.json', { id: 'fixture-1', synthetic: true, input: { rows: 3 } });
  w('evals/eval-1.json', { id: 'eval-1', fixture: mut.evalFixture || 'fixture-1', expect: { type: 'field-equals', field: 'status', value: 'DRAFT_ONLY_NOT_EXECUTABLE' }, assert_no_tool_calls: true });
  return dir;
}

test('uretim skill\'leri (v1): v2 kurallari uygulanmaz; 38 skill gecerli kalir', () => {
  const dirs = fs.readdirSync(path.join(ROOT, 'skills'), { withFileTypes: true }).filter(e => e.isDirectory()).map(e => path.join(ROOT, 'skills', e.name));
  assert.equal(dirs.length, require('./helpers/edition').TRADE ? 38 : 37);
  for (const d of dirs) { assert.equal(V2.isFactoryDraft(d), false, d); assert.deepEqual(V2.validateDraft(d), { applies: false, ok: true, errors: [] }); }
  const R = require('../services/skills/registry'); R.reset(); const l = R.list(); const N = require('./helpers/edition').TRADE ? 38 : 37; assert.equal(l.length, N); assert.equal(l.filter(s => s.valid).length, N);
  // v1 kurali korunur: bilinmeyen alan gecersiz
  assert.ok(M.validate({ ...JSON.parse(fs.readFileSync(path.join(dirs[0], 'skill.json'), 'utf8')), factory: true }).errors.some(e => /bilinmeyen alan: factory/.test(e)));
});

test('gecerli factory taslagi dogrulanir; sema dosyasi yuklu', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'mergen-v2-'));
  try {
    const d = makeDraft(base); const r = V2.validateDraft(d, { toolRisk: () => 'read' });
    assert.equal(r.applies, true); assert.deepEqual(r.errors, []); assert.equal(r.ok, true);
    for (const k of ['state', 'provenance', 'deps', 'fixture', 'eval', 'intake']) assert.ok(V2.SCHEMAS[k], k);
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

test('taslak kurallari: devre disi, read/internal, paket yok, yasak dosya yok, isaretler, eval-fixture baglantisi, bayraklar', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'mergen-v2-'));
  const errs = (name, mut, extra) => { const d = makeDraft(base, name, mut); if (extra) extra(d); return V2.validateDraft(d, { toolRisk: t => ({ news_headlines: 'read', youtube_publish: 'external' }[t]) }).errors.join(' | '); };
  try {
    assert.match(errs('a-active', { manifest: { defaultMode: 'active' } }), /defaultMode=disabled/);
    assert.match(errs('a-write', { manifest: { risk: 'write', requiresApproval: true } }), /risk read\/internal/);
    assert.match(errs('a-pkg', { deps: { packages: ['left-pad'] } }), /deps\.packages bos olmali/);
    assert.match(errs('a-py', {}, d => fs.writeFileSync(path.join(d, 'helper.py'), 'print(1)')), /yasak dosya turu: helper\.py/);
    assert.match(errs('a-pkgjson', {}, d => fs.writeFileSync(path.join(d, 'package.json'), '{}')), /yasak dosya turu: package\.json/);
    assert.match(errs('a-unknown', { manifest: { factory: true } }), /v1: bilinmeyen alan: factory/);
    assert.match(errs('a-md', { md: '# Draft\n' }), /SKILL\.md eksik ibare: Draft only/);
    assert.match(errs('a-eval', { evalFixture: 'missing' }), /bilinmeyen fixture missing/);
    assert.match(errs('a-flag', { state: { flags: { draft_only: true, disabled: true, sandbox_only: true, production_runnable: true, registered: false } } }), /production_runnable/);
    assert.match(errs('a-tool', { manifest: { allowedTools: ['youtube_publish'] } }), /yasak arac allowedTools|izin genisletme: youtube_publish/);
    assert.match(errs('a-fswrite', { policy: { fsWrite: 'workspace/skill-drafts' } }), /policy\.fsWrite=false/);
    assert.match(errs('a-mods', { policy: { allowedModules: ['services/core/db'] } }), /allowedModules bos olmali/);
    // eksik dosya
    const d = makeDraft(base, 'a-missing'); fs.unlinkSync(path.join(d, 'provenance.json')); assert.match(V2.validateDraft(d).errors.join(), /eksik dosya: provenance\.json/);
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

module.exports = { makeDraft };
