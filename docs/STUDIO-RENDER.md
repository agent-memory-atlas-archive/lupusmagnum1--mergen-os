# Studio ve uzun video render'ı (yerel render modu)

> Durum (2026-10-09): kodda. Canlıda Mergen **yeniden başlatılınca** etkin olur. Yerel Kokoro seslendirmesi biletle gerçek olarak denendi; **uçtan uca bir Studio veya uzun video render'ı henüz çalıştırılmadı** (yeniden başlatma, yerel render modunun açılması ve sizin onayınız gerekir).

## Ne değişti
Studio 2.0 (kısa, 9:16) ve uzun video (8–10 dk, 16:9) hatları artık yerel render moduna bağlı. `create_video` (MoneyPrinterTurbo; bulut sesi) **kaldırıldı**.

| Adım | Ne olur |
|---|---|
| 1. İçerik | `studio_create` storyboard'u, `longform_create` veya HUD'daki uzun video hattı senaryoyu üretir. İçerik "onay bekliyor" durumunda kalır; render başlamaz |
| 2. Yetki | `video_studio_render` aracı (onay kuyruğu **veya** verdiğiniz kalıcı izin) ya da HUD'daki "Render'ı onayla" düğmesi |
| 3. Bilet | Yetki, o içeriğe ve storyboard'un özetine bağlı **tek kullanımlık** bir render bileti üretir |
| 4. Render | Studio kuyruğu içeriği yalnız biletle render eder; seslendirme yerel Kokoro (en-US). Bilet yoksa render ertelenir |
| 5. Sonrası | Mevcut kalite kontrolü çalışır. **Yükleme ve yayın yapılmaz**; ayrı onaya bağlıdır |

## Kurallar
- **Yerel render modu açık olmalı** (`/permissions`, yalnız siz açarsınız). Kapalıyken her şey eskisi gibi ertelenir.
- **Günlük tavan:** varsayılan **6**, en çok 20 (aynı sayfada değiştirilir). Gerekçe: üç marka için günde birer kısa video (3) + günde en çok bir uzun video (haftada 3) + iki yeniden deneme payı. Başarısız render da sayılır.
- **Kalıcı izin:** `video_studio_render` için `/permissions` sayfasından "hep izin ver" verilebilir (varsayılan 6, en çok 20). Verildiğinde iş akışları render'ı size sormadan başlatır; iki tavandan düşük olanı geçerlidir. Dış içerik okunan bir oturumda kalıcı izin kullanılmaz; istek onayınıza düşer.
- **Yalnız İngilizce.** Türkçe harf veya Latin dışı yazı içeren senaryo reddedilir. Başlık ve senaryoda getiri vaadi gibi izinsiz iddia veya gizli değer varsa render başlamaz.
- **Ağ kullanımı (kararınızla):** render sırasında stok görsel araması ve indirme (Pexels, Pixabay), canlı piyasa verisi ve isteğe bağlı site kaydı yapılır.
- **Kill switch** her zaman üstündür.
- **Genel kod kapısı** `REAL_RENDER_ENABLED`; render yalnız bilet kapsamında açılır. (Eski kısa video deneme hattının `EXECUTION_MODE` / `CANARY_BRIDGE_ENABLED` kapıları hatla birlikte 2026-10-17'de silindi.)

## Bilet nasıl korunur
- Bilet yalnız bellektedir, tek kullanımlıktır ve 6 saat sonra geçersiz olur. Mergen yeniden başlarsa bekleyen biletler kaybolur; içerik "ertelendi" olur ve yeniden yetki ister.
- Onaydan sonra storyboard değişirse bilet geçersizdir.
- Python tarafı bileti ikinci kez doğrular: iş klasöründeki işaret dosyası + alt sürece verilen tek seferlik gizli değer + iş dosyasının özeti + süre. Biri eksikse seslendirme reddedilir. Gizli değer diske yazılmaz.

## Kullanım
1. `/permissions` → "Yerel video render" → Aç. İsterseniz aynı sayfada `video_studio_render` için kalıcı izin verin.
2. Sohbetten: "Mergen AI için kısa bir video hazırla" (ajan `studio_create`, sonra `video_studio_render` çağırır). Uzun video: `/longform` sayfası veya "uzun video hazırla".
3. Kalıcı izin yoksa Onaylar ekranında isteği onaylayın.
4. Çıktı `data/videos/<içerik no>/` altındadır.

## Bu sürümde olmayanlar
- **Haftada 3 uzun video takvimi eklendi, varsayılan kapalı.** `/longform` sayfasında nişi seçin (Mergen Explains için "How technology really works", "How everyday systems work" veya "Science ideas made simple"), takvimi "3 per week (Mon, Wed, Fri)" yapın ve otomatik senaryoyu açın. Saat 02:00'de senaryo yazılır; `video_studio_render` için kalıcı izniniz varsa render kendiliğinden kuyruğa girer, yoksa Onaylar'a bir istek düşer. Takvim tek bir niş için çalışır; gerçek bir takvim çalışması henüz gözlenmedi.
- **Yayın köken kaydı (2026-10-17, kullanıcı kararı):** render bitip içerik `ready` olunca `services/video/studio-provenance.js` gerçek dosyadan ölçer ve `content.qc.narration` yazar: ses motoru (render'da seçilen Supertonic sesi; `supertonic_local`), bağlam `studio_render`, onay no + bağlama özeti (yalnız onay kuyruğundan gelen tek kullanımlık bilette), ffprobe kalitesi (mp4, video + ses akışı, süre, görsel inceleme `fix`/`needs-review` değil), dosya SHA-256. `youtube-contract` kapısı **gevşemedi**: 2026-10-17'den beri yalnız `supertonic_local` / `studio_render` kabul edilir (kullanıcı kararı: video sesi M5; Kokoro video sesi ve eski deneme hattı kaldırıldı). Sonuç: HUD'daki "Render'i onayla" ya da kalıcı izinle yapılan render (onay kaydı yok) ve ffprobe bulunamayan render yayınlanamaz; günlük satırı nedenini yazar (`koken kaydi yazildi … -> yayin kapisi: …`). Bu karardan önceki videoların kaydı yoktur, yayınlanamaz (kabul edildi).
- **Düzeltme (2026-10-17, dondurma sırasında hata düzeltmesi):** HUD'daki "Render'i onayla" artık onay kuyruğuna **kapanmış, tek kullanımlık bir kayıt** yazar (`studio-render.recordHudApproval`: araç `video_studio_render`, kanal `hud`, durum `done`, sonuç `HUD_CONFIRMED`) ve bilet o onay numarasını taşır; bu render'ların köken kaydı kurulabilir. Kayıt yalnız denetimler geçtikten sonra yazılır. **Kullanıcı kararı (2026-10-17): kalıcı izinle yapılan render'lar da** aynı biçimde kayda geçer (kanal `standing`, sonuç `STANDING_GRANT`) ve yayınlanabilir — "Mergen otonom video üretip paylaşabilen bir asistan olacak; yalnız yayınlama için izin istesin." **Yayın değişmedi:** `youtube_publish` her video için birebir onay ister, kalıcı izne açılmaz; herkese açık yayın engelli kalır.
- Yeniden başlatmada kuyrukta kalan içerikler biletsiz olduğundan ertelenir.

## Teknik
- `services/video/render-ticket.js` (bilet), `services/video/studio-render.js` (denetimler, yetkilendirme, araç gövdesi), `studio/render_ticket.py` (Python doğrulaması).
- `services/video/render-gate.js`: yerel render modu açıkken senaryo ve "render'ı onayla" girişleri ilerler; `studio.render` bu listede değildir.
- `services/core/content-preflight.js`: mod açıkken video seslendirme yeteneği `kokoro_local` olarak görünür.
- `services/studio.js`: `create` mod açıkken kuyruğa almaz; `render` bileti tüketir, işaret dosyasını yazar, gizli değeri ve model kökünü yalnız o alt sürece verir.
- `studio/studio.py`: `tts()` yalnız doğrulanmış biletle yerel Kokoro'yu kullanır; bulut sesi yolu yoktur.
- Kaldırılanlar: `services/video-factory.js`, `create_video` aracı, `app.js` içindeki bağlantıları.

## Doğrulama
- `tests/studio-render.test.js` (5 test): bilet, Python doğrulaması, yetkilendirme, araç ve kalıcı izin, kapılar.
- Gerçek deneme (geçici dizin, Mergen'e dokunmadan): biletsiz çağrı `VOICE_EXPORT_BLOCKED`; geçerli biletle 13 kelimelik cümle yerel Kokoro ile seslendirildi (4,91 sn ses); bulut ses adı `EDGE_TTS_EXPORT_BLOCKED`.

## Geri alma
`/permissions` → yerel render modunu kapatın (her şey eski, ertelenen davranışa döner). Kod için ilgili commit'in `git revert`'i.
