# Konuşulup eklenmeyenler: üç oturum kaydının taraması

> Tarama: 2026-10-10. Kaynak: proje klasöründeki üç oturum kaydı (1–10 Ekim 2026; toplam 137 kullanıcı mesajı). Her madde kodda ve araç kaydında (176 araç) arandı.
> Bu bir **tespit listesidir**; hiçbiri uygulanmadı. Hangilerinin yapılacağına siz karar verirsiniz.

## A. İstenmiş, yapılmamış veya eksik kalmış

| # | İstek | Ne zaman | Bugünkü durum |
|---|---|---|---|
| A1 | İş akışı maliyeti ve video kalitesi sayfalarına ana ekrandan bağlantı | 6 Ekim | Sayfalar çalışıyor (`/workflow-cost`, `/video-quality`) ama tepside yok; o gün eklenen bağlantı sonraki tepsi düzenlemelerinde kaybolmuş **Yapıldı (2026-10-10).** |
| A2 | **12 dilde sesli yanıt** | 2 Ekim (kabul edilen yol haritası, Faz 1) | Sesli yanıt 9 yerelde (Kokoro) ve Türkçede (ayrı yerel ses) var. **Arapça, Rusça, Korece ve Almanca yalnız metin** **Yapıldı (2026-10-10):** on iki dilin hepsinde sesli yanıt (Almanca, Rusça, Arapça, Korece için Piper sesleri indirildi; dil yanıt metnine göre seçilir). |
| A3 | Sesli yanıt gecikmesini azaltma: akışlı yanıt, cümle cümle seslendirme, araya girme | 2 Ekim (Faz 1) | Yapılmadı; yanıt bütün olarak üretilip sonra seslendiriliyor **Kısmen (2026-10-10):** cümle cümle seslendirme ve araya girme yapıldı; dil modelinin yanıtını akıtmak yapılmadı. |
| A4 | **Görsel düzenleme stüdyosu:** bölge değiştirme (inpaint), genişletme (outpaint), nesne silme veya değiştirme, büyütme (upscale), görselden görsele, küçük resim (thumbnail) kompozisyonu, marka şablonu | 2 Ekim (Faz 2) | Yalnız kırpma, boyutlandırma, yazı, filigran ve arka plan silme var. Kod içinde "bu sürümde yok: bölge değiştirme, büyütme (yeni model gerektirir)" notu duruyor **Yapıldı (2026-10-10), yeni model indirmeden:** nesne silme, tuval genişletme, büyütme, katman, küçük resim ve marka şablonu, görselden görüntüye, bölge yeniden üretme. Model tabanlı büyütme eklendi (Real-ESRGAN); özel doldurma modeli indirilmedi. |
| A5 | Konuşma tanıma için **özel sözcük düzeltme sözlüğü** ("Mergen"i "Merdan" duyuyor) | 9 Ekim ("bu hafta" listesinin ilk maddesi) | Yapılmadı. Yalnız seslendirme tarafında telaffuz sözlüğü sözleşmesi var **Yapıldı (2026-10-10).** |
| A6 | Arayüzde arama diller arası eşleşsin | 10 Ekim | Yapılmadı: arayüz İngilizceyken "onay" yazınca Approvals çıkmıyor **Yapıldı (2026-10-10).** |
| A7 | Canlı bantta son güncelleme saati ve geri sayım | 10 Ekim (taslakta) | Canlıda yok **Yapıldı (2026-10-10).** |
| A8 | Gelen Kutusu'nda seçilen işin önizlemesi | 10 Ekim (plan) | Panel yalnız başlıkları listeliyor **Yapıldı (2026-10-10).** |
| A9 | Ana ekranda öneriler ve gelir hedefi | 10 Ekim (plan) | İkisi de yalnız kendi sayfalarında **Yapıldı (2026-10-10).** |
| A10 | Kartların yerini değiştirme (sürükle bırak, kişisel pano) | 6 Ekim (HUD önerileri belgesi) ve 10 Ekim | Yalnız göster/gizle var **Yapıldı (2026-10-10):** kart seçicide sürükle bırak ve ok düğmeleriyle sıralama. |
| A11 | Telefon sayfası ana ekranla aynı kartlar | 10 Ekim | Renk, dokunma hedefleri ve dil düzeltildi; tasarım hâlâ ayrı **Yapıldı (2026-10-10):** Bugün sekmesinde ekip durumu, gelir hedefi ve sistem kartları. |
| A12 | Gelir ve maliyet için daha fazla grafik | 6 Ekim (HUD önerileri) | Yalnız iş akışı maliyetinde çubuk grafik ve trade kartında çizgi var |

## B. "Dijital ikiz" yetenek listesinden (7 Ekim, 61 madde) hâlâ eksik olanlar

Listeyi yapıştırıp "tüm eksiklikleri tamamla" demiştiniz. Ofis belgeleri (Excel, Word, PowerPoint, PDF), OCR, dosya ekleme, Türkçe ses sonradan eklendi. Kalanlar:

| # | Yetenek | Durum |
|---|---|---|
| B1 | Web araması için ayrı araç | Yok. Mergen sayfa okuyabiliyor ve tarayıcı açabiliyor, ama "şunu ara" için özel bir arama aracı yok **Yapıldı (2026-10-10).** |
| B2 | Pencere yönetimi (küçült, büyüt, kapat) ve program açma için özel araç | Yok; program açma yalnız PowerShell aracıyla dolaylı |
| B3 | WhatsApp | Yok |
| B4 | Dropbox ve OneDrive | Yok (bağlı uygulamalar köprüsüyle gelebilir; bağlı değil) |
| B5 | Fiyat karşılaştırma, indirim takibi | Yok |
| B6 | Fatura oluşturma | Yok |
| B7 | Çeviri, duygu analizi, varlık çıkarma için özel araç | Yok; dil modeli sohbet içinde yapabiliyor |
| B8 | Web'den dosya indirme | Yalnız sayfa metni okunuyor |
| B9 | Rezervasyon ve sipariş verme | Yok. Sipariş ve ödeme proje kurallarında yasak; rezervasyon ancak "hazırla, siz onaylayın" biçiminde olabilir |

## C. Önerdiğim, sizin seçmediğiniz fikirler (9 Ekim, 17 öneri)

"Hangi numaraları istediğinizi yazın" demiştim; konu rakip karşılaştırmasına geçti ve seçim yapılmadı.

| # | Öneri | Bugünkü durum |
|---|---|---|
| C1 | Gün sonu özeti | Yok (sabah özeti bugün eklendi; gün sonu için ayrı özet yok) **Yapıldı (2026-10-10).** |
| C2 | E-postalara yanıt taslağı | Google bağlı olmadığı için çalışmıyor |
| C3 | Takvim çakışma uyarısı | Yok |
| C4 | Pano yardımcısı (kopyalananı özetle, çevir, düzelt) | Yok **Yapıldı (2026-10-10).** |
| C5 | Rakip kanal izleme (yalnız okuma) | Yok |
| C6 | Haftalık sağlık raporunun PDF'i | Haftalık gözden geçirme sayfası var; PDF çıktısı yok |
| C7 | Yedeğin geri yüklenebilirliğini haftalık sınama | Yedek alınırken bütünlük denetleniyor; geri yükleme provası yok |
| C8 | Sessiz saatler (belirli saatlerde iş akışları model çağırmasın) | Yok **Yapıldı (2026-10-10).** |
| C9 | Boşa çalışan iş akışlarını maliyetle birlikte listeleme | Kısmen: uzun süredir çalışmayanlar listeleniyor; "çıktı üretmeden maliyet yaratanlar" yok |
| C10 | Onay geçmişinde arama ("geçen hafta neyi onayladım?") | Yok; Onaylar sayfası son 50 kaydı gösteriyor **Yapıldı (2026-10-10).** |
| C11 | Sesli komutla sayfa açma ("onayları aç") | Yok **Yapıldı (2026-10-10).** |
| C12 | Dikte modu (konuşmayı belgeye yazdırma) | Yok |

Bu listeden yapılmış olanlar: belge soru-cevap, içerik takvimi, gelir hedefi takibi, altyazı ve açıklama paketi.

## D. Rakip karşılaştırmasında "Mergen'de eksik" dediklerimden kalanlar (9 Ekim)

| # | Eksik | Durum |
|---|---|---|
| D1 | Erişim kanalları (Telegram, Slack üzerinden Mergen'e yazma) | Köprüler kodda var, bağlı değil |
| D2 | Kolay kurulum (tek komut, kurucu) | Yok; ticari hazırlık işlerinin parçası |
| D3 | Entegrasyon sayısı | Bağlı uygulama yok; köprü hazır |
| D4 | Kanıtlanmış uçtan uca sonuç (yayınlanmış video, gerçek gelir) | Yok; kanal bağlantısı sizde |

Kapananlar: uyandırma sözcüğü, proaktif öneri, görünür ajan ekibi, yerel modelle çalışma.

## E. Bilerek yapılmayanlar (kararla)

- Gerçek emir adaptörü ve devamı: "daha sonra ayarlayalım" dediniz.
- Polymarket: Türkiye'de erişim engelli; eklenmedi.
- Üretilmiş video (Wan): denendi, bu ekran kartında kullanılabilir çıkmadı.
- Ses klonlama: yol haritasında "yok" olarak kararlaştırıldı.
- Belirgin mod geçişleri: yapıldı, geri alındı.
- Ticari hazırlık (ses lisansı değişimi, abonelik, kurucu, yasal metinler, güvenlik incelemesi): planda, sırası gelmedi.

## F. Önerdiğim öncelik

1. **Hemen, küçük:** A1, A5, A6, A7, C10, C8. **Bitti (2026-10-10).**
2. **Orta, günlük faydası yüksek:** C1, B1, A9, A8, C4, C11. **Bitti (2026-10-10).**
3. **Büyük, ayrı karar ister:** A4 (yeni model indirmek gerekir), A2 ve A3 (ses motoru seçimi), A10, A11. **2026-10-10:** A4, A10, A11 bitti; A3 kısmen; A2 ve iki model indirmesi kararınızı bekliyor.
4. **Bağlantıya bağlı:** C2, C3, C5, D1, D3 (Google ve uygulama bağlantıları sizde).
5. **Yapmamayı öneririm:** B9'un sipariş kısmı, B3 (WhatsApp'ın resmî API'si işletme hesabı ve ücret ister), B5–B6 (Mergen'in ana işine uzak).
