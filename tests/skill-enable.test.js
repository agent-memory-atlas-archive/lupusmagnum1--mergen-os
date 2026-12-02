// Skill'ler sayfasindaki "Etkinlestir": Release Gate -> insan onayi -> draft-only. Onaysiz mod degismez; kapidan gecemeyen
// skill pasif kalir; 'active' bu yoldan acilmaz. Gecici DB ve ozel skill klasoru; ag, yayin, kabuk yok.
const { tmp } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const SK = path.join(tmp, 'skills'); process.env.MERGEN_SKILLS_DIR = SK;
const pol = (o = {}) => ({ allowedModules: [], network: false, fsWrite: false, cloudLLM: false, budgetUSD: 0, maxRunMs: 2000, scopes: [], ...o });
const man = (name, o = {}) => ({ name, version: '1.0.0', description: 'Test skill aciklamasi', risk: 'read', defaultMode: 'passive', requiresApproval: false, externalEffects: false, allowedTools: [], blockedTools: [], inputs: [], outputs: [], evidence: ['skill_runs'], rollback: 'yok', testModeBehavior: 'run', ...o });
function mk(name, m, handler) {
  const d = path.join(SK, name); fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'skill.json'), JSON.stringify(m)); fs.writeFileSync(path.join(d, 'policy.json'), JSON.stringify(pol()));
  fs.writeFileSync(path.join(d, 'handler.js'), handler); fs.writeFileSync(path.join(d, 'README.md'), '# test\n');
}
const TD = path.join(tmp, 'skilltests'); fs.mkdirSync(TD, { recursive: true });
mk('calm', man('calm'), "module.exports = { sample: {}, run() { return { ok: true }; } };");
mk('notest', man('notest'), "module.exports = { sample: {}, run() { return { ok: true }; } };");
mk('already', man('already', { defaultMode: 'active' }), "module.exports = { sample: {}, run() { return 1; } };");
for (const n of ['calm', 'already']) fs.writeFileSync(path.join(TD, n + '.test.js'), '// test');

const reg = require('../services/skills/registry');
const gate = require('../services/skills/release-gate');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('manifest yardimcisi gecerli skill uretir', () => { reg.reset(); for (const n of ['calm', 'notest', 'already']) assert.equal(reg.list().find(s => s.name === n).valid, true, n); });

test('kapidan gecen pasif skill: onaysiz mod degismez, onayla draft-only olur', async () => {
  assert.equal(reg.mode('calm'), 'passive');
  const a = await gate.enable('calm', { testsDir: TD });
  assert.equal(a.needsConfirm, true); assert.equal(a.enabled, false); assert.equal(a.target, 'draft-only'); assert.equal(reg.mode('calm'), 'passive', 'onaysiz degismez');
  const b = await gate.enable('calm', { testsDir: TD, confirmed: true });
  assert.deepEqual([b.enabled, b.from, b.mode], [true, 'passive', 'draft-only']); assert.equal(reg.mode('calm'), 'draft-only');
  const c = await gate.enable('calm', { testsDir: TD, confirmed: true }); assert.equal(c.enabled, false); assert.match(c.reason, /zaten 'draft-only'/);
});

test('kapidan gecemeyen skill pasif kalir ve nedeni doner; aktif skill dokunulmaz', async () => {
  const r = await gate.enable('notest', { testsDir: TD, confirmed: true });
  assert.equal(r.enabled, false); assert.equal(r.verdict, 'blocked'); assert.ok(r.failed.some(f => f.id === 'manifest-lint' && /eksik test/.test(f.detail))); assert.equal(reg.mode('notest'), 'passive');
  const x = await gate.enable('already', { testsDir: TD, confirmed: true }); assert.equal(x.enabled, false); assert.equal(reg.mode('already'), 'active');
  await assert.rejects(() => gate.enable('yok-boyle', { testsDir: TD }));
  assert.equal(gate.ENABLE_TARGET, 'draft-only');
});

test('baglanti: yerel route onay basligi ister; sayfada yalniz pasif skill icin dugme', () => {
  const r = src('services/hud/routes-skills.js'); const i = r.indexOf(".add('POST', sub('enable')"); assert.ok(i > 0);
  const block = r.slice(i, r.indexOf(".add('POST', sub('release')"));
  assert.match(block, /req\.headers\['x-mergen-confirm'\] === CONFIRM_SKILL_ENABLE/); assert.match(block, /json\(428/); assert.match(block, /\{ local: true \}/);
  const h = src('apps/hud/skills.html'); assert.ok(h.includes("s.valid&&s.mode==='passive'?` <button data-e=")); assert.ok(h.includes('/api/skills/${n}/enable'));
  assert.ok(require('../apps/hud/assets/hud-i18n-pages.js').some(p => p[0] === 'Etkinleştir' && p[1] === 'Enable'));
});
