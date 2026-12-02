// Mergen HUD - klavye kisayollari (yalniz gezinme). "g" sonra bir harf: sayfaya git; "?": kisayol listesi; Esc: kapat.
// Yazi alani odaktayken veya Ctrl/Alt/Meta basiliyken devre disi. Ag istegi ATMAZ, form gondermez, onay vermez, arac calistirmaz.
// Saf yardimcilar Node testlerinde module.exports.
(function (root) {
  var MAP = { c: ['/capabilities', 'Capability Status'], a: ['/activation', 'Activation Requests'], o: ['/operations', 'Revenue & Operations'], p: ['/approvals', 'Approvals'], w: ['/workflow-cost', 'Workflow Cost'] };
  var WINDOW_MS = 1500;
  function isTyping(t) { if (!t) return false; var n = String(t.nodeName || '').toUpperCase(); return n === 'INPUT' || n === 'TEXTAREA' || n === 'SELECT' || t.isContentEditable === true; }
  // Durum makinesi (saf): state { armedAt }, olay { key, ctrl, alt, meta, typing, now } -> { state, action }
  function step(state, ev) {
    var idle = { armedAt: null };
    if (ev.typing || ev.ctrl || ev.alt || ev.meta) return { state: idle, action: null };
    if (ev.key === 'Escape') return { state: idle, action: { type: 'close' } };
    if (ev.key === '?') return { state: idle, action: { type: 'help' } };
    var k = String(ev.key || '').toLowerCase();
    if (state && state.armedAt !== null && state.armedAt !== undefined && ev.now - state.armedAt <= WINDOW_MS) return { state: idle, action: MAP[k] ? { type: 'go', path: MAP[k][0] } : null };
    if (k === 'g') return { state: { armedAt: ev.now }, action: null };
    return { state: idle, action: null };
  }
  function install(win) {
    var doc = win.document, state = { armedAt: null }, box = null;
    var T = function (s) { try { var p = win.MergenPrefs ? win.MergenPrefs.load() : null; return win.MergenI18n ? win.MergenI18n.t(s, (p && p.lang) || 'en') : s; } catch (e) { return s; } };
    function close() { if (box && box.parentNode) box.parentNode.removeChild(box); box = null; }
    function help() {
      if (box) return close();
      box = doc.createElement('div'); box.id = 'hxKeys'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', T('Keyboard shortcuts'));
      box.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;background:rgba(0,0,0,.6);padding:16px';
      var card = doc.createElement('div'); card.style.cssText = 'max-width:min(100%,420px);width:100%;max-height:100%;overflow:auto;border:1px solid rgba(255,255,255,.14);border-radius:14px;background:#0c0f16;color:#e9edf3;padding:16px 18px;font:14px/1.5 Inter,system-ui,sans-serif';
      var h = doc.createElement('div'); h.textContent = T('Keyboard shortcuts'); h.style.cssText = 'font:600 12px ui-monospace,monospace;letter-spacing:.14em;text-transform:uppercase;color:#8e97a6;margin-bottom:8px'; card.appendChild(h);
      Object.keys(MAP).forEach(function (k) { var r = doc.createElement('div'); r.style.cssText = 'display:flex;justify-content:space-between;gap:12px;padding:5px 0;border-bottom:1px solid rgba(255,255,255,.08)';
        var n = doc.createElement('span'); n.textContent = T(MAP[k][1]); var c = doc.createElement('span'); c.textContent = 'g ' + k; c.dir = 'ltr'; c.style.cssText = 'font:600 12px ui-monospace,monospace;color:#28d9ec;white-space:nowrap'; r.appendChild(n); r.appendChild(c); card.appendChild(r); });
      var f = doc.createElement('div'); f.textContent = T('Press Esc to close'); f.style.cssText = 'font-size:12.5px;color:#8e97a6;margin-top:10px'; card.appendChild(f);
      box.appendChild(card); box.addEventListener('click', function (e) { if (e.target === box) close(); }); doc.body.appendChild(box);
    }
    doc.addEventListener('keydown', function (e) {
      var r = step(state, { key: e.key, ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey, typing: isTyping(e.target), now: Date.now() }); state = r.state; var a = r.action; if (!a) return;
      if (a.type === 'close') { if (box) { close(); } return; }
      if (a.type === 'help') { e.preventDefault(); return help(); }
      if (a.type === 'go') { e.preventDefault(); close(); var t = win; try { if (win.top && win.top.location && win.top.location.origin === win.location.origin) t = win.top; } catch (x) { t = win; } t.location.assign(a.path); }
    });
  }
  var api = { MAP: MAP, WINDOW_MS: WINDOW_MS, isTyping: isTyping, step: step, install: install };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else { root.MergenKeys = api; try { install(root); } catch (e) {} }
})(typeof window !== 'undefined' ? window : this);
