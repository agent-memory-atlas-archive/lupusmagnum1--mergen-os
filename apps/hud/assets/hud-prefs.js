// Mergen HUD - gorunum tercihleri (yalnizca bu tarayicida, localStorage). Sunucuya/DB'ye yazilmaz; scheduler, ajan,
// trade, yayin, baglayici veya LLM davranisini DEGISTIRMEZ. Bilinmeyen deger -> varsayilan (fail-safe).
// Tarayicida window.MergenPrefs, Node testlerinde module.exports.
(function (root) {
  var KEY = 'mergen.hud.prefs.v1';
  var LANGS = ['en', 'tr', 'es', 'fr', 'de', 'it', 'pt', 'ru', 'ar', 'ja', 'ko', 'zh-CN'];
  var SCHEMA = {
    lang: { values: LANGS, def: 'en' },
    motion: { values: ['on', 'reduced', 'off'], def: null },     // null -> isletim sistemi tercihi
    density: { values: ['calm', 'standard', 'dense'], def: 'standard' },
    view: { values: ['normal', 'focus', 'quiet', 'review', 'developer'], def: 'normal' },
    cards: { list: ['briefing', 'studio', 'timeline', 'team', 'metrics', 'revenue', 'neural', 'sys'] },   // ana ekranda gorunen kartlar (yalniz gorunum); bilinmeyen deger -> hepsi
    devAuto: { values: [true, false], def: true },                // kod algilaninca Developer gorunumune otomatik gec (yalniz gorunum)
    devView: { values: [true, false], def: false },
    theme: { values: ['dark', 'light', 'system'], def: 'dark' },      // yalniz gorunum; koyu tema varsayilan
    notify: { values: ['off', 'on'], def: 'off' },                // kullanici acikca acmadikca kapali
    notifyAsked: { values: [true, false], def: false },           // izin bir kez soruldu mu (tekrar sorulmaz)
    // Erisilebilirlik (V6, hud-a11y.js): her biri ayri, VARSAYILAN KAPALI; a11yAll hepsini birden acar/kapatir (Ctrl+Alt+A, "erisilebilirligi ac")
    a11yResults: { values: [false, true], def: false },          // uzun is bitince kisa sesli bildirim (sessiz saatlere uyar)
    a11yNarrate: { values: [false, true], def: false },          // yeni onay ve sayfa degisimini sesle soyle
    a11yLonger: { values: [false, true], def: false },           // bildirim, onay karti ve sohbet sonmesi uc kat uzun
    a11yEasy: { values: [false, true], def: false },             // V5 kolay okuma: buyuk yazi, yuksek karsitlik (hud-theme.js data-easy)
    a11yAll: { values: [false, true], def: false },
  };
  var A11Y = ['a11yResults', 'a11yNarrate', 'a11yLonger', 'a11yEasy'];
  // Gorunum modlarinin durust aciklamasi: Focus / Quiet / Review yalnizca HUD vurgusu; Developer ayri bir yerlesimdir
  var VIEW_HELP = {
    normal: 'Standard HUD layout.',
    focus: 'Highlights Daily Briefing and the operations dock; dims secondary cards.',
    quiet: 'Hides the news ticker and softens glows.',
    review: 'Highlights Video Studio and the Approval Queue for review.',
    developer: 'Three panes for coding: conversation, repository status and live output. Cards are hidden.',
  };
  var THEME_HELP = { dark: 'Dark theme (default).', light: 'Light theme.', system: 'Follows the operating system setting.' };
  // Kod sinyali (saf): kullanici mesajinda kod blogu / kod istegi var mi? Yalniz GORUNUM gecisi icin kullanilir; hicbir izni veya araci etkilemez.
  var CODE_ASK = /\b(write|fix|refactor|debug|review|implement|rewrite)\b[^.\n]{0,40}\b(code|function|bug|class|module|unit test|regex|query|api|endpoint)\b|\b(stack ?trace|pull request|unit test|syntax error|compile error)\b|\bkod(u|un|unu|da|lama)?\b[^.\n]{0,24}\b(yaz|d\u00fczelt|incele|\u00e7al\u0131\u015ft\u0131r|refakt)|\b(fonksiyon|betik)\b[^.\n]{0,24}\b(yaz|d\u00fczelt)|\bhata ay\u0131kla/i;
  var CODE_SHAPE = /```|^\s{0,3}(const|let|var|function|class|import|export|def|from|public|private|#include|SELECT|INSERT|UPDATE)\b[^\n]*[;{(:=]|=>\s*[{(]|<\/?[a-z][a-z0-9]*(\s[^>]*)?>\s*$|\b[a-zA-Z_]\w*\([^)]{0,60}\)\s*[{;]/m;
  function codeSignal(text) { var s = String(text == null ? '' : text); if (s.length < 6 || s.length > 20000) return false; return CODE_SHAPE.test(s) || CODE_ASK.test(s); }
  // Kod modu K3 (saf): kod kutusuna yazilan istek genel bir soru mu? Temkinli: yalniz gundelik konu sozcugu VAR ve kod/proje izi YOKSA true
  // (yanlis yonlendirme kod sorusunu genel ajana kacirmasin; supheli durumda Mergen Code'da kalir). Yalniz yonlendirme; izin ve araci etkilemez.
  // JS \b Turkce harfleri sozcuk saymaz ("kaç", "şarkı"): sozcuk basi harf sinifiyla; sonu acik (ekler: "toplantım", "şarkıyı")
  var WB = '(?:^|[^A-Za-z0-9_\\u00C0-\\u024F])';
  var GENERAL_ASK = new RegExp(WB + '(hava( durumu)?|weather|saat ka[çc]|what time|takvim|calendar|toplant[ıi]|meeting|hat[ıi]rlat|remind|e-?posta|mail|haber|news|m[üu]zik|[şs]ark[ıi]|music|song|d[öo]viz|bitcoin|borsa|stock|tarif|recipe|[çc]evir|translate|yar[ıi]n|tomorrow|bug[üu]n ne|randevu|appointment|ma[çc] sonucu|film|movie|nas[ıi]ls[ıi]n|how are you)', 'i');
  var PROJECT_HINT = new RegExp(WB + '(kod|code|dosya|file|test|fonksiyon|function|hata|bug|error|commit|branch|dal[ıi]|proje|project|repo|mod[üu]l|module|sat[ıi]r|line|derle|build|npm|node|api|endpoint|s[ıi]n[ıi]f|class|de[ğg]i[şs]ken|variable|refakt|script|betik)|\\.(js|ts|py|json|css|html|md)\\b|[\\/\\\\]\\w', 'i');
  function generalSignal(text) { var s = String(text == null ? '' : text).trim(); if (s.length < 3 || s.length > 600 || codeSignal(s)) return false; return GENERAL_ASK.test(s) && !PROJECT_HINT.test(s); }
  // Arac sinyali (saf): ajan gunlugunde kod/dosya araci cagrisi
  var CODE_TOOLS = ['self_improve', 'self_merge', 'file_write', 'run_powershell', 'pcuse_apply_edit', 'skill_factory_draft'];
  function toolSignal(message) { var m = /\[ARAC\]\s+([a-z0-9_]+)/.exec(String(message == null ? '' : message)); return !!m && CODE_TOOLS.indexOf(m[1]) >= 0; }
  var DISPLAY_ONLY = 'Display only — does not change scheduler, agents, trading or notifications.';

  function store(s) { return s || (typeof localStorage !== 'undefined' ? localStorage : null); }
  function sanitize(o) {
    var out = {};
    Object.keys(SCHEMA).forEach(function (k) { var v = o && o[k], sc = SCHEMA[k];
      // Liste tercihi: kullanicinin SIRASI korunur (kart sirasi); bilinmeyen ve yinelenen kimlik atilir
      if (sc.list) { out[k] = Array.isArray(v) ? v.filter(function (x, i) { return sc.list.indexOf(x) >= 0 && v.indexOf(x) === i; }) : sc.list.slice(); return; }
      out[k] = sc.values.indexOf(v) >= 0 ? v : sc.def; });
    return out;
  }
  function load(s) { var st = store(s); try { return sanitize(JSON.parse((st && st.getItem(KEY)) || '{}')); } catch (e) { return sanitize({}); } }
  function save(p, s) { var st = store(s); var clean = sanitize(p); try { st && st.setItem(KEY, JSON.stringify(clean)); } catch (e) {} return clean; }
  function set(k, v, s) { if (!SCHEMA[k]) throw new Error('Unknown HUD preference: ' + k); if (SCHEMA[k].list ? !Array.isArray(v) : SCHEMA[k].values.indexOf(v) < 0) throw new Error('Invalid value for ' + k); var p = load(s); p[k] = v;
    // Hepsi birden: uc anahtar ve hareketi azalt; kapatinca hareket yalniz bizim actigimiz "azaltilmis" ise isletim sistemine doner
    if (k === 'a11yAll') { A11Y.forEach(function (a) { p[a] = v; }); if (v) p.motion = 'reduced'; else if (p.motion === 'reduced') p.motion = null; }
    return save(p, s); }
  // Etkin hareket: kullanici secimi > OS reduced-motion > on
  function effectiveMotion(p, osReduced) { var m = p && p.motion; if (m === 'on' || m === 'reduced' || m === 'off') return m; return osReduced ? 'reduced' : 'on'; }
  // Ekran boyutuna gore otomatik kompakt; kullanicinin acik 'calm' tercihini ezmez
  function effectiveDensity(p, w, h) { var d = (p && p.density) || 'standard'; if (d === 'standard' && (h <= 800 || w <= 1320)) return 'compact'; return d; }
  function daypart(hour) { hour = Number(hour); return hour >= 5 && hour < 11 ? 'morning' : hour >= 11 && hour < 17 ? 'day' : hour >= 17 && hour < 21 ? 'evening' : 'night'; }

  // Bildirim durum makinesi: izin yalnizca acik kullanici eyleminde istenir; reddedilirse tekrar istenmez.
  function notifyState(p, perm) {
    if (perm === 'unsupported') return 'unsupported';
    if (perm === 'denied') return 'blocked';
    if (p.notify !== 'on') return 'off';
    return perm === 'granted' ? 'on' : 'pending';
  }
  function canAskPermission(p, perm) { return perm === 'default' && p.notifyAsked !== true; }
  // Hangi olaylar bildirim uretebilir (gurultu yok: basari, telemetri, trade hareketi bildirilmez)
  function notifiable(ev, data) {
    data = data || {};
    if (ev === 'approval:new') return { title: 'Approval needed', body: String(data.tool || 'An action') + ' is waiting for your decision' };
    if (ev === 'guard:changed') return { title: data.killSwitch ? 'Kill switch ON' : 'Kill switch OFF', body: data.killSwitch ? 'Agents, workflows and trading are blocked' : 'Normal operation resumed' };
    if (ev === 'system:error' && /\[WORKFLOW\][^\n]*hata/i.test(String(data.message || ''))) return { title: 'Workflow failed', body: String(data.message).replace(/^\d\d:\d\d:\d\d\s*/, '').slice(0, 140) };
    return null;
  }

  // Orb imlec egimi: imlec ile orb merkezi arasindaki normalize vektor (orb boyutuna bolunmus). Saf hesap; DOM yok.
  // Etki alani 'radius' orb boyu kadar; disinda notr. Ic cekirdek/logo en cok, dis halka en az hareket eder.
  function tiltFor(nx, ny, opts) {
    opts = opts || {}; var max = opts.maxDeg || 11, radius = opts.radius || 2.2;
    nx = Number(nx) || 0; ny = Number(ny) || 0; var dist = Math.hypot(nx, ny);
    var neutral = { active: false, rx: 0, ry: 0, lx: 0, ly: 0, ox: 0, oy: 0, gx: 50, gy: 35, go: 0 };
    if (!isFinite(dist) || dist > radius) return neutral;
    var k = dist > 1 ? 1 / dist : 1; var cx = nx * k, cy = ny * k; var near = 1 - Math.min(dist, radius) / radius;
    var r = function (v, d) { var p = Math.pow(10, d || 2); return Math.round(v * p) / p + 0; };
    return { active: true, rx: r(-cy * max), ry: r(cx * max), lx: r(cx * 12, 1), ly: r(cy * 12, 1), ox: r(cx * 3, 1), oy: r(cy * 3, 1), gx: r(50 + cx * 30, 1), gy: r(50 + cy * 30, 1), go: r(0.25 + 0.55 * near) };
  }

  // Sag kenar gezinme tepsisi durum makinesi (saf; zamanlayicilar enjekte edilir, DOM yok, sunucuya yazmaz).
  // Durumlar: closed | rail (hover ile ikon rayi) | expanded (tik/klavye ile sabitlenmis, etiketli).
  var TRAY_OPEN_MS = 180, TRAY_CLOSE_MS = 500;
  function trayController(opts) {
    opts = opts || {}; var st = opts.setTimeout || setTimeout, ct = opts.clearTimeout || clearTimeout, cb = opts.onChange || function () {};
    var s = { state: 'closed', pinned: false }, inside = false, focusInside = false, openT = null, closeT = null;
    function set(state, pinned) { var ch = s.state !== state || s.pinned !== pinned; s.state = state; s.pinned = pinned; if (ch) cb({ state: state, pinned: pinned }); }
    function cancel() { if (openT) { ct(openT); openT = null; } if (closeT) { ct(closeT); closeT = null; } }
    function scheduleClose() { if (closeT) ct(closeT); closeT = st(function () { closeT = null; if (!inside && !focusInside && !s.pinned) set('closed', false); }, TRAY_CLOSE_MS); }
    return {
      get: function () { return { state: s.state, pinned: s.pinned }; },
      enter: function (pointerType) {
        inside = true; if (closeT) { ct(closeT); closeT = null; }
        if (pointerType === 'touch' || s.state !== 'closed' || openT) return;
        openT = st(function () { openT = null; if (inside && s.state === 'closed') set('rail', false); }, TRAY_OPEN_MS);
      },
      leave: function () { inside = false; if (openT) { ct(openT); openT = null; } if (s.state !== 'closed' && !s.pinned && !focusInside) scheduleClose(); },
      toggle: function () { cancel(); if (s.pinned) set('closed', false); else set('expanded', true); },
      close: function () { cancel(); var was = s.state !== 'closed'; set('closed', false); return was; },
      focusIn: function () { focusInside = true; if (closeT) { ct(closeT); closeT = null; } },
      focusOut: function () { focusInside = false; if (s.state !== 'closed' && !s.pinned && !inside) scheduleClose(); },
      outside: function () { if (s.state !== 'closed' && !s.pinned) { cancel(); set('closed', false); } },
    };
  }

  var api = { KEY: KEY, trayController: trayController, TRAY_OPEN_MS: TRAY_OPEN_MS, TRAY_CLOSE_MS: TRAY_CLOSE_MS, LANGS: LANGS, SCHEMA: SCHEMA, VIEW_HELP: VIEW_HELP, CODE_TOOLS: CODE_TOOLS, codeSignal: codeSignal, generalSignal: generalSignal, toolSignal: toolSignal, THEME_HELP: THEME_HELP, DISPLAY_ONLY: DISPLAY_ONLY, sanitize: sanitize, load: load, save: save, set: set,
    effectiveMotion: effectiveMotion, effectiveDensity: effectiveDensity, daypart: daypart, notifyState: notifyState, canAskPermission: canAskPermission, notifiable: notifiable, tiltFor: tiltFor };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MergenPrefs = api;
})(typeof window !== 'undefined' ? window : null);
