// Contextual Mind - politika: hafiza turleri, durumlar, kaynak kurallari, hassasiyet ve bulut sinirlari.
const TYPES = ['working', 'episodic', 'semantic', 'procedural', 'project', 'connector', 'quarantine'];
const STATUSES = ['active', 'superseded', 'stale', 'quarantined', 'deleted_tombstone'];
const SOURCE_KINDS = ['user', 'user_confirmed', 'model', 'tool', 'external', 'legacy'];
const EXTERNAL_SOURCES = ['external', 'web', 'pdf', 'email', 'clipboard', 'mcp', 'connector'];
// Varsayilan saklama (gun; null = suresiz). Sure dolunca "stale" olur, SILINMEZ.
const RETENTION_DEFAULTS = { working: 1, episodic: 180, semantic: null, procedural: null, project: 365, connector: 90, quarantine: 30 };

// Hassas veri siniflari: bulut baglamina girmez
// Kelime BASI Unicode-farkinda sinirla eslesir; Turkce ekler (tedavisi, ilacini, adresim) kabul edilir
const W = s => new RegExp(`(?<![\\p{L}\\d])(?:${s})`, 'iu');
const SENSITIVE = [
  { id: 'health', rx: W('teşhis|teshis|hastalık|hastalik|ilaç|ilac|tedavi|diagnos|medication|therapy|psikiyatr|depresyon') },
  { id: 'finance-personal', rx: W('maaş|maas|borç|borc|kredi kartı|kredi karti|banka hesab|salary|debt|bank account|iban') },
  { id: 'identity', rx: /(?<![\p{L}\d])(tc kimlik|kimlik no|pasaport|passport|ehliyet|ssn|social security)|(?<!\d)\d{11}(?!\d)/iu },
  { id: 'contact', rx: /\b[\w.+-]+@[\w-]+\.[\w.]+\b|\+?\d[\d\s-]{9,}\d/ },
  { id: 'address', rx: W('adres|address|mahalle|sokak|cadde|apt\\.|daire') },
  { id: 'family-private', rx: /(?<![\p{L}])(eşim|esim|karım|karim|kocam|çocuğum|cocugum|annem|babam).{0,40}(hasta|sorun|kavga|boşan|bosan)/iu },
];
function classify(text, declared) {
  if (declared === 'sensitive' || declared === 'public') return declared;
  const s = String(text || ''); const hits = SENSITIVE.filter(c => c.rx.test(s)).map(c => c.id);
  return hits.length ? 'sensitive' : 'internal';
}
function sensitiveReasons(text) { return SENSITIVE.filter(c => c.rx.test(String(text || ''))).map(c => c.id); }

// Yazma karari: { allow, route: 'memory'|'quarantine', reason }
function writeDecision({ type, sourceKind }) {
  if (!TYPES.includes(type)) return { allow: false, reason: 'Bilinmeyen hafiza turu: ' + type };
  if (EXTERNAL_SOURCES.includes(sourceKind)) return { allow: true, route: 'quarantine', reason: 'Dis icerik once karantinaya gider.' };
  if (!SOURCE_KINDS.includes(sourceKind)) return { allow: false, reason: 'Bilinmeyen kaynak: ' + sourceKind };
  if (type === 'quarantine') return { allow: false, reason: 'Karantina kaydi yalnizca karantina modulunden olusur.' };
  return { allow: true, route: 'memory' };
}
// Guven: kullanici onayi > kullanici beyani > arac > model cikarimi > dis kaynak
const BASE_CONFIDENCE = { user_confirmed: 1.0, user: 0.85, tool: 0.7, legacy: 0.6, model: 0.5, external: 0.3 };

module.exports = { TYPES, STATUSES, SOURCE_KINDS, EXTERNAL_SOURCES, RETENTION_DEFAULTS, classify, sensitiveReasons, writeDecision, BASE_CONFIDENCE };
