// Mergen OS - Skill Factory v2 ucuncu taraf kabulu (Faz 4). YALNIZCA META VERI + KARANTINA.
// Indirme, clone, fetch, kurulum veya calistirma YOK (degerlendirme icin bile). URL yalnizca meta veri olarak saklanir.
// Kullanici dosyalari elle workspace/skill-intake/<id>/files/ altina koyar; bu modul onlari yalnizca OKUR (hash + metin
// gostergeleri), require etmez, tasimaz, silmez. Kabul kaydi arac/izin vermez, uretim kaydina yazmaz, skill'e donusmez.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const L = require('./lifecycle');
const V2 = require('../manifest-v2');

const ID = /^intake-[0-9]{8}-[0-9a-f]{6}$/;
const MAX_TEXT_BYTES = 2 * 1024 * 1024;
const BINARY_EXT = /\.(exe|dll|so|dylib|node|bin|wasm|jar|msi|pyc|whl|zip|tar|gz|tgz|7z|rar)$/i;
const PY_EXT = /\.(py|pyw|ipynb)$/i;
const SHELL_EXT = /\.(sh|ps1|psm1|bat|cmd|vbs)$/i;
const PKG = /^(package\.json|package-lock\.json|yarn\.lock|pnpm-lock\.yaml|requirements\.txt|pyproject\.toml|setup\.py|setup\.cfg|Pipfile|Pipfile\.lock|Cargo\.toml|go\.mod)$/i;
const IND = [
  ['network', /\b(fetch\s*\(|XMLHttpRequest|WebSocket|require\(\s*['"](node:)?(https?|net|tls|dgram|http2|dns)['"]|axios|undici|requests\.(get|post)|urllib|socket\.)/],
  ['process', /\b(child_process|spawn|execSync|execFile|subprocess|os\.system|Popen|ShellExecute)\b/],
  ['python', /^#!.*python|\bimport\s+(os|sys|subprocess|requests)\b|\bpip\s+install\b/m],
  ['dynamic_code', /\beval\s*\(|new\s+Function\s*\(|\bexec\s*\(/],
  ['install_script', /"(pre|post)?install"\s*:|\bnpm\s+install\b|\bpip\s+install\b/],
];
const rel = (r) => r.split(path.sep).join('/');

// URL yalnizca meta veri: http(s), kullanici bilgisi/sorgu/parca atilir; asla istek yapilmaz
function sanitizeUrl(u) {
  if (u == null || u === '') return null;
  let x; try { x = new URL(String(u)); } catch (e) { throw new Error('Gecersiz URL (yalniz meta veri olarak saklanir)'); }
  if (!/^https?:$/.test(x.protocol)) throw new Error('Yalniz http(s) URL meta verisi kabul edilir');
  const out = `${x.protocol}//${x.hostname}${x.port ? ':' + x.port : ''}${x.pathname}`;
  if (out.length > 300) throw new Error('URL cok uzun');
  return out;
}
const clean = (s, max) => { if (s == null || s === '') return null; return require('./gap').safeText(s, max); };
const intakeDir = (id, root) => { if (!ID.test(String(id))) throw new Error('Gecersiz kabul kimligi'); const base = path.resolve(root); const d = path.resolve(base, id); if (path.dirname(d) !== base) throw new Error('Kabul koku disina cikis reddedildi'); if (fs.existsSync(d) && fs.lstatSync(d).isSymbolicLink()) throw new Error('Sembolik baglanti reddedildi'); return d; };

function save(dir, rec) {
  const errs = V2.validateAgainst('intake', rec, 'intake.json'); if (errs.length) throw new Error('Kabul kaydi semaya uymuyor: ' + errs.join('; '));
  const f = path.join(dir, 'intake.json'); const tmp = f + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(rec, null, 2) + '\n'); fs.renameSync(tmp, f); return rec;
}

// Yeni karantina kaydi acar (yalniz meta veri). Dosya indirmez; kullanici dosyalari elle files/ altina koyar.
function openIntake({ url = null, license_claim = null, notes = '' } = {}, { root = L.intakeRoot(), now = new Date() } = {}) {
  const u = sanitizeUrl(url);
  fs.mkdirSync(root, { recursive: true }); if (fs.lstatSync(root).isSymbolicLink()) throw new Error('Kabul koku sembolik baglanti olamaz');
  const p = n => String(n).padStart(2, '0'); const day = `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}`;
  const id = `intake-${day}-${crypto.randomBytes(3).toString('hex')}`; const dir = intakeDir(id, root);
  fs.mkdirSync(dir); fs.mkdirSync(path.join(dir, 'files'));
  fs.writeFileSync(path.join(dir, 'README.md'), '# Skill intake (quarantine)\n\nPlace third-party files manually under `files/`. Nothing here is downloaded, installed or executed.\nThis record grants no tools or permissions and is never registered as a skill.\n', { flag: 'wx' });
  const rec = { schema: 'mergen.skill-intake/1', id, created_at: L.stamp(now), kind: u ? 'url-metadata' : 'local-files', url: u, files: [], license_claim: clean(license_claim, 80), indicators: {},
    status: 'quarantined_review_required', grants_permissions: false, tools: [], executed: false, downloaded: false, notes: clean(notes, 300) || '' };
  save(dir, rec);
  try { require('../../core/db').audit('skill-factory', 'skill-factory:intake', `${id} kind=${rec.kind} downloaded=false executed=false`, true); } catch (e) {}
  return { id, dir, record: rec };
}

// Elle konmus dosyalari yalnizca okur: boyut, SHA-256, tur ve metin gostergeleri. Calistirma/require/tasima yok.
function inspectIntake(id, { root = L.intakeRoot() } = {}) {
  const dir = intakeDir(id, root); const rec = JSON.parse(fs.readFileSync(path.join(dir, 'intake.json'), 'utf8'));
  const ind = { network: false, process: false, python: false, binary: false, dynamic_code: false, install_script: false, package_manifest: false, shell_script: false, secrets: 0, symlinks: 0, oversize: 0 };
  const files = []; let scanText = null; try { scanText = require('../../core/secret-scanner').scanText; } catch (e) {}
  const base = path.join(dir, 'files');
  const walk = (d) => { if (!fs.existsSync(d)) return; for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const full = path.join(d, e.name); const r = rel(path.relative(base, full));
    if (e.isSymbolicLink()) { ind.symlinks++; files.push({ path: r, symlink: true }); continue; }
    if (e.isDirectory()) { walk(full); continue; }
    const st = fs.statSync(full); const buf = fs.readFileSync(full); const entry = { path: r, size: st.size, sha256: crypto.createHash('sha256').update(buf).digest('hex') };
    if (BINARY_EXT.test(e.name) || buf.subarray(0, 8000).includes(0)) { ind.binary = true; entry.kind = 'binary'; }
    else if (st.size > MAX_TEXT_BYTES) { ind.oversize++; entry.kind = 'oversize'; }
    else {
      entry.kind = 'text'; const text = buf.toString('utf8');
      for (const [k, rx] of IND) if (rx.test(text)) ind[k] = true;
      if (scanText) ind.secrets += scanText(text, { allowTestValues: false }).length;
    }
    if (PY_EXT.test(e.name)) ind.python = true; if (SHELL_EXT.test(e.name)) { ind.shell_script = true; ind.process = true; } if (PKG.test(e.name)) ind.package_manifest = true;
    files.push(entry);
  } };
  walk(base);
  const status = ind.secrets || ind.symlinks ? 'rejected' : (ind.network || ind.process || ind.python || ind.binary || ind.install_script || ind.package_manifest || ind.shell_script) ? 'future_worker_required' : 'quarantined_review_required';
  const out = save(dir, { ...rec, files: files.slice(0, 500), indicators: ind, status, grants_permissions: false, tools: [], executed: false, downloaded: false });
  try { require('../../core/db').audit('skill-factory', 'skill-factory:intake-inspect', `${id} files=${files.length} status=${status}`, true); } catch (e) {}
  return out;
}

function listIntake(root = L.intakeRoot()) {
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root, { withFileTypes: true }).filter(e => e.isDirectory() && ID.test(e.name)).map(e => { try { return JSON.parse(fs.readFileSync(path.join(root, e.name, 'intake.json'), 'utf8')); } catch (x) { return null; } })
    .filter(Boolean).map(r => ({ id: r.id, created_at: r.created_at, kind: r.kind, url: r.url, files: r.files.length, license_claim: r.license_claim, status: r.status, indicators: r.indicators, grants_permissions: false, executed: false, downloaded: false }))
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}

module.exports = { openIntake, inspectIntake, listIntake, sanitizeUrl, ID };
