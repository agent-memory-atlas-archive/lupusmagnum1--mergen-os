// Mergen HUD - dosya ekleme: giris kutusunda "+" dugmesi ve surukle-birak. Dosya yalniz yerel Mergen'e yuklenir (POST /api/attach);
// yuklenen her ek icin giris kutusuna "[ek:<kimlik> <ad>]" imi eklenir, boylece Mergen eki `attachment_read` ile okuyabilir.
// Is mantigina dokunmaz; gonderme islevini degistirmez. Saf yardimcilar Node testlerinde module.exports.
(function (root) {
  var MAX = 200 * 1024 * 1024;
  var EXT = ['txt', 'md', 'csv', 'json', 'log', 'srt', 'html', 'xml', 'yaml', 'yml', 'pdf', 'docx', 'xlsx', 'pptx', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'wav', 'mp3', 'm4a', 'ogg', 'webm', 'flac', 'aac', 'opus', 'wma', 'mp4', 'mov', 'mkv', 'avi'];
  function extOf(name) { var m = /\.([A-Za-z0-9]{1,5})$/.exec(String(name || '')); return m ? m[1].toLowerCase() : ''; }
  function check(file) { if (!file || !file.name) return 'ATTACH_EMPTY'; if (EXT.indexOf(extOf(file.name)) < 0) return 'ATTACH_TYPE_NOT_ALLOWED'; if (!(file.size > 0)) return 'ATTACH_EMPTY'; if (file.size > MAX) return 'ATTACH_TOO_LARGE'; return null; }
  function token(a) { return '[ek:' + a.id + ' ' + a.name + ']'; }
  function install(win) {
    var doc = win.document, box = doc.querySelector('.cmd'), input = doc.getElementById('input'); if (!box || !input || doc.getElementById('hxAttach')) return;
    var T = function (s) { try { var p = win.MergenPrefs ? win.MergenPrefs.load() : null; return win.MergenI18n ? win.MergenI18n.t(s, (p && p.lang) || 'en') : s; } catch (e) { return s; } };
    var btn = doc.createElement('button'); btn.type = 'button'; btn.id = 'hxAttach'; btn.className = 'mic'; btn.title = T('Attach file'); btn.setAttribute('aria-label', T('Attach file')); btn.textContent = '+'; btn.style.cssText = 'font:600 22px/1 system-ui,sans-serif';
    var pick = doc.createElement('input'); pick.type = 'file'; pick.multiple = true; pick.hidden = true; pick.accept = EXT.map(function (e) { return '.' + e; }).join(',') + ',audio/*,image/*,video/*';
    var note = doc.createElement('div'); note.id = 'hxAttachNote'; note.setAttribute('role', 'status'); note.style.cssText = 'font-size:12.5px;opacity:.8;margin-top:6px;overflow-wrap:anywhere'; note.hidden = true;
    var tray = doc.createElement('div'); tray.id = 'hxAttachTray'; tray.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px;width:100%;align-items:center';
    box.insertBefore(btn, box.firstChild); box.appendChild(pick);
    if (box.parentNode) { box.parentNode.insertBefore(tray, box); box.parentNode.insertBefore(note, box.nextSibling); }
    function say(t) { note.textContent = t; note.hidden = !t; }
    function formatSize(b) { return b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB'; }
    async function upload(file) {
      var bad = check(file); if (bad) { say(T('Could not attach') + ': ' + file.name + ' (' + bad + ')'); return; }
      say(T('Attaching…') + ' ' + file.name);
      var chip = doc.createElement('div');
      chip.className = 'hx-attach-chip';
      chip.style.cssText = 'display:inline-flex;align-items:center;gap:8px;padding:4px 10px;border-radius:10px;background:rgba(12,14,19,.85);border:1px solid rgba(40,217,236,.4);backdrop-filter:blur(8px);box-shadow:0 4px 14px rgba(0,0,0,.35);font-size:12px;color:#e6edf3;transition:all .2s';
      var chipLoad = doc.createElement('span'); chipLoad.textContent = '⏳ ' + file.name;
      chip.appendChild(chipLoad);
      tray.appendChild(chip);
      try {
        var r = await win.fetch('/api/attach', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) }, body: file });
        var j = await r.json(); if (!r.ok) throw new Error(j.code || 'ATTACH_FAILED');
        var tok = token(j);
        input.value = (input.value ? input.value.replace(/\s+$/, '') + ' ' : '') + tok + ' ';
        input.dispatchEvent(new win.Event('input', { bubbles: true }));
        input.focus();
        say(T('Attached') + ': ' + j.name);
        while (chip.firstChild) chip.removeChild(chip.firstChild);
        var ext = extOf(file.name);
        var isImg = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].indexOf(ext) >= 0;
        var isAud = ['wav', 'mp3', 'm4a', 'ogg', 'webm', 'flac', 'aac', 'opus', 'wma'].indexOf(ext) >= 0;
        if (isImg && win.URL && win.URL.createObjectURL) {
          try {
            var thumb = doc.createElement('img');
            thumb.src = win.URL.createObjectURL(file);
            thumb.alt = file.name;
            thumb.style.cssText = 'width:32px;height:32px;object-fit:cover;border-radius:6px;border:1px solid rgba(40,217,236,.5)';
            chip.appendChild(thumb);
          } catch (_) {}
        } else if (isAud) {
          var audIcon = doc.createElement('span');
          audIcon.textContent = '🎵 ' + ext.toUpperCase().slice(0, 4);
          audIcon.style.cssText = 'font:700 10px var(--mono,monospace);padding:2px 6px;border-radius:4px;background:rgba(40,217,236,.18);color:#28d9ec;border:1px solid rgba(40,217,236,.35)';
          chip.appendChild(audIcon);
        } else {
          var icon = doc.createElement('span');
          icon.textContent = ext.toUpperCase().slice(0, 4);
          icon.style.cssText = 'font:700 10px var(--mono,monospace);padding:2px 5px;border-radius:4px;background:rgba(255,48,86,.18);color:#ff3056;border:1px solid rgba(255,48,86,.35)';
          chip.appendChild(icon);
        }
        var lbl = doc.createElement('span');
        lbl.textContent = (file.name.length > 18 ? file.name.slice(0, 16) + '…' : file.name) + ' (' + formatSize(file.size) + ')';
        chip.appendChild(lbl);
        var idleStat = doc.createElement('span');
        idleStat.textContent = '✓ ' + (T('Ready') || 'Hazır (Idle)');
        idleStat.style.cssText = 'color:#38d9a9;font-size:10.5px;font-weight:600;padding:2px 6px;border-radius:6px;background:rgba(56,217,169,.12);border:1px solid rgba(56,217,169,.25)';
        chip.appendChild(idleStat);
        var delBtn = doc.createElement('button');
        delBtn.type = 'button';
        delBtn.textContent = '✕';
        delBtn.title = T('Remove') || 'Kaldır';
        delBtn.style.cssText = 'all:unset;cursor:pointer;color:rgba(255,255,255,.6);font-size:13px;font-weight:700;padding:0 3px;margin-left:4px';
        delBtn.onclick = function (e) {
          e.stopPropagation();
          if (chip.parentNode) chip.parentNode.removeChild(chip);
          input.value = input.value.replace(tok, '').replace(/\s{2,}/g, ' ').trim();
          input.dispatchEvent(new win.Event('input', { bubbles: true }));
        };
        chip.appendChild(delBtn);
      } catch (e) {
        say(T('Could not attach') + ': ' + file.name + ' (' + e.message + ')');
        if (chip.parentNode) chip.parentNode.removeChild(chip);
      }
    }
    async function many(files) {
      var arr = Array.prototype.slice.call(files || []);
      for (var i = 0; i < arr.length && i < 50; i++) await upload(arr[i]);
    }
    btn.addEventListener('click', function () { pick.click(); });
    pick.addEventListener('change', function () {
      var files = Array.prototype.slice.call(pick.files || []);
      pick.value = '';
      if (files.length) many(files);
    });
    var stop = function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { e.preventDefault(); return true; } return false; };
    doc.addEventListener('dragover', function (e) { if (stop(e)) box.style.outline = '1px dashed currentColor'; });
    doc.addEventListener('dragleave', function () { box.style.outline = ''; });
    doc.addEventListener('drop', function (e) {
      box.style.outline = '';
      if (stop(e) && e.dataTransfer.files && e.dataTransfer.files.length) {
        var files = Array.prototype.slice.call(e.dataTransfer.files);
        many(files);
      }
    });
  }
  var api = { MAX: MAX, EXT: EXT, extOf: extOf, check: check, token: token, install: install };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else { root.MergenAttach = api; try { if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', function () { install(root); }); else install(root); } catch (e) {} }
})(typeof window !== 'undefined' ? window : this);
