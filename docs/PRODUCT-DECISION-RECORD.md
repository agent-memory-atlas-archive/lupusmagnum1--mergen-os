# Product Decision Record — PDR-001 · The Solo Creator AI Content OS

> Değişmez (immutable) karar kaydı. Sonradan değişiklik gerekirse dosyanın sonuna tarihli "Amendment" bölümü eklenir.
> Tarih: 2026-10-04 · Durum: **draft** (listelenmedi, satışta değil) · Kaynak: `revenue/ai-content-os/1.0.0/`

## 1. Karar
İlk doğrulanmış ödeme için tek ürün seçildi: İngilizce bir prompt ve iş akışı paketi. Video/TTS, YouTube gelir paylaşımı veya canlı trade beklenmez.

| Alan | Değer |
|---|---|
| Product title | The Solo Creator AI Content OS |
| Subtitle | A prompt and workflow pack for planning, drafting, repurposing and reviewing content in one weekly routine |
| Product ID / version | `ai-content-os` / `1.0.0` |
| Language | English |
| Category | Prompt & workflow pack |
| Price recommendation | 12 USD (bant 7–15 USD). Öneridir; gerçek fiyat satıcının kararıdır |
| Currency | USD |
| Delivery model | Markdown dosyalarından oluşan ZIP; satın alan, satış platformundan indirir |

## 2. ICP / persona
İngilizce konuşan, içeriğini kendisi üreten solo creator, freelancer ve küçük işletme sahibi. Hâlihazırda bir AI sohbet asistanı kullanıyor, ama içerik işi dağınık: fikir, taslak, yeniden kullanım ve değerlendirme plansız yapılıyor.

## 3. Customer problem
Her içerik sıfırdan başlıyor. Yayın düzensizleşiyor, iş ağırlaşıyor ve erteleniyor ("restart problem").

## 4. Contents / deliverables
| Dosya | İçerik |
|---|---|
| `README.md` | Quick Start: içindekiler, ilk 30 dakika, prompt kullanım kuralları |
| `guide.md` | Haftalık döngü: plan, draft, repurpose, review (8 bölüm) |
| `prompts.md` | 8 grupta 32 kopyalanabilir prompt |
| `templates.md` | 5 şablon: Voice Sheet, Content Brief, Weekly Calendar, Repurposing Matrix, Weekly Review |
| `checklists.md` | 4 kontrol listesi |
| `CHANGELOG.md`, `LICENSE.md`, `DISCLAIMER.md`, `SUPPORT.md` | Sürüm, izin verilen kullanım, sınırlar, destek |
| `SHA256SUMS.txt` | Derlemede üretilen bütünlük listesi |

## 5. Product boundaries — who it is not for
- Proje yönetimi yazılımı arayan ekipler.
- Hazır içerik veya otomatik paylaşım bekleyenler.
- Gelir, takipçi veya erişim vaadi arayanlar.

## 6. Value proposition
Tek bir haftalık rutin ve her adımı için prompt, şablon ve kontrol listesi: her içerik boş sayfadan değil, bir brief'ten başlar.

## 7. Allowed claims
- Dosya sayısı ve türü.
- Dosyaların düz Markdown ve araçtan bağımsız olduğu.
- Paketin izlenebilir bir haftalık rutin tarif ettiği.
- Alıcının prompt ve şablonları kendi işi için uyarlayabileceği.

## 8. Prohibited claims
- Gelir, ciro, takipçi, izlenme veya sıralama sonucu.
- Ölçülmüş gibi sunulan zaman tasarrufu rakamları.
- Müşteri yorumu, değerlendirme, müşteri/satış sayısı.
- Kıtlık veya son tarih baskısı.
- Herhangi bir platform veya AI sağlayıcısıyla bağlantı ya da onay iması.
- Finans, hukuk, sağlık veya vergi tavsiyesi.

Bu liste `services/revenue/claims.js` içindeki kurallarla kalite kapısında uygulanır.

## 9. IP / licensing assessment
- İçerik bu depoda, 2026-10-04'te AI desteğiyle yazıldı. Üçüncü taraf metin, görsel, yazı tipi veya veri içermez.
- Üçüncü taraf marka adı kullanılmaz; promptlar belirli bir AI ürününe bağlı değildir.
- Kapak görseli bu pakette **yoktur**; yalnız brief vardır. Görsel, satıcının ticari kullanım hakkı olan özgün bir çalışma olmalıdır.
- **Listeleme öncesi insan incelemesi zorunludur.** Bu değerlendirme hukuki görüş değildir.

## 10. Disclaimer set
`DISCLAIMER.md`: olduğu gibi sunulur · sonuç vaadi yok · finans/hukuk/sağlık/vergi tavsiyesi değil · AI çıktısı yanlış olabilir, kontrol alıcıya aittir · platform kuralları ve yasalar alıcının sorumluluğunda · bağımsız ürün.

## 11. Refund / support placeholder
`SUPPORT.md` ve satış metninde iki açık yer tutucu vardır; satıcı doldurmadan listeleme onayı istenemez:
- `[SELLER TO COMPLETE: support contact]`
- `[SELLER TO COMPLETE: refund policy]`

## 12. Manual steps required for real listing
1. İçeriği baştan sona okuyup onaylamak (durum `draft` → `reviewed`).
2. Destek iletişimi ve iade politikasını yazmak.
3. Kapak ve önizleme görsellerini lisanslı/özgün olarak hazırlamak.
4. Satış platformu hesabı, KYC ve ödeme alma ayarları (yalnız kullanıcı).
5. Listeleme hedefini (hesap, fiyat, görünürlük, dosya envanteri) inceleyip onaylamak.
6. İlk sağlayıcı-doğrulamalı ödeme olayını doğrulamak.

Ayrıntı: `docs/CONNECTION-READINESS.md`.

## 13. Rollback / retirement plan
- Listelenmeden önce: `git revert` yeterlidir; dış kayıt yoktur.
- Listelendikten sonra: listeleme satış platformunda yayından kaldırılır (kullanıcı), durum `retired` yapılır; mevcut alıcıların indirme hakkı platform politikasına göre korunur.
- Yeni içerik sürümü yeni bir sürüm klasörüdür; eski sürüm ezilmez.

## 14. Why this is the shortest path to first verified payment
- Üretimi tamamlandı; LLM, render, ses veya dış servis gerektirmez.
- Teslimi tek ZIP dosyasıdır; ek altyapı gerekmez.
- Düşük fiyat bandı ve net kapsam, iddia riskini düşük tutar.
- Kalan adımların tamamı insan adımıdır: hesap, KYC, listeleme onayı, yayın onayı.

## 15. Değerlendirilen ama seçilmeyen seçenekler
| Seçenek | Neden seçilmedi |
|---|---|
| Mevcut fabrikadaki hazır ürün (#2, kontrol listesi PDF) | LLM üretimi; içerik ve iddialar bu kalite kapısından geçirilmedi. PDF ikili biçim |
| Kripto/trading eğitim ürünü | Finansal iddia riski |
| Video tabanlı ürün | Video hattı kapalı (onaylı seslendirme sağlayıcısı yok) |

## 16. Sınırlar
- Ürün değeri gerçek alıcıyla doğrulanmadı.
- Gelir, satış veya dönüşüm öngörüsü yapılmaz.
