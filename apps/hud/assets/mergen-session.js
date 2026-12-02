// Mergen HUD ortak oturum yardimcisi: tum HUD sayfalarina sunucu tarafindan eklenir.
// - Yazma isteklerine CSRF basligi ekler (uzak oturumlarda zorunlu, yerelde zararsiz)
// - Oturum dusunce giris sayfasina yonlendirir
// - Sunucu "confirmRequired" (428) dondururse kullaniciya acik onay penceresi gosterir; yalnizca onaylanirsa tekrar gonderir
(function () {
  if (window.__mergenSession) return; window.__mergenSession = true;
  var orig = window.fetch.bind(window);
  function csrf() { var m = document.cookie.match(/(?:^|;\s*)mergen_csrf=([^;]+)/); return m ? decodeURIComponent(m[1]) : ''; }
  function method(input, init) { return String((init && init.method) || (input && input.method) || 'GET').toUpperCase(); }
  function withHeaders(input, init, extra) {
    init = Object.assign({}, init || {});
    var h = new Headers((init && init.headers) || (input && input.headers) || {});
    var t = csrf(); if (t) h.set('X-CSRF-Token', t);
    if (extra) Object.keys(extra).forEach(function (k) { h.set(k, extra[k]); });
    init.headers = h; return init;
  }
  window.fetch = function (input, init) {
    var m = method(input, init);
    if (m === 'GET' || m === 'HEAD') return orig(input, init).then(onAuth);
    return orig(input, withHeaders(input, init)).then(function (r) {
      if (r.status !== 428) return onAuth(r);
      return r.clone().json().then(function (j) {
        if (!j || !j.confirmRequired) return r;
        var msg = j.message || 'Bu islem icin onayiniz gerekiyor. Devam edilsin mi?';
        // Temali pencere (hud-dialog.js) yuklu degilse tarayicinin kendi penceresine duser
        var ask = window.MergenDialog ? window.MergenDialog.confirm(msg) : Promise.resolve(window.confirm(msg));
        return ask.then(function (ok) {
          if (!ok) return r;
          var extra = {}; extra['X-Mergen-Confirm'] = j.confirmRequired;
          return orig(input, withHeaders(input, init, extra)).then(onAuth);
        });
      }).catch(function () { return r; });
    });
  };
  function onAuth(r) {
    if (r.status === 401 && location.pathname.indexOf('/login') !== 0) {
      r.clone().json().then(function (j) { if (j && j.login) location.href = '/login?next=' + encodeURIComponent(location.pathname + location.search); }).catch(function () {});
    }
    return r;
  }
})();
