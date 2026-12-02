// Contextual Mind - hafiza bakimi (kullanici karari 2026-11-05, Mercury 2-1): tur + guven/onem, birlestirme, eskiyen duser, /hafiza.
// SILMEZ: birlesen kayit 'superseded' (superseded_by = kalan), eskiyen 'stale' olur; eski tablo (memories) satirlari 'unutuldu,birlesti' etiketlenir.
// LLM yok; yerel token benzerligi. Kullanici onayli kayit eskitilmez, birlesmede onayli olan kalir.
const { tokens, fold } = require('./memory-retriever');
const { now } = require('./sqlite-context-store');

const MERGE_SIM = 0.85;          // token Jaccard esigi (ayni tur, ayni hassasiyet)
const DECAY_DAYS = 120;          // bu kadar gun ne guncellenen ne kullanilan model/arac cikarimi eskir
const DECAY_MAX_USE = 3;         // 3 ve ustu kullanilan kayit eskitilmez
const DAY_MS = 864e5;
const TYPE_WEIGHT = { procedural: 0.25, semantic: 0.2, project: 0.15, connector: 0.1, episodic: 0.05, working: 0 };

// Onem 0..1: kullanici onayi + tur + kullanim + guven. Saklanmaz, her seferinde hesaplanir.
function importance(m) {
  const v = (m.user_confirmed ? 0.35 : 0) + (TYPE_WEIGHT[m.type] || 0) + Math.min(Number(m.use_count) || 0, 10) / 10 * 0.25 + (Number(m.confidence) || 0) * 0.15;
  return +Math.min(1, v).toFixed(2);
}
function jaccard(a, b) { if (!a.length || !b.length) return 0; const B = new Set(b); const i = a.filter(x => B.has(x)).length; return i / (a.length + b.length - i); }
const stamp = ms => { const d = new Date(ms); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
// Birlesmede kalan: onayli > guvenli > cok kullanilan > yeni
const better = (a, b) => (b.user_confirmed - a.user_confirmed) || ((b.confidence || 0) - (a.confidence || 0)) || ((b.use_count || 0) - (a.use_count || 0)) || (b.id - a.id);

function mergeDuplicates(store, workspace) {
  const rows = store.memories({ workspace, statuses: ['active'], limit: 2000 }).map(m => ({ ...m, _t: tokens(m.content) })).filter(m => m._t.length >= 3);
  const gone = new Set(), merged = [];
  for (let i = 0; i < rows.length; i++) { const a = rows[i]; if (gone.has(a.id)) continue;
    for (let j = i + 1; j < rows.length; j++) { const b = rows[j]; if (gone.has(b.id) || a.type !== b.type || a.sensitivity !== b.sensitivity || (a.key && b.key && a.key !== b.key)) continue;
      if (jaccard(a._t, b._t) < MERGE_SIM) continue;
      const [keep, drop] = [a, b].sort(better); gone.add(drop.id);
      store.updateMemory(drop.id, { status: 'superseded', superseded_by: keep.id, valid_to: now() });
      if (drop.use_count) store.touch([keep.id], drop.use_count);
      store.event(drop.id, workspace, 'memory:merged', `-> #${keep.id}`); merged.push({ id: drop.id, into: keep.id });
      if (drop.id === a.id) break; } }
  return merged;
}

function decay(store, workspace, nowMs) {
  const cut = stamp(nowMs - DECAY_DAYS * DAY_MS); const out = [];
  for (const m of store.memories({ workspace, statuses: ['active'], limit: 2000 })) {
    if (m.user_confirmed || !['model', 'tool'].includes(m.source_kind) || (m.use_count || 0) >= DECAY_MAX_USE) continue;
    const seen = [m.last_used, m.updated, m.created].filter(Boolean).sort().pop();
    if (seen && seen < cut) { store.updateMemory(m.id, { status: 'stale' }); store.event(m.id, workspace, 'memory:stale', `${DECAY_DAYS} gun kullanilmadi`); out.push(m.id); } }
  return out;
}

// Eski tablo: birebir ayni metnin (harf/bosluk farki yok sayilir) yalniz en yenisi kalir. Ret kurallari talimatta zaten tekillesir, dokunulmaz.
function mergeLegacy(db, audit) {
  if (!db) return [];
  let rows; try { rows = db.prepare("SELECT id, text, tags FROM memories WHERE tags NOT LIKE '%unutuldu%' AND tags NOT LIKE '%red%' ORDER BY id DESC").all(); } catch (e) { return []; }
  const seen = new Map(), out = [];
  for (const r of rows) { const k = fold(r.text).replace(/\s+/g, ' ').trim(); if (!k) continue;
    if (!seen.has(k)) { seen.set(k, r.id); continue; }
    db.prepare("UPDATE memories SET tags = trim(coalesce(tags,'') || ',unutuldu,birlesti', ',') WHERE id=?").run(r.id);
    try { audit && audit('system', 'memory:merge-legacy', `#${r.id} -> #${seen.get(k)}`); } catch (e) {}
    out.push({ id: 'L' + r.id, into: 'L' + seen.get(k) }); }
  return out;
}

function lastRun(store, workspace) { const e = store.events({ workspace, limit: 500 }).find(x => x.event === 'memory:maintenance'); return e ? e.ts : null; }
function due(store, workspace, nowMs = Date.now()) { const l = lastRun(store, workspace); return !l || nowMs - Date.parse(l.replace(' ', 'T')) >= DAY_MS; }

// Tam tur: saklama (tur suresi) + birlestirme + eskime (+ eski tablo tekillestirme). Sonuc olaya yazilir.
function run(mind, { db = null, audit = null, nowMs = Date.now() } = {}) {
  const { store, workspace } = mind;
  const retention = mind.applyRetention().staled;
  const merged = mergeDuplicates(store, workspace);
  const staled = decay(store, workspace, nowMs);
  const legacy = store.kind === 'sqlite' ? mergeLegacy(db, audit) : [];
  const r = { retention, merged: merged.length, staled: staled.length, legacyMerged: legacy.length, details: { merged, staled, legacy } };
  store.event(null, workspace, 'memory:maintenance', `saklama ${retention}, birlesen ${merged.length}, eskiyen ${staled.length}, eski tablo ${legacy.length}`);
  return r;
}

const TYPE_TR = { semantic: 'bilgi', procedural: 'nasıl', project: 'proje', episodic: 'olay', connector: 'bağlantı', working: 'geçici' };
// /hafiza ozeti: sayilar + en onemli kayitlar. Hassas kayit icerigi yazilmaz (uzak oturum/bulut).
function summary(mind, { db = null, top = 8 } = {}) {
  const all = mind.store.memories({ workspace: mind.workspace, statuses: null, limit: 5000 });
  const act = all.filter(m => m.status === 'active'); const by = {};
  for (const m of act) by[m.type] = (by[m.type] || 0) + 1;
  const cnt = s => all.filter(m => m.status === s).length;
  let legacy = null; if (db) { try { legacy = db.prepare("SELECT count(*) n, sum(tags LIKE '%red%') red FROM memories WHERE tags NOT LIKE '%unutuldu%'").get(); } catch (e) {} }
  const items = act.map(m => ({ ...m, _i: importance(m) })).sort((a, b) => b._i - a._i).slice(0, top);
  const lines = [`Hafıza: ${act.length} etkin (${Object.entries(by).map(([t, n]) => `${TYPE_TR[t] || t} ${n}`).join(', ') || 'yok'}); birleşmiş ${cnt('superseded')}, eskimiş ${cnt('stale')}, unutulmuş ${cnt('deleted_tombstone')}.`];
  if (legacy) lines.push(`Eski kayıtlar: ${legacy.n} etkin (${legacy.red || 0} ret kuralı).`);
  const l = lastRun(mind.store, mind.workspace); lines.push(`Son bakım: ${l || 'henüz yapılmadı'}.`);
  if (items.length) { lines.push('En önemliler:'); for (const m of items) lines.push(`#${m.id} [${TYPE_TR[m.type] || m.type}, güven ${Math.round((m.confidence || 0) * 100)}%, önem ${Math.round(m._i * 100)}%${m.user_confirmed ? ', onaylı' : ''}] ${m.sensitivity === 'sensitive' ? '(hassas kayıt; yalnız yerel Hafıza sayfasında)' : String(m.content).replace(/\s+/g, ' ').slice(0, 110)}`); }
  lines.push('Komutlar: /hafıza bakım · /hafıza unut <no> · ayrıntı: Hafıza sayfası (/mind).');
  return lines.join('\n');
}

// Sohbet komutu: /hafiza, /hafiza bakim, /hafiza unut <no>. Baska metin null.
function parseCommand(text) {
  const m = /^\s*\/haf[ıi]za(?:\s+([\s\S]*))?$/i.exec(String(text || '')); if (!m) return null;
  const rest = (m[1] || '').trim(); const f = fold(rest);
  if (!rest) return { cmd: 'summary' };
  if (/^bakim\b/.test(f)) return { cmd: 'maintain' };
  const u = /^unut\s+#?(\d+)\s*$/.exec(f); if (u) return { cmd: 'forget', id: Number(u[1]) };
  return { cmd: 'help' };
}

// Haftalik hafiza temizligi raporu: salt-okunur, LLM'siz, DB degistirmez (kullanici karari 2026-11-15).
// (a) olasi celiskiler: ayni konuda zit anlamli kural ciftleri (olumsuzluk ekleri "yapma/asla/her zaman" vb. ortusme + zit kutup).
// (b) eskiyen kurallar: 90+ gun dokunulmayan ve kullanici ONAYLAMAMIS cikarimlar. Onayli kayit ASLA silme onerisine girmez.
// (c) yeni eskitilenler ozeti (decay sonucu).
function weeklyReport(mind, { nowMs = Date.now() } = {}) {
  if (!mind || !mind.store || typeof mind.store.memories !== 'function') {
    return { at: new Date(nowMs).toISOString(), conflicts: [], staleCandidates: [], recentDecayed: 0, summary: 'Hafıza bulunamadı.', readOnly: true };
  }
  const allMem = mind.store.memories({ workspace: mind.workspace, statuses: null, limit: 5000 }) || [];
  const active = allMem.filter(m => m.status === 'active');
  const redact = (() => { try { return require('../secret-scanner').redact; } catch (e) { return s => s; } })();
  const excerpt = m => m.sensitivity === 'sensitive' ? `(hassas kayıt #${m.id})` : redact(String(m.content || '')).replace(/\s+/g, ' ').slice(0, 80);

  const NEG_TOKENS = new Set(['yapma', 'yapmasin', 'etme', 'etmesin', 'asla', 'istemiyor', 'istemez', 'kullanma', 'kullanmasin', 'reddet', 'hayir', 'olmasin', 'acma', 'kapat', 'kapali', 'yasak', 'dont', 'never', 'avoid', 'stop', 'refuse', 'reject', 'disable', 'off']);
  const POS_TOKENS = new Set(['yap', 'yapsin', 'et', 'etsin', 'her', 'zaman', 'istiyor', 'ister', 'kullan', 'kullansin', 'kabul', 'evet', 'olsun', 'ac', 'acik', 'tercih', 'ediyor', 'always', 'prefer', 'use', 'allow', 'enable', 'on']);
  const STOP = new Set(['kullanici', 'icin', 'olan', 'veya', 'bunu', 'biri', 'gibi', 'kadar', 'daha', 'the', 'and', 'for', 'with']);

  const getPolarity = toks => {
    let pos = 0, neg = 0;
    for (const w of toks) {
      if (NEG_TOKENS.has(w)) neg++;
      if (POS_TOKENS.has(w)) pos++;
    }
    if (neg > 0 && pos === 0) return -1;
    if (pos > 0 && neg === 0) return 1;
    if (neg > pos) return -1;
    if (pos > neg) return 1;
    return 0;
  };

  const stemMatch = (a, b) => a === b || (a.length >= 5 && b.length >= 5 && (a.startsWith(b.slice(0, 5)) || b.startsWith(a.slice(0, 5))));

  // (a) Heuristic celiski tespiti
  const conflicts = [];
  const candidates = active.filter(m => ['procedural', 'semantic', 'project'].includes(m.type) && m.content);
  const parsed = candidates.map(m => {
    const raw = tokens(m.content);
    const pol = getPolarity(raw);
    const sub = raw.filter(w => !NEG_TOKENS.has(w) && !POS_TOKENS.has(w) && !STOP.has(w) && w.length >= 3);
    return { m, pol, sub };
  });

  for (let i = 0; i < parsed.length; i++) {
    for (let j = i + 1; j < parsed.length; j++) {
      const a = parsed[i], b = parsed[j];
      if (a.pol === 0 || b.pol === 0 || a.pol === b.pol) continue;
      let sharedCount = 0;
      for (const sa of a.sub) {
        if (b.sub.some(sb => stemMatch(sa, sb))) sharedCount++;
      }
      const sim = jaccard(a.sub, b.sub);
      const isKeyMatch = a.m.key && b.m.key && a.m.key === b.m.key;
      if (isKeyMatch || sharedCount >= 2 || (sharedCount >= 1 && (sim >= 0.25 || a.sub.length <= 2))) {
        conflicts.push({
          status: 'possible_conflict',
          a: { id: a.m.id, type: a.m.type, userConfirmed: !!a.m.user_confirmed, summary: excerpt(a.m) },
          b: { id: b.m.id, type: b.m.type, userConfirmed: !!b.m.user_confirmed, summary: excerpt(b.m) },
          question: (a.m.user_confirmed && b.m.user_confirmed)
            ? `İki onaylı kural çelişiyor: #${a.m.id} ile #${b.m.id} arasında hangisi geçerli?`
            : a.m.user_confirmed
            ? `#${a.m.id} onaylı kuralınızla çelişen #${b.m.id} kaldırılabilir mi?`
            : b.m.user_confirmed
            ? `#${b.m.id} onaylı kuralınızla çelişen #${a.m.id} kaldırılabilir mi?`
            : `İki kural çelişiyor görünüyor: #${a.m.id} mi, #${b.m.id} mi geçerli?`,
        });
      }
    }
  }

  // (b) Eskiyen kurallar (90+ gun kullanilmayan, kullanici ONAYLAMAMIS olanlar)
  const STALE_AGE_MS = 90 * DAY_MS;
  const staleCandidates = [];
  for (const m of active) {
    if (m.user_confirmed) continue;
    const lastSeen = [m.last_used, m.updated, m.created].filter(Boolean).sort().pop();
    const ageMs = lastSeen ? nowMs - Date.parse(lastSeen.replace(' ', 'T')) : 0;
    if (ageMs >= STALE_AGE_MS && (m.use_count || 0) <= 2) {
      staleCandidates.push({
        id: m.id,
        type: m.type,
        summary: excerpt(m),
        unusedDays: Math.floor(ageMs / DAY_MS),
        useCount: m.use_count || 0,
      });
    }
  }

  // (c) Yeni eskitilenler ozeti
  const recentDecayed = allMem.filter(m => m.status === 'stale' && (nowMs - Date.parse((m.updated || m.created || '').replace(' ', 'T'))) <= 7 * DAY_MS).length;

  const parts = [];
  if (conflicts.length > 0) parts.push(`${conflicts.length} kural çifti çelişiyor`);
  if (staleCandidates.length > 0) parts.push(`${staleCandidates.length} kural 3+ aydır kullanılmıyor`);
  if (recentDecayed > 0) parts.push(`${recentDecayed} yeni eskitilen kural`);
  const summaryText = parts.length > 0 ? parts.join(', ') : 'Hafızada çelişen veya eskiyen kural bulunamadı.';

  return {
    at: new Date(nowMs).toISOString(),
    conflicts,
    staleCandidates,
    recentDecayed,
    summary: summaryText,
    readOnly: true,
  };
}

module.exports = { importance, jaccard, mergeDuplicates, decay, mergeLegacy, run, due, lastRun, summary, parseCommand, weeklyReport, MERGE_SIM, DECAY_DAYS, DECAY_MAX_USE };
