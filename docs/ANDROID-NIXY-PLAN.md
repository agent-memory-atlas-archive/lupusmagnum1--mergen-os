# Android Nixy — durum ve plan (2026-11-16; önceki "sıfırdan Kotlin" taslağı GEÇERSİZ)

Kullanıcı isteği: Nixy çentiğini Android'e getirmek; telefonun her ekranından Mergen'e girişsiz, aracı sunucusuz, ek masrafsız ulaşmak. Ekran okuma şart değil. APK yeterli (kullanıcı onayı 2026-11-16).

## Bulgu: uygulama zaten var
`apps/nixy_mobile/` (Flutter + yerel Kotlin kaplaması) 2026-10'da yazıldı, 2026-11-04'te **bırakıldı** (tek mobil yüz PWA olsun diye). Kullanıcı şimdi her ekrandan erişim istediği için yeniden canlandırılır; PWA bunu yapamaz (başka uygulamaların üstünde durmaz).

Mevcut olanlar:
- Çentik kaplaması: `android/.../notch/NixyNotchService.kt`, `NixyNotchView.kt` (`SYSTEM_ALERT_WINDOW`, ön plan servisi).
- Eşleştirme: HUD'daki mevcut tek kullanımlık kod + **güvenilir cihaz** (`SessionGuard`, 1 yıl, bir daha kod sormaz; `trustDevice` varsayılan açık). Yeni eşleştirme sistemi YAZILMAZ.
- Ağ: düz HTTP yalnız yerel ağ, Tailscale (100.64/10, *.ts.net) ve bu cihaza (`pairing_payload.dart`).
- Sohbet, ses (bas-konuş), onaylar, medya paylaşımı, SSE olayları.
- Derlenmiş `build/app/outputs/flutter-apk/app-release.apk` var; `scripts/build-nixy-apk.ps1` ve `.github/workflows/build-nixy-apk.yml` mevcut.

## Karar
- Aracı sunucu, Telegram, Funnel yok. Erişim Tailscale (kullanıcı kendisi kurar) ya da aynı Wi-Fi.
- Yeni proje açılmaz; mevcut uygulama genişletilir.

## Sonraki adımlar (sırayla)
1. Mevcut APK'yı telefonda dene (kullanıcı adımı, `docs/YASIN-ACTIONS.md`); eksikleri listele ("birebir" farkları: kısayollar, toplantı kaydı, karakter, `glance` kartı, dil/tema eşitleme).
2. Eksikler çentikte tamamlanır (`companion` uçlarını kullanır; uçlar uzak oturuma kapalıysa yalnız salt-okunur olanlar açılır, kill switch/onay kuralları aynı).
3. Derleme: bu makinede Flutter yok (yalnız Android SDK parçaları); yeniden derleme için Flutter kurulumu ya da GitHub Actions gerekir — yeni araç kurulumu kullanıcı onayı ister.

## Sınırlar
- PC açık ve Mergen çalışıyor olmalı; telefonda Tailscale bağlı olmalı.
- Telefon ekranını okuma yok.

## İlerleme (2026-11-16)
- **Sunucu:** `/api/mobile/glance`, `/api/mobile/media`, `/api/mobile/quick` (`services/hud/routes-companion.js`, uzak oturuma açık, eşleşmiş cihaz + CSRF). Masaüstü `/api/companion/*` uçları `local: true` kaldı; telefon onlara 403 alıyordu, medya tuşları bu yüzden çalışamazdı. `whisper` telefonda kapalı. Test: `tests/mobile-quick-routes.test.js`.
- **Uygulama (Flutter):** `lib/ui/features/quick/quick_actions_sheet.dart` (not, hatırlatıcı + 3 zaman seçeneği, yapılacak, medya önceki/oynat-duraklat/sonraki, yakın hatırlatıcılar ve yapılacaklar); ana ekranda ⚡ düğmesi. `sendMediaAction` yeni uca taşındı.
- **DERLENMEDİ:** bu makinede Flutter yok; Dart kodu henüz `flutter analyze` ile doğrulanmadı.
- **Eksik (sıradaki):** çentik kaplamasının (Kotlin) kendi üzerinde bu pencereler; şimdilik hızlı eylemler uygulamanın içinden açılıyor, başka uygulamanın üstünden değil.

## İlerleme 2 (2026-11-16, aynı gün)
- Flutter `E:\tools\flutter` (repo dışı) kurulu; `flutter analyze lib` temiz; `flutter build apk --release` BAŞARILI (69,9 MB, debug anahtarıyla imzalı; yan yükleme için yeterli, güncelleme aynı anahtarla yapılmalı).
- **Çentik uzun basma paneli (yerel Kotlin):** `notch/NixyQuickPanel.kt` (not/hatırlatıcı/yapılacak, zaman seçici, medya tuşları, çalan parça), `notch/NixyApi.kt` (Flutter motoru kapalıyken de `/api/mobile/...` ile konuşur; her yazmadan önce `/auth/status` ile çerez/CSRF tazeler), `NixyNotchView` 450 ms uzun basma, `NixyNotchService.showQuickPanel`. Eşleşme bilgisi Flutter'dan `saveNotchAuth` ile uygulamanın özel SharedPreferences alanına aktarılır (düz metin, uygulama sandbox'ı; güvenilir cihaz çerezi 1 yıl — gerekirse EncryptedSharedPreferences sonraya).
- **Telefonda denenmedi** (adb'de cihaz yok). Cihaz denemesi: kullanıcı.

## İlerleme 3 (2026-11-16): öneri 1–4 yazıldı, APK derlendi (70,0 MB), cihazda DENENMEDİ
Hepsi yerel Kotlin (`apps/nixy_mobile/android/.../notch/`), Flutter motoru kapalıyken de çalışır; ortak istemci `NixyApi.kt` (çerez/CSRF tazeleme, `/command`, `/api/stt`, `/api/attach`).
1. **Paylaş menüsü → "Mergen'e gönder"** (`NixyShareActivity`): uygulamayı açmadan küçük pencere; Özetle / Not al / Yapılacak / Sor; dosya en çok 20 MB, `/api/attach` ile yüklenip `[ek:...]` eklenir. Mevcut `MainActivity` paylaşım filtresi (tam uygulama yolu) korundu; paylaş menüsünde iki hedef görünür.
2. **Kalıcı bildirimden yazı:** "Sor" ve "Not al" RemoteInput eylemleri (`NixyActionReceiver`); yanıt bildirim olarak gelir.
3. **Sesli komut:** panelde 🎤 (dokun-başlat, dokun-bitir), 16 kHz WAV → `/api/stt` → `/command`. Servis türü, mikrofon izni verilmişse `specialUse|microphone` olarak başlar (izin yoksa yalnız `specialUse`; Android 14 aksi halde reddeder). İzin ilk çentik açılışında istenir; verilirse çentiği bir kez kapatıp açmak gerekir.
4. **Onay:** servis her 12 sn `/api/approvals` yoklar; çentik kırmızı olur, ONAYLA/REDDET yerelden gider; yüksek öncelikli bildirimde Onayla/Reddet (kilit ekranında yalnız "onay bekliyor" görünür, ayrıntı kilit açılınca). Sunucu bazı onayları telefonda reddeder (bilgisayarda onaylanmalı / parmak izi): ileti aynen gösterilir; bu kural gevşetilmedi.
Not: Android kilit ekranında kaplama pencereleri görünmez; kilit ekranı yolu bildirimdir.

## İlerleme 4 (2026-11-16): cihaz denemesi geri bildirimi
- **Komut/ses PC'ye gitmiyordu:** (1) sunucu yeniden başlayınca güvenilir cihaz çerezi yeni oturum açar, CSRF anahtarı değişir; uygulama eski anahtarla her yazmada 403 alıyordu (okumalar çalıştığı için bağlı görünüyordu). `mergen_api_service.dart`: yazmadan önce `/auth/status` ile oturum tazeleme, her yanıtta Set-Cookie birleştirme ve kalıcı yazma. (2) Komut yanıt süresi 15 sn'de kesiliyordu → 150 sn. (3) Ses AAC/m4a kaydedilip "webm" diye gidiyordu → WAV 16 kHz; ses çözülemezse anlamsız "Sesli komut (yol)" komutu artık GÖNDERİLMİYOR. (4) Sohbet başarısız gönderimi "Komut alındı" diye gösteriyordu → artık "Gönderilemedi: …".
- **Görünüm:** alt tuşlar yazısız vektör çizim simgeli `CyberIconKey` (taşma yok, onay sayısı rozeti, ekran okuyucu etiketi); birincil vurgu Mergen kırmızısı (#ff3056, HUD koyu teması), tehlike rengi turuncuya yakın (#ff5a36); çentik kaplaması aynı renklere geçti.
- Sebep (1) sunucu günlüğü ve koddan çıkarıldı; cihazda yeniden üretilmedi. APK yeniden derlendi (70,0 MB); `flutter test` 17/17.

## İlerleme 5 (2026-11-18): dil/tema eşitleme altyapısı
- Sunucu: `GET /api/mobile/lang` ve `/api/mobile/theme` (salt-okunur, uzak oturuma açık; yazma uçları yerel kaldı). Test: `tests/mobile-quick-routes.test.js`.
- Uygulama: `MergenApiService.getDesktopPrefs()` ({lang, theme, easy}); `flutter analyze lib` temiz. Ekranlara bağlanmadı (cihaz denemesi olmadan görsel değişiklik yapılmadı).
- Hâlâ eksik: toplantı kaydı ve karakter seçimi telefonda yok (ses kaydı + dosya yükleme gerektirir, cihazda denenmeli); şifreli saklama; kendi imza anahtarı.
