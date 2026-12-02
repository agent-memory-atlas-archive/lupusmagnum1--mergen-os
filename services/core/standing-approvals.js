// Mergen OS - Kalici izinler ("bu tur icin hep izin ver"). Onay kuyrugunun YERINE gecmez; kullanicinin onceden verdigi,
// arac bazli, gunluk adet tavanli ve her an geri alinabilir bir on-onaydir.
// - Izin YALNIZ kullanici tarafindan yerel HUD'dan verilir; ajanin cagirabilecegi bir verme araci YOKTUR.
// - Kill switch her zaman ustundur. Dis icerikten sonra taint-guvenli araclar disinda kalici izin kullanilmaz.
// - Geri alinamaz turler (gonderme, yayin, silme, para, kabuk, kendi kodu) icin ayri onay cumlesi ve daha dusuk gunluk tavan.
// - Birebir onaya bagli araclar (yayin, kod uygulama vb.) ve guvenlik duzlemi araclari kalici izne ACILMAZ.
// Depolama: mevcut ops_state tablosunda tek kayit; yeni tablo yok.
'use strict';
const KEY = 'standingApprovals';
const PROMO_KEY = 'socialPromoAutopublish';
const PROMO_PLATFORMS = Object.freeze({
  linkedin: /^cx_composio_linkedin_/i,
  x: /^cx_composio_twitter_/i,
  reddit: /^cx_composio_reddit_/i,
  instagram: /^cx_composio_instagram_/i,
  facebook: /^cx_composio_facebook_/i,
  tiktok: /^cx_composio_tiktok_/i,
  pinterest: /^cx_composio_pinterest_/i,
  youtubecx: /^cx_composio_youtube_/i,
});
const PROMO_DENY = /delete|remove|purge|revoke|ban|kick|block|unfollow/i;
const { APPROVAL_RISKS } = require('./risk');   // tek kaynak (borc haritasi 2)
// Dis icerik okunduktan sonra da kalici izinle calisabilen araclar. Kural: yalniz YEREL calisir, disari veri gondermez (ag yok),
// yalniz Mergen'in cikti klasorune yeni dosya yazar, kaynagi degistirmez. Enjeksiyonla en kotu sonuc gereksiz bir cikti dosyasi ve
// ekran karti suresidir (kullanici karari 2026-10-20: "izin sayisini azalt, yetkiyi genislet"). Stok gorsel/ag kullanan araclar
// (social_visual_create, video_studio_render) BILEREK yok: sorgu metni disari cikabilir.
const TAINT_SAFE = new Set(['browser_safe_click', 'image_generate', 'image_edit', 'image_thumbnail', 'image_regenerate', 'video_edit', 'office_create']);
// Adi IRREVERSIBLE desenine uydugu halde geri alinabilir / kum havuzunda kalan araclar (kullanici karari 2026-10-20). Arac tanimi
// `reversible: true` ile de bildirebilir. Para/dis (external) riskli araclar bu listeyle ACILMAZ.
//  self_improve: yalniz ayri dal + calisma agacinda degisir, ana koda dokunmaz; birlestirme (self_merge) birebir onayli kalir.
//  trade_mode / trade_configure / trade_reset: yalniz paper/demo (sanal bakiye); canli islem (trade_go_live) guvenlik duzleminde.
const REVERSIBLE = new Set(['self_improve', 'trade_mode', 'trade_configure', 'trade_reset']);
// Kendi icinde bekleyen onay kaydini arayan araclar: kalici izinle calisamazlar.
const EXACT_BOUND = new Set(['component_update_apply', 'mergen_code_apply', 'mergen_code_run', 'mcp_stdio_enable', 'flow_enable', 'flow_resume', 'youtube_publish', 'app_update_apply', 'youtube_purpose_enable', 'trade_paper_session', 'pcuse_apply_edit', 'pcuse_delete_confirm1', 'pcuse_delete_confirm2', 'pcuse_browser_run', 'pcuse_screenshot', 'file_write', 'ops_export', 'ops_shadow', 'integration_quarantine_credentials', 'context_correct', 'skill_factory_draft', 'context_purge_step2', 'skill_run_approved',
  // Kendi kodunu ana koda alma: her birlestirme AYRI insan onayi ister (kullanici karari 2026-10-11); kalici izinle calismaz.
  'self_merge',
  // Skill'i canliya alma: her skill bir kez, ayri insan onayiyla (sonraki calismalari skill'in kendi gunluk tavani yonetir)
  'skill_approve',
  // Uygulama oturum izni (tam yetki K1): her oturum ayri insan onayi; kalici izinle acilmaz
  'ui_session_start',
  // Program kurma/kaldirma (tam yetki K3): her seferinde ayri insan onayi
  'program_install', 'program_uninstall', 'program_agreements_accept',
  // Plan onayi (2026-10-20): her plan kendi tek onayini ister; kalici izinle calismaz (adimlari zaten yalniz geri alinabilir araclar)
  'plan_run']);
// Guvenlik duzlemi: kalici izne acilmaz.
const SAFETY_PLANE = new Set(['kill_switch', 'constitution_add', 'constitution_remove', 'browser_capture_secret', 'api_key_create', 'integration_connect', 'trade_go_live']);
const IRREVERSIBLE = /delete|remove|purge|send|reply|_dm|publish|powershell|self_|restore|reset|desktop_|browser_(click|type)|engage_|crosspost|instagram_|youtube_|slack_|trade_/;
const LIMITS = Object.freeze({ standardDefault: 50, standardMax: 500 });
// Araca ozel varsayilan/ust tavan: yerel render agir bir istir; yerel render modunun gunluk tavaniyla (varsayilan 6, en cok 20) ayni olcek.
const TOOL_LIMITS = Object.freeze({ video_studio_render: { defaultLimit: 6, maxLimit: 20 } });
const fail = code => Object.assign(new Error(code), { code });
const dayOf = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

function dbStore() {
  const { db } = require('./db'); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  return { get: (k = KEY) => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(k); return r ? JSON.parse(r.v) : {}; } catch (e) { return {}; } },
    put: (v, k = KEY) => db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, JSON.stringify(v)),
    audit: (action, detail) => { try { db.prepare('INSERT INTO audit(actor,action,detail,ok) VALUES (?,?,?,1)').run('user', action, String(detail).slice(0, 300)); } catch (e) {} } };
}
let store = null; const S = () => store || (store = dbStore()); function useStore(s) { store = s; }

function getSocialPromo() {
  const raw = (S().get(PROMO_KEY) || {});
  return {
    enabled: raw.enabled === true,
    platforms: Array.isArray(raw.platforms) ? raw.platforms.filter(p => !!PROMO_PLATFORMS[p]) : [],
    dailyLimit: Number.isInteger(raw.dailyLimit) && raw.dailyLimit > 0 ? Math.min(20, raw.dailyLimit) : 5,
    used: raw.used && typeof raw.used === 'object' ? raw.used : {},
    updatedAt: raw.updatedAt || null,
  };
}

function setSocialPromo({ enabled, platforms, dailyLimit } = {}) {
  const cur = getSocialPromo();
  const next = {
    enabled: typeof enabled === 'boolean' ? enabled : cur.enabled,
    platforms: Array.isArray(platforms) ? [...new Set(platforms.filter(p => !!PROMO_PLATFORMS[p]))] : cur.platforms,
    dailyLimit: Number.isInteger(Number(dailyLimit)) && Number(dailyLimit) >= 1 ? Math.min(20, Number(dailyLimit)) : cur.dailyLimit,
    used: cur.used,
    updatedAt: new Date().toISOString(),
  };
  S().put(next, PROMO_KEY);
  S().audit('social_promo_autopublish:set', `enabled=${next.enabled} platforms=${next.platforms.join(',')} limit=${next.dailyLimit}`);
  return next;
}

function takeSocialPromo(name, { now = new Date(), tainted = false, killed = false } = {}) {
  if (tainted || killed || PROMO_DENY.test(String(name || ''))) return false;
  const cfg = getSocialPromo();
  if (!cfg.enabled || !cfg.platforms.length) return false;
  const matched = cfg.platforms.find(p => PROMO_PLATFORMS[p] && PROMO_PLATFORMS[p].test(String(name || '')));
  if (!matched) return false;
  const d = dayOf(now);
  const key = `${d}:${matched}`;
  const used = Number((cfg.used && cfg.used[key]) || 0);
  if (used >= cfg.dailyLimit) return false;
  cfg.used = { ...(cfg.used || {}), [key]: used + 1 };
  S().put(cfg, PROMO_KEY);
  S().audit('social_promo_autopublish:use', `${name} (${matched}) ${used + 1}/${cfg.dailyLimit}`);
  return true;
}
const tools = () => require('./tools').byName;
const riskOf = t => (typeof t.risk === 'function' ? null : t.risk);

function classify(name, byName = tools()) {
  const t = byName[name]; if (!t) return { grantable: false, reason: 'UNKNOWN_TOOL' }; const risk = riskOf(t);
  // Riski calisma aninda belirlenen arac: birebir onayli/guvenlik listesindeyse oyle gorunur (ornek program_install: guvenilir paket
  // listesine gore 'internal' ya da 'write'); degilse kalici izne kapali ve listede yok (eski davranis).
  if (typeof t.risk === 'function') return SAFETY_PLANE.has(name) ? { grantable: false, reason: 'SAFETY_PLANE', risk: 'write' } : EXACT_BOUND.has(name) ? { grantable: false, reason: 'EXACT_APPROVAL_ONLY', risk: 'write' } : { grantable: false, reason: 'NO_APPROVAL_NEEDED', risk };
  if (!APPROVAL_RISKS.has(risk)) return { grantable: false, reason: 'NO_APPROVAL_NEEDED', risk };
  if (SAFETY_PLANE.has(name)) return { grantable: false, reason: 'SAFETY_PLANE', risk };
  if (EXACT_BOUND.has(name)) return { grantable: false, reason: 'EXACT_APPROVAL_ONLY', risk };
  const irreversible = risk === 'money' || risk === 'external' || (IRREVERSIBLE.test(name) && !REVERSIBLE.has(name) && t.reversible !== true);
  if (irreversible) return { grantable: false, reason: 'EXACT_APPROVAL_ONLY', risk, irreversible: true };
  const own = TOOL_LIMITS[name] || {};
  return { grantable: true, risk, irreversible: false, defaultLimit: own.defaultLimit || LIMITS.standardDefault, maxLimit: own.maxLimit || LIMITS.standardMax, phrase: null };
}
// Yalniz kullanici (yerel HUD) cagirir.
function grant(name, { dailyLimit, now = new Date() } = {}, byName = tools()) {
  const c = classify(name, byName); if (!c.grantable) throw fail('STANDING_NOT_GRANTABLE_' + c.reason);
  const lim = dailyLimit === undefined || dailyLimit === null || dailyLimit === '' ? c.defaultLimit : Number(dailyLimit);
  if (!Number.isInteger(lim) || lim < 1 || lim > c.maxLimit) throw fail('STANDING_LIMIT_INVALID');
  const s = S().get(); s[name] = { enabled: true, dailyLimit: lim, irreversible: c.irreversible, grantedAt: now.toISOString(), used: {} }; S().put(s); S().audit('standing_approval:grant', `${name} limit=${lim}${c.irreversible ? ' irreversible' : ''}`);
  return { tool: name, enabled: true, dailyLimit: lim, irreversible: c.irreversible };
}
function revoke(name) { const s = S().get(); const had = !!s[name]; delete s[name]; S().put(s); if (had) S().audit('standing_approval:revoke', name); return { tool: name, enabled: false, revoked: had }; }
function revokeAll() { const n = Object.keys(S().get()).length; S().put({}); S().audit('standing_approval:revoke_all', String(n)); return { revoked: n }; }
// Ajan dongusu cagirir: izin varsa ve gunluk tavan dolmadiysa bir kullanim tuketir. Aksi halde false (istek onay kuyruguna gider).
function take(name, { now = new Date(), tainted = false, killed = false } = {}, byName = tools()) {
  if (takeSocialPromo(name, { now, tainted, killed })) return true;
  if ((tainted && !TAINT_SAFE.has(name)) || killed) return false; const s = S().get(); const g = s[name]; if (!g || g.enabled !== true) return false;
  if (!classify(name, byName).grantable) return false;   // arac sonradan kisitlandiysa izin gecersiz
  const d = dayOf(now); const used = (g.used && g.used[d]) || 0; if (used >= g.dailyLimit) return false;
  g.used = { [d]: used + 1 }; S().put(s); S().audit('standing_approval:use', `${name} ${used + 1}/${g.dailyLimit}`); return true;
}
function list({ now = new Date() } = {}, byName = tools()) {
  const s = S().get(); const d = dayOf(now);
  return Object.values(byName).map(t => { const c = classify(t.name, byName); if (c.reason === 'NO_APPROVAL_NEEDED' || c.reason === 'UNKNOWN_TOOL') return null; const g = s[t.name];
    return { tool: t.name, risk: c.risk, grantable: c.grantable, reason: c.reason || null, irreversible: !!c.irreversible, phrase: c.phrase || null, defaultLimit: c.defaultLimit || null, maxLimit: c.maxLimit || null,
      enabled: !!(g && g.enabled && c.grantable), dailyLimit: g ? g.dailyLimit : null, usedToday: g && g.used ? g.used[d] || 0 : 0, grantedAt: g ? g.grantedAt : null, description: String(t.description || '').slice(0, 140) }; }).filter(Boolean).sort((a, b) => a.tool.localeCompare(b.tool));
}
// Tek tikla onay arayuzu icin: geri alinamaz, guvenlik duzlemi ya da birebir onay isteyen araclarda IKI ADIM (once "emin misiniz") istenir.
// Bilinmeyen arac da iki adimlidir (fail-closed). Bu yalniz arayuz ipucudur; onayin kendisi her zaman agent.decide uzerinden gecer.
// S2 (kullanici karari 2026-10-24: "emin misiniz" yalniz cok onemli islerde): birebir onayli olup YEREL ve GERI ALINABILIR araclar tek
// tikla onaylanir (onay yine birebirdir, kalici izne acilmaz). Para / dis risk, guvenlik duzlemi, silme, gonderme, yayin, program kurma,
// kendi kodunu birlestirme, yerel program calistirma (stdio MCP) ve bilinmeyen araclar iki adimli kalir.
const ONE_STEP = new Set(['skill_approve', 'flow_enable', 'mergen_code_run', 'mergen_code_apply', 'component_update_apply', 'plan_run', 'ui_session_start', 'skill_factory_draft']);
function twoStep(name, byName = tools()) { try { const c = classify(name, byName);
  if (c.grantable === true) return c.irreversible === true;
  if (c.reason === 'EXACT_APPROVAL_ONLY' && ONE_STEP.has(name) && c.risk !== 'money' && c.risk !== 'external' && !SAFETY_PLANE.has(name)) return false;
  return true; } catch (e) { return true; } }
// Bildirimden dogrudan onay (telefon kilit ekraninda da gorunebilir; kullanici karari 2026-11-01): yalniz kalici izne acilabilen,
// geri alinabilir ve dis icerikten sonra dogmamis islerde. Digerlerinde bildirim "Ac ve onayla" der; sunucu da ayni kurali uygular.
function quickApprovable(name, args = {}, byName = tools()) { try { const a = args || {}; if (a.tainted === true || String(a.reason || '').includes('[dis icerik sonrasi]')) return false;
  const c = classify(name, byName); return c.grantable === true && c.irreversible !== true && c.risk !== "money" && c.risk !== "external" && !SAFETY_PLANE.has(name); } catch (e) { return false; } }
module.exports = { quickApprovable, twoStep, ONE_STEP, KEY, PROMO_KEY, PROMO_PLATFORMS, LIMITS, TOOL_LIMITS, EXACT_BOUND, SAFETY_PLANE, TAINT_SAFE, REVERSIBLE, classify, grant, revoke, revokeAll, take, getSocialPromo, setSocialPromo, takeSocialPromo, list, useStore };
