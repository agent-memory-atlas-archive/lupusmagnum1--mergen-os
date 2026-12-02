// Mergen HUD - ana sohbette Turkce sesli yanit. Ayri dugme YOK: kullanici mevcut mikrofon dugmesiyle (veya Alt+M) konustugunda
// ve Mergen Turkce yanit verdiginde, yanit yerelde Turkce seslendirilir (POST /api/voice-tr/speak).
// Mevcut mikrofon akisina, ses politikasina ve gonderme islevine DOKUNMAZ: yalniz /api/stt ve /command yanitlarinin KOPYASINI okur.
// 2026-10-10 (kullanici karari, kisisel kullanim): yanit Almanca, Rusca, Arapca veya Korece ise ayni yerel uc o dilin sesiyle okur;
// baska bir dildeyse (ornek: Ingilizce) oturumluk sesli yanit ornegine (VR().spoken) devredilir. Sesli yanit anahtari ACIKSA bu betik susar (yanit zaten okunur).
// Yazarak sorulan sorular seslendirilmez. Otomatik dinleme yok. Saf yardimcilar Node testlerinde module.exports.
(function (root) {
  var MAX_SPEAK = 900;
  // Seslendirilecek metin: bicim isaretleri, baglantilar ve kod bloklari cikarilir; cumle sinirinda kisaltilir.
  function speakable(text) {
    var t = String(text == null ? '' : text).replace(/```[\s\S]*?```/g, ' ').replace(/https?:\/\/\S+/g, ' ').replace(/\[ek:[^\]]*\]/g, ' ').replace(/[*_#`>|\[\]]/g, ' ').replace(/\s+/g, ' ').trim();
    if (t.length <= MAX_SPEAK) return t; var cut = t.slice(0, MAX_SPEAK); var i = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? ')); return (i > 200 ? cut.slice(0, i + 1) : cut).trim();
  }
  // Metin Turkce mi? Turkceye ozgu harfler veya sik kullanilan sozcukler.
  function looksTurkish(text) { var t = String(text || ''); return /[çğışöüÇĞİŞÖÜ]/.test(t) || /(^|\s)(ve|bir|bu|için|icin|değil|evet|hayır|tamam|merhaba|nasıl|şu|ama|çok|var|yok)(\s|[.,!?]|$)/i.test(t); }
  function install(win) {
    var doc = win.document; if (!doc.getElementById('input') || win.__mergenVoiceTr) return; win.__mergenVoiceTr = true;
    var realFetch = win.fetch.bind(win), pending = false, timer = null, audio = null;
    function stopAudio() { if (audio) { try { audio.pause(); } catch (e) {} audio = null; } }
    var LOCAL = ['tr', 'de', 'ru', 'ar', 'ko'];
    // Sunucu yerel ses dillerini bildirir (tek ses kuruluysa on bir dil); liste oturumluk sesli yanit ornegiyle paylasilir. Yalniz okuma.
    try { realFetch('/api/voice-tr/health').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && Array.isArray(j.languages) && j.languages.length) { LOCAL = j.languages.filter(function (x) { return typeof x === 'string' && /^[a-z]{2}$/.test(x); }); if (win.MergenVoiceReplies && win.MergenVoiceReplies.setLocal) win.MergenVoiceReplies.setLocal(LOCAL); } }).catch(function () {}); } catch (e) {}
    function hudLang() { try { return (win.MergenPrefs.load().lang) || 'en'; } catch (e) { return 'en'; } }
    function langOf(text) { try { if (win.MergenVoiceReplies && win.MergenVoiceReplies.detect) return win.MergenVoiceReplies.detect(text, hudLang()); } catch (e) {} return looksTurkish(text) ? 'tr' : null; }
    win.__mergenMicPending = function () { return pending; };   // send(): bu tur mikrofonla mi soruldu (akisli ses icin)
    // Yerel ayar karti (hud-settings.js) /command gondermez: mikrofon isaretini kendisi tuketir ve kart metnini ayni yoldan sesli okutur
    win.__mergenMicTake = function () { var p = pending; pending = false; win.clearTimeout(timer); return p; };
    win.__mergenSpeak = function (text) { var l = looksTurkish(text) ? 'tr' : langOf(text); if (LOCAL.indexOf(l) >= 0) return speak(text, l);
      var vr = null; try { vr = typeof win.VR === 'function' ? win.VR() : null; } catch (e) {} if (vr && vr.spoken) vr.spoken(speakable(text), hudLang(), true); };
    function onReply(text) { if (win.__mergenVoiceStreaming) return;   // bu turun sesi akisli yanit tarafindan zaten okunuyor
      var vr = null; try { vr = typeof win.VR === 'function' ? win.VR() : null; } catch (e) {} if (vr && vr.isOn && vr.isOn()) return;   // anahtar acik: yanit zaten okunuyor
      var l = looksTurkish(text) ? 'tr' : langOf(text); if (LOCAL.indexOf(l) >= 0) speak(text, l); else if (vr && vr.spoken) vr.spoken(speakable(text), hudLang(), true); }
    async function speak(text, lang) { var t = speakable(text); if (!t) return; try { var r = await realFetch('/api/voice-tr/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(lang && lang !== 'tr' ? { text: t, lang: lang } : { text: t }) }); if (!r.ok) return; var b = await r.blob(); stopAudio(); audio = new win.Audio(win.URL.createObjectURL(b)); audio.play().catch(function () {}); } catch (e) {} }
    win.fetch = function (u, o) {
      var p = realFetch(u, o);
      try { var url = String(u), post = o && o.method === 'POST';
        if (post && url === '/api/stt') { stopAudio(); p.then(function (r) { if (r.ok) { pending = true; win.clearTimeout(timer); timer = win.setTimeout(function () { pending = false; }, 120000); } }).catch(function () {}); }
        else if (post && url === '/command' && pending) { pending = false; p.then(function (r) { return r.clone().json(); }).then(function (j) { if (j && j.reply && j.success !== false) onReply(j.reply); }).catch(function () {}); }
      } catch (e) {}
      return p;
    };
  }
  var api = { MAX_SPEAK: MAX_SPEAK, speakable: speakable, looksTurkish: looksTurkish, install: install };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else { root.MergenVoiceTr = api; try { if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', function () { install(root); }); else install(root); } catch (e) {} }
})(typeof window !== 'undefined' ? window : this);
