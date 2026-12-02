// Mergen OS - Kendi Kendini Iyilestiren Hata Cozucu (self-heal/1).
// Arka planda olusan kilitleri, gecici dosyalari ve sahipsiz durumlari tespit eder ve guvenle onarir.
const fs = require('fs');
const path = require('path');
const { db, audit, DATA_DIR } = require('../core/db');

db.exec(`
  CREATE TABLE IF NOT EXISTS self_heal_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    issue TEXT NOT NULL,
    action TEXT NOT NULL,
    status TEXT NOT NULL,
    details TEXT,
    ts TEXT DEFAULT (datetime('now', 'localtime'))
  )
`);

function diagnose() {
  const issues = [];
  
  // 1. Gecici dosya birikimi kontrolu (data/tmp)
  const tmpDir = path.join(DATA_DIR, 'tmp');
  if (fs.existsSync(tmpDir)) {
    try {
      const files = fs.readdirSync(tmpDir);
      const stale = files.filter(f => {
        try {
          const s = fs.statSync(path.join(tmpDir, f));
          return Date.now() - s.mtimeMs > 24 * 3600 * 1000;
        } catch (e) { return false; }
      });
      if (stale.length > 0) {
        issues.push({
          type: 'stale_temp_files',
          severity: 'low',
          count: stale.length,
          message: `${stale.length} adet 24 saatten eski gecici dosya tespit edildi.`
        });
      }
    } catch (e) {}
  }

  // 2. Video gecici parcalari (data/videos/temp)
  const vidTmp = path.join(DATA_DIR, 'videos', 'temp');
  if (fs.existsSync(vidTmp)) {
    try {
      const vfiles = staleFiles(vidTmp);
      if (vfiles.length > 0) {
        issues.push({
          type: 'video_temp_bloat',
          severity: 'medium',
          count: vfiles.length,
          message: `Video motoruna ait ${vfiles.length} adet 24 saatten eski gecici calisma parcasi bulundu.`
        });
      }
    } catch (e) {}
  }

  // 3. Cok eski (7 gunu gecmis) askida kalmis onaylar
  try {
    const expiredApprovals = db.prepare(`
      SELECT COUNT(*) as n FROM approvals 
      WHERE status = 'pending' AND ts <= datetime('now', 'localtime', '-7 days')
    `).get();
    if (expiredApprovals && expiredApprovals.n > 0) {
      issues.push({
        type: 'stale_approvals',
        severity: 'low',
        count: expiredApprovals.n,
        message: `${expiredApprovals.n} adet 7 gunu gecmis yanitsiz onay istegi tespit edildi.`
      });
    }
  } catch (e) {}

  // 4. Veritabani boyutu & WAL kontrolu
  try {
    const dbFile = path.join(DATA_DIR, 'mergen.db-wal');
    if (fs.existsSync(dbFile)) {
      const s = fs.statSync(dbFile);
      if (s.size > 25 * 1024 * 1024) { // > 25 MB
        issues.push({
          type: 'wal_bloat',
          severity: 'medium',
          sizeBytes: s.size,
          message: `Veritabani WAL gunlugu ${(s.size / 1e6).toFixed(1)} MB'a ulasti; optimize edilmeli.`
        });
      }
    }
  } catch (e) {}

  return {
    healthy: issues.length === 0,
    timestamp: Date.now(),
    issues
  };
}

// Yalniz STALE_MS'ten eski dosyalar (calisan render'in parcalarina dokunulmaz) ve yalniz Geri Donusum Kutusu'na
// (sidecars/recycle.py; kalici silme yok). Tek turda en cok MAX_RECYCLE dosya; kalanlar sonraki turda.
const STALE_MS = 24 * 3600 * 1000;
const MAX_RECYCLE = 200;
const RECYCLE = path.join(__dirname, '..', '..', 'sidecars', 'recycle.py');

function staleFiles(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isFile()).map(e => path.join(dir, e.name)).filter(p => {
      try { return Date.now() - fs.statSync(p).mtimeMs > STALE_MS; } catch (e) { return false; }
    });
  } catch (e) { return []; }
}

function recycleOne(p, { exec = require('child_process').execFile, py = null } = {}) {
  const python = py || (() => { try { return require('./media').python(); } catch (e) { return null; } })();
  return new Promise(resolve => {
    if (!python || !fs.existsSync(RECYCLE)) return resolve(false);
    exec(python, ['-I', '-u', RECYCLE, JSON.stringify({ path: p })], { env: require('../core/safety').childEnv(), windowsHide: true, timeout: 60000, maxBuffer: 1 << 16 }, (err, stdout) => {
      let j = null; try { j = JSON.parse(String(stdout || '')); } catch (e) {}
      resolve(Boolean(j && j.ok === true && !fs.existsSync(p)));
    });
  });
}

async function cleanDir(dir, issue, label, actions, opts) {
  const files = staleFiles(dir).slice(0, MAX_RECYCLE);
  let n = 0;
  for (const p of files) { if (await recycleOne(p, opts)) n++; }
  if (n > 0) {
    actions.push({ action: issue, count: n, result: `${n} ${label} Geri Donusum Kutusu'na tasindi (24 saatten eski).` });
    db.prepare('INSERT INTO self_heal_log (issue, action, status, details) VALUES (?, ?, ?, ?)').run(issue, 'recycle', 'success', `${n} files recycled`);
  }
  if (files.length > n) actions.push({ action: issue, count: files.length - n, result: `${files.length - n} dosya Geri Donusum Kutusu'na tasinamadi; yerinde birakildi.` });
}

// agent: verilirse bayat onaylar mevcut tek temizleyiciyle (agent.expireStaleApprovals) duser.
async function heal({ agent = null, ...opts } = {}) {
  const actions = [];
  const safety = require('../core/safety');

  // 1-2. Gecici dosyalar ve video gecici parcalari
  if (safety.sideEffectAllowed('Gecici dosya temizligi')) {
    await cleanDir(path.join(DATA_DIR, 'tmp'), 'clean_temp', 'gecici dosya', actions, opts);
    await cleanDir(path.join(DATA_DIR, 'videos', 'temp'), 'clean_video_temp', 'video gecici parcasi', actions, opts);
  }

  // 3. Bayat onaylar: ikinci temizleyici yok
  if (agent && typeof agent.expireStaleApprovals === 'function') {
    const ids = agent.expireStaleApprovals();
    if (ids.length) actions.push({ action: 'expire_approvals', count: ids.length, result: `${ids.length} bayat onay dusuruldu.` });
  }

  // 4. WAL gunlugunu ana dosyaya isle (gunluk sismesin, yedek temiz alinsin). PASSIVE: kimseyi bekletmez.
  try {
    const r = db.prepare('PRAGMA wal_checkpoint(PASSIVE)').get() || {};
    actions.push({ action: 'wal_checkpoint', count: Number(r.checkpointed) || 0, result: `WAL gunlugu veritabanina islendi (${Number(r.checkpointed) || 0}/${Number(r.log) || 0} sayfa).` });
  } catch (e) {}

  audit('mergen', 'self_heal:run', `repaired ${actions.length} items`);
  return {
    success: true,
    timestamp: Date.now(),
    actionsRun: actions.length,
    actions
  };
}

function getLog(limit = 20) {
  try {
    return db.prepare('SELECT * FROM self_heal_log ORDER BY id DESC LIMIT ?').all(limit);
  } catch (e) {
    return [];
  }
}

async function silentShield(opts = {}) {
  const diag = diagnose();
  if (!diag.healthy && diag.issues.length > 0) {
    const res = await heal(opts);
    return {
      repaired: true,
      issuesFound: diag.issues.length,
      actionsRun: res.actionsRun,
      note: 'Mergen arka planda sistemi sessizce optimize etti.'
    };
  }
  return { repaired: false, issuesFound: 0, actionsRun: 0, note: 'Sistem sağlıklı.' };
}

module.exports = {
  diagnose,
  heal,
  silentShield,
  getLog,
  recycleOne
};
