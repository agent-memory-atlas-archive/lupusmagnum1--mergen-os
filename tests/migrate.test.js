// Mergen OS - Tasinma paketi (mergen-migrate/1) birim testleri. Lansman kapisi G3 (R1).
// Test edilen moduller: scripts/migrate-common.js, scripts/migrate-export.js, scripts/migrate-import.js
'use strict';
const { tmp } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const C = require('../scripts/migrate-common');
const { exportPack } = require('../scripts/migrate-export');
const { importPack, verifyPack, mergeEnv } = require('../scripts/migrate-import');

// Yardimci: izole gecici klasor olustur
function makeTempDir(prefix = 'migrate-test-') {
  return fs.mkdtempSync(path.join(tmp, prefix));
}

// Yardimci: gecerli test SQLite veritabani olustur
function createTestDb(dbPath, { tables = 3, rows = 5 } = {}) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  try {
    for (let t = 1; t <= tables; t++) {
      db.exec(`CREATE TABLE table_${t} (id INTEGER PRIMARY KEY, name TEXT, created_at TEXT);`);
      for (let r = 1; r <= rows; r++) {
        db.exec(`INSERT INTO table_${t} (name, created_at) VALUES ('row_${r}_t${t}', '${new Date().toISOString()}');`);
      }
    }
  } finally {
    db.close();
  }
}

// ============================================================================
// 1. safeRel: Guvenli Goreli Yol Denetimi
// ============================================================================
test('safeRel: gecerli goreli yollari kabul eder', () => {
  assert.equal(C.safeRel('data.json'), true);
  assert.equal(C.safeRel('nested/file.txt'), true);
  assert.equal(C.safeRel('deep/nested/directory/structure/file.bin'), true);
  assert.equal(C.safeRel('docs/manual-v1.0.md'), true);
  assert.equal(C.safeRel('assets/images/photo_01.png'), true);
});

test('safeRel: guvensiz ve zararli yollari reddeder (dizin atlatma, mutlak yol, surucu harfi, null byte)', () => {
  // Bos / gecersiz tipler
  assert.equal(C.safeRel(''), false);
  assert.equal(C.safeRel(null), false);
  assert.equal(C.safeRel(undefined), false);
  assert.equal(C.safeRel(123), false);
  assert.equal(C.safeRel({}), false);

  // 400 karakterden uzun yollar
  assert.equal(C.safeRel('a'.repeat(401)), false);
  assert.equal(C.safeRel('a'.repeat(400)), true);

  // Dizin atlatma ('..' ve '.')
  assert.equal(C.safeRel('..'), false);
  assert.equal(C.safeRel('../etc/passwd'), false);
  assert.equal(C.safeRel('a/../b'), false);
  assert.equal(C.safeRel('folder/..'), false);
  assert.equal(C.safeRel('.'), false);
  assert.equal(C.safeRel('./file.txt'), false);
  assert.equal(C.safeRel('a/./b'), false);
  assert.equal(C.safeRel('a//b'), false);

  // Windows ters egik cizgi ve surucu harfleri
  assert.equal(C.safeRel('a\\b'), false);
  assert.equal(C.safeRel('C:data.txt'), false);
  assert.equal(C.safeRel('D:/data.txt'), false);
  assert.equal(C.safeRel('c:/windows/system32'), false);

  // Mutlak kok yol
  assert.equal(C.safeRel('/etc/passwd'), false);
  assert.equal(C.safeRel('/file.txt'), false);

  // Null byte enjeksiyonu
  assert.equal(C.safeRel('file.txt\0.exe'), false);
});

// ============================================================================
// 2. Ortak Yardimcilar: sha256Buf, sha256File, stamp, appVersion, major, parseArgs, envNames
// ============================================================================
test('sha256Buf ve sha256File: SHA-256 ozetini buyuk harf hex olarak hesaplar', async () => {
  const buf = Buffer.from('mergen-os-migration-test-data');
  const expected = crypto.createHash('sha256').update(buf).digest('hex').toUpperCase();
  assert.equal(C.sha256Buf(buf), expected);

  const testDir = makeTempDir('hash-test-');
  const filePath = path.join(testDir, 'sample.txt');
  fs.writeFileSync(filePath, buf);
  const fileHash = await C.sha256File(filePath);
  assert.equal(fileHash, expected);

  await assert.rejects(async () => {
    await C.sha256File(path.join(testDir, 'non-existent-file.bin'));
  });
});

test('stamp, appVersion ve major: surum ve zaman damgasi uretimi', () => {
  const d = new Date(2026, 10, 6, 14, 30, 45); // 2026-11-06 14:30:45
  assert.equal(C.stamp(d), '2026-11-06-143045');

  const testRoot = makeTempDir('version-test-');
  fs.writeFileSync(path.join(testRoot, 'package.json'), JSON.stringify({ version: '3.1.4' }));
  assert.equal(C.appVersion(testRoot), '3.1.4');
  assert.equal(C.major('3.1.4'), 3);
  assert.equal(C.major('4.0.0-beta'), 4);
  assert.equal(C.major('gecersiz'), 0);

  // package.json olmayan klasorde varsayilan
  const emptyRoot = makeTempDir('empty-root-');
  assert.equal(C.appVersion(emptyRoot), '0.0.0');
});

test('parseArgs: CLI bayraklari, degerli argumanlar ve tekrarlanabilir exclude', () => {
  const argv = ['--out', 'my-pack', '--with-keys', '--exclude', 'cache', '--exclude', 'temp', '--dry-run'];
  const parsed = C.parseArgs(argv, ['with-keys', 'dry-run']);
  assert.equal(parsed.out, 'my-pack');
  assert.equal(parsed['with-keys'], true);
  assert.equal(parsed['dry-run'], true);
  assert.deepEqual(parsed.exclude, ['cache', 'temp']);

  assert.throws(() => {
    C.parseArgs(['--out'], []);
  }, /Missing value for --out/);
});

test('envNames: yalniz degisken adlarini ayiklar, degerleri ve aciklamalari dislar', () => {
  const sampleEnv = `
# Ortam yapilandirmasi
APP_PORT=3000
HOST_NAME=127.0.0.1
EMPTY_VAR=
QUOTED_VAR="secret-token-value"
SINGLE_QUOTED='test-val'
  INDENTED_KEY=value
123_INVALID=value
`;
  const names = C.envNames(sampleEnv);
  assert.deepEqual(names, ['APP_PORT', 'HOST_NAME', 'EMPTY_VAR', 'QUOTED_VAR', 'SINGLE_QUOTED', 'INDENTED_KEY']);
});

// ============================================================================
// 3. scanData: Alfabetik Siralama, Canli Dosya ve Gecici Dizin Atlatma, Anahtar Tespiti
// ============================================================================
test('scanData: data klasorunu alfabetik tarar, canli dosyalari atlar, anahtar dosyalarini ayirir', () => {
  const dataDir = makeTempDir('scan-data-');

  // Canli DB ve kilit dosyalari (atlanmali)
  fs.writeFileSync(path.join(dataDir, 'mergen.db'), 'canli veritabani');
  fs.writeFileSync(path.join(dataDir, 'mergen.db-wal'), 'wal dosyasi');
  fs.writeFileSync(path.join(dataDir, 'mergen.db-shm'), 'shm dosyasi');
  fs.writeFileSync(path.join(dataDir, 'mergen.lock'), '{"pid":1234}');
  fs.writeFileSync(path.join(dataDir, 'mergen.restore.db'), 'restore dosyasi');

  // Atlanan gecici klasorler
  fs.mkdirSync(path.join(dataDir, 'cache'), { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'cache', 'cached.bin'), 'cache content');
  fs.mkdirSync(path.join(dataDir, 'temp'), { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'temp', 'scratch.tmp'), 'temp content');
  fs.mkdirSync(path.join(dataDir, 'logs'), { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'logs', 'app.log'), 'log content');
  fs.mkdirSync(path.join(dataDir, 'browser-profile'), { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'browser-profile', 'cookies.sqlite'), 'cookies');

  // Log ve gecici dosyalar
  fs.writeFileSync(path.join(dataDir, 'debug.log'), 'debug text');
  fs.writeFileSync(path.join(dataDir, 'transient.tmp'), 'temp text');

  // Anahtar dosyalari (keys listesine girmeli)
  fs.writeFileSync(path.join(dataDir, 'vault.json'), '{"vault":"secret"}');
  fs.writeFileSync(path.join(dataDir, 'license.key'), 'test-license-key');
  fs.mkdirSync(path.join(dataDir, 'google-creds'), { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'google-creds', 'oauth.json'), '{"client":"id"}');

  // Standart kullanici dosyalari (files listesine alfabetik girmeli)
  fs.mkdirSync(path.join(dataDir, 'notes'), { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'notes', 'zeta.txt'), 'zeta');
  fs.writeFileSync(path.join(dataDir, 'notes', 'alpha.txt'), 'alpha');
  fs.writeFileSync(path.join(dataDir, 'profile.json'), '{"user":"mergen"}');
  fs.writeFileSync(path.join(dataDir, 'avatar.png'), 'pngdata');

  const scanned = C.scanData(dataDir);

  // files listesinde anahtar veya atlanan dosyalar olmamali
  const fileRels = scanned.files.map(f => f.rel);
  assert.deepEqual(fileRels, ['avatar.png', 'notes/alpha.txt', 'notes/zeta.txt', 'profile.json']);

  // keys listesinde anahtarlar yer almali
  const keyRels = scanned.keys.map(k => k.rel).sort();
  assert.deepEqual(keyRels, ['google-creds/oauth.json', 'license.key', 'vault.json']);

  // skipped listesinde beklenen nedenler olmali
  const skippedMap = new Map(scanned.skipped.map(s => [s.rel, s.why]));
  assert.equal(skippedMap.get('mergen.db'), 'live-database-or-lock');
  assert.equal(skippedMap.get('mergen.db-wal'), 'live-database-or-lock');
  assert.equal(skippedMap.get('mergen.lock'), 'live-database-or-lock');
  assert.equal(skippedMap.get('cache'), 'cache-or-browser-profile');
  assert.equal(skippedMap.get('temp'), 'cache-or-browser-profile');
  assert.equal(skippedMap.get('browser-profile'), 'cache-or-browser-profile');
  assert.equal(skippedMap.get('debug.log'), 'log-or-temp');
  assert.equal(skippedMap.get('transient.tmp'), 'log-or-temp');
});

test('scanData: skipMedia ve exclude parametrelerini dogru isletir', () => {
  const dataDir = makeTempDir('scan-media-');
  fs.mkdirSync(path.join(dataDir, 'videos'), { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'videos', 'clip.mp4'), 'mp4');
  fs.mkdirSync(path.join(dataDir, 'custom-folder'), { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'custom-folder', 'data.txt'), 'data');

  // skipMedia: true iken videos atlanir
  const s1 = C.scanData(dataDir, { skipMedia: true });
  assert.ok(s1.skipped.some(s => s.rel === 'videos' && s.why === 'skip-media'));
  assert.ok(!s1.files.some(f => f.rel.startsWith('videos/')));

  // skipMedia: false iken videos taranir
  const s2 = C.scanData(dataDir, { skipMedia: false });
  assert.ok(s2.files.some(f => f.rel === 'videos/clip.mp4'));

  // exclude ile ozel klasor dislanir
  const s3 = C.scanData(dataDir, { exclude: ['custom-folder'] });
  assert.ok(s3.skipped.some(s => s.rel === 'custom-folder' && s.why === 'excluded'));
  assert.ok(!s3.files.some(f => f.rel.startsWith('custom-folder/')));
});

// ============================================================================
// 4. encryptKeys & decryptKeys: scrypt + AES-256-GCM, AAD Baglama, Parola Dogrulama ve Kurcalama Tespiti
// ============================================================================
test('encryptKeys ve decryptKeys: parola uzunlugu >= 8 chars dogrulamasi', () => {
  const payload = { env: 'PORT=3000', files: { 'vault.json': 'eA==' } };
  const aad = crypto.randomUUID();

  // Kisa parola reddedilir
  assert.throws(() => C.encryptKeys(payload, '', aad), { code: 'WEAK_PASSWORD' });
  assert.throws(() => C.encryptKeys(payload, 'short', aad), { code: 'WEAK_PASSWORD' });
  assert.throws(() => C.encryptKeys(payload, '1234567', aad), { code: 'WEAK_PASSWORD' });

  // 8 karakter ve uzeri parola kabul edilir
  const enc = C.encryptKeys(payload, 'testpass', aad);
  assert.equal(enc.format, 'mergen-keys/1');
  assert.equal(enc.cipher, 'aes-256-gcm');
  assert.equal(enc.kdf, 'scrypt');
  assert.ok(enc.salt);
  assert.ok(enc.iv);
  assert.ok(enc.tag);
  assert.ok(enc.ciphertext);
});

test('encryptKeys ve decryptKeys: basarili sifreleme-desifreleme turu ve AAD baglantisi', () => {
  const payload = {
    env: 'APP_ENV=test\nMERGEN_DATA_DIR=data',
    files: {
      'vault.json': Buffer.from('{"vault":"test-value"}').toString('base64'),
      'license.key': Buffer.from('active-license').toString('base64')
    }
  };
  const packUuid = crypto.randomUUID();
  const pass = 'test-pass8';

  const enc = C.encryptKeys(payload, pass, packUuid);
  const decrypted = C.decryptKeys(enc, pass, packUuid);
  assert.deepEqual(decrypted, payload);

  // Yanlis parola WRONG_PASSWORD firlatir
  assert.throws(() => {
    C.decryptKeys(enc, 'wrongpass', packUuid);
  }, { code: 'WRONG_PASSWORD' });

  // Yanlis AAD (farkli paket UUID) WRONG_PASSWORD firlatir
  const differentUuid = crypto.randomUUID();
  assert.throws(() => {
    C.decryptKeys(enc, pass, differentUuid);
  }, { code: 'WRONG_PASSWORD' });
});

test('decryptKeys: kurcalama (ciphertext, tag, salt) ve gecersiz format durumunda WRONG_PASSWORD veya KEYS_FORMAT firlatir', () => {
  const payload = { test: true };
  const aad = 'aad-test-uuid';
  const pass = 'mig-pass1';
  const enc = C.encryptKeys(payload, pass, aad);

  // Ciphertext kurcalanmis
  const tamperedCt = { ...enc, ciphertext: Buffer.from('corrupted-ciphertext').toString('base64') };
  assert.throws(() => C.decryptKeys(tamperedCt, pass, aad), { code: 'WRONG_PASSWORD' });

  // Auth tag kurcalanmis
  const tamperedTag = { ...enc, tag: '00'.repeat(16) };
  assert.throws(() => C.decryptKeys(tamperedTag, pass, aad), { code: 'WRONG_PASSWORD' });

  // Salt kurcalanmis
  const tamperedSalt = { ...enc, salt: 'ff'.repeat(16) };
  assert.throws(() => C.decryptKeys(tamperedSalt, pass, aad), { code: 'WRONG_PASSWORD' });

  // Gecersiz format / kdf / cipher
  assert.throws(() => C.decryptKeys({ ...enc, format: 'unknown/1' }, pass, aad), { code: 'KEYS_FORMAT' });
  assert.throws(() => C.decryptKeys({ ...enc, kdf: 'pbkdf2' }, pass, aad), { code: 'KEYS_FORMAT' });
  assert.throws(() => C.decryptKeys({ ...enc, cipher: 'aes-128-cbc' }, pass, aad), { code: 'KEYS_FORMAT' });

  // Sinir disi parametreler (N > 1 << 20)
  assert.throws(() => C.decryptKeys({ ...enc, N: (1 << 20) + 1 }, pass, aad), { code: 'KEYS_FORMAT' });
});

// ============================================================================
// 5. runningPid: Aktif Kilit ve Canli Surec Kontrolu
// ============================================================================
test('runningPid: kilit dosyasi yoksa, bozuksa veya surec oluyse null doner', () => {
  const testDir = makeTempDir('lock-test-');
  const lockPath = path.join(testDir, 'mergen.lock');

  // Dosya yok
  assert.equal(C.runningPid([lockPath]), null);

  // Bozuk JSON
  fs.writeFileSync(lockPath, 'not-json');
  assert.equal(C.runningPid([lockPath]), null);

  // Gecersiz pid
  fs.writeFileSync(lockPath, JSON.stringify({ pid: 0 }));
  assert.equal(C.runningPid([lockPath]), null);

  // Kesinlikle olu PID (99999999)
  fs.writeFileSync(lockPath, JSON.stringify({ pid: 99999999 }));
  assert.equal(C.runningPid([lockPath]), null);
});

test('runningPid: aktif Node surecini kilit dosyasindan dogru tespit eder', () => {
  const testDir = makeTempDir('active-lock-');
  const lockPath = path.join(testDir, 'mergen.lock');

  // Mevcut calisan node surecinin pid'si
  fs.writeFileSync(lockPath, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
  const detected = C.runningPid([lockPath]);
  assert.equal(detected, process.pid);
});

// ============================================================================
// 6. mergeEnv: .env Birlestirme, Dolu Degerleri Koruma, Bos/Eksik Degerleri Doldurma
// ============================================================================
test('mergeEnv: hedef null ise kaynagi oldugu gibi alir', () => {
  const src = 'VAR_A=100\nVAR_B=test\n';
  const res = mergeEnv(null, src);
  assert.equal(res.text, src);
  assert.deepEqual(res.filled.sort(), ['VAR_A', 'VAR_B']);
  assert.deepEqual(res.kept, []);
});

test('mergeEnv: mevcut dolu degerleri korur, yalnizca bos veya eksik degerleri tamamlar', () => {
  const target = [
    '# Hedef dosya',
    'EXISTING_FULL="user_custom_value"',
    'EXISTING_EMPTY=',
    'EXISTING_EMPTY_QUOTES=""',
    'EXISTING_EMPTY_SINGLE=\'\'',
    'UNCHANGED_LOCAL=my_local_val'
  ].join('\n');

  const source = [
    'EXISTING_FULL="source_default_value"',
    'EXISTING_EMPTY="source_filled_value"',
    'EXISTING_EMPTY_QUOTES="source_filled_quotes"',
    'EXISTING_EMPTY_SINGLE="source_filled_single"',
    'NEW_FEATURE_ENABLED=true',
    'NEW_FEATURE_PORT=8080'
  ].join('\n');

  const res = mergeEnv(target, source);

  // EXISTING_FULL korunmali
  assert.ok(res.text.includes('EXISTING_FULL="user_custom_value"'));
  assert.ok(!res.text.includes('EXISTING_FULL="source_default_value"'));
  assert.ok(res.kept.includes('EXISTING_FULL'));

  // Bos degerler doldurulmali
  assert.ok(res.text.includes('EXISTING_EMPTY="source_filled_value"'));
  assert.ok(res.text.includes('EXISTING_EMPTY_QUOTES="source_filled_quotes"'));
  assert.ok(res.text.includes('EXISTING_EMPTY_SINGLE="source_filled_single"'));
  assert.ok(res.filled.includes('EXISTING_EMPTY'));
  assert.ok(res.filled.includes('EXISTING_EMPTY_QUOTES'));
  assert.ok(res.filled.includes('EXISTING_EMPTY_SINGLE'));

  // Eksik degerler alt bolume eklenmeli
  assert.ok(res.text.includes('# Imported by migrate-import.js'));
  assert.ok(res.text.includes('NEW_FEATURE_ENABLED=true'));
  assert.ok(res.text.includes('NEW_FEATURE_PORT=8080'));
  assert.ok(res.filled.includes('NEW_FEATURE_ENABLED'));
  assert.ok(res.filled.includes('NEW_FEATURE_PORT'));

  // Sadece yerelde olan korunmali
  assert.ok(res.text.includes('UNCHANGED_LOCAL=my_local_val'));
});

// ============================================================================
// 7. exportPack: Veritabani VACUUM INTO, SHA-256 Dogrulama, keys.enc ve manifest.json
// ============================================================================
test('exportPack: gecersiz parametreleri ve guvensiz durumlari yakalar', async () => {
  const root = makeTempDir('export-guard-');
  const dataDir = path.join(root, 'data');
  fs.mkdirSync(dataDir, { recursive: true });

  // Veritabani yokken NO_DATABASE
  await assert.rejects(
    () => exportPack({ root, dataDir, out: path.join(root, 'pack') }),
    { code: 'NO_DATABASE' }
  );

  createTestDb(path.join(dataDir, 'mergen.db'));

  // Hedef klasor zaten varsa TARGET_EXISTS
  const existingOut = path.join(root, 'pack-existing');
  fs.mkdirSync(existingOut, { recursive: true });
  await assert.rejects(
    () => exportPack({ root, dataDir, out: existingOut }),
    { code: 'TARGET_EXISTS' }
  );

  // Hedef data klasoru icindeyse TARGET_INSIDE_DATA
  const insideOut = path.join(dataDir, 'nested-pack');
  await assert.rejects(
    () => exportPack({ root, dataDir, out: insideOut }),
    { code: 'TARGET_INSIDE_DATA' }
  );

  // withKeys var ama parola yoksa NO_PASSWORD
  await assert.rejects(
    () => exportPack({ root, dataDir, out: path.join(root, 'p1'), withKeys: true }),
    { code: 'NO_PASSWORD' }
  );

  // withKeys var ama parola kisa ise WEAK_PASSWORD
  await assert.rejects(
    () => exportPack({ root, dataDir, out: path.join(root, 'p2'), withKeys: true, password: 'short' }),
    { code: 'WEAK_PASSWORD' }
  );
});

test('exportPack: dryRun modu disk degisikligi yapmadan plan doner', async () => {
  const root = makeTempDir('export-dry-');
  const dataDir = path.join(root, 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  createTestDb(path.join(dataDir, 'mergen.db'));
  fs.writeFileSync(path.join(dataDir, 'doc.txt'), 'hello');
  fs.writeFileSync(path.join(dataDir, 'vault.json'), '{"vault":1}');

  const out = path.join(root, 'out-dry');
  const res = await exportPack({ root, dataDir, out, dryRun: true });

  assert.equal(res.ok, true);
  assert.equal(res.dryRun, true);
  assert.equal(res.files, 1); // doc.txt
  assert.ok(res.keysLeftOut.includes('vault.json'));
  assert.equal(fs.existsSync(out), false, 'dry-run klasor olusturmamali');
});

test('exportPack: tam disa aktarma (anahtarsiz) manifest, VACUUM INTO DB ve veri dosyalarini yazar', async () => {
  const root = makeTempDir('export-full-');
  const dataDir = path.join(root, 'data');
  const envFile = path.join(root, '.env');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(envFile, 'VAR_ONE=value1\nVAR_TWO=value2\n');

  createTestDb(path.join(dataDir, 'mergen.db'), { tables: 4, rows: 2 });
  fs.mkdirSync(path.join(dataDir, 'sub'), { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'sub', 'info.json'), JSON.stringify({ ok: true }));
  fs.writeFileSync(path.join(dataDir, 'plain.txt'), 'mergen data file');
  fs.writeFileSync(path.join(dataDir, 'vault.json'), 'secret vault');

  const out = path.join(root, 'out-pack');
  const res = await exportPack({ root, dataDir, envFile, out, withKeys: false });

  assert.equal(res.ok, true);
  assert.equal(res.keysIncluded, false);
  assert.ok(res.keysLeftOut.includes('vault.json'));
  assert.ok(res.keysLeftOut.includes('.env'));

  // Snapshot veritabani kontrolu
  const snapDb = path.join(out, 'db', 'mergen.db');
  assert.ok(fs.existsSync(snapDb));
  const snapCheck = new DatabaseSync(snapDb, { readOnly: true });
  try {
    assert.equal(snapCheck.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  } finally {
    snapCheck.close();
  }

  // Veri dosyalari kopyalanmis ve ozetleri dogru
  assert.ok(fs.existsSync(path.join(out, 'data', 'sub', 'info.json')));
  assert.ok(fs.existsSync(path.join(out, 'data', 'plain.txt')));

  // Manifest dogrulamasi
  const manifestPath = path.join(out, 'manifest.json');
  assert.ok(fs.existsSync(manifestPath));
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.format, C.FORMAT);
  assert.equal(manifest.db.file, 'db/mergen.db');
  assert.equal(manifest.db.integrity, 'ok');
  assert.equal(manifest.files.length, 2);
  assert.deepEqual(manifest.envNames, ['VAR_ONE', 'VAR_TWO']);
});

test('exportPack: withKeys ile anahtar dosyalari ve .env sifreli keys.enc olarak cikarilir', async () => {
  const root = makeTempDir('export-keys-');
  const dataDir = path.join(root, 'data');
  const envFile = path.join(root, '.env');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(envFile, 'VAR_CFG="test-env-val"\n');

  createTestDb(path.join(dataDir, 'mergen.db'));
  fs.writeFileSync(path.join(dataDir, 'vault.json'), '{"vaultKey":"vault-token"}');
  fs.writeFileSync(path.join(dataDir, 'license.key'), 'pro-license-string');
  fs.mkdirSync(path.join(dataDir, 'google-creds'), { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'google-creds', 'client.json'), '{"oauth":"data"}');

  const out = path.join(root, 'out-keys-pack');
  const pass = 'test-pass8';
  const res = await exportPack({ root, dataDir, envFile, out, withKeys: true, password: pass });

  assert.equal(res.ok, true);
  assert.equal(res.keysIncluded, true);

  // keys.enc var ve cozumlenebilir
  const keysEncPath = path.join(out, 'keys.enc');
  assert.ok(fs.existsSync(keysEncPath));
  const encObj = JSON.parse(fs.readFileSync(keysEncPath, 'utf8'));
  const decrypted = C.decryptKeys(encObj, pass, res.id);

  assert.equal(decrypted.env, 'VAR_CFG="test-env-val"\n');
  assert.ok(decrypted.files['vault.json']);
  assert.ok(decrypted.files['license.key']);
  assert.ok(decrypted.files['google-creds/client.json']);
});

// ============================================================================
// 8. verifyPack & importPack: Paket Dogrulama, Hash/Boyut Kurcalama Tespiti, Canli Surec Engeli, Geri Yukleme
// ============================================================================
test('verifyPack: eksik, bozuk manifest ve ana surum uyumsuzlugunu reddeder', async () => {
  const root = makeTempDir('verify-invalid-');
  const pack = makeTempDir('pack-invalid-');

  // manifest.json yok
  await assert.rejects(
    () => verifyPack({ pack, root }),
    { code: 'MANIFEST_UNREADABLE' }
  );

  // format hatali
  fs.writeFileSync(path.join(pack, 'manifest.json'), JSON.stringify({ format: 'bad/1' }));
  await assert.rejects(
    () => verifyPack({ pack, root }),
    { code: 'FORMAT' }
  );

  // Major versiyon uyumsuzlugu
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ version: '3.0.0' }));
  fs.writeFileSync(path.join(pack, 'manifest.json'), JSON.stringify({
    format: C.FORMAT,
    app: { version: '2.0.0' }
  }));
  await assert.rejects(
    () => verifyPack({ pack, root }),
    { code: 'VERSION' }
  );
});

test('verifyPack: kurcalanmis dosya boyutu, ozeti ve guvensiz yollari problem olarak raporlar', async () => {
  const root = makeTempDir('verify-problems-');
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ version: '3.0.0' }));

  const dataDir = path.join(root, 'src-data');
  createTestDb(path.join(dataDir, 'mergen.db'));
  fs.writeFileSync(path.join(dataDir, 'file1.txt'), 'original text');

  const pack = path.join(root, 'pack-tamper');
  await exportPack({ root, dataDir, out: pack, withKeys: false });

  // 1) Ozet kurcalamasi: dosya icerigini degistir
  fs.writeFileSync(path.join(pack, 'data', 'file1.txt'), 'tampered content with diff hash');
  const v1 = await verifyPack({ pack, root });
  assert.ok(v1.problems.some(p => p.startsWith('HASH_MISMATCH:data/file1.txt') || p.startsWith('SIZE_MISMATCH:data/file1.txt')));

  // 2) Guvensiz dosya yolu manifest'e elle eklenmis
  const m = JSON.parse(fs.readFileSync(path.join(pack, 'manifest.json'), 'utf8'));
  m.files.push({ path: 'data/../unsafe.txt', size: 10, sha256: 'AAAA' });
  fs.writeFileSync(path.join(pack, 'manifest.json'), JSON.stringify(m));

  const v2 = await verifyPack({ pack, root });
  assert.ok(v2.problems.some(p => p.startsWith('UNSAFE_PATH:')));
});

test('importPack: calisan Mergen sureci (aktif lock) varsa MERGEN_RUNNING firlatir ve hicbir sey yazmaz', async () => {
  const root = makeTempDir('import-running-');
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ version: '3.0.0' }));

  const dataDir = path.join(root, 'data');
  createTestDb(path.join(dataDir, 'mergen.db'));
  fs.writeFileSync(path.join(dataDir, 'test.txt'), 'content');

  const pack = path.join(root, 'pack-run');
  await exportPack({ root, dataDir, out: pack, withKeys: false });

  // Canli process.pid ile lock dosyasi olustur
  fs.writeFileSync(path.join(dataDir, 'mergen.lock'), JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));

  const targetDataDir = path.join(root, 'target-data');
  fs.mkdirSync(targetDataDir, { recursive: true });
  fs.writeFileSync(path.join(targetDataDir, 'mergen.lock'), JSON.stringify({ pid: process.pid }));

  await assert.rejects(
    () => importPack({ pack, root, dataDir: targetDataDir }),
    { code: 'MERGEN_RUNNING' }
  );

  // targetDataDir icine restore db yazilmamis olmali
  assert.equal(fs.existsSync(path.join(targetDataDir, 'mergen.restore.db')), false);
});

test('importPack: basarili ice aktarma, pre-import yedekleme, mergen.restore.db yazimi ve .env birlestirme', async () => {
  const root = makeTempDir('import-success-');
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ version: '3.0.0' }));

  // 1) Kaynak paketi olustur
  const srcData = path.join(root, 'src-data');
  const srcEnv = path.join(root, 'src.env');
  createTestDb(path.join(srcData, 'mergen.db'), { tables: 2, rows: 3 });
  fs.writeFileSync(srcEnv, 'SHARED_VAR="src_val"\nNEW_FEATURE="src_new"\n');
  fs.writeFileSync(path.join(srcData, 'vault.json'), '{"v":1}');
  fs.writeFileSync(path.join(srcData, 'user_doc.txt'), 'imported user doc content');

  const pack = path.join(root, 'valid-pack');
  const pass = 'test-pass8';
  await exportPack({ root, dataDir: srcData, envFile: srcEnv, out: pack, withKeys: true, password: pass });

  // 2) Hedef ortami hazirla (mevcut DB ve .env ile)
  const targetData = path.join(root, 'target-data');
  const targetEnv = path.join(root, 'target.env');
  const backupDir = path.join(root, 'my-backups');
  createTestDb(path.join(targetData, 'mergen.db'), { tables: 1, rows: 1 });
  fs.writeFileSync(targetEnv, 'SHARED_VAR="existing_local_val"\nLOCAL_ONLY=123\n');
  fs.writeFileSync(path.join(targetData, 'user_doc.txt'), 'old doc that will be overwritten');

  // 3) Ice aktar
  const result = await importPack({
    pack,
    root,
    dataDir: targetData,
    envFile: targetEnv,
    backupDir,
    password: pass
  });

  assert.equal(result.ok, true);

  // Pre-import yedegi alinmis olmali
  assert.ok(result.backup);
  assert.ok(fs.existsSync(result.backup));
  assert.ok(fs.existsSync(path.join(result.backup, 'mergen.db')));
  assert.ok(fs.existsSync(path.join(result.backup, 'manifest.json')));

  // DB mergen.restore.db olarak yazilmis olmali
  const restoreDbPath = path.join(targetData, 'mergen.restore.db');
  assert.ok(fs.existsSync(restoreDbPath));
  const checkRestore = new DatabaseSync(restoreDbPath, { readOnly: true });
  try {
    assert.equal(checkRestore.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  } finally {
    checkRestore.close();
  }

  // Veri dosyalari restore edilmis olmali
  assert.equal(fs.readFileSync(path.join(targetData, 'user_doc.txt'), 'utf8'), 'imported user doc content');

  // Anahtarlar restore edilmis olmali
  assert.ok(fs.existsSync(path.join(targetData, 'vault.json')));

  // .env birlestirilmis olmali: mevcut LOCAL_ONLY ve SHARED_VAR korunmali, NEW_FEATURE eklenmeli
  const mergedEnvContent = fs.readFileSync(targetEnv, 'utf8');
  assert.ok(mergedEnvContent.includes('SHARED_VAR="existing_local_val"'));
  assert.ok(mergedEnvContent.includes('LOCAL_ONLY=123'));
  assert.ok(mergedEnvContent.includes('NEW_FEATURE="src_new"'));
  assert.deepEqual(result.env.kept, ['SHARED_VAR']);
  assert.ok(result.env.filled.includes('NEW_FEATURE'));
});

test('importPack: skipKeys modu anahtarlari atlar ve parola gerektirmez', async () => {
  const root = makeTempDir('import-skipkeys-');
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ version: '3.0.0' }));

  const srcData = path.join(root, 'src-data');
  const srcEnv = path.join(root, 'src.env');
  createTestDb(path.join(srcData, 'mergen.db'));
  fs.writeFileSync(srcEnv, 'KEY=test-val\n');
  fs.writeFileSync(path.join(srcData, 'vault.json'), '{"vault":true}');

  const pack = path.join(root, 'pack-with-keys');
  await exportPack({ root, dataDir: srcData, envFile: srcEnv, out: pack, withKeys: true, password: 'test-pass8' });

  const targetData = path.join(root, 'target-data');
  const targetEnv = path.join(root, 'target.env');
  fs.mkdirSync(targetData, { recursive: true });

  const res = await importPack({
    pack,
    root,
    dataDir: targetData,
    envFile: targetEnv,
    skipKeys: true
  });

  assert.equal(res.ok, true);
  assert.equal(res.keys, 'skipped');
  assert.ok(fs.existsSync(path.join(targetData, 'mergen.restore.db')));
  assert.equal(fs.existsSync(path.join(targetData, 'vault.json')), false, 'anahtar dosyalari aktarilmamali');
});
