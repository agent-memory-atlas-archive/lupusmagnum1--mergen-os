// Mergen OS - Uygulama guncellemesi: acilis korumasi (app-update-boot/1). app.js'in EN BASINDA, self-dev-boot ile ayni desen.
// Amac: dogrulanmis ve testten gecmis surum paketi kurulduktan sonra yeni surum aciliste saglikli isaretlenemezse ESKI dosyalari geri koymak.
// Yalniz fs kullanir; DB, ag, LLM, git yok. Durum dosyasi: <data>/updates/pending.json
//   { from, to, backupDir, replaced[], added[], state }  state: applied -> (acilis) booting -> (saglikli) kapanir | (ikinci acilista hala booting) geri alinir
// Geri almada: degisen dosyalar yedekten geri kopyalanir; yeni eklenen dosyalar SILINMEZ, yedek klasorundeki 'added/' altina TASINIR.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const dataDir = () => path.resolve(process.env.MERGEN_DATA_DIR || path.join(ROOT, 'data'));
const fileOf = f => f || path.join(dataDir(), 'updates', 'pending.json');
const logOf = f => path.join(path.dirname(fileOf(f)), 'history.log');
const read = f => { try { return JSON.parse(fs.readFileSync(fileOf(f), 'utf8')); } catch (e) { return null; } };
const write = (v, f) => { fs.mkdirSync(path.dirname(fileOf(f)), { recursive: true }); fs.writeFileSync(fileOf(f), JSON.stringify(v, null, 1), 'utf8'); };
const note = (m, f) => { try { fs.appendFileSync(logOf(f), new Date().toISOString() + ' ' + m + '\n', 'utf8'); } catch (e) {} };
// Yedek klasorunun icindeki goreli yol mu? (yedek bozulmus ya da elle degistirilmisse disari yazilmaz)
const inside = (base, rel) => { const t = path.resolve(base, String(rel || '')); return !!rel && !String(rel).includes('..') && t.startsWith(path.resolve(base) + path.sep); };

// Eski dosyalari geri koyar. Hata firlatmaz; donus: { restored, moved, errors }.
function restore({ root = ROOT, backupDir, replaced = [], added = [] }) {
  const out = { restored: 0, moved: 0, errors: 0 };
  for (const rel of replaced) { try { const src = path.join(backupDir, 'files', rel); if (!inside(root, rel) || !inside(path.join(backupDir, 'files'), rel)) throw new Error('yol'); fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.copyFileSync(src, path.join(root, rel)); out.restored++; } catch (e) { out.errors++; } }
  for (const rel of added) { try { if (!inside(root, rel)) throw new Error('yol'); const src = path.join(root, rel); if (!fs.existsSync(src)) continue; const dst = path.join(backupDir, 'added', rel); fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.renameSync(src, dst); out.moved++; } catch (e) { out.errors++; } }
  return out;
}

function record({ from, to, backupDir, replaced, added }, f) { write({ from, to, backupDir, replaced, added, appliedAt: new Date().toISOString(), state: 'applied' }, f); note(`kuruldu: ${from} -> ${to} (${replaced.length} degisen, ${added.length} yeni)`, f); }

// Acilista. Doner: { action: 'none' | 'first_boot' | 'rolled_back' | 'rollback_failed' }
function bootCheck({ file, root = ROOT, exit = code => process.exit(code) } = {}) {
  const p = read(file); if (!p || p.state === 'rolled_back' || p.state === 'done') return { action: 'none' };
  if (p.state === 'applied') { write({ ...p, state: 'booting', bootedAt: new Date().toISOString() }, file); note('ilk acilis: ' + p.to, file); return { action: 'first_boot' }; }
  // state === 'booting': onceki acilis saglikli isaretlenemeden bitti -> eski dosyalari geri koy
  const r = restore({ root, backupDir: p.backupDir, replaced: p.replaced || [], added: p.added || [] });
  write({ ...p, state: 'rolled_back', rolledBackAt: new Date().toISOString(), result: r }, file);
  note(`GERI ALINDI: ${p.to} -> ${p.from} (${r.restored} geri kondu, ${r.moved} tasindi, ${r.errors} hata)`, file);
  if (r.errors) return { action: 'rollback_failed', result: r };
  exit(75); return { action: 'rolled_back', result: r };   // baslatici Mergen'i eski dosyalarla yeniden acar
}
// Saglikli acilis: HUD dinlemeye basladiktan bir sure sonra (app.js, self-dev ile ayni an).
function markHealthy(file) { const p = read(file); if (!p || p.state !== 'booting') return false; write({ ...p, state: 'done', healthyAt: new Date().toISOString() }, file); note('saglikli acilis: ' + p.to, file); return true; }

module.exports = { read, record, restore, bootCheck, markHealthy, fileOf };
