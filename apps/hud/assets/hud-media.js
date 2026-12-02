// Mergen HUD - uretilen ciktilarin sohbette gosterimi (hud-media/1). Kullanici karari 2026-10-11.
// Yanit baloncugunun altina, o istekten SONRA olusan ciktilari ekler: gorsel (kucuk onizleme, tiklayinca buyur), video (oynatici), belge (baglanti).
// Yalniz GET /api/outputs ve /api/outputs/file kullanir. Dugmeler ("buyut", "arka plani sil", "yeniden uret") hicbir araci dogrudan calistirmaz:
// sohbete bir istek yazar; o istek ajanin normal onay ve politika kurallarindan gecer. Ana HUD ve telefon sayfasi ayni betigi kullanir.
// Tarayicida window.MergenMedia, Node testlerinde module.exports.
(function (root) {
  // Kaynak metin Turkce: ciftler [Turkce, Ingilizce] (alt sayfa sozlugu ile ayni bicim); diger diller MORE icinde.
  var LABELS = { open: 'Aç', enlarge: 'Büyüt', nobg: 'Arka planı sil', regen: 'Yeniden üret', gallery: 'Galeri', download: 'İndir' };
  var PAIRS = [['Aç', 'Open'], ['Büyüt', 'Upscale'], ['Arka planı sil', 'Remove background'], ['Yeniden üret', 'Regenerate'], ['Galeri', 'Gallery'], ['İndir', 'Download']];
  var MORE = { es: ['Abrir', 'Ampliar', 'Quitar fondo', 'Regenerar', 'Galería', 'Descargar'], fr: ['Ouvrir', 'Agrandir', 'Supprimer le fond', 'Régénérer', 'Galerie', 'Télécharger'], de: ['Öffnen', 'Hochskalieren', 'Hintergrund entfernen', 'Neu erzeugen', 'Galerie', 'Herunterladen'],
    it: ['Apri', 'Ingrandisci', 'Rimuovi sfondo', 'Rigenera', 'Galleria', 'Scarica'], pt: ['Abrir', 'Ampliar', 'Remover fundo', 'Regenerar', 'Galeria', 'Baixar'], ru: ['Открыть', 'Увеличить', 'Убрать фон', 'Создать заново', 'Галерея', 'Скачать'],
    ar: ['فتح', 'تكبير', 'إزالة الخلفية', 'إعادة الإنشاء', 'المعرض', 'تنزيل'], ja: ['開く', '高解像度化', '背景を削除', '再生成', 'ギャラリー', 'ダウンロード'], ko: ['열기', '확대', '배경 제거', '다시 생성', '갤러리', '다운로드'], 'zh-CN': ['打开', '放大', '去除背景', '重新生成', '图库', '下载'] };
  function fileUrl(rel) { return '/api/outputs/file?p=' + encodeURIComponent(String(rel)); }
  // Dugme -> sohbete yazilacak istek (saf). Yol tirnak icinde verilir; dil Turkce degilse Ingilizce yazilir.
  function command(action, rel, lang) {
    var p = '"' + String(rel).replace(/"/g, '') + '"', tr = lang === 'tr';
    if (action === 'enlarge') return tr ? p + ' görselini büyüt (upscale).' : 'Upscale the image ' + p + '.';
    if (action === 'nobg') return tr ? p + ' görselinin arka planını sil.' : 'Remove the background of the image ' + p + '.';
    if (action === 'regen') return tr ? p + ' görselini aynı istekle yeniden üret.' : 'Regenerate the image ' + p + ' with the same prompt.';
    return '';
  }
  // Daha once gosterilmemis ogeler (saf). seen: { rel|mtime: true }
  function fresh(items, seen) { var out = []; (items || []).forEach(function (it) { var k = it.rel + '|' + it.mtime; if (!it || !it.rel || seen[k]) return; seen[k] = true; out.push(it); }); return out; }
  var lastActive = null;
  function isVideo(src, name) {
    var s = String(src || ''), n = String(name || '');
    return /\.(mp4|webm)($|\?)/i.test(s) || /\.(mp4|webm)$/i.test(n);
  }
  function closeBox() {
    if (box) {
      try {
        var vids = box.querySelectorAll ? box.querySelectorAll('video') : (box.getElementsByTagName ? box.getElementsByTagName('video') : []);
        for (var i = 0; i < vids.length; i++) {
          try { vids[i].pause(); } catch (e) {}
          try { vids[i].src = ''; } catch (e) {}
        }
      } catch (e) {}
      try { if (box.remove) box.remove(); else if (box.parentNode) box.parentNode.removeChild(box); } catch (e) {}
      box = null;
      if (lastActive && typeof lastActive.focus === 'function') {
        try { lastActive.focus(); } catch (e) {}
      }
      lastActive = null;
    }
  }
  function openBox(src, name, triggerEl) {
    closeBox();
    var d = doc || (root && root.document) || (typeof document !== 'undefined' ? document : null);
    if (!d || !d.createElement) return null;
    style();
    lastActive = triggerEl || (d && d.activeElement ? d.activeElement : null);
    if (!name) name = src || '';
    if (src && !src.startsWith('/') && !/^https?:\/\//.test(src) && typeof fileUrl === 'function') {
      src = fileUrl(src);
    }
    box = el('div'); box.id = 'mmBox'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', name);
    box.onclick = closeBox;
    if (isVideo(src, name)) {
      var v = el('video');
      v.src = src;
      v.controls = true;
      v.autoplay = true;
      v.setAttribute('playsinline', '');
      v.onclick = function (e) { if (e && e.stopPropagation) e.stopPropagation(); };
      box.appendChild(v);
    } else {
      var im = el('img');
      im.src = src;
      im.alt = name;
      box.appendChild(im);
    }
    var closeBtn = el('button', 'mm-close', '✕');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', T('Close') || 'Close');
    closeBtn.onclick = function (e) {
      if (e && e.stopPropagation) e.stopPropagation();
      closeBox();
    };
    box.appendChild(closeBtn);
    if (d.body) d.body.appendChild(box);
    try { closeBtn.focus(); } catch (e) {}
    return box;
  }
  var api = { LABELS: LABELS, PAIRS: PAIRS, fileUrl: fileUrl, command: command, fresh: fresh, openBox: openBox, closeBox: closeBox, isVideo: isVideo };
  api.setDocument = function (d) {
    doc = d; box = null; lastActive = null;
    if (doc && doc.addEventListener) {
      doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && box) { closeBox(); if (e.stopPropagation) e.stopPropagation(); } }, true);
    }
  };
  if (typeof module === 'object' && module.exports) { module.exports = api; if (!root || !root.document) return; }
  if (!root || !root.document) return;
  var doc = root.document, seen = {}, lastAsk = Date.now() + 1e12, box = null;
  var I = root.MergenI18n; if (I && I.addPairs) { try { I.addPairs(PAIRS); Object.keys(MORE).forEach(function (l) { I.addPairs(PAIRS, l, MORE[l]); }); } catch (e) {} }
  function lang() { try { return (root.MergenPrefs && root.MergenPrefs.load().lang) || 'en'; } catch (e) { return 'en'; } }
  function T(s) { try { return I ? I.t(s, lang()) : s; } catch (e) { return s; } }
  function el(tag, cls, text) {
    var d = doc || (root && root.document) || (typeof document !== 'undefined' ? document : null);
    var e = d.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e;
  }
  function style() {
    var d = doc || (root && root.document) || (typeof document !== 'undefined' ? document : null);
    if (!d || !d.head || !d.createElement) return;
    if (d.getElementById && d.getElementById('mmStyle')) return; var s = el('style'); s.id = 'mmStyle';
    s.textContent = '.mm-strip{display:flex;flex-wrap:wrap;gap:10px;margin-top:10px}.mm-item{display:flex;flex-direction:column;gap:6px;max-width:300px}' +
      '.mm-item img{max-width:220px;max-height:170px;border-radius:10px;cursor:zoom-in;display:block;border:1px solid color-mix(in srgb,currentColor 22%,transparent)}' +
      '.mm-item video{max-width:300px;max-height:200px;border-radius:10px;display:block}.mm-acts{display:flex;flex-wrap:wrap;gap:6px}' +
      '.mm-acts button,.mm-acts a{font:600 11px/1 system-ui,sans-serif;letter-spacing:.03em;padding:6px 9px;border-radius:8px;border:1px solid color-mix(in srgb,currentColor 28%,transparent);background:transparent;color:inherit;cursor:pointer;text-decoration:none;opacity:.85}' +
      '.mm-acts button:hover,.mm-acts a:hover{opacity:1}.mm-acts button:focus-visible,.mm-acts a:focus-visible,.mm-item img:focus-visible{outline:2px solid currentColor;outline-offset:2px}' +
      '.mm-name{font-size:11.5px;opacity:.7;overflow-wrap:anywhere}' +
      '#mmBox{position:fixed;inset:0;z-index:99990;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.86);cursor:zoom-out}' +
      '#mmBox img,#mmBox video{max-width:94vw;max-height:92vh;border-radius:8px}' +
      '#mmBox .mm-close{position:absolute;top:16px;right:16px;width:36px;height:36px;border-radius:50%;border:1px solid rgba(255,255,255,.3);background:rgba(0,0,0,.6);color:#fff;font:600 18px/1 system-ui,sans-serif;cursor:pointer;display:flex;align-items:center;justify-content:center;z-index:99991}' +
      '#mmBox .mm-close:hover{background:rgba(255,255,255,.2);border-color:#fff}';
    d.head.appendChild(s);
  }
  if (doc && doc.addEventListener) {
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && box) { closeBox(); e.stopPropagation(); } }, true);
  }
  function ask(text) { if (!text) return; if (typeof root.send === 'function') root.send(text); }
  function item(it) {
    var w = el('div', 'mm-item'), u = fileUrl(it.rel), acts = el('div', 'mm-acts');
    if (it.kind === 'image') { var im = el('img'); im.src = u; im.alt = it.name; im.loading = 'lazy'; im.tabIndex = 0; im.title = T(LABELS.open); im.onclick = function () { openBox(u, it.name); }; im.onkeydown = function (e) { if (e.key === 'Enter') openBox(u, it.name); }; w.appendChild(im);
      ['enlarge', 'nobg', 'regen'].forEach(function (k) { var a = [k]; var b = el('button', null, T(LABELS[k])); b.type = 'button'; b.onclick = function () { ask(command(a[0], it.rel, lang())); }; acts.appendChild(b); }); }
    else if (it.kind === 'video') { var v = el('video'); v.src = u; v.controls = true; v.preload = 'metadata'; w.appendChild(v); }
    w.appendChild(el('div', 'mm-name', it.rel));
    if (it.kind !== 'image') { var a = el('a', null, T(it.kind === 'doc' ? LABELS.download : LABELS.open)); a.href = u; a.target = '_blank'; a.rel = 'noopener'; acts.appendChild(a); }
    var g = el('a', null, T(LABELS.gallery)); g.href = '/gallery'; g.target = '_blank'; g.rel = 'noopener'; acts.appendChild(g); w.appendChild(acts); return w;
  }
  function render(host, items) { if (!items.length || !host) return; style(); var strip = host.querySelector('.mm-strip'); if (!strip) { strip = el('div', 'mm-strip'); host.appendChild(strip); } items.forEach(function (it) { strip.appendChild(item(it)); }); }
  // Bir yanit baloncugu icin: istekten sonra olusan ciktilari getirir. Onay bekleyen is varsa bir sure yeniden bakar (is onaydan sonra biter).
  function check(msg, since, tries) {
    fetch('/api/outputs?limit=12&since=' + encodeURIComponent(since)).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (j) render(msg.querySelector('.bub') || msg, fresh(j.items, seen).reverse());
      if (tries > 0 && doc.body.contains(msg)) setTimeout(function () { check(msg, since, tries - 1); }, 10000);
    }).catch(function () {});
  }
  function isUser(n) { return n.classList && n.classList.contains('msg') && (n.classList.contains('user') || n.classList.contains('u')); }
  function isAi(n) { return n.classList && n.classList.contains('msg') && (n.classList.contains('ai') || n.classList.contains('a')); }
  function start() {
    var thread = doc.getElementById('thread'); if (!thread || typeof MutationObserver === 'undefined') return; var timers = new WeakMap(), born = Date.now();
    // Yanit metni yerlestiginde (yukleniyor isareti kalkinca) bir kez bakilir. Gecmisten yuklenen baloncuklara bakilmaz: istek zamani bilinmez.
    function settle(msg) { if (lastAsk > Date.now()) return; var since = lastAsk; clearTimeout(timers.get(msg)); timers.set(msg, setTimeout(function () { if (msg.querySelector('.typing')) return; var waits = msg.querySelector('[data-q]') || /approval/i.test(msg.textContent || ''); check(msg, since, waits ? 30 : 2); }, 700)); }
    new MutationObserver(function (ms) { ms.forEach(function (m) {
      m.addedNodes && m.addedNodes.forEach(function (n) { if (n.nodeType !== 1) return; if (isUser(n) && Date.now() - born > 1500) lastAsk = Date.now() - 2000; else if (isAi(n)) settle(n); });
      var t = m.target && m.target.nodeType === 1 ? m.target : m.target && m.target.parentElement; var host = t && t.closest ? t.closest('.msg') : null; if (host && isAi(host) && !(t.closest && t.closest('.mm-strip'))) settle(host);
    }); }).observe(thread, { childList: true, subtree: true });
  }
  api.openBox = openBox; api.render = render; root.MergenMedia = api;
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(typeof window !== 'undefined' ? window : null);
