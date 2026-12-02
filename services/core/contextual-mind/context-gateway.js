// Contextual Mind - tek yazma kapisi. Her hafiza yazimi buradan gecer:
// politika -> (dis kaynak ise karantina) -> secret kontrolu (varsa ENGEL + bulgu) -> hassasiyet -> catisma/supersede -> kayit + olay + kanit.
const P = require('./memory-policy');
const { inspect } = require('./memory-redaction');
const T = require('./memory-trust');

class ContextGateway {
  constructor(store, quarantine, { onFinding, onProof } = {}) { this.store = store; this.quarantine = quarantine; this.onFinding = onFinding || (() => {}); this.onProof = onProof || (() => {}); }

  write({ content, type = 'semantic', key = null, sourceKind = 'model', sourceRef = '', workspace = 'personal', sensitivity = null, tags = '', userConfirmed = false, source = null }) {
    const d = P.writeDecision({ type, sourceKind }); if (!d.allow) return { ok: false, blocked: 'policy', reason: d.reason };
    if (d.route === 'quarantine') { const q = this.quarantine.hold({ content, sourceKind, sourceRef, workspace }); return { ok: true, quarantined: true, quarantineId: q.id, verdict: q.verdict }; }
    const r = inspect(content);
    if (r.blocked) { this.onFinding({ kind: 'secret-in-memory', source: sourceKind, rule: r.findings.map(f => f.rule).join(','), severity: 'high' }); this.store.event(null, workspace, 'memory:blocked-secret', r.findings.map(f => f.rule).join(',')); return { ok: false, blocked: 'secret', reason: 'Gizli deger (anahtar/parola/token) hafizaya yazilmaz.' }; }
    const text = String(content || '').trim().slice(0, 2000); if (!text) return { ok: false, blocked: 'empty', reason: 'Bos icerik' };
    const sens = P.classify(text, sensitivity); const sk = userConfirmed ? 'user_confirmed' : sourceKind;
    const conf = T.adjusted(sk, this.store.trustAll());
    let status = 'active', supersedes = null, note = '';
    if (key) {
      const prev = this.store.memories({ workspace, statuses: ['active'], key })[0];
      if (prev && prev.content !== text) {
        if (prev.user_confirmed && !userConfirmed && sk !== 'user') { status = 'stale'; note = 'Kullanici onayli mevcut bilgi model cikarimindan ustundur.'; }
        else supersedes = prev.id;
      } else if (prev && prev.content === text) { if (userConfirmed && !prev.user_confirmed) this.confirm(prev.id); return { ok: true, id: prev.id, status: prev.status, duplicate: true }; }
    }
    const id = this.store.insertMemory({ workspace, type, status, key, content: text, sensitivity: sens, source_kind: sk, source_ref: String(sourceRef).slice(0, 300), confidence: conf, user_confirmed: userConfirmed ? 1 : 0, supersedes, tags: String(tags).slice(0, 200) });
    if (supersedes) { this.store.updateMemory(supersedes, { status: 'superseded', superseded_by: id, valid_to: require('./sqlite-context-store').now() }); this.store.event(supersedes, workspace, 'memory:superseded', `-> #${id}`); }
    if (source) { const sid = this.store.addSource(source); this.store.link(id, sid, 'yazim kaynagi'); }
    this.store.event(id, workspace, 'memory:write', `${type}/${sens}/${sk}${note ? ' — ' + note : ''}`);
    this.onProof({ tool: 'context_memory_write', args: { id, type, key, sensitivity: sens, sourceKind: sk }, result: status });
    return { ok: true, id, status, sensitivity: sens, supersedes, note: note || undefined };
  }
  confirm(id, workspace = 'personal') {
    const m = this.store.getMemory(id); if (!m) throw new Error('Hafiza yok');
    this.store.updateMemory(id, { user_confirmed: 1, confidence: 1, source_kind: m.source_kind === 'model' ? 'user_confirmed' : m.source_kind });
    this.store.trust(m.source_kind, 'confirmations'); this.store.correction(id, 'confirm', ''); this.store.event(id, workspace, 'memory:confirm', ''); return this.store.getMemory(id);
  }
  // Duzeltme: eski silinmez, superseded olur; yeni bilgi kullanici onayli yazilir
  correct(id, newContent, workspace = 'personal') {
    const m = this.store.getMemory(id); if (!m || m.status !== 'active') throw new Error('Aktif hafiza yok');
    this.store.trust(m.source_kind, 'corrections'); this.store.correction(id, 'correct', String(newContent).slice(0, 200));
    const r = this.write({ content: newContent, type: m.type, key: m.key || ('mem:' + id), sourceKind: 'user', workspace, userConfirmed: true, tags: m.tags });
    if (r.ok && !m.key && r.id !== id) { this.store.updateMemory(id, { status: 'superseded', superseded_by: r.id, valid_to: require('./sqlite-context-store').now() }); this.store.event(id, workspace, 'memory:superseded', `duzeltme -> #${r.id}`); }
    return r;
  }
}
module.exports = ContextGateway;
