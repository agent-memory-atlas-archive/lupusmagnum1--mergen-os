// Sayfa kullanim sayaci (page-usage/1, plan A4 olcme): yalniz sayfa adi ve ayar kimligi sayilir, yerelde, 60 gun; rapor hic acilmayanlari gosterir.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const U = require('../services/core/page-usage');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const mem = () => { let v = {}; return { get: () => JSON.parse(JSON.stringify(v)), put: x => { v = x; } }; };

test('sayac: sayfa adi dosya yolundan; html disi ve garip adlar sayilmaz; ayar kimligi bicimi denetlenir', () => {
  U.useStore(mem());
  assert.equal(U.hitFile('E:/x/apps/hud/permissions.html'), true); U.hitFile('/a/permissions.html'); U.hitFile('/a/setup.html');
  assert.equal(U.hitFile('/a/hud-qr.js'), false); assert.equal(U.hitFile('/a/<script>.html'), false);
  assert.equal(U.hitSetting('hud.theme'), true); assert.equal(U.hitSetting('koyu tema yap'), false, 'yazilan metin degil yalniz kimlik');
  const r = U.report({ pagesOnDisk: ['index', 'permissions', 'setup', 'mind', 'privacy'] });
  assert.deepEqual(r.pages, [{ name: 'permissions', count: 2 }, { name: 'setup', count: 1 }]);
  assert.deepEqual(r.settings, [{ name: 'hud.theme', count: 1 }]);
  assert.deepEqual(r.neverOpened, ['mind', 'privacy'], 'index haric hic acilmayanlar'); assert.equal(r.localOnly, true);
});

test('saklama: 60 gunden eskisi silinir; rapor yalniz istenen gunleri toplar', () => {
  U.useStore(mem()); const now = new Date(2026, 9, 20);
  U.bump('pages', 'mind', new Date(2026, 6, 1)); U.bump('pages', 'mind', new Date(2026, 9, 10)); U.bump('pages', 'llm', now);
  U.bump('pages', 'llm', now);
  const all = U.report({ days: 60, now, pagesOnDisk: [] }); assert.deepEqual(all.pages, [{ name: 'llm', count: 2 }, { name: 'mind', count: 1 }], 'temmuz kaydi silindi');
  const week = U.report({ days: 7, now, pagesOnDisk: [] }); assert.deepEqual(week.pages, [{ name: 'llm', count: 2 }]);
});

test('kablolama: HUD sayfa paneli acilinca sayfa adini gonderir (GET hicbir sey yazmaz); ayar eslesmesi kimligi sayar; uclar yerel; betik salt-okunur', () => {
  assert.doesNotMatch(src('services/hud-server.js'), /page-usage/, 'sayfa GET istegi yazmaz');
  assert.match(src('apps/hud/index.html'), /function open\(u,t\)\{ try\{ fetch\('\/api\/usage\/hit',\{method:'POST'/);
  const r = src('services/hud/routes-settings.js'); assert.match(r, /U\.hitSetting\(String\(b\.setting\)\)/); assert.doesNotMatch(r.slice(r.indexOf("'/api/settings/match'"), r.indexOf("'/api/usage/hit'")), /page-usage/, 'eslesme GET istegi yazmaz');
  assert.match(src('apps/hud/assets/hud-settings.js'), /JSON\.stringify\(\{ setting: m\.id \}\)/);
  assert.match(r, /'\/api\/usage\/pages'[^\n]*\{ local: true \}\)/); assert.match(r, /'POST', '\/api\/usage\/hit'[\s\S]*?\{ local: true \}\)/);
  assert.match(src('scripts/page-usage-report.js'), /process\.env\.MERGEN_TEST_MODE = '1';/);
  const m = src('services/core/page-usage.js'); assert.doesNotMatch(m, /fetch\(|https?:\/\//, 'disari gonderim yok');
});
