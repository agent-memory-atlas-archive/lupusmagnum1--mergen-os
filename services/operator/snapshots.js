// Mergen OS - Zaman Makinesi & Geri Alma (snapshots/1).
// Kendi kendini degistiren sistemde anlik geri donus noktalari olusturur ve tek tikla geri alir.
const fs = require('fs');
const path = require('path');
const { db, audit, DATA_DIR } = require('../core/db');

const SNAP_DIR = path.join(DATA_DIR, 'snapshots');
if (!fs.existsSync(SNAP_DIR)) {
  try { fs.mkdirSync(SNAP_DIR, { recursive: true }); } catch (e) {}
}

function list() {
  if (!fs.existsSync(SNAP_DIR)) return [];
  const files = fs.readdirSync(SNAP_DIR).filter(f => f.endsWith('.json'));
  const snaps = [];
  for (const f of files) {
    try {
      const d = JSON.parse(fs.readFileSync(path.join(SNAP_DIR, f), 'utf8'));
      if (d && d.id) snaps.push(d);
    } catch (e) {}
  }
  return snaps.sort((a, b) => b.createdAt - a.createdAt);
}

function create({ label = 'Otomatik Nokta', reason = 'manual' }) {
  const ts = Date.now();
  const id = `snap-${ts}`;
  
  // Custom cards yedegi
  const customCardsDir = path.join(DATA_DIR, 'custom-cards');
  const customCards = [];
  if (fs.existsSync(customCardsDir)) {
    for (const f of fs.readdirSync(customCardsDir).filter(x => x.endsWith('.json'))) {
      try {
        customCards.push(JSON.parse(fs.readFileSync(path.join(customCardsDir, f), 'utf8')));
      } catch (e) {}
    }
  }

  // Temel DB ayarlari / durum
  let activeSchedules = 0;
  let activeApprovals = 0;
  try {
    activeSchedules = db.prepare('SELECT COUNT(*) as n FROM schedules WHERE enabled = 1').get().n;
    activeApprovals = db.prepare("SELECT COUNT(*) as n FROM approvals WHERE status = 'pending'").get().n;
  } catch (e) {}

  const snap = {
    id,
    label: String(label).slice(0, 80),
    reason: String(reason).slice(0, 100),
    createdAt: ts,
    state: {
      customCards,
      activeSchedules,
      activeApprovals
    }
  };

  fs.writeFileSync(path.join(SNAP_DIR, `${id}.json`), JSON.stringify(snap, null, 2), 'utf8');
  audit('mergen', 'snapshot:create', `${id} (${label})`);
  return snap;
}

function rollback(id) {
  const p = path.join(SNAP_DIR, `${id}.json`);
  if (!fs.existsSync(p)) throw new Error('Snapshot bulunamadi: ' + id);
  const snap = JSON.parse(fs.readFileSync(p, 'utf8'));

  // Custom cards geri yukle
  if (snap.state && Array.isArray(snap.state.customCards)) {
    const customCardsDir = path.join(DATA_DIR, 'custom-cards');
    if (!fs.existsSync(customCardsDir)) fs.mkdirSync(customCardsDir, { recursive: true });
    
    // Once mevcut olanlari temizle
    for (const f of fs.readdirSync(customCardsDir).filter(x => x.endsWith('.json'))) {
      try { fs.unlinkSync(path.join(customCardsDir, f)); } catch (e) {}
    }
    // Snapshot'takileri yaz
    for (const card of snap.state.customCards) {
      if (card && card.id) {
        fs.writeFileSync(path.join(customCardsDir, `${card.id}.json`), JSON.stringify(card, null, 2), 'utf8');
      }
    }
  }

  audit('mergen', 'snapshot:rollback', `${id} restored`);
  return { success: true, id, restoredAt: Date.now() };
}

module.exports = {
  list,
  create,
  rollback,
  SNAP_DIR
};
