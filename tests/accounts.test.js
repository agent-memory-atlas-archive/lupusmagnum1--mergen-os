// Mergen OS - Hesap kasasi 1. asama: parolasiz hesap takibi, k-anonim sizinti kontrolu (accounts.test.js)
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const A = require('../services/operator/accounts');

const plus = d => { const x = new Date(); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() + d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };

test('bos baslar; ekleme alan adini sadelestirir; ayni site+giris iki kez eklenmez; arac ciktisinda giris maskeli', () => {
  assert.equal(A.status().count, 0);
  const r = A.add({ site: 'https://www.GitHub.com/login', label: 'is', login: 'yasin@example.com', store: '1password', twoFactor: 'app', passwordChangedAt: plus(-30) });
  assert.equal(r.account.site, 'github.com');
  assert.throws(() => A.add({ site: 'github.com', login: 'yasin@example.com' }), { code: 'ACCOUNT_DUP' });
  assert.throws(() => A.add({ site: 'gecersiz' }), { code: 'ACCOUNT_SITE' });
  const t = A.TOOL.run({ action: 'status' }); assert.equal(t.rows[0].login, 'ya***@example.com'); assert.deepEqual(t.rows[0].findings, []);
  const added = A.TOOL.run({ action: 'add', item: { site: 'ornek.com', login: 'kullanici' } }); assert.equal(added.account.login, 'ku***');
});

test('parola asla kaydedilmez: parola adli alan ya da gizli deger bicimi reddedilir', () => {
  for (const item of [{ site: 'a.com', password: 'x' }, { site: 'b.com', sifre: 'x' }, { site: 'c.com', token: 'x' }, { site: 'd.com', note: 'password: hunter2secret' }, { site: 'e.com', login: 'sk-abcdefghijklmnopqrstuvwxyz' }])
    assert.throws(() => A.add(item), { code: 'ACCOUNT_NO_PASSWORD' }, JSON.stringify(item));
  const raw = fs.readFileSync(path.join(process.env.MERGEN_DATA_DIR, 'accounts.json'), 'utf8');
  assert.doesNotMatch(raw, /hunter2|sk-abc/);
  const src = fs.readFileSync(path.join(__dirname, '..', 'services', 'operator', 'accounts.js'), 'utf8');
  assert.match(A.TOOL.description, /ASLA parola isteme/); assert.ok(!/siteBreaches|pwnedRange/.test(String(A.TOOL.run)), 'arac dis istek atamaz');
  assert.match(src, /'Add-Padding': 'true'/);
});

test('bulgular: eski parola, iki adim yok, yalniz SMS, sizintili parola, degisimden sonra site sizintisi', () => {
  const now = new Date(); now.setHours(0, 0, 0, 0);
  assert.deepEqual(A.findings({ passwordChangedAt: plus(-400), twoFactor: 'none' }, now), ['password_old', 'no_2fa']);
  assert.deepEqual(A.findings({ twoFactor: 'sms' }, now), ['password_age_unknown', 'sms_2fa']);
  assert.deepEqual(A.findings({ passwordChangedAt: plus(-10), twoFactor: 'app', passwordCheck: { pwnedCount: 3 } }, now), ['password_pwned']);
  assert.deepEqual(A.findings({ passwordChangedAt: plus(-10), twoFactor: 'key', siteCheck: { breaches: [{ date: plus(-100) }] } }, now), [], 'sizinti parola degisiminden once');
  assert.deepEqual(A.findings({ passwordChangedAt: plus(-100), twoFactor: 'key', siteCheck: { breaches: [{ date: plus(-10) }] } }, now), ['site_breached_after_change']);
});

test('k-anonim parola kontrolu: yalniz 5 karakter onek gider; dolgu satirlari atilir; gecersiz onek reddedilir', async () => {
  const calls = [];
  const fetchFn = async (url, opts) => { calls.push({ url, opts }); return { ok: true, status: 200, text: async () => 'ABCDEF0123456789ABCDEF0123456789ABC:4\r\n00000000000000000000000000000000000:0\r\nbozuk' }; };
  const r = await A.pwnedRange('5baa6', { fetchFn });
  assert.equal(calls[0].url, 'https://api.pwnedpasswords.com/range/5BAA6'); assert.equal(calls[0].opts.headers['Add-Padding'], 'true');
  assert.deepEqual(r.suffixes, [['ABCDEF0123456789ABCDEF0123456789ABC', 4]]);
  for (const bad of ['5BAA61E4C9B93F3F', '5BAA', 'XYZ12', '']) await assert.rejects(A.pwnedRange(bad, { fetchFn }), { code: 'ACCOUNT_PREFIX' });
  assert.equal(calls.length, 1);
  const id = A.list()[0].id; A.recordPasswordCheck(id, 4);
  assert.equal(A.list()[0].passwordCheck.pwnedCount, 4); assert.ok(A.status().urgent.some(u => u.site === 'github.com'));
  A.update(id, { passwordChangedAt: plus(0) }); assert.equal(A.list()[0].passwordCheck, undefined, 'parola degisince eski sonuc duser');
});

test('site sizintisi: yalniz alan adi gider; sonuc kayda yazilir', async () => {
  const id = A.list().find(a => a.site === 'ornek.com').id; let seen = null;
  const r = await A.siteBreaches(id, { fetchFn: async url => { seen = url; return { ok: true, status: 200, json: async () => [{ Title: 'Ornek', BreachDate: '2024-05-01', DataClasses: ['Email addresses', 'Passwords'] }] }; } });
  assert.equal(seen, 'https://haveibeenpwned.com/api/v3/breaches?domain=ornek.com');
  assert.deepEqual(r.breaches, [{ name: 'Ornek', date: '2024-05-01', data: ['Email addresses', 'Passwords'] }]);
  assert.ok(r.findings.includes('site_breached_after_change'));
});

test('kayit: arac katalogda ve Sage uzmaninda; uclar yalniz yerel; sayfa parolayi sunucuya gondermez', () => {
  assert.ok(require('../services/core/tools').byName.accounts);
  assert.ok(require('../services/crew').SPECIALISTS.sales.tools.includes('accounts'));
  const src = fs.readFileSync(path.join(__dirname, '..', 'services', 'hud', 'routes-ops.js'), 'utf8');
  const block = src.slice(src.indexOf("    .add('GET', '/accounts'"), src.indexOf("    .add('GET', '/api/outputs'"));
  const adds = block.split('\n').filter(l => !l.trim().startsWith('//')).join('\n').split(/\n(?=    \.add\()/); assert.equal(adds.length, 10);
  for (const a of adds) assert.match(a.trim(), /\{ local: true \}\)$/, a.trim().slice(0, 60));
  const page = fs.readFileSync(path.join(__dirname, '..', 'apps', 'hud', 'accounts.html'), 'utf8');
  assert.match(page, /crypto\.subtle\.digest\('SHA-1'/); assert.match(page, /prefix:h\.slice\(0,5\)/);
  assert.doesNotMatch(page, /JSON\.stringify\([^)]*pw\b/); assert.doesNotMatch(page, /localStorage/);
  const E = require('../services/core/egress-log'); assert.ok(E.KINDS.pwned_prefix && E.KINDS.breach_domain);
});
