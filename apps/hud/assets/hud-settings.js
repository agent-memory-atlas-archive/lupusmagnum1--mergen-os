// Mergen OS - Ust kutuda ayar eslesmesi (settings-catalog/1; docs/AYARLAR-SADELESTIRME-PLANI.md A1).
// Kullanici kisa bir ayar cumlesi yazinca ("koyu tema", "odak modunu ac", "telegram bagli mi") istek dil modeline gitmeden
// yerel katalogla eslesir ve sohbete kucuk bir kart duser. Geri alinabilir serbest ayarlar hemen uygulanir ve "Geri al" sunulur;
// onay isteyenler (kill switch) dugmeyle, ekran-yalniz ayarlar yalniz ilgili sayfaya gotururek ele alinir.
// Eslesme yoksa ya da hata olursa false doner ve istek her zamanki gibi Mergen'e gider. Gizli deger almaz, gondermez.
(function (root) {
  'use strict';
  var skip = null;   // "Mergen'e sor" ile gonderilen metin bir kez yerel eslesmeyi atlar
  var voiceTurn = false;   // istek mikrofonla geldiyse (ya da sesli yanit anahtari aciksa) ilk kart sesli okunur (V1)
  function lang() { try { return (root.MergenPrefs.load().lang || 'en') === 'tr' ? 'tr' : 'en'; } catch (e) { return 'en'; } }
  function e(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var TXT = {
    tr: { now: 'şu an', done: 'Tamam', undo: 'Geri al', ask: "Mergen'e sor", open: 'Aç', screen: 'Bu ayar güvenlik gereği yalnız kendi ekranından değişir. Ekranı açmak için düğmeye basın.', fail: 'Değiştirilemedi', confirm: 'Emin misiniz?', edit: 'Değiştir',
      risky: 'Bu değişiklik harcamayı ya da verinin gittiği yeri etkiler. Onaylıyor musunuz?', NOT_CONFIGURED: 'Bu model henüz hazır değil: önce anahtarını girin.', NOT_INSTALLED: 'Bu ses henüz kurulu değil.', SET_FAILED: 'Mergen bu ayarı şu an değiştiremedi.', INVALID_VALUE: 'Bu değer bu ayar için geçerli değil.', choose: 'Seçenekler' },
    en: { now: 'now', done: 'Done', undo: 'Undo', ask: 'Ask Mergen', open: 'Open', screen: 'For safety this setting only changes from its own screen. Press the button to open it.', fail: 'Could not change', confirm: 'Are you sure?', edit: 'Change',
      risky: 'This change affects spending or where your data goes. Do you confirm?', NOT_CONFIGURED: 'This model is not ready yet: enter its key first.', NOT_INSTALLED: 'This voice is not installed yet.', SET_FAILED: 'Mergen could not change this setting right now.', INVALID_VALUE: 'That value is not valid for this setting.', choose: 'Options' },
  };
  function T(k) { return TXT[lang()][k]; }
  function plain(s) { return String(s || '').replace(/\*\*/g, '').replace(/[✓↗]/g, '').replace(/\s+/g, ' ').trim(); }
  function card(text, links) {
    if (typeof root.addMsg !== 'function') return null;
    if (voiceTurn) {   // sesle sorulduysa kart da sesle soylenir: deger, secenekler ve "yalniz ekrandan" ise nerede oldugu
      voiceTurn = false; var opts = links.filter(function (l) { return l.say; }).map(function (l) { return l.label; });
      try { if (typeof root.__mergenSpeak === 'function') root.__mergenSpeak(plain(text) + (opts.length ? '. ' + T('choose') + ': ' + opts.join(', ') : '')); } catch (x) {}
    }
    if (typeof root.openDrawer === 'function') root.openDrawer('chat');
    var el = root.addMsg('ai', text); var bub = el && el.querySelector('.bub'); if (!bub || !links.length) return el;
    bub.insertAdjacentHTML('beforeend', '<div class="pend">' + links.map(function (l, i) { return '<a data-st="' + i + '">' + e(l.label) + '</a>'; }).join('') + '</div>');
    bub.querySelector('.pend').onclick = function (ev) { var a = ev.target.closest('a[data-st]'); if (a) links[Number(a.getAttribute('data-st'))].run(el); };
    return el;
  }
  function open(go, label) { return { label: T('open') + ': ' + label + ' ↗', run: function () { if (root.openSheet) root.openSheet(go, label); else root.location.href = go; } }; }
  function askLink(text) { return { label: T('ask'), run: function () { skip = text; if (typeof root.send === 'function') root.send(text); } }; }
  function optLabel(m, v) { var o = (m.options || []).filter(function (x) { return x.value === v; })[0]; return o ? o.label : String(v); }
  function post(id, value, confirmed) {
    return fetch('/api/settings/set', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: id, value: value, confirmed: confirmed === true }) })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }); });
  }
  // Riskli degisiklik (model, harcama tavanini yukseltmek): sunucu NEEDS_CONFIRM der; kullanici onay penceresinde "evet" derse yeniden gonderilir
  function confirmed(r, id, value) {
    if (!r || r.error !== 'NEEDS_CONFIRM') return Promise.resolve(r);
    var s = r.summary ? r.summary[lang()] : ''; var msg = s + ' — ' + T('risky');
    if (voiceTurn) { voiceTurn = false; try { if (typeof root.__mergenSpeak === 'function') root.__mergenSpeak(plain(s + '. ' + T('risky'))); } catch (x) {} }   // onay penceresi sesle de soylenir (sesli onay: V2)
    var ask = root.MergenDialog ? root.MergenDialog.confirm(msg, { danger: true }) : Promise.resolve(root.confirm(msg));
    return ask.then(function (yes) { return yes ? post(id, r.value !== undefined ? r.value : value, true) : { ok: false, cancelled: true }; });
  }
  // Tek noktadan degistir: client tercihi tarayicida, sunucu ayari route ile. Sonuc: { ok, before }
  function change(m, value) {
    if (m.kind === 'client') {
      var before; try { before = root.MergenPrefs.load()[m.pref]; } catch (x) {}
      return post(m.id, value).then(function (r) { return confirmed(r, m.id, value); }).then(function (r) { if (!r.ok) return r; root.MergenHUD.setPref(m.pref, value); return { ok: true, before: before, labels: r.labels }; });
    }
    return post(m.id, value).then(function (r) { return confirmed(r, m.id, value); });
  }
  function applied(m, value, r, text) {
    var links = [];
    if (r.before !== undefined && r.before !== null && r.before !== value) links.push({ label: T('undo'), run: function (el) { change(m, r.before).then(function () { if (el) el.remove(); }); } });
    links.push(askLink(text));
    card('✓ **' + m.label + '**: ' + (r.labels && r.labels[lang()] ? r.labels[lang()] : optLabel(m, value)), links);
  }
  function refused(m, r, text) {
    if (r && r.cancelled) return;
    if (r && r.error === 'SCREEN_ONLY') return card('**' + m.label + '** · ' + T('screen'), [open(m.go || r.go, m.label), askLink(text)]);
    var why = r && TXT[lang()][r.error]; var links = [askLink(text)]; if (why && r.go && r.go !== '/') links.unshift(open(r.go, m.label));
    var said = r && r.error && root.MergenA11y ? root.MergenA11y.say(r.error) : '';   // V6: ham kod yerine sade cumle
    card('**' + m.label + '** · ' + (why || (said && said !== r.error ? e(said) : T('fail') + (r && r.error ? ' (' + e(r.error) + ')' : ''))), links);
  }
  function show(m, text) {
    var cur = m.currentLabel; if (m.kind === 'client') { try { var v = root.MergenPrefs.load()[m.pref]; cur = v == null ? '' : optLabel(m, v); } catch (x) {} }
    var head = '**' + m.label + '**' + (cur ? ' · ' + T('now') + ': ' + cur : '') + (m.note ? '\n\n' + m.note : '');
    var links = (m.options || []).map(function (o) { return { label: o.label, say: true, run: function (el) {
      var go = function () { change(m, o.value).then(function (r) { if (r.cancelled) return; if (el) el.remove(); if (r.ok) applied(m, o.value, r, text); else refused(m, r, text); }); };
      if (!m.confirm) return go();
      var ask = root.MergenDialog ? root.MergenDialog.confirm(m.label + ': ' + o.label + ' — ' + T('confirm'), { danger: true }) : Promise.resolve(root.confirm(T('confirm')));
      ask.then(function (yes) { if (yes) go(); }); } }; });
    // Serbest metinli ayar (ornek: yasadigin sehir): kucuk giris penceresi
    if (m.text) links.unshift({ label: T('edit'), run: function (el) {
      var pre = m.current && String(m.current).indexOf(':') < 0 ? m.current : '';   // harcama tavani gibi ic bicimli degerler kutuya yazilmaz ("2" ya da "aylik 20" yeter)
      var ask = root.MergenDialog ? root.MergenDialog.prompt(m.label, { value: pre }) : Promise.resolve(root.prompt(m.label, pre));
      ask.then(function (v) { if (typeof v !== 'string' || !v.trim()) return; change(m, v.trim()).then(function (r) { if (r.cancelled) return; if (el) el.remove(); if (r.ok) applied(m, r.value || v.trim(), r, text); else refused(m, r, text); }); }); } });
    if (m.go && m.go !== '/') links.push(open(m.go, m.label));
    links.push(askLink(text)); card(head, links);
  }
  function index(text) {
    return fetch('/api/settings/catalog?lang=' + lang()).then(function (r) { return r.json(); }).then(function (j) {
      var body = (j.groups || []).filter(function (g) { return g.items.length; }).map(function (g) {
        return '**' + g.label + '**: ' + g.items.map(function (i) { return i.label + (i.currentLabel ? ' (' + i.currentLabel + ')' : ''); }).join(' · ');
      }).join('\n\n');
      card(body + '\n\n' + (lang() === 'tr' ? 'Değiştirmek için yazmanız yeter: "koyu tema", "odak modunu aç", "telegram bağlı mı".' : 'Just type what you want: "dark theme", "focus mode on", "is telegram connected".'), [askLink(text)]);
    });
  }
  // true: istek burada ele alindi (Mergen'e gitmez); false: her zamanki yol
  function tryLocal(text) {
    text = String(text || '').trim(); if (!text) return Promise.resolve(false);
    if (skip !== null && skip === text) { skip = null; return Promise.resolve(false); }
    if (text.split(/\s+/).length > 7 || text.charAt(0) === '/') return Promise.resolve(false);
    return fetch('/api/settings/match?lang=' + lang() + '&q=' + encodeURIComponent(text)).then(function (r) { return r.ok ? r.json() : { match: null }; }).then(function (j) {
      var m = j && j.match; if (!m) return false;
      try { voiceTurn = (typeof root.__mergenMicTake === 'function' && root.__mergenMicTake()) || !!(typeof root.VR === 'function' && root.VR() && root.VR().isOn()); } catch (x) { voiceTurn = false; }
      try { fetch('/api/usage/hit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ setting: m.id }), keepalive: true }).catch(function () {}); } catch (x) {}   // yalniz ayar kimligi (plan A4 olcme)
      if (typeof root.addMsg === 'function') root.addMsg('user', text);
      if (m.kind === 'index') { index(text); return true; }
      if ((m.kind === 'client' || m.kind === 'server') && m.value !== undefined && m.value !== null && !m.question && !m.confirm) {
        change(m, m.value).then(function (r) { if (r.ok) applied(m, m.value, r, text); else refused(m, r, text); }); return true;
      }
      show(m, text); return true;
    }).catch(function () { return false; });
  }
  root.MergenSettings = { tryLocal: tryLocal };
})(typeof window !== 'undefined' ? window : this);
