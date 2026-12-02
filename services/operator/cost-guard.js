// Mergen OS - Cost Guard (Faz 3). LLM harcamasini butceyle karsilastirir: %80 uyari, %100 engel (fail-closed).
// Butce tanimli degilse engel yok (mevcut davranis korunur) ama panoda "butce tanimli degil" gorunur.
// Harcama tahmini ops-dashboard fiyat tablosuyla (liste fiyati) llm_usage'dan hesaplanir.
const { db } = require('../core/db');
db.exec(`CREATE TABLE IF NOT EXISTS cost_budgets (scope TEXT PRIMARY KEY, limit_usd REAL, warn_ratio REAL DEFAULT 0.8, updated TEXT DEFAULT (datetime('now','localtime')))`);
const SCOPES = { 'llm-daily': "day = date('now','localtime')", 'llm-weekly': "day >= date('now','localtime','-6 days')", 'llm-monthly': "day >= date('now','localtime','start of month')" };
const DEFAULT_VERTEX_CREDIT_USD = 10;
const round4 = n => Math.round((Number(n) || 0) * 1e4) / 1e4;

function vertexCreditLimit() {
  try {
    const r = db.prepare("SELECT v FROM ops_state WHERE k='vertex_credit_usd'").get();
    if (r && r.v !== undefined) { const v = Number(JSON.parse(r.v)); if (Number.isFinite(v) && v >= 0 && v <= 1000) return v; }
  } catch (e) {}
  const envVal = Number(process.env.VERTEX_MONTHLY_CREDIT_USD);
  if (Number.isFinite(envVal) && envVal >= 0 && envVal <= 1000) return envVal;
  return DEFAULT_VERTEX_CREDIT_USD;
}

function setVertexCredit(usd) {
  const n = Number(usd);
  if (!Number.isFinite(n) || n < 0 || n > 1000) throw new Error('Vertex aylik kredi 0-1000 USD arasinda olmalidir.');
  db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  db.prepare("INSERT OR REPLACE INTO ops_state(k,v) VALUES ('vertex_credit_usd', ?)").run(JSON.stringify(round4(n)));
  return vertexCreditStatus();
}

function vertexCreditStatus(rowsOverride) {
  const creditLimitUSD = vertexCreditLimit();
  let rows = rowsOverride;
  if (!Array.isArray(rows)) {
    try { rows = db.prepare(`SELECT provider, model, SUM(calls) calls, SUM(tin) tin, SUM(tout) tout FROM llm_usage WHERE ${SCOPES['llm-monthly']} AND provider='vertex' GROUP BY provider, model`).all(); }
    catch (e) { rows = []; }
  } else {
    rows = rows.filter(r => r && r.provider === 'vertex');
  }
  const c = require('../core/llm-prices').cost(rows);
  const spendUSD = round4(c.usd);
  const coveredUSD = round4(Math.min(creditLimitUSD, spendUSD));
  const overageUSD = round4(Math.max(0, spendUSD - creditLimitUSD));
  const remainingUSD = round4(Math.max(0, creditLimitUSD - spendUSD));
  const usedPct = creditLimitUSD > 0 ? Math.min(100, Math.round((spendUSD / creditLimitUSD) * 100)) : 100;
  return { creditLimitUSD, spendUSD, coveredUSD, overageUSD, remainingUSD, usedPct, exhausted: spendUSD >= creditLimitUSD };
}

function usage(scope) { try { return db.prepare(`SELECT provider, model, SUM(calls) calls, SUM(tin) tin, SUM(tout) tout FROM llm_usage WHERE ${SCOPES[scope]} GROUP BY provider, model`).all(); } catch (e) { return []; } }
// Harcama: yerlesik + kullanicinin girdigi fiyatlarla. Fiyati bilinmeyen bulut modeli 0 sayilir; unpriced() bunu gorunur kilar.
// Vertex AI ($10/ay Google AI Pro kredisi) kullanimi kredi dolana kadar cepten cikan harcamaya yansimaz; yalnizca krediyi asan kisim eklenir.
function spend(scope) {
  const total = require('../core/llm-prices').cost(usage(scope)).usd;
  try {
    const vRows = usage(scope).filter(r => r.provider === 'vertex');
    if (!vRows.length) return total;
    const scopeVertex = require('../core/llm-prices').cost(vRows).usd;
    const vc = vertexCreditStatus();
    const coveredInScope = Math.min(scopeVertex, vc.coveredUSD);
    return round4(Math.max(0, total - coveredInScope));
  } catch (e) { return total; }
}
function unpriced(scope) { return require('../core/llm-prices').cost(usage(scope)).unpriced.map(u => u.provider + ':' + u.model); }
function budgets() { try { return db.prepare('SELECT * FROM cost_budgets').all(); } catch (e) { return []; } }
function setBudget(scope, limitUsd, warnRatio = 0.8) {
  if (!SCOPES[scope]) throw new Error('Kapsam: ' + Object.keys(SCOPES).join(', '));
  if (limitUsd === null) { db.prepare('DELETE FROM cost_budgets WHERE scope=?').run(scope); return status(); }
  const l = Number(limitUsd); if (!(l > 0)) throw new Error('Butce pozitif bir USD degeri olmali.');
  db.prepare("INSERT OR REPLACE INTO cost_budgets(scope, limit_usd, warn_ratio, updated) VALUES (?,?,?,datetime('now','localtime'))").run(scope, l, Math.min(0.99, Math.max(0.1, Number(warnRatio) || 0.8)));
  return status();
}
function status() {
  const b = budgets();
  return Object.keys(SCOPES).map(scope => { const bud = b.find(x => x.scope === scope); const s = spend(scope);
    const up = unpriced(scope); const blind = up.length ? { unpricedModels: up, unpricedNote: 'Fiyati girilmemis model kullanimi var; bu harcama sayilamiyor.' } : {};
    if (!bud) return { scope, spendUSD: s, limitUSD: null, state: 'no-budget', note: 'Butce tanimli degil', ...blind };
    const ratio = s / bud.limit_usd; return { scope, spendUSD: s, limitUSD: bud.limit_usd, ratio: +ratio.toFixed(3), state: ratio >= 1 ? 'blocked' : ratio >= bud.warn_ratio ? 'warning' : 'ok', ...blind };
  });
}
// LLM cagrisindan once: { allow, warning?, reason? }
// st verilebilir (saf test/prova); verilmezse gercek durum okunur
// Kullaniciya giden metinde ham kapsam adi (llm-monthly) yerine donem adi (gece denemesi 2026-11-05 §2-11)
const PERIOD = { 'llm-daily': 'günlük', 'llm-weekly': 'haftalık', 'llm-monthly': 'aylık' };
const period = scope => PERIOD[scope] || scope;
function check(st = status()) { const blocked = st.find(x => x.state === 'blocked'); if (blocked) return { allow: false, reason: `Maliyet butcesi doldu (${period(blocked.scope)} tavan: ~$${blocked.spendUSD} / $${blocked.limitUSD}). Butceyi HUD > Operator sayfasindan artirin veya yarini bekleyin.` };
  const warn = st.find(x => x.state === 'warning'), blind = st.find(x => x.limitUSD !== null && x.unpricedModels && x.unpricedModels.length);
  return { allow: true, warning: warn ? `Butcenin %${Math.round(warn.ratio * 100)}'i kullanildi (${period(warn.scope)} tavan).` : blind ? `Butce korumasi su modelleri goremiyor (fiyat girilmedi): ${blind.unpricedModels.join(', ')}. /llm sayfasindan fiyat girin.` : null };
}
// Token Saver (Mercury 2, kullanici karari 2026-11-05): bir donemde butcenin uyari esigi (varsayilan %80) gecilince tavan dolmadan
// tasarruf: zor is bir kademe asagi (Pro yerine Vertex/Flash) ve sohbet gecmisi kisalir. Butce tanimli degilse hic devreye girmez.
function tokenSaver(st = status()) {
  const w = st.filter(x => x.state === 'warning').sort((a, b) => b.ratio - a.ratio)[0];
  return w ? { on: true, scope: w.scope, pct: Math.round(w.ratio * 100), note: `Token Saver açık: ${period(w.scope)} bütçenin %${Math.round(w.ratio * 100)}'i kullanıldı` } : { on: false };
}
// /butce sohbet komutu (modelsiz): donem harcamalari, tavanlar, Token Saver durumu
function budgetText(st = status()) {
  const lines = st.map(x => `${period(x.scope)}: ~$${x.spendUSD}${x.limitUSD !== null ? ` / $${x.limitUSD} (%${Math.round((x.ratio || 0) * 100)}${x.state === 'blocked' ? ', DOLDU' : x.state === 'warning' ? ', uyarı' : ''})` : ' (tavan yok)'}`);
  const ts = tokenSaver(st);
  lines.push(ts.on ? ts.note + ' — zor işler bir kademe aşağı, sohbet geçmişi kısaltıldı.' : 'Token Saver kapalı (uyarı eşiği geçilmedi).');
  if (!st.some(x => x.limitUSD !== null)) lines.push('Tavan tanımlı değil; HUD > Operatör sayfasından günlük/haftalık/aylık tavan girilebilir.');
  return lines.join('\n');
}
module.exports = { tokenSaver, budgetText, period, spend, unpriced, budgets, setBudget, status, check, SCOPES, vertexCreditStatus, setVertexCredit, DEFAULT_VERTEX_CREDIT_USD };
