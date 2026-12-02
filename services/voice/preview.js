// Mergen OS - Voice Foundation (Faz 1A / dilim 2): CANLI ses kapisi + onayli yerel onizleme servisi.
// Tum canli TTS cagrilari (app.js services.tts -> /api/tts, /api/voice) buradan gecer. Kurallar:
//  - Baglam (source/useContext/explicitUserIntent/sessionId) tasimayan her cagri fail-closed reddedilir.
//  - edge_tts icin transport YOKTUR; istek politika geregi EDGE_TTS_* koduyla sonlanir. Yedege dusulmez.
//  - kokoro_local yalnizca acik kullanici niyetiyle baslatilan, etkilesimli, GECICI HUD onizlemesi uretir.
//  - Ses yalniz bellekte tutulur; dosya, kalici cache, artifact/proof/evidence yazilmaz. Export/publish icin kullanilamaz.
//  - Loglarda kullanici metni yer almaz: yalniz uzunluk + icerik ozeti, neden kodu ve politika surumu.
'use strict';
const Policy = require('./policy');
const Chunker = require('./chunker');
const CacheKey = require('./cache-key');
const Telemetry = require('./telemetry');
const { PreviewQueue } = require('./queue');
const { createKokoroAdapter, concatWav, PROVIDER: KOKORO } = require('./kokoro-adapter');

const PREVIEW_LIMITS = Object.freeze({ maxChars: 400, maxChunks: 4, maxSeconds: 30, chunkLen: 220 });
const SUPPORTED_LANGS = Object.freeze([...new Set(Object.keys(Policy.KOKORO_LOCALES).map(l => l.split('-')[0]))]);   // voice-policy/3: Kokoro dil tablosu
// Locale: istemciden ZORUNLU, siki izin listesi. Istemci beyani tek basina yetki DEGILDIR: sunucu ayrica metnin guvenilir
// bicimde Ingilizce oldugunu dogrular. Sunucuda guvenilir ikinci bir locale kaynagi yoktur; bu yuzden beyan izni genisletemez.
const SUPPORTED_LOCALES = Object.freeze([...Object.keys(Policy.LOCALE_ALIASES), ...Object.keys(Policy.KOKORO_LOCALES)]);
const INTERACTIVE_CONTEXTS = Object.freeze([Policy.PREVIEW, Policy.ASSISTANT]);
const LOCALE_RX = /^[a-z]{2,3}(-[A-Z][a-z]{3})?(-[A-Z]{2})?$/;
const EN_WORDS = new Set('the a an and or but is are was were be been am i you he she it we they this that these those there here of to in on at for with from by as not no yes do does did have has had will would can could should may might must hello hi hey thanks thank please good morning evening night welcome what when where who why how which your my our their his her its me us them if then than so very more most some any all one two three new now today just about into over after before up down out also only short voice preview test'.split(' '));
const FOREIGN_WORDS = new Set('merhaba selam bugun nasilsin nasil tesekkur tesekkurler icin degil evet hayir cok guzel lutfen gunaydin iyi aksam naber bir ve bu ben sen biz siz var yok ama gibi kadar olarak simdi sonra once tamam nedir neden nerede ne mi mu misin musun und der das ist nicht ich wir mit auf que una por para como esta pero hola gracias bonjour merci est pas avec che non ciao grazie'.split(' '));
// Kodlama: Unicode yer tutucu karakter, eslesmemis vekil (surrogate) veya kontrol karakteri iceren metin guvenilir degildir
function encodingOk(t) { return typeof t === 'string' && !t.includes('\uFFFD') && !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(t) && (typeof t.isWellFormed !== 'function' || t.isWellFormed()); }
// Metin guvenilir bicimde Ingilizce mi? Deterministik, ag/LLM yok. Supheli her durum = hayir (fail-closed).
function reliablyEnglish(t) {
  if (/\p{L}/u.test(t.replace(/[A-Za-z]/g, ''))) return false;                 // ASCII disi harf (Turkce, Arapca, Kiril, CJK, aksanli...)
  if (/[A-Za-z]\?[A-Za-z]/.test(t)) return false;                              // kelime icinde '?' : bozulmus kodlama izi
  const tokens = (t.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) || []); if (!tokens.length) return false;
  let en = 0, foreign = 0; for (const w of tokens) { if (EN_WORDS.has(w)) en++; else if (FOREIGN_WORDS.has(w)) foreign++; }
  if (en === 0) return false; if (foreign > 0 && foreign >= en) return false; if (tokens.length >= 6 && en / tokens.length < 0.2) return false;
  return true;
}
// Ingilizce disi diller icin yazi sistemi kontrolu (deterministik): beyan edilen dil ile metnin yazisi uyusmuyorsa belirsiz sayilir.
const SCRIPT = { hi: /\p{Script=Devanagari}/u, ja: /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u, zh: /\p{Script=Han}/u };
function scriptMatches(base, t) {
  const letters = t.match(/\p{L}/gu) || []; if (!letters.length) return false;
  if (base === 'hi') return SCRIPT.hi.test(t) && !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Arabic}\p{Script=Cyrillic}\p{Script=Hangul}]/u.test(t);
  if (base === 'ja') return SCRIPT.ja.test(t) && !/[\p{Script=Arabic}\p{Script=Cyrillic}\p{Script=Hangul}\p{Script=Devanagari}]/u.test(t);
  if (base === 'zh') return SCRIPT.zh.test(t) && !/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Arabic}\p{Script=Cyrillic}\p{Script=Hangul}\p{Script=Devanagari}]/u.test(t);
  // es / fr / it / pt: yalniz Latin harfler; Turkce'ye ozgu harfler ve Ingilizce oldugu acik metin kabul edilmez
  return letters.every(c => /\p{Script=Latin}/u.test(c)) && !/[ğışİĞŞ]/.test(t);
}
const PREVIEW_VOICE = Policy.KOKORO_LOCALES['en-US'].voice;
const FORMAT = 'wav-pcm16-24k';
const fail = (code, extra) => Object.assign(new Error(code), { code, voicePolicy: true, userMessage: Policy.message(code), ...(extra || {}) });

function createVoiceGate({ adapter = createKokoroAdapter(), sink = Telemetry.createSink(), log = () => {}, providerVersion = 'kokoro-v1.0' } = {}) {
  const queue = new PreviewQueue({ adapters: { [KOKORO]: adapter }, sink, maxLen: PREVIEW_LIMITS.chunkLen });
  const note = (code, input, extra) => { const m = Telemetry.textMeta(input && input.text);
    log(`[VOICE] ${code} provider=${(extra && extra.provider) || '-'} ctx=${(input && typeof input.useContext === 'string' && input.useContext.slice(0, 40)) || '-'} len=${m.textLength} hash=${m.textHash} policy=${Policy.POLICY_VERSION}`); };

  // Canli TTS girisi. ctx yoksa veya eksikse reddedilir. Donus: Buffer (audio/wav) + .mime + .voice metadata
  async function synthesize(text, lang, ctx) {
    const c = ctx && typeof ctx === 'object' ? ctx : {};
    const provider = typeof c.provider === 'string' ? c.provider : KOKORO;
    const res = typeof c.locale === 'string' ? Policy.resolveLocale(c.locale) : null;   // dil tablosu: bilinmeyen dil null
    const input = { provider, source: c.source, useContext: c.useContext, explicitUserIntent: c.explicitUserIntent === true, sessionId: c.sessionId, text: typeof text === 'string' ? text : '', locale: res ? res.locale : 'en-US', voice: res ? res.voice : PREVIEW_VOICE };
    // 1) Politika (saglayici cagrisindan once). Baglamsiz cagri burada biter.
    const decision = Policy.evaluate({ ...input, killSwitch: c.killSwitch === true ? true : undefined, interactive: c.interactive !== false, batch: c.batch, background: c.background, automaticReply: c.automaticReply, workflowId: c.workflowId, scheduleId: c.scheduleId, persistence: c.persistence });
    if (decision.allowed && !INTERACTIVE_CONTEXTS.includes(input.useContext)) { note('VOICE_CONTEXT_REQUIRED', input, { provider }); throw fail('VOICE_CONTEXT_REQUIRED'); }   // video baglamlari bu etkilesimli kapidan gecemez
    if (!decision.allowed) { sink.record({ type: 'policy_decision', sessionRef: Telemetry.sessionRef(c.sessionId), provider, useContext: typeof c.useContext === 'string' ? c.useContext : undefined, allowed: false, code: decision.code, reasons: decision.reasons, policyVersion: decision.policyVersion, ...Telemetry.textMeta(input.text) }); note(decision.code, input, { provider }); throw fail(decision.code, { reasons: decision.reasons }); }
    // 2) Onizleme sinirlari
    const t = input.text.trim();
    if (!t) { note('VOICE_TEXT_EMPTY', input, { provider }); throw fail('VOICE_REQUEST_MALFORMED'); }
    if (t.length > PREVIEW_LIMITS.maxChars) { note('VOICE_PREVIEW_TOO_LONG', input, { provider }); throw fail('VOICE_PREVIEW_TOO_LONG'); }
    // Kodlama ve locale: hepsi saglayici cagrisindan ONCE; eksik/bozuk/belirsiz = reddedilir
    const stop = code => { note(code, input, { provider }); throw fail(code); };
    if (!encodingOk(input.text)) stop('VOICE_TEXT_ENCODING_INVALID');
    if (c.locale === undefined || c.locale === null || c.locale === '') stop('VOICE_LOCALE_REQUIRED');
    if (typeof c.locale !== 'string' || c.locale.length > 16 || !LOCALE_RX.test(c.locale)) stop('VOICE_LOCALE_INVALID');
    if (!res) stop('VOICE_LOCALE_NOT_SUPPORTED');                                  // tr, ar, ru, ko ve bilinmeyen diller: yalniz metin
    if (c.voice !== undefined && c.voice !== null && c.voice !== res.voice) stop('KOKORO_VOICE_LOCALE_MISMATCH');   // ses baska dile zorlanamaz
    const base = res.locale.split('-')[0];
    const hint = lang == null || lang === '' ? null : String(lang).split('-')[0].toLowerCase();   // sunucu tarafi dil ipucu (varsa)
    if (hint && hint !== base) stop('VOICE_LOCALE_AMBIGUOUS');
    if (base === 'en' ? !reliablyEnglish(t) : (!scriptMatches(base, t) || (['es', 'fr', 'it', 'pt'].includes(base) && reliablyEnglish(t) && !/[áéíóúàèìòùâêôîûãõçñüœ¿¡]/i.test(t)))) stop('VOICE_LOCALE_AMBIGUOUS');
    const plan = Chunker.planChunks(t, { locale: base, maxLen: PREVIEW_LIMITS.chunkLen, maxChunks: PREVIEW_LIMITS.maxChunks });
    if (!plan.ok) { note('VOICE_PREVIEW_TOO_LONG', input, { provider }); throw fail('VOICE_PREVIEW_TOO_LONG'); }
    // 3) Kuyruk (sozlesme + politika yeniden dogrulanir; ayni oturumdaki onceki istek iptal edilir)
    const job = queue.request({ ...input, text: t });
    if (job.state === 'blocked') { note(job.code, input, { provider }); throw fail(job.code, { reasons: job.reasons }); }
    const final = await job.done;
    if (final !== 'completed') { const code = job.code || (final === 'cancelled' ? 'VOICE_CANCELLED' : 'VOICE_ADAPTER_FAILED'); note(code, input, { provider }); throw fail(code); }
    const handles = queue.take(job) || [];              // tek seferlik: kuyrukta kopya kalmaz
    let out; try { out = concatWav(handles.map(h => h.wav)); } catch (e) { note('VOICE_INVALID_RESPONSE', input, { provider }); throw fail('VOICE_INVALID_RESPONSE'); } finally { handles.length = 0; }
    if (out.seconds > PREVIEW_LIMITS.maxSeconds) { note('VOICE_PREVIEW_TOO_LONG', input, { provider }); throw fail('VOICE_PREVIEW_TOO_LONG'); }
    const key = CacheKey.computeKey({ provider, providerVersion, voice: input.voice, locale: input.locale, text: t, rate: 1, pitch: 0, format: FORMAT, policyVersion: Policy.POLICY_VERSION, chunkerVersion: Chunker.CHUNKER_VERSION });
    const buf = out.wav; buf.mime = 'audio/wav';
    buf.voice = Object.freeze({ provider, locale: input.locale, voiceId: input.voice, context: input.useContext, temporary: true, persistent: false, exportable: false, seconds: Number(out.seconds.toFixed(2)), chunks: plan.chunks.length, requestId: job.requestId, cacheKey: key, scope: CacheKey.SCOPE, policyVersion: Policy.POLICY_VERSION });
    note('VOICE_PREVIEW_OK', input, { provider });
    return buf;
  }

  async function status() {
    const h = await adapter.health();
    return { provider: KOKORO, available: h.available, code: h.code, message: h.available ? 'Voice provider ready.' : Policy.message(h.code), previewOnly: true, explicitUserIntentRequired: true, automaticReply: false,
      limits: PREVIEW_LIMITS, languages: SUPPORTED_LANGS, locales: SUPPORTED_LOCALES, localeRequired: true, policyVersion: Policy.POLICY_VERSION, edgeTts: { enforced: true, previewEnabled: false, fallback: false },
      activeProvider: KOKORO, onlyActiveProvider: true, voices: Object.fromEntries(Object.entries(Policy.KOKORO_LOCALES).map(([k, v]) => [k, v.voice])), textOnlyLocales: Policy.TEXT_ONLY_LOCALES, contexts: Policy.PROVIDERS[KOKORO].allowedContexts,
      assistantVoiceReply: { default: 'off', scope: 'active HUD session only', automatic: false }, videoNarration: { locales: Policy.VIDEO_LOCALES, requires: ['approved video job', 'content preflight', 'budget', 'kill switch off'] },
      voiceBlend: false, voiceCloning: false, cloud: false };
  }
  const cancel = sessionId => queue.cancel(sessionId, 'user_cancel');

  return { synthesize, status, cancel, queue, sink, adapter };
}

module.exports = { INTERACTIVE_CONTEXTS, scriptMatches, PREVIEW_LIMITS, SUPPORTED_LANGS, SUPPORTED_LOCALES, PREVIEW_VOICE, FORMAT, createVoiceGate, encodingOk, reliablyEnglish };
