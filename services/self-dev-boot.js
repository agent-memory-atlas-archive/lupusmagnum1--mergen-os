// Mergen OS - Kendini gelistirme: acilis korumasi (self-boot/1). app.js'in EN BASINDA, baska hicbir Mergen modulu yuklenmeden cagrilir.
// Amac: Mergen kendi kodunu birlestirdikten sonra yeni kod aciliste cokerse ONCEKI surume kendiliginden donmek.
// Yalniz fs + child_process (git) kullanir; DB, ag, LLM yok. Bu dosya korunan cekirdektir: Mergen kendisi degistiremez.
// Durum dosyasi: data/selfdev/pending.json  { branch, mergeCommit, preTag, mergedAt, boots, state }
//   state: merged -> (acilis) booting -> (saglikli acilis) silinir | (ikinci acilista hala booting) geri alinir -> rolled_back
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const FILE = path.join(ROOT, 'data', 'selfdev', 'pending.json');
const LOG = path.join(ROOT, 'data', 'selfdev', 'history.log');
const read = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { return null; } };
const write = v => { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(v, null, 1), 'utf8'); };
const note = m => { try { fs.mkdirSync(path.dirname(LOG), { recursive: true }); fs.appendFileSync(LOG, new Date().toISOString() + ' ' + m + '\n', 'utf8'); } catch (e) {} };
const git = (args, impl = execFileSync) => impl('git', args, { cwd: ROOT, windowsHide: true, timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'] }).toString();
const HEX = /^[0-9a-f]{7,40}$/;

// Acilista: bekleyen bir birlestirme varsa say; onceki acilis saglikli isaretlenmediyse geri al.
// Doner: { action: 'none' | 'first_boot' | 'rolled_back' | 'rollback_failed' }
function bootCheck({ exec = execFileSync, exit = code => process.exit(code) } = {}) {
  const p = read(); if (!p || p.state === 'rolled_back') return { action: 'none' };
  if (p.state === 'merged') { write({ ...p, state: 'booting', boots: 1, bootedAt: new Date().toISOString() }); note('ilk acilis: ' + p.branch); return { action: 'first_boot' }; }
  // state === 'booting': onceki acilis saglikli isaretlenemeden bitti -> geri al
  try {
    if (!HEX.test(String(p.mergeCommit || ''))) throw new Error('birlestirme kimligi gecersiz');
    git(['revert', '-m', '1', '--no-edit', p.mergeCommit], exec);
    write({ ...p, state: 'rolled_back', rolledBackAt: new Date().toISOString() }); note('GERI ALINDI: ' + p.branch + ' (' + p.mergeCommit + ')');
    exit(75); return { action: 'rolled_back' };   // baslatici Mergen'i onceki kodla yeniden acar
  } catch (e) { write({ ...p, state: 'rolled_back', rollbackError: String(e.message).slice(0, 200) }); note('GERI ALMA BASARISIZ: ' + String(e.message).slice(0, 200)); return { action: 'rollback_failed' }; }
}
// Saglikli acilis: HUD dinlemeye basladiktan bir sure sonra cagrilir; bekleyen kayit kapanir.
function markHealthy() { const p = read(); if (!p || p.state !== 'booting') return false; try { fs.unlinkSync(FILE); } catch (e) {} note('saglikli acilis: ' + p.branch); return true; }
function recordMerge({ branch, mergeCommit, preTag }) { write({ branch, mergeCommit, preTag, mergedAt: new Date().toISOString(), boots: 0, state: 'merged' }); note('birlestirildi: ' + branch + ' ' + mergeCommit + ' (once: ' + preTag + ')'); }
module.exports = { FILE, bootCheck, markHealthy, recordMerge, read };
