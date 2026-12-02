// Mergen OS - Hesap kasasi 2. asama: 1Password / Bitwarden komut satiri salt-okunur (password-managers.test.js)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const PM = require('../services/operator/password-managers');
const A = require('../services/operator/accounts');

const OP_OUT = JSON.stringify([
  { id: 'op1', title: 'GitHub', category: 'LOGIN', urls: [{ href: 'https://github.com/login', primary: true }], additional_information: 'yasin@example.com', vault: { name: 'Kisisel' }, updated_at: '2026-09-01T10:00:00Z' },
  { id: 'op2', title: 'Wi-Fi notu', category: 'SECURE_NOTE', additional_information: 'gizli not', vault: { name: 'Kisisel' } },
]);
const BW_OUT = JSON.stringify([
  { id: 'bw1', type: 1, name: 'Ornek', revisionDate: '2026-08-01T00:00:00Z', login: { username: 'yasin', password: 'CokGizliParola123!', totp: 'otpauth://totp/x?secret=ABC', passwordRevisionDate: '2026-07-15T00:00:00Z', uris: [{ uri: 'https://www.ornek.com' }] }, notes: 'not', fields: [{ name: 'pin', value: '9999' }] },
  { id: 'bw2', type: 2, name: 'Guvenli not', notes: 'gizli' },
]);
const calls = [];
function fake({ bwStatus = 'unlocked' } = {}) {
  calls.length = 0;
  PM.useFinder(n => 'C:/fake/' + n);
  PM.useRunner(async (file, args, opts = {}) => { calls.push({ exe: path.basename(file), args, secrets: opts.secrets || [] });
    if (file.endsWith('op.exe')) return OP_OUT; if (args[0] === 'status') return JSON.stringify({ status: bwStatus }); return BW_OUT; });
}

test('kurulu degilse durum ve kurulum komutu; komut calistirilmaz', async () => {
  PM.useFinder(() => null); PM.useRunner(async () => { throw new Error('calismamali'); });
  const s = await PM.status(); assert.equal(s.sources['1password'].state, 'not_installed'); assert.match(s.sources.bitwarden.install, /winget install Bitwarden\.CLI/);
  await assert.rejects(PM.listItems('1password'), { code: 'PM_NOT_INSTALLED' }); await assert.rejects(PM.listItems('lastpass'), { code: 'PM_SOURCE' });
});

test('1Password: yalniz op item list; parola alani yok; giris adi yalniz LOGIN ogesinde', async () => {
  fake(); const items = await PM.listItems('1password');
  assert.deepEqual(calls.map(c => c.args), [['item', 'list', '--format', 'json']]);
  assert.equal(items[0].login, 'yasin@example.com'); assert.deepEqual(items[0].domains, ['github.com']); assert.equal(items[1].login, '');
});

test('Bitwarden: oturum yoksa kilitli ve komut yok; varsa ham cikti guvenli alanlara indirilir (parola, TOTP sirri, not, ozel alan yok)', async () => {
  fake(); const old = process.env.BW_SESSION; delete process.env.BW_SESSION;
  try {
    assert.equal((await PM.status()).sources.bitwarden.state, 'locked'); await assert.rejects(PM.listItems('bitwarden'), { code: 'PM_LOCKED' });
    assert.ok(!calls.some(c => c.exe === 'bw.exe'));
    process.env.BW_SESSION = 'sahte-oturum';
    assert.equal((await PM.status()).sources.bitwarden.state, 'unlocked');
    const items = await PM.listItems('bitwarden');
    assert.deepEqual(calls.filter(c => c.exe === 'bw.exe').map(c => c.args), [['status'], ['list', 'items']]);
    assert.ok(calls.filter(c => c.exe === 'bw.exe').every(c => c.secrets.join() === 'BW_SESSION'), 'yalniz BW_SESSION aktarilir');
    assert.equal(items.length, 1, 'yalniz giris ogeleri');
    assert.deepEqual(items[0], { source: 'bitwarden', id: 'bw1', title: 'Ornek', category: 'login', domains: ['ornek.com'], login: 'yasin', vault: '', updatedAt: '2026-08-01T00:00:00Z', passwordChangedAt: '2026-07-15', totp: true });
    assert.doesNotMatch(JSON.stringify(items), /CokGizli|otpauth|9999|secret=/);
  } finally { if (old === undefined) delete process.env.BW_SESSION; else process.env.BW_SESSION = old; }
});

test('onizleme ve ice aktarma: yeni / guncellenecek; yalniz secilenler; parola kayda girmez', async () => {
  fake(); process.env.BW_SESSION = 'sahte-oturum';
  try {
    A.add({ site: 'ornek.com', login: 'yasin', store: 'memory', twoFactor: 'none' });
    const p = await PM.preview('bitwarden'); assert.equal(p.counts.update, 1);
    assert.deepEqual(p.rows[0].changes.sort(), ['passwordChangedAt', 'store', 'twoFactor']);
    const op = await PM.preview('1password'); assert.equal(op.counts.add, 1); assert.equal(op.counts.skip, 1);
    await assert.rejects(PM.importSelected('1password', []), { code: 'PM_NOTHING' });
    const r1 = await PM.importSelected('1password', ['op1', 'op2']); assert.deepEqual([r1.added, r1.updated], [1, 0]);
    const r2 = await PM.importSelected('bitwarden', ['bw1']); assert.deepEqual([r2.added, r2.updated], [0, 1]);
    const acc = A.list().find(a => a.site === 'ornek.com'); assert.deepEqual([acc.store, acc.twoFactor, acc.passwordChangedAt], ['bitwarden', 'app', '2026-07-15']);
    assert.equal(A.list().find(a => a.site === 'github.com').store, '1password');
    const raw = fs.readFileSync(path.join(process.env.MERGEN_DATA_DIR, 'accounts.json'), 'utf8'); assert.doesNotMatch(raw, /CokGizli|otpauth|9999/);
    assert.equal((await PM.preview('bitwarden')).counts.same, 1, 'ikinci kez aktarinca degisiklik yok');
  } finally { delete process.env.BW_SESSION; }
});

test('kaynak kurallari: yazma komutu yok, kabuk yok; arac yalniz durum gorur', async () => {
  const full = fs.readFileSync(path.join(__dirname, '..', 'services', 'operator', 'password-managers.js'), 'utf8').split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  // parola okuma ('get') yalniz 3. asamanin revealPassword fonksiyonunda (kullanici karari 2026-10-23)
  const reveal = full.slice(full.indexOf('async function revealPassword'), full.indexOf('module.exports')); const src = full.replace(reveal, '');
  for (const bad of ["'edit'", "'delete'", "'create'", "'get'", "'unlock'", "'item', 'get'", 'shell: true', 'exec(']) assert.ok(!src.includes(bad), bad);
  for (const bad of ["'edit'", "'delete'", "'create'", "'unlock'", 'shell: true', 'exec(']) assert.ok(!reveal.includes(bad), bad);
  fake(); const t = await A.TOOL.run({ action: 'managers' }); assert.ok(t.sources['1password']); assert.ok(!calls.some(c => c.args.includes('list') && c.args.includes('items')), 'arac kasayi listelemez');
  PM.useRunner(null); PM.useFinder(null);
});

test('3. asama: etiketle doldurma; site basina tek onay (yalniz HUD), alan adi ve tek parola alani denetimi, form gonderilmez, parola sizmaz', async () => {
  fake(); process.env.BW_SESSION = 'sahte-oturum';
  const Browser = require('../services/core/browser');
  const logs = []; const filled = [];
  const page = url => ({ url: () => url, locator: () => ({ count: async () => 1, first: () => ({ fill: async v => { filled.push(v); } }) }) });
  const mk = url => { const b = Object.create(Browser.prototype); b.eventBus = { emit: (e, d) => logs.push(JSON.stringify(d)) }; b.ensure = async () => page(url); return b; };
  calls.length = 0;
  try {
    const acc = A.list().find(a => a.site === 'ornek.com');
    await assert.rejects(mk('https://ornek.com/login').fillPassword(acc.id), { code: 'PW_FILL_FIRST_TIME' }, 'ilk kez kullanici acmali');
    A.update(acc.id, { autofill: true }); assert.notEqual(A.list().find(a => a.id === acc.id).autofill, true, 'arac/model otomatik doldurmayi acamaz');
    const memo = A.list().find(a => a.store !== '1password' && a.store !== 'bitwarden');
    if (memo) assert.throws(() => A.setAutofill(memo.id, true), { code: 'ACCOUNT_AUTOFILL_STORE' });
    A.setAutofill(acc.id, true);
    for (const bad of ['https://ornek.com.kotu.net/login', 'https://kotu-ornek.com/', 'http://ornek.com/login', 'about:blank'])
      await assert.rejects(mk(bad).fillPassword(acc.id), { code: 'PW_FILL_DOMAIN' }, bad);
    assert.equal(filled.length, 0); assert.ok(!calls.some(c => c.args[0] === 'get'), 'yanlis sitede kasadan parola alinmaz');
    PM.useRunner(async (file, args) => { calls.push({ args }); if (args[0] === 'get') return 'CokGizliParola123!\n'; if (args[0] === 'status') return '{"status":"unlocked"}'; return BW_OUT; });
    const msg = await mk('https://www.ornek.com/login').fillPassword(acc.id);
    assert.deepEqual(filled, ['CokGizliParola123!']); assert.deepEqual(calls.find(c => c.args[0] === 'get').args, ['get', 'password', 'bw1']);
    assert.match(msg, /Form gonderilmedi/); assert.doesNotMatch(msg + logs.join(), /CokGizli/);
    assert.ok(require('../services/core/tools').byName.browser_fill_password.risk === 'internal');
  } finally { delete process.env.BW_SESSION; PM.useRunner(null); PM.useFinder(null); }
});
