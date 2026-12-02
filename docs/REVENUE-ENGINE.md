# Revenue Engine v1 (`revenue-engine/1`)

> **Durum: launch-ready, revenue-active DEĞİL.**
> Gerçek listeleme, checkout, ödeme, payout, e-posta, genel hosting, sosyal gönderi, OAuth veya sağlayıcı bağlantısı **oluşturulmadı**.
> Mock dönüşüm ve mock tutarlar gerçek gelir değildir. İlk gerçek gelir; kullanıcının açık hesap, KYC/payout, listeleme ve yayın onaylarını gerektirir.

## 1. Yol
```
İngilizce dijital ürün → insan onaylı satış platformu listelemesi → onaylı checkout → güvenli teslim
→ landing / link hub → insan onaylı organik dağıtım → gizlilik-güvenli dönüşüm telemetrisi → ilk doğrulanmış ödeme
```
İlk satış için video/TTS, YouTube gelir paylaşımı veya canlı trade beklenmez.

## 2. Bileşenler
| Bileşen | Dosya | Özellik |
|---|---|---|
| Ürün kaynağı (sürümlü) | `revenue/<productId>/<version>/` | `product.json`, `deliver/`, `marketing.json`, `landing.json`, `lead-magnet.md`, `distribution.json` |
| Paket + kalite kapısı | `services/revenue/package.js` | Bellekte derleme, SHA-256 envanter, 21 kontrol, güvenli köke yazma, deterministik ZIP |
| Metin kuralları | `services/revenue/claims.js` | Yasak iddia, spam, sızıntı, İngilizce, gizli değer |
| Listing / checkout / teslim | `services/revenue/provider.js` | Sözleşme + yalnız `MockProvider`; gerçek yazma kapısı fail-closed |
| Funnel / telemetri | `services/revenue/funnel.js` | UTM, hedef doğrulama, olay sözleşmesi, bellek içi havuz, metrikler |
| Dağıtım taslakları | `services/revenue/distribution.js` | 20 İngilizce taslak; yalnız okuma ve doğrulama |
| Bağlantı rehberi | `services/revenue/connections.js` | 8 entegrasyon; yerel, salt-okunur |
| Toplu durum | `services/revenue/launch.js` | HUD için salt-okunur görünüm |
| HUD | `services/hud/routes-revenue.js`, `apps/hud/revenue-launch.html` | Yalnız GET; `/launch` |
| Komut | `scripts/revenue-package.js` | Varsayılan: yazmaz; `--write` ile güvenli köke yazar |

Modüller ağ, DB, LLM, onay kuyruğu veya alt süreç kullanmaz. Yeni tablo, migration, bağımlılık, model veya sağlayıcı yoktur.

## 3. Seçilen ürün
The Solo Creator AI Content OS — `ai-content-os` 1.0.0 · İngilizce · 12 USD önerisi · 10 dosya. Karar kaydı: `docs/PRODUCT-DECISION-RECORD.md`.

## 4. Paket manifesti (`revenue-manifest/1`)
`productId` · `version` (+ `sourceVersion`) · `title` · `language` · `category` · `audience` · kısa/uzun açıklama · `priceRecommendation` · `currency` · `files[] {path, bytes, sha256}` · `packageHash` · `provenance` · `createdAt` · `quality {pass, checks[]}` · `references {license, disclaimer, support}` · `deliveryPolicy` · `listingStatus` (`draft | reviewed | approved_for_listing | listed | retired`) · `sourceLabel` (`local_draft | mock | manual_import | provider_verified`) · `sellerPlaceholders[]` · `bundle`.

## 5. Kalite kapısı (fail-closed, 21 kontrol)
Kimlik ve sürüm · İngilizce beyanı · fiyat/para birimi/bant · listeleme durumu · kaynak etiketi · açıklamalar · köken notu · zorunlu dosyalar · yol güvenliği · çalıştırılabilir/makro yok (yalnız `.md`, `.txt`) · ikili veri yok · aktif içerik yok · boş/aşırı büyük dosya yok · bozuk Markdown yok · gizli değer taraması · yer tutucu/istem sızıntısı yok · İngilizce içerik · yasak iddia yok (teslim dosyaları + pazarlama metni) · lisans/disclaimer/destek referansları · sürüm belgelenmiş · envanter ve hash eşleşmesi.

Tek başarısız kontrol: paket yazılmaz, mock listeleme reddedilir, onay önerilemez.

### Yazma kuralları
- Yalnız `workspace/revenue-delivery/` altına. Kök dışı hedef, bağlantı/junction veya depo içi yol (`skills/` dahil): `PACKAGE_ROOT_UNSAFE`.
- Var olan dosya ezilmez. Aynı içerik: yazılmaz. Farklı içerik: bir sonraki yama sürümüne yazılır (`versionBumpedOnCollision`, `sourceVersion` korunur).
- Çıktı: `files/`, `<productId>-<version>.zip`, `package-manifest.json`.

## 6. Mock sağlayıcı
`docs/LISTING-CHECKOUT-CONTRACT.md`. Özet: sağlayıcı `not_connected`; mock akış uçtan uca çalışır; her sonuç `source: mock`, `verified: false`, URL yok; gerçek yazma onay ve bağlı sağlayıcı olmadan reddedilir.

## 7. Funnel ve telemetri
`docs/FUNNEL-TELEMETRY-PRIVACY.md`. Özet: landing `draft`, genel hedef yok → "Connection required; no public deployment exists"; e-posta toplanmaz; olaylar bellek içi; mock tutar gelir sayılmaz; doğrulanmış gelir yoksa `0` / `not_verified`.

## 8. Dağıtım taslakları
| Platform | Adet |
|---|---|
| X | 5 |
| LinkedIn | 3 |
| Reddit | 3 |
| YouTube Community | 3 |
| Instagram / TikTok | 3 açıklama + 3 carousel / kısa video brief'i |

Tür dağılımı: announcement 4 · educational 7 · problem/insight 5 · soft CTA 4. Her taslak: `manual_review_required`, `autoPublish: false`, ürün sürümü, açıklama gereksinimi, bağlantı yer tutucusu. Taslaklar birinci tekil şahıs ifadeleri içerir; paylaşmadan önce her ifadenin kullanıcı için doğru olduğu teyit edilmelidir. Yayın, DM, e-posta, API veya tarayıcı yolu yoktur.

## 9. HUD — Revenue Launch (`/launch`)
Gösterir: seçilen ürün · paket ve kalite kapısı · sağlayıcı bağlantı durumu · listeleme onayı (düğme devre dışı + açıklama) · funnel durumu · doğrulanmış gelir ile mock test verisi ayrımı · gerekli insan adımları · lansman kontrol listesi · Trend Radar / video erteleme durumu · ses/video politikası.

- Yalnız GET. Sayfa açılışında: `/api/revenue-launch/status` ve mevcut `/api/content-preflight/status`. Manifest, taslaklar ve rehber yalnız kullanıcı ilgili bölümü açtığında okunur.
- Form, giriş alanı, ödeme, hesap, OAuth, yayın, gönderi, trade veya TTS/video düğmesi yoktur.
- Bağlantı: `/products` sayfasındaki "Revenue Launch" bağlantısı.
- **Canlı sistemde route, bir sonraki olağan Mergen yeniden başlatmasında yüklenir.** O zamana kadar `/launch` 404 döner; sayfa bu durumda "Revenue Launch activates after the next Mergen restart." gösterir.

## 10. Video, ses ve Trend Radar (değişmedi)
- Trend Radar açık; yerel/deterministik puanlama; açık bütçe yokken LLM puanlaması yok.
- Video üretimi, ayrıca onaylanmış, lisansı doğrulanmış, benchmark'ı yapılmış ve etkinleştirilmiş video-uyumlu bir seslendirme sağlayıcısı seçilene kadar **ertelenir** (`deferred / CONTENT_NARRATION_PROVIDER_REQUIRED`).
- Otomatik video hattı kaldırılmadı; mevcut ön kontrol, bütçe, onay ve denetim kapılarının arkasında korunuyor.
- Edge-TTS kapalı, yedek yol yok. Kokoro yalnız açık İngilizce HUD önizlemesi.

## 11. Bilinen sınırlar
- Telemetri ve mock durum kalıcı değildir (yeni tablo yok).
- Ürün içeriği insan tarafından henüz incelenmedi; durum `draft`.
- Kapak/önizleme görseli yoktur; yalnız brief vardır. PDF çıktısı yoktur (Markdown + ZIP).
- Gerçek sağlayıcı adaptörü yoktur; listeleme bugün yalnız elle yapılabilir.
- Ürün değeri gerçek alıcıyla doğrulanmadı; gelir veya süre öngörüsü yapılmaz.

## 12. Geri alma
`git revert` (commit sırası faz raporunda). Çalışan süreç bu kodu yüklemediği için yeniden başlatma gerekmez. `workspace/revenue-delivery/` oluşturulduysa güvenle silinebilecek yerel çıktıdır (silme kullanıcı kararıdır).
