// Mergen OS - Toplu onay / red (approval-bulk/1). Kullanici istegi 2026-10-17: "Submit all eklediysek onay kutusunda da approve all olmali."
// Kural review.groupApprovals ile ayni ve burada SUNUCUDA zorunlu: toplu ONAY yalniz kalici izne acik ve geri alinabilir araclarda
// (guvenlik duzlemi, birebir onay -yayin, kod, kurulum- ve geri alinamaz turler tek tek); toplu RED her grupta (reddetmek bir sey calistirmaz).
// Render onaylarinda gunluk render tavani: yalniz kalan hak kadar onaylanir (fazlasi tavana takilip 'basarisiz' dusmesin), gerisi bekler.
// 2026-10-24: is sirasindaki bos yer de sinirdir (17 Ekim'de 69 onayin 54'u 'Is sirasi dolu (12)' ile dustu); fazlasi onay kuyrugunda bekler.
// Gerekce (yeni dosya): review.js salt-okunurdur; karar vermek agent.decide uzerinden yapilir, burada yalniz sira ve sinir uygulanir.
'use strict';
const VERSION = 'approval-bulk/1';
const MAX = 100;
const fail = code => Object.assign(new Error(code), { code });

// Bir arac icin toplu onayin ust siniri (null = sinir yok). Render: gunluk kalan hak ile is sirasindaki bos yerin kucugu.
function dailyLeft(deps) { try { const s = (deps.renderMode || require('../video/render-mode')).status(); return s.enabled ? Math.max(0, Number(s.remainingToday) || 0) : 0; } catch (e) { return 0; } }
function queueFree(deps) { try { return Math.max(0, Number((deps.jobs || require('../core/jobs')).free()) || 0); } catch (e) { return 0; } }
function capFor(tool, deps = {}) {
  if (tool !== 'video_studio_render') return null;
  return Math.min(dailyLeft(deps), queueFree(deps));
}
function classify(tool, deps = {}) { try { return (deps.standing || require('../core/standing-approvals')).classify(tool) || {}; } catch (e) { return { grantable: false }; } }
const batchOk = c => c.grantable === true && c.irreversible !== true;

// Bekleyen gruplar + toplu onay hakki (salt-okunur). rows: approvals satirlari.
function groups(rows, deps = {}) {
  const R = require('./review'); const g = R.groupApprovals(rows, t => classify(t, deps));
  return { version: VERSION, groups: g.groups.map(x => ({ tool: x.tool, count: x.count, batchApprove: x.batchApprove, why: x.why, cap: x.batchApprove ? capFor(x.tool, deps) : null, oldest: x.oldest })) };
}

// Toplu karar. { tool, action: approve|reject, ids? }. ids verilmezse gruptaki bekleyenlerin hepsi (en eskiden). decide: agent.decide.
async function decide({ tool, action, ids } = {}, { decide, rows, killed = () => false } = {}, deps = {}) {
  if (!['approve', 'reject'].includes(action)) throw fail('BULK_ACTION_INVALID');
  if (typeof decide !== 'function') throw fail('BULK_QUEUE_UNAVAILABLE');
  const t = String(tool || ''); if (!t) throw fail('BULK_TOOL_REQUIRED');
  if (action === 'approve' && !batchOk(classify(t, deps))) return { ok: false, reasonCode: 'BULK_APPROVE_NOT_ALLOWED', message: 'Bu tur onaylar tek tek verilir.' };
  if (action === 'approve' && killed()) return { ok: false, reasonCode: 'KILL_SWITCH_ACTIVE', message: 'Kill switch acik; onay verilmedi.' };
  const want = Array.isArray(ids) && ids.length ? new Set(ids.map(Number)) : null;
  const pend = (rows || []).filter(r => r && r.status === 'pending' && r.tool === t && (!want || want.has(Number(r.id)))).sort((a, b) => a.id - b.id).slice(0, MAX);
  const cap = action === 'approve' ? capFor(t, deps) : null; const take = cap == null ? pend : pend.slice(0, cap);
  const queueBound = cap != null && queueFree(deps) < dailyLeft(deps);   // sinir is sirasindan mi geliyor (karar oncesi olculur)
  const results = [];
  for (const r of take) { try { const d = await decide(r.id, action === 'approve'); results.push({ id: r.id, status: d && d.status }); } catch (e) { results.push({ id: r.id, status: 'error', error: String(e.message).slice(0, 120) }); } }
  const left = pend.length - take.length + results.filter(x => x.status === 'pending').length;   // sira dolu donen onay da bekler
  return { ok: true, version: VERSION, tool: t, action, done: results.filter(x => x.status === 'done' || x.status === 'rejected').length, decided: results.length, left, cap, results,
    message: left > 0 && cap != null ? `${take.length} onaylandi; ${left} bekliyor (` + (queueBound ? 'is sirasi dolu; sira bosalinca yeniden onaylayin' : 'bugunku render hakki doldu, yarin onaylanabilir') + ').' : `${results.length} karar verildi.` };
}

module.exports = { VERSION, MAX, capFor, groups, decide };
