// Mergen HUD — gomulu sayfa yuzeyi. Yalnizca HUD iframe sheet'inde (?embed=1) etkin; bagimsiz sayfada hicbir sey yapmaz.
// Is mantigina, dugmelere, uclara dokunmaz; ag istegi atmaz. Hafif ortam katmani ana HUD hareket tercihine uyar
// (Off/Reduced veya isletim sistemi reduced-motion -> katman yok). Saf yardimcilar Node testlerinde module.exports.
(function (root) {
  var KEY = 'mergen.hud.prefs.v1';
  function isEmbed(search) { return /(^|[?&])embed=1(&|$)/.test(String(search || '').replace(/^\?/, '')); }
  // Hareket: HUD tercihi > isletim sistemi; bilinmeyen -> guvenli (statik)
  function motionFor(stored, osReduced) {
    var m = stored && stored.motion;
    if (m === 'off' || m === 'reduced') return m;
    if (m === 'on') return 'on';
    return osReduced ? 'reduced' : 'on';
  }
  function readPrefs(ls) { try { return JSON.parse((ls && ls.getItem(KEY)) || '{}') || {}; } catch (e) { return {}; } }
  // Ekran okuyucu (V4): yalniz simgeden olusan dugme metni -> okunacak ad (Ingilizce anahtar; ceviri katalogdan)
  var SYMBOLS = { '✕': 'Close', '×': 'Close', '✖': 'Close', '⤢': 'Full screen', '▲': 'Scroll up', '▼': 'Scroll down', '⌫': 'Delete last character',
    '…': 'More options', '⋯': 'More options', '‹': 'Go back', '←': 'Go back', '›': 'Next step', '→': 'Next step', '↻': 'Refresh', '⟳': 'Refresh', '⚙': 'Settings', '?': 'Help' };
  function iconName(text) { var s = String(text || '').replace(/\s+/g, ''); return SYMBOLS[s] || ''; }
  // Adsiz alan icin ad adayi: yer tutucu > yakin gorunur etiket metni (kisa). Bos -> ad uretilmez (uydurma ad yok).
  function fieldName(o) {
    o = o || {}; var p = String(o.placeholder || '').trim(); if (p) return p.slice(0, 120);
    var l = String(o.near || '').replace(/\s+/g, ' ').trim(); return l && l.length <= 60 ? l : '';
  }
  // Sonuc karti modeli: ne oldu (baslik), ayrinti, nerede (yerel adres), durum
  function resultModel(o) {
    o = o || {}; var st = o.status === 'failed' || o.ok === false ? 'fail' : o.status === 'waiting' ? 'wait' : 'ok';
    var href = typeof o.href === 'string' && /^\/[a-z0-9-]*([?#][\w=&#-]*)?$/i.test(o.href) ? o.href : null;
    return { status: st, title: String(o.title || '').slice(0, 160), text: String(o.text || '').slice(0, 600), href: href, link: String(o.link || 'Open') };
  }
  var api = { isEmbed: isEmbed, motionFor: motionFor, readPrefs: readPrefs, PARTICLES: 26, SYMBOLS: SYMBOLS, iconName: iconName, fieldName: fieldName, resultModel: resultModel };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (!root || !root.document) return;
  root.MergenSurface = api;

  var doc = root.document, html = doc.documentElement;
  // Gelismis bolumu (details.hx-adv) kapali baslar; adresteki #hedef onun icindeyse bolum acilir ve hedefe kaydirilir (yalniz gorunum)
  function openTarget() {
    var id = String((root.location && root.location.hash) || '').slice(1); if (!id) return;
    var el = null; try { el = doc.getElementById(decodeURIComponent(id)); } catch (e) {} if (!el) return;
    for (var p = el.parentNode; p && p !== doc; p = p.parentNode) if (p.nodeName === 'DETAILS' && !p.open) p.open = true;
    try { el.scrollIntoView({ block: 'start' }); } catch (e) {}
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', openTarget); else openTarget();
  root.addEventListener && root.addEventListener('hashchange', openTarget);
  // Dil: sayfa ana HUD'deki dil secimini izler. Katalog ayni kaynaktan bir <script> ile yuklenir; katalogda olmayan metin aynen kalir.
  // Yalniz gorunum: metin dugumleri ve title/placeholder/aria-label; isleyicilere, uclara, form degerlerine dokunmaz.
  function bindLang() {
    var lang = null; try { lang = readPrefs(root.localStorage).lang; } catch (e) {} lang = lang || 'en';   // ana HUD varsayilani Ingilizce
    function go() { try { if (root.MergenI18n && doc.body) root.MergenI18n.apply(lang); } catch (e) {} }
    function ready() { if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', go); else go(); }
    var load = function (src, next) { var s = doc.createElement('script'); s.src = src; s.onload = next; s.onerror = next; (doc.head || html).appendChild(s); };
    // Kaynagi Turkce yazilmis sayfa: govde metinlerinin ciftleri ayri dosyadan eklenir (ayni kaynak)
    // Turkce ve Ingilizce disindaki dillerde o dilin govde metinleri de yuklenir (dosya adi sabit listeden; yoksa Ingilizce kalir)
    var L10N = ['es', 'fr', 'de', 'it', 'pt', 'ru', 'ar', 'ja', 'ko', 'zh-CN'];
    var extra = function () { if (L10N.indexOf(lang) >= 0 && root.MergenI18nPages && !(root.MergenI18nPagesL10n && root.MergenI18nPagesL10n[lang])) load('/assets/hud-i18n-pages-' + lang + '.js', ready); else ready(); };
    var src = lang === 'tr' && !root.MergenI18nTr;   // U5: kaynagi Ingilizce metinlerin Turkcesi (hud-i18n-tr.js) yalniz arayuz Turkceyken
    var pages = function () { if (src) { src = false; return load('/assets/hud-i18n-tr.js', pages); } if (html.getAttribute('lang') === 'tr' && !root.MergenI18nPages) load('/assets/hud-i18n-pages.js', extra); else extra(); };
    if (root.MergenI18n) return pages();
    load('/assets/hud-i18n.js', pages);
  }
  // Ekran okuyucu katmani (V4; bagimsiz ve gomulu kipte): adsiz alana ve yalniz simgeli dugmeye ad verir, canli duyuru bolgesi ve sonuc karti.
  // Yalniz aria-label ekler (gorunum degismez); var olan ad, etiket, title hic degistirilmez; is mantigina ve uclara dokunmaz.
  function T(s) { try { return root.MergenI18n ? root.MergenI18n.t(s, root.MergenI18n.current()) : s; } catch (e) { return s; } }
  function hasName(el) {
    if (el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby') || el.hasAttribute('title')) return true;
    return !!(el.labels && el.labels.length);
  }
  function nearText(el) {
    var p = el.previousElementSibling; if (p && !/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(p.nodeName)) return p.textContent;
    var c = el.closest && el.closest('[data-label]'); return c ? c.getAttribute('data-label') : '';
  }
  function nameAll(scope) {
    if (!scope || !scope.querySelectorAll) return;
    var fs = scope.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]),select,textarea');
    for (var i = 0; i < fs.length; i++) { var f = fs[i]; if (hasName(f)) continue; var n = fieldName({ placeholder: f.getAttribute('placeholder'), near: nearText(f) }); if (n) f.setAttribute('aria-label', n); }
    var bs = scope.querySelectorAll('button,[role=button]');
    for (var j = 0; j < bs.length; j++) { var b = bs[j]; if (hasName(b)) continue; var k = iconName(b.textContent); if (k) b.setAttribute('aria-label', T(k)); }
  }
  var nameTimer = null;
  function nameSoon() { clearTimeout(nameTimer); nameTimer = setTimeout(function () { nameAll(doc.body); }, 120); }
  function startNaming() {
    nameSoon();
    if (typeof root.MutationObserver === 'function' && doc.body) new root.MutationObserver(nameSoon).observe(doc.body, { childList: true, subtree: true });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', startNaming); else startNaming();
  // Canli bolge: yeni onay, is bitti gibi olaylar ekran okuyucuya okunur (assertive yalniz hata icin)
  function announce(text, urgent) {
    if (!doc.body) return; var id = urgent ? 'hxAlert' : 'hxLive', r = doc.getElementById(id);
    if (!r) { r = doc.createElement('div'); r.id = id; r.className = 'hx-sr'; r.setAttribute('role', urgent ? 'alert' : 'status'); r.setAttribute('aria-live', urgent ? 'assertive' : 'polite'); doc.body.appendChild(r); }
    r.textContent = ''; setTimeout(function () { r.textContent = String(text || ''); }, 30);
  }
  // Sonuc karti: uzun is bitince ne oldu, nerede; kullanici kapatana kadar durur, odagi calmaz
  function result(o, into) {
    var m = resultModel(o), box = into || doc.querySelector('main') || doc.body; if (!box) return null;
    if (m.status === 'fail' && root.MergenA11y) { try { m.text = root.MergenA11y.plain(m.text, html.getAttribute('lang')); } catch (e) {} }   // V6: ham kod yerine sade cumle
    var c = doc.createElement('section'); c.className = 'hx-result' + (m.status === 'ok' ? '' : ' ' + m.status); c.setAttribute('role', 'status');
    var b = doc.createElement('b'); b.textContent = m.title; c.appendChild(b);
    if (m.text) { var p = doc.createElement('p'); p.textContent = m.text; c.appendChild(p); }
    if (m.href) { var ra = doc.createElement('div'); ra.className = 'hx-ra'; var a = doc.createElement('a'); a.href = m.href; a.className = 'hx-go'; a.textContent = T(m.link); ra.appendChild(a); c.appendChild(ra); }
    var x = doc.createElement('button'); x.type = 'button'; x.className = 'hx-rx'; x.textContent = '✕'; x.setAttribute('aria-label', T('Close')); x.onclick = function () { c.remove(); }; c.appendChild(x);
    var h = box.querySelector && box.querySelector('h1'); if (h && h.parentNode === box) box.insertBefore(c, h.nextSibling); else box.insertBefore(c, box.firstChild);
    announce(m.title + (m.text ? '. ' + m.text : ''), m.status === 'fail');
    return c;
  }
  api.announce = announce; api.result = result; api.nameAll = nameAll;

  // Sade dil (V6): alt sayfalarda da hata kodlari cumleye doner (hud-a11y.js; yuklenemezse kod oldugu gibi kalir)
  if (!root.MergenA11y) { var a11y = doc.createElement('script'); a11y.src = '/assets/hud-a11y.js'; (doc.head || html).appendChild(a11y); }
  bindLang();
  if (!isEmbed(root.location && root.location.search)) return;
  html.classList.add('hx-embed');
  // Yalniz gorunum kancasi: sayfaya ozel gomulu stil secicileri icin (ornek: data-hx-page="welcome")
  try { html.setAttribute('data-hx-page', String(root.location.pathname || '').replace(/[^a-z0-9-]/gi, '') || 'index'); } catch (e) {}
  // Sayfalar arasi kisa yol (a.hx-go, ornek "/operator#cost"): gomulu gorunumde kalir (embed=1 eklenir); baska baglantilara dokunulmaz
  // "← HUD" baglantilari (href="/"): gomulu sayfada HUD'u cercevenin icinde yeniden acmaz; ana HUD'daki pencereyi kapatir
  doc.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href]'); if (!a || !/^\/(\?[^#]*)?$/.test(a.getAttribute('href') || '') || root.parent === root) return;
    e.preventDefault(); try { root.parent.postMessage({ mergen: 'close' }, root.location.origin); } catch (x) {}
  });
  doc.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a.hx-go'); if (!a) return; var h = a.getAttribute('href') || '';
    if (!/^\/[a-z0-9-]*(#[\w-]*)?$/i.test(h)) return; var i = h.indexOf('#'); e.preventDefault();
    root.location.href = (i < 0 ? h : h.slice(0, i)) + '?embed=1' + (i < 0 ? '' : h.slice(i));
  });
  var ls = null; try { ls = root.localStorage; } catch (e) {}
  var prefs = readPrefs(ls);
  var osReduced = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var motion = motionFor(prefs, osReduced);
  html.classList.add('hx-motion-' + motion);

  // Hafif ortam: az sayida yavas parcacik, dusuk opaklik; hareket "on" degilse hic cizilmez. Gizli sekmede durur.
  function ambient() {
    if (motion !== 'on' || doc.getElementById('hxAmbient')) return;
    var c = doc.createElement('canvas'); c.id = 'hxAmbient'; c.setAttribute('aria-hidden', 'true'); doc.body.insertBefore(c, doc.body.firstChild);
    var g = c.getContext('2d'); if (!g) return; var W = 0, H = 0, dpr = Math.min(2, root.devicePixelRatio || 1), last = 0;
    var pts = []; for (var i = 0; i < api.PARTICLES; i++) pts.push({ x: Math.random(), y: Math.random(), vx: (Math.random() - .5) * .00012, vy: (Math.random() - .5) * .00012, r: .6 + Math.random() * 1.2, hot: Math.random() < .2 });
    function size() { W = root.innerWidth; H = root.innerHeight; c.width = W * dpr; c.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); }
    function frame(t) {
      root.requestAnimationFrame(frame); if (doc.hidden || t - last < 50) return; var dt = Math.min(100, t - (last || t)); last = t;
      g.clearRect(0, 0, W, H);
      for (var i = 0; i < pts.length; i++) { var p = pts[i]; p.x = (p.x + p.vx * dt + 1) % 1; p.y = (p.y + p.vy * dt + 1) % 1;
        g.beginPath(); g.arc(p.x * W, p.y * H, p.r, 0, 6.3); g.fillStyle = p.hot ? 'rgba(255,48,86,.55)' : 'rgba(40,217,236,.5)'; g.fill(); }
      g.strokeStyle = 'rgba(40,217,236,.07)'; g.lineWidth = 1;
      for (var a = 0; a < pts.length; a++) for (var b = a + 1; b < pts.length; b++) {
        var dx = (pts[a].x - pts[b].x) * W, dy = (pts[a].y - pts[b].y) * H; if (dx * dx + dy * dy < 140 * 140) { g.beginPath(); g.moveTo(pts[a].x * W, pts[a].y * H); g.lineTo(pts[b].x * W, pts[b].y * H); g.stroke(); }
      }
    }
    size(); root.addEventListener('resize', size); root.requestAnimationFrame(frame);
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', ambient); else ambient();
  // Escape: odak iframe icindeyken HUD sheet'ini mevcut Kapat dugmesiyle kapatir (acik <select>/<details> veya sayfa isleyicisi once)
  doc.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    try { var p = root.parent; if (!p || p === root) return; var sh = p.document.getElementById('sheet'), x = p.document.getElementById('shX');
      if (sh && x && sh.classList.contains('on')) { e.preventDefault(); x.click(); } } catch (err) {}
  });
})(typeof window !== 'undefined' ? window : null);
