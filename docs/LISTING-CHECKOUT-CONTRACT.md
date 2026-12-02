# Listing / Checkout / Delivery Contract (`revenue-provider/1`)

> Kod: `services/revenue/provider.js`. Bu sürümde **gerçek sağlayıcı adaptörü yoktur**; yalnız bellek içi `MockProvider` vardır.
> Gerçek listeleme, checkout, ödeme, payout, webhook veya hesap bağlantısı yapılmadı. Mock sonuçlar gelir değildir.

## 1. Sağlayıcı durumları
`not_connected` · `setup_required` · `connected_readonly` · `ready_for_approval` · `listing_draft_created` · `listing_published` · `checkout_verified` · `delivery_verified` · `disabled` · `error`

Bugünkü durum: `providerState()` → `not_connected`, `realAdapterInstalled: false`, `publicCheckoutUrl: null`. Fonksiyon ortam değişkeni, token veya ağ sorgulamaz.

## 2. Listing doğrulaması (`validateListing`)
| Kontrol | Kod |
|---|---|
| Manifest var | `LISTING_MANIFEST_MISSING` |
| Kalite kapısı geçti | `LISTING_QUALITY_GATE_NOT_PASSED` |
| Ürün `approved_for_listing` | `LISTING_PRODUCT_NOT_APPROVED` |
| Başlık 5–80 karakter | `LISTING_TITLE_INVALID` |
| Açıklama en az 80 karakter | `LISTING_DESCRIPTION_INVALID` |
| Yasak iddia yok | `LISTING_PROHIBITED_CLAIM` |
| Fiyat > 0, para birimi ISO biçiminde | `LISTING_PRICE_INVALID`, `LISTING_CURRENCY_INVALID` |
| Envanter dolu ve hash'ler eşleşiyor | `LISTING_INVENTORY_EMPTY`, `LISTING_INVENTORY_MISMATCH` |
| Lisans, disclaimer, destek dosyaları | `LISTING_LICENSE_MISSING`, `LISTING_DISCLAIMER_MISSING`, `LISTING_SUPPORT_MISSING` |
| Açıklama (disclosure) metinleri | `LISTING_DISCLOSURES_MISSING` |
| İade / destek alanı | `LISTING_REFUND_POLICY_MISSING`, `LISTING_SUPPORT_CONTACT_MISSING` |
| Satıcı yer tutucuları kapalı | `LISTING_SELLER_PLACEHOLDERS_OPEN` |
| Görünürlük `draft | unlisted | public` | `LISTING_VISIBILITY_INVALID` |

`mode: 'mock'`: insan adımları (`LISTING_PRODUCT_NOT_APPROVED`, `LISTING_SELLER_PLACEHOLDERS_OPEN`) `pendingHuman` olarak raporlanır. `mode: 'real'`: aynı maddeler sorun sayılır.

## 3. Onay önerisi (`approvalProposal`)
Aşağıdakilerin **tamamı** çözülmeden onay önerilmez (`canRequest: false`, `LISTING_TARGET_UNRESOLVED`):
sağlayıcı bağlı ve adaptör kurulu · hedef sağlayıcı · hedef hesap referansı · ürün ve sürüm · fiyat ve para birimi · metin (hash) · envanter (hash) · görünürlük · açıklamalar · geri alma hedefi.

Fonksiyon yalnız karar döndürür; onay kuyruğuna **yazmaz**. Bugün sağlayıcı bağlı olmadığı için sonuç her zaman `canRequest: false`'tur.

## 4. Gerçek yazma kapısı (`realAction`)
| Durum | Sonuç |
|---|---|
| Onay kaydı yok, beklemede, başka araç için veya başka içerik (hash) için | `REVENUE_APPROVAL_REQUIRED` |
| Onay var, sağlayıcı bağlı değil | `REVENUE_PROVIDER_NOT_CONNECTED` |
| Onay var, sağlayıcı bağlı | `REVENUE_REAL_ADAPTER_NOT_IMPLEMENTED` |
| Bilinmeyen eylem (ör. payout) | `REVENUE_ACTION_UNKNOWN` |

Bu sürümde hiçbir koşulda dış çağrı yapılmaz.

## 5. Mock akış
`createListing` → `publishListing` → `startCheckout` → `completeCheckout` → `deliver` (+ `refund`, `receiveWebhook`).

- Her sonuç: `source: 'mock'`, `verified: false`, `mock: true`, `publicUrl: null`. Checkout ve indirme URL'si üretilmez.
- Kimlikler girdiden türetilir (`mock_lst_…`, `mock_chk_…`, `mock_dlv_…`, `mock_evt_…`); aynı girdi aynı olayları üretir (`fixtures`).
- Checkout alıcı verisi kabul etmez; e-posta, ad, kart, parola, IP gibi alanlar `MOCK_CHECKOUT_PII_REJECTED` ile reddedilir.
- Teslim, ödeme tamamlanmadan yapılmaz (`MOCK_DELIVERY_PAYMENT_REQUIRED`) ve envanter hash'leri yeniden doğrulanır (`MOCK_DELIVERY_INVENTORY_MISMATCH`).
- Mock webhook: yalnız `mock.*` türünde ve imzası tutan olay kabul edilir; `provider_verified` iddiası taşıyan olay `MOCK_WEBHOOK_REJECTED`.

### Mock olay türleri
`mock.listing.created` · `mock.listing.published` · `mock.checkout.started` · `mock.payment.succeeded` · `mock.delivery.completed` · `mock.payment.refunded`

## 6. Mock / verified ayrımı
`isVerified(result)` yalnız `source: 'provider_verified'`, `verified: true`, doğru sözleşme sürümü ve `mock !== true` için doğrudur. Bu sürümde böyle bir sonuç üreten kod yolu yoktur.

## 7. Gerçek sağlayıcı eklenirken (ayrı karar)
- Adaptör bu sözleşmeyi uygular; token yalnız mevcut kasa/ortam yoluyla, ayrı açık onayla girilir.
- Her yazma eylemi mevcut onay kuyruğundan geçer; onay, çözülmüş payload hash'ine bağlıdır.
- Webhook için dış erişim açılmaz (Funnel yasak); doğrulama, sağlayıcı API'sinden okuma ile yapılır.

## 8. Mevcut eski yol (değiştirilmedi)
`services/products.js` içindeki `publish()` bir satış platformu API'sine istek atabilen eski koddur; erişim anahtarı tanımlı değilken hata verir. Bu görevde dokunulmadı, Revenue Engine ona bağlanmaz.
