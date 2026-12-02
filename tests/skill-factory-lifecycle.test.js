// Faz 4 / 2: dosya tabanli yasam dongusu, niyet yardimcilari ve taslak derleyicisi. Gecici calisma alani; ag yok.
const { tmp } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const L = require('../services/skills/factory/lifecycle');
const G = require('../services/skills/factory/gap');
const D = require('../services/skills/factory/draft-v2');
const V2 = require('../services/skills/manifest-v2');
const ROOT = path.join(__dirname, '..');

const hashDir = d => { const h = crypto.createHash('sha256'); const walk = p => { for (const e of fs.readdirSync(p, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) { const f = path.join(p, e.name); if (e.isDirectory()) walk(f); else h.update(f + fs.readFileSync(f)); } }; walk(d); return h.digest('hex'); };
const listFiles = d => { const out = []; const walk = p => { if (!fs.existsSync(p)) return; for (const e of fs.readdirSync(p, { withFileTypes: true })) { const f = path.join(p, e.name); if (e.isDirectory()) walk(f); else out.push(f); } }; walk(d); return out.sort(); };

test('yasam dongusu: izinli gecisler, yasak terfi, insan-only deprecated/revoked, son durumlar', () => {
  const ok = (a, b, o) => L.canTransition(a, b, o).ok;
  assert.ok(ok('gap_detected', 'research_planned')); assert.ok(ok('research_planned', 'drafted')); assert.ok(ok('drafted', 'sandboxed')); assert.ok(ok('sandboxed', 'evaluated'));
  assert.ok(ok('evaluated', 'gate_passed')); assert.ok(ok('evaluated', 'drafted')); assert.ok(ok('gate_passed', 'awaiting_approval'));
  for (const [a, b] of [['awaiting_approval', 'released_passive'], ['gate_passed', 'released_passive'], ['released_passive', 'active_read_internal'], ['drafted', 'active_read_internal'], ['awaiting_approval', 'active_read_internal']])
    assert.match(L.canTransition(a, b, { human: true }).reason, /Uretim terfisi bu fazda yok/, a + '->' + b);
  for (const [a, b] of [['gap_detected', 'drafted'], ['drafted', 'evaluated'], ['drafted', 'gate_passed'], ['sandboxed', 'gate_passed'], ['awaiting_approval', 'drafted'], ['drafted', 'nope']]) assert.equal(ok(a, b), false, a + '->' + b);
  assert.equal(ok('drafted', 'revoked'), false, 'insan eylemi olmadan revoked yok'); assert.ok(ok('drafted', 'revoked', { human: true })); assert.ok(ok('awaiting_approval', 'deprecated', { human: true }));
  assert.equal(ok('revoked', 'drafted', { human: true }), false); assert.equal(ok('deprecated', 'revoked', { human: true }), false);
  assert.ok(!('released_passive' in L.ALLOWED) && !L.ALLOWED.awaiting_approval.length);
});

test('niyet: taslak istegi tanima (EN/TR), guvenli metin, ad, risk notu; yanlis iddia yok', () => {
  for (const t of ['Create a draft skill for analyzing weekly CSV performance reports.', 'Create a skill draft that summarizes local PDF files.', 'Build a draft skill for preparing a content performance report.', 'Bu görevi yapabilmen için bir taslak skill oluştur.']) assert.ok(G.isDraftRequest(t), t);
  assert.equal(G.isDraftRequest('What is the weather?'), false);
  const s = G.safeText('Draft skill for C:\\Users\\me\\a.csv and https://x.example/a?b=1 mail bob@x.example key sk-testvalue1234567890abcdefgh `rm -rf` ${x}\nline2');
  for (const bad of ['C:\\Users', 'https://', 'bob@', 'sk-testvalue', '`', '${', '\n']) assert.ok(!s.includes(bad), bad + ' -> ' + s);
  assert.equal(G.suggestName('Create a draft skill for analyzing weekly CSV performance reports.'), 'draft-analyzing-weekly-csv-performance');
  assert.match(G.suggestName('use key sk-testvalue1234567890abcdefgh'), /^draft-[a-z0-9-]+$/); assert.doesNotMatch(G.suggestName('use key sk-testvalue1234567890abcdefgh'), /redacted|openai/);
  assert.deepEqual(G.classify('Create a draft skill that emails reports and trades and deletes files').requestedRisks.sort(), ['external', 'money', 'write']);
  assert.equal(G.classify('anything').declaredRisk, 'read');
  assert.deepEqual(G.STATUS_MESSAGE, ['Draft skill created.', 'Sandbox evaluation required.', 'Human promotion required before this skill can be used.']);
  for (const c of ['Skill learned', 'Skill activated', 'Ready for autonomous use', 'artik yapabiliyorum']) assert.ok(G.hasForbiddenClaim(c), c);
  assert.equal(G.hasForbiddenClaim(G.STATUS_MESSAGE.join(' ')), false);
});

test('derleyici: yalniz taslak kokune yazar; v2 gecerli; pasif handler; uretim skills/ degismez', () => {
  const root = path.join(tmp, 'drafts-a'); const prodBefore = hashDir(path.join(ROOT, 'skills'));
  const r = D.createDraft({ intent: 'Create a draft skill for analyzing weekly CSV performance reports.', approvalRef: 'approval:1' }, { root });
  assert.equal(r.state, 'drafted'); assert.equal(r.message, G.STATUS_MESSAGE.join('\n'));
  const files = listFiles(root); assert.ok(files.length >= 10); for (const f of files) assert.ok(f.startsWith(path.join(root, r.name) + path.sep), f);
  for (const f of ['.factory-state.json', 'SKILL.md', 'skill.json', 'policy.json', 'provenance.json', 'deps.json', 'CHANGELOG.md', 'handler.js', 'fixtures/fixture-1.json', 'evals/eval-1.json']) assert.ok(fs.existsSync(path.join(r.dir, f)), f);
  assert.ok(fs.statSync(path.join(r.dir, 'evidence')).isDirectory());
  assert.deepEqual(V2.validateDraft(r.dir).errors, []);
  const st = L.read(r.dir); assert.equal(st.state, 'drafted'); assert.deepEqual(st.history.map(h => h.to), ['gap_detected', 'research_planned', 'drafted']); assert.equal(st.approval_ref, 'approval:1');
  assert.deepEqual(st.flags, { draft_only: true, disabled: true, sandbox_only: true, production_runnable: false, registered: false });
  const m = JSON.parse(fs.readFileSync(path.join(r.dir, 'skill.json'), 'utf8')); assert.equal(m.defaultMode, 'disabled'); assert.equal(m.risk, 'read'); assert.deepEqual(m.allowedTools, []);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(r.dir, 'deps.json'), 'utf8')).packages, []);
  const h = fs.readFileSync(path.join(r.dir, 'handler.js'), 'utf8'); assert.match(h, /DRAFT_ONLY_NOT_EXECUTABLE/); assert.doesNotMatch(h, /require\(|fetch|process\.|child_process|ctx\.tool|eval|Function/);
  const prov = JSON.parse(fs.readFileSync(path.join(r.dir, 'provenance.json'), 'utf8'));
  assert.match(prov.intent_sha256, /^[0-9a-f]{64}$/); assert.equal(prov.source.external_source, false); assert.equal(prov.source.classification, 'original-template'); assert.ok(prov.files['handler.js']);
  assert.equal(hashDir(path.join(ROOT, 'skills')), prodBefore, 'uretim skills/ degismedi');
  const R = require('../services/skills/registry'); R.reset(); assert.throws(() => R.get(r.name), /Bilinmeyen skill/, 'taslak kayitta degil');
});

test('derleyici: ustune yazma yok, cakismada guvenli surum, gecersiz/kacis adlari reddedilir, gizli deger kopyalanmaz', () => {
  const root = path.join(tmp, 'drafts-b'); const intent = 'Create a skill draft that summarizes local PDF files with key sk-testvalue1234567890abcdefgh from https://x.example';
  const a = D.createDraft({ intent }, { root }); const b = D.createDraft({ intent }, { root });
  assert.equal(b.name, a.name + '-v2'); assert.throws(() => D.createDraft({ intent, name: a.name }, { root }), /zaten var; ustune yazilmaz/);
  assert.throws(() => D.createDraft({ intent, name: 'controlled-pc-use' }, { root }), /uretim skill/, 'uretim adi ile cakisma');
  for (const bad of ['../x', '..', 'C:/x', '/etc', '\\\\srv\\x', 'A-Upper', 'x', 'a/b', '-a']) assert.throws(() => D.createDraft({ intent, name: bad }, { root }), /Gecersiz|reddedildi/, bad);
  for (const bad of ['../x', '/abs', 'C:\\w', '\\\\srv\\s', 'a/../../b', '']) assert.throws(() => L.inDraft(a.dir, bad), /Gecersiz|disina/, JSON.stringify(bad));
  assert.throws(() => L.draftDir('../escape', root)); assert.throws(() => D.createDraft({ intent: 'short' }, { root }), /en az 8/);
  const all = listFiles(path.join(root, a.name)).map(f => fs.readFileSync(f, 'utf8')).join('\n');
  for (const bad of ['sk-testvalue', 'https://x.example']) assert.ok(!all.includes(bad), bad);
});

test('sembolik baglanti (junction) ile kacis reddedilir', (t) => {
  const root = path.join(tmp, 'drafts-c'); fs.mkdirSync(root, { recursive: true }); const outside = path.join(tmp, 'outside'); fs.mkdirSync(outside, { recursive: true });
  try { fs.symlinkSync(outside, path.join(root, 'draft-linked'), 'junction'); } catch (e) { t.skip('junction olusturulamadi: ' + e.code); return; }
  assert.throws(() => L.draftDir('draft-linked', root), /Sembolik baglanti/);
});
