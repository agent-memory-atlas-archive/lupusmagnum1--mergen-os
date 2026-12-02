// Mergen HUD — tema esleme (2026-10-19, kullanici karari: centik ana HUD temasini izler). Yalniz ana HUD yukler.
// hud-theme.js ag istegi yapmaz (sozlesme); uygulanan tema (<html data-theme>) ve kolay okuma (<html data-easy>, V5) degisince burada yerel sunucuya bildirilir
// (/api/companion/theme; yalniz bu bilgisayardan kabul edilir, hata yutulur). Ekran yardimcisi 'hud:theme' ve 'hud:easy' olaylariyla aninda gecer.
(function (root) {
  if (!root || !root.document || typeof root.fetch !== 'function' || !/^https?:$/.test(root.location.protocol)) return;
  var html = root.document.documentElement, sent = null;
  function sync() {
    var t = html.getAttribute('data-theme') === 'light' ? 'light' : 'dark', e = html.getAttribute('data-easy') === '1', k = t + (e ? '+easy' : ''); if (k === sent) return; sent = k;
    try { root.fetch('/api/companion/theme', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ theme: t, easy: e }) }).catch(function () {}); } catch (err) {}
  }
  sync();
  try { new root.MutationObserver(sync).observe(html, { attributes: true, attributeFilter: ['data-theme', 'data-easy'] }); } catch (err) {}
})(typeof window !== 'undefined' ? window : null);
