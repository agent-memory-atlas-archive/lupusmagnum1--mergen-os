// Tarayicidan Mergen Kasa'ya aktarma (browser-import/1): CSV okuma, on izlemede parola yok, secili aktarim, oturum,
// bilinen dosya adlari, geri donusum kutusu ve uclarin yalniz yerel olmasi. Gercek tarayici, ag ve gercek data/ yok.
const { tmp } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vault = require('../services/operator/local-vault');
const BI = require('../services/operator/browser-import');

const DL = path.join(tmp, 'Downloads'); fs.mkdirSync(DL, { recursive: true });
BI.useDirs([{ kind: 'Downloads', dir: DL }]);
const CHROME = 'name,url,username,password,note\r\n' +
  'GitHub,https://github.com/login,dev@ornek.com,"Gh,Pa""ss1",\r\n' +
  'Ornek,https://www.ornek.com/,ali,Pw2,"cok\nsatirli not"\r\n' +
  'Uygulama,android://abc@com.app/,ali,Pw3,\r\n' +
  'Bos,https://bos.com,ali,,\r\n' +
  'GitHub,https://github.com/,dev@ornek.com,Gh-son,\r\n';
const FIREFOX = '"url","username","password","httpRealm","formActionOrigin","guid","timeCreated","timeLastUsed","timePasswordChanged"\n"https://mail.ornek.org","veli","FfPw","","https://mail.ornek.org","{x}","1","2","3"\n';

test.beforeEach(() => { vault.lock(); try { fs.unlinkSync(vault.VAULT_FILE); } catch (e) {} });
test.after(() => { vault.lock(); });

test('kasa dosyasi test veri klasorunde (gercek data/vault.enc testte silinmez)', () => {
  assert.ok(path.resolve(vault.VAULT_FILE).startsWith(path.resolve(process.env.MERGEN_DATA_DIR)), vault.VAULT_FILE);
});

test('CSV: tirnak, kacis, cok satirli alan; Chrome ve Firefox basliklari; uygulama, bos ve yinelenen kayit atlanir', () => {
  assert.deepEqual(BI.parseCsv('a,b\r\n"x,""y""",z\n'), [['a', 'b'], ['x,"y"', 'z']]);
  const e = BI.toEntries('﻿' + CHROME);
  assert.deepEqual(e.map(x => [x.site, x.login, x.reason ? 'skip' : 'ok']), [['github.com', 'dev@ornek.com', 'skip'], ['ornek.com', 'ali', 'ok'], ['', 'ali', 'skip'], ['bos.com', 'ali', 'skip'], ['github.com', 'dev@ornek.com', 'ok']]);
  assert.equal(e[0].password, 'Gh,Pa"ss1'); assert.match(e[2].reason, /uygulama/); assert.match(e[0].reason, /yinelenen/);
  assert.deepEqual(BI.toEntries(FIREFOX).map(x => [x.site, x.login, x.password]), [['mail.ornek.org', 'veli', 'FfPw']]);
  assert.throws(() => BI.toEntries('ad,soyad\nali,veli\n'), /BI_FORMAT|benzemiyor/);
});

test('on izleme kasa kilitliyken calismaz; parola donmez; secilenler kasaya yazilir; oturum tek kullanimlik', () => {
  assert.throws(() => BI.preview({ text: CHROME, name: 'Chrome Passwords.csv' }), /kilid/);
  vault.setup('AnaParola-12345');
  vault.addItem({ site: 'ornek.com', login: 'ali', password: 'Eski' });
  const p = BI.preview({ text: CHROME, name: 'Chrome Passwords.csv' });
  assert.equal(p.source.browser, 'Chrome'); assert.equal(p.total, 5);
  assert.deepEqual(p.counts, { new: 1, changed: 1, same: 0, skip: 3 });
  const json = JSON.stringify(p); for (const s of ['Gh-son', 'Pw2', 'Pw3', 'Pa\\"ss1']) assert.ok(!json.includes(s), 'on izlemede parola: ' + s);
  // Atlanan kaydi secmek ise yaramaz; yalniz yeni secildi -> degisen parola yerinde kalir
  const r = BI.importSelected(p.token, [0, 2, 4]);
  assert.deepEqual([r.added, r.updated], [1, 0]);
  assert.equal(vault.revealPassword('github.com', 'dev@ornek.com'), 'Gh-son');
  assert.equal(vault.revealPassword('ornek.com', 'ali'), 'Eski');
  assert.throws(() => BI.importSelected(p.token, [1]), /süresi doldu|BI_SESSION/);
  const p2 = BI.preview({ text: CHROME }); assert.equal(p2.rows.find(x => x.site === 'github.com' && x.status !== 'skip').status, 'same');
  assert.deepEqual([BI.importSelected(p2.token, [1]).updated], [1]); assert.equal(vault.revealPassword('ornek.com', 'ali'), 'Pw2');
  assert.throws(() => BI.importSelected('yok', [1]), /BI_SESSION|süresi/);
  assert.throws(() => BI.importSelected(BI.preview({ text: FIREFOX }).token, []), /Seçili/);
});

test('dosya bulma: yalniz bilinen adlar ve bilinen klasor; yol istemciye gitmez; geri donusum kutusu enjekte edilir', async () => {
  for (const n of ['Chrome Passwords.csv', 'Microsoft Edge Passwords.csv', 'logins.csv', 'Chrome Şifreleri.csv', 'rapor.csv', 'passwords.txt']) fs.writeFileSync(path.join(DL, n), FIREFOX);
  const L = BI.listExports().files;
  assert.deepEqual(L.map(f => f.name).sort(), ['Chrome Passwords.csv', 'Chrome Şifreleri.csv', 'Microsoft Edge Passwords.csv', 'logins.csv'].sort());
  assert.deepEqual(L.map(f => f.browser).sort(), ['Chrome', 'Chrome', 'Edge', 'Firefox']);
  assert.ok(!JSON.stringify(L).includes(DL.replace(/\\/g, '\\\\')), 'tam yol donmez');
  vault.setup('AnaParola-12345');
  const edge = L.find(f => f.browser === 'Edge');
  const p = BI.preview({ fileId: edge.id }); assert.equal(p.source.name, 'Microsoft Edge Passwords.csv');
  assert.throws(() => BI.preview({ fileId: 'uydurma' }), /bulunamadı/);
  const got = []; BI.useRecycler(async p2 => { got.push(p2); fs.unlinkSync(p2); return true; });
  const r = await BI.recycleExport(edge.id); assert.equal(r.recycled, 'Microsoft Edge Passwords.csv'); assert.equal(got.length, 1);
  await assert.rejects(BI.recycleExport(edge.id), /bulunamadı/);
  BI.useRecycler(async () => false); await assert.rejects(BI.recycleExport(L.find(f => f.name === 'logins.csv').id), /atılamadı/);
  BI.useRecycler(null);
});

test('uclar yalniz yerel HUD; arac kaydi yok; tarayici deposu cozulmez', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'services', 'hud', 'routes-operator.js'), 'utf8');
  for (const r of ['browser-exports', 'browser-preview', 'browser-import', 'browser-discard', 'browser-recycle']) {
    const i = src.indexOf("/api/operator/vault/" + r + "'"); assert.ok(i > 0, r);
    assert.match(src.slice(i, src.indexOf('.add(', i + 10) > 0 ? src.indexOf('.add(', i + 10) : undefined), /\{ local: true \}\)/, r + ' yerel');
  }
  assert.ok(!fs.readFileSync(path.join(__dirname, '..', 'services', 'core', 'tools.js'), 'utf8').includes('browser-import'), 'model araci yok');
  const code = fs.readFileSync(path.join(__dirname, '..', 'services', 'operator', 'browser-import.js'), 'utf8').split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  for (const bad of ['Login Data', 'Local State', 'key4.db', 'logins.json', 'CryptUnprotectData', 'dpapi', 'console.log']) assert.ok(!code.includes(bad), bad);
});
