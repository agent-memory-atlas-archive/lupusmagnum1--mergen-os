// Mergen OS - Gunluk makbuz, tek adimda geri alma ve onaylardan ogrenme (receipt/1). Kullanici karari 2026-10-11.
// - Makbuz: Mergen'in o gun yaptiklari (kanit kayitlari), verilen kararlar, model kullanimi ve "bilgisayarimdan ne cikti" dokumu. SALT-OKUNUR, LLM'siz.
// - Geri alma gunlugu: yalniz tersi BILINEN ve guvenli olan gunluk islemler (hatirlatici, not, yapilacak). Baska islerde
//   kanit kaydindaki geri alma ipucu gosterilir; uydurma "geri alindi" denmez.
// - Onaylardan ogrenme: son 30 gunun kararlarindan iki tur oneri cikar: hep onaylanan arac icin kalici izin, tekrar reddedilen is icin kural. Oneri
//   yalniz GOSTERILIR; kalici izin ve kural kullanicinin kendi onayiyla (mevcut izin sayfasi / onay kuyrugu) eklenir.
'use strict';
const VERSION = 'receipt/1';
const KEY_UNDO = 'undoJournal';
const LIMITS = Object.freeze({ journal: 40, undoHours: 24, learnDays: 30, approveMin: 5, rejectMin: 3, nudgeDays: 14, nudgeMin: 3 });
const KEY_NUDGE = 'grantNudges';
const pad = n => String(n).padStart(2, '0');
const dayOf = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const fail = code => Object.assign(new Error(code), { code });

function dbIo() {
  const { db } = require('../core/db'); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)'); const all = (sql, ...a) => { try { return db.prepare(sql).all(...a); } catch (e) { return []; } };
  return { get: k => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(k); return r ? JSON.parse(r.v) : null; } catch (e) { return null; } }, put: (k, v) => db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, JSON.stringify(v)),
    proofs: day => all('SELECT id, tool, ok, origin, shadow, ts, result FROM proofs WHERE date(ts)=? ORDER BY id', day), decisions: day => all("SELECT id, tool, status, reason, decided_ts, result FROM approvals WHERE status!='pending' AND date(decided_ts)=? ORDER BY id", day),
    pending: () => all("SELECT id, tool FROM approvals WHERE status='pending' ORDER BY id"), llm: day => all('SELECT provider, model, calls, tin, tout FROM llm_usage WHERE day=?', day), crew: day => all("SELECT action, COUNT(*) n FROM audit WHERE action LIKE 'crew:%' AND date(ts)=? GROUP BY action", day),
    history: since => all("SELECT tool, status, reason FROM approvals WHERE status!='pending' AND decided_ts >= ?", since) };
}
let injected = null; function useIo(io) { injected = io; } const IO = () => injected || dbIo();

// ---------- geri alma gunlugu ----------
// Tersi bilinen islemler: { arac: tersini uygulayan islev adi }. Listede olmayan islem gunluge YAZILMAZ.
// file_change (tam yetki 4. adim): yedekli dosya yazma/kopyalama/tasima; tersi files.undo (adimlar yeniden denetlenir).
const INVERSE = Object.freeze({ reminder_set: 'reminder_cancel', note_add: 'note_delete', todo_add: 'todo_remove', todo_done: 'todo_reopen', file_change: 'file_restore' });
function journal(tool, label, undoArgs, { now = new Date(), diff = null } = {}) { if (!INVERSE[tool]) return false; try { const l = (IO().get(KEY_UNDO) || []).filter(e => e && !e.undone); const d = diff || (undoArgs && undoArgs.diff) || null; l.push({ id: (l.reduce((m, e) => Math.max(m, e.id || 0), 0) + 1), tool, label: String(label || '').slice(0, 160), undo: INVERSE[tool], args: undoArgs || {}, ...(d ? { diff: d } : {}), ts: now.toISOString() }); IO().put(KEY_UNDO, l.slice(-LIMITS.journal)); return true; } catch (e) { return false; } }
function undoable({ now = new Date() } = {}) { return (IO().get(KEY_UNDO) || []).filter(e => e && !e.undone && now - Date.parse(e.ts) <= LIMITS.undoHours * 36e5).map(e => ({ id: e.id, tool: e.tool, label: e.label, at: e.ts, ...(e.diff ? { diff: e.diff } : {}) })).reverse(); }
// Son islemi geri alir. actions: { ters_islev_adi: fn(args) }. Listede olmayan ters islem calistirilmaz.
function undoLast({ now = new Date(), actions = null } = {}) {
  const l = IO().get(KEY_UNDO) || []; let i = -1; for (let k = l.length - 1; k >= 0; k--) if (l[k] && !l[k].undone && now - Date.parse(l[k].ts) <= LIMITS.undoHours * 36e5) { i = k; break; }
  if (i < 0) return { undone: false, note: 'Geri alinabilir bir islem yok. Yalniz son 24 saatteki hatirlatici, not, yapilacak ve dosya degisikligi (file_change) islemleri tek adimda geri alinir; digerleri icin makbuzdaki geri alma ipucuna bakin.' };
  const e = l[i]; const A = actions || defaultActions(); const fn = Object.values(INVERSE).includes(e.undo) ? A[e.undo] : null; if (typeof fn !== 'function') throw fail('UNDO_NOT_SUPPORTED');
  const result = fn(e.args || {}); l[i] = { ...e, undone: true, undoneAt: now.toISOString() }; IO().put(KEY_UNDO, l); return { undone: true, id: e.id, what: e.label, tool: e.tool, diff: e.diff || null, result };
}
function rewind(id, { now = new Date(), actions = null } = {}) {
  if (id === undefined || id === null || id === '') return undoLast({ now, actions });
  const targetId = Number(id);
  if (!Number.isInteger(targetId) || targetId < 1) throw fail('UNDO_ID_INVALID');
  const l = IO().get(KEY_UNDO) || [];
  const i = l.findIndex(e => e && Number(e.id) === targetId);
  if (i < 0) return { undone: false, note: `#${targetId} numarali geri alinabilir islem bulunamadi.` };
  const e = l[i];
  if (e.undone) return { undone: false, note: `#${targetId} numarali islem zaten geri alinmis (${e.undoneAt || ''}).` };
  if (now - Date.parse(e.ts) > LIMITS.undoHours * 36e5) return { undone: false, note: `#${targetId} numarali islem 24 saatlik geri alma suresini asmis.` };
  const A = actions || defaultActions(); const fn = Object.values(INVERSE).includes(e.undo) ? A[e.undo] : null; if (typeof fn !== 'function') throw fail('UNDO_NOT_SUPPORTED');
  const result = fn(e.args || {}); l[i] = { ...e, undone: true, undoneAt: now.toISOString() }; IO().put(KEY_UNDO, l);
  return { undone: true, id: e.id, what: e.label, tool: e.tool, diff: e.diff || null, result };
}
function defaultActions() { const D = require('./daily-tools');
  return { reminder_cancel: a => D.reminderCancel(a.id), note_delete: a => D.noteDelete(a.id), todo_remove: a => D.todoRemove(a.id), todo_reopen: a => D.todoReopen(a.id), file_restore: a => require('./files').undo(a) }; }

// ---------- onaylardan ogrenme (saf) ----------
// rows: [{tool, status, reason}]. classify(tool) -> {grantable, irreversible}; granted(tool) -> kalici izin acik mi
function learn(rows, { classify = () => ({ grantable: false }), granted = () => false } = {}) {
  const by = {}; for (const r of rows || []) { const t = String(r.tool || ''); if (!t) continue; const b = by[t] || (by[t] = { tool: t, approved: 0, rejected: 0, reasons: [] }); if (r.status === 'rejected') { b.rejected++; if (r.reason && b.reasons.length < 3) b.reasons.push(String(r.reason).slice(0, 120)); } else if (r.status === 'done' || r.status === 'failed') b.approved++; }
  const out = [];
  for (const b of Object.values(by)) { let c = { grantable: false }; try { c = classify(b.tool) || c; } catch (e) {}
    if (b.approved >= LIMITS.approveMin && b.rejected === 0 && c.grantable === true && !granted(b.tool)) out.push({ kind: 'grant', tool: b.tool, approved: b.approved, text: `"${b.tool.replace(/_/g, ' ')}" son ${LIMITS.learnDays} gunde ${b.approved} kez onaylandi, hic reddedilmedi. Kalici izin verirseniz yeniden sorulmaz.`, how: 'Izinler sayfasindan siz acarsiniz.' });
    if (b.rejected >= LIMITS.rejectMin && b.rejected > b.approved) out.push({ kind: 'rule', tool: b.tool, rejected: b.rejected, approved: b.approved, text: `"${b.tool.replace(/_/g, ' ')}" son ${LIMITS.learnDays} gunde ${b.rejected} kez reddedildi. Bu isi artik onermemem icin bir kural ekleyebilirim.`, examples: b.reasons, how: 'Mergen e "bu konuda kural ekle" derseniz kural onayiniza sunulur.' }); }
  return out.sort((a, b) => (b.approved || b.rejected) - (a.approved || a.rejected)).slice(0, 8);
}

// ---------- anlik oneri (kullanici karari 2026-10-20: "izin sayisini azalt") ----------
// Bir araci son nudgeDays gunde nudgeMin kez onaylayip hic reddetmediyseniz, onay aninda bir kez "kalici izne cevireyim mi" sorulur.
// Yalniz ONERI: izni kullanici Izinler sayfasindan kendisi verir (ajanin verme araci yok). Ayni arac icin nudgeDays gunde en cok bir kez.
function nudge(tool, { now = new Date(), io = IO(), classify = null, granted = null } = {}) {
  try {
    const t = String(tool || ''); if (!t) return null;
    const SA = require('../core/standing-approvals'); const c = classify ? classify(t) : SA.classify(t); if (!c || c.grantable !== true) return null;
    const isOn = granted ? granted(t) : SA.list().some(x => x.tool === t && x.enabled); if (isOn) return null;
    const seen = io.get(KEY_NUDGE) || {}; if (seen[t] && now - Date.parse(seen[t]) < LIMITS.nudgeDays * 864e5) return null;
    const since = new Date(now.getTime() - LIMITS.nudgeDays * 864e5); const rows = io.history(dayOf(since) + ' 00:00:00').filter(r => r.tool === t);
    const ok = rows.filter(r => r.status === 'done' || r.status === 'failed').length, no = rows.filter(r => r.status === 'rejected').length;
    if (ok < LIMITS.nudgeMin || no > 0) return null;
    seen[t] = now.toISOString(); io.put(KEY_NUDGE, seen);
    return `Oneri: "${t.replace(/_/g, ' ')}" isini son ${LIMITS.nudgeDays} gunde ${ok} kez onayladiniz, hic reddetmediniz. Her seferinde sormamami isterseniz Izinler sayfasindan (/permissions) kalici izin verebilirsiniz; gunluk tavanli ve her an geri alinir.`;
  } catch (e) { return null; }
}

// ---------- makbuz ----------
// Kazandirilan sure TAHMINI (2026-10-23, kullanici karari "hepsini kur"): basarili her islem icin elle yapilsaydi gececek sabit dakika.
// Sayilar bilerek temkinli; makbuzda "tahmin" diye yazar. Listede olmayan arac 0 sayilir (abartma yok).
const MINUTES = [[/^(mail_send_draft|inbox_triage_auto|social_draft_create|slack_draft)$/, 4], [/^(office_create|meeting_actions|meeting_bag|research_manifest)$/, 12],
  [/^(image_generate|image_edit|image_thumbnail|video_edit|content_repurpose)$/, 10], [/^(file_change|file_find|files_ask|program_install)$/, 2],
  [/^(reminder_set|note_add|todo_add|todo_done|routine_create|event_rule)$/, 0.5], [/^(app_open|open_url|media_control|window_control)$/, 0.2],
  [/^(mail_insights_scan|promises|calendar_conflict_check|daily_briefing|morning_digest|evening_digest)$/, 3], [/^(plan_run)$/, 2]];
function value(actions = []) {
  let min = 0; const by = [];
  for (const a of actions) { const m = (MINUTES.find(([rx]) => rx.test(a.tool)) || [null, 0])[1]; const n = Math.max(0, (a.count || 0) - (a.failed || 0) - (a.shadow || 0)); if (m && n) { min += m * n; by.push({ tool: a.tool, n, minutes: Math.round(m * n * 10) / 10 }); } }
  return { minutes: Math.round(min), by: by.sort((x, y) => y.minutes - x.minutes).slice(0, 6), note: 'Estimate: fixed minutes per successful action (what it would take by hand). Not measured.' };
}
function build({ day = dayOf(), now = new Date(), io = IO(), rollback = null, cost = null, egress = null, classify = null, granted = null } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw fail('RECEIPT_DAY_INVALID');
  const proofs = io.proofs(day), dec = io.decisions(day), llm = io.llm(day); const RB = rollback || (() => null);
  const byTool = {};
  for (const p of proofs) {
    const b = byTool[p.tool] || (byTool[p.tool] = { tool: p.tool, count: 0, failed: 0, shadow: 0, last: p.ts, rollback: RB(p.tool), errors: [] });
    b.count++;
    if (!p.ok) {
      b.failed++;
      if (p.result) {
        const err = String(p.result).replace(/^(ERROR|HATA):\s*/i, '').trim();
        if (err && !b.errors.includes(err)) b.errors.push(err);
      }
    }
    if (p.shadow) b.shadow++;
    b.last = p.ts;
  }
  for (const b of Object.values(byTool)) {
    if (b.errors && b.errors.length) b.lastError = b.errors[b.errors.length - 1];
  }
  const actions = Object.values(byTool).sort((a, b) => b.count - a.count);
  const decisions = { approved: dec.filter(d => d.status === 'done' || d.status === 'failed').length, rejected: dec.filter(d => d.status === 'rejected').length, failed: dec.filter(d => d.status === 'failed').length, items: dec.slice(-20).map(d => ({ id: d.id, tool: d.tool, status: d.status, at: d.decided_ts, reason: d.reason, error: d.status === 'failed' ? (d.result ? String(d.result).replace(/^(ERROR|HATA):\s*/i, '').trim() : 'Onay yürütme hatası') : null })) };
  const calls = llm.reduce((a, r) => a + (r.calls || 0), 0); let usd = null, unpriced = []; if (typeof cost === 'function') { try { const c = cost(llm); usd = c.usd; unpriced = (c.unpriced || []).map(u => u.provider + ':' + u.model); } catch (e) {} }
  const eg = egress || { rows: [], total: 0 }; const since = new Date(now.getTime() - LIMITS.learnDays * 864e5);
  const insights = learn(io.history(dayOf(since) + ' 00:00:00'), { classify: classify || undefined, granted: granted || undefined });
  const lines = []; lines.push(proofs.length ? `Mergen bugun ${proofs.length} islem yapti (${actions.length} farkli arac${actions.some(a => a.failed) ? ', ' + actions.reduce((x, a) => x + a.failed, 0) + ' basarisiz' : ''}).` : 'Mergen bugun kayda gecen bir islem yapmadi.');
  const val = value(actions); if (val.minutes > 0) lines.push(`Tahminen ~${val.minutes} dk kazandirdim (${val.by.slice(0, 3).map(b => b.tool + ' x' + b.n).join(', ')}).`);
  if (decisions.approved || decisions.rejected) lines.push(`Siz ${decisions.approved} onay, ${decisions.rejected} ret verdiniz.`); const pend = io.pending().length; if (pend) lines.push(pend + ' islem onayinizi bekliyor.');
  lines.push(calls ? `Dil modeline ${calls} cagri${usd !== null ? ' (tahmini ' + usd + ' USD)' : ''}.` : 'Dil modeli cagrisi yok.'); lines.push(eg.total ? `Bilgisayardan ${eg.total} dis istek cikti (${[...new Set(eg.rows.map(r => r.dest))].slice(0, 5).join(', ')}).` : 'Kayda gecen dis istek yok.');
  return { version: VERSION, day, lines, actions, value: val, decisions, pending: pend, model: { calls, usd, unpriced, rows: llm.map(r => ({ provider: r.provider, model: r.model, calls: r.calls })) }, egress: eg, undoable: undoable({ now }), insights,
    notes: { actions: 'From the proof log: tools that changed something. Read-only lookups are not listed.', undo: 'One-step undo covers reminders, notes, to-dos and file changes (file_change) from the last 24 hours. For other actions the rollback hint says what can be done.', cost: 'Estimated from token counts and the price table.' } };
}
function report({ day, now = new Date() } = {}) {
  let rollback = null, cost = null, egress = null, classify = null, granted = null;
  try { const R = require('./review').ROLLBACK || {}; rollback = t => (Object.prototype.hasOwnProperty.call(R, t) ? R[t] : null); } catch (e) {}
  try { cost = require('../core/llm-prices').cost; } catch (e) {} try { egress = require('../core/egress-log').day(day || dayOf(now)); } catch (e) {}
  try { const SA = require('../core/standing-approvals'); classify = t => SA.classify(t); const on = new Set(SA.list().filter(x => x.enabled).map(x => x.tool)); granted = t => on.has(t); } catch (e) {}
  return build({ day: day || dayOf(now), now, rollback, cost, egress, classify, granted });
}
// Canli deneme 2026-11-10 tur 2: "bugunku makbuzu goster" modele gitti, daily_receipt cagrilmadan "makbuz bulunmuyor" dendi (o gun 33 islem vardi).
// Kesin kalipta modelsiz yanit: makbuzun kendi satirlari + geri alinabilir islem sayisi. Uzun ya da baska bir soruyla birlesen cumle modele kalir.
function intent(text) {
  const s = String(text || '').trim();
  if (!s || s.length > 60 || s.includes('\n')) return null;
  if (/^(?:hey\s+mergen[,\s]*)?(?:bug[uü]nk[uü]\s+|g[uü]nl[uü]k\s+)?makbuz(?:u|um|umu)?(?:\s+(?:g[oö]ster|a[cç]|ver|nedir|ne))?\??$/iu.test(s)) return { lang: 'tr' };
  if (/^(?:hey\s+mergen[,\s]*)?(?:show\s+(?:me\s+)?)?(?:today'?s\s+|the\s+daily\s+|my\s+)?receipt\??$/iu.test(s)) return { lang: 'en' };
  return null;
}
function intentText(r) {
  const u = (r && r.undoable) || [];
  return [...((r && r.lines) || [])].join('\n') + (u.length ? `\nTek adimda geri alinabilir ${u.length} islem var (son: ${String(u[0].label || u[0].tool).slice(0, 80)}). "Son islemi geri al" diyebilirsiniz.` : '') + '\nAyrinti: /receipt';
}

// ---------- anti-library (yapilmayacaklar kalici kurali) ----------
// Kullanici bir rule onerisini kabul ettiginde (veya bir isi nedenle reddettiginde)
// kayit mevcut hafiza yoluyla negatif/anti etiketli procedural kayit olarak yazilir.
// Secret redakte edilir; kullanici onayi (userConfirmed: true) ile saklanir.
function saveAntiRule(mind, { tool, reason = '', now = new Date() } = {}) {
  if (!mind || typeof mind.remember !== 'function') throw fail('MIND_UNAVAILABLE');
  const t = String(tool || '').trim();
  if (!t) throw fail('TOOL_REQUIRED');
  const redact = (() => { try { return require('../core/secret-scanner').redact; } catch (e) { return s => s; } })();
  const cleanReason = redact(String(reason || '').trim());
  const content = `[Anti-kural] ${t} aracı/eylemi önerilmemeli: ${cleanReason || 'kullanıcı tarafından tekrar reddedildi'}. (Tarih: ${dayOf(now)})`;
  return mind.remember({
    content,
    type: 'procedural',
    tags: `anti,rule,${t}`,
    key: `anti:${t}`,
    sourceKind: 'user',
    userConfirmed: true,
    confidence: 1.0,
    workspace: mind.workspace || 'personal',
  });
}

function getAntiRules(mind) {
  if (!mind || !mind.store || typeof mind.store.memories !== 'function') return [];
  const mems = mind.store.memories({ workspace: mind.workspace, statuses: ['active'], types: ['procedural'] }) || [];
  return mems.filter(m => (m.tags && m.tags.includes('anti')) || (m.key && m.key.startsWith('anti:')) || (m.content && m.content.startsWith('[Anti-kural]')));
}

function checkAntiRules(mind, toolsOrKeywords = []) {
  const rules = getAntiRules(mind);
  if (!rules.length) return [];
  const list = Array.isArray(toolsOrKeywords) ? toolsOrKeywords : [toolsOrKeywords];
  const matches = [];
  for (const r of rules) {
    const keyTool = (r.key && r.key.startsWith('anti:')) ? r.key.slice(5) : null;
    const contentLower = (r.content || '').toLowerCase();
    for (const tk of list) {
      const tStr = String(tk || '').toLowerCase();
      if (!tStr) continue;
      if ((keyTool && keyTool.toLowerCase() === tStr) || (r.tags && r.tags.toLowerCase().includes(tStr)) || contentLower.includes(tStr)) {
        matches.push({
          id: r.id,
          tool: keyTool || tStr,
          content: r.content,
          reason: r.content.replace(/^\[Anti-kural\]\s*/i, ''),
        });
        break;
      }
    }
  }
  return matches;
}

const TOOLS = [
  { name: 'daily_receipt', risk: 'read', description: 'Gunluk makbuz: Mergen bugun (ya da verilen gun) ne yapti, hangi kararlar verildi, modele kac cagri gitti, bilgisayardan disari ne cikti, neler tek adimda geri alinabilir ve onaylardan cikan oneriler. "Bugun ne yaptin", "disari ne gonderdin" sorularinda kullan.',
    parameters: { type: 'object', properties: { day: { type: 'string', description: 'YYYY-MM-DD (bos = bugun)' } } }, run: a => report({ day: a && a.day ? String(a.day) : undefined }) },
  { name: 'undo_last', risk: 'internal', description: 'Son geri alinabilir islemi atomik olarak geri sarar (hatirlatici, not, yapilacak, dosya).',
    parameters: { type: 'object', properties: { id: { type: 'integer', description: 'Geri alinacak islem id (bos = son islem)' } } }, run: a => (a && a.id != null ? rewind(a.id) : undoLast()) },
];
module.exports = { VERSION, LIMITS, INVERSE, journal, undoable, undoLast, rewind, learn, nudge, value, build, report, useIo, TOOLS, intent, intentText, saveAntiRule, getAntiRules, checkAntiRules };
