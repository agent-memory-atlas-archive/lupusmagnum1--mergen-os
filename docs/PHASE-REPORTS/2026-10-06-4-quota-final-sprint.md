# MERGEN OS — FEATURE STATUS REPORT · %4 kota final sprinti

> Değişmez (immutable) rapor. Sonradan düzeltme gerekirse dosyanın sonuna tarihli "Correction" bölümü eklenir.
> Üç adım kod olarak teslim edildi. Adaptörler hiçbir yere bağlı değil ve gerçek API'ye karşı denenmedi. OAuth, yükleme, yayın, mesaj, ödeme, trade veya bağlayıcı yazımı yok. Mergen yeniden başlatılmadı.

## Report header
- **Timestamp:** 2026-10-06
- **Phase:** %4 kota final sprinti — YouTube salt-okunur adaptörleri, workflow maliyeti sayfası, video kalite panosu
- **Commit hashes:** bu raporu içeren commit ve hemen önceki kod commit'i (kesin değerler git geçmişinde)
- **Baseline and final system state:** Mergen PID 2668 (2026-10-06 15:49:08; kullanıcı tarafından başlatıldı) — bu görevde yeniden başlatılmadı; yeni route'lar canlıda yüklü değil. Kokoro ses sunucusu otomatik başlamış ve sağlıklı.
- **Kill switch:** false → false
- **Trader:** paper / enabled → aynı; oturum yok
- **Scheduler/workflow state:** 82 satır / 18 etkin; değiştirilmedi
- **External action count:** 0

## Scope delivered versus requested
| Adım | Durum |
|---|---|
| 1. Analitik ve yorum adaptörleri | **Yapıldı** (tek modül, sahte yanıtlarla test edildi). Amaç–adaptör bağlaması fail-closed denetimle var; adaptörü çağıran araç veya sayfa **yok**; ayrı istemci fabrikası dosyası yazılmadı (modül kendi istemcisini kurar) |
| 2. Workflow maliyeti sayfası | **Yapıldı** (aralık 7/14, üç sıralama). "Workflow tipi" filtresi **yok** |
| 3. Video kalite panosu | **Yapıldı** (liste, istatistik, durum filtresi). Çözünürlük, tarih ve tür filtreleri **yok** |
| Yeniden başlatma, canlı doğrulama, 15 dk gözlem | **Yapılmadı** |

## ACTIVE — Production Ready
- Yok: bu sprintin kodu canlıda henüz yüklü değil.

## ACTIVE — Sandbox / Local Only
- İki salt-okunur sayfa ve üç modül: testlerde ve izole sunucuda doğrulandı.

## IN PROGRESS
- Canlıya alma: Mergen'in yeniden başlatılmasını bekliyor.

## PLANNED — Not Implemented
- Adaptörleri kullanan araç, workflow veya HUD kartı; gerçek API ile doğrulama.
- Yorum yanıtı gönderen araç.
- Canary dışı videolar için köken kaydı; çözünürlük ölçümü.
- İsteğe bağlı (zamanlanmamış) çalıştırmalar için maliyet atfı.

## EXPLICITLY EXCLUDED
- OAuth bağlantısı, yükleme, yayın, sosyal eylem, e-posta, DM, ödeme, trade, bağlayıcı yazımı, kendi kodunu değiştirme.
- Yeni bağımlılık, model, ikili dosya, DB tablosu.

## Tests
- Yeni: `tests/insights.test.js` (6 test): analitik (yalnız GET, anahtar yalnız başlıkta, aralık/ölçüm, amaç veya anahtar yoksa çağrı yok); yorumlar (sayfalama, sınır, alan seçimi, dış içerik işareti); hata eşleme, yeniden deneme ve yerel hız sınırı; maliyet aralığı; kalite özeti; sayfa ve route'lar.
- Tam paket: **513/513**.
- Tarayıcı (izole sunucu, tıklama yok): en/tr/ar × 375/720/1280/1440; sayfa taşması yok, Arapça RTL doğru, GET dışı istek 0, konsol hatası 0. 375 ve 720 px'te tablo, kartının içinde yatay kaydırılır (sayfa taşmaz).

## Secret scan
- Her commit öncesi staged tarama ve depo geneli tarama: temiz.

## License state
- Değişmedi. `package.json` ve lockfile değişmedi.

## Risk
- Adaptörler gerçek API ile denenmedi: ölçüm adları, kapsam yeterliliği (özellikle gelir ölçümü) ve yanıt biçimi varsayımdır.
- Yorum metni dış içeriktir; adaptörü kullanacak kod karantina kurallarını uygulamak zorundadır.

## Approval requirements
- Değişmedi. Adaptörlerin çalışması için amaç, mevcut `youtube_purpose_enable` onayıyla etkinleştirilmelidir.

## Known limitations
- Workflow maliyeti yalnız atıf kodunun yüklendiği yeniden başlatmadan sonraki çalıştırmaları kapsar.
- Kalite panosunda bugün tek kayıt vardır (ilk canary).
- Bu iki sayfa için kenar tepsisine giriş eklenmedi; adresle veya sayfa içi bağlantılarla açılır.

## Rollback
- İlgili commit'ler için `git revert <commit>`; veri değişikliği yok.

## No-change guarantees
- Video kapıları, ses politikası, YouTube amaç tanımları ve varsayılan kapsam, trader, zamanlama tanımları, bütçe sınırları, vault, `.env` ve DB şeması değişmedi.

## Next safe phase
- Yok (otomatik başlamaz). Kullanıcı kararı gerektirenler: Mergen'in yeniden başlatılması; YouTube kanal bağlantısı.
