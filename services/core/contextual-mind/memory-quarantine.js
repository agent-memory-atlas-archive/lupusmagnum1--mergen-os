// Contextual Mind - karantina. Dis icerik (web/PDF/e-posta/pano/MCP/baglayici) burada bekler.
// Karantinadaki icerik: arac cagrisi yetkilendiremez, politika degistiremez, kalici semantik hafiza OLUSTURAMAZ.
// Kullanici serbest birakirsa yalnizca "episodic" (dusuk guvenli, external kaynakli) hafiza olur; semantik yukseltme ayrica onay ister.
const FW = require('../injection-firewall');
const { inspect } = require('./memory-redaction');

class Quarantine {
  constructor(store, { onFinding } = {}) { this.store = store; this.onFinding = onFinding || (() => {}); }
  hold({ content, sourceKind = 'external', sourceRef = '', workspace = 'personal' }) {
    const red = inspect(content); const fw = FW.analyze(content, sourceKind);
    if (red.blocked) this.onFinding({ kind: 'secret-in-external', source: sourceKind, rule: red.findings.map(f => f.rule).join(','), severity: 'high' });
    const id = this.store.quarantineAdd({ workspace, source_kind: sourceKind, source_ref: String(sourceRef).slice(0, 300), content: FW.sanitize(red.redacted).slice(0, 8000), verdict: fw.verdict, signals: fw.hits.join(',') });
    this.store.event(null, workspace, 'quarantine:hold', `#${id} ${sourceKind} karar=${fw.verdict}`);
    return { id, verdict: fw.verdict, signals: fw.hits, canTriggerTools: false, canChangePolicy: false, canCreateSemantic: false };
  }
  // Yalnizca kullanici (HUD) cagirir. Injection kararli icerik serbest birakilamaz.
  release(id, { workspace = 'personal' } = {}) {
    const q = this.store.quarantineGet(id); if (!q || q.status !== 'held') throw new Error('Karantina kaydi yok veya zaten islenmis.');
    if (q.verdict === 'quarantine') throw new Error('Bu icerikte injection sinyali var; serbest birakilamaz (yalnizca reddedilebilir).');
    const mid = this.store.insertMemory({ workspace, type: 'episodic', status: 'active', content: q.content.slice(0, 2000), sensitivity: 'internal', source_kind: 'external', source_ref: q.source_ref, confidence: 0.3 });
    this.store.quarantineUpdate(id, { status: 'released', released_memory_id: mid }); this.store.event(mid, workspace, 'quarantine:release', `#${id} -> hafiza #${mid} (episodic)`);
    return { memoryId: mid, type: 'episodic' };
  }
  reject(id, { workspace = 'personal' } = {}) {
    const q = this.store.quarantineGet(id); if (!q || q.status !== 'held') throw new Error('Karantina kaydi yok veya zaten islenmis.');
    this.store.quarantineUpdate(id, { status: 'rejected' }); this.store.event(null, workspace, 'quarantine:reject', '#' + id); return { ok: true };
  }
  list(opts) { return this.store.quarantineList(opts); }
}
module.exports = Quarantine;
