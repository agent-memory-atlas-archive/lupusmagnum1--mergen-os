# YouTube analitik ve yorum amaçları

> Durum (2026-10-06): amaçlar tanımlı, **etkin değil**. Bağlantı adresi üretilmez (`YT_PURPOSE_NOT_ENABLED`); adaptör yok. OAuth çağrısı yapılmadı.

| Amaç | Kapsam | Yazma | Onay şablonu |
|---|---|---|---|
| `analytics_readonly` | `yt-analytics.readonly` | yok | Salt-okunur; ayrı izin ekranı |
| `comments_readonly` | `youtube.readonly` | yok | Salt-okunur; ayrı izin ekranı |
| `single_comment_reply` | `youtube.force-ssl` | tek yanıt | Birebir yorum kimliği + birebir metin (özet olarak bağlanır); toplu yanıt yok |

## Sınırlar
- İlk bağlantı (`private_upload_only`) bu kapsamların hiçbirini istemez.
- Her amaç ayrı karar, ayrı onay ve yeni izin ekranı ister; bir amaçtan diğerine yetki taşınmaz.
- `public_publish` her durumda engellidir.
- Şablonlar: `services/youtube-binding.js` → `purposeRequest`. Yanıt metni şablonda saklanmaz; yalnız özeti ve uzunluğu yer alır.

## Uygulanmayanlar
- Amaçları etkinleştiren ayar, analitik ve yorum okuma adaptörleri, yanıt gönderme aracı.
- Ayrı HUD izin ekranı: mevcut amaç tablosu Video Launch sayfasında görünür; yeni ekran eklenmedi.

## Güncelleme — 2026-10-06: onaylı etkinleştirme
- Amaçlar `youtube_purpose_enable` aracıyla, ayrı onayla etkinleştirilebilir: `docs/YOUTUBE-ANALYTICS-COMMENTS-ACTIVATION.md`. Adaptörler hâlâ yok.
