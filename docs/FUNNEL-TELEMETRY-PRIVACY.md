# Funnel, Link ve Telemetri — Gizlilik Sözleşmesi (`revenue-telemetry/1`)

> Kod: `services/revenue/funnel.js`. Bellek içi çalışır: ağ, analitik sağlayıcı, DB tablosu veya dosya yazımı yoktur.
> Genel (public) bir landing sayfası, alan adı veya hosting **yoktur**. Canlı URL üretilmez veya taklit edilmez.

## 1. Landing içerik modeli
Kaynak: `revenue/<productId>/<version>/landing.json`.

- Durumlar: `draft` · `reviewed` · `approved_for_publish` · `published` · `retired`. Bugün: `draft`.
- `publicTarget: null` → durum "Connection required; no public deployment exists".
- 7 bölüm (hero, problem, loop, inside, fit, limits, sample) ve 3 başlık/CTA deneyi (A/B/C).
- Metin, ürün paketindeki aynı iddia ve İngilizce kurallarından geçer.
- Rıza/gizlilik metni yalnız yer tutucudur; hukuki uygunluk iddiası yapılmaz.

## 2. Lead magnet
`lead-magnet.md`: "Before You Publish" tek sayfalık kontrol listesi. `capture: none` — e-posta sağlayıcısı bağlı değildir; adres toplanmaz, abonelik oluşturulmaz, e-posta gönderilmez. `capture` başka bir değerse landing doğrulaması başarısız olur.

## 3. UTM / referrer sözleşmesi
| Alan | Kural |
|---|---|
| `source`, `medium`, `campaign` | zorunlu |
| `content`, `term` | isteğe bağlı |
| Biçim | küçük harf, rakam, `_ . -`; en fazla 64 karakter |
| Bilinmeyen alan | reddedilir |

Referrer'dan yalnız ana makine adı tutulur; yol, sorgu ve parça atılır. Yerel/iç adresler `unknown` olur.

## 4. Hedef URL doğrulaması
| Reddedilen | Kod |
|---|---|
| `https` dışı şema (`http`, `file`, `javascript`, `data`, `ftp`) | `TARGET_SCHEME_UNSAFE` |
| localhost, özel IP aralıkları, link-local, `.local`, `.internal`, tailnet adları, noktasız ad, IPv6, sayısal ana makine | `TARGET_INTERNAL` |
| Kullanıcı adı/parola içeren URL | `TARGET_CREDENTIALS` |
| 443 dışı port | `TARGET_PORT_UNSAFE` |
| Gizli değer taşıyabilecek parametre (`token`, `key`, `password`, `email`, `sig`, …) veya değerinde e-posta/anahtar | `TARGET_SECRET_PARAM` |
| Yönlendirme parametresi veya değerinde URL | `TARGET_REDIRECT_ABUSE` |
| Kendi hub adresine dönen hedef | `TARGET_LOOP` |
| Bozuk, boşluklu, çok uzun URL | `TARGET_MALFORMED` |
| Hedefte hazır UTM parametresi | `TARGET_HAS_UTM` |

## 5. Olay sözleşmesi
Alanlar: `eventId` · `sessionHash` (anonim) · `consent` · `type` · `productId` · `campaign` etiketleri · `source` · `ts` · `attributionConfidence` (+ isteğe bağlı `amount`, `currency`).

- `type`: `funnel_view`, `funnel_click`, `lead_magnet_view`, `checkout_started`, `checkout_completed`, `payment_verified`, `delivery_verified`, `refund`.
- `consent`: `granted | denied | unknown`. Rıza `granted` değilse oturum özeti ve kampanya etiketi **tutulmaz**; güven düzeyi `none` olur.
- `sessionHash`: süreç başına rastgele tuz + SHA-256, kısaltılmış. Süreçler arasında eşleştirilemez; ham değer saklanmaz.
- `source`: `mock | manual_import | provider_verified`.
- Kimlik deterministiktir: aynı girdi aynı `eventId`; havuz aynı olayı iki kez saymaz.

### Asla toplanmayan / loglanmayan
IP adresi · tam URL veya sorgu · e-posta · ödeme verisi · erişim token'ı · parola · ham müşteri içeriği · user agent.
Bu alanlardan biriyle gelen olay `TELEMETRY_FIELD_REJECTED` ile reddedilir. Oturum tohumu e-posta, URL veya IP içeriyorsa `TELEMETRY_SESSION_SEED_REJECTED`.

## 6. Gelir metrikleri
| Metrik | Kaynak |
|---|---|
| `product_drafts_completed`, `quality_gates_passed`, `quality_gates_failed` | paket derlemeleri |
| `listings_ready_for_approval`, `listing_publish_approvals_pending` | onay önerisi durumu |
| `mock_checkout_started`, `mock_checkout_completed`, `mock_funnel_clicks`, `mock_gross_amount` | yalnız mock olaylar |
| `verified_payment_events`, `delivery_verification_events`, `conversions`, `gross_revenue`, `refund_count`, `net_revenue` | yalnız `provider_verified` olaylar |
| `estimated_cost`, `verified_cost`, `cost_status` | tahmini ve doğrulanmış maliyet ayrı |
| `attribution_confidence`, `data_source`, `revenue_status`, `last_updated` | özet |

Kurallar:
- Mock tutar `mock_gross_amount` alanında kalır; `gross_revenue` ve `net_revenue`'ya **hiç** eklenmez.
- Sağlayıcı doğrulamalı olay yoksa `gross_revenue = 0`, `revenue_status = not_verified`.
- `provider_verified` kaynaklı olay, doğrulayıcı (gerçek adaptör) yokken kabul edilmez: `TELEMETRY_VERIFIED_SOURCE_UNAVAILABLE`.
- `payment_verified` / `delivery_verified` türleri mock kaynakla kaydedilemez.

## 7. Kalıcılık
Yeni tablo veya migration yok. Olaylar bellek içindedir ve süreç kapanınca kaybolur. Canlı Mergen bu sürümde hiçbir telemetri olayı üretmez; HUD metrikleri boş havuzdan hesaplanır. Kalıcı telemetri ayrı bir karardır.

## 8. Bağlantı gerektirenler
Genel hosting / link hub · e-posta sağlayıcısı · analitik sağlayıcı. Üçü de `not_connected`; adımlar `docs/CONNECTION-READINESS.md` içinde.
