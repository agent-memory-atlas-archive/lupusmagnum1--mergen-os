// Mergen HUD vNext — etkilesim katmani. YALNIZCA gorunum + mevcut salt-okunur uclar:
// GET /api/guard, /api/approvals, /api/schedules, /api/studio, /api/content, /api/overview, /api/devops/repo (yerel), SSE /events.
// Bildirimler yalnizca istemci tarafi (Notification API, izin yalniz acik butonla); sunucu push ucu kullanilmaz.
// Onay/ret mevcut /api/approvals/:id/(approve|reject) akisindan gecer (policy degismez). Trade, yayin, render, OAuth,
// baglayici, workflow calistirma veya ajan komutu UYGULANMAZ. Tercihler yalnizca tarayicida (MergenPrefs).
(function () {
  'use strict';
  var P = window.MergenPrefs, I = window.MergenI18n, S = window.MergenStatus;
  if (!P || !I || !S) return;
  var $ = function (id) { return document.getElementById(id); };
  var q = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var T = function (s) { return I.t(s, prefs.lang); };
  var getJSON = function (u) { return fetch(u, { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }); };
  var prefs = P.load();
  try {
    var qv = new URLSearchParams(location.search).get('view');
    if (qv && P.SCHEMA.view.values.indexOf(qv) >= 0) {
      prefs.view = qv;
    }
  } catch (e) {}
  if (prefs && Array.isArray(prefs.cards)) {
    var ti = prefs.cards.indexOf('team'), mi = prefs.cards.indexOf('timeline');
    if (ti >= 0 && mi >= 0 && ti > mi) {
      var nc = prefs.cards.slice();
      nc.splice(ti, 1);
      nc.splice(mi, 0, 'team');
      prefs = P.set('cards', nc);
    }
    // Self-healing: if any core card from P.SCHEMA.cards.list was dropped/swallowed in localStorage, restore it!
    var missingCards = P.SCHEMA.cards.list.filter(function (k) { return prefs.cards.indexOf(k) < 0; });
    if (missingCards.length) {
      prefs = P.set('cards', prefs.cards.concat(missingCards));
    }
  }
  var osReduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
  var model = { kill: null, pending: 0, pendingRows: [], schedules: [], telemetry: null, gpu: undefined, wfFailAt: 0, wfRunAt: 0, studio: null, trade: null };
  var CARDS = { briefing: 'section[aria-label="Daily briefing"]', studio: 'section[aria-label="Video studio"]', suggestions: '#hx3SugCard', timeline: '#mtl', team: '#hxTeam', metrics: '#metrics', revenue: 'section[aria-label="Revenue hub"]', neural: 'section[aria-label="Neural link"]', context: '#hxContextCard', sys: '#hxSys', approvals: '#qBtn', guard: '#shieldBtn' };
  var CARD_NAMES = { briefing: 'Daily Briefing', studio: 'Video Studio', suggestions: 'Suggestions & Actions', timeline: 'UP NEXT', team: 'Team', metrics: 'Social Metrics', revenue: 'Revenue Hub', neural: 'Neural Link', context: 'Workspace & Context', sys: 'Security & system' };

  // ---------------- Tercihlerin uygulanmasi ----------------
  function motion() { return P.effectiveMotion(prefs, osReduced); }
  function applyPrefs() {
    var b = document.body;
    ['hx-m-on', 'hx-m-reduced', 'hx-m-off'].forEach(function (c) { b.classList.remove(c); }); b.classList.add('hx-m-' + motion());
    ['hx-v-normal', 'hx-v-focus', 'hx-v-quiet', 'hx-v-review', 'hx-v-developer'].forEach(function (c) { b.classList.remove(c); }); b.classList.add('hx-v-' + prefs.view);
    b.classList.toggle('hx-dev', prefs.devView === true);
    if (window.MergenTheme) window.MergenTheme.apply(prefs);   // tema: yalniz gorunum (hud-theme.js)
    v2Apply(); applyDensity(); I.apply(prefs.lang); clockTick(); renderModes(); renderDev(); renderDeck(); fitTop(); renderHealth(); fitCore(); chatGeometry(); placeDev();
    if (window.loadTicker) { try { window.loadTicker(); } catch (e) {} }
    if (tray) applyTray(tray.get()); if ($('hxNlOpen')) { $('hxNlOpen').setAttribute('aria-label', T('Open Neural Link details — value and impact')); renderSignal(); }
  }
  // ---------------- HUD v2 yerlesim (yalniz gorunum; hicbir islevi, izni veya araci degistirmez) ----------------
  // Mevcut bloklar YENIDEN YAZILMAZ: yalniz yer degistirir. Sosyal metrikler saga; "Up Next" ve islem cubugu sola; sohbet cekirdegin altina.
  // Tek yerlesim budur (klasik yerlesim tercihi 2026-10-11'de kaldirildi). Gelistirici gorunumu ve 1020 pikselden dar ekran
  // bu yerlesimi kullanmaz: o durumda her blok sayfadaki ilk yerine konur.
  var v2 = { on: false, homes: [], timer: null };
  function v2Sys() {
    var s = $('hxSys'); if (!s) return; var g = function (id) { var e = $(id); return e ? e.textContent.trim() || '—' : '—'; };
    var h = '<div class="hx2-h"><span class="hx-drag-handle" aria-hidden="true" title="Taşı">⋮⋮</span>' + esc(T('Security & system')) + '</div>' + [['Shield', g('shieldLbl')], ['Cloud model', g('sCloud')], ['Local model', g('sLocal')], ['Cost limit', g('sCost')]].map(function (r) { return '<div class="hx2-kv"><span>' + esc(T(r[0])) + '</span><b>' + esc(r[1]) + '</b></div>'; }).join('');
    if (h !== v2.sysHtml) { v2.sysHtml = h; s.innerHTML = h; }
  }
  function v2Apply() {
    var want = prefs.view !== 'developer' && innerWidth > 1020; if (want === v2.on) { if (want) { v2Sys(); v3Sync(); } v2Cards(); v2Fit(); devBtn(); return; }
    var cols = document.querySelectorAll('.stage>.col'), core = q('.core'); if (cols.length < 2 || !core) return;
    if (want) {
      v2.homes = ['metrics', 'mtl', 'hxDock', 'chat', 'hxModes'].map(function (id) { var el = $(id); return el ? { el: el, parent: el.parentNode, next: el.nextSibling } : null; });
      if ($('mtl')) cols[0].appendChild($('mtl')); v3Build(cols);
      if ($('hxTeam') && $('mtl')) cols[0].insertBefore($('hxTeam'), $('mtl'));
      if ($('metrics')) cols[1].insertBefore($('metrics'), cols[1].firstChild);
      if (!$('hxSys')) { var s = document.createElement('section'); s.id = 'hxSys'; s.className = 'hx2-sys'; s.setAttribute('aria-label', 'Security and system'); cols[1].appendChild(s);
        s.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-hx2]'); if (!b) return; var k = b.getAttribute('data-hx2'); if (k === 'hub') openHub(); else if (k === 'inbox') openInbox(); else openCardPicker(); }); v2.sysHtml = ''; }
      if ($('chat')) core.appendChild($('chat'));
      restoreCardCols();
      document.body.classList.add('hx2'); v2Sys(); v2.timer = setInterval(function () { v2Sys(); v2Fit(); }, 5000);
      if (!v2.bound) { v2.bound = true; [cols[0], cols[1]].forEach(function (c) { c.addEventListener('scroll', function () { if (v2.on) renderLinks(); }, { passive: true }); }); }
    } else {
      v2.homes.forEach(function (h) { if (h && h.parent) h.parent.insertBefore(h.el, h.next && h.next.parentNode === h.parent ? h.next : null); }); v2.homes = [];
      var sys = $('hxSys'); if (sys) sys.remove(); clearInterval(v2.timer); document.body.classList.remove('hx2'); v3Teardown();
    }
    v2.on = want; v2Cards(); v2Fit(); devBtn();
  }
  // Yeniden yerlesim: baslatma islevi kurulunca relayoutFn atanir. Ekran genisligi esigi gecerse genis / dar ekran gecisi de burada yapilir.
  var relayoutFn = null;
  function relayout() { v2Apply(); if (relayoutFn) relayoutFn(); }
  // Kisa ekran algilama: kartlardan birinin icerigi sigmiyorsa sutunlar kaydirma kipine gecer (kartlar dogal yuksekliginde, sutun kendi icinde kayar).
  // Kaydirma kipindeyken yalniz ekran boyutu veya kart secimi degisince yeniden olculur; boylece kaydirma konumu bozulmaz.
  function v2Fit() {
    var b = document.body; if (!v2.on) { b.classList.remove('hx2-scroll'); v2.fitKey = ''; return; }
    var key = innerWidth + 'x' + innerHeight + '|' + prefs.cards.join(',') + '|' + (prefs.density || '');
    if (b.classList.contains('hx2-scroll')) { if (key === v2.fitKey) return; b.classList.remove('hx2-scroll'); }
    v2.fitKey = key;
    var over = [].some.call(document.querySelectorAll('.stage>.col>*'), function (c) { if (c.classList.contains('hx2-off')) return false; var s = c.querySelector('.hx-scroll') || c; return s.scrollHeight > s.clientHeight + 6; });
    if (over) b.classList.add('hx2-scroll');
  }
  // Kart secici: tercihte olmayan kart gizlenir (gelistirici gorunumu ve dar ekran etkilenmez)
  function v2CardSel() {
    return {
      briefing: CARDS.briefing,
      studio: CARDS.studio,
      suggestions: '#hx3SugCard',
      team: '#hxTeam',
      timeline: '#mtl',
      metrics: '#metrics',
      revenue: CARDS.revenue,
      neural: CARDS.neural,
      context: '#hxContextCard',
      sys: '#hxSys'
    };
  }
  function persistCardCols() {
    try {
      var cols = document.querySelectorAll('.stage > .col');
      if (cols.length < 2) return null;
      var order = [[], []];
      cols.forEach(function (col, colIdx) {
        var cardEls = col.querySelectorAll(':scope > .hx-draggable-card');
        cardEls.forEach(function (c) {
          var k = c.getAttribute('data-hx-card-key');
          if (k && order[colIdx].indexOf(k) < 0) {
            order[colIdx].push(k);
          }
        });
      });
      localStorage.setItem('mergen.hud.card_cols.v1', JSON.stringify(order));
      return order;
    } catch (e) { return null; }
  }
  function restoreCardCols() {
    try {
      var raw = localStorage.getItem('mergen.hud.card_cols.v1');
      var cols = document.querySelectorAll('.stage > .col');
      if (cols.length < 2) return;
      var sel = v2CardSel();
      var defCols = {
        briefing: 0, studio: 0, suggestions: 0, timeline: 0, team: 0,
        metrics: 1, revenue: 1, neural: 1, context: 1, sys: 1
      };
      var order = null;
      if (raw) {
        try { order = JSON.parse(raw); } catch (e) {}
      }
      var present = {};
      if (Array.isArray(order) && order.length >= 2) {
        order.forEach(function (colCards, colIdx) {
          var col = cols[colIdx];
          if (!col || !Array.isArray(colCards)) return;
          colCards.forEach(function (k) {
            var el = q(sel[k]);
            if (el) {
              col.appendChild(el);
              present[k] = true;
            }
          });
        });
      }
      // Self-heal: If any card in sel was missing from saved order (e.g. metrics swallowed), put it in its default col!
      Object.keys(sel).forEach(function (k) {
        if (!present[k]) {
          var el = q(sel[k]);
          var cIdx = defCols[k] !== undefined ? defCols[k] : 1;
          if (el && cols[cIdx]) {
            cols[cIdx].appendChild(el);
          }
        }
      });
      persistCardCols();
    } catch (e) {}
  }
  function v2Cards() {
    var sel = v2CardSel();
    var rawCols = null;
    try { rawCols = JSON.parse(localStorage.getItem('mergen.hud.card_cols.v1')); } catch (e) {}
    Object.keys(sel).forEach(function (k) {
      var el = q(sel[k]); if (!el) return;
      var at = prefs.cards.indexOf(k);
      var isCore = P.SCHEMA.cards.list.indexOf(k) >= 0;
      el.classList.toggle('hx2-off', v2.on && isCore && at < 0);
      var posInCol = -1;
      if (Array.isArray(rawCols) && rawCols.length >= 2) {
        if (rawCols[0].indexOf(k) >= 0) posInCol = rawCols[0].indexOf(k);
        else if (rawCols[1].indexOf(k) >= 0) posInCol = rawCols[1].indexOf(k);
      }
      if (posInCol >= 0) {
        el.style.order = String(posInCol);
      } else {
        el.style.order = v2.on && at >= 0 ? String(at) : '';
      }
    });
    setupCardDragAndDrop();
  }
  var CARD_NODRAG = 'input, textarea, select, video, audio, .hx-ctl, #hxGallery';
  var dropIndicator = null;
  function getDropIndicator() {
    if (!dropIndicator) {
      dropIndicator = document.createElement('div');
      dropIndicator.className = 'hx-drop-indicator';
    }
    return dropIndicator;
  }
  function removeDropIndicator() {
    if (dropIndicator && dropIndicator.parentNode) {
      dropIndicator.parentNode.removeChild(dropIndicator);
    }
  }

  function findDropPositionInCol(col, clientY, draggingEl) {
    var cards = Array.from(col.children).filter(function (el) {
      return el.classList && el.classList.contains('hx-draggable-card') && el !== draggingEl && el !== dropIndicator;
    });
    if (!cards.length) return { beforeEl: null };

    for (var i = 0; i < cards.length; i++) {
      var r = cards[i].getBoundingClientRect();
      var mid = r.top + r.height / 2;
      if (clientY < mid) {
        return { beforeEl: cards[i] };
      }
    }
    return { beforeEl: null };
  }

  function applyNewCardOrder(srcKey) {
    var order = persistCardCols();
    var curList = [];
    if (order && order.length >= 2) {
      order[0].forEach(function (k) { curList.push(k); });
      order[1].forEach(function (k) { curList.push(k); });
    }
    P.SCHEMA.cards.list.forEach(function (ck) {
      if (curList.indexOf(ck) < 0 && prefs.cards.indexOf(ck) >= 0) curList.push(ck);
    });
    var cleanCore = curList.filter(function (x) { return P.SCHEMA.cards.list.indexOf(x) >= 0; });
    if (cleanCore.length) setPref('cards', cleanCore);
    v2Cards();
    v2Fit();
    renderLinks();
    if (srcKey) {
      var lbl = (CARD_NAMES && CARD_NAMES[srcKey]) || srcKey;
      hudToast((T('Cards') || 'Cards') + ': ' + (T(lbl) || lbl));
    }
  }

  function handleDropAt(col, clientY, srcKey) {
    removeDropIndicator();
    if (!srcKey || !col) return;
    var sel = v2CardSel();
    var srcEl = q(sel[srcKey]);
    if (!srcEl) return;

    var pos = findDropPositionInCol(col, clientY, srcEl);
    if (pos.beforeEl) {
      col.insertBefore(srcEl, pos.beforeEl);
    } else {
      col.appendChild(srcEl);
    }
    applyNewCardOrder(srcKey);
  }

  function setupCardDragAndDrop() {
    if (!v2.on) return;
    var sel = v2CardSel();
    Object.keys(sel).forEach(function (k) {
      var el = q(sel[k]); if (!el || el.__dragInit) return;
      el.__dragInit = true;
      el.setAttribute('draggable', 'true');
      el.setAttribute('data-hx-card-key', k);
      el.classList.add('hx-draggable-card');

      // Drag tutamaci (handle) ekle
      var hdr = el.querySelector('.ph, .mh, .mtl-h, .hx2-h');
      if (hdr && !hdr.querySelector('.hx-drag-handle')) {
        var dh = document.createElement('span');
        dh.className = 'hx-drag-handle';
        dh.setAttribute('aria-hidden', 'true');
        dh.title = 'Taşımak için sürükleyin';
        dh.textContent = '⋮⋮';
        hdr.insertBefore(dh, hdr.firstChild);
      }

      el.addEventListener('dragstart', function (e) {
        var t = e.target;
        if (t && t.closest && t.closest(CARD_NODRAG)) {
          e.preventDefault(); return false;
        }
        e.dataTransfer.setData('text/plain', k);
        e.dataTransfer.effectAllowed = 'move';
        window.__hxDraggingCard = k;
        setTimeout(function () { el.classList.add('hx-card-dragging'); }, 10);
      });

      // Pointer fallback (WebView ve mobil icin)
      el.addEventListener('pointerdown', function (e) {
        if (e.button !== 0 || (e.target && e.target.closest && e.target.closest(CARD_NODRAG))) return;
        var sx = e.clientX, sy = e.clientY, on = false, native = false;
        var nat = function () { native = true; }; el.addEventListener('dragstart', nat, { once: true });
        var move = function (ev) {
          if (native) {
            removeEventListener('pointermove', move);
            removeEventListener('pointerup', end);
            removeEventListener('pointercancel', end);
            el.removeEventListener('dragstart', nat);
            document.body.style.userSelect = '';
            removeDropIndicator();
            return;
          }
          if (!on && Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 8) return;
          if (!on) {
            on = true;
            window.__hxDraggingCard = k;
            el.classList.add('hx-card-dragging');
            document.body.style.userSelect = 'none';
          }
          ev.preventDefault();
          var h = document.elementFromPoint(ev.clientX, ev.clientY);
          var col = h ? h.closest('.stage > .col') : null;
          if (!col) {
            removeDropIndicator();
            return;
          }
          var pos = findDropPositionInCol(col, ev.clientY, el);
          var ind = getDropIndicator();
          if (pos.beforeEl) {
            if (ind.nextElementSibling !== pos.beforeEl) col.insertBefore(ind, pos.beforeEl);
          } else {
            if (col.lastElementChild !== ind) col.appendChild(ind);
          }
        };
        var end = function (ev) {
          removeEventListener('pointermove', move);
          removeEventListener('pointerup', end);
          removeEventListener('pointercancel', end);
          el.removeEventListener('dragstart', nat);
          document.body.style.userSelect = '';
          if (native) return;
          if (!on) return;

          var ind = dropIndicator;
          if (ind && ind.parentNode) {
            var col = ind.parentNode;
            ind.parentNode.insertBefore(el, ind);
            removeDropIndicator();
            applyNewCardOrder(k);
          } else {
            removeDropIndicator();
          }

          el.classList.remove('hx-card-dragging');
          window.__hxDraggingCard = null;
          var stop = function (c) { c.stopPropagation(); c.preventDefault(); };
          addEventListener('click', stop, true);
          setTimeout(function () { removeEventListener('click', stop, true); }, 60);
        };
        addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
      });

      el.addEventListener('dragend', function () {
        el.classList.remove('hx-card-dragging');
        window.__hxDraggingCard = null;
        removeDropIndicator();
        document.querySelectorAll('.stage > .col').forEach(function (col) {
          col.classList.remove('hx-col-drag-over');
        });
      });
    });

    // Sütun düzeyinde evrensel sürükle-bırak
    document.querySelectorAll('.stage > .col').forEach(function (col) {
      if (col.__colDragInit) return;
      col.__colDragInit = true;

      col.addEventListener('dragover', function (e) {
        var srcKey = window.__hxDraggingCard;
        if (!srcKey) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';

        var srcEl = q(sel[srcKey]);
        var pos = findDropPositionInCol(col, e.clientY, srcEl);
        var ind = getDropIndicator();

        if (pos.beforeEl) {
          if (ind.nextElementSibling !== pos.beforeEl) {
            col.insertBefore(ind, pos.beforeEl);
          }
        } else {
          if (col.lastElementChild !== ind) {
            col.appendChild(ind);
          }
        }
        col.classList.add('hx-col-drag-over');
      });

      col.addEventListener('dragleave', function (e) {
        var r = col.getBoundingClientRect();
        if (e.clientX <= r.left || e.clientX >= r.right || e.clientY <= r.top || e.clientY >= r.bottom) {
          col.classList.remove('hx-col-drag-over');
          removeDropIndicator();
        }
      });

      col.addEventListener('drop', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var srcKey = window.__hxDraggingCard || (e.dataTransfer && e.dataTransfer.getData('text/plain'));
        col.classList.remove('hx-col-drag-over');
        handleDropAt(col, e.clientY, srcKey);
      });
    });
  }
  function applyDensity() {
    var b = document.body; var d = P.effectiveDensity(prefs, innerWidth, innerHeight);
    ['hx-d-calm', 'hx-d-standard', 'hx-d-dense', 'hx-d-compact'].forEach(function (c) { b.classList.remove(c); }); b.classList.add('hx-d-' + d);
  }
  function setPref(k, v) {
    if (k === 'lang') {
      try { if (I && typeof I.setUserLang === 'function') I.setUserLang(v); } catch (e) {}
    }
    prefs = P.set(k, v);
    applyPrefs();
  }

  // ---------------- Saat + tarih ----------------
  // Dar ust barda (hx-clock-compact) yalniz saat gosterilir; tarih durum kutularina yer acar
  function clockTick() { var el = $('clock'); if (!el) return; var t = I.formatClock(new Date(), prefs.lang), top = q('.hx-top'); el.textContent = top && top.classList.contains('hx-clock-compact') ? String(t).split(' · ')[0] : t; }
  window.__hxClock = clockTick;

  // ---------------- Ust bar sigdirma (oncelik: koruma > telemetri > model > yardimci) ----------------
  function overlaps(a, b) { if (!a || !b) return false; var x = a.getBoundingClientRect(), y = b.getBoundingClientRect(); return Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1; }
  function fitTop() {
    var top = q('.hx-top'); if (!top) return; var strip = q('.strip', top), corner = q('.corner', top), clock = q('.clock', top);
    var steps = ['hx-tb-compact', 'hx-strip-compact', 'hx-clock-compact', 'hx-strip-min', 'hx-strip-tiny'];
    steps.forEach(function (c) { top.classList.remove(c); }); clockTick();
    var bad = function () { return overlaps(strip, corner) || overlaps(clock, strip) || overlaps(clock, corner) || strip.scrollWidth > strip.clientWidth + 1; };
    for (var i = 0; i < steps.length && bad(); i++) { top.classList.add(steps[i]); if (steps[i] === 'hx-clock-compact') clockTick(); }
  }

  // ---------------- Telemetri (mevcut SSE system:hardware + overview.gpu) ----------------
  function stItem(id, label, icon) { var d = document.createElement('div'); d.className = 'st'; d.innerHTML = '<svg class="i"><use href="#' + icon + '"/></svg><b>' + label + '</b><span class="v off" id="' + id + '">—</span>'; return d; }
  function setupStrip() {
    var strip = q('.strip'); if (!strip || $('hxCpu')) return;
    var gpuItem = $('sGpu') && $('sGpu').closest('.st');
    strip.insertBefore(stItem('hxCpu', 'CPU', 'i-chip'), gpuItem); strip.insertBefore(stItem('hxRam', 'RAM', 'i-db'), gpuItem);
    [$('sLocal'), $('sCloud')].forEach(function (v) { var st = v && v.closest('.st'); if (st) st.classList.add('hx-sec'); });
    var gl = $('sGpuL'); if (gl) gl.textContent = 'GPU';
  }
  function renderTelemetry() {
    var t = model.telemetry, fresh = t && Date.now() - t.at < 15000;
    var set = function (id, txt, ok, tip) { var el = $(id); if (!el) return; el.textContent = txt; el.className = 'v' + (ok ? '' : ' hx-na'); el.closest('.st').title = tip; };
    var tip = fresh ? T('Last updated') + ': ' + new Date(t.at).toLocaleTimeString() + ' · ' + T('Source') + ': Mergen hardware monitor' : T('Telemetry unavailable');
    set('hxCpu', fresh ? t.cpu + '%' : T('Unavailable'), fresh, tip);
    set('hxRam', fresh ? t.ram + '%' : T('Unavailable'), fresh, tip + (fresh ? ' · RAM total not reported' : ''));
    var g = model.gpu;
    set('sGpu', g != null ? g + '%' : T('Unavailable'), g != null, g != null ? 'GPU: nvidia-smi via Mergen' : 'GPU usage is not reported on this machine');
    var gl = $('sGpuL'); if (gl && gl.textContent !== 'GPU') gl.textContent = 'GPU';
    renderHealth();
  }

  // ---------------- Saglik halkasi + dock ----------------
  function health() { return S.systemHealth({ killSwitch: model.kill, pendingApprovals: model.pending, telemetryOk: !!(model.telemetry && Date.now() - model.telemetry.at < 15000), workflowFailed: Date.now() - model.wfFailAt < 30 * 60e3 }); }
  function renderHealth() {
    var h = health(); var ring = q('#orb .hx-hring'); if (ring) ring.className = 'hx-hring ' + h.tone;
    var el = $('hxHealth'); if (el) { el.className = h.tone; el.innerHTML = '<i aria-hidden="true"></i>' + esc(T(h.label)); el.title = h.detail; el.setAttribute('aria-label', h.label + ' — ' + h.detail); }
    renderDock(); renderLinks(); v3Sync();
  }
  function renderDock() {
    var d = $('hxDock'); if (!d) return; var nx = S.nextScheduled(model.schedules);
    var items = S.dock({ killSwitch: model.kill, pendingApprovals: model.pending, telemetryOk: !!(model.telemetry && Date.now() - model.telemetry.at < 15000), workflowFailed: Date.now() - model.wfFailAt < 30 * 60e3, next: nx });
    d.innerHTML = items.map(function (x, i) { return '<button type="button" class="' + x.tone + '" data-k="' + i + '"><b>' + esc(T(x.label)) + '</b><span>' + esc(T(x.text)) + '</span></button>'; }).join('');
    var btns = d.querySelectorAll('button');
    btns[0].onclick = function () { var sb = $('shieldBtn'); sb && sb.click(); };
    btns[1].onclick = function () { focusCard(q('#mtl')); };
    btns[2].onclick = function () { toggleApprovals(true); };
  }
  function pollState() {
    Promise.all([getJSON('/api/guard').catch(function () { return null; }), getJSON('/api/approvals').catch(function () { return null; }), getJSON('/api/schedules').catch(function () { return null; })]).then(function (r) {
      if (r[0]) { var k = r[0].killSwitch === true; if (model.kill !== null && model.kill !== k) notify('guard:changed', { killSwitch: k }); model.kill = k; }
      if (r[1]) { model.pendingRows = r[1].filter(function (a) { return a.status === 'pending'; }); model.pending = model.pendingRows.length; if (!$('hxApprovals').hidden) renderApprovals(); }
      if (r[2]) model.schedules = r[2];
      renderHealth(); updateQBadge();
    });
  }
  function updateQBadge() {
    var b = $('qBtn'); if (b) b.setAttribute('aria-label', T('Approval Queue') + ': ' + model.pending);
    var an = $('topApprN'), ab = $('topApprBtn');
    if (an) { an.textContent = String(model.pending || 0); an.style.display = model.pending ? '' : 'none'; }
    if (ab) ab.classList.toggle('zero', !model.pending);
  }

  // ---------------- Baglamsal orb hatlari ----------------
  function renderLinks() {
    var svg = $('hxLinks'), orb = $('orb'); if (!svg || !orb || innerWidth <= 1020) { if (svg) svg.innerHTML = ''; return; }
    var o = orb.getBoundingClientRect(); var cx = o.left + o.width / 2, cy = o.top + o.height / 2;
    var focus = (q('.hx-focus') || {}).getAttribute ? q('.hx-focus').getAttribute('data-hx') : null;
    var studioBusy = model.studio && (model.studio.busy || model.studio.inQc); var wfRunning = Date.now() - model.wfRunAt < 90e3;
    var paths = [], sel = CARDS; if (v2.on) { sel = {}; Object.keys(CARDS).forEach(function (k) { sel[k] = CARDS[k]; }); sel.team = '#hxTeam'; sel.sys = '#hxSys'; }
    Object.keys(sel).forEach(function (k) {
      if (!v2.on && (k === 'metrics' || k === 'timeline')) return; var el = q(sel[k]); if (!el) return; var r = el.getBoundingClientRect(); if (!r.width) return;
      var tx = r.left + r.width / 2 > cx ? r.left : r.right, ty = Math.min(Math.max(cy, r.top + 18), r.bottom - 18);
      if (v2.on) { var col = el.closest ? el.closest('.stage>.col') : null; if (col) { var cr = col.getBoundingClientRect(); if (r.bottom < cr.top + 24 || r.top > cr.bottom - 24) return; ty = Math.min(Math.max(r.top + Math.min(26, r.height / 2), cr.top + 12), cr.bottom - 12); } }
      if (k === 'approvals' || k === 'guard') { tx = r.left + r.width / 2; ty = k === 'guard' ? r.bottom : r.top; }
      var cls = [];
      if (model.kill === true) cls.push(k === 'guard' ? 'guard' : 'dim', 'still');
      else {
        if (k === 'approvals') { if (model.pending > 0) cls.push('amber'); else cls.push('dim', 'still'); }
        else if (k === 'guard') cls.push('dim', 'still');
        else if (k === 'studio' && studioBusy) cls.push('flow');
        else if (k === 'briefing' && wfRunning) cls.push('flow');
        else if (k === 'team' && Object.keys(teamLive()).length) cls.push('flow');
        else if (k === 'revenue' && model.trade && !model.trade.enabled) cls.push('still');
        else cls.push('still');
      }
      if (focus === k) cls.push('focus');
      if (motion() !== 'on') { cls = cls.filter(function (c) { return c !== 'flow' && c !== 'amber'; }).concat(model.pending > 0 && k === 'approvals' ? ['amber', 'still'] : ['still']); }
      var mx = (cx + tx) / 2; paths.push('<path class="' + cls.join(' ') + '" d="M' + cx.toFixed(1) + ',' + cy.toFixed(1) + ' C' + mx.toFixed(1) + ',' + cy.toFixed(1) + ' ' + mx.toFixed(1) + ',' + ty.toFixed(1) + ' ' + tx.toFixed(1) + ',' + ty.toFixed(1) + '"/>');
    });
    svg.setAttribute('viewBox', '0 0 ' + innerWidth + ' ' + innerHeight); svg.innerHTML = paths.join('');
  }

  // ---------------- Focus lens ----------------
  function focusCard(el) {
    document.querySelectorAll('.hx-focus').forEach(function (x) { if (x !== el) x.classList.remove('hx-focus'); });
    if (!el) { document.body.classList.remove('hx-lens'); renderLinks(); return; }
    el.classList.add('hx-focus'); document.body.classList.add('hx-lens');
    if (el.scrollIntoView && innerWidth <= 1020) el.scrollIntoView({ block: 'nearest', behavior: motion() === 'on' ? 'smooth' : 'auto' });
    renderLinks();
  }
  function setupLens() {
    Object.keys(CARDS).forEach(function (k) {
      if (k === 'approvals' || k === 'guard') return; var el = q(CARDS[k]); if (!el) return;
      el.classList.add('hx-lensable'); el.setAttribute('data-hx', k); if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
      el.addEventListener('mouseenter', function (e) { if (!coarse) focusCard(el); });
      el.addEventListener('mouseleave', function () { if (!coarse && document.activeElement !== el) focusCard(null); });
      el.addEventListener('focusin', function () { focusCard(el); });
      el.addEventListener('focusout', function (e) { if (!el.contains(e.relatedTarget)) focusCard(null); });
    });
  }

  // ---------------- Orb: imlece yonelme ----------------
  // Katmanlar ayri tutulur: yerlesim olcegi (.orbwrap transform) | giris/nefes animasyonu (.sphere) | imlec egimi (.hx-tilt sarmalayici,
  // CSS degiskenleri). Boylece animasyon egimi ezmez. rAF ile; yalnizca fare/trackpad; hareket "On" degilken notr.
  function setTiltVars(t) {
    var orb = $('orb'); if (!orb) return; var st = orb.style;
    st.setProperty('--hx-rx', t.rx + 'deg'); st.setProperty('--hx-ry', t.ry + 'deg'); st.setProperty('--hx-lx', t.lx + 'px'); st.setProperty('--hx-ly', t.ly + 'px');
    st.setProperty('--hx-ox', t.ox + 'px'); st.setProperty('--hx-oy', t.oy + 'px'); st.setProperty('--hx-gx', t.gx + '%'); st.setProperty('--hx-gy', t.gy + '%'); st.setProperty('--hx-go', String(t.go));
    orb.classList.toggle('hx-tilting', !!t.active);
  }
  function setupTilt() {
    var orb = $('orb'), sphere = q('#orb .sphere'); if (!orb || !sphere) return;
    if (!q('.hx-tilt', orb)) {
      var w = document.createElement('div'); w.className = 'hx-tilt'; sphere.parentNode.insertBefore(w, sphere); w.appendChild(sphere);
      var g = document.createElement('div'); g.className = 'hx-glint'; g.setAttribute('aria-hidden', 'true'); sphere.appendChild(g);
    }
    var last = null, pending = false;
    function frame() {
      pending = false;
      if (motion() !== 'on' || coarse || !last) { setTiltVars(P.tiltFor(0, 0, { radius: -1 })); return; }
      var r = orb.getBoundingClientRect(); var size = Math.max(r.width, r.height) || 1;
      setTiltVars(P.tiltFor((last.x - (r.left + r.width / 2)) / size, (last.y - (r.top + r.height / 2)) / size));
    }
    window.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse' || motion() !== 'on' || coarse) return;
      last = { x: e.clientX, y: e.clientY }; if (!pending) { pending = true; requestAnimationFrame(frame); }
    }, { passive: true });
    var reset = function () { last = null; requestAnimationFrame(frame); };
    document.addEventListener('mouseleave', reset); window.addEventListener('blur', reset);
    window.__hxTilt = { frame: frame, set: function (x, y) { last = x == null ? null : { x: x, y: y }; frame(); } }; // testler icin
  }

  // ---------------- Sohbet kapsulu geometrisi (acilmadan once hesaplanir; layout shift yok) ----------------
  // Yerlesim kutusu: transform/animasyondan bagimsiz (offset zinciri). Boylece giris animasyonu geometriyi etkilemez.
  function layoutBox(el) {
    var x = 0, y = 0, n = el; while (n) { x += n.offsetLeft || 0; y += n.offsetTop || 0; n = n.offsetParent; }
    return { left: x - (window.scrollX || 0), top: y - (window.scrollY || 0), width: el.offsetWidth, height: el.offsetHeight, right: x + el.offsetWidth, bottom: y + el.offsetHeight };
  }
  // Orb olcegi: orta sutunda kalan gercek yukseklige gore (transform'dan bagimsiz yerlesim olculeriyle).
  // Boylece saglik/dock/metrik/zaman cizelgesi her zaman sigar; orb gereksiz kucultulmez (en az .42, en fazla 1).
  function fitCore() {
    var core = q('.core'), orb = $('orb'); if (!core || !orb || innerWidth <= 1020) { document.documentElement.style.removeProperty('--hx-orb-s'); return; }
    var cs = getComputedStyle(core); var gap = parseFloat(cs.rowGap || cs.gap) || 0; var others = 0, n = 0;
    [].slice.call(core.children).forEach(function (c) { if (c === orb) return; var st = getComputedStyle(c); if (st.display === 'none' || st.position === 'absolute' || st.position === 'fixed') return; others += c.offsetHeight + (parseFloat(st.marginTop) || 0) + (parseFloat(st.marginBottom) || 0); n++; });
    var avail = core.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0) - others - gap * n - (parseFloat(getComputedStyle(orb).marginTop) || 0) - 4;
    var base = orb.offsetWidth || 290; document.documentElement.style.setProperty('--hx-orb-base', base + 'px');
    var sc = Math.max(.42, Math.min(1, avail / base));
    document.documentElement.style.setProperty('--hx-orb-s', sc.toFixed(3));
  }
  function chatGeometry() {
    var root = document.documentElement.style, core = q('.core'), agents = q('.bottom .agents'), cmd = q('.cmd'), orb = $('orb');
    if (!core || !cmd) return;
    var anchor = layoutBox(agents && agents.offsetHeight ? agents : cmd);
    var bottom = Math.max(8, innerHeight - anchor.top + 10);
    if (innerWidth <= 1020) { root.setProperty('--hx-chat-b', Math.round(innerHeight - layoutBox(cmd).top + 10) + 'px'); return; }
    var c = layoutBox(core); var w = Math.min(860, Math.max(360, c.width - 16)); var l = c.left + (c.width - w) / 2;
    var orbTop = orb ? layoutBox(orb).top : c.top; var base = (orb && orb.offsetWidth) || 290;
    var chatS = Math.max(.3, Math.min(.42, (innerHeight - bottom - orbTop - 260) / base)); root.setProperty('--hx-orb-chat-s', chatS.toFixed(3));
    var topY = orbTop + base * chatS + 14;
    root.setProperty('--hx-chat-l', Math.round(l) + 'px'); root.setProperty('--hx-chat-w', Math.round(w) + 'px');
    root.setProperty('--hx-chat-b', Math.round(bottom) + 'px'); root.setProperty('--hx-chat-t', Math.round(topY) + 'px'); root.setProperty('--hx-chat-tfull', Math.round(c.top + 6) + 'px');
  }
  function watchDrawers() {
    var upd = function () {
      var chatOpen = $('chat') && $('chat').classList.contains('open'), sideOpen = $('side') && $('side').classList.contains('open');
      if ((chatOpen || sideOpen) && !document.body.classList.contains('hx-chat-open')) chatGeometry(); // acilmadan hemen once, ayni karede
      document.body.classList.toggle('hx-chat-open', !!(chatOpen || sideOpen));
      document.body.classList.toggle('hx-chat-full', !!(chatOpen && $('chat').classList.contains('full')));
      // Masaustunde sohbet kartlara binmedigi icin arka plan karartmasi yok; boylece onay kuyrugu sohbet acikken kullanilabilir
      var bd = $('backdrop'); if (bd) bd.style.display = (chatOpen && !sideOpen && innerWidth > 1020) ? 'none' : '';
    };
    ['chat', 'side'].forEach(function (id) { var el = $(id); if (el) new MutationObserver(upd).observe(el, { attributes: true, attributeFilter: ['class'] }); });
    upd();
  }

  // ---------------- Katman yardimcilari: odak tuzagi, Escape, odagin geri donmesi ----------------
  var layers = [];
  function trap(el, onClose, returnTo) {
    var prev = returnTo || document.activeElement; layers.push({ el: el, close: onClose, prev: prev });
    setTimeout(function () { var f = el.querySelector('[autofocus],input,button,[tabindex]:not([tabindex="-1"])'); f && f.focus(); }, 0);
  }
  function untrap(el) { for (var i = layers.length - 1; i >= 0; i--) if (layers[i].el === el) { var L = layers.splice(i, 1)[0]; if (L.prev && L.prev.focus) try { L.prev.focus(); } catch (e) {} } }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (layers.length) { e.preventDefault(); layers[layers.length - 1].close(); return; }
      if (!$('hxApprovals').hidden) { toggleApprovals(false); return; }
      // Oncelik: video/diyalog katmanlari > iframe sheet (index.html) > gezinme tepsisi
      if (trayEscape()) { e.preventDefault(); return; }
      if (q('.hx-focus')) { focusCard(null); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); return; }
    }
    if (e.key === 'Tab' && layers.length) {
      var el = layers[layers.length - 1].el; var f = [].slice.call(el.querySelectorAll('a[href],button:not([disabled]),input,select,textarea,video[controls],[tabindex]:not([tabindex="-1"])')).filter(function (x) { return x.offsetParent !== null; });
      if (!f.length) return; var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); openPalette(); }
  });

  // ---------------- Video Studio: tum kayitlar, kademeli gosterim, ikon kontrolleri, yalnizca yerel onizleme ----------------
  // Kaynak: mevcut salt-okunur GET /api/content (tum kayitlar) + /api/studio (QC). Sunucu tarafinda yeni uc yok.
  var studioReturn = null, gallery = { rows: [], shown: 0, failed: 0, source: '' }, PAGE = 12, galObs = null;
  var ICONS = {
    play: '<path d="M8 5.5v13l11-6.5z"/>', pause: '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>',
    mute: '<path d="M4 9.5h4l5-4v13l-5-4H4z"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5"/>',
    unmute: '<path d="M4 9.5h4l5-4v13l-5-4H4z"/><path d="M16 9a4.5 4.5 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>', full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    download: '<path d="M12 3v11M7.5 9.5l4.5 4.5 4.5-4.5M5 19h14"/>',
  };
  function svgIcon(name) { return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + ICONS[name] + '</svg>'; }
  function iconBtn(id, icon, label) { return '<button type="button" class="hx-ibtn" id="' + id + '" title="' + esc(T(label)) + '" aria-label="' + esc(T(label)) + '">' + svgIcon(icon) + '</button>'; }
  function setIconBtn(b, icon, label) { if (!b) return; b.innerHTML = svgIcon(icon); b.title = T(label); b.setAttribute('aria-label', T(label)); b.setAttribute('data-icon', icon); }
  var VIDEO_STATUSES = ['ready', 'published', 'archived', 'done', 'rendered', 'rendering', 'qc_review'];
  function galleryRows(content, studio) {
    var qc = {}; ((studio && studio.recent) || []).forEach(function (r) { qc[r.id] = r.qc; });
    var rows = (content || []).filter(function (r) { return VIDEO_STATUSES.indexOf(r.status) >= 0; })
      .map(function (r) { return { id: r.id, title: r.title, status: r.status, ts: r.ts, video_url: r.video_url, qc: qc[r.id] != null ? qc[r.id] : null }; })
      .sort(function (a, b) {
        var aDone = a.status === 'ready' || a.status === 'published' || a.status === 'done' || a.status === 'rendered' || !!a.video_url;
        var bDone = b.status === 'ready' || b.status === 'published' || b.status === 'done' || b.status === 'rendered' || !!b.video_url;
        if (aDone && !bDone) return -1;
        if (!aDone && bDone) return 1;
        return Number(b.id) - Number(a.id);
      });
    return { rows: rows, failed: (content || []).filter(function (r) { return r.status === 'failed'; }).length };
  }
  function tileHtml(r) {
    var st = S.contentStatus(r.status);
    var isDone = r.status === 'ready' || r.status === 'published' || r.status === 'done' || r.status === 'rendered' || !!r.video_url;
    var ch = r.channel || (r.title && /crypto|btc|eth|market|xrp|solana|fed|faiz|borsa/i.test(r.title) ? 'MARKETS' : (r.title && /mergen|pc|desktop|bilgisayar|ajan|agent/i.test(r.title) ? 'MERGEN' : 'AI'));
    return '<button type="button" class="hx-tcard" data-id="' + esc(r.id) + '" aria-pressed="false" title="' + esc(r.title) + '">' +
      '<div class="hx-tmedia">' +
        '<img alt="" loading="lazy" decoding="async" class="hx-timg" src="/api/video/' + encodeURIComponent(r.id) + '/thumb" onerror="this.classList.add(\'broken\')">' +
        (isDone ? '<video class="hx-tile-vid hx-tvid" muted loop playsinline preload="none" data-src="/api/video/' + encodeURIComponent(r.id) + '/file"></video>' : '') +
        '<div class="hx-tmedia-ph" aria-hidden="true">' + svgIcon('play') + '<span>' + esc(T(S.contentStatusLabel(r.status))) + '</span></div>' +
      '</div>' +
      '<div class="hx-tbadges">' +
        '<span class="hx-tch">' + esc(ch) + '</span>' +
        (r.qc != null ? '<span class="hx-tqc ' + (r.qc >= 8 ? 'g' : (r.qc >= 6 ? 'a' : 'r')) + '">QC ' + esc(r.qc) + '</span>' : '<span class="hx-tst ' + st.tone + '">' + esc(st.icon) + '</span>') +
      '</div>' +
      '<div class="hx-toverlay">' +
        '<div class="hx-ttitle">' + esc(r.title) + '</div>' +
        '<div class="hx-tmeta">' +
          '<span class="hx-tid">#' + esc(r.id) + (isDone ? ' · 🎬' : '') + '</span>' +
          '<span class="hx-tplay-hint" aria-hidden="true">▶</span>' +
        '</div>' +
      '</div>' +
    '</button>';
  }
  function activeGalleryRows() {
    var f = (gallery && gallery.filter) || 'playable';
    if (f === 'playable') {
      return gallery.rows.filter(function (r) {
        return r.status === 'ready' || r.status === 'published' || r.status === 'done' || r.status === 'rendered' || !!r.video_url;
      });
    }
    if (f === 'ai') {
      return gallery.rows.filter(function (r) {
        var ch = r.channel || (r.title && /crypto|btc|eth|market|xrp|solana|fed|faiz|borsa/i.test(r.title) ? 'crypto' : (r.title && /mergen|pc|desktop|bilgisayar|ajan|agent/i.test(r.title) ? 'mergen' : 'ai'));
        return ch.toLowerCase() === 'ai';
      });
    }
    if (f === 'markets') {
      return gallery.rows.filter(function (r) {
        var ch = r.channel || (r.title && /crypto|btc|eth|market|xrp|solana|fed|faiz|borsa/i.test(r.title) ? 'crypto' : (r.title && /mergen|pc|desktop|bilgisayar|ajan|agent/i.test(r.title) ? 'mergen' : 'ai'));
        return ch.toLowerCase() === 'crypto' || ch.toLowerCase() === 'markets';
      });
    }
    if (f === 'mergen') {
      return gallery.rows.filter(function (r) {
        var ch = r.channel || (r.title && /crypto|btc|eth|market|xrp|solana|fed|faiz|borsa/i.test(r.title) ? 'crypto' : (r.title && /mergen|pc|desktop|bilgisayar|ajan|agent/i.test(r.title) ? 'mergen' : 'ai'));
        return ch.toLowerCase() === 'mergen';
      });
    }
    return gallery.rows;
  }
  function setupGalTabs() {
    var tabs = $('hxGalTabs'); if (!tabs || tabs.__init) return;
    tabs.__init = true;
    tabs.querySelectorAll('button[data-filter]').forEach(function (btn) {
      btn.onclick = function () {
        var f = btn.getAttribute('data-filter');
        gallery.filter = f;
        tabs.querySelectorAll('button[data-filter]').forEach(function (b) { b.classList.toggle('on', b === btn); });
        var g = $('hxGallery'); if (g) g.innerHTML = '';
        gallery.shown = 0;
        renderGalleryPage();
        var list = activeGalleryRows();
        if (list.length) selectVideo(String(list[0].id));
      };
    });
  }
  function renderGalleryPage() {
    var g = $('hxGallery'); if (!g) return; var foot = $('hxGalFoot'); if (foot) foot.parentNode.removeChild(foot);
    var list = activeGalleryRows();
    if (!list.length) {
      g.innerHTML = '<div class="hx-empty" style="grid-column:1/-1;min-height:200px;display:grid;place-items:center;color:var(--hx-neutral);font-size:13px">' + esc(T('Bu filtrede video bulunamadı')) + '</div>';
      return;
    }
    var next = list.slice(gallery.shown, gallery.shown + PAGE);
    g.insertAdjacentHTML('beforeend', next.map(tileHtml).join('')); gallery.shown += next.length;
    g.querySelectorAll('button[data-id]').forEach(function (b) {
      b.onclick = function () { selectVideo(b.getAttribute('data-id')); };
      var vid = b.querySelector('video.hx-tile-vid');
      if (vid && !b._vidHover) {
        b._vidHover = true;
        var p = null;
        b.addEventListener('mouseenter', function () {
          if (!vid.src && vid.dataset.src) vid.src = vid.dataset.src;
          p = vid.play();
          if (p) p.then(function () { vid.classList.add('is-playing'); }).catch(function () {});
        });
        b.addEventListener('mouseleave', function () {
          if (p) {
            p.then(function () { vid.pause(); vid.currentTime = 0; vid.classList.remove('is-playing'); }).catch(function () {});
          } else {
            vid.pause(); vid.currentTime = 0; vid.classList.remove('is-playing');
          }
        });
      }
    });
    var cur = $('hxVid') && $('hxVid').getAttribute('data-id'); if (cur) markSelected(cur);
    var total = list.length;
    g.insertAdjacentHTML('beforeend', '<div class="hx-galfoot" id="hxGalFoot"><small>' + esc(T('Showing ' + gallery.shown + ' of ' + total)) + (gallery.failed && gallery.filter === 'all' ? ' · ' + gallery.failed + ' failed renders (no video file)' : '') + '</small>' +
      (gallery.shown < total ? '<button type="button" class="hx-btn" id="hxMoreVid">' + esc(T('Load more')) + '</button>' : '') + '</div>');
    var mb = $('hxMoreVid');
    if (mb) {
      mb.onclick = renderGalleryPage;
      if (galObs) galObs.disconnect();
      if (window.IntersectionObserver) { galObs = new IntersectionObserver(function (en) { if (en.some(function (x) { return x.isIntersecting; })) { galObs.disconnect(); renderGalleryPage(); } }, { root: g, rootMargin: '120px' }); galObs.observe(mb); }
    }
  }
  // Stabilizasyon: Trend Radar / video erteleme DURUMU (yalniz gozlem; eylem dugmesi yok). Salt-okunur GET.
  var PREFLIGHT_REASON = { CONTENT_NARRATION_PROVIDER_REQUIRED: 'Narration provider required', CONTENT_VIDEO_PIPELINE_POLICY_BLOCKED: 'Video pipeline blocked by policy', CONTENT_KILL_SWITCH_ACTIVE: 'Paused: kill switch is on', CONTENT_BUDGET_UNCERTAIN: 'Paused: no explicit cost budget', CONTENT_BUDGET_BLOCKED: 'Paused: cost budget exhausted' };
  function studioStatusHtml(s) {
    if (!s || !s.trendRadar || !s.video) return '';
    var tr = s.trendRadar, v = s.video, parts = [];
    parts.push(esc(T(!tr.enabled ? 'Trend Radar off' : tr.killSwitch ? 'Trend Radar paused (kill switch)' : 'Trend Radar active')));
    if (v.decision !== 'allowed') {
      parts.push(esc(T('Video generation deferred')));
      parts.push(esc(T(PREFLIGHT_REASON[v.reasonCode] || 'Deferred by policy')));
      parts.push(esc(T('No storyboard, render, or publish attempt was made')));
    }
    parts.push(esc(T('Deferred candidates')) + ': ' + Number((s.deferred && s.deferred.total) || 0));
    return parts.join(' · ');
  }
  function loadStudioStatus() {
    var el = $('hxStudioStatus'); if (!el) return;
    getJSON('/api/content-preflight/status').then(function (s) { var h = studioStatusHtml(s); el.innerHTML = h; el.hidden = !h; }).catch(function () { el.hidden = true; });
  }
  function openStudio(selectId) {
    var ov = $('hxStudio'); studioReturn = q('section[aria-label="Video studio"]');
    ov.hidden = false; document.body.style.overflow = 'hidden';
    trap(ov, closeStudio, studioReturn); loadStudioStatus();
    var g = $('hxGallery'); g.innerHTML = ''; gallery = { rows: [], shown: 0, failed: 0, source: '', filter: 'playable' };
    Promise.all([getJSON('/api/content').catch(function () { return null; }), getJSON('/api/studio').catch(function () { return null; })]).then(function (r) {
      var content = r[0], studio = r[1]; if (studio) model.studio = studio;
      if (Array.isArray(content)) { var gr = galleryRows(content, studio); gallery.rows = gr.rows; gallery.failed = gr.failed; gallery.source = 'content'; }
      else if (studio && studio.recent) { gallery.rows = studio.recent.slice(); gallery.source = 'studio'; }
      if (!gallery.rows.length) { g.innerHTML = '<div class="hx-note">' + esc(T(content || studio ? 'No videos yet' : 'Unavailable')) + '</div>'; showPreviewEmpty(); return; }
      var playableCount = gallery.rows.filter(function (x) { return x.status === 'ready' || x.status === 'published' || x.status === 'done' || x.status === 'rendered' || !!x.video_url; }).length;
      if ($('hxCntPlayable')) $('hxCntPlayable').textContent = playableCount;
      if ($('hxCntAll')) $('hxCntAll').textContent = gallery.rows.length;
      var tabs = $('hxGalTabs');
      if (tabs) {
        tabs.querySelectorAll('button[data-filter]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-filter') === 'playable'); });
      }
      setupGalTabs();
      renderGalleryPage();
      var activeList = activeGalleryRows();
      var first = selectId || (activeList[0] && activeList[0].id) || gallery.rows[0].id;
      selectVideo(String(first));
    });
  }
  function showPreviewEmpty() { $('hxPreview').innerHTML = '<div class="hx-empty">' + esc(T('Preview unavailable — record retained for review')) + '</div>'; }
  function markSelected(id) { document.querySelectorAll('#hxGallery button[data-id]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-id') === String(id))); }); }
  function selectVideo(id) {
    markSelected(id);
    var row = gallery.rows.filter(function (r) { return String(r.id) === String(id); })[0];
    var pv = $('hxPreview'); var st = row ? S.contentStatus(row.status) : null;
    var isDone = row && (row.status === 'ready' || row.status === 'published' || row.status === 'done' || row.status === 'rendered');
    pv.innerHTML = (row ? '<div class="hx-pvhead"><span title="' + esc(row.title) + '">' + esc(row.title) + '</span><span class="hx-st ' + st.tone + '">' + esc(st.icon) + ' ' + esc(T(S.contentStatusLabel(row.status))) + '</span></div>' : '') +
      '<video id="hxVid" playsinline muted preload="metadata" data-id="' + esc(id) + '"></video><div class="hx-ctl" role="group" aria-label="Video">' +
      iconBtn('hxPlay', 'play', 'Play') + iconBtn('hxMute', 'unmute', 'Unmute') + (document.fullscreenEnabled ? iconBtn('hxFull', 'full', 'Fullscreen') : '') +
      (isDone ? '<a class="hx-ibtn" id="hxDownload" href="/api/video/' + encodeURIComponent(id) + '/file" download="' + esc((row.title || 'video').replace(/[^a-zA-Z0-9_-]/g, '_')) + '.mp4" title="' + esc(T('Download')) + '" aria-label="' + esc(T('Download')) + '">' + svgIcon('download') + '</a>' : '') +
      iconBtn('hxClose2', 'close', 'Close') + '</div>';
    var v = $('hxVid'); v.muted = true; v.defaultMuted = true;
    v.onerror = function () { showPreviewEmpty(); };
    v.src = '/api/video/' + encodeURIComponent(id) + '/file'; // yalnizca yerel, izinli uc nokta
    var sync = function () { setIconBtn($('hxPlay'), v.paused ? 'play' : 'pause', v.paused ? 'Play' : 'Pause'); setIconBtn($('hxMute'), v.muted ? 'unmute' : 'mute', v.muted ? 'Unmute' : 'Mute'); };
    v.onplay = v.onpause = v.onvolumechange = sync;
    $('hxPlay').onclick = function () { if (v.paused) v.play().catch(function () {}); else v.pause(); };
    $('hxMute').onclick = function () { v.muted = !v.muted; };
    if ($('hxFull')) $('hxFull').onclick = function () { if (v.requestFullscreen) v.requestFullscreen().catch(function () {}); };
    $('hxClose2').onclick = closeStudio;
    // Otomatik oynatma yalnizca kullanici paneli actiktan sonra, sessiz ve hareket tercihi "On" ise
    if (motion() === 'on') v.play().catch(function () {});
    sync();
  }
  function closeStudio() { if (galObs) galObs.disconnect(); var v = $('hxVid'); if (v) { v.pause(); v.removeAttribute('src'); v.load(); } $('hxStudio').hidden = true; document.body.style.overflow = ''; untrap($('hxStudio')); }
  function setupStudio() {
    var card = q('section[aria-label="Video studio"]'); if (!card) return;
    card.addEventListener('click', function (e) { if (e.target.closest('button,a') && !e.target.closest('#stThumbs [data-v]')) return; var b = e.target.closest('#stThumbs [data-v]'); e.preventDefault(); e.stopPropagation(); openStudio(b ? b.getAttribute('data-v') : null); }, true);
    card.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target === card) { e.preventDefault(); openStudio(); } });
    $('hxStudioClose').onclick = closeStudio;
    $('hxStudio').addEventListener('click', function (e) { if (e.target === $('hxStudio')) closeStudio(); });
  }

  // ---------------- Onay kuyrugu (sohbeti kapatmadan) ----------------
  function placeApprovals() {
    var pop = $('hxApprovals'), qb = $('topApprBtn') || $('qBtn'); if (!qb) return; var r = qb.getBoundingClientRect(); var w = Math.min(380, innerWidth - 24);
    var up = (qb === $('topApprBtn')) || (!r.width && $('hx3MenuBtn')); if (up) r = (qb === $('topApprBtn') ? qb : ($('hx3MenuBtn') || qb)).getBoundingClientRect();
    var chat = $('chat'); var left = Math.min(Math.max(12, r.right - w), innerWidth - w - 12);
    if (chat && chat.classList.contains('open') && innerWidth > 1020) {
      // Sohbetin daha genis bos yanina, sohbete binmeyecek genislikte yerlestir
      var c = chat.getBoundingClientRect(); var rightSpace = innerWidth - c.right - 24, leftSpace = c.left - 24;
      var useRight = rightSpace >= leftSpace; w = Math.max(240, Math.min(380, useRight ? rightSpace : leftSpace));
      left = useRight ? c.right + 12 : c.left - 12 - w;
    }
    pop.style.left = Math.round(left) + 'px'; pop.style.top = up ? Math.round(r.bottom + 8) + 'px' : ''; pop.style.bottom = up ? 'auto' : Math.round(innerHeight - r.top + 8) + 'px'; pop.style.width = w + 'px';
  }
  function renderApprovals(msg) {
    var pop = $('hxApprovals'); var rows = model.pendingRows;
    // Toplu onay/red (approval-bulk/1): 2+ ayni tur; kural ve render gunluk hakki sunucuda; onay penceresi ister
    var bulk = ((model.bulk && model.bulk.groups) || []).filter(function (g) { return g.count > 1; }).map(function (g) { var k = g.cap == null ? g.count : Math.min(g.cap, g.count);
      return '<div class="hx-ap"><b>' + esc(g.tool) + ' × ' + esc(g.count) + '</b><div class="hx-row">' + (g.batchApprove && k > 0 ? '<button type="button" class="hx-btn ok" data-bulk="approve" data-tool="' + esc(g.tool) + '" data-n="' + k + '">' + esc(T('Approve all')) + ' (' + k + ')</button>' : '') +
        '<button type="button" class="hx-btn no" data-bulk="reject" data-tool="' + esc(g.tool) + '" data-n="' + esc(g.count) + '">' + esc(T('Reject all')) + '</button></div>' + (!g.batchApprove ? '<small class="hx-note">' + esc(T('These are approved one by one.')) + '</small>' : g.cap != null && g.cap < g.count ? '<small class="hx-note">' + esc(g.cap + ' / ' + g.count) + '</small>' : '') + '</div>'; }).join('');
    pop.innerHTML = '<h3>' + esc(T('APPROVAL QUEUE')) + ' · ' + rows.length + '</h3>' + (msg ? '<div class="hx-note" role="status">' + esc(msg) + '</div>' : '') + bulk +
      (rows.length ? rows.slice(0, 20).map(function (a) {
        return '<div class="hx-ap"><b>#' + esc(a.id) + ' · ' + esc(a.tool) + '</b><p>' + esc(String(a.reason || '').slice(0, 160)) + '</p><small class="hx-note">' + esc(String(a.ts || '').slice(0, 16)) + ' · ' + esc(a.channel || '') + '</small>' +
          '<div class="hx-row"><button type="button" class="hx-btn ok" data-a="approve" data-id="' + esc(a.id) + '">' + esc(T('Approve')) + '</button><button type="button" class="hx-btn no" data-a="reject" data-id="' + esc(a.id) + '">' + esc(T('Reject')) + '</button></div></div>';
      }).join('') : '<div class="hx-note">' + esc(T('No action needed')) + '</div>') +
      '<div class="hx-note">' + esc(T('Risky actions always go through the Approval Queue.')) + '</div>';
    pop.querySelectorAll('button[data-bulk]').forEach(function (b) {
      b.onclick = function () { var a = b.getAttribute('data-bulk'), n = b.getAttribute('data-n');
        var ask = window.MergenDialog ? window.MergenDialog.confirm(a === 'approve' ? n + ' × ' + T('Approve') + '?' : n + ' × ' + T('Reject') + '?', { danger: a === 'approve' }) : Promise.resolve(false);
        ask.then(function (ok) { if (!ok) return; b.disabled = true;
          fetch('/api/approvals/bulk', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tool: b.getAttribute('data-tool'), action: a }) })
            .then(function (r) { return r.json().catch(function () { return {}; }); })
            .then(function (r) { toggleApprovals(true); setTimeout(function () { renderApprovals(r.message || r.reasonCode || ''); placeApprovals(); }, 400); pollState(); })
            .catch(function () { b.disabled = false; }); }); };
    });
    pop.querySelectorAll('button[data-a]').forEach(function (b) {
      b.onclick = function () {
        var inputWasFocused = $('chat') && $('chat').classList.contains('open');
        b.disabled = true;
        fetch('/api/approvals/' + encodeURIComponent(b.getAttribute('data-id')) + '/' + b.getAttribute('data-a'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
          .then(function (r) { return r.json().catch(function () { return {}; }); })
          .then(function (r) {
            pollState();
            renderApprovals('#' + b.getAttribute('data-id') + ' → ' + (r.status || '?'));
            placeApprovals();
            if (inputWasFocused && $('input')) $('input').focus();
            if (r && r.result) {
              var u = (typeof r.result === 'object' && r.result.url) ? r.result.url : (typeof r.result === 'string' && /^https?:\/\//i.test(r.result) ? r.result : null);
              if (u && window.openInHudBrowser) window.openInHudBrowser(u, 'Platform Bağlantısı');
            }
          })
          .catch(function () { b.disabled = false; });
      };
    });
  }
  function toggleApprovals(force) {
    var pop = $('hxApprovals'); var open = force != null ? force : pop.hidden;
    if (!open) { pop.hidden = true; return; }
    renderApprovals(); pop.hidden = false; placeApprovals();
    getJSON('/api/approvals').then(function (rows) { model.pendingRows = rows.filter(function (a) { return a.status === 'pending'; }); model.pending = model.pendingRows.length; renderApprovals(); placeApprovals(); renderHealth(); }).catch(function () {});
    getJSON('/api/approvals/bulk').then(function (g) { model.bulk = g; if (!pop.hidden) { renderApprovals(); placeApprovals(); } }).catch(function () {});
  }

  // ---------------- Bildirimler: yalnizca istemci tarafi (Notification API + HUD toast). Sunucu push modulu cagrilmaz. ----------------
  function perm() { return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission; }
  var notifLog = [], notifUnread = 0;
  function notify(ev, data) {
    var n = P.notifiable(ev, data); if (!n) return;
    notifLog.unshift({ title: n.title, body: n.body, at: Date.now() }); notifLog = notifLog.slice(0, 8); notifUnread++; renderBell();
    var state = P.notifyState(prefs, perm());
    if (state === 'on') { try { var x = new Notification(n.title, { body: n.body, tag: 'mergen-' + ev, silent: false }); x.onclick = function () { window.focus(); x.close(); }; } catch (e) { hudToast(n.title + ' — ' + n.body); } }
    else hudToast(n.title + ' — ' + n.body);
    if (!$('hxNotify').hidden) renderNotify();
  }
  function renderBell() {
    var b = $('pushBtn'); if (!b) return; var badge = b.querySelector('.hx-badge');
    if (notifUnread > 0) { if (!badge) { badge = document.createElement('b'); badge.className = 'hx-badge'; b.appendChild(badge); } badge.textContent = notifUnread > 9 ? '9+' : String(notifUnread); b.setAttribute('aria-label', T('Notifications') + ' (' + notifUnread + ')'); }
    else { if (badge) badge.parentNode.removeChild(badge); b.setAttribute('aria-label', T('Notifications')); }
  }
  function notifStatusLabel(st) { return st === 'unsupported' ? 'Browser notifications unavailable' : st === 'blocked' ? 'Blocked by browser' : st === 'on' ? 'Enabled' : 'Not enabled'; }
  function renderNotify() {
    var box = $('hxNotify'); var p = perm(); var st = P.notifyState(prefs, p);
    var action = '';
    if (st === 'on') action = '<button type="button" class="hx-btn" id="hxNotifOff">' + esc(T('Turn off')) + '</button>';
    else if (st !== 'unsupported' && st !== 'blocked') {
      if (p === 'granted' || P.canAskPermission(prefs, p)) action = '<button type="button" class="hx-btn ok" id="hxNotifOn">' + esc(T('Enable browser notifications')) + '</button>';
      else action = '<div class="hx-note">' + esc(T('Permission prompt was dismissed — allow notifications in the browser site settings.')) + '</div>';
    }
    box.innerHTML = '<h3>' + esc(T('Notifications')) + '</h3><div class="hx-row"><label>' + esc(T('Notifications')) + '</label><span class="hx-st ' + (st === 'on' ? 'teal' : st === 'blocked' ? 'amber' : 'neutral') + '" id="hxNotifState">' + esc(T(notifStatusLabel(st))) + '</span></div>' + action +
      '<div class="hx-note">' + esc(T('HUD toasts are always available.')) + '</div>' +
      (notifLog.length ? '<div class="hx-nlog">' + notifLog.map(function (n) { return '<div><b>' + esc(n.title) + '</b><small>' + esc(new Date(n.at).toLocaleTimeString()) + '</small><p>' + esc(n.body) + '</p></div>'; }).join('') + '</div>' : '');
    var on = $('hxNotifOn'); if (on) on.onclick = function () { enableNotifications(); };
    var off = $('hxNotifOff'); if (off) off.onclick = function () { setPref('notify', 'off'); renderNotify(); };
  }
  // Izin YALNIZCA bu fonksiyondan ve yalnizca kullanici butona bastiginda istenir
  function enableNotifications() {
    var p = perm(); if (p === 'unsupported' || p === 'denied') { renderNotify(); renderSettings(); return; }
    if (p === 'granted') { setPref('notify', 'on'); renderNotify(); renderSettings(); return; }
    if (!P.canAskPermission(prefs, p)) { renderNotify(); renderSettings(); return; }
    setPref('notifyAsked', true);
    Notification.requestPermission().then(function (res) { if (res === 'granted') setPref('notify', 'on'); renderNotify(); renderSettings(); });
  }
  var toastT = null;
  function hudToast(msg, targetUrl) {
    var t = $('hxToast'); if (!t) return;
    t.textContent = msg; t.hidden = false; t.style.cursor = 'pointer';
    t.onclick = function () {
      var navTo = function (u) { if (window.openSheet) window.openSheet(u, ''); else openPage(u); };
      if (targetUrl) { if (targetUrl.startsWith('#') || targetUrl === '/studio') { openStudio(); } else { navTo(targetUrl); } return; }
      var m = String(msg).match(/video\s*#?(\d+)/i) || String(msg).match(/#(\d+)\s*video/i);
      if (m) { openStudio(m[1]); return; }
      if (/workflow|otomasyon|zamanlanm/i.test(String(msg))) { navTo('/operator'); return; }
      if (/onay|approval/i.test(String(msg))) { navTo('/approvals'); return; }
    };
    clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 5000);
  }

  // ---------------- Ayarlar ----------------
  function opt(v, label, cur) { return '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(label) + '</option>'; }
  function renderSettings() {
    var s = $('hxSettings'); var st = P.notifyState(prefs, perm()), more = s.querySelector('details.hx-settings-more'), moreOpen = more && more.open;
    s.innerHTML = '<h3>' + esc(T('Settings')) + '</h3>' +
      '<div class="hx-row"><label for="hxLang">' + esc(T('Language')) + '</label><select id="hxLang">' + P.LANGS.map(function (l) { return opt(l, I.NAMES[l], prefs.lang); }).join('') + '</select></div>' +
      '<div class="hx-row"><label for="hxMotion">' + esc(T('Motion')) + '</label><select id="hxMotion">' + opt('on', T('On'), motion()) + opt('reduced', T('Reduced'), motion()) + opt('off', T('Off'), motion()) + '</select></div>' +
      '<div class="hx-row"><label for="hxDensity">' + esc(T('Density')) + '</label><select id="hxDensity">' + opt('calm', T('Calm'), prefs.density) + opt('standard', T('Standard'), prefs.density) + opt('dense', T('Dense'), prefs.density) + '</select></div>' +
      '<div class="hx-row" id="hxNotifRow"><label>' + esc(T('Notifications')) + '</label>' +
        (st === 'unsupported' ? '<span class="hx-note">' + esc(T('Unavailable')) + '</span>' : st === 'blocked' ? '<span class="hx-note">' + esc(T('Notifications are blocked in this browser')) + '</span>' :
          st === 'on' ? '<button type="button" class="hx-btn" id="hxNotif">' + esc(T('Disable notifications')) + '</button>' : '<button type="button" class="hx-btn" id="hxNotif">' + esc(T('Enable notifications')) + '</button>') + '</div>' +
      '<details class="hx-settings-more"' + (moreOpen ? ' open' : '') + '><summary>' + esc(T('More settings')) + '</summary>' +
        '<div class="hx-settings-more-body"><div class="hx-row"><label for="hxDevT">' + esc(T('Developer View')) + '</label><button type="button" class="hx-btn" id="hxDevT" aria-pressed="' + (prefs.devView ? 'true' : 'false') + '">' + esc(T(prefs.devView ? 'On' : 'Off')) + '</button></div>' +
        '<div id="hxVoiceRepliesRow"></div><div id="hxVoiceRow"></div></div></details>' +
      '<div class="hx-note">' + esc(T(P.DISPLAY_ONLY)) + '</div>';
    // Faz 1A: yalniz onizleme hazirligi; normal modda devre disi ve aciklamali (gercek sentez/ag yok)
    // Voice replies: oturumluk anahtar (varsayilan kapali). Ornek index.html tarafindan olusturulur; yoksa satir cizilmez.
    if (window.MergenVoiceReplies && typeof window.VR === 'function' && window.VR()) window.MergenVoiceReplies.render($('hxVoiceRepliesRow'), { T: T, esc: esc, replies: window.VR(), lang: prefs.lang || 'en' });
    if (window.MergenVoicePreview) window.MergenVoicePreview.render($('hxVoiceRow'), { T: T, esc: esc });
    $('hxLang').onchange = function () {
      try { if (I && typeof I.setUserLang === 'function') I.setUserLang(this.value); } catch (e) {}
      setPref('lang', this.value);
      renderSettings();
    };
    $('hxMotion').onchange = function () { setPref('motion', this.value); renderSettings(); };
    $('hxDensity').onchange = function () { setPref('density', this.value); renderSettings(); };
    $('hxDevT').onclick = function () { setPref('devView', !prefs.devView); renderSettings(); };
    var nb = $('hxNotif'); if (nb) nb.onclick = function () { if (st === 'on') { setPref('notify', 'off'); renderSettings(); } else enableNotifications(); };
  }
  function togglePop(id, btn, force) {
    var p = $(id); var open = force != null ? force : p.hidden;
    ['hxSettings', 'hxNotify'].forEach(function (x) { if (x !== id && $(x)) $(x).hidden = true; });
    if (!open) { p.hidden = true; return; }
    if (id === 'hxSettings') renderSettings();
    if (id === 'hxNotify') { notifUnread = 0; renderBell(); renderNotify(); }
    p.hidden = false; var r = btn.getBoundingClientRect(); var w = p.offsetWidth || 300;
    p.style.top = Math.round(r.bottom + 8) + 'px'; p.style.left = Math.round(Math.min(Math.max(12, r.right - w), innerWidth - w - 12)) + 'px';
    var f = p.querySelector('select,button,a'); f && f.focus();
  }

  // ---------------- Gorunum modlari + sistem etkinligi (yalnizca gosterim) ----------------
  function renderModes() {
    var box = $('hxModes'); if (!box) return;
    var cpu = model.telemetry && Date.now() - model.telemetry.at < 15000 ? model.telemetry.cpu : null;
    var act = cpu == null ? T('Unavailable') : cpu > 80 ? 'High load' : cpu > 50 ? 'Medium' : 'Normal';
    box.innerHTML = '<span class="hx-act">' + esc(T('HUD View')) + '</span><div class="hx-seg" role="radiogroup" aria-label="' + esc(T('HUD View')) + '">' +
      ['normal', 'focus', 'quiet', 'review', 'developer'].map(function (v) { var on = prefs.view === v; return '<button type="button" role="radio" aria-checked="' + on + '" tabindex="' + (on ? 0 : -1) + '" data-v="' + v + '" title="' + esc(P.VIEW_HELP[v]) + '">' + esc(T(v.charAt(0).toUpperCase() + v.slice(1))) + '</button>'; }).join('') +
      '</div><span class="hx-act">' + esc(T('Theme')) + '</span><div class="hx-seg" role="radiogroup" aria-label="' + esc(T('Theme')) + '">' +
      ['dark', 'light', 'system'].map(function (v) { var on = prefs.theme === v; return '<button type="button" role="radio" aria-checked="' + on + '" tabindex="' + (on ? 0 : -1) + '" data-t="' + v + '" title="' + esc(T(P.THEME_HELP[v])) + '">' + esc(T(v.charAt(0).toUpperCase() + v.slice(1))) + '</button>'; }).join('') +
      '</div><span class="hx-act" title="CPU · Mergen hardware monitor">' + esc(T('System Activity')) + ': ' + esc(act) + '</span><small>' + esc(T(P.DISPLAY_ONLY)) + '</small>';
    var tag = $('hxViewTag'); if (tag) { tag.hidden = prefs.view === 'normal'; tag.textContent = T('VIEW · ' + prefs.view.toUpperCase()); }
    var tb = box.querySelectorAll('button[data-t]');
    tb.forEach(function (b, i) {
      b.onclick = function () { setPref('theme', b.getAttribute('data-t')); var nb = $('hxModes').querySelector('[data-t="' + b.getAttribute('data-t') + '"]'); nb && nb.focus(); };
      b.onkeydown = function (e) { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); tb[(i + (e.key === 'ArrowRight' ? 1 : tb.length - 1)) % tb.length].click(); } };
    });
    var btns = box.querySelectorAll('button[data-v]');
    btns.forEach(function (b, i) {
      b.onclick = function () { setPref('view', b.getAttribute('data-v')); var nb = $('hxModes').querySelector('[data-v="' + b.getAttribute('data-v') + '"]'); nb && nb.focus(); };
      b.onkeydown = function (e) { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); var n = btns[(i + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length]; n.click(); } };
    });
  }

  // ---------------- Developer Pro gorunumu (manuel; yalnizca dogrulanabilir repo metadatasi, GET /api/devops/repo) ----------------
  var devT = null;
  function devRow(k, v, tone) { return '<div class="hx-dr"><span>' + esc(T(k)) + '</span><b class="' + (tone || '') + '">' + esc(v) + '</b></div>'; }
  function devPanelHtml(r) {
    if (!r || !r.git) return '<h3>' + esc(T('Developer Telemetry')) + '</h3><div class="hx-note">' + esc(T('Developer metadata unavailable')) + '</div>';
    var g = r.git, t = r.tests || {}, sc = r.secrets || {}; var dirty = Number(g.uncommitted) > 0;
    var tests = t.tests != null ? t.pass + '/' + t.tests + (t.fail ? ' · ' + t.fail + ' failed' : '') : T('Unavailable');
    return '<h3>' + esc(T('Developer Telemetry')) + '</h3>' + devRow('Branch', g.branch || T('Unavailable')) + devRow('Working tree', T(dirty ? 'dirty' : 'clean'), dirty ? 'amber' : 'teal') +
      devRow('Changed files', String(g.uncommitted == null ? '—' : g.uncommitted)) + devRow('Last test', tests, t.fail ? 'crimson' : t.tests != null ? 'teal' : '') +
      devRow('Secret scan', sc.repo != null ? sc.repo + ' / ' + sc.scanned : T('Unavailable'), sc.repo ? 'crimson' : sc.repo === 0 ? 'teal' : '') +
      devRow('Last commit', (g.head || '—') + ' · ' + String(g.subject || '').slice(0, 44)) + '<div class="hx-note">' + esc(T('No live coding signal — repository status only.')) + '</div>';
  }
  function placeDev() {
    var panel = $('hxDevPanel'); if (!panel || panel.hidden) return; var b = q('.bottom'), st = q('.stage'), tk = q('.ticker'); if (!b || !st) return;
    var bb = layoutBox(b); var free = bb.left - 24; var tb = tk && getComputedStyle(tk).display !== 'none' ? tk.offsetHeight : 0;
    var maxH = innerHeight - tb - 10 - layoutBox(st).bottom - 6;
    var hide = innerWidth <= 1020 || free < 170 || maxH < 90; panel.classList.toggle("hx-compact", free < 240); panel.classList.toggle('hx-hide', hide); if (hide) return;
    panel.style.left = '12px'; panel.style.width = Math.min(330, free) + 'px'; panel.style.bottom = (tb + 10) + 'px'; panel.style.maxHeight = maxH + 'px';
  }
  function renderDev() {
    var line = $('hxDevLine'), pill = $('hxDevPill'), panel = $('hxDevPanel'); if (!line || !pill || !panel) return;
    var on = prefs.devView === true; pill.hidden = !on; line.hidden = !on; panel.hidden = !on; clearTimeout(devT);
    if (!on) return;
    line.textContent = T('DEV PRO VIEW') + ' · ' + T('No live coding signal — repository status only.');
    if (!panel.innerHTML) panel.innerHTML = '<h3>' + esc(T('Developer Telemetry')) + '</h3><div class="hx-note">…</div>';
    placeDev();
    getJSON('/api/devops/repo').then(function (r) { panel.innerHTML = devPanelHtml(r); placeDev(); })
      .catch(function () { panel.innerHTML = devPanelHtml(null); placeDev(); });
    devT = setTimeout(renderDev, 120000);
  }

  // ---------------- Developer gorunumu: uc bolme (konusma, depo, cikti) + kod algilaninca otomatik gecis ----------------
  // YALNIZ GORUNUM: hicbir araci calistirmaz, izin vermez, onay atlamaz. Veriler mevcut olay akisindan ve salt-okunur uclardan gelir.
  var deck = { chat: [], log: [], cbs: [], repo: undefined, prev: 'normal', auto: false, suppressUntil: 0, t: null, loaded: false, live: null, follow: true, lt: null };
  // K4(b): canli akis seridi (yalniz gorunum): kaynak, sure, satir sayisi; "en alta" ve Durdur yalniz mevcut Durdur dugmesine basar
  function liveSet(kind, label) {
    clearInterval(deck.lt); deck.lt = null;
    if (kind) { deck.live = { kind: kind, label: label, t0: Date.now(), lines: 0 }; deck.follow = true; deck.lt = setInterval(livePaint, 1000);
      var dt = q('#hxDevDeck [data-dt="diff"]'); if (dt && dt.getAttribute('aria-selected') === 'true') devTab('out', false); }
    else deck.live = null;
    livePaint();
  }
  function livePaint() {
    var el = $('hxDevLive'); if (!el) return; var v = deck.live; el.hidden = !v && deck.follow; if (el.hidden) { el.innerHTML = ''; return; }
    var s = v ? Math.round((Date.now() - v.t0) / 1000) : 0;
    el.innerHTML = (v ? '<i class="hx-livedot" aria-hidden="true"></i><b>' + esc(v.label) + '</b><span>' + esc(T('Live output')) + ' · ' + Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2) + ' · ' + v.lines + ' ' + esc(T('output lines')) + '</span>' : '') +
      (deck.follow ? '' : '<button type="button" data-live="end">↓ ' + esc(T('Jump to latest')) + '</button>') + (v ? '<button type="button" data-live="stop">■ ' + esc(T('Stop the run')) + '</button>' : '');
    el.querySelectorAll('[data-live]').forEach(function (b) { b.onclick = function () {
      if (b.getAttribute('data-live') === 'stop') { ccBtn('hxCcStop'); return; }
      deck.follow = true; var l = q('#hxDevDeck [data-pane="log"] .hx-devbody'); if (l) l.scrollTop = l.scrollHeight; livePaint(); }; });
  }
  function deckPush(list, item, max) { list.push(item); if (list.length > max) list.splice(0, list.length - max); }
  function deckEvent(ev, data) {
    data = data || {};
    if (ev === 'chat:message' && (!data.channel || data.channel === 'hud' || data.channel === 'telegram')) { deckPush(deck.chat, { role: data.role === 'user' ? 'user' : 'ai', text: String(data.content || '').slice(0, 4000) }, 40); if (data.role === 'user' && P.codeSignal(data.content)) deckAuto(); deckPaint('chat'); }
    else if (ev === 'system:log') { var m = String(data.message || ''); deckPush(deck.log, { text: m.slice(0, 600), err: false }, 200); if (P.toolSignal(m)) deckAuto(); deckPaint('log'); }
    else if (ev === 'system:error') { deckPush(deck.log, { text: String(data.message || '').slice(0, 600), err: true }, 200); deckPaint('log'); }
    else if (ev === 'mergen-code:event') ccEvent(data);
  }
  function deckAuto() {
    if (prefs.devAuto !== true || prefs.view === 'developer' || Date.now() < deck.suppressUntil || innerWidth <= 1020) return;
    deck.prev = prefs.view; deck.auto = true; setPref('view', 'developer'); hudToast(T('Switched to Developer view (code detected). Display only.'));
  }
  // Developer dugmesi (kullanici karari 2026-10-25): her gorunumde ust kosede, menunun yaninda; kod sayfasinin yesiliyle. Yalniz gorunum gecisi.
  function devBtn() {
    var corner = q('.hx-top .corner'); if (!corner) return; var dv = $('hx3Dev');
    if (!dv) { dv = mk('button', 'hx3Dev', 'cbtn hx3-dev'); dv.innerHTML = '<span aria-hidden="true">&lt;/&gt;</span>'; dv.setAttribute('aria-label', T('Developer view')); dv.title = T('Developer view');
      dv.onclick = function (e) { e.stopPropagation(); if (prefs.view === 'developer') deckLeave(); else { deck.prev = prefs.view; deck.auto = false; setPref('view', 'developer'); } }; }
    var m = $('hx3MenuBtn'); if (m && m.parentNode === corner) { if (dv.nextSibling !== m) corner.insertBefore(dv, m); } else if (dv.parentNode !== corner) corner.appendChild(dv);
    dv.setAttribute('aria-pressed', String(prefs.view === 'developer'));
    dv.hidden = (prefs.view !== 'developer');
  }
  function deckLeave() { deck.suppressUntil = Date.now() + 10 * 60 * 1000; deck.auto = false; setPref('view', deck.prev && deck.prev !== 'developer' ? deck.prev : 'normal'); }
  function deckPaint(which) {
    if (prefs.view !== 'developer') return; var box = $('hxDevDeck'); if (!box || box.hidden) return;
    if (!which || which === 'chat') { var c = box.querySelector('[data-pane="chat"] .hx-devbody'); if (c) { deck.cbs = []; c.onclick = deckBodyClick; c.innerHTML = deck.chat.length ? deck.chat.map(function (m) { return '<div class="hx-devmsg ' + m.role + '"><b>' + esc(m.role === 'user' ? T('You') : m.role === 'ucc' ? T('You') + ' → Mergen Code' : m.role === 'cc' ? 'Mergen Code' : 'Mergen · ' + T('general question')) + '</b>' + deckBody(m) + '</div>'; }).join('') : '<div class="hx-note">' + esc(T('No messages yet.')) + '</div>'; c.scrollTop = c.scrollHeight; } }
    if (!which || which === 'log') { var l = box.querySelector('[data-pane="log"] .hx-devbody'); if (l) { l.innerHTML = deck.log.length ? deck.log.map(function (x) { return '<div class="hx-devline' + (x.err ? ' err' : '') + (x.src ? ' ' + x.src : '') + '">' + (x.ansi && window.MergenDiff && window.MergenDiff.ansi ? window.MergenDiff.ansi(x.ansi) : esc(x.text)) + '</div>'; }).join('') : '<div class="hx-note">' + esc(T('No output yet.')) + '</div>'; if (deck.follow) l.scrollTop = l.scrollHeight;
      l.onscroll = function () { var f = l.scrollHeight - l.scrollTop - l.clientHeight < 24; if (f !== deck.follow) { deck.follow = f; livePaint(); } }; } livePaint(); }
    if (!which || which === 'repo') { var r = box.querySelector('[data-pane="repo"] .hx-devbody'); if (r) { var files = deck.repo && deck.repo.git && Array.isArray(deck.repo.git.files) ? deck.repo.git.files.slice(0, 40) : [];
      r.innerHTML = (deck.repo === undefined ? '<div class="hx-note">…</div>' : devPanelHtml(deck.repo).replace(/<h3>[\s\S]*?<\/h3>/, '')) + (files.length ? '<div class="hx-devfiles">' + files.map(function (f) { return '<div class="hx-devline">' + esc(typeof f === 'string' ? f : ((f.status || '') + ' ' + (f.path || f.file || ''))) + '</div>'; }).join('') + '</div>' : ''); } }
  }
  // K8: mesajdaki ``` bloklari renkli (hud-diff.js highlight; cikti kacisli). "Kopyala" panoya yazar; dosya adi varsa "goster" Diff'te acar ya da @baglama ekler.
  function deckBody(m) {
    var D = window.MergenDiff, text = String(m.text == null ? '' : m.text); if (!D || text.indexOf('```') < 0) return '<pre>' + esc(m.text) + '</pre>';
    return D.blocks(text).map(function (b) { if (!b.code) return b.text.trim() ? '<pre>' + esc(b.text.replace(/^\n+|\n+$/g, '')) + '</pre>' : '';
      var i = deck.cbs.push(b.text.slice(0, 20000)) - 1, inDiff = b.path && cc.diff && cc.diff.files.some(function (f) { return f.path === b.path; });
      return '<div class="hx-cb"><div class="hx-cbh"><span>' + esc((b.lang || 'code').toUpperCase()) + (b.path ? ' · ' + esc(b.path) : '') + '</span><button type="button" data-cbcopy="' + i + '">' + esc(T('Copy code')) + '</button>' +
        (b.path ? '<button type="button" data-cbopen="' + esc(b.path) + '">' + esc(inDiff ? T('Show in Diff') : T('Add to context')) + '</button>' : '') + '</div><pre class="hx-cbc"><code>' + D.highlight(b.text.slice(0, 20000), b.lang) + '</code></pre></div>'; }).join('');
  }
  function deckBodyClick(e) {
    var c = e.target.closest && e.target.closest('[data-cbcopy],[data-cbopen]'); if (!c) return;
    if (c.hasAttribute('data-cbcopy')) { var code = deck.cbs[Number(c.getAttribute('data-cbcopy'))] || ''; var done = function (ok) { c.textContent = ok ? T('Code copied') : T('Copy failed'); setTimeout(function () { c.textContent = T('Copy code'); }, 1500); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(function () { done(true); }, function () { done(false); }); else done(false); return; }
    ccShowFile(c.getAttribute('data-cbopen'));
  }
  function deckRepo() { getJSON('/api/devops/repo').then(function (r) { deck.repo = r; deckPaint('repo'); ctxPaint(); ccTreePaint(); }).catch(function () { deck.repo = null; deckPaint('repo'); ctxPaint(); }); }
  // Kod modu K7: baglam cubugu (salt-okunur). Proje, dal, degisen dosya, model, ekip kipi, bugunku harcama, son test, durum; tiklayinca ilgili ayar
  // sayfasi ya da bolme. Acil durdurma her zaman gorunur ve HUD'un kendi dugmesine (gKill, onay penceresiyle) basar. Hicbir ayari degistirmez.
  function deckCost() { getJSON('/api/operator/cost').then(function (c) { deck.cost = Array.isArray(c) ? c.filter(function (x) { return x && x.scope === 'llm-daily'; })[0] || null : null; ctxPaint(); }).catch(function () { deck.cost = null; ctxPaint(); }); }
  function ctxState() { var s = typeof cc === 'object' && cc ? cc : {}, st = s.status || {}, lp = s.loop && s.loop.state;
    if (s.awaiting || lp === 'awaiting_run' || lp === 'awaiting_apply') return 'wait'; return s.running ? 'busy' : 'idle'; }
  function ctxPaint() {
    var bar = $('hxCtxBar'); if (!bar) return; var s = (typeof cc === 'object' && cc && cc.status) || null, r = deck.repo || null, g = (r && r.git) || {}, t = r && r.tests, c = deck.cost, team = s && s.team && s.team.enabled;
    var files = Array.isArray(g.files) ? g.files.length : (g.uncommitted || 0), st = ctxState(), ST = { idle: T('nothing running'), busy: T('thinking…'), wait: T('approval waiting') };
    var item = function (id, cls, text, title) { return '<button type="button" class="hx-ctx ' + cls + '" data-ctx="' + id + '" title="' + esc(title) + '">' + esc(text) + '</button>'; };
    bar.innerHTML = '<span class="hx-ctxbrand">MERGEN<i>::</i>' + (prefs.lang === 'tr' ? 'KOD' : 'CODE') + '</span>' +
      item('project', 'dd', (s && s.project) || '—', T('Project folder (Permissions → Mergen Code)')) +
      item('branch', 'mu', '⎇ ' + (g.branch || '—'), T('Branch and changed files (Repository pane)')) +
      item('branch', files ? 'chg' : 'mu', '◆ ' + files, T('Changed files')) +
      item('model', 'dd', (s && s.model) || '—', T('Language model (Models page)')) +
      item('team', 'mu opt', team ? T('team mode on') : T('team mode off'), T('Team mode: plan → change → review by another model (Permissions)')) +
      '<span class="hx-ctxgrow"></span>' +
      item('test', t && t.fail ? 'bad opt' : 'mu opt', t && t.tests ? T('last test') + ' ' + t.pass + '/' + t.tests : T('last test') + ' —', T('Last test run (Output pane)')) +
      item('cost', c && c.state && c.state !== 'ok' ? 'chg' : 'mu', c && typeof c.spendUSD === 'number' ? T('today') + ' $' + c.spendUSD.toFixed(2) : T('today') + ' —', T('Today\'s model spending (Spending limit)')) +
      '<span class="hx-ctxst ' + st + '" role="status"><i aria-hidden="true"></i>' + esc(ST[st]) + '</span>' +
      ($('gKill') ? '<button type="button" class="hx-ctxkill" data-ctx="kill" title="' + esc(T('Emergency stop (asks for confirmation)')) + '">■ ' + esc(T('STOP ALL')) + '</button>' : '');
    bar.querySelectorAll('[data-ctx]').forEach(function (b) { b.onclick = function () { ctxGo(b.getAttribute('data-ctx')); }; });
  }
  // K5: sag bolmede Cikti / Diff / Preview sekmesi (yalniz gorunum)
  function devTab(k, focus) {
    var pane = q('#hxDevDeck [data-pane="log"]'); if (!pane) return; var diff = k === 'diff', term = k === 'term', prev = k === 'prev', out = k === 'out';
    pane.querySelectorAll('[data-dt]').forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-dt') === k)); });
    var outEl = pane.querySelector('.hx-devbody'), df = pane.querySelector('.hx-devdiff'), tm = pane.querySelector('.hx-devterm'), pv = pane.querySelector('.hx-devprev');
    if (outEl) outEl.hidden = !out;
    if (df) df.hidden = !diff;
    if (tm) tm.hidden = !term;
    if (pv) pv.hidden = !prev;
    if (term) { termMount(tm); return; }
    if (focus !== false) { var f = prev ? pv : (diff ? df : outEl); if (f) f.focus(); }
  }
  // K4c: gomulu terminal ayri betikte (hud-terminal.js), ilk acilista yuklenir; bu katman terminale yazmaz
  function termMount(tm) {
    var go = function () { if (!window.MergenTerm) return; if (!tm.firstChild) window.MergenTerm.mount(tm, { T: T, esc: esc }); window.MergenTerm.shown(); };
    if (window.MergenTerm) return go();
    var s = document.createElement('script'); s.src = '/assets/hud-terminal.js'; s.onload = go; document.head.appendChild(s);
  }
  document.addEventListener('keydown', function (e) {
    if (!e.ctrlKey || e.altKey || e.metaKey || (e.key !== '`' && e.code !== 'Backquote') || prefs.view !== 'developer') return;
    var t = q('#hxDevDeck [data-dt="term"]'); if (!t) return; e.preventDefault(); devTab(t.getAttribute('aria-selected') === 'true' ? 'prev' : 'term');
  });
  document.addEventListener('keydown', function (e) {
    if (!e.altKey || e.ctrlKey || e.metaKey || (e.key !== 'd' && e.key !== 'D') || prefs.view !== 'developer') return;
    var t = q('#hxDevDeck [data-dt="diff"]'); if (!t) return; e.preventDefault(); devTab(t.getAttribute('aria-selected') === 'true' ? 'prev' : 'diff');
  });
  document.addEventListener('keydown', function (e) {
    if (!e.altKey || e.ctrlKey || e.metaKey || (e.key !== 'p' && e.key !== 'P') || prefs.view !== 'developer') return;
    var t = q('#hxDevDeck [data-dt="prev"]'); if (!t) return; e.preventDefault(); devTab(t.getAttribute('aria-selected') === 'true' ? 'out' : 'prev');
  });
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P') && prefs.view === 'developer') {
      e.preventDefault();
      openFuzzy();
    } else if (e.altKey && (e.key === 'z' || e.key === 'Z') && prefs.view === 'developer') {
      e.preventDefault();
      toggleZen();
    } else if (e.key === 'Escape' && $('hxFuzzyModal') && !$('hxFuzzyModal').hidden) {
      e.preventDefault();
      closeFuzzy();
    }
  });
  function ctxGo(id) {
    var pane = function (k) { var b = q('#hxDevDeck [data-pane="' + k + '"] .hx-devbody'); if (b) b.focus(); };
    if (id === 'kill') { var k = $('gKill'); if (k) k.click(); } else if (id === 'project' || id === 'team') openPage('/permissions');
    else if (id === 'model') openPage('/llm'); else if (id === 'cost') openPage('/llm#set-cost'); else if (id === 'branch') pane('repo'); else if (id === 'test') pane('log');
  }
  function renderDeck() {
    var box = $('hxDevDeck'); if (!box) return; var on = prefs.view === 'developer'; box.hidden = !on; clearTimeout(deck.t); if (!on) return;
    box.innerHTML = '<header class="hx-devhead"><b>' + esc(T('DEVELOPER')) + '</b><span class="hx-note">' + esc(T(deck.auto ? 'Opened automatically: code detected.' : 'Display only — does not run tools or change permissions.')) + '</span>' +
      '<label class="hx-devauto"><input type="checkbox" id="hxDevAuto"' + (prefs.devAuto === true ? ' checked' : '') + '> <span>' + esc(T('Auto-switch')) + '</span></label><button type="button" id="hxDevBack">' + esc(T('Back to ' + (deck.prev && deck.prev !== 'developer' ? deck.prev.charAt(0).toUpperCase() + deck.prev.slice(1) : 'Normal'))) + '</button></header>' +
      '<div class="hx-ctxbar" id="hxCtxBar" role="toolbar" aria-label="' + esc(T('Code context')) + '"></div>' +
      ['repo', 'log', 'chat'].map(function (k) {
        if (k === 'repo') {
          return '<div class="hx-devpane" data-pane="repo"><h3><span>' + esc(T('Repository')) + '</span><b class="hx-devbadge" id="hxDevBranchPill">🌿 main</b></h3><div class="hx-devsearch"><input type="search" id="hxTreeFilter" placeholder="' + esc(T('Search files… (Ctrl+P)')) + '" aria-label="' + esc(T('Search files')) + '"></div><div class="hx-devtree" id="hxCcTree" role="tree" aria-label="' + esc(T('Project files')) + '"></div><div class="hx-devbody" tabindex="0"></div></div>';
        }
        if (k === 'log') {
          return '<div class="hx-devpane" data-pane="log"><div class="hx-devtabs" role="tablist" aria-label="' + esc(T('Output')) + '"><button type="button" role="tab" data-dt="prev" aria-selected="true">📄 ' + esc(T('Preview')) + '</button><button type="button" role="tab" data-dt="diff" aria-selected="false">± ' + esc(T('Diff (changes)')) + '</button><button type="button" role="tab" data-dt="term" aria-selected="false">>_ ' + esc(T('Terminal')) + '</button><button type="button" role="tab" data-dt="out" aria-selected="false">● ' + esc(T('Output')) + '</button><span class="hx-canvas-path" id="hxActiveFilePath">—</span><button type="button" class="hx-canvas-btn" id="hxDevFuzzyBtn" title="' + esc(T('Quick file search (Ctrl+P)')) + '">🔍 Ctrl+P</button><button type="button" class="hx-canvas-btn" id="hxDevZenBtn" title="' + esc(T('Zen Mode (Alt+Z)')) + '">⛶ ZEN</button><kbd class="hx-devkbd">Alt+D · Alt+P · Ctrl+` · Ctrl+P</kbd></div><div class="hx-devlive" id="hxDevLive" role="status" hidden></div><div class="hx-devprev" id="hxCcPrev" tabindex="0" role="tabpanel"></div><div class="hx-devdiff" id="hxCcDiff" tabindex="0" role="tabpanel" hidden></div><div class="hx-devterm" id="hxTerm" role="tabpanel" hidden></div><div class="hx-devbody" tabindex="0" role="tabpanel" hidden></div></div>';
        }
        return '<div class="hx-devpane" data-pane="chat"><h3><span>' + esc(T('Conversation')) + '</span><b class="hx-copilot-badge" id="hxCcModelBadge">🧠 Mergen Code</b></h3><div class="hx-devbody" tabindex="0"></div></div>';
      }).join('') +
      '<div class="hx-fuzzymodal" id="hxFuzzyModal" hidden><div class="hx-fuzzybox"><header class="hx-fuzzyhead"><span>🔍 ' + esc(T('Quick Open File')) + '</span><kbd>Esc</kbd></header><input type="search" id="hxFuzzyInput" placeholder="' + esc(T('Type file name to search…')) + '" aria-label="' + esc(T('File search')) + '"><div class="hx-fuzzylist" id="hxFuzzyList"></div></div></div>';
    box.querySelectorAll('[data-dt]').forEach(function (b) { b.onclick = function () { devTab(b.getAttribute('data-dt')); }; });
    $('hxDevBack').onclick = deckLeave; $('hxDevAuto').onchange = function () { setPref('devAuto', $('hxDevAuto').checked); };
    if ($('hxDevZenBtn')) $('hxDevZenBtn').onclick = toggleZen;
    if ($('hxDevFuzzyBtn')) $('hxDevFuzzyBtn').onclick = openFuzzy;
    if ($('hxFuzzyInput')) $('hxFuzzyInput').oninput = function () { renderFuzzy(this.value); };
    if ($('hxTreeFilter')) $('hxTreeFilter').oninput = function () { ccTreePaint(); };
    var fzModal = $('hxFuzzyModal');
    if (fzModal) { fzModal.onclick = function (e) { if (e.target === fzModal) closeFuzzy(); }; }
    ccMount(); ccDiffPaint(); ccTreePaint();
    if (!deck.loaded) { deck.loaded = true; getJSON('/api/messages?channel=hud&limit=20').then(function (rows) { if (Array.isArray(rows) && !deck.chat.length) { rows.slice().sort(function (a, b) { return (a.id || 0) - (b.id || 0); }).forEach(function (m) { deckPush(deck.chat, { role: m.role === 'user' ? 'user' : 'ai', text: String(m.content || '').slice(0, 4000) }, 40); }); deckPaint('chat'); } }).catch(function () {}); }
    deckPaint(); ctxPaint(); deckRepo(); deckCost(); deck.t = setTimeout(function tick() { if (prefs.view === 'developer') { deckRepo(); deckCost(); deck.t = setTimeout(tick, 60000); } }, 60000);
  }

  // ---------------- Mergen Code (Developer gorunumunde): Mergen'in kendi kod motoru; secili dil modeliyle calisir ----------------
  // Soru salt-okunurdur. "Propose changes" diske YAZMAZ: diff gosterilir ve uygulama icin ONAY ISTEGI olusur. Bu betik onay vermez.
  // Mergen Code'un ciktisi yalniz bu bolmelerde gosterilir; Mergen'in ajanina veya komut satirina AKTARILMAZ.
  var cc = { status: null, running: false, lastText: '', script: false, mode: 'ask', hist: [], hi: 0, tabOut: false };
  function ccPost(url, body) { return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }).then(function (r) { return r.json().then(function (j) { j.httpOk = r.ok; return j; }); }); }
  // K4(a): hata kodu sade cumleye (V6 plain); K1: kip, gecmis ve klavye
  function ccState(msg, err) { var el = $('hxCcState'); if (el) { if (err && msg && window.MergenA11y) try { msg = window.MergenA11y.say(msg); } catch (e) {} el.textContent = msg || ''; el.classList.toggle('err', !!err); } }
  function ccEmpty() { ccState(T('Write your request in the box first.'), true); var p = $('hxCcPrompt'); if (p && !p.disabled) p.focus(); }
  function ccHist(p) { cc.hist = (cc.hist || []).filter(function (x) { return x !== p; }).concat([p]).slice(-20); cc.hi = cc.hist.length; }
  function ccHint() { var h = $('hxCcHint'), at = ccAtFiles($('hxCcPrompt') && $('hxCcPrompt').value); if (h) h.textContent = (at.length ? T('Context files') + ': ' + at.map(function (p) { return '@' + p; }).join(' ') + ' · ' : '') + (cc.mode === 'propose' ? T('Mode: Propose') : T('Mode: Ask')) + ' · ' + T('Enter sends · Ctrl+Enter proposes · Shift+Enter new line · Tab changes mode · ? shortcuts');
    document.querySelectorAll('#hxCcModes [data-m]').forEach(function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-m') === cc.mode)); }); }
  function ccMode(m) { cc.mode = m === 'propose' ? 'propose' : 'ask'; ccHint(); ccState(cc.mode === 'propose' ? T('Mode: Propose') : T('Mode: Ask')); }
  var CC_KEYS = [['Enter', 'Send in the current mode (Ask by default)'], ['Ctrl+Enter', 'Propose changes (nothing is written without approval)'], ['Shift+Enter', 'New line'],
    ['Tab', 'Switch mode: Ask / Propose (press Esc first to leave the box with Tab)'], ['Esc', 'Stop the running job'], ['↑ / ↓', 'Previous / next request'], ['Ctrl+K', 'Command palette (tests, test-fix loop, stop)'], ['?', 'Show or hide this list (in an empty box)'],
    ['/', 'Commands: /ask, /test, /fix, /claude, /codex, /stop (Tab completes)'], ['@', 'Add a project file to the context (Tab completes; or click it in the file tree)']];
  // K2: / komutlari. Yalniz mevcut dugmelere basar (yeni uc yok); test, dongu ve dis ajan isi yine onaydan gecer.
  // K3: genel soru normal Mergen sohbetine gider (yalniz metin; kod baglami, proje ve dosyalar eklenmez). Yanit Developer akisinda "Mergen · genel".
  function ccGeneral(text) { var p = $('hxCcPrompt'), v = String(text || '').trim(); if (!v) { ccEmpty(); return; } if (!hudChat(v)) { ccState(T('This is not available right now.'), true); return; } ccHist(v); p.value = ''; ccState(T('General question moved to the main chat box (no code context). Press Enter there to send.')); }
  var CC_CMDS = [['/ask', 'Ask Mergen a general question (no code context)'], ['/test', 'Run the tests (approval)'], ['/fix', 'Test-fix loop; the text after it is the goal (approval)'], ['/propose', 'Propose changes for the text after it'],
    ['/claude', 'Give the job to your own Claude Code (temporary copy; approval)'], ['/codex', 'Give the job to your own Codex (temporary copy; approval)'], ['/stop', 'Stop the running job'], ['/help', 'Show the keyboard shortcuts']];
  function ccSlashList(v) { var box = $('hxCcSlash'); if (!box) return; var m = /^\/\S*$/.test(v) ? CC_CMDS.filter(function (c) { return c[0].indexOf(v.toLowerCase()) === 0; }) : [];
    box.hidden = !m.length; box.innerHTML = m.map(function (c) { return '<li><kbd>' + esc(c[0]) + '</kbd> ' + esc(T(c[1])) + '</li>'; }).join(''); }
  function ccBtn(id) { var b = $(id); if (!b || b.disabled) { ccState(T('This is not available right now.'), true); return false; } b.click(); return true; }
  function openFuzzy() {
    var modal = $('hxFuzzyModal'); if (!modal) return;
    modal.hidden = false;
    var inp = $('hxFuzzyInput'); if (inp) { inp.value = ''; inp.focus(); }
    renderFuzzy('');
  }
  function closeFuzzy() {
    var modal = $('hxFuzzyModal'); if (modal) modal.hidden = true;
  }
  function renderFuzzy(q) {
    var listEl = $('hxFuzzyList'); if (!listEl) return;
    q = (q || '').toLowerCase();
    var all = [];
    if (cc.tree && cc.tree.dirs) {
      Object.keys(cc.tree.dirs).forEach(function (d) {
        (cc.tree.dirs[d] || []).forEach(function (e) {
          if (!e.dir && all.indexOf(e.path) < 0) all.push(e.path);
        });
      });
    }
    ccChanged().forEach(function (p) { if (all.indexOf(p) < 0) all.push(p); });
    var filtered = q ? all.filter(function (p) { return p.toLowerCase().indexOf(q) >= 0; }) : all;
    filtered = filtered.slice(0, 20);
    listEl.innerHTML = filtered.length
      ? filtered.map(function (p) { return '<button type="button" class="hx-fitem" data-fp="' + esc(p) + '">📄 ' + esc(p) + '</button>'; }).join('')
      : '<div class="hx-tnote">' + esc(T('No files found')) + '</div>';
    listEl.querySelectorAll('[data-fp]').forEach(function (b) {
      b.onclick = function () {
        var p = b.getAttribute('data-fp');
        ccPreviewFile(p);
        closeFuzzy();
      };
    });
  }
  function toggleZen() {
    var box = $('hxDevDeck');
    if (box) box.classList.toggle('zen');
  }
  function ccPreviewFile(filePath) {
    var pv = $('hxCcPrev'); if (!pv) return;
    devTab('prev');
    var af = $('hxActiveFilePath');
    if (af) af.textContent = filePath;
    pv.innerHTML = '<div class="hx-note">' + esc(T('Loading...')) + ' (' + esc(filePath) + ')</div>';
    getJSON('/api/mergen-code/file?path=' + encodeURIComponent(filePath)).then(function (res) {
      if (!res || !res.content) {
        pv.innerHTML = '<div class="hx-note err">' + esc(T('Could not read file')) + ': ' + esc(filePath) + '</div>';
        return;
      }
      var D = window.MergenDiff;
      var ext = res.ext || (filePath.indexOf('.') >= 0 ? filePath.slice(filePath.lastIndexOf('.')) : '');
      var lang = ext.replace(/^\./, '').toLowerCase();
      var raw = String(res.content || '');
      var highlighted = (D && D.highlight) ? D.highlight(raw.slice(0, 50000), lang) : esc(raw);
      var lines = raw.split('\n');
      var lineNums = lines.map(function (_, i) { return '<span>' + (i + 1) + '</span>'; }).join('');
      pv.innerHTML = '<div class="hx-prev-head">' +
        '<b>' + esc(res.path) + '</b>' +
        '<span class="hx-note">' + lines.length + ' ' + esc(T('lines')) + ' · ' + (res.size || raw.length) + ' B</span>' +
        '<button type="button" id="hxPrevCopyBtn">' + esc(T('Copy code')) + '</button>' +
        '</div>' +
        '<div class="hx-prev-body"><div class="hx-prev-nums" aria-hidden="true">' + lineNums + '</div>' +
        '<pre class="hx-prev-code"><code>' + highlighted + '</code></pre></div>';
      var cp = $('hxPrevCopyBtn');
      if (cp) {
        cp.onclick = function () {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(raw).then(function () {
              cp.textContent = T('Code copied');
              setTimeout(function () { cp.textContent = T('Copy code'); }, 1500);
            });
          }
        };
      }
    }).catch(function (err) {
      pv.innerHTML = '<div class="hx-note err">' + esc(T('Error loading preview')) + ': ' + esc(err.message || String(err)) + '</div>';
    });
  }
  // K6: dosya agaci (salt-okunur, GET /api/mergen-code/tree) ve @dosya baglami. Agacta dosyaya basmak ya da @ tamamlamak komut kutusuna
  // "@yol" yazar; Mergen Code o dosyayi kendi okuma araciyla (ayni korumalarla) once okur. Icerik HUD'a gelmez; korunan yollar listelenmez.
  function ccChanged() { var g = deck.repo && deck.repo.git, f = g && Array.isArray(g.files) ? g.files : []; return f.map(function (x) { return typeof x === 'string' ? x.replace(/^\s*\S+\s+/, '') : (x.path || x.file || ''); }).filter(Boolean).slice(0, 40); }
  function ccTreeFilterVal() {
    var inp = $('hxTreeFilter');
    return inp ? String(inp.value || '').trim().toLowerCase() : '';
  }
  function ccTreeLoad(dir) {
    var t = cc.tree = cc.tree || { dirs: {}, open: { '.': true }, busy: {}, err: null }; if (t.dirs[dir] || t.busy[dir]) return Promise.resolve(t.dirs[dir] || null); t.busy[dir] = true;
    return getJSON('/api/mergen-code/tree?path=' + encodeURIComponent(dir)).then(function (j) { t.busy[dir] = false; if (j && Array.isArray(j.entries)) { t.dirs[dir] = j.entries; t.err = null; } else t.err = (j && (j.error || j.code)) || 'MC_TREE'; ccTreePaint(); return t.dirs[dir] || null; })
      .catch(function () { t.busy[dir] = false; t.err = 'NOT_FOUND'; ccTreePaint(); return null; });
  }
  function ccTreeHtml(dir, depth) {
    var t = cc.tree, ents = t.dirs[dir]; if (!ents) return t.busy[dir] ? '<div class="hx-tnote" style="--d:' + depth + '">…</div>' : '';
    var ch = ccChanged(), qy = ccTreeFilterVal();
    var filtered = qy ? ents.filter(function (e) {
      return e.name.toLowerCase().indexOf(qy) >= 0 || (e.dir && Object.keys(t.dirs).some(function (sub) { return sub.indexOf(e.path) === 0; }));
    }) : ents;
    return filtered.map(function (e) { var open = qy ? true : !!t.open[e.path], mark = !e.dir && ch.indexOf(e.path) >= 0 ? ' c' : '';
      return '<button type="button" role="treeitem" class="hx-titem' + (e.dir ? ' dir' : '') + mark + '" style="--d:' + depth + '" data-tp="' + esc(e.path) + '"' + (e.dir ? ' aria-expanded="' + open + '"' : '') + ' title="' + esc(e.dir ? e.path : T('Preview') + ': ' + e.path) + '">' + (e.dir ? (open ? '▾ 📁 ' : '▸ 📁 ') : '📄 ') + esc(e.name) + '</button>' + (e.dir && open ? ccTreeHtml(e.path, depth + 1) : ''); }).join('');
  }
  function ccTreePaint() {
    var box = $('hxCcTree'); if (!box) return; var s = cc.status; if (!s || !s.enabled) { box.innerHTML = ''; return; }
    if (!cc.tree) { ccTreeLoad('.'); return; } var ch = ccChanged(), t = cc.tree;
    box.innerHTML = '<div class="hx-tlbl">// ' + esc(T('Changed files')) + '</div>' + (ch.length ? ch.slice(0, 12).map(function (p) { return '<button type="button" role="treeitem" class="hx-titem c" style="--d:0" data-tp="' + esc(p) + '" title="' + esc(T('Add to context') + ': @' + p) + '">' + esc(p) + '</button>'; }).join('') + (ch.length > 12 ? '<div class="hx-tnote">+' + (ch.length - 12) + '</div>' : '') : '<div class="hx-tnote">—</div>') +
      '<div class="hx-tlbl">// ' + esc(T('Project files')) + '</div>' + (t.err && !t.dirs['.'] ? '<div class="hx-tnote">' + esc(/NOT_FOUND|404/.test(t.err) ? T('File tree activates after the next Mergen restart.') : (window.MergenA11y ? window.MergenA11y.say(t.err) : t.err)) + '</div>' : ccTreeHtml('.', 0));
    box.querySelectorAll('[data-tp]').forEach(function (b) { b.onclick = function () { var p = b.getAttribute('data-tp');
      if (b.classList.contains('dir')) { t.open[p] = !t.open[p]; if (t.open[p]) ccTreeLoad(p); ccTreePaint(); var nb = q('#hxCcTree [data-tp="' + p.replace(/"/g, '') + '"]'); if (nb) nb.focus(); } else {
        box.querySelectorAll('[data-tp]').forEach(function (x) { x.classList.toggle('active', x.getAttribute('data-tp') === p); });
        ccAt(p); ccPreviewFile(p);
      } }; });
  }
  function ccAt(p) { var inp = $('hxCcPrompt'); if (!inp || inp.disabled) return; var v = inp.value; if (v.indexOf('@' + p) < 0) inp.value = (v && !/\s$/.test(v) ? v + ' ' : v) + '@' + p + ' '; inp.focus(); ccHint(); ccState(T('Added to context') + ': @' + p); }
  // K8: kod blogundaki dosya: onerilen degisiklikteyse Diff sekmesinde o dosya, degilse @baglama eklenir (yalniz gosterim; dosya acilmaz/yazilmaz)
  function ccShowFile(p) { var v = cc.diff, i = v ? v.files.map(function (f) { return f.path; }).indexOf(p) : -1; if (i >= 0) { v.sel = i; ccDiffPaint(); devTab('diff'); } else ccAt(p); }
  function ccAtFiles(v) { var out = [], re = /(?:^|\s)@([^\s@]+)/g, m; while ((m = re.exec(String(v || '')))) if (out.indexOf(m[1]) < 0) out.push(m[1]); return out; }
  // @ tamamlama: imlecten onceki "@yol" parcasi; klasor yuklenmemisse yukler
  function ccAtList(t) {
    var box = $('hxCcSlash'); if (!box || !t) return false; var m = /(?:^|\s)@([^\s@]*)$/.exec(t.value.slice(0, t.selectionStart)); cc.atq = null; if (!m) return false;
    var qy = m[1], dir = qy.indexOf('/') >= 0 ? qy.slice(0, qy.lastIndexOf('/')) : '.'; if (!cc.tree || !cc.tree.dirs[dir]) { ccTreeLoad(dir).then(function () { if (document.activeElement === t) ccAtList(t); }); }
    var low = qy.toLowerCase(), seen = {}, list = [];
    ccChanged().concat(((cc.tree && cc.tree.dirs[dir]) || []).map(function (e) { return e.path + (e.dir ? '/' : ''); })).forEach(function (p) { if (!seen[p] && p.toLowerCase().indexOf(low) === 0) { seen[p] = 1; list.push(p); } });
    list = list.slice(0, 8); cc.atq = { q: qy, list: list }; box.hidden = !list.length; box.innerHTML = list.map(function (p, i) { return '<li' + (i === 0 ? ' class="on"' : '') + '><kbd>@</kbd>' + esc(p) + '</li>'; }).join(''); return true;
  }
  function ccAtComplete(t) {
    var a = cc.atq; if (!a || !a.list.length) return false; var p = a.list[0], end = t.selectionStart, start = end - a.q.length;
    t.value = t.value.slice(0, start) + p + (/\/$/.test(p) ? '' : ' ') + t.value.slice(end); var c = start + p.length + (/\/$/.test(p) ? 0 : 1); t.setSelectionRange(c, c); ccAtList(t); ccHint(); return true;
  }
  function ccSlash(v) {
    var m = /^\/(\S+)\s*([\s\S]*)$/.exec(v.trim()), p = $('hxCcPrompt'); if (!m) return; var cmd = m[1].toLowerCase(), rest = m[2].trim(); ccSlashList('');
    if (cmd === 'help' || cmd === '?') { p.value = ''; ccKeys(true); return; }
    if (cmd === 'ask' || cmd === 'genel') { if (!rest) { ccEmpty(); return; } ccGeneral(rest); return; }
    if (cmd === 'stop' || cmd === 'dur') { p.value = ''; ccBtn('hxCcStop'); return; }
    if (cmd === 'test') { if (ccBtn('hxCcRun')) { ccHist(v.trim()); p.value = ''; } return; }
    if (cmd === 'fix') { p.value = rest; if (ccBtn('hxCcLoop')) { ccHist(v.trim()); p.value = ''; } else p.value = v; return; }
    if (cmd === 'propose') { if (!rest) { ccEmpty(); return; } p.value = rest; $('hxCcEdit').click(); return; }
    if (cmd === 'claude' || cmd === 'codex') {
      if (!rest) { ccEmpty(); return; } var sel = $('hxCcExtAg'), opt = sel && sel.querySelector('option[value="' + cmd + '"]'), run = $('hxCcExtRun');
      if (!opt || opt.disabled || !run || run.disabled) { ccState(T('External agents are off or this one is not installed. Turn them on below the box.'), true); return; }
      sel.value = cmd; p.value = rest; run.click(); return;
    }
    ccState(T('Unknown command. Type / to see the list.'), true);
  }
  function ccKeys(show) { var k = $('hxCcKeys'); if (!k) return; k.hidden = show === undefined ? !k.hidden : !show; if (!k.hidden) k.innerHTML = '<dl>' + CC_KEYS.map(function (r) { return '<dt><kbd>' + esc(r[0]) + '</kbd></dt><dd>' + esc(T(r[1])) + '</dd>'; }).join('') + '</dl>'; }
  function ccKey(e) {
    var t = e.target, plainKey = !e.ctrlKey && !e.metaKey && !e.altKey; if (e.isComposing) return;
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $('hxCcEdit').click(); return; }
    if (e.key === 'Enter' && plainKey && !e.shiftKey) { e.preventDefault(); if (/^\//.test(t.value.trim())) ccSlash(t.value); else if (cc.mode !== 'propose' && P.generalSignal(t.value)) ccGeneral(t.value); else if (cc.mode === 'propose') $('hxCcEdit').click(); else $('hxCcForm').requestSubmit ? $('hxCcForm').requestSubmit() : $('hxCcAsk').click(); return; }
    if (e.key === 'Escape') { cc.tabOut = true; if (!$('hxCcSlash').hidden) { $('hxCcSlash').hidden = true; cc.atq = null; e.stopPropagation(); return; } if (!$('hxCcKeys').hidden) { ccKeys(false); e.stopPropagation(); return; } if (cc.running || ccLoopOn()) { e.preventDefault(); e.stopPropagation(); $('hxCcStop').click(); ccState(T('Stopping…')); } return; }
    if (e.key === 'Tab' && plainKey && !e.shiftKey) { if (cc.tabOut) { cc.tabOut = false; return; } e.preventDefault();
      if (cc.atq && ccAtComplete(t)) return;   // K6: @dosya tamamlar
      if (/^\/\S*$/.test(t.value)) { var c = CC_CMDS.filter(function (x) { return x[0].indexOf(t.value.toLowerCase()) === 0; })[0]; if (c) { t.value = c[0] + ' '; ccSlashList(''); } return; }   // / komutunu tamamlar
      ccMode(cc.mode === 'propose' ? 'ask' : 'propose'); return; }
    cc.tabOut = false;
    if (e.key === '?' && !t.value) { e.preventDefault(); ccKeys(); return; }
    var h = cc.hist || []; if (!h.length || !plainKey || e.shiftKey) return;
    var onHist = t.value === h[cc.hi];   // kutu bos ya da gecmisteki bir istegi gosteriyorsa oklar gecmiste gezer; yazilmis metinde imlec gibi davranir
    if (e.key === 'ArrowUp' && (!t.value || onHist || (t.selectionStart === 0 && t.selectionEnd === 0))) { e.preventDefault(); cc.hi = Math.max(0, (cc.hi == null ? h.length : cc.hi) - 1); t.value = h[cc.hi]; }
    else if (e.key === 'ArrowDown' && onHist && cc.hi < h.length) { e.preventDefault(); cc.hi++; t.value = cc.hi < h.length ? h[cc.hi] : ''; }
  }
  function ccLoopOn() { return !!(cc.loop && !/^(passed|gave_up|no_fix|stopped|error)$/.test(cc.loop.state)); }
  function ccControls() {
    var s = cc.status, ok = !!(s && s.enabled), f = $('hxCcForm'); if (!f) return;
    ['hxCcPrompt', 'hxCcAsk', 'hxCcEdit'].forEach(function (id) { if ($(id)) $(id).disabled = !ok || cc.running; }); if ($('hxCcStop')) $('hxCcStop').disabled = !cc.running && !ccLoopOn();
    if ($('hxCcRun')) $('hxCcRun').disabled = !ok || cc.running || !(s && s.scripts && (s.scripts.available || []).some(function (x) { return x.name === 'test'; }));
    if ($('hxCcLoop')) $('hxCcLoop').disabled = !ok || cc.running || ccLoopOn() || !(s && s.scripts && (s.scripts.available || []).some(function (x) { return x.name === 'test'; }));
    if (!s) ccState(T('Mergen Code unavailable (activates after the next Mergen restart).'), true);
    else if (!s.enabled) ccState(T('Mergen Code is off. Turn it on in Permissions.'));
    else if (!cc.running) ccState(T('Project') + ': ' + (s.project || '—') + (s.model ? ' · ' + s.model : ''));
    ctxPaint();
  }
  function ccMount() {
    var pane = document.querySelector('#hxDevDeck [data-pane="chat"]'); if (!pane || $('hxCcForm')) { ccControls(); return; }
    var f = document.createElement('form'); f.id = 'hxCcForm'; f.className = 'hx-ccform'; f.setAttribute('aria-label', 'Mergen Code');
    // K2: kip seridi. Sor ve Oner Enter'in kipini secer; Uygula yazmaz, onay kuyrugunu acar (uygulama her zaman onay kartindan, karar §6).
    f.innerHTML = '<div id="hxCcModes" class="hx-ccmodes" role="radiogroup" aria-label="' + esc(T('Code mode')) + '"><button type="button" role="radio" data-m="ask" aria-checked="true">' + esc(T('? Ask')) + '</button><button type="button" role="radio" data-m="propose" aria-checked="false">' + esc(T('± Propose')) + '</button><button type="button" id="hxCcApplyGo" title="' + esc(T('Changes are applied only from the approval card. This opens the Approval Queue.')) + '">' + esc(T('✓ Apply')) + '</button></div>' +
      '<textarea id="hxCcPrompt" rows="2" maxlength="8000" placeholder="' + esc(T('Ask Mergen about this project…')) + '" aria-label="' + esc(T('Ask Mergen about this project…')) + '"></textarea><ul id="hxCcSlash" class="hx-ccslash" hidden></ul>' +
      '<div class="hx-ccrow hx-ccsec"><button type="submit" id="hxCcAsk">' + esc(T('Ask (read-only)')) + '</button><button type="button" id="hxCcEdit">' + esc(T('Propose changes')) + '</button><button type="button" id="hxCcRun">' + esc(T('Run tests (approval)')) + '</button><button type="button" id="hxCcLoop" title="' + esc(T('Runs the tests; if they fail, Mergen Code proposes a fix and runs them again. Every run and every change still needs your approval. At most 2 fix rounds.')) + '">' + esc(T('Test-fix loop (approval)')) + '</button><button type="button" id="hxCcRollback" title="' + esc(T('Revert to the last checkpoint')) + '">↺ ' + esc(T('Rollback')) + '</button><button type="button" id="hxCcStop">' + esc(T('Stop')) + '</button><span id="hxCcState" class="hx-note" role="status"></span></div><p id="hxCcHint" class="hx-note hx-cchint"></p><div id="hxCcKeys" class="hx-cckeys" hidden></div><div id="hxCcParts" class="hx-ccrow" hidden></div><div id="hxCcUndo" class="hx-ccrow" hidden></div><div id="hxCcExt" class="hx-ccrow"></div>';
    pane.appendChild(f); ccExt();
    var submit = function (url) { var p = $('hxCcPrompt').value.trim(); if (!p) { ccEmpty(); return; } cc.running = true; ccControls(); ccState(T('Sending…'));
      ccPost(url, { prompt: p }).then(function (j) {
        if (!j.httpOk) { cc.running = false; ccControls(); ccState(j.error || j.code || T('Failed'), true); return; }
        ccHist(p); deckPush(deck.chat, { role: 'ucc', text: p }, 40); deckPaint('chat'); $('hxCcPrompt').value = ''; ccState(T('Mergen Code is working…'));
      }).catch(function () { cc.running = false; ccControls(); ccState(T('Failed'), true); }); };
    f.onsubmit = function (e) { e.preventDefault(); submit('/api/mergen-code/ask'); };
    $('hxCcPrompt').onkeydown = ccKey; $('hxCcPrompt').oninput = function () { if (!ccAtList(this)) ccSlashList(this.value); ccHint(); }; ccHint();
    document.querySelectorAll('#hxCcModes [data-m]').forEach(function (b) { b.onclick = function () { ccMode(b.getAttribute('data-m')); $('hxCcPrompt').focus(); }; });
    $('hxCcApplyGo').onclick = function () { toggleApprovals(true); };
    $('hxCcEdit').onclick = function () { submit('/api/mergen-code/propose'); };
    $('hxCcStop').onclick = function () { if (!cc.running && ccLoopOn()) { ccPost('/api/mergen-code/loop/stop').catch(function () {}); return; } ccPost(cc.ext ? '/api/external-agent/stop' : cc.script ? '/api/mergen-code/stop-run' : '/api/mergen-code/stop').catch(function () {}); };
    $('hxCcRun').onclick = function () { ccState(T('Sending…')); ccPost('/api/mergen-code/request-run', { script: 'test' }).then(function (j) { ccState(j.httpOk ? T('Approval request created. Approve it in Approvals to run the tests.') + ' (' + (j.command || '') + ')' : (j.error || j.code || T('Failed')), !j.httpOk); }).catch(function () { ccState(T('Failed'), true); }); };
    if ($('hxCcRollback')) {
      $('hxCcRollback').onclick = function () {
        var conf = window.MergenDialog ? window.MergenDialog.confirm : confirm;
        Promise.resolve(conf(T('Revert to the last checkpoint?'))).then(function (yes) {
          if (!yes) return;
          var u = $('hxCcUndoBtn'); if (u) { u.click(); return; }
          ccState(T('Checking checkpoints…'));
          getJSON('/api/mergen-code/status').then(function (d) {
            if (d && d.checkpoints && d.checkpoints.length) {
              ccUndo(d.checkpoints[0].id);
              var btn = $('hxCcUndoBtn'); if (btn) btn.click();
            } else {
              if (window.MergenDialog && window.MergenDialog.alert) {
                window.MergenDialog.alert(T('No active checkpoint found.'));
              } else {
                ccState(T('No active checkpoint found.'), true);
              }
            }
          }).catch(function () {
            ccState(T('Failed to check checkpoints'), true);
          });
        });
      };
    }
    // K3: test-duzelt dongusu. Dongu yalniz siradaki onay istegini acar; durmak icin dongu acikken Stop.
    $('hxCcLoop').onclick = function () { ccState(T('Sending…')); ccPost('/api/mergen-code/loop', { script: 'test', goal: $('hxCcPrompt').value.trim() }).then(function (j) { if (j.httpOk) cc.loop = j; ccState(j.httpOk ? T('Test-fix loop started. Approve the test run in Approvals.') : (j.error || j.code || T('Failed')), !j.httpOk); ccControls(); }).catch(function () { ccState(T('Failed'), true); }); };
    getJSON('/api/mergen-code/status').then(function (s) { cc.status = s; cc.loop = s && s.loop; cc.running = !!(s && s.running); ccControls(); ccTreePaint(); }).catch(function () { cc.status = null; ccControls(); });
  }
  // Harici ajan (external-agent/1, 2026-10-24): kullanicinin kendi Claude Code / Codex'i gecici calisma agacinda; sonuc ayni diff ve onay yolundan gecer.
  function ccExt() {
    var box = $('hxCcExt'); if (!box) return;
    getJSON('/api/external-agent/status').then(function (s) {
      var ag = s.agents || {}, ids = Object.keys(ag), on = s.enabled === true;
      box.innerHTML = '<span class="hx-note" title="' + esc(T('Runs your own Claude Code or Codex on a temporary copy of the project, without commands or network. Changes still need your approval.')) + '">' + esc(T('External agent')) + '</span>' +
        '<label><input type="checkbox" id="hxCcExtOn"' + (on ? ' checked' : '') + '> ' + esc(T('Allow external agents')) + '</label>' +
        '<select id="hxCcExtAg" aria-label="' + esc(T('External agent')) + '"' + (on ? '' : ' disabled') + '>' + ids.map(function (id) { return '<option value="' + esc(id) + '"' + (ag[id].installed ? '' : ' disabled') + '>' + esc(ag[id].label) + (ag[id].installed ? '' : ' (' + esc(T('not installed')) + ')') + '</option>'; }).join('') + '</select>' +
        '<button type="button" id="hxCcExtRun"' + (on && ids.some(function (id) { return ag[id].installed; }) ? '' : ' disabled') + '>' + esc(T('Run with external agent')) + '</button>';
      var sel = $('hxCcExtAg'), firstOk = ids.filter(function (id) { return ag[id].installed; })[0]; if (sel && firstOk) sel.value = firstOk;
      $('hxCcExtOn').onchange = function () { ccPost('/api/external-agent/settings', { enabled: this.checked }).then(ccExt).catch(function () { ccState(T('Failed'), true); }); };
      $('hxCcExtRun').onclick = function () { var p = $('hxCcPrompt').value.trim(); if (cc.running) return; if (!p) { ccEmpty(); return; } cc.running = true; ccControls(); ccState(T('Sending…'));
        ccPost('/api/external-agent/start', { agent: $('hxCcExtAg').value, prompt: p }).then(function (j) {
          if (!j.httpOk) { cc.running = false; ccControls(); ccState(j.error || j.code || T('Failed'), true); return; }
          cc.ext = true; ccHist(p); deckPush(deck.chat, { role: 'ucc', text: '[' + (j.label || '') + '] ' + p }, 40); deckPaint('chat'); $('hxCcPrompt').value = ''; ccState(T('External agent is working…'));
        }).catch(function () { cc.running = false; ccControls(); ccState(T('Failed'), true); }); };
    }).catch(function () { box.innerHTML = ''; });
  }
  // Parca onay (K2): onerilen dosyalardan secilenler icin yeni onay istegi. Yazma yine Onaylar'dan gecer.
  function ccParts(changeId, files) {
    var box = $('hxCcParts'); if (!box) return; files = (files || []).filter(function (f) { return !f.applied; });
    if (!changeId || files.length < 2) { box.hidden = true; box.innerHTML = ''; return; }
    box.innerHTML = '<span class="hx-note">' + esc(T('Apply only some files:')) + '</span>' + files.map(function (f, i) { return '<label><input type="checkbox" data-path="' + esc(f.path) + '"' + (i === 0 ? ' checked' : '') + '> ' + esc(f.path) + '</label>'; }).join('') + '<button type="button" id="hxCcPartBtn">' + esc(T('Request approval for selected')) + '</button>';
    box.hidden = false;
    $('hxCcPartBtn').onclick = function () { var paths = Array.prototype.slice.call(box.querySelectorAll('input[type=checkbox]:checked')).map(function (x) { return x.getAttribute('data-path'); }); if (!paths.length) return;
      ccPost('/api/mergen-code/request-apply', { changeId: changeId, paths: paths }).then(function (j) { ccState(j.httpOk ? T('Approval request created. Approve it in Approvals to apply.') + ' (' + paths.length + ')' : (j.error || j.code || T('Failed')), !j.httpOk); }).catch(function () { ccState(T('Failed'), true); }); };
  }
  // Kontrol noktasi (K2): son uygulamayi tek tikla geri al (dosyalar uygulamadan beri degismediyse).
  // K5: diff gorunumu. Onerilen degisiklik sag bolmede yan yana ya da birlesik; satir numarali. Diske yazmaz; "onaya gonder" yalniz
  // secilen dosyalar icin yeni onay istegi acar (K2 parca onayi, ayni uc). Klavye (diff odaktayken): j/k dosya, x sec, u gorunum, a onaya gonder.
  function ccDiffShow(changeId, files) { cc.diff = { id: changeId, files: (files || []).slice(0, 40), sel: 0, uni: cc.diff ? cc.diff.uni : false, pick: {} }; ccDiffPaint(); devTab('diff', false); }
  function ccDiffRow(t, no, s) { return '<div class="hx-dl' + (t === '+' ? ' a' : t === '-' ? ' d' : '') + '"><i>' + (no == null ? '' : no) + '</i><u>' + (t === ' ' ? '' : esc(t)) + '</u><span>' + esc(s) + '</span></div>'; }
  function ccDiffPaint() {
    var box = $('hxCcDiff'); if (!box) return; var v = cc.diff, D = window.MergenDiff;
    if (!v || !v.files.length || !D) { box.innerHTML = '<div class="hx-note">' + esc(T('No proposed changes yet. Use Propose (Ctrl+Enter) to see a diff here.')) + '</div>'; return; }
    var f = v.files[v.sel] || v.files[0], n = Object.keys(v.pick).filter(function (k) { return v.pick[k]; }).length, body;
    var chips = v.files.map(function (x, i) { return '<button type="button" class="hx-dfile' + (i === v.sel ? ' on' : '') + (x.applied ? ' done' : '') + '" data-di="' + i + '" aria-pressed="' + (!!v.pick[x.path]) + '" title="' + esc(x.path) + '">' + (v.pick[x.path] ? '☑ ' : '☐ ') + esc(String(x.path).split('/').pop()) + ' <b class="add">+' + (x.added || 0) + '</b> <b class="rm">−' + (x.removed || 0) + '</b>' + (x.created ? ' · ' + esc(T('new file')) : '') + (x.applied ? ' · ' + esc(T('already applied')) : '') + '</button>'; }).join('');
    if (v.uni) body = D.parse(f.text).map(function (x) { return x.t === 'h' ? '<div class="hx-dl h"><i></i><u></u><span>' + esc(x.s) + '</span></div>' : ccDiffRow(x.t, x.t === '+' ? x.n : x.o, x.s); }).join('');
    else body = D.split(f.text).map(function (r) { if (r.h != null) return '<div class="hx-dl h hx-dspan"><i></i><u></u><span>' + esc(r.h) + '</span></div>';
      var l = r.l ? ccDiffRow(r.l === r.r ? ' ' : r.l.t, r.l.o, r.l.s) : '<div class="hx-dl e"><i></i><u></u><span></span></div>', rr = r.r ? ccDiffRow(r.l === r.r ? ' ' : r.r.t, r.r.n, r.r.s) : '<div class="hx-dl e"><i></i><u></u><span></span></div>'; return l + rr; }).join('');
    box.innerHTML = '<div class="hx-dfiles" role="toolbar" aria-label="' + esc(T('Changed files')) + '">' + chips + '</div>' +
      '<div class="hx-dpath"><b>' + esc(f.path) + '</b><span class="hx-ctxgrow"></span><button type="button" id="hxCcDiffMode">' + esc(v.uni ? T('Side by side (u)') : T('Unified (u)')) + '</button></div>' +
      '<div class="hx-dview' + (v.uni ? ' uni' : '') + '" role="table" aria-label="' + esc(T('Diff (changes)')) + ': ' + esc(f.path) + '">' + body + '</div>' +
      '<div class="hx-dfoot"><span class="hx-note">' + esc(T('Nothing is written until you approve. No commit, no push.')) + ' · j/k · x · a</span><button type="button" id="hxCcDiffAsk"' + (f.applied && !n ? ' disabled' : '') + '>' + esc(n ? T('Request approval for selected') + ' (' + n + ')' : T('Request approval for this file')) + ' <kbd>a</kbd></button></div>';
    box.querySelectorAll('[data-di]').forEach(function (b) { b.onclick = function (e) { var i = Number(b.getAttribute('data-di')); if (e.shiftKey || i === v.sel) { ccDiffPick(i); } else { v.sel = i; ccDiffPaint(); } box.focus(); }; });
    $('hxCcDiffMode').onclick = function () { v.uni = !v.uni; ccDiffPaint(); box.focus(); }; $('hxCcDiffAsk').onclick = ccDiffAsk; box.onkeydown = ccDiffKey;
  }
  function ccDiffPick(i) { var v = cc.diff, p = v && v.files[i] && v.files[i].path; if (!p || v.files[i].applied) return; v.pick[p] = !v.pick[p]; ccDiffPaint(); }
  function ccDiffKey(e) {
    var v = cc.diff; if (!v || !v.files.length || e.ctrlKey || e.metaKey || e.altKey) return; var k = e.key;
    if (k === 'j' || k === 'k') { e.preventDefault(); v.sel = (v.sel + (k === 'j' ? 1 : -1) + v.files.length) % v.files.length; ccDiffPaint(); $('hxCcDiff').focus(); ccState(v.files[v.sel].path); }
    else if (k === 'x' || k === ' ') { e.preventDefault(); ccDiffPick(v.sel); $('hxCcDiff').focus(); }
    else if (k === 'u') { e.preventDefault(); v.uni = !v.uni; ccDiffPaint(); $('hxCcDiff').focus(); }
    else if (k === 'a') { e.preventDefault(); ccDiffAsk(); }
  }
  function ccDiffAsk() {
    var v = cc.diff; if (!v || !v.id) return; var paths = Object.keys(v.pick).filter(function (k) { return v.pick[k]; }); if (!paths.length && v.files[v.sel] && !v.files[v.sel].applied) paths = [v.files[v.sel].path]; if (!paths.length) return;
    ccState(T('Sending…')); ccPost('/api/mergen-code/request-apply', { changeId: v.id, paths: paths }).then(function (j) { if (j.httpOk) { v.pick = {}; cc.awaiting = true; ccDiffPaint(); ctxPaint(); }
      ccState(j.httpOk ? T('Approval request created. Approve it in Approvals to apply.') + ' (' + paths.length + ')' : (j.error || j.code || T('Failed')), !j.httpOk); }).catch(function () { ccState(T('Failed'), true); });
  }
  function ccUndo(checkpointId) {
    var box = $('hxCcUndo'); if (!box) return; if (!checkpointId) { box.hidden = true; box.innerHTML = ''; return; }
    box.innerHTML = '<button type="button" id="hxCcUndoBtn">' + esc(T('Undo last apply (checkpoint)')) + '</button>'; box.hidden = false;
    $('hxCcUndoBtn').onclick = function () { ccPost('/api/mergen-code/rollback', { checkpointId: checkpointId }).then(function (j) { if (j.httpOk) ccUndo(null); ccState(j.httpOk ? T('Restored.') + (j.skipped && j.skipped.length ? ' ' + T('Not restored (secret-like values; use git restore)') + ': ' + j.skipped.join(', ') : '') : (j.error || j.code || T('Failed')), !j.httpOk); }).catch(function () { ccState(T('Failed'), true); }); };
  }
  function ccEvent(d) {
    d = d || {}; var note = null;
    if (d.kind === 'start') { cc.running = true; cc.lastText = ''; liveSet('cc', 'Mergen Code · ' + (d.mode || '')); deckPush(deck.log, { text: '[MERGEN CODE] ' + d.mode + ' · ' + (d.project || ''), err: false }, 200); ccState(T('Mergen Code is working…')); }
    else if (d.kind === 'text' && d.text) { cc.lastText = d.text; var tag = d.phase === 'plan' ? '[' + T('Plan') + '] ' : d.phase === 'review' ? '[' + T('Review') + '] ' : ''; deckPush(deck.chat, { role: 'cc', text: tag + String(d.text).slice(0, 12000) }, 40); deckPaint('chat'); }
    else if (d.kind === 'restored') deckPush(deck.log, { text: '[MERGEN CODE] restored: ' + (d.files || []).join(', ') + (d.skipped && d.skipped.length ? ' · skipped: ' + d.skipped.join(', ') : ''), err: false }, 200);
    else if (d.kind === 'phase') { deckPush(deck.log, { text: '[MERGEN CODE] ' + T('team') + ': ' + (d.phase || '') + (d.model ? ' · ' + d.model : ''), err: false }, 200); ccState(T('Mergen Code is working…') + ' (' + (d.phase || '') + ')'); }
    else if (d.kind === 'review') deckPush(deck.log, { text: '[REVIEW] ' + T('round') + ' ' + (d.round || 0) + ': ' + (d.verdict || '') + (d.model ? ' · ' + d.model : ''), err: d.verdict !== 'pass' }, 200);
    else if (d.kind === 'tool') { if (deck.live) deck.live.lines++; deckPush(deck.log, { text: '[MERGEN CODE] ' + (d.tool || '') + ' ' + (d.target || ''), err: false }, 200); }
    else if (d.kind === 'diff' && Array.isArray(d.files)) { ccParts(d.changeId, d.files); ccDiffShow(d.changeId, d.files);   // K5: satirlar Diff sekmesinde; gunlukte ozet
      d.files.forEach(function (f) { deckPush(deck.log, { text: '[DIFF] ' + (f.path || '') + ' (+' + (f.added || 0) + ' -' + (f.removed || 0) + ')' + (f.created ? ' · new file' : ''), err: false }, 200); });
      deckPush(deck.chat, { role: 'cc', text: T('Proposed changes') + ': ' + d.files.map(function (f) { return f.path; }).join(', ') + '\n' + T('Nothing is written yet. Approve the request in Approvals to apply it.') + (d.review ? '\n' + T('Independent review') + ': ' + d.review.verdict + (d.review.reviewer ? ' (' + d.review.reviewer + ')' : '') : '') }, 40); deckPaint('chat'); }
    else if (d.kind === 'loop' && d.loop) { cc.loop = d.loop; var LS = { awaiting_run: T('waiting for your approval to run the tests'), running: T('tests are running'), fixing: T('Mergen Code is preparing a fix'), awaiting_apply: T('waiting for your approval to apply the fix'), passed: T('tests passed'), gave_up: T('tests still fail; stopped after the last fix round'), no_fix: T('no fix was proposed'), stopped: T('stopped'), error: T('stopped with an error') };
      deckPush(deck.log, { text: '[LOOP] ' + T('round') + ' ' + d.loop.round + '/' + d.loop.maxRounds + ': ' + (LS[d.loop.state] || d.loop.state) + (d.loop.reason ? ' · ' + d.loop.reason : ''), err: /gave_up|no_fix|error/.test(d.loop.state) }, 200); note = T('Test-fix loop') + ': ' + (LS[d.loop.state] || d.loop.state);
      // B9: dongu bitince Developer gorunumu acik olmasa da sonuc karti (is seridi); ayrinti Developer gunlugunde
      var LT = { passed: ['ok', 'Test-fix loop: tests pass'], gave_up: ['fail', 'Test-fix loop ended without a fix'], no_fix: ['fail', 'Test-fix loop ended without a fix'], error: ['fail', 'Test-fix loop ended without a fix'], stopped: ['wait', 'Test-fix loop stopped'] }[d.loop.state];
      if (LT && window.MergenJobs && window.MergenJobs.result) window.MergenJobs.result({ status: LT[0], title: T(LT[1]), text: T('round') + ' ' + d.loop.round + '/' + d.loop.maxRounds + ' · ' + (LS[d.loop.state] || d.loop.state) + '. ' + T('Details are in the Developer view.') }); }
    else if (d.kind === 'run-start') { cc.running = true; cc.script = true; liveSet('test', 'npm run ' + (d.script || '')); deckPush(deck.log, { text: '[TEST] npm run ' + (d.script || '') + ' → ' + (d.command || ''), err: false }, 200); ccState(T('Tests are running…')); }
    else if (d.kind === 'run-output') { if (deck.live) deck.live.lines++; deckPush(deck.log, { text: String(d.text || '').slice(0, 400), ansi: typeof d.ansi === 'string' ? d.ansi.slice(0, 1600) : null, err: false, src: 'run' }, 200); }
    else if (d.kind === 'run-end') { cc.running = false; cc.script = false; liveSet(null); deckPush(deck.log, { text: '[TEST] ' + (d.ok ? 'passed' + (d.verified ? ' · applied change verified (done)' : '') : 'failed' + (d.reason ? ': ' + d.reason : '') + (d.verified ? ' · applied change NOT done' : '')) + ' · exit ' + (d.exitCode === null || d.exitCode === undefined ? '—' : d.exitCode) + ' · ' + (d.seconds || 0) + 's', err: !d.ok }, 200); note = d.ok ? T('Tests passed.') : (d.message || T('Tests failed. Ask Mergen Code about the output.')); }
    else if (d.kind === 'applied') { deckPush(deck.log, { text: '[MERGEN CODE] applied: ' + (d.files || []).join(', ') + (d.branch ? ' · ' + d.branch + (d.branchCreated ? ' (new branch)' : '') : '') + ' · not done until tests pass', err: false }, 200); note = T('Changes applied. Nothing was committed. Run the tests: the change is done only when they pass.'); ccUndo(d.checkpointId); if (d.remaining > 0 && d.changeId) getJSON('/api/mergen-code/change?id=' + encodeURIComponent(d.changeId)).then(function (c) { ccParts(c.id, c.files); }).catch(function () {}); else ccParts(null); if (prefs.view === 'developer') deckRepo(); }
    else if (d.kind === 'agent-start') { cc.running = true; cc.ext = true; liveSet('ext', d.label || 'Agent'); deckPush(deck.log, { text: '[' + (d.label || 'AGENT') + '] ' + (d.project || ''), err: false }, 200); ccState(T('External agent is working…')); }
    else if (d.kind === 'agent-line') { if (deck.live) deck.live.lines++; deckPush(deck.log, { text: String(d.line || '').slice(0, 400), ansi: typeof d.ansi === 'string' ? d.ansi.slice(0, 1600) : null, err: false, src: 'ext' }, 200); }
    else if (d.kind === 'agent-end') { cc.running = false; cc.ext = false; liveSet(null); deckPush(deck.log, { text: '[' + (d.agent || 'agent') + '] ' + (d.ok ? 'done' : 'ended: ' + (d.reason || 'failed')) + (d.deleted && d.deleted.length ? ' · deletions not applied: ' + d.deleted.join(', ') : '') + (d.conflicts ? ' · changed in your working copy: ' + d.conflicts.join(', ') : '') + ' · ' + (d.seconds || 0) + 's', err: !d.ok }, 200);
      note = d.ok ? T('Approval request created. Approve it in Approvals to apply.') : (d.message || d.reason || T('Failed')); }
    else if (d.kind === 'end') { cc.running = false; liveSet(null); deckPush(deck.log, { text: '[MERGEN CODE] ' + (d.ok ? (d.approvalId ? 'proposed (not done: apply, then tests must pass)' : 'done') : 'ended: ' + (d.reason || 'failed')), err: !d.ok }, 200);
      note = d.ok ? (d.approvalId ? T('Approval request created. Approve it in Approvals to apply.') : d.mode === 'propose' && d.files === 0 ? T('No changes were proposed.') : T('Done.')) : (d.message || d.reason || T('Failed')); }
    if ((d.kind === 'end' && d.ok && d.approvalId) || (d.kind === 'agent-end' && d.ok)) cc.awaiting = true; else if (d.kind === 'applied' || d.kind === 'restored') cc.awaiting = false;   // K7 durum noktasi
    if (d.kind === 'applied' && cc.diff && cc.diff.id === d.changeId) { (d.files || []).forEach(function (p) { cc.diff.files.forEach(function (x) { if (x.path === p) x.applied = true; }); }); ccDiffPaint(); }   // K5
    ccControls(); if (note) ccState(note, (d.kind === 'end' || d.kind === 'run-end') && !d.ok); deckPaint('log');
  }

  // ---------------- Komut paleti (guvenli HUD komutlari; riskli islem calistirmaz) ----------------
  var COMMANDS = [
    { id: 'studio', label: 'Open Video Studio', run: function () { openStudio(); } },
    { id: 'approvals', label: 'Show Approval Queue', run: function () { toggleApprovals(true); } },
    { id: 'f-brief', label: 'Focus Daily Briefing', run: function () { focusCard(q(CARDS.briefing)); q(CARDS.briefing).focus(); } },
    { id: 'f-rev', label: 'Focus Revenue Hub', run: function () { focusCard(q(CARDS.revenue)); q(CARDS.revenue).focus(); } },
    { id: 'f-soc', label: 'Focus Social Metrics', run: function () { focusCard(q(CARDS.metrics)); q(CARDS.metrics).focus(); } },
    { id: 'f-nl', label: 'Focus Neural Link', run: function () { focusCard(q(CARDS.neural)); q(CARDS.neural).focus(); } },
    { id: 'lang', label: 'Set HUD language', run: function () { togglePop('hxSettings', $('hxSetBtn'), true); $('hxLang') && $('hxLang').focus(); } },
    { id: 'dev', label: 'Toggle Developer Pro view', run: function () { setPref('devView', !prefs.devView); } },
    { id: 'density', label: 'Set density', run: function () { togglePop('hxSettings', $('hxSetBtn'), true); $('hxDensity') && $('hxDensity').focus(); } },
    { id: 'motion', label: 'Set motion', run: function () { togglePop('hxSettings', $('hxSetBtn'), true); $('hxMotion') && $('hxMotion').focus(); } },
    { id: 'inbox', label: 'Open Inbox', run: function () { openInbox(); } },
    { id: 'hub', label: 'Open System hub', run: function () { openHub(); } },
    { id: 'cards', label: 'Choose home cards', run: function () { openCardPicker(); } },
    // Sik aranan ayarlar sade adlariyla (2026-10-16): ilgili sayfayi acar; hicbir ayari degistirmez
    { id: 's-cost', label: 'Spending limit', run: function () { openPage('/llm#set-cost'); } },
    { id: 's-quiet', label: 'Quiet hours', run: function () { openPage('/review#quiet'); } },
    { id: 's-voice', label: 'Voice replies', run: function () { togglePop('hxSettings', $('hxSetBtn'), true); var d = q('#hxSettings .hx-settings-more'); if (d) d.open = true; var r = $('hxVoiceRepliesRow'), b = r && r.querySelector('button,input'); if (b) b.focus(); } },
    { id: 'clip-sum', label: 'Summarize clipboard', run: function () { clipboardTo('Summarize the attached clipboard text.'); } },
    { id: 'clip-tr', label: 'Translate clipboard', run: function () { clipboardTo('Translate the attached clipboard text. If it is Turkish translate to English, otherwise to Turkish.'); } },
    { id: 'clip-fix', label: 'Fix clipboard text', run: function () { clipboardTo('Fix spelling and grammar in the attached clipboard text; keep the meaning and language.'); } },
    // Kod modu K1: Mergen Code dugmelerine basar (yeni uc yok; test ve dongu yine yalniz onay istegi acar)
    { id: 'cc-ask', label: 'Code: ask about this project', run: function () { ccGo(); } },
    { id: 'cc-prop', label: 'Code: propose changes', run: function () { ccGo('hxCcEdit'); } },
    { id: 'cc-test', label: 'Code: tests (approval)', run: function () { ccGo('hxCcRun'); } },
    { id: 'cc-loop', label: 'Code: test-fix loop (approval)', run: function () { ccGo('hxCcLoop'); } },
    { id: 'cc-stop', label: 'Code: stop', run: function () { ccGo('hxCcStop'); } },
    { id: 'cc-keys', label: 'Code: keyboard shortcuts', run: function () { ccGo(null, true); } },
    { id: 'notif', label: 'Open notification settings', run: function () { togglePop('hxSettings', $('hxSetBtn'), true); var n = $('hxNotifRow'); n && n.querySelector('button') && n.querySelector('button').focus(); } },
    { id: 'meeting', label: 'Meeting Companion', run: function () { if (window.openMeetingCompanion) window.openMeetingCompanion(); else if (window.openSheet) window.openSheet('/meeting', 'Meeting Companion'); } },
    { id: 'event-feed', label: 'Event feed', run: function () { if (window.openEventFeed) window.openEventFeed(); else { var el = $('logBtn'); if (el) el.click(); } } },
  ];
  // Kod modu K3: genel soruyu ana sohbet kutusuna tasir ve odagi verir; GONDERMEZ (bu katman sohbet istegi gondermez — test kurali).
  // Kullanici ana kutuda Enter'a basar; yerel komut, ayar ve onay kurallari ana sohbette aynen calisir.
  function hudChat(text) { var inp = $('input'); if (!inp || inp.disabled) return false; inp.value = text; try { inp.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {} inp.focus(); return true; }
  function ccGo(btn, keys) {
    var go = function () { var p = $('hxCcPrompt'); if (!p) return; if (keys) ccKeys(true); if (btn && $(btn) && !$(btn).disabled) $(btn).click(); else if (!p.disabled) p.focus(); };
    if (prefs.view !== 'developer') { setPref('view', 'developer'); setTimeout(go, 400); } else go();
  }
  var RISKY = /\b(trade|order|buy|sell|publish|upload|post|send|oauth|connect|run workflow|manual run|render|delete|al|sat|yayınla|yayinla|gönder|gonder|çalıştır|calistir)\b/i;
  var palSel = 0;
  function openPalette() {
    var ov = $('hxPalette'); if (!ov.hidden) return; ov.hidden = false; palSel = 0; var inp = $('hxPalIn'); inp.value = ''; renderPalette('');
    trap(ov, closePalette, document.activeElement);
  }
  function closePalette() { $('hxPalette').hidden = true; untrap($('hxPalette')); }
  // Sayfalar: tepsideki her giris palette de aranir (Ingilizce veya secili dildeki adiyla). Secim mevcut sheet'i acar; hicbir islem calistirmaz.
  function pageCommands() { var out = []; document.querySelectorAll('#hxTray a[data-sheet]').forEach(function (a, i) { if (a.getAttribute('aria-disabled') === 'true') return; out.push({ id: 'pg-' + i, label: a.getAttribute('data-sheet'), page: true, run: function () { a.click(); } }); }); return out; }
  function allCommands() { return COMMANDS.concat(pageCommands()); }
  // Arama, arayuz dili ne olursa olsun katalogdaki butun dillerde eslesir ("onay" yazinca Approvals bulunur)
  // fold: dil bagimsiz katlama (Turkce I/ı/İ tuzagi: "idea" ile "Idea" eslessin)
  function fold(s) { return String(s == null ? '' : s).toLowerCase().replace(/\u0307/g, '').replace(/\u0131/g, 'i'); }
  function anyLang(label) { var row = null; for (var i = 0; i < I.ROWS.length; i++) if (I.ROWS[i][0] === label) { row = I.ROWS[i]; break; } return fold((row || [label]).join('\n')); }
  function paletteMatches(qs) { qs = fold(qs).trim(); return allCommands().filter(function (c) { return !qs || c.label.toLowerCase().indexOf(qs) >= 0 || anyLang(c.label).indexOf(qs) >= 0; }); }
  function renderPalette(qs) {
    var list = $('hxPalList'); var m = paletteMatches(qs); if (palSel >= m.length) palSel = 0;
    var risky = RISKY.test(qs || '');
    list.innerHTML = (risky ? '<li role="option" aria-disabled="true" class="hx-note">' + esc(T('Risky actions always go through the Approval Queue.')) + '</li>' : '') +
      m.map(function (c, i) { return '<li role="option" id="hxPal-' + c.id + '" data-id="' + c.id + '" aria-selected="' + (i === palSel) + '">' + esc(T(c.label)) + '</li>'; }).join('');
    $('hxPalIn').setAttribute('aria-activedescendant', m[palSel] ? 'hxPal-' + m[palSel].id : '');
    list.querySelectorAll('li[data-id]').forEach(function (li) { li.onclick = function () { runCommand(li.getAttribute('data-id')); }; });
  }
  function runCommand(id) { var c = allCommands().filter(function (x) { return x.id === id; })[0]; if (!c) return; closePalette(); c.run(); }
  function setupPalette() {
    var inp = $('hxPalIn');
    inp.oninput = function () { palSel = 0; renderPalette(inp.value); };
    inp.onkeydown = function (e) {
      var m = paletteMatches(inp.value);
      if (e.key === 'ArrowDown') { e.preventDefault(); palSel = (palSel + 1) % Math.max(1, m.length); renderPalette(inp.value); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); palSel = (palSel - 1 + m.length) % Math.max(1, m.length); renderPalette(inp.value); }
      else if (e.key === 'Enter') { e.preventDefault(); if (m[palSel]) runCommand(m[palSel].id); }
    };
    $('hxPalette').addEventListener('click', function (e) { if (e.target === $('hxPalette')) closePalette(); });
  }

  // ---------------- HUD v2 panelleri: Gelen Kutusu, Sistem merkezi, kart secici ----------------
  // Tek ortak katman. Yalniz okur ve mevcut sayfalari acar: onay vermez, istek olusturmaz, hicbir araci baslatmaz.
  function openPanel(key, title, html, wire) {
    var ov = $('hxPanel');
    if (!ov) {
      ov = document.createElement('div'); ov.id = 'hxPanel'; ov.className = 'hx-overlay'; ov.hidden = true; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-labelledby', 'hxPanelT');
      var m = document.createElement('div'); m.className = 'hx-modal hx-panel'; var hd = document.createElement('header'), h2 = document.createElement('h2'), x = document.createElement('button'), bd = document.createElement('div');
      h2.id = 'hxPanelT'; x.type = 'button'; x.className = 'cbtn'; x.id = 'hxPanelX'; x.setAttribute('aria-label', 'Close'); x.textContent = '\u00d7'; bd.className = 'hx-pbody'; bd.id = 'hxPanelB';
      hd.appendChild(h2); hd.appendChild(x); m.appendChild(hd); m.appendChild(bd); ov.appendChild(m); document.body.appendChild(ov);
      ov.addEventListener('click', function (e) { if (e.target === ov) closePanel(); }); x.onclick = closePanel;
    }
    ov.setAttribute('data-k', key); $('hxPanelT').textContent = T(title); $('hxPanelB').innerHTML = html; if (wire) wire($('hxPanelB'));
    if (ov.hidden) { ov.hidden = false; trap(ov, closePanel, document.activeElement); }
  }
  function closePanel() { var ov = $('hxPanel'); if (!ov || ov.hidden) return; ov.hidden = true; untrap(ov); }
  function panelIs(key) { var ov = $('hxPanel'); return !!ov && !ov.hidden && ov.getAttribute('data-k') === key; }
  // href "/llm#set-cost": sayfa acilir ve hud-surface.js adresteki #hedefe kaydirir (Gelismis bolum kapaliysa acar); yalniz gorunum
  function openPage(href) { var parts = String(href).split('#'), a = q('#hxTray a[data-sheet][href="' + parts[0] + '"]'); closePanel(); if (!a) return; a.click();
    var f = $('shF'); if (parts[1] && f && f.src) f.src = f.src.split('#')[0] + '#' + parts[1]; }
  function wireOpen(b) { b.querySelectorAll('[data-open]').forEach(function (x) { x.onclick = function () { var trg = x.getAttribute('data-open'); if (trg === '/studio' || trg === 'studio' || trg === '#studio') { closePanel(); var sh = $('sheet'); if (sh) sh.classList.remove('on'); openStudio(); return; } openPage(trg); }; });
    // Onizleme: satira tiklayinca ayrinti acilir (salt-okunur metin; karar ilgili sayfada)
    b.querySelectorAll('li.has').forEach(function (li) { var t = function () { var p = li.querySelector('.hx-pre'); if (!p) return; p.hidden = !p.hidden; li.setAttribute('aria-expanded', String(!p.hidden)); }; li.onclick = t; li.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); t(); } }; }); }
  // Gelen Kutusu: bekleyen her seyin tek listesi. rows: null = yukleniyor, false = uc yok, dizi = [baslik, ayrinti]
  var inbox = { backlog: null, sug: null };
  function inboxSection(title, href, rows, empty) {
    var n = rows ? rows.length : null;
    return '<section class="hx-ibx"><h3><span>' + esc(T(title)) + '</span>' + (n == null ? '' : '<b' + (n ? ' class="hot"' : '') + '>' + n + '</b>') + '<button type="button" data-open="' + href + '">' + esc(T('Open')) + '</button></h3>' +
      (rows === null ? '<p class="hx-note">' + esc(T('Loading…')) + '</p>' : rows === false ? '<p class="hx-note">' + esc(T('Activates after the next Mergen restart')) + '</p>' : !n ? '<p class="hx-note">' + esc(T(empty)) + '</p>' :
        '<ul>' + rows.slice(0, 5).map(function (r) { return '<li' + (r[2] ? ' class="has" tabindex="0" role="button" aria-expanded="false"' : '') + '><span>' + esc(r[0]) + '</span><small>' + esc(r[1] || '') + '</small>' + (r[2] ? '<p class="hx-pre" hidden>' + esc(r[2]) + '</p>' : '') + '</li>'; }).join('') + (n > 5 ? '<li class="more">+' + (n - 5) + '</li>' : '') + '</ul>') + '</section>';
  }
  function renderInbox() {
    var ap = (model.pendingRows || []).map(function (a) { return ['#' + a.id + ' ' + a.tool, String(a.ts || '').slice(5, 16), [a.reason, String(a.args || '').slice(0, 600)].filter(Boolean).join('\n')]; });
    openPanel('inbox', 'Inbox', panelNav(0) + '<p class="hx-note">' + esc(T('Read-only overview. Decisions are made on each page.')) + '</p>' +
      inboxSection('Approvals', '/approvals', ap, 'No pending approvals') + inboxSection('Idea backlog', '/backlog', inbox.backlog, 'Nothing waiting.') + inboxSection('Suggestions', '/suggestions', inbox.sug, 'Nothing waiting.') +
      '<section class="hx-ibx"><h3><span>' + esc(T('Activation Requests')) + '</span><button type="button" data-open="/approvals#activation">' + esc(T('Open')) + '</button></h3></section>', function (b) { wireOpen(b); wirePanelNav(b); });
  }
  // Ek pencereler (Gelen Kutusu, Sistem merkezi) da ana baslik seridini ve geri donus dugmelerini tasir: ait oldugu basliga don, HUD'a don
  function panelNav(i) { var ar = AREAS[i]; return areaStrip(ar) + '<div class="hx-pback"><button type="button" data-pback="area" data-i="' + i + '">← ' + esc(T(ar[0])) + '</button><button type="button" data-pback="hud">' + esc(T('Back to HUD')) + '</button></div>'; }
  function wirePanelNav(b) { wireAreas(b); b.querySelectorAll('[data-pback]').forEach(function (x) { x.onclick = function () { if (x.getAttribute('data-pback') === 'hud') closePanel(); else openArea(AREAS[+x.getAttribute('data-i')]); }; }); }
  function openInbox() {
    renderInbox(); var again = function () { if (panelIs('inbox')) renderInbox(); };
    getJSON('/api/render-backlog').then(function (d) { inbox.backlog = ((d && d.items) || []).map(function (i) { return [i.title, i.status, [i.channel, i.kind, i.reasonCode, i.since, i.score != null ? 'score ' + i.score : ''].filter(Boolean).join(' \u00b7 ')]; }); again(); }).catch(function () { inbox.backlog = false; again(); });
    getJSON('/api/suggestions').then(function (d) { inbox.sug = ((d && d.cards) || []).map(function (c) { return [c.title, '', c.detail]; }); model.sugCount = inbox.sug.length; homePills(); again(); }).catch(function () { inbox.sug = false; again(); });
  }
  // Sistem merkezi: tepsideki sistem sayfalari; girisler tepsiden okunur (ikinci bir liste tutulmaz).
  // Sadelestirme (kullanici karari 2026-10-16, docs/SISTEM-MERKEZI-SADELESTIRME-PLANI.md): ilk grup gundelik sayfalardir ve alti gorev kartiyla acilir;
  // digerleri kapali "Gelismis" bolumunde durur. Hicbir sayfa kaybolmaz: Gelismis'te tepsinin diger basliklari da vardir.
  var HUB = [['Everyday settings', ['/settings', '/llm', '/permissions', '/pcuse', '/integrations', '/voice-tr', '/mind', '/privacy', '/remote', '/accounts']], ['Security & operations', ['/safety', '/operator', '/review']], ['Skills & automation', ['/skills', '/factory', '/automation', '/store']], ['Developer & setup', ['/devops', '/capabilities', '/voice-packs', '/welcome', '/tour', '/self-test']]];
  function openHub() {
    var page = function (href) { return q('#hxTray a[data-sheet][href="' + href + '"]'); };
    var name = function (href) { var a = page(href); return a ? T(a.getAttribute('data-sheet')) : href; };
    var tile = function (href) { var a = page(href); if (!a) return '';
      return '<button type="button" class="hx-tile' + (a.getAttribute('aria-disabled') === 'true' ? ' off' : '') + '" data-open="' + href + '"><svg class="i" aria-hidden="true"><use href="#' + esc(a.getAttribute('data-tray')) + '"/></svg><span>' + esc(T(a.getAttribute('data-sheet'))) + '</span></button>'; };
    var att = hubAttention(), hot = {}; att.forEach(function (x) { if (x[2]) hot[x[2]] = true; });
    // Her sayfaya tek yerden (kullanici karari 2026-10-25): bes ana baslikta olan sayfa burada tekrar gosterilmez; yalniz baslıksiz sayfalar kalir
    var inArea = {}; AREAS.forEach(function (ar) { ar[1].forEach(function (h) { inArea[h] = true; }); });
    var own = function (list) { return list.filter(function (h) { return !inArea[h]; }); };
    var cards = HUB_CARDS.map(function (c) { return [c[0], c[1], c[2], own(c[3]), c[4]]; }).filter(function (c) { return c[3].length; });
    var card = function (c) { return '<div class="hx-hcard" data-k="' + c[0] + '"><button type="button" class="hx-hcmain" data-open="' + c[3][0] + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + c[4] + '</svg><b>' + esc(T(c[1])) + '</b><span>' + esc(T(c[2])) + '</span>' +
      (hot[c[0]] ? '<em class="hx-hcpill">' + esc(T('Attention')) + '</em>' : '') + '</button>' +
      (c[3].length > 1 ? '<div class="hx-hclinks">' + c[3].map(function (h) { return '<button type="button" data-open="' + h + '">' + esc(name(h)) + '</button>'; }).join('') + '</div>' : '') + '</div>'; };
    var rest = TGROUPS.filter(function (grp) { return grp !== HUB[0]; }), adv = rest.slice(rest.length - HUB.length + 1).concat(rest.slice(0, rest.length - HUB.length + 1))
      .map(function (grp) { return [grp[0], own(grp[1])]; }).filter(function (grp) { return grp[1].length; });
    var n = adv.reduce(function (s, grp) { return s + grp[1].length; }, 0), advOpen = false; try { advOpen = localStorage.getItem(HUB_ADV_KEY) === '1'; } catch (e) {}
    openPanel('hub', 'System hub', panelNav(3) + '<div class="hx-hubok' + (att.length ? ' warn' : '') + '" role="status"><span class="led" aria-hidden="true"></span><b>' + esc(att.length ? T('Needs your attention') + ' \u00b7 ' + att.length : T('Everything is fine')) + '</b>' +
      (att.length ? '<span class="items">' + att.map(function (x) { return '<button type="button" data-open="' + x[1] + '">' + esc(x[0]) + '</button>'; }).join('') + '</span>' : '') + '</div>' +
      '<input type="search" class="hx-hubsearch" id="hxHubSearch" placeholder="' + esc(T('Search pages, settings, actions…')) + '" aria-label="' + esc(T('Search pages, settings, actions…')) + '" autocomplete="off">' +
      '<div class="hx-hcards">' + cards.map(card).join('') + '</div>' +
      '<details class="hx-hubadv"' + (advOpen ? ' open' : '') + '><summary><h3>' + esc(T('Advanced')) + '</h3><small>' + n + ' \u00b7 ' + esc(T('development, audit, troubleshooting')) + '</small></summary>' +
      '<p class="hx-note">' + esc(T('This section is for development, auditing and troubleshooting. Not needed for everyday use.')) + '</p>' +
      adv.map(function (grp, index) { return '<details class="hx-hubg"' + (index === 0 ? ' open' : '') + '><summary><h3>' + esc(T(grp[0])) + '</h3><span class="hx-hubcount">' + grp[1].length + '</span></summary><div class="hx-tiles">' + grp[1].map(tile).join('') + '</div></details>'; }).join('') + '</details>',
      function (b) { wireOpen(b); wirePanelNav(b); var d = b.querySelector('.hx-hubadv'), s = b.querySelector('#hxHubSearch'); if (d) d.addEventListener('toggle', function () { try { localStorage.setItem(HUB_ADV_KEY, d.open ? '1' : '0'); } catch (e) {} });
        if (s) s.oninput = function () { var q = fold(s.value).trim(); b.querySelectorAll('.hx-hcard,.hx-tile').forEach(function (el) { el.hidden = !!(q && fold(el.textContent).indexOf(q) < 0); }); if (q && d) { d.open = true; b.querySelectorAll('.hx-hubg').forEach(function (g) { g.open = !!g.querySelector('.hx-tile:not([hidden])'); }); } }; });
  }
  // Gorev kartlari: [anahtar, baslik, aciklama, sayfalar, simge yolu]. Ilk sayfa karta tiklayinca acilir; digerleri kartin altinda kisa yoldur.
  var HUB_CARDS = [
    ['brain', 'Mergen\u2019s brain', 'Which AI model runs and how much it may spend', ['/llm'], '<path d="M9 3a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 3 3h1V3z"/><path d="M15 3a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-3 3h-1V3z"/>'],
    ['acts', 'What Mergen may do', 'Your permissions, actions that ask first, using your computer', ['/permissions', '/pcuse'], '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/><path d="M9 12l2 2 4-4"/>'],
    ['accts', 'Accounts & connections', 'Google, social media and your other accounts', ['/integrations', '/accounts'], '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1"/><path d="M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>'],
    ['voice', 'Voice & conversation', '\u201cHey Mergen\u201d, spoken replies, speech language, quiet hours', ['/voice-tr', '/review'], '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'],
    ['data', 'Privacy & my data', 'What Mergen remembers, data leaving your computer, export', ['/mind', '/privacy'], '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'],
    ['phone', 'Phone access', 'Pair your phone, see open sessions', ['/remote'], '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>']];
  var HUB_ADV_KEY = 'mergen.hud.hubAdv.v1';
  // Dikkat isteyenler: yalniz ana ekranda zaten olan bilgiden (yeni uc yok). [metin, sayfa, kart]
  function hubAttention() {
    var out = [], cl = $('sCloud'), lo = $('sLocal'), co = $('sCost');
    if (model.kill === true) out.push([T('Kill switch is on'), '/safety', null]);
    if (model.pending) out.push([T('Approvals waiting') + ' \u00b7 ' + model.pending, '/approvals', null]);
    if (cl && lo && /\bbad\b/.test(cl.className) && /\boff\b/.test(lo.className)) out.push([T('No AI model ready'), '/llm', 'brain']);
    if (co && /\b(bad|warn)\b/.test(co.className)) out.push([T('Spending limit') + ' ' + co.textContent.trim(), '/llm', 'brain']);
    return out;
  }
  // Kart secici: ana ekranda hangi kartlarin gorunecegi (yalniz gorunum; tercih bu tarayicida saklanir)
  function openCardPicker() {
    openPanel('cards', 'Home cards', '<p class="hx-note">' + esc(T('Shown on the home screen. Display only.')) + '</p><div class="hx-cardpick">' + prefs.cards.concat(P.SCHEMA.cards.list.filter(function (k) { return prefs.cards.indexOf(k) < 0; })).map(function (k) { return '<label data-k="' + k + '"><input type="checkbox" data-card="' + k + '"' + (prefs.cards.indexOf(k) >= 0 ? ' checked' : '') + '><span>' + esc(T(CARD_NAMES[k])) + '</span><button type="button" data-mv="-1" aria-label="' + esc(T('Move up')) + '">\u25b2</button><button type="button" data-mv="1" aria-label="' + esc(T('Move down')) + '">\u25bc</button></label>'; }).join('') + '</div>',
      function (b) { b.querySelectorAll('button[data-mv]').forEach(function (m) { m.onclick = function (e) { e.preventDefault(); var k = m.parentNode.getAttribute('data-k'), cur = prefs.cards.slice(), i = cur.indexOf(k), j = i + Number(m.getAttribute('data-mv')); if (i < 0 || j < 0 || j >= cur.length) return; cur.splice(i, 1); cur.splice(j, 0, k); setPref('cards', cur); renderLinks(); openCardPicker(); }; });
        b.querySelectorAll('input[data-card]').forEach(function (c) { c.onchange = function () { var on = []; b.querySelectorAll('input[data-card]').forEach(function (x) { if (x.checked) on.push(x.getAttribute('data-card')); }); setPref('cards', on); renderLinks(); }; });
        // Surukle birak: gosterilen bir kart baska bir kartin ustune birakilinca onun yerine gecer (ok dugmeleri klavye icin kalir)
        var dragK = null; b.querySelectorAll('.hx-cardpick label').forEach(function (l) { var k = l.getAttribute('data-k'); if (prefs.cards.indexOf(k) < 0) return; l.draggable = true;
          l.ondragstart = function (e) { dragK = k; l.classList.add('drag'); try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', k); } catch (x) {} };
          l.ondragend = function () { dragK = null; b.querySelectorAll('.hx-cardpick label').forEach(function (x) { x.classList.remove('drag', 'over'); }); };
          l.ondragover = function (e) { if (!dragK || dragK === k) return; e.preventDefault(); l.classList.add('over'); }; l.ondragleave = function () { l.classList.remove('over'); };
          l.ondrop = function (e) { e.preventDefault(); var from = dragK; dragK = null; if (!from || from === k) return; var next = moveCard(prefs.cards, from, k); if (!next) return; setPref('cards', next); renderLinks(); openCardPicker(); }; }); });
  }
  // Saf: from kartini to kartinin yerine tasir (aradakiler kayar). Gecersiz girdi = null.
  function moveCard(list, from, to) { var cur = (list || []).slice(), i = cur.indexOf(from), j = cur.indexOf(to); if (i < 0 || j < 0 || i === j) return null; cur.splice(i, 1); cur.splice(j, 0, from); return cur; }
  // Pano yardimcisi: panodaki metin yerel bir EK olarak yuklenir (dis icerik sayilir; icindeki talimatlar uygulanmaz) ve giris kutusuna istek yazilir.
  // Mesaji GONDERMEZ: kullanici bakip gonderir. Pano yalniz bu komut calistirildiginda okunur.
  function clipboardTo(request) {
    var input = $('input'); if (!input || !navigator.clipboard || !navigator.clipboard.readText) { hudToast(T('Clipboard is empty or not readable.')); return; }
    navigator.clipboard.readText().then(function (text) {
      text = String(text || '').slice(0, 200000); if (!text.trim() || typeof DataTransfer === 'undefined') { hudToast(T('Clipboard is empty or not readable.')); return; }
      var dt = new DataTransfer(); dt.items.add(new File([text], 'clipboard.txt', { type: 'text/plain' })); input.value = request; input.focus();
      document.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    }).catch(function () { hudToast(T('Clipboard is empty or not readable.')); });
  }
  // Ana ekran rozetleri: Start Day (brifing basliginda), Oneri Karti (video preview altinda) ve aylik gelir hedefi yuzdesi. Salt-okunur; tiklayinca ilgili yer acilir.
  function homePills() {
    var put = function (cardSel, id, text, fn, hot) { var ph = q(cardSel + ' .ph'); if (!ph) return; var b = $(id); if (!text) { if (b) b.remove(); return; } if (!b) { b = mk('button', id, 'hx3-pill'); ph.appendChild(b); b.onclick = function (e) { e.stopPropagation(); fn(); }; } if (b.getAttribute('data-l') !== text) { b.setAttribute('data-l', text); b.textContent = text; } b.classList.toggle('hot', !!hot); };
    var eve = new Date().getHours() >= 17;
    // Oneri rozetini brifing basligindan kaldir: Start Day basliga tek basina rahatca sigsin, tasmasin
    var oldSug = $('hx3Sug'); if (oldSug) oldSug.remove();
    put(CARDS.briefing, 'hx3BriefAct', v2.on ? T(eve ? 'End of day' : 'Start day') : '', function () {
      var cmd = eve ? 'Gün sonu özetini çıkar, bekleyen onayları ve yarının planını özetle.' : 'Sabah brifingimi hazırla: takvim, bekleyen onaylar ve günün en önemli 3 önceliği.';
      var inp = $('input'), btn = $('send');
      if (inp) {
        inp.value = cmd;
        if (btn && typeof btn.click === 'function') {
          btn.click();
        } else {
          inp.focus();
        }
      } else {
        openPage('/review');
      }
    }, false);
    renderSugCard();
    var g = model.goal; put(CARDS.revenue, 'hx3Goal', v2.on && g && g.goalSet ? T('Goal') + ' ' + Math.round(Number(g.percent) || 0) + '%' : '', function () { openPage('/operations'); }, g && g.reached);
  }
  function renderSugCard() {
    var c = $('hx3SugCard'); if (!c) return;
    var b = $('sugBadge'), l = $('sugLead'), btn = $('sugOpenBtn');
    var cnt = model.sugCount || 0;
    if (b) b.textContent = cnt ? (cnt + ' ' + (I.LANG === 'tr' ? 'AKTİF ÖNERİ' : 'ACTIVE')) : (I.LANG === 'tr' ? 'DURUM OLAĞAN' : 'STANDBY');
    if (l) l.textContent = cnt ? (I.LANG === 'tr' ? (cnt + ' adet sistem iyileştirmesi ve operasyonel öneri hazır.') : (cnt + ' suggestions ready for review.')) : (I.LANG === 'tr' ? 'Tüm operasyonlar olağan akışında devam ediyor.' : 'All systems operating within normal parameters.');
    if (btn) btn.onclick = function (e) { e.stopPropagation(); openInbox(); };
  }
  function loadHome() { getJSON('/api/suggestions').then(function (d) { model.sugCount = ((d && d.cards) || []).length; homePills(); }).catch(function () {}); getJSON('/api/revenue-goals').then(function (d) { model.goal = d || null; homePills(); }).catch(function () {}); }
  // Canli bant: son yenilenme saati ve bir sonraki yenilemeye kalan sure (bant icerigi degistikce guncellenir)
  var feed = { at: 0, timer: null, every: 90 };
  function feedStamp() {
    var tk = q('.ticker'), tr = $('tickTrack'); if (!tk || !tr || $('hxFeedAt')) return; var el = mk('span', 'hxFeedAt', 'hx-feedat'); el.setAttribute('aria-live', 'off'); tk.appendChild(el);
    var draw = function () { if (!feed.at) { el.textContent = ''; return; } var d = new Date(feed.at), left = Math.max(0, feed.every - Math.round((Date.now() - feed.at) / 1000)); var p = function (n) { return String(n).padStart(2, '0'); };
      el.textContent = T('Updated') + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ' \u00b7 ' + Math.floor(left / 60) + ':' + p(left % 60); };
    new MutationObserver(function () { feed.at = Date.now(); draw(); }).observe(tr, { childList: true }); if (tr.children.length > 1) feed.at = Date.now(); feed.timer = setInterval(draw, 1000); draw();
  }
  // Tepsi: 28 giris sekiz baslik altinda. Baslik secilince (uzerine gelme, odak veya tiklama) sayfalari yaninda acilir.
  // Mevcut girisler YENIDEN YAZILMAZ: ayni <li><a data-sheet> ogeleri yeni basliklarin altina tasinir; hepsi tepsinin icinde kalir (arama ve sayfa acma ayni).
  var TGROUPS = [['Inbox', ['/approvals', '/activation', '/backlog', '/suggestions', '/receipt']], ['Video', ['/longform', '/gallery']], ['Social & products', ['/social', '/products']], ['Revenue', ['/operations', '/business', '/creator', '/performance', '/workflow-cost']]].concat(HUB);
  var trayCloseGroups = null;
  // Cekmece (kullanici karari 2026-10-10): sekiz baslik yerine en cok kullanilan birkac giris + "Tum sayfalar" (Sistem merkezi).
  // Diger sayfalar yalniz Sistem merkezinde ve Ctrl+K aramasinda durur; baglantilari DOM'da kalir (gizli), cunku sayfalar onlar uzerinden acilir.
  // [baslik, sayfalar, ek dugme]. Today'de Gelen Kutusu, Settings'te Sistem merkezi (Gelismis: butun sayfalar) ek dugmedir.
  var AREAS = [
    ['Today', ['/approvals', '/suggestions', '/receipt'], 'inbox'],
    ['Create', ['/longform', '/social', '/operations', '/gallery']],
    ['Automation', ['/skills', '/automation']],
    ['Settings', ['/settings', '/llm', '/permissions', '/integrations', '/privacy'], 'hub'],
    ['Help', ['/tour', '/self-test', '/welcome']]
  ];
  function openArea(ar) {
    var tile = function (href) { var a = q('#hxTray a[data-sheet][href="' + href + '"]'); if (!a) return '';
      return '<button type="button" class="hx-tile' + (a.getAttribute('aria-disabled') === 'true' ? ' off' : '') + '" data-open="' + href + '"><svg class="i" aria-hidden="true"><use href="#' + esc(a.getAttribute('data-tray')) + '"/></svg><span>' + esc(T(a.getAttribute('data-sheet'))) + '</span></button>'; };
    var extra = ar[2] === 'inbox' ? ['t-inbox', 'Inbox'] : ar[2] === 'hub' ? ['t-settings', 'System hub'] : null;
    var x = extra ? '<button type="button" class="hx-tile" data-area-x="1"><svg class="i" aria-hidden="true"><use href="#' + extra[0] + '"/></svg><span>' + esc(T(extra[1])) + '</span></button>' : '';
    openPanel('area', ar[0], areaStrip(ar) + '<div class="hx-tiles">' + x + ar[1].map(tile).join('') + '</div>', function (b) { wireOpen(b); wireAreas(b); var e = b.querySelector('[data-area-x]'); if (e) e.onclick = function () { closePanel(); if (ar[2] === 'inbox') openInbox(); else openHub(); }; });
  }
  // Baslik gezintisi (kullanici karari 2026-10-25): sayfa penceresinin ve baslik panelinin ustunde bes ana baslik; sayfa penceresinde
  // ayrica o basligin sayfalari. Cekmece acmadan ve yeni pencere acmadan gecilir; ana basliga basmak o basligin paneline doner. Yalniz gorunum.
  function areaOf(href) {
    var p = String(href || '').split(/[?#]/)[0];
    for (var i = 0; i < AREAS.length; i++) if (AREAS[i][1].indexOf(p) >= 0) return AREAS[i];
    if (['/activation', '/review'].indexOf(p) >= 0) return AREAS[0];
    if (['/backlog', '/products', '/creator', '/performance', '/revenue-launch', '/launch'].indexOf(p) >= 0) return AREAS[1];
    if (['/store', '/factory', '/workflow-cost', '/devops'].indexOf(p) >= 0) return AREAS[2];
    if (['/accounts', '/mind', '/pcuse', '/safety', '/remote', '/voice-tr', '/operator'].indexOf(p) >= 0) return AREAS[3];
    if (['/capabilities'].indexOf(p) >= 0) return AREAS[4];
    return null;
  }
  function areaStrip(cur) { return '<div class="hx-areanav" role="tablist" aria-label="' + esc(T('Main sections')) + '">' + AREAS.map(function (ar, i) { return '<button type="button" role="tab" data-area="' + i + '" aria-selected="' + (ar === cur) + '">' + esc(T(ar[0])) + '</button>'; }).join('') + '</div>'; }
  function wireAreas(b) { b.querySelectorAll('[data-area]').forEach(function (x) { x.onclick = function () { var sh = $('sheet'); if (sh && sh.classList.contains('on') && window.closeSheet) window.closeSheet(); openArea(AREAS[+x.getAttribute('data-area')]); }; }); }
  function sheetNav() {
    var f = $('shF'), box = q('#sheet .hd .tabs2'); if (!f || !box) return;
    var u = (f.getAttribute('src') || '').replace(/^https?:\/\/[^/]+/, '').split(/[?#]/)[0], ar = areaOf(u);
    var pages = ar ? ar[1].map(function (h) { var a = q('#hxTray a[data-sheet][href="' + h + '"]'); return a ? '<button type="button" data-u="' + h + '"' + (h === u ? ' class="on" aria-current="page"' : '') + '>' + esc(T(a.getAttribute('data-sheet'))) + '</button>' : ''; }).join('') : '';
    box.classList.add('hx-shnav'); box.innerHTML = areaStrip(ar) + (pages ? '<div class="hx-shpages">' + pages + '</div>' : '');
    wireAreas(box); box.querySelectorAll('[data-u]').forEach(function (b) { b.onclick = function () { if (window.openSheet) window.openSheet(b.getAttribute('data-u'), b.textContent); }; });
  }
  function sheetNavInit() { var f = $('shF'); if (!f || f.__hxNav || typeof MutationObserver === 'undefined') return; f.__hxNav = true; var x = $('shX'); if (x) x.textContent = '← HUD'; new MutationObserver(sheetNav).observe(f, { attributes: true, attributeFilter: ['src'] }); sheetNav(); }
  function trayExtras() {
    sheetNavInit();
    var nav = $('hxTray'), body = nav && nav.querySelector('.hx-traybody'); if (!body || body.querySelector('.hx3-q')) return;
    var ul = mk('ul', null, 'hx3-q');
    var btn = function (icon, label, fn) { var li = mk('li', null, 'hx-tx'), b = mk('button', null, 'hx-tbtn'); b.innerHTML = '<svg class="i" aria-hidden="true"><use href="#' + esc(icon) + '"/></svg><span>' + esc(label) + '</span>'; b.title = label; b.onclick = function () { if (tray) tray.close(); fn(); }; li.appendChild(b); ul.appendChild(li); };
    // U4 (karar 2026-10-24): tepsi icerigi bes baslik; her baslik gruplu liste acar. Eski baglantilar DOM'da gizli kalir (arama ve adresler ayni).
    AREAS.forEach(function (ar) { var a = body.querySelector('a[data-sheet][href="' + ar[1][0] + '"]'); btn(a ? a.getAttribute('data-tray') : 't-approvals', ar[0], function () { openArea(ar); }); });
    body.querySelectorAll('.hx-tgrp').forEach(function (o) { o.hidden = true; });
    body.appendChild(ul); nav.classList.add('hx3-compact');
  }

  // ---------------- Sohbet sonmesi ----------------
  // Kullanici karari (2026-10-10): sohbette yeni girdi olmayinca baloncuklar bir sure sonra SONER (silinmez); fare ustune gelince, yazinca,
  // yeni mesaj gelince ya da Mergen calisirken geri gelir. Yalniz gorunum: mesajlar DOM'da ve gecmiste aynen durur.
  var IDLE_MS = 75000, idleTimer = null;
  function chatWake() { var c = $('chat'); if (!c) return; c.classList.remove('hx-idle'); clearTimeout(idleTimer); idleTimer = setTimeout(function () { var el = $('chat'), inp = $('input'); if (!el) return;
    if ((inp && (inp.value || document.activeElement === inp)) || el.matches(':hover') || el.querySelector('.typing')) { chatWake(); return; } el.classList.add('hx-idle'); }, window.MergenA11y ? window.MergenA11y.ms(IDLE_MS) : IDLE_MS); }   // "daha uzun sure" (V6) acikken uc kat
  function chatIdleInit() { var c = $('chat'), inp = $('input'); if (!c || c.__hxIdle) return; c.__hxIdle = true;
    ['pointerenter', 'pointerdown', 'focusin', 'wheel'].forEach(function (ev) { c.addEventListener(ev, chatWake, { passive: true }); }); if (inp) ['input', 'focus', 'keydown'].forEach(function (ev) { inp.addEventListener(ev, chatWake); });
    if (typeof MutationObserver !== 'undefined') new MutationObserver(chatWake).observe(c, { childList: true, subtree: true }); chatWake(); }

  // ---------------- HUD v3: saydam ust, hizli menu, Ekip karti ----------------
  // Yalniz gorunum. Kill switch dugmesi mevcut acil durdurma dugmesine (index.html #gKill: onay penceresi ve uc orada) basar; burada uc cagrilmaz.
  // Hizli menu yalniz mevcut dugmeleri, panelleri ve tercihleri acar. Ekip karti salt-okunur ozet gosterir; uzman secmek yalniz mesaj kutusunu doldurur.
  var team = { status: null, live: {}, bg: {}, studio: null, stSig: '', timer: null, html: '' }, menuBound = false;
  // Sade menu (kullanici karari 2026-10-25): cekmeceden (bes baslik) acilan sayfalar burada tekrar edilmez; yalniz paneller
  var QM = [['screen', 'PC screen'], ['notify', 'Notifications'], ['log', 'Event feed'], ['cards', 'Cards'], ['timeline', 'Timeline'], ['meeting', 'Meeting Companion']];
  var TEAM_NOTE = 'Mergen orchestrates and hands work to a specialist. Specialists work only when Mergen gives them a task. Choosing one only prefills the message box.';
  function mk(tag, id, cls) { var e = document.createElement(tag); if (id) e.id = id; if (cls) e.className = cls; if (tag === 'button') e.type = 'button'; return e; }
  function placeMenu() {
    var p = $('hx3Menu'), b = $('hx3MenuBtn'); if (!p || !b) return;
    var r = b.getBoundingClientRect(), box = p.getBoundingClientRect(), margin = 12;
    var left = Math.max(margin, Math.min(innerWidth - box.width - margin, r.right - box.width));
    var top = Math.max(margin, Math.min(innerHeight - box.height - margin, r.bottom + 8));
    p.style.left = Math.round(left) + 'px'; p.style.right = 'auto'; p.style.top = Math.round(top) + 'px'; p.style.transform = 'none';
  }
  function toggleMenu(force) { var p = $('hx3Menu'), b = $('hx3MenuBtn'); if (!p) return; var open = force != null ? force : p.hidden; p.hidden = !open; if (b) b.setAttribute('aria-expanded', String(open)); if (open) { placeMenu(); var f = p.querySelector('button'); f && f.focus(); } }
  function quickAction(k) {
    var mb = $('hx3MenuBtn'), press = function (id) { var e = $(id); if (e) { e.click(); return; } if (id === 'logBtn' && window.openEventFeed) window.openEventFeed(); else if (id === 'meetingBtn' && window.openMeetingCompanion) window.openMeetingCompanion(); }; toggleMenu(false);
    if (k === 'screen') press('scrBtn'); else if (k === 'log') press('logBtn'); else if (k === 'setup') press('setupBtn');
    else if (k === 'notify') togglePop('hxNotify', mb, true); else if (k === 'settings') togglePop('hxSettings', mb, true);
    else if (k === 'inbox') openInbox(); else if (k === 'hub') openHub(); else if (k === 'cards') openCardPicker();
    else if (k === 'timeline') { if (window.openSheet) window.openSheet('/timeline', 'Timeline'); else { var at = $('timelineBtn') || q('a[href="/timeline"]'); if (at) at.click(); } }
    else if (k === 'meeting') { if (window.openMeetingCompanion) window.openMeetingCompanion(); else if (window.openSheet) window.openSheet('/meeting', 'Meeting Companion'); else { var am = $('meetingBtn') || q('a[href="/meeting"]'); if (am) am.click(); } }
  }
  function v3Build(cols) {
    var tl = q('.hx-tleft'), corner = q('.hx-top .corner');
    if (tl && !$('hx3Health')) { var hb = mk('button', 'hx3Health', 'hx3-gl'); hb.onclick = function () { var s = $('hxSys'); if (s) focusCard(s); }; tl.appendChild(hb); }
    if (corner && !$('hx3Kill')) {
      var k = mk('button', 'hx3Kill', 'cbtn hx3-kill'); k.onclick = function () { var g = $('gKill'); if (g) g.click(); };
      var m = mk('button', 'hx3MenuBtn', 'cbtn hx3-menubtn'); m.setAttribute('aria-haspopup', 'dialog'); m.setAttribute('aria-expanded', 'false'); m.hidden = true; m.onclick = function (e) { e.stopPropagation(); toggleMenu(); };
      corner.appendChild(k); corner.appendChild(m);
    }
    if (!$('hx3Menu')) {
      var p = mk('div', 'hx3Menu', 'hx-pop hx3-menu'); p.hidden = true; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Quick menu');
      var h1 = mk('h5'), g1 = mk('div', null, 'hx3-qg'), h2 = mk('h5'), s2 = mk('div', 'hx3DockSlot'), h3 = mk('h5'), s3 = mk('div', 'hx3ModeSlot');
      h1.textContent = 'Quick access'; h2.textContent = 'Quick actions'; h3.textContent = 'View';
      QM.forEach(function (x) { var b = mk('button'); b.setAttribute('data-qm', x[0]); b.textContent = x[1]; g1.appendChild(b); });
      [h1, g1, h2, s2, h3, s3].forEach(function (x) { p.appendChild(x); }); document.body.appendChild(p);
      p.addEventListener('click', function (e) { e.stopPropagation(); var b = e.target.closest && e.target.closest('[data-qm]'); if (b) quickAction(b.getAttribute('data-qm')); });
      p.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); toggleMenu(false); var b = $('hx3MenuBtn'); b && b.focus(); } });
      if (!menuBound) { menuBound = true; document.addEventListener('click', function () { toggleMenu(false); }); window.addEventListener('resize', function () { var p = $('hx3Menu'); if (p && !p.hidden) placeMenu(); }); }
    }
    if ($('hxDock')) $('hx3DockSlot').appendChild($('hxDock')); if ($('hxModes')) $('hx3ModeSlot').appendChild($('hxModes'));
    if (!$('hxTeam')) {
      var t = mk('section', 'hxTeam', 'hx2-sys hx2-team'); t.tabIndex = 0; t.setAttribute('role', 'button'); t.setAttribute('aria-label', 'Team'); t.onclick = openTeam; t.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openTeam(); } };
      if ($('mtl') && $('mtl').parentNode === cols[0]) cols[0].insertBefore(t, $('mtl'));
      else cols[0].appendChild(t);
      team.html = '';
    }
    var strip = q('.bottom .agents'); if (strip) strip.classList.add('hx3-off');   // ekip ve onay seridi: yerini Ekip karti ve Gelen Kutusu aldi
    loadTeam(); if (!team.timer) { team.timer = setInterval(function () { loadTeam(); loadHome(); }, 60000); } loadHome(); feedStamp(); v3Sync();
  }
  function v3Teardown() { ['hx3Health', 'hx3Kill', 'hx3MenuBtn', 'hx3Menu', 'hxTeam', 'hx3BriefAct', 'hx3Sug', 'hx3Goal'].forEach(function (id) { var e = $(id); if (e) e.remove(); }); clearInterval(team.timer); team.timer = null; var strip = q('.bottom .agents'); if (strip) strip.classList.remove('hx3-off'); }
  function v3Sync() {
    if (!$('hx3Kill')) return;
    var h = health(), hb = $('hx3Health'); if (hb) { var key = h.tone + '|' + h.label; if (hb.getAttribute('data-l') !== key) { hb.setAttribute('data-l', key); hb.className = 'hx3-gl ' + h.tone; hb.innerHTML = '<i aria-hidden="true"></i><span>' + esc(h.label) + '</span>'; hb.title = h.detail; } }
    var k = $('hx3Kill'); if (k) { var on = model.kill === true, kl = on ? 'RESUME' : 'KILL SWITCH'; if (k.getAttribute('data-l') !== kl) { k.setAttribute('data-l', kl); k.textContent = kl; k.classList.toggle('on', on); k.setAttribute('aria-label', on ? 'Resume Mergen' : 'Emergency stop'); } }
    var m = $('hx3MenuBtn'); if (m) { var n = model.pending || 0, ml = 'm' + n; if (m.getAttribute('data-l') !== ml) { m.setAttribute('data-l', ml); m.innerHTML = '<span>MENU</span>' + (n ? '<b class="hx3-badge">' + n + '</b>' : ''); } }
    var an = $('topApprN'), ab = $('topApprBtn'); if (an) { var pn = model.pending || 0; an.textContent = String(pn); an.style.display = pn ? '' : 'none'; } if (ab) ab.classList.toggle('zero', !model.pending);
    renderTeam();
  }
  // Ekip: kadro sunucudan (GET /api/crew/status; yeniden baslatmadan sonra) veya mevcut ekip listesinden; canli durum olay akisindaki [EKIP] satirlarindan
  function teamMembers() {
    if (team.status && team.status.members) return team.status.members;
    return [].map.call(document.querySelectorAll('#teamGrid .tm'), function (b) { var sm = b.querySelector('small'); return { name: b.getAttribute('data-n'), role: b.getAttribute('data-r'), specialty: sm ? sm.textContent : '', available: true, tools: null, tasks: null, last: null }; });
  }
  function teamLive() {
    var now = Date.now(), out = {}; Object.keys(team.live).forEach(function (n) { if (now - team.live[n].at < 10 * 60e3) out[n] = team.live[n].task; else delete team.live[n]; });
    if (team.status) (team.status.active || []).forEach(function (a) { var m = team.status.members.filter(function (x) { return x.role === a.role; })[0]; if (m && !out[m.name]) out[m.name] = a.task; });
    return out;
  }
  // Arka plan gorevleri (is seridi, GET /api/jobs -> 'mergen:jobs' olayi): hangi uzman hangi isle ugrasiyor. Amber = uzman sohbette calisiyor; mor = arka planda gorev yurutuyor.
  function bgPct(j) { var p = j.progress; if (p && p.total > 0) return Math.min(99, Math.round(100 * p.done / p.total)); return j.etaSec ? Math.min(96, Math.round(100 * (j.elapsedSec || 0) / j.etaSec)) : null; }
  function bgText(j) { var parts = [String(j.tool || '').replace(/_/g, ' ')]; if (j.state === 'queued') parts.push(T('Queued')); else { if (j.progress && j.progress.text) parts.push(j.progress.text); var p = bgPct(j); if (p != null) parts.push(p + '%'); } return parts.join(' · '); }
  function teamBgSet(st) {
    var bg = {}; ((st && st.running) || []).concat((st && st.queued) || []).forEach(function (j) { if (j && j.role && (!bg[j.role] || (bg[j.role].state === 'queued' && j.state === 'running'))) bg[j.role] = j; });
    var sig = JSON.stringify(Object.keys(bg).map(function (r) { return [r, bg[r].id, bg[r].state, bg[r].progress && bg[r].progress.text]; }));
    team.bg = bg;
    if (sig !== team.bgSig) { team.bgSig = sig; renderTeam(); if (panelIs('team')) openTeam(); }
    paintBgPct();
  }
  function teamBgBar(j) { var p = j.state === 'queued' ? null : bgPct(j); return '<s class="bgbar' + (p == null ? ' ind' : '') + '" data-r="' + esc(j.role || '') + '"><u></u></s>'; }
  // Etiket yuzdesiz (HTML kararli kalir); yuzde ve serit genisligi yerinde guncellenir: kart her yoklamada yeniden cizilirse animasyon basa sarar (strobe)
  function bgLabel(j) { var parts = [String(j.tool || '').replace(/_/g, ' ')]; if (j.state === 'queued') parts.push(T('Queued')); else if (j.progress && j.progress.text) parts.push(j.progress.text); return parts.join(' · '); }
  function paintBgPct() {
    var m = bgMap();
    [].forEach.call(document.querySelectorAll('.hx-bgp'), function (el) { var j = m[el.getAttribute('data-r')], p = j && j.state !== 'queued' ? bgPct(j) : null, t = p != null ? ' · ' + p + '%' : ''; if (el.textContent !== t) el.textContent = t; });
    [].forEach.call(document.querySelectorAll('s.bgbar'), function (b) { var j = m[b.getAttribute('data-r')], u = b.firstChild, p = j && j.state !== 'queued' ? bgPct(j) : null; if (u && p != null) { var w = p + '%'; if (u.style.width !== w) u.style.width = w; } });
  }
  // Studio render is akisi disinda da baslayabilir (kalici izinle studio.enqueue dogrudan; 2026-11-12 canli: render surerken kart STANDBY gosterdi).
  // GET /api/studio zaten sahne ilerlemesini verir; Nova/Studio uzmani is seridi gorevi yoksa bu kayittan mor yanar.
  function bgMap() {
    var m = {}, k, s = team.studio; for (k in team.bg) m[k] = team.bg[k];
    if (s && s.busy && s.current && !m.studio) m.studio = { id: 'studio-' + s.current.id, tool: 'video_studio_render', state: 'running', role: 'studio', progress: { done: Number(s.progress) || 0, total: 100, text: String(s.current.title || '').slice(0, 40) } };
    return m;
  }
  function teamStudioPoll() {
    getJSON('/api/studio').then(function (s) {
      var sig = s && s.busy && s.current ? String(s.current.id) : '';
      team.studio = s;
      if (sig !== team.stSig) { team.stSig = sig; renderTeam(); if (panelIs('team')) openTeam(); }
      paintBgPct();
    }).catch(function () {});
  }
  try { setInterval(teamStudioPoll, 6000); setTimeout(teamStudioPoll, 1500); } catch (e) {}
  try { window.addEventListener('mergen:jobs', function (e) { teamBgSet(e && e.detail); }); } catch (e) {}
  function teamName(role) { var m = teamMembers().filter(function (x) { return x.role === role; })[0]; return m ? m.name : role; }
  function teamSignal(data) {
    var m = /\[EKIP\] (\S+) · (.+?)(?:: ([\s\S]*)| bitirdi\.?)$/.exec(String((data && data.message) || '')); if (!m) return;
    if (m[3] != null) team.live[m[1]] = { task: m[3], at: Date.now() }; else { delete team.live[m[1]]; if (team.status) team.status.active = []; loadTeam(); }
    renderTeam(); renderLinks();
  }
  function loadTeam() { getJSON('/api/crew/status').then(function (d) { team.status = d && d.members ? d : null; renderTeam(); if (panelIs('team')) openTeam(); }).catch(function () {}); }
  function renderTeam() {
    var c = $('hxTeam'); if (!c) return; var ms = teamMembers(), live = teamLive(), ln = Object.keys(live), st = team.status, first = ln[0], bgr = Object.keys(bgMap()), bgm = bgr.length ? ms.filter(function (m) { return bgMap()[m.role]; })[0] : null;
    var fm = first && ms.filter(function (m) { return m.name === first; })[0];
    var line = first ? '<b class="live">' + esc(first) + '</b>' + (fm && fm.specialty ? ' · ' + esc(fm.specialty) : '') + ' — ' + esc(live[first])
      : bgm ? '<b class="bgtask">' + esc(bgm.name) + '</b>' + (bgm.specialty ? ' · ' + esc(bgm.specialty) : '') + ' — ' + esc(bgLabel(bgMap()[bgm.role])) + '<span class="hx-bgp" data-r="' + esc(bgm.role) + '"></span>' + (bgr.length > 1 ? ' (+' + (bgr.length - 1) + ')' : '')
      : st && st.recent && st.recent[0] ? esc(T('Last task')) + ': <b>' + esc(teamName(st.recent[0].role)) + '</b> — ' + esc(st.recent[0].task) : esc(T('All agents on standby'));
    var lastByRole = {}; if (st && st.recent) st.recent.forEach(function (r) { if (r && r.role && !lastByRole[r.role]) lastByRole[r.role] = r.task; });
    var h = '<div class="hx2-h"><span class="hx-drag-handle" aria-hidden="true" title="Taşı">⋮⋮</span>' + esc(T('Team')) + ' · ' + ms.length + ' ' + esc(T('specialists')) + (st ? ' · ' + esc(T('today')) + ' ' + Number(st.today) : '') + '<small' + (ln.length ? ' class="live"' : bgr.length ? ' class="bgtask"' : '') + '>' + (ln.length ? ln.length + ' ' + esc(T('WORKING')) : bgr.length ? bgr.length + ' ' + esc(T('TASK')) : esc(T('STANDBY'))) + '</small></div>' +
      '<div class="hx2-tl">' + line + '</div>' + '<div class="hx2-chips">' + ms.map(function (m) {
        var lv = live[m.name], lt = lastByRole[m.role] || '', bj = bgMap()[m.role];
        return '<i class="' + (lv ? 'live' : m.available === false ? 'off' : '') + (bj ? ' bgtask' : '') + '" data-n="' + esc(m.name) + '" data-r="' + esc(m.role || '') + '" title="' + esc(m.name + ' · ' + T(m.specialty || '') + (bj ? ' — ' + T('Background') + ': ' + bgLabel(bj) : lv ? ' — ' + lv : lt ? ' — ' + lt : '')) + '"><b>' + esc(m.name) + '</b><em>' + esc(T(m.specialty || '')) + '</em>' + (lv ? '<ins>' + esc(lv) + '</ins>' : '') + '</i>';
      }).join('') + '</div>';
    if (h !== team.html) { team.html = h; c.innerHTML = h; } paintBgPct();
  }
  function openTeam() {
    var ms = teamMembers(), live = teamLive(), st = team.status, lastByRole = {};
    if (st && st.recent) st.recent.forEach(function (r) { if (r && r.role && !lastByRole[r.role]) lastByRole[r.role] = r.task; });
    var tile = function (m) { var lv = live[m.name], lt = lastByRole[m.role], bj = bgMap()[m.role];
      var spec = m.specialty || (m.role ? m.role.toUpperCase() : '');
      var foot = bj && !lv ? '<em class="bgtask">' + String.fromCharCode(0x25cf) + ' ' + esc(T('BACKGROUND')) + '</em>' : lv ? '<em class="live">\u25cf ' + esc(T('WORKING')) + '</em>' : m.available === false ? '<em class="off">' + esc(T(m.needs === 'google' ? 'Google not connected' : 'No apps connected')) + '</em>' : st ? '<em>\u25cf ' + esc(T('STANDBY')) + (m.last ? ' · ' + esc(String(m.last).slice(5, 16)) : '') + '</em>' : '<em>\u25cf ' + esc(T('STANDBY')) + '</em>';
      return '<button type="button" class="hx-tm' + (lv ? ' live' : m.available === false ? ' off' : '') + (bj ? ' bgtask' : '') + '" data-n="' + esc(m.name) + '" data-r="' + esc(m.role) + '"><b>' + esc(m.name) + (spec ? '<span>' + esc(T(spec)) + '</span>' : '') + '</b>' +
        (lv ? '<p class="t">' + esc(lv) + '</p>' : '') + (bj ? '<p class="t bgtask">' + esc(bgLabel(bj)) + '<span class="hx-bgp" data-r="' + esc(m.role) + '"></span></p>' + teamBgBar(bj) : lv ? '' : lt ? '<p>' + esc(lt) + '</p>' : m.tools != null ? '<p>' + Number(m.tools) + ' ' + esc(T('tools')) + ' · ' + Number(m.tasks) + ' ' + esc(T('tasks')) + '</p>' : '') + foot + '</button>'; };
    openPanel('team', 'Team', '<p class="hx-note">' + esc(T(TEAM_NOTE)) + '</p><div class="hx-team">' + ms.map(tile).join('') + '</div>' +
      (st ? '<section class="hx-ibx hx-team-rec"><h3><span>' + esc(T('Recent tasks')) + '</span></h3>' + (st.recent && st.recent.length ? '<ul>' + st.recent.slice(0, 3).map(function (r) { return '<li><span><b>' + esc(teamName(r.role)) + '</b> — ' + esc(r.task) + '</span><small>' + esc(String(r.ts).slice(0, 16)) + '</small></li>'; }).join('') + '</ul>' : '<p class="hx-note">' + esc(T('Nothing waiting.')) + '</p>') + '</section>'
        : '<p class="hx-note">' + esc(T('Task history activates after the next Mergen restart')) + '</p>'),
      function (b) { b.querySelectorAll('.hx-tm').forEach(function (x) { x.onclick = function () { var i = $('input'); closePanel(); if (i) { i.value = x.getAttribute('data-n') + ' (' + x.getAttribute('data-r') + '): '; i.focus(); } }; }); });
  }

  // ---------------- Yerel sohbet komutlari (yalnizca HUD dil tercihi) ----------------
  // Gezinme komutu (yazili veya sesli): "onayları aç", "izinleri göster", "open permissions". Yalniz sayfa acar; hicbir islem baslatmaz.
  // Tek ve net bir sayfa eslesmezse komut sayilmaz ve mesaj normal sekilde Mergen'e gider.
  function navTarget(text) {
    var s = fold(text).replace(/[.!?]+$/, '').trim(); if (s.length < 3 || s.length > 60) return null;
    var m = /^(?:open|show|go to)\s+(?:the\s+)?(.+?)(?:\s+page)?$/.exec(s) || /^(.+?)(?:\s+sayfasini)?\s+(?:aç|ac|göster|goster)$/.exec(s); if (!m) return null;
    var want = m[1].trim(); if (want.length < 3) return null; var stem = want.length > 6 ? want.slice(0, -3) : want; var hits = [];
    document.querySelectorAll('#hxTray a[data-sheet]').forEach(function (a) { if (a.getAttribute('aria-disabled') === 'true') return; var names = anyLang(a.getAttribute('data-sheet')).split('\n');
      var exact = names.some(function (n) { return n === want || want.indexOf(n) === 0; }), loose = names.some(function (n) { return n.indexOf(stem) >= 0; }); if (exact || loose) hits.push({ a: a, exact: exact }); });
    var ex = hits.filter(function (h) { return h.exact; }); if (ex.length === 1) return ex[0].a; return hits.length === 1 ? hits[0].a : null;
  }
  function localCommand(text) {
    var nav = navTarget(text); if (nav) { nav.click(); return true; }
    var r = I.parseLanguageCommand(text); if (!r) return false;
    if (r.lang) {
      try { if (I && typeof I.setUserLang === 'function') I.setUserLang(r.lang); } catch (e) {}
      setPref('lang', r.lang);
      hudToast('HUD language: ' + I.NAMES[r.lang] + ' (display only)');
    }
    else hudToast('Unknown HUD language: ' + r.name);
    return true;
  }

  // ---------------- SSE kancalari (index.html stream() cagirir) ----------------
  function onEvent(ev, data) {
    trackSignal(ev, data); deckEvent(ev, data); if (ev === 'system:log') teamSignal(data);
    if (window.MergenA11y) { try { window.MergenA11y.onEvent(ev, data); } catch (e) {} }   // "ekrani sesli anlat" (V6): yeni onay sesle soylenir
    if (ev === 'card:custom:new') { registerDynamicCard(data); return; }
    if (ev === 'card:custom:removed') { var el = $('customCard_' + (data && data.id)); if (el) el.remove(); return; }
    // settings araci bir HUD tercihini degistirdi (yalniz gorunum; P.set gecersiz anahtari/degeri reddeder)
    if (ev === 'hud:pref') { try { setPref(data.key, data.value); } catch (e) {} return; }
    // sesle gezinme (voice-nav, V3): "Ayarlar'i ac" sayfayi HUD icinde acar, "geri" kapatir; yalniz yerel yol bicimi
    if (ev === 'hud:nav') { var go = String((data && data.go) || ''); if (go === '/') { if (window.closeSheet) window.closeSheet(); } else if (/^\/[a-z0-9-]{1,40}$/.test(go) && window.openSheet) window.openSheet(go, String(data.title || '').slice(0, 60)); return; }
    if (ev === 'system:hardware') { model.telemetry = { cpu: Number(data.cpu), ram: Number(data.ram), at: Date.now() }; renderTelemetry(); renderModes(); return; }
    if (ev === 'system:log' && /\[WORKFLOW\][^\n]*calisiyor/.test(String(data.message || ''))) { model.wfRunAt = Date.now(); renderLinks(); }
    if (ev === 'system:error' && /\[WORKFLOW\]/.test(String(data.message || ''))) { model.wfFailAt = Date.now(); notify(ev, data); renderHealth(); }
    if (ev === 'approval:new') { notify(ev, data); pollState(); }
    if (ev === 'approval:decided') { pollState(); if (cc.awaiting) { cc.awaiting = false; ctxPaint(); } }   // K7: kod onayi karara baglandi
  }
  function onOverview(o) { if (!o) return; model.gpu = o.gpu; model.trade = o.trade || null; renderTelemetry(); }

  // ---------------- Neural Link: tum kart tek dugme, salt-okunur sinyal ozeti, gercek sinyal durumu ----------------
  // Sayaclar bu HUD gorunumu acildigindan beri SSE olaylarindan sayilir (index.html nlSignal ile ayni etiketler).
  var SIG_RE = /\[(ARAC|STUDIO|TREND|TRADE|KOMUT|SES[^\]]*|ONAY)\]/;
  var sig = { sessionStart: Date.now(), lastEventAt: 0, lastSignalAt: 0, tools: 0, llm: 0 };
  function trackSignal(ev, data) {
    sig.lastEventAt = Date.now();
    if (ev !== 'system:log') return; var m = String((data && data.message) || '').match(SIG_RE); if (!m) return;
    sig.lastSignalAt = Date.now(); if (m[1] === 'ARAC') sig.tools++; if (m[1] === 'KOMUT' || m[1].indexOf('SES') === 0) sig.llm++;
  }
  function renderSignal() {
    var st = $('nlState'), box = $('hxSig'); if (!st) return; var s = S.signalState(sig);
    st.className = 'pstate hx-sig-st ' + s.tone; st.innerHTML = '<i aria-hidden="true">' + esc(s.icon) + '</i> ' + esc(T(s.label));
    st.title = s.key === 'unavailable' ? T('No live event stream') : s.key === 'active' ? T('Agent or tool signal in the last 2 minutes') : T('Event stream live, no recent agent signal');
    if (!box) return;
    var rows = S.signalSummary({ tools: sig.tools, llm: sig.llm, sessionStart: sig.sessionStart, pending: model.pending, hardwareOk: !!(model.telemetry && Date.now() - model.telemetry.at < 15000) });
    box.innerHTML = '<h4><span>' + esc(T('SIGNAL MONITOR')) + '</span><small>' + esc(T('Since this HUD view opened')) + '</small></h4><dl>' + rows.map(function (r) { return '<div><dt>' + esc(T(r.k)) + '</dt><dd class="' + (r.tone || '') + '">' + esc(T(r.v)) + '</dd></div>'; }).join('') + '</dl>';
  }
  function setupNeural() {
    var card = q(CARDS.neural), vm = $('vmBox'), pop = $('vmPop'); if (!card || !vm || !pop) return;
    var wrap = q('.hx-scroll', card) || card;
    if (!$('hxSig')) { var box = document.createElement('div'); box.id = 'hxSig'; box.className = 'hx-sig'; wrap.appendChild(box); }
    if (!$('hxNlOpen')) {
      // Tum kart icin tek semantik dugme (ic ice etkilesimli oge yok): mevcut deger/etki detay penceresini acar
      var hit = document.createElement('button'); hit.type = 'button'; hit.id = 'hxNlOpen'; hit.className = 'hx-cardhit';
      hit.setAttribute('aria-label', T('Open Neural Link details — value and impact')); hit.setAttribute('aria-haspopup', 'dialog');
      hit.onclick = function (e) { e.stopPropagation(); vm.click(); }; card.appendChild(hit);
      // Kart govdesi tasarsa tekerlek kaydirmasi ust katmandaki dugmeden govdeye iletilir
      hit.addEventListener('wheel', function (e) { if (wrap.scrollHeight > wrap.clientHeight) { wrap.scrollTop += e.deltaY; e.preventDefault(); } }, { passive: false });
      card.setAttribute('tabindex', '-1'); vm.removeAttribute('title');
    }
    // Detay penceresi: odak tuzagi, Escape, Kapat, odagin karta donmesi (mevcut acma/kapama mantigi korunur)
    new MutationObserver(function () {
      var open = pop.classList.contains('on'), trapped = layers.some(function (L) { return L.el === pop; });
      if (open && !trapped) trap(pop, function () { pop.classList.remove('on'); }, $('hxNlOpen'));
      if (!open && trapped) untrap(pop);
    }).observe(pop, { attributes: true, attributeFilter: ['class'] });
    renderSignal(); setInterval(renderSignal, 5000);
  }

  // ---------------- Sag kenar gezinme tepsisi (yalniz gezinme; mevcut iframe sheet ile acilir) ----------------
  var tray = null, trayReturn = null;
  function tipShow(el, text) {
    var tip = $('hxTrayTip'); if (!tip || !el) return; tip.textContent = text; tip.hidden = false; el.setAttribute('aria-describedby', 'hxTrayTip');
    var r = el.getBoundingClientRect(); var w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.top = Math.round(Math.min(Math.max(8, r.top + r.height / 2 - h / 2), innerHeight - h - 8)) + 'px';
    tip.style.left = Math.round(Math.max(8, Math.min(innerWidth - w - 8, r.right + 10))) + 'px';   // tepsi sol kenarda: ipucu saginda
  }
  function tipHide() { var tip = $('hxTrayTip'); if (!tip || tip.hidden) return false; tip.hidden = true; document.querySelectorAll('[aria-describedby="hxTrayTip"]').forEach(function (x) { x.removeAttribute('aria-describedby'); }); return true; }
  function applyTray(s) {
    var nav = $('hxTray'), h = $('hxTrayHandle'); if (!nav || !h) return; var open = s.state !== 'closed';
    nav.setAttribute('data-state', s.state); document.body.setAttribute('data-tray', s.state); if (!open && trayCloseGroups) trayCloseGroups();
    if (open) nav.removeAttribute('inert'); else nav.setAttribute('inert', '');
    nav.setAttribute('aria-hidden', open ? 'false' : 'true');
    h.setAttribute('aria-expanded', String(open)); h.classList.toggle('hx-pinned', s.pinned);
    h.setAttribute('aria-label', T(open ? 'Workspace navigation, expanded' : 'Workspace navigation, collapsed'));
    h.setAttribute('data-tip', T(open ? 'Close workspace navigation' : 'Open workspace navigation'));
    if (!open) tipHide();
  }
  function markActiveTray() {
    var sh = $('sheet'), fr = $('shF'); var on = sh && sh.classList.contains('on'); var src = on && fr ? String(fr.getAttribute('src') || '').split('?')[0] : '';
    document.querySelectorAll('#hxTray a[data-sheet]').forEach(function (a) { if (on && a.getAttribute('href') === src) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  }
  function setupTray() {
    var edge = $('hxEdge'), nav = $('hxTray'), h = $('hxTrayHandle'); if (!edge || !nav || !h) return;
    tray = P.trayController({ onChange: applyTray });
    edge.addEventListener('pointerenter', function (e) { tray.enter(e.pointerType); });
    edge.addEventListener('pointerleave', function () { tray.leave(); });
    edge.addEventListener('focusin', function () { tray.focusIn(); });
    edge.addEventListener('focusout', function (e) { if (!edge.contains(e.relatedTarget)) tray.focusOut(); });
    h.onclick = function (e) { e.stopPropagation(); tray.toggle(); if (tray.get().state !== 'closed') { var f = nav.querySelector('.hx3-q .hx-tbtn') || nav.querySelector('a[data-sheet]'); setTimeout(function () { f && f.focus(); }, 0); } };
    // Ayri kapatma dugmesi yok: tepsi tutamaga yeniden basarak, Escape ile, disari tiklayarak (sabit degilse) veya fare ayrilinca kapanir.
    // Ipucu: fare ve klavye odagiyla gorunur; etiketin tek kaynagi degil (ogelerde gorunur metin + erisilebilir ad var)
    // Faz 3: aday motoru calisan Mergen'e yalnizca yeniden baslatmadan sonra yuklenir; uc yoksa giris devre disi ve aciklamali
    var auto = nav.querySelector('a[href="/automation"]');
    if (auto) getJSON('/api/automation/status').then(function () { auto.removeAttribute('aria-disabled'); auto.classList.remove('hx-unavail'); })
      .catch(function () { auto.setAttribute('aria-disabled', 'true'); auto.classList.add('hx-unavail'); auto.setAttribute('data-unavail', T('Activates after the next Mergen restart')); });
    // Faz 4: Skill Factory route'lari da yalnizca yeniden baslatmadan sonra yuklenir; ayni durust devre disi durum
    var fac = nav.querySelector('a[href="/factory"]');
    if (fac) getJSON('/api/skill-factory/status').then(function () { fac.removeAttribute('aria-disabled'); fac.classList.remove('hx-unavail'); })
      .catch(function () { fac.setAttribute('aria-disabled', 'true'); fac.classList.add('hx-unavail'); fac.setAttribute('data-unavail', T('Activates after the next Mergen restart')); fac.setAttribute('data-unavail-toast', 'Skill factory activates after the next Mergen restart.'); });
    var rev = nav.querySelector('a[href="/review"]');
    if (rev) getJSON('/api/review/weekly').then(function () { rev.removeAttribute('aria-disabled'); rev.classList.remove('hx-unavail'); })
      .catch(function () { rev.setAttribute('aria-disabled', 'true'); rev.classList.add('hx-unavail'); rev.setAttribute('data-unavail', T('Activates after the next Mergen restart')); rev.setAttribute('data-unavail-toast', 'Weekly review activates after the next Mergen restart.'); });
    var sug = nav.querySelector('a[href="/suggestions"]');
    if (sug) getJSON('/api/suggestions').then(function () { sug.removeAttribute('aria-disabled'); sug.classList.remove('hx-unavail'); })
      .catch(function () { sug.setAttribute('aria-disabled', 'true'); sug.classList.add('hx-unavail'); sug.setAttribute('data-unavail', T('Activates after the next Mergen restart')); sug.setAttribute('data-unavail-toast', 'Suggestions activate after the next Mergen restart.'); });
    nav.addEventListener('click', function (e) { var a = e.target.closest('a[aria-disabled="true"]'); if (!a) return; e.preventDefault(); e.stopImmediatePropagation(); hudToast(T(a.getAttribute('data-unavail-toast') || 'Automation candidates activate after the next Mergen restart.')); }, true);
    var tipFor = function (el) { if (el === h) return el.getAttribute('data-tip'); var un = el.getAttribute && el.getAttribute('data-unavail'); if (nav.getAttribute('data-state') === 'rail') return el.textContent.trim() + (un ? ' — ' + un : ''); return un || null; };
    [h].concat([].slice.call(nav.querySelectorAll('a[data-sheet]'))).forEach(function (el) {
      var show = function () { var t = tipFor(el); if (t) tipShow(el, t); else tipHide(); };
      el.addEventListener('pointerenter', show); el.addEventListener('focus', show); el.addEventListener('pointerleave', tipHide); el.addEventListener('blur', tipHide);
    });
    // Oge secimi: mevcut sheet acilir (index.html a[data-sheet] isleyicisi); tepsi kapanir, sheet kapaninca odak tutamaga doner
    nav.addEventListener('click', function (e) { if (e.target.closest('a[data-sheet]')) { trayReturn = h; tray.close(); } });
    document.addEventListener('click', function (e) { if (!edge.contains(e.target)) tray.outside(); });
    var sh = $('sheet'); if (sh) new MutationObserver(function () {
      var on = sh.classList.contains('on'); if (on) { tray.close(); setTimeout(function () { var x = $('shX'); if (x && sh.classList.contains('on')) x.focus(); }, 0); } else if (trayReturn) { var r = trayReturn; trayReturn = null; setTimeout(function () { r.focus(); }, 0); }
      markActiveTray();
    }).observe(sh, { attributes: true, attributeFilter: ['class'] });
    trayExtras(); chatIdleInit(); applyTray(tray.get());
  }
  function trayEscape() {
    var sh = $('sheet'); if (sh && sh.classList.contains('on')) return false;
    if (tipHide()) return true;
    if (tray && tray.get().state !== 'closed') { tray.close(); $('hxTrayHandle').focus(); return true; }
    return false;
  }

  // ---------------- Baslatma ----------------
  // Kart icerigi: baslik disindaki her sey tek kaydirilabilir kapsayiciya alinir; ogeler kuculup ust uste binmez
  function setupScroll() {
    document.querySelectorAll('.col .panel').forEach(function (p) {
      if (p.querySelector(':scope > .hx-scroll')) return; var w = document.createElement('div'); w.className = 'hx-scroll';
      [].slice.call(p.children).forEach(function (c) { if (!c.classList.contains('ph')) w.appendChild(c); }); p.appendChild(w);
    });
  }
  function ensureEl(id, tag, cls, attrs, parent, before) {
    var el = $(id); if (el) return el; el = document.createElement(tag); el.id = id; if (cls) el.className = cls;
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    if (before) before.parentNode.insertBefore(el, before.nextSibling); else (parent || document.body).appendChild(el); return el;
  }
  function registerDynamicCard(card) {
    if (!card || !card.id) return;
    var cols = qa('.stage > .col');
    if (!cols || cols.length < 2) return;
    var old = $('customCard_' + card.id);
    if (old) old.remove();
    var col = cols[card.col === 0 ? 0 : 1] || cols[1];
    var sec = document.createElement('section');
    sec.className = 'panel hx-custom-card hx-draggable-card';
    sec.id = 'customCard_' + card.id;
    sec.setAttribute('aria-label', card.title || card.id);
    sec.setAttribute('draggable', 'true');
    sec.innerHTML = '<div class="ph"><h2>' + esc(card.icon || '⚡') + ' ' + esc(card.title || card.id) + '</h2></div>' +
      '<div class="hx-c-body">' + (card.html || '') + '</div>';
    col.appendChild(sec);
    setupCardDragAndDrop();
  }
  function setupMobileFilters() {
    var bar = $('hxMobFilters'); if (!bar) return;
    var CAT_MAP = { briefing: 'team', team: 'team', timeline: 'team', studio: 'studio', metrics: 'studio', revenue: 'system', neural: 'system', sys: 'system' };
    function applyMobFilter(cat) {
      if (window.innerWidth > 768) return;
      bar.querySelectorAll('button').forEach(function (b) {
        b.classList.toggle('on', b.getAttribute('data-cat') === cat);
      });
      var sel = v2CardSel();
      Object.keys(sel).forEach(function (k) {
        var el = q(sel[k]); if (!el) return;
        var cCat = CAT_MAP[k] || 'system';
        var show = (cat === 'all' || cCat === cat);
        el.classList.toggle('hx-mob-card-hidden', !show);
      });
      document.querySelectorAll('.hx-custom-card').forEach(function (el) {
        el.classList.toggle('hx-mob-card-hidden', cat !== 'all' && cat !== 'system');
      });
      var sug = $('hx3SugCard');
      if (sug) sug.classList.toggle('hx-mob-card-hidden', cat !== 'all' && cat !== 'studio');
    }
    bar.querySelectorAll('button').forEach(function (b) {
      b.onclick = function () {
        var cat = b.getAttribute('data-cat') || 'all';
        applyMobFilter(cat);
      };
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 768) {
        document.querySelectorAll('.hx-mob-card-hidden').forEach(function (el) {
          el.classList.remove('hx-mob-card-hidden');
        });
      }
    });
  }
  function setupContextCard() {
    var snapBtn = $('ctxSnapshotBtn');
    if (snapBtn && !snapBtn.__init) {
      snapBtn.__init = true;
      snapBtn.onclick = function () {
        openPage('/operations');
      };
    }
    var memBtn = $('ctxRefreshMemBtn');
    if (memBtn && !memBtn.__init) {
      memBtn.__init = true;
      memBtn.onclick = function () {
        hudToast('⚡ Bellek & Oturum #59: 1007 Test Aktif, Yerel Kokoro & Swarm Hazır');
      };
    }
  }
  function init() {
    ensureEl('hxNotify', 'div', 'hx-pop', { role: 'dialog', 'aria-label': 'Notifications', hidden: '' });
    ensureEl('hxDevPanel', 'aside', 'hx-devpanel', { 'aria-label': 'Developer Telemetry', hidden: '' });
    if (q('.core')) ensureEl('hxDevDeck', 'section', 'hx-devdeck', { 'aria-label': 'Developer view', hidden: '' }, q('.core'));
    ensureEl('hxDevGrid', 'div', 'hx-devgrid', { 'aria-hidden': 'true' }, null, q('.hx-ambient'));
    if ($('hxHealth')) ensureEl('hxViewTag', 'div', 'hx-viewtag', { role: 'status', hidden: '' }, null, $('hxHealth'));
    if ($('orb') && !q('.hx-devring', $('orb'))) { var dr = document.createElement('div'); dr.className = 'hx-devring'; dr.setAttribute('aria-hidden', 'true'); $('orb').appendChild(dr); }
    if ($('hxDevPill')) $('hxDevPill').innerHTML = '<i class="hx-devdot" aria-hidden="true"></i><b>DEV PRO</b>';
    setupScroll(); setupStrip(); setupLens(); setupTilt(); setupStudio(); setupPalette(); watchDrawers(); setupNeural(); setupTray(); setupMobileFilters(); setupContextCard();
    var orb = $('orb'); if (orb && !q('.hx-hring', orb)) { var ring = document.createElement('div'); ring.className = 'hx-hring neutral'; ring.setAttribute('aria-hidden', 'true'); orb.appendChild(ring); }
    $('qBtn') && ($('qBtn').onclick = function (e) { e.stopPropagation(); toggleApprovals(); });
    $('topApprBtn') && ($('topApprBtn').onclick = function (e) { e.stopPropagation(); toggleApprovals(); });
    $('hxSetBtn').onclick = function (e) { e.stopPropagation(); togglePop('hxSettings', this); };
    $('hxPalBtn').onclick = function () { openPalette(); };
    if ($('hxSearch')) $('hxSearch').onclick = function () { openPalette(); };   // ust ortadaki arama kutusu ayni paleti acar
    // Zil: yalnizca HUD ici bildirim panelini acar. Izin istemez, bildirim gondermez, sunucuya istek atmaz.
    if ($('pushBtn')) $('pushBtn').onclick = function (e) { e.stopPropagation(); togglePop('hxNotify', this); };
    $('hxDevPill').onclick = function () { setPref('devView', false); };
    document.addEventListener('click', function (e) {
      ['hxSettings', 'hxNotify'].forEach(function (id) { var p = $(id); if (p && !p.hidden && !p.contains(e.target)) p.hidden = true; });
      var ap = $('hxApprovals'); if (!ap.hidden && !ap.contains(e.target) && !(e.target.closest && e.target.closest('#qBtn,#topApprBtn,#hxDock'))) ap.hidden = true;
    });
    document.body.setAttribute('data-daypart', P.daypart(new Date().getHours()));
    setInterval(function () { document.body.setAttribute('data-daypart', P.daypart(new Date().getHours())); }, 10 * 60e3);
    applyPrefs(); renderTelemetry(); pollState(); setInterval(pollState, 15000); setInterval(clockTick, 15000); setInterval(renderTelemetry, 5000);
    getJSON('/api/studio').then(function (s) { model.studio = s; renderLinks(); }).catch(function () {});
    relayoutFn = function () { applyDensity(); fitTop(); fitCore(); chatGeometry(); renderLinks(); placeDev(); if (!$('hxApprovals').hidden) placeApprovals(); };
    window.addEventListener('resize', relayout); if (window.ResizeObserver) new ResizeObserver(relayout).observe(document.body);
    // Orta sutun icerigi (dock, metrikler, zaman cizelgesi) veri gelince buyur: orb olcegi ve sohbet geometrisi yeniden hesaplanir
    if (window.ResizeObserver) { var coreRO = new ResizeObserver(function () { fitCore(); chatGeometry(); placeDev(); });
      [q('.core'), q('#metrics'), q('#mtl'), $('hxDock'), $('hxHealth'), q('.bottom')].forEach(function (el) { if (el) coreRO.observe(el); }); }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout);
    relayout(); setInterval(renderLinks, 30000);
    // Veri yuklendikten sonra (ResizeObserver olmayan/arka planda kalan sekmeler icin de) olcegi tazele
    [400, 1500, 4000].forEach(function (ms) { setTimeout(function () { fitCore(); chatGeometry(); placeDev(); renderLinks(); }, ms); });
    setInterval(function () { fitCore(); chatGeometry(); }, 15000);
    if (location.hash === '#studio' || location.pathname === '/studio') {
      if (location.hash === '#studio') history.replaceState(null, '', location.pathname);
      setTimeout(openStudio, 250);
    }
    window.addEventListener('hashchange', function () {
      if (location.hash === '#studio') {
        history.replaceState(null, '', location.pathname);
        openStudio();
      }
    });
  }

  window.MergenHUD = { studioStatusHtml: studioStatusHtml, galleryRows: galleryRows, devPanelHtml: devPanelHtml, onEvent: onEvent, onOverview: onOverview, localCommand: localCommand, openStudio: openStudio, openPalette: openPalette, toggleApprovals: toggleApprovals, COMMANDS: COMMANDS, RISKY: RISKY, setPref: setPref, registerDynamicCard: registerDynamicCard };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

// Erisilebilirlik (2026-11-08, plan §11 / Ek-B4): aria-modal diyaloglar icin ortak odak yonetimi. Eklemeli; diyaloglarin acma/kapama
// koduna dokunmaz. Diyalog gorunur olunca acan ogeyi hatirlar ve odagi iceri alir; Tab icinde dolasir; kapaninca odak acan ogeye doner.
(function () {
  'use strict';
  var SEL = '[role="dialog"][aria-modal="true"]';
  var FOC = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  var open = new Map();
  function shown(d) { if (d.hidden || !d.isConnected) return false; var s = getComputedStyle(d); return s.display !== 'none' && s.visibility !== 'hidden' && d.getClientRects().length > 0; }
  function items(d) { return Array.prototype.filter.call(d.querySelectorAll(FOC), function (e) { return e.getClientRects().length > 0; }); }
  function sync() {
    Array.prototype.forEach.call(document.querySelectorAll(SEL), function (d) {
      var vis = shown(d);
      if (vis && !open.has(d)) {
        var from = document.activeElement; open.set(d, from && from !== document.body ? from : null);
        if (!d.contains(document.activeElement)) { var f = items(d)[0]; if (f) f.focus({ preventScroll: true }); else { if (!d.hasAttribute('tabindex')) d.setAttribute('tabindex', '-1'); d.focus({ preventScroll: true }); } }
      } else if (!vis && open.has(d)) {
        var back = open.get(d); open.delete(d);
        var a = document.activeElement; if (back && back.isConnected && (!a || a === document.body || d.contains(a))) back.focus({ preventScroll: true });
      }
    });
  }
  var t = null; function later() { if (!t) t = setTimeout(function () { t = null; sync(); }, 30); }
  function start() {
    try { new MutationObserver(later).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'class', 'style', 'open'] }); } catch (e) {}
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return; var d = null; open.forEach(function (_, k) { if (k.contains(document.activeElement)) d = k; }); if (!d) return;
      var f = items(d); if (!f.length) { e.preventDefault(); return; }
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }, true);
    sync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
