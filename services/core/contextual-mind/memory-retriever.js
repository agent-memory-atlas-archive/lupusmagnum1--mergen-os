// Contextual Mind - getirme. Anahtar kelime ortusmesi + guven + yakinlik. Varsayilan: yalnizca "active".
// asOf verilirse tarihsel gorunum: o anda gecerli olanlar (superseded dahil, tombstone haric).
const { inspect } = require('./memory-redaction');
const fold = s => String(s || '').toLowerCase().replace(/[çğıöşü]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' }[c])).normalize('NFKD').replace(/[^\w\s]/g, ' ');
const tokens = s => [...new Set(fold(s).split(/\s+/).filter(w => w.length > 2))];

// Kavramsal/esanlamli sorgu genisletme kumeleri (E5 — yerel dosya ve hafiza aramalari ortak kullanir)
const CONCEPT_GROUPS = Object.freeze([
  ['fatura', 'invoice', 'odeme', 'tahsilat', 'makbuz', 'receipt', 'billing', 'vade', 'pesinat'],
  ['toplanti', 'meeting', 'gorusme', 'tutanak', 'randevu', 'agenda', 'gundem'],
  ['sozlesme', 'kontrat', 'contract', 'anlasma', 'protokol', 'mutabakat', 'teklif'],
  ['maas', 'gelir', 'ciro', 'revenue', 'kazanc', 'kar', 'ihracat', 'butce', 'maliyet'],
  ['hata', 'bug', 'error', 'sorun', 'ariza', 'crash', 'issue', 'problem'],
  ['gorev', 'task', 'todo', 'yapilacak', 'aksiyon', 'hedef'],
  ['rapor', 'analiz', 'ozet', 'report', 'summary', 'tablo', 'istatistik'],
]);

function expandTokens(words) {
  const base = Array.isArray(words) ? words : tokens(words);
  const syn = new Set();
  for (const w of base) {
    for (const g of CONCEPT_GROUPS) {
      if (g.some(x => x === w || (w.length >= 4 && (x.startsWith(w) || w.startsWith(x))))) {
        for (const x of g) if (!base.includes(x)) syn.add(x);
      }
    }
  }
  return { base, synonyms: [...syn], all: [...new Set([...base, ...syn])] };
}

function score(qTok, m) {
  const t = tokens(m.content + ' ' + (m.tags || '') + ' ' + (m.key || '')); if (!qTok.length) return 0.1 + (m.confidence || 0) * 0.2;
  // Turkce ekler icin onek eslesmesi (adim ~ adi, projeler ~ proje); en az 3 harf ortak
  const match = w => t.some(x => x === w || (Math.min(x.length, w.length) >= 3 && (x.startsWith(w) || w.startsWith(x))));
  let hit = qTok.filter(match).length;
  let weight = 1;
  if (!hit) {
    const syn = expandTokens(qTok).synonyms;
    hit = syn.filter(match).length;
    weight = 0.55;
  }
  if (!hit) return 0;
  const ageDays = (Date.now() - Date.parse(String(m.updated || m.created || '').replace(' ', 'T'))) / 864e5;
  return (hit / qTok.length) * weight + (m.confidence || 0) * 0.3 + (m.user_confirmed ? 0.3 : 0) + (isFinite(ageDays) ? Math.max(0, 0.1 - ageDays / 3650) : 0);
}

function retrieve(store, { query = '', workspace = 'personal', types = null, asOf = null, includeLegacy = true, limit = 30 } = {}) {
  const qTok = tokens(query);
  let rows = asOf
    ? store.memories({ workspace, statuses: ['active', 'superseded', 'stale'], types }).filter(m => String(m.valid_from || m.created) <= asOf && (!m.valid_to || m.valid_to > asOf) && String(m.created) <= asOf)
    : store.memories({ workspace, statuses: ['active'], types });
  rows = rows.map(m => ({ ...m, _score: score(qTok, m) }));
  if (includeLegacy && !asOf && workspace === 'personal') {
    for (const l of store.legacyMemories()) { const r = inspect(l.text); rows.push({ id: 'L' + l.id, legacy: true, type: 'semantic', status: 'active', content: r.redacted, tags: l.tags, created: l.ts, sensitivity: r.blocked ? 'secret' : 'internal', source_kind: 'legacy', confidence: 0.6, user_confirmed: 0, _score: score(qTok, { content: l.text, tags: l.tags, confidence: 0.6, created: l.ts }) }); }
  }
  return rows.filter(m => m._score > 0).sort((a, b) => b._score - a._score).slice(0, limit);
}
module.exports = { retrieve, tokens, fold, expandTokens, CONCEPT_GROUPS };
