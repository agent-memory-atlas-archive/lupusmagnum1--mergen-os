'use strict';
// Mergen OS - Kalici hedef (/goal; goals/1; vizyon #12, kullanici onayi 2026-11-05; fikir nanobot /goal, kod alinmadi).
// "Bu hafta kanal icin 3 video cikar" gibi bir hedef tek istegin adim sinirini asar: MEVCUT zamanlayici (core/scheduler.js tick'inin
// sonu) her hedefe sirasi gelince bir adim yaptirir. Adim, mevcut ajan yolundan gecer (agent.handle, kanal 'goal'); 'goal' kanali
// guard.AUTONOMOUS_CHANNELS icinde: bilgisayar/tarayici eylemi kendiliginden calismaz; her dis adim yine onay kuyruguna duser.
// Onay bekleyen adim varsa hedef bekler (onay verilene/reddedilene kadar yeni adim yok). Ikinci zamanlayici, ikinci onay sistemi YOK.
// Sinirlar: hedef basina adim (varsayilan 12, en cok 30) ve tahmini maliyet (varsayilan 0,50 $, en cok 5 $; olcum workflow-cost ile),
// en cok 3 etkin hedef, adimlar arasi en az 10 dk, 7 gunde bitmeyen hedef "takildi". Kill switch, test modu ve sessiz saatte adim yok;
// genel maliyet tavanlari (cost-guard) her model cagrisinda zaten gecerli. Durumlar: active, done (tamam), cancelled (iptal), stuck (takildi).
// Komutlar (modelsiz, agent.handle basinda): /goal <hedef>, /goal durum [no], /goal iptal [no]; Ingilizce status/cancel; /hedef esdegeri.
const { db, audit } = require('../core/db');

const VERSION = 'goals/1';
const LIMITS = Object.freeze({ textMin: 8, textMax: 500, activeMax: 3, stepsDefault: 12, stepsMax: 30, costDefault: 0.5, costMax: 5, gapMin: 10, waitHours: 24, ageDays: 7, logShown: 6 });
const CHANNEL = 'goal';
// Hedefi yalniz insanin baslattigi kanallar acar (zamanlanmis is, baska ajan, OpenAI istemcisi, hedefin kendisi hedef acamaz)
const autonomous = ch => { try { return require('../core/guard').AUTONOMOUS_CHANNELS.has(String(ch || '')); } catch (e) { return true; } };

db.exec(`CREATE TABLE IF NOT EXISTS goals (id INTEGER PRIMARY KEY, text TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active', channel TEXT, steps INTEGER DEFAULT 0,
  max_steps INTEGER, cost_usd REAL DEFAULT 0, max_cost_usd REAL, waiting TEXT, note TEXT, next_at INTEGER DEFAULT 0, created_ms INTEGER, updated TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS goal_log (id INTEGER PRIMARY KEY, goal_id INTEGER, kind TEXT, text TEXT, ts TEXT DEFAULT (datetime('now','localtime')));`);

const get = id => db.prepare('SELECT * FROM goals WHERE id=?').get(Number(id)) || null;
const active = () => db.prepare("SELECT * FROM goals WHERE status='active' ORDER BY id").all();
const log = (id, kind, text) => db.prepare('INSERT INTO goal_log(goal_id,kind,text) VALUES (?,?,?)').run(Number(id), kind, String(text || '').slice(0, 600));
const logs = (id, n = LIMITS.logShown) => db.prepare('SELECT kind,text,ts FROM goal_log WHERE goal_id=? ORDER BY id DESC LIMIT ?').all(Number(id), n).reverse();
function setStatus(id, status, note) { db.prepare("UPDATE goals SET status=?, note=?, waiting=NULL, updated=datetime('now','localtime') WHERE id=?").run(status, String(note || '').slice(0, 300), Number(id)); log(id, status, note); audit('mergen', 'goal:' + status, `#${id} ${String(note || '').slice(0, 120)}`); }

const STATUS_TR = { active: 'sürüyor', done: 'tamam', cancelled: 'iptal', stuck: 'takıldı' };
const STATUS_EN = { active: 'running', done: 'done', cancelled: 'cancelled', stuck: 'stuck' };

// /goal komutu ayristirma (modelsiz). null = komut degil.
function parseCommand(text) {
  const m = /^\s*\/(goal|hedef)\b(?:\s+([\s\S]*))?$/i.exec(String(text || '')); if (!m) return null;
  const rest = (m[2] || '').trim(); const en = m[1].toLowerCase() === 'goal' && !/[çğıöşü]/i.test(rest) && (!rest || require('../voice/lang').guess(rest) !== 'tr');   // 2026-11-09: Türkçe harfsiz Türkçe hedef de Türkçe yanıt alır
  const sub = /^(durum|status|liste|list|iptal|cancel|vazgec|vazgeç)\b\s*#?(\d+)?\s*$/i.exec(rest);
  if (!rest) return { cmd: 'status', id: null, en };
  if (sub) return { cmd: /^(iptal|cancel|vazge)/i.test(sub[1]) ? 'cancel' : 'status', id: sub[2] ? Number(sub[2]) : null, en: /^(status|list|cancel)$/i.test(sub[1]) };
  return { cmd: 'create', text: rest, en };
}

function create(text, { channel = 'hud', maxSteps, maxCost, now = Date.now() } = {}) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length < LIMITS.textMin || t.length > LIMITS.textMax) return { ok: false, error: 'GOAL_TEXT_INVALID' };
  if (autonomous(channel)) return { ok: false, error: 'GOAL_HUMAN_ONLY' };
  if (require('../core/guard').killed()) return { ok: false, error: 'KILL_SWITCH_ACTIVE' };
  if (active().length >= LIMITS.activeMax) return { ok: false, error: 'GOAL_TOO_MANY' };
  if (require('../core/secret-scanner').scanText(t).length) return { ok: false, error: 'GOAL_SECRET' };   // hedef metni her adimda modele gider
  const steps = Math.min(LIMITS.stepsMax, Math.max(1, Number(maxSteps) || LIMITS.stepsDefault));
  const cost = Math.min(LIMITS.costMax, Math.max(0.01, Number(maxCost) || LIMITS.costDefault));
  const r = db.prepare('INSERT INTO goals(text,channel,max_steps,max_cost_usd,next_at,created_ms) VALUES (?,?,?,?,?,?)').run(t, String(channel).slice(0, 20), steps, cost, now + 60e3, now);
  const id = Number(r.lastInsertRowid); log(id, 'create', t); audit('user', 'goal:create', `#${id} adim<=${steps} maliyet<=$${cost}`);
  return { ok: true, id, maxSteps: steps, maxCost: cost };
}
function cancel(id) {
  const g = id ? get(id) : active().slice(-1)[0]; if (!g) return { ok: false, error: 'GOAL_UNKNOWN' };
  if (g.status !== 'active') return { ok: false, error: 'GOAL_NOT_ACTIVE', id: g.id, status: g.status };
  setStatus(g.id, 'cancelled', 'kullanıcı iptal etti'); return { ok: true, id: g.id };
}

const money = v => '$' + Number(v || 0).toFixed(2);
function line(g, en) { const S = en ? STATUS_EN : STATUS_TR; return `#${g.id} [${S[g.status] || g.status}] ${g.text.slice(0, 90)} · ${en ? 'steps' : 'adım'} ${g.steps}/${g.max_steps} · ${money(g.cost_usd)}/${money(g.max_cost_usd)}${g.waiting ? (en ? ' · waiting for approval' : ' · onay bekliyor') : ''}${g.note && g.status !== 'active' ? ' · ' + g.note.slice(0, 80) : ''}`; }
function statusText(id, en) {
  if (id) { const g = get(id); if (!g) return en ? `No goal #${id}.` : `#${id} numaralı hedef yok.`;
    return [line(g, en)].concat(logs(g.id).map(l => `  ${l.ts.slice(5, 16)} ${l.kind}: ${l.text.slice(0, 160)}`)).join('\n'); }
  const a = active(); const recent = db.prepare("SELECT * FROM goals WHERE status!='active' ORDER BY id DESC LIMIT 3").all();
  if (!a.length && !recent.length) return en ? 'No goals yet. Start one: /goal <what you want done>' : 'Henüz hedef yok. Başlatmak için: /goal <ne yapılsın>';
  return [en ? `Active goals (${a.length}/${LIMITS.activeMax}):` : `Etkin hedefler (${a.length}/${LIMITS.activeMax}):`].concat(a.length ? a.map(g => line(g, en)) : [en ? '(none)' : '(yok)'])
    .concat(recent.length ? [en ? 'Recent:' : 'Son biten:'].concat(recent.map(g => line(g, en))) : []).join('\n');
}
// Komut yaniti (agent.handle cagirir; model yok)
function command(c, opts = {}) {
  try { return commandInner(c, opts); } catch (e) { return (c && c.en ? 'Goals are not available right now: ' : 'Hedefler şu an kullanılamıyor: ') + String(e.message || e).slice(0, 120); }   // ornek: test modunda salt-okunur DB
}
function commandInner(c, { channel = 'hud' } = {}) {
  const en = !!c.en;
  if (c.cmd === 'status') return statusText(c.id, en);
  if (c.cmd === 'cancel') { const r = cancel(c.id); if (r.ok) return en ? `Goal #${r.id} cancelled. Approvals already queued stay in the approval list.` : `#${r.id} numaralı hedef iptal edildi. Kuyruktaki onaylar onay listesinde kalır.`;
    return r.error === 'GOAL_NOT_ACTIVE' ? (en ? `Goal #${r.id} is already ${STATUS_EN[r.status]}.` : `#${r.id} zaten ${STATUS_TR[r.status]}.`) : (en ? 'No active goal to cancel.' : 'İptal edilecek etkin hedef yok.'); }
  const r = create(c.text, { channel });
  if (r.ok) return en ? `Goal #${r.id} saved. I will work on it step by step in the background (at most ${r.maxSteps} steps, about ${money(r.maxCost)}). Anything that acts outside still waits for your approval. Check: /goal status ${r.id} · stop: /goal cancel ${r.id}`
    : `#${r.id} numaralı hedef kaydedildi. Arka planda adım adım ilerleyeceğim (en çok ${r.maxSteps} adım, yaklaşık ${money(r.maxCost)}). Dışarıda etkisi olan her adım yine onayınızı bekler. Durum: /goal durum ${r.id} · durdurma: /goal iptal ${r.id}`;
  const E = { GOAL_TEXT_INVALID: ['Write the goal in 8–500 characters.', 'Hedefi 8–500 karakterle yazın.'], GOAL_HUMAN_ONLY: ['Goals can only be started by you (not by a scheduled task or another app).', 'Hedefi yalnız siz başlatabilirsiniz (zamanlanmış iş ya da başka uygulama başlatamaz).'],
    GOAL_TOO_MANY: [`At most ${LIMITS.activeMax} goals can run at once. Cancel one first (/goal cancel <no>).`, `Aynı anda en çok ${LIMITS.activeMax} hedef sürebilir. Önce birini iptal edin (/goal iptal <no>).`],
    GOAL_SECRET: ['The goal text looks like it contains a secret; I did not save it.', 'Hedef metninde gizli bilgi var gibi görünüyor; kaydetmedim.'], KILL_SWITCH_ACTIVE: ['Kill switch is on; no new goals.', 'Acil durdurma açık; yeni hedef açılmaz.'] }[r.error] || [r.error, r.error];
  return en ? E[0] : E[1];
}

// Adim talimati: hedef + son adimlar; ilk satir isareti: GOAL_DONE ya da GOAL_STUCK: <neden>
function stepPrompt(g) {
  const prev = logs(g.id, 5).filter(l => l.kind === 'step' || l.kind === 'approval').map(l => '- ' + l.text.slice(0, 220));
  return `[Kalıcı hedef #${g.id}, adım ${g.steps + 1}/${g.max_steps}] Hedef: ${g.text}\n` + (prev.length ? 'Önceki adımlar:\n' + prev.join('\n') + '\n' : '') +
    'Bu turda hedefe doğru SIRADAKİ TEK somut adımı yap (gerekirse araç kullan; dışarıda etkisi olan adım onaya düşer, onayı bekleme). Yanıtı hedefin dilinde, kısa yaz. ' +
    'Hedef tamamlandıysa yanıtın ilk satırına yalnız GOAL_DONE yaz, sonra kısa özet ver. İlerleyemiyorsan ilk satıra GOAL_STUCK: <neden> yaz.';
}
const parseMark = reply => { const first = String(reply || '').trim().split('\n')[0].trim();
  if (/^\[?GOAL_DONE\]?\b/i.test(first)) return { mark: 'done' };
  const s = /^\[?GOAL_STUCK\]?\s*:?\s*(.*)$/i.exec(first); if (s) return { mark: 'stuck', reason: s[1].slice(0, 200) || 'neden belirtilmedi' };
  return { mark: null }; };

// Zamanlayici turu (core/scheduler.js tick sonunda cagirir). Her turda en cok BIR hedef adimi; deps testte degistirilir.
let running = false;
async function tick({ agent, notify, now = Date.now(), killed, quiet, idle, costOf } = {}) {
  if (running) return { ran: 0, reason: 'busy' };
  if ((killed || (() => require('../core/guard').killed()))()) return { ran: 0, reason: 'killed' };
  if (require('../core/safety').blocked('kalici hedef adimi')) return { ran: 0, reason: 'test_mode' };
  const isQuiet = quiet || (() => { try { return require('./quiet-hours').isQuiet(new Date(now)); } catch (e) { return false; } });
  const isIdle = idle || (() => { try { return require('../core/jobs').idle(); } catch (e) { return true; } });
  const tell = t => { try { notify && notify(t); } catch (e) {} };
  for (const g of active()) {
    // Sinirlar once: yas, adim, maliyet
    if (g.created_ms && now - g.created_ms > LIMITS.ageDays * 864e5) { setStatus(g.id, 'stuck', `${LIMITS.ageDays} günde bitmedi`); tell(`🎯 Hedef #${g.id} takıldı: ${LIMITS.ageDays} günde bitmedi.`); continue; }
    if (g.steps >= g.max_steps) { setStatus(g.id, 'stuck', `adım sınırı (${g.max_steps}) doldu`); tell(`🎯 Hedef #${g.id} takıldı: adım sınırı doldu. /goal durum ${g.id}`); continue; }
    if (g.cost_usd >= g.max_cost_usd) { setStatus(g.id, 'stuck', `maliyet sınırı (${money(g.max_cost_usd)}) doldu`); tell(`🎯 Hedef #${g.id} takıldı: maliyet sınırı doldu.`); continue; }
    // Onay bekleyen adim: karar gelene kadar yeni adim yok; 24 saatte karar yoksa takildi
    if (g.waiting) { let w = {}; try { w = JSON.parse(g.waiting); } catch (e) { w = {}; }
      const ids = (w.ids || []).map(Number).filter(Boolean); const rows = ids.length ? db.prepare(`SELECT id,status FROM approvals WHERE id IN (${ids.map(() => '?').join(',')})`).all(...ids) : [];
      if (rows.some(r => r.status === 'pending')) { if (now - (w.since || now) > LIMITS.waitHours * 3600e3) { setStatus(g.id, 'stuck', `onay ${LIMITS.waitHours} saat bekledi`); tell(`🎯 Hedef #${g.id} takıldı: onay bekliyor (${ids.map(i => '#' + i).join(', ')}).`); } continue; }
      db.prepare('UPDATE goals SET waiting=NULL WHERE id=?').run(g.id); log(g.id, 'approval', 'onay kararları: ' + rows.map(r => `#${r.id} ${r.status}`).join(', '));
    }
    if (g.next_at > now) continue;
    if (isQuiet() || !isIdle() || !agent || typeof agent.handle !== 'function') return { ran: 0, reason: 'wait' };
    running = true; let r = null, cost = 0;
    try {
      const W = require('./workflow-cost'); const wid = 'goal-' + g.id; const before = costOf ? 0 : costNow(W, wid);
      r = await W.run({ id: wid, name: 'Hedef #' + g.id }, () => agent.handle(stepPrompt(g), { channel: CHANNEL, origin: 'goal', persist: false }));
      cost = costOf ? Number(costOf(g)) || 0 : Math.max(0, costNow(W, wid) - before);
    } catch (e) { r = { reply: 'GOAL_STUCK: adım çalışmadı (' + String(e.message || e).slice(0, 120) + ')', pending: [] }; }
    finally { running = false; }
    const reply = String((r && r.reply) || '').trim(); const pend = ((r && r.pending) || []).map(p => p && p.id).filter(x => x != null);
    db.prepare("UPDATE goals SET steps=steps+1, cost_usd=cost_usd+?, next_at=?, waiting=?, updated=datetime('now','localtime') WHERE id=?").run(cost, now + LIMITS.gapMin * 60e3, pend.length ? JSON.stringify({ ids: pend, since: now }) : null, g.id);
    log(g.id, 'step', (pend.length ? `[onay bekliyor ${pend.map(i => '#' + i).join(', ')}] ` : '') + reply.replace(/^\[?GOAL_(DONE|STUCK)\]?:?/i, '').trim().slice(0, 500));
    const m = parseMark(reply);
    if (m.mark === 'done' && !pend.length) { setStatus(g.id, 'done', reply.split('\n').slice(1).join(' ').trim().slice(0, 200) || 'tamamlandı'); tell(`🎯 Hedef #${g.id} tamamlandı: ${g.text.slice(0, 80)}\n${reply.split('\n').slice(1).join('\n').trim().slice(0, 600)}`); }
    else if (m.mark === 'stuck') { setStatus(g.id, 'stuck', m.reason); tell(`🎯 Hedef #${g.id} takıldı: ${m.reason}`); }
    else if (pend.length) tell(`🎯 Hedef #${g.id}: onay bekliyor (${pend.map(i => '#' + i).join(', ')}).`);
    return { ran: 1, id: g.id, mark: m.mark, pending: pend };
  }
  return { ran: 0, reason: 'none_due' };
}
function costNow(W, wid) { try { const row = W.summary().rows.find(x => x.id === wid); return row ? Number(row.estCostUSD) || 0 : 0; } catch (e) { return 0; } }

module.exports = { VERSION, LIMITS, CHANNEL, parseCommand, create, cancel, command, statusText, stepPrompt, parseMark, tick, get, active, logs };
