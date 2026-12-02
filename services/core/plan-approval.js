'use strict';
// Mergen OS - Plan onayi (plan-approval/1). Kullanici karari 2026-10-20: "dondurmayi kaldir; izin sayisini azalt, yetkiyi genislet".
// Cok adimli bir is (en cok 8 adim) TEK onay kartinda, araclari ve argumanlariyla birlikte bir kez onaylanir; adimlar sirayla onaysiz calisir.
// Guvenlik cizgisi (kalici izinle ayni): plana YALNIZ kendi basina serbest (read/internal) ya da kalici izne acik (geri alinabilir) adimlar girer.
// Gonderme, yayin, silme, para, kabuk, program kurma, birebir onayli (EXACT_BOUND) ve guvenlik duzlemi araclari plana GIREMEZ: her biri yine
// kendi onayini ister. Calistirmada her adim yeniden denetlenir: kill switch, anayasa (block_tool, saatlik sinir, gece kurali), planli/arka plan
// kanalinda insan onayi (guard HUMAN_ONLY), dis icerik okunduktan sonra yalniz TAINT_SAFE adimlar onaysiz devam eder; digeri tek basina onay
// kuyruguna dusup plan orada durur. Her adim kanit (proof) ve denetim kaydi yazar. Onaylanan argumanlar birebir calisir (degistirilemez).
// Gecersiz plan onay kartina hic dusmez: risk 'internal' doner ve arac nedenini modele soyler (bolup ayri onay istemesi icin).
// Gerekce (yeni dosya): ajan cekirdegini buyutmeden, mevcut onay kuyrugu + kalici izin siniflamasi + guard uzerine tek arac.
const VERSION = 'plan-approval/1';
const LIMITS = Object.freeze({ steps: 8, title: 120, why: 160, resultMax: 600 });
const FORBIDDEN = new Set(['plan_run', 'delegate_to', 'delegate_parallel', 'tool_call', 'tool_inspect', 'kill_switch', 'ask_user', 'ui_session_start', 'ui_session_end']);
const fail = (code, message) => Object.assign(new Error(message || code), { code });
const byNameOf = () => require('./tools').byName;
const riskFor = (t, args, services) => { try { return typeof t.risk === 'function' ? t.risk(services || {}, args || {}) : t.risk; } catch (e) { return 'write'; } };

// Tek adim: { ok, risk, needsApproval } ya da { ok:false, reason }
function stepCheck(step, byName = byNameOf(), services = null) {
  const name = String((step && step.tool) || ''); const t = byName[name];
  if (!t) return { ok: false, reason: 'UNKNOWN_TOOL' };
  if (FORBIDDEN.has(name)) return { ok: false, reason: 'PLAN_FORBIDDEN_TOOL' };
  if (t.internalOnly) return { ok: false, reason: 'INTERNAL_ONLY' };
  const { APPROVAL_RISKS } = require('./risk'); const risk = riskFor(t, step.args, services);
  if (!APPROVAL_RISKS.has(risk)) return { ok: true, risk, needsApproval: false };
  if (typeof t.risk === 'function') return { ok: false, reason: 'DYNAMIC_RISK_NEEDS_OWN_APPROVAL' };
  const c = require('./standing-approvals').classify(name, byName);
  return c.grantable === true ? { ok: true, risk, needsApproval: true } : { ok: false, reason: c.reason === 'EXACT_APPROVAL_ONLY' && c.irreversible ? 'IRREVERSIBLE' : (c.reason || 'NOT_ALLOWED') };
}

// Model plani bir sarmalayicinin icinde gonderebiliyor ({spec:{steps}}, {args:{steps}}, {plan:{steps}}; canli 2026-11-12: iki kez "Plan bos",
// kart dusmedi, adimlar tek tek calisti). Yalniz bicim acilir; adim denetimi aynen gecerlidir.
function unwrap(a) { let o = a && typeof a === 'object' ? a : {}; for (let i = 0; i < 2 && !Array.isArray(o.steps); i++) { const k = ['spec', 'args', 'plan'].find(x => o[x] && typeof o[x] === 'object' && !Array.isArray(o[x])); if (!k) break; o = { title: o.title, ...o[k] }; } return o; }

function validate(a = {}, byName = byNameOf(), services = null) {
  a = unwrap(a); const steps = Array.isArray(a.steps) ? a.steps : [];
  if (!steps.length) throw fail('PLAN_EMPTY', 'Plan bos: steps listesi gerekli.');
  if (steps.length > LIMITS.steps) throw fail('PLAN_TOO_LONG', `Plan en cok ${LIMITS.steps} adim olabilir; ikiye bolun.`);
  const out = [], bad = [];
  steps.forEach((s, i) => {
    const args = s && typeof s.args === 'object' && s.args && !Array.isArray(s.args) ? s.args : {};
    const c = stepCheck({ tool: s && s.tool, args }, byName, services);
    if (!c.ok) bad.push(`${i + 1}) ${String((s && s.tool) || '?').slice(0, 60)}: ${c.reason}`);
    else out.push({ tool: String(s.tool), args, why: String((s && (s.why || s.reason)) || '').slice(0, LIMITS.why), needsApproval: c.needsApproval });
  });
  if (bad.length) throw fail('PLAN_STEP_NOT_ALLOWED', 'Plana giremeyen adimlar (geri alinamaz, birebir onayli ya da bilinmeyen; bunlari plan disinda ayri onayla iste): ' + bad.join('; '));
  return { title: String(a.title || 'Plan').slice(0, LIMITS.title), steps: out };
}

// Onay karti: hangi adimlar onaysiz calisacak; anti-kurallar varsa uyari notu eklenir (engellemez).
function describe(a = {}, { mind = null } = {}) {
  let v; try { v = validate(a); } catch (e) { return 'GECERSIZ PLAN: ' + e.message; }
  const lines = v.steps.map((s, i) => `${i + 1}) ${s.tool}${s.why ? ' - ' + s.why : ''} ${JSON.stringify(s.args).slice(0, 140)}`);
  let antiNote = '';
  if (mind) {
    try {
      const R = require('../operator/receipt');
      const matches = R.checkAntiRules(mind, v.steps.map(s => s.tool));
      if (matches.length > 0) {
        antiNote = ` · ⚠️ Uyarı: ${matches.map(m => `"${m.tool}" daha önce şu nedenle reddedildi: ${m.reason}`).join('; ')}`;
      }
    } catch (e) {}
  }
  return `PLAN (${v.steps.length} adim, tek onay): ${v.title} · ` + lines.join(' · ') + antiNote + ' · Geri alinamaz adim yok; dis icerik okunursa sonraki etkili adim ayrica sorulur.';
}

// Arac riski: gecerli plan onaya duser ('write'); gecersiz plan onay kartina dusmez, calisip nedenini soyler ('internal').
function risk(services, a) { try { validate(a || {}, byNameOf(), services); return 'write'; } catch (e) { return 'internal'; } }

async function run(a = {}, ctx = {}, deps = {}) {
  const byName = deps.byName || byNameOf();
  const v = validate(a, byName, ctx.services);   // gecersizse hata (onaysiz yolda da: model nedenini gorur)
  if (ctx.approved !== true || ctx.standing === true) throw fail('PLAN_APPROVAL_REQUIRED', 'Plan yalniz kullanici onayiyla calisir.');
  const guard = deps.guard || require('./guard'); const { APPROVAL_RISKS } = require('./risk'); const SA = require('./standing-approvals');
  const runTool = typeof ctx.runTool === 'function' ? ctx.runTool : null; if (!runTool) throw fail('PLAN_NO_RUNNER', 'Plan calistirici yok.');
  const channel = ctx.channel || 'hud'; const ops = ctx.services && ctx.services.ops; let tainted = false; const report = [];
  for (let i = 0; i < v.steps.length; i++) {
    const s = v.steps[i]; const t = byName[s.tool]; const label = `${i + 1}) ${s.tool}`;
    if (guard.killed()) { report.push(label + ': DURDU (kill switch)'); break; }
    const r = riskFor(t, s.args, ctx.services); const pol = guard.check(s.tool, r, { tainted, channel });
    if (pol.block) { report.push(label + ': ENGELLENDI - ' + pol.block); break; }
    const needs = APPROVAL_RISKS.has(r);
    const dynEscalated = needs && (!s.needsApproval || typeof t.risk === 'function' || !SA.classify(s.tool, byName).grantable);
    if (pol.escalate || dynEscalated || (needs && tainted && !SA.TAINT_SAFE.has(s.tool))) {
      const why = pol.escalate || (dynEscalated ? 'calisma aninda birebir onay gerektiren durum' : 'dis icerik okunduktan sonra ayrica onay');
      const q = typeof ctx.requestApproval === 'function' ? ctx.requestApproval(s.tool, { ...s.args, reason: `Plan "${v.title}" adim ${i + 1}: ` + why }) : null;
      report.push(label + `: AYRI ONAY BEKLIYOR${q && q.id ? ' (#' + q.id + ')' : ''}; plan burada durdu`); break;
    }
    let out, ok = true;
    try { out = await runTool(s.tool, s.args, { approved: needs ? true : undefined, plan: true, channel }); } catch (e) { ok = false; out = 'HATA: ' + e.message; }
    out = typeof out === 'string' ? out : JSON.stringify(out);
    if (ops && typeof ops.proof === 'function') { try { ops.proof(s.tool, s.args, out, ok, 'plan'); } catch (e) {} }
    const w = guard.wrapUntrusted(s.tool, out); if (w.tainted) tainted = true;
    report.push(`${label}: ${ok ? 'TAMAM' : 'BASARISIZ'} - ${String(w.text).slice(0, LIMITS.resultMax)}`);
    if (!ok) { report.push('Plan basarisiz adimda durdu; kalan adimlar calismadi.'); break; }
  }
  return `Plan "${v.title}" (${v.steps.length} adim):\n` + report.join('\n');
}

const TOOLS = [
  { name: 'plan_run', risk: (services, a) => risk(services, a), catalogHint: 'ornek args: {title:"Sabah hazirligi", steps:[{tool:"note_add", args:{text:"..."}, why:"not"}, {tool:"todo_add", args:{text:"..."}}]} (steps dogrudan args icinde; spec/plan sarmalayicisi yok)', description: 'Cok adimli bir isi TEK onayla yaptirir: steps = [{tool, args, why}] (en cok 8; araclar gercek adlariyla, argumanlar tam). Kullanici bir kez onaylar, adimlar sirayla onaysiz calisir. Yalniz okuma/ic araclar ve kalici izne acik (geri alinabilir) adimlar girer; gonderme, yayin, silme, para, program kurma, PowerShell ve birebir onayli araclar GIREMEZ (onlari ayri iste). Ayni anda 2+ onayli adim gerekecekse tek tek onay istemek yerine bunu kullan.',
    parameters: { type: 'object', required: ['steps'], properties: { title: { type: 'string' }, steps: { type: 'array', items: { type: 'object', required: ['tool'], properties: { tool: { type: 'string' }, args: { type: 'object' }, why: { type: 'string' } } } } } },
    run: (a, c) => run(a || {}, c || {}) },
];
module.exports = { VERSION, LIMITS, FORBIDDEN, stepCheck, unwrap, validate, describe, risk, run, TOOLS };
