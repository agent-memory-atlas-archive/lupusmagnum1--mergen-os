// Mergen OS - Test raporu: tum testleri calistirir ve ozeti data/reports/tests-latest.json'a yazar (Release Gate okur).
// Kullanim: npm run test:report   (gercek dis servis/OAuth/yayin cagrisi yapan test yoktur)
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const started = new Date();
const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', 'tests/**/*.test.js'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 });
const out = String(r.stdout || '');
const num = k => { const m = out.match(new RegExp(`^# ${k} (\\d+)`, 'm')); return m ? Number(m[1]) : null; };
const failed = [...out.matchAll(/^not ok \d+ - (.+)$/gm)].map(m => m[1].slice(0, 200));
const report = { started: started.toISOString(), finished: new Date().toISOString(), node: process.version, tests: num('tests'), pass: num('pass'), fail: num('fail'), skipped: num('skipped'), failed, exitCode: r.status };
fs.mkdirSync(path.join(ROOT, 'data', 'reports'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'data', 'reports', 'tests-latest.json'), JSON.stringify(report, null, 2));
console.log(`Testler: ${report.pass}/${report.tests} gecti, ${report.fail} basarisiz. Rapor: data/reports/tests-latest.json`);
process.exitCode = r.status || 0;
