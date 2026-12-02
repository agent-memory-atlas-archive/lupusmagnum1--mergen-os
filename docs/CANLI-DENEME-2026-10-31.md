# Canlı deneme raporu — 2026-10-31 (asistan)

Kullanıcı izniyle Mergen üç kez yeniden başlatıldı (tepsideki "Yeniden Başlat" adımlarıyla). Bilgisayar kullanma (ekran görüntüsü + tıklama) izni penceresi reddedildiği için masaüstü denemeleri Mergen'in kendi araçlarıyla, günlük (`logs/mergen.log`) ve denetim kaydı (`audit`) üzerinden doğrulandı; ekran görüntüsü yok.

## Sonuçlar

| Deneme | Sonuç | Not |
|---|---|---|
| Yeniden başlatma, açılış | GEÇTİ | HUD ~2 sn'de açık; Composio 74 araç, Google çalışma alanı, Nixy, "Hey Mergen", Kokoro hazır |
| HUD sayfaları (ana sayfa, Hesaplar, Mağaza, Ayarlar, Deneme motoru, Özetler, Galeri, Makbuz, Öneriler, İzinler, Otomasyonlar, Developer, Setup, Dil modeli, Bekleyen fikirler, Onaylar) | GEÇTİ | Hepsi açılıyor, betikler 200. Tek konsol hatası ana sayfanın service worker kaydı: tarayıcı paneli desteklemiyor, kod hatayı yakalıyor — gerçek kullanımda sorun değil |
| Program öğretici (51) | KISMEN | Mergen Paint'i açtı, işi bilgisayar uzmanına devretti, `screen_read` ile pencereyi okudu; ama ücretsiz model `point` seçeneğini kullanmadı, çerçeve çizilmedi. Çizimin kendisi (Nixy katmanı) gözle denenmedi |
| Dil modeli araç şeması | HATA → DÜZELTİLDİ | Gemini/Vertex `$schema` / `additionalProperties` yüzünden 20 kez HTTP 400 (workflow #1 düştü). `llm.geminiSchema` (commit `50a8178`); yeniden başlatmadan sonra hata kayboldu |
| Ana Mergen'in uzman aracını doğrudan çağırması | HATA → DÜZELTİLDİ | `katalog_disi:app_open` sonra boş "Tamam." yanıtı. Artık "şu uzmana devret" ipucu dönüyor (araç yine çalışmaz); sonraki denemede devretti |
| "Ekranda göster" isteğinde ekran görüntüsü yolu | HATA → DÜZELTİLDİ | Uzman `screen_look` (buluta görüntü, onaylı) seçiyordu; 3 onay kartı açtı (#403–405, asistan reddetti, görüntü gönderilmedi). Uzman talimatına `screen_read point` kuralı eklendi; sonraki denemede `screen_look` kullanılmadı |
| Tur ortasında sağlayıcı değişince Vertex | HATA → DÜZELTİLDİ, canlı doğrulandı | "Function call is missing a thought_signature". `llm.geminiTurn` (commit `3dd2285`); 4. yeniden başlatmadan sonraki denemede dil modeli hatası yok |
| Öğretici, 4. deneme | KALDI | Uzman talimata rağmen yine `screen_look` seçti (#406, asistan reddetti). Ücretsiz model talimatı izlemiyor → aşağıdaki karar 1 |
| Telegram | KULLANICIDA | "Token geçersiz; Telegram kapatıldı" — bot anahtarı yenilenmeli |
| YouTube yorum okuma | KULLANICIDA | "Token has been expired or revoked" — YouTube/Google bağlantısı yeniden yapılmalı |
| Tarayıcıdan kasaya aktarma (50) | DENENMEDİ | Kasa yok; kasayı asistanın deneme parolasıyla kurmak gerçek kasanızı bozardı. Sizin denemeniz gerekiyor |

## Açık kalanlar

1. **Program öğretici, ücretsiz modelde güvenilir değil:** ücretsiz model `point` seçeneğini atlıyor. Seçenekler: (a) "göster/öğret" isteğini modelsiz yakalayan hızlı yol (uygulama + öğe adı tanınırsa doğrudan çizer), (b) bu iş için zor görev modelini kullanmak. Karar sizin.
2. **Nixy çiziminin gözle denenmesi:** çerçevenin yerini, ölçek %125/%150'de kaymayı ve tıklamanın geçtiğini ancak siz (ya da bilgisayar kullanma izni verilirse asistan) görebilir.
3. Telegram anahtarı ve YouTube/Google bağlantısı yenilenmeli.
