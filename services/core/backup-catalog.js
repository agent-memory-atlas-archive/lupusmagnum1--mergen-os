// Mergen OS - Yedek ve kurtarma metadata gorunumu (Faz 1). YALNIZCA okur; yedek almaz, geri yuklemez, silmez.
// Kaynaklar: backups/manual/* (scripts/db-backup.js manifestleri) ve ops otomatik yedekleri (backups/auto).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..', '..');
const MANUAL = () => path.resolve(process.env.MERGEN_MANUAL_BACKUP_DIR || path.join(ROOT, 'backups', 'manual'));
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').toUpperCase();

function list() {
  const out = [];
  const m = MANUAL();
  if (fs.existsSync(m)) for (const d of fs.readdirSync(m).sort().reverse()) {
    const dir = path.join(m, d); let man = null; try { man = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')); } catch (e) {}
    const size = fs.existsSync(dir) ? fs.readdirSync(dir).reduce((a, f) => { try { return a + fs.statSync(path.join(dir, f)).size; } catch (e) { return a; } }, 0) : 0;
    out.push({ source: 'manual', id: d, created: man && man.created, label: man && man.label, ok: man ? !!man.ok : null, integrity: man && man.snapshot ? man.snapshot.integrity : null, sizeMB: +(size / 1e6).toFixed(1), hasSnapshot: fs.existsSync(path.join(dir, 'mergen.snapshot.db')), note: man ? '' : 'manifest yok (eski/elle alinmis yedek)' });
  }
  let auto = [];
  try { auto = require('../../services/ops').prototype.backups.call({}); } catch (e) {}
  for (const a of auto || []) out.push({ source: 'auto', id: a.id, created: a.ts, label: a.reason, ok: null, integrity: null, envCopied: a.envCopied === false ? false : (a.files || []).includes('.env') });
  return out;
}

// Anlik goruntunun manifestteki hash ile ayni oldugunu dogrular (salt-okunur)
function verify(id) {
  const dir = path.join(MANUAL(), path.basename(String(id || ''))); const mf = path.join(dir, 'manifest.json');
  if (!fs.existsSync(mf)) throw new Error('Manifest bulunamadi: ' + id);
  const man = JSON.parse(fs.readFileSync(mf, 'utf8')); const res = { id: path.basename(dir), files: [] };
  for (const f of [...(man.files || []), ...(man.snapshot ? [man.snapshot] : [])]) {
    const p = path.join(dir, f.file); if (!fs.existsSync(p)) { res.files.push({ file: f.file, ok: false, error: 'dosya yok' }); continue; }
    res.files.push({ file: f.file, ok: sha(p) === String(f.sha256).toUpperCase(), size: fs.statSync(p).size });
  }
  res.ok = res.files.length > 0 && res.files.every(x => x.ok); return res;
}

module.exports = { list, verify };
