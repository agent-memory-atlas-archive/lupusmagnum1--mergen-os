// Mergen HUD - sade dil ve Erisilebilirlik (V6; docs/ARAYUZ-SADELESTIRME-PLANI.md §10, kullanici karari 2026-10-24).
// (a) Her zaman: ham hata kodu ("KILL_SWITCH_ACTIVE", "GUIDE_UNKNOWN", "HTTP 503") yerine "ne oldu + ne yapabilirsiniz" cumlesi.
//     Sik kodlar tek tek, digerleri kod bicimine gore (…_NOT_FOUND, …_INVALID, …_BLOCKED). Kodun ardinda Turkce aciklama varsa o korunur.
// (b) Ayarlar -> Erisilebilirlik (Android gibi; her biri ayri anahtar, VARSAYILAN KAPALI, sesle de acilir): sesli sonuclar (uzun is bitince
//     kisa sesli bildirim; sessiz saatlere uyar), ekrani sesli anlat (yeni onay ve sayfa degisimi), daha uzun sure (bildirim, onay karti,
//     sohbet sonmesi uc kat), kisayol Ctrl+Alt+A (hepsini birden ac/kapat; hareketi azalt dahil).
// Yalniz gorunum ve ses: onay vermez, arac calistirmaz, sunucuya ayar yazmaz (tercihler bu tarayicida, hud-prefs.js).
// Tarayicida window.MergenA11y, Node testlerinde module.exports.
(function (root) {
  'use strict';
  var CODE = /\b([A-Z][A-Z0-9]+(?:_[A-Z0-9]+)+)\b/;
  // [ne oldu, ne yapabilirsiniz]
  var KNOWN = {
    KILL_SWITCH_ACTIVE: { tr: ['Acil durdurma açık; Mergen şu an hiçbir iş yapmıyor.', 'Güvenlik sayfasından kapatabilirsiniz.'], en: ['The kill switch is on; Mergen is not doing any work right now.', 'You can turn it off on the Safety page.'] },
    TEST_MODE: { tr: ['Güvenli test modu açık; bu iş çalıştırılmadı.', 'Test modu kapanınca yeniden deneyin.'], en: ['Safe test mode is on; this was not run.', 'Try again when test mode is off.'] },
    NEEDS_CONFIRM: { tr: ['Bu değişiklik onayınızı istiyor.', 'Onay penceresinde "Evet" deyin.'], en: ['This change needs your confirmation.', 'Choose "Yes" in the confirmation window.'] },
    SCREEN_ONLY: { tr: ['Bu ayar güvenlik gereği yalnız kendi ekranından değişir.', 'Ayarın sayfasını açıp oradan değiştirin.'], en: ['For safety this setting only changes on its own screen.', 'Open its page and change it there.'] },
    JOB_CANCELLED: { tr: ['İş iptal edildi.', 'İsterseniz yeniden isteyin.'], en: ['The job was cancelled.', 'Ask again if you still want it.'] },
    JOBS_QUEUE_FULL: { tr: ['İş sırası dolu.', 'Süren işler bitince yeniden deneyin.'], en: ['The job queue is full.', 'Try again when the running jobs finish.'] },
    GUIDE_UNKNOWN: { tr: ['Bu rehber bulunamadı.', '"Rehberleri oku" diyerek listeye bakın.'], en: ['That guide was not found.', 'Say "read guides" to hear the list.'] },
    NOT_CONFIGURED: { tr: ['Bu özellik henüz kurulmadı.', 'Kurulum merkezinden bağlayın; "Bana eşlik et" yardımcı olur.'], en: ['This is not set up yet.', 'Connect it in Setup; "Guide me" can help.'] },
    TIMEOUT: { tr: ['İş zamanında yanıt vermedi.', 'Biraz sonra yeniden deneyin.'], en: ['This did not answer in time.', 'Try again in a moment.'] },
    READ_ONLY: { tr: ['Bu yalnız okunur; buradan değişmez.', ''], en: ['This is read-only and cannot be changed here.', ''] },
  };
  // Kod bicimine gore (sira onemli: ilk eslesen)
  var SHAPES = [
    [/(NOT_FOUND|UNKNOWN)$/, { tr: ['Aranan şey bulunamadı; silinmiş ya da adı değişmiş olabilir.', 'Listeyi yenileyip yeniden deneyin.'], en: ['It was not found; it may have been removed or renamed.', 'Refresh the list and try again.'] }],
    [/(NOT_CONFIGURED|MISSING|NOT_INSTALLED|NOT_CONNECTED|NO_KEY)$/, KNOWN.NOT_CONFIGURED],
    [/(BLOCKED|DENIED|FORBIDDEN|NOT_ALLOWED|REFUSED)$/, { tr: ['Güvenlik kuralı bu işi durdurdu.', 'Gerekiyorsa İzinler sayfasına bakın ya da Mergen\'e nedenini sorun.'], en: ['A safety rule stopped this.', 'Check the Permissions page if needed, or ask Mergen why.'] }],
    [/(INVALID|BAD_[A-Z]+|MALFORMED)$/, { tr: ['Girilen değer geçerli değil.', 'Değeri kontrol edip yeniden deneyin.'], en: ['That value is not valid.', 'Check it and try again.'] }],
    [/(FULL|LIMIT|EXCEEDED|TOO_LARGE|TOO_LONG|TOO_MANY|QUOTA|BUDGET)/, { tr: ['Bir sınıra ulaşıldı.', 'Daha küçük bir istekle ya da biraz sonra yeniden deneyin.'], en: ['A limit was reached.', 'Try a smaller request or try again later.'] }],
    [/(EXPIRED|STALE)$/, { tr: ['Süresi dolmuş.', 'Yeniden başlatıp deneyin.'], en: ['It has expired.', 'Start it again.'] }],
    [/TIMEOUT/, KNOWN.TIMEOUT],
    [/(FAILED|ERROR|CRASH)/, { tr: ['İş tamamlanamadı.', 'Yeniden deneyin; sürerse "çalışmıyor" deyin, Mergen sağlık taraması yapar.'], en: ['This could not be completed.', 'Try again; if it keeps failing, say "it is not working" and Mergen will run a health check.'] }],
  ];
  var NET = { tr: ['Mergen\'e ulaşılamadı.', 'Mergen çalışıyor mu bakın; tepsiden yeniden başlatabilirsiniz.'], en: ['Could not reach Mergen.', 'Check that Mergen is running; you can restart it from the tray.'] };
  var HTTP = { 401: 'AUTH', 403: 'AUTH', 404: 'NF', 429: 'LIMIT', 5: 'SERVER' };
  var HTTPS = { AUTH: { tr: ['Bu işlem için izin yok ya da oturum süresi doldu.', 'Sayfayı yenileyin.'], en: ['Not allowed, or the session expired.', 'Reload the page.'] },
    NF: SHAPES[0][1], LIMIT: SHAPES[4][1], SERVER: { tr: ['Mergen bu isteği işlerken sorun yaşadı.', 'Biraz sonra yeniden deneyin.'], en: ['Mergen had a problem handling this.', 'Try again in a moment.'] } };

  function L(lang) { return lang === 'tr' ? 'tr' : 'en'; }   // diger diller Ingilizceye duser (HUD i18n kurali)
  function join(p) { return (p[0] + (p[1] ? ' ' + p[1] : '')).trim(); }
  // Saf: kod iceren iletiyi sade cumleye cevirir; kod yoksa metni aynen dondurur.
  function plain(input, lang) {
    var s = String(input == null ? '' : input).trim(), l = L(lang); if (!s) return s;
    if (/^(TypeError: )?(Failed to fetch|NetworkError|Load failed)/i.test(s)) return join(NET[l]);
    var h = /^HTTP (\d{3})\b/.exec(s); if (h) { var k = HTTP[h[1]] || (h[1].charAt(0) === '5' ? HTTP[5] : null); if (k) return join(HTTPS[k][l]); }
    var m = CODE.exec(s); if (!m) return s;
    var lead = s.slice(0, m.index).replace(/^(HATA|ERROR|Error)\s*:?\s*/, '').replace(/[\s(:·-]+$/, '').trim(), code = m[1];
    var tail = s.slice(m.index + code.length).replace(/^[\s):·.-]+/, '').trim();
    var known = KNOWN[code] || null; if (!known) for (var i = 0; i < SHAPES.length; i++) if (SHAPES[i][0].test(code)) { known = SHAPES[i][1]; break; }
    var p = known ? known[l] : (l === 'tr' ? ['Bir sorun oluştu.', 'Yeniden deneyin ya da Mergen\'e sorun.'] : ['Something went wrong.', 'Try again or ask Mergen.']);
    // Kodun ardindaki insan aciklamasi (cogu Turkce) genel cumleden iyidir: ayni dildeyse o soylenir
    var tailOk = tail && /[a-zçğıöşü]{3}/.test(tail) && !CODE.test(tail) && (l === 'tr' ? /[çğıöşü]|\b(bu|bir|ve|yok|için|değil)\b/i.test(tail) : !/[çğıöşü]/i.test(tail));
    var what = tailOk && !KNOWN[code] ? tail.replace(/\.?$/, '.') : p[0];
    return ((lead && !CODE.test(lead) ? lead + ': ' : '') + what + (p[1] ? ' ' + p[1] : '')).trim();
  }

  // Saf: "daha uzun sure" acikken bekleme suresi uc kat
  var LONGER = 3;
  function msFor(base, prefs) { return prefs && prefs.a11yLonger === true ? base * LONGER : base; }
  // Saf: biten is icin kisa sesli cumle
  function resultLine(m, lang) {
    var tr = L(lang) === 'tr', st = m && m.status; var head = st === 'ok' ? (tr ? 'İş bitti' : 'Job finished') : st === 'wait' ? (tr ? 'İş iptal edildi' : 'Job cancelled') : (tr ? 'İş tamamlanamadı' : 'Job failed');
    var t = String((m && m.text) || '').replace(/^#\d+\s*/, '').replace(/_/g, ' ').replace(/\s*·\s*/g, ', ').trim(); return head + (t ? ': ' + t : '') + '.';
  }
  var api = { plain: plain, msFor: msFor, resultLine: resultLine, KNOWN: KNOWN, LONGER: LONGER };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  if (!root || !root.document) return;

  function prefs() { try { return root.MergenPrefs ? root.MergenPrefs.load() : {}; } catch (e) { return {}; } }
  function lang() { return prefs().lang || 'en'; }
  function say(text) { try { if (typeof root.__mergenSpeak === 'function') root.__mergenSpeak(String(text).slice(0, 300)); } catch (e) {} }
  // Sessiz saatler: sesli sonuc soylenmez (60 sn onbellek; okunamazsa sessiz sayilmaz)
  var quiet = { at: 0, on: false };
  function quietNow() {
    if (Date.now() - quiet.at < 60000) return Promise.resolve(quiet.on);
    return root.fetch('/api/quiet-hours').then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) { quiet = { at: Date.now(), on: !!(j && j.activeNow) }; return quiet.on; }).catch(function () { return false; });
  }
  api.ms = function (base) { return msFor(base, prefs()); };
  api.say = function (text) { return plain(text, lang()); };
  // hud-jobs.js biten is karti
  api.result = function (m) { if (prefs().a11yResults !== true || !m) return; quietNow().then(function (q) { if (!q) say(resultLine(m, lang())); }); };
  // HUD olaylari (hud-vnext.js onEvent): yeni onay
  api.onEvent = function (ev, data) {
    if (prefs().a11yNarrate !== true || ev !== 'approval:new' || !data) return; var tr = lang() === 'tr';
    say((tr ? 'Yeni onay bekliyor: ' : 'New approval waiting: ') + String(data.reason || data.tool || '').replace(/_/g, ' ').slice(0, 160));
  };
  // Sayfa degisimi (index.html openSheet)
  api.page = function (title) { if (prefs().a11yNarrate !== true || !title) return; say(String(title) + (lang() === 'tr' ? ' açıldı.' : ' is open.')); };
  // Kisayol: Ctrl+Alt+A hepsini birden ac/kapat (hud-prefs a11yAll)
  if (root.top === root) root.addEventListener('keydown', function (e) {   // yalniz ana HUD'da (alt sayfa cercevesinde degil)
    if (!(e.ctrlKey && e.altKey && !e.shiftKey && (e.key === 'a' || e.key === 'A'))) return; e.preventDefault();
    var on = prefs().a11yAll !== true; try { if (root.MergenHUD && root.MergenHUD.setPref) root.MergenHUD.setPref('a11yAll', on); else if (root.MergenPrefs) root.MergenPrefs.set('a11yAll', on); } catch (x) { return; }
    var tr = lang() === 'tr', msg = on ? (tr ? 'Erişilebilirlik açık: sesli sonuçlar, ekranı sesli anlatma, daha uzun süreler, az hareket.' : 'Accessibility on: spoken results, screen narration, longer timeouts, reduced motion.') : (tr ? 'Erişilebilirlik kapalı.' : 'Accessibility off.');
    say(msg); if (typeof root.toast === 'function') root.toast(msg);
  });
  root.MergenA11y = api;
})(typeof window !== 'undefined' ? window : this);
