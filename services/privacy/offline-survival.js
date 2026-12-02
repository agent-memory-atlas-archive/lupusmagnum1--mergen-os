// Mergen OS - Offline Survival bildirimi (Faz 8). Mevcut `ops.checkNet()` / `ops.offline` durumunu kullanir (ikinci ag denetcisi yok).
// Bulut yokken: yerel yetenekleri bildirir, bulut gerektiren istekleri GUVENLI ERTELEME listesine yazar (otomatik calistirilmaz),
// sahte basari uretmez. Baglanti gelince kullanici listeden yeniden istemelidir.
const { db } = require('../core/db');
db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
const KEY = 'offlineDeferred';
const MAX = 200;
const get = () => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(KEY); const v = r ? JSON.parse(r.v) : []; return Array.isArray(v) ? v : []; } catch (e) { return []; } };
const put = v => { try { db.prepare('INSERT OR REPLACE INTO ops_state(k,v) VALUES (?,?)').run(KEY, JSON.stringify(v.slice(-MAX))); } catch (e) {} };

function defer(tool, args = {}, channel = 'agent') {
  const S = require('../core/secret-scanner');
  const item = { tool: String(tool).slice(0, 60), args: S.redact(JSON.stringify(args || {})).slice(0, 400), channel, ts: new Date().toISOString(), autoRun: false };
  put([...get(), item]); return item;
}
function deferred() { return get(); }
function clear() { put([]); return { cleared: true }; }

function status(services = {}) {
  const ops = services.ops; const offline = !!(ops && ops.offline);
  let skills = []; try { skills = require('../skills/registry').list().filter(s => s.valid); } catch (e) {}
  const localLLM = process.env.MERGEN_LLM_DEV === '1';
  return {
    offline, checkedBy: ops ? 'ops.checkNet' : 'bilinmiyor (ops yok)',
    local: { skills: skills.filter(s => ['active', 'draft-only'].includes(s.mode)).map(s => s.name), approvals: true, killSwitch: true, memory: true, proofs: true, localLLM: localLLM ? 'gelistirici modunda acik secimle' : 'kapali (Gemini-first; otomatik yedek yok)' },
    unavailableOffline: ['Gemini sohbet/ajan', 'web_fetch ve haber', 'YouTube/sosyal islemler', 'Google ve Composio baglantilari', 'trade'],
    deferred: get().length, fakeSuccess: false,
    note: offline ? 'Internet yok: bulut isleri calistirilmadi ve ertelendi; baglanti gelince yeniden isteyin.' : 'Cevrimici.',
  };
}
module.exports = { status, defer, deferred, clear };
