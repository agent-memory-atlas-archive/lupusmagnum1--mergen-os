// Contextual Mind - baglam derleyici. Tum hafizayi prompt'a KOYMAZ; butce icinde guvenilir ve ilgili olanlari secer.
// Uretilen metadata: selected_memory_ids, excluded_memory_ids, truncation_reason, sensitivity_summary,
// provenance_summary, confidence_summary, policy_decision.
const crypto = require('crypto');
const { retrieve } = require('./memory-retriever');

function assemble(store, { query = '', workspace = 'personal', cloud = true, budgetChars = 1800, activeTask = null, minConfidence = 0.25 } = {}) {
  const cands = retrieve(store, { query, workspace, limit: 60 });
  const confirmedPrefs = store.memories({ workspace, statuses: ['active'], types: ['semantic', 'procedural'] }).filter(m => m.user_confirmed);
  const pool = [...confirmedPrefs.map(m => ({ ...m, _score: 9 })), ...cands.filter(c => !confirmedPrefs.some(p => p.id === c.id))];
  const selected = [], excluded = [], lines = []; let used = 0, truncation = null; const sens = { internal: 0, public: 0, sensitive: 0, secret: 0 };
  for (const m of pool) {
    sens[m.sensitivity] = (sens[m.sensitivity] || 0) + 1;
    if (m.sensitivity === 'secret') { excluded.push({ id: m.id, reason: 'secret' }); continue; }
    if (cloud && m.sensitivity === 'sensitive') { excluded.push({ id: m.id, reason: 'sensitive-cloud' }); continue; }
    if ((m.confidence || 0) < minConfidence && !m.user_confirmed) { excluded.push({ id: m.id, reason: 'low-confidence' }); continue; }
    const line = `- ${m.user_confirmed ? '[onayli] ' : ''}${String(m.content).slice(0, 300)}`;
    if (used + line.length > budgetChars) { excluded.push({ id: m.id, reason: 'budget' }); truncation = truncation || 'budget'; continue; }
    selected.push(m); lines.push(line); used += line.length + 1;
  }
  const kinds = {}; for (const m of selected) kinds[m.source_kind] = (kinds[m.source_kind] || 0) + 1;
  const conf = selected.length ? +(selected.reduce((a, m) => a + (m.confidence || 0), 0) / selected.length).toFixed(2) : null;
  const meta = {
    selected_memory_ids: selected.map(m => m.id), excluded_memory_ids: excluded, truncation_reason: truncation,
    sensitivity_summary: { ...sens, cloud, excluded_sensitive: excluded.filter(e => e.reason === 'sensitive-cloud').length },
    provenance_summary: kinds, confidence_summary: { average: conf, userConfirmed: selected.filter(m => m.user_confirmed).length },
    policy_decision: cloud ? 'cloud: hassas ve gizli ogeler haric' : 'local: gizli ogeler haric',
  };
  try { if (store.touch) store.touch(selected.map(m => m.id).filter(Number.isInteger)); } catch (e) {}   // bakim: onem ve eskime kullanimi sayar
  try { store.logRetrieval({ workspace, query_hash: crypto.createHash('sha256').update(String(query)).digest('hex').slice(0, 16), selected: meta.selected_memory_ids, excluded, truncation_reason: truncation, sensitivity_summary: meta.sensitivity_summary, policy_decision: meta.policy_decision, cloud }); } catch (e) {}
  const text = (activeTask ? `Aktif gorev: ${String(activeTask).slice(0, 200)}\n` : '') + (lines.length ? lines.join('\n') : '- (ilgili hafiza yok)');
  return { text, ...meta };
}
module.exports = { assemble };
