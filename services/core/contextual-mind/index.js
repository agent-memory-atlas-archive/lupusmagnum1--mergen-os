// Mergen OS - Contextual Mind / Baglamsal Zihin (master direktif Faz 2).
// Mevcut Node.js + SQLite + eventBus + agent + audit uzerine kurulu; harici servis/DB/API yok.
// Test modunda bellek ici gecici depo kullanilir (gercek DB'ye yazilmaz).
const { SqliteStore, MemoryStore, now } = require('./sqlite-context-store');
const Quarantine = require('./memory-quarantine');
const Gateway = require('./context-gateway');
const P = require('./memory-policy');
const { retrieve } = require('./memory-retriever');
const { assemble } = require('./context-assembler');
const { extract } = require('./memory-extractor');
const Maint = require('./memory-maintenance');
const adapters = { graphiti: require('./adapters/graphiti-adapter'), mem0: require('./adapters/mem0-adapter') };

class ContextualMind {
  constructor({ db = null, eventBus = null, testMode = require('../safety').TEST_MODE, workspace = 'personal' } = {}) {
    this.eventBus = eventBus; this.workspace = workspace;
    this.store = testMode || !db ? new MemoryStore() : new SqliteStore(db);
    this.db = this.store.kind === 'sqlite' ? db : null;   // bakim: eski 'memories' tablosu yalniz gercek depoda
    const F = (() => { try { return require('../security-findings'); } catch (e) { return null; } })();
    const onFinding = f => { try { F && F.add(f); } catch (e) {} if (eventBus) eventBus.emit('system:log', { message: `[ZIHIN] Guvenlik: ${f.kind} (${f.rule})` }); };
    const onProof = p => { try { if (this.ops) this.ops.proof(p.tool, p.args, p.result, true, 'contextual-mind'); } catch (e) {} };
    this.quarantine = new Quarantine(this.store, { onFinding });
    this.gateway = new Gateway(this.store, this.quarantine, { onFinding, onProof });
    for (const [type, days] of Object.entries(P.RETENTION_DEFAULTS)) if (!this.store.retention().some(r => r.type === type)) this.store.setRetention(type, days, 'varsayilan');
    if (eventBus) eventBus.on('security:finding', f => { if (f && f.kind === 'injection' && f.verdict === 'quarantine' && f.excerpt) this.quarantine.hold({ content: f.excerpt, sourceKind: 'external', sourceRef: f.source, workspace: this.workspace }); });
  }
  get storeKind() { return this.store.kind; }

  remember(m) { return this.gateway.write({ workspace: this.workspace, ...m }); }
  // Kullanici mesajindan aday cikar (LLM yok); yalnizca acik "hatirla" ifadesi varsa kaydeder, aksi halde aday dondurur
  observe(text, { save = false } = {}) {
    const c = extract(text); if (!save) return { candidates: c };
    return { candidates: c, saved: c.filter(x => x.sourceKind === 'user').map(x => this.remember({ content: x.content, type: x.type, key: x.key, sourceKind: 'user' })) };
  }
  recall(query, opts = {}) { return retrieve(this.store, { query, workspace: this.workspace, ...opts }).map(({ _score, ...m }) => ({ ...m, score: +_score.toFixed(3) })); }
  // Faz 8: bulut baglamina izin verilmeyen namespace (or. demo, customer-*) hafizasi buluta gitmez
  cloudAllowed() { try { const r = require('../../privacy/workspaces').list().find(x => x.name === this.workspace); return r ? r.cloud_allowed : this.workspace === 'personal'; } catch (e) { return this.workspace === 'personal'; } }
  assemble(opts = {}) {
    if (opts.cloud && !this.cloudAllowed()) return { text: '- (bu namespace hafizasi bulut baglamina girmez)', selected_memory_ids: [], excluded_memory_ids: [{ reason: 'namespace-local-only' }], truncation_reason: null, sensitivity_summary: { cloud: true }, provenance_summary: {}, confidence_summary: { average: null, userConfirmed: 0 }, policy_decision: `cloud: '${this.workspace}' namespace yalnizca yerel` };
    return assemble(this.store, { workspace: this.workspace, ...opts });
  }
  confirm(id) { return this.gateway.confirm(Number(id), this.workspace); }
  correct(id, content) { return this.gateway.correct(Number(id), content, this.workspace); }

  // "Bunu unut": aktif getirmeden cikar, tombstone + denetim. Icerik kalici silinmez (ikinci onay gerekir).
  forget(id, reason = '') {
    const m = this.store.getMemory(Number(id)); if (!m) throw new Error('Hafiza yok');
    if (m.status === 'deleted_tombstone') return m;
    this.store.updateMemory(m.id, { status: 'deleted_tombstone', valid_to: now() }); this.store.correction(m.id, 'forget', reason);
    this.store.event(m.id, this.workspace, 'memory:forget', reason); return { id: m.id, status: 'deleted_tombstone', note: 'Aktif hafizadan cikarildi. Kalici silme iki ayri onay ister.' };
  }
  purgeStep1(id) { const m = this.store.getMemory(Number(id)); if (!m || m.status !== 'deleted_tombstone') throw new Error('Kalici silme icin once "unut" gerekir.'); this.store.correction(m.id, 'purge', 'adim 1', 'purge-1'); return { id: m.id, step: 1 }; }
  purgeStep2(id) {
    const m = this.store.getMemory(Number(id)); if (!m || m.status !== 'deleted_tombstone') throw new Error('Kayit tombstone degil.');
    if (!this.store.corrections(500).some(c => c.memory_id === m.id && c.kind === 'purge' && c.status === 'purge-1')) throw new Error('Ilk onay olmadan kalici silme yapilamaz.');
    this.store.purgeMemory(m.id); this.store.correction(m.id, 'purge', 'adim 2', 'done'); this.store.event(m.id, this.workspace, 'memory:purge', ''); return { id: m.id, purged: true };
  }

  // Saklama: suresi dolan turleri "stale" yapar (SILMEZ)
  applyRetention() {
    let n = 0; const ret = this.store.retention();
    for (const r of ret) { if (!r.days) continue;
      const d = new Date(Date.now() - r.days * 864e5); const p = n => String(n).padStart(2, '0');
      const cut = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; // yerel saat (DB ile ayni bicim)
      for (const m of this.store.memories({ workspace: this.workspace, statuses: ['active'], types: [r.type] })) if (String(m.updated || m.created) < cut && !m.user_confirmed) { this.store.updateMemory(m.id, { status: 'stale' }); this.store.event(m.id, this.workspace, 'memory:stale', `saklama ${r.days} gun`); n++; } }
    return { staled: n };
  }
  // Bakim (2026-11-05): saklama + birlestirme + eskime; SILMEZ. due(): son turdan 24 saat gectiyse.
  maintain(opts = {}) { return Maint.run(this, { db: this.db, audit: (...a) => { try { require('../db').audit(...a); } catch (e) {} }, ...opts }); }
  maintenanceDue(nowMs) { return Maint.due(this.store, this.workspace, nowMs); }
  memorySummary(opts = {}) { return Maint.summary(this, { db: this.db, ...opts }); }
  weeklyReport(opts = {}) { return Maint.weeklyReport(this, opts); }
  timeline({ from = '0000', to = '9999', asOf = null } = {}) {
    return { events: this.store.events({ workspace: this.workspace, from, to }), validAt: asOf ? this.recall('', { asOf, includeLegacy: false, limit: 100 }) : null };
  }
  knows({ includeSensitive = false } = {}) {
    const all = this.store.memories({ workspace: this.workspace, statuses: ['active'] });
    const by = {}; for (const m of all) { if (m.sensitivity === 'sensitive' && !includeSensitive) { by._sensitiveHidden = (by._sensitiveHidden || 0) + 1; continue; } (by[m.type] = by[m.type] || []).push({ id: m.id, content: m.content, confidence: m.confidence, userConfirmed: !!m.user_confirmed, source: m.source_kind, sensitivity: m.sensitivity, updated: m.updated }); }
    return { store: this.store.kind, byType: by, legacyCount: this.store.legacyMemories().length };
  }
  boundaries() {
    const all = this.store.memories({ workspace: this.workspace, statuses: null, limit: 5000 }); const c = (f) => all.filter(f).length;
    return { store: this.store.kind, total: all.length, active: c(m => m.status === 'active'), sensitive: c(m => m.sensitivity === 'sensitive'), superseded: c(m => m.status === 'superseded'), stale: c(m => m.status === 'stale'), tombstones: c(m => m.status === 'deleted_tombstone'),
      quarantineHeld: this.store.quarantineList({ workspace: this.workspace }).length, retention: this.store.retention(),
      rules: ['Gizli degerler hafizaya yazilmaz.', 'Hassas ogeler bulut modeline gonderilen baglama girmez.', 'Dis icerik once karantinaya girer; arac/politika/semantik hafiza uretemez.', 'Unutma tombstone birakir; kalici silme iki onay ister.'],
      adapters: Object.fromEntries(Object.entries(adapters).map(([k, a]) => [k, a.status()])) };
  }
  debug(query, { cloud = true } = {}) { const a = this.assemble({ query, cloud }); return { ...a, candidates: this.recall(query).map(m => ({ id: m.id, score: m.score, sensitivity: m.sensitivity, confidence: m.confidence, source: m.source_kind })) }; }
}

ContextualMind.adapters = adapters;
module.exports = ContextualMind;
