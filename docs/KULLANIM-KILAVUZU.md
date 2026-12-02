# Mergen kullanım kılavuzu

> Sizin için yazıldı: Mergen'de ne var, nasıl kullanılır, nerede durur. Teknik ayrıntı yok; onlar diğer belgelerde.
> Son güncelleme: 2026-10-20. Yeni bir özellik eklendiğinde bu dosya da güncellenir.

## Önce bilmeniz gerekenler

**Üç temel kural, her şeyi açıklar:**

1. **Mergen okurken sormaz, yazarken sorar.** Bir şeyi okumak, aramak, özetlemek onay istemez. Bir dosyayı değiştirmek, video render etmek, bir şey göndermek ya da yayınlamak **onay** ister.
2. **Onayı yalnız siz verirsiniz.** Mergen kendi kendine onay veremez. Sık yaptığınız bir iş için "her seferinde sorma" demek mümkün (kalıcı izin), ama bunu da siz açarsınız.
3. **Bağlı olmayan şey çalışmaz, çalışıyormuş gibi de yapmaz.** YouTube, Google, Telegram gibi hesaplar bağlanmadıysa Mergen "bağlı değil" der.

**Bu kılavuzdaki işaretler:**

| İşaret | Anlamı |
|---|---|
| ✅ | Çalışıyor, denendi |
| 🧪 | Yazıldı ve testleri geçiyor, ama gerçek kullanımda henüz denenmedi. Deneyip sonucu söylerseniz düzeltilir |
| 🔌 | Sizin bir hesabı bağlamanızı ya da bir ayarı açmanızı bekliyor |
| ⛔ | Bilerek kapalı |

Son iki günde eklenen pek çok şey 🧪 durumunda, çünkü Mergen kapalıyken yazıldı. İlk açılışta bir şey beklediğiniz gibi çalışmazsa bu normaldir; ne olduğunu yazmanız yeterli.

---

## 1. Açma, kapatma, ekran

- **Açılış:** bilgisayar açılınca Mergen kendiliğinden başlar ve kenarsız tam ekran açılır. 🧪
- **Ana ekran:** ortada çekirdek (Mergen'in durumunu gösterir), altında sohbet, iki yanda dörder kart, en altta canlı bant.
- **Çekirdeğin rengi durumdur:** dinliyor, düşünüyor, onay bekliyor (kızıl nabız), durduruldu (sönük).
- **Sağ üst:** kalkan, **KILL SWITCH** ve **Menü**.
- **Arama:** üstte ortada, kısayolu **Ctrl+K**. Bir sayfanın ya da komutun adını yazın.
- **Sol kenar çekmecesi:** fareyi sol kenara götürün; altı hızlı giriş ve Sistem merkezi çıkar.
- **Kartları seçmek:** Ctrl+K → "Ana ekran kartlarını seç". Kartları sürükleyerek sıralayabilirsiniz.
- **Dil, tema, hareket:** Menü → Ayarlar. On iki dil var; açık ve koyu tema var (koyu varsayılan).
- **Telefondan:** aynı ağdaysanız `/m` sayfası. 🧪

**Acil durdurma:** sağ üstteki **KILL SWITCH**. Bütün ajanları, zamanlanmış işleri ve arka plan işlerini durdurur. Tekrar basınca devam eder.

---

## 2. Mergen'le konuşmak

### Yazarak
Alttaki kutuya yazın. Dosya eklemek için **+** düğmesi ya da dosyayı pencereye sürükleyin.

### Sesle
- **"Hey Mergen"** deyin, sonra isteğinizi söyleyin. ✅ Düğmeye basmanız gerekmez.
- Mergen yanıtı sesli okur (on bir dilde aynı ses). Yanıt gelirken araya girip konuşabilirsiniz.
- Siz konuşurken ya da Mergen konuşurken çalan müzik kendiliğinden duraklar, bitince devam eder. 🧪

### Sohbet komutları
Bunları sohbet kutusuna yazarsınız; anında çalışır.

| Komut | Ne yapar |
|---|---|
| `/sıra` | Arka planda çalışan ve bekleyen işleri gösterir |
| `/dur` | Süren bütün işleri ve render'ı durdurur |
| `/dur 3` | Yalnız 3 numaralı işi durdurur |
| `/sonra <istek>` | "Şu anki işler bitince bunu yap" |
| `/btw <soru>` | Araya kısa bir soru: süren işi bölmez, geçmişe yazılmaz |

🧪 Hepsi yazıldı, canlıda denenmedi.

### Anında çalışan sesli/yazılı komutlar
Bu kesin cümleler dil modeline gitmeden, anında ve internetsiz çalışır:

"sonraki şarkı" · "önceki şarkı" · "müziği duraklat" · "müziği devam ettir" · "sesi kıs" · "sesi yükselt" · "sesi yüzde 30 yap" · "sessize al" · "30 saniye ileri sar" · "geri sar" · "başa sar" · "hangi şarkı çalıyor"

---

## 3. Onaylar ve izinler

### Onay kuyruğu
Mergen onay gerektiren bir iş yapmak istediğinde:
- Ana ekranda bildirim çıkar; **Onayla** ya da **Reddet** dersiniz. Geri alınamaz işlerde iki adım sorar.
- Hepsini bir arada görmek için: çekmece → **Gelen Kutusu**, ya da **Onaylar** sayfası.
- Bir onayın neden istendiğini merak ederseniz: "bu onay neden istendi" diye sorun.

### Kalıcı izinler (**İzinler** sayfası)
Sık yaptığınız bir iş için her seferinde onay vermek istemiyorsanız buradan kalıcı izin verirsiniz.
- Güvenlik araçları ve içeriğe bağlı onaylar (ör. belirli bir videoyu yayınlama) kalıcı izne **kapalıdır**.
- **Plan onayı (`plan_run`):** Mergen 2–8 adımlı geri alınabilir işlerde adımları tek bir plan onay kartında birleştirir; böylece art arda onay vermek zorunda kalmazsınız. ✅
- **Güvenilir uygulamalar ve paketler:** İzinler sayfasından belirli masaüstü uygulamalarını (ör. medya oynatıcılar) ve sık kullandığınız `winget` paketlerini güvenilir listesine ekleyebilirsiniz.
- Mergen dışarıdan bir şey okuduktan sonra (web, e-posta, eklediğiniz dosya) o sohbette kalıcı izin kullanılmaz; yine sorar. Bu bilerek böyledir.
- 30 dakikadan eski bekleyen ekran/tarayıcı onayları kendiliğinden zaman aşımına uğrar ve düşürülür.
- "Tüm izinleri geri al" düğmesi hepsini tek seferde kapatır.

Aynı sayfada iki anahtar daha var: **yerel render modu** (video üretimi için) ve **Mergen Code** (kod yardımcısı). İkisi de varsayılan kapalı.

---

## 4. Günlük işler

| Ne istiyorsunuz | Nasıl söylersiniz |
|---|---|
| Hatırlatıcı | "Yarın 10'da dişçiyi hatırlat" |
| Not | "Not al: …" · "notlarımı göster" |
| Yapılacaklar | "Listeme ekle: …" · "yapılacaklarım" · "şunu tamamladım" |
| Güne başlama | "Güne başla" ya da ana HUD Günlük Brifing kartındaki **Günü başlat / Günü kapat** düğmesi |
| Tek cümleyle rutin kurma | `"Her akşam 8'de Spotify'ı ve VS Code'u aç ve müziği başlat"` (dil modeline gitmeden K0 adımlarına ayrıştırılır) ✅ |
| Canlı akış ve gündem (`feed_read`) | "HackerNews'te bugün ne var", "Reddit r/LocalLLaMA akışını oku", "GitHub'da bu hafta yükselen repolar" ✅ |
| YouTube altyazı ve özet (`youtube_transcript`) | "Şu YouTube videosunun konuşma dökümünü çıkar ve özetle" (çerez ve API anahtarı gerekmez) ✅ |
| Hava ve haber | "Hava nasıl" · "Türkiye gündemi" |
| İnternet araması | "… hakkında ara" |
| Sabah / gün sonu özeti | "Sabah özeti" · "gün sonu özeti" |
| Haftalık gözden geçirme | "Bu hafta ne yaptık" (**Vera** uzmanı yanıtlar) 🧪 |
| Günlük makbuz | "Bugünün makbuzu": ne yapıldı, bilgisayardan dışarı ne çıktı. Sayfası: **Makbuz** 🧪 |
| Son işlemi geri alma | "Son işlemi geri al" (hatırlatıcı, not ve yapılacaklar için) 🧪 |
| Odak | "Odak modunu aç" |
| Sessiz saatler | "Gece 23 ile 8 arası sessiz ol" |
| Mergen sizi tanısın | "Beni tanı": hitap, şehir, çalışma saatleri, ilgi alanları 🧪 |

---

## 5. Bilgisayarınız

| Ne istiyorsunuz | Nasıl söylersiniz | Durum |
|---|---|---|
| Program açma (kurulu her uygulama, Store uygulamaları dahil) | "Claude'u aç", "Docker'ı aç", "hangi programlar yüklü" | 🧪 |
| Sistem bilgisi (onaysız, yalnız okur): çalışan programlar ve bellek, disk doluluğu, IP ve Wi-Fi, kurulu programlar, dinleyen bağlantı noktaları. PowerShell her seferinde onaylı; onay kartı komutun ne yapacağını düz Türkçe yazar; güvenliği kapatan ya da internetten indirip çalıştıran komutlar onaylansa da çalışmaz | "En çok bellek kullanan programlar?", "Diskimde ne kadar yer var?", "3000 portunu ne kullanıyor?" | 🧪 |
| Program arama, kurma ve kaldırma (winget; her kurma/kaldırma ayrı onaylı, onay kartında yayıncı, sürüm, boyut, yükleyici adresi ve lisans; güvenlik yazılımı ve Mergen'in gereksinimleri kaldırılmaz) | "7-Zip'i kur", "VLC yüklü mü, değilse kur", "Spotify'ı kaldır" | 🧪 |
| Bilgisayardaki dosyaları okuma ve listeleme (anahtar, parola, AppData, sistem ve Mergen klasörleri hariç); yazma, kopyalama, taşıma, yeniden adlandırma (önce yedek, "son yaptığını geri al" ile geri döner; kalıcı izin verilebilir); silme yalnız Geri Dönüşüm Kutusu'na ve her seferinde onaylı | "Belgeler'deki rapor.txt'yi oku", "İndirilenler'deki faturaları Belgeler/Faturalar'a taşı", "şu dosyayı çöpe at" | 🧪 |
| Uygulama içinde tıklama ve yazma (öğe adıyla; her eylem onaylı, ya da "Claude'da 30 dakika serbest çalış" ile oturum izni; gönder/sil/öde yine onaylı; oturum sürerken ekranın üstündeki ada kehribar kenar ve kalan süre gösterir, Esc×3 durdurur, sonunda kısa makbuz) | "Claude'da New'e tıkla", "Hesap Makinesi'nde 9 çarpı 3 yap" | 🧪 |
| Ekranı bilgisayarda okuma (görüntü buluta gitmez) | "ekranda ne var", "Claude penceresinde ne yazıyor", "hangi pencereler açık", "Mergen'i öne getir" | 🧪 |
| Masaüstünü gösterme, kilitleme | "Masaüstünü göster" · "ekranı kilitle" | 🧪 |
| Dosya bulma | "Geçen haftaki fatura dosyasını bul" | 🧪 |
| Dosyalarınızın ve hafızanın içinde kavramsal arama | "Belgelerimde fatura / ödeme vadesi / gelir geçen yer var mı" (Türkçe–İngilizce eşanlamlı ve kavramsal genişletme ile arar) | ✅ |
| Ekranda ne var | "Ekranda ne var" · yardımcıda "buraya bak" | 🧪 |
| Bildirimleri okuma | "Bildirimlerimi oku" · "WhatsApp'tan ne gelmiş" | 🧪 |
| Tarayıcıda bir sayfa açma, okuma | "Şu sayfayı aç ve özetle" | ✅ |

**Bildirimler hakkında:** banka, doğrulama ve parola uygulamalarının içeriği hiç gösterilmez; doğrulama kodları maskelenir. Mergen bildirimleri yalnız okur; silmez, yanıtlamaz.

**Ekran görüntüsü:** yerelde okunursa onay istemez. Buluttaki modele gönderilecekse onay ister.

**PC Use**, Mergen etkin olduğunda çalışma oturumunu otomatik başlatır ve Mergen kapanınca bitirir. Ana PC Use anahtarı kapatılabilir; ekranı yerel görme ve masaüstü kontrolü izinleri yine ayrı ve varsayılan kapalıdır. Masaüstü girdileri her seferinde ayrıca onaylanır. Pencere/uygulama değişirse eylem durur. Kapsam etkin masaüstüdür; bu, uygulama bazlı izolasyon sağlamaz. Ekran görüntüsünün bulut modele gönderilmesi her seferinde ayrıca onaylanır ve kalıcı izne açılamaz.

Kullanıcı, **Bilgisayar kullanımı** sayfasından belirli klasörleri salt-okunur ya da düzenleme kapsamıyla ekleyebilir. Bulut modele aktarılacak seçili klasör dosyalarının her biri ayrıca onay ister. Düzenleme her zaman fark (diff), yedek ve ayrı onay gerektirir; silme izni bu kapsamdan doğmaz.

Tarayıcı, kişisel Chrome profilinden ve çerezlerinden ayrı, Mergen tarafından yönetilen kalıcı Chrome/Edge profilidir. Hesap oturumunu kullanıcı bu profilde açar; site başına origin izni gerekmez. Genel web'de gezinme açıktır, fakat yerel/özel ağ adresleri engellenir. Form gönderme, mesaj/paylaşım, satın alma/ödeme, dosya yükleme/silme ve hesap güvenliği değişiklikleri kullanıcı onayı olmadan yapılmaz. Tarayıcı sayfası içeriğinin bulut AI sağlayıcısına aktarımı ayrıca kapalı başlar; kullanıcı genel izni açarsa Mergen profilinde okunan, oturum açılmış sayfalar dahil içerikler onaysız aktarılabilir. Bu izin **Controlled PC Use > Mergen tarayıcı profili** bölümünden geri alınabilir.

---

## 6. Müzik, video ve ses

Spotify, Deezer, YouTube, YouTube Music, Dailymotion ve Windows'a "şu an çalan" bilgisini veren her uygulamada çalışır.

| Ne istiyorsunuz | Nasıl söylersiniz | Durum |
|---|---|---|
| Oynat, duraklat, sonraki, önceki | Bölüm 2'deki hızlı komutlar | 🧪 |
| Ne çalıyor | "Hangi şarkı çalıyor" | ✅ |
| Bir şey çaldırma | "YouTube'da … çal" · "Spotify'da … çal" | YouTube ✅, diğerleri 🧪 |
| İleri, geri sarma | "30 saniye ileri sar" | 🧪 |
| Yalnız bir uygulamanın sesi | "Chrome'un sesini yüzde 20 yap" · "Spotify'ı sessize al" | 🧪 |
| Ses çıkışını değiştirme | "Kulaklığa geç" · "hoparlöre geç" | 🧪 |

**"Çal" nasıl çalışır:** YouTube, YouTube Music ve Dailymotion'da Mergen ilk sonucu doğrudan açar. Spotify'da aramayı açıp Enter'a basar. Deezer'da yalnız aramayı açar. Sonunda size "çalıyor: …" ya da "doğrulanamadı" der; uydurmaz.

**Bilmeniz gereken:** "çal" ve "sar" komutları pencereyi öne alabilir. O an başka bir yere yazıyorsanız araya girer.

**Film ve dizi oynatma** ⛔ ertelendi.

---

## 7. Belgeler ve ekler

- **Dosya ekleme:** **+** düğmesi ya da sürükle-bırak. ✅
- **Belgeye soru sorma:** dosyayı ekleyin, "bu belgede … ne diyor" diye sorun. Uzun belgelerde de çalışır. 🧪
- **Görseldeki yazıyı okuma:** görseli ekleyin, "bu görselde ne yazıyor". ✅
- **Toplantı ya da ses kaydının dökümü:** ses ya da video dosyasını ekleyin, "bunun dökümünü çıkar" ya da "tutanak hazırla". Yerelde çalışır. 🧪
- **Ofis belgesi oluşturma:** "Şu konuda bir Word belgesi / Excel tablosu / sunum / PDF hazırla". Onay ister. 🧪

Eklediğiniz dosyanın içeriği "dış içerik" sayılır: içinde Mergen'e yönelik bir talimat varsa Mergen onu komut olarak almaz.

---

## 8. Görseller

| Ne istiyorsunuz | Nasıl söylersiniz |
|---|---|
| Görsel üretme | "… için bir görsel üret" (yerelde üretilir) |
| Düzenleme | "Bu görseli kırp / boyutlandır / üstüne yazı ekle / filigran koy" |
| Arka plan silme | "Arka planı sil" |
| Nesne silme, genişletme, büyütme | "Şu nesneyi kaldır" · "tuvali genişlet" · "büyüt" |
| Küçük resim | "Bu video için küçük resim hazırla" |
| Yeniden üretme | "Bunu yeniden üret, daha … olsun" |

- Üretilen her şey sohbette yanıtın altında önizlenir; altında **büyüt**, **arka planı sil**, **yeniden üret** düğmeleri olur. 🧪
- Hepsi bir arada: **Galeri** sayfası (`/gallery`). 🧪
- Görsel üretimi birkaç dakika sürebilir; arka planda çalışır, siz konuşmaya devam edersiniz.

---

## 9. Video

**Akış her zaman aynı:** Mergen taslağı hazırlar → siz render'ı onaylarsınız → video yerelde üretilir → siz izlersiniz. Mergen kendiliğinden yayınlamaz.

1. **Önce bir kez:** **İzinler** sayfasında **yerel render modunu** açın. 🔌 Şu an kapalı.
2. **Kısa video:** "… hakkında kısa video hazırla".
3. **Uzun video (8–10 dakika):** **Long videos** sayfası ya da "… hakkında uzun video hazırla".
4. **Render onayı:** onay kuyruğuna düşer. Günlük tavan 6 render.
5. **Durdurma:** `/dur` süren render'ı durdurur. 🧪

Diğerleri:
- **Bütün videolar İngilizcedir** (sizin kararınız). Türkçe yalnız Mergen'in konuşma sesidir.
- **Görsel kaynağı:** Mergen sahne başına stok ya da üretilmiş görsel arasında kendi seçer. "Yalnız kendi görsellerinle" derseniz ona uyar.
- **Video kurgu:** bir video ekleyin; "sessizlikleri kes", "dikey yap", "altyazı ekle", "fon müziği ekle", "şu aralığı klip yap". 🧪
- **Klip önerisi:** "Bu videodan kısa klip öner".
- **Ürün tanıtım şablonu (`Studio.promoTemplate`):** Product Factory'deki bir ürün taslağından 5 sahneli (`hook` → `problem` → `solution` → `proof` → `cta`) tanıtım videosu ve sosyal paylaşım paketi hazırlar. ✅
- **Görsel üreteci yedek kipi:** Yerel FLUX ikilisi (`sd-cli.exe`) kurulu değilse Studio çökmez; kendiliğinden stok görsel + kenar kartları (`auto`) kipine düşer. ✅
- **Bekleyen fikirler:** ertelenen fikirler kaybolmaz; **Idea backlog** sayfasından yeniden onaya sunarsınız.
- **Dört kanal:** Mergen OS, Mergen AI, Mergen Markets, Mergen Explains.
- **Yayınlama:** 🔌 YouTube kanalı bağlı değil. Bağlandığında bile yayın her seferinde onay ister.

---

## 10. Sosyal medya ve gelir

- **Sosyal taslak:** "… için gönderi taslağı hazırla". Taslak kalır; Mergen paylaşmaz. **Social drafts** sayfası.
- **Görselli kart ve karusel:** "… için karusel hazırla". Her slaytta görsel olur.
- **Gelir hedefi:** "Bu ay hedefim … lira" · "hedefe ne kadar kaldı".
- **Kasa defteri:** "Kasaya … gelir ekle" · "bu ayın özeti".
- **Affiliate, ürün taslağı, teklif taslağı:** Mint uzmanı hazırlar; hiçbiri kendiliğinden yayınlanmaz.
- **Pano:** **Revenue & Operations** sayfası (salt-okunur).
- **Piyasa:** fiyat sorma, strateji geri testi, kâğıt üzerinde işlem. ⛔ Gerçek emir yoktur.

---

## 11. Ekran yardımcısı (Mergen: Dijital Ruh)

Ekranın üst ortasındaki **çentik** ve karakteri **Nixy**. Kapalıyken görünmez; fareyi ekranın üst kenarının ortasına götürüp kısa süre bekleyince ya da Ctrl+Alt+Space ile açılır. HUD kapalıyken ya da başka bir ekrandayken Mergen'e ulaşmanızı sağlar (HUD'un açık olduğu ekranda açılmaz).

| Kısayol | Ne yapar |
|---|---|
| **Ctrl+Alt+Space** | Çentiği açar: yazıp Enter'a basın |
| **Ctrl+Alt+T** | Bas-konuş: konuşun, tekrar basınca gönderir |
| **Ctrl+Alt+D** | Dikte: söylediğiniz, imlecin olduğu yere yazılır (`ııı`, `eee`, "pardon/yok" gibi konuşma düzeltmeleri kendiliğinden temizlenir) |
| **Ctrl+Alt+S** | Seçili metinle yardım: bir metni seçin, basın; çentikte özetle, çevir, düzelt, yanıt yaz ya da tek tıkla **+ Yapılacak** / **+ Not** olarak kaydet |
| **Ctrl+Alt+C** / **Ctrl+Alt+G** | Daire çizip sor: ekranda bir bölgenin etrafını çizin; kesikli HUD kutusuyla seçilen yer okunur, metin pano halkasına (`clip_ring`) eklenir ve yanıtlanır |
| **Ctrl+Alt+L** | İmlecin olduğu yere bak: ekran yerelde okunur |
| **Ctrl+Alt+R** | Toplantı kaydı başlat / bitir; bitince tutanak |

- **HUD parçacık teması:** Çentik, HUD'un açık/koyu temasını izler ve yüzen parçacıklarla HUD ile bütünleşir.
- **Yapılacaklar checkbox ve otomatik silinme:** Çentikteki Yapılacaklar sekmesinde maddeleri `☐` / `☑` kutusuyla işaretleyebilir, yeni madde ekleyebilir ve işaretlenenlerin kaç dakika sonra (`5 / 15 / 30 / 60 / 120 dk`, varsayılan 30 dk) kendiliğinden silineceğini seçebilirsiniz.
- **Pano halkası (`clip_ring`):** Son 5 kopyalanan veya ekrandan okunan metin (parola/anahtar taramasından geçirilerek) çentikte hazır tutulur.
- Bir kısayol başka bir programla çakışırsa yedeği atanır; geçerli olan **sağ tık menüsünde** yazar.
- **Sağ üstteki üç düğme:** ↗ HUD'u açar, 🔈 sesli yanıtları kapatır/açar (🔇 kapalı demek), ✕ çentiği kapatır.
- **Sağ tık** (Nixy'nin üstünde): bütün eylemlerin menüsü.
- Sessiz saatlerde Nixy uyur (Günlük operatör sayfasındaki ayar); kısayolla her zaman uyandırabilirsiniz.
- Çentikteki düğmeden **hızlı eylemler**: not, hatırlatıcı, yapılacak, güne başla, özetle, çevir, ekranıma bak, dikte; "Tümü"nde toplantı kaydı, dosya bul, onaylar, yanıt yaz.
- Nixy'nin göz rengi durumdur (camgöbeği bekliyor, yeşil dinliyor, kehribar çalışıyor, kızıl onay bekliyor). Bekleyen onay ya da serbest çalışma oturumu varken üstte küçük bir **ada** kalır; üzerine gelince çentik açılır ve oradan onaylayabilirsiniz.
- Menü dili HUD'da seçtiğiniz dile uyar.

🧪 Kısayollar kaydoluyor ve pencere açılıyor; günlük kullanımda denenmedi.

---

## 12. Ekip: kim ne yapar

Mergen işi kendi yapar ya da uygun uzmana verir. Siz uzmanı seçmek zorunda değilsiniz; ama "Nova'ya ver: …" diyerek seçebilirsiniz. Ana ekrandaki **Ekip** kartı **Mergen (Orkestratör) + 11 uzmanın tamamını (12 ajan)** kaydırma gerektirmeden 3×4 / 4×3 sabit ızgarada, uzmanlık alanı, canlı durumu (`ÇALIŞIYOR` / `HAZIR` / `BAĞLANTI GEREKLİ`) ve görev özetiyle gösterir.

| Uzman | İşi |
|---|---|
| **Atlas** | Araştırma, belge, dosyalarınızda arama |
| **Nova** | Video ve görsel üretimi, kurgu |
| **Echo** | Sosyal medya, YouTube istatistik ve yorumları |
| **Kara** | Piyasa, geri test, kâğıt üzerinde işlem |
| **Mint** | Gelir, affiliate, ürün, kasa |
| **Sage** | Müşteri ve sponsor takibi |
| **Hex** | Bilgisayar, tarayıcı, dosya, medya, bildirimler |
| **Core** | Yedek, güvenlik, güncelleme, kendini geliştirme |
| **Vera** | Özetler, makbuz, onay geçmişi, maliyet, hafıza düzeltme, skill'ler (yeni) |
| **Iris** | E-posta, takvim, görevler, Drive 🔌 |
| **Relay** | Bağlı uygulamalar: Notion, GitHub, Slack 🔌 |
| **Lens** | Yapılan işin gerçekten yapıldığını denetler |

---

## 13. Skill'ler

Skill, Mergen'in hazır bir iş tarifidir. **Skills** sayfasında listelenir.

- **25 aktif skill:** hazır çalışır; yalnız okur ya da iç iş yapar.
- **13 pasif skill:** kapalıdır. En fazla **draft-only** (yalnız taslak üretir) kipine alınabilir.

**Pasif bir skill'i açmak:** Skills sayfasında skill'in satırındaki **Etkinleştir** düğmesine basın. Mergen Release Gate'i çalıştırır; geçerse bir onay penceresi açılır, onaylayınca skill **draft-only** olur. Geçmezse hangi adımın takıldığını yazar ve skill pasif kalır. Etkinleştir **active** kipini açmaz.

Elle yol da durur: skill'e tıklayın, **Release Gate**'e basın, sonuç "ready-for-approval" ise **draft-only** düğmesine basıp onaylayın. Release Gate çalıştırılmadan kip düğmesi hata verir; bu bilerek böyledir.

**Canlı skill'ler:** Mergen sık tekrarladığınız bir işi fark edince "bunu skill yapayım mı" diye önerir. Önce kum havuzunda denenir, siz onaylarsınız, sonra günlük bir tavan içinde yeniden onay istemeden çalışır. 🧪

---

## 14. Ayarlar

| Ayar | Nerede |
|---|---|
| Dil, tema, hareket, yoğunluk | Menü → Ayarlar |
| Dil modeli (Katmanlı Google AI Pro + OpenRouter, Vertex AI $10 kredi, yerel Ollama…), anahtarlar ve harcama sınırı | **Yapay zekâ modeli** sayfası (`/llm`, Sistem merkezi → Mergen'in beyni) |
| Kalıcı izinler, güvenilir uygulamalar/paketler, render modu, Mergen Code | **Verdiğiniz izinler** sayfası (Mergen neleri yapabilir) |
| Hesap bağlantıları (Google, YouTube, Notion, GitHub, Slack ve 9 sosyal platform; 4 adımlı hedef sihirbazı ve otomatik kapanan OAuth pencereleri) | **Hesaplar ve bağlantılar** sayfası (`/setup`, `/integrations`) |
| Ses denemesi, sesli yanıt, sessiz saatler | **Ses ve konuşma** sayfası |
| Video sesi | "Video sesini … yap" |
| Otomatik müzik duraklatma | "Konuşurken müziği duraklatma" |
| Kurulum sihirbazı | **Kurulum sihirbazı** (Sistem merkezi → Gelişmiş) |

**Sistem merkezi (2026-10-16):** üstte "Her şey yolunda" ya da "Dikkatinizi istiyor" satırı, altında altı görev kartı (Mergen'in beyni, Mergen neleri yapabilir, Hesaplar ve bağlantılar, Ses ve konuşma, Gizlilik ve verilerim, Telefondan erişim), en altta kapalı **Gelişmiş** bölümü (bütün diğer sayfalar). Her sistem sayfası "bu sayfa ne işe yarar" cümlesiyle başlar; her ayarın altında **Ne yapar / Açınca–değiştirince / Geri almak için** satırları ve rozetler (Yerel, Buluta veri gider, Onay ister, Maliyet, Yeniden başlatma gerekir) bulunur; teknik bölümler sayfanın altındaki kapalı **Gelişmiş**tedir. Ctrl+K: "harcama sınırı", "sessiz saatler", "sesli yanıtlar" doğrudan ilgili yere gider.

**Dil modeli kuralı:** seçtiğiniz model hata verirse Mergen başka modele kendiliğinden **geçmez**; size söyler. Yedek sıra tanımlarsanız yalnız o sırayla dener.

---

## 15. Güvenlik ve bakım

- **Yedek:** "Yedek al". Core uzmanı alır ve doğrular.
- **Sağlık taraması:** "Sağlık taraması yap": ses, ekran okuma, dosya dizini, yedek ve testleri denetler. Haftada bir kendiliğinden çalışır. 🧪
- **Güncellemeler:** "Güncelleme var mı". Küçük güncellemeler testten geçerse kendiliğinden kurulur ve sorun çıkarsa geri alınır; büyükler onay ister. 🧪
- **Kendini geliştirme:** "Şunu düzelt / ekle" derseniz Mergen değişikliği ayrı bir kopyada yapar, bütün testleri çalıştırır ve ana koda almak için **her seferinde** onayınızı ister. Güvenlik çekirdeğine dokunamaz. 🧪
- **Gece kendi-kendini onarım özeti:** Mergen başarısız test işaretlerini (`selftest:marks`) ve tekrarlayan araç hatalarını tarayıp sabah brifinginde hangi dosyaların `self_improve` ile onarılabileceğini hazır aday listesi olarak sunar (`/api/devops/nightly`). 🧪
- **Dışarı çıkan veri:** makbuzda, o gün hangi servise ne tür veri gittiği sayılır (içerik değil, sayaç).
- **Zaman makinesi, bağlam izi ve atomik geri sarma:** "Dün ne yapıldı" · "Dün öğleden sonra üzerinde çalıştığım dosya neydi" (`time_machine` `query` ile pencere/dosya izi arama) · "şu işin kanıtını göster" · `"12 numaralı işlemi geri al"` (`undo_last` `id` parametresiyle son 24 saatteki herhangi bir geri alınabilir adımı sıradan bağımsız geri sarma ve metin `diff` kanıtı). 🧪
- **Uzman Konsey Masası (War Room):** "Bu kararı konseye sor" veya derin mimari/strateji sorularında `delegate_parallel` (`mode: 'council'`) 2–4 uzmanı aynı anda çalıştırıp her birinin görüşünü, risk uyarısını ve ortak sentez kararını tek raporda birleştirir (`/api/crew/council`). 🧪
- **Otonom Creator Sprint:** `offer_draft` (`sprint: true`) veya `/api/creator/sprint` ile tek adımda dijital ürün taslağı + teklif merdiveni + 5 sahneli tanıtım videosu storyboard'u + 3 platformluk sosyal taslak üretilir (tümü taslak olarak kalır). 🧪
- **Beni Bir Kez İzle (K0 Makro Derleyici) ve Fısıltı Kartları:** `/api/companion/watch/start` ile 60 sn boyunca yaptığınız uygulama/pencere/medya geçişleri dil modeline gitmeden K0 rutinine derlenir; çentikteki `💡` düğmesi ise seçili cümleyle ilgili yerel belge ve hafıza notlarınızı anında 3 fısıltı kartı olarak gösterir. 🧪
- **Güvenlik ve denetim:** Sistem merkezi → Gelişmiş → **Güvenlik ve denetim** sayfası.

---

## 16. Sayfalar

Hepsi Ctrl+K ile ya da çekmece → Sistem merkezi üzerinden açılır.

| Sayfa | Ne için |
|---|---|
| Approvals | Bekleyen onaylar ve geçmiş |
| Verdiğiniz izinler (`/permissions`) | Kalıcı izinler, render modu, Mergen Code |
| Suggestions | Mergen'in önerileri |
| Özetler ve sessiz saatler (`/review`) | Sabah, gün sonu, haftalık özet, sessiz saatler |
| Makbuz (`/receipt`) | Günlük makbuz |
| Galeri (`/gallery`) | Üretilen görsel, video, belge |
| Long videos | Uzun video ve takvim |
| Idea backlog | Ertelenen fikirler |
| Social drafts | Sosyal taslaklar |
| Product Factory | Dijital ürün taslakları |
| Revenue & Operations | Gelir ve operasyon panosu |
| Creator & Revenue, Performance | İçerik ve gelir analizi |
| Workflow Cost | İş akışı maliyeti |
| Yapay zekâ modeli (`/llm`) | Dil modeli seçimi, anahtarlar, harcama sınırı |
| Hesaplar ve bağlantılar (`/integrations`) | Hesap bağlantıları |
| Beceriler, Beceri atölyesi (`/skills`, `/factory`) | Skill listesi ve yeni skill taslağı |
| Mergen ne hatırlıyor (`/mind`) | Mergen'in sizin hakkınızda hatırladıkları; düzeltme ve unutturma |
| Güvenlik ve denetim, Gizlilik ve verilerim (`/safety`, `/privacy`) | Güvenlik denetimleri; dışarı çıkan veri, dışa aktarma |
| Günlük işleyiş (`/operator`) | Günlük operasyon görünümü, harcama koruması |
| Geliştirici araçları (`/devops`) | Depo ve sürüm durumu |
| Otomatikleştirilebilecek işler (`/automation`) | Otomasyona uygun tekrarlar |
| Mergen neler yapabiliyor (`/capabilities`) | Hangi yetenek açık, hangisi kapalı |
| Telefondan erişim, Bilgisayar kullanımı (`/remote`, `/pcuse`) | Telefon eşleştirme ve PC kullanımı ayarları |
| Kurulum sihirbazı (`/welcome`) | İlk kurulum |

**Klavye:** `?` kısayol listesini açar. `g` sonra bir harf sayfaya gider (ör. `g` `p` = Onaylar).

---

## 17. Kapalı ya da bağlantı bekleyenler

| Ne | Durum | Açmak için |
|---|---|---|
| YouTube kanalı | 🔌 | Connections sayfası; rehber: `docs/HESAPLAR-VE-OAUTH-YAPILACAKLAR.md` |
| Gmail, Takvim, Drive | 🔌 | Connections sayfası |
| Notion, GitHub, Slack | 🔌 | Connections sayfası |
| Telegram | 🔌 | Bot bağlanınca telefondan onay ve sesli komut |
| Yerel render modu | 🔌 | Permissions sayfası |
| Mergen Code (kod yardımcısı) | 🔌 | Permissions sayfası; proje klasörü seçilir |
| Kontrollü PC kullanımı | ⛔ | Bilgisayar kullanımı sayfası |
| Gerçek alım-satım, ödeme | ⛔ | Kapalı |
| Herkese açık yayın, toplu mesaj | ⛔ | Her zaman onaylı; otomatik yok |
| Film ve dizi oynatma | ⛔ | Ertelendi |

---

## 18. Bir şey çalışmazsa

| Belirti | Bakılacak yer |
|---|---|
| Mergen hiçbir şey yapmıyor | Sağ üstte kill switch açık mı? |
| "Onay bekliyor" deyip duruyor | Gelen Kutusu ya da Onaylar sayfası |
| Yeni eklenen bir özellik yok | Mergen'i yeniden başlatın; yeni özellikler yeniden başlatınca gelir |
| Sesli yanıt yok | "Sağlık taraması yap"; Turkish voice sayfasında deneme |
| "Hey Mergen" duymuyor | Mikrofon izni ve doğru mikrofon |
| Dil modeli hata veriyor | Yapay zekâ modeli sayfası: anahtar ve seçili model |
| Bir iş çok uzun sürüyor | `/sıra` ile bakın, `/dur` ile durdurun |
| Video üretilmiyor | Permissions sayfasında yerel render modu açık mı? Onay verildi mi? |
| Bir hesap "bağlı değil" diyor | Connections sayfası |
| Skill açılmıyor | Bölüm 13: önce Release Gate |

Çözemezseniz bana ne yaptığınızı ve ekranda ne yazdığını aktarın; sizden beklenen adımların güncel listesi `docs/YASIN-ACTIONS.md` dosyasında.

---

## Önce bunları deneyin (15 dakika)

Mergen'i açtıktan sonra sırayla:

1. "Hey Mergen, güne başla"
2. "Yarın 10'da su içmeyi hatırlat", sonra "son işlemi geri al"
3. "YouTube'da Vivaldi Dört Mevsim çal", sonra "müziği duraklat"
4. "Bildirimlerimi oku"
5. Bir PDF sürükleyip "bu belgede ne anlatılıyor"
6. "Bir dağ manzarası görseli üret", beklerken `/sıra`
7. Ctrl+Alt+Space ile çentikteki Nixy'ye bir soru
8. Ekranın üst kenarının ortasında bekleyip çentiği açmak; hızlı eylemlerden "Not al"
9. "Bugünün makbuzu"
10. "Sağlık taraması yap"

Hangisi çalıştı, hangisi çalışmadı yazarsanız 🧪 işaretlerini ona göre güncellerim.
