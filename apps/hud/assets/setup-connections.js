// Mergen Setup Center - Baglantilar listesi (plan A2, docs/AYARLAR-SADELESTIRME-PLANI.md; connections-overview/1 uzerine).
// Her satir: durum, ne actigi, tahmini sure, tek dugme. OAuth acilir pencerede acilir; izin gelince pencere kapanir ve satir
// kendiliginden yenilenir. Telegram: telefonda BotFather'i acan QR, guvenli kutu (deger yalniz kasaya gider, ekranda tutulmaz),
// eslesme kodu. Bu dosya hesap acmaz, izin vermez, deger okumaz; yalniz kullanicinin kendi tikladigi adimlari kolaylastirir.
(function (root) {
  'use strict';
  var BOTFATHER = 'https://t.me/BotFather';
  var TOKEN_RE = /^\d{6,12}:[A-Za-z0-9_-]{30,}$/;   // BotFather belirtec bicimi (yalniz bicim; dogrulamayi Telegram yapar)
  var host = null, title = null, fastUntil = 0, timer = null, lastJson = '', activePopup = { win: null, target: null };
  function tr() { try { return (root.MergenI18n && root.MergenI18n.current && root.MergenI18n.current()) === 'tr'; } catch (e) { return false; } }
  function L(t, e) { return tr() ? t : e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function txt(o) { return o ? (tr() ? o.tr : o.en) || o.en || '' : ''; }
  function say(m) { if (typeof root.toast === 'function') root.toast(m); }
  function jump(id) { var el = document.getElementById(id); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  // Kullanici bir adim baslatinca iki dakika boyunca sik yokla (pencere kapanmasa da sonuc gorunsun)
  function watch() { fastUntil = Date.now() + 120000; schedule(); }
  function schedule() { clearTimeout(timer); timer = setTimeout(function () { refresh().then(schedule); }, Date.now() < fastUntil ? 2500 : 15000); }
  function closeActivePopup(notifyOk) {
    var w = activePopup && activePopup.win; activePopup = { win: null, target: null };
    if (w && !w.closed) { try { w.close(); } catch (e) {} if (notifyOk) say(L('✓ Bağlantı tamamlandı; izin penceresi otomatik kapatıldı.', '✓ Connection completed; consent window closed automatically.')); }
  }
  function checkPopupDone(j) {
    if (!activePopup || !activePopup.win || activePopup.win.closed || !activePopup.target || !j || !j.items) return;
    var t = activePopup.target, items = j.items || [], done = false;
    if (t.slot) {
      var yt = items.filter(function (i) { return i.id === 'youtube'; })[0];
      done = !!(yt && (yt.slots || []).some(function (s) { return s.slot === t.slot && s.connected; }));
    } else if (t.id) {
      done = items.some(function (i) { return i.id === t.id && i.status === 'connected'; });
    } else if (t.toolkit) {
      done = items.some(function (i) { return i.toolkit === t.toolkit && i.status === 'connected'; });
    }
    if (done) { closeActivePopup(true); if (typeof root.load === 'function') root.load(); if (typeof root.loadGw === 'function') root.loadGw(); if (typeof root.cpLoad === 'function') root.cpLoad(); }
  }
  function popup(url, target) {
    var w = null; try { w = root.open(url, 'mergen-oauth', 'popup,width=520,height=700'); } catch (e) {}
    if (!w) {
      try { if (root.top && root.top !== root) w = root.open(url, '_blank', 'noopener'); } catch (e) {}
      if (!w) { root.location.href = url; return; }   // acilir pencere engellendiyse ayni sekmede
    }
    activePopup = { win: w, target: target || null };
    watch(); var t = setInterval(function () { if (w.closed) { clearInterval(t); if (activePopup.win === w) activePopup = { win: null, target: null }; lastJson = ''; refresh(); if (typeof root.load === 'function') root.load(); } }, 1000);
  }
  function summary(j) {
    var left = (j.items || []).filter(function (i) { return i.status !== 'connected'; });
    var head = L('Bağlantılar', 'Connections') + ' · ' + j.connected + '/' + j.total;
    var sub = left.length ? L('Kalan bağlantılar şunları açar: ', 'The remaining connections unlock: ') + left.filter(function (i) { return !i.toolkit; }).map(function (i) { return txt(i.unlocks); }).filter(Boolean).join(' · ') + (left.some(function (i) { return i.toolkit; }) ? L(' · sosyal hesaplar (Composio)', ' · social accounts (Composio)') : '')
      : L('Hepsi bağlı. Mergen\'in tüm özellikleri açık.', 'All connected. Every Mergen feature is on.');
    return { head: head, sub: sub };
  }
  function action(i) {
    var done = i.status === 'connected';
    if (i.action === 'youtube') {
      if (!(i.status !== 'missing')) return '<button data-cx="jump" data-to="c1">' + L('Önce 1. adım: Google istemcisi', 'First step 1: Google client') + '</button>';
      return (i.slots || []).map(function (s) { return s.connected ? '<span class="cx-ok">✓ ' + esc(s.name) + '</span>'
        : '<button data-cx="yt" data-slot="' + esc(s.slot) + '">' + L('Bağla: ', 'Connect: ') + esc(s.name) + '</button>'; }).join('');
    }
    if (done) return '';
    if (i.action === 'page') return '<a class="btn" href="' + esc(i.go) + '">' + L('Anahtarı gir', 'Enter the key') + ' →</a>' + (i.id === 'llm' ? ' <button data-guide="llm-openrouter">' + L('Bana eşlik et (ücretsiz OpenRouter)', 'Walk me through it (free OpenRouter)') + '</button>' : '');
    if (i.action === 'google') return '<button data-cx="google">' + L('Google iznini ver', 'Grant Google access') + '</button>';
    if (i.action === 'composio') return '<button data-cx="jump" data-to="c9">' + L('Uygulama seç', 'Choose an app') + '</button> <button data-guide="composio">' + L('Bana eşlik et', 'Walk me through it') + '</button>';
    if (i.action === 'keys') return '<button data-cx="jump" data-to="c4">' + L('Anahtar kutusuna git', 'Go to the key box') + '</button>';
    if (i.action === 'telegram') return telegramPanel(i);
    if (i.action === 'composio' || i.action === 'composio-own') return composioButton(i);
    return '';
  }
  // Composio uygulamasi (2026-10-20): "Bagla" -> sunucu servisi acar, oturumu yeniler ve izin adresini dondurur -> acilir pencere.
  // Kendi uygulamali platformda (X, TikTok) once auth config kimligi (ac_...) kutusu; deger kasaya gider, ekranda tutulmaz.
  var AC_RE = /^ac_[A-Za-z0-9_-]{4,64}$/;
  function composioButton(i) {
    if (i.status === 'missing' && i.own) return '<div class="row"><input id="cxAc-' + esc(i.id) + '" autocomplete="off" spellcheck="false" placeholder="' + L('Auth config kimliği (ac_…)', 'Auth config ID (ac_…)') + '"><button data-cx="ac-save" data-id="' + esc(i.id) + '" data-tk="' + esc(i.toolkit) + '">' + L('Kaydet', 'Save') + '</button></div>';
    if (i.status === 'missing') return '<button data-cx="jump" data-to="c9">' + L('Önce Composio anahtarı', 'Composio key first') + '</button>';
    return '<button data-cx="cx-link" data-tk="' + esc(i.toolkit) + '">' + L('Bağla', 'Connect') + '</button>';
  }
  function cxLink(b) {
    var tk = b.getAttribute('data-tk'); b.disabled = true; b.textContent = L('Hazırlanıyor…', 'Preparing…');
    fetch('/api/composio', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ toolkit: tk }) })
      .then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.url) { b.disabled = false; b.textContent = L('Bağla', 'Connect'); say((j && j.error) || L('İzin sayfası alınamadı.', 'Could not get the consent page.')); return; }
        var w = null; try { w = root.open(j.url, 'mergen-oauth', 'popup,width=520,height=700'); } catch (e) {}
        if (w) { activePopup = { win: w, target: { toolkit: tk } }; watch(); var t = setInterval(function () { if (w.closed) { clearInterval(t); if (activePopup.win === w) activePopup = { win: null, target: null }; lastJson = ''; refresh(); } }, 1000); b.disabled = false; b.textContent = L('Bağla', 'Connect'); return; }
        // Acilir pencere engellendi (tiklama ile adres arasinda sure gecti): yeni bir tiklamayla acilsin
        var a = document.createElement('button'); a.textContent = L('İzin sayfasını aç', 'Open the consent page'); a.addEventListener('click', function () { popup(j.url, { toolkit: tk }); }); b.replaceWith(a);
      }).catch(function () { b.disabled = false; b.textContent = L('Bağla', 'Connect'); say(L('Bağlantı başlatılamadı.', 'Could not start the connection.')); });
  }
  function googleConnect() {
    fetch('/api/workspace/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ noOpen: true }) })
      .then(function (r) { return r.json(); }).then(function (j) {
        if (j && j.url) popup(j.url, { id: 'google' });
        else if (j && j.authorized) { say(L('✓ Google Workspace bağlı.', '✓ Google Workspace connected.')); lastJson = ''; refresh(); }
        else if (typeof root.gwAuth === 'function') { root.gwAuth(); watch(); }
      }).catch(function () { if (typeof root.gwAuth === 'function') root.gwAuth(); watch(); });
  }
  function saveAuthConfig(b) {
    var id = b.getAttribute('data-id'), tk = String(b.getAttribute('data-tk') || '').toUpperCase(); var el = document.getElementById('cxAc-' + id); if (!el) return; var v = el.value.trim();
    if (!AC_RE.test(v)) { say(L('Kimlik ac_ ile başlamalı (Composio > Auth Configs).', 'The ID must start with ac_ (Composio > Auth Configs).')); return; }
    fetch('/api/setup/key', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'COMPOSIO_AUTH_CONFIG_' + tk, value: v }) })
      .then(function (r) { el.value = ''; if (!r.ok) { say(L('Kaydedilemedi.', 'Could not save.')); return; } say(L('Kaydedildi. Composio oturumu yenileniyor; birkaç saniye sonra "Bağla".', 'Saved. The Composio session is refreshing; press "Connect" in a few seconds.')); lastJson = ''; watch(); refresh(); })
      .catch(function () { el.value = ''; say(L('Kaydedilemedi.', 'Could not save.')); });
  }
  function telegramPanel(i) {
    var qr = ''; try { qr = root.MergenQR.svg(BOTFATHER, { label: 'BotFather' }); } catch (e) {}
    var hasToken = i.status === 'partial';
    return '<div class="cx-tg">' +
      (qr ? '<div class="cx-qr">' + qr + '</div>' : '') +
      '<div class="cx-tg-b"><button data-guide="telegram-bot" style="margin-bottom:8px">' + L('Bana eşlik et (sesli, adım adım)', 'Walk me through it (spoken, step by step)') + '</button><ol>' +
      '<li>' + L('Telefonunuzla QR\'ı okutun ya da Telegram\'da ', 'Scan the QR with your phone or open ') + '<a href="' + BOTFATHER + '" target="_blank" rel="noopener noreferrer">t.me/BotFather</a>' + L(' açın. Bunu telefondaki Telegram uygulamasında, elle yapın.', ' in Telegram. Do this by hand in the Telegram app on your phone.') + '</li>' +
      '<li>' + L('<code>/newbot</code> yazın, bir ad ve sonu <code>bot</code> ile biten kullanıcı adı verin.', 'Send <code>/newbot</code>, give a name and a username ending in <code>bot</code>.') + '</li>' +
      '<li>' + L('BotFather\'ın verdiği belirteci aşağıdaki kutuya yapıştırın. Değer yalnız bu bilgisayarın şifreli kasasına gider; sohbete yazmayın.', 'Paste the token BotFather gives you into the box below. It only goes into this PC\'s encrypted vault; never paste it in chat.') + '</li>' +
      '<li>' + L('Çıkan 6 haneli kodu botunuza gönderin.', 'Send the 6-digit code that appears to your bot.') + '</li></ol>' +
      '<div class="row"><input id="cxTgTok" type="password" autocomplete="off" spellcheck="false" placeholder="' + L('Bot belirteci (123456789:AA…)', 'Bot token (123456789:AA…)') + '"><button data-cx="tg-save">' + (hasToken ? L('Yenile', 'Replace') : L('Kaydet', 'Save')) + '</button></div>' +
      telegramHelp() + '</div></div>';
  }
  // Kurulum rehberi (2026-10-24, kullanici istegi): belirteci elle yazmadan aktarma, hesap dondurma, reddedilen belirtec. Yalniz metin ve baglanti; hicbir sey gondermez.
  function telegramHelp() {
    var li = function (tr, en) { return '<li>' + L(tr, en) + '</li>'; };
    return '<details class="cx-help"><summary>' + L('Adım adım rehber ve sorun giderme', 'Step-by-step guide and troubleshooting') + '</summary><ul>' +
      li('<b>Belirteci yazmadan aktarın:</b> bilgisayarda aynı hesapla <a href="https://web.telegram.org" target="_blank" rel="noopener noreferrer">web.telegram.org</a> ya da Telegram Desktop\'u açın, BotFather sohbetindeki belirteci oradan kopyalayıp yukarıdaki kutuya yapıştırın.',
        '<b>Move the token without typing:</b> open <a href="https://web.telegram.org" target="_blank" rel="noopener noreferrer">web.telegram.org</a> or Telegram Desktop on this PC with the same account, copy the token from the BotFather chat and paste it above.') +
      li('<b>Hesabınız dondurulursa:</b> botu uzun süredir kullandığınız, gerçek telefon numaralı hesapla açın; yeni açılmış ya da sanal numaralı hesaplar Telegram\'ın spam korumasına takılabilir. Kısa sürede birden çok bot açmayın, belirteci başka yerlere yapıştırmayın. Dondurma için Telegram\'da <a href="https://t.me/SpamBot" target="_blank" rel="noopener noreferrer">@SpamBot</a> ile itiraz edebilirsiniz.',
        '<b>If your account gets frozen:</b> create the bot from a long-used account with a real phone number; new or virtual-number accounts can trip Telegram\'s spam protection. Do not create several bots in a short time or paste the token elsewhere. You can appeal a freeze with <a href="https://t.me/SpamBot" target="_blank" rel="noopener noreferrer">@SpamBot</a> in Telegram.') +
      li('<b>"Reddetti" ya da "Unauthorized":</b> belirteç yanlış ya da iptal edilmiş. BotFather\'da <code>/mybots</code> → botunuz → <b>API Token</b> → yeni belirteci kopyalayıp <b>Yenile</b>\'ye basın.',
        '<b>"Rejected" or "Unauthorized":</b> the token is wrong or revoked. In BotFather open <code>/mybots</code> → your bot → <b>API Token</b>, copy the new token and press <b>Replace</b>.') +
      li('<b>Kod gitmiyorsa:</b> botunuzun sohbetini açıp önce <code>/start</code> gönderin, sonra 6 haneli kodu yazın.',
        '<b>If the code does not go through:</b> open your bot\'s chat, send <code>/start</code> first, then the 6-digit code.') +
      li('<b>Telegram kullanmak istemiyorsanız:</b> onayları telefonunuza bildirimle almak için telefonda <a href="/m">/m</a> sayfasını açıp bildirimlere izin verin.',
        '<b>Prefer not to use Telegram?</b> To get approvals on your phone as notifications, open the <a href="/m">/m</a> page on your phone and allow notifications.') +
      '</ul></details>';
  }
  function row(i) {
    var st = { connected: L('BAĞLI', 'CONNECTED'), partial: L('YARIM', 'PARTLY'), missing: L('EKSİK', 'MISSING') }[i.status] || i.status;
    var showSteps = i.status !== 'connected' && i.action !== 'telegram';
    return '<div class="ov-row" data-id="' + esc(i.id) + '"><span class="ov-st ' + esc(i.status) + (i.required && i.status !== 'connected' ? ' req' : '') + '">' + st + '</span><div class="ov-b">' +
      '<b>' + esc(txt(i.label)) + '</b>' + (i.required ? ' <span class="hint">' + L('(gerekli)', '(required)') + '</span>' : '') +
      (i.unlocks ? '<div class="cx-u">' + esc(txt(i.unlocks)) + (i.minutes ? ' · ~' + i.minutes + L(' dk', ' min') : '') + '</div>' : '') +
      (showSteps ? '<ol>' + (txt(i.steps) ? (tr() ? i.steps.tr : i.steps.en) : []).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' : '') +
      (i.note ? '<div class="ov-note">' + esc(txt(i.note)) + '</div>' : '') +
      '<div class="cx-a">' + action(i) + '</div>' +
      '<div class="ov-l">' + (i.links || []).map(function (l) { return '<a href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer">' + esc(l.name) + ' ↗</a>'; }).join('') + '</div></div></div>';
  }
  function wizard(j) {
    var gs = (j && j.goals) || []; if (!gs.length) return '';
    return '<div class="cx-wiz" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px;margin:8px 0 12px">' + gs.map(function (g) {
      var badge = g.ready ? '<span class="cx-ok">✓ ' + L('Hazır', 'Ready') + '</span>' : '<button data-cx="wiz" data-row="' + esc(g.nextId || '') + '">' + L('Tamamla', 'Complete') + ' (' + g.done + '/' + g.total + ') →</button>';
      return '<div class="ov-row" style="padding:8px 10px;align-items:center;justify-content:space-between"><div><b>' + esc(txt(g.label)) + '</b></div><div>' + badge + '</div></div>';
    }).join('') + '</div>';
  }
  function draw(j) {
    var s = summary(j); if (title) title.textContent = s.head;
    var pct = j.total ? Math.round((j.connected / j.total) * 100) : 0;
    // Yazilmakta olan belirtec silinmesin: kutu doluysa yalniz baslik ve ozet guncellenir
    var tok = [].slice.call(host.querySelectorAll('input')).some(function (x) { return x.value; }); if (tok) { var sm = host.querySelector('.cx-sum'); if (sm) sm.textContent = s.sub; return; }
    host.innerHTML = '<div class="cx-sum">' + esc(s.sub) + '<div class="cx-prog"><i style="width:' + pct + '%"></i></div></div>' + wizard(j) + (j.items || []).map(row).join('');
  }
  function refresh() {
    return fetch('/api/setup/overview').then(function (r) { return r.json(); }).then(function (j) {
      checkPopupDone(j);
      var k = JSON.stringify(j); if (k !== lastJson) { lastJson = k; draw(j); } return j;
    }).catch(function () { if (host && !lastJson) host.textContent = '—'; });
  }
  function saveToken() {
    var el = document.getElementById('cxTgTok'); if (!el) return; var v = el.value.trim();
    if (!TOKEN_RE.test(v)) { say(L('Bu bir bot belirtecine benzemiyor: rakamlar, iki nokta, sonra uzun bir harf dizisi olmalı.', 'This does not look like a bot token: digits, a colon, then a long string.')); return; }
    fetch('/api/setup/key', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'TELEGRAM_BOT_TOKEN', value: v }) })
      .then(function (r) { el.value = ''; if (!r.ok) { say(L('Kaydedilemedi.', 'Could not save.')); return; } say(L('Kasaya kaydedildi. Eşleştirme kodu birkaç saniyede görünür.', 'Saved to the vault. The pairing code appears in a few seconds.')); lastJson = ''; watch(); refresh(); })
      .catch(function () { el.value = ''; say(L('Kaydedilemedi.', 'Could not save.')); });
  }
  function onClick(ev) {
    var b = ev.target.closest('[data-cx]'); if (!b) return; var k = b.getAttribute('data-cx');
    if (k === 'jump') return jump(b.getAttribute('data-to'));
    if (k === 'wiz') { var rEl = host && host.querySelector('.ov-row[data-id="' + b.getAttribute('data-row') + '"]'); if (rEl) rEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (k === 'yt') { var sl = b.getAttribute('data-slot'); return popup('/api/setup/youtube?slot=' + encodeURIComponent(sl), { slot: sl }); }
    if (k === 'google') return googleConnect();
    if (k === 'tg-save') return saveToken();
    if (k === 'cx-link') return cxLink(b);
    if (k === 'ac-save') return saveAuthConfig(b);
  }
  function render(el, titleEl) {
    host = el; title = titleEl; if (!host) return;
    if (!host.__cx) { host.__cx = true; host.addEventListener('click', onClick);
      host.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && ev.target && ev.target.id === 'cxTgTok') saveToken(); });
      try { var bc = new BroadcastChannel('mergen-oauth'); bc.onmessage = function (ev) { closeActivePopup(ev && ev.data && ev.data.ok); lastJson = ''; refresh(); if (typeof root.load === 'function') root.load(); }; } catch (e) {}
      root.addEventListener('message', function (ev) { if (ev.origin === root.location.origin && ev.data && ev.data.mergen === 'oauth-done') { closeActivePopup(ev.data.ok); lastJson = ''; refresh(); } });
      root.addEventListener('focus', function () { refresh(); });   // Composio / Google sekmesinden donunce
    }
    return refresh().then(schedule);
  }
  root.MergenConnections = { render: render, refresh: refresh, popup: popup, closeActivePopup: closeActivePopup, TOKEN_RE: TOKEN_RE, BOTFATHER: BOTFATHER };
})(typeof window !== 'undefined' ? window : this);
