# Sistem merkezi ayar envanteri (A adımı, 2026-10-16)

> Plan: `docs/SISTEM-MERKEZI-SADELESTIRME-PLANI.md` (kabul edildi). Bu belge uygulamanın kaynağıdır: sayfa adları, kartlar, giriş açıklamaları, temel ve Gelişmiş bölümler, her ayarın üç satırı (**Ne yapar / Açınca–değiştirince / Geri alma**) ve rozetleri.
> Rozetler: `Yerel` · `Buluta veri gider` · `Onay ister` · `Maliyet` · `Yeniden başlatma gerekir` · `Geri alınamaz`. Renkler mevcut belirteçlerdir (camgöbeği, kehribar, kızıl, soluk).
> Adresler değişmez. Metinler Türkçe yazılır; İngilizce ve diğer on dil E adımında eklenir. Düzeltmek istediğiniz satırı bana yazmanız yeterli.

## 1. Kartlar ve sayfa adları

| Kart | Sayfalar (yeni ad ← eski ad · adres) |
|---|---|
| **Mergen'in beyni** | Yapay zekâ modeli ← Dil Modelleri · `/llm` |
| **Mergen neleri yapabilir** | Verdiğiniz izinler ← Kalıcı İzinler · `/permissions`; Bilgisayar kullanımı ← PC Use · `/pcuse` |
| **Hesaplar ve bağlantılar** | Hesaplar ve bağlantılar ← Connections · `/integrations` |
| **Ses ve konuşma** | Ses ve konuşma ← Türkçe Ses · `/voice-tr` |
| **Gizlilik ve verilerim** | Mergen ne hatırlıyor ← Ne Biliyor? · `/mind`; Gizlilik ve verilerim ← Gizlilik & Sürümler · `/privacy` |
| **Telefondan erişim** | Telefondan erişim ← Uzak Erişim · `/remote` |
| **Gelişmiş** (kapalı) | Güvenlik ve denetim ← Güvenlik Merkezi · `/safety`; Günlük işleyiş ← Günlük Operatör · `/operator`; Özetler ve sessiz saatler ← Gözden Geçirme · `/review`; Beceriler ← Skill'ler · `/skills`; Beceri atölyesi ← Skill Factory · `/factory`; Otomatikleştirilebilecek işler ← Automation Candidates · `/automation`; Geliştirici araçları ← Geliştirici & Ops · `/devops`; Mergen neler yapabiliyor ← Capability Status · `/capabilities`; Ses paketleri ← Voice Pack Evaluation · `/voice-packs`; Kurulum sihirbazı ← Welcome · `/welcome` |

Not: "Özetler ve sessiz saatler" içindeki **Sessiz saatler** ayarı gündelik bir ayardır. Bu ayar "Ses ve konuşma" kartından da açılabilir (aynı sayfaya kısa yol).

Kart açıklamaları:
- **Mergen'in beyni:** Hangi yapay zekâ modeli çalışsın ve ne kadar harcayabilsin.
- **Mergen neleri yapabilir:** Verdiğiniz izinler, onay isteyen işler, bilgisayarınızı kullanma.
- **Hesaplar ve bağlantılar:** Google, sosyal medya ve diğer hesaplarınız.
- **Ses ve konuşma:** "Hey Mergen", sesli yanıt, konuşma dili, sessiz saatler.
- **Gizlilik ve verilerim:** Mergen'in hatırladıkları, bilgisayardan çıkan veriler, dışa aktarma.
- **Telefondan erişim:** Telefonunuzu eşleştirin, açık oturumları görün.

## 2. Sayfa sayfa

### Yapay zekâ modeli (`/llm`)
**Giriş:** Mergen'in düşünmek için kullandığı modeli buradan seçersiniz. Anahtarlar bilgisayarınızdaki kasada saklanır; hiçbir yerde görünmez.

Temel:
| Ayar | Ne yapar | Açınca / değiştirince | Geri alma | Rozet |
|---|---|---|---|---|
| Etkin model ("Bu oturum için seç" / "Kalıcı olarak kaydet") | Sohbette hangi modelin yanıt vereceğini belirler | Yeni mesajlar seçilen modelle yanıtlanır; bulut modelse yazdıklarınız o sağlayıcıya gider | "Varsayılana dön" ile her an | `Buluta veri gider` (bulut modelde) · `Maliyet` (ücretli modelde) |
| Zor görev modeli | Karmaşık işleri hangi modelin yapacağını belirler | Mergen karmaşık bulduğu isteği bu modele gönderir; harcama tavanları sınırlar | Seçimi değiştirerek | `Maliyet` |
| Anahtar girişi ("Kasaya kaydet") | Sağlayıcı anahtarını güvenli kasaya yazar | O sağlayıcının modelleri seçilebilir olur | Kasadan silerek | `Yerel` · `Onay ister` |
| "Dene" | Seçili modele kısa bir deneme isteği gönderir | Tek bir küçük istek gider | — | `Maliyet` (çok küçük) |
| Harcama sınırı (Günlük işleyiş sayfasından kısa yol) | Günlük, haftalık ve aylık tavan | Tavan dolunca ücretli istekler durur, Mergen size söyler | Her an | `Yerel` |

Gelişmiş: sağlayıcı listesi ve durum tablosu, fiyat tablosu (ekle/sil), yerel model sunucuları ve sağlığı, veri hassasiyeti kuralları (hassas içeriği yalnız yerel modele yönlendirme), aktif politika ayrıntısı.

### Verdiğiniz izinler (`/permissions`)
**Giriş:** Mergen'in her seferinde sormadan yapabileceği işler. Bir izni vermek "bunu hep yapabilirsin" demektir; dilediğiniz an geri alırsınız.

Temel:
| Ayar | Ne yapar | Açınca / değiştirince | Geri alma | Rozet |
|---|---|---|---|---|
| "Hep izin ver" | Bir işi kalıcı izne çevirir | Mergen bu işi günlük tavana kadar onay sormadan yapar | "İzni geri al" | `Onay ister` (izni verirken bir kez) |
| "İzni geri al" / "Tüm izinleri geri al" | Kalıcı izni kaldırır | O iş yeniden her seferinde onay ister | Yeniden izin vererek | `Yerel` |
| Günlük tavan | Kalıcı izinle günde en çok kaç kez yapılabileceği | Tavan dolunca iş yeniden onaya düşer | Değeri değiştirerek | `Yerel` |

Gelişmiş: hiç kalıcı izin alamayan işlerin listesi ve nedeni (gönderme, silme, ödeme…), izin geçmişi.

### Bilgisayar kullanımı (`/pcuse`)
**Giriş:** Mergen'in bilgisayarınızda uygulama açması, ekranı okuması, tıklaması ve yazması. Ekran görüntüsü bilgisayardan çıkmaz; tıklama ve yazma onayla ya da süreli oturum izniyle yapılır.

Temel:
| Ayar | Ne yapar | Açınca / değiştirince | Geri alma | Rozet |
|---|---|---|---|---|
| DURDUR (tüm oturumlar) | Süren bütün bilgisayar oturumlarını hemen bitirir | Mergen tıklamayı ve yazmayı bırakır | — | `Yerel` |
| Masaüstü izinleri | Hangi uygulamalarda çalışabileceği | Listede olmayan uygulamada her eylem onay ister | "İzni kaldır" | `Onay ister` |
| Seçili klasör erişimi ("Klasörü ekle") | Mergen'in okuyup yazabileceği klasörler | Bu klasörlerde dosya işleri yedekli ve geri alınabilir yapılır | Klasörü kaldırarak | `Yerel` |
| Süren oturum | Şu an serbest çalıştığı uygulama ve kalan süre | Esc'e üç kez basmak ya da DURDUR bitirir | — | `Yerel` |

Gelişmiş: Mergen tarayıcı profili, hızlı plan (onaya gider), izin listesi tablosu, bu oturumun planları, eylem günlüğü ve kanıtlar, yerel ekran görüntüsü düğmeleri.

### Hesaplar ve bağlantılar (`/integrations`)
**Giriş:** Mergen'in kullanabileceği hesaplar. Her bağlantı ayrı onayla kurulur; bağlantıyı koparmak Mergen'in o hesaba erişimini hemen keser.

Temel:
| Ayar | Ne yapar | Açınca / değiştirince | Geri alma | Rozet |
|---|---|---|---|---|
| "Bağlan (onay gerekir)" | Hesabı Mergen'e bağlar | Mergen bu hesabı okuyabilir; yazma işleri yine onay ister | "Bağlantıyı kes" | `Onay ister` · `Buluta veri gider` |
| "Bağlantıyı dene" | Bağlantının çalıştığını sınar | Hesaba tek bir okuma isteği gider | — | `Buluta veri gider` |
| "Bağlantıyı kes" | Hesap erişimini kapatır | Mergen bu hesabı kullanamaz | Yeniden bağlanarak | `Yerel` |

Gelişmiş: izin düzeyi, veri yolu, son eşitleme, son hata, yerel yapılandırmayı geri alma.

### Ses ve konuşma (`/voice-tr`)
**Giriş:** Mergen'le sesli konuşma. Sesiniz bilgisayarda yazıya çevrilir; yanıt sesi bilgisayarda üretilir.

Temel:
| Ayar | Ne yapar | Açınca / değiştirince | Geri alma | Rozet |
|---|---|---|---|---|
| Sesli yanıt (ayarlardaki anahtar, buraya taşınır) | Mergen'in yanıtlarını sesli okur | Her yanıt seslendirilir | Kapatarak | `Yerel` |
| Konuş ("Kaydı başlat" → "Mergen'e gönder") | Sesinizi yazıya çevirip gönderir | Kayıt yalnız bu bilgisayarda işlenir | — | `Yerel` |
| "Hey Mergen" durumu | Uyandırma sözcüğünün açık olup olmadığı | Açıkken mikrofon yalnız bu sözcüğü bekler | — | `Yerel` |
| Sessiz saatler (kısa yol) | Mergen'in kendiliğinden konuşmadığı ve bildirim göndermediği saatler | Bu saatlerde planlı işler sessiz çalışır | Saatleri değiştirerek | `Yerel` |

Gelişmiş: "Bu metni seslendir" denemesi, ses motoru ve model durumu, ses paketleri.

### Mergen ne hatırlıyor (`/mind`)
**Giriş:** Mergen'in sizin hakkınızda bildikleri. Her bilgiyi düzeltebilir ya da unutturabilirsiniz; parola ve anahtar gibi gizli değerler hiç hatırlanmaz.

Temel:
| Ayar | Ne yapar | Açınca / değiştirince | Geri alma | Rozet |
|---|---|---|---|---|
| Bilinenler: "Doğru" / "Düzelt" | Bir bilgiyi onaylar ya da düzeltir | Mergen bundan sonra düzeltilmiş hâli kullanır | Yeniden düzelterek | `Yerel` |
| "Unut" | Bilgiyi aramalardan çıkarır | Mergen bunu artık kullanmaz; kayıt silinmez, işaretlenir | Geri getirilebilir | `Yerel` |
| Yeni bilgi ekle | Mergen'e bir şey öğretir | Onayınızla hafızaya girer | "Unut" | `Yerel` · `Onay ister` |

Gelişmiş: zaman çizelgesi ve "bu tarihte geçerli olanlar", karantina (dış içerikten gelenler: serbest bırak / reddet), veri sınırları, bağlam hata ayıklama, olay tablosu, saklama süresini uygulama.

### Gizlilik ve verilerim (`/privacy`)
**Giriş:** Hangi verinin bilgisayardan çıktığı, ne kadar saklandığı ve verilerinizi nasıl dışa aktaracağınız.

Temel:
| Ayar | Ne yapar | Açınca / değiştirince | Geri alma | Rozet |
|---|---|---|---|---|
| Çevrimdışı durum | Mergen'in şu an internete çıkıp çıkmadığı | Çevrimdışıyken yalnız yerel modeller ve araçlar çalışır | Her an | `Yerel` |
| Bilgisayardan çıkan veri (özet; makbuz sayfasından) | Bugün buluta ne kadar ve nereye veri gittiği | — | — | `Yerel` |
| Verilerimi dışa aktar ("Önizle" → "Dışa aktar") | Verilerinizi bir klasöre yazar | Dosya bilgisayarınızda oluşur; hiçbir yere gönderilmez | Dosyayı silerek | `Yerel` |

Gelişmiş: çalışma alanları (oluştur, etkin yap), veri politikası tablosu, sürüm yetenek manifestleri, yerel beceri paketleri (kuru çalıştır, paketle).

### Telefondan erişim (`/remote`)
**Giriş:** Mergen'e telefonunuzdan güvenli bağlantıyla ulaşın. Bağlantı yalnız sizin özel ağınızdan çalışır; internete açılmaz.

Temel:
| Ayar | Ne yapar | Açınca / değiştirince | Geri alma | Rozet |
|---|---|---|---|---|
| "Eşleştirme kodu üret" | Telefonu tanıtmak için tek kullanımlık kod verir | Kodu giren telefon oturum açabilir | Oturumu kapatarak | `Yerel` |
| Açık oturumlar / "Tüm uzak oturumları kapat" | Bağlı telefonları gösterir ve kapatır | Kapatılan cihaz yeniden kod ister | Yeniden eşleştirerek | `Yerel` |

Gelişmiş: kurulum ve geri alma komutları, ayrıntılı durum.

### Gelişmiş sayfalar (girişleri)
| Sayfa | Giriş cümlesi |
|---|---|
| Güvenlik ve denetim | Mergen'in güvenlik denetimleri: ayar değişikliği denetimi, "bu istek onay ister mi?" denemesi, kötü niyetli metin denemesi, gizli değer taraması, kanıt paketleri, saklama planı ve yedekler. Günlük kullanım için gerekmez. Kill switch ve son bulgular sayfanın en üstündedir. |
| Günlük işleyiş | Brifing, açıklamalı onaylar, iş akışı sağlığı, sorun tanısı, harcama koruması, bağlantı izin denetimi, arıza provası ve zaman makinesi. |
| Özetler ve sessiz saatler | Sabah ve gün sonu özeti, sessiz saatler, haftalık gözden geçirme, kanıt özeti ve içerik performansı. |
| Beceriler | Mergen'in becerileri: hangileri açık, hangileri yalnız taslak üretir. "Etkinleştir" önce güvenlik kapısından geçirir, sonra onayınızı ister. Gelişmiş: alışkanlık gözlemcisi, beceri derleyici. |
| Beceri atölyesi | Yeni beceri taslağı isteme (onaylı) ve dışarıdan gelen becerileri karantinada inceleme. |
| Otomatikleştirilebilecek işler | Mergen'in tekrar eden işlerinizden çıkardığı otomasyon önerileri. Hiçbiri kendiliğinden başlamaz. |
| Geliştirici araçları | Yayın hazırlığı kapısı, depo koruyucu, bağımlılıklar, araç tanısı, hazır çözüm adımları. |
| Mergen neler yapabiliyor | Mergen'in bütün yeteneklerinin ve şu anki durumlarının listesi (salt-okunur). |
| Ses paketleri | Dillere göre ses paketlerinin değerlendirmesi (salt-okunur). |
| Kurulum sihirbazı | İlk kurulum adımlarını yeniden açar: ad, dil, çalışma saatleri, model ve anahtarlar. |

### Güvenlik ve denetim: üstte kalanlar
| Ayar | Ne yapar | Açınca / değiştirince | Geri alma | Rozet |
|---|---|---|---|---|
| Kill switch (her sayfada görünür) | Mergen'in bütün eylemlerini hemen durdurur | Süren işler, oturumlar ve render durur | Yeniden açarak | `Yerel` |
| Son güvenlik bulguları | Son uyarılar, sade dille | — | — | `Yerel` |
| Yedekler | Veritabanı yedekleri ve doğrulama durumu | — | — | `Yerel` |
