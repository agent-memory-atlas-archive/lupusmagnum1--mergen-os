// Mergen OS - Gelir & Operasyon panosu (F3). Yalnizca yerel DB'den OKUR; dis API cagirmaz, sayi uydurmaz.
// Gelir uc ayri kovada gosterilir:
//  confirmed : platformdan senkronlanan (ornek: Gumroad urun satislari; platform_ids dolu)
//  pending   : kullanicinin elle kaydettigi (ledger income, affiliate gelir girisi) — dogrulanmamis
//  estimated : Mergen gelir TAHMINI YAPMAZ (her zaman bos). value.js'in "is gucu degeri" ayri ve "gelir degildir" etiketli.
// Trade ayri, riskli modul olarak raporlanir; icerik geliriyle toplanmaz.
const fs = require('fs');
const path = require('path');
const { db, DATA_DIR } = require('./core/db');
const policy = require('./core/model-policy');

// USD / 1M token. Liste fiyati tahminidir; fatura Google AI Studio'dan dogrulanmalidir.
const PRICES = {
  // Bulut gorseli (cloud-image.js): gorsel basina 1290 cikti belirteci x 30 $/1M = ~0,039 $
  'vertex:gemini-2.5-flash-image': { in: 0.30, out: 30.0, basis: 'liste fiyati: gorsel basina ~0,039 $ (tahmini)' },
  'gemini:gemini-2.5-flash-image': { in: 0.30, out: 30.0, basis: 'liste fiyati: gorsel basina ~0,039 $ (tahmini)' },
  'gemini:gemini-2.5-flash': { in: 0.30, out: 2.50, basis: 'liste fiyati (tahmini)' },
  'gemini:gemini-2.5-flash-lite': { in: 0.10, out: 0.40, basis: 'liste fiyati (tahmini)' },
  'gemini:gemini-2.5-pro': { in: 1.25, out: 10.0, basis: 'liste fiyati, <=200k baglam (tahmini)' },
  'gemini:gemini-flash-latest': { in: 0.30, out: 2.50, basis: 'flash fiyati varsayildi (eski kayit)' },
  'vertex:gemini-2.5-pro': { in: 1.25, out: 10.0, basis: 'Vertex AI liste fiyati ($10/ay Pro kredi havuzu)' },
  'vertex:gemini-2.5-flash': { in: 0.30, out: 2.50, basis: 'Vertex AI liste fiyati ($10/ay Pro kredi havuzu)' },
  'vertex:gemini-2.5-flash-lite': { in: 0.10, out: 0.40, basis: 'Vertex AI liste fiyati ($10/ay Pro kredi havuzu)' },
  // 2026-10-25: Vertex'te 2.5 ailesi kaldirildi; varsayilan model gemini-3.5-flash (model-policy VERTEX_DEFAULT_MODEL).
  // 3.5 Flash resmi fiyat sayfasindan kalkti (yerini 3.6 aldi); $1.50/$9.00 ucuncu taraf listelerinden. 3.5 Flash-Lite ve 3.6 Flash ai.google.dev/pricing'den.
  'vertex:gemini-3.5-flash': { in: 1.50, out: 9.00, basis: 'Vertex AI liste fiyati, 3. taraf kaynak (tahmini; $10/ay Pro kredi havuzu)' },
  'vertex:gemini-3.5-flash-lite': { in: 0.30, out: 2.50, basis: 'Vertex AI liste fiyati ($10/ay Pro kredi havuzu)' },
  'vertex:gemini-3.6-flash': { in: 1.50, out: 7.50, basis: 'Vertex AI liste fiyati ($10/ay Pro kredi havuzu)' },
  'gemini:gemini-3.5-flash': { in: 1.50, out: 9.00, basis: 'liste fiyati, 3. taraf kaynak (tahmini)' },
  'gemini:gemini-3.5-flash-lite': { in: 0.30, out: 2.50, basis: 'liste fiyati (tahmini)' },
  'gemini:gemini-3.6-flash': { in: 1.50, out: 7.50, basis: 'liste fiyati (tahmini)' },
};
const NO_DATA = 'veri bagli degil';

const q = (sql, ...a) => { try { return db.prepare(sql).get(...a) || {}; } catch (e) { return {}; } };
const all = (sql, ...a) => { try { return db.prepare(sql).all(...a); } catch (e) { return []; } };
const byCurrency = rows => rows.reduce((o, r) => { const c = r.currency || 'USD'; o[c] = +((o[c] || 0) + (Number(r.amount) || 0)).toFixed(2); return o; }, {});

function pipeline() {
  const map = { draft: ['idea', 'planned', 'draft', 'script'], approval: ['qc', 'awaiting_approval', 'pending'], rendering: ['queued', 'rendering'], ready: ['ready'], published: ['published'], failed: ['failed'], archived: ['archived'] };
  const rows = all('SELECT status, COUNT(*) n FROM content GROUP BY status'); const out = { source: 'content tablosu' }; const seen = new Set();
  for (const [k, sts] of Object.entries(map)) { out[k] = rows.filter(r => sts.includes(r.status)).reduce((a, r) => a + r.n, 0); sts.forEach(s => seen.add(s)); }
  out.other = rows.filter(r => !seen.has(r.status)).reduce((a, r) => a + r.n, 0);
  out.pendingPublishApprovals = q("SELECT COUNT(*) n FROM approvals WHERE status='pending' AND tool IN ('youtube_publish','product_publish')").n || 0;
  try { out.longformJobs = all('SELECT stage, status, COUNT(*) n FROM pipeline_jobs GROUP BY stage, status'); } catch (e) { out.longformJobs = []; }
  return out;
}

function channels(services) {
  const yt = services && services.youtube; const connected = !!(yt && yt.connected && yt.connected());
  const vp = q('SELECT COUNT(*) n, SUM(views) v, SUM(likes) l, SUM(comments) c, MAX(ts) last FROM video_perf');
  const snaps = all('SELECT platform, day, followers, views, engagement FROM social_snap WHERE day=(SELECT MAX(day) FROM social_snap s2 WHERE s2.platform=social_snap.platform)');
  const platforms = ['youtube', 'instagram', 'tiktok', 'x'].map(p => {
    const s = snaps.find(r => r.platform === p);
    if (p === 'youtube' && connected && (vp.n || s)) return { platform: p, source: 'YouTube Data API (salt-okunur senkron)', connected: true, followers: s ? s.followers : null, views: vp.v || (s ? s.views : null), videos: vp.n || 0, likes: vp.l || 0, comments: vp.c || 0, lastSync: vp.last || (s && s.day) || null };
    return { platform: p, connected: p === 'youtube' ? connected : false, data: NO_DATA };
  });
  return { platforms };
}

function revenue() {
  const verifiedRows = all("SELECT 'gumroad' source, revenue amount, 'USD' currency FROM products WHERE platform_ids IS NOT NULL AND platform_ids!='' AND revenue>0");
  const ledgerRows = all("SELECT amount, currency FROM ledger WHERE kind='income'");
  const affRows = all('SELECT amount, currency FROM aff_revenue');
  let workValue = null; try { const v = require('./value').summary('month'); workValue = { note: 'Otomasyonun kazandirdigi tahmini is gucu degeri. GELIR DEGILDIR.', ...v }; } catch (e) {}
  return {
    confirmed: verifiedRows.length ? { totals: byCurrency(verifiedRows), count: verifiedRows.length, source: 'Platform senkronu (Gumroad urun satislari)' } : { data: NO_DATA, howTo: 'Gumroad gibi bir satis platformu baglanip senkron calistiginda burada gorunur.' },
    pending: (ledgerRows.length || affRows.length) ? { totals: byCurrency([...ledgerRows, ...affRows]), count: ledgerRows.length + affRows.length, source: 'Kullanici girisi (kasa defteri, affiliate gelir kaydi) — dogrulanmamis' } : { data: NO_DATA },
    estimated: { data: 'Mergen gelir tahmini yapmaz.' },
    workValue,
  };
}

function llmUsage(llm, days = 30) {
  const rows = all(`SELECT provider, model, SUM(calls) calls, SUM(tin) tin, SUM(tout) tout FROM llm_usage WHERE day >= date('now','localtime','-${Math.max(1, Math.min(365, days | 0))} days') GROUP BY provider, model ORDER BY calls DESC`);
  let total = 0; const out = rows.map(r => {
    const p = require('./core/llm-prices').priceFor(r.provider, r.model);   // yerlesik tablo + kullanicinin girdigi fiyatlar; bilinmiyorsa null
    const cost = p ? +((r.tin / 1e6) * p.in + (r.tout / 1e6) * p.out).toFixed(4) : null; if (cost) total += cost;
    return { provider: r.provider, model: r.model, calls: r.calls, tokensIn: r.tin, tokensOut: r.tout, estCostUSD: cost, priceBasis: p ? p.basis : 'fiyat girilmedi' };
  });
  const unpriced = out.filter(r => r.estCostUSD === null).map(r => r.provider + ':' + r.model);
  return { periodDays: days, rows: out, estTotalUSD: +total.toFixed(4), unpricedModels: unpriced, unpricedNote: unpriced.length ? 'Bu modellerin fiyati girilmedi; harcamalari toplama DAHIL DEGIL ve butce korumasi onlari goremez. /llm sayfasindan fiyat girin.' : '', note: 'Maliyetler token sayisi x liste fiyati tahminidir; kesin tutar icin saglayici faturasina bakin.', policy: llm ? llm.describe() : policy.label(policy.resolve()), lastError: llm && llm.lastError ? llm.lastError : null, lastOk: llm && llm.lastOk ? llm.lastOk : null };
}

function servicesHealth(services) {
  const out = [];
  try { for (const s of services.integrations.list()) out.push({ id: s.id, label: s.label, state: s.state, lastSync: s.lastSync, lastError: s.lastError }); } catch (e) {}
  const add = (id, label, state, extra = {}) => out.push({ id, label, state, ...extra });
  // Kayitli token/anahtar hesap baglantisinin dogrulandigi anlamina gelmez: dogrulama sinyali olmadan en fazla 'available'
  try { add('youtube', 'YouTube', services.youtube && services.youtube.connected() ? 'available' : 'unconfigured', { detail: services.youtube && services.youtube.connected() ? 'OAuth belirteci kayitli; hesap baglantisi dogrulanmadi. Yukleme/yayin her zaman onayli.' : 'Yukleme/yayin her zaman onayli' }); } catch (e) {}
  add('telegram', 'Telegram', process.env.TELEGRAM_BOT_TOKEN ? 'available' : 'unconfigured', { detail: process.env.TELEGRAM_BOT_TOKEN ? 'Bot belirteci kayitli; baglanti dogrulanmadi. Yalnizca sahibine bildirim.' : 'Yalnizca sahibine bildirim' });
  add('slack-bridge', 'Slack (bildirim koprusu)', process.env.SLACK_BOT_TOKEN ? 'available' : 'unconfigured', { detail: process.env.SLACK_BOT_TOKEN ? 'Bot belirteci kayitli; baglanti dogrulanmadi.' : '' });
  const lastErr = q("SELECT action, ts FROM audit WHERE ok=0 ORDER BY id DESC LIMIT 1");
  return { services: out, lastAuditError: lastErr.action ? { action: lastErr.action, ts: lastErr.ts } : null };
}

function approvals() {
  return { pending: q("SELECT COUNT(*) n FROM approvals WHERE status='pending'").n || 0,
    top: all("SELECT id, tool, reason, ts FROM approvals WHERE status='pending' ORDER BY id DESC LIMIT 10"),
    nextWorkflows: all('SELECT id, name, next_run FROM schedules WHERE enabled=1 ORDER BY next_run LIMIT 5') };
}

function trade() {
  let cfg = {}; try { const r = db.prepare("SELECT v FROM trade_state WHERE k='cfg'").get(); cfg = r ? JSON.parse(r.v) : {}; } catch (e) {}
  const o = q("SELECT COUNT(*) n, MAX(ts) last FROM trade_orders WHERE ts >= datetime('now','localtime','-30 days')");
  return { risk: 'YUKSEK RISK — icerik gelirinden ayri; kar/zarar gercek para olabilir.', mode: cfg.mode || null, enabled: !!cfg.enabled, orders30d: o.n || 0, lastOrder: o.last || null, note: 'Emir/mod degisikligi onay gerektirir.' };
}

function collect(services = {}, llm = null) {
  return { generatedAt: new Date().toISOString(), pipeline: pipeline(), channels: channels(services), revenue: revenue(), llm: llmUsage(llm), health: servicesHealth(services), approvals: approvals(), trade: trade(), goals: (() => { try { return require('./revenue/goals').report(); } catch (e) { return { data: NO_DATA }; } })() };
}

// Yerel disa aktarim: yalnizca data/exports altina. Onay kuyrugundan (ops_export araci) cagrilir.
function exportTo(format = 'json', services = {}, llm = null) {
  require('./core/safety').assertAllowed('disa aktarim (dosya yazma)');
  const fmt = format === 'csv' ? 'csv' : 'json';
  const dir = path.join(DATA_DIR, 'exports'); fs.mkdirSync(dir, { recursive: true });
  const d = collect(services, llm); const stamp = d.generatedAt.replace(/[:.]/g, '-');
  const file = path.join(dir, `ops-${stamp}.${fmt}`);
  if (path.dirname(path.resolve(file)) !== path.resolve(dir)) throw new Error('Gecersiz disa aktarim yolu');
  if (fmt === 'json') fs.writeFileSync(file, JSON.stringify(d, null, 2));
  else {
    const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`; const lines = [['bolum', 'anahtar', 'deger'].join(',')];
    for (const [k, v] of Object.entries(d.pipeline)) if (typeof v !== 'object') lines.push(['icerik', k, v].map(esc).join(','));
    for (const r of d.llm.rows) lines.push(['llm', `${r.provider}:${r.model}`, `${r.calls} cagri; ${r.tokensIn}/${r.tokensOut} token; ~$${r.estCostUSD ?? '?'}`].map(esc).join(','));
    for (const [b, v] of Object.entries(d.revenue)) if (b !== 'workValue') lines.push(['gelir', b, v.totals ? JSON.stringify(v.totals) : (v.data || '')].map(esc).join(','));
    lines.push(['onay', 'bekleyen', d.approvals.pending].map(esc).join(','));
    fs.writeFileSync(file, '﻿' + lines.join('\r\n'));
  }
  return { file: path.relative(path.resolve(DATA_DIR, '..'), file), format: fmt };
}

module.exports = { collect, exportTo, PRICES, NO_DATA };
