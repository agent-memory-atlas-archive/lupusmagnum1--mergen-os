# Arayüz sadeleştirme planı: "iOS kadar basit" ve herkes için sesle tam kullanım (taslak; §9 kararları kısmen alındı)

Kullanıcı isteği (2026-10-24): "Ana HUD dışında ayarlar dağınık, bazı sayfalar yalnız adresi elle girince açılıyor. Ana tasarımı değiştirmeden, HUD tasarım dili ve renk paletine sadık kalarak son kullanıcı için iOS kadar basit bir arayüz planlayalım." Ek karar (aynı gün): **ana HUD tasarımında hiçbir değişiklik yok**; **Nixy çentiği HUD'un bir kolu gibi görünmeli**, şu anki "8-bit" görüntüden çıkıp cyberpunk glass diliyle tam uyumlu olmalı.

Bu belge `docs/AYARLAR-SADELESTIRME-PLANI.md`'nin (A1–A4) devamıdır: ayar kataloğu, bağlantılar listesi, üç durumlu izinler ve sayfa kullanım sayacı zaten var; bu plan onların üstüne kurulur, yeniden yazmaz.

## 1. İlkeler

1. **Bir ekran, bir iş.** Her sayfa tek soruya yanıt verir ("Mergen neye bağlı?", "Neye izin verdim?"). Teknik seçenekler **Gelişmiş** altında katlı durur.
2. **Her yere iki dokunuşta ulaşılır.** Adresi elle yazmadan açılmayan sayfa kalmaz; her sayfanın bir menü yeri ve aramada bir adı olur.
3. **Aynı iskelet her sayfada.** Başlık + geri, gruplu liste satırları (simge · ad · değer · ›), anahtar (aç/kapa), boş durum, sonuç kartı. Kullanıcı bir sayfayı öğrenince hepsini bilir.
4. **Varsayılan tek adım.** Onay, bağlama, içe aktarma tek dokunuşla biter; ikinci teyit yalnız geri alınamaz işte (S2, `16d792e`).
5. **Tek dil.** Sayfa, HUD'da seçili dilde konuşur; Türkçe sayfada İngilizce düğme olmaz.
6. **Söyle, Mergen yapsın.** Üst kutu ve "Bana eşlik et" (rehberli eşlik) her ayarın kısa yoludur; ekran yalnız gösterir ve onaylatır.

## 2. Değişmeyenler

- **Ana HUD (`apps/hud/index.html`) görünümü, düzeni, çekirdeği, logo, tipografi, renk paleti** olduğu gibi kalır (kullanıcı kararı 2026-10-24). Koyu tema varsayılan ve birebir korunur; renkler yalnız belirteç (`hud-theme.css`, `docs/HUD-THEME.md`).
- Güvenlik düzlemi: onay kuyruğu, K0–K4, kill switch, kanıt, injection kalkanı, buluta veri onayı aynen geçerli. Sadeleştirme hiçbir güvenlik adımını kaldırmaz, yalnız gereksiz tıklamayı kaldırır.
- Eski sayfa adresleri çalışmaya devam eder (yer imleri, rehberler, testler kırılmaz). Yeni npm paketi, ikinci ayar/onay sistemi yok.

## 3. Bulgular (2026-10-24 envanteri)

| Bulgu | Ayrıntı |
|---|---|
| **42 HUD sayfası**, tepside **31 düz giriş** | Gruplama yok; "Setup Center", "Setup wizard", "Accounts & connections", "AI model", "Your permissions" yan yana. |
| **Yalnız adresle açılan sayfalar** | `/store` (Mağaza), `/accounts` (Hesaplar / parola kasası), `/gallery` (Galeri), `/receipt` (Günlük makbuz), `/self-test`, `/launch`, `/spatial`. Hiçbiri tepside ya da aramada yok. |
| **Ayarlar ~14 sayfaya dağılmış** | Kurulum (`/setup`, 35 denetim), model (`/llm`), izinler (`/permissions`), gizlilik (`/privacy`), güvenlik (`/safety`), hafıza (`/mind`), ses (`/voice-tr`, `/voice-packs`), bilgisayar kullanma (`/pcuse`), maliyet tavanı (`/operator#cost`), telefon (`/remote`, `/m`), hesaplar (`/accounts`), mağaza (`/store`), ilk kurulum (`/welcome`). |
| **Dil karmaşası** | ~20 sayfa Türkçe sabit metin (çeviri katmanı yok), ~13 sayfa İngilizce + çeviri, `/setup` İngilizce sabit; Türkçe `/store`'da İngilizce düğmeler (B11). |
| **Uzun işlerin sonucu görünmüyor** | Test-düzelt döngüsü, skill uyarlama gibi işler bitince açık bir kart çıkmıyor (B8, B9). |
| **Gerçek kullanım (yerel sayaç, 5 gün)** | En çok: `/llm` 8, `/setup` 6, `/permissions` 5, `/suggestions` 5, `/integrations` 4. 30 sayfa hiç açılmamış (sayaç yalnız HUD içinden açılanı sayar; az veri, karar için bir hafta daha beklenmeli). |
| **Çift onay** | DÜZELTİLDİ (S2, `16d792e`): geri alınabilir yerel işler tek dokunuş. |
| **Nixy çentiği "8-bit"** | Tk tuvali kenar yumuşatma yapmaz; saydamlık renk anahtarıyla (`#010203`) yapıldığı için kenarlar basamaklı; bulanıklık, yarı saydam cam ve ışıma yok. Ana HUD'un cam paneliyle aynı aileden görünmüyor. |

## 4. Hedef bilgi mimarisi (ana HUD'a dokunmadan)

Tepsinin görünümü değişmez; yalnız **içeriği** beş başlık altında toplanır (karar 1). Her başlık iOS'taki gibi gruplu bir liste sayfası açar; eski sayfalar onun alt satırlarıdır.

| Alan | İçindekiler (mevcut sayfalar) |
|---|---|
| **Bugün** | Onaylar, Öneriler, Günlük makbuz, Özetler ve sessiz saatler, Ne yaptım (Mergen Shield) |
| **Oluştur** | Uzun videolar, Fikir bekleme listesi, Sosyal taslaklar, Galeri, Ürün fabrikası, Gelir ve operasyon, Performans |
| **Otomasyon** | Mağaza (skill'ler, workflow'lar), Skill kütüphanesi, Skill atölyesi, Otomatikleşebilecek işler, Workflow maliyeti, Geliştirici araçları |
| **Ayarlar** | Aşağıdaki §5 |
| **Yardım** | Mergen turu, Mergen neler yapabilir, Kendini dene (`/self-test`), Kurulum sihirbazı |

## 5. Tek "Ayarlar" sayfası (iOS Ayarlar gibi)

Yeni sayfa `/settings` — veri kaynağı **mevcut** ayar kataloğu (`settings-catalog.js`), bağlantılar özeti (`connections-overview.js`) ve rehberler (`marketplace/guides`). Değerleri yine mevcut kod değiştirir; sayfa yalnız adresler.

- **Üst kart:** "Mergen hazır mı?" — bağlantı yüzdesi, eksik zorunlu adım ve tek düğme ("Bana eşlik et").
- **Gruplar (her satır: simge · ad · şimdiki değer · ›):**
  1. Bağlantılar ve hesaplar — dil modeli, Google, YouTube, Composio uygulamaları, Telegram, stok görsel; Hesaplar ve parola kasası
  2. Model ve maliyet — seçili model, zor görev modeli, harcama tavanı
  3. İzinler ve güvenlik — iş türü izinleri, güvenilir uygulamalar/paketler, kill switch, güvenlik ve denetim
  4. Ses ve görünüm — "Hey Mergen", yanıt sesi, ses paketleri, tema, dil, çentik
  4b. **Erişilebilirlik** — sesli sonuçlar, ekranı sesli anlat, kolay okuma, hareketi azalt, uzun süreler, erişilebilirlik kısayolu (§10 V6b; hepsi isteğe bağlı)
  5. Gizlilik ve hafıza — Mergen'in hatırladıkları, verilerim, saklama süreleri
  6. Telefon — telefon erişimi, `/m` bildirimi
  7. Bilgisayar kullanma — PC Use, sessiz saatler
  8. Geliştirici — Mergen Code, harici ajan, MCP
  9. Bakım — güncelleme, yedek, sağlık taraması, kendini dene
- Satıra dokunmak: basit ayar (aç/kapa, seçim) satırın içinde değişir; karmaşık olan mevcut sayfayı **ilgili bölümüne** açar (`/llm#set-key` gibi). Her sayfada "‹ Ayarlar" geri düğmesi.
- Arama: üst kutudaki yerel ayar eşleşmesi (A1) bu sayfanın satırlarına götürür.

## 6. Ortak sayfa iskeleti (sheet kiti)

Var olan `hud-surface.css` / `hud-surface.js` genişletilir (yeni çerçeve yok): `hx-list` gruplu liste, `hx-row` satır, `hx-toggle` anahtar, `hx-adv` Gelişmiş (zaten var), `hx-empty` boş durum, `hx-result` sonuç kartı (uzun iş bitince: ne oldu, nerede, geri al), `data-guide` eşlik düğmesi (zaten var). Yalnız belirteç renkleri; HUD'un cam paneli, ince camgöbeği çizgi ve kızıl vurgu dili.

## 7. Nixy çentiği: cyberpunk glass (HUD'un kolu)

**Hedef:** ana HUD'un cam paneliyle aynı aile — yumuşak köşeler, yarı saydam koyu cam, ince camgöbeği kenar ışığı, durum renginde (idle camgöbeği, dinliyor yeşil, çalışıyor kehribar, uyarı kızıl) ince iç ışıma, Inter / JetBrains Mono, akıcı açılış (yumuşatılmış eğri). Nixy karakteri kenar yumuşatmalı çizilir. Başvuru: `docs/mockups/companion-notch.html` ve HUD'un kendisi.

**Neden 8-bit görünüyor:** Tk tuvali çizgi ve köşeleri yumuşatmaz; pencere saydamlığı tek renk anahtarıyla yapıldığı için kenarlar basamaklı; Tk'de yarı saydam katman ve bulanıklık yok.

| Seçenek | Ne | Artı | Eksi |
|---|---|---|---|
| **N1** | Pillow ile 3× çözünürlükte çizip küçültme: köşeler, cam degrade, kenar ışığı, Nixy | Yeni bağımlılık yok (Pillow uyandırma ortamında kurulu); her Windows'ta | Masaüstüyle kenar birleşimi renk anahtarı yüzünden hâlâ sert olabilir |
| **N2** | Windows 11 DWM: akrilik/mika arka plan + yuvarlak köşe (`DwmSetWindowAttribute`, ctypes) | Gerçek cam bulanıklığı, sistem yumuşatması, bağımlılık yok | Yalnız Windows 11; kenarsız pencerede davranışı önce prototiple görülmeli |
| **N3** | Çentiği WebView2 ile HTML olarak çizmek (pywebview) | HUD'un CSS'i birebir | **Yeni bağımlılık** (kullanıcı onayı şart), daha ağır, süreç sayısı artar |
| **N4** | **Evrensel cam (seçilen yol):** iki katman — alt katman piksel başına saydam katmanlı pencere (`UpdateLayeredWindow`, ctypes; Windows 7'den beri her sürümde), Pillow ile 3× çizilip küçültülmüş: yumuşak köşeler, %85–90 koyu cam tonu (masaüstü hafifçe görünür), ince gürültü dokusu, camgöbeği kenar ışığı, durum renginde iç ışıma, kenar yumuşatmalı Nixy. Üst katman: içerik (yazı, düğmeler) cam alanının içinde, kenarlardan içeride duran Tk penceresi; yazılar opak cam üzerinde yumuşatılır | Windows 10 ve 11'de aynı görünüm, yeni bağımlılık yok, ekran yakalanmaz | Gerçek bulanıklık yok (cam ton + doku ile verilir); iki katmanın birlikte taşınması prototipte doğrulanmalı |

**Karar (2026-10-24):** Windows 11 camı (N2) çok sınırlı kullanıcıya hitap ediyor → **N4 evrensel cam**. Gerçek arka plan bulanıklığı için ekranın çentik arkasındaki parçasını yakalayıp bulanıklaştırmak mümkündür ama çentik bugün "ekranı izlemez"; bu yalnız kullanıcı ayrıca isterse ve yalnız bellekte değerlendirilir (öneri: yapılmasın). Önce yalnız prototip: çentiğin üç hali (kapalı ada, açık, onay kartı) için önce/sonra ekran görüntüsü; kullanıcı onaylamadan ana dosyaya geçilmez. Davranış (kısayollar, onay kartı, rehber balonu, sessiz saatler) değişmez.

## 8. Aşamalar (her biri ayrı commit, testli, kullanıcı denemeli)

| # | İş | Bitti sayılır |
|---|---|---|
| **U0** | S2 çift onay | BİTTİ `16d792e` |
| **U1** | Yetim sayfalar: `/store`, `/accounts`, `/gallery`, `/receipt`, `/self-test` tepsiye ve aramaya; her sayfada "‹ Geri" | Adres yazmadan her sayfaya iki dokunuşla ulaşılır; test: tepside olmayan HUD sayfası kalmaz (bilinçli istisnalar listeli) |
| **U2** | Sheet kiti (§6) + sonuç kartı (B8/B9); tepsiden açılan bütün alt sayfalar ana HUD tasarım diline (karar 1) | Uzun iş bitince kart çıkar; her alt sayfa aynı iskelet ve HUD cam dilinde (sayfa sayfa, her biri ayrı commit) — **Durum (2026-10-24):** kit, ekran okuyucu katmanı ve sonuç kartları (iş şeridi, test-düzelt döngüsü, skill uyarlama) BİTTİ (`82dd4a2` + sonraki); alt sayfaların tek tek kite geçişi sürüyor. |
| **U3** | `/settings` tek Ayarlar sayfası (§5) | Bütün ayarlar tek listeden bulunur; eski sayfalar ilgili bölümüyle açılır — **Durum (2026-10-25):** BİTTİ (`apps/hud/settings.html`; yeniden başlatınca canlı). |
| **U4** | Tepsi içeriği beş başlık (§4) — karar 1: onaylandı | 31 düz giriş yerine 5 başlık; eski adresler çalışır — **Durum (2026-10-25):** BİTTİ (`hud-vnext.js` `AREAS`/`openArea`; Bugün'de Gelen Kutusu, Ayarlar'da Sistem merkezi; canlıda bakıldı) |
| **U5** | Tek dil: sabit metinli sayfalar çeviri katmanına (önce TR + EN, sonra 12 dil); `/store` İngilizce düğmeler (B11) | Türkçe HUD'da İngilizce düğme kalmaz (test: sayfa metni taraması) — **Durum (2026-10-25):** TR BİTTİ (`apps/hud/assets/hud-i18n-tr.js`, `tests/hud-i18n-tr.test.js`; 613 metin tarandı, yalnız marka/ürün adları kaldı). Açık: diğer 10 dil, marketplace workflow açıklamaları. |
| **U6** | S1 SKILL.md tek adım; "kolay" listesi yalnız işe yarayanlar (B7) | Yapıştır → tek onay kartı — **Durum (2026-10-25):** BİTTİ (`/store` "Tek adımda ekle"; tarama yineleneni, şüpheliyi ve asistan bakım/geliştirici skill'lerini "kolay" saymaz) |
| **U7** | Nixy cam prototipi (§7) → onaylanırsa uygulama | Önce/sonra görüntüleri kullanıcı onaylar |
| **U8** | Kullanım verisiyle az kullanılanları aramaya katlama (A4 ikinci parça) | En az bir haftalık veri |

## 9. Kararlar

1. ~~Tepsi içeriği~~ **Karar (2026-10-24):** "ana HUD'a dokunma" tepsi içeriğini kapsamaz → U4 yapılır (görünüm aynı, içerik beş başlık). **Ek karar:** tepsiden açılan **her sayfa ana HUD'un tasarım anlayışını sürdürür** (cam panel, ince camgöbeği çizgi, kızıl vurgu, aynı tipografi ve belirteçler) → U2 sheet kiti bütün alt sayfalara uygulanır. Her şey olabildiğince basit.
2. ~~Nixy yaklaşımı~~ **Karar (2026-10-24):** N4 evrensel cam (§7); Windows 11'e özel çözüm yok.
3. ~~Sıra~~ **Karar (2026-10-24):** §11 birleşik sıra ve V2 sesli onay tasarımı (iki haneli sözlü kod) onaylandı.
4. **Karar (2026-10-24):** V5 ve V6'nın sesli kısmı Android erişilebilirlik ayarları gibi **isteğe bağlı**: Ayarlar → Erişilebilirlik bölümünde her biri ayrı anahtar, varsayılan kapalı, sesle de açılır.

## 10. Herkes için: sesle tam kullanım ve erişilebilirlik (kullanıcı isteği 2026-10-24)

İstek: "Neredeyse kör bir insan bile her özellikten sonuna kadar faydalanabilmeli; Mergen sözlü olarak gerekli hemen her ayarı yapabilmeli."

**Bugünkü durum (ölçüm, 2026-10-24):**
- Ayar kataloğunda 23 kayıt var; **sesle/sohbetle değiştirilebilen yalnız 6** (odak kipi, sessiz saatler, şehir, otomatik duraklatma, yalnız yerel, kill switch). 4'ü yalnız HUD ekranında (tema, görünüm, yoğunluk, hareket), 7'si yalnız durum söyler, 6'sı sayfaya götürür. Model seçimi, harcama tavanı, iş türü izinleri, güvenilir uygulamalar, yanıt sesi, çentik, dil, rehberler sesle yönetilemiyor.
- **Onaylar sesle verilemiyor** (bilinçli: ajan kendi onayını veremez; hoparlörden gelen bir ses de "onayla" diyebilir).
- Ekran okuyucu desteği seyrek: Setup'ta 35 denetime karşı 2 etiket, Gizlilik'te hiç yok; birçok düğme yalnız simge.
- Hata iletileri bazen ham kod (`KILL_SWITCH_ACTIVE`, `GUIDE_UNKNOWN`); uzun işin sonucu sesle söylenmiyor.

**Hedef:** her özellik üç yoldan da tam kullanılır — **ses** (Hey Mergen / çentik), **ekran okuyucu + klavye** (Windows Ekran Okuyucusu, NVDA), **göz** (kolay okuma). Hiçbiri güvenlik adımını atlatmaz.

| # | İş | Ayrıntı | Bitti sayılır |
|---|---|---|---|
| **V1** | **Ayar kataloğunu bütün kullanıcı ayarlarına genişlet** | Her ayar tek kayıtta: eş anlamlılar (12 dil), şimdiki değeri sesle söyleme, izinli değerler, risk. Değeri yine mevcut kod değiştirir (ikinci ayar sistemi yok). Riskli ayar → sesli özet + onay kuyruğu; "yalnız ekrandan" olanlar (kill switch'i KAPATMA, K4) sesle değişmez, Mergen nerede olduğunu söyler. Kill switch'i AÇMAK her yoldan serbest. | "Hey Mergen, varsayılan modeli Gemini yap", "harcama tavanı günlük 2 dolar", "çentiği kapat", "yanıt sesini değiştir", "Telegram bağlı mı" modelsiz ya da tek araçla çalışır; test: tepsideki her ayar katalogda |
| **V2** | **Sesli onay (güvenli)** | Yalnız tek dokunuşluk (S2 tek adım) işler sesle onaylanır: Mergen işi okur, kullanıcı "evet onayla" der. İki adımlı (geri alınamaz) işlerde Mergen **rastgele iki haneli bir kod** söyler, kullanıcı kodu tekrarlar (hoparlörden gelen kayıtlı ses kodu bilemez). Uyandırma sözcüğü şart, süre 20 sn, kill switch ve injection kalkanı geçerli; para/K4 işleri sesle hiç onaylanmaz. | Sesli onay günlükte "voice" kanalıyla görünür; testler: kodsuz/yanlış kodla iki adımlı iş onaylanmaz — **Durum (2026-10-25):** BİTTİ (`services/operator/voice-approve.js`, `tests/voice-approve.test.js`); canlı tur YASIN-ACTIONS 38. |
| **V3** | **Sesle gezinme ve okuma** | "Onaylarımı oku", "önerileri oku", "bu sayfada ne var", "Ayarlar'ı aç", "nerede kalmıştım", "ne yapabilirim" — kısa, numaralı yanıtlar; "ikinciyi aç / ayrıntı / geri" yerel hızlı yolla (rehber kontrol sözleri gibi, modelsiz). | Ekrana bakmadan onaylar, öneriler, ayarlar ve rehberler kullanılabilir — **Durum (2026-10-25):** BİTTİ (`services/operator/voice-nav.js`, `tests/voice-nav.test.js`); canlı tur YASIN-ACTIONS 36. Onay sesle verilmez (V2). |
| **V4** | **Ekran okuyucu ve klavye** | Sheet kitinde (U2) her denetimin adı, sırası ve durumu doğru; simge düğmelere ad; canlı bölgeler (yeni onay, iş bitti); her sayfa yalnız klavyeyle kullanılabilir; odak halkası belirteç renginde. | Otomatik denetim testi: adsız düğme, etiketsiz kutu, başlıksız sayfa kalmaz; kullanıcı Ekran Okuyucusu ile bir tur dener — **Durum (2026-10-24):** otomatik denetim testi (`tests/hud-a11y.test.js`) ve adlandırma katmanı BİTTİ; kullanıcı turu YASIN-ACTIONS 34. |
| **V5** | **Kolay okuma kipi** (Erişilebilirlik bölümünde isteğe bağlı anahtar, V6b) | Büyük yazı, yüksek karşıtlık, azaltılmış hareket — belirteç kipi olarak (koyu tema varsayılan ve birebir korunur; kullanıcı kararı 2026-10-09 tema kiplerini serbest bırakıyor). Sesle de açılır ("yazıları büyüt"). Çentik de izler. | Kip açılınca HUD ve alt sayfalar okunur; kapatınca birebir eski görünüm — **Durum (2026-10-25):** BİTTİ (`hud-theme.js` `data-easy`, Erişilebilirlik → Kolay okuma, "yazıları büyüt"); **açık:** çentik (Python) henüz izlemiyor |
| **V6** | **Sade dil ve Erişilebilirlik ayarları** | (a) Her zaman: ham hata kodları yerine "ne oldu + ne yapabilirsiniz" cümlesi (12 dil). (b) **Ayarlar → Erişilebilirlik** (Android'deki gibi, her biri ayrı anahtar, varsayılan kapalı, sesle de açılır — kullanıcı kararı 2026-10-24): *Sesli sonuçlar* (uzun iş bitince kısa sesli bildirim, sessiz saatlere uyar), *Ekranı sesli anlat* (yeni onay, öneri ve sayfa değişimini söyler), *Kolay okuma* (V5), *Hareketi azalt*, *Daha uzun dokunma/yanıt süresi* (onay kartı ve dinleme penceresi süreleri), *Erişilebilirlik kısayolu* (ör. Ctrl+Alt+A ya da "Hey Mergen, erişilebilirliği aç" ile hepsini birden). | Kullanıcıya ham kod gösterilmez; her anahtar kapatınca birebir eski davranış — **Durum (2026-10-25):** BİTTİ (`apps/hud/assets/hud-a11y.js`, `tests/hud-a11y-v6.test.js`); sade dil TR/EN (diğer 10 dil açık); Kolay okuma V5'te; canlı tur YASIN-ACTIONS 37. |
| **V7** | **Sesli ilk kurulum** | Kurulum sihirbazı ve "Beni tanı" sorularını Mergen sesle sorar; bağlantılar rehberli eşlikle (G4) ilerler. | Ekrana bakmadan dil modeli ve Telegram bağlanır — **Durum (2026-10-25):** BİTTİ (`services/operator/voice-setup.js`; "sesli kurulum" / "kuruluma devam"); canlı tur YASIN-ACTIONS 39. Açık: profil soruları yalnız Türkçe |

**Genel ayarlar dışında sadeleşmesi gerekenler (öneri):**
- **İçerik üretimi:** "bir video yap" → konu, süre, ses sorulur; render sırası, onay ve sonuç tek konuşmada; Studio ayarları Gelişmiş'te.
- **Otomasyon:** workflow kurmak sohbetle ("her pazartesi 9'da haftalık raporu gönder") → tek plan kartı; mağaza ve skill içe aktarma tek adım (U6).
- **Onaylar:** her kartta tek cümlelik "ne olacak / geri alınır mı"; aynı türden çok onay tek kartta (var olan toplu onay); sesli onay (V2).
- **Hesaplar ve bağlantılar:** her bağlantının yanında "Bana eşlik et" (G4'ün kalanı: Google, YouTube, sosyal hesaplar).
- **Hata ve sorun giderme:** "çalışmıyor" denince Mergen sağlık taramasını kendisi yapar, sonucu bir cümleyle söyler, düzeltmeyi önerir.
- **Telefon:** `/m` ve Telegram aynı sade dili ve sesli kullanımı izler.

## 11. Birleşik sıra (öneri)

U1 (yetim sayfalar) → V1 (sesle ayarlar) → U2 + V4 (sheet kiti + ekran okuyucu, alt sayfalar HUD diline) → U3 (/settings) → V3 (sesle gezinme) → V6 (sade dil, sesli sonuç) → U5 (tek dil) → V2 (sesli onay; tasarımı kullanıcı onaylar) → U6 (skill tek adım) → U4 (tepsi beş başlık) → V5 (kolay okuma) → V7 (sesli kurulum) → U7 (Nixy cam prototipi; ayrı oturumda paralel de olabilir) → U8 (kullanım verisiyle katlama).
