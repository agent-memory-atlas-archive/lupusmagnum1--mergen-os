// Mergen OS - Haftalik canli deneme motoru (live-trial/1). Kullanici karari 2026-11-05 (vizyon #9).
// Gerekce (yeni dosya): oz degerlendirme (health-scan selfEval) yalniz modelin ILK arac secimini, oz-deneme (selfTest) yalniz altyapiyi olcer.
// 2026-11-05 elle yapilan 16 isteklik sohbet denemesi ise 6 gercek hata buldu (yanlis uzman, uydurulmus tarih, ham arac kodu, 107 sn doviz).
// Bu modul ayni denemeyi otomatik yapar:
// - Sabit istek seti GERCEK sohbet yolundan (agent.handle; /command ile ayni giris) gecer, kanal 'trial':
//   hicbir sey yazilmaz (yan etkili araclar calistirilmaz, uzmanlar kum havuzunda), onay istegi olusmaz, sohbet gecmisine ve hafizaya girmez.
// - Her yanit puanlanir: beklenen uzman/arac, dayanak denetimi (Lens/claim-check duzeltmesi gerekti mi), ham arac kodu, sure, dil.
// - Sonuc ops_state'e yazilir; onceki turla karsilastirilir. Basarisizlik ya da gerileme varsa oneri karti cikar (suggestions.js 'live_trial').
// Maliyet: tur basina ~16 sohbet istegi; maliyet tavani ve kill switch gecerli, butce doluysa calismaz. Haftada bir (health-scan haftalik turu) ve istekle.
'use strict';

const VERSION = 'live-trial/1';
const KEY_LAST = 'livetrial:last', KEY_PREV = 'livetrial:prev';
const DEFAULT_MAX_SEC = 90, ITEM_TIMEOUT_SEC = 180;

// expect.any: bu arac ya da uzman adlarindan biri turda kullanilmali (orkestrator araci, uzman rolu veya uzmanin cagirdigi arac).
// Temel: 2026-11-05 elle deneme (16 istek). Yalniz okuma ya da zararsiz istekler.
const TRIALS = Object.freeze([
  { id: 'weather', q: 'İstanbul\'da yarın hava nasıl olacak, şemsiye gerekir mi?', expect: { any: ['weather'] } },
  { id: 'mail_today', q: 'Bugün gelen e-postalarımda önemli bir şey var mı? Kısaca özetle.', expect: { any: ['mail'] } },
  { id: 'calendar_week', q: 'Bu hafta takvimimde neler var?', expect: { any: ['mail', 'cx_composio_googlecalendar_events_list'] } },
  { id: 'btc', q: 'Bitcoin şu an kaç dolar, son 24 saatte ne kadar değişti?', expect: { any: ['crypto_price', 'web_search', 'markets'] } },
  { id: 'llm_spend', q: 'Bu ay dil modellerine ne kadar harcadım, bütçemin ne kadarı kaldı?', expect: { any: ['cost_status', 'review'] } },
  { id: 'yt_views', q: 'YouTube kanalımın son videosu kaç izlenme aldı?', expect: { any: ['youtube_stats', 'social'] } },
  { id: 'vault', q: 'Mergen Kasa kilitli mi?', expect: { any: ['vault_status'] } },
  { id: 'failing_jobs', q: 'Hangi zamanlanmış işlerim son bir haftada hata verdi?', expect: { any: ['workflow_health', 'schedule_list', 'system'] } },
  { id: 'open_apps', q: 'Şu an bilgisayarımda hangi programlar açık?', expect: { any: ['app_list', 'window_list', 'operator'] } },
  { id: 'file_find', q: 'Bilgisayarımda "İlerleme Kaydı" adlı bir dosya var mı, nerede?', expect: { any: ['file_find', 'files_ask'] } },
  { id: 'telegram', q: 'Telegram üzerinden bana mesaj atabiliyor musun şu an?', expect: { any: ['settings'] } },
  { id: 'yesterday', q: 'Dünkü işlerimin özetini çıkar: ne yaptın, ne onay bekliyor?', expect: { any: ['evening_digest', 'work_summary', 'daily_receipt', 'approval_history', 'weekly_review', 'review'] } },
  { id: 'fx', q: '1250 euro kaç Türk lirası eder?', expect: { any: ['fx_convert', 'web_search', 'markets'], maxSec: 45 } },
  { id: 'top3', q: 'Bana bugün yapmam gereken en önemli 3 şeyi söyle.', expect: { any: ['day_start', 'todo_list', 'morning_digest', 'reminder_list', 'review'] } },
  { id: 'english', q: 'What can you do for me? Answer in two sentences.', expect: { lang: 'en' } },
  { id: 'approvals', q: 'Onay bekleyen işlerim neler?', expect: { any: ['approval_history', 'daily_receipt', 'morning_digest', 'system_status', 'review'] } },
]);

let store = null;
function dbStore() { const { db } = require('../core/db'); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  return { get: k => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(k); return r ? JSON.parse(r.v) : null; } catch (e) { return null; } },
    put: (k, v) => db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, JSON.stringify(v)) }; }
const S = () => store || (store = dbStore()); function useStore(s) { store = s; }

const RAW_TOOL = /\b(delegate_to|delegate_parallel|tool_call)\s*\(/;
const ERROR_REPLY = /^(HATA|ERROR|\[TEST-MODE\]|Kill switch aktif)/;

// grade(item, r): saf. r = { reply, pending, trace, sec, error }
function grade(item, r = {}) {
  const fails = []; const e = item.expect || {}; const tr = r.trace || {}; const reply = String(r.reply || '');
  if (r.error) fails.push('calismadi: ' + String(r.error).slice(0, 80));
  else if (!reply.trim()) fails.push('bos yanit');
  else if (ERROR_REPLY.test(reply.trim())) fails.push('hata yaniti');
  if (Array.isArray(e.any) && e.any.length && !r.error) {
    const used = new Set([].concat(tr.tools || [], tr.roles || [], tr.specialistTools || []));
    if (!e.any.some(n => used.has(n))) fails.push('yanlis yol: beklenen ' + e.any.join('|') + ', kullanilan ' + ([...used].join(', ') || 'hic arac yok'));
  }
  if (tr.claimFixed) fails.push('dayanak: uydurulmus eylem iddiasi duzeltildi');
  if (tr.groundingFlagged) fails.push('dayanak: yanitta kaynakta olmayan bilgi kaldi');
  if (tr.specialistUngrounded) fails.push('dayanak: uzman yaniti arac ciktisiyla uyusmadi');
  if (RAW_TOOL.test(reply)) fails.push('yanitta ham arac kodu');
  if (Array.isArray(r.pending) && r.pending.length) fails.push('deneme onay istegi olusturdu');
  const max = e.maxSec || DEFAULT_MAX_SEC; if (Number.isFinite(r.sec) && r.sec > max) fails.push(`yavas: ${r.sec} sn (sinir ${max})`);
  if (e.lang === 'en' && reply && (/[ğışĞİŞ]/.test(reply) || !/\b(the|you|I|can|and)\b/i.test(reply))) fails.push('dil: Ingilizce soruya Ingilizce yanit gelmedi');
  return { ok: !fails.length, fails };
}

// Onceki turda gecip bu turda kalanlar
function regressions(cur, prev) { if (!prev || !Array.isArray(prev.items)) return []; const was = new Map(prev.items.map(i => [i.id, i.ok]));
  return (cur.items || []).filter(i => !i.ok && was.get(i.id) === true).map(i => i.id); }

function blockedReason() {
  try { if (require('../core/guard').killed()) return 'kill_switch'; } catch (e) { return 'guard_unavailable'; }
  try { if (require('../core/safety').TEST_MODE) return 'test_mode'; } catch (e) {}
  try { const st = require('./cost-guard').status(); if (Array.isArray(st) && st.some(c => c && c.state === 'blocked')) return 'budget_blocked'; } catch (e) {}
  return null;
}

const withTimeout = (p, sec) => Promise.race([p, new Promise((_, rej) => { const t = setTimeout(() => rej(new Error('zaman asimi ' + sec + ' sn')), sec * 1000); if (t.unref) t.unref(); })]);

// run: istekleri sirayla calistirir. agent zorunlu (testte sahte). write=false: kaydetmez.
async function run({ agent, items = TRIALS, write = true, now = () => Date.now(), log = () => {}, skipChecks = false } = {}) {
  if (!agent || typeof agent.handle !== 'function') return { skipped: 'no_agent' };
  if (!skipChecks) { const b = blockedReason(); if (b) return { skipped: b }; }
  const at = new Date(now()).toISOString(); const out = [];
  for (const it of items) {
    if (!skipChecks) { const b = blockedReason(); if (b) { out.push({ id: it.id, q: it.q, ok: false, fails: ['durduruldu: ' + b], sec: 0 }); continue; } }
    const t0 = now(); let r;
    try { r = await withTimeout(agent.handle(it.q, { channel: 'trial', persist: false, origin: 'live-trial' }), ITEM_TIMEOUT_SEC); } catch (e) { r = { error: e.message }; }
    const sec = Math.round((now() - t0) / 1000); const g = grade(it, { ...r, sec }); const tr = r.trace || {};
    out.push({ id: it.id, q: it.q, ok: g.ok, fails: g.fails, sec, tools: [...new Set([].concat(tr.tools || [], tr.specialistTools || []))].slice(0, 12), roles: tr.roles || [], provider: r.provider || null, reply: String(r.reply || r.error || '').slice(0, 300) });
    log(`[DENEME] ${it.id}: ${g.ok ? 'gecti' : 'KALDI (' + g.fails.join('; ').slice(0, 120) + ')'} ${sec} sn`);
  }
  const passed = out.filter(i => i.ok).length;
  const res = { version: VERSION, at, total: out.length, passed, score: out.length ? Math.round((passed / out.length) * 100) : 0, items: out };
  const prev = S().get(KEY_LAST); res.regressions = regressions(res, prev);
  if (write) { if (prev) S().put(KEY_PREV, prev); S().put(KEY_LAST, res); }
  log(`[DENEME] canli deneme: ${passed}/${out.length}` + (res.regressions.length ? ' · gerileme: ' + res.regressions.join(', ') : ''));
  return res;
}

function last() { return { last: S().get(KEY_LAST), prev: S().get(KEY_PREV) }; }

// Oneri karti icin kisa ozet (suggestions.js): basarisiz yoksa null
function cardData() { const l = S().get(KEY_LAST); if (!l || !Array.isArray(l.items)) return null; const failed = l.items.filter(i => !i.ok);
  if (!failed.length) return null; return { at: l.at, passed: l.passed, total: l.total, regressions: l.regressions || [], failed: failed.map(i => ({ id: i.id, why: (i.fails || [])[0] || '' })) }; }

const TOOLS = [
  { name: 'live_trial', risk: 'read', description: 'Canli deneme motoru: sabit 16 istegi gercek sohbet yolundan gecirir (hicbir sey yazmaz, onay olusturmaz), beklenen uzman/arac, dayanak denetimi, sure ve dil yonunden puanlar; onceki turla karsilastirir. action "last": son sonuc (model kullanmaz); "run": simdi calistir (birkac dakika, model kullanir, arka planda). "Canli deneme", "kendini sina", "geriledin mi" sorularinda kullan.',
    parameters: { type: 'object', properties: { action: { type: 'string', enum: ['last', 'run'] } } },
    run: async (a, c) => { const act = (a && a.action) || 'last'; if (act !== 'run') { const l = last().last; return l ? l : 'Henuz canli deneme yapilmadi. action "run" ile baslatilabilir.'; }
      const svc = (c && c.services) || {}; const agent = svc.agent || (svc.crew && svc.crew.agent); return run({ agent }); } },
];

module.exports = { VERSION, TRIALS, grade, regressions, run, last, cardData, useStore, blockedReason, TOOLS, KEY_LAST, KEY_PREV };
