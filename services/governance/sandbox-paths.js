// Mergen OS — sandbox yol guvenligi (P0). SAF: dosya olusturmaz, silmez, tasimaz; yalnizca yol cozer ve dogrular.
// Kural: her is yalnizca workspace/<tur>-sandbox/<job-id>/ altinda calisir; kok disina cikis ve baska isin
// klasorune erisim reddedilir. Bkz. docs/SANDBOX-AND-FIXTURE-POLICY.md. Hicbir calisma zamani hatti henuz kullanmaz.
'use strict';
const fs = require('fs');
const path = require('path');

const KINDS = ['voice', 'image', 'doc'];
const JOB_ID = /^[a-z0-9][a-z0-9-]{2,63}$/;
const DEFAULT_ROOT = path.join(__dirname, '..', '..', 'workspace');

function sandboxRoot(kind, { root = DEFAULT_ROOT } = {}) {
  if (!KINDS.includes(kind)) throw new Error('Bilinmeyen sandbox turu: ' + kind);
  return path.resolve(root, kind + '-sandbox');
}
function jobRoot(kind, jobId, opts = {}) {
  if (typeof jobId !== 'string' || !JOB_ID.test(jobId)) throw new Error('Gecersiz is kimligi');
  return path.join(sandboxRoot(kind, opts), jobId);
}
// Is kokune gore goreli yolu guvenle cozer; kok disina cikan her girdi reddedilir
function resolveInJob(kind, jobId, rel, opts = {}) {
  const base = jobRoot(kind, jobId, opts);
  if (typeof rel !== 'string' || !rel.trim()) throw new Error('Bos yol');
  if (rel.includes('\0')) throw new Error('Gecersiz karakter');
  if (path.isAbsolute(rel) || path.win32.isAbsolute(rel) || /^[a-zA-Z]:/.test(rel) || rel.startsWith('\\\\') || rel.startsWith('//')) throw new Error('Mutlak yol reddedildi');
  const parts = rel.split(/[\\/]+/);
  if (parts.some(p => p === '..')) throw new Error('Ust dizine cikis reddedildi');
  const full = path.resolve(base, rel);
  const within = (p, b) => p === b || p.startsWith(b + path.sep);
  if (!within(full, base)) throw new Error('Is koku disina cikis reddedildi');
  // Var olan yollarda sembolik baglanti ile kacis kontrolu
  try { if (fs.existsSync(full) && fs.existsSync(base)) { const real = fs.realpathSync(full), realBase = fs.realpathSync(base); if (!within(real, realBase)) throw new Error('Sembolik baglanti ile kacis reddedildi'); } }
  catch (e) { if (/reddedildi/.test(e.message)) throw e; }
  return full;
}

module.exports = { KINDS, JOB_ID, DEFAULT_ROOT, sandboxRoot, jobRoot, resolveInJob };
