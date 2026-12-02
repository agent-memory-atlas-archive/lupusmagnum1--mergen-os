// Mergen HUD — temali onay / uyari / girdi penceresi. Tarayicinin yerlesik confirm/alert/prompt pencerelerinin yerini alir
// (onlar HUD temasini almaz ve acik renkli gorunur). Yalniz gorunum: ag istegi yok, depolama yok, is mantigi yok.
//   MergenDialog.confirm(metin, { danger, okLabel, cancelLabel }) -> Promise<boolean>
//   MergenDialog.alert(metin, { okLabel })                        -> Promise<void>
//   MergenDialog.prompt(metin, { value, okLabel, cancelLabel })   -> Promise<string|null>
// Erisilebilirlik: role=alertdialog/dialog + aria-modal, odak tuzagi, Escape = vazgec, kapaninca odak geri doner.
// Onay penceresinde ilk odak VAZGEC dugmesindedir: Enter'a yanlislikla basmak eylemi onaylamaz.
// Metin textContent ile yazilir (HTML yorumlanmaz). Ayni anda tek pencere; sonrakiler siraya girer.
// Renkler sayfanin tema degiskenlerinden gelir (ana HUD: --hx-*, alt sayfalar: --p/--tx/...); yoksa koyu varsayilan.
(function (root) {
  var KINDS = { confirm: 1, alert: 1, prompt: 1 };
  // Saf: pencere duzeni (testlerde kullanilir). buttons: soldan saga; focus: ilk odak; escape: Escape sonucu.
  function plan(kind, opts) {
    opts = opts || {}; if (!KINDS[kind]) kind = 'alert';
    var ok = { id: 'ok', label: opts.okLabel || (kind === 'confirm' ? 'Confirm' : 'OK'), danger: opts.danger === true }, cancel = { id: 'cancel', label: opts.cancelLabel || 'Cancel' };
    if (kind === 'alert') return { kind: kind, role: 'alertdialog', buttons: [ok], input: false, focus: 'ok', escape: undefined };
    if (kind === 'prompt') return { kind: kind, role: 'dialog', buttons: [cancel, ok], input: true, focus: 'input', escape: null };
    return { kind: kind, role: 'alertdialog', buttons: [cancel, ok], input: false, focus: 'cancel', escape: false };
  }
  // Saf: dugme/Escape sonucu
  function result(kind, action, value) {
    if (kind === 'confirm') return action === 'ok';
    if (kind === 'prompt') return action === 'ok' ? String(value == null ? '' : value) : null;
    return undefined;
  }
  var CSS = '.mg-dlg-back{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:16px;background:var(--mg-dlg-scrim,rgba(0,0,0,.62));backdrop-filter:blur(3px)}' +
    '.mg-dlg{width:min(440px,100%);box-sizing:border-box;padding:18px 18px 14px;border-radius:14px;border:1px solid var(--hx-line,var(--ln,rgba(255,255,255,.12)));' +
    'background:var(--mg-dlg-bg,var(--p,#0c0f16));color:var(--hx-text,var(--tx,#e9edf3));box-shadow:0 18px 60px rgba(0,0,0,.55);font:14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;text-align:start}' +
    '.mg-dlg-msg{margin:0 0 14px;max-height:55vh;overflow-y:auto;white-space:pre-wrap;overflow-wrap:anywhere}' +
    '.mg-dlg-in{display:block;width:100%;box-sizing:border-box;margin:0 0 14px;padding:9px 10px;border-radius:9px;border:1px solid var(--hx-line,var(--ln,rgba(255,255,255,.16)));background:var(--mg-dlg-field,rgba(127,127,127,.12));color:inherit;font:inherit}' +
    '.mg-dlg-row{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap}' +
    '.mg-dlg-btn{min-width:88px;min-height:36px;padding:7px 14px;border-radius:9px;border:1px solid var(--hx-line,var(--ln,rgba(255,255,255,.16)));background:transparent;color:inherit;font:600 13px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;cursor:pointer}' +
    '.mg-dlg-btn[data-id="ok"]{border-color:var(--hx-teal,var(--cy,#28d9ec));color:var(--hx-teal,var(--cy,#28d9ec))}' +
    '.mg-dlg-btn[data-id="ok"][data-danger="1"]{border-color:var(--hx-crimson,var(--rd,#ff3056));color:var(--hx-crimson,var(--rd,#ff3056))}' +
    '.mg-dlg-btn:hover{background:var(--mg-dlg-field,rgba(127,127,127,.12))}' +
    '.mg-dlg-btn:focus-visible,.mg-dlg-in:focus-visible{outline:2px solid var(--hx-teal,var(--cy,#28d9ec));outline-offset:2px}' +
    '@media (prefers-reduced-motion:no-preference){.mg-dlg{animation:mgDlgIn .12s ease-out}}@keyframes mgDlgIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}';
  // Uc satir (Sistem merkezi plani §3.3): onay penceresi, tiklanan dugmenin kartindaki <dl class="hx-ex"> aciklamasini (Ne yapar /
  // Acinca / Geri almak icin) da gosterir; kullanici ne olacagini gormeden onay vermez. opts.lines = [[baslik, metin], ...] ya da false.
  CSS += '.mg-dlg-ex{margin:0 0 14px;padding:8px 10px;border-radius:9px;border:1px solid var(--hx-line,var(--ln,rgba(255,255,255,.12)));font-size:12.5px;line-height:1.45}' +
    '.mg-dlg-ex dt{font-weight:600;color:var(--hx-muted,var(--mu,#8e97a6))}.mg-dlg-ex dd{margin:0 0 4px}.mg-dlg-ex dd:last-child{margin-bottom:0}';
  function linesFrom(dl) { var out = [], dt = null; if (!dl || !dl.children) return out; for (var i = 0; i < dl.children.length && out.length < 3; i++) { var c = dl.children[i];
    if (c.nodeName === 'DT') dt = String(c.textContent || '').trim(); else if (c.nodeName === 'DD' && dt) { out.push([dt, String(c.textContent || '').trim()]); dt = null; } } return out; }
  function linesNear(el) { try { var card = el && el.closest && el.closest('section,.card,.hx-card,details'); var dl = card && card.querySelector('dl.hx-ex'); return dl ? linesFrom(dl) : []; } catch (e) { return []; } }
  var LOCAL = { tr: { Confirm: 'Onayla', Cancel: 'İptal', OK: 'Tamam' } };
  var api = { plan: plan, result: result, CSS: CSS, LOCAL: LOCAL, linesFrom: linesFrom, linesNear: linesNear };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (!root || !root.document) return;

  var doc = root.document, queue = Promise.resolve(), seq = 0;
  // Dugme etiketleri: sayfa ceviri katalogunu yuklediyse o; yuklemediyse (Turkce yazilmis alt sayfalar) sayfa diline gore yerlesik uc etiket
  function tr(s) { try { var I = root.MergenI18n; if (I) return I.t(s, I.current() || 'en'); return (LOCAL[String(doc.documentElement.lang || '').slice(0, 2).toLowerCase()] || {})[s] || s; } catch (e) { return s; } }
  function style() { if (doc.getElementById('mgDlgStyle')) return; var s = doc.createElement('style'); s.id = 'mgDlgStyle'; s.textContent = CSS; (doc.head || doc.documentElement).appendChild(s); }
  function show(kind, message, opts) {
    return new Promise(function (resolve) {
      var p = plan(kind, opts), id = 'mgDlgMsg' + (++seq), prev = doc.activeElement; style();
      var back = doc.createElement('div'); back.className = 'mg-dlg-back';
      var box = doc.createElement('div'); box.className = 'mg-dlg'; box.setAttribute('role', p.role); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', id);
      var msg = doc.createElement('p'); msg.className = 'mg-dlg-msg'; msg.id = id; msg.textContent = String(message == null ? '' : message); box.appendChild(msg);
      var lines = kind !== 'confirm' || (opts && opts.lines === false) ? [] : (opts && Array.isArray(opts.lines) ? opts.lines : linesNear(prev));
      if (lines.length) { var ex = doc.createElement('dl'); ex.className = 'mg-dlg-ex'; ex.id = id + 'x'; lines.slice(0, 3).forEach(function (l) { var t = doc.createElement('dt'), d = doc.createElement('dd'); t.textContent = String(l[0]); d.textContent = String(l[1]); ex.appendChild(t); ex.appendChild(d); }); box.appendChild(ex); box.setAttribute('aria-describedby', ex.id); }
      var input = null; if (p.input) { input = doc.createElement('input'); input.type = 'text'; input.className = 'mg-dlg-in'; input.value = opts && opts.value != null ? String(opts.value) : ''; input.setAttribute('aria-labelledby', id); box.appendChild(input); }
      var row = doc.createElement('div'); row.className = 'mg-dlg-row'; var btn = {};
      p.buttons.forEach(function (b) { var el = doc.createElement('button'); el.type = 'button'; el.className = 'mg-dlg-btn'; el.setAttribute('data-id', b.id); if (b.danger) el.setAttribute('data-danger', '1'); el.textContent = tr(b.label); el.onclick = function () { done(b.id); }; row.appendChild(el); btn[b.id] = el; });
      box.appendChild(row); back.appendChild(box);
      function done(action) { doc.removeEventListener('keydown', onKey, true); if (back.parentNode) back.parentNode.removeChild(back); try { if (prev && prev.focus) prev.focus(); } catch (e) {} resolve(action === 'escape' ? p.escape : result(kind, action, input ? input.value : null)); }
      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done('escape'); return; }
        if (e.key === 'Enter' && input && doc.activeElement === input) { e.preventDefault(); e.stopPropagation(); done('ok'); return; }
        if (e.key !== 'Tab') { if (!box.contains(e.target)) e.stopPropagation(); return; }
        var f = [].slice.call(box.querySelectorAll('input,button')); if (!f.length) return; var i = f.indexOf(doc.activeElement);
        e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      }
      doc.addEventListener('keydown', onKey, true); (doc.body || doc.documentElement).appendChild(back);
      var first = p.focus === 'input' ? input : btn[p.focus]; try { first.focus(); if (input) input.select(); } catch (e) {}
    });
  }
  function enqueue(kind, message, opts) { var run = function () { return show(kind, message, opts); }; var out = queue.then(run, run); queue = out.catch(function () {}); return out; }
  api.confirm = function (m, o) { return enqueue('confirm', m, o); };
  api.alert = function (m, o) { return enqueue('alert', m, o); };
  api.prompt = function (m, o) { return enqueue('prompt', m, o); };
  root.MergenDialog = api;
})(typeof window !== 'undefined' ? window : null);
