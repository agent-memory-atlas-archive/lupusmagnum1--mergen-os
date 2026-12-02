// Mergen HUD — tema secimi (Dark / Light / System). Yalniz gorunum: ag istegi yok, is mantigi yok.
// <head> icinde erken yuklenir ve sayfa cizilmeden once <html data-theme="light"> ozniteligini ayarlar (koyu tema icin oznitelik YOKTUR:
// koyu tema varsayilandir ve sayfalarin kendi stilleridir). Tercih, diger HUD tercihleriyle ayni yerde durur (mergen.hud.prefs.v1 -> theme).
// "system" isletim sisteminin acik/koyu tercihini izler. Diger sekmeler ve gomulu sayfalar `storage` olayiyla eslenir.
(function (root) {
  var KEY = 'mergen.hud.prefs.v1', VALUES = ['dark', 'light', 'system'];
  // Saf: saklanan tercih + isletim sistemi tercihi -> uygulanacak tema. Bilinmeyen/eksik deger koyu sayilir.
  function resolve(stored, osLight) { var t = stored && stored.theme; if (t === 'light') return 'light'; if (t === 'system') return osLight ? 'light' : 'dark'; return 'dark'; }
  function read(ls) { try { return JSON.parse((ls && ls.getItem(KEY)) || '{}') || {}; } catch (e) { return {}; } }
  var api = { KEY: KEY, VALUES: VALUES, resolve: resolve, read: read };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (!root || !root.document) return;

  var doc = root.document, mq = null; try { mq = root.matchMedia ? root.matchMedia('(prefers-color-scheme: light)') : null; } catch (e) { mq = null; }
  function apply(prefs) {
    var ls = null; try { ls = root.localStorage; } catch (e) {}
    var p = prefs || read(ls), t = resolve(p, !!(mq && mq.matches)), html = doc.documentElement;
    // V5 kolay okuma (Erisilebilirlik, varsayilan kapali): buyuk yazi ve yuksek karsitlik; kapatinca oznitelik yok = birebir eski gorunum
    if (p && p.a11yEasy === true) html.setAttribute('data-easy', '1'); else html.removeAttribute('data-easy');
    if (t === 'light') html.setAttribute('data-theme', 'light'); else html.removeAttribute('data-theme');
    // Tarayicinin kendi cizdigi parcalar (secim listesi, tarih secici, kaydirma cubugu) temaya uysun; bildirim olmazsa koyu sayfada acik renkli acilir.
    try { html.style.colorScheme = t; } catch (e) {}
    var meta = doc.querySelector('meta[name="theme-color"]'); if (meta) { if (!meta.getAttribute('data-dark')) meta.setAttribute('data-dark', meta.getAttribute('content') || ''); meta.setAttribute('content', t === 'light' ? '#f4f5f8' : meta.getAttribute('data-dark')); }
    return t;
  }
  api.apply = apply; api.current = function () { return doc.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; };
  root.MergenTheme = api;
  apply();
  try { root.addEventListener('storage', function (e) { if (!e || e.key === KEY || e.key === null) apply(); }); } catch (e) {}
  try { if (mq) { if (mq.addEventListener) mq.addEventListener('change', function () { apply(); }); else if (mq.addListener) mq.addListener(function () { apply(); }); } } catch (e) {}
})(typeof window !== 'undefined' ? window : null);
