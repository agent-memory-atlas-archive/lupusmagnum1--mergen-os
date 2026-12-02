// Mergen OS - Proof Mode: kanit paketi (Faz 1). Mevcut proofs/audit/approvals kayitlarini tek, dogrulanabilir JSON'da toplar.
// ops.proof (kayit) aynen kalir; bu modul yalnizca okur ve data/proofs/ altina paket yazar. Tum metinler secret-redact edilir.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { db, DATA_DIR } = require('./db');
const { redact, scanText } = require('./secret-scanner');

db.exec(`CREATE TABLE IF NOT EXISTS proof_packs (id INTEGER PRIMARY KEY, kind TEXT, ref TEXT, file TEXT, sha256 TEXT, items INTEGER, created TEXT DEFAULT (datetime('now','localtime')))`);
const DIR = () => path.join(DATA_DIR, 'proofs');
const all = (sql, ...a) => { try { return db.prepare(sql).all(...a); } catch (e) { return []; } };
const clean = rows => rows.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'string' ? redact(v).slice(0, 4000) : v])));

// Bellekte paket olusturur (dosya yazmaz)
function collect({ approvalId = null, from = null, to = null } = {}) {
  let approvals = [], proofs = [], audit = [], kind, ref;
  if (approvalId) {
    kind = 'approval'; ref = '#' + Number(approvalId);
    approvals = all('SELECT id, tool, args, reason, channel, status, result, ts, decided_ts FROM approvals WHERE id=?', Number(approvalId));
    if (!approvals.length) throw new Error('Onay kaydi bulunamadi: ' + ref);
    const a = approvals[0]; const t0 = a.ts, t1 = a.decided_ts || a.ts;
    proofs = all("SELECT id, tool, args, result, ok, origin, shadow, ts FROM proofs WHERE tool=? AND ts BETWEEN ? AND datetime(?, '+10 minutes') ORDER BY id", a.tool, t0, t1);
    audit = all("SELECT id, actor, action, detail, ok, ts FROM audit WHERE (detail LIKE ? OR action LIKE ?) AND ts BETWEEN ? AND datetime(?, '+10 minutes') ORDER BY id", `%#${a.id}%`, 'tool:' + a.tool, t0, t1);
  } else {
    kind = 'range'; const f = from || new Date(Date.now() - 864e5).toISOString().slice(0, 19).replace('T', ' '); const t = to || new Date().toISOString().slice(0, 19).replace('T', ' '); ref = `${f} .. ${t}`;
    approvals = all('SELECT id, tool, reason, status, ts, decided_ts FROM approvals WHERE ts BETWEEN ? AND ? ORDER BY id', f, t);
    proofs = all('SELECT id, tool, args, result, ok, origin, shadow, ts FROM proofs WHERE ts BETWEEN ? AND ? ORDER BY id LIMIT 500', f, t);
    audit = all('SELECT id, actor, action, detail, ok, ts FROM audit WHERE ts BETWEEN ? AND ? ORDER BY id LIMIT 1000', f, t);
  }
  const body = { kind, ref, generated: new Date().toISOString(), approvals: clean(approvals), proofs: clean(proofs), audit: clean(audit) };
  const json = JSON.stringify(body, null, 2);
  const leaks = scanText(json); // son kontrol: redaksiyon sonrasi gizli deger kalmamali
  return { body, json, leaks, items: approvals.length + proofs.length + audit.length };
}

// Paketi data/proofs altina yazar ve kaydeder
function create(opts = {}) {
  require('./safety').assertAllowed('kanit paketi yazma');
  const p = collect(opts); if (p.leaks.length) throw new Error('Kanit paketinde redakte edilemeyen gizli deger kalibi var; paket yazilmadi.');
  fs.mkdirSync(DIR(), { recursive: true });
  const file = path.join(DIR(), `${p.body.generated.replace(/[:.]/g, '-')}-${p.body.kind}.json`);
  fs.writeFileSync(file, p.json); const sha = crypto.createHash('sha256').update(p.json).digest('hex');
  db.prepare('INSERT INTO proof_packs(kind, ref, file, sha256, items) VALUES (?,?,?,?,?)').run(p.body.kind, p.body.ref, path.basename(file), sha, p.items);
  return { file: path.join('data', 'proofs', path.basename(file)), sha256: sha, items: p.items };
}
// Paketin degismedigini dogrular
function verify(name) {
  const f = path.join(DIR(), path.basename(String(name || ''))); if (!fs.existsSync(f)) throw new Error('Paket yok');
  const row = all('SELECT sha256 FROM proof_packs WHERE file=?', path.basename(f))[0];
  const sha = crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'); return { file: path.basename(f), ok: !!row && row.sha256 === sha, sha256: sha };
}
function list() { return all('SELECT id, kind, ref, file, sha256, items, created FROM proof_packs ORDER BY id DESC LIMIT 50'); }

module.exports = { collect, create, verify, list };
