/* Mergen HUD - Voice Preview yuzeyi (Faz 1A / dilim 2). Gercek, GECICI ses onizlemesi; yalniz onayli yerel saglayici.
   - Onizleme YALNIZCA kullanicinin dugmeye basmasiyla baslar. Sayfa acilisinda veya otomatik olarak sentez yapilmaz.
   - Ses istegi yalniz Mergen'in kendi /api/tts ucuna gider (sunucu politika kapisindan gecer); dis adrese istek yoktur.
   - Saglayici kapaliysa "Voice provider unavailable" gosterilir; baska saglayiciya veya tarayici sesine dusulmez.
   - Ses yalniz bellekte (blob URL) tutulur; oynatma bitince, iptalde veya hatada temizlenir. Kaydetme/indirme yoktur.
   - Export, publish, workflow, schedule, otomatik yanit, toplu uretim veya terfi kontrolu YOKTUR.
   Test harness'i window.__MERGEN_VOICE_TEST_ADAPTER__ enjekte ederse onun yerine sahte adaptor kullanilir. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.MergenVoicePreview = api;
})(typeof window !== 'undefined' ? window : this, function (root) {
  'use strict';
  var NOTICE = 'Preview only — not available for export, publishing, workflows, or automation.';
  var DISABLED = 'No approved voice provider is connected. Preview is disabled.';
  var UNAVAILABLE = 'Voice provider unavailable.';
  var READY = 'Voice provider ready.';
  var CHECKING = 'Checking voice provider…';
  var RESTART = 'Voice preview activates after the next Mergen restart.';
  var TEST_NOTE = 'Test adapter — no audio, no network.';
  var SAMPLE = 'Hello, this is Mergen. This is a short voice preview.';
  var TTS_URL = '/api/tts', STATUS_URL = '/api/voice-preview/status';
  var STATE_LABEL = { idle: 'Idle', queued: 'Queued', preparing: 'Preparing', ready: 'Ready', playing: 'Playing', cancelled: 'Cancelled', completed: 'Completed', failed: 'Failed', blocked: 'Blocked' };
  // Sunucudaki politika kodlariyla ayni guvenli metinler (services/voice/policy.js); endpoint veya kimlik bilgisi icermez
  var REASONS = {
    VOICE_REQUEST_MALFORMED: 'The voice request is not valid.',
    VOICE_CONTEXT_REQUIRED: 'A known usage context is required.',
    VOICE_EXPLICIT_USER_INTENT_REQUIRED: 'Voice preview starts only when you ask for it.',
    VOICE_INTERACTIVE_SESSION_REQUIRED: 'Voice preview needs an interactive session.',
    VOICE_PROVIDER_NOT_APPROVED: 'This voice provider is not approved.',
    VOICE_TRANSPORT_NOT_CONNECTED: 'Voice provider unavailable.',
    VOICE_PREVIEW_TIMEOUT: 'The voice preview timed out.',
    VOICE_INVALID_RESPONSE: 'The voice provider returned an invalid response.',
    VOICE_ADAPTER_FAILED: 'The voice preview failed.',
    VOICE_LOCALE_NOT_SUPPORTED: 'Voice preview is not available for this language yet.',
    VOICE_LOCALE_REQUIRED: 'A language is required for voice preview.',
    VOICE_LOCALE_INVALID: 'The language code is not valid.',
    VOICE_LOCALE_AMBIGUOUS: 'The text does not look like clear English, so the preview was not started.',
    VOICE_TEXT_ENCODING_INVALID: 'The text could not be read reliably, so the preview was not started.',
    VOICE_PREVIEW_TOO_LONG: 'This text is too long for a voice preview.',
    VOICE_MODEL_UNVERIFIED: 'The local voice model could not be verified.',
    VOICE_CANCELLED: 'Voice preview cancelled.',
    VOICE_SUPERSEDED: 'Voice preview replaced by a newer request.',
    VOICE_TEST_MODE: 'Voice preview is off in test mode.',
    EDGE_TTS_PREVIEW_NOT_ENABLED: 'This voice is not enabled for preview.',
    EDGE_TTS_PREVIEW_ONLY: 'This voice is available for preview only.',
    EDGE_TTS_PERSISTENCE_BLOCKED: 'Preview audio cannot be saved.',
    EDGE_TTS_EXPORT_BLOCKED: 'This voice cannot be used for export or rendering.',
    EDGE_TTS_PUBLISH_BLOCKED: 'This voice cannot be used for publishing, uploads or messages.',
    EDGE_TTS_WORKFLOW_BLOCKED: 'This voice cannot be used in workflows or schedules.',
    EDGE_TTS_BACKGROUND_BLOCKED: 'This voice cannot run in the background or reply automatically.',
    EDGE_TTS_BATCH_BLOCKED: 'This voice cannot be used for batch generation.'
  };
  function reasonText(code) { return REASONS[code] || 'Voice request blocked.'; }
  function coded(code) { var e = new Error(code); e.code = code; return e; }

  // Gercek adaptor: yalniz ayni kaynakli /api/tts; ses blob URL olarak bellekte, oynatma sonunda temizlenir
  function httpAdapter(env) {
    env = env || root; var blobUrl = null, audio = null;
    function cleanup() { if (audio) { try { audio.pause(); } catch (e) {} audio.onended = audio.onerror = null; audio = null; } if (blobUrl) { try { env.URL.revokeObjectURL(blobUrl); } catch (e) {} blobUrl = null; } }
    return {
      real: true, cleanup: cleanup, hasAudio: function () { return !!blobUrl; },
      prepare: function (o) {
        return env.fetch(TTS_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: o.signal,
          body: JSON.stringify({ text: SAMPLE, locale: 'en-US', source: 'hud_preview', useContext: 'explicit_user_hud_preview', explicitUserIntent: true }) })
          .then(function (r) {
            if (r.ok) return r.blob();
            return r.json().catch(function () { return {}; }).then(function (j) { throw coded(typeof j.code === 'string' ? j.code : (r.status === 404 ? 'VOICE_TRANSPORT_NOT_CONNECTED' : 'VOICE_ADAPTER_FAILED')); });
          }, function () { throw coded(o.signal && o.signal.aborted ? 'VOICE_CANCELLED' : 'VOICE_TRANSPORT_NOT_CONNECTED'); })
          .then(function (b) { cleanup(); blobUrl = env.URL.createObjectURL(b); });
      },
      play: function (o) {
        return new Promise(function (res, rej) {
          if (!blobUrl) return rej(coded('VOICE_ADAPTER_FAILED'));
          audio = new env.Audio(blobUrl);
          audio.onended = function () { cleanup(); res(); };
          audio.onerror = function () { cleanup(); rej(coded('VOICE_ADAPTER_FAILED')); };
          if (o.signal && o.signal.addEventListener) o.signal.addEventListener('abort', function () { cleanup(); rej(coded('VOICE_CANCELLED')); }, { once: true });
          var p = audio.play(); if (p && p.catch) p.catch(function () { cleanup(); rej(coded('VOICE_ADAPTER_FAILED')); });
        });
      }
    };
  }

  // Istemci tarafi kucuk durum makinesi: verilen adaptoru surer
  function createController(adapter, onState) {
    var state = 'idle', token = 0, ctl = null;
    function set(s, code) { state = s; if (onState) onState(s, code || null); }
    function clean() { if (adapter && typeof adapter.cleanup === 'function') adapter.cleanup(); }
    return {
      state: function () { return state; },
      busy: function () { return state === 'queued' || state === 'preparing' || state === 'ready' || state === 'playing'; },
      start: function (explicit) {
        if (explicit !== true) { set('blocked', 'VOICE_EXPLICIT_USER_INTENT_REQUIRED'); return Promise.resolve('blocked'); }
        if (!adapter || typeof adapter.prepare !== 'function' || typeof adapter.play !== 'function') { set('blocked', 'VOICE_TRANSPORT_NOT_CONNECTED'); return Promise.resolve('blocked'); }
        if (this.busy()) this.cancel();
        var my = ++token; ctl = typeof AbortController === 'function' ? new AbortController() : { signal: { aborted: false }, abort: function () { this.signal.aborted = true; } };
        var sig = ctl.signal; var live = function () { return my === token && !sig.aborted; };
        set('queued');
        return Promise.resolve().then(function () { if (!live()) return 'cancelled'; set('preparing'); return adapter.prepare({ signal: sig }); })
          .then(function (r) { if (r === 'cancelled' || !live()) return 'cancelled'; set('ready'); set('playing'); return adapter.play({ signal: sig }); })
          .then(function (r) { if (r === 'cancelled' || !live()) return 'cancelled'; clean(); set('completed'); return 'completed'; })
          .catch(function (e) { if (!live()) return 'cancelled'; clean(); set('failed', (e && typeof e.code === 'string' && e.code) || 'VOICE_ADAPTER_FAILED'); return 'failed'; });
      },
      cancel: function () { if (!this.busy()) return false; token++; if (ctl) ctl.abort(); clean(); set('cancelled'); return true; }
    };
  }

  // Ayarlar panelindeki satiri cizer. opts: { T, esc, adapter, status }
  function render(el, opts) {
    if (!el) return null; opts = opts || {};
    var T = opts.T || function (s) { return s; };
    var esc = opts.esc || function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    var test = opts.adapter || (root && root.__MERGEN_VOICE_TEST_ADAPTER__) || null;
    var canReal = !!(root && typeof root.fetch === 'function' && typeof root.Audio === 'function' && root.URL);
    var adapter = test || (canReal ? httpAdapter(root) : null);
    var enabled = !!adapter, real = !!adapter && !test;
    el.innerHTML = '<div class="hx-row" id="hxVoicePrev"><label for="hxVoiceBtn">' + esc(T('Voice preview')) + '</label>' +
      '<button type="button" class="hx-btn" id="hxVoiceBtn"' + (enabled ? '' : ' disabled aria-disabled="true" title="' + esc(T(DISABLED)) + '"') + '>' + esc(T('Preview')) + '</button></div>' +
      '<div class="hx-note" id="hxVoiceNote" style="width:0;min-width:100%">' + esc(T(NOTICE)) + '</div>' +
      '<div class="hx-note" id="hxVoiceState" style="width:0;min-width:100%" role="status" aria-live="polite">' + esc(T(!enabled ? DISABLED : real ? CHECKING : TEST_NOTE)) + '</div>';
    var btn = el.querySelector('#hxVoiceBtn'), st = el.querySelector('#hxVoiceState');
    if (!enabled) return { enabled: false, controller: null, real: false };
    var suffix = real ? '' : ' · ' + T(TEST_NOTE);
    var c = createController(adapter, function (s, code) {
      st.textContent = (s === 'failed' && code ? T(reasonText(code)) : T(STATE_LABEL[s] || s) + (code ? ' — ' + T(reasonText(code)) : '')) + suffix;
      btn.textContent = T(c && c.busy() ? 'Cancel' : 'Preview');
    });
    btn.onclick = function () { if (c.busy()) c.cancel(); else c.start(true); };   // tiklama = acik kullanici niyeti
    // Durum sorgusu (salt-okunur GET; sentez degil). Yalniz panel acildiginda calisir.
    var statusP = null;
    if (real && opts.status !== false) {
      statusP = root.fetch(STATUS_URL).then(function (r) {
        if (r.status === 404) { btn.disabled = true; btn.setAttribute('aria-disabled', 'true'); if (!c.busy()) st.textContent = T(RESTART); return { available: false, restart: true }; }
        return r.json().then(function (j) { if (!c.busy() && c.state() === 'idle') st.textContent = j && j.available ? T(READY) : T(reasonText(j && j.code)); return j; });
      }).catch(function () { if (!c.busy() && c.state() === 'idle') st.textContent = T(UNAVAILABLE); return { available: false }; });
    }
    return { enabled: true, controller: c, real: real, status: statusP };
  }

  return { NOTICE: NOTICE, DISABLED: DISABLED, UNAVAILABLE: UNAVAILABLE, READY: READY, CHECKING: CHECKING, RESTART: RESTART, TEST_NOTE: TEST_NOTE, SAMPLE: SAMPLE, TTS_URL: TTS_URL, STATUS_URL: STATUS_URL,
    STATE_LABEL: STATE_LABEL, REASONS: REASONS, reasonText: reasonText, httpAdapter: httpAdapter, createController: createController, render: render };
});
