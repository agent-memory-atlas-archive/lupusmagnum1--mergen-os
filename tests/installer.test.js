// Tek tikla kurulum (install/1, lansman kapisi G2): yonetici izni, sistem degisikligi ve gizli deger yok; Node sabit surum + SHA-256.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test('kurucu: yonetici/registry/servis/guvenlik duvari/zamanlanmis gorev/Funnel yok; yalniz klasor ve kullanici profili', () => {
  const s = R('install.ps1');
  for (const re of [/RunAs/i, /HKLM:|HKCU:|Registry::|reg(\.exe)? add/i, /New-Service|sc(\.exe)? create/i, /netsh|New-NetFirewallRule/i, /Register-ScheduledTask|schtasks/i, /tailscale|funnel/i, /Set-ExecutionPolicy/i, /--scope machine/i])
    assert.doesNotMatch(s, re, String(re));
  assert.doesNotMatch(s, /API_KEY|TOKEN|PASSWORD|Read-Host[^\n]*(key|password|token)/i, 'anahtar istenmez');
});

test('kurucu: Node sabit surum, nodejs.org SHASUMS256 ile dogrulanir, uyusmazsa durur; .env ustune yazilmaz; kuru calistirma', () => {
  const s = R('install.ps1');
  assert.match(s, /\$NodeVersion = '\d+\.\d+\.\d+'/);
  assert.match(s, /https:\/\/nodejs\.org\/dist\/v\$NodeVersion/); assert.match(s, /SHASUMS256\.txt/); assert.match(s, /Get-FileHash -Algorithm SHA256/);
  assert.match(s, /if \(\$expected -ne \$actual\) \{ throw/);
  assert.match(s, /\.env already exists: kept as is\./);
  assert.match(s, /npm ci/); assert.match(s, /\[switch\]\$DryRun/); assert.match(s, /function Do-Or-Plan/);
  const major = Number(s.match(/\$NodeVersion = '(\d+)/)[1]); assert.ok(major >= 24, 'node:sqlite icin 24+');
});

test('baslatma betigi tasinabilir Node u once kullanir, logs klasorunu acar; runtime depoya girmez; cift tik dosyasi', () => {
  const c = R('start-mergen.cmd'); assert.match(c, /runtime\\node\\node\.exe/); assert.match(c, /if not exist logs mkdir logs/);
  assert.match(R('.gitignore'), /^\/runtime\/$/m);
  assert.match(R('Install-Mergen.cmd'), /install\.ps1/);
});

test('temiz kurulumda test modu (DB dosyasi yok): bellekte bos DB, sema var, yazma etkisiz, diske klasor acilmaz', () => {
  const os = require('os'); const { execFileSync } = require('child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mergen-fresh-')); const data = path.join(dir, 'data');
  const code = "const {db,MEM_TEST}=require('./services/core/db'); db.prepare('INSERT INTO messages(channel,role,content) VALUES (?,?,?)').run('x','user','y'); process.stdout.write(JSON.stringify({m:MEM_TEST,n:db.prepare('SELECT COUNT(*) n FROM messages').get().n}))";
  const out = execFileSync(process.execPath, ['-e', code], { cwd: path.join(__dirname, '..'), env: { ...process.env, MERGEN_TEST_MODE: '1', MERGEN_DATA_DIR: data }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  assert.deepEqual(JSON.parse(out.slice(out.lastIndexOf('{"m"'))), { m: true, n: 0 });   // [TEST-MODE] uyarilari da stdout'a yazilir assert.equal(fs.existsSync(data), false);
});
