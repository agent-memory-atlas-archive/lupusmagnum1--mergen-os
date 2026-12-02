/* Mergen HUD - Voice replies (voice-policy/3). Kullanicinin ACIKCA actigi, yalniz etkin HUD oturumunda gecerli sesli yanit.
   - Varsayilan KAPALI. Durum yalniz bellekte tutulur: localStorage, sunucu veya DB'ye yazilmaz; sayfa kapaninca sifirlanir.
   - Acikken yalniz kullanicinin bu oturumda gonderdigi mesajin yaniti seslendirilir (assistant_explicit_voice_reply).
     Gecmis, bildirim, arac ciktisi, baska oturumdan gelen mesaj, workflow veya arka plan olayi ses BASLATAMAZ.
   - Ses istegi yalniz Mergen'in kendi /api/tts ucuna gider (sunucu politika kapisi). Dis adres, bulut veya tarayici sesi yoktur.
   - Kokoro kullanilamiyorsa, dil desteklenmiyorsa veya istek reddedilirse METIN YANITI AYNEN KALIR; baska saglayiciya dusulmez.
   - Kullanici karari (2026-10-10, kisisel kullanim): ses dili arayuz diline gore degil YANIT METNINE gore secilir (detect).
     Turkce, Almanca, Rusca, Arapca ve Korece yanit Mergen'in yerel ses ucuna (/api/voice-tr/speak) gider; diger diller /api/tts ucuna.
     Iki uc da bu bilgisayarda calisir; bir uc basarisiz olursa digerine GECILMEZ. Mikrofonla sorulan sorunun yaniti da (spoken) seslendirilir.
   - Kapatildiginda bekleyen istek iptal edilir ve gecici ses temizlenir. Ses yalniz bellekte (blob URL) tutulur.
   - Uzun yanit cumle sinirlarindan en cok uc parcaya bolunur: ilk parca hazir olunca calmaya baslar, sonraki parca o calarken hazirlanir
     (ilk sese kadar gecen sure kisalir). Toplam sinir ayni kalir (400 karakter); ayni anda en cok bir istek acik olur.
     Araya girme: kullanici yeni mesaj yazmaya ya da konusmaya baslayinca cagiran cancel() ile sesi keser.
   Tarayicida window.MergenVoiceReplies, Node testlerinde module.exports. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.MergenVoiceReplies = api;
})(typeof window !== 'undefined' ? window : this, function (root) {
  'use strict';
  var TTS_URL = '/api/tts';
  var LOCAL_URL = '/api/voice-tr/speak';
  var LOCAL = ['tr', 'de', 'ru', 'ar', 'ko'];   // yerel ses ucunun varsayilan dilleri; sunucu daha fazlasini bildirirse (tek ses kuruluysa on bir dil) setLocal ile genisler
  var local = LOCAL.slice();
  // Sunucunun bildirdigi yerel ses dilleri (GET /api/voice-tr/health -> languages). Yalniz bilinen dil kodlari kabul edilir; bos liste varsayilani korur.
  function setLocal(list) { var ok = (Array.isArray(list) ? list : []).filter(function (x) { return typeof x === 'string' && /^[a-z]{2}$/.test(x); }); if (ok.length) local = ok.slice(0, 20); return local.slice(); }
  var MAX_CHARS = 400;
  // HUD gorunum dili -> Kokoro dili. Listede olmayan dil = yalniz metin.
  var LOCALE_MAP = { en: 'en-US', es: 'es', fr: 'fr', it: 'it', pt: 'pt-BR', ja: 'ja', 'zh-CN': 'zh-CN', hi: 'hi' };
  var TEXT_ONLY = [];   // 2026-10-10: on iki dilin hepsinin sesi var; yalniz taninmayan dil metinde kalir
  var LABEL = 'Voice replies';
  var NOTES = { off: 'Off by default', session: 'Only for this active session', local: 'Local voice only', scope: 'Video, publishing, workflows, and automation are not enabled here',
    textOnly: 'Text-only for this language', unavailable: 'Voice unavailable — text reply remains available' };
  // Metnin yazisi yalniz-metin bir dile isaret ediyorsa istek hic gonderilmez (Arapca, Kiril, Hangul; Turkce/Almanca'ya ozgu harfler)
  function localeFor(lang) { return Object.prototype.hasOwnProperty.call(LOCALE_MAP, lang) ? LOCALE_MAP[lang] : null; }
  // Latin alfabeli diller icin sik sozcukler (dil sezgisi). Yazi sistemi ayirt ediciyse (Arap, Kiril, Hangul, kana, Han, Devanagari) dogrudan o dil.
  var WORDS = { en: ' the and is are you your for with this that have was not what will can from it of to in on ', tr: ' ve bir bu için icin değil evet hayır tamam merhaba nasıl şu ama çok var yok ile daha gibi en mi mı de da ne ',
    de: ' der die das und ist nicht ich sie mit ein eine für auf den dem zu wir auch es von haben wird sind ', es: ' el la los las y es no un una para con que por del está como más pero su al lo se ',
    fr: ' le la les et est pas un une pour avec que dans des du vous je il elle ce qui au sur ne en ', it: ' il la e è non un una per con che di del della sono come più ma lo gli le si anche ', pt: ' o a os as e é não um uma para com que de do da em está como mais mas se por ao na no ' };
  var HINTS = { tr: /[ğışİçöü]/gi, de: /[äßöü]/gi, es: /[ñ¿¡]/gi, fr: /[êëœçù]/gi, it: /[ìò]/gi, pt: /[ãõ]/gi };
  // Metnin dili. hud: arayuz dili (yalniz esitlik bozmak ve hic ipucu yoksa kullanilir). Doner: dil kodu.
  function detect(text, hud) {
    var t = String(text || '');
    if (/[؀-ۿ]/.test(t)) return 'ar'; if (/[가-힯ᄀ-ᇿ]/.test(t)) return 'ko'; if (/[぀-ヿ]/.test(t)) return 'ja'; if (/[Ѐ-ӿ]/.test(t)) return 'ru'; if (/[ऀ-ॿ]/.test(t)) return 'hi'; if (/[一-鿿]/.test(t)) return 'zh-CN';
    var words = t.toLowerCase().split(/[^a-zà-ÿğışœ]+/).filter(Boolean), best = null, top = 0, tie = false;
    for (var l in WORDS) { var n = 0; for (var i = 0; i < words.length; i++) if (WORDS[l].indexOf(' ' + words[i] + ' ') >= 0) n++; var h = HINTS[l] ? (t.match(HINTS[l]) || []).length : 0; n += h * 2; if (n > top) { top = n; best = l; tie = false; } else if (n === top && n > 0) tie = true; }
    var known = function (x) { return local.indexOf(x) >= 0 || !!localeFor(x); };
    if (best && (!tie || !known(hud))) return best; return known(hud) ? hud : 'en';
  }
  // Hangi uca gider: 'local' (yerel ses ucu), 'tts' veya null (ses yok)
  function route(lang) { return local.indexOf(lang) >= 0 ? 'local' : localeFor(lang) ? 'tts' : null; }
  function isTextOnly(lang, text) { return !route(detect(text, lang)); }
  function clean(t) { return String(t == null ? '' : t).replace(/[*`#>]/g, '').replace(/\s+/g, ' ').trim(); }
  // Uzun yanit: ilk 400 karakter, cumle veya sozcuk sinirinda kesilir (onizleme siniri)
  var SEG_MIN = 60, SEG_MAX = 3, SEG_FROM = 140;
  // Cumle parcalari: kisa metin tek parca; uzun metin cumle sonlarindan bolunur, kisa cumleler birlestirilir, en cok SEG_MAX parca.
  function segments(text) {
    var t = clip(String(text || '')); if (t.length < SEG_FROM) return [t];
    var parts = t.match(/[^.!?。！？]+[.!?。！？]+["')\]]*\s*|[^.!?。！？]+$/g) || [t], out = [], cur = '';
    for (var i = 0; i < parts.length; i++) { cur += parts[i]; if (cur.trim().length >= SEG_MIN && out.length < SEG_MAX - 1) { out.push(cur.trim()); cur = ''; } }
    if (cur.trim()) { if (out.length && cur.trim().length < SEG_MIN) out[out.length - 1] += ' ' + cur.trim(); else out.push(cur.trim()); }
    return out.length ? out : [t];
  }
  function clip(text) { if (text.length <= MAX_CHARS) return text; var cut = text.slice(0, MAX_CHARS); return cut.slice(0, Math.max(cut.lastIndexOf('. ') + 1, cut.lastIndexOf(' '), 200)).trim(); }

  // env: { fetch, Audio, URL, AbortController }. onNote(kind, code): kind = 'textOnly' | 'unavailable' | 'playing' | 'done' | 'cancelled'
  function create(env, opts) {
    env = env || root; opts = opts || {};
    var on = false, ctl = null, audio = null, blobUrl = null, seq = 0, listeners = [], pending = null;
    var stats = { requests: 0, played: 0, blocked: 0, textOnly: 0, cancelled: 0 };
    var note = function (kind, code) { if (typeof opts.onNote === 'function') { try { opts.onNote(kind, code || null); } catch (e) {} } };
    // Tek istek noktasi: uc dile gore bir kez secilir; hata halinde ikinci uca gidilmez.
    function sendOne(via, spoken, context, source, text) { return env.fetch(via === 'local' ? LOCAL_URL : TTS_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl ? ctl.signal : undefined,
      body: JSON.stringify(via === 'local' ? { text: text, lang: spoken } : { text: text, locale: localeFor(spoken), source: source, useContext: context, explicitUserIntent: true }) }); }
    function cleanup() { if (audio) { try { audio.pause(); } catch (e) {} audio.onended = audio.onerror = null; audio = null; } if (blobUrl) { try { env.URL.revokeObjectURL(blobUrl); } catch (e) {} blobUrl = null; } }
    function cancel() { seq++; var had = !!(ctl || audio || blobUrl || pending); pending = null; if (ctl) { try { ctl.abort(); } catch (e) {} ctl = null; } cleanup(); if (had) { stats.cancelled++; note('cancelled'); } return had; }
    // Ortak istek: context = 'assistant_explicit_voice_reply' (acik anahtar + kullanici mesajinin yaniti) veya 'explicit_user_hud_preview' (READ dugmesi)
    function request(text, lang, context, source) {
      var t = clean(text); if (!t) return Promise.resolve('empty');
      var spoken = detect(t, lang), via = route(spoken);
      if (!via) { stats.textOnly++; note('textOnly'); return Promise.resolve('text_only'); }
      if (!env || typeof env.fetch !== 'function' || typeof env.Audio !== 'function' || !env.URL) { stats.blocked++; note('unavailable', 'VOICE_TRANSPORT_NOT_CONNECTED'); return Promise.resolve('unavailable'); }
      cancel(); var my = ++seq; ctl = typeof env.AbortController === 'function' ? new env.AbortController() : null; stats.requests++;
      var live = function () { return my === seq; };
      var segs = segments(t), post = function (text) { return sendOne(via, spoken, context, source, text); };
      // Sonraki parca: onceki calarken hazirlanir; hazir olunca ve onceki bitince calar. Sonraki parcada hata olursa ses sessizce biter (metin ekranda).
      var finish = function () { cleanup(); pending = null; ctl = null; };
      var playNext = function (i, blob) {
        if (!live()) return; cleanup(); blobUrl = env.URL.createObjectURL(blob); audio = new env.Audio(blobUrl); var ended = false, next = null, failed = i + 1 >= segs.length;
        var advance = function () { if (!live() || !ended) return; if (failed) { finish(); note('done'); return; } if (next) playNext(i + 1, next); };
        audio.onended = function () { ended = true; advance(); }; audio.onerror = function () { finish(); note(i ? 'done' : 'unavailable', i ? null : 'VOICE_ADAPTER_FAILED'); };
        if (typeof opts.onAudio === 'function') { try { opts.onAudio(audio); } catch (e) {} }
        var p = audio.play(); if (p && p.catch) p.catch(function () { if (!live()) return; finish(); note('unavailable', 'VOICE_ADAPTER_FAILED'); });
        if (i + 1 < segs.length) { pending = true; stats.requests++; post(segs[i + 1]).then(function (r) { if (!live()) return null; if (!r.ok) { failed = true; advance(); return null; } return r.blob().then(function (b) { if (!live()) return; next = b; advance(); }); }, function () { if (live()) { failed = true; advance(); } }); }
      };
      return post(segs[0])
        .then(function (r) {
          if (!live()) return 'cancelled';
          if (!r.ok) return r.json().catch(function () { return {}; }).then(function (j) { if (!live()) return 'cancelled'; stats.blocked++; note('unavailable', typeof j.code === 'string' ? j.code : 'VOICE_ADAPTER_FAILED'); return 'unavailable'; });
          return r.blob().then(function (b) {
            if (!live()) return 'cancelled';
            stats.played++; note('playing'); playNext(0, b);
            return 'playing';
          });
        }, function () { if (!live()) return 'cancelled'; stats.blocked++; note('unavailable', 'VOICE_TRANSPORT_NOT_CONNECTED'); return 'unavailable'; })
        .then(function (res) { if (live() && !pending) ctl = null; return res; });   // sonraki parca hazirlaniyorsa iptal edilebilsin
    }
    // Akisli sesli yanit: metin gelirken tamamlanan cumleler siraya girer ve ilk parca hazir olunca calar. Ayni sinirlar: toplam MAX_CHARS,
    // en cok SEG_MAX parca, ayni anda en cok bir istek, tek uc (dile gore bir kez secilir), hata halinde ikinci uca gecis yok.
    // Doner: { push(simdiyeKadarkiMetin), end(tamMetin) }. cancel() akisi da keser.
    function openStream(lang, context, source) {
      if (!env || typeof env.fetch !== 'function' || typeof env.Audio !== 'function' || !env.URL) { stats.blocked++; note('unavailable', 'VOICE_TRANSPORT_NOT_CONNECTED'); return { push: function () {}, end: function () {} }; }
      cancel(); var my = ++seq, live = function () { return my === seq; }; ctl = typeof env.AbortController === 'function' ? new env.AbortController() : null; pending = true;
      var q = [], blobs = [], taken = 0, closed = false, spoken = null, via = null, fetching = false, playing = false, idx = 0, started = false, dead = false;
      var stop = function (kind, code) { if (dead) return; dead = true; cleanup(); pending = null; ctl = null; if (kind) note(kind, code || null); };
      var post = function (text) { return sendOne(via, spoken, context, source, text); };
      var pump = function () {
        if (!live() || dead) return;
        if (!fetching && blobs.length < q.length) { fetching = true; stats.requests++; post(q[blobs.length]).then(function (r) { return r.ok ? r.blob() : null; }, function () { return null; }).then(function (b) { if (!live() || dead) return; fetching = false; blobs.push(b); pump(); }); }
        if (!playing && idx < blobs.length) { var b = blobs[idx++]; if (!b) { if (!started) { stats.blocked++; stop('unavailable', 'VOICE_ADAPTER_FAILED'); } else stop('done'); return; }
          playing = true; cleanup(); blobUrl = env.URL.createObjectURL(b); audio = new env.Audio(blobUrl); if (!started) { started = true; stats.played++; note('playing'); }
          audio.onended = function () { playing = false; pump(); }; audio.onerror = function () { stop(started ? 'done' : 'unavailable', 'VOICE_ADAPTER_FAILED'); };
          if (typeof opts.onAudio === 'function') { try { opts.onAudio(audio); } catch (e) {} } var p = audio.play(); if (p && p.catch) p.catch(function () { if (live()) stop('unavailable', 'VOICE_ADAPTER_FAILED'); }); return; }
        if (!playing && !fetching && closed && idx >= q.length) stop(started ? 'done' : null);
      };
      var feed = function (text, isEnd) {
        if (!live() || dead || closed) return; var t = clean(text); if (t.length > MAX_CHARS) t = clip(t);
        if (via === null) { if (!isEnd && t.length < SEG_MIN) return; spoken = detect(t, lang); via = route(spoken); if (!via) { stats.textOnly++; stop('textOnly'); return; } }
        var rest = t.slice(taken);
        if (!isEnd && q.length < SEG_MAX - 1) { var rx = /[.!?。！？]["')\]]*(\s|$)/g, m, cut = -1; while ((m = rx.exec(rest))) { var e = m.index + m[0].length; if (e >= SEG_MIN && e < rest.length) { cut = e; break; } /* ILK cumle siniri: hizli model yaniti tek parcada gelince ilk ses parcasi 400 karaktere cikiyordu (2026-11-11) */ } if (cut > 0) { q.push(rest.slice(0, cut).trim()); taken += cut; } }
        if (isEnd) { rest = t.slice(taken).trim(); if (rest) q.push(rest); closed = true; }
        pump();
      };
      return { push: function (text) { feed(text, false); }, end: function (text) { feed(text, true); } };
    }
    return {
      isOn: function () { return on; },
      // Yalniz acik kullanici eylemiyle (explicit === true) acilir. Kapatmak her zaman mumkundur ve bekleyen sesi iptal eder.
      set: function (value, explicit) { var next = value === true && explicit === true; if (!next) cancel(); on = next; listeners.forEach(function (f) { try { f(on); } catch (e) {} }); return on; },
      onChange: function (f) { if (typeof f === 'function') listeners.push(f); },
      // Kullanicinin bu oturumda gonderdigi mesajin yaniti. userInitiated !== true ise veya anahtar kapaliysa HICBIR istek yapilmaz.
      reply: function (text, lang, userInitiated) { if (!on || userInitiated !== true) return Promise.resolve('off'); return request(text, lang, 'assistant_explicit_voice_reply', 'assistant_reply'); },
      // Mikrofonla sorulan sorunun yaniti: kullanici o turda sesle konustu (acik niyet); anahtardan bagimsiz, yalniz micInitiated === true ise.
      spoken: function (text, lang, micInitiated) { if (micInitiated !== true) return Promise.resolve('off'); return request(text, lang, 'assistant_explicit_voice_reply', 'assistant_reply'); },
      // Akisli yanit: 'switch' = sesli yanit anahtari acik; 'mic' = bu tur mikrofonla soruldu. Ikisi de degilse hicbir sey yapmaz (null).
      stream: function (lang, mode, userInitiated) { if (userInitiated !== true) return null; if (mode === 'switch' ? !on : mode !== 'mic') return null; return openStream(lang, 'assistant_explicit_voice_reply', 'assistant_reply'); },
      // READ dugmesi: tek seferlik acik onizleme (anahtardan bagimsiz)
      read: function (text, lang, explicit) { if (explicit !== true) return Promise.resolve('off'); return request(text, lang, 'explicit_user_hud_preview', 'hud_preview'); },
      cancel: cancel, stats: function () { return { on: on, requests: stats.requests, played: stats.played, blocked: stats.blocked, textOnly: stats.textOnly, cancelled: stats.cancelled }; },
      busy: function () { return !!(ctl || audio || pending); }
    };
  }

  // Ayarlar panelindeki satir. opts: { T, esc, replies, lang }
  function render(el, opts) {
    if (!el || !opts || !opts.replies) return null;
    var T = opts.T || function (s) { return s; };
    var esc = opts.esc || function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    var r = opts.replies; var textOnly = !route(opts.lang);
    el.innerHTML = '<div class="hx-row" id="hxVoiceReplies"><label for="hxVoiceRepliesBtn">' + esc(T(LABEL)) + '</label>' +
      '<button type="button" class="hx-btn" id="hxVoiceRepliesBtn" role="switch" aria-checked="' + (r.isOn() ? 'true' : 'false') + '">' + esc(T(r.isOn() ? 'On' : 'Off')) + '</button></div>' +
      '<div class="hx-note" style="width:0;min-width:100%">' + esc(T(NOTES.off)) + ' · ' + esc(T(NOTES.session)) + ' · ' + esc(T(NOTES.local)) + '</div>' +
      (textOnly ? '<div class="hx-note" id="hxVoiceRepliesLang" style="width:0;min-width:100%">' + esc(T(NOTES.textOnly)) + '</div>' : '') +
      '<div class="hx-note" style="width:0;min-width:100%">' + esc(T(NOTES.scope)) + '</div>';
    var btn = el.querySelector('#hxVoiceRepliesBtn');
    btn.onclick = function () { r.set(!r.isOn(), true); btn.setAttribute('aria-checked', r.isOn() ? 'true' : 'false'); btn.textContent = T(r.isOn() ? 'On' : 'Off'); };   // tiklama = acik kullanici niyeti
    return { button: btn, textOnly: textOnly };
  }

  return { TTS_URL: TTS_URL, LOCAL_URL: LOCAL_URL, LOCAL: LOCAL, setLocal: setLocal, detect: detect, route: route, MAX_CHARS: MAX_CHARS, LOCALE_MAP: LOCALE_MAP, TEXT_ONLY: TEXT_ONLY, LABEL: LABEL, NOTES: NOTES, localeFor: localeFor, isTextOnly: isTextOnly, clip: clip, segments: segments, create: create, render: render };
});
