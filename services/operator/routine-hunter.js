// Mergen OS - Rutin Avcısı (routine-hunter/1)
// İşlem dizisi madenciliği (n-gram) ile 3+ kez tekrarlanan eylemleri yakalar ve flows.js şablonuna dönüştürür.
'use strict';

const { db } = require('../core/db');

function extractActionSequences(targetDb = db, limit = 500) {
  let actions = [];
  try {
    const auditRows = targetDb.prepare(`
      SELECT action, ts FROM audit
      WHERE ok = 1 AND action NOT LIKE 'system:%' AND action NOT LIKE 'db:%'
      ORDER BY id DESC LIMIT ?
    `).all(limit);

    let activityRows = [];
    try {
      activityRows = targetDb.prepare(`
        SELECT ('app:' || app) as action, ts FROM activity
        WHERE app IS NOT NULL AND app != '' AND app != '[gizli]'
        ORDER BY id DESC LIMIT ?
      `).all(limit);
    } catch (_) {}

    const combined = [...auditRows, ...activityRows];
    combined.sort((a, b) => (a.ts > b.ts ? 1 : a.ts < b.ts ? -1 : 0));
    actions = combined.slice(-limit).map(r => r.action);
  } catch (e) {
    actions = [];
  }
  return actions;
}

function mineRoutines({ minCount = 3, minLength = 2, maxLength = 3 } = {}, targetDb = db) {
  const actions = extractActionSequences(targetDb);
  if (actions.length < minLength) return [];

  const ngrams = new Map();

  for (let n = minLength; n <= maxLength; n++) {
    for (let i = 0; i <= actions.length - n; i++) {
      const slice = actions.slice(i, i + n);
      // Skip if consecutive identical actions (loops)
      const allSame = slice.every(x => x === slice[0]);
      if (allSame) continue;

      const key = slice.join(' -> ');
      if (!ngrams.has(key)) {
        ngrams.set(key, { sequence: slice, count: 0 });
      }
      ngrams.get(key).count += 1;
    }
  }

  const candidates = [];
  for (const [key, item] of ngrams.entries()) {
    if (item.count >= minCount) {
      const id = 'routine_' + Buffer.from(key).toString('hex').slice(0, 10);
      candidates.push({
        id,
        pattern: key,
        sequence: item.sequence,
        occurrences: item.count,
        confidence: Math.min(1.0, 0.4 + (item.count * 0.15)),
        flowDraft: synthesizeFlow(item.sequence, item.count)
      });
    }
  }

  // Sort by occurrences descending
  return candidates.sort((a, b) => b.occurrences - a.occurrences);
}

function synthesizeFlow(sequence, occurrences = 3) {
  const steps = sequence.map((action, idx) => ({
    step: idx + 1,
    action,
    type: 'tool',
    params: {},
    note: `${action} adımını otomatik yürüt`
  }));

  const name = sequence.map(a => a.replace(/_/g, ' ')).join(' + ');
  const title = `Otomatik: ${name}`;
  const description = `Bu işlem dizisi son dönemde ${occurrences} kez tekrarlandı. Tek tıkla otomatik akış olarak yürütülebilir.`;

  return {
    name: title,
    description,
    trigger: 'manual',
    steps
  };
}

module.exports = {
  extractActionSequences,
  mineRoutines,
  synthesizeFlow
};
