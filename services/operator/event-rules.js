'use strict';
// Mergen OS - Tek cumlede olay kurali (event-rules/1). Kullanici karari 2026-10-23 ("hepsini kur").
// "Indirilenlere PDF fatura gelince Faturalar klasorune tasi", "patronumdan e-posta gelince bana haber ver ve yapilacaklara ekle".
// Zamanlanmis rutin (routines.js) saate baglidir; bu modul OLAYA baglidir. Tetikleyiciler: file (izlenen klasore yeni dosya; yerel),
// mail (Gmail aramasina uyan yeni e-posta; DIS ICERIK). Model cumleyi kurala cevirir; kural kurulmasi ONAYLIDIR (risk write).
// Guvenlik cizgisi (plan-approval ile ayni): eylemler yalniz plana girebilen araclardir (stepCheck: geri alinamaz, gonderme, silme,
// kabuk YOK). Calismada her adim yeniden denetlenir: kill switch, anayasa (guard.check), kanal 'workflow'. file tetikleyicisinde kalici
// izne acik (geri alinabilir) adimlar kural onayiyla calisir; mail tetikleyicisinde (dis icerik) yalniz serbest ve TAINT_SAFE adimlar
// onaysiz calisir, digeri onay kuyruguna duser. Yer tutucular ({file} {name} {subject} {from}) yalniz metin argumanlarina girer;
// dosya yolu izlenen klasorun icinde dogrulanir. Her calisma kanit (proof) ve denetim kaydi yazar.
// Gerekce (yeni dosya): yeni zamanlayici kurulmaz; kontrol proactive.js turunda yapilir. Veri data/event-rules.json (tracker-store).
const fs = require('fs');
const path = require('path');
const os = require('os');
const { DATA_DIR } = require('../core/db');
const Store = require('./tracker-store');

const VERSION = 'event-rules/1';
const FILE = () => path.join(DATA_DIR, 'event-rules.json');
const LIMITS = Object.freeze({ rules: 30, actions: 4, perCheck: 5, mails: 10, field: 200 });
const ACTION_EXTRA = new Set(['notify']);   // arac degil: centik balonu + telefon bildirimi
const fail = (code, message) => Object.assign(new Error(message || code), { code });

const load = () => { const r = Store.readJson(FILE()); return Array.isArray(r) ? r : []; };
const save = l => Store.writeJson(FILE(), l.slice(-LIMITS.rules));
const defaultFolder = () => require('../core/paths').userFolder('Downloads');   // tasinmis Indirilenler (ör. H:Downloads) dahil

function validate(a = {}) {
  const tr = a.trigger || {}; const type = tr.type === 'mail' ? 'mail' : tr.type === 'file' ? 'file' : null;
  if (!type) throw fail('RULE_TRIGGER', 'trigger.type file ya da mail olmali.');
  const trigger = type === 'file'
    ? { type, folder: path.resolve(String(tr.folder || defaultFolder())), match: String(tr.match || '').slice(0, 80) }
    : { type, query: String(tr.query || '').slice(0, 200) };
  if (type === 'file' && !fs.existsSync(trigger.folder)) throw fail('RULE_FOLDER', 'Izlenecek klasor yok: ' + trigger.folder);
  if (type === 'mail' && !trigger.query) throw fail('RULE_QUERY', 'mail tetikleyicisi icin Gmail aramasi (query) gerekli, ornek "from:patron@ornek.com".');
  const acts = Array.isArray(a.actions) ? a.actions.slice(0, LIMITS.actions) : [];
  if (!acts.length) throw fail('RULE_ACTIONS', 'En az bir eylem gerekli.');
  const PA = require('../core/plan-approval'); const bad = [];
  const actions = acts.map((s, i) => {
    const tool = String((s && s.tool) || ''); const args = s && s.args && typeof s.args === 'object' && !Array.isArray(s.args) ? s.args : {};
    if (!ACTION_EXTRA.has(tool)) { const c = PA.stepCheck({ tool, args }); if (!c.ok) bad.push(`${i + 1}) ${tool}: ${c.reason}`); }
    return { tool, args };
  });
  if (bad.length) throw fail('RULE_ACTION_NOT_ALLOWED', 'Kurala giremeyen eylemler (geri alinamaz, gonderme ya da bilinmeyen): ' + bad.join('; '));
  return { name: String(a.name || 'Kural').slice(0, 80), trigger, actions };
}

function describe(a = {}) {
  let v; try { v = validate(a); } catch (e) { return 'GECERSIZ KURAL: ' + e.message; }
  const when = v.trigger.type === 'file' ? `${v.trigger.folder} klasorune${v.trigger.match ? ' "' + v.trigger.match + '" iceren' : ''} yeni dosya gelince` : `Gmail'de "${v.trigger.query}" aramasina uyan yeni e-posta gelince`;
  return `OLAY KURALI "${v.name}": ${when} -> ` + v.actions.map((s, i) => `${i + 1}) ${s.tool} ${JSON.stringify(s.args).slice(0, 120)}`).join(' · ') +
    (v.trigger.type === 'mail' ? ' · E-posta dis icerik: serbest olmayan adimlar her seferinde ayrica onay ister.' : ' · Geri alinabilir adimlar her seferinde sormadan calisir; kalan her sey onay ister.');
}

function create(a = {}, ctx = {}) {
  const v = validate(a);   // gecersizse hata (onaysiz yolda da: model nedenini gorur)
  if (ctx.approved !== true || ctx.standing === true) throw fail('RULE_APPROVAL_REQUIRED', 'Kural yalniz kullanici onayiyla kurulur.');
  const list = load();
  const r = { id: Store.newId('kural'), ...v, enabled: true, createdAt: new Date().toISOString(), since: Date.now(), seen: [], runs: 0 };
  list.push(r); save(list);
  try { require('../core/db').audit('user', 'event_rule:create', `${r.id} ${r.name}`); } catch (e) {}
  return { ok: true, rule: r, note: describe(v) };
}

const clean = s => String(s || '').replace(/[\u0000-\u001f]/g, ' ').slice(0, LIMITS.field);
function fill(args, vars) {
  const out = {};
  for (const [k, v] of Object.entries(args || {})) out[k] = typeof v === 'string' ? v.replace(/\{(file|name|subject|from)\}/g, (_, n) => clean(vars[n] || '')) : v;
  return out;
}

// Saf: klasordeki yeni dosyalar (kural kurulduktan sonra, daha once gorulmemis)
function newFiles(rule, entries) {
  const seen = new Set(rule.seen || []); const m = String(rule.trigger.match || '').toLocaleLowerCase('tr');
  return entries.filter(e => e.mtime >= (rule.since || 0) && !seen.has(e.name) && !/\.(crdownload|part|tmp)$/i.test(e.name) && (!m || e.name.toLocaleLowerCase('tr').includes(m)));
}

async function runActions(rule, vars, { agent, services = {}, tainted }) {
  const guard = require('../core/guard'); const { byName } = require('../core/tools'); const { APPROVAL_RISKS } = require('../core/risk'); const SA = require('../core/standing-approvals');
  const report = [];
  for (const s of rule.actions) {
    if (guard.killed()) { report.push(s.tool + ': DURDU (kill switch)'); break; }
    const args = fill(s.args, vars);
    if (s.tool === 'notify') { const text = clean(args.text || `${rule.name}: ${vars.name || vars.subject || ''}`); try { services.eventBus && services.eventBus.emit('companion:nudge', { text }); } catch (e) {} try { await require('../core/push').send('Mergen', text, '/', { fallback: true }); } catch (e) {} report.push('notify: TAMAM'); continue; }
    const t = byName[s.tool]; if (!t) { report.push(s.tool + ': bilinmeyen arac'); continue; }
    let risk; try { risk = typeof t.risk === 'function' ? t.risk(services, args) : t.risk; } catch (e) { risk = 'write'; }
    const pol = guard.check(s.tool, risk, { tainted, channel: 'workflow' });
    if (pol.block) { report.push(s.tool + ': ENGELLENDI - ' + pol.block); break; }
    const needs = APPROVAL_RISKS.has(risk);
    const allowed = !pol.escalate && (!needs || (!tainted && typeof t.risk !== 'function' && SA.classify(s.tool, byName).grantable === true) || (tainted && SA.TAINT_SAFE.has(s.tool)));
    if (!allowed) { const q = agent.requestApproval(s.tool, { ...args, reason: `Olay kurali "${rule.name}": ${pol.escalate || 'bu adim ayrica onay ister'}` }, 'workflow'); report.push(`${s.tool}: ONAY BEKLIYOR (#${q.id})`); continue; }
    let out, ok = true;
    try { out = await agent.runTool(s.tool, args, { approved: needs ? true : undefined, plan: true, channel: 'workflow', wait: true }); } catch (e) { ok = false; out = 'HATA: ' + e.message; }
    try { services.ops && services.ops.proof(s.tool, args, typeof out === 'string' ? out : JSON.stringify(out), ok, 'event_rule'); } catch (e) {}
    report.push(`${s.tool}: ${ok ? 'TAMAM' : 'BASARISIZ'}`); if (!ok) break;
  }
  return report;
}

// proactive.js turunda cagrilir: her etkin kural icin yeni olaylara bakar
async function check({ agent, services = {}, ctx = {} } = {}) {
  if (!agent) return { ok: false, error: 'NO_AGENT' };
  try { if (require('../core/safety').TEST_MODE || require('../core/guard').killed()) return { ok: false, skipped: true }; } catch (e) { return { ok: false }; }
  const list = load(); const fired = [];
  for (const rule of list.filter(r => r.enabled)) {
    try {
      if (rule.trigger.type === 'file') {
        const dir = rule.trigger.folder; if (!fs.existsSync(dir)) continue;
        // mtime: kopyalanan dosya eski degistirme tarihini korur (Windows); olusturma tarihi de sayilir
        const entries = fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isFile()).map(d => { const p = path.join(dir, d.name); let st = null; try { st = fs.statSync(p); } catch (e) {} return st ? { name: d.name, full: p, mtime: Math.max(st.mtimeMs, st.birthtimeMs || 0) } : null; }).filter(Boolean);
        for (const f of newFiles(rule, entries).slice(0, LIMITS.perCheck)) {
          if (path.dirname(path.resolve(f.full)) !== path.resolve(dir)) continue;   // yol kacisi yok
          const report = await runActions(rule, { file: f.full, name: f.name }, { agent, services, tainted: false });
          rule.seen = [...(rule.seen || []), f.name].slice(-200); rule.runs++; fired.push({ rule: rule.id, on: f.name, report });
        }
      } else {
        const MI = require('./mail-insights'); const s = MI.pickSearch && MI.pickSearch(); if (!s) continue;
        const mails = MI.asList(await s.tool.run({ [MI.argKey(s.tool, ['query', 'q'])]: 'newer_than:2d ' + rule.trigger.query, [MI.argKey(s.tool, ['max_results', 'page_size'])]: LIMITS.mails }, ctx)).map(MI.mailOf);
        const seen = new Set(rule.seen || []);
        for (const m of mails.filter(x => x.id && !seen.has(x.id)).slice(0, LIMITS.perCheck)) {
          if (!rule.primed) { seen.add(m.id); continue; }   // ilk tur: kurulmadan onceki e-postalar tetiklemez
          const report = await runActions(rule, { subject: m.subject, from: m.from }, { agent, services, tainted: true });
          seen.add(m.id); rule.runs++; fired.push({ rule: rule.id, on: m.subject.slice(0, 80), report });
        }
        rule.primed = true; rule.seen = [...seen].slice(-200);
      }
    } catch (e) { rule.lastError = String(e.message).slice(0, 160); }
  }
  save(list);
  if (fired.length) { try { require('../core/db').audit('mergen', 'event_rule:fired', JSON.stringify(fired).slice(0, 600)); } catch (e) {} }
  return { ok: true, fired };
}

function setEnabled(id, on) { const l = load(); const r = l.find(x => x.id === id); if (!r) return { ok: false, error: 'RULE_NOT_FOUND' }; r.enabled = !!on; save(l); return { ok: true, rule: r }; }
function remove(id) { const l = load(); const n = l.filter(x => x.id !== id); if (n.length === l.length) return { ok: false, error: 'RULE_NOT_FOUND' }; save(n); return { ok: true, removed: id }; }
const list = () => load().map(r => ({ id: r.id, name: r.name, trigger: r.trigger, actions: r.actions.map(a => a.tool), enabled: r.enabled, runs: r.runs, lastError: r.lastError || null }));

const TOOL = {
  name: 'event_rule',
  // create onayli; list/pause/resume/remove serbest (yalniz kullanicinin kendi kurallari)
  risk: (services, a) => { if ((a && a.action) !== 'create') return 'internal'; try { validate(a); return 'write'; } catch (e) { return 'internal'; } },
  description: 'Tek cumlede olay kurali ("su olunca sunu yap"). create: name, trigger {type:"file", folder (varsayilan Indirilenler), match} ya da {type:"mail", query (Gmail aramasi)}, actions [{tool, args}] (en cok 4; arac olmayan "notify" {text} centik + telefon bildirimi). Metin argumanlarinda {file} {name} {subject} {from} yer tutuculari. Gonderme/silme/geri alinamaz eylem giremez. Kural onayla kurulur. list, pause, resume, remove: id.',
  parameters: { type: 'object', properties: { action: { type: 'string', enum: ['create', 'list', 'pause', 'resume', 'remove'] }, id: { type: 'string' }, name: { type: 'string' },
    trigger: { type: 'object', properties: { type: { type: 'string', enum: ['file', 'mail'] }, folder: { type: 'string' }, match: { type: 'string' }, query: { type: 'string' } } },
    actions: { type: 'array', items: { type: 'object', required: ['tool'], properties: { tool: { type: 'string' }, args: { type: 'object' } } } } } },
  run: (a = {}, ctx = {}) => {
    const act = a.action || 'list';
    if (act === 'create') return create(a, ctx);
    if (act === 'pause' || act === 'resume') return setEnabled(String(a.id || ''), act === 'resume');
    if (act === 'remove') return remove(String(a.id || ''));
    return { version: VERSION, rules: list() };
  },
};

module.exports = { VERSION, LIMITS, validate, describe, create, fill, newFiles, check, list, TOOL };
