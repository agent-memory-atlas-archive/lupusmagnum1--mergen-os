// Mergen OS - Repo Guardian (Faz 6). YALNIZCA OKUR: Git durumu/diff ozeti, secret taramasi, bagimlilik/lockfile kaymasi,
// buyuk izlenen dosyalar, DB yedek sagligi, son test raporu. Otomatik duzeltme, paket guncelleme, migration veya deploy YAPMAZ.
// `npm audit` ag gerektirdigi icin calistirilmaz; panoda "calistirilmadi" olarak gorunur.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const git = args => { try { return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', timeout: 15000, maxBuffer: 32 << 20, windowsHide: true, env: require('../core/safety').childEnv({ prefixes: ['GIT_'] }) }); } catch (e) { return null; } };
const readJSON = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };

// semver araligi icin kaba uyum kontrolu (^, ~, tam surum); bilinmeyen bicim -> 'unknown'
function satisfies(range, ver) {
  if (!ver) return false; const r = String(range).trim(); const v = String(ver).split('.').map(Number);
  const m = r.match(/^([\^~]?)(\d+)\.(\d+)\.(\d+)/); if (!m) return 'unknown';
  const [maj, min, pat] = [m[2], m[3], m[4]].map(Number);
  if (m[1] === '^') return v[0] === maj && (v[0] > 0 ? (v[1] > min || (v[1] === min && v[2] >= pat)) : v[1] === min && v[2] >= pat);
  if (m[1] === '~') return v[0] === maj && v[1] === min && v[2] >= pat;
  return v[0] === maj && v[1] === min && v[2] === pat;
}

function dependencies() {
  const pkg = readJSON(path.join(ROOT, 'package.json')) || {}; const lock = readJSON(path.join(ROOT, 'package-lock.json'));
  const lockRoot = lock && lock.packages && lock.packages[''] ? lock.packages[''].dependencies || {} : null;
  return Object.entries(pkg.dependencies || {}).map(([name, range]) => {
    const inst = readJSON(path.join(ROOT, 'node_modules', ...name.split('/'), 'package.json'));
    const sat = inst ? satisfies(range, inst.version) : false;
    return { name, range, installed: inst ? inst.version : null, satisfies: sat, inLockfile: lockRoot ? lockRoot[name] === range : null,
      status: !inst ? 'not-installed' : sat === false ? 'version-mismatch' : lockRoot && lockRoot[name] !== range ? 'lockfile-drift' : 'ok' };
  });
}

function bigTracked(limitMB = 5) {
  const out = git(['ls-files', '-z']) || ''; const big = [];
  for (const f of out.split('\0').filter(Boolean)) { try { const s = fs.statSync(path.join(ROOT, f)).size; if (s > limitMB * 1e6) big.push({ file: f, sizeMB: +(s / 1e6).toFixed(1) }); } catch (e) {} }
  return big.sort((a, b) => b.sizeMB - a.sizeMB);
}

function testReport() {
  const r = readJSON(path.join(ROOT, 'data', 'reports', 'tests-latest.json'));
  return r ? { ...r, ageHours: +((Date.now() - Date.parse(r.finished)) / 36e5).toFixed(1) } : { data: 'Test raporu yok. Calistirin: npm run test:report' };
}

function report() {
  const status = (git(['status', '--porcelain']) || '').split('\n').filter(Boolean);
  const head = (git(['log', '-1', '--format=%h|%s|%ci']) || '').trim().split('|');
  const ahead = (git(['log', '--oneline', '-20']) || '').trim().split('\n').filter(Boolean).length;
  const S = require('../core/secret-scanner'); let staged = { findings: [] }, repo = { findings: [], scanned: 0 };
  try { staged = S.scanStaged(ROOT); } catch (e) {} try { repo = S.scanRepo(ROOT); } catch (e) {}
  let backups = []; try { backups = require('../core/backup-catalog').list().filter(b => b.source === 'manual'); } catch (e) {}
  const last = backups[0]; const deps = dependencies();
  return {
    git: { branch: (git(['rev-parse', '--abbrev-ref', 'HEAD']) || '').trim() || null, head: head[0] || null, subject: head[1] || null, date: head[2] || null, uncommitted: status.length, files: status.slice(0, 30), recentCommits: ahead, remote: (git(['remote']) || '').trim() || null },
    secrets: { staged: staged.findings.length, repo: repo.findings.length, scanned: repo.scanned, findings: repo.findings.slice(0, 20).map(f => ({ rule: f.rule, file: f.file, line: f.line })) },
    dependencies: { lockfile: fs.existsSync(path.join(ROOT, 'package-lock.json')) ? 'var' : 'yok', items: deps, problems: deps.filter(d => d.status !== 'ok'), audit: 'calistirilmadi (npm audit ag gerektirir; kullanici onayiyla elle calistirilir)' },
    bigTrackedFiles: bigTracked(),
    dbBackup: last ? { latest: last.id, integrity: last.integrity, ok: last.ok } : { data: 'manuel yedek yok' },
    tests: testReport(),
    actionsTaken: 0,
  };
}
module.exports = { report, dependencies, satisfies, bigTracked, testReport };
