/* Mergen HUD - Rehberli eslik paneli (guides/1; docs/REHBERLI-ESLIK-PLANI.md G0+G1).
   - Yalniz kullanicinin "Bana eslik et" tiklamasiyla baslar; adim metni, Geri / Tekrar / Tamam / Durdur ve ses dugmesi.
   - Sunucu rehberi tutar (/api/guides/*, yalniz yerel). Sesli komutla ya da centikten ilerlenirse panel yoklamayla guncellenir.
   - Ses (kullanici karari 2026-10-24: otomatik okunur): sunucu "hud" derse (centik kapali) adim Mergen'in yerel ses ucundan
     (/api/voice-tr/speak) okunur; ses yalniz bellekte (blob URL). "notch" ise centik okur, "none" ise okunmaz.
   - Adimin bitisi yerel baglanti durumundan anlasilirsa (stepDone) panel bir kez kendiliginden sonraki adima gecer.
   - Hicbir alana yazmaz, hicbir dugmeye basmaz; belirtec ve parola kutulari kullanicida kalir.
   Tarayicida window.MergenGuide. */
(function (root) {
  'use strict';
  var box = null, poll = null, last = '', autoFor = '', audio = null, busy = false, muted = false, copyText = '';
  function tr() { try { if (root.MergenI18n && root.MergenI18n.current) return root.MergenI18n.current() === 'tr'; return /^tr/i.test(document.documentElement.lang || ''); } catch (e) { return false; } }   // ceviri katmani olmayan Turkce sayfa (/llm) da Turkce
  function L(t, e) { return tr() ? t : e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function api(p, b) { return fetch(p, b ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) } : undefined).then(function (r) { return r.json(); }); }
  function css() {
    if (document.getElementById('mgGuideCss')) return; var s = document.createElement('style'); s.id = 'mgGuideCss';
    s.textContent = '.mg-guide{position:fixed;right:18px;bottom:18px;width:min(380px,calc(100vw - 32px));z-index:60;background:var(--p);color:var(--tx);border:1px solid var(--cy);border-radius:14px;padding:14px 16px;box-shadow:0 10px 40px rgba(0,0,0,.45);font:14px/1.5 Inter,system-ui,sans-serif}' +
      '.mg-guide h3{margin:0 0 4px;font:600 12px/1.2 Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase}.mg-guide .mg-n{color:var(--mu);font-size:12px;margin-bottom:8px}' +
      '.mg-guide .mg-t{margin:0 0 10px}.mg-guide .mg-u{color:var(--am);font-size:12px;margin:-4px 0 10px}.mg-guide .mg-ok{color:var(--gr);font-size:12px;margin:-4px 0 10px}' +
      '.mg-guide .mg-b{display:flex;gap:6px;flex-wrap:wrap}.mg-guide button{flex:1;min-width:64px;cursor:pointer}.mg-guide .mg-x{position:absolute;top:8px;right:10px;flex:none;min-width:0;background:none;border:0;color:var(--mu);font-size:16px}' +
      '.mg-focus{outline:2px solid var(--cy);outline-offset:4px;border-radius:10px}';
    document.head.appendChild(s);
  }
  function stopAudio() { try { if (audio) { audio.pause(); URL.revokeObjectURL(audio.src); } } catch (e) {} audio = null; }
  function speak(text) {
    stopAudio(); if (!text) return;
    fetch('/api/voice-tr/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: String(text).slice(0, 500), lang: tr() ? 'tr' : 'en' }) })
      .then(function (r) { if (!r.ok) throw new Error('tts'); return r.blob(); })
      .then(function (b) { audio = new Audio(URL.createObjectURL(b)); return audio.play(); }).catch(function () {});   // ses yoksa metin kalir
  }
  function target(id) { return id ? document.getElementById(id) || document.querySelector('.ov-row[data-id="' + id + '"]') : null; }   // sayfa bolumu (#set-key) ya da baglanti satiri
  function focus(id) {
    [].slice.call(document.querySelectorAll('.mg-focus')).forEach(function (el) { el.classList.remove('mg-focus'); });
    var el = target(id); if (!el) return;
    el.classList.add('mg-focus'); try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
  }
  function close() { clearInterval(poll); poll = null; stopAudio(); focus(null); if (box) { box.remove(); box = null; } last = ''; }
  function draw(st) {
    if (!st || !st.active) { close(); return; }
    var s = st.step, key = st.id + ':' + s.index + ':' + (st.stepDone ? 1 : 0) + ':' + (st.muted ? 1 : 0);
    muted = !!st.muted; copyText = s.copy || '';
    if (s.focus) { var fe = target(s.focus); if (fe && !fe.classList.contains('mg-focus')) fe.classList.add('mg-focus'); }   // baglanti listesi yeniden cizildiyse vurgu geri gelir
    if (key === last) return; var moved = last.split(':').slice(0, 2).join(':') !== st.id + ':' + s.index; last = key;
    css(); if (!box) { box = document.createElement('div'); box.className = 'mg-guide'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-live', 'polite'); box.addEventListener('click', onClick); document.body.appendChild(box); }
    box.innerHTML = '<button class="mg-x" data-g="stop" title="' + L('Rehberi durdur', 'Stop the guide') + '">×</button>' +
      '<h3>' + esc(st.title) + '</h3><div class="mg-n">' + L('Adım ', 'Step ') + (s.index + 1) + '/' + s.total + '</div>' +
      '<p class="mg-t">' + esc(s.text) + '</p>' +
      (s.userOnly ? '<div class="mg-u">' + L('Bu adımı siz yapıyorsunuz; Mergen hiçbir şeye basmaz ve yazmaz.', 'You do this step; Mergen does not click or type anything.') + '</div>' : '') +
      (st.stepDone ? '<div class="mg-ok">✓ ' + L('Bu adım tamamlandı.', 'This step is done.') + '</div>' : '') +
      '<div class="mg-b"><button data-g="back"' + (s.index ? '' : ' disabled') + '>' + L('Geri', 'Back') + '</button><button data-g="repeat">' + L('Tekrar', 'Repeat') + '</button>' +
      '<button data-g="next">' + (s.last ? L('Bitir', 'Finish') : L('Tamam', 'Okay')) + '</button>' +
      (s.copy ? '<button data-g="copy" title="' + esc(s.copy) + '">' + L('Kopyala', 'Copy') + '</button>' : '') +
      '<button data-g="mute" title="' + L('Adımların sesli okunması', 'Read steps aloud') + '">' + (st.muted ? L('Sesi aç', 'Sound on') : L('Sesi kapat', 'Sound off')) + '</button></div>' +
      '<div class="mg-n" style="margin:8px 0 0">' + L('Sesle de: "Hey Mergen, tamam / geri / tekrar / rehberi durdur".', 'By voice too: "Hey Mergen, okay / back / repeat / stop guide".') + '</div>';
    if (moved && leave(s.go)) return;   // sesle / centikten ilerlendiyse de dogru sayfaya gecilir
    if (moved) focus(s.focus || (s.go && s.go.split('#')[1]));
    if (st.stepDone && s.done && autoFor !== st.id + ':' + s.index) { autoFor = st.id + ':' + s.index; setTimeout(function () { send('next'); }, 1500); }   // yerel sinyal: bir kez kendiliginden ilerle
  }
  // Yalniz Mergen'in kendi sayfasi (sunucu /yol#bolum bicimini denetler); ayni sekmede gecilir, panel yeni sayfada surer.
  function leave(go) { if (!go || location.pathname === go.split('#')[0]) return false; clearInterval(poll); location.href = go; return true; }
  function stash(t) { try { sessionStorage.setItem('mgGuideSay', t); } catch (e) {} }
  function after(r) { if (r && r.speak === 'hud') { if (r.go && location.pathname !== r.go.split('#')[0]) stash(r.text); else speak(r.text); } if (r && r.active === false) { close(); if (typeof root.toast === 'function') root.toast(r.reply || L('Rehber kapandı.', 'Guide closed.')); return; } refresh(); }
  function send(cmd) {
    if (cmd === 'copy') { try { root.navigator.clipboard.writeText(copyText); if (typeof root.toast === 'function') root.toast(L('Panoya kopyalandı.', 'Copied.')); } catch (e) {} return; }   // gizli olmayan sabit metin; yalniz tiklayinca
    if (busy) return; busy = true; if (cmd !== 'mute') stopAudio();
    var p = cmd === 'mute' ? api('/api/guides/mute', { muted: !muted }) : api('/api/guides/control', { cmd: cmd, source: 'hud' });
    p.then(function (r) { busy = false; if (cmd === 'mute') { last = ''; refresh(); } else after(r); }).catch(function () { busy = false; });
  }
  function onClick(ev) { var b = ev.target.closest('[data-g]'); if (b && !b.disabled) send(b.getAttribute('data-g')); }
  function refresh() { return api('/api/guides/status').then(draw).catch(function () {}); }
  function start(id) {
    return api('/api/guides/start', { id: id, lang: tr() ? 'tr' : 'en' }).then(function (r) {
      if (r && r.error) { if (typeof root.toast === 'function') root.toast(r.error === 'KILL_SWITCH_ACTIVE' ? L('Kill switch açık; rehber başlamadı.', 'Kill switch is on; the guide did not start.') : r.error); return; }
      last = ''; after(r); clearInterval(poll); poll = setInterval(refresh, 3000);   // sesli komut / centikten ilerleme ve baglanti durumu
    });
  }
  function resume() { return api('/api/guides/status').then(function (st) { var t = null; try { t = sessionStorage.getItem('mgGuideSay'); sessionStorage.removeItem('mgGuideSay'); } catch (e) {} if (st && st.active) { if (t && !st.muted) speak(t); draw(st); clearInterval(poll); poll = setInterval(refresh, 3000); } }).catch(function () {}); }
  // Bir sayfadaki "Bana eslik et" dugmeleri: <button data-guide="telegram-bot">
  function bind(rootEl) { (rootEl || document).addEventListener('click', function (ev) { var b = ev.target.closest('[data-guide]'); if (b) { ev.preventDefault(); start(b.getAttribute('data-guide')); } }); }
  root.MergenGuide = { start: start, resume: resume, refresh: refresh, bind: bind, close: close };
})(typeof window !== 'undefined' ? window : this);
