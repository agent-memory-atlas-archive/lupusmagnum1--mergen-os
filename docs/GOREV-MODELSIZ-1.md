# Görev: Modelsiz otomasyon — 1. aşama (ortak kayıt tablosu + A grubu M0 işleri)

Yazan: Claude (denetçi), 2026-11-10. Uygulayan: diğer ajan. Denetim: Claude (diff + testler), sonra kullanıcı onayıyla canlı.
Önce oku: `CLAUDE.md`, `docs/MODELSIZ-OTOMASYON-PLANI.md` (iş listesi A/B/C ve seviyeler M0–M3).
Kurallar: yeni bağımlılık yok, push yok, birleştirme/yeniden başlatma yok, canlı DB'ye yazma yok. Her adım **ayrı commit**; her commit öncesi tam `npm test` (şimdi 2078 geçer / 0 başarısız) ve staged diff'te gizli değer taraması. Kapatma anahtarı: `MERGEN_QUICK_INTENTS=0` → bugünkü davranış.
Sıra: bu görev **H3 görevinden (`docs/GOREV-HIZ-H3-SES.md`) sonra** başlar; H3'ün 3. adımı (selamlaşmada araçsız çağrı) bu motorla çakışırsa H3 adım 3'ü atla ve bunu yaz.

## Değişmez güvenlik ilkeleri
- Kalıp yalnız **kesin** cümleyi tanır; şüphede modele gider (mevcut `list-quick` / `capture-quick` deseni). Her kalıbın **eşleşmemesi gereken** örnek testleri vardır (ör. "hava nasıl" eşleşir; "hava durumu uygulaması yaz" / "havalandırmayı aç" eşleşmez).
- Araçlar **`agent.runTool` yolundan** çalışır (risk sınıfı, politika, kill switch, denetim `audit('mergen','tool:<ad>','[hizli yol] ...')`, kanıt aynen). Doğrudan servis çağrısı yalnız salt-okunur yerel veride (saat, tarih).
- M0 yalnız **okuma ve geri alınabilir** işler. Onay gerektiren araç kalıpla eşleşirse çalıştırılmaz: normal onay kartı oluşur (mevcut yol).
- Dış içerik (e-posta, haber, web) yanıtı karantina/kalkan kurallarına tabi; yanıt şablonu yalnız alan adı/başlık/gönderen/konu gösterir, gövde metni M0'da okunmaz.
- Kanal kuralları korunur: `opts.aside`, `TRIAL` kanalı, `safety.blocked`, `guard.killed()` kontrolleri mevcut bloklardaki gibi.
- Yanıtlar kısa, markdown'sız, sesle okunabilir; HUD dilinde (tr/en en az).
- `turn-timing` `fast` etiketi her işte doldurulur (ör. `fast: 'weather'`), `speed-report` modelsiz oranı görür.

## Adım 0 — H3 denetim düzeltmeleri (Claude denetimi, 2026-11-10; ilk iş, ayrı commit)
- **D1 (önemli):** `services/core/complexity-engine.js` `isPureChat` onay/yanıt sözlerini de araçsız sayıyor (`CHAT` içindeki evet, tamam, olur, hayır, peki, anladım, ok, yes, no). Sorun: Mergen "Hatırlatıcı kurayım mı?" diye sorduktan sonra kullanıcı "evet" derse tur araçsız gider; model işi yapamaz ve "kurdum" diyebilir (uydurulmuş eylem). Düzeltme: `isPureChat` için ayrı, yalnız selamlaşma/teşekkür/vedalaşma listesi (merhaba, selam, günaydın, iyi akşamlar/geceler, nasılsın, naber, teşekkür, sağ ol, eyvallah, hi, hello, thanks, good morning…); onay sözleri **hiç** araçsız gitmez. `CHAT` (zorluk motoru) değişmez. Test: "evet", "tamam", "olur", "ok", "yes" → `false`; "merhaba", "teşekkürler" → `true`; ayrıca ajan testinde önceki asistan iletisi soru iken "evet" → araçlı.
- **D2 (önemli):** Adım 2'de `services/operator/daily-tools.js` `reminder_set` ve `todo_add` `text` açıklamasından `VERBATIM` kaldırıldı (sabit hâlâ tanımlı, kullanılmıyor). Bu, 2026-11-09 canlı düzeltmesinin geri dönüşü (ücretsiz model kullanıcının sözcüklerini değiştiriyordu). Düzeltme: iki araçta `text` açıklaması yeniden `VERBATIM` olsun; token gerekiyorsa `VERBATIM` metni kısaltılabilir ama anlamı (kullanıcının sözcükleri, çevirme/özetleme yok, köşeli parantezli etiketler korunur) kalır. Test: iki aracın şemasında açıklama `VERBATIM`'e eşit.
- **D3 (küçük):** `services/core/agent.js` araçsız tur yeniden deneme ifadesi yalnız ASCII ("bakayim"); Türkçe "bakayım", "kontrol edeyim", "araştırayım" eşleşmez. Düzeltme: metni `complexity-engine.norm` ile katlayıp eşleştir. Test: "Bakayım…" → yeniden deneme.
- Kabul: tam `npm test`; `speed-report --tools` çekirdek sayısı commit iletisinde (D2 birkaç token ekler, sorun değil).

## Adım 1 — Ortak kayıt tablosu (davranış değişmez)
- Yeni dosya `services/operator/intent-router.js` (ad çakışması yok; `quick-tools.js` başka iş yapar). Biçim: `[{ id, level: 'M0', intent(text, ctx) → args|null, async run(args, deps) → { reply, tools:[...] }, guard?: (opts)=>bool }]` ve `route(text, opts, deps)`.
- `services/core/agent.js` içindeki mevcut hızlı yol `if` bloklarını (media, fx, list-quick, app-type/app-point/forget/calc/capture) bu tabloya **sarmalayıcı** olarak bağla. Sıra ve öncelik aynen korunur; voice-approve, guides, voice-setup, voice-nav ve skill_draft özel kanal koşulları nedeniyle şimdilik yerinde kalabilir (yaz).
- Kabul: bütün mevcut testler değişmeden geçer; yeni `tests/intent-router.test.js` sıra/öncelik ve `MERGEN_QUICK_INTENTS=0` davranışını doğrular. `docs/IMPLEMENTATION-STATUS.md`'ye yeni dosya gerekçesi.

## Adım 2 — Zaman ve hesap (A1, A2, A8, A17, A18)
- Saat, tarih/gün, birim çevirme (uzunluk, ağırlık, sıcaklık, süre: "bir günde kaç saniye"), sayaç ("10 dakika sayaç kur" → `reminder_set`), alarm ("yarın 7'de uyandır" → `reminder_set`).
- `calc-quick` ile çakışmayı test et.

## Adım 3 — Hava ve piyasa (A3, A4, A6)
- `weather` aracı; şehir yoksa profil şehri (`services/operator/profile.js`), o da yoksa modele bırak. "yarın", "bugün", "hafta sonu", "şemsiye gerekir mi" → şablon ("Yarın Denizli 18°, yağmur olasılığı %60; şemsiye alın.").
- Altın/kripto: mevcut piyasa aracı varsa onunla (`services/` içinde ara; yoksa bu işi atla ve yaz — yeni dış API ekleme).

## Adım 4 — Takvim ve e-posta okuma (A26–A29, A31 kural kısmı)
- Composio `gcalcx` / `gmailcx` okuma araçları (araç adı yalnız `tool-names.composioTool(slug)`); bağlı değilse kısa "Takvim bağlı değil, Hesaplar sayfasından bağlayabilirsiniz" yanıtı (model yok).
- E-posta: yalnız **gönderen + konu + saat**, en çok 5; gövde okunmaz. "Özetle" isteği bu adımda modele gider (M1 sonraki aşama).
- `delegate_to` **kullanılmaz** (bugün 3 çağrı olan iş 0 çağrı olur).

## Adım 5 — Sistem, dosya, bildirim, odak (A36–A39, A41, A42, A14, A15, A24)
- `system_status`, pil/disk/ağ (salt-okunur), `file_find`, son indirilenler, bildirimleri oku (`notifications.js`; hassas uygulama ve doğrulama kodu gizleme aynen), odak/sessiz, yapılacak bitti (`todo_done`, geri alınabilir), not al (`note_add`), site aç (`browser_open`, yalnız bilinen site adı → adres eşlemesi; serbest URL değil).

## Teslim
- Beş commit (adım başına bir); her commit iletisinde `npm test` sonucu ve eklenen iş kimlikleri (A1, A2, …).
- `docs/MODELSIZ-OTOMASYON-PLANI.md` tablolarındaki **Durum** sütunu "var" olarak güncellenir.
- `docs/SESSION-HANDOFF.md` §7'ye kısa not. Birleştirme ve canlı ölçüm Claude'da.

## Canlı karşılaştırma (Claude, birleştirmeden sonra)
Her yeni iş için bir cümle HUD'dan: önce/sonra süre (`speed-report`), `llm_usage` çağrı sayısı 0 mı, yanlış eşleşme var mı (10 "eşleşmemeli" cümle).
