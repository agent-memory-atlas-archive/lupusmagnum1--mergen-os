// Mergen OS - Gozden gecirme katmani (review/1): sabah ozeti, onay gruplama, is sonu kanit ozeti, haftalik gozden gecirme,
// icerik performans dongusu. Hepsi SALT-OKUNUR ve LLM'siz: yalniz yerel tablolari okur; hicbir sey calistirmaz, gondermez, onaylamaz, yazmaz.
// Saf hesap islevleri veriyi arguman olarak alir (testler DB'siz calisir); collect() ince bir okuma katmanidir.
// Sayi uydurulmaz: veri yoksa "veri yok" doner. Dis kaynakli metin (gorev, gerekce) gizli deger taramasindan gecer.
'use strict';

const VERSION = 'review/1';
const DAY = 86400000;
const LIMITS = Object.freeze({ groupItems: 20, next: 5, proofGroups: 12, evidence: 12, ideaDelta: 2, minVideos: 3, idleDays: 7, idleDaysWeekly: 15 });

// Is sonu ozetinde "nasil geri alinir" ipucu (arac adina gore; bilinmeyen arac icin ipucu uydurulmaz)
const ROLLBACK = Object.freeze({
  file_write: 'Zaman makinesinden veya git ile önceki sürüme dönün.', file_delete: 'Silinen dosya karantinadan geri alınabilir.',
  mergen_code_apply: 'git revert ile geri alın.', self_merge: 'git revert ile geri alın.', backup_restore: 'Geri yüklemeden önce alınan yedeğe dönün.',
  schedule_create: 'Zamanlamayı silin (schedule_delete).', schedule_delete: 'Zamanlamayı yeniden oluşturun.', constitution_add: 'Kuralı kaldırın (constitution_remove).',
  memory_save: 'Bağlamsal zihin sayfasından "unut".', crm_add: 'CRM kaydını güncelleyin veya kapatın.', revenue_goal_set: 'Hedefi yeniden ayarlayın veya temizleyin.',
  video_studio_render: 'Üretilen dosya yereldir; yayınlanmadıysa silmeniz yeterli.', longform_create: 'Senaryo yereldir; onaylanmadıkça render edilmez.',
});

const redact = s => { try { return require('../core/secret-scanner').redact(String(s == null ? '' : s)); } catch (e) { return '[redacted]'; } };
const tsOf = v => { const t = Date.parse(String(v || '').replace(' ', 'T')); return Number.isFinite(t) ? t : null; };
const median = a => { const s = a.filter(Number.isFinite).slice().sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const dayKey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

// ---------------------------------------------------------------- 2) Onay gruplama
// rows: approvals tablosu satirlari. classify: arac adi -> { grantable, irreversible, reason } (core/standing-approvals).
// Toplu ONAY yalniz geri alinabilir, kalici izne acik araclarda sunulur; guvenlik, birebir onay ve geri alinamaz turler tek tek onaylanir.
// Toplu RED her grupta mumkundur (reddetmek hicbir sey calistirmaz).
function groupApprovals(rows, classify = () => ({ grantable: false, reason: 'UNKNOWN_TOOL' })) {
  const by = new Map();
  for (const r of rows || []) { if (!r || r.status !== 'pending') continue; const k = String(r.tool || ''); if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  const groups = [...by].map(([tool, items]) => {
    let c; try { c = classify(tool) || {}; } catch (e) { c = { grantable: false, reason: 'UNKNOWN_TOOL' }; }
    const batchApprove = c.grantable === true && c.irreversible !== true;
    const why = batchApprove ? 'BATCH_OK' : c.grantable === true ? 'IRREVERSIBLE' : (c.reason || 'UNKNOWN_TOOL');
    const sorted = items.slice().sort((a, b) => (tsOf(a.ts) || 0) - (tsOf(b.ts) || 0));
    return { tool, count: items.length, batchApprove, batchReject: true, why, oldest: sorted[0] ? sorted[0].ts : null,
      items: sorted.slice(0, LIMITS.groupItems).map(r => ({ id: r.id, ts: r.ts, reason: redact(String(r.reason || '').slice(0, 200)) })), more: Math.max(0, items.length - LIMITS.groupItems) };
  }).sort((a, b) => b.count - a.count || (a.tool < b.tool ? -1 : 1));
  return { version: VERSION, pending: groups.reduce((n, g) => n + g.count, 0), groups, readOnly: true };
}

// ---------------------------------------------------------------- 3) Is sonu kanit ozeti
// proofs: [{ id, tool, args, result, ok, origin, shadow, ts }]. Kaynaga (origin) gore gruplar: ne yapildi, kanit kimlikleri, basarisizlar, geri alma ipuclari.
function proofSummary(proofs, { since = null, names = {} } = {}) {
  const from = since instanceof Date ? since.getTime() : null; const by = new Map(); let total = 0, failed = 0;
  for (const p of proofs || []) { if (!p || p.shadow) continue; const t = tsOf(p.ts); if (from != null && (t == null || t < from)) continue;
    const k = String(p.origin || 'agent'); if (!by.has(k)) by.set(k, []); by.get(k).push(p); total++; if (!p.ok) failed++; }
  const groups = [...by].map(([origin, rows]) => {
    const tools = new Map(); for (const r of rows) { const t = tools.get(r.tool) || { tool: r.tool, count: 0, failed: 0 }; t.count++; if (!r.ok) t.failed++; tools.set(r.tool, t); }
    const role = origin.startsWith('crew:') ? origin.slice(5) : null; const hints = [...new Set(rows.map(r => ROLLBACK[r.tool]).filter(Boolean))];
    const sorted = rows.slice().sort((a, b) => (tsOf(b.ts) || 0) - (tsOf(a.ts) || 0));
    return { origin, label: role ? (names[role] || role) : origin, actions: rows.length, failed: rows.filter(r => !r.ok).length, last: sorted[0] ? sorted[0].ts : null,
      tools: [...tools.values()].sort((a, b) => b.count - a.count), evidence: sorted.slice(0, LIMITS.evidence).map(r => r.id),
      unverified: sorted.filter(r => !r.ok).slice(0, LIMITS.evidence).map(r => ({ id: r.id, tool: r.tool, ts: r.ts })), rollback: hints, rollbackKnown: hints.length > 0 };
  }).sort((a, b) => (tsOf(b.last) || 0) - (tsOf(a.last) || 0)).slice(0, LIMITS.proofGroups);
  return { version: VERSION, since: from != null ? new Date(from).toISOString() : null, total, failed, groups, readOnly: true,
    note: total ? '' : 'Bu aralıkta kanıt kaydı yok.' };
}

// ---------------------------------------------------------------- 4) Haftalik gozden gecirme
// d: { crew:[{role,ts}], usage:[{day,provider,model,calls,tin,tout}], approvals:[...], proofs:[...], content:[{status,ts}], schedules:[...] }
function weekly(d, { now = new Date(), cost = rows => ({ usd: null, unpriced: rows }), names = {} } = {}) {
  const end = now.getTime(), a = end - 7 * DAY, b = end - 14 * DAY; const inW = (t, lo, hi) => t != null && t >= lo && t < hi;
  const split = (rows, f) => ({ now: (rows || []).filter(r => inW(f(r), a, end)), prev: (rows || []).filter(r => inW(f(r), b, a)) });
  const crew = split(d.crew, r => tsOf(r.ts)); const byAgent = {}; crew.now.forEach(r => { byAgent[r.role] = (byAgent[r.role] || 0) + 1; });
  const dayT = r => tsOf(String(r.day || '') + 'T12:00:00'); const use = split(d.usage, dayT); const cN = cost(use.now), cP = cost(use.prev);
  const ap = split((d.approvals || []).filter(r => r.status && r.status !== 'pending'), r => tsOf(r.decided_ts || r.ts));
  const waits = ap.now.map(r => { const x = tsOf(r.ts), y = tsOf(r.decided_ts); return x != null && y != null && y >= x ? (y - x) / 60000 : NaN; });
  const pr = split((d.proofs || []).filter(p => !p.shadow), r => tsOf(r.ts)); const ct = split(d.content, r => tsOf(r.ts));
  const idle = (d.schedules || []).filter(s => s.enabled).filter(s => { const lim = (Number(s.every_minutes) >= 10080 ? LIMITS.idleDaysWeekly : LIMITS.idleDays) * DAY; const t = tsOf(s.last_run); return t == null ? (tsOf(s.ts) || 0) < end - lim : t < end - lim; })
    .map(s => ({ id: s.id, name: redact(String(s.name || '').slice(0, 80)), last_run: s.last_run || null }));
  const calls = rows => rows.reduce((n, r) => n + (Number(r.calls) || 0), 0); const count = (rows, st) => rows.filter(r => r.status === st).length;
  const out = { version: VERSION, from: new Date(a).toISOString(), to: new Date(end).toISOString(), readOnly: true,
    team: { tasks: crew.now.length, previous: crew.prev.length, byAgent: Object.entries(byAgent).map(([role, n]) => ({ role, name: names[role] || role, tasks: n })).sort((x, y) => y.tasks - x.tasks) },
    llm: { calls: calls(use.now), previousCalls: calls(use.prev), usd: cN.usd, previousUsd: cP.usd, unpriced: (cN.unpriced || []).length },
    approvals: { decided: ap.now.length, approved: count(ap.now, 'approved') + count(ap.now, 'done'), rejected: count(ap.now, 'rejected'), medianWaitMinutes: (m => (m == null ? null : Math.round(m)))(median(waits)), stillPending: (d.approvals || []).filter(r => r.status === 'pending').length },
    work: { actions: pr.now.length, failed: pr.now.filter(p => !p.ok).length, previous: pr.prev.length },
    content: { created: ct.now.length, previous: ct.prev.length, failed: ct.now.filter(r => /fail|error/i.test(String(r.status))).length },
    idleSchedules: idle.slice(0, 10), idleCount: idle.length };
  const L = [];
  L.push(out.team.tasks ? `Ekip ${out.team.tasks} görev tamamladı (önceki hafta ${out.team.previous}); en çok: ${out.team.byAgent.slice(0, 3).map(x => `${x.name} ${x.tasks}`).join(', ')}.` : 'Ekip bu hafta görev almadı.');
  L.push(out.llm.calls ? `Dil modeli ${out.llm.calls} kez çağrıldı${out.llm.usd != null ? `, tahmini ${out.llm.usd.toFixed(2)} USD` : ''}${out.llm.unpriced ? ` (${out.llm.unpriced} modelin fiyatı girilmemiş; toplamda yok)` : ''}.` : 'Dil modeli kullanım kaydı yok.');
  L.push(out.approvals.decided ? `${out.approvals.decided} onay karara bağlandı (${out.approvals.approved} onay, ${out.approvals.rejected} ret)${out.approvals.medianWaitMinutes != null ? `; ortanca bekleme ${out.approvals.medianWaitMinutes} dk` : ''}.` : 'Bu hafta karara bağlanan onay yok.');
  if (out.approvals.stillPending) L.push(`${out.approvals.stillPending} onay hâlâ bekliyor.`);
  if (out.work.failed) L.push(`${out.work.actions} işlemin ${out.work.failed} tanesi başarısız; kanıt özetine bakın.`);
  if (out.idleCount) L.push(`${out.idleCount} etkin iş akışı uzun süredir çalışmadı.`);
  if (d.memoryReport) {
    out.memory = d.memoryReport;
    if (d.memoryReport.conflicts && d.memoryReport.conflicts.length) {
      L.push(`Hafıza: ${d.memoryReport.conflicts.length} kural çifti çelişiyor görünüyor; Hafıza sayfasından inceleyebilirsiniz.`);
    }
    if (d.memoryReport.staleCandidates && d.memoryReport.staleCandidates.length) {
      L.push(`Hafıza: ${d.memoryReport.staleCandidates.length} kural 3+ aydır kullanılmadı.`);
    }
  }
  out.lines = L; return out;
}

// ---------------------------------------------------------------- 1) Sabah ozeti
// d: { approvals, schedules, crew, content, usage, kill }. Telefon sayfasi ve HUD ayni ozeti gosterir; bildirim GONDERMEZ.
function morning(d, { now = new Date(), cost = rows => ({ usd: null, unpriced: rows }), names = {}, classify } = {}) {
  const end = now.getTime(); const g = groupApprovals(d.approvals, classify); const pend = (d.approvals || []).filter(r => r.status === 'pending');
  const old = pend.filter(r => { const t = tsOf(r.ts); return t != null && t < end - DAY; }).length;
  const next = (d.schedules || []).filter(s => s.enabled && tsOf(s.next_run) != null && tsOf(s.next_run) >= end).sort((x, y) => tsOf(x.next_run) - tsOf(y.next_run)).slice(0, LIMITS.next)
    .map(s => ({ name: redact(String(s.name || '').slice(0, 80)), at: s.next_run }));
  const y0 = end - DAY; const tasks = (d.crew || []).filter(r => { const t = tsOf(r.ts); return t != null && t >= y0; }); const by = {}; tasks.forEach(r => { by[r.role] = (by[r.role] || 0) + 1; });
  const today = dayKey(now), month = today.slice(0, 7); const cT = cost((d.usage || []).filter(r => r.day === today)), cM = cost((d.usage || []).filter(r => String(r.day || '').startsWith(month)));
  const ready = (d.content || []).filter(r => /ready|review/i.test(String(r.status))).length;
  const out = { version: VERSION, date: today, readOnly: true, sends: false, kill: d.kill === true,
    approvals: { pending: pend.length, olderThan24h: old, groups: g.groups.map(x => ({ tool: x.tool, count: x.count })) }, next,
    last24h: { tasks: tasks.length, byAgent: Object.entries(by).map(([role, n]) => ({ role, name: names[role] || role, tasks: n })).sort((x, z) => z.tasks - x.tasks) },
    content: { readyForReview: ready }, spend: { todayUsd: cT.usd, monthUsd: cM.usd, unpriced: (cM.unpriced || []).length } };
  const L = [];
  if (out.kill) L.push('Kill switch açık: hiçbir ajan veya iş akışı çalışmıyor.');
  L.push(pend.length ? `${pend.length} onay bekliyor${old ? ` (${old} tanesi 24 saatten eski)` : ''}: ${out.approvals.groups.slice(0, 3).map(x => `${x.tool} ${x.count}`).join(', ')}.` : 'Bekleyen onay yok.');
  L.push(next.length ? `Sıradaki iş: ${next[0].name} (${String(next[0].at).slice(11, 16)}).` : 'Zamanlanmış iş yok.');
  if (ready) L.push(`${ready} içerik incelemeye hazır.`);
  L.push(tasks.length ? `Son 24 saatte ekip ${tasks.length} görev tamamladı.` : 'Son 24 saatte ekip görev almadı.');
  if (out.spend.monthUsd != null) L.push(`Bu ay tahmini dil modeli harcaması ${out.spend.monthUsd.toFixed(2)} USD.`);
  out.lines = L; return out;
}

// ---------------------------------------------------------------- Gun sonu ozeti
// Bugun ne yapildi, ne onaylandi, ne harcandi, yarin ne var. Sabah ozetiyle ayni veriden; bildirim gondermez.
// back: kac gun oncesi (0 bugun, 1 dun; en cok 14 - toplanan veri 15 gunluk). Canli deneme 2026-11-05: "dunku ozet" verilemiyordu.
// Gecmis gun icin "yarin" listesi bos doner (planli isler bugunden ileriye bakar); bekleyen onaylar o anki durumdur.
const backOf = v => { const s = String(v == null ? '' : v).trim().toLocaleLowerCase('tr'); if (!s || s === 'today' || s === 'bugun' || s === 'bugün') return 0; if (s === 'yesterday' || s === 'dun' || s === 'dün') return 1;
  const n = Math.floor(Number(s)); return Number.isFinite(n) ? clamp(n, 0, 14) : 0; };
function evening(d, { now = new Date(), cost = rows => ({ usd: null, unpriced: rows }), names = {}, back = 0 } = {}) {
  const b = backOf(back), base = new Date(now.getFullYear(), now.getMonth(), now.getDate() - b), s0 = base.getTime();
  const end = b ? new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1).getTime() - 1 : now.getTime(), today = dayKey(base), inDay = t => t != null && t >= s0 && t <= end;
  const W = b === 0 ? 'Bugün' : b === 1 ? 'Dün' : today;
  const tasks = (d.crew || []).filter(r => inDay(tsOf(r.ts))); const by = {}; tasks.forEach(r => { by[r.role] = (by[r.role] || 0) + 1; });
  const dec = (d.approvals || []).filter(r => r.status !== 'pending' && inDay(tsOf(r.decided_ts || r.ts))); const pend = (d.approvals || []).filter(r => r.status === 'pending');
  const pr = (d.proofs || []).filter(p => !p.shadow && inDay(tsOf(p.ts))); const c = cost((d.usage || []).filter(r => r.day === today));
  const tom = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1).getTime(); const next = b ? [] : (d.schedules || []).filter(s => s.enabled && tsOf(s.next_run) != null && tsOf(s.next_run) >= tom && tsOf(s.next_run) < tom + DAY).sort((x, y) => tsOf(x.next_run) - tsOf(y.next_run)).slice(0, LIMITS.next).map(s => ({ name: redact(String(s.name || '').slice(0, 80)), at: s.next_run }));
  const made = (d.content || []).filter(r => inDay(tsOf(r.ts))).length;
  const out = { version: VERSION, date: today, daysAgo: b, readOnly: true, sends: false,
    team: { tasks: tasks.length, byAgent: Object.entries(by).map(([role, n]) => ({ role, name: names[role] || role, tasks: n })).sort((x, y) => y.tasks - x.tasks) },
    approvals: { decided: dec.length, approved: dec.filter(r => r.status === 'approved' || r.status === 'done').length, rejected: dec.filter(r => r.status === 'rejected').length, stillPending: pend.length },
    work: { actions: pr.length, failed: pr.filter(p => !p.ok).length }, content: { created: made }, spend: { todayUsd: c.usd, unpriced: (c.unpriced || []).length }, tomorrow: next };
  const L = [];
  L.push(tasks.length ? `${W} ekip ${tasks.length} görev tamamladı: ${out.team.byAgent.slice(0, 3).map(x => `${x.name} ${x.tasks}`).join(', ')}.` : `${W} ekip görev almadı.`);
  L.push(dec.length ? `${dec.length} onay karara bağlandı (${out.approvals.approved} onay, ${out.approvals.rejected} ret).` : `${W} karara bağlanan onay yok.`);
  if (pend.length) L.push(b ? `Şu an ${pend.length} onay bekliyor.` : `${pend.length} onay yarına kaldı.`);
  if (pr.length) L.push(`${pr.length} işlem kaydedildi${out.work.failed ? `; ${out.work.failed} tanesi başarısız` : ''}.`);
  if (made) L.push(`${made} içerik kaydı oluşturuldu.`);
  if (c.usd != null) L.push(`${b === 0 ? 'Bugünkü' : b === 1 ? 'Dünkü' : today + ' günü'} tahmini dil modeli harcaması ${c.usd.toFixed(2)} USD.`);
  if (!b) L.push(next.length ? `Yarın ilk iş: ${next[0].name} (${String(next[0].at).slice(11, 16)}); toplam ${next.length} iş planlı.` : 'Yarın için planlı iş yok.');
  out.lines = L; return out;
}

// ---------------------------------------------------------------- Onay gecmisi aramasi
// "Gecen hafta neyi onayladim?" rows: approvals. q arac adinda ve gerekcede aranir; status: approved | rejected | pending | all.
function approvalHistory(rows, { q = '', days = 7, status = 'all', now = new Date(), limit = 40 } = {}) {
  const dd = clamp(Math.floor(Number(days)) || 7, 1, 90), from = now.getTime() - dd * DAY; const fold = s => String(s == null ? '' : s).toLowerCase().replace(/\u0307/g, '').replace(/\u0131/g, 'i'); const needle = fold(q).trim().slice(0, 80);
  const want = ['approved', 'rejected', 'pending', 'all'].includes(status) ? status : 'all'; const okSt = s => want === 'all' || (want === 'approved' ? (s === 'approved' || s === 'done') : s === want);
  const hit = (rows || []).filter(r => r && okSt(r.status)).filter(r => { const t = tsOf(r.decided_ts || r.ts); return t != null && t >= from; })
    .filter(r => !needle || fold(r.tool).includes(needle) || fold(r.reason).includes(needle))
    .sort((a, b) => (tsOf(b.decided_ts || b.ts) || 0) - (tsOf(a.decided_ts || a.ts) || 0));
  const lim = clamp(Math.floor(Number(limit)) || 40, 1, 100);
  return { version: VERSION, readOnly: true, q: needle, days: dd, status: want, total: hit.length,
    items: hit.slice(0, lim).map(r => ({ id: r.id, tool: r.tool, status: r.status, asked: r.ts, decided: r.decided_ts || null, reason: redact(String(r.reason || '').slice(0, 200)) })),
    note: hit.length ? '' : 'Bu aralıkta eşleşen onay yok.' };
}

// ---------------------------------------------------------------- 5) Icerik performans dongusu
// videos: [{ content_id, channel, views, likes, comments }]; ideas: [{ id, title, channel, score, status }].
// Kanalin ortanca izlenmesi genel ortancaya gore iyiyse o kanalin yeni fikirleri icin puan artisi ONERIR; hicbir puani degistirmez.
function performance({ videos = [], ideas = [] } = {}) {
  const v = (videos || []).filter(x => x && Number.isFinite(Number(x.views)));
  if (v.length < LIMITS.minVideos) return { version: VERSION, available: false, reason: 'NO_PERFORMANCE_DATA', videos: v.length, need: LIMITS.minVideos, readOnly: true, applied: false,
    note: `Performans verisi yok (${v.length} video; en az ${LIMITS.minVideos} gerekir). YouTube bağlantısı ve yayınlanmış videolar gerekir; sayı uydurulmaz.` };
  const overall = median(v.map(x => Number(x.views))) || 0; const by = new Map(); for (const x of v) { const k = String(x.channel || '-'); if (!by.has(k)) by.set(k, []); by.get(k).push(Number(x.views)); }
  const channels = [...by].map(([channel, arr]) => { const m = median(arr) || 0; const factor = overall > 0 ? m / overall : 1; const reliable = arr.length >= LIMITS.minVideos;
    return { channel, videos: arr.length, medianViews: Math.round(m), factor: +factor.toFixed(2), delta: reliable ? +clamp((factor - 1) * LIMITS.ideaDelta, -LIMITS.ideaDelta, LIMITS.ideaDelta).toFixed(1) : 0, reliable }; }).sort((a, b) => b.medianViews - a.medianViews);
  const dOf = Object.fromEntries(channels.map(c => [c.channel, c.delta]));
  const sug = (ideas || []).filter(i => i && i.status === 'new').map(i => { const delta = dOf[String(i.channel || '-')] || 0, score = Number(i.score) || 0;
    return { id: i.id, title: redact(String(i.title || '').slice(0, 100)), channel: i.channel, score, delta, suggested: +clamp(score + delta, 0, 10).toFixed(1) }; }).filter(i => i.delta !== 0).sort((a, b) => b.suggested - a.suggested);
  return { version: VERSION, available: true, readOnly: true, applied: false, videos: v.length, overallMedianViews: Math.round(overall), channels, ideas: sug,
    note: 'Öneridir; fikir puanları değiştirilmedi. En az ' + LIMITS.minVideos + ' videosu olmayan kanal için ayar önerilmez.' };
}

// ---------------------------------------------------------------- okuma katmani (yalniz SELECT)
function collect() {
  const { db } = require('../core/db'); const q = (sql, ...a) => { try { return db.prepare(sql).all(...a); } catch (e) { return []; } };
  let names = {}; try { const S = require('../crew').SPECIALISTS; names = Object.fromEntries(Object.entries(S).map(([k, v]) => [k, String(v.name).split(' · ')[0]])); } catch (e) {}
  let kill = false; try { kill = require('../core/guard').killed() === true; } catch (e) {}
  return { names, kill,
    approvals: q("SELECT id, tool, reason, status, ts, decided_ts FROM approvals WHERE status='pending' OR ts >= datetime('now','localtime','-15 day')"),
    schedules: q('SELECT id, name, every_minutes, daily_at, enabled, last_run, next_run, ts FROM schedules'),
    crew: q("SELECT action, ts FROM audit WHERE action LIKE 'crew:%' AND ts >= datetime('now','localtime','-15 day')").map(r => ({ role: String(r.action).slice(5), ts: r.ts })),
    usage: q("SELECT day, provider, model, calls, tin, tout FROM llm_usage WHERE day >= date('now','localtime','-40 day')"),
    proofs: q("SELECT id, tool, ok, origin, shadow, ts FROM proofs WHERE ts >= datetime('now','localtime','-15 day')"),
    content: q("SELECT id, status, channel, ts FROM content WHERE ts >= datetime('now','localtime','-15 day') OR status LIKE '%ready%' OR status LIKE '%review%'"),
    videos: q('SELECT content_id, channel, views, likes, comments FROM video_perf'), ideas: q('SELECT id, title, channel, score, status FROM longform_ideas') };
}
const priced = () => { try { const P = require('../core/llm-prices'); return rows => P.cost(rows); } catch (e) { return rows => ({ usd: null, unpriced: rows }); } };
const classifier = () => { try { const S = require('../core/standing-approvals'); return n => S.classify(n); } catch (e) { return () => ({ grantable: false, reason: 'UNKNOWN_TOOL' }); } };

const now = {
  morning: (o = {}) => { const d = collect(); return morning(d, { now: o.now || new Date(), cost: priced(), names: d.names, classify: classifier() }); },
  weekly: (o = {}) => {
    const d = collect();
    if (o.mind) {
      try {
        d.memoryReport = require('../core/contextual-mind/memory-maintenance').weeklyReport(o.mind, { nowMs: (o.now || new Date()).getTime() });
      } catch (e) {}
    }
    return weekly(d, { now: o.now || new Date(), cost: priced(), names: d.names });
  },
  proofs: (o = {}) => { const d = collect(); const days = clamp(Math.floor(Number(o.days)) || 1, 1, 14); return proofSummary(d.proofs, { since: new Date((o.now || new Date()).getTime() - days * DAY), names: d.names }); },
  groups: () => groupApprovals(collect().approvals, classifier()),
  evening: (o = {}) => { const d = collect(); return evening(d, { now: o.now || new Date(), cost: priced(), names: d.names, back: o.day }); },
  history: (o = {}) => { const { db } = require('../core/db'); let rows = []; try { rows = db.prepare("SELECT id, tool, reason, status, ts, decided_ts FROM approvals WHERE ts >= datetime('now','localtime','-91 day') ORDER BY id DESC LIMIT 2000").all(); } catch (e) { rows = []; } return approvalHistory(rows, { q: o.q, days: o.days, status: o.status, now: o.now || new Date() }); },
  performance: () => { const d = collect(); return performance({ videos: d.videos, ideas: d.ideas }); },
};

const TOOLS = [
  { name: 'morning_digest', risk: 'read', description: 'Sabah ozeti: bekleyen onaylar (araca gore gruplu), siradaki isler, son 24 saatte ekibin tamamladigi gorevler, incelemeye hazir icerik, tahmini harcama. Yalniz yerel veriden; hicbir sey gondermez veya calistirmaz. Kullanici "bugun ne var", "sabah ozeti" derse kullan.', parameters: { type: 'object', properties: {} }, run: () => { const r = now.morning(); return { date: r.date, summary: r.lines, approvals: r.approvals, next: r.next }; } },
  { name: 'weekly_review', risk: 'read', description: 'Haftalik gozden gecirme: hangi uzman kac gorev yapti, dil modeli cagri ve tahmini harcama, onay sayilari ve bekleme suresi, basarisiz islemler, uzun suredir calismayan is akislari. Onceki haftayla karsilastirir. Salt-okunur.', parameters: { type: 'object', properties: {} }, run: () => { const r = now.weekly(); return { from: r.from, to: r.to, summary: r.lines, team: r.team, llm: r.llm, approvals: r.approvals, idleSchedules: r.idleSchedules }; } },
  { name: 'work_summary', risk: 'read', description: 'Is sonu kanit ozeti: son N gunde (varsayilan 1, en cok 14) kim ne yapti, kanit kayit numaralari, basarisiz islemler ve bilinen geri alma yollari. Bilinmeyen arac icin geri alma yolu uydurulmaz. Salt-okunur.', parameters: { type: 'object', properties: { days: { type: 'integer', description: '1-14' } } }, run: a => { const r = now.proofs({ days: a && a.days }); return { since: r.since, total: r.total, failed: r.failed, groups: r.groups.map(g => ({ who: g.label, actions: g.actions, failed: g.failed, tools: g.tools, evidence: g.evidence, rollback: g.rollback })), note: r.note }; } },
  { name: 'evening_digest', risk: 'read', description: 'Gun sonu ozeti: o gun ekibin tamamladigi gorevler, karara baglanan ve bekleyen onaylar, kaydedilen islemler, tahmini harcama ve (bugun icin) yarinki planli isler. day: today (varsayilan) | yesterday | 0-14 gun once ("dunku ozet" -> yesterday). Salt-okunur; hicbir sey gondermez.', parameters: { type: 'object', properties: { day: { type: 'string', description: 'today | yesterday | kac gun once (0-14)' } } }, run: (a = {}) => { const r = now.evening({ day: a && a.day }); return { date: r.date, daysAgo: r.daysAgo, summary: r.lines, tomorrow: r.tomorrow }; } },
  { name: 'approval_history', risk: 'read', description: 'Onay gecmisinde arama: "gecen hafta neyi onayladim", "dosya yazma onaylari" gibi sorular icin. q arac adinda ve gerekcede aranir; days 1-90 (varsayilan 7); status approved | rejected | pending | all. Salt-okunur.', parameters: { type: 'object', properties: { q: { type: 'string' }, days: { type: 'integer' }, status: { type: 'string', enum: ['approved', 'rejected', 'pending', 'all'] } } }, run: a => now.history(a || {}) },
  { name: 'idea_performance', risk: 'read', description: 'Icerik performans dongusu: yayinlanan videolarin izlenmesine gore kanal bazinda yeni fikirler icin puan ayari ONERIR. Hicbir puani degistirmez; performans verisi yoksa bunu soyler, sayi uydurmaz.', parameters: { type: 'object', properties: {} }, run: () => now.performance() },
];

module.exports = { VERSION, LIMITS, ROLLBACK, groupApprovals, proofSummary, weekly, morning, evening, approvalHistory, performance, collect, now, TOOLS };
