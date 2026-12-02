// Mergen OS - Veri export / forget / retention / quarantine politikasi (Faz 8).
// Mevcut yapilari birlestirir: retention.js (saklama plani, once karantina), Contextual Mind forget (tombstone, kalici silme ikinci onay),
// guard/memory karantinasi. Export yalnizca YEREL `data/exports/` altina, redakte ve gizli deger taramali yazilir; disari gonderilmez.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { db, DATA_DIR } = require('../core/db');

const CLASSES = [
  { id: 'context-memories', where: 'context_memories', export: 'redakte; hassas ogeler yalnizca includeSensitive ile', forget: 'Contextual Mind forget -> tombstone; kalici silme ikinci onay (purge)', retention: 'context_retention politikasi', cloud: 'hassas olmayan ve cloud_allowed namespace' },
  { id: 'messages', where: 'messages', export: 'son N mesaj, redakte', forget: 'retention plani (365 gun) once karantina', retention: '365 gun', cloud: 'yalnizca aktif sohbet baglami' },
  { id: 'proofs', where: 'data/proofs, proofs', export: 'kanit paketi (redakte)', forget: 'retention: 365 gun, once karantina', retention: '365 gun', cloud: 'gonderilmez' },
  { id: 'audit', where: 'audit', export: 'ozet', forget: 'silinmez (denetim butunlugu); 730 gun', retention: '730 gun', cloud: 'gonderilmez' },
  { id: 'pcuse-evidence', where: 'data/pcuse', export: 'dosya listesi', forget: 'retention: 90 gun, once karantina', retention: '90 gun', cloud: 'ekran goruntusu buluta ayri onayla' },
  { id: 'quarantine', where: 'data/quarantine, context_quarantine', export: 'yalnizca sayilar', forget: 'karantinadan kalici silme kullanici tarafindan', retention: 'manuel', cloud: 'asla' },
  { id: 'secrets', where: '.env, vault', export: 'ASLA', forget: 'kullanici sagliyicida rotate eder', retention: '—', cloud: 'asla' },
  { id: 'backups', where: 'backups/', export: 'katalog', forget: 'manuel; Mergen yedek silmez', retention: 'manuel', cloud: 'gonderilmez' },
];
function policy() { return { classes: CLASSES, rules: ['Kalici silme her zaman once karantina ve ikinci onay', 'Export yalnizca yerel ve redakte', 'Gizli degerler hicbir exporta girmez', 'Unutma istegi aktif aramadan hemen cikarir (tombstone)'] }; }

const q = (sql, ...a) => { try { return db.prepare(sql).all(...a); } catch (e) { return []; } };
function exportBundle({ workspace = 'personal', includeSensitive = false, messages = 200 } = {}, { dryRun = false } = {}) {
  const S = require('../core/secret-scanner'); const R = v => S.redact(String(v ?? ''));
  const mem = q(`SELECT id, type, status, key, content, sensitivity, created FROM context_memories WHERE workspace=? AND status <> 'deleted_tombstone' AND COALESCE(sensitivity,'internal') <> 'secret' ${includeSensitive ? '' : "AND COALESCE(sensitivity,'internal') <> 'sensitive'"} ORDER BY id`, workspace)
    .map(m => ({ ...m, content: R(m.content) }));
  const msg = workspace === 'personal' ? q('SELECT channel, role, content, ts FROM messages ORDER BY id DESC LIMIT ?', Math.min(5000, messages)).map(m => ({ ...m, content: R(m.content).slice(0, 4000) })) : [];
  const body = { format: 'mergen-export/1', workspace, created: new Date().toISOString(), includeSensitive, counts: { memories: mem.length, messages: msg.length }, memories: mem, messages: msg, excluded: ['secrets', 'vault', '.env', 'tokens', 'backups'] };
  const json = JSON.stringify(body, null, 2); const leaks = S.scanText(json);
  if (leaks.length) throw new Error('Export icinde redakte edilemeyen gizli deger kalibi var; yazilmadi.');
  const digest = crypto.createHash('sha256').update(json).digest('hex');
  if (dryRun) return { dryRun: true, counts: body.counts, sha256: digest, sent: false };
  require('../core/safety').assertAllowed('veri exportu yazma');
  const dir = require('./workspaces').pathFor(workspace, 'exports'); fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${body.created.replace(/[:.]/g, '-')}-${workspace}.json`); fs.writeFileSync(file, json);
  return { file: path.relative(path.dirname(DATA_DIR), file).replace(/\\/g, '/'), sha256: digest, counts: body.counts, sent: false };
}
module.exports = { policy, exportBundle, CLASSES };
