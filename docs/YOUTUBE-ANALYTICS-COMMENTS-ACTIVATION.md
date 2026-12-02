# YouTube analitik ve yorum amaçları — aktivasyon

> Durum (2026-10-06): kodda; **canlıda yeniden başlatma sonrası.** Hiçbir amaç etkinleştirilmedi; OAuth çağrısı yok.

## Araç: `youtube_purpose_enable` (risk: external)
Ortak kurallar: araç `internalOnly`'dir (ajana/LLM'e açılmaz); istek yalnız yerel HUD'daki `/activation` sayfasından (`POST /api/activation/request`) oluşturulur; aynı türden tek bekleyen istek olur; araç gövdesi birebir aynı argümanlı bekleyen onay yoksa çalışmaz (`ACTIVATION_APPROVAL_REQUIRED`); kill switch açıkken çalışmaz. Kod: `services/activation-tools.js`.

- Etkinleştirilebilen amaçlar: `analytics_readonly`, `comments_readonly`, `single_comment_reply`. `public_publish` her durumda engellidir; varsayılan `private_upload_only` bu araçla değiştirilemez.
- Onay isteği alanları: `purpose`, `enable`, `scopes`, `write`, `requiresNewConsent: true`, `singleUse: true`, `noOAuthStarted: true`.
- Onaylanınca: amaç `ops_state` içinde etkin işaretlenir. **Giriş başlatılmaz.** Etkin amaç yalnızca, kullanıcı kanalı o amaçla kendisi bağlamak istediğinde ilgili kapsamın istenmesine izin verir. Bir amaç diğerini açmaz.
- Devre dışı bırakma aynı yoldan, ayrı onayla yapılır.

## Sınırlar (önemli)
- **Okuma ve yanıt adaptörleri yok.** Etkinleştirme bugün analitik veya yorum verisi getirmez; yalnız izin ekranı kapsamını açar.
- Onay isteğinde son kullanma alanı yok; istek siz karar verene kadar bekler.
- Yorum yanıtı için birebir hedef/metin şablonu (`purposeRequest`) hazır, gönderen araç yok.

## Güncelleme — 2026-10-06 (2): salt-okunur adaptörler yazıldı
- `docs/YOUTUBE-ANALYTICS-ADAPTER.md` ve `docs/YOUTUBE-COMMENTS-ADAPTER.md`. Adaptörler etkin amaç ve bağlı kanal olmadan ağ çağrısı yapmaz; henüz hiçbir araca veya sayfaya bağlı değildir ve gerçek API'ye karşı denenmemiştir.
