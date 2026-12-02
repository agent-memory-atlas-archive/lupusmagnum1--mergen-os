# HUD v2: yeniden düzen

> Taslak: `docs/mockups/hud-v2.html` (tıklanabilir, örnek veriyle; canlı HUD'a dokunmaz). Kararlar: `docs/SESSION-HANDOFF.md` §1.24–25. Her adım ayrı commit'tir ve `git revert` ile geri alınır.

## Adımlar

| # | Adım | Durum |
|---|---|---|
| 1a | Gezinme tepsisi sola, beş yerlik gruplama, ulaşılamayan sayfaların bağlanması, kızıl iğne, aramada sayfalar | **Yapıldı (2026-10-10)** |
| 1b | Üstte ayrı çubuk yerine arka plan üstünde yarı saydam kutular; arama ortada | **Yapıldı (2026-10-10)** |
| 2 | Ana ekran yerleşimi: sohbet çekirdeğin altında, giriş alanı ve canlı bant altta, sekiz kart yuvası, yuvarlak köşeler | **Yapıldı (2026-10-10); varsayılan yerleşim** |
| 3 | Bağlantı yolları (sakin; yalnız canlı kart parlar) ve çekirdek durumu | **Yapıldı (2026-10-10)** |
| 4 | Yandan açılan onay paneli ve Gelen Kutusu | **Yapıldı (2026-10-10):** tek Gelen Kutusu paneli |
| 5 | Sistem sayfası; diğer sayfalara kızıl ayrıntılar | **Yapıldı (2026-10-10):** Sistem merkezi paneli ve kızıl ayrıntılar |
| 6 | Tüm sayfaların ana ekrandaki dil seçimine bağlanması; canlı bandın 30 dakikada bir yenilenmesi | **Yapıldı (2026-10-10):** sayfa gövdeleri İngilizceye çevrildi (diğer diller için aşağıya bakın). Canlı bant zaten 90 saniyede bir yenileniyor |
| 7 | Açık tema düzeltmeleri, kart seçici, telefon görünümü, yeni tasarımda modlar | **Yapıldı (2026-10-10):** açık tema (alt sayfalar dahil), kart seçici, telefon sayfası, modlar |

## Adım 1a: ne değişti
- **Tepsi sol kenarda.** Davranış aynı: kenardaki tutamacın üstüne gelince ikon rayı açılır, tıklayınca etiketli hâliyle sabitlenir; Escape, dışarı tıklama veya yeniden tıklama kapatır.
- **Kızıl iğne:** tepsi başlığındaki iğne ikonu tepsiyi sabitler veya bırakır (tutamağa basmakla aynı işlev).
- **Yeni gruplar:** Gelen Kutusu (Onaylar, Aktivasyon İstekleri, Bekleyen fikirler, Öneriler), Üretim (Uzun videolar, Video Launch, Sosyal taslaklar, Ürün fabrikası), Para (Gelir ve Operasyon, Creator ve Gelir, Performans), Sistem (17 giriş).
- **Bağlanan sayfalar:** Onaylar, Kalıcı İzinler, Bekleyen fikirler, Öneriler, Türkçe ses, Ses paketleri. Toplam 22 girişten 28'e çıktı.
- **Arama (Ctrl+K):** tepsideki her sayfa artık aranabilir ("perm" → Permissions). Seçim yalnız sayfayı açar; hiçbir işlem çalıştırmaz.
- **Öneriler** sayfası çalışan Mergen'e yeniden başlatmadan sonra yüklenir; o zamana kadar giriş devre dışı ve açıklamalı görünür, aramada listelenmez.
- Kartların yeri ve ana ekranın geri kalanı **değişmedi**.

## Adım 1b: ne değişti
Arama kutusu üstte ortada, arka planın üstünde yarı saydam bir kutu; Ctrl+K ile aynı paleti açar. Saat ve durum kutuları solda, düğmeler sağda. Dar ekranda saat yalnız saati gösterir.

## Adım 2: ne değişti
Yeni ana ekran yerleşimi **tek yerleşimdir**. Klasik yerleşim tercihi 2026-10-11'de kaldırıldı (komut paletindeki ve hızlı menüdeki girişleriyle birlikte); tarayıcıda kalan eski "klasik" kaydı yok sayılır.
- **Orta:** çekirdek üstte küçülür; sohbet hemen altında, arka planı tamamen şeffaf, balonlar yüzde elli dolgulu. Giriş alanı altta, canlı bant en altta.
- **Sol dört kart:** Günlük brifing, Video stüdyosu, Sıradaki iş, Hızlı işlemler. **Sağ dört kart:** Sosyal metrikler, Gelir merkezi, Neural Link, Güvenlik ve sistem (kalkan, bulut ve yerel model, maliyet sınırı).
- Mevcut bloklar yeniden yazılmadı; yalnız yer değiştirir. Hiçbir işlev, izin veya araç değişmez.
- Geliştirici görünümü ve 1020 pikselden dar ekranlar bu yerleşimi kullanmaz: bloklar sayfadaki ilk yerinde durur ve alttaki ekip şeridi görünür. Bu yüzden blokları geri koyan kod (`v2Apply` içindeki geri dönüş dalı, `v3Teardown`) ve ekip şeridi (`.ag`) durur.
- 1080 piksel yükseklikte sekiz kart da kaydırmadan sığar; daha kısa ekranlarda yan sütunlar kendi içinde kayar ve brifing kartında tema satırı gizlenir.

## Adım 3, 5, 6, 7: ne değişti
- **Bağlantı yolları:** yeni yerleşimde sekiz kartın hepsi çekirdeğe ince, kıvrımlı bir yolla bağlanır. Yollar durağandır; yalnız iş yapan kartın yolu akar (video üretimi, çalışan iş akışı), bekleyen onay kehribar yanar. Kaydırılıp görünmeyen karta yol çizilmez.
- **Kızıl ayrıntılar:** HUD içinde açılan her sayfada kart kenarında kısa kızıl iz, bölüm başlığında kızıl nokta, başlıkta kızıl parıltı ve yuvarlak köşeler.
- **Dil:** her alt sayfa ana ekrandaki dil seçimini izler. Çeviri kataloğunda olan metin çevrilir, olmayan aynen kalır. Türkçe yazılmış sayfaların başlıkları 12 dile eklendi.
- **Açık tema:** zemin parlak beyaz yerine kısılmış ve hafif doygunluğu azaltılmış; parçacıklar ve ortam ışığı geri planda; kartlar hafif gölgeyle zeminden ayrışır.
- **Canlı bant:** piyasa ve haber verisi zaten 90 saniyede bir yenileniyor (istenen 30 dakikadan sık); değiştirilmedi.

## Tamamlama (2026-10-10): ne değişti
- **Gelen Kutusu:** bekleyen her şey tek panelde: onaylar, bekleyen fikirler, öneriler, aktivasyon istekleri. Salt-okunur özet; karar ilgili sayfada verilir ("Aç" düğmesi o sayfayı açar). Nereden: sol tepsi → Gelen Kutusu, "Güvenlik ve sistem" kartındaki düğme veya Ctrl+K → "Gelen Kutusunu aç".
- **Sistem merkezi:** 17 sistem sayfası dört başlık altında (Modeller ve erişim, Güvenlik ve veri, Skill ve otomasyon, Ses ve kurulum), üstte kalkan, model ve maliyet durumu. Tepsideki Sistem grubu artık ilk beş girişi gösterir; "Tümünü göster" hepsini açar.
- **Kart seçici:** ana ekranda hangi kartların görüneceğini seçersiniz (Ctrl+K → "Ana ekran kartlarını seç" veya karttaki "Kartlar" düğmesi). Tercih tarayıcıda saklanır.
- **Sayfa dili:** Türkçe yazılmış 17 sayfanın gövde metinleri (açıklamalar, başlıklar, düğmeler, tablo başlıkları, durum etiketleri) İngilizceye çevrildi: yaklaşık 510 metin. Arayüz Türkçeyse sayfalar aynen kalır.
- **Açık tema:** HUD içinde açılan alt sayfalar da açık temaya uyar.
- **Telefon sayfası (`/m`):** yarı saydam balonlar, kartlarda kızıl iz, cam üst şerit. Düzen ve düğmeler aynı.
- **Onaylar sayfası** diğer sayfalarla aynı yüzey stiline ve dil bağlamasına alındı.

## v3 (2026-10-10): ne değişti
Taslak: `docs/mockups/hud-v3.html`. Hedef ekran 1920×1080 tam ekran.
- **Üst:** bant zemini yok. Solda saat ve tek sağlık göstergesi, ortada arama, sağda kalkan, **kill switch** ve Menü. Durum kutuları (GPU, bellek, model, maliyet) "Güvenlik ve sistem" kartında.
- **Kill switch düğmesi** her zaman görünür; mevcut acil durdurma düğmesine basar, yani onay penceresi yine çıkar.
- **Hızlı menü:** PC ekranı, bildirimler, olay akışı, ayarlar, kurulum, Gelen Kutusu, Sistem merkezi, kart seçici, hızlı işlemler, görünüm modları ve tema. Bekleyen onay sayısı düğmede kızıl rozetle görünür.
- **Çekirdek** küçültülmedi; yörünge halkaları arama kutusuna değmeyecek şekilde aşağı alındı. Sohbet giriş alanına kadar uzar; yazı boyutu 12,5.
- **Sekiz kart kaydırmasız:** her sütun dört eşit satıra bölünür; kart içleri sıkıştırıldı. Bir kartı gizlerseniz kalanlar yeri paylaşır.
- **Ekip kartı** ("Hızlı işlemler" kartının yerine): uzman sayısı, çalışan uzman ve yaptığı iş, bugünkü ve yedi günlük görev sayısı. Tıklayınca 11 uzmanın adı, uzmanlığı, araç ve görev sayısı, son kullanımı; bağlantısı olmayan uzmanlar (Iris, Relay) soluk ve açıklamalı. Bir uzmanı seçmek yalnız mesaj kutusunu doldurur, göndermez.
- **Giriş alanının üstündeki ekip ve onay şeridi** kalktı (Ekip kartı ve Gelen Kutusu).
- **Tepsi:** 28 giriş sekiz başlık altında (Gelen Kutusu, Video, Sosyal ve ürün, Gelir, Modeller ve erişim, Güvenlik ve veri, Skill ve otomasyon, Ses ve kurulum); başlığın üstüne gelince sayfaları yanında açılır.
- **Düzeltilen hata:** kalkan menüsündeki "EMERGENCY STOP" düğmesi tıklanınca hata veriyor ve onay penceresi hiç açılmıyordu (kapsam dışı bir çeviri yardımcısına dayanıyordu). Düzeltildi; pencere açılıyor.

Ekip kartının görev geçmişi ve sayıları `GET /api/crew/status` ucundan gelir; bu uç Mergen yeniden başlatılınca yüklenir. O zamana kadar kart kadroyu ve olay akışından yakaladığı canlı durumu gösterir.

## Bilinen eksikler
- **On dil eklendi (2026-10-10):** alt sayfa gövde metinleri İspanyolca, Fransızca, Almanca, İtalyanca, Portekizce, Rusça, Arapça, Japonca, Korece ve Çince olarak da var (`hud-i18n-pages-<dil>.js`; dil başına 510 metin). Çeviriler bir anadili konuşuru tarafından gözden geçirilmedi; cümlesi kalın yazıyla bölünen birkaç açıklamada sözcük sırası doğal olmayabilir.
- **Sizin içeriğiniz çevrilmez:** iş akışı adları, onay gerekçeleri, fikir başlıkları gibi veriler yazıldığı dilde kalır. Sunucudan gelen bazı açıklama cümleleri (ör. Güvenlik Merkezi tablosundaki öneriler) de Türkçe kalır.
- Saklama planındaki "30 gün" gibi süreler ve "İçgörüler" sayfası (sunucuda yolu yok) kapsam dışı kaldı.
- Öneriler çalışan Mergen'e yeniden başlatmadan sonra yüklenir; o zamana kadar Gelen Kutusu'nda "yeniden başlatmadan sonra" notu görünür.

- **Kısa ekranlar (2026-10-10):** kart içeriği sığmazsa yan sütunlar kendiliğinden kaydırma kipine geçer; 1920×1080 ve üstünde kaydırma yoktur.
- **Telefon sayfası (2026-10-10):** dokunma hedefleri en az 44 piksel; arayüz metinleri kataloga eklendi (telefon varsayılan olarak Türkçe açılır). Gerçek cihazda denenmedi; tarayıcıda 375×812 boyutunda denendi.

## Teknik
`apps/hud/index.html` (tepsi içeriği, yedi yeni ikon), `apps/hud/assets/hud-vnext.css` (tepsi sol kenara; `.hx-traypin`), `hud-vnext.js` (iğne, ipucu konumu, `pageCommands`), `hud-i18n.js` (10 yeni metin, 12 dil). Tamamlama: `hud-i18n-pages.js` (sayfa çiftleri), `hud-i18n.js` (`addPairs`), `hud-vnext.js` (`openInbox`, `openHub`, `openCardPicker`, `trayExtras`), `hud-prefs.js` (`cards`). Adım 2: `hud-prefs.js` (`layout`), `hud-vnext.js` (`v2Apply`, `v2Sys`), `hud-vnext.css` (`body.hx2` bölümü). Testler: `tests/hud-density-nav.test.js` ve ilgili sabitlemeler.
