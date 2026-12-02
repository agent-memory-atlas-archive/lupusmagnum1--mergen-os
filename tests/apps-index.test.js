// Kurulu uygulama dizini (apps/1, kullanici karari 2026-10-16, K0): eslesme, Turkce ek, belirsizlik, acilamayan ogeler,
// acmanin yalniz dizin kimligiyle ve kabuksuz yapildigi. Sahte dizin ve sahte exec; gercek program baslatilmaz.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const A = require('../services/operator/apps');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const APPS = [
  { name: 'Claude', id: 'Claude_pzs8sxrjxfjjc!Claude' },
  { name: 'Docker Desktop', id: 'Docker.DockerForWindows.Settings' },
  { name: 'Stremio', id: 'C:\\Users\\u\\AppData\\Local\\Programs\\Stremio\\stremio-shell-ng.exe' },
  { name: 'Büyüteç', id: '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\magnify.exe' },
  { name: 'Visual Studio Code', id: 'Microsoft.VisualStudioCode' },
  { name: 'Visual Studio Installer', id: 'C:\\Program Files\\VS\\setup.exe' },
  { name: 'Uninstall Foo', id: 'C:\\Foo\\unins000.exe' },
  { name: 'Foo Site', id: 'E:\\Foo\\site.url' },
  { name: 'Evil', id: 'https://example.invalid/x' },
  { name: 'Script', id: 'C:\\x\\run.bat' },
  { name: 'Bileşen Hizmetleri', id: '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\comexp.msc' },
  { name: 'Notes One', id: 'Notes.One' }, { name: 'Notes Two', id: 'Notes.Two' },
];
const loader = async () => APPS;
const fakeExec = () => { const calls = []; const fn = (file, args, opts) => { calls.push({ file, args, opts }); }; fn.calls = calls; return fn; };

test('acilabilir ogeler: Store kimligi, .exe yolu, bilinen klasor .exe; kaldirici/kurucu, adres, belge, betik, .msc degil', () => {
  const ok = APPS.filter(A.openable).map(a => a.name);
  assert.deepEqual(ok, ['Claude', 'Docker Desktop', 'Stremio', 'Büyüteç', 'Visual Studio Code', 'Notes One', 'Notes Two']);
});

test('eslesme: tam ad, ad basi, Turkce hal eki; belirsizlikte aday listesi', () => {
  A.reset();
  assert.equal(A.pickWithSuffix('claude', APPS).app.name, 'Claude');
  assert.equal(A.pickWithSuffix("Claude'u", APPS).app.name, 'Claude');
  assert.equal(A.pickWithSuffix('docker', APPS).app.name, 'Docker Desktop');
  assert.equal(A.pickWithSuffix('buyutec', APPS).app.name, 'Büyüteç');
  assert.deepEqual(A.pickWithSuffix('notes', APPS).ambiguous, ['Notes One', 'Notes Two']);
  assert.equal(A.pickWithSuffix('yokboyle', APPS).none, true);
});

test('acma: yalniz explorer.exe + shell:AppsFolder\\<dizin kimligi>; kabuk yok', async () => {
  A.reset(); const ex = fakeExec();
  assert.deepEqual(await A.openByName('Claude', { exec: ex, loader }), { opened: 'Claude', via: 'index' });
  assert.equal(ex.calls.length, 1); assert.equal(ex.calls[0].file, 'explorer.exe'); assert.deepEqual(ex.calls[0].args, ['shell:AppsFolder\\Claude_pzs8sxrjxfjjc!Claude']);
  assert.notEqual(ex.calls[0].opts.shell, true);
  const amb = await A.openByName('notes', { exec: ex, loader }); assert.equal(amb.ambiguous, true); assert.equal(ex.calls.length, 1, 'belirsizken acmaz');
  await assert.rejects(() => A.openByName('uninstall foo', { exec: ex, loader }), e => e.code === 'APP_NEEDS_APPROVAL');
  await assert.rejects(() => A.openByName('yokboyle', { exec: ex, loader }), e => e.code === 'APP_NOT_FOUND');
  await assert.rejects(() => A.openByName('x', { exec: ex, loader }), e => e.code === 'APP_NAME');
  assert.throws(() => A.launch({ name: 'Evil', id: 'https://example.invalid/x' }, { exec: ex }), e => e.code === 'APP_NOT_OPENABLE');
  assert.equal(ex.calls.length, 1);
});

test('dizin onbellegi: sure dolana kadar yeniden okunmaz; bulunamazsa bir kez tazelenir', async () => {
  A.reset(); let n = 0; const ld = async () => { n++; return n === 1 ? [] : APPS; };
  const ex = fakeExec(); assert.equal((await A.openByName('claude', { exec: ex, loader: ld, now: 1000 })).opened, 'Claude'); assert.equal(n, 2, 'ilk dizinde yoktu, tazelendi');
  await A.index({ loader: ld, now: 2000 }); assert.equal(n, 2); await A.index({ loader: ld, now: 1000 + A.TTL_MS + 1 }); assert.equal(n, 3);
  A.reset(); const l = await A.list({ loader, query: 'visual' }); assert.deepEqual(l.shown, ['Visual Studio Code']);
});

test('baglanti: app_open once sabit kisayol sonra dizin; app_list uzmanda ve yetenek dokumunde; betik yalniz okur', () => {
  const d = src('services/operator/daily-tools.js'); assert.match(d, /async function appOpenAny\(name, deps = \{\}\) \{ const fo = folderOpen\(name, deps\); if \(fo\) return fo; if \(resolveApp\(name\)\) return appOpen\(name, deps\); gate\('program acma'\); return require\('\.\/apps'\)\.openByName\(name, deps\); \}/);
  assert.match(d, /name: 'app_open', risk: 'internal'[\s\S]*?run: a => appOpenAny\(a\.app\)/); assert.match(d, /name: 'app_list', risk: 'read'/);
  assert.ok(src('services/crew.js').includes("'app_open', 'app_list'")); assert.ok(src('services/core/capabilities.js').includes("'app_open', 'app_list'"));
  const py = src('sidecars/app_index.py').replace(/"""[\s\S]*?"""/, ''); assert.doesNotMatch(py, /subprocess|os\.system|ShellExecute|InvokeVerb|startfile|urllib|socket|open\(/);
  assert.doesNotMatch(src('services/operator/apps.js'), /shell:\s*true|cmd\.exe|powershell/i);
});
