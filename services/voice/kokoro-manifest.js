// Mergen OS - Voice Foundation (Faz 1A / dilim 2): Kokoro model manifest dogrulayici (salt-okunur).
// config/kokoro-manifest.json icindeki her dosya icin boyut + SHA-256 kontrol eder. Uyusmazlik = model KULLANILMAZ.
// Ayni dogrulama studio/voice.py icinde model yuklenmeden once yapilir; bu modul betik ve testler icindir. Dosya yazmaz, ag kullanmaz.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MANIFEST_FILE = path.join(__dirname, '..', '..', 'config', 'kokoro-manifest.json');
const SCHEMA = 'mergen.voice.model-manifest/1';
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{1,80}$/;

function load(file = MANIFEST_FILE) { return JSON.parse(fs.readFileSync(file, 'utf8')); }

function validate(m) {
  const errors = [];
  if (!m || m.schema !== SCHEMA) return { ok: false, errors: ['schema'] };
  if (m.provider !== 'kokoro_local') errors.push('provider');
  if (m.license !== 'Apache-2.0') errors.push('license');
  if (!m.model || !m.version) errors.push('model/version');
  // voice-policy/3: izinli kullanim listesi canli politikadaki baglamlarla BIREBIR ayni olmali; dil -> ses tablosu da politikayla eslesmeli
  const Policy = require('./policy'); const want = Policy.PROVIDERS.kokoro_local.allowedContexts;
  if (!Array.isArray(m.allowed_use) || m.allowed_use.length !== want.length || m.allowed_use.some((x, i) => x !== want[i])) errors.push('allowed_use');
  const loc = m.locales && typeof m.locales === 'object' ? m.locales : null; const keys = Object.keys(Policy.KOKORO_LOCALES);
  if (!loc || Object.keys(loc).length !== keys.length || keys.some(k => !loc[k] || loc[k].lang !== Policy.KOKORO_LOCALES[k].lang || loc[k].voice !== Policy.KOKORO_LOCALES[k].voice)) errors.push('locales');
  if (!Array.isArray(m.files) || m.files.length < 2) errors.push('files');
  for (const f of m.files || []) {
    if (!f || !NAME.test(String(f.name))) errors.push('file.name'); if (!Number.isInteger(f.bytes) || f.bytes <= 0) errors.push('file.bytes');
    if (!/^[0-9a-f]{64}$/.test(String(f.sha256))) errors.push('file.sha256'); if (!/^https:\/\/github\.com\//.test(String(f.source_url))) errors.push('file.source_url');
  }
  return { ok: errors.length === 0, errors };
}

function sha256File(file) { const h = crypto.createHash('sha256'); const fd = fs.openSync(file, 'r'); try { const b = Buffer.allocUnsafe(1 << 20); let n; while ((n = fs.readSync(fd, b, 0, b.length, null)) > 0) h.update(b.subarray(0, n)); } finally { fs.closeSync(fd); } return h.digest('hex'); }

// Dizin dogrulamasi. Donus: { ok, files:[{name, exists, bytesOk, shaOk}], errors }
function verify(dir, manifest = load()) {
  const v = validate(manifest); if (!v.ok) return { ok: false, files: [], errors: v.errors.map(e => 'manifest:' + e) };
  if (typeof dir !== 'string' || !dir || !fs.existsSync(dir)) return { ok: false, files: [], errors: ['model directory missing'] };
  const files = manifest.files.map(f => {
    const p = path.join(dir, path.basename(f.name)); const exists = fs.existsSync(p) && fs.statSync(p).isFile();
    const bytesOk = exists && fs.statSync(p).size === f.bytes; const shaOk = bytesOk && sha256File(p) === f.sha256;
    return { name: f.name, exists, bytesOk, shaOk };
  });
  const bad = files.filter(f => !f.shaOk).map(f => `${f.name}: ${!f.exists ? 'missing' : !f.bytesOk ? 'size mismatch' : 'sha256 mismatch'}`);
  return { ok: bad.length === 0, files, errors: bad };
}

module.exports = { MANIFEST_FILE, SCHEMA, load, validate, verify, sha256File };
