// Mergen OS - Data Retention Manager temeli (Faz 1).
// Ilke: KARANTINA-ONCE-SILME. Bu surumde kalici silme yok: suresi dolan dosyalar onayla data/retention/<zaman>/ altina TASINIR.
// DB satirlari icin yalnizca plan (sayim) uretilir; satir silme ayri bir onayli paket olacak.
// Mevcut ops.js "activity 90 gun" temizligi aynen kalir (bu modul onu degistirmez).
const fs = require('fs');
const path = require('path');
const { db, DATA_DIR } = require('./db');

db.exec(`CREATE TABLE IF NOT EXISTS retention_jobs (id INTEGER PRIMARY KEY, policy TEXT, kind TEXT, items INTEGER, bytes INTEGER, status TEXT DEFAULT 'planned', target TEXT, created TEXT DEFAULT (datetime('now','localtime')), applied TEXT)`);

// Politikalar: gun sayisi; kind=file|db
const POLICIES = [
  { id: 'exports', kind: 'file', dir: 'exports', days: 30, note: 'Disa aktarilan CSV/JSON' },
  { id: 'pcuse-evidence', kind: 'file', dir: 'pcuse', days: 90, note: 'PC Use kanitlari (ekran goruntusu, yedek)' },
  { id: 'proof-packs', kind: 'file', dir: 'proofs', days: 365, note: 'Kanit paketleri' },
  { id: 'activity', kind: 'db', table: 'activity', column: 'ts', days: 90, note: 'Pencere etkinligi (ops.js zaten 90 gun tutar)' },
  { id: 'messages', kind: 'db', table: 'messages', column: 'ts', days: 365, note: 'Sohbet gecmisi' },
  { id: 'audit', kind: 'db', table: 'audit', column: 'ts', days: 730, note: 'Denetim kaydi (uzun tutulur)' },
  { id: 'policy-simulations', kind: 'db', table: 'policy_simulations', column: 'ts', days: 90, note: 'Politika simulasyonlari' },
  { id: 'injections', kind: 'db', table: 'injections', column: 'ts', days: 180, note: 'Injection bulgulari' },
];

function walk(dir) { const out = []; if (!fs.existsSync(dir)) return out; for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) out.push(...walk(p)); else out.push(p); } return out; }

// Salt-okunur plan: neyin suresi doldu
function plan() {
  const now = Date.now();
  return POLICIES.map(p => {
    if (p.kind === 'file') {
      const files = walk(path.join(DATA_DIR, p.dir)).filter(f => now - fs.statSync(f).mtimeMs > p.days * 864e5);
      return { ...p, expired: files.length, bytes: files.reduce((a, f) => a + fs.statSync(f).size, 0), action: files.length ? 'onayla karantinaya tasinabilir' : 'yok' };
    }
    let n = null; try { n = db.prepare(`SELECT COUNT(*) n FROM ${p.table} WHERE ${p.column} < datetime('now','localtime','-${p.days} days')`).get().n; } catch (e) {}
    return { ...p, expired: n, action: n ? 'yalnizca plan (satir silme ayri onayli paket)' : 'yok' };
  });
}

// Onay kuyrugundan cagrilir: suresi dolan DOSYALARI karantinaya tasir (silmez)
function applyFiles(policyId) {
  require('./safety').assertAllowed('saklama (dosya karantinasi)');
  const p = POLICIES.find(x => x.id === policyId && x.kind === 'file'); if (!p) throw new Error('Dosya politikasi yok: ' + policyId);
  const src = path.join(DATA_DIR, p.dir); const now = Date.now();
  const files = walk(src).filter(f => now - fs.statSync(f).mtimeMs > p.days * 864e5);
  const target = path.join(DATA_DIR, 'retention', new Date().toISOString().replace(/[:.]/g, '-') + '-' + p.id); let bytes = 0;
  for (const f of files) { const rel = path.relative(src, f); const dst = path.join(target, rel); fs.mkdirSync(path.dirname(dst), { recursive: true }); bytes += fs.statSync(f).size; fs.renameSync(f, dst); }
  db.prepare("INSERT INTO retention_jobs(policy, kind, items, bytes, status, target, applied) VALUES (?,?,?,?,'quarantined',?,datetime('now','localtime'))").run(p.id, 'file', files.length, bytes, path.relative(DATA_DIR, target));
  return { policy: p.id, moved: files.length, bytes, target: path.join('data', path.relative(DATA_DIR, target)), note: 'Dosyalar silinmedi; karantinadan geri tasinabilir.' };
}
function jobs() { try { return db.prepare('SELECT * FROM retention_jobs ORDER BY id DESC LIMIT 50').all(); } catch (e) { return []; } }

module.exports = { POLICIES, plan, applyFiles, jobs };
