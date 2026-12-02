// Mergen OS - Shadow Mode gozlemcisi (Faz 7). Mevcut ops Shadow Mode'u (etkili islemleri simule etme) DEGISTIRMEZ;
// yalnizca kullanicinin izin verdigi kapsamlarda (scope) mevcut kayitlari OKUR ve oneri uretir. Otomasyon BASLATMAZ, workflow OLUSTURMAZ.
const { db, audit } = require('../core/db');
const SCOPES = ['tools', 'skills', 'workflows'];
const KEY = 'shadowScopes';

function scopes() { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(KEY); const v = r ? JSON.parse(r.v) : []; return Array.isArray(v) ? v.filter(s => SCOPES.includes(s)) : []; } catch (e) { return []; } }
function setScopes(list, { by = 'user' } = {}) {
  if (!Array.isArray(list) || list.some(s => !SCOPES.includes(s))) throw new Error(`Gecersiz kapsam; izinli: ${SCOPES.join(', ')}`);
  db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  db.prepare('INSERT OR REPLACE INTO ops_state(k,v) VALUES (?,?)').run(KEY, JSON.stringify([...new Set(list)]));
  audit(by, 'shadow:scopes', JSON.stringify(list)); return scopes();
}
const q = (sql, ...a) => { try { return db.prepare(sql).all(...a); } catch (e) { return []; } };

function suggest({ days = 14, minRepeats = 5 } = {}) {
  const sc = scopes(); const items = [];
  if (!sc.length) return { enabled: false, scopes: [], items, autoStarted: 0, note: 'Gozlem kapsami secilmemis; hicbir sey gozlenmiyor.' };
  if (sc.includes('tools')) {
    for (const r of q(`SELECT tool, COUNT(*) n, SUM(ok) ok FROM proofs WHERE shadow=0 AND origin NOT IN ('workflow','approval') AND ts>datetime('now','localtime',?) GROUP BY tool HAVING n>=? ORDER BY n DESC LIMIT 10`, `-${days} days`, minRepeats))
      items.push({ scope: 'tools', kind: 'automation-opportunity', title: `${r.tool} son ${days} gunde ${r.n} kez elle calisti`, why: `Basari %${Math.round(r.ok / r.n * 100)}. Tekrarlayan is; zamanlanmis workflow TASLAGI dusunulebilir.`, draft: { tool: r.tool, schedule: 'kullanici belirler', mode: 'draft-only' }, autoStart: false });
  }
  if (sc.includes('skills')) {
    for (const t of require('./trust-ledger').summary()) {
      if (t.score != null && t.score < 60) items.push({ scope: 'skills', kind: 'skill-review', title: `${t.subject} guven skoru dusuk (${t.score})`, why: `${t.failure} hata, ${t.correction} duzeltme, ${t.rollback} geri alma. Modu draft-only'ye dusurmeyi veya incelemeyi dusunun.`, autoStart: false });
      else if (t.runs >= 10 && t.score >= 90 && t.rejected === 0) items.push({ scope: 'skills', kind: 'skill-promote', title: `${t.subject} istikrarli (${t.runs} calisma, skor ${t.score})`, why: 'Release Gate sonrasi daha genis kullanim degerlendirilebilir; otomatik yukseltme yapilmaz.', autoStart: false });
    }
  }
  if (sc.includes('workflows')) {
    try { const r = require('../operator/workflow-health').report(); for (const w of (r.rows || []).filter(x => ['degraded', 'failing'].includes(x.status)).slice(0, 10)) items.push({ scope: 'workflows', kind: 'workflow-fix', title: `Workflow #${w.id} ${w.name || ''}: ${w.status}`, why: (w.issues || []).join('; ') || 'saglik sorunu', autoStart: false }); } catch (e) {}
  }
  return { enabled: true, scopes: sc, items, autoStarted: 0, note: 'Yalnizca oneri; hicbir otomasyon baslatilmadi.' };
}
module.exports = { SCOPES, scopes, setScopes, suggest };
