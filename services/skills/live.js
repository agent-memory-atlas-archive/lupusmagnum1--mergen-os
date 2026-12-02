// Mergen OS - Canli skill'ler (live-skills/1). Kullanici karari 2026-10-11:
//   - Mergen tekrar eden isteklerden skill ONERIR; taslak once kum havuzunda (golge kosu: yan etkili araclar CALISMAZ) sinanir.
//   - Kullanici onaylarsa skill DOGRUDAN canliya gecer ve sonraki calismalarda yeniden onay istemez (gunluk tavan icinde).
//   - Skill kod DEGILDIR: bir talimat metni + mevcut araclardan bir alt kume ("tarif"). Yeni kod calismaz; her arac kendi risk kapisindan gecer.
//   - Sinir: kalici izne hic acilmayan araclar (yayinlama, trade, silme, hesap baglama...) skill icinde de HER SEFERINDE onaya duser;
//     guvenlik duzlemi ve kendini degistirme araclari tarife hic alinamaz. Dis icerik okunduktan sonraki yan etkili adimlar onaya duser.
// Kayit: ops_state 'liveSkills' (yeni tablo yok). Kill switch ve test modu her calismada denetlenir.
'use strict';
const crypto = require('crypto');
const VERSION = 'live-skills/1';
const KEY = 'liveSkills';
const LIMITS = Object.freeze({ maxSkills: 40, maxTools: 8, minInstr: 20, maxInstr: 8000, dailyDefault: 20, dailyMax: 100, inputMax: 2000, minRepeat: 3 });
const NAME = /^[a-z][a-z0-9-]{2,39}$/;
// Tarife ALINAMAYAN araclar: guvenlik duzlemi, kendini degistirme, skill yonetimi, gorev dagitma, kabuk, masaustu girdisi
const FORBIDDEN = /^(self_|skill_|delegate_|kill_switch$|run_powershell$|constitution_|pcuse_|desktop_|backup_restore$|api_key_|browser_capture_secret$|integration_|trade_go_live$|context_purge)/;
const fail = code => Object.assign(new Error(code), { code });
const dayOf = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const fold = s => String(s == null ? '' : s).toLowerCase().replace(/̇/g, '').replace(/ı/g, 'i');

function dbStore() {
  const { db } = require('../core/db'); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  return { get: () => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(KEY); return r ? JSON.parse(r.v) : {}; } catch (e) { return {}; } },
    put: v => db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(KEY, JSON.stringify(v)),
    audit: (action, detail) => { try { db.prepare('INSERT INTO audit(actor,action,detail,ok) VALUES (?,?,?,1)').run('user', action, String(detail).slice(0, 300)); } catch (e) {} },
    messages: since => { try { return db.prepare("SELECT content, ts FROM messages WHERE role='user' AND ts >= ? ORDER BY id DESC LIMIT 600").all(since); } catch (e) { return []; } },
    pendingApproval: (tool, args) => { try { const r = db.prepare("SELECT id FROM approvals WHERE tool=? AND status='pending' AND args=? ORDER BY id DESC LIMIT 1").get(tool, JSON.stringify(args)); return r ? r.id : null; } catch (e) { return null; } } };
}
let store = null; const S = () => store || (store = dbStore()); function useStore(s) { store = s; }
const tools = () => require('../core/tools').byName;
const all = () => { const v = S().get(); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
const hashOf = d => crypto.createHash('sha256').update(JSON.stringify([d.name, d.title, d.purpose, d.instructions, d.tools, d.dailyLimit])).digest('hex').slice(0, 24);

// Tanim dogrulamasi (saf). Doner: temiz tanim; hata kodu firlatir.
function validate(a = {}, { byName = tools() } = {}) {
  const name = String(a.name || '').trim(); if (!NAME.test(name)) throw fail('SKILL_NAME_INVALID');
  const title = String(a.title || name).replace(/\s+/g, ' ').trim().slice(0, 60); const purpose = String(a.purpose || '').replace(/\s+/g, ' ').trim().slice(0, 200); if (purpose.length < 8) throw fail('SKILL_PURPOSE_REQUIRED');
  const instructions = String(a.instructions || '').trim(); if (instructions.length < LIMITS.minInstr || instructions.length > LIMITS.maxInstr) throw fail('SKILL_INSTRUCTIONS_INVALID');
  try { if (require('../core/secret-scanner').scanText([title, purpose, instructions].join('\n')).length) throw fail('SKILL_SECRET_REJECTED'); } catch (e) { if (e.code) throw e; }
  const list = [...new Set((Array.isArray(a.tools) ? a.tools : []).map(String))]; if (!list.length || list.length > LIMITS.maxTools) throw fail('SKILL_TOOLS_INVALID');
  for (const t of list) { const def = byName[t]; if (!def || def.internalOnly) throw Object.assign(fail('SKILL_TOOL_UNKNOWN'), { tool: t }); if (FORBIDDEN.test(t)) throw Object.assign(fail('SKILL_TOOL_FORBIDDEN'), { tool: t }); }
  const dailyLimit = a.dailyLimit === undefined ? LIMITS.dailyDefault : a.dailyLimit; if (!Number.isInteger(dailyLimit) || dailyLimit < 1 || dailyLimit > LIMITS.dailyMax) throw fail('SKILL_LIMIT_INVALID');
  return { name, title, purpose, instructions, tools: list, dailyLimit };
}
// Arac siniflari: skill icinde nasil davranacagi (yalniz bilgi; karar calisma aninda verilir)
function toolClasses(list, { byName = tools() } = {}) {
  const SA = require('../core/standing-approvals');
  return list.map(t => { const def = byName[t]; const risk = typeof def.risk === 'function' ? 'external' : def.risk; const free = risk === 'read' || risk === 'internal'; const c = free ? null : SA.classify(t, byName);
    return { tool: t, risk, mode: free ? 'free' : c && c.grantable ? 'covered_by_skill_approval' : 'asks_every_time' }; });
}

// Oneri: tanimi dogrula, kum havuzunda sina (golge kosu), onay istegi ac. Canliya ALMAZ.
async function propose(a = {}, { crew = null, agent = null, example = null } = {}) {
  const def = validate(a); const cur = all(); if (cur[def.name] && cur[def.name].status === 'live') throw fail('SKILL_EXISTS'); if (Object.values(cur).filter(s => s.status === 'live').length >= LIMITS.maxSkills) throw fail('SKILL_TOO_MANY');
  let test = { ran: false, note: 'Sandbox run was not available.' };
  if (crew) { try { const out = await crew.delegate('skill:' + def.name, String(example || a.example || def.purpose).slice(0, LIMITS.inputMax), 'skill-sandbox', { spec: specOf(def), shadow: true }); test = { ran: true, ok: true, output: String(out).slice(0, 1500) }; } catch (e) { test = { ran: true, ok: false, error: String(e.message).slice(0, 300) }; } }
  if (test.ran && test.ok === false) { cur[def.name] = { ...def, status: 'failed_test', hash: hashOf(def), test, proposedAt: new Date().toISOString() }; S().put(cur); return { state: 'failed_test', name: def.name, test, note: 'The sandbox run failed; nothing was sent for approval.' }; }
  const hash = hashOf(def); cur[def.name] = { ...def, status: 'proposed', hash, test, proposedAt: new Date().toISOString() }; S().put(cur);
  const classes = toolClasses(def.tools); let approvalId = null;
  if (agent && typeof agent.requestApproval === 'function') { const ap = agent.requestApproval('skill_approve', { name: def.name, hash, reason: `Yeni skill canliya alinsin mi? "${def.title}": ${def.purpose} | araclar: ${def.tools.join(', ')} | gunluk tavan ${def.dailyLimit}` }, 'hud'); approvalId = ap.id; }
  return { state: 'awaiting_approval', name: def.name, hash, approvalId, test, tools: classes, note: 'Onaylanirsa skill hemen canliya gecer ve gunluk tavan icinde yeniden onay istemeden calisir. "asks_every_time" araclari her calismada onaya duser.' };
}
const specOf = d => ({ name: 'Skill · ' + d.title, tools: d.tools, brief: 'You run the approved skill "' + d.title + '". Purpose: ' + d.purpose + '\nFollow these instructions exactly and use only the listed tools:\n' + d.instructions });

// Onay govdesi: yalniz ayni argumanlarla BEKLEYEN onay kaydi varken (kullanici onayi aninda) canliya alir.
function approve(args = {}, { killed = () => { try { return require('../core/guard').killed(); } catch (e) { return true; } } } = {}) {
  if (killed()) throw fail('KILL_SWITCH_ACTIVE'); const cur = all(); const s = cur[String(args.name || '')]; if (!s || s.status !== 'proposed') throw fail('SKILL_NOT_PROPOSED');
  if (s.hash !== args.hash || hashOf(s) !== s.hash) throw fail('SKILL_CHANGED_AFTER_PROPOSAL');
  const id = S().pendingApproval('skill_approve', args); if (!id) throw fail('SKILL_APPROVAL_REQUIRED');
  validate(s); cur[s.name] = { ...s, status: 'live', approvedAt: new Date().toISOString(), approvalId: id, day: dayOf(), usedToday: 0, runs: 0 }; S().put(cur); S().audit('skill:live', s.name + ' ' + s.hash);
  return { state: 'live', name: s.name, title: s.title, dailyLimit: s.dailyLimit, note: 'Skill canlida. skill_use ile calistirilir.' };
}
function list() { return Object.values(all()).map(s => ({ name: s.name, title: s.title, purpose: s.purpose, status: s.status, tools: s.tools, dailyLimit: s.dailyLimit, usedToday: s.day === dayOf() ? s.usedToday || 0 : 0, runs: s.runs || 0, approvedAt: s.approvedAt || null })); }
function disable(name) { const cur = all(); const s = cur[String(name || '')]; if (!s) throw fail('SKILL_UNKNOWN'); cur[s.name] = { ...s, status: 'disabled', disabledAt: new Date().toISOString() }; S().put(cur); S().audit('skill:disabled', s.name); return { state: 'disabled', name: s.name }; }

// Calistirma: onayli skill, gunluk tavan icinde, yeniden onay istemeden. Yan etkili araclarda izin: skill onayi yalniz KALICI IZNE ACIK araclari kapsar.
async function use(name, input, { crew = null, channel = 'hud', now = new Date() } = {}) {
  try { if (require('../core/guard').killed()) throw fail('KILL_SWITCH_ACTIVE'); } catch (e) { if (e.code) throw e; }
  const cur = all(); const s = cur[String(name || '')]; if (!s || s.status !== 'live') throw fail('SKILL_NOT_LIVE'); if (!crew) throw fail('SKILL_RUNTIME_MISSING');
  const day = dayOf(now), used = s.day === day ? s.usedToday || 0 : 0; if (used >= s.dailyLimit) throw fail('SKILL_DAILY_LIMIT');
  cur[s.name] = { ...s, day, usedToday: used + 1, runs: (s.runs || 0) + 1, lastRun: now.toISOString() }; S().put(cur);
  const SA = require('../core/standing-approvals'); const byName = tools();
  const grant = t => s.tools.includes(t) && !FORBIDDEN.test(t) && SA.classify(t, byName).grantable === true;
  const out = await crew.delegate('skill:' + s.name, String(input == null || input === '' ? s.purpose : typeof input === 'string' ? input : JSON.stringify(input)).slice(0, LIMITS.inputMax), channel, { spec: specOf(s), grant });
  return { skill: s.name, usedToday: used + 1, dailyLimit: s.dailyLimit, output: out };
}

// Proaktif oneri (LLM'siz, salt-okunur): kullanicinin son gunlerde tekrar ettigi istekler. Canli bir skill'in zaten karsiladigi istek listelenmez.
function candidates({ days = 14, now = new Date(), rows = null } = {}) {
  const since = new Date(now.getTime() - days * 864e5); const pad = n => String(n).padStart(2, '0'); const from = since.getFullYear() + '-' + pad(since.getMonth() + 1) + '-' + pad(since.getDate()) + ' 00:00:00';
  const msgs = rows || S().messages(from); const groups = new Map();
  for (const m of msgs) { const raw = String(m.content || '').replace(/\s+/g, ' ').trim(); if (raw.length < 12 || raw.length > 240 || /^\[/.test(raw)) continue;
    const words = fold(raw).replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(w => w.length > 2 && !/^\d+$/.test(w)); if (words.length < 3) continue; const key = words.slice(0, 4).join(' ');
    const g = groups.get(key) || { key, sample: raw.slice(0, 160), count: 0, last: m.ts }; g.count++; if (String(m.ts) > String(g.last)) g.last = m.ts; groups.set(key, g); }
  const live = Object.values(all()).filter(s => s.status === 'live').map(s => fold(s.purpose + ' ' + s.title));
  return [...groups.values()].filter(g => g.count >= LIMITS.minRepeat && !live.some(p => g.key.split(' ').filter(w => p.includes(w)).length >= 3)).sort((a, b) => b.count - a.count).slice(0, 5)
    .map(g => ({ request: g.sample, times: g.count, last: g.last, suggestion: 'Bu istegi ' + g.count + ' kez yaptiniz; tek adimda calisan bir skill onerebilirim.' }));
}
// Sistem talimati icin kisa satir (yalniz canli skill'ler)
function promptLine() { const max = require('../core/limits').SKILL_PURPOSE_MAX || 48; const l = list().filter(s => s.status === 'live'); return l.length ? "ONAYLI SKILL'LER (skill_use ile): " + l.map(s => s.name + ' = ' + s.purpose.slice(0, max)).join('; ') : ''; }

const TOOLS = [
  { name: 'skill_candidates', risk: 'read', description: 'Kullanicinin son gunlerde tekrar ettigi istekleri listeler (skill onerisi icin). Uygun bir aday varsa kullaniciya "bunu skill yapayim mi" diye SOR; kabul ederse skill_suggest cagir.',
    parameters: { type: 'object', properties: { days: { type: 'integer' } } }, run: a => candidates({ days: Number.isInteger(a && a.days) ? Math.max(3, Math.min(60, a.days)) : 14 }) },
  { name: 'skill_suggest', risk: 'internal', description: 'Yeni bir skill ONERIR: tanimi dogrular, kum havuzunda (yan etkili araclar calismadan) sinar ve kullanicinin ONAYINA sunar. Onaylanirsa skill hemen canliya gecer. name: kucuk-harf-tireli; instructions: skill calisinca izlenecek adimlar; tools: yalniz gereken mevcut araclar (en cok 8). Guvenlik, kendini degistirme, kabuk ve hesap baglama araclari alinamaz.',
    parameters: { type: 'object', required: ['name', 'purpose', 'instructions', 'tools'], properties: { name: { type: 'string' }, title: { type: 'string' }, purpose: { type: 'string' }, instructions: { type: 'string' }, tools: { type: 'array', items: { type: 'string' } }, dailyLimit: { type: 'integer' }, example: { type: 'string', description: 'Sinama icin ornek girdi' } } },
    run: (a, c) => propose(a, { crew: c && c.services && c.services.crew, agent: c && c.services && c.services.crew && c.services.crew.agent }) },
  { name: 'skill_approve', risk: 'write', internalOnly: true, description: 'Onerilen bir skill i canliya alir. HER ZAMAN onay kuyrugundan gecer.', parameters: { type: 'object', properties: { name: { type: 'string' }, hash: { type: 'string' }, reason: { type: 'string' } }, required: ['name', 'hash'] }, run: a => approve(a) },
  { name: 'skill_use', risk: 'internal', description: 'Onayli canli bir skill calistirir.',
    parameters: { type: 'object', required: ['name'], properties: { name: { type: 'string' }, input: { type: 'string' } } }, run: (a, c) => use(a.name, a.input, { crew: c && c.services && c.services.crew }) },
  { name: 'skill_live_list', risk: 'read', description: 'Onerilen, canli ve kapatilmis skill lerin listesi (amac, araclar, gunluk tavan, bugunku kullanim).', parameters: { type: 'object', properties: {} }, run: () => list() },
  { name: 'skill_disable', risk: 'internal', description: 'Canli bir skill i kapatir (silmez). Kullanici istediginde kullan.', parameters: { type: 'object', required: ['name'], properties: { name: { type: 'string' } } }, run: a => disable(a.name) },
];
// Tek tanim (magaza disa aktarma icin; salt-okunur kopya). Talimat metni kayitta gizli deger taramasindan gecmistir.
function get(name) { const s = all()[String(name || '')]; return s ? { name: s.name, title: s.title, purpose: s.purpose, instructions: s.instructions, tools: [...(s.tools || [])], dailyLimit: s.dailyLimit, status: s.status } : null; }
module.exports = { VERSION, KEY, LIMITS, FORBIDDEN, validate, toolClasses, propose, approve, use, list, get, disable, candidates, promptLine, hashOf, specOf, useStore, TOOLS };
