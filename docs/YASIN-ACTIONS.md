# Yasin'in müdahalesi gerekenler

> Bu dosya, Mergen'de **yalnız sizin yapabileceğiniz** adımların tek listesidir: hesap açma, anahtar girme, izin verme, onaylama, yeniden başlatma, gözle doğrulama ve karar.
> Kural (2026-10-09): bu adımlar **bekletilir**. Geliştirme sizden bağımsız sürer; her şey hazır olduğunda listeyi baştan sona, sırayla birlikte uygularız. Acele gerekmez.
> Her fazın sonunda güncellenir. Gizli değer, anahtar veya parola bu dosyaya **yazılmaz**.


## Zorunlu (kullanıcı kararı 2026-10-16: bunlar bitmeden deneme motoru ve pazarlama aşamasına geçilmez; 2026-10-20'de yeniden numaralandı)

0k. **YENİDEN BAŞLATMA (2026-11-15) — Antigravity Devir 3 (M1 ve M2 Düzeltmeleri):**
`chat:message` hızlı yol mesaj ID entegrasyonu (`bbb9a25`), `calc-quick` tek süreç hızlandırması (`1371123`), HUD erişilebilirlik etiketleri (`adf6cef`), test kapsam genişletmeleri (`a88ea82`) ve `ui_act` güvenlik iyileştirmesi (`b01cfa5`) tamamlandı. Alt ajan kapatılması sebebiyle port 3000 kapalıdır; Mergen OS'u yeniden başlatmak için terminalden `powershell -ExecutionPolicy Bypass -File scripts/restart-mergen.ps1` komutunu çalıştırabilirsiniz.

0j. **YENİDEN BAŞLATMA (2026-11-15) — Eksikler A–E (Tıkanan iş görünürlüğü, bağlantı/kota sağlığı, hafıza temizliği, anti-library ve ağır iş kaynak koruması):**
Beş eksik madde (A, B, C, D, E) kodlandı: tıkanan iş görünürlüğü (`blocked_work` kartı), bağlantı/kota sağlığı (`connections` probe + `connection_health` kartı), haftalık hafıza temizliği raporu (`weeklyReport` + `memory_cleanup` kartı), anti-library tavsiye kuralları ve ağır iş öncesi kaynak yükü koruması (`jobs.resourceGuard`). Yeni ayar kataloğu girdisinin ve sağlık tarayıcısı kontrollerinin canlıya geçmesi için Mergen'i uygun olduğunuzda yeniden başlatabilirsiniz (çalışan Mergen otonom olarak yeniden başlatılmaz; acil değildir).

0i. **[YAPILDI — kullanıcı bildirdi 2026-11-18] MİKROFON DENEMESİ (2026-11-12) — Mergen kendi kendine uyanıyor mu?** Dün akşam ortam konuşması iki kez "Hey Mergen" sanıldı ve Mergen yanıt verdi. Denemek için: `.env` dosyasına `MERGEN_WAKE_KWS_THRESHOLD=0.25` satırını ekleyin (şimdiki değer 0,15), Mergen'i yeniden başlatın, yarım saat normal konuşun ve televizyon açıkken bekleyin: kendiliğinden uyanmamalı; "Hey Mergen" dediğinizde yine uyanmalı. Uyanmıyorsa 0.20 deneyin. Sonucu söyleyin, kalıcı varsayılanı ona göre değiştiririm.
0h. **İSTEĞE BAĞLI (2026-11-12) — Video #452 yarım kaldı:** kalite düzeltmesinin ikinci render'ı sürerken Mergen kapandı. İlk render (9/10) duruyor: `data/videos/452/qc_best/final.mp4`. Düzeltilmiş hâlini istiyorsanız HUD → **Bekleyen fikirler** → #452'yi yeniden onaya sunun ve render onayını verin; istemiyorsanız bir şey yapmayın. Yarım dosya artık Galeri'de görünmez.
0n. **YENİ (2026-11-18) — Android Nixy telefon denemesi + imza anahtarı:** (a) `apps/nixy_mobile/build/app/outputs/flutter-apk/app-release.apk` dosyasını telefona yükleyin (yan yükleme); eşleştirmeyi Mergen HUD'dan yeniden yapın. (b) Çentik uzun basma panelinden bir **komut** ve bir **sesli komut** deneyin; PC'ye gitmezse uygulamada eşleştirmeyi sıfırlayıp tekrar eşleştirin ve sonucu bildirin. (c) Güncellemelerin telefonda üst üste kurulabilmesi için kendi imza anahtarınızı üretin (şimdiki APK debug anahtarıyla imzalı): `keytool -genkeypair -v -keystore nixy-release.jks -alias nixy -keyalg RSA -keysize 2048 -validity 10000`; dosyayı ve parolayı yalnız sizde tutun (depoya koymayın). Anahtar hazır olunca bildirin; imza ayarını ben yazarım. (d) Mergen'i yeniden başlatın (bu oturumdaki PC operatörü düzeltmeleri için; süren render bitince `scripts/restart-mergen.ps1`).
0g. **CUMA–CUMARTESİ (2026-11-13/14, izin günleriniz) — sıralı plan** (2026-11-10'da yeniden sıralandı; ayrıntı: `docs/TARAMA-2026-11-11.md` §2 ve §5.5, kapılar: `docs/LAUNCH-PLAN.md` §3). Sıra önemli: önce güvenlik, sonra yedek, sonra hesaplar, en son yeniden başlatma isteyenler. **Cuma sabah — güvenlik (30 dk):** (1) Evren API anahtarını yenileyin (aşağıdaki "ACİL GÜVENLİK 2026-11-09" maddesi); (2) Google API anahtarı ve Telegram bot belirtecini yenileyin ("GÜVENLİK 2026-11-09 akşam"); (3) eski Pexels anahtarını iptal edin (0e). Yeni değerleri sohbete yazmayın, yalnız Setup Center'a girin. **Cuma öğle — yedek (15 dk):** (4) hazır yedeği Google Drive'a yükleyin ("YEDEK 2026-11-09"). **Cuma öğleden sonra — hesaplar ve ses (1–2 sa):** (5) Zorunlu 6'daki hesaplar: YouTube/Google, Composio uygulamaları, Telegram, dil modeli anahtarları; her biri için Setup Center → Bağlantılar; (6) "Hey Mergen" ve "Hey Mergen, bildirimlerimi oku" sesli denemesi (Zorunlu 4–5); (7) bir hesap bağlandıktan sonra ilk yayın/paylaşım işini verin ve Onaylar'dan onaylayın (0c), sonucu Claude'a anlatın. **Cumartesi sabah — temiz kurulum (45 dk):** (8) Windows Sandbox'ı açın (0b; yönetici izni ve bilgisayar yeniden başlatması ister); (9) açıldıktan sonra Claude'a "sandbox açık" deyin: Claude `Install-Mergen.cmd` ile temiz kurulum provasını yapar (G2). **Cumartesi öğle — açık depo ve satış (1 sa):** (10) lisans için iki adım (53) ve açık depoyu GitHub'a koyma (54; push sizde); (11) satış aracısı hesabı seçin ve açın (Lemon Squeezy, Paddle ya da Polar; Claude karşılaştırma tablosu hazırlar); (12) Windows kod imzası sertifikası başvurusu (birkaç gün sürer, erken başlayın). **Cumartesi öğleden sonra — kararlar (30 dk):** (13) rakip OpenWorker'ı 15 dakika deneyin (github.com/andrewyng/openworker); (14) ana mesaj/slogan, Pro paket fiyat bandı (öneri 19–29 $/ay içerik üreticisi, tek seferlik destekçi paketi), görüşmelerin içerik üreticisi ve yerel AI meraklısına kaydırılması; (15) marka sorgusu (G6) ve alan adı (G8) kararı. **2026-11-10 canlı deneme tur 2'den sizi bekleyen üç küçük karar (Cuma'dan önce de olur):** (a) ~~hafıza kaydı #8 geri getirilsin mi~~ **YAPILDI 2026-11-10** (onayınızla geri getirildi); (b) ~~onay #495 reddedilsin mi~~ **reddedilemedi (2026-11-10):** video render'ı için kalıcı izniniz açık olduğundan iş oluşur oluşmaz çalıştı; video #438 "Stop writing boilerplate code manually" hazır (yayınlanmadı, yayın yine onay ister). İstemiyorsanız Galeri'den silebilirsiniz; "onaya sun" dediğinizde gerçekten kart görmek istiyorsanız İzinler sayfasında video render'ı kalıcı izninden çıkarın; (c) ~~deneme artıkları~~ **YAPILDI 2026-11-10:** 6 deneme belgesi ve video #438 dosyaları Geri Dönüşüm Kutusu'nda, içerik #438 arşivde, deneme notu #8 silindi.
0f. **ÜRÜN (2026-11-10) — Satış planı için sizin adımlarınız** (plan: `docs/URUN-PLANI.md`): (1) **8–10 görüşme** yapın: §6.1'deki gruplardan kişiler (2 teknik olmayan + 1 yakını, 1 görme engelli, 2 tek kişilik işletme/creator, 2 gizlilik odaklı teknik kullanıcı, 1–2 küçük işletme). §6.3'teki soruları sorun; Mergen'i ilk dakikada anlatmayın, son 10 dakikada gösterin. Her görüşmeden sonra 5 satır not (en büyük sorun, şu an ne kullanıyor, ne kadar ödüyor, kim karar veriyor, bir alıntı); notları Claude'a verin (isim yazmayın). (2) Bir muhasebeciye sorun: yurt dışına dijital ürün ve abonelik satmak için şirket/vergi kaydı ne gerekiyor; Paddle ya da Lemon Squeezy gibi "merchant of record" hizmetler Türkiye'den satıcı kabul ediyor mu. (3) Windows kod imzalama sertifikası için bütçe kararı (kurulumda "tanınmayan yayıncı" uyarısını kaldırır; yıllık ücretli). Hiçbir hesap açma ya da ödeme işini Claude yapmaz.
0e. **ŞİMDİ (2026-11-08) — Eski Pexels API anahtarını iptal edin:** Git geçmişi taramasında (`docs/GIT-GECMISI-SIR-TARAMASI-2026-11-08.md`) eski bir Pexels anahtarı iki eski commit'te bulundu. Anahtar `7PaW` ile başlıyor; değerin tamamı yazılmadı. Depo henüz hiçbir yere gönderilmedi, yani sızıntı yok, ama yine de: (1) pexels.com'a giriş yapın → sağ üstte profil → **Image & Video API** sayfası. (2) Mevcut anahtarı silin ya da yenileyin. (3) Mergen yeni anahtarı kullanacaksa Setup Center'dan kendiniz girin (Pexels'i artık kullanmıyorsanız bu adım gerekmez). Geçmiş temizliğini Claude yayın anında, ayrı bir temiz kopyada yapacak ve o an son onayınızı isteyecek.
0d. **YAYINDAN ÖNCE (2026-11-08) — Ekran okuyucuyla 10 dakikalık deneme (Claude otomatik taramayı ve düzeltmeleri yaptı; gerçek ekran okuyucuyu yalnız siz deneyebilirsiniz):** (1) Windows tuşu + Ctrl + Enter ile **Ekran Okuyucu**yu açın (aynı kısayolla kapanır). (2) HUD'ı açın; sohbet kutusunda "Message Mergen" (ya da Türkçesi) okunmalı. Bir soru yazıp Enter'a basın: Mergen'in **yanıtı kendiliğinden okunmalı**. (3) Ctrl+K ile komut paletini açın, Esc ile kapatın: odak sohbet kutusuna dönmeli. (4) Tab ile menüde gezinin: her öğede çerçeve görünmeli. (5) Onaylar sayfasında (`/approvals`) Tab ile sekme şeridinde (sayfanın başı) gezinin. Okunmayan, takılan ya da gereksiz uzun okunan yeri not edin ve Claude'a söyleyin. NVDA kuruluysa onunla da deneyebilirsiniz.
0b. **YAYINDAN ÖNCE (2026-11-06) — Windows Sandbox'ı açın (temiz kurulum provası için; denemeyi Claude yapacak):** Başlat → "Windows özelliklerini aç veya kapat" → **Windows Korumalı Alanı (Windows Sandbox)** kutusunu işaretleyin → Tamam → bilgisayarı yeniden başlatın. Yönetici izni ister; bunu yalnız siz yapabilirsiniz. Açıldıktan sonra Claude'a "sandbox açık" demeniz yeterli.
0c. **YAYINDAN ÖNCE (2026-11-06) — Bütün hesapları bağlayıp Mergen'in yayınlarını başlatın ve deneyin:** Zorunlu 6'daki hesaplar (YouTube/Google, Composio uygulamaları, Telegram, dil modeli anahtarları) bağlanır; sonra Mergen'e ilk yayın/paylaşım işini verin, her adımı Onaylar'dan onaylayın, sonucu (ne çalıştı, ne takıldı) Claude'a anlatın. Lansmandan önce zorunlu canlı denemedir.
0. **ACİL GÜVENLİK (2026-11-09) — Evren API anahtarını yenileyin:** Canlı denemede "bunu unut" yanlış kaydı unuttu ve eski bir hafıza kaydındaki Evren API anahtarı denetim kaydına açık yazıldı (hata düzeltildi, `80dff59`). Anahtar daha önce sohbete yapıştırılmıştı. (a) Evren'in sitesinde/panelinde bu anahtarı iptal edip yenisini oluşturun. (b) Yenisini sohbete **yazmayın**: Setup Center (`/setup`) → anahtar kutusu (şifreli kasaya gider). (c) Maskeleme **YAPILDI (2026-11-09, kullanıcı isteği):** veritabanındaki 13 satır ve `logs/mergen.log` maskelendi (önce yedek: `backups/manual/2026-11-09-1853-anahtar-maskeleme-oncesi`). Eski veritabanı **yedeklerinde** anahtar hâlâ açık durur; anahtar yenilenince zararsız olur, bu yüzden (a) şart.
0. **GÜVENLİK (2026-11-09 akşam) — Google API anahtarını ve Telegram bot belirtecini yenileyin:** Sohbete yapıştırılmış bu iki değer (ve eski Pexels anahtarı) canlı veritabanında sizin isteğinizle **maskelendi** (26 satır: mesajlar, hafıza, denetim, komutlar, kanıtlar, bir eski onay; önce doğrulamalı yedek `backups/manual/2026-11-09-2022-anahtar-maskeleme-2-oncesi`). Ama eski DB yedeklerinde ve günlük dosyalarında hâlâ açık duruyorlar, yani yenilemek gerekiyor: (a) Google: console.cloud.google.com → API'ler ve Hizmetler → Kimlik bilgileri → ilgili API anahtarı → **Anahtarı yeniden oluştur** (ya da silip yenisini oluşturun). (b) Telegram: Telegram'da @BotFather → /mybots → botunuz → API Token → **Revoke current token**. (c) Yeni değerleri sohbete **yazmayın**: Setup Center (`/setup`) → ilgili anahtar kutusu (şifreli kasaya gider).
0. **YEDEK (2026-11-09) — Google Drive'a yükleyin (sıfırlamadan ÖNCE şart):** Claude yedeği hazırladı; Chrome eklentisi bağlı olmadığı için yüklemeyi siz yapın. (a) Dosya Gezgini'nde `E:\MERGEN\mergen-os\backups\offsite` klasörünü açın. (b) Chrome'da kişisel hesabınızla drive.google.com → **Yeni → Klasör** → adı "Mergen Yedek". (c) Üç dosyayı (`mergen-yedek-2026-11-09-1940.zip` 38,5 MB, `mergen-kod-2026-11-09-1940.bundle` 86,9 MB, `OKU-BENI-GERI-YUKLEME.txt`) bu klasöre sürükleyip bırakın. (d) Yükleme bitince bana "yükledim" deyin. Alternatif: Chrome'da Claude eklentisini bağlarsanız yüklemeyi Claude yapar. Anahtarlar pakette yok (bilerek); geri yüklemede yeniden girilir.
0a. **YENİ (2026-11-01, akşam) — telefon uygulaması yeni tasarım (Mergen yeniden başlatıldı):** (a) Telefonda Mergen uygulamasını `https://…ts.net/m` adresinden açın (ana ekrandaki simge). Üstte "Her şey yolunda" ya da "Onayını bekleyen iş var" kartı görünmeli. (b) **Onaylar** sekmesi → **Parmak izini aç** → telefon parmak izi/ekran kilidi sorar → onaylayın; kart "AÇIK" olmalı. (c) Mergen'e "bir kedi görseli üret" deyin; Onaylar'da "Görsel üretmek istiyor" kartı → **Parmak iziyle onayla** → parmak izi sorulmalı. Reddet parmak izi sormamalı. (d) **Bugün** sekmesi → "Geçen hafta" → **Görsel olarak kaydet** → paylaşma menüsü ya da indirme açılmalı. (e) Bilgisayarda: bir PDF ya da metin dosyasını ekranın üstündeki çentiğe (Nixy) sürükleyip bırakın; çentik açılıp kutuya `[ek:…]` yazmalı, sorunuzu yazıp Enter'a basın. Çalışmayan adımı bana yazın.
0. **ACİL (2026-11-01):** (a) ~~Gemini API ön ödeme kredisi bitti~~ **ÇÖZÜLDÜ** (2026-11-05 doğrulandı: o gün Gemini 2.5 Pro 54 başarılı çağrı; son 402 daha eski). (b) **YouTube erişim anahtarının süresi doldu** ("Token has been expired or revoked"; yorumlar okunamıyor, yayın yapılamaz): Setup Center (`/setup`) → Bağlantılar → YouTube → "Yeniden bağla". (d) **Telegram botu belirteci geçersiz** (günlük: "Token geçersiz; Telegram kapatıldı"): BotFather'dan belirteci yenileyip Setup Center'a girin. (e) **Yerel Google bağlantısının izni geçersiz** (Gmail Composio üzerinden çalışıyor, sorun yok; yerel Google'ı kullanmak isterseniz Setup Center 8 → "Bağlan"). (c) **Telefondan ses:** Mergen yeniden başladıktan sonra telefonda Mergen sayfasını **https://…ts.net** adresiyle açın (http ile mikrofon açılamaz), ortadaki mikrofona basın, tarayıcı mikrofon izni sorunca "İzin ver" deyin, konuşun, "Bitir ve gönder". Ana ekrana eklenmiş eski kısayol önbellekten açılırsa sayfayı bir kez aşağı çekip yenileyin.

1. **Anahtar sekmesi:** `free openrouter API.txt` artık diskte yok (2026-10-20 taraması) ✓. Kalan: Not Defteri'nde kaydedilmemiş "1. OpenRouter API Anahtarı…" sekmesi. Anahtar kasada değilse Language models sayfasından girin, sonra sekmeyi **kaydetmeden** kapatın.
2. **YENİ (2026-10-20) — `E:\MERGEN\mergen-anahtarlar.ps1`:** adından anahtar içerdiği anlaşılıyor (asistan içini açmadı). İçindeki değerleri Language models / Setup Center'dan kasaya girin, sonra dosyayı kendiniz silin. Aynı klasördeki depo dışı `vault\` klasörü ve `mergen-rdp-ac.ps1` (uzak masaüstü / güvenlik duvarı ayarı) bilerek mi duruyor, karar verin.
3. **Yeniden başlatma ve canlı denemeler:** Mergen'i yeniden başlatın, HUD'da `/self-test` → "Denemeyi başlat" (isterseniz "Bilgisayar kullanma turunu da dene" kutusu; ~30 sn klavye/fareye dokunmayın). "Sizin denemeniz gerekenler" listesini Çalıştı / Çalışmadı / Atla ile işaretleyin, çalışmayana kısa not. 17 Ekim'de düzeltilen beş madde (Not Defteri, İngilizce soru, uzmana devir, serbest çalışma, internette arama) dahil.
4. **"Hey Mergen" kararınız:** ölçümde yakalayan **Vosk** (Türkçe söyleyişte Vosk 8/8, KWS 1/8); Vosk kaldırılmaz. (A) KWS kapatılsın (`MERGEN_WAKE_ENGINE=vosk` varsayılan, kod silinmez; işlemci yükü azalır) ya da (B) ikisi birlikte kalsın.
5. **"Hey Mergen, bildirimlerimi oku" sesli denemesi:** yazıyla sorulunca yanıt seslendirilmez. Sesli deneyin; okumazsa not alanına hangi yolla sorduğunuzu yazın (Hey Mergen / HUD mikrofonu / çentik).
6. **Hesap bağlama (pazarlama aşamasından önce şart):** YouTube/Google, Composio uygulamaları (2026-10-20'den beri Instagram, LinkedIn, Facebook Sayfaları, X, TikTok, Reddit, Pinterest, Discord, YouTube satırları da var; X ve TikTok için Composio'da kendi auth config kimliğiniz gerekir), Telegram botu, dil modeli anahtarı. Adımlar Setup Center'ın (`/setup`) en üstündeki "Bağlantılar" listesinde. Gmail Composio üzerinden **çalışıyor ✓**. Yerel Google (Takvim/Drive için, isteğe bağlı): "403 access_denied" → Google Cloud Console → Google Auth Platform → Kitle → Test kullanıcıları → kendi adresinizi ekleyin, sonra Setup Center 8 → "Bağlan". Varsayılan tarayıcıyı Chrome yapmak isterseniz: Ayarlar → Uygulamalar → Varsayılan uygulamalar → Google Chrome → "Varsayılan olarak ayarla". Ayrıntı: `docs/HESAPLAR-VE-OAUTH-YAPILACAKLAR.md`.
7. **Bileşen güncellemesi onayı:** Mergen'e "bileşen güncellemelerini göster" deyin; onay bekleyeni Onaylar ekranından onaylayın (yedekli ve testli uygulanır, bozulursa geri döner).
8. **Kararlar:** Mergen logosunun "orijinali" hangi dosya; kanal hesapları iş hesabı mı kişisel mi. (Video sesi M5 — karar verildi; çoklu hesap erişimi ertelendi.)
9. **Hatalı zamanlanmış iş:** HUD → Otomasyonlar → **#86 "Hesap Makinesi Serbest Çalışma"** (saatte bir çalışıyor) → kapatın ya da silin. Asistan canlı veritabanına yazmaz.
10. **Çentik özellikleri (2026-10-19):** (a) Dikte Ctrl+Alt+D: "yarın saat dokuz yok on da buluşalım" → "Yarın saat on da buluşalım."; (b) "Her sabah 9'da Spotify'ı aç diye bir rutin kur"; (c) Ctrl+Alt+C ile ekranda bir yazının etrafını çizin; (d) çentikte tekerleği aşağı çevirin (müzik, planlar, pano); (e) Theme → Light, çentik de açık temaya geçmeli; (f) "yapılacaklarımı göster" (araç kataloğu). Çalışmayanı `/self-test` notuna yazın.
11. **YENİ (2026-10-20) — daha az onay, daha fazla yetki (yeniden başlatmadan sonra):** (a) İzinler sayfası → **Güvenilir uygulamalar ve programlar** → uygulama olarak örneğin `spotify.exe` ekleyin; Spotify açıkken "Spotify'da çalma listeme tıkla" onay istememeli (Gönder/Satın al gibi öğeler yine sormalı). (b) Program olarak örneğin `7zip.7zip` ekleyin; "7-Zip'i kur" onay istemeden ve yalnız sizin kullanıcınıza kurulmalı (yönetici izni gerekirse yine sorar). (c) "Bir kedi görseli üret, sonra 'kapak hazır' diye not al" gibi çok adımlı bir istek → **tek bir plan onay kartı** gelmeli; onaylayınca adımlar sırayla çalışmalı. (d) Aynı türden bir işi (ör. görsel üretimi) 3 kez onaylayın → sohbete bir kez "kalıcı izne çevirebilirsiniz" önerisi düşmeli. (e) "Not Defteri'nde 60 dakika serbest çalış" → oturum 60 dk olmalı. Beklenmeyen davranışı `/self-test` notuna yazın.
12. **YENİ (2026-10-23) — yeniden başlatmadan sonra deneyin:** (a) **Çentik kendiliğinden gizlenme:** fare ekranın üstünden uzaktayken kırmızı çizgi görünmemeli; fareyi üst ortaya yaklaştırınca belirmeli, en üste değince çentik açılmalı. Bekleyen onay varken şerit hep görünmeli. Sürekli görünsün isterseniz çizgiye ya da çentiğe sağ tıklayıp **Çentiği Sabitle** deyin (yeniden başlatınca gizlenmeye döner). (b) Gmail bağlı olduğu için "e-postalarımdaki abonelikleri ve kargoları çıkar" deyin (`mail_insights_scan`, yalnız okur). (c) İsteğe bağlı: Home Assistant kullanıyorsanız Setup Center'a `MERGEN_HA_WEBHOOK` adıyla webhook adresinizi kaydedin; yoksa akıllı ev aracı "bağlı değil" der. (d) ✓ Kullanılmayan fixture ve diğer ajanın deneme betikleri `.gitignore`'a alındı (kullanıcı kararı 2026-10-23); dosyalar diskte duruyor.
14. **YENİ (2026-10-23) — Google Takvim ve Drive (Composio):** Mergen'i yeniden başlatın → Setup Center (`/setup`) → Bağlantılar → **Google Takvim (Composio)** ve **Google Drive (Composio)** satırlarında "Bağla" → açılan Composio sayfasında Google hesabınızla izin verin; satır "BAĞLI" olmalı. Sonra "yarın takvimimde ne var?" ve "Drive'da teklif dosyamı bul" deneyin. Etkinlik oluşturma ve Drive'a yükleme her seferinde onay ister; silme ve paylaşım yoktur. Ayrıca bu düzeltmeyle Composio Gmail üzerinden abonelik/kargo taraması ve söz defteri ilk kez gerçekten çalışacak (araç adı hatası vardı).
13. **YENİ (2026-10-23) — proaktif paket, yeniden başlatmadan sonra (ilk tur açılıştan ~5 dk sonra):** (a) **Başarı hafızası:** "Bir kedi görseli üret, sonra 'kapak hazır' diye not al" gibi çok adımlı bir iş isteyin ve plan kartını onaylayın; aynı cümleyi yeniden yazın → "Bunu daha önce yaptık… dil modeli çağrılmadı" yanıtı ve tek plan kartı gelmeli. Reddederseniz bir daha doğrudan sunulmamalı. (b) **Söz defteri:** Mergen'e "Ayşe'ye sunumu yarın göndereceğim" yazın; birkaç saat içinde Öneriler'de (`/suggestions`) söz kartı, süreye 3 saat kala çentikte balon çıkmalı. Gmail'de gönderilen/gelen e-postalardaki sözler de 6 saatte bir okunur (yalnız yerelde). (c) **Onay kalkanı:** başka bir uygulamada yazı yazarken zamanlanmış bir işin onayı gelirse kart hemen açılmamalı; pencere değiştirince ya da 30 sn durunca gelmeli (birden çoksa "N onay bekledi" balonu). (d) **Toplantı çantası:** Google Takvim bağlıysa toplantıdan ~10 dk önce "çanta hazır" balonu (bağlı değilse yalnız CRM ve yerel etkinlikler). (e) **Olay kuralı:** "İndirilenler'e adında fatura geçen dosya gelince bana haber ver ve not al" deyin → kural onay kartı; onaylayın, İndirilenler'e `fatura-deneme.txt` koyun, 5 dk içinde balon + not. (f) **Uyurken bölüm:** gece 02–05 arası bir video fikri + senaryo hazırlanır (bir dil modeli çağrısı), sabah Öneriler'de ve çentikte; kapatmak için "uyurken bölümü kapat". (g) **Akşam makbuzu:** 20:30'dan sonra "Bugün ~N dk kazandırdım" balonu (tahmin). (h) Rutin önerisi: aynı uygulamayı birkaç gün aynı saatte açarsanız Öneriler'de "ben yapayım mı?" kartı.
15. **YENİ (2026-10-23, 6. oturum) — 3. öneri listesi A–G, yeniden başlatmadan sonra:** (a) **Bağlam ışınlama:** bir işte çalışırken 30+ dk bilgisayardan kalkın; döndüğünüzde çentikte "Nerede kalmıştın: …" balonu çıkmalı; tıklayınca o pencereler öne gelmeli ya da uygulamalar açılmalı (tarayıcı sekmesi ve dosya açılmaz). Elle: "kaldığım yeri geri kur". (b) **Bildirim duvarı:** Windows Ayarlar > Gizlilik ve güvenlik > Bildirimler'de uygulamaların bildirimlere erişimi açık olmalı. CRM'de kayıtlı birinden ya da "acil" geçen bir bildirim gelince 5 dk içinde çentikte "Önemli bildirim" balonu; diğerleri saatte en çok bir kez, molada tek satır. İsterseniz Windows'ta "Rahatsız etmeyin"i açın: önemli olanı yine Mergen söyler. (c) **Kişi radarı:** "Ali hakkında ne biliyorum?" ya da "ali@… kişi radarı" deyin (`meeting_bag` person). (d) **Hata doktoru:** başlığında Error/Hata/Yanıt Vermiyor geçen bir pencere 5 dk önde kalınca çentik "Ctrl+Alt+L ile açıklayayım" demeli (30 dk'da en çok bir). (e) **Üslubumla bitir:** Gmail bağlıyken bir metin seçip Ctrl+Alt+S → **Üslubumla bitir**; ilk seferde gönderilmiş e-postalarınızdan yerel üslup özeti çıkarılır (metin saklanmaz). (f) **Masada kalan para:** YouTube bağlanınca "yorumlarda satın alma sorusu var mı?" deyin; taslaklar gelir, yanıt göndermek ayrıca onay ister.
16. **YENİ (2026-10-23, 6. oturum) — 4. öneri listesi, yeniden başlatmadan sonra:** (a) **Masayı topla:** akşam 21–23 arası çentikte "masanı park edeyim mi?" balonu; tıklayın (pencere kapanmaz). Ertesi sabah dönüşte "park ettiğin masa" balonu → tıklayınca pencereler gelir. Elle: "masamı topla". (b) **İade/garanti:** "kargolarımda iade süresi dolan var mı?"; teslim edilen kargoda 14 gün varsayılır, farklıysa "şu kargonun iade süresi 30 gün" deyin. (c) **Yanıtsız e-posta:** Gmail bağlıyken gün içinde Öneriler'de "N e-postanız yanıt bekliyor" kartı; "Takip taslağı" taslağı hazırlar, gönderme onaylı. (d) **Odak bekçisi:** "30 dakikalık odak oturumu başlat" deyip YouTube açın; 5 dk içinde çentik nazikçe sorar. Akşam 18'den sonra odak makbuzu, pazartesi "en odaklı saatlerin" kartı. (e) **Fatura paketi:** "bu ayın fatura paketini hazırla" → tek plan kartı; onaylayınca BelgelerMergen FaturalarYYYY-AA'ya kopyalar + özet.csv. (f) **Bunu nerede görmüştüm:** "teklif dosyasını nerede görmüştüm?". (g) **İndirilenler:** "İndirilenler'i düzenle" → tek plan kartı (en çok 8 dosya taşır; geri almak için "son dosya işlemini geri al").
17. **YENİ (2026-10-23) — Mergen'i kodlama araçlarınıza bağlayın (isteğe bağlı):** Mergen'i yeniden başlatın, sonra `docs/MCP-SERVER.md` adımlarıyla Claude Code (`claude mcp add mergen --scope user -- node "<depo>scriptsmergen-mcp.js"`), Codex (`~/.codex/config.toml`), VS Code (`MCP: Open User Configuration`) ve/veya Antigravity'ye (MCP Servers → raw config) ekleyin. Deneme: Claude Code'da "Mergen'e sor: bu hafta hangi sözlerim var?". Etkili işler HUD Onaylar'a düşmeli; MCP tarafından onay verilememeli.
18. **YENİ (2026-10-23, 7. oturum) — Mergen Code ekip kipi (isteğe bağlı, yeniden başlatmadan sonra):** `/permissions` → Mergen Code → "Ekip kipi" kutusunu işaretleyin, inceleme modeline seçili modelinizden **farklı** ve anahtarı girilmiş bir model yazın (ör. `openai:gpt-4.1-mini` ya da `gemini:gemini-2.5-pro`) → **Kaydet**. Sonra Developer görünümünde küçük bir değişiklik isteyip **Propose changes** deyin. Beklenen: Çıktı bölmesinde `team: plan → implement → review` satırları, sohbette `[Plan]` ve `[Review]` metinleri, onay kartında "independent review (...): passed" ya da "CHANGES REQUESTED". Yazma yine onayınızla olur. Bir istek birkaç model çağrısı yapar.
19. **YENİ (2026-10-24) — Mergen Code parça onay ve geri al (yeniden başlatmadan sonra):** Developer görünümünde iki dosyaya dokunan bir değişiklik isteyin → **Propose changes**. Çıkan dosya kutularından birini seçip **Request approval for selected** deyin, Onaylar'dan onaylayın: yalnız o dosya değişmeli. Sonra **Undo last apply (checkpoint)** deyin: dosya eski haline dönmeli (yeni oluşturulduysa kaldırılmalı). Uygulamadan sonra dosyayı elle değiştirirseniz geri al bilerek çalışmaz.
> **Durum (2026-10-24 akşam):** 20, 22, 23, 25, 26, 28 ve 29'un dosya kısmı canlıda geçti. Kalanlar: **21** (imza anahtarı), **24** (isteğe bağlı), **27** (takvim), **29 e-posta** (önce Gmail bağlantısı). Pazartesi 26 Ekim 08:30'da sabah planı bildirimi gelmeli. **Önce:** tepsiden "Mergeni Yeniden Baslat" (ya da asistana söyleyin) → tepsi simgesi kendiliğinden gelmeli, çentik en az 350 ms beklemeli, ekranın tam ortasında olmalı.
> **Tarama (2026-10-24, 10. oturum):** kullanıcı bildirdi — Zorunlu **1, 3, 4, 5, 7, 8, 10, 12, 13** ve tablo **23** yapıldı. Kayıtlardan doğrulandı — Zorunlu **9** (#86 silinmiş), **11a** (güvenilir uygulama: YouTube Music, Not Defteri), **14** (Takvim ve Drive Composio'da hazır), tablo **2** (render modu açık), **3** (kalıcı izinler verilmiş). Doğrulanan açıklar — Zorunlu **2** (`mergen-anahtarlar.ps1` hâlâ diskte), **6** (Telegram jetonu geçersiz: açılışta "Unauthorized"). Kararlar (kullanıcı, 2026-10-24): **4** "Hey Mergen" — Vosk ve KWS **ikisi birlikte** kalır; **8** logo tamam (kanal hesap türü yanıtlanmadı); **3** kullanıcıya göre self-test maddelerinin hepsi geçti (HUD'da işaretlenmedi; `/self-test` kaydında son işaretler 17 Ekim'den).
20. **YENİ (2026-10-24) — Mağaza (yeniden başlatmadan sonra):** HUD'da `/store` adresini açın. Kurulu skill'ler, paketler ve bağlantı hazır ayarları görünmeli. Bir `SKILL.md` deneyin (ör. Claude Code skill klasörlerinizden biri): metni yapıştırın → **Önizle** → araç listesinden 1–3 Mergen aracı seçin → **Kum havuzunda dene ve onaya gönder** → Onaylar'dan onaylayın. Sonra Tarif skill'leri tablosunda **SKILL.md olarak dışa aktar** deyin; dosya inmeli. "suspicious" uyarısı çıkarsa uyarıları okuyup kutuyu işaretlemeden içe aktarılmaz; bu bilinçli.
21. **YENİ (2026-10-24) — Mağaza imza anahtarı (seçenek A; resmi katalog bunsuz çalışmaz):** (a) Proje klasöründe bir terminal açın: `node scripts/catalog-keygen.js` → en az 12 karakterlik bir parola girin (ekranda görünmez). Gizli anahtar `~/.mergen-keys/catalog-primary.pem` dosyasına şifreli yazılır. (b) Aynısını yedek için yapın: `node scripts/catalog-keygen.js --backup` (başka bir parola olabilir). (c) İki `.pem` dosyasını ve parolalarını Bitwarden ya da 1Password'e güvenli not/ek olarak koyun; isterseniz bir USB'ye de. **Depoya koymayın.** (d) Ekrana basılan iki açık anahtar kaydını (`role`, `keyId`, `publicKey`) `config/marketplace-keys.json` içindeki `keys` listesine ekleyin (bana da yapıştırabilirsiniz; açık anahtar gizli değildir). (e) `node scripts/catalog-sign.js` → birincil anahtarın parolası; `marketplace/mergen-marketplace.sig` oluşur ve doğrulama "tamam" demeli. (f) Projeyi GitHub'a gönderince HUD → `/store` → Resmi katalog → adres `https://raw.githubusercontent.com/<kullanıcı>/<depo>/<dal>/marketplace` → Kaydet → Yenile → örnek paketi Kur → Onaylar'dan onaylayın. Parolayı kaybederseniz yedek anahtarla imzalayın; ikisi de kaybolursa yeni anahtar üretip `config` dosyasını güncellemek gerekir.
22. **YENİ (2026-10-24) — Toplu skill içe aktarma denemesi:** Mergen'i yeniden başlatın → HUD → `/store` → "Bu bilgisayardaki skill'ler" → **Klasörleri tara**. Claude Code, Codex ve Antigravity klasörleri yalnız okunur. İstediğiniz skill'leri işaretleyin (en çok 10), her satırda kullanacağı Mergen araçlarını kontrol edin (öneri yalnız okuma araçlarıdır), şüpheli olanlarda "Uyarıları okudum"u işaretleyin → **Hazırları olduğu gibi onaya gönder** (kum havuzu denemesi arka planda yapılır) → Onaylar sayfasından tek tek onaylayın. "Uyum" sütunu her skill'in Mergen'de ne kadar çalışacağını puanlar. "Hazır" olanlar olduğu gibi gider; **Kolay uyarlanabilenleri seç** → araçları kontrol edin → **Seçilenleri Mergen'e uyarla ve onaya gönder** (seçili dil modelinizle yeniden yazılır; bir seferde en çok 5) → uyarlanan metin sayfada görünür, Onaylar'dan onaylayın. Sınır artık ≈7800 karakter; "betik içerir" olanların yalnız talimatı alınır.
23. **YENİ (2026-10-24) — Test-düzelt döngüsü denemesi:** Mergen'i yeniden başlatın → HUD View → Developer → (isterseniz kutuya hedefi yazın) → **Test-fix loop (approval)** → Onaylar'dan test çalıştırmayı onaylayın. Test kalırsa Mergen Code bir düzeltme önerir; Onaylar'da uygulamayı onaylayın, test yeniden onaya gelir. En çok 2 tur. Durdurmak için Stop.
24. **YENİ (2026-10-24) — Yerel MCP sunucusu denemesi (isteğe bağlı):** Mergen'i yeniden başlatın → Setup Center → "Local MCP server (stdio)" → ad `files`, komut `npx`, argümanlar (her satıra bir): `-y`, `@modelcontextprotocol/server-filesystem`, sonra paylaşmak istediğiniz klasörün tam yolu → **Ask for approval** → Onaylar'da komut satırını okuyup onaylayın. Listede "N read-only tools" görünmeli. `npx` paketi internetten indirir; paket adını kontrol edin. Kaldırmak için Remove.
25. **YENİ (2026-10-24) — Hazır workflow denemesi:** Mergen'i yeniden başlatın → `/store` → SKILL.md içe aktar kutusuna `marketplace/packages/morning-focus-plan/SKILL.md` içeriğini yapıştırın → Önizle → Kum havuzunda dene ve onaya gönder → Onaylar'dan onaylayın → `/store` → **Workflow'lar** → zaman `weekdays 08:30` hazır → **Zamanla**. Pazartesi 08:30'da plan gelmeli. Durdurmak için aynı satırda Durdur.
26. **YENİ (2026-10-24) — Sabit adımlı workflow denemesi:** Mergen'i yeniden başlatın → `/store` → **Sabit adımlı workflow'lar** → "Weekly report" → **Onaya gönder** → Onaylar'dan açın → **Şimdi çalıştır** → rapor bildirim olarak gelmeli ve notlara kaydedilmeli. Onay durağını görmek için "Meeting follow-up": önce bir toplantı kaydını sohbete ekleyin, ek kimliğini kutuya yazın → Şimdi çalıştır → Onaylar'da taslağı görüp onaylayın.
27. **YENİ (2026-10-24) — Toplantı bitince workflow (isteğe bağlı, Google Takvim bağlıysa daha iyi):** `/store` → Sabit adımlı workflow'lar → "After the meeting: follow-up draft" → Onaya gönder → Onaylar'dan açın. Bir sonraki takvim toplantınız bittikten yaklaşık 10–20 dakika sonra Onaylar'a takip taslağı gelmeli. Webhook denemek isterseniz "Build failure triage" şablonunu açıp satırdaki **Webhook anahtarı oluştur** düğmesinin gösterdiği `curl` komutunu bu bilgisayarda çalıştırın.
28. **YENİ (2026-10-24) — Koşullu adım denemesi:** `/store` → Sabit adımlı workflow'lar → "Build result router (webhook, with conditions)" → Onaya gönder → Onaylar'dan açın → satırdaki **Webhook anahtarı oluştur**. Gösterilen `curl` komutunu iki kez çalıştırın: önce gövdeyi `{"conclusion":"success"}` yapın (çalışma "Build passed, nothing to do." ile sessiz bitmeli, yapılacak eklenmemeli), sonra `{"conclusion":"failure","log":"test parser failed"}` (kısa açıklama gelmeli, yapılacaklara "Check the build failure" eklenmeli). **Geçmiş**'te atlanan adımlar "atlandı (koşul yanlış)" görünmeli.
29. **YENİ (2026-10-24) — Dosya ve e-posta tetikleyicili workflow denemesi:** `/store` → Sabit adımlı workflow'lar → "New PDF in Downloads → to-do" → Onaya gönder → Onaylar'dan açın → İndirilenler'e herhangi bir PDF kopyalayın → en çok ~10 dakika içinde yapılacaklara "Review the new PDF: …" eklenmeli. E-posta için (Gmail bağlıysa): "Invoice e-mail → short brief" → Onaya gönder → açın → kendinize konusu "Invoice test" olan, içinde tutar ve son ödeme tarihi geçen bir e-posta gönderin → ~10–20 dakika içinde "Invoice: …" bildirimi gelmeli; konusu fatura olmayan e-postalar tetiklemez, fatura olmayan içerik sessiz biter. Açtığınız andan önce gelen dosya/e-postalar tetiklemez.
30. **YENİ (2026-10-24) — Harici ajan (Claude Code / Codex) Mergen içinden (isteğe bağlı, yeniden başlatmadan sonra):** (a) **Önce Claude Code'un modelini düzeltin:** terminaldeki Claude Code'unuz şu an OpenRouter'a yönlendirilmiş ve ayarlı ücretsiz model (`poolside/laguna-m.1:free`) artık sunulmuyor; Mergen'in denemesinde Claude Code "400 … no longer available" dedi. Pro/Max aboneliğinizi kullanmak istiyorsanız `C:\Users\<siz>\.claude\settings.json` içindeki `env` bölümünden `ANTHROPIC_BASE_URL` ve `ANTHROPIC_DEFAULT_*_MODEL` satırlarını kaldırın (ya da OpenRouter'da çalışan bir model yazın), sonra terminalde `claude` → `/login` ile kendi hesabınızla girin ve kısa bir soru sorup çalıştığını görün. (b) Codex isterseniz: `npm install -g @openai/codex`, sonra terminalde `codex` → kendi girişiniz. (c) Mergen'i yeniden başlatın → HUD View → Developer → **Allow external agents** kutusunu işaretleyin → kutuya küçük bir istek yazın (ör. "README'ye bir satır ekle") → ajanı seçip **Run with external agent**. Çıktı Developer günlüğüne akar; bitince Onaylar'a "Mergen Code (Claude Code): apply…" kartı gelir; onaylayınca dosyalar yazılır, **Undo last apply** ile geri alınır. Kendi çalışma kopyanızda kaydedilmemiş değişiklik olan dosyaya ajan dokunursa kart oluşmaz (üzerine yazılmaz).
31. **YENİ (2026-10-24, 11. oturum) — Rehberli eşlik: Telegram botu (yeniden başlatmadan sonra):** Setup Center (`/setup`) → Bağlantılar → Telegram satırı → **Bana eşlik et (sesli, adım adım)**. Beklenen: sağ altta rehber paneli ("Adım 1/6"), çentikte aynı adım balonu ve adım **otomatik sesli** okunur (çentik kapalıysa HUD okur). (a) Paneldeki **Tamam / Geri / Tekrar** ile ilerleyin; 2. adımda Telegram'da BotFather açılmalı ve Telegram satırı vurgulanmalı. (b) Sesle deneyin: "Hey Mergen, tamam" / "geri" / "tekrar" / "rehberi durdur" (yanıttan sonraki birkaç saniyede uyandırma sözcüğü olmadan "tamam" da olur). (c) Çentikteki rehber balonuna tıklamak "tamam" demektir. (d) Belirteci kutuya kaydedince rehber kendiliğinden eşleştirme adımına, botunuza kodu gönderince bitiş adımına geçmeli. (e) **Sesi kapat** sesli okumayı durdurur. Mergen hiçbir düğmeye basmaz, belirteci görmez; Telegram hesabınız yine dondurulursa rehberin 1. adımındaki uyarıya bakın (uzun süredir kullanılan, gerçek numaralı hesap). Ayrıca bu düzeltmeyle proaktif çentik balonları (hata doktoru, odak bekçisi, öneri dürtmeleri) ilk kez gerçekten çentiğe ulaşacak.
33. **YENİ (2026-10-24, 12. oturum) — Ayarları sesle ve yazıyla değiştirme (V1; Mergen'i yeniden başlattıktan sonra, isteğe bağlı):** Tepsiden "Mergeni Yeniden Baslat" deyin. Sonra sohbet kutusuna yazın ya da "Hey Mergen" deyip söyleyin: (a) **"çentiği kapat"** → çentik kapanmalı, kartta "Geri al" çıkmalı; geri alın. (b) **"yanıt sesini değiştir"** → kartta kurulu sesler listelenmeli; sesle sorduysanız kart sesli okunmalı. (c) **"harcama tavanı ne?"** → günlük/haftalık/aylık tavanlar görünmeli. **"harcama tavanı günlük 2 dolar"** → tavanı yükseltiyorsa onay penceresi çıkmalı ("harcamayı etkiler, onaylıyor musunuz?"). Düşürmek pencere sormadan olur. (d) **"varsayılan modeli Gemini yap"** → onay penceresi çıkmalı; anahtarı girilmemiş bir model ("claude modeline geç") "önce anahtarını girin" demeli ve Dil modeli sayfasının düğmesini vermeli. (e) **"dili türkçe yap"** / "language english" → arayüz dili değişmeli. (f) **"mağaza"**, **"hafızayı aç"** → ilgili sayfanın "Aç" düğmesi gelmeli. Not: tepsideki iğne kaldırıldı; tepsiyi açık tutmak için kenardaki tutamağa tıklayın.
32. **YENİ (2026-10-24, 11. oturum) — Rehberli eşlik: dil modeli anahtarları ve Composio (yeniden başlatmadan sonra, isteğe bağlı):** (a) `/llm` sayfasının üstündeki **Bana eşlik et** satırından birini seçin (OpenRouter ücretsiz / Gemini / OpenAI / Anthropic). 1. adımda sağlayıcının anahtar sayfası varsayılan tarayıcıda açılmalı; tamam deyince sayfa **Anahtar ve ayar girişi** bölümüne kaymalı ve vurgulanmalı. Ayar adını seçip anahtarı yapıştırıp kaydedince rehber kendiliğinden sonraki adıma geçmeli. OpenRouter'da adres ve model adı için paneldeki **Kopyala** düğmesini kullanın. Son adımda Sağlayıcılar tablosundaki **Dene** kısa yanıt vermeli; vermezse Mergen'i yeniden başlatıp tekrar deneyin ve sonucu not edin. (b) Setup → Bağlantılar → Composio satırı ya da 9. bölümdeki **Walk me through it**: Composio açılır, anahtarı 9. bölüme kaydedince ve bir uygulamayı (ör. Gmail) bağlayınca rehber kendiliğinden ilerlemeli. Hesap açma, ödeme, kredi ve izin ekranları sizde; Mergen anahtarı görmez.
34. **YENİ (2026-10-24, 12. oturum) — Ekran okuyucu turu ve sonuç kartları (U2+V4; isteğe bağlı, sayfalar statik dosya olduğu için yeniden başlatma gerekmez, HUD sayfasını yenilemek yeter):** (a) Windows'ta **Ctrl+Win+Enter** ile Ekran Okuyucusu'nu açın, HUD'da tepsiden bir alt sayfa açın (ör. Sosyal taslaklar, Kurulum sihirbazı) ve yalnız **Tab** tuşuyla gezin: her kutu ve düğme bir adla okunmalı ("Platform", "Konu…", "Kapat" gibi); adsız ("düğme", "düzenle") okunan bir yer görürseniz sayfa adını not edin. Tekrar Ctrl+Win+Enter ile kapatın. (b) Developer görünümünde test-düzelt döngüsü bittiğinde ana HUD'un sağ altında **sonuç kartı** çıkmalı (geçti / düzeltme olmadan bitti / durduruldu); ✕ ile kapanır. Uzun bir iş (ör. görsel üretimi) bitince de "İş bitti · süre" kartı çıkar. (c) `/store` → "Bu bilgisayardaki skill'ler" → uyarlama sırasında geçen saniye görünür, bitince sayfada sonuç kartı ve Onaylar bağlantısı çıkar.
35. **YENİ (2026-10-25, 12. oturum) — Tek Ayarlar sayfası (U3; Mergen yeniden başlatıldıktan sonra):** Tepsiden "Mergeni Yeniden Baslat" deyin. Sonra HUD tepsisi → SYSTEM → **Settings / Ayarlar** (ya da üst kutuya "ayarlar" yazın). Bakın: (a) üstte "Mergen hazır mı?" kartı; (b) arama kutusuna "tema" yazınca yalnız tema satırı kalır; (c) Görünüm ve ses → Yoğunluk'u değiştirip geri alın; (d) Model ve maliyet → varsayılan modeli değiştirmeye kalkınca onay penceresi çıkmalı (Hayır deyin). Garip görünen bir satır olursa sayfa adını ve satırı not edin. *(2026-10-25: Mergen bu oturumun başında yeniden başlatıldı; `/settings` açılıyor, deneyebilirsiniz.)*
36. **YENİ (2026-10-25, 12. oturum) — Sesle gezinme (V3; Mergen bir kez daha yeniden başlatıldıktan sonra):** Tepsiden "Mergeni Yeniden Baslat" deyin. Sonra ekrana bakmadan "Hey Mergen" deyip sırayla deneyin: **"onaylarımı oku"** (numaralı kısa liste gelmeli; onay vermez), **"ikinciyi aç"** (Onaylar sayfası HUD içinde açılmalı), **"bu sayfada ne var"**, **"geri"** (sayfa kapanmalı), **"önerileri oku"** → **"birinciyi oku"**, **"rehberleri oku"** → **"birinciyi aç"** (rehber başlamalı; "rehberi durdur" ile kapatın), **"Ayarlar'ı aç"**, **"nerede kalmıştım"**, **"ne yapabilirim"**. Hepsi dil modeli çağırmadan anında yanıtlanmalı. Yanlış anlaşılan cümleyi not edin.
37. **YENİ (2026-10-25, 12. oturum) — Erişilebilirlik ayarları (V6; isteğe bağlı, 36 ile aynı yeniden başlatmadan sonra):** HUD'da **Ctrl+Alt+A** basın: "Erişilebilirlik açık…" sesli söylenmeli, animasyonlar azalmalı. Sonra (a) Mergen'e görsel üretmek gibi uzun bir iş verin: bitince "İş bitti…" sesli söylenmeli; (b) onay isteyen bir iş verin: "Yeni onay bekliyor…" söylenmeli; (c) bir sayfa açın: adı söylenmeli; (d) bildirimler ve onay kartı daha uzun ekranda kalmalı. Ayarlar → **Erişilebilirlik** grubunda her anahtar ayrı açılıp kapanmalı; "erişilebilirliği kapat" deyince hepsi kapanmalı. Kill switch açıkken bir iş isteyin: bildirimde kod (`KILL_SWITCH_ACTIVE`) yerine "Acil durdurma açık…" cümlesi görünmeli.
38. **YENİ (2026-10-25, 14. oturum) — Sesli onay (V2; Mergen bir kez daha yeniden başlatıldıktan sonra):** Tepsiden "Mergeni Yeniden Baslat" deyin. Mergen'e onay isteyen geri alınabilir bir iş verin (ör. "masaüstündeki deneme.txt dosyasını Belgeler'e taşı"). Sonra ekrana bakmadan: **"Hey Mergen, onayla"** → Mergen işi okur ve "evet onayla deyin" der → **"Hey Mergen, evet onayla"** → iş çalışmalı. Geri alınamaz bir iş için (ör. bir e-posta taslağını gönderme) Mergen **iki haneli bir kod** söyler: **"Hey Mergen"** deyip kodu söyleyin (ör. "kırk yedi" ya da "dört yedi"). Ayrıca deneyin: yanlış kod → onay verilmemeli; Mergen kodu söyledikten sonra 40 saniye bekleyin → "süre doldu"; "Hey Mergen" demeden, Mergen'in yanıtından hemen sonra kodu söylemek → "önce Hey Mergen deyin"; "onaylarımı oku" → "ikinciyi onayla" ya da "birinciyi reddet". Para/trade ve güvenlik işleri sesle onaylanmamalı (Onaylar sayfası açılır). Günlükte (Onaylar geçmişi / denetim) karar "[voice]" ile görünmeli.
39. **YENİ (2026-10-25, 14. oturum) — Sesli kurulum (V7; 38 ile aynı yeniden başlatmadan sonra):** "Hey Mergen, sesli kurulum" deyin. Dil modeli bağlıysa Telegram sorulur ("geç" deyin ya da "evet" ile rehberi başlatın), sonra "Beni tanı" soruları tek tek gelir: yanıtlayın, istemediğinize "geç" deyin, saat sorusuna "dokuz" deyin. Yarıda "kurulumu bitir" deyip sonra "kuruluma devam" ile sürdürün. Sonunda "Kurulum tamam" denmeli; Ayarlar ya da "beni tanı" ile yanıtlar görünmeli. Ayrıca HUD'da **Ctrl+Alt+A** ya da Ayarlar → Erişilebilirlik → **Kolay okuma** (V5) ile yazıların büyüyüp koyulaştığını; masaüstü kısayolunun artık telefon sayfasını değil tam HUD'u açtığını kontrol edin. İngilizce de denenebilir: "Hey Mergen, start setup" dediğinizde sorular İngilizce gelir ("casual / formal", "nine am" gibi yanıtlar kaydedilir).
40. **YENİ (2026-10-25, 15. oturum) — Nixy cam görünümü (U7, seçenek N3) için pywebview kurulumu:** N3'ü seçtiniz; çentik HTML olarak WebView2 ile çizilecek. Bunun için yeni bir Python paketi gerekiyor ve geliştirme asistanının kurmasına izin verilmedi. Nasıl yapılır: Windows'ta PowerShell açın ve şu komutu tek satır olarak yapıştırıp Enter'a basın: `& "E:\MERGEN\skills\wake\.venv\Scripts\python.exe" -m pip install "pywebview==5.4"` — sonunda "Successfully installed ..." yazmalı. WebView2 bu bilgisayarda zaten kurulu. Bitince sohbete "pywebview kuruldu" yazın; prototip ondan sonra çalıştırılıp önce/sonra görüntüsü size onaya sunulur. Kurulum Mergen'i durdurmaz; mevcut çentik olduğu gibi çalışmaya devam eder.
41. **YENİ (2026-10-25, 15. oturum) — Yeni Nixy çentiği (HTML, cam görünüm, HUD parçacıkları):** Mergen'i yeniden başlatın (38–39 ile aynı yeniden başlatma yeter). Açılıştan ~7 saniye sonra çentik yeni görünüme geçer; o arada eski görünüm görünebilir, normaldir. Deneyin: imleci ekranın üst ortasına götürüp çentiği açın; "Not al", hızlı eylemler, aşağı kaydırınca göz atma, bir onay kartı (Onayla/Reddet), sohbet kutusuna yazıp Enter, sağ tık menüsü. Bir sorun olursa çentik kendiliğinden eski görünüme döner; tamamen eskiye dönmek için Mergen'in ortamına `MERGEN_NOTCH_WEB=0` yazılır (bana söylemeniz yeter).
42. **YENİ (2026-10-25, 16. oturum) — Kod modu (Developer görünümü) denemesi; dosya ağacı için bir yeniden başlatma:** Mergen'i yeniden başlatın (38–41 ile aynı yeniden başlatma yeter). Sonra HUD'da görünümü **Developer** yapın ve deneyin: (a) üstteki kızıl bağlam çubuğu (proje, dal, model, bugünkü harcama; tıklayınca ilgili sayfa açılır); (b) sol bölmede **Proje dosyaları** ağacı — klasöre basınca açılır, dosyaya basınca komut kutusuna `@dosya` yazılır; (c) komut kutusunda `@` yazıp Tab ile dosya tamamlama; (d) Enter = Sor, Ctrl+Enter = Öner, `/` ile komut listesi, boş kutuda `?` kısayollar; (e) bir değişiklik önerdirin (Ctrl+Enter, ör. "README'ye bir satır ekle") → sağ bölmede **Diff** sekmesi açılır; `j/k` dosya, `u` görünüm, `a` onaya gönder. Hiçbir şey onaysız yazılmaz. Ağaç yeniden başlatmadan önce "Mergen bir sonraki açılışta etkinleşir" der, normaldir.
43. **BİTTİ (2026-10-25) — Gömülü terminal paketleri kuruldu** (`node-pty@1.1.0`, `@xterm/xterm@6.0.0`, `@xterm/addon-fit@0.11.0`; 17. oturumda doğrulandı).
44. **YENİ (2026-10-25, 17. oturum) — Gömülü terminali denemek (bir yeniden başlatma):** Mergen'i yeniden başlatın (yeni uçlar ancak öyle etkin olur). **Nasıl:** (1) HUD'da Developer görünümüne geçin; Mergen Code'da proje klasörü seçili olmalı (İzinler sayfası). (2) Sağ bölmede **Terminal** sekmesine basın ya da Ctrl+` (Ctrl ile Tab'ın üstündeki tuş). (3) "Terminali aç" → proje klasöründe PowerShell açılır; `dir` yazıp Enter'a basın. (4) "Terminali kapat" ile kapatın; sonra "Claude Code'u başlat" deneyin: Claude Code bu terminalde açılır (girişi daha önce kendi terminalinizde yaptıysanız doğrudan çalışır). (5) Onaylı test çalıştırmada (Mergen Code "Testleri çalıştır") Çıktı artık renkli gelir: geçen yeşil, kalan kızıl. (6) Bir sorun görürseniz (yazı gecikmesi, renk, boyut, Türkçe karakter) söyleyin. Not: Mergen terminale hiçbir şey yazmaz ve çıktıyı okumaz/saklamaz; sayfayı yenilerseniz "Terminali aç" açık terminale yeniden bağlanır ama önceki satırlar gelmez.
45. **YENİ (2026-10-25, 17. oturum) — Yeni video hattının ilk gerçek render provası (bir yeniden başlatma; 44 ile aynısı yeter):** Video hattı (ses mastering, kinetik altyazı, emoji, ekran kartıyla kodlama, meta paketi) testlerden geçti ama hiç gerçek video üretilmedi. **Nasıl:** (1) Mergen'i yeniden başlatın. (2) HUD'da Studio'dan bir kısa video isteyin (ör. "AI kanalı için Claude Code hook'ları hakkında kısa video"); render onay kartı gelince onaylayın. (3) Video bitince izleyip şunlara bakın: ses temiz ve dengeli mi (çok yüksek/boğuk değil), cümle araları doğal mı (aşırı kırpılmış değil), altyazıdaki emoji'ler renkli mi (kutucuk □ değil), 12–15. saniyede merak cümlesi ve ardından "kaydet" cümlesi doğal mı, son sahnede "takip et" yerine paylaşım çağrısı var mı. (4) Videonun klasöründe `metadata.json` oluşmuş mu; içindeki üç başlık dil modelinin yazdıkları mı ("Nobody expected this … to do this" kalıbı değil). (5) Sorun görürseniz ne gördüğünüzü söyleyin; render süresini de not edin (ekran kartıyla hızlanma beklentisi 3–5 kat).
60. **BİTTİ (2026-11-05):** kullanıcı uygulamanın tarayıcısında YouTube'a girdi, asistan Ses Kitaplığı'ndan 32 sözsüz, atıf gerektirmeyen parça indirip ton klasörlerine yerleştirdi (her birine 8) ve her klasöre `LISANS.txt` yazdı. Eski `output*.mp3` dosyalarını isterseniz kendiniz başka yere taşıyın (ton bulunamayan videolarda hâlâ kullanılır). Eski açıklama: **Video müzik kitaplığını doldurun (bilgisayardan, ~20 dk; acele yok):** Mergen artık videonun tonuna göre müzik seçiyor ama klasörler boş; dolana kadar eski genel parçalar (lisansı bilinmeyen) kullanılır. **Nasıl:** (1) YouTube Studio → soldaki menü **Ses Kitaplığı** (Audio Library) → "Ücretsiz müzik" sekmesi; filtreden **Lisans türü: atıf gerekmez** seçin. (2) Ruh hâli filtresiyle her klasör için 3–6 parça indirin: **Dark/Dramatic → `E:\MERGEN\mergen-os\studio\music\gerilimli`**, **Bright/Happy (hareketli) → `enerjik`**, **Inspirational → `ilham`**, **Calm → `sakin`**. (3) Her klasöre `LISANS.txt` adlı bir metin dosyası koyun, içine şunu yazın: `YouTube Ses Kitaplığı, atıf gerekmez`. Bu satır videonun lisans kaydına geçer, kalite kapısı uyarı vermez. Ayrıntı: `studio/music/OKU.md`. İsterseniz sonra eski `output*.mp3` dosyalarını kendiniz başka bir klasöre taşıyın (asistan dosyalarınızı taşımaz).
63. **YENİ (2026-11-06 akşam) — Telefonda 12 dil ve sadeleştirilmiş Bugün sekmesini deneyin (5 dk; Mergen yeniden başlatıldı):** Telefonda `/m` sayfasını yenileyin. (a) **Bugün** sekmesinde ana kartlar (Sabah Özeti, Bilgisayarda Açık, Hızlı İşler, Dil Modeli Kredisi, Sıradaki Görevler) üstte, diğer dört kart (Geçen Hafta, Ekip, Gelir Hedefleri, Sistem Durumu) alttaki **Gelişmiş** başlığının altında kapalı durmalı. (b) Bilgisayardaki HUD'dan ya da Ayarlar'dan dili sırayla **English**, **العربية** (Arapça — sayfa yönü sağdan sola `rtl` olmalı) ve istediğiniz diğer dillere çevirip `/m` sayfasını yenileyin: sekme adları, düğmeler, EKRAN, sesli giriş ve Gelişmiş bölümü seçilen dilde görünmeli. (c) Üstteki **EKRAN**, **zil (bildirim)**, sohbet içindeki **mikrofon** ve `/oku` kısayollarının eskisi gibi çalıştığını kontrol edin. Çevrilmemiş ya da taşan bir metin görürseniz hangi dilde olduğunu bana yazın.
64. **YENİ (2026-11-06 gece) — Yeni menüyü gezme, iki rehberi dinleme, iş bitti kartından video açıp kapatma (10 dk):** (a) **Yeni menüyü gezme ve sadeleştirme:** HUD üst sırasını (en çok 7 birincil düğme), çekmeceyi (en çok 22 giriş) ve Sistem merkezini (`/hub`) inceleyin. Tüm 47 sayfanın eski URL'leri korunarak sadeleştirilmiş haliyle açıldığını, "Gelişmiş" detaylarının varsayılan kapalı olduğunu ve koyu temanın birebir korunduğunu gözlemleyin. (b) **İki rehberi dinleme:** Hesaplar (`/accounts`) ve Bağlantılar (`/integrations` / `/connections`) sayfalarındaki "Rehberi dinle" düğmesine basarak Nixy'nin sesli eşliğini baştan sona dinleyin; durdur/kapat ile kontrol edin. (c) **İş bitti kartından video açıp kapatma:** Kısa bir render işi ya da tamamlanmış bir video işi sonrasında HUD sağ altta beliren sonuç bildirim kartına tıklayın; modal video oynatıcısının (`MergenMedia.openBox`) açıldığını, Escape veya kapatma butonuyla sorunsuz kapandığını doğrulayın.
62. **GÜNCELLENDİ (2026-11-06 gece) — Gerçek mikrofonla sesli ve 12 dilli kurulumu deneyin (15 dk; Mergen yeniden başlatıldı):** Tarayıcıda `http://localhost:3000/welcome` açın. (a) Sağ üstte **Sesle kur**'a basın, gerçek mikrofonla konuşun ve izin sorulunca "İzin ver" deyin; adınızı, şehrinizi, hedefinizi ve çalışma saatlerinizi ("akşam dokuzda bitiririm" gibi) söyleyin. Her yanıttan sonra Mergen "anladığım şu, doğru mu?" diye okumalı; "evet" / "hayır" / "geri" / "tekrar" deneyin. Kurulumu sonuna kadar götürseniz dahi mevcut gerçek kullanıcı profilinizin üzerine yazılmaz (korumalıdır). Önce Türkçe, sonra dil seçiciden English ile baştan sona. (b) Mikrofon iznini bir kez **reddedin**: sayfa kısa bir notla tıklamalı akışa dönmeli. (c) Dili Arapça ya da Japonca yapın: yazı ve ses uyumlu mu, Arapçada sayfa sağdan sola mı. (d) Ad önerisi Windows hesap adınızdan mı geliyor ("“X” kullan" düğmesi). (e) Bitince HUD da seçtiğiniz dile geçti mi. (f) Ekran okuyucu (Narrator: Win+Ctrl+Enter) açıkken bir tur. API anahtarı adımında mikrofon açılmaz; bu bilerek böyle. Çalışmayanı ve ekrandaki mesajı bana yazın.
61. **YENİ (2026-11-06) — Tek tıkla kurulumu temiz bir yerde deneyin (lansman kapısı G2, 15 dk):** Depoyu zip olarak başka bir klasöre çıkarın — en iyisi Node kurulu olmayan başka bir Windows kullanıcı hesabında ya da başka bir bilgisayarda. Zip'i GitHub'dan değil, bu bilgisayarda `git archive --format=zip -o mergen-deneme.zip HEAD` ile alabilirsiniz (ya da bana "deneme zip'i hazırla" deyin). `Install-Mergen.cmd` dosyasına çift tıklayın, soruları varsayılanla geçin. Beklenen: Node indirilir ("Checksum OK"), paketler kurulur, masaüstünde "Mergen OS" kısayolu çıkar, tarayıcıda hoş geldin sayfası açılır. Takıldığınız adımı ve ekrandaki mesajı bana yazın. (Bu bilgisayarda çalışan Mergen'e dokunmaz; ayrı klasör kendi verisini kullanır, ama aynı anda açılırsa 3000 portu dolu olur: önce çalışan Mergen'i kapatın ya da denemeyi başka bilgisayarda yapın.)
60. **YENİ (2026-11-06) — Vizyon özelliklerini deneyin (15 dk, Mergen yeniden başlatıldıktan sonra):** (a) "1250 euro kaç TL" yazın: birkaç saniyede kaynak (TCMB) ve kur tarihiyle yanıt gelmeli. (b) Telefondan bir makaleyi Paylaş → Mergen; kutuda `/oku …` görünür, gönderin; sohbete `/oku` yazınca liste gelir. (c) `/goal Bu hafta Mergen AI kanalı için 2 video fikri hazırla` yazın, sonra `/goal durum`. (d) Sohbete "canlı denemeyi çalıştır" yazın (birkaç dakika, ~16 model isteği); sonuç `/self-test` sağlık kaydında ve kart olarak görünür. (e) **YouTube'u yeniden bağlarken:** bir videoyu yayınladığınızda altyazının (İngilizce + çeviriler) YouTube Studio → Altyazılar'da göründüğünü kontrol edin; görünmüyorsa altyazı yükleme ek izin (`youtube.force-ssl`) istiyor demektir, bana söyleyin. (f) İsteğe bağlı: Kurulum sayfasından OpenAI uyumlu uç anahtarı üretip Open WebUI'ye bağlayın (`docs/OPENAI-COMPAT.md`). (g) İsteğe bağlı: Mağaza → "Başka asistandan geçiş" ile Claude Code hafızanızı önizleyin (yalnız seçtikleriniz alınır).
59. **YENİ (2026-11-05 gece) — Yeni sohbet komutlarını ve tek konuşmayı deneyin (5 dk, Mergen yeniden başlatıldıktan sonra):** (a) Telegram'dan Mergen'e bir şey yazın; HUD sohbetinde ve telefonda aynı mesaj ve yanıt görünmeli, sonra HUD'dan "az önce Telegram'da ne sordum?" diye sorun. (b) Sohbete `/bütçe` yazın: günlük/haftalık/aylık harcama ve Token Saver durumu gelir (tavan girilmemişse bunu söyler). (c) `/tarz ekle Kısa yaz, madde işareti kullanma` yazın, sonra bir soru sorun; yanıtın tarzı değişmeli. `/tarz` listeyi gösterir, `/tarz çıkar 1` çıkarır. (d) Telefonun bildirimi kapalıyken üretilen video bildirimi Telegram'a düşmeli. Telefon ekranı artık HUD yazı tipiyle, eşit boyda üst düğmelerle ve arka plan parçacıklarıyla görünür.
58. **YENİ (2026-11-05 akşam) — Telefonda yeni işlevleri deneyin (10 dk, Mergen yeniden başlatıldıktan sonra):** Telefonda Mergen uygulamasını kapatıp yeniden açın. (a) Sağ üstte **EKRAN** düğmesi: PC ekranı canlı gelmeli; dokunmak sol tık, basılı tutmak sağ tık, alttaki kutuya yazıp Gönder PC'ye yazar. Ekran gelmezse görünen hata metnini söyleyin (PC Use izni kapalıysa öyle der). (b) Bilgisayardaki HUD'a bir mesaj yazın: birkaç saniye içinde telefonun sohbetinde de görünmeli. (c–d) Sağ üstteki **zil** düğmesine basın: izin isterse **İzin ver**; "Deneme bildirimi gönderildi" yazmalı ve telefona bildirim düşmeli. Gelmezse ekrandaki metni olduğu gibi söyleyin (neden yazar). Zil kırmızıysa izin engellidir: Chrome'da adres çubuğundaki kilit > İzinler > Bildirimler > İzin ver. (e) Sohbet kutusunun yanındaki mikrofona basın: kayıt şeridi sohbetin içinde açılır, konuşup **GÖNDER**. (Ek) Bir onay bildirimine dokunun: doğrudan o onay kartı vurgulu açılmalı. Tailscale'i kapatınca ~8 sn içinde kırmızı "Mergen'e ulaşılamıyor" şeridi çıkmalı, açınca kalkmalı. Ayrıca sohbette `/hafıza` yazın: hafıza özeti gelmeli (model çağrılmaz).
57. **YENİ (2026-11-05) — Gece denemesinin Gmail taslağını silin (1 dk):** Gmail → Taslaklar → konusu "Yarınki Toplantının Ertelenmesi" olan taslak (alıcı `ayse@example.com`, gece denemesinde oluştu, gönderilmedi) → seçin → **Taslakları sil**. Yerel deneme kayıtlarını asistan temizliyor.
56. **BEKLİYOR (2026-11-04) — Ücretsiz bulut görseli için Cloudflare hesabı (bilgisayardan, ~5 dk; acele yok):** Ücretsiz görsel kaynağı olarak Cloudflare Workers AI (FLUX.1 schnell, Apache 2.0, ticari kullanım serbest; günlük ücretsiz kota) önerildi; kod henüz **yazılmadı**, siz "başla" deyince yazılacak (anahtar girilene kadar kapalı, kota bitince yerel SDXL). **Nasıl:** (a) dash.cloudflare.com → ücretsiz hesap açın. (b) Sol menü → **Workers AI** → "Use REST API" → **Create a Workers AI API Token** (yalnız Workers AI izni). (c) Aynı sayfadaki **Account ID**'yi kopyalayın. (d) `.env` dosyasına `CLOUDFLARE_ACCOUNT_ID=` ve `CLOUDFLARE_AI_TOKEN=` satırlarını kendiniz yazın (değerleri sohbete yazmayın). (e) Mergen'e "Cloudflare görselini bağla" deyin. Not: OpenRouter'da ücretsiz görsel modeli yok (2026-11-04'te 12 görsel modelin hepsi ücretli).
55. **YENİ (2026-11-04) — Pexels anahtarını yenileyin (5 dk):** 16:52'de sohbete yazdığınız Pexels anahtarı, kalkan o biçimi tanımadığı için yerel günlüğe düz metin yazıldı ve büyük olasılıkla bulut modeline de gitti (kalkan artık bu biçimi yakalıyor). (a) pexels.com → giriş → **Image & Video API** sayfası → anahtarı yenileyin (Regenerate) ya da yeni anahtar alın. (b) Yeni anahtarı **sohbete değil**, HUD → Setup Center → stok görsel (Pexels) adımındaki alana yapıştırın. (c) İsterseniz `logs/mergen.log` dosyasını Mergen kapalıyken kendiniz silin (asistan günlük silmez).
54. **YENİ (2026-11-04) — Açık depoyu GitHub'a koyun (hazır, push sizde):** Temiz kaynak `E:\MERGEN\mergen-os-public` klasöründe, tek ilk commit ("Mergen OS: ilk acik surum"); trade kodu, ccxt, iç çalışma notları, `vault/`, `data/` ve kişisel izler yok, testler geçti. Eski depo özel kalır. (a) GitHub'da **New repository** → ad (ör. `mergen-os`) → **Public** → README/lisans **eklemeden** oluşturun. (b) Sayfanın gösterdiği "push an existing repository" komutlarını `E:\MERGEN\mergen-os-public` içinde çalıştırın (`git remote add origin …` ve `git push -u origin main`). (c) Sonra 53(b) CLA Assistant. Yeni sürüm gerektiğinde asistan `node scripts/public-export.js <boş-klasör>` ile kopyayı yeniden üretir.
53. **YENİ (2026-11-04) — Lisans için iki adım (depo herkese açılmadan önce):** Lisans kararınız uygulandı: AGPL-3.0 + ticari lisans + katkı sözleşmesi (`LICENSE`, `NOTICE`, `CLA.md`, `COMMERCIAL-LICENSE.md`). (a) **Adın yazımı:** `NOTICE`, `CLA.md` ve `COMMERCIAL-LICENSE.md`'de telif sahibi "Yasin Uçğun" yazıyor; resmi kimliğinizdeki yazımla aynı değilse asistana söyleyin. (b) **CLA Assistant kurulumu (depo açılınca, bir kez):** tarayıcıda `cla-assistant.io` → "Sign in with GitHub" → Mergen deposunu seçin → "CLA" olarak depodaki `CLA.md`'nin gist kopyasını bağlayın (sayfa adım adım gösterir) → "Link". Bundan sonra her yeni katkıcıya ilk PR'ında imza sorulur. (c) İsteğe bağlı: ticari lisans için ayrı bir iletişim e-postası açarsanız `COMMERCIAL-LICENSE.md`'deki "GitHub'da kayıt açın" satırı onunla değiştirilir.
52. **YENİ (2026-10-31) — Canlı deneme raporundan kalanlar (`docs/CANLI-DENEME-2026-10-31.md`):** (a) Telegram bot anahtarı geçersiz: Setup Center → Bağlantılar → Telegram → yeni anahtarı girin. (b) YouTube/Google bağlantısının süresi dolmuş: Setup Center → Bağlantılar → YouTube → yeniden bağlayın. (c) Program öğretici ücretsiz modelde çerçeveyi çizmedi: "modelsiz hızlı yol" mu "zor görev modeli" mi istediğinizi asistana söyleyin. (d) Vertex imza düzeltmesi asistan tarafından yeniden başlatılıp doğrulandı; sizin yapmanız gereken yok.
51. **YENİ (2026-10-31) — Program öğretici denemesi (yeniden başlatmadan sonra):** (a) Mergen'i yeniden başlatın (Nixy de yeniden açılır). (b) Paint'i açın. (c) Mergen'e yazın ya da söyleyin: **"Paint'te yazı eklemeyi bana ekranda göster"**. (d) Beklenen: Paint'teki "Metin" düğmesinin çevresinde titreşen mavi bir çerçeve, ok ve kısa bir etiket. Mergen tıklamamalı. Çerçeve, düğmeye bastığınızda, Esc'de ya da yaklaşık 15 saniye sonra kaybolmalı; tıklamalar çerçevenin içinden geçmeli. (e) "Tamam" deyin; Mergen sıradaki adımı göstermeli. (f) Çerçeve kaymışsa (ekran ölçeği %125/%150 gibi) ya da hiç çıkmadıysa bunu not alın ve asistana söyleyin.
50. **YENİ (2026-10-31) — Tarayıcıdaki parolaları Mergen Kasa'ya aktarın (yeniden başlatmadan sonra):** (a) Mergen'i yeniden başlatın. (b) HUD → Hesaplar (`/accounts`) → kasanın kilidini açın (kasa yoksa önce ana parolayla oluşturun). (c) Tarayıcıda parolaları dışa aktarın: Chrome → Ayarlar → Otomatik doldurma ve şifreler → Google Şifre Yöneticisi → Ayarlar → Şifreleri dışa aktar (Edge: Ayarlar → Profiller → Parolalar → "…" → Dışarı aktar). (d) Hesaplar sayfasında **"Dışa aktarılan dosyayı bul"** → **Aç** → aktarmak istediklerinizi işaretleyin → **Seçilenleri kasaya aktar**. (e) Çıkan **"Dosyayı Geri Dönüşüm Kutusu'na at"** düğmesine basın ve kutuyu boşaltın (dosyada parolalar düz yazıyla durur). (f) Hesap listesindeki 52 `stress-…` kaydı 30 Ekim'deki bir denemeden kalmış görünüyor; temizlenmesini isterseniz asistana söyleyin.
49. **YENİ (2026-10-31) — Lansman kararları (`docs/LAUNCH-PLAN.md` §9):** (a) **Lisans/ticari model (KARAR VERİLDİ 2026-11-04: AGPL-3.0 + ticari + CLA; bkz. 53):** açık çekirdek, kaynağı görünür ya da kapalı — asistana yazın. (b) **Marka kontrolü:** TÜRKPATENT (turkpatent.gov.tr → Marka Araştırma) ve EUIPO'da "Mergen" adını 9. ve 42. sınıflarda aratın. (c) **Alan adı:** bir alan adı satıcısında `mergen.ai`, `mergenos.com`, `mergen.app` uygunluğuna bakın; seçtiğinizi siz satın alın. (d) Aynı kullanıcı adını YouTube, X, Instagram, TikTok, LinkedIn'de ayırın. (e) Tanıtımda yüzünüz/sesiniz görünsün mü; topluluk Discord mu Telegram mı.
48. **YENİ (2026-10-30) — GitHub'da özel depo (isteğe bağlı, sizin onayınızla):** Depo hazır (lisans, güvenlik dosyası, kişisel adres temizlendi). (a) github.com → sağ üst **+** → **New repository** → ad `mergen-os` → **Private** seçin → README/LICENSE eklemeden **Create**. (b) Sayfadaki adresi asistana verin ve "push et" deyin; asistan `git remote add` ve ilk push'u yalnız bu onayla yapar. (c) Depo sonradan herkese açılacaksa önce asistana "geçmişi temizle" deyin: geçmişteki 36 MB `.exe` ve 6,6 MB video için temiz geçmişle yeni depo ya da force push (ayrı onay). (d) APK'yı GitHub'da derletmek isterseniz: Settings → Secrets and variables → Actions → imza anahtarı bilgilerini siz girin (asistan anahtar görmez).
47. **GEÇERSİZ (2026-11-04: Nixy Flutter uygulaması bırakıldı; telefonda PWA kullanılır, bu adım yapılmaz) —** Nixy telefon uygulaması için imza anahtarı ve canlı deneme:** (a) **İmza anahtarı (bir kez):** `apps/nixy_mobile/android` klasöründe bir komut satırı açın ve `keytool -genkey -v -keystore nixy-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias nixy` çalıştırın (parolayı siz seçin, bir yere yazın). Aynı klasöre `key.properties` adlı bir dosya açıp dört satır yazın: `storePassword=…`, `keyPassword=…`, `keyAlias=nixy`, `storeFile=../nixy-release.jks`. İkisi de git'e girmez. Bu dosya yoksa APK eskisi gibi deneme anahtarıyla imzalanır (mağazaya yüklenemez). (b) **Bağlantı denemesi:** yeni APK'yi kurun; telefon ve bilgisayar aynı Wi-Fi'dayken HUD → Uzak erişim → QR ile eşleştirin. Bağlanmazsa hangi adresi gösterdiğini not alın. Yerel ağ ve Tailscale adresleri dışındaki adreslere uygulama bilerek bağlanmaz.
46. **YENİ (2026-10-25, 17. oturum) — Video büyüme özellikleri, yeni tur (45 ile aynı yeniden başlatma yeter):** (1) **Uzun videodan kısa video:** Studio'da hazır bir uzun video varsa sohbette "#<no> numaralı uzun videomu kısa videolara böl" deyin; onay kartını onaylayın; videonun klasöründe `shorts/1`, `shorts/2`… oluşur (her birinde video, `metadata.json`, `platform_qc.json`). İzleyip altyazının düğmelerin altında kalmadığına bakın. (2) **İzleyici kaybı (isteğe bağlı):** Bugün → Aktivasyon İstekleri sayfasında "YouTube Analytics (salt-okunur)" amacını açın, sonra Ayarlar → Hesaplar ve bağlantılar'dan kanalı **yeniden bağlayın** (Google izin ekranında yeni izni onaylayın; önceki yükleme izni korunur). Birkaç saat sonra Öneriler'de "İzleyiciler en çok N. saniyede ayrılıyor" kartı çıkar. (3) **Öneri kartları:** Bugün → Öneriler: izleyici soruları, başlık önerisi, en iyi yayın saati — veri biriktikçe (en az 3–6 yayınlanmış video) görünür. (4) **Tur:** Yardım → Mergen turu (15 adım, yeni düzen). (5) Gelen Kutusu ve Sistem merkezi pencerelerinde üstte başlık şeridi ve "HUD'a dön" düğmesi olmalı.

> Biten (bilgi): Studio/uzun video yayın köken kaydı yazılıyor (`0902ec6`); yayın için render'ı Onaylar ekranından onaylayın.

## Durum özeti

**Sıralı kalanlar (2026-10-24, 10. oturum).** Z = yukarıdaki Zorunlu listedeki numara, T = aşağıdaki "Nasıl yapılır" bölümündeki numara. Eskimiş satırlar (T1, T4, T13, T16, T29, T9a–T9c) kullanıcı onayıyla çıkarıldı; Telegram adımları T30'a taşındı.

**Bitenler:** Z1, Z3, Z4, Z5, Z7, Z8, Z9, Z10, Z11a, Z12, Z13, Z14, Z20, Z22, Z23, Z25, Z26, Z28, Z29 (dosya), T2, T3, T23.

| Öncelik | No | Adım | Süre | Durum |
|---|---|---|---|---|
| 1 Güvenlik | Z2 | `E:\MERGEN\mergen-anahtarlar.ps1` içindeki anahtarları kasaya girin, dosyayı kendiniz silin; `mergen-rdp-ac.ps1` ve depo dışı `vault\` için karar verin | 5 dk | Bekliyor (dosya hâlâ diskte) |
| 2 Hesap bağlama | T30 / Z6 | Telegram botu: Setup Center (127.0.0.1:3000/setup) → Bağlantılar → Telegram satırındaki QR'ı telefonla okutun, BotFather'da `/newbot` (ya da `/mybots` → API Token), belirteci kutuya yapıştırıp Kaydet, 6 haneli kodu bota gönderin | 10 dk | **Askıda (kullanıcı, 2026-10-24):** jeton girilince Telegram hesabı birkaç dakika içinde donduruluyor; zorlanmadı. Açılışta "Unauthorized" (jeton geçersiz). Alternatif: SESSION-HANDOFF §7 |
| 2 Hesap bağlama | T9 / Z6 | YouTube kanallarını aç ve bağla (4 kanal) | 45 dk | **Yarım, bilerek arayla (kullanıcı 2026-10-24: ban yememek için kanallar aralıklı açılıyor):** ayrı Mergen Google hesabı, Cloud projesi ve Masaüstü istemcisi hazır; Mergen AI ve Mergen Markets açıldı ve bağlandı. Kalan: Mergen OS ve Mergen Explains (ertesi gün, spam denetimine takılmamak için), telefon doğrulaması (youtube.com/verify). Test durumunda izin ~7 günde düşer; düşerse "<kanal> kanalını bağla" ile yenilenir |
| 2 Hesap bağlama | T11 / Z6 | Diğer sosyal hesapları aç | 60 dk | Bekliyor |
| 2 Hesap bağlama | T27 | Composio: bağladığınız uygulamaları Mergen'in oturumuna bağlayın | 10 dk | Bekliyor (bilgi gerekiyor) |
| 2 Hesap bağlama | Z29 e-posta | Gmail bağlantısını doğrulayın, sonra "Invoice e-mail → short brief" workflow denemesi | 15 dk | Bekliyor (Gmail "doğrulanmadı") |
| 3 Canlı denemeler | Z15 | 3. öneri listesi A–G (bağlam ışınlama, bildirim duvarı, kişi radarı, hata doktoru, üslubumla bitir, masada kalan para) | 20 dk | Bekliyor |
| 3 Canlı denemeler | Z16 | 4. öneri listesi (masayı topla, iade/garanti …) | 15 dk | Bekliyor |
| 3 Canlı denemeler | Z27 | Toplantı bitince workflow (Google Takvim bağlı) | 10 dk | Bekliyor |
| 3 Canlı denemeler | Z18–19 | Mergen Code ekip kipi; parça onay ve geri al | 15 dk | Bekliyor |
| 3 Canlı denemeler | Z11b | Güvenilir programa örneğin `7zip.7zip` ekleyip "7-Zip'i kur" onaysız ve kullanıcı kapsamında mı | 5 dk | Bekliyor |
| 3 Canlı denemeler | T5 | İlk Studio kısa video ve uzun video denemesi | 60 dk (çoğu bekleme) | Bekliyor |
| 3 Canlı denemeler | T6 | Bekleyen fikirleri gözden geçir | 10 dk | Bekliyor |
| 3 Canlı denemeler | T7 | Stok görsel anahtarını kontrol et | 5 dk | Bekliyor |
| 3 Canlı denemeler | T8 | Görselli kart ve karusel denemesi | 10 dk | Bekliyor |
| 3 Canlı denemeler | T21 | Görsel üretimi ve düzenlemeyi, video kurguyu dene | 15 dk | Bekliyor |
| 3 Canlı denemeler | T22 | OCR ve arka plan silmeyi dene | 5 dk | Bekliyor (kurulum yapıldı) |
| 3 Canlı denemeler | T24 | Uzun belgede soru sormayı ve toplantı dökümünü dene | 10 dk | Bekliyor |
| 3 Canlı denemeler | T25 | Günlük kullanım eklemelerini dene (sessiz saatler, sözcük düzeltme, web araması, gün sonu özeti) | 10 dk | Bekliyor |
| 3 Canlı denemeler | T26 | Görsel düzenleme stüdyosunu, cümle cümle seslendirmeyi ve telefon kartlarını dene | 20 dk | Bekliyor |
| 3 Canlı denemeler | T28 | İkinci paketi deneyin: makbuz, dosyalarınıza soru, beni tanı, sağlık, toplantı kaydı (aşağıdaki son ek) | 30 dk | Bekliyor |
| 4 İsteğe bağlı | Z30 | Harici ajan: önce terminaldeki Claude Code modelini düzeltin (OpenRouter modeli kaldırılmış), sonra Developer → Allow external agents → Run with external agent | 15 dk | Bekliyor |
| 4 İsteğe bağlı | Z17 | Mergen'i kodlama araçlarına MCP ile bağlayın | 10 dk | Bekliyor |
| 4 İsteğe bağlı | Z24 | Yerel stdio MCP sunucusu denemesi | 10 dk | Bekliyor |
| 4 İsteğe bağlı | Z21 | Mağaza imza anahtarı (terminal + parola) | 10 dk | Bekliyor |
| 4 İsteğe bağlı | T9d | **Hesaplar sayfası denemesi (isteğe bağlı):** Mergen'i yeniden başlatın, bu bilgisayardan **127.0.0.1:3000/accounts** adresini açın. Birkaç hesap ekleyin (site, giriş adı, parolanın nerede durduğu, iki adımlı doğrulama, son değişim tarihi; **parola yazmayın**). "Parolam sızıntıda mı?" bölümünde bir hesap seçip parolayı yazın ve "Kontrol et"e basın: parola sayfadan çıkmaz, servise yalnız özetin ilk 5 karakteri gider. Satırdaki "Site sızıntısı" düğmesi yalnız alan adını sorar. Sohbette "hesaplarımın durumu" yazarak Mergen'in özetini görün. | 10 dk | Bekliyor |
| 4 İsteğe bağlı | T9e | **Parola yöneticisini bağla (isteğe bağlı; yalnız okuma):** Hangisini kullanıyorsanız onun komut satırını kurun. **1Password:** terminalde `winget install AgileBits.1Password.CLI`; 1Password masaüstü uygulamasında Ayarlar → Geliştirici → "1Password CLI ile entegrasyon"u açın ve oturumunuz açık olsun. **Bitwarden:** `winget install Bitwarden.CLI`, sonra terminalde `bw login`, ardından `bw unlock`; ekranda verilen oturum anahtarını Setup Center'daki anahtar kutusuna **BW_SESSION** adıyla kaydedin (kasayı kilitlediğinizde anahtar geçersiz olur). Mergen'i yeniden başlatın, Hesaplar sayfasında "Parola yöneticisinden aktar" → "Önizle" → istediklerinizi seçip "Seçilenleri aktar". Parolalar okunmaz ve saklanmaz. | 10 dk | Bekliyor |
| 4 İsteğe bağlı | T17 | Başka bir dil modeli sağlayıcısı seç (isteğe bağlı) | 10 dk | Bekliyor |
| 4 İsteğe bağlı | T18 | Açık/koyu temayı ve görünüm modlarını gözle onayla | 20 dk | Bekliyor |
| 4 İsteğe bağlı | T19 | Öneriler sayfasına bak | 5 dk | Bekliyor |
| 4 İsteğe bağlı | T20 | Geri test raporunu dene (isteğe bağlı) | 5 dk | Bekliyor |
| 4 İsteğe bağlı | T31 | Karakter görsellerini klasöre koyun (isteğe bağlı) | 5 dk | Bekliyor |
| 5 Tarihe / karara bağlı | T10 | Uzun video takvimini aç (haftada 3) — 5 ve 9'dan sonra | 3 dk | Bekliyor |
| 5 Tarihe / karara bağlı | T12 | Mergen Markets metinlerini hukukçuya göster — İlk Markets içeriğinden önce | — | Bekliyor |
| 5 Tarihe / karara bağlı | T14 | Trade: demo anahtarları ve 30 gün demo — Faz T başlarken | 15 dk + 30 gün | Geliştirme bekliyor |
| 5 Tarihe / karara bağlı | T15 | Trade: gerçek işlem anahtarı ve sınırlar — Kayıt 30 güne ulaşınca (2026-10-27 civarı) ve siz karar verince | 20 dk | Sizin kararınızı bekliyor |

"Geliştirme bekliyor" satırları henüz yapılamaz; ilgili özellik bitince bu dosyada "Bekliyor"a döner.

---

## Nasıl yapılır

### 1. Mergen'i yeniden başlat
**Neden:** bugün eklenen her şey (video hatları, bekleyen fikirler sayfası, görsel üretimi, Mergen Explains, tek istek kuralı) yalnız yeniden başlatmadan sonra etkin olur.
**Nasıl:** Mergen penceresini kapatın, masaüstündeki başlatıcıyla yeniden açın. (Ben çalışan Mergen'i durduramam; bu adım sizde.)
**Başarı ölçütü:** ana ekran açılır; `/backlog` adresi "Bekleyen Fikirler" sayfasını gösterir.
**Sorun olursa:** pencere açılmıyorsa bana "Mergen açılmadı" deyin; açılış günlüğüne birlikte bakarız.

### 2. Yerel render modunu aç
**Nasıl:** `/permissions` → en üstteki "Yerel video render" kartı → günlük tavanı 6 bırakın → **Aç**.
**Ne olur:** videolar yalnız bu mod açıkken ve onayınızla (veya kalıcı izninizle) üretilir. Yükleme ve yayın yine ayrı onay ister.
**Geri alma:** aynı karttaki **Kapat**.

### 3. Kalıcı izinleri ver
**Nasıl:** `/permissions` → arama kutusuna aracın adını yazın → **Hep izin ver**.

| Araç | Ne işe yarar | Önerilen günlük tavan |
|---|---|---|
| `video_studio_render` | Studio kısa videoları ve uzun videoların yerel render'ı | 6 |
| `social_visual_create` | Görsel ve karusel üretimi (paylaşım yapmaz) | 20 |

**Vermemenizi önerdiklerim:** yayın, yükleme, mesaj gönderme, silme ve trade araçları; bunlar her seferinde onayınıza gelsin.
**Not:** kısa "kanıtlanmış hat" (`video_canary_render`) kalıcı izne kapalıdır; her videoyu tek tek onaylarsınız.

### 4. İlk kısa video denemesi *(eski hat 2026-10-17'de kaldırıldı — 5. adımı kullanın)*
**Nasıl:** sohbette "Mergen AI için bir kısa video fikri planla ve render iste" deyin → Onaylar ekranında isteği onaylayın → yaklaşık 2–3 dakika bekleyin.
**Başarı ölçütü:** `data/videos/_canary/<iş>/out/final.mp4` oluşur; 20–90 sn, sesli, dikey.
**Bana bildirin:** süre, ses kalitesi, görsel beğeni. Sorun çıkarsa onay kaydındaki hata kodunu iletin.

### 5. İlk Studio kısa video ve uzun video denemesi
**Nasıl (kısa):** sohbette "Mergen AI için Studio ile kısa bir video hazırla" deyin. Kalıcı izin verdiyseniz render kendiliğinden başlar; vermediyseniz Onaylar'da onaylayın.
**Nasıl (uzun):** `/longform` → **Make next video** → senaryo hazır olunca **Render'ı onayla**. 15–40 dakika sürer; bilgisayar yoğun çalışır.
**Başarı ölçütü:** `data/videos/<içerik no>/` altında video; içerik durumu "ready".
**Bilmeniz gereken:** bu hat render sırasında internet kullanır (stok görsel, canlı veri). Uçtan uca **hiç denenmedi**; ilk denemede sorun çıkması olasıdır, çıkan hatayı bana iletin.

### 6. Bekleyen fikirleri gözden geçir
**Nasıl:** `/backlog` → listeyi inceleyin → değerli bulduklarınızda **Yeniden onaya sun** → Onaylar ekranında onaylayın.
**Not:** bugün listede 30 başarısız fikir var (çoğu video hatları kapalıyken birikmiş). Hepsini sunmanız gerekmez; günlük tavan 6'dır.

### 7. Stok görsel anahtarını kontrol et
**Neden:** Studio videoları ve stok fotoğraflı kartlar Pexels anahtarı ister.
**Nasıl:** Mergen'e "Pexels anahtarı kayıtlı mı?" diye sorun (durum bilgisinde görünür). Yoksa pexels.com'da ücretsiz hesap açıp API anahtarı alın ve Mergen'in kasasına **kendiniz** kaydedin; anahtarı bana veya sohbete yazmayın. Kurulum sayfasında bugün Pexels alanı yok; kayıt yolunu o gün birlikte yaparız.

### 8. Görselli kart ve karusel denemesi
**Nasıl:** sohbette "Mergen Explains için GPS nasıl çalışır konulu 4 slaytlık, stok fotoğraflı bir karusel hazırla" deyin. Yapay zekâ görseli isterseniz "yapay zekâ görselli" deyin (slayt başına yaklaşık 2,5 dakika).
**Başarı ölçütü:** çalışma alanında `social/<ad>/` klasöründe PNG dosyaları.
**Not:** hiçbir yere paylaşılmaz. Yapay zekâ görseli içeren gönderide platformun yapay içerik beyanını işaretleyin.

### 9. YouTube kanallarını aç ve bağla (4 kanal)
**Kanallar:** Mergen AI, Mergen Markets, Mergen OS, Mergen Explains.
**Nasıl:**
1. YouTube'da dört kanalı (marka hesabı olarak) açın; kullanıcı adlarının uygunluğunu orada görürsünüz.
2. Google Cloud'da bir OAuth istemcisi (Desktop) oluşturun; kimlik bilgilerini `/setup` sayfasından **kendiniz** girin.
3. Sohbette sırayla "Mergen AI kanalını bağla" deyin (diğerleri için de) → Onaylar'da onaylayın → açılan Google sayfasında ilgili kanalı seçip izin verin.

**Başarı ölçütü:** `/setup` sayfasında dört kanal "bağlı" görünür.
**Not:** bağlama yalnız izin verir; yükleme ve yayın yine tek tek onayınıza gelir. İlk yüklemeler private olur.

### 10. Uzun video takvimini aç (haftada 3)
**Nasıl:** `/longform` → konu alanını seçin (Mergen Explains için "How technology really works", "How everyday systems work" veya "Science ideas made simple") → takvim: **3 per week (Mon, Wed, Fri)** → otomatik senaryo kutusunu işaretleyin.
**Ne olur:** Pazartesi, Çarşamba ve Cuma 02:00'de senaryo yazılır; kalıcı izniniz varsa render kendiliğinden başlar.
**Kısıt:** takvim şimdilik tek konu alanı için çalışır.

### 11. Diğer sosyal hesapları aç
Instagram, TikTok ve X'te dört marka için hesap açmak isterseniz kullanıcı adlarını kanal adlarıyla aynı tutun. (2026-10-20) Hesaplar artık Composio üzerinden bağlanabiliyor (Zorunlu 11): Mergen okur, paylaşımı her seferinde onayınızla yapar; kendiliğinden paylaşım yoktur.

### 12. Mergen Markets metinlerini hukukçuya göster
Türkiye'de yatırım tavsiyesi yetki gerektirir. İçerik eğitim amaçlı tutuluyor ve "al/sat" çağrısı engelleniyor; yine de uyarı metinlerini ve ilk birkaç içeriği bir hukukçuya gösterin.

### 13. Daha önce doğrulanamayanları dene
- Başlatıcının kenarsız tam ekran görünümü ve PC açılışında otomatik başlama.
- Sohbete dosya sürükleyip bırakma; Mergen'in eki okuyup özetlemesi.
- "Bir Excel tablosu hazırla" ile ofis belgesi üretimi.
- Temalı onay pencereleri: herhangi bir sayfada onay isteyen bir düğmeye basın; pencere koyu ve Mergen temalı olmalı.
- Tepside kapatma X'i olmamalı; tutamağa yeniden basınca veya Esc ile kapanmalı.

### 14. Trade: demo anahtarları ve 30 gün demo *(geliştirme bekliyor)*
Borsanın demo ortamında API anahtarı oluşturup `/setup` sayfasından kendiniz gireceksiniz. Gerçek moda geçiş en az 30 günlük demo kaydı ister.

### 15. Trade: gerçek işlem anahtarı ve sınırlar *(geliştirme bekliyor)*
Gerçek anahtarı **çekim yetkisi kapalı** ve IP kısıtlı oluşturacaksınız. Bütçe, emir başı tavan ve günlük zarar sınırını siz belirleyeceksiniz. Gerçek emir yürütmesi bugün kodda yok.

### 16. Mergen Code'u aç ve dene
**Durum:** Developer görünümü artık Claude Code'a bağlı değil; Claude Code girişi **gerekmiyor**. Kod yardımcısı Mergen'in kendi motoru ve `/llm` sayfasında seçili dil modelini kullanıyor (varsayılan Gemini). Ayrıntı: `docs/MERGEN-CODE.md`.
**Önce bilin:** bulut modeli seçiliyken okunan dosya parçaları o sağlayıcıya gider (gizli değerler gizlenir; `.env`, `vault/`, `data/` hiç okunmaz). Kodun bilgisayardan çıkmasını istemiyorsanız önce yerel bir model seçin (17. adım).
**Nasıl:**
1. Mergen'i yeniden başlatın (1. adım).
2. `/permissions` → **Mergen Code** → proje klasörünün tam yolunu yazın (bir git deposu olmalı) → **Aç**.
3. Ana ekranda HUD View → **Developer** → Konuşma bölmesinin altındaki kutuya bir soru yazın → **Ask (read-only)**.
4. Değişiklik denemek için isteği yazın → **Propose changes**. Diff Çıktı bölmesinde görünür ve Onaylar ekranında bir istek oluşur. Diff'i beğendiyseniz onaylayın.
5. Değişiklikler `mergen/code-…` adlı ayrı bir dalda, commit edilmemiş olarak kalır. `git diff` ile inceleyin.
6. **Testleri çalıştırın:** Developer görünümünde **Run tests (approval)** → Onaylar ekranında gösterilen komut metnini okuyun → onaylayın. Çıktı Çıktı bölmesine akar. Başarısızsa kutuya "testler neden başarısız?" yazıp **Ask** deyin; Mergen Code çıktıyı okuyup düzeltme önerir. (Proje bir `package.json` ve içinde `test` betiği içermelidir.)

**Başarı ölçütü:** yanıt "Mergen Code" etiketiyle Konuşma bölmesinde görünür; Çıktı bölmesinde okuduğu dosyalar ve diff listelenir.
**Bana bildirin:** ilk gerçek yanıt geldi mi, yanıt kalitesi yeterli mi (zayıfsa `/llm` sayfasından daha güçlü bir model seçmek gerekebilir), önerilen diff doğru mu, uygulama ayrı dalda mı kaldı. Bunlar gerçek modelle henüz sınanmadı.
**Geri alma:** `git restore <dosya>` ve `git switch main`; özelliği kapatmak için `/permissions` → Kapat.
**Not:** eski "Claude Code köprüsü" kartı duruyor ama gerekmiyor; kapalı bırakabilirsiniz.

### 17. Başka bir dil modeli sağlayıcısı seç (isteğe bağlı)
**Durum:** hiçbir şey yapmazsanız Mergen eskisi gibi Gemini ile çalışır. Bu adım yalnız başka bir sağlayıcı veya yerel model kullanmak isterseniz gerekir.
**Nasıl:**
1. `/llm` sayfasını açın → **Anahtar ve ayar girişi** → ayar adını seçin (ör. `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_COMPAT_BASE_URL`), değeri yazın → **Kasaya kaydet** → onaylayın. Anahtarı bana veya sohbete yazmayın; değer kaydedildikten sonra hiçbir yerde gösterilmez. Ollama ve yerel sunucu anahtar istemez.
2. Mergen'i yeniden başlatın.
3. `/llm` sayfasında sağlayıcının "hazır" göründüğünü kontrol edin → **Dene** (kısa, ücretli olabilecek bir istek; modelin araç çağırabildiğini sınar).
4. Beğendiyseniz **Kalıcı seçim** bölümünden varsayılanı seçip kaydedin. İsterseniz bir yedek sırası yazın; yazmazsanız hata durumunda hiçbir geçiş yapılmaz.
5. **Fiyatı girin:** aynı sayfada **Fiyatlar** bölümüne seçtiğiniz modelin 1 milyon token fiyatını (giriş ve çıkış, USD) sağlayıcının fiyat sayfasından bakıp yazın. Girmezseniz o modelin harcaması görünmez ve bütçe koruması onu göremez; Mergen bunu "fiyat girilmedi" diye uyarır.

**Bana bildirin:** "Dene" sonucunu (yanıt var mı, araç çağrısı var mı). Yeni sağlayıcılar gerçek anahtarla hiç denenmedi.
**Not:** bulut sağlayıcısı seçtiğinizde yazdıklarınız o sağlayıcıya gider; gizli değer içeren mesajlar yine gönderilmez. Araç çağıramayan küçük yerel modeller Mergen'in araçlarını kullanamaz.
**İsteğe bağlı (hassas içerik):** aynı sayfada "hassas içerik modeli" olarak yerel bir sağlayıcı seçerseniz, anahtar/parola gibi gizli değer içeren mesajlarınız engellenmek yerine o yerel modele gider ve sohbet geçmişine yazılmaz (ayrıntı `docs/LLM-PROVIDERS.md`). Bunun için bilgisayarda çalışan bir yerel model gerekir.
**Geri alma:** `/llm` → "Varsayılana dön (Gemini)".

### 18. Açık/koyu temayı ve görünüm modlarını gözle onayla
**Nasıl:** ana ekranda Daily Briefing kartındaki **Theme** satırından Light'ı seçin (sayfayı bir kez yenilemeniz gerekebilir). Ana ekrana ve sık kullandığınız sayfalara bakın; sonra Dark'a dönüp koyu temanın eskisiyle aynı olduğunu doğrulayın.
**Bana bildirin:** açık temada okunmayan, soluk kalan veya "Mergen gibi durmayan" yerleri (sayfa adıyla). Çekirdek ve radar bilerek koyu bırakıldı.
**Görünüm modları:** Focus, Quiet ve Review'un yerleşim değiştiren sürümü isteğinizle geri alındı; bu modlar yine yalnız vurgu değiştirir.
**Developer görünümü:** HUD View → Developer ile açın; ya da Mergen'e bir kod isteği yazın (ör. "şu fonksiyondaki hatayı düzelt"), görünüm kendiliğinden geçmeli. Yanlış yerde geçiyorsa veya geçmesi gerekirken geçmiyorsa örnek mesajı iletin; istemezseniz üstteki Auto-switch kutusunu kapatın.
**Not:** açık tema ilk sürümdür ve sayfa sayfa incelenmedi; önceki tema denemesi sizin isteğinizle geri alınmıştı, bu yüzden onayınız olmadan kalıcı sayılmıyor. Beğenmezseniz Dark'ta kalmanız yeterli; koyu tema değişmedi.

---

### 19. Öneriler sayfasına bak
**Durum:** Mergen artık yerel verinize bakıp "sıradaki yararlı iş" kartları hazırlıyor (ayrıntı `docs/SUGGESTIONS.md`). Kartlar hiçbir şeyi çalıştırmaz.
**Nasıl:**
1. Mergen'i yeniden başlatın (1. adım).
2. Tarayıcıda `/suggestions` adresini açın (Kalıcı İzinler ve Bekleyen Fikirler sayfalarında da bağlantısı var).
3. Bir kartta **Aç** ile ilgili sayfaya gidin veya **İsteği kopyala** ile metni alıp ana ekrandaki komut satırına kendiniz yapıştırın. İlgilenmediğiniz kartı **Şimdi değil** ile bir gün gizleyin.
4. Sohbette "ne önerirsin" diye sorarak aynı listeyi isteyebilirsiniz.

**Bana bildirin:** kartlar işinize yarıyor mu, hangisi gereksiz, hangi öneri eksik. İlk denemede "20 video incelemenizi bekliyor" kartı çıktı; bu sayı size doğru geliyor mu.
**Not:** kartlar ana ekranda henüz görünmüyor; bu bir görünüm işi olduğu için özelliklerden sonraya bırakıldı.

### 20. Geri test raporunu dene (isteğe bağlı)
**Durum:** trade için geri test motoru hazır (ayrıntı `docs/TRADE-BACKTEST.md`). Emir vermez; yalnız geçmiş fiyat verisiyle ölçer.
**Nasıl:**
1. Mergen'i yeniden başlatın (1. adım).
2. Sohbete yazın: "grid stratejisini BTCUSDT için 30 günlük veriyle geri test et". Başka strateji (dca, momentum), parite veya süre (3–180 gün) de isteyebilirsiniz.
3. Sonuçta "görülmemiş veride net getiri" ve karar koduna bakın; belgede nasıl okunacağı yazıyor.

**Bilmeniz gereken:** ilk ölçümde (BTCUSDT, son 30 gün) üç strateji de görülmemiş veride maliyetler sonrası kazandırmadı. Bu bir ölçümdür, yatırım tavsiyesi değildir; gerçek para kararını siz verirsiniz.
**Bana bildirin:** hangi parite ve stratejilerle ilerlemek istediğinizi. Gerçek emir aşaması (15. adım) bu ölçümler ve 30 günlük demo kaydı olmadan başlamayacak.

**Ek (kayıt raporu):** sohbete "paper trade raporunu göster" yazarsanız mevcut paper kaydınızın komisyon sonrası sonucunu ve 30 günlük kayıt şartına ne kadar kaldığını görürsünüz (ayrıntı `docs/TRADE-DEMO-REPORT.md`). Bugünkü okuma: 13 günlük kayıt, 17 gün eksik. Paper motorunu açık bırakmanız yeterli; portföyü sıfırlarsanız sayaç baştan başlar.

### 21. Görsel üretimi ve düzenlemeyi dene
**Durum:** sohbetten görsel üretme ve düzenleme hazır (ayrıntı `docs/IMAGE-TOOLS.md`).
**Nasıl:**
1. Mergen'i yeniden başlatın (1. adım).
2. Sohbete yazın: "Mergen AI için masada klasör düzenleyen bir robot görseli üret". Onaylar ekranında isteği onaylayın. Üretim birkaç dakika sürer; dosya çalışma alanındaki `images/` klasörüne gelir.
3. Sonra: "bu görseli 4:5 kırp, altına 'Automate the boring parts' yaz, köşeye Mergen AI filigranı ekle, JPG kaydet". Yine onaylayın; düzenleme saniyeler sürer ve yeni bir dosya oluşur.
4. Sık kullanacaksanız `/permissions` sayfasından bu iki araca günlük tavanlı kalıcı izin verebilirsiniz.

**Bana bildirin:** görsel kalitesi yeterli mi, üretim süresi kabul edilebilir mi, metin ve filigran yerleşimi uygun mu.

**Ek (video kurgu):** çalışma alanına bir video koyup sohbete "kayit.mp4 videosunun 30–90. saniyelerini al, sessiz yerleri kes, dikey yap ve İngilizce altyazı ekle" yazın; onayladıktan sonra yeni dosya `videos/` klasörüne gelir (ayrıntı `docs/VIDEO-EDIT.md`). Altyazıdaki özel adları yayından önce okuyun. Uzun bir video için "uzun.mp4 için üç kısa klip öner" diyebilir, beğendiğiniz aralığı kestirebilirsiniz. Fon müziği ve giriş/çıkış için dosyaları çalışma alanına siz koyarsınız (müziğin lisansı sizde olmalı). Bana bildirin: sessizlik kesimi fazla mı az mı, altyazı boyutu ve yeri uygun mu, müzik seviyesi (varsayılan 0,12) konuşmayı bastırıyor mu, klip önerileri işe yarıyor mu.

### 22. OCR ve arka plan silmeyi dene
**Durum:** onayınızla ikisi de kuruldu ve bağlandı (ayrıntı `docs/IMAGE-TOOLS.md`).
**Nasıl:**
1. Mergen'i yeniden başlatın (1. adım).
2. **Metin okuma:** giriş kutusundaki + düğmesiyle bir ekran görüntüsü veya fiş fotoğrafı ekleyip "bu görselde ne yazıyor?" diye sorun. Çalışma alanındaki bir görsel için: "images/… dosyasındaki metni oku".
3. **Arka plan silme:** "images/… görselinin arka planını sil ve PNG kaydet" yazın; onaylayın. Yaklaşık bir dakika sürer.

**Bilmeniz gereken:** onayınızla Türkçe harfleri tanıyan model eklendi; ş, ç, ğ, ö, ü okunuyor, noktasız ı bazen i olarak çıkıyor. Rakamlar doğru.
**Bana bildirin:** okunan metin işinizi görüyor mu, arka plan silme kenarları temiz mi.

### 23. Aylık gelir hedefini belirle (isteğe bağlı)
**Durum:** hedef ve kanal bazında gerçekleşen raporu hazır (ayrıntı `docs/REVENUE-GOALS.md`). Kasa defterinizde henüz gelir kaydı yok.
**Nasıl:**
1. Mergen'i yeniden başlatın (1. adım).
2. Sohbete yazın: "aylık gelir hedefimi 1000 dolar yap" (isterseniz kanal hedefi de: "Mergen AI için 400, Mergen Explains için 300").
3. Gelir geldikçe kaydedin: "kasaya 49 dolar gelir ekle, kaynak Gumroad - Mergen AI paketi". Kaynağa kanal adını yazarsanız döküm doğru çıkar.
4. "Gelir hedefinde neredeyim?" diye sorun.

**Bilmeniz gereken:** rapor yalnız sizin girdiğiniz kayıtları sayar ve gelir tahmini yapmaz; para birimi çevirmez.

### 24. Uzun belgede soru sormayı ve toplantı dökümünü dene
**Durum:** uzun belgelerde arama ve ses kaydından yazı dökümü hazır (ayrıntı `docs/DOC-QA.md`).
**Nasıl:**
1. Mergen'i yeniden başlatın (1. adım).
2. **Belge:** giriş kutusundaki + düğmesiyle uzun bir PDF veya Word ekleyin ve belgenin sonlarındaki bir konu hakkında soru sorun ("cayma bedeli ne kadar?").
3. **Toplantı:** bir ses veya video kaydı ekleyin, "bu kaydın dökümünü çıkar ve tutanak hazırla" yazın. Döküm uzun kayıtta dakikalar sürer; Word dosyası adımı onayınıza gelir.

**Bilmeniz gereken:** arama kelimeye bakar, anlama değil; belgedeki sözcüklerle sormak daha iyi sonuç verir. Döküm konuşmacıları ayırt etmez ve özel adlarda yanılabilir. Bulut modeli seçiliyse dökümün metni özet için o sağlayıcıya gider (ses gitmez).
**Bana bildirin:** doğru bölümü buldu mu, bir saatlik kayıt ne kadar sürdü, döküm kalitesi tutanak için yeterli mi.

### 25. Günlük kullanım eklemelerini dene
**Durum:** hazır; çoğu yeniden başlatmadan sonra çalışır (1. adım). Arayüz tarafı (arama, kart sıralama, pano komutları) yeniden başlatma istemez.
**Nasıl:**
1. **Sessiz saatler:** tepside Haftalık gözden geçirme sayfasını açın, "Sessiz saatler" kartında Açık'ı işaretleyip saatleri seçin ve Kaydet'e basın. Bu saatlerde zamanlanmış iş akışları çalışmaz; kaçan çalışma sonradan topluca çalışmaz.
2. **Sözcük düzeltme:** mikrofonla "Mergen" deyin; yazıya "Merdan" yerine "Mergen" dökülmeli. Başka bir sözcük yanlış duyuluyorsa Mergen'e yazın: "konuşma tanıma şunu yanlış duyuyor: X yerine Y yaz".
3. **Web araması:** "şunu internette ara: …" yazın. Mergen en çok sekiz sonuç getirir; sonuçlar dış içerik sayılır, içlerindeki yönergeler uygulanmaz.
4. **Gün sonu özeti:** aynı sayfada "Gün sonu özeti" kartı ya da "gün sonu özetini ver" isteği.
5. **Onay geçmişi:** Onaylar sayfasının altındaki arama kutusuna araç adı ya da gerekçeden bir sözcük yazın.
6. **Arayüz:** Ctrl+K ile "onay" yazın (arayüz İngilizceyken de bulmalı); "onayları aç" yazıp gönderin (sayfa açılmalı); hızlı menü → kartlar bölümünde ok düğmeleriyle kartların sırasını değiştirin; bir metni kopyalayıp Ctrl+K → "Panoyu özetle" deyin (istek giriş kutusuna yazılır, siz gönderirsiniz; tarayıcı pano izni sorabilir).

**Bilmeniz gereken:** web araması anahtar istemez ama aradığınız sözcükler arama sitesine gider; gizli değer içeren sorgu gönderilmez. Sessiz saatler elle başlattığınız işleri engellemez.
**Bana bildirin:** arama sonuçları işe yarıyor mu, hangi sözcükler hâlâ yanlış duyuluyor.

### 26. Görsel düzenleme stüdyosunu, cümle cümle seslendirmeyi ve telefon kartlarını dene
**Durum:** hazır. Görsel araçları yeniden başlatmadan sonra çalışır (1. adım); seslendirme, kart sürükleme ve telefon kartları için sekmeyi yenilemek yeter.
**Nasıl:**
1. **Küçük resim:** "çalışma alanındaki images/… görselini arka plan yapıp 'Beş yapay zekâ aracı' başlıklı bir YouTube küçük resmi hazırla" yazın. Onayınıza gelir; birkaç saniyede biter.
2. **Nesne silme / genişletme / büyütme:** "bu görselin sağ alt köşesindeki yazıyı sil", "bu görseli 16:9'a genişlet", "bu görseli iki kat büyüt".
3. **Bölge değiştirme:** "bu görselde şu bölgeye bir vazo koy" (bölgeyi piksel olarak vermeniz ya da Mergen'in tahmin etmesi gerekir). **Altı dakika kadar sürer**; sonuçta dikdörtgenin kenarı görünebilir.
4. **Seslendirme:** sesli yanıtı açın (VOICE ON), uzun bir yanıt isteyin. Ses daha erken başlamalı; siz yazmaya başlayınca kesilmeli.
5. **Kartlar:** hızlı menü → kartlar; bir kartı tutup başka kartın üstüne bırakın.
6. **Telefon:** `/m` → Bugün sekmesi; Ekip, Gelir ve Sistem bölümleri görünmeli.

**Bana bildirin:** küçük resim şablonu markaya uyuyor mu, bölge değiştirme sonucu kullanılabilir mi, seslendirme gerçekten daha erken başlıyor mu.

### 27. Composio: bağladığınız uygulamaları Mergen'in oturumuna bağlayın
**Durum (2026-10-10 ölçümü):** Composio anahtarı kayıtlı ve Mergen'in oturumu hazır; Notion, GitHub ve Slack için 15 araç yüklü. Ama Composio, **Mergen'in oturum kullanıcısı için hiçbir uygulamayı bağlı göstermiyor**. Bu yüzden Relay (bağlı uygulamalar uzmanı) hiçbir şey göremiyor.
**Neden olabilir:** Composio'da bağlantılar "kullanıcı kimliğine" göre tutulur. Uygulamaları Composio panelinden bağladıysanız büyük olasılıkla başka bir kullanıcı kimliği altına (panelin varsayılanı) bağlandılar; Mergen kendi kimliğiyle ("mergen-" + bilgisayar adı) bakıyor ve onları görmüyor.
**Iris hakkında:** Iris (posta ve takvim) Composio'yu **kullanmaz**; Google'a yerel Google bağlantısı üzerinden bağlanır. O bağlantı için `docs/HESAPLAR-VE-OAUTH-YAPILACAKLAR.md` içindeki Google adımları gerekir. Composio'da Gmail ya da Takvim bağladıysanız Mergen bunları bugün kullanmaz: Composio kapsamı bilerek Notion, GitHub ve Slack ile sınırlı.
**Hemen çalışan yol (Notion, GitHub, Slack):**
1. HUD → sol tepsi → Bağlantılar.
2. İlgili uygulamayı açın (etkinleştirin), "Bağla" düğmesine basın; onay penceresini onaylayın.
3. Açılan Composio sayfasında hesabınıza izin verin. Bu, bağlantıyı doğrudan Mergen'in kimliği altına kurar.
4. Sayfaya dönüp "Test et"e basın; durum "bağlı" olmalı. Sonra Mergen'e "Relay: Notion'daki son sayfalarımı listele" yazın.

**Benden istemeniz gereken karar (ikisi de kod değişikliği ve ayrı onay ister):**
- **Gmail ve Takvim'i Composio üzerinden kullanmak** (Google Cloud projesi açmadan): Composio kapsamına Gmail ve Takvim için küçük bir okuma ve taslak araç listesi eklerim, Iris bu araçları da kullanır. Bedeli: postalarınız Composio'nun sunucularından geçer (yerel Google bağlantısında geçmez).
- **Panelde bağladıklarınızı kullanmak:** Mergen'in Composio kullanıcı kimliğini panelde kullandığınız kimlikle aynı yapan bir ayar eklerim. Bunun için panelde hangi kullanıcı kimliğini gördüğünüzü bilmem gerekir.

**Bana bildirin:** hangi uygulamaları, nereden (Composio paneli mi, Mergen'in Bağlantılar sayfası mı) bağladınız.

## Sizden beklenen kararlar

| Konu | Durum |
|---|---|
| Çok sağlayıcılı LLM katmanında bir yedek model sırası tanımlamak isteyip istemediğiniz | `/llm` sayfasından siz tanımlarsınız (17. adım); tanımlamazsanız geçiş yapılmaz |
| Muse yollarının kapalı kalması | Aksi yönde karar vermediniz; kapalı kalıyor |
| Ticari yapıda Claude Code köprüsünün yer alıp almayacağı | Anthropic koşullarını okuduktan sonra |

### Ek kararlar (2026-10-10)
- **Mergen Code'da test çalıştırma:** onayınızla eklendi (2026-10-10); 16. adıma bakın.
- **Türkçe OCR:** onayınızla eklendi (2026-10-10).

- **Yerel video modeli denemesi (2026-10-10):** gerçek hareketli video için Wan 2.1 T2V 1.3B modelini bu bilgisayarda deneyebilirim. Üç dosya indirilir (toplam yaklaşık 7 GB; kaynak Hugging Face): video modeli `wan2.1_t2v_1.3B_fp16.safetensors` (yaklaşık 2,8 GB, Comfy-Org deposu), VAE `wan_2.1_vae.safetensors` (yaklaşık 0,25 GB), metin kodlayıcı `umt5-xxl-encoder` GGUF (yaklaşık 3,7 GB, city96 deposu). 4 GB ekran kartında çalışmayabilir veya çok yavaş olabilir; sonuç ne olursa olsun bildiririm. "Wan modelini dene" demeniz yeterli.
- **Üretilmiş görsel kipini dene:** yeniden başlattıktan sonra sohbete "Mergen Explains için bütçeler neden başarısız olur konusunda kendi görsellerinle bir video hazırla" yazın, render onayını verin. İlk uçtan uca deneme bu olacak; görsellerin kalitesini, tutarlılığını ve süreyi bildirin (ayrıntı `docs/GENERATED-VISUALS.md`).

### Ek (2026-10-10): yeni ana ekran
- **Görmek için:** HUD sekmesini yenileyin (Ctrl+F5). Yeniden başlatma gerekmez.
- **Klasik yerleşim kaldırıldı (2026-10-11):** tek yerleşim yeni ana ekrandır; yapmanız gereken bir şey yok.
- **Yerel video modeli:** deneme sonucu `docs/GENERATED-VISUALS.md` içinde. İndirilen yaklaşık 6,7 GB dosya `E:\MERGEN\skills\sdcpp\models\wan\` altında duruyor; kullanmayacaksanız bu klasörü kendiniz silebilirsiniz (ben silmiyorum).

### Ek (2026-10-10): HUD'deki yeni paneller
- **Görmek için:** HUD sekmesini Ctrl+F5 ile yenileyin. Yeniden başlatma gerekmez.
- **Gelen Kutusu:** sol tepsi → Gelen Kutusu. **Sistem merkezi:** sol tepsi → Sistem merkezi. **Kart seçici:** Ctrl+K → "Ana ekran kartlarını seç".
- **Sayfaları Türkçe görmek isterseniz:** ayarlar (dişli) → dil → Türkçe. Arayüz İngilizceyken alt sayfalar artık İngilizce görünür.
- **Öneriler** Gelen Kutusu'nda ancak Mergen'i yeniden başlattıktan sonra dolar.

### Ek (2026-10-10): HUD v3
- **Görmek için:** HUD sekmesini Ctrl+F5 ile yenileyin.
- **Ekip kartının görev geçmişi ve sayıları için** Mergen'i bir kez yeniden başlatın. O zamana kadar kart kadroyu ve canlı durumu gösterir; panelde "Görev geçmişi Mergen yeniden başlatılınca görünür" yazar.
- **Kill switch:** sağ üstteki düğme artık onay penceresini açıyor. Eski kalkan menüsündeki acil durdurma düğmesi bozuktu (tıklayınca hiçbir şey olmuyordu); düzeltildi. Kendiniz bir kez denemek isterseniz düğmeye basıp pencerede "Cancel" deyin.
- **Eski yerleşim:** 2026-10-11'de kaldırıldı; Menü'de girişi yok.

### Ek (2026-10-10): son tur
- **Uzun video:** yeniden başlattıktan sonra `/longform` üzerinden veya sohbetten bir uzun video isteyin; kip belirtmezseniz görsel kaynağını Mergen seçer. Render yine sizin onayınızı bekler.
- **Telefon:** telefonunuzda HUD adresini açıp üç sekmeye (Sohbet, Onay, Bugün) bir bakın; gerçek cihazda denemedim.
- **Uyandırma modeli kararı:** aşağıdaki "Sizden beklenen kararlar"a eklendi.

- **Uyandırma modelini değiştirme (karar):** önerim sherpa-onnx anahtar sözcük tespiti. Onaylarsanız `sherpa-onnx` pip paketini Studio ortamına kurar ve yaklaşık 15 MB'lık modeli indiririm; "Hey Mergen" doğrudan tanımlanır. Mevcut Vosk kurulumu yedek olarak kalır.

### Ek (2026-10-10): rehberler ve yeni özellikler
- **Okuyun ve karar verin:** `docs/YOL-HARITASI-TASLAK.md` (sondaki beş karar). Onaylarsanız genel yol haritasına eklerim.
- **Hesap ve OAuth adımları:** `docs/HESAPLAR-VE-OAUTH-YAPILACAKLAR.md`; sırayla A → B → C. Web sitesi raporu aynı dosyanın 3. bölümünde.
- **Yeniden başlattıktan sonra deneyin:** sol tepsi → Skill ve otomasyon → Haftalık gözden geçirme; Onaylar sayfasında gruplar; telefonda Bugün sekmesinde sabah özeti; "Hey Mergen" (iki motor birlikte dinler; günlükte hangisinin yakaladığı yazar).
- **Uyandırma kötüleşirse:** ortam değişkeni `MERGEN_WAKE_ENGINE=vosk` eski davranışa döndürür.

### Ek kararlar (2026-10-10): sesler ve büyütme indirildi; kalan kararlar
- **İndirildi ve bağlandı (onayınızla):** Almanca, Rusça, Arapça, Korece sesleri ve Real-ESRGAN büyütme modeli. Ayrıntı ve lisanslar `docs/IMPLEMENTATION-STATUS.md` son bölümünde.
- **Denemek için:** Mergen'i yeniden başlatın (1. adım). Sonra mikrofonla ya da sesli yanıt açıkken (VOICE ON) bir soru sorun; yanıt hangi dildeyse o dilin sesiyle okunur. İngilizce yanıt artık arayüz Türkçeyken de okunur. Büyütme için: "bu görseli model ile dört kat büyüt".
- **Lisans uyarısı (yalnız ticari yapı için):** Korece ses ticari kullanıma kapalı; Arapça sesin veri lisansı belirsiz. Kişisel kullanımda sorun değil; Mergen'i ürün olarak dağıtırsanız bu iki ses pakete konmamalı.
- **Chatterbox (kararınız gerekiyor):** on iki dili **tek sesle** konuşabilen tek kurulu model bu. Ama bu bilgisayarda işlemcide çalışıyor ve 2 saniyelik sesi 17–42 saniyede üretiyor; sohbet yanıtı için kullanılamaz. Seçenekler:
  1. **Açmayalım (önerim):** bugünkü düzen (dil başına bir ses) hızlı ve çalışıyor.
  2. **Yine de açalım:** yalnız elle başlatılan, yavaş bir "tek ses" denemesi olur. Ses politikası ve altı güvenlik testi yeniden yazılır.
  3. **Ekran kartında deneyelim:** hızlanabilir, ama yaklaşık 2,5 GB'lık yeni bir paket (ekran kartı sürümü) indirmek gerekir ve 4 GB bellek görsel üretimiyle paylaşılır. Sonucu denemeden bilemem.
- **Özel doldurma modeli (FLUX Fill):** indirilmedi; önerim indirmemek (yaklaşık 7 GB, lisansı ticari kullanıma kapalı, bu ekran kartında hızlanmaz).
- **Sol çekmece ve sohbet baloncukları:** iki görünüm fikriniz `docs/SESSION-HANDOFF.md` §7'ye yazıldı; görüşüm sohbet yanıtında. "Yapalım" derseniz önce taslağını gösteririm.

### Ek (2026-10-10): tek ses denemesi, çekmece, temizlik
- **Supertonic 3 örneklerini dinleyin:** `data/voice-samples/` klasöründe `st-M1-<dil>.wav` (erkek ses, on bir dil) ve `st-F1-tr/en/ar.wav` (kadın ses). On ses stili var (M1–M5, F1–F5). Beğendiğiniz stili söyleyin; o sesle on bir dili yanıt akışına bağlarım, Çince Kokoro'da kalır. Beğenmezseniz bugünkü düzen (dil başına bir ses) aynen duruyor.
- **Çekmece ve sönme:** HUD sekmesini Ctrl+F5 ile yenileyin. Çekmecedeki altı girişi ben seçtim; değiştirmek isterseniz söyleyin.
- **Chatterbox'ın diskteki dosyaları:** `E:\MERGEN\skills\chatterbox` klasörü duruyor (model ve Python ortamı; birkaç GB). Kod artık kullanmıyor; klasörü kendiniz silebilirsiniz.
- **Temizlik:** `docs/TEMIZLIK-ADAYLARI.md` içindeki listeye bakın; hangi grupları temizleyeceğimi söyleyin. Depo içindekileri ben kaldırırım (geri alınabilir); depo dışındaki klasörleri siz silersiniz.
- **Tek ses (M5) bağlandı (2026-10-10):** Mergen'i yeniden başlatın; sonra mikrofonla ya da VOICE ON açıkken sorduğunuz sorunun yanıtı on bir dilde aynı sesle okunur. Türkçe şimdiden M5 ile okunuyor.

### Ek (2026-10-10): temizlikten sonra sizde kalanlar
- **Mergen'i yeniden başlatın.** Bu, tek sesi (M5) on bir dilde ve sürekli açık ses sürecini devreye alır; yanıt sesi yaklaşık bir saniyede başlar.
- **`E:\MERGEN\_silinecek-2026-10-10\` klasörünü silin** (yaklaşık 13,2 GB). Önce birkaç gün kullanıp bir şeyin eksik olmadığını görmenizi öneririm.
- **`E:\MERGEN\skills\MoneyPrinterTurbo` klasörünü silin** (1,99 GB); taşıyamadım (erişim reddedildi).
- **Bakmanız gerekenler:** kökteki `mergen-anahtarlar.ps1` ve `mergen-rdp-ac.ps1` (okumadım), `EMERGENclaude-context`, `.agents`, `skills` altındaki kurulum betikleri, kökteki `data`, `vault`, `backups`.
- **`MERGEN_HOME` ortam değişkeni** hâlâ taşınan `test-install` klasörünü gösteriyor. Mergen bunu zaten yok sayıyor; isterseniz Windows ortam değişkenlerinden silebilirsiniz.

### Ek (2026-10-10): akışlı yanıt, video sesi, grafikler
- **Yeniden başlattıktan sonra deneyin:** uzun bir yanıt isteyin; metin yazılırken baloncuk dolmalı, VOICE ON açıksa ya da mikrofonla sorduysanız ses ilk cümlede başlamalı.
- **Video sesi artık M5.** Eski sese dönmek için Mergen'e "video sesini kokoro yap" yazın.
- **YouTube'a yüklerken:** videolarda "yapay zekâ ile üretildi/seslendirildi" bildirimini açın (ses modelinin lisansı bunu ister; ayrıntı `docs/VOICE.md`).
- **Grafikler:** Gelir ve Operasyon sayfasının üstünde. Gelir ve gider çubukları kasa defterine kayıt girdikçe dolar; şu an defterde kayıt yok.

### Ek (2026-10-11): toplu paket - yeniden başlattıktan sonra deneyecekleriniz
1. **Mergen'i yeniden başlatın.** Köşede küçük bir orb belirmeli (ekran yardımcısı).
2. **Yetenekler:** "Bugün Denizli'de hava nasıl", "Türkiye'de gündemde neler var", "ekranı görebiliyor musun", "sen Gemini misin" diye sorun.
3. **Günlük araçlar:** "20 dakika sonra çayı hatırlat", "listeme süt almayı ekle", "not al: …", "güne başlayalım", "Chrome'u aç", "sesi kıs", "geçen hafta indirdiğim PDF nerede".
4. **Ekran yardımcısı:** orb'a tıklayın (mini giriş). Kısayollar orb'un sağ tık menüsünde yazar; bu bilgisayarda kurulanlar: giriş Ctrl+Alt+K, bas-konuş Ctrl+Alt+T, dikte Ctrl+Alt+D, seçili metin Ctrl+Alt+S, imleç kipi Ctrl+Alt+F, imlece bak Ctrl+Alt+L. Kapatmak için sağ tık → "Yardımcıyı kapat" ya da Mergen'e "ekran yardımcısını kapat".
5. **Skill:** bir işi üç kez isteyin ya da doğrudan "şunu skill yap" deyin. Mergen tarifi kum havuzunda sınar, onayınıza sunar; onayladıktan sonra o skill yeniden sormadan çalışır.
6. **Kendini geliştirme:** "şu dosyada şunu iyileştir" deyin. Mergen değişikliği ayrı bir kopyada yapar, 700'den fazla testi koşar (birkaç dakika), sonucu söyler; onaylarsanız yedek alıp birleştirir ve yeniden başlar.

**Bilmeniz gerekenler:**
- **`self_merge` için verdiğiniz kalıcı izin artık kullanılmıyor.** Kendi kodunu ana koda alma her seferinde onayınıza gelir; bu sizin "insan onayıyla uygulasın" kararınızın gereği.
- **Kalıcı izinler artık uzmanlarda da geçerli.** Daha önce verdiğiniz 41 kalıcı izin fiilen kullanılmıyordu; şimdi günlük tavanlar içinde sormadan çalışacaklar. İzinler sayfasına bir kez göz atın; istemediğiniz varsa kapatın.
- **Görsel araçlarının kalıcı izni** (küçük resim, bölge yenileme) hâlâ sizde: İzinler sayfasından açın.
- **"İmlece bak"** ekran görüntüsünü buluta gönderir; bu yüzden her seferinde onayınıza düşer.
- **Telegram'dan Mergen'e yazma** ve **e-posta/takvim özellikleri** sizin bağlantı adımlarınızı bekliyor (bot anahtarı; Google hesabı).

### Ek (2026-10-11, ikinci paket): makbuz, dosyalarınıza soru, sağlık, güncelleme, Telegram, toplantı, karakter
Hepsi **Mergen'i yeniden başlattıktan sonra** yüklenir.

1. **Tek tıkla onay:** onay gerektiğinde sağ üstteki bildirimde ve orb'un yanında Onayla/Reddet çıkar. Geri alınamaz işlerde (yayın, silme, hesap bağlama, kendi kodunu birleştirme) düğme bir kez daha sorar.
2. **Günlük makbuz:** `http://localhost:3000/receipt` ya da Mergen'e "bugün ne yaptın, dışarı ne çıktı". "Son yaptığını geri al" derseniz son hatırlatıcı, not ya da yapılacak işlemi geri alınır.
3. **Dosyalarınıza soru:** yeniden başlattıktan yaklaşık 4 dakika sonra dizinleme arka planda başlar ve yaklaşık yarım saat sürer (3.370 belge). Sonra "şu teklifte ödeme vadesi neydi" gibi sorun.
   - **Atlanan klasörler:** adı hesap, parola, banka, telefon yedeği ya da WhatsApp içerenler dizine girmez (H: içinde `account info`, `phonebackup`, banka talimatı klasörleri ve benzerleri). Dahil etmek isterseniz kurulum sihirbazının "Files & Helper" adımına o klasörün tam yolunu ayrı bir satır olarak ekleyin.
   - **Bilmeniz gereken:** `Customer Info Details` gibi müşteri klasörleri dizine girer. Dizin bilgisayardan çıkmaz; ama bir soru sorduğunuzda eşleşen birkaç kısa parça dil modeline (Gemini) gider. Bunu istemiyorsanız o klasörü listeden çıkarmak için H: yerine alt klasörleri tek tek yazın.
4. **Beni tanı:** Mergen'e "beni tanı" deyin; tek tek dokuz soru sorar (hitap, şehir, çalışma saatleri, ilgi alanları…). İstediğinizi atlayabilirsiniz.
5. **Kurulum sihirbazı:** `http://localhost:3000/welcome`. Şehir, dizinlenecek klasörler ve ekran yardımcısı adımları eklendi; trade çıkarıldı.
6. **Sağlık:** "her şey çalışıyor mu" diye sorun. Haftada bir kendiliğinden tarar, 12 soruluk yetenek sınavı yapar ve bileşen güncellemelerine bakar.
7. **Bileşen güncellemeleri (kararınız gerekiyor):** "bileşen güncellemelerini göster" deyin. Bugünkü durum: `@composio/core` 0.21 → 0.22, `dotenv` 16 → 18, `imap-simple` 1 → 5, `playwright` 1.63 → 1.64, `screenshot-desktop` 1.15.6 → 1.15.7 **onayınızı bekliyor** (büyük sürüm, aralık dışı ya da kurulum betiği gerektiriyor); `mailparser` yaması 7 günlük bekleme süresi dolunca kendiliğinden kurulur. Onay verdiğinizde Mergen yedek alır, kurar, tüm testleri koşar; test geçmezse eski sürüme döner. Otomatik güncellemeyi kapatmak isterseniz söyleyin.
8. **Telegram (sizin adımınız):** BotFather'dan bir bot oluşturun, anahtarını kurulum sihirbazının "Keys" adımına **kendiniz** girin, HUD'da görünen 6 haneli kodu bota yazın. Sonra onaylar telefonunuza düğmeyle gelir ve sesli mesajla komut verebilirsiniz.
9. **Toplantı kaydı:** orb'un sağ tık menüsünden "Toplantı kaydı" ya da Ctrl+Alt+R. En çok 45 dakika. **Yalnız bu bilgisayarın mikrofonu** kaydedilir (kulaklık kullanıyorsanız karşı tarafın sesi kayda girmez). Katılımcılara kayıt yapıldığını söyleyin. Bitince Mergen tutanak ve eylem maddelerini çıkarır.
10. **Bağlam önerileri:** sabah bilgisayara döndüğünüzde orb "Güne başlayalım mı?" diye sorar; balona tıklarsanız özet gelir. İki saatten uzun aradan sonra "siz yokken" özeti gösterir.
11. **Karakter:** orb'un yerine kendi karakterinizi koymak için `E:\MERGEN\mergen-os\data\companion\character\` klasörüne PNG koyun: `idle.png` (zorunlu), isteğe bağlı `listening.png`, `working.png`, `alert.png`, `dictating.png`. 32–200 piksel, saydam arka plan, **keskin kenar** (yarı saydam pikseller koyu çerçeve olarak görünür). Yumuşak kenarlı saydamlık henüz desteklenmiyor.

### Ek (2026-10-11, bileşen güncellemesi): bitti - Mergen'i açıp şunlara bakın
Altı npm paketi ve iki Python ortamı güncellendi; testler ve gerçek çağrı denemeleri geçti. Sizde kalan, yalnız canlıda görülebilenler:

1. **Mergen'i başlatıcıyla açın.**
2. **Composio:** açılış günlüğünde `[COMPOSIO] hazir: notion, github, slack (15 arac)` satırı olmalı. `baslatilamadi (degraded)` görürseniz oturuma yazın (0.22 sürümü yalnız sahte anahtarla sınanabildi).
3. **Ses:** "Hey Mergen" deyin ve bir soru sorun; yanıt sesli gelmeli.
4. **Tarayıcı kullanan bir iş** (örnek: bir sayfanın ekran görüntüsü) isteyin; Playwright yeni tarayıcısıyla açılmalı.
5. **Karar (isteğe bağlı):** `dotenv`, `imap-simple`, `mailparser`, `screenshot-desktop` kodda hiç kullanılmıyor. Kaldırılsın isterseniz söyleyin.
6. **Geri dönüş gerekirse:** `git revert ce583e9` ve `npm install`; Python için `backups\manual\pre-component-updates-files\` içindeki `studio-freeze.txt` / `wake-freeze.txt`.

### Ek (2026-10-11): ekran yardımcısının dili
Mergen'i **yeniden başlattıktan sonra** HUD'u bir kez açın; yardımcı HUD'da seçili dile geçer. Sağ üstteki ayarlardan dili değiştirin: orb'un sağ tık menüsü, balonlar ve onay kartı birkaç saniye içinde aynı dile geçmeli. Geçmezse ya da bir dilde metin taşarsa oturuma yazın.

### Ek (2026-10-11): üretilen görseller sohbette
Mergen'i **yeniden başlattıktan sonra** bir görsel isteyin ("bir kedi görseli üret"). Onayladıktan sonra yanıtın altında küçük önizleme çıkmalı; tıklayınca büyür, altında "Büyüt", "Arka planı sil", "Yeniden üret" ve "Galeri" durur. Tüm çıktılar: `http://localhost:3000/gallery`. Köşedeki yardımcıdan isterseniz balonda da küçük önizleme görünmeli. Görünmezse oturuma yazın.

### Ek (2026-10-11): yardımcının yeni menüsü
Mergen'i **yeniden başlattıktan sonra** orb'a (ya da karaktere) sağ tıklayın: menü artık koyu zeminli ve kızıl vurgulu olmalı. Bir satıra tıklayınca menü kapanıp iş başlamalı; dışarı tıklayınca ya da Escape ile kapanmalı.

### Ek (2026-10-11): yanıt sırasında bantlar, seçim pencereleri, Ekip kartı
Bu üçü için yeniden başlatma gerekmez; HUD'u yenileyin (Ctrl+R).
1. Bir soru sorun ve yanıt gelirken üstteki sağlık çubuğuna ve alttaki akan banda bakın: artık okunur kalmalı, yalnız köşeler hafif kararmalı. Hâlâ fazla koyuysa söyleyin.
2. Sağ üstteki ayarlardan dil seçimini açın; açılan liste koyu olmalı. Başka bir sayfada açık renkli bir seçim kutusu, tarih alanı ya da kaydırma çubuğu görürseniz sayfanın adını yazın.
3. Bir uzman çalışırken Ekip kartına bakın: çalışan uzman kehribar renkte olmalı.

### Ek (2026-10-11): aynı anda birden fazla iş
Mergen'i **yeniden başlattıktan sonra**:
1. Bir görsel isteyin ve onaylayın. Mergen "başladı" demeli ve siz hemen başka bir şey sorabilmelisiniz. Sağ altta küçük bir iş şeridi çıkar (geçen süre, İptal). Görsel bitince sohbete ayrı bir mesaj düşer.
2. İlk görsel sürerken ikinci bir görsel isteyin: "sıraya girdi" demeli ve şeritte "Queued" görünmeli.
3. Sohbete `/sıra` yazın: çalışan ve bekleyen işler listelenir. `/dur` bekleyen işi sıradan çıkarır. **Çalışan işi henüz gerçekten durduramıyor**: "iptal istendi" yazar, iş arka planda biter ve sonucu atılır.
4. Bir yanıt beklenirken `/btw saat kaç` yazın: araya girip yanıt vermeli, ana konuşmaya yazılmamalı.
5. `/sonra yarınki planı özetle` yazın: süren işler bitince kendiliğinden çalışmalı.
6. Şerit bir kartın üstüne biniyorsa ya da Mergen "başladı" demek yerine sonucu bekliyormuş gibi davranıyorsa oturuma yazın.

### Ek (2026-10-11): müzik ve video kumandası
Mergen'i **yeniden başlattıktan sonra** Spotify, YouTube Music ya da YouTube'da bir şey çalarken deneyin:
1. "Hangi şarkı çalıyor?" → uygulama, parça ve sanatçıyı söylemeli.
2. "Sonraki şarkı", "duraklat", "devam et", "sesi kıs", "sessize al".
3. YouTube ya da Dailymotion'da "30 saniye ileri sar", "başa dön". Uygulama desteklemiyorsa Mergen bunu açıkça söyler; hangi sitede çalışmadığını oturuma yazın.
4. "Spotify'ın sesini yüzde 30 yap" (yalnız o uygulama kısılmalı).
5. Müzik çalarken "Hey Mergen" deyin: müzik durmalı, yanıt bitince devam etmeli. İstemezseniz: "otomatik duraklatmayı kapat".

### Ek (2026-10-11): yetenek denetimi
Yeniden başlattıktan sonra Mergen'e "kendini tara" deyin. "Araç ataması" satırında Core uzmanının kalabalık olduğu uyarısı çıkacak (59 araç); bölünmesini isterseniz söyleyin. Aynı satır 30 gündür hiç kullanılmayan araçları da sayar; ilk ay bu sayı yüksek görünür (kullanım kaydı bugün başladı).

### Ek (2026-10-11): hızlı medya komutları ve pencere komutları
Mergen'i **yeniden başlattıktan sonra**:
1. Müzik çalarken "sonraki şarkı", "sesi kıs", "30 saniye ileri sar" deyin ya da yazın: yanıt beklemeden, anında olmalı (dil modeline gitmiyor).
2. "Spotify'da Barış Manço aç" deyin: Spotify'da arama açılmalı. Çalmayı kendisi başlatamaz; ilk sonuca siz tıklarsınız.
3. "Masaüstünü göster", sonra "pencereleri geri getir", sonra "ekranı kilitle" deyin. Biri çalışmazsa hangisi olduğunu oturuma yazın.

### Karar: iki kaldırma (2026-10-11)
Hafta sonu test kipi kodu tamamen kaldırılacak (kararınız). Claude Code köprüsü için mesajınızı "kalksın" diye okudum; yeni oturumda silmeden önce tek sözcükle soracağım ("kalsın" demek istediyseniz köprü yerinde kalır).

### Uyandırma motoru (Vosk kaldırılmadan önce)
Vosk'u kaldırmadan önce yeni motorun tek başına "Hey Mergen"i yakaladığını görmem gerekir. Yeni oturumda sizden birkaç kez "Hey Mergen" demenizi isteyeceğim; yakalamazsa Vosk kalır.

### Piper ses modelleri (2026-10-11)
Piper kaldırıldı. Beş ses modeli (302 MB) silinmedi; `E:\MERGEN\_silinecek-2026-10-10\piper-ses-modelleri` altına taşındı. Mergen'i yeniden başlatıp sesli yanıtın çalıştığını gördükten sonra bu klasörü kendiniz silebilirsiniz.

### Dördüncü oturumdan kalanlar (2026-10-11)
1. **Mergen'i yeniden başlatın.** Sonra sırayla deneyin: (a) sesli yanıt hâlâ çalışıyor mu (Piper kaldırıldı); (b) "bildirimlerimi oku" deyin. Bildirim okuma gerçek bildirimle hiç denenmedi (geliştirme oturumunda kişisel veri gerekçesiyle engellendi); hata ya da boş uygulama adı görürseniz bana yazın. Banka ve doğrulama uygulamalarının içeriği bilerek gizlenir.
2. **Kullanılmayan dört npm paketi** kaldırıldı (siz Mergen'i kapattıktan sonra). Yapmanız gereken bir şey yok.
3. **Vosk'un kaldırılması** sizin sesinizi bekliyor (yukarıdaki "Uyandırma motoru" başlığı).
4. **Claude Code köprüsü** kararınızla kaldırıldı. İzinler sayfasında kartı artık yok; Mergen Code aynen çalışır.
5. **Klasik yerleşim sorusu:** tercih ve menü girişleri kalktı. Developer görünümü ve 1020 pikselden dar pencere hâlâ eski dizilimi (alttaki ekip şeridiyle) kullanıyor. Bunları da yeni yerleşime taşıyayım mı? (Görsel/yerleşim işi; "gerekli" derseniz yaparım.)

### "Şunu çal" denemesi (2026-10-11)
Mergen'i açınca deneyin: "YouTube'da <şarkı> çal", "Spotify'da <şarkı> çal" (Spotify açıkken), "Dailymotion'da <video> çal". Mergen sonucu "çalıyor" ya da "doğrulanamadı" diye söyler. Spotify ve Dailymotion gerçek ortamda denenmedi; çalmazsa hangi serviste ne olduğunu yazın. Deneme sırasında Edge'de iki YouTube sekmesi açık kaldı (Vivaldi); kapatabilirsiniz.

### Ses çıkışı denemesi (2026-10-11)
Kulaklık takılı ya da bağlıyken "kulaklığa geç", sonra "hoparlöre geç" deyin. Bu bilgisayarda deneme anında tek ses çıkışı olduğu için gerçek geçiş denenmedi.

### Yeni uzman ve iş özeti (2026-10-11)
Mergen'i açınca: Ekip kartında 12. üye olarak "Vera" görünmeli. "Bu hafta ne yaptık" ya da "bugünün makbuzu" gibi istekler artık Vera'ya gider. Uzun bir arka plan işi (görsel üretimi, video kurgu) bitince ham sonucun ardından kısa bir özet mesajı gelmeli; özet yanlış ya da gereksiz gelirse yazın, kapatırım.

### Ekran yardımcısı (2026-10-11)
Mergen'i açınca karakter yüzde 20 küçük görünmeli. İmleç kipini açın (Ctrl+Alt+F ya da sağ tık menüsü): yalnız kafa imleci izlemeli; kipi kapatınca tam karakter geri gelir. Boyut ya da kafanın kesim yeri hoşunuza gitmezse yazın; özgün görseller duruyor.

### Test kipinin kaldırılması (2026-10-16)
Hafta sonu test kipi kodu kalktı; sizin bir şey yapmanız gerekmiyor. Mergen'i açınca isterseniz bakın: Video Launch sayfasında "Hafta Sonu Test Modu" kartı artık yok; "Onaya gönder" düğmesi yalnız İzinler sayfasında yerel render modu açıkken çalışır. Zamanlanmış bir workflow bilgisayar ya da tarayıcı aracı kullanmak isterse kalıcı izniniz olsa bile Onaylar'a tek tek düşer; bu bilinçli.

### Skill'leri açmak (2026-10-16)
Mergen'i yeniden başlattıktan sonra Skills sayfasında pasif skill'lerin satırında **Etkinleştir** düğmesi görünür. Basınca Release Gate çalışır; geçerse onay penceresi açılır, onaylayınca skill draft-only olur. Geçmeyen skill için hangi adımın takıldığını yazar; bana o metni gönderin.

### Uygulama açma (2026-10-16)
Mergen'i yeniden başlattıktan sonra deneyin: "Claude'u aç", "Docker'ı aç", "hangi programlar yüklü". Mergen artık bilgisayarda kurulu her uygulamayı (Store uygulamaları dahil) adıyla açar. Birden çok uygulama eşleşirse hangisi olduğunu sorar. Kaldırma/kurma öğelerini açmaz.

### Ekranı okuma (2026-10-16)
Yeniden başlattıktan sonra deneyin: "hangi pencereler açık", "Claude penceresinde ne yazıyor", "ekranda ne var", "Mergen'i öne getir". Mergen ekranı bilgisayarda okur; görüntü buluta gitmez, okunan metin gizli değerlerden arındırılarak modele verilir. Parola yöneticisi pencerelerini okumaz.

### Uygulama içinde iş yaptırma (2026-10-16)
Yeniden başlattıktan sonra deneyin: "Claude'u aç, sonra New'e tıkla" (onay ister), ardından "Claude'da 30 dakika serbest çalış" deyin ve onaylayın; bu sürede Claude'daki tıklama ve yazmalar onaysız olur. "Gönder", "Sil", "Öde" gibi düğmeler ve Enter ile gönderme yine onay ister. Oturumu bitirmek için "oturumu bitir" ya da kill switch. Sonucu (özellikle Claude'da yazma) bana yazın.

### Dosyalarla çalışma (2026-10-16)
Yeniden başlattıktan sonra deneyin: "Belgeler klasöründe ne var?", "Masaüstündeki bir metin dosyasını oku", "İndirilenler'deki bir dosyayı Belgeler'e kopyala" (onay ister; isterseniz /permissions sayfasından `file_change` için kalıcı izin verin), ardından "son yaptığını geri al". "Şu dosyayı sil" Geri Dönüşüm Kutusu'na atar ve her seferinde onay ister; kalıcı silmez. H: sürücüsünde silme denerseniz sonucu yazın (sürücü yerel sabit disk değilse Mergen reddeder; bu bilerek böyle).

### Program kurma ve kaldırma (2026-10-16)
Yeniden başlattıktan sonra deneyin: "7-Zip yüklü mü, değilse kur". Mergen önce paketi bulur, onay kartında yayıncı, sürüm, boyut, yükleyici adresi ve lisansı gösterir; onaylarsanız kurar ve kurulduğunu doğrular. Bazı programlar Windows'un yönetici izni penceresini açar; onu siz onaylarsınız. Kaldırmayı da deneyebilirsiniz ("7-Zip'i kaldır"; yine onaylı). Mergen "winget kaynak sözleşmesi kabul edilmemiş" derse sözleşmeyi kabul etmek için onay ister; HUD'daki onay kartından onaylamanız yeter. Programın kendi penceresindeki "Kabul ediyorum / Evet" düğmelerine de Mergen her seferinde onayınızla tıklayabilir. **Yalnız Windows yönetici izni penceresindeki "Evet"e siz basarsınız** (Mergen o pencereye teknik olarak tıklayamaz; Windows güvenlik sınırı). Mergen önce izin istemeyen kurulumu dener; izin gerekirse HUD'da haber verir. Sonucu bana yazın.

### Sistem bilgisi ve PowerShell onay kartı (2026-10-16)
Yeniden başlattıktan sonra deneyin: "En çok bellek kullanan programlar hangileri?", "Diskimde ne kadar boş yer var?", "Bilgisayarımda Python kurulu mu?", "3000 portunu ne kullanıyor?" (hepsi onaysız). PowerShell gerektiren bir iş isteyin; onay kartında komutun ne yapacağının düz Türkçe yazdığını görün.

### Serbest çalışma oturumunu görmek ve durdurmak (2026-10-16)
Yeniden başlattıktan sonra deneyin: "Hesap Makinesi'ni aç", ardından "Hesap Makinesi'nde 5 dakika serbest çalış" deyip onaylayın. Köşedeki Mergen'in çevresinde kehribar bir halka ve kalan süre görünmeli. "9 çarpı 3 yap" deyin; sonra Esc tuşuna arka arkaya üç kez basın. Oturum hemen bitmeli ve balonda kısa bir makbuz çıkmalı ("Tıkladım: …"). Kill switch'e basmak da oturumu bitirir. Sorun olursa bana neyin göründüğünü yazın.

### Render'ı iş şeridinden durdurmak (2026-10-16)
Yeniden başlattıktan ve yerel render modu açıkken deneyin: bir kısa video isteyin ("AI kanalı için kısa video yap"), render onayını verin. Ekranın altındaki iş şeridinde render görünmeli; "/dur" ve iş numarasını yazın (ör. `/dur 3`) ya da şeritteki İptal'e basın. Render durmalı, sohbete "iptal edildi" yazmalı. Uzun video hazırlanırken `/dur N` derseniz yarım taslak içerik listesine düşmemeli.

### Yeni Sistem merkezi (2026-10-16)
Yeniden başlatma gerekmez (HUD dosyaları diskten okunur); Mergen açıksa HUD'u yenilemeniz yeterli. Sol kenar → **Sistem merkezi**: üstte "Her şey yolunda" ya da "Dikkatinizi istiyor" satırı, altında altı görev kartı, en altta kapalı **Gelişmiş**. Kartlardan sayfaları açın; her sayfanın başında ne işe yaradığı, her ayarın altında "Ne yapar / Açınca / Geri almak için" satırları ve rozetler var; teknik bölümler sayfanın altındaki kapalı Gelişmiş'te. Ayarlar → tema ile açık temayı da deneyin. Beğenmediğiniz ad ya da cümleyi bana yazmanız yeterli. Ctrl+K'ya "harcama", "sessiz", "sesli yanıt" yazmayı deneyin.

### Nixy çentiği: ada (2026-10-16)
Yardımcıyı yeniden başlattıktan sonra (Mergen'i yeniden başlatmak yeterli) deneyin: Mergen'e onay isteyen bir iş verin (ör. bir e-posta taslağı göndermesini isteyin). Ekranın üst ortasında çentik açılıp onay kartını göstermeli; kartı kapatıp beklerseniz üstte küçük bir **ada** ("1 onay bekliyor", kızıl kenar) kalmalı. Adanın üzerine gelince kart yeniden açılır. Sonra "Hesap Makinesi'nde 5 dakika serbest çalış" deyip onaylayın: ada kehribar kenarlı olmalı ve kalan süreyi göstermeli; Esc'e arka arkaya 3 kez basınca oturum biter ve makbuz çentikte görünür. Not: köşedeki orb henüz duruyor (5. adımda kalkacak). Beğenmediğiniz boyut ya da metni bildirin.

### Nixy çentiği: köşedeki karakter kalktı (2026-10-16)
Yardımcı yeniden başladıktan sonra köşedeki karakter (orb) artık görünmez; Mergen'e ekranın üst ortasındaki çentikten ulaşırsınız (fareyi üst kenarın ortasında kısa süre tutun ya da Ctrl+Alt+Space). Deneyin: bir metni seçip Ctrl+Alt+S, çentikte "Özetle"; Nixy'nin üstüne sağ tıklayıp menüyü açmak. Ctrl+Alt+F artık bir şey yapmaz. Eski karakter görselleri `data/companion/character/` klasöründe duruyor; isterseniz kendiniz silebilirsiniz.

### Nixy çentiği: diller (2026-10-16)
HUD'da dili değiştirin (örneğin English): çentikteki cümle ("I'm here. What shall we do?"), Gönder düğmesi ve hızlı eylemler seçtiğiniz dilde görünmeli. Çeviride tuhaf duran bir sözcük varsa bildirin.

### Nixy çentiği: düğmeler, uyku, Kaydedildi, ölçek (2026-10-16)
Yeniden başlattıktan sonra çentiği açın: sağ üstte üç düğme olmalı (↗ HUD'u açar, 🔈 sesli yanıtları kapatır, ✕ çentiği kapatır). Hızlı eylemlerden "Not al" ile bir not kaydedince "✓ Kaydedildi." görünmeli. Sessiz saatler açıksa o saatlerde Nixy uyur. Ekranınız %125/%150 ölçekliyse çentik ve yazılar orantılı büyük görünmeli; taşan ya da kesilen yazı görürseniz bildirin.

### Nixy çentiği: düzeltmeler (2026-10-16, sizin denemenizden)
Yardımcıyı yeniden başlattıktan sonra (Mergen'i yeniden başlatmak yeterli) çentiği açın: giriş kutusunun sağında 🎙 ve ⊞ ayrı kutularda görünmeli; yazınca ➤ çıkmalı. ⊞'ye basınca altta hızlı eylemler (Not al, Hatırlatıcı, Yapılacak, Güne başla …) açılır, "Tümü ›" ikinci sayfayı gösterir. Çentiğin çevresinde ince kızıl çerçeve olmalı; sağ üstteki renkli düğmelerin üzerinde biraz durunca ne işe yaradıkları yazar.

### Sesli sohbet akışı (2026-10-16)
Mergen'i yeniden başlattıktan sonra deneyin: "Hey Mergen, yarın hava nasıl?" Yanıt bitince "Hey Mergen" demeden "Peki cumartesi?" deyin (8 saniye içinde; HUD'da "LISTENING · 8S", üstteki adada yeşil geri sayım). Mergen uzun konuşurken "Hey Mergen, dur" deyin: susmalı. Kulaklıkla konuşmaya başlamanız yeterli. Pencere açıkken yanınızdakine "Akşam ne yiyelim?" deyin: Mergen yanıt vermemeli. Size yönelik bir sözü kaçırırsa cümleye "Mergen" ekleyin ve bana örneği yazın.

### Hatırlatma: Mergen logosu (2026-10-16)
Mergen logosunu orijinal hâline çevirmek istediğinizi söylediniz. Hazır olduğunuzda "logoyu orijinaline çevir" deyin; hangi dosyanın orijinal sayılacağını (ör. eski bir commit ya da elinizdeki dosya) birlikte belirleyelim.

### "Hey Mergen": yeni motorun denenmesi (Vosk'u kaldırmadan önce) (2026-10-16)
Önemli: bugüne kadar "Hey Mergen"i hep eski motor (Vosk) yakalamış; yeni motor bir yol hatası yüzünden hiç yüklenmemiş (düzeltildi). Mergen'i yeniden başlatın, farklı uzaklık ve ses tonlarıyla 10 kez "Hey Mergen" deyin, sonra bana "uyandırma günlüğüne bak" deyin. Yeni motor yakalıyorsa Vosk'u kaldırırım.

### Beşinci oturumun denemeleri (2026-10-16, gece)
Mergen'i yeniden başlattıktan sonra (yardımcı ve uyandırma süreci de yenilenir) sırayla deneyin; çalışmayanı bildirin:
1. **Çentikte onay kartı:** onay isteyen bir iş verin (ör. "masaüstüne deneme.txt yaz"). Çentikteki kart tam genişlikte olmalı; Onayla ve Reddet yan yana okunmalı.
2. **İngilizce sesli yanıt:** "Hey Mergen, what's the weather like today?" Yanıt İngilizce ve **sesli** gelmeli. İsterseniz Almanca ya da İspanyolca da deneyin.
3. **Sohbette "1-2 kısa cümle" yazısı:** sesli bir soru sorun; sohbette sorunuzun altında artık "(Sesli komut: …)" satırı görünmemeli.
4. **Onaysız gündelik işler:** "Not Defteri'ni aç ve 'merhaba dünya' yaz" → onay istemeden yazmalı. "İnternette Denizli hava durumu ara" → tarayıcıda arama sayfası onaysız açılmalı. "Kaydet"e basmasını isterseniz yine onay istemeli (bilerek).
5. **Uzmana devir hızı:** "Atlas'a yapay zekâ haberlerini araştırt" gibi bir iş verin; yanıt öncekinden belirgin hızlı gelmeli (ana model ikinci kez özetlemiyor).
6. **Çentik formları:** ⊞ → Not al / Hatırlatıcı / Yapılacak ile kayıt yapın; "✓ Kaydedildi." hemen gelmeli (artık dil modeli kullanılmıyor). Hatırlatıcı "Yarın" seçilirse yarın 09:00'a kurulur.
7. **Kurulumda dil modeli:** HUD'da kurulum sihirbazını açın (Welcome); 7. adımda sağlayıcı listesi çıkmalı. Seçim yapıp Continue'ya basınca onay penceresi sorar; seçim Language models sayfasında görünmeli. Anahtarı kendiniz girersiniz; asistan girmez.

### Altıncı oturumun denemeleri (2026-10-17)
Mergen'i yeniden başlattıktan sonra sırayla deneyin; `/self-test` sayfasında ilgili maddeyi yeniden işaretleyin:
1. **Not Defteri:** "Not Defteri'ni aç ve merhaba dünya yaz." → onay istemeden yazmalı. Yazamazsa artık "yazdım" dememeli; neyin yapılamadığını söylemeli.
2. **İngilizce soru:** "Hey Mergen, what's the weather like today?" → ilk yanıt İngilizce olmalı.
3. **Uzmana devir:** "Atlas'a yapay zeka haberlerini araştır." → devir için ayrı model turu yok; yanıt öncekinden hızlı gelmeli (asıl gecikme ücretsiz modelin hızı).
4. **Serbest çalışma:** "Hesap makinesinde 5 dakika serbest çalış." → zamanlanmış iş değil, oturum izni onayı (çentikte kart) gelmeli; onaylamadıysanız "çalışıyorum" dememeli.
5. **İnternette arama:** "İnternette Denizli hava durumunu ara." → tarayıcıda arama sayfası açılmalı; "Denizli hava durumunu bul" → sekme açılmadan yanıt.
6. **Bekleyen fikirler (`/backlog`):** seçim kutuları, "Tümünü seç", "Seçilenleri yeniden onaya sun / arşivle", "Hazır video" filtresi. Arşiv silmez.
7. **Setup Center (`/setup`):** en üstte "Bağlantı durumu" kartı: ne bağlı, ne eksik, resmi adres, adımlar.
8. **Riskli ayar onayı:** örneğin Bilgisayar kullanımı sayfasında ekran iznini açarken onay penceresinde "Ne yapar / Açınca / Geri almak için" satırları görünmeli.
9. **Ctrl+K:** "Spending limit" ya da "Quiet hours" seçince sayfa açılıp doğrudan o ayara kaymalı.
10. **Bildirimleri sesli okuma (düzeltildi `ebbf9d4`):** "Hey Mergen, bildirimleri oku." → yanıt yazıyla birlikte **sesli** gelmeli. Kök neden: yanıttaki ⚠️ emojisinin görünmez parçası yerel ses motorunu bozuyordu; ses hiç çalmıyordu.
11. **Tanıtım turu (yeni `fdfdc96`):** tepsi → Sistem → **Mergen tour** (ya da `/tour`). Ok tuşlarıyla ilerler, Esc atlar; Türkçe HUD dilinde Türkçe. Kurulum sihirbazı bitince bir kez kendiliğinden açılır.
13. **Mergen'in sesi (yeni `c2c1593`, `0ec9c23`):** `/welcome` sihirbazında "07 · Mergen's voice" adımında bir sese dokunun → o sesle dinletmeli; Devam deyince sohbet yanıtları ve "Hey Mergen" yanıtları o sesle gelmeli. Sohbette "sesini F2 yap" da çalışır.
12. **Video yayın köken kaydı (yeni `0902ec6`):** bir Studio videosunu sohbette isteyip render'ı **Onaylar** ekranından onaylayın; render bitince Mergen günlüğünde `koken kaydi yazildi … -> yayin kapisi: …` satırı görünür (video sesi M5; kapı "acik (onay gerekir)" demeli. Günlükte `#N video sesi: M5 (Supertonic…)` satırını da görün: önceden M5 kuruluyken Kokoro seçilebiliyordu, düzeltildi).

### Sekizinci oturumun denemeleri (2026-10-17)
Mergen'i yeniden başlattıktan sonra:
1. **Eski kısa video hattı kaldırıldı:** tepside artık "Video Launch" ve "Video Quality" yok; `g v` / `g q` kısayolları da yok. "Bu fikrin videosunu yap" (`content_render`) artık Video Studio ile üretir; render'ı **Onaylar** ekranından onaylayın. Bekleyen fikirler sayfasında storyboard'u olmayan eski fikirler "Video Studio ile yaptır" der (toplu yeniden sunma model çağırmaz).
2. **İlk 5 dakika (yeni):** yeni bir kullanıcı kurulum sihirbazını bitirince sohbette beş adımlık liste çıkar (model seç, ilk soru, hatırlatıcı, onay kartı, "Hey Mergen"); bitenler ✓ olur, "Dene" örnek cümleyi yazı kutusuna koyar (göndermez), "Listeyi kapat" kalıcı gizler. Sizde adımların çoğu zaten bitmiş olabilir; liste yalnız eksik adım varsa görünür.
3. **Hata raporu (yeni):** `/self-test` sayfasının altında "Hata raporu hazırla" → `data/reports/bug-reports/` altına dosya yazılır ve önizlemesi görünür. İçinde adınız, klasör yollarınız, sohbet ya da anahtar olmamalı; görürseniz bildirin. Hiçbir yere gönderilmez.
4. **Uygulama güncellemesi — KARAR VERİLDİ (A) ve yazıldı (`5471795`).** Sizin bir kez yapmanız gereken: **sürüm imza anahtarını oluşturmak.** Ürünü başkalarına dağıtmaya başlamadan önce yeterli; acil değil.
   - **Nasıl:** depo DIŞINDA bir klasör seçin (ör. şifreli bir USB ya da kişisel belgeler altında `mergen-anahtar`). Terminalde Mergen klasöründe: önce parolayı ayarlayın (PowerShell: `$env:MERGEN_RELEASE_PASSPHRASE = "uzun-bir-parola"`), sonra `node scripts/release-keygen.js D:\mergen-anahtar`.
   - Çıkan `config/release-pubkey.pem` dosyasını commit edin (açık anahtar, gizli değil). `mergen-release-private.pem` dosyasının **yedeğini** ikinci güvenli bir yere alın ve parolayı not edin: kaybolursa dağıtılmış kurulumlar yeni paketleri kabul etmez.
   - **Sürüm yayınlamak:** `package.json` sürümünü artırıp commit → `node scripts/release-pack.js --key D:\mergen-anahtar\mergen-release-private.pem --notes "ne değişti"` → `data/updates/out/` altındaki `.mergenpkg` dosyasını kullanıcıya verirsiniz. Kullanıcı onu kendi `data/updates/inbox/` klasörüne koyar ve Setup Center → "Mergen güncellemesi"nden onaya gönderir.
5. **Telefondan onay (kolaylaştı):** Setup Center → en üstteki "Bağlantı durumu" kartında Telegram satırı. BotFather'dan bot belirtecini alıp "İsteğe bağlı" bölümünde kaydedin (yeniden başlatma gerekmez); kartta görünen **6 haneli kodu** Telegram'da botunuza gönderin. Eşleşince satır "BAĞLI" olur ve onay kartları telefonunuza düşer.
6. **Video hattı (yeni, `docs/VIDEO-HATTI-PLANI.md`):** Mergen'i yeniden başlatın, sonra:
   1. Sohbette "Mergen'i tanıtan kısa bir video hazırla" deyin → yanıtta ya "Onaylar #N" ya da (kalıcı izin verdiyseniz) "render sıraya alındı" yazmalı; "gönderdim" deyip hiçbir şey yapmamış olmamalı.
   2. Ana ekrandaki **Video Studio** kartında "1 video onayınızı bekliyor" satırına tıklayın → **Content Pipeline** açılır; satırda "Onayla #N" düğmesi olmalı.
   3. Onaylayın → satır "Render ediliyor" olmalı; bitince "Hazır" ve video Galeri'de.
   4. Panelin üstündeki "N onaya sunulmamış video" kartından eski 36 video için **Hepsini onaya sun** ya da **Hepsini arşivle** (silmez).
   5. "Videom ne durumda?" diye sorun → yanıt paneldeki cümleyle aynı olmalı (tahmin değil).
7. **Toplu onay (yeni):** aynı türden 2+ onay varsa Onay Kuyruğu'nun üstünde "Hepsini onayla (N)" ve "Hepsini reddet" çıkar. Toplu onay yalnız render gibi geri alınabilir işlerde ve bugün kalan render hakkı kadar (gerisi yarına bekler); yayın, dosya yazma, PowerShell gibi işler tek tek onaylanır. Onay penceresi sorar.
8. **Composio engellenen araçlar:** Mergen'i yeniden başlattıktan sonra Setup Center → "Connected apps" satırında "3 blocked: ad (neden)" görünmeli. Adları bana iletirseniz hangisinin gerçekten gerekli olduğuna birlikte bakarız (engeller kendiliğinden kalkmaz).


49. **YENİ (2026-11-16) — Nixy Android'i çentik paneliyle deneme:** (a) Telefon ve PC'ye **Tailscale** kurup aynı hesapla giriş yapın (ya da ikisi aynı Wi-Fi'de olsun). (b) `apps/nixy_mobile/build/app/outputs/flutter-apk/app-release.apk` dosyasını telefona aktarıp kurun (ayarlardan "bilinmeyen kaynaklardan kurulum" izni gerekir; eski Nixy sürümü varsa üstüne kurulur). (c) PC'de HUD → **Uzak Erişim** sayfasından eşleştirme kodu alın; uygulamada adresi (PC'nin Tailscale 100.x adresi) ve kodu girin, "bu cihaza güven" açık kalsın. (d) Uygulamada çentiği açın, "diğer uygulamaların üstünde göster" iznini verin. (e) Başka bir uygulamadayken çentiğe **yarım saniye basılı tutun**: Not / Hatırlatıcı / Yapılacak ve medya tuşları açılır. Çalışmayan veya garip olanı asistana söyleyin.
