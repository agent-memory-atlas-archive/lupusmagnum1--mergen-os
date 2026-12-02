// Master direktif Faz 8 — Privacy, offline ve productization foundation. Ag, yukleme, lisans/odeme yok.
const { tmp } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const { db, DATA_DIR } = require('../services/core/db');
const W = require('../services/privacy/workspaces');
const E = require('../services/privacy/entitlements');
const O = require('../services/privacy/offline-survival');
const DP = require('../services/privacy/data-policy');
const PK = require('../services/privacy/packager');
const Mind = require('../services/core/contextual-mind');

test('workspace namespace: personal+demo varsayilan; gecersiz ad reddedilir; musteri namespace olusur', () => {
  const names = W.list().map(x => x.name); assert.ok(names.includes('personal') && names.includes('demo'));
  assert.equal(W.active(), 'personal');
  assert.equal(W.list().find(x => x.name === 'demo').cloud_allowed, false);
  assert.throws(() => W.create({ name: '../evil' }), /Gecersiz namespace/);
  assert.throws(() => W.create({ name: 'customer-' }), /Gecersiz namespace/);
  const c = W.create({ name: 'customer-acme', label: 'Gelecek musteri' }); assert.equal(c.kind, 'customer'); assert.equal(c.cloud_allowed, false);
  assert.throws(() => W.create({ name: 'customer-acme' }), /zaten var/);
  assert.throws(() => W.setActive('customer-yok'), /Bilinmeyen/);
  assert.equal(W.setActive('demo').active, 'demo'); assert.equal(W.active(), 'demo'); W.setActive('personal');
  assert.equal(W.pathFor('personal', 'exports'), path.join(DATA_DIR, 'exports'));
  assert.ok(W.pathFor('customer-acme', 'exports').includes(path.join('workspaces', 'customer-acme')));
  assert.throws(() => W.pathFor('personal', 'vault'), /Gecersiz cikti/);
});

test('workspace izolasyonu: demo hafizasi personal aramasinda gorunmez (ve tersi)', () => {
  const personal = new Mind({ db, workspace: 'personal', testMode: false }); const demo = new Mind({ db, workspace: 'demo', testMode: false });
  personal.remember({ type: 'semantic', key: 'renk', content: 'Kisisel tercih: mavi renk', sourceKind: 'user', userConfirmed: true });
  demo.remember({ type: 'semantic', key: 'renk', content: 'Demo tercihi: kirmizi renk', sourceKind: 'user', userConfirmed: true });
  const p = personal.recall('renk').map(m => m.content).join(' '); const d = demo.recall('renk').map(m => m.content).join(' ');
  assert.match(p, /mavi/); assert.doesNotMatch(p, /kirmizi/);
  assert.match(d, /kirmizi/); assert.doesNotMatch(d, /mavi/);
  const iso = W.isolation(); assert.ok(iso.namespaces.find(n => n.name === 'demo').memories >= 1);
});

test('namespace bulut siniri: demo hafizasi bulut baglamina girmez, yerel baglama girer; personal etkilenmez', () => {
  const demo = new Mind({ db, workspace: 'demo', testMode: false }); const personal = new Mind({ db, workspace: 'personal', testMode: false });
  const cloud = demo.assemble({ query: 'renk', cloud: true }); assert.equal(cloud.selected_memory_ids.length, 0); assert.match(cloud.policy_decision, /yalnizca yerel/);
  assert.match(demo.assemble({ query: 'renk', cloud: false }).text, /kirmizi/);
  assert.match(personal.assemble({ query: 'renk', cloud: true }).text, /mavi/);
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.match(app, /contextual-mind'\)\)\(\{ db, eventBus, workspace: [^\n]*privacy\/workspaces'\)\.active\(\)/);
});

test('entitlement manifestleri: 6 surum, lisans bagli degil, kilitlemez, bilinmeyen surum reddedilir', () => {
  const e = E.editions(); assert.deepEqual(e.map(x => x.id).sort(), ['creator', 'developer', 'finance', 'free-local', 'research', 'sales']);
  assert.ok(e.every(x => x.licensing === 'bagli degil' && x.enforced === false));
  assert.equal(E.check('developer', 'repo-guardian').allowed, true);
  assert.equal(E.check('free-local', 'repo-guardian').allowed, false);
  assert.equal(E.check('enterprise', 'x').allowed, false);
  const reg = require('../services/skills/registry'); reg.reset(); const names = new Set(reg.list().map(s => s.name));
  for (const r of E.matrix().rows) assert.ok(names.has(r.capability), `manifestteki yetenek skill olarak yok: ${r.capability}`);
  assert.ok(db.prepare('SELECT COUNT(*) n FROM capability_entitlements').get().n > 0);
});

test('Offline Survival: sahte basari yok; ertelenen is otomatik calismaz ve redakte saklanir', () => {
  const st = O.status({ ops: { offline: true } }); assert.equal(st.offline, true); assert.equal(st.fakeSuccess, false); assert.ok(st.unavailableOffline.length > 0);
  assert.match(st.local.localLLM, /kapali|gelistirici/);
  const it = O.defer('web_fetch', { url: 'https://example.com', key: 'AIza' + 'Q'.repeat(35) });
  assert.equal(it.autoRun, false); assert.ok(!it.args.includes('Q'.repeat(35)));
  assert.equal(O.deferred().length, 1); assert.equal(O.status({}).checkedBy.includes('ops yok'), true);
  O.clear(); assert.equal(O.deferred().length, 0);
});

test('agent cevrimdisi dali erteleme kaydi yazar (kaynak kontrolu)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'services', 'core', 'agent.js'), 'utf8');
  assert.match(src, /Offline Survival[^\n]*offline-survival'\)\.defer\(call\.name, call\.args, channel\)/);
});

test('veri politikasi: gizli degerler asla export edilmez; kalici silme once karantina', () => {
  const p = DP.policy(); assert.ok(p.classes.find(c => c.id === 'secrets').export === 'ASLA');
  assert.ok(p.rules.some(r => /karantina/.test(r)));
});

test('yerel export: redakte, tombstone ve secret haric, hassas varsayilan haric, yalnizca data/exports', () => {
  const m = new Mind({ db, workspace: 'personal', testMode: false });
  const a = m.remember({ type: 'semantic', key: 'proje', content: 'Mergen yerel calisir', sourceKind: 'user', userConfirmed: true });
  const b = m.remember({ type: 'semantic', key: 'gecici', content: 'Unutulacak bilgi', sourceKind: 'user', userConfirmed: true });
  assert.ok(b.id, 'kayit olusmali'); assert.equal(m.forget(b.id, 'test').status, 'deleted_tombstone');
  db.prepare("INSERT INTO context_memories(workspace,type,content,sensitivity) VALUES ('personal','fact','Hassas saglik notu','sensitive')").run();
  require('../services/ops'); db.prepare("INSERT INTO messages(channel,role,content) VALUES ('hud','user',?)").run('anahtarim ' + 'AIza' + 'Q'.repeat(35));
  const dry = DP.exportBundle({}, { dryRun: true }); assert.equal(dry.sent, false); assert.equal(dry.dryRun, true);
  const r = DP.exportBundle({}); assert.equal(r.sent, false); assert.ok(r.file.startsWith('data/exports/'));
  const body = fs.readFileSync(path.join(path.dirname(DATA_DIR), r.file), 'utf8');
  assert.ok(!body.includes('Q'.repeat(35))); assert.match(body, /Mergen yerel calisir/);
  assert.doesNotMatch(body, /Unutulacak bilgi/); assert.doesNotMatch(body, /Hassas saglik notu/);
  const rd = DP.exportBundle({ includeSensitive: true, workspace: 'demo' }); assert.ok(rd.file.includes('workspaces/demo/exports'));
  const withS = JSON.parse(fs.readFileSync(path.join(path.dirname(DATA_DIR), rd.file), 'utf8'));
  assert.equal(withS.workspace, 'demo'); assert.equal(withS.messages.length, 0);
  void a;
});

test('skill paketleyici: yalnizca yerel, hash dogrulama, kurcalama tespiti, gecersiz skill reddi', () => {
  const dry = PK.pack('cost-guard', { dryRun: true }); assert.equal(dry.uploaded, false); assert.ok(dry.files.includes('tests/cost-guard.test.js'));
  const dir = path.join(tmp, 'pk'); const r = PK.pack('cost-guard', { dir }); assert.equal(r.uploaded, false);
  const file = path.join(dir, 'cost-guard-1.0.0.json'); assert.equal(PK.verify(file).ok, true);
  const j = JSON.parse(fs.readFileSync(file, 'utf8')); j.files['handler.js'].content += '\n// degisti'; fs.writeFileSync(file, JSON.stringify(j));
  assert.deepEqual(PK.verify(file).tampered, ['handler.js']);
  assert.throws(() => PK.pack('yok-boyle'), /Bilinmeyen skill/);
  assert.equal(PK.list(dir).length, 1);
});

test('HUD route ve araclar: POST yalnizca yerel, namespace/export onay basligi; araclar salt-okunur', () => {
  const routes = [];
  const router = { hud: { services: {}, file() {} }, add(method, p, fn, opts) { routes.push({ method, p: String(p), opts: opts || {} }); return this; } };
  require('../services/hud/routes-privacy')(router);
  for (const r of routes.filter(r => r.method === 'POST')) assert.equal(r.opts.local, true, r.p);
  const src = fs.readFileSync(path.join(__dirname, '..', 'services', 'hud', 'routes-privacy.js'), 'utf8');
  assert.match(src, /CONFIRM_WORKSPACE/); assert.match(src, /CONFIRM_EXPORT/);
  const { byName } = require('../services/core/tools');
  assert.equal(byName.privacy_status.risk, 'read'); assert.equal(byName.entitlement_check.risk, 'read');
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'services', 'hud-server.js'), 'utf8'), /ROUTE_MODULES = \[[^\]]*'privacy'/);
});
