// Mergen OS - Skill Marketplace Packager (Faz 8). YALNIZCA YEREL: bir skill'i `data/skill-packages/` altina tek JSON paket olarak yazar.
// Yukleme/yayin/magaza baglantisi yoktur. Paket oncesi gizli deger taramasi yapilir; bulgu varsa paket yazilmaz. Release Gate karari pakete eklenir.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DATA_DIR } = require('../core/db');
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const ROOT = path.resolve(__dirname, '..', '..');

function build(name) {
  const R = require('../skills/registry'); const s = R.get(name);
  if (!s.valid) throw new Error('Gecersiz skill paketlenemez: ' + s.errors.join('; '));
  const files = {};
  for (const f of ['skill.json', 'policy.json', 'handler.js', 'README.md']) files[f] = fs.readFileSync(path.join(s.dir, f), 'utf8');
  const tf = path.join(ROOT, 'tests', `${name}.test.js`); if (fs.existsSync(tf)) files[`tests/${name}.test.js`] = fs.readFileSync(tf, 'utf8');
  const S = require('../core/secret-scanner'); const leaks = Object.entries(files).flatMap(([f, c]) => S.scanText(c).map(x => ({ file: f, rule: x.rule })));
  let gate = null; try { gate = R.list().find(x => x.name === name).gate; } catch (e) {}
  const body = { format: 'mergen-skill-package/1', name, version: s.manifest.version, risk: s.manifest.risk, defaultMode: s.manifest.defaultMode, gate: gate || 'calistirilmadi', created: new Date().toISOString(),
    files: Object.fromEntries(Object.entries(files).map(([f, c]) => [f, { sha256: sha(c), content: c }])), note: 'Yerel paket. Kurulum: klasoru skills/ altina elle cikarin, testleri ve Release Gate\'i calistirin.' };
  return { body, leaks };
}
function pack(name, { dryRun = false, dir = path.join(DATA_DIR, 'skill-packages') } = {}) {
  const { body, leaks } = build(name);
  if (leaks.length) throw new Error(`Pakette gizli deger kalibi var (${leaks.map(l => l.file + ':' + l.rule).join(', ')}); paket yazilmadi.`);
  const json = JSON.stringify(body, null, 2); const digest = sha(json);
  if (dryRun) return { dryRun: true, name, version: body.version, files: Object.keys(body.files), sha256: digest, uploaded: false };
  require('../core/safety').assertAllowed('skill paketi yazma');
  fs.mkdirSync(dir, { recursive: true }); const file = path.join(dir, `${name}-${body.version}.json`);
  fs.writeFileSync(file, json);
  return { name, version: body.version, file: path.relative(path.dirname(DATA_DIR), file).replace(/\\/g, '/'), sha256: digest, files: Object.keys(body.files), uploaded: false };
}
function verify(file) {
  const j = JSON.parse(fs.readFileSync(file, 'utf8')); const bad = Object.entries(j.files || {}).filter(([, v]) => sha(v.content) !== v.sha256).map(([f]) => f);
  return { name: j.name, version: j.version, ok: bad.length === 0, tampered: bad };
}
function list(dir = path.join(DATA_DIR, 'skill-packages')) { if (!fs.existsSync(dir)) return []; return fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => ({ file: f, size: fs.statSync(path.join(dir, f)).size })); }
module.exports = { build, pack, verify, list };
