// Mergen OS - LLM model politikasi (model-policy/2, 2026-10-09). Tek kaynak: hangi saglayici/model, hangi kosulda.
// Kurallar:
//  - Saglayicilar ESIT statudedir: Gemini, OpenAI, Anthropic API, OpenAI uyumlu uc (OpenRouter, LM Studio vb.), Ollama, yerel sunucu.
//    Kullanici birini secer ve anahtarini KENDISI girer. Secim yapilmamissa varsayilan Gemini / gemini-2.5-flash (onceki davranis).
//  - SESSIZ veya OTOMATIK GECIS YOK. Secili model hata verirse baska modele kendiliginden gecilmez. Yedek, yalniz kullanici ACIKCA bir
//    yedek sirasi tanimladiysa calisir ve her gecis ekranda/gunlukte gorunur.
//  - Rol bazli secim: varsayilan, zor gorev (high_reasoning; ajan karmaşıklığına göre otomatik seçebilir) ve hassas içerik.
//  - Buluta gonderimden once gizli deger denetimi ve maliyet tavani saglayicidan BAGIMSIZDIR (agent.js, operator/cost-guard).
//  - Meta Muse Spark 1.3 Contributor: kapali; bu surumde API cagrisi YOK, yalnizca politika semasi ve fail-closed kapi.
//  - Claude Code bir saglayici DEGILDIR ve Mergen'de koprusu yoktur (2026-10-11'de kaldirildi); burada yer almaz.

const PRIMARY = Object.freeze({ provider: 'gemini', model: 'gemini-2.5-flash', tier: 'default' });
const HIGH_REASONING = Object.freeze({ provider: 'gemini', model: 'gemini-2.5-pro', tier: 'high_reasoning' });
const DEV_PROVIDERS = ['openai', 'local', 'ollama'];   // eski gelistirici bayragi yolu (MERGEN_LLM_DEV + MERGEN_LLM_PROVIDER); geriye uyumluluk icin durur
const POLICY_VERSION = 'model-policy/2';
// Saglayici kaydi. `keys`: anahtarin okunacagi ortam degiskeni ADLARI (deger asla raporlanmaz). `local`: varsayilan adresi bu bilgisayardir.
const PROVIDERS = Object.freeze({
  gemini: Object.freeze({ label: 'Google Gemini', local: false, keys: ['GOOGLE_API_KEY', 'GEMINI_API_KEY'], defaultModel: 'gemini-2.5-flash', highReasoningModel: 'gemini-2.5-pro' }),
  openai: Object.freeze({ label: 'OpenAI', local: false, keys: ['OPENAI_API_KEY'], modelEnv: 'OPENAI_MODEL', baseEnv: 'OPENAI_BASE_URL', defaultBase: 'https://api.openai.com/v1' }),
  anthropic: Object.freeze({ label: 'Anthropic (Claude API)', local: false, keys: ['ANTHROPIC_API_KEY'], modelEnv: 'ANTHROPIC_MODEL', defaultModel: 'claude-opus-5-5' }),
  openai_compat: Object.freeze({ label: 'OpenAI uyumlu uc (OpenRouter, LM Studio vb.)', local: false, keys: ['OPENAI_COMPAT_API_KEY'], keyOptional: true, modelEnv: 'OPENAI_COMPAT_MODEL', baseEnv: 'OPENAI_COMPAT_BASE_URL' }),
  ollama: Object.freeze({ label: 'Ollama', local: true, keys: [], modelEnv: 'OLLAMA_MODEL', baseEnv: 'OLLAMA_BASE_URL', defaultBase: 'http://127.0.0.1:11434', defaultModel: 'qwen3.5:4b' }),
  local: Object.freeze({ label: 'Yerel sunucu', local: true, keys: [], modelEnv: 'LOCAL_LLM_MODEL', baseEnv: 'LOCAL_LLM_URL', defaultBase: 'http://127.0.0.1:8081/v1', defaultModel: 'qwen3.5-4b' }),
});
const MODEL_NAME = /^[A-Za-z0-9][A-Za-z0-9._:\/@-]{0,99}$/;
const MAX_FALLBACK = 3;
const GEMINI_FREE_FALLBACK_MODEL = 'gemini-2.5-flash-lite';
const VERTEX_DEFAULT_MODEL = 'gemini-3.5-flash';   // 2026-10-23: Vertex'te 2.5 ailesi 404 (kaldirildi); 3.x calisiyor
const VERTEX_ENV = Object.freeze({
  key: 'VERTEX_API_KEY',
  model: 'VERTEX_MODEL',
  base: 'VERTEX_BASE_URL',
  paidKey: 'GOOGLE_PAID_API_KEY',
  creditUsd: 'VERTEX_MONTHLY_CREDIT_USD',
});
const fail = code => Object.assign(new Error(code), { code });

// ---- Kalici secim (ops_state; yeni tablo yok). Yalniz kullanici, yalniz yerel HUD'dan degistirir.
const SEL_KEY = 'llmSelection';
function dbStore() {
  const { db } = require('./db'); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  return { get: () => { try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(SEL_KEY); return r ? JSON.parse(r.v) : null; } catch (e) { return null; } },
    put: v => db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(SEL_KEY, JSON.stringify(v)),
    audit: (action, detail) => { try { db.prepare('INSERT INTO audit(actor,action,detail,ok) VALUES (?,?,?,1)').run('user', action, String(detail).slice(0, 200)); } catch (e) {} } };
}
let store = null; const S = () => store || (store = dbStore()); function useStore(s) { store = s; }
// Bir rol girdisi: { provider, model? }. Bilinmeyen saglayici veya gecersiz model adi reddedilir.
function entry(e, { allowNull = false } = {}) {
  if (e === null || e === undefined || e === '') { if (allowNull) return null; throw fail('LLM_SELECTION_INVALID'); }
  const o = typeof e === 'string' ? { provider: e } : e; if (!o || typeof o !== 'object' || !Object.prototype.hasOwnProperty.call(PROVIDERS, o.provider)) throw fail('LLM_PROVIDER_UNKNOWN');
  if (o.model !== undefined && o.model !== null && o.model !== '' && !(typeof o.model === 'string' && MODEL_NAME.test(o.model))) throw fail('LLM_MODEL_INVALID');
  return { provider: o.provider, model: o.model ? o.model : null };
}
function selection() { let s = null; try { s = S().get(); } catch (e) { s = null; } return s && typeof s === 'object' && s.default ? s : null; }
function setSelection({ default: def, highReasoning, sensitive, fallback } = {}, { now = new Date() } = {}) {
  const d = entry(def); const hr = entry(highReasoning, { allowNull: true }), se = entry(sensitive, { allowNull: true });
  if (se && !PROVIDERS[se.provider].local) throw fail('LLM_SENSITIVE_MUST_BE_LOCAL');   // hassas icerik kurali yalniz yerel saglayiciya yonlendirebilir
  const fb = (Array.isArray(fallback) ? fallback : []).map(x => entry(x)); if (fb.length > MAX_FALLBACK) throw fail('LLM_FALLBACK_TOO_LONG');
  if (isOpenRouterFree(d) && (fb.length > 1 || fb.some(x => x.model === 'openrouter/free'))) throw fail('LLM_FREE_FALLBACK_INVALID');
  const key = x => x.provider + ':' + (x.model || ''); if (new Set([key(d), ...fb.map(key)]).size !== fb.length + 1) throw fail('LLM_FALLBACK_DUPLICATE');
  if (isLocal(d.provider) && fb.some(x => !isLocal(x.provider))) throw fail('LLM_FALLBACK_LOCAL_TO_CLOUD');   // yerel secimden buluta yedek tanimlanamaz
  const next = { version: POLICY_VERSION, default: d, highReasoning: hr, sensitive: se, fallback: fb, changedAt: now.toISOString() };
  S().put(next); S().audit('llm_policy:select', `default=${key(d)} high=${hr ? key(hr) : '-'} sensitive=${se ? key(se) : '-'} fallback=${fb.map(key).join('>') || '-'}`); return next;
}
function clearSelection() { S().put({}); S().audit('llm_policy:reset', 'gemini default'); return null; }
// Kullanicinin ACIKCA tanimladigi yedek sirasi (yoksa bos: hata durumunda gecis YOK)
function fallbackChain() { const s = selection(); return s && Array.isArray(s.fallback) ? s.fallback.map(x => ({ provider: x.provider, model: x.model || modelFor(x.provider), tier: 'fallback', dev: false, selectedBy: 'user_fallback_order' })) : []; }
function modelFor(provider, model) { const P = PROVIDERS[provider]; if (!P) return null; return model || (P.modelEnv && process.env[P.modelEnv]) || P.defaultModel || null; }
const loopback = u => { try { const h = new URL(String(u)).hostname.replace(/^\[|\]$/g, ''); return h === 'localhost' || h === '::1' || /^127\./.test(h) || h.endsWith('.localhost'); } catch (e) { return false; } };
function baseFor(provider) { const P = PROVIDERS[provider]; if (!P) return null; return (P.baseEnv && process.env[P.baseEnv]) || P.defaultBase || null; }
function isOpenRouterFree(p) {
  if (!p || p.provider !== 'openai_compat' || (p.model || modelFor(p.provider)) !== 'openrouter/free') return false;
  try { return new URL(baseFor(p.provider)).hostname.toLowerCase() === 'openrouter.ai'; } catch (e) { return false; }
}
// Yerel mi? Saglayici yerel turdeyse VE adresi gercekten bu bilgisayarsa; OpenAI uyumlu uc icin de adres loopback ise.
function isLocal(provider) { const P = PROVIDERS[provider]; if (!P) return false; if (provider === 'openai_compat' || P.local) return loopback(baseFor(provider)); return false; }
function configured(provider) { const P = PROVIDERS[provider]; if (!P) return false; const hasKey = P.keys.length === 0 || P.keyOptional === true || P.keys.some(k => !!process.env[k]); return hasKey && !!modelFor(provider) && (P.baseEnv ? !!baseFor(provider) : true); }
// Saglayici listesi (HUD icin): yalniz adlar ve durum; anahtar DEGERI asla donmez.
function providers() { return Object.entries(PROVIDERS).map(([id, P]) => ({ id, label: P.label, local: isLocal(id), configured: configured(id), model: modelFor(id), keyNames: [...P.keys], keyOptional: P.keyOptional === true, modelEnv: P.modelEnv || null, baseEnv: P.baseEnv || null })); }

const MUSE = Object.freeze({
  id: 'muse_contributor',
  enabled: false, // bu surumde degistirilemez; gercek entegrasyon ayri paket
  provider: 'Meta Muse Spark 1.3 Contributor',
  dataMode: 'training-permitted',
  classification: 'PUBLIC',
  allowedTasks: ['public_content'],
  // Asla gonderilmeyecek veri siniflari (fail-closed)
  forbiddenSources: ['env', 'vault', 'api_key', 'token', 'memory', 'private_code', 'local_path', 'log', 'screenshot', 'pc_use', 'crm', 'customer', 'trade'],
});

// Ortamda tanimli ama politika geregi yok sayilan ayarlar (yalnizca ADLAR raporlanir)
function ignoredSettings() {
  const out = [];
  if (process.env.LLM_CHAIN) out.push('LLM_CHAIN');
  for (const k of ['GEMINI_MODEL', 'GEMINI_VISION_MODEL', 'GEMINI_STT_MODEL']) if (process.env[k] && process.env[k] !== PRIMARY.model) out.push(k);
  if (process.env.MERGEN_LLM_PROVIDER && process.env.MERGEN_LLM_DEV !== '1') out.push('MERGEN_LLM_PROVIDER');
  return out;
}

// Bir istek icin TEK saglayici/model cozumler. Hicbir zaman zincir dondurmez (yedek sirasi ayridir: fallbackChain).
// Oncelik: hassas icerik kurali > zor gorev rolu > oturum secimi (override; bellekte) > kalici secim > eski gelistirici bayragi > Gemini.
// override: string (saglayici) veya { provider, model }.
function resolve({ tier, override, sensitive } = {}) {
  const sel = selection(); const mk = (e, t, by) => ({ provider: e.provider, model: e.model || modelFor(e.provider), tier: t, dev: false, selectedBy: by });
  if (sensitive === true && sel && sel.sensitive) return mk(sel.sensitive, 'sensitive', 'user_sensitive_rule');
  let ov = null; try { ov = override ? entry(override) : null; } catch (e) { ov = null; }
  if (tier === 'high_reasoning') {
    if (sel && sel.highReasoning) return mk(sel.highReasoning, 'high_reasoning', 'user_selection');
    const base = ov || (sel && sel.default) || null;
    if (!base || base.provider === 'gemini') return { ...HIGH_REASONING, dev: false };
    return mk(base, 'high_reasoning', ov ? 'session' : 'user_selection');   // baska saglayicida ayri bir zor-gorev modeli tanimli degilse ayni model
  }
  if (ov) return ov.provider === 'gemini' && !ov.model ? { ...PRIMARY, dev: false, selectedBy: 'session' } : mk(ov, 'default', 'session');
  if (sel && sel.default) return mk(sel.default, 'default', 'user_selection');
  const dev = process.env.MERGEN_LLM_DEV === '1' && DEV_PROVIDERS.includes(String(process.env.MERGEN_LLM_PROVIDER || '').trim());
  if (dev) return { provider: String(process.env.MERGEN_LLM_PROVIDER).trim(), model: null, tier: 'dev', dev: true };
  return { ...PRIMARY, dev: false };
}

function label(p) { return `${p.dev ? '[DEV] ' : ''}${p.provider}:${p.model || '?'}${p.tier === 'high_reasoning' ? ' (high_reasoning)' : p.tier === 'sensitive' ? ' (sensitive)' : p.tier === 'fallback' ? ' (fallback)' : ''}`; }

// Keep routine prompts on the default model; route clear multi-step or high-scope work to the configured reasoning model.
const TUTOR_RE = /\b(?:ekranda\b.{0,40}\bgoster\w*|(?:cerceve|kutu|ok)\w*\s*(?:ile|la|le)\s+goster\w*|nasil yapil\w*\s+goster\w*|bana\s+(?:\w+\s+){0,4}ogret\w*|kullanmayi\s+ogret\w*|show me (?:where|how)|teach me (?:how|to)|(?:hata|uyari)\s+(?:penceresi|mesaji|kutusu)\w*|ekrandaki\s+(?:\w+\s+){0,2}(?:hata|uyari)\w*|bu\s+(?:hata|uyari)\w*\s+ne\b|what does (?:this|the) (?:error|warning))/;   // T4: hata penceresi sorulari da (2026-10-31)
function isComplexTask(text) {
  const s = String(text || '').trim();
  if (!s) return false;
  const normalized = s.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
  if (/\b(?:architecture|architect(?:ure)?|mimari\w*|refactor\w*|yeniden yapilandir\w*|migration|migrate|tasarl\w*|design|comprehensive|kapsamli|complex\w*|karmasik\w*|multi[- ]step|cok adimli|root cause|kok neden|security audit|guvenlik denetimi|optimize|optimization|performans analizi|compare alternatives|alternatifleri karsilastir|deep analysis|derinlemesine analiz|analiz et)\b/.test(normalized)) return true;
  // Program ogretici (kullanici karari 2026-10-31: "zor gorev modeli ile devam et"): ucretsiz model screen_read point yerine
  // screen_look seciyordu; ekranda gosterme/ogretme istegi zor gorev modeline gider (maliyet tavanlari gecerli).
  if (TUTOR_RE.test(normalized)) return true;
  const listItems = (s.match(/(?:^|\n)\s*(?:\d+[.)]|[-*])\s+/g) || []).length;
  if (listItems >= 3) return true;
  const sequenceMarkers = (normalized.match(/\b(?:then|after that|first|second|finally|ardindan|sonrasinda|daha sonra|once|sonra)\b/g) || []).length;
  if (sequenceMarkers >= 2) return true;
  const coordinatedActions = (normalized.match(/\b(?:implement\w*|build\w*|create\w*|develop\w*|configure\w*|set up|install\w*|integrat\w*|route\w*|redirect\w*|prepare\w*|add\w*|update\w*|change\w*|fix\w*|yonlendir\w*|hazir\w*|ekle\w*|duzenle\w*)\b/g) || []).length;
  if (coordinatedActions >= 2 && /\b(?:and|also|plus|ve|ayrica|bir de|de)\b/.test(normalized)) return true;
  const implementation = /\b(?:implement|build|create|develop|uygula|gelistir|olustur)\b/.test(normalized);
  const broadScope = /\b(?:multiple files|several files|across the (?:app|system|project)|birden fazla dosya|uygulama genelinde|sistem genelinde)\b/.test(normalized);
  const validation = /\b(?:tests?|testleri|documentation|dokumantasyon|security|guvenlik|backward compatibility|geriye uyumluluk)\b/.test(normalized);
  if (implementation && broadScope && validation) return true;
  return s.length >= 1200 && (s.match(/\n/g) || []).length >= 2;
}

// PUBLIC siniflandirma: supheli her sey reddedilir (fail-closed).
// Bulut gonderimi oncesi hassas veri uyarisi: yalnizca GERCEK gizli deger bicimleri (kelimelerin kendisi degil)
const SECRET_VALUE_PATTERNS = [
  /\b(sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{30,}|xox[abpr]-[A-Za-z0-9-]{10,}|gh[pousr]_[A-Za-z0-9]{30,}|mgn_[0-9a-f]{20,})/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(password|passwd|parola|sifre|şifre|api[_-]?key|secret|token)\s*[:=]\s*\S{6,}/i,
];
// Kart numarasi: 13-19 hane (bosluk/tire olabilir) VE Luhn dogrulamasi (zaman damgasi gibi sayilar yanlis alarm vermesin)
const luhn = d => { let sum = 0, alt = false; for (let i = d.length - 1; i >= 0; i--) { let n = +d[i]; if (alt) { n *= 2; if (n > 9) n -= 9; } sum += n; alt = !alt; } return sum % 10 === 0; };
const hasCard = s => (s.match(/\b(?:\d[ -]?){12,18}\d\b/g) || []).some(m => { const d = m.replace(/\D/g, ''); return d.length >= 13 && d.length <= 19 && !/^(\d)\1+$/.test(d) && /^[2-6]/.test(d) && luhn(d); });
function looksSensitive(text) { const s = String(text || ''); return SECRET_VALUE_PATTERNS.some(rx => rx.test(s)) || hasCard(s); }

const PRIVATE_PATTERNS = [
  /\b(api[_-]?key|token|secret|password|passwd|bearer|authorization|private key|seed phrase)\b/i,
  /\b(sk-[A-Za-z0-9_-]{8,}|AIza[0-9A-Za-z_-]{20,}|xox[abpr]-|mgn_[0-9a-f]{8,})/,
  /-----BEGIN [A-Z ]+-----/,
  /[A-Za-z]:\\|\\\\[A-Za-z0-9]|(^|\s)\/(home|users|etc|var|mnt)\//i,
  /\b[\w.+-]+@[\w-]+\.[\w.]+\b/,
  /\b\d{1,3}(\.\d{1,3}){3}\b/,
  /[A-Za-z0-9+/_-]{40,}={0,2}/,
  /\.env\b|vault|license\.key|mergen\.db/i,
];
function classifyPublic(text) {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, reason: 'bos veya metin degil' };
  const hit = PRIVATE_PATTERNS.find(rx => rx.test(text));
  return hit ? { ok: false, reason: 'ozel veri belirtisi' } : { ok: true };
}

// Muse Contributor kapisi. Bu surumde her zaman { allowed:false } doner; kosullar ileride ayni sirayla uygulanacak.
function museGate({ task, classification, sources = [], text } = {}) {
  if (!MUSE.enabled) return { allowed: false, reason: 'Muse Contributor politika geregi kapali.' };
  if (!MUSE.allowedTasks.includes(task)) return { allowed: false, reason: 'gorev turu izinli degil' };
  if (classification !== 'PUBLIC') return { allowed: false, reason: 'siniflandirma PUBLIC degil' };
  if (sources.some(s => MUSE.forbiddenSources.includes(s))) return { allowed: false, reason: 'yasakli veri kaynagi' };
  const c = classifyPublic(text); if (!c.ok) return { allowed: false, reason: 'PUBLIC dogrulamasi basarisiz: ' + c.reason };
  return { allowed: true, label: museLabel() };
}
function museLabel() { return { provider: MUSE.provider, dataMode: MUSE.dataMode, classification: MUSE.classification }; }

function isVertexConfigured() {
  return Boolean(process.env[VERTEX_ENV.key] && String(process.env[VERTEX_ENV.key]).trim());
}

function isGooglePaidConfigured() {
  return Boolean((process.env[VERTEX_ENV.paidKey] && String(process.env[VERTEX_ENV.paidKey]).trim()) || (process.env.GOOGLE_API_KEY && String(process.env.GOOGLE_API_KEY).trim()));
}

function vertexModel() {
  const m = process.env[VERTEX_ENV.model] ? String(process.env[VERTEX_ENV.model]).trim() : '';
  return m && MODEL_NAME.test(m) ? m : VERTEX_DEFAULT_MODEL;
}

function layeredStatus() {
  let vertexCredit = { creditLimitUSD: 10, spendUSD: 0, remainingUSD: 10, usedPct: 0, exhausted: false };
  try { vertexCredit = require('../operator/cost-guard').vertexCreditStatus(); } catch (e) {}
  const orFree = configured('openai_compat') && isOpenRouterFree({ provider: 'openai_compat', model: modelFor('openai_compat') });
  const gemFree = configured('gemini');
  const vtxCfg = isVertexConfigured();
  const paidCfg = isGooglePaidConfigured() || gemFree;
  return {
    architecture: 'layered-4tier/1',
    tiers: [
      {
        tier: 1,
        id: 'openrouter_free',
        label: 'Katman 1A · OpenRouter Ücretsiz (openrouter/free)',
        labelKey: 'Tier 1A · OpenRouter Free (openrouter/free)',
        configured: Boolean(orFree),
        provider: 'openai_compat',
        model: 'openrouter/free',
        cost: 'free',
        role: 'Rutin ve hızlı görevler (mevcut OpenRouter bağlantısı)',
        roleKey: 'Routine and fast tasks (current OpenRouter connection)',
      },
      {
        tier: 1,
        id: 'gemini_free',
        label: 'Katman 1B · Gemini Ücretsiz (2.5-flash → 2.5-flash-lite)',
        labelKey: 'Tier 1B · Gemini Free (2.5-flash → 2.5-flash-lite)',
        configured: Boolean(gemFree),
        provider: 'gemini',
        model: modelFor('gemini'),
        stepDownModel: GEMINI_FREE_FALLBACK_MODEL,
        cost: 'free',
        role: 'Ücretsiz Google katmanı; 429 hız sınırında otomatik flash-lite kademesine iner',
        roleKey: 'Free Google tier; automatically steps down to flash-lite on 429 rate limit',
      },
      {
        tier: 2,
        id: 'vertex_credit',
        label: 'Katman 2 · Vertex AI ($10/ay Google AI Pro Kredisi)',
        labelKey: 'Tier 2 · Vertex AI ($10/mo Google AI Pro Credit)',
        configured: Boolean(vtxCfg),
        provider: 'vertex',
        model: vertexModel(),
        cost: 'credit',
        credit: vertexCredit,
        role: 'Karmaşık (high_reasoning) görevler ve ücretsiz kota aşımı; önce aylık $10 Pro kredisini kullanır',
        roleKey: 'Complex (high_reasoning) tasks and quota overflow; uses monthly $10 Pro credit first',
      },
      {
        tier: 3,
        id: 'google_paid',
        label: 'Katman 3 · Google API (Kullandıkça Öde)',
        labelKey: 'Tier 3 · Google API (Pay-as-you-go)',
        configured: Boolean(paidCfg),
        provider: 'gemini',
        model: PROVIDERS.gemini.highReasoningModel,
        dedicatedPaidKey: isGooglePaidConfigured(),
        cost: 'paid',
        role: 'Vertex $10 kredisi bittiğinde veya kesintisiz yedek gerektiğinde bütçe korumalı (cost-guard) katman',
        roleKey: 'Budget-protected (cost-guard) tier when Vertex $10 credit is exhausted or uninterrupted fallback is needed',
      },
    ],
    vertexCredit,
  };
}

const ARBITRATOR_RING = [];
const ARBITRATOR_MAX = 25;

// Zorluk olcumu (kullanici karari 2026-11-10): eski uzunluk + anahtar sozcuk puani yerine core/complexity-engine.js.
// Uzunluk tek basina zor saymaz (canli: arka plan isleri uzun istem yuzunden Gemini 2.5 Pro'ya gidiyordu, 14 gunde 761 cagri).
function classifyComplexity(text, { taskKind = null } = {}) {
  const a = require('./complexity-engine').assess(text, { taskKind, tutorRe: TUTOR_RE });
  const recommendedTier = a.level === 'high' ? 'high_reasoning' : a.level === 'medium' ? 'intermediate' : 'default';
  return { level: a.level, score: a.score, signals: a.signals, dims: a.dims, steps: a.steps, recommendedTier };
}

function arbitrate({ text = '', tier = null, sensitive = false, override = null, taskKind = null, auto = true, userFacing = false } = {}) {
  const cx = classifyComplexity(text, { taskKind });
  
  if (sensitive) {
    const pol = resolve({ sensitive: true, override });
    const decision = {
      at: new Date().toISOString(),
      complexity: cx.level,
      score: cx.score,
      signals: cx.signals,
      tier: 'sensitive',
      layer: 'local',
      reason: 'Hassas icerik kurali -> Yerel model',
      candidate: pol,
      fallbacks: [],
      resolved: label(pol)
    };
    ARBITRATOR_RING.unshift(decision);
    if (ARBITRATOR_RING.length > ARBITRATOR_MAX) ARBITRATOR_RING.length = ARBITRATOR_MAX;
    return decision;
  }

  if (override) {
    const pol = resolve({ override });
    const decision = {
      at: new Date().toISOString(),
      complexity: cx.level,
      score: cx.score,
      signals: cx.signals,
      tier: 'override',
      layer: 'override',
      reason: `Kullanici oturum secimi -> ${label(pol)}`,
      candidate: pol,
      fallbacks: [],
      resolved: label(pol)
    };
    ARBITRATOR_RING.unshift(decision);
    if (ARBITRATOR_RING.length > ARBITRATOR_MAX) ARBITRATOR_RING.length = ARBITRATOR_MAX;
    return decision;
  }

  // Uc kademe kullanicinin Google/OpenRouter duzeni icindir (kullanici karari 2026-10-23). Kullanici baska bir saglayici sectiyse
  // (Anthropic, OpenAI, Ollama, yerel...) secimi aynen kullanilir (CLAUDE.md §5 esit statu); otomatik yonlendirme kapaliysa da.
  const selected = resolve();
  const keep = d => { ARBITRATOR_RING.unshift(d); if (ARBITRATOR_RING.length > ARBITRATOR_MAX) ARBITRATOR_RING.length = ARBITRATOR_MAX; return d; };   // hakem gunlugu (HUD /llm)
  if (!auto || !(['gemini', 'vertex'].includes(selected.provider) || isOpenRouterFree(selected))) {
    return keep({ at: new Date().toISOString(), complexity: cx.level, score: cx.score, signals: cx.signals, tier: auto ? cx.recommendedTier : tier, layer: 'selection',
      reason: '', candidate: null, fallbacks: [], resolved: label(selected) });
  }

  const vtxReady = isVertexConfigured() && !require('../operator/cost-guard').vertexCreditStatus().exhausted;
  const paidGoogleReady = isGooglePaidConfigured();
  // openai_compat anahtarsiz da "yapilandirilmis" sayilir (yerel sunucu); OpenRouter yedegi yalniz uc gercekten OpenRouter ise
  const orReady = configured('openai_compat') && !!String(process.env.OPENAI_COMPAT_API_KEY || '').trim() && isOpenRouterFree({ provider: 'openai_compat', model: 'openrouter/free' });
  // Zor gorevde Google ucretli/Vertex hazir degilse kullanicinin kendi zor gorev secimi (ucretsiz modele dusulmez)
  const userHigh = resolve({ tier: 'high_reasoning' });

  let candidate = null;
  let layer = '';
  let reason = '';
  let fallbacks = [];
  // Token Saver: butce uyari esigini gectiyse olculen "zor" is bir kademe asagi iner (cagiranin acik high_reasoning istegi korunur)
  let level = cx.level, saverNote = '';
  if (level === 'high' && tier !== 'high_reasoning') { try { const ts = require('../operator/cost-guard').tokenSaver(); if (ts.on) { level = 'medium'; saverNote = ` [${ts.note}; zor is bir kademe asagi]`; } } catch (e) {} }

  // 3-KADEMELI OTONOM YONLENDIRME (kullanici karari 2026-10-23). Yedek adaylari llm.js'in tanidigi etiketleri tasir:
  // auto_on_429 / paid_tier yalniz HTTP 429'da siradakine gecer ve gunlukte "otomatik" diye yazilir (sessiz gecis yok).
  const paidKeyReady = Boolean(String(process.env[VERTEX_ENV.paidKey] || '').trim());   // llm.js paid_tier yalniz bu anahtarla calisir
  const fb = (provider, model, selectedBy, t = 'fallback') => ({ provider, model, tier: t, dev: false, selectedBy });
  const vertexFb = model => (vtxReady ? [fb('vertex', model || vertexModel(), 'auto_on_429')] : []);
  const paidFb = model => (paidKeyReady ? [fb('gemini', model, 'paid_tier')] : []);
  const geminiFb = model => fb('gemini', model, 'auto_on_429');
  // Bilgisayar operatoru (kullanici karari 2026-11-09): ucretsiz model arac cagirmada zayif kaldi (canli deneme). Hex'in isleri once
  // Vertex kredisine; Vertex yavas kalirsa (llm.js bekleme suresi) ya da hata verirse kullandikca ode Gemini 2.5 Flash. Zor is Tier 3'te kalir.
  const pcOp = String(taskKind || '') === 'pc_operator' && level !== 'high' && tier !== 'high_reasoning' && (vtxReady || paidKeyReady);
  if (pcOp) {
    candidate = vtxReady ? fb('vertex', vertexModel(), 'auto_operator_vertex', 'intermediate') : fb('gemini', 'gemini-2.5-flash', 'paid_tier', 'intermediate');
    layer = vtxReady ? 'vertex_credit' : 'google_paid';
    reason = vtxReady ? 'Bilgisayar operatoru isi -> Vertex AI kredi (yavas kalirsa Gemini 2.5 Flash kullandikca ode)' : 'Bilgisayar operatoru isi -> Gemini 2.5 Flash (kullandikca ode; Vertex hazir degil)';
    fallbacks = vtxReady ? [...paidFb('gemini-2.5-flash'), geminiFb('gemini-2.5-flash')] : [geminiFb('gemini-2.5-flash')];
  } else if (level === 'high' || tier === 'high_reasoning') {
    // 3. En zorlu: Gemini 2.5 Pro kullandikca ode anahtariyla; yoksa Vertex kredisi; yoksa kullanicinin kendi zor gorev secimi
    candidate = fb('gemini', 'gemini-2.5-pro', 'paid_tier', 'high_reasoning');
    layer = 'google_paid';
    reason = `En zorlu gorev (zorluk ${cx.score}: ${cx.signals.join(', ') || 'high_reasoning'}) -> Tier 3: Gemini 2.5 Pro (kullandikca ode)`;
    fallbacks = [...vertexFb(vertexModel()), ...(!isOpenRouterFree(userHigh) ? [{ ...userHigh, tier: 'high_reasoning', selectedBy: 'user_high_reasoning' }] : []), geminiFb('gemini-2.5-flash')];
  } else if ((level === 'medium' || tier === 'intermediate') && vtxReady) {
    // 2. Daha ileri isler: Vertex AI on odemeli kredi
    candidate = fb('vertex', vertexModel(), 'auto_tier2_vertex', 'intermediate');
    layer = 'vertex_credit';
    reason = `Ileri seviye gorev (zorluk ${cx.score}: ${cx.signals.join(', ') || 'medium'}) -> Tier 2: Vertex AI kredi`;
    fallbacks = [...paidFb('gemini-2.5-pro'), geminiFb('gemini-2.5-flash')];
  } else if (userFacing && vtxReady) {
    // 1. Basit is, KULLANICININ KENDI ISTEGI (HUD/ses/Telegram; kullanici karari 2026-11-10, hiz olcumu: OpenRouter ucretsiz 2-10 sn,
    // Vertex Flash-Lite ~1,4 sn): Vertex kredisi. Uzmana devredilen kullanici isi de (crew.js, 2026-11-11); workflow, canli deneme, skill kum havuzu eski sirada kalir.
    candidate = fb('vertex', vertexModel(), 'auto_tier1_user_vertex', 'default');
    layer = 'vertex_credit';
    reason = `Basit is, kullanici istegi (zorluk ${cx.score}: ${cx.signals.join(', ') || 'low'}) -> Tier 1: Vertex AI kredi (hiz)`;
    fallbacks = [...(orReady || isOpenRouterFree(selected) ? [fb('openai_compat', 'openrouter/free', 'auto_on_429')] : []), ...(configured('gemini') ? [geminiFb(modelFor('gemini'))] : []), ...paidFb('gemini-2.5-flash')];
  } else if (isOpenRouterFree(selected) || orReady) {
    // 1. Basit isler: OpenRouter ucretsiz (kullanici karari 2026-10-23: basit OpenRouter, orta Vertex, en zor Gemini);
    // 429'da Gemini, gecikmede ucretli (2026-10-16/17 kararlari). Secim Gemini olsa da OpenRouter hazirsa basit is ona gider.
    candidate = isOpenRouterFree(selected) ? selected : fb('openai_compat', 'openrouter/free', 'auto_tier1_openrouter', 'default');
    layer = 'openrouter_free';
    reason = `Basit/rutin is (zorluk ${cx.score}: ${cx.signals.join(', ') || 'low'}) -> Tier 1: secili ucretsiz OpenRouter`;
    fallbacks = [...(configured('gemini') ? [geminiFb(modelFor('gemini'))] : []), ...vertexFb(vertexModel()), ...paidFb('gemini-2.5-flash'), ...fallbackChain().slice(0, 1)];
  } else {
    // 1. Basit isler: Gemini 2.5 Flash (429'da flash-lite alt kademesi llm.js'te), sonra Vertex ve kullandikca ode
    candidate = fb('gemini', 'gemini-2.5-flash', 'auto_tier1_gemini_flash', 'default');
    layer = 'gemini_flash';
    reason = `Basit/rutin is (zorluk ${cx.score}: ${cx.signals.join(', ') || 'low'}) -> Tier 1: Gemini 2.5 Flash`;
    fallbacks = [...vertexFb(vertexModel()), ...paidFb('gemini-2.5-flash'), ...(orReady ? [fb('openai_compat', 'openrouter/free', 'auto_on_429')] : [])];
  }

  // Yalniz yapilandirilmis adaylar kalir (anahtari olmayan saglayiciya istek gitmez); paid_tier yalniz kullandikca ode anahtariyla.
  const ready = c => c && (c.provider === 'vertex' ? vtxReady : c.provider === 'gemini' ? (c.selectedBy === 'paid_tier' ? paidKeyReady : configured('gemini')) : configured(c.provider));
  const key = c => `${c.provider}:${c.model || ''}:${c.selectedBy || ''}`;
  const chain = [candidate, ...fallbacks].filter(ready).filter((c, i, a) => a.findIndex(x => key(x) === key(c)) === i);
  if (!chain.length) return keep({ at: new Date().toISOString(), complexity: cx.level, score: cx.score, signals: cx.signals, tier: cx.recommendedTier, layer: 'selection', reason: '', candidate: null, fallbacks: [], resolved: label(selected) });
  if (key(chain[0]) !== key(candidate)) reason += ` (hazir degil; ${label(chain[0])})`;
  reason += saverNote;
  candidate = chain[0]; fallbacks = chain.slice(1);

  const decision = {
    at: new Date().toISOString(),
    complexity: cx.level,
    score: cx.score,
    signals: cx.signals,
    tier: cx.recommendedTier,
    resolved: label(candidate),
    layer,
    reason,
    candidate,
    fallbacks,
  };
  ARBITRATOR_RING.unshift(decision);
  if (ARBITRATOR_RING.length > ARBITRATOR_MAX) ARBITRATOR_RING.length = ARBITRATOR_MAX;
  return decision;
}

function arbitratorLog() {
  return ARBITRATOR_RING.slice(0, ARBITRATOR_MAX);
}

function summary() {
  const sel = selection();
  return { version: POLICY_VERSION, primary: label(resolve()), highReasoning: label(resolve({ tier: 'high_reasoning' })), active: label(resolve()), autoFallback: false,
    explicitFallback: fallbackChain().map(label), selection: sel ? { default: sel.default, highReasoning: sel.highReasoning || null, sensitive: sel.sensitive || null, fallback: sel.fallback || [], changedAt: sel.changedAt || null } : null,
    providers: providers(), muse: { enabled: MUSE.enabled, ...museLabel() }, ignored: ignoredSettings(), layers: layeredStatus(), arbitrator: arbitratorLog() };
}

module.exports = { POLICY_VERSION, PROVIDERS, MAX_FALLBACK, GEMINI_FREE_FALLBACK_MODEL, VERTEX_DEFAULT_MODEL, VERTEX_ENV, isVertexConfigured, isGooglePaidConfigured, vertexModel, layeredStatus, classifyComplexity, arbitrate, arbitratorLog, selection, setSelection, clearSelection, fallbackChain, modelFor, baseFor, isLocal, isOpenRouterFree, configured, providers, useStore, PRIMARY, HIGH_REASONING, DEV_PROVIDERS, MUSE, resolve, label, isComplexTask, ignoredSettings, classifyPublic, museGate, museLabel, summary, looksSensitive };
