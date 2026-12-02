# YouTube yorum adaptörü (salt-okunur)

> Durum (2026-10-06): kodda, **hiçbir yere bağlı değil ve gerçek API'ye karşı denenmedi.** Çalışması için: kanal bağlantısı + `comments_readonly` amacının ayrı onayla etkinleştirilmesi + yeni izin ekranı.

- Uç nokta: `GET https://www.googleapis.com/youtube/v3/commentThreads` (`part=snippet`, zaman sıralı, düz metin).
- Alanlar: `id`, `videoId`, `textDisplay`, `authorDisplayName`, `publishedAt`, `likeCount`. Yazar kanal kimliği gibi diğer alanlar alınmaz.
- Sayfalama: `nextPageToken`; `maxResults` varsayılan 20, en çok 100.
- Çıktı `untrusted: true` taşır: yorum metni dış içeriktir; karantina ve prompt injection kuralları geçerlidir, araç çağrısı veya kalıcı hafıza üretemez.
- Yanıt gönderme **yok** (`single_comment_reply` için gönderen araç uygulanmadı).

## Ortak kurallar
- Kod: `services/youtube-readonly.js` (`createClient`, `forServices`). Yalnız `GET`; yazma, yanıt veya silme yolu yok.
- **Fail-closed:** ilgili amaç ayrı onayla etkinleştirilmemişse (`YT_PURPOSE_NOT_ENABLED`) veya erişim anahtarı yoksa (`YOUTUBE_NOT_CONNECTED`) ağ çağrısı yapılmaz.
- Erişim anahtarı mevcut YouTube servisinden alınır (yenileme ve süre kontrolü orada); yalnız `Authorization` başlığında taşınır, adrese veya loga yazılmaz.
- Hata eşleme: 401 → `YT_SCOPE_MISSING_OR_TOKEN_INVALID`, 403 → `YT_API_NOT_ENABLED_OR_FORBIDDEN`, 429 → `YT_QUOTA_EXCEEDED` (üçü de yeniden denenmez); 5xx → 1 sn ve 2 sn beklemeyle en çok 2 yeniden deneme, sonra `YT_SERVER_ERROR`.
- Yerel hız sınırı: dakikada 30 çağrı (`YT_LOCAL_RATE_LIMIT`).
- **Bağlı değil:** hiçbir araç, workflow veya HUD sayfası bu adaptörü çağırmaz. Gerçek API'ye karşı **hiç çalıştırılmadı** (kanal bağlı değil); testler sahte yanıt kullanır.
