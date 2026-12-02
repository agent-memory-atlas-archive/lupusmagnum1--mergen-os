# Bekleyen fikirler: ertelenen içeriği yeniden onaya sunma

> Durum (2026-10-09): kodda. Canlıda Mergen **yeniden başlatılınca** kullanılabilir (`/backlog` sayfası ve iki araç). Canlı veriyle denenmedi.

## Neden
Bir içerik fikri şu nedenlerle render edilmeden kalabilir: günlük tavan dolmuştur, başka bir istek onay bekliyordur ("aynı anda tek istek" kuralı), bir render çalışıyordur, Mergen yeniden başlayınca render yetkisi kaybolmuştur, render başarısız olmuş veya iptal edilmiştir, ya da fikir hiç istenmemiştir. Bu fikirler artık kaybolmaz.

## Nasıl çalışır
- **Park etme:** otomatik hat bir isteği yeniden denenebilir bir nedenle açamazsa (bekleyen istek, çalışan render, günlük tavan) fikir "ertelendi" olarak işaretlenir ve nedeni kaydedilir.
- **Liste:** `/backlog` sayfası (Kalıcı İzinler sayfasından bağlantılı) ve `content_backlog` aracı bekleyenleri gösterir: ertelendi, onay bekliyor, başarısız, iptal, hiç istenmemiş. Puanı olan fikirler (uzun video analizinden) üstte, sonra en yeniler.
- **Yeniden sunma:** sayfadaki "Yeniden onaya sun" düğmesi veya `content_resubmit` aracı (sohbette "12 numaralı fikri yeniden onaya sun"). **Yalnız onay isteği oluşturur**; render'ı başlatmaz ve onay vermez. Video, isteği Onaylar ekranında onayladığınızda üretilir.

| İçerik | Yeniden sunulunca |
|---|---|
| Senaryosu olan kısa içerik | Kısa hat için onay isteği. Bu hatta aynı anda tek istek bekleyebilir; başka istek bekliyorsa fikir listede kalır |
| Storyboard'u olan Studio kısa videosu veya uzun video | `video_studio_render` onay isteği (yerel render modu açık olmalı) |

- Aynı içerik için bekleyen bir istek varken ikincisi açılmaz.
- Yayınlanmış, hazır veya render edilmekte olan içerik listede görünmez ve yeniden sunulamaz.
- Yeniden sunma yalnız yerel HUD'dan yapılır.

## Toplu gözden geçirme (2026-10-17)
- Sayfada her satırda seçim kutusu, **Tümünü seç** (filtreye göre), **Seçilenleri yeniden onaya sun** ve **Seçilenleri arşivle**.
- **Hazır video** filtresi: render edilmiş, yayın bekleyen videolar da listede görünür. Bunlar yeniden onaya sunulmaz (yeniden render olmaz), yalnız arşivlenir.
- **Arşivleme silme değildir:** satır `archived` olur, önceki durum not alanına yazılır (`ARCHIVED_BY_USER: was …`), video dosyasına dokunulmaz. Bekleyen onay isteği olan içerik arşivlenmez (önce Onaylar'da reddedin). Onay penceresi sorar.
- Toplu yeniden sunma her içeriği tek tek aynı denetimlerden geçirir; kısa hatta aynı anda tek istek kuralı sürer, atlananlar nedeniyle gösterilir. En çok 100 içerik.
- Uç: yerel `POST /api/render-backlog/bulk` `{ action: resubmit|archive, ids }`. Arşivden geri alma arayüzü yok (kayıt durur; gerekirse sonra eklenir).

## Sınırlar
- Kendiliğinden yeniden deneme **yok**: sıradaki fikri siz (veya bir iş akışı `content_resubmit` ile) sunarsınız.
- Reddettiğiniz bir onay isteğinin içeriği durumunu korur ve listede kalır; yeniden sunabilirsiniz.
- Kısa içeriklerde puan yoktur; sıralama yeniden eskiye doğrudur.

## Teknik
`services/video/render-backlog.js` (liste, park notu, yeniden sunma, iki araç), `apps/hud/backlog.html`, `services/hud/routes-ops.js` (`/backlog`, `/api/render-backlog`, yerel `POST /api/render-backlog/resubmit`). Yeni tablo yok.

## Doğrulama
`tests/render-backlog.test.js` (4 test): liste ve sıralama, park notu, yeniden sunma denetimleri, bağlantılar.
