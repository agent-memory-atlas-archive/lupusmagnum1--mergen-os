// Mergen HUD - is seridi (hud-jobs/1). Kullanici karari 2026-10-11: arka planda suren ve sirada bekleyen agir isler, gecen/tahmini sure ve iptal.
// Yalniz GET /api/jobs okur; iptal dugmesi POST /api/jobs/cancel cagirir (yalniz bu bilgisayardan). Is yokken serit gorunmez.
// Hicbir araci baslatmaz. Tarayicida window.MergenJobs, Node testlerinde module.exports.
(function (root) {
  function fmt(sec) { sec = Math.max(0, Math.round(Number(sec) || 0)); return sec < 60 ? sec + 's' : Math.floor(sec / 60) + 'm' + (sec % 60 ? ' ' + (sec % 60) + 's' : ''); }
  // Saf: durum -> satirlar. T: ceviri islevi.
  // Ilerleme: arac adim bildirdiyse (progress.done/total) gercek oran; yoksa gecen sure / onceki calismalarin ortalamasi (tahmin, en cok %96)
  function pctOf(j) { var p = j && j.progress; if (p && p.total > 0) return Math.min(99, Math.round(100 * p.done / p.total)); return j && j.etaSec ? Math.min(96, Math.round(100 * j.elapsedSec / j.etaSec)) : null; }
  function rows(st, T) {
    T = T || function (s) { return s; }; var out = [];
    ((st && st.running) || []).forEach(function (j) { out.push({ id: j.id, state: 'running', title: '#' + j.id + ' ' + j.tool, meta: (j.cancelRequested ? T('Cancel') + '… · ' : '') + fmt(j.elapsedSec) + (j.etaSec ? ' / ~' + fmt(j.etaSec) : ''), pct: pctOf(j) }); });
    ((st && st.queued) || []).forEach(function (j) { out.push({ id: j.id, state: 'queued', title: '#' + j.id + ' ' + j.tool, meta: T('Queued') + (j.etaSec ? ' · ~' + fmt(j.etaSec) : ''), pct: null }); });
    return out;
  }
  var COMMAND = /^\s*\/(btw|dur|s[ıi]ra|sonra)(\s|$)/i;   // HUD mesgulken de gonderilebilen sohbet komutlari
  function isCommand(text) { return COMMAND.test(String(text || '')); }
  // Saf: onceki yoklamada calisan/bekleyen gorulup simdi "recent" listesine dusen isler (sayfa acilisinda eski isler kart olmaz)
  function finished(seen, st) { return ((st && st.recent) || []).filter(function (r) { return r && seen && seen[r.id]; }); }
  function idsOf(st) { var o = {}; ((st && st.running) || []).concat((st && st.queued) || []).forEach(function (j) { o[j.id] = 1; }); return o; }
  // Saf: biten is -> sonuc karti (ne oldu, ne kadar surdu, cikti ve hedef)
  function resultFor(r, T) {
    T = T || function (s) { return s; }; var st = (r && r.status) === 'done' ? 'ok' : (r && r.status) === 'cancelled' ? 'wait' : 'fail';
    var out = { status: st, title: T(st === 'ok' ? 'Job finished' : st === 'wait' ? 'Job cancelled' : 'Job failed'), text: '#' + (r ? r.id : '') + ' ' + (r ? r.tool : '') + ' · ' + fmt(r ? r.sec : 0) };
    if (r && r.output) out.output = r.output;
    if (r && r.open) out.open = r.open;
    return out;
  }
  var res = null;
  function result(m) {
    if (!m || !m.title) return null; style();
    var d = doc || (root && root.document) || (typeof document !== 'undefined' ? document : null);
    if (!d || !d.createElement) return null;
    var win = (root && (root.MergenMedia || root.openSheet)) ? root : (d && d.defaultView ? d.defaultView : (typeof window !== 'undefined' ? window : root));
    if (!res) { res = d.createElement('section'); res.id = 'hxRes'; res.setAttribute('aria-live', 'polite'); res.setAttribute('aria-label', T('Result')); if (d.body) d.body.appendChild(res); }
    // Ayni cikti icin (is seridi karti + content:ready karti) ikinci kart acilmaz: render bitince cift kart cikiyordu (canli #468)
    if (m.output && res) { for (var i = 0; i < res.children.length; i++) { if (res.children[i].getAttribute('data-out') === m.output) return res.children[i]; } }
    var c = d.createElement('div'); c.className = 'rc' + (m.status === 'fail' ? ' fail' : m.status === 'wait' ? ' wait' : ''); if (m.output) c.setAttribute('data-out', m.output);
    var hasAction = !!(m.output || m.open);
    if (hasAction) {
      c.setAttribute('role', 'button');
      c.setAttribute('tabindex', '0');
      c.style.cursor = 'pointer';
      function openTarget() {
        if (m.output) {
          var mm = (win && win.MergenMedia) || (root && root.MergenMedia) || (typeof MergenMedia !== 'undefined' ? MergenMedia : null);
          if (mm && typeof mm.openBox === 'function') {
            mm.openBox(m.output, m.output, c);
          }
        } else if (m.open) {
          if (win && typeof win.openSheet === 'function') {
            win.openSheet(m.open);
          } else if (root && typeof root.openSheet === 'function') {
            root.openSheet(m.open);
          } else if (typeof openSheet === 'function') {
            openSheet(m.open);
          } else if (win && win.location) {
            win.location.href = m.open;
          } else if (root && root.location) {
            root.location.href = m.open;
          }
        }
      }
      c.onclick = function () { openTarget(); };
      c.onkeydown = function (e) {
        if (e && (e.key === 'Enter' || e.key === ' ')) {
          if (e.preventDefault) e.preventDefault();
          openTarget();
        }
      };
    } else {
      c.setAttribute('role', m.status === 'fail' ? 'alert' : 'status');
    }
    var b = d.createElement('b'); b.textContent = String(m.title).slice(0, 160); c.appendChild(b);
    if (m.text) { var s = d.createElement('small'); s.textContent = String(m.text).slice(0, 400); c.appendChild(s); }
    var x = d.createElement('button'); x.type = 'button'; x.textContent = '✕'; x.setAttribute('aria-label', T('Close'));
    x.onclick = function (e) {
      if (e && e.stopPropagation) e.stopPropagation();
      c.remove();
    };
    c.appendChild(x);
    res.appendChild(c); while (res.children.length > api.MAX_CARDS) res.removeChild(res.firstChild);
    if (root && root.MergenA11y) { try { root.MergenA11y.result(m); } catch (e) {} }   // "sesli sonuclar" (V6) aciksa kisa sesli bildirim
    return c;
  }
  var api = { rows: rows, pctOf: pctOf, fmt: fmt, isCommand: isCommand, finished: finished, idsOf: idsOf, resultFor: resultFor, result: result, MAX_CARDS: 3, POLL_ACTIVE: 4000, POLL_IDLE: 20000 };
  api.setDocument = function (d, r) { doc = d; if (r) root = r; res = null; };
  api.setRoot = function (r) { root = r; doc = r ? r.document : doc; res = null; };
  if (typeof module === 'object' && module.exports) { module.exports = api; if (!root || !root.document) return; }
  if (!root || !root.document) return;

  var doc = root.document, box = null, timer = null, last = '';
  function T(s) { try { return root.MergenI18n && root.MergenI18n.t ? root.MergenI18n.t(s) : s; } catch (e) { return s; } }
  function style() {
    var d = doc || (root && root.document) || (typeof document !== 'undefined' ? document : null);
    if (!d || !d.head || !d.createElement) return;
    if (d.getElementById && d.getElementById('hxJobsCss')) return; var s = d.createElement('style'); s.id = 'hxJobsCss';
    s.textContent = '#hxJobs{position:fixed;right:18px;bottom:44px;z-index:36;width:270px;display:grid;gap:6px;padding:9px 10px;border-radius:13px;border:1px solid rgba(var(--t-amber,255,181,71),.45);background:rgba(var(--t-surf-19,13,16,22),.86);backdrop-filter:blur(10px);font:500 12px var(--sans,Inter,system-ui);color:var(--hx-text,inherit)}' +
      '#hxJobs[hidden]{display:none}#hxJobs .jr{display:grid;grid-template-columns:1fr auto;gap:2px 8px;align-items:center}#hxJobs .jr b{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '#hxJobs .jr small{grid-column:1;color:var(--hx-muted,inherit);opacity:.85;font:600 10px var(--mono,ui-monospace)}#hxJobs .jr.running b{color:rgb(var(--t-amber,255,181,71))}' +
      '#hxJobs .jr button{grid-row:1 / span 2;grid-column:2;min-height:26px;padding:0 9px;border-radius:9px;border:1px solid var(--hx-line,currentColor);background:transparent;color:inherit;font:inherit;cursor:pointer}' +
      '#hxJobs .jr button:hover{border-color:rgba(var(--t-red,255,48,86),.7)}#hxJobs .jr i{grid-column:1 / span 2;height:2px;border-radius:2px;background:rgba(var(--t-amber,255,181,71),.18);overflow:hidden}#hxJobs .jr i u{display:block;height:100%;background:rgb(var(--t-amber,255,181,71))}' +
      '@media (max-width:1020px){#hxJobs{left:10px;right:10px;width:auto;bottom:10px}}' +
      '#hxRes{position:fixed;right:18px;bottom:44px;z-index:37;width:290px;display:grid;gap:6px}#hxRes:empty{display:none}#hxJobs:not([hidden])~#hxRes{bottom:auto;top:84px}' +
      '#hxRes .rc{position:relative;padding:9px 34px 9px 12px;border-radius:13px;border:1px solid var(--hx-line,rgba(255,255,255,.12));border-left:3px solid rgb(var(--t-green,53,224,161));background:rgba(var(--t-surf-19,13,16,22),.9);backdrop-filter:blur(10px);font:500 12px var(--sans,Inter,system-ui);color:var(--hx-text,inherit)}' +
      '#hxRes .rc[role="button"]{cursor:pointer}#hxRes .rc[role="button"]:hover{border-color:rgba(var(--t-cyan,40,217,236),.6)}' +
      '#hxRes .rc.fail{border-left-color:rgb(var(--t-red,255,48,86))}#hxRes .rc.wait{border-left-color:rgb(var(--t-amber,255,181,71))}#hxRes .rc b{display:block;font-weight:600}#hxRes .rc small{display:block;opacity:.85;margin-top:2px;overflow-wrap:anywhere}' +
      '#hxRes .rc button{position:absolute;top:6px;right:6px;width:24px;height:24px;padding:0;border:0;border-radius:7px;background:transparent;color:inherit;cursor:pointer}#hxRes .rc button:hover,#hxRes .rc button:focus-visible{outline:1px solid rgba(var(--t-cyan,40,217,236),.7)}' +
      '@media (max-width:1020px){#hxRes{left:10px;right:10px;width:auto;top:auto!important;bottom:10px}}';
    d.head.appendChild(s);
  }
  function render(st) {
    var rs = rows(st, T), key = JSON.stringify(rs); if (key === last) return rs.length; last = key;
    if (!box) { style(); box = doc.createElement('section'); box.id = 'hxJobs'; box.setAttribute('aria-live', 'polite'); box.setAttribute('aria-label', 'Background jobs'); doc.body.appendChild(box); }
    while (box.firstChild) box.removeChild(box.firstChild); box.hidden = !rs.length;
    rs.forEach(function (r) {
      var d = doc.createElement('div'); d.className = 'jr ' + r.state; var b = doc.createElement('b'); b.textContent = r.title; var m = doc.createElement('small'); m.textContent = r.meta;
      var x = doc.createElement('button'); x.type = 'button'; x.textContent = T('Cancel'); x.onclick = function () { cancel(r.id); };
      d.appendChild(b); d.appendChild(x); d.appendChild(m);
      if (r.pct != null) { var bar = doc.createElement('i'), fill = doc.createElement('u'); fill.style.width = r.pct + '%'; bar.appendChild(fill); d.appendChild(bar); }
      box.appendChild(d);
    });
    return rs.length;
  }
  var seen = {};
  function poll() {
    clearTimeout(timer);
    root.fetch('/api/jobs').then(function (r) { return r.ok ? r.json() : null; }).then(function (st) {
      if (st) { finished(seen, st).forEach(function (r) { result(resultFor(r, T)); }); seen = idsOf(st); }
      try { if (st && root.dispatchEvent && typeof root.CustomEvent === 'function') root.dispatchEvent(new root.CustomEvent('mergen:jobs', { detail: st })); } catch (e) {}
      var n = st ? render(st) : 0; timer = setTimeout(poll, n ? api.POLL_ACTIVE : api.POLL_IDLE);
    }).catch(function () { timer = setTimeout(poll, api.POLL_IDLE); });
  }
  function cancel(id) { root.fetch('/api/jobs/cancel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: id }) }).then(poll, poll); }
  api.refresh = poll; api.result = result; root.MergenJobs = api;
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', poll); else poll();
})(typeof window !== 'undefined' ? window : null);
