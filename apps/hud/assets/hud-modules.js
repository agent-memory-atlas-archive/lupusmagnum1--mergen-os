// Mergen OS — Module Toggle & First-Run Profile Setup Wizard
(function () {
  'use strict';

  var MODAL_ID = 'mergenModulesModal';
  var cachedState = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }

  async function api(url, opts) {
    var r = await fetch(url, Object.assign({ headers: { 'Content-Type': 'application/json' } }, opts || {}));
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status));
    return j;
  }

  function applyModulesToDom(state) {
    if (!state || !state.modules || !state.catalog) return;
    var mods = state.modules;
    var cat = state.catalog;
    var disabledRoutes = new Set();
    Object.keys(cat).forEach(function (k) {
      if (!mods[k] && Array.isArray(cat[k].routes)) {
        cat[k].routes.forEach(function (rt) { disabledRoutes.add(rt); });
      }
    });

    // Hide/show workspace tray links
    var tray = document.getElementById('hxTray');
    if (tray) {
      tray.querySelectorAll('li > a[href]').forEach(function (a) {
        var href = a.getAttribute('href') || '';
        var li = a.parentElement;
        if (li) li.style.display = disabledRoutes.has(href) ? 'none' : '';
      });
      tray.querySelectorAll('.hx-tgrp').forEach(function (grp) {
        var visible = Array.from(grp.querySelectorAll('li')).some(function (li) { return li.style.display !== 'none'; });
        grp.style.display = visible ? '' : 'none';
      });
    }

    // Developer button visibility
    var devBtn = document.getElementById('devBtn');
    if (devBtn && !mods.developer) devBtn.style.display = 'none';
  }

  function ensureModal() {
    var el = document.getElementById(MODAL_ID);
    if (el) return el;
    el = document.createElement('div');
    el.id = MODAL_ID;
    el.style.cssText = 'position:fixed;inset:0;z-index:9990;display:none;align-items:center;justify-content:center;background:rgba(4,6,12,.78);backdrop-filter:blur(8px);padding:16px;';
    document.body.appendChild(el);
    return el;
  }

  function isTr() {
    try {
      if (window.MergenI18n && typeof window.MergenI18n.current === 'function') return window.MergenI18n.current() === 'tr';
    } catch (_) {}
    return String((document && document.documentElement && document.documentElement.lang) || '').toLowerCase().indexOf('tr') === 0;
  }

  var EN_DESC = {
    personal: 'Assistant + Notes + Calendar + Nixy Notch',
    b2b_export: 'Business Hub Pro + Live Meeting Whisper + Nixy',
    creator: 'Video Studio + Social Drafts + Publishing',
    developer: 'Mergen Code + MCP Server + DevOps & Tests',
    all: 'All Mergen OS modules enabled',
  };

  function closeModal() {
    var el = document.getElementById(MODAL_ID);
    if (el) el.style.display = 'none';
  }

  function openModal(isWizard) {
    var st = cachedState;
    if (!st) return;
    var el = ensureModal();
    var profs = st.profiles || {};
    var cat = st.catalog || {};
    var mods = Object.assign({}, st.modules || {});
    var selectedProfile = st.profile || 'personal';
    var tr = isTr();

    function render() {
      var profCards = Object.keys(profs).map(function (k) {
        var p = profs[k];
        var active = selectedProfile === k;
        var label = tr ? (p.label_tr || p.label) : (p.label || p.label_tr);
        var desc = tr ? p.desc : (EN_DESC[k] || p.desc);
        return '<button type="button" data-prof="' + esc(k) + '" style="text-align:left;padding:12px 14px;border:1px solid ' +
          (active ? 'rgba(40,217,236,.85)' : 'rgba(255,255,255,.12)') + ';background:' +
          (active ? 'rgba(40,217,236,.12)' : 'rgba(18,22,32,.85)') + ';color:#e9edf3;cursor:pointer">' +
          '<div style="font-weight:700;font-size:12px;letter-spacing:.08em">' + esc(label) + '</div>' +
          '<div style="font-size:11px;color:#9aa3b2;margin-top:4px;letter-spacing:.03em">' + esc(desc) + '</div>' +
        '</button>';
      }).join('');

      var modRows = Object.keys(cat).map(function (k) {
        var m = cat[k];
        var checked = !!mods[k];
        var label = tr ? (m.label_tr || m.label) : (m.label || m.label_tr);
        var desc = tr ? m.desc : (EN_DESC[k] || m.desc);
        return '<label style="display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border:1px solid rgba(255,255,255,.08);background:rgba(14,18,26,.7);cursor:pointer">' +
          '<input type="checkbox" data-mod="' + esc(k) + '" ' + (checked ? 'checked' : '') + ' style="margin-top:3px;accent-color:#28d9ec">' +
          '<div><div style="font-weight:600;font-size:12px;color:#e9edf3">' + esc(label) + '</div>' +
          '<div style="font-size:11px;color:#9aa3b2;margin-top:2px;letter-spacing:.03em">' + esc(desc) + '</div></div>' +
        '</label>';
      }).join('');

      el.innerHTML =
        '<div role="dialog" aria-modal="true" style="width:min(680px,96vw);max-height:88vh;overflow-y:auto;background:#0e121b;border:1px solid rgba(255,48,86,.5);padding:20px;box-shadow:0 20px 60px rgba(0,0,0,.7);color:#e9edf3;font-family:var(--mono,monospace)">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">' +
            '<div><div style="font-size:14px;font-weight:700;letter-spacing:.12em">' +
              (isWizard
                ? (tr ? '🚀 MERGEN OS — HOŞ GELDİNİZ (PROFİL SEÇİMİ)' : '🚀 MERGEN OS — WELCOME (CHOOSE PROFILE)')
                : (tr ? '🧩 MODÜLLER & PROFİL YÖNETİMİ' : '🧩 MODULES & PROFILE MANAGER')) +
            '</div><div style="font-size:11px;color:#9aa3b2;margin-top:4px">' +
              (isWizard
                ? (tr ? 'Kullanım amacınıza göre bir profil seçin; istediğiniz zaman üst bardan değiştirebilirsiniz.' : 'Pick a profile for your workflow; you can toggle modules anytime from the top bar.')
                : (tr ? 'Kapalı modüllerin sekmeleri arayüzden gizlenir. Değişiklik anında uygulanır.' : 'Disabled module tabs are hidden from the UI. Changes apply immediately.')) +
            '</div></div>' +
            (isWizard ? '' : '<button type="button" id="mmCloseBtn" style="padding:6px 10px;border:1px solid rgba(255,255,255,.15);color:#e9edf3">✕</button>') +
          '</div>' +
          '<div style="font-size:11px;color:#9aa3b2;margin-bottom:8px;letter-spacing:.1em">' + (tr ? 'HAZIR PROFİLLER' : 'PRESET PROFILES') + '</div>' +
          '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;margin-bottom:16px">' + profCards + '</div>' +
          '<div style="font-size:11px;color:#9aa3b2;margin-bottom:8px;letter-spacing:.1em">' + (tr ? 'MODÜL AÇ / KAPA' : 'TOGGLE MODULES') + '</div>' +
          '<div style="display:flex;flex-direction:column;gap:8px;margin-bottom:16px">' + modRows + '</div>' +
          '<div style="display:flex;justify-content:flex-end;gap:10px;align-items:center">' +
            '<span id="mmStatus" style="font-size:11px;color:#28d9ec;margin-right:auto"></span>' +
            (isWizard ? '' : '<button type="button" id="mmCancelBtn" style="padding:8px 14px;border:1px solid rgba(255,255,255,.16);color:#9aa3b2">' + (tr ? 'İptal' : 'Cancel') + '</button>') +
            '<button type="button" id="mmSaveBtn" style="padding:8px 18px;border:1px solid rgba(40,217,236,.8);background:rgba(40,217,236,.16);color:#e8f7fa;font-weight:700">' +
              (isWizard ? (tr ? 'Başla →' : 'Get Started →') : (tr ? 'Kaydet & Uygula' : 'Save & Apply')) +
            '</button>' +
          '</div>' +
        '</div>';

      el.querySelectorAll('[data-prof]').forEach(function (btn) {
        btn.onclick = function () {
          selectedProfile = btn.getAttribute('data-prof');
          if (profs[selectedProfile] && profs[selectedProfile].modules) {
            mods = Object.assign({}, profs[selectedProfile].modules);
          }
          render();
        };
      });
      el.querySelectorAll('[data-mod]').forEach(function (chk) {
        chk.onchange = function () {
          mods[chk.getAttribute('data-mod')] = chk.checked;
        };
      });
      var cl = document.getElementById('mmCloseBtn');
      if (cl) cl.onclick = closeModal;
      var ca = document.getElementById('mmCancelBtn');
      if (ca) ca.onclick = closeModal;
      var sv = document.getElementById('mmSaveBtn');
      if (sv) sv.onclick = async function () {
        var stEl = document.getElementById('mmStatus');
        if (stEl) stEl.textContent = 'Kaydediliyor…';
        try {
          var res = await api('/api/system/modules', {
            method: 'POST',
            body: JSON.stringify({ profile: selectedProfile, modules: mods, onboarded: true, seedDemo: isWizard && !!mods.b2b_export }),
          });
          cachedState = Object.assign({}, cachedState, res);
          applyModulesToDom(cachedState);
          closeModal();
        } catch (e) {
          if (stEl) { stEl.textContent = 'Hata: ' + e.message; stEl.style.color = '#ff4d67'; }
        }
      };
    }

    render();
    el.style.display = 'flex';
  }

  function injectCornerButton() {
    var corner = document.querySelector('.corner');
    if (!corner || document.getElementById('hxModBtn')) return;
    var pillStyle = 'width:auto;min-width:0;padding:0 10px;height:30px;display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:600;letter-spacing:.05em;white-space:nowrap;color:#e6f1ff;background:rgba(15,24,42,.75);border:1px solid rgba(110,168,254,.28);border-radius:6px;';
    var btn = document.createElement('button');
    btn.className = 'hx-syspill';
    btn.id = 'hxModBtn';
    btn.style.cssText = pillStyle + 'cursor:pointer;';
    btn.title = isTr() ? 'Modüller & Profil' : 'Modules & Profile';
    btn.setAttribute('aria-label', 'Modules');
    btn.textContent = isTr() ? 'MODÜLLER' : 'MODULES';
    btn.onclick = function () { openModal(false); };
    var setBtn = document.getElementById('hxSetBtn');
    if (setBtn && setBtn.parentElement === corner) corner.insertBefore(btn, setBtn);
    else corner.appendChild(btn);

    if (!document.getElementById('hxSidecarPill')) {
      var pill = document.createElement('span');
      pill.className = 'hx-syspill';
      pill.id = 'hxSidecarPill';
      pill.style.cssText = pillStyle + 'cursor:default;';
      pill.title = 'Sidecar Supervisor durumu';
      pill.innerHTML = '<b style="opacity:.75;font-weight:600">SIDECAR</b>';
      corner.insertBefore(pill, btn);
    }
  }

  async function refreshSidecars() {
    var pill = document.getElementById('hxSidecarPill');
    if (!pill) return;
    try {
      var d = await api('/api/system/sidecars');
      var sc = d.sidecars || {};
      var keys = Object.keys(sc);
      var crashed = keys.filter(function (k) { return sc[k].status === 'crashed'; });
      var running = keys.filter(function (k) { return sc[k].status === 'running'; });
      if (crashed.length) {
        pill.style.borderColor = 'rgba(255,48,86,.8)';
        pill.innerHTML = '<span style="color:#ff4d67">● SIDECAR ERR</span>';
      } else if (running.length) {
        pill.style.borderColor = 'rgba(56,217,169,.65)';
        pill.innerHTML = '<span style="color:#38d9a9">● SIDECAR (' + running.length + ')</span>';
      } else {
        pill.innerHTML = '<span style="opacity:.7">○ SIDECAR</span>';
      }
      pill.title = 'Python: ' + (d.python || '—') + ' (venv=' + (d.venvReady ? 'ok' : 'fallback') + ')\n' +
        (keys.map(function (k) { return k + ': ' + sc[k].status + ' (restarts=' + (sc[k].restarts || 0) + ')'; }).join('\n') || 'Aktif sidecar yok');
    } catch (_) {}
  }

  async function init() {
    injectCornerButton();
    refreshSidecars();
    setInterval(refreshSidecars, 30000);
    try {
      cachedState = await api('/api/system/modules');
      applyModulesToDom(cachedState);
      if (cachedState && cachedState.onboarded === false) {
        openModal(true);
      }
    } catch (_) {}
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
