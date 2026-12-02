// Mergen HUD - i18n (lazy-loaded per-language JSON packs under /assets/i18n/<lang>.json).
// Ingilizce birincil katalogdur; eksik ceviri -> Ingilizce (teknik anahtar asla gosterilmez).
// Dil secimi yalnizca HUD gorunum tercihidir: workflow, scheduler, LLM veya ajan davranisini DEGISTIRMEZ.
// Tarayicida window.MergenI18n, Node testlerinde module.exports.
(function (root) {
  var LANGS = ['en', 'tr', 'es', 'fr', 'de', 'it', 'pt', 'ru', 'ar', 'ja', 'ko', 'zh-CN'];
  var NAMES = { en: 'English', tr: 'Türkçe', es: 'Español', fr: 'Français', de: 'Deutsch', it: 'Italiano', pt: 'Português', ru: 'Русский', ar: 'العربية', ja: '日本語', ko: '한국어', 'zh-CN': '简体中文' };
  var RTL = { ar: true };
  var IDX = {}; LANGS.forEach(function (l, i) { IDX[l] = i; });

  var IS_NODE = (typeof module === 'object' && module.exports && typeof require === 'function' && typeof __dirname === 'string');
  var LOADED = { en: true };
  var INFLIGHT = {};
  var MAP = {};       // enKey -> row array [en, tr, es, ...]
  var TRMAP = {};     // trKey -> row array (for Turkish-sourced subpages)
  var TPL_MAP = {};   // enTpl -> row array
  var PATTERNS = [];  // compiled regex patterns for TEMPLATES
  var esc = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
  var DUR = '(\\d+h \\d+m|\\d+[hm])';

  function norm(l) {
    l = String(l || '');
    if (IDX[l] != null) return l;
    var b = l.split('-')[0].toLowerCase();
    if (b === 'zh') return 'zh-CN';
    return IDX[b] != null ? b : 'en';
  }

  function ensureRow(enKey) {
    var row = MAP[enKey];
    if (!row) {
      row = [enKey];
      MAP[enKey] = row;
    }
    return row;
  }

  function ensureTplRow(enTpl) {
    var row = TPL_MAP[enTpl];
    if (!row) {
      row = [enTpl];
      TPL_MAP[enTpl] = row;
      var src = esc(enTpl).replace(/\\\{(\d)\\\}/g, '(.+?)');
      if (/^(.*\s)?in \\\{\d\\\}$/i.test(esc(enTpl))) src = src.replace(/\(\.\+\?\)$/, DUR);
      PATTERNS.push({ row: row, rx: new RegExp('^' + src + '$') });
    }
    return row;
  }

  function mergePack(lang, pack) {
    var li = IDX[lang];
    if (li == null || !pack) return;
    LOADED[lang] = true;
    if (lang === 'en') {
      (pack.rows || []).forEach(function (enKey) { ensureRow(enKey); });
      (pack.templates || []).forEach(function (enTpl) { ensureTplRow(enTpl); });
      return;
    }
    var rows = pack.rows || {};
    Object.keys(rows).forEach(function (enKey) {
      var val = rows[enKey];
      if (typeof val !== 'string' || !val) return;
      var row = ensureRow(enKey);
      row[li] = val;
      if (lang === 'tr' && val !== enKey && !TRMAP[val] && !MAP[val]) TRMAP[val] = row;
    });
    var tpls = pack.templates || {};
    Object.keys(tpls).forEach(function (enTpl) {
      var val = tpls[enTpl];
      if (typeof val !== 'string' || !val) return;
      var row = ensureTplRow(enTpl);
      row[li] = val;
    });
  }

  // Node synchronous loader (keeps all existing unit tests synchronous & 100% compatible)
  function loadSyncNode(lang) {
    if (!IS_NODE || LOADED[lang]) return true;
    try {
      var fs = require('fs');
      var path = require('path');
      var p = path.join(__dirname, 'i18n', lang + '.json');
      if (!fs.existsSync(p)) { LOADED[lang] = true; return false; }
      var data = JSON.parse(fs.readFileSync(p, 'utf8'));
      mergePack(lang, data);
      return true;
    } catch (e) {
      LOADED[lang] = true;
      return false;
    }
  }

  // Browser async lazy-loader: fetches /assets/i18n/<lang>.json once and caches
  function loadLang(lang, onDone) {
    lang = norm(lang);
    if (LOADED[lang]) {
      if (typeof onDone === 'function') onDone(lang);
      return Promise.resolve(lang);
    }
    if (IS_NODE) {
      loadSyncNode(lang);
      if (typeof onDone === 'function') onDone(lang);
      return Promise.resolve(lang);
    }
    if (INFLIGHT[lang]) {
      if (typeof onDone === 'function') INFLIGHT[lang].then(onDone);
      return INFLIGHT[lang];
    }
    if (typeof fetch !== 'function') {
      LOADED[lang] = true;
      if (typeof onDone === 'function') onDone(lang);
      return Promise.resolve(lang);
    }
    INFLIGHT[lang] = fetch('/assets/i18n/' + encodeURIComponent(lang) + '.json')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (pack) {
        if (pack) mergePack(lang, pack);
        else LOADED[lang] = true;
        delete INFLIGHT[lang];
        return lang;
      })
      .catch(function () {
        LOADED[lang] = true;
        delete INFLIGHT[lang];
        return lang;
      });
    if (typeof onDone === 'function') INFLIGHT[lang].then(onDone);
    return INFLIGHT[lang];
  }

  // Lazy ROWS / TEMPLATES reconstruction for Node tests that inspect I.ROWS or I.TEMPLATES directly
  var _cachedRows = null;
  var _cachedTemplates = null;
  function buildFullMatrix() {
    if (!IS_NODE) return { rows: [], templates: [] };
    if (_cachedRows && _cachedTemplates) return { rows: _cachedRows, templates: _cachedTemplates };
    var fs = require('fs');
    var path = require('path');
    var dir = path.join(__dirname, 'i18n');
    var enPack = JSON.parse(fs.readFileSync(path.join(dir, 'en.json'), 'utf8'));
    mergePack('en', enPack);
    for (var i = 1; i < LANGS.length; i++) loadSyncNode(LANGS[i]);
    _cachedRows = (enPack.rows || []).map(function (enKey) {
      var r = MAP[enKey] || [enKey];
      var full = new Array(LANGS.length);
      for (var k = 0; k < LANGS.length; k++) full[k] = r[k] || enKey;
      return full;
    });
    _cachedTemplates = (enPack.templates || []).map(function (enTpl) {
      var r = TPL_MAP[enTpl] || [enTpl];
      var full = new Array(LANGS.length);
      for (var k = 0; k < LANGS.length; k++) full[k] = r[k] || enTpl;
      return full;
    });
    return { rows: _cachedRows, templates: _cachedTemplates };
  }

  // Alt sayfa ciftleri: [Turkce, Ingilizce]
  var PAIRMAP = {}, PHR = [], TPLS = [], PAIRS_ON = false, LET = 'A-Za-z\u00c7\u011e\u0130\u00d6\u015e\u00dc\u00e7\u011f\u0131\u00f6\u015f\u00fc';
  function addPairs(pairs, lang, L) {
    if (lang != null) {
      var li = IDX[lang]; if (li == null || li < 2 || !L) return;
      (pairs || []).forEach(function (p, i) {
        var v = L[i]; if (typeof v !== 'string' || !v) return;
        var row = PAIRMAP[String(p[0] || '').replace(/\s+/g, ' ').trim()];
        if (row && row[0] === String(p[1] || '')) row[li] = v;
      });
      return;
    }
    (pairs || []).forEach(function (p) {
      var tr = String(p[0] || '').replace(/\s+/g, ' ').trim(), en = String(p[1] || '');
      if (!tr || !en || tr === en || MAP[tr] || PAIRMAP[tr]) return;
      var row = [en, tr]; PAIRMAP[tr] = row;
      if (/\{\d\}/.test(tr)) {
        var ord = [];
        var src = tr.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\d)\}/g, function (_, d) { ord.push(Number(d)); return '(.+?)'; });
        if (src.indexOf('{') < 0) { PAIRS_ON = true; TPLS.push({ row: row, ord: ord, rx: new RegExp('^' + src + '$') }); return; }
      }
      PAIRS_ON = true;
      if (p[2] || /[ :\u00b7(]/.test(tr)) PHR.push({ tr: tr, row: row, rx: new RegExp('(^|[^' + LET + '])' + tr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![' + LET + '])', 'g') });
    });
    PHR.sort(function (a, b) { return b.tr.length - a.tr.length; });
  }

  var SRC_ON = false;
  function addSource(rows) {
    var n = 0;
    (rows || []).forEach(function (r) {
      var en = String((r && r[0]) || '').replace(/\s+/g, ' ').trim();
      if (!en || MAP[en] || !r[1] || r[1] === r[0]) return;
      MAP[en] = r.slice(0, LANGS.length);
      n++;
    });
    if (n) SRC_ON = true;
    return n;
  }

  // Tek metin cevirisi; bilinmeyen metin aynen kalir (Ingilizce fallback). Kaliplar ic ice cevrilir.
  function t(text, lang) {
    lang = norm(lang);
    if (IS_NODE) {
      if (!LOADED[lang]) loadSyncNode(lang);
      if (!LOADED.tr) loadSyncNode('tr');
    }
    var s = String(text == null ? '' : text); if (!s.trim()) return s;
    var key = s.trim();
    var row = MAP[key] || (SRC_ON ? MAP[key.replace(/\s+/g, ' ')] : null);
    var paged = PAIRS_ON && !row && lang !== 'tr', flat = paged ? key.replace(/\s+/g, ' ') : '';
    if (paged && PAIRMAP[flat]) return s.replace(key, PAIRMAP[flat][IDX[lang]] || PAIRMAP[flat][0]);
    if (!row && TRMAP[key]) { var tv = TRMAP[key][IDX[lang]] || TRMAP[key][0]; return tv ? s.replace(key, tv) : s; }
    if (paged) for (var ti = 0; ti < TPLS.length; ti++) {
      var tm = flat.match(TPLS[ti].rx); if (!tm) continue;
      var vals = {}; TPLS[ti].ord.forEach(function (d, k) { vals[d] = tm[k + 1]; });
      var tt = (TPLS[ti].row[IDX[lang]] || TPLS[ti].row[0]).replace(/\{(\d)\}/g, function (_, d) { return vals[d] == null ? '' : t(vals[d], lang); });
      return s.replace(key, tt);
    }
    if (paged) {
      var out = flat, hit = false;
      for (var pi = 0; pi < PHR.length; pi++) {
        var ph = PHR[pi]; if (out.indexOf(ph.tr) < 0) continue;
        var pv = ph.row[IDX[lang]] || ph.row[0];
        out = out.replace(ph.rx, function (m, a) { hit = true; return a + pv; });
      }
      if (hit) return s.replace(key, out);
    }
    if (lang === 'en') return s;
    if (row) { var v = row[IDX[lang]]; return v ? s.replace(key, v) : s; }
    for (var i = 0; i < PATTERNS.length; i++) {
      var m = key.match(PATTERNS[i].rx); if (!m) continue;
      var tpl = PATTERNS[i].row[IDX[lang]] || PATTERNS[i].row[0];
      var out2 = tpl.replace(/\{(\d)\}/g, function (_, n) { return t(m[Number(n) + 1], lang); });
      return s.replace(key, out2);
    }
    return s;
  }

  function dir(lang) { return RTL[norm(lang)] ? 'rtl' : 'ltr'; }
  function formatClock(d, lang) {
    lang = norm(lang); var loc = lang === 'en' ? 'en-GB' : lang;
    var time = d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', hour12: false });
    var date = d.toLocaleDateString(loc, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
    return time + ' · ' + date;
  }

  var NAME_TO_LANG = {
    english: 'en', ingilizce: 'en', 'i̇ngilizce': 'en', turkish: 'tr', 'türkçe': 'tr', turkce: 'tr',
    spanish: 'es', 'español': 'es', ispanyolca: 'es', 'i̇spanyolca': 'es', french: 'fr', 'français': 'fr', fransizca: 'fr', 'fransızca': 'fr',
    german: 'de', deutsch: 'de', almanca: 'de', italian: 'it', italiano: 'it', italyanca: 'it', 'i̇talyanca': 'it',
    portuguese: 'pt', 'português': 'pt', portekizce: 'pt', russian: 'ru', 'русский': 'ru', rusca: 'ru',
    arabic: 'ar', 'العربية': 'ar', arapça: 'ar', arapca: 'ar', japanese: 'ja', '日本語': 'ja', japonca: 'ja',
    korean: 'ko', '한국어': 'ko', korece: 'ko', chinese: 'zh-CN', 'simplified chinese': 'zh-CN', '简体中文': 'zh-CN', '中文': 'zh-CN', 'çince': 'zh-CN', cince: 'zh-CN'
  };
  function parseLanguageCommand(text) {
    var s = String(text || '').trim().toLocaleLowerCase('tr').replace(/[.!?]+$/, ''); var m;
    if ((m = s.match(/^(?:set|change|switch)\s+(?:the\s+)?hud\s+language\s+(?:to\s+)?(.+)$/)) || (m = s.match(/^hud\s+dilini\s+(.+?)\s+(?:yap|olarak ayarla|ayarla)$/))) {
      var name = m[1].trim().replace(/^(?:to\s+)/, '');
      var code = NAME_TO_LANG[name] || (IDX[name] != null ? name : null) || (name === 'zh-cn' ? 'zh-CN' : null);
      return code ? { lang: code } : { error: 'unknown-language', name: name };
    }
    return null;
  }

  var ATTRS = ['title', 'placeholder', 'aria-label'];
  function translateNode(n, lang) {
    if (n.nodeType === 3) {
      var p = n.parentNode; if (!p || /^(SCRIPT|STYLE|TEXTAREA|CODE|PRE)$/.test(p.nodeName) || (p.closest && p.closest('[data-i18n-skip],#thread,.nfeed,#tickTrack,#hxDevBody'))) return;
      if (n.__en == null || (n.nodeValue !== n.__tr)) n.__en = n.nodeValue;
      var v = t(n.__en, lang); if (v !== n.nodeValue) n.nodeValue = v; n.__tr = n.nodeValue;
    } else if (n.nodeType === 1) {
      if (n.closest && n.closest('[data-i18n-skip],#thread')) return;
      ATTRS.forEach(function (a) {
        if (!n.hasAttribute(a)) return;
        var k = '__en_' + a; var cur = n.getAttribute(a);
        if (n[k] == null || cur !== n[k + 't']) n[k] = cur;
        var v = t(n[k], lang); if (v !== cur) n.setAttribute(a, v); n[k + 't'] = v;
      });
    }
  }
  function walk(rootEl, lang) {
    if (!rootEl) return; translateNode(rootEl, lang);
    var tw = rootEl.ownerDocument ? rootEl.ownerDocument.createTreeWalker(rootEl, 5) : null; if (!tw) return;
    var n; while ((n = tw.nextNode())) translateNode(n, lang);
  }
  var obs = null, current = 'en';
  var synced = null;
  function syncLang(l) {
    if (typeof fetch !== 'function') return;
    if (typeof location !== 'undefined' && location && location.protocol && !/^https?:$/.test(location.protocol)) return;
    synced = l;
    try { fetch('/api/companion/lang', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lang: l }) }).catch(function () {}); } catch (e) {}
  }

  function apply(lang, doc) {
    doc = doc || (typeof document !== 'undefined' ? document : null);
    current = norm(lang);
    if (!doc) return current;
    doc.documentElement.setAttribute('lang', current);
    doc.documentElement.setAttribute('dir', dir(current));

    var needsTarget = current !== 'en' && !LOADED[current];
    var needsTrMap = PAIRS_ON && !LOADED.tr;
    if (needsTarget || needsTrMap) {
      var jobs = [];
      if (needsTarget) jobs.push(loadLang(current));
      if (needsTrMap) jobs.push(loadLang('tr'));
      Promise.all(jobs).then(function () {
        if (doc && doc.body) walk(doc.body, current);
      });
    } else {
      walk(doc.body, current);
    }

    if (!obs && typeof MutationObserver !== 'undefined') {
      obs = new MutationObserver(function (ms) {
        if (current === 'en' && !PAIRS_ON) {
          ms.forEach(function (m) { m.addedNodes && m.addedNodes.forEach(function (x) { walk(x, 'en'); }); });
          return;
        }
        ms.forEach(function (m) {
          if (m.type === 'characterData') translateNode(m.target, current);
          else if (m.type === 'attributes') translateNode(m.target, current);
          else m.addedNodes.forEach(function (x) { walk(x, current); });
        });
      });
      obs.observe(doc.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    }
    return current;
  }

  function setUserLang(lang, doc) {
    var l = norm(lang);
    apply(l, doc);
    try {
      if (root && root.MergenPrefs && typeof root.MergenPrefs.set === 'function') {
        root.MergenPrefs.set('lang', l);
      } else if (typeof localStorage !== 'undefined') {
        var raw = localStorage.getItem('mergen.hud.prefs');
        var p = raw ? JSON.parse(raw) : {};
        p.lang = l;
        localStorage.setItem('mergen.hud.prefs', JSON.stringify(p));
      }
    } catch (e) {}
    syncLang(l);
    return l;
  }

  var api = {
    LANGS: LANGS,
    NAMES: NAMES,
    t: t,
    dir: dir,
    norm: norm,
    formatClock: formatClock,
    parseLanguageCommand: parseLanguageCommand,
    apply: apply,
    setUserLang: setUserLang,
    addPairs: addPairs,
    addSource: addSource,
    loadLang: loadLang,
    loaded: function () { return Object.keys(LOADED); },
    current: function () { return current; }
  };
  Object.defineProperty(api, 'ROWS', { enumerable: true, get: function () { return buildFullMatrix().rows; } });
  Object.defineProperty(api, 'TEMPLATES', { enumerable: true, get: function () { return buildFullMatrix().templates; } });

  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.MergenI18n = api;
})(typeof window !== 'undefined' ? window : null);
