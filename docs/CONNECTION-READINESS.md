# Connection Readiness — ilk gerçek satış için bağlantı rehberi

> Kod: `services/revenue/connections.js` · HUD: `/launch` → "View connection guide".
> Rehber yalnız yerel ve salt-okunurdur: OAuth yönlendirmesi başlatmaz, tarayıcı açmaz, kimlik bilgisi istemez/göstermez/saklamaz, dış istek yapmaz.
> Bu görevde hiçbir hesap açılmadı, hiçbir sağlayıcı bağlanmadı. Süre veya gelir öngörüsü verilmez.

## 1. Her zaman yalnız kullanıcının yapacağı adımlar
Parola · CAPTCHA · SMS / iki adımlı doğrulama kodu · kimlik doğrulama (KYC) · ödeme, payout ve banka bilgisi · vergi bilgisi · yasal sözleşmelerin kabulü.
Mergen bu verileri görmez, istemez ve saklamaz.

## 2. Entegrasyonlar (öncelik sırasıyla)
| # | Entegrasyon | Durum | İlk satış için gerekli mi |
|---|---|---|---|
| 1 | Satış platformu hesabı + payout/KYC | `not_connected` | Evet |
| 2 | Listing sağlayıcı bağlantısı | `not_connected` | Hayır (listeleme elle yapılabilir) |
| 3 | Genel funnel / link hub hosting | `not_connected` | Hayır (isteğe bağlı) |
| 4 | YouTube marka kanalı + Google oturumu | `not_connected` | Hayır |
| 5 | E-posta / lead capture sağlayıcısı | `not_connected` | Hayır |
| 6 | Affiliate program başvuruları | `not_connected` | Hayır |
| 7 | TikTok / Meta / X bağlantıları | `not_connected` | Hayır (taslaklar elle paylaşılır) |
| 8 | Borsa salt-okunur / paper API | `disabled` | Hayır; bu görevde bağlanmaz ve açılmaz |

Durumlar Revenue Engine açısından raporlanır: bu sürümde hiçbir entegrasyon için gerçek adaptör yoktur.

Her entegrasyon için rehberde şunlar yer alır: neden gerekli · Mergen'in hazırlayabildikleri · yalnız kullanıcının tamamlayacakları · en az yetkili izin/scope · bağlantı sonrası onay gereksinimleri · paylaşılan veri · iptal/bağlantıyı kesme adımları · risk özeti · mevcut durum.

### 2.1 Satış platformu hesabı
- **Mergen hazırlar:** ürün paketi (envanter + hash), listeleme metni, fiyat önerisi, açıklamalar.
- **Yalnız kullanıcı:** platformu seçmek, hesabı açmak, KYC/payout/vergi adımları, platform şartlarını kabul etmek.
- **İzin:** yok. API erişimi istenmez.
- **İptal:** listelemeyi platformda kaldırmak; satış bırakılırsa hesabı kapatmak.

### 2.2 Listing sağlayıcı bağlantısı
- **İzin:** yalnız ürün taslağı oluşturma/düzenleme. Payout, ödeme, müşteri veya hesap ayarı erişimi yok.
- **Bağlantı sonrası onaylar:** taslak oluşturma · yayın/görünürlük değişikliği · fiyat değişikliği (her biri ayrı onay).
- **İptal:** token'ı platformda iptal etmek ve Mergen kasasından silmek.
- **Not:** bu sürümde adaptör yok; token girilmesi ayrı açık onay gerektirir.

### 2.3 Genel funnel / link hub
- Mergen sayfa yayınlamaz. Yerel uzak-erişim funnel'ı kapalı kalır.
- Gizlilik bildirimi ve rıza metni kullanıcının sorumluluğundadır; pakette yalnız yer tutucu vardır.

### 2.4–2.7 YouTube/Google, e-posta, affiliate, sosyal platformlar
İlk satış için gerekmez. Bağlanırlarsa: her gönderi/yükleme/gönderim ayrı onay ister; DM ve otomatik yanıt kapalı kalır; video seslendirme, dışa aktarma ve yayın engelli kalır.

### 2.8 Borsa API
Kapsam dışı; trader ayarlarına dokunulmaz.

## 3. İlk listelemeye ve ilk ödemeye en kısa yol (8 insan adımı)
1. Paketin tamamını okuyup içeriğin doğru ve satılabilir olduğunu onaylamak.
2. Destek iletişimi ve iade politikasını doldurmak.
3. Brief'e göre özgün veya lisanslı kapak ve üç önizleme görseli hazırlamak.
4. Satış platformunu seçmek, hesabı açmak, kimlik doğrulama ve payout adımlarını tamamlamak.
5. Listelemeyi hazır metinden elle oluşturup paket ZIP'ini yüklemek **veya** sağlayıcıyı ayrı onaylı akışla bağlamak.
6. Listeleme hedefini, fiyatı, dosya envanterini ve görünürlüğü inceleyip onaylamak.
7. İlk dağıtım gönderisini onaylayıp kendisi yayınlamak.
8. İlk ödeme olayını satış platformu panelinde doğrulamak.

Paket ZIP'i yalnız açık komutla, `workspace/revenue-delivery/` altına yazılır (bkz. `docs/REVENUE-ENGINE.md`). Bu görevde canlı çalışma alanına yazılmadı.

## 4. HUD'de mevcut eski alan (değiştirilmedi)
`/products` sayfasında bir satış platformu erişim anahtarı giriş alanı vardır (eski ürün fabrikası). Bu görevde dokunulmadı ve kullanılmadı. Anahtar girmek ayrı ve açık kullanıcı kararıdır.
