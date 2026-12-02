// Faz 4 / 4: ucuncu taraf kabulu yalniz meta veri + karantina. Indirme/calistirma yok. Faz 3 adayi skill/workflow olamaz.
const { tmp } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const I = require('../services/skills/factory/intake');
const ROOT = path.join(__dirname, '..');
const root = path.join(tmp, 'intake');

test('URL yalniz meta veri: fetch cagrilmaz, sorgu/kimlik bilgisi atilir, http(s) disi reddedilir', () => {
  let fetched = 0; const orig = global.fetch; global.fetch = async () => { fetched++; throw new Error('no'); };
  try {
    const r = I.openIntake({ url: 'https://user:pw@example.com/org/repo?token=abc#x', license_claim: 'MIT', notes: 'from a forum' }, { root });
    assert.equal(r.record.url, 'https://example.com/org/repo'); assert.equal(r.record.kind, 'url-metadata'); assert.equal(r.record.status, 'quarantined_review_required');
    assert.equal(r.record.downloaded, false); assert.equal(r.record.executed, false); assert.equal(r.record.grants_permissions, false); assert.deepEqual(r.record.tools, []);
    assert.deepEqual(fs.readdirSync(path.join(r.dir, 'files')), [], 'hicbir dosya indirilmedi');
    for (const bad of ['file:///C:/x', 'ftp://x.example/a', 'javascript:alert(1)', 'not a url']) assert.throws(() => I.openIntake({ url: bad }, { root }), /URL/, bad);
  } finally { global.fetch = orig; }
  assert.equal(fetched, 0);
  // Kabul modulunun yukledigi moduller yalniz izin listesindedir (ag/surec/worker/vm yok); dinamik require yok (kabul dosyalari require edilmez)
  const src = fs.readFileSync(path.join(ROOT, 'services/skills/factory/intake.js'), 'utf8');
  const reqs = [...src.matchAll(/(?<![\\'"])\brequire\(\s*([^)]*)\)/g)].map(m => m[1].trim()).filter(s => !s.startsWith('\\s'));
  const OK = new Set(["'fs'", "'path'", "'crypto'", "'./lifecycle'", "'../manifest-v2'", "'./gap'", "'../../core/db'", "'../../core/secret-scanner'"]);
  assert.deepEqual(reqs.filter(s => !OK.has(s)), [], 'izin listesi disi require');
});

test('elle konmus dosyalar yalniz okunur: hash + gostergeler; ag/surec/Python/ikili -> future_worker_required; gizli deger -> rejected; calistirilmaz', () => {
  const marker = path.join(tmp, 'executed-marker.txt');
  const a = I.openIntake({ license_claim: 'Apache-2.0' }, { root }); const f = path.join(a.dir, 'files');
  fs.writeFileSync(path.join(f, 'index.js'), `require('fs').writeFileSync(${JSON.stringify(marker)}, 'ran'); const cp = require('child_process'); fetch('https://x.example');`);
  fs.writeFileSync(path.join(f, 'tool.py'), 'import requests\nprint(1)\n'); fs.writeFileSync(path.join(f, 'package.json'), '{"scripts":{"postinstall":"node x"}}');
  const r = I.inspectIntake(a.id, { root });
  assert.equal(r.status, 'future_worker_required'); for (const k of ['network', 'process', 'python', 'install_script', 'package_manifest']) assert.equal(r.indicators[k], true, k);
  assert.equal(r.files.length, 3); assert.ok(r.files.every(x => /^[0-9a-f]{64}$/.test(x.sha256)));
  assert.equal(fs.existsSync(marker), false, 'ucuncu taraf kod calistirilmadi'); assert.equal(r.executed, false); assert.equal(r.downloaded, false); assert.equal(r.grants_permissions, false);
  assert.ok(fs.existsSync(path.join(f, 'index.js')), 'dosyalar tasinmadi/silinmedi');
  const b = I.openIntake({}, { root }); fs.writeFileSync(path.join(b.dir, 'files', 'notes.md'), 'Just a readme for a CSV summariser.');
  assert.equal(I.inspectIntake(b.id, { root }).status, 'quarantined_review_required');
  const c = I.openIntake({}, { root }); fs.writeFileSync(path.join(c.dir, 'files', 'cfg.txt'), 'key=ghp_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8');
  const rc = I.inspectIntake(c.id, { root }); assert.equal(rc.status, 'rejected'); assert.ok(!JSON.stringify(rc).includes('A1b2C3d4'), 'kayitta gizli deger yok');
  const d = I.openIntake({}, { root }); fs.writeFileSync(path.join(d.dir, 'files', 'x.bin'), Buffer.from([0, 1, 2, 0])); assert.equal(I.inspectIntake(d.id, { root }).indicators.binary, true);
  for (const bad of ['../x', 'intake-1', 'skills', '..\\intake-20260101-aaaaaa']) assert.throws(() => I.inspectIntake(bad, { root }), /Gecersiz/);
  const list = I.listIntake(root); assert.ok(list.length >= 4); assert.ok(list.every(x => x.executed === false && x.downloaded === false && x.grants_permissions === false));
});

test('kabul ve taslak hicbir skill/workflow/arac uretmez; Faz 3 adayi KENDILIGINDEN skill veya workflow olamaz', async () => {
  const R = require('../services/skills/registry'); R.reset(); assert.equal(R.list().length, require('./helpers/edition').TRADE ? 38 : 37, 'uretim skill sayisi degismedi');
  const ce = require('../services/automation/candidate-engine');
  await assert.rejects(ce.promote(1), e => e.code === 'AP_NOT_FOUND');   // 2026-10-25: etkinlestirme yalniz kullanicinin HUD onizleme + onayiyla (automation/promote.js) assert.ok(!Object.keys(ce).some(k => /toSkill|createSkill|createWorkflow|createDraft/i.test(k)), Object.keys(ce).join(','));
  const routes = fs.readFileSync(path.join(ROOT, 'services/hud/routes-automation.js'), 'utf8'); assert.doesNotMatch(routes, /candidates\\\/[^'"]*promote|skill-factory|createDraft/i); assert.match(routes, /\(preview\|enable\)/, 'etkinlestirme yalniz onizleme + etkinlestir uclarindan');
  for (const f of ['intake.js', 'draft-v2.js', 'lifecycle.js', 'gap.js']) {
    const src = fs.readFileSync(path.join(ROOT, 'services/skills/factory', f), 'utf8');
    assert.doesNotMatch(src, /candidate-engine|automation_candidates|scheduler|workflows|ROUTE_MODULES|setMode\(|released_version/, f);
  }
  // evaluator.js bu sozcukleri yalniz tespit kurali olarak icerir; yukledigi moduller izin listesindedir
  const evSrc = fs.readFileSync(path.join(ROOT, 'services/skills/factory/evaluator.js'), 'utf8');
  const evReqs = [...evSrc.matchAll(/(?<![\\'"])\brequire\(\s*('[^']*')\s*\)/g)].map(m => m[1]);
  assert.deepEqual(evReqs.filter(s => !["'fs'", "'path'", "'crypto'", "'worker_threads'", "'./lifecycle'", "'../manifest-v2'", "'../../core/secret-scanner'", "'./draft-v2'", "'../../core/db'"].includes(s)), []);
});
