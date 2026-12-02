// Mergen HUD — Gomulu terminal sekmesi (K4c, terminal/1). Developer gorunumunun sag bolmesinde Terminal sekmesi (Ctrl+`).
// Yalniz kullanicinin tiklamasi acar; girdi yalniz kullanicinin klavyesinden gider (POST /api/terminal/input). Bu betik terminale
// kendisi bir sey YAZMAZ, ciktiyi saklamaz ve baska bir yere gondermez: SSE'den gelen veri yalniz xterm'e cizilir.
// Uclar sunucuda { local: true }: uzak oturum acamaz. xterm dosyalari /vendor/ altindan, ilk acilista yuklenir.
(function () {
  'use strict';
  var st = { el: null, T: null, esc: null, term: null, fit: null, id: null, es: null, q: '', sending: Promise.resolve(), loading: null, rz: null };
  var tx = function (s) { return st.T ? st.T(s) : s; };
  function post(url, body) { return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }).then(function (r) { return r.json().then(function (j) { j.httpOk = r.ok; return j; }); }); }
  function note(msg, err) { var n = st.el && st.el.querySelector('.hx-termnote'); if (n) { n.textContent = msg; n.classList.toggle('err', !!err); } }
  function tok(name, a) { var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); return v ? (a == null ? 'rgb(' + v + ')' : 'rgba(' + v + ',' + a + ')') : undefined; }
  function theme() { return { background: 'rgba(0,0,0,0)', foreground: tok('--t-text-1'), cursor: tok('--t-red'), cursorAccent: tok('--t-ink', 0), selectionBackground: tok('--t-red', 0.3), red: tok('--t-red'), brightRed: tok('--t-red'), green: tok('--t-green'), brightGreen: tok('--t-green'), yellow: tok('--t-amber'), brightYellow: tok('--t-amber'), cyan: tok('--t-cyan'), brightCyan: tok('--t-cyan'), magenta: tok('--t-violet'), brightMagenta: tok('--t-violet') }; }
  function load() {
    if (st.loading) return st.loading;
    st.loading = new Promise(function (ok, no) {
      if (window.Terminal && window.FitAddon) return ok();
      var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = '/vendor/xterm.css'; document.head.appendChild(css);
      var add = function (src, next) { var s = document.createElement('script'); s.src = src; s.onload = next; s.onerror = no; document.head.appendChild(s); };
      add('/vendor/xterm.js', function () { add('/vendor/addon-fit.js', ok); });
    });
    st.loading.catch(function () { st.loading = null; });
    return st.loading;
  }
  function ensureTerm() {
    if (st.term) return;
    var box = st.el.querySelector('.hx-termview');
    st.term = new window.Terminal({ fontFamily: getComputedStyle(box).fontFamily, fontSize: 12, cursorBlink: true, allowTransparency: true, scrollback: 3000, theme: theme(), screenReaderMode: true });
    st.fit = new window.FitAddon.FitAddon(); st.term.loadAddon(st.fit); st.term.open(box); fit();
    // Ctrl+` sekme gecisi HUD'a kalir (xterm yutmaz)
    st.term.attachCustomKeyEventHandler(function (e) { return !(e.ctrlKey && (e.key === '`' || e.code === 'Backquote')); });
    st.term.onData(function (d) { if (!st.id) return; st.q += d; if (st.q.length === d.length) setTimeout(flush, 0); });
    if (window.ResizeObserver) new ResizeObserver(function () { clearTimeout(st.rz); st.rz = setTimeout(fit, 120); }).observe(box);
  }
  function flush() { var d = st.q, id = st.id; st.q = ''; if (!d || !id) return; st.sending = st.sending.then(function () { return post('/api/terminal/input', { id: id, data: d }); }).catch(function () {}); }
  function fit() { if (!st.fit || !st.el || st.el.hidden) return; try { st.fit.fit(); } catch (e) { return; } if (st.id) post('/api/terminal/resize', { id: st.id, cols: st.term.cols, rows: st.term.rows }).catch(function () {}); }
  function buttons() { if (!st.el) return; var on = !!st.id; st.el.querySelectorAll('[data-tm]').forEach(function (b) { var k = b.getAttribute('data-tm'); b.disabled = k === 'close' ? !on : (on && k !== 'open'); }); }
  function attach(id) {
    st.id = id; if (st.es) st.es.close();
    st.es = new EventSource('/api/terminal/stream?id=' + encodeURIComponent(id));
    st.es.onmessage = function (m) { var ev; try { ev = JSON.parse(m.data); } catch (e) { return; }
      if (ev.t === 'out') st.term.write(ev.d);
      else if (ev.t === 'ready') { note(tx('Your own shell in the project folder. Mergen does not type here, read the output or save it.')); fit(); }
      else if (ev.t === 'exit') { st.term.write('\r\n\x1b[2m[' + tx('Terminal closed.') + ']\x1b[0m\r\n'); detach(); note(ev.message && ev.reason !== 'TERM_CLOSED' ? tx(ev.message) : tx('Terminal closed.'), !!(ev.reason && ev.reason !== 'TERM_CLOSED')); } };
    st.es.onerror = function () { if (st.es && st.es.readyState === 2) { detach(); note(tx('Terminal closed.')); } };
    buttons();
  }
  function detach() { if (st.es) { st.es.close(); st.es = null; } st.id = null; st.q = ''; buttons(); }
  function open(launch) {
    note(tx('Loading terminal…'));
    return load().then(function () {
      ensureTerm(); var sh = st.el.querySelector('#hxTermShell');
      return post('/api/terminal/open', { shell: sh ? sh.value : 'powershell', launch: launch || null, cols: st.term.cols, rows: st.term.rows });
    }).then(function (r) {
      if (!r.httpOk || !r.id) { note(tx(r.error || 'The shell could not be started.'), true); return; }
      if (!r.reused) st.term.reset(); attach(r.id); st.term.focus();
    }, function () { note(tx('Could not load the terminal files.'), true); });
  }
  function close() { var id = st.id; if (!id) return; post('/api/terminal/close', { id: id }).catch(function () {}); }
  function mount(el, opts) {
    st.el = el; st.T = opts && opts.T; st.esc = (opts && opts.esc) || function (s) { return String(s); }; var E = st.esc;
    if (st.term) { try { st.term.dispose(); } catch (e) {} st.term = null; st.fit = null; } if (st.es) { st.es.close(); st.es = null; }
    el.innerHTML = '<div class="hx-termbar" role="toolbar" aria-label="' + E(tx('Terminal')) + '">' +
      '<label><span>' + E(tx('Shell')) + '</span> <select id="hxTermShell"><option value="powershell">PowerShell</option><option value="cmd">cmd</option></select></label>' +
      '<button type="button" data-tm="open">' + E(tx('Open terminal')) + '</button><button type="button" data-tm="claude">' + E(tx('Start Claude Code')) + '</button>' +
      '<button type="button" data-tm="codex">' + E(tx('Start Codex')) + '</button><button type="button" data-tm="close">' + E(tx('Close terminal')) + '</button></div>' +
      '<div class="hx-termnote" role="status">' + E(tx('Your own shell in the project folder. Mergen does not type here, read the output or save it.')) + '</div><div class="hx-termview"></div>';
    el.querySelectorAll('[data-tm]').forEach(function (b) { b.onclick = function () { var k = b.getAttribute('data-tm'); if (k === 'close') close(); else open(k === 'open' ? null : k); }; });
    var was = st.id; st.id = null; buttons();
    // Sayfa yeniden cizildiyse acik terminale yeniden baglan (cikti tamponlanmadigi icin onceki satirlar gelmez)
    if (was) open(null);
  }
  function shown() { if (st.term) { fit(); st.term.focus(); } }
  window.MergenTerm = { mount: mount, shown: shown, isOpen: function () { return !!st.id; } };
})();
