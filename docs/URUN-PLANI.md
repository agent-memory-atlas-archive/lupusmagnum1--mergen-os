# Mergen ürün ve satış planı

> Başlangıç: 2026-11-10. Kullanıcı: "para lazım, satılacak ürün yapmalıyız."
> Bu belge kod değil, plandır. Kararlar §1'de; "ÖNERİ" yazanlar Claude'un önerisidir ve kullanıcı onaylamadan karar sayılmaz.
> İlgili: `docs/LAUNCH-PLAN.md` (lansman), `docs/SESSION-HANDOFF.md` §7, `docs/YASIN-ACTIONS.md` (kullanıcı adımları).

## 1. Kullanıcı kararları (2026-11-10)

| Konu | Karar |
|---|---|
| Hedef kitle | **Sınırlanmaz; Mergen herkese hitap eder.** "Yalnız yaşlılara satarız" fikri geri alındı. Teknik bilgisi olmayanlar ve görme engelliler ayrı bir pazar değil, ürünün erişilebilirlik gücüdür. |
| **Ana kitle (kullanıcı kararı 2026-11-11; ürün, lansman ve site buna göre)** | **Parayı harcayacak ana kitle:** (1) **yerelde çalışan, denetlenebilir AI isteyen teknik meraklılar** ("nerd"ler); (2) **sosyal medya yönetimini otomasyona çevirmek isteyen içerik üreticileri**; (3) **düz Windows yerine işini HUD içinde AI ile birlikte yürütmek isteyen arayüz meraklıları**. **Teknik olmayanlar, yaşlılar ve engelliler yan kanattır**: ürün onlara da hitap eder (ses, erişilebilirlik, onay + geri alma kalır), ama ana hedef, ana mesaj ve satışın yüzü değildir. Önceki "ürün yönü: yaşlı/görme engelli için sesli yardımcı" önerisi (2026-11-09 (9)/(10)) bununla geçersiz. |
| İlk ödeyen | Bütün kitleler (bireyler, teknik olmayanlar ve yakınları, tek kişilik işletme/creator, gizlilik odaklı teknik kullanıcı, işletmeler). İlk parayı kimin ödeyeceğine görüşme verisi karar verir (§6). |
| Model | **BYOK kalır.** Mergen dahili/yönetilen model satmaz; herkes kendi sağlayıcısını ve anahtarını seçer. Model ücreti kullanıcı ile sağlayıcı arasındadır. |
| Gelir ayakları | **Mergen Pro** (kişisel), **ticari lisans** (işletmeler; AGPL + CLA kararının devamı), **uzaktan kurulum + eğitim hizmeti**. |
| İşletmeler | Mergen'de bugün işletmeye satılacak özellik neredeyse yok; **kurumsal hazırlık için geliştirme planı** yapılır (§8). |
| Özellik gizleme | **Şimdilik hiçbir şey gizlenmez ve kesilmez.** Görüşmelerden sonra yeniden bakılır (§7). |
| Fiyat | **Görüşmelerden sonra.** Bu belgede yalnız sınanacak aralıklar var (§4). |
| Pazar | **Her şey global, İngilizce** (`LAUNCH-PLAN` 2026-11-06 kararı aynen). Türkçe destek ürün içinde sürer. |

## 2. Açık görüş: durum ne?

- **Güçlü yanlar (gerçek, kanıtı üründe):** yerel öncelik, her dış eylemde onay, kanıt ve geri alma, model bağımsızlığı, sesle kullanım, on iki dil, ekran öğretici ve rehberli eşlik, dışarı çıkan veri sayacı.
- **Satışı zorlaştıranlar:**
  1. **AGPL ve ücretsiz kod:** yazılımın kendisi için para istemek zor. Ödenen şey kolaylık, güven, destek ve lisanstır.
  2. **BYOK teknik olmayan kişi için engel:** anahtar almak çoğu insanın bilmediği bir adımdır. Çözüm üründe olmalı, sağlayıcıda değil (§5-G8).
  3. **Hız:** hızlı yollar bile 12–26 sn ölçüldü (2026-11-09 denemesi). Sesli asistanda 3 sn üstü "bozuk" algılanır.
  4. **Güven:** metni değiştirme, dil karışması ve yanlış model etiketi gibi hatalar görüldü. Bir kısmı 2026-11-09'da düzeltildi; canlıda yeniden denenmedi.
  5. **Genişlik:** ürün çok şey yapıyor ama "tek cümlede neden alayım" net değil. Video "hep aynı" çıkıyor.
  6. **Tek geliştirici + destek kapasitesi:** her ücretli müşteri destek ister. Destek saati fiyatlandırılmazsa zarar.
- **Gelir beklentisi (dürüst):** ilk 90 günde gelir küçük olur (yüzlerce ile birkaç bin dolar). Asıl değer, kimin neden ödediğini öğrenmektir. Daha büyük bir gelir rakamı yazmak abartı olur.

## 3. Hedef müşteri ve kim öder

**Öncelik (kullanıcı kararı 2026-11-11):** ana kitle C (yerel/teknik meraklı), B (içerik üreticisi; sosyal medya otomasyonu) ve HUD/arayüz meraklıları; A (teknik olmayan, yaşlı, engelli) yan kanat; D (küçük işletme) §8 hazır olunca. Aşağıdaki tablo sıra değil, kitle tanımıdır.

ÖNERİ: Ürün herkes için. Satış mesajı **"iş akışına" göre** kurulur, yaşa ya da engele göre değil:

| Kitle | Ne için öder | Kim öder | İlk ölçüt |
|---|---|---|---|
| A. Bilgisayarla uğraşmak istemeyen birey (teknik olmayan, yaşlı, görme engelli dahil) | Sesle iş yaptırmak, korkmadan denemek (onay + geri alma) | Çoğu zaman yakını (çocuğu, eşi), bazen dernek | Kurulum hizmeti + Pro |
| B. Tek kişilik işletme / creator | Zaman: e-posta, takvim, sosyal taslak, belge soru-cevap | Kendisi | Pro |
| C. Gizlilik odaklı teknik kullanıcı | Yerel, denetlenebilir ajan; kendi modeli | Kendisi (az öder; sponsor olabilir) | Tanınırlık, katkı, Pro'nun bir kısmı |
| D. Küçük işletme (1–20 kişi) | Çalışanlara güvenli AI asistanı, denetim kaydı | İşletme | Ticari lisans (§8 hazır olunca) |

Açık soru (kullanıcıya): A kitlesinde "yakın öder" varsayımı görüşmede sınanacak. Doğrulanırsa "aile/yakın" mesajı satış sayfasının ana yüzü olur.

## 4. Değer ve katmanlar (BYOK)

| Katman | İçerik | Fiyat aralığı (ÖNERİ; görüşmeden sonra karar) |
|---|---|---|
| **Ücretsiz (AGPL)** | Bütün özellikler; kendi anahtarın; GitHub Discussions desteği | $0 |
| **Mergen Pro** (kişisel, yıllık) | İmzalı kurulum ve otomatik güncelleme kanalı; öncelikli destek (e-posta, yanıt süresi sözü); premium rehber ve workflow paketleri (mevcut imzalı katalog M1 üzerinden); BYOK kurulum sihirbazının rehberli sürümü | $39–99/yıl aralığı sınanır; ilk 100 kişiye kurucu fiyatı fikri |
| **Kurulum + eğitim hizmeti** (tek seferlik, uzaktan) | Kurulum, anahtar alma, mikrofon/ses ayarı, 3 günlük işin birlikte kurulması, 1 ay e-posta desteği | Saatlik iş maliyetini karşılamalı; aralık görüşmede sorulur |
| **Ticari lisans** (işletme, koltuk başına yıllık) | AGPL yükümlülüğü olmadan işte kullanım + §8 kurumsal özellikleri + destek sözleşmesi | §8 hazır olmadan satılmaz |

Açık görüş:
- Pro'da lisans anahtarını kod içinde zorlamak AGPL'de anlamsızdır; kod çıkarılabilir. Pro'nun değeri **sunucu tarafında ve insanda** olmalı: güncelleme kanalı, imzalı premium paket teslimi, destek. Kopya korumasına emek harcanmaz ("dürüst müşteri" modeli).
- Ödeme altyapısı için global satışta **merchant-of-record** (vergi/KDV'yi satıcı adına üstlenen) bir hizmet öneriyorum (ör. Paddle, Lemon Squeezy). Türkiye'den satıcı kabulü ve koşullar **doğrulanmadı**; kullanıcı kontrol eder. Şirket/vergi kaydı kullanıcı adımıdır.

## 5. Rakipler ve farkımız

> Fiyat ve özellikler 2026 ortası bilgisine dayanır; satış sayfasında kullanılmadan önce doğrulanmalı.

| Rakip | Ne sunar | Mergen'in farkı | Mergen'in zayıf yanı |
|---|---|---|---|
| Microsoft Copilot (Windows içinde) | Ücretsiz/M365 ile, işletim sistemine gömülü, ekranı görür | Yerel öncelik, onay + kanıt + geri alma, model seçimi, açık kod | Kurulum gerektirir; Copilot zaten orada ve ücretsiz |
| ChatGPT / Claude / Gemini masaüstü ve ajan modları | Güçlü model, tarayıcı/bilgisayar kullanımı | Bir şirkete bağlı değil; veri yerelde; her dış adım onaylı; Türkçe yerel ses | Ham model kalitesi onların; onlar daha hızlı |
| Tarayıcı ajanları (Perplexity Comet, Chrome'da Gemini vb.) | Web işlerini otomatikleştirme | Tüm PC (uygulamalar, dosyalar, medya, bildirimler), yerel kasa | Web işinde onlar daha akıcı |
| Be My Eyes / Be My AI, Seeing AI | Görme engelliye ücretsiz görsel betimleme | PC'de iş yaptırma, rehberli eşlik, onaylı eylem | Onlar ücretsiz ve telefon odaklı; bu kitle ücretsize alışkın |
| NVDA (ücretsiz), JAWS (ücretli) ekran okuyucu | Ekranı okur | Mergen ekran okuyucunun yerine geçmez, yanında "işi yaptıran" katmandır | Ekran okuyucu uyumu canlıda kanıtlanmadı |
| Açık kaynak ajanlar (Open Interpreter, OpenClaw vb.) | Ücretsiz, geliştiriciye yönelik | Güvenlik düzlemi (K0–K4, kill switch, injection kalkanı), sesli ve teknik olmayana uygun HUD | Topluluk ve tanınırlık onlarda |
| **Gerçek rakip:** AnyDesk/TeamViewer ile yardım eden yakın | "Gel şunu bir yap" | Yakının yükünü alır; yakın onay kartını telefondan görebilir (Telegram köprüsü var) | Yakın zaten ücretsiz |

**Tek cümlelik fark (ÖNERİ):** "Bilgisayarında senin yerine iş yapan, her adımı önce soran, yaptığını gösteren ve geri alabilen, istediğin modelle çalışan asistan."

## 6. İlk 5–10 görüşme

### 6.1 Kimlerle (ÖNERİ, toplam 8–10)
- 2 teknik olmayan yetişkin + 1 yakını (kim öder?)
- 1 görme engelli kullanıcı (ekran okuyucu kullanan)
- 2 tek kişilik işletme sahibi / creator
- 2 gizlilik odaklı teknik kullanıcı (yerel model kullanan)
- 1–2 küçük işletme sahibi ya da BT sorumlusu (ticari lisans ve §8 için)

Görüşmeler global ve İngilizce hedefe uygun olarak çevrim içi de olabilir. Türkçe konuşan tanıdıklar da geçerlidir; önemli olan gerçek davranıştır.

### 6.2 Kurallar
- Mergen'i **anlatma, satma.** Önce onların hayatını dinle. Ürün ancak son 10 dakikada gösterilir.
- Gelecek varsayımı değil, **geçmiş davranış** sor ("Ne zaman en son…?"). "Kullanır mısın?" sorusuna herkes kibarlıktan "evet" der.
- Her görüşmeden sonra 5 satır not: en büyük acı, şu an ne kullanıyor, ne kadar harcıyor, kim karar veriyor, bir alıntı.

### 6.3 Soru listesi
**Herkese (15–20 dk):**
1. Bilgisayarda en son ne zaman bir işte takıldınız? Ne oldu, nasıl çözdünüz?
2. Bilgisayarda haftada en çok zamanınızı alan, sıkıcı bulduğunuz üç iş nedir?
3. Bu işler için bugün ne kullanıyorsunuz (program, kişi, yapay zekâ)? Neden o?
4. Yapay zekâ asistanı (ChatGPT, Copilot vb.) kullandınız mı? En son neye kullandınız? Neyi sevmediniz?
5. Bir yapay zekânın bilgisayarınızda tıklama/yazma yapmasına izin verir miydiniz? Neden ya da neden değil? Ne olsa güvenirdiniz?
6. Hiç bir programın ya da asistanın yanlış bir şey yaptığını gördünüz mü? Ne hissettiniz, ne yaptınız?
7. Bilgisayar/yazılım için şu an ayda ne kadar ödüyorsunuz? En son neye para verdiniz ve neden?
8. Bir sağlayıcıdan anahtar almak (ör. Google'dan ücretsiz anahtar) sizin için ne kadar zor olurdu? (Teknik olmayanlarda yalnız gözlemle, terim kullanmadan.)

**Teknik olmayan / yakını:**
9. (Yakına) Ayda kaç kez "şunu bir yapar mısın" diye aranıyorsunuz? En sonuncusu neydi? Ne kadar sürdü?
10. Bu yükü alan bir şey için kim ödeme yapardı: siz mi, o mu?

**Görme engelli:**
11. Hangi ekran okuyucuyu kullanıyorsunuz? En çok nerede takılıyorsunuz?
12. Sesle iş yaptırdığınız bir şey var mı? Sizi en çok ne yavaşlatıyor?

**İşletme / creator:**
13. Haftada kaç saatiniz e-posta, takvim, sosyal medya ve belgeyle gidiyor?
14. Müşteri ya da şirket verisini bir yapay zekâya vermekten çekinir misiniz? Kural var mı?
15. (BT sorumlusu) Çalışanlara bir yapay zekâ aracı vermek için hangi şartlar şart? (yönetim paneli, denetim kaydı, merkezi ayar, tek oturum açma, veri yerinde kalma)

**Son 10 dakika (demo sonrası):**
16. Gördüğünüzden neyi yarın kullanırdınız? Neyi hiç kullanmazdınız?
17. Kurulumu sizin yerinize biri yapsa bunun için ne öderdiniz? (Rakam sorulur; "pahalı/ucuz" sınırları: hangi fiyatta "bu çok ucuz, güvenmem", hangisinde "pahalı ama düşünürüm", hangisinde "asla").
18. Size haber vereyim mi? Bir tanıdığınızı önerir misiniz? (Gerçek ilgi ölçüsü: e-posta/telefon bırakmak.)

## 7. Özellikler: kalacak / kesilecek / gizlenecek

**Karar: şimdilik hiçbir şey gizlenmez ve kesilmez.** Görüşmelerden sonra yeniden bakılır.

ÖNERİ (görüşme sonrası değerlendirme için hazır liste; karar değil):
- **Satışın yüzü:** sesli sohbet, günlük araçlar (hatırlatıcı, not, yapılacaklar), dosya bulma, program açma, ekran öğretici ve rehberli eşlik, onay kartları, günlük makbuz ve geri alma, telefondan onay, belge soru-cevap, e-posta/takvim okuma ve taslak, medya ve bildirimler.
- **Gelişmiş kip adayları:** Studio/video, sosyal, gelir panosu, Mergen Code, DevOps, harici kod ajanı, mağaza ve skill platformu, workflow, kendini geliştirme, OpenAI uyumlu uç, MCP, Safe Core analiz ekranları, model yönlendirme ayrıntıları.
- **Satış paketinden çıkarma adayı:** trade (finans tavsiyesi algısı, yasal risk). Açık kaynakta kalır.
- Görüşmede ölçülecek: kimse "video" demiyorsa video yalnız tanıtım aracına iner (2026-11-09 ürün yönü notu).

## 8. Kurumsal hazırlık (ticari lisans için geliştirme planı)

Açık görüş: kurumsal satış uzun sürer (aylar) ve tek geliştiriciye ağırdır. **Hedef "küçük işletme (1–20 kişi)"** olsun, büyük kurum değil. Aşağıdaki işler **en az 3 işletme görüşmesi** (§6, soru 15) "bunu isterim" demeden başlamaz. Yeni özellik oldukları için önce `SESSION-HANDOFF` §7'ye yazılır ve kullanıcıya sunulur (CLAUDE.md §2b).

Mevcut temel (yeniden yazılmaz, genişletilir): denetim kaydı ve zaman makinesi, proof pack, saklama politikası (retention), politika simülatörü, kill switch, dışarı çıkan veri sayacı, Ollama ile tam yerel kip, yedek ve geri dönüş.

| Sıra | İş | Neden | Büyüklük (kaba) |
|---|---|---|---|
| K1 | **Kuruluş politikası dosyası**: yönetici tarafından dağıtılan, kullanıcının değiştiremediği kilitli ayarlar (izinli sağlayıcılar, kapalı araçlar, K-katman tavanları, maliyet tavanı) | Her BT sorumlusunun ilk sorusu "neyi kapatabilirim?" | Orta; `settings-catalog` + `action-permissions` üstüne |
| K2 | **Sessiz kurulum ve toplu dağıtım** (komut satırı parametreli kurulum, politika dosyasıyla) | 5+ bilgisayara elle kurulum olmaz | Orta; mevcut `install.ps1` üstüne |
| K3 | **Denetim dışa aktarma** (tarihli, imzalı, gizli değer redakteli CSV/JSON) | Uyum ve iç denetim | Küçük; proof pack + audit üstüne |
| K4 | **Lisans/koltuk bilgisi** (yerel, imzalı lisans dosyası; çevrimdışı doğrulama; zorlamasız) | Faturalama ve destek hakkı | Küçük |
| K5 | **Veri işleme belgesi** (GDPR/KVKK: ne nerede durur, ne dışarı çıkar; alt işlemci = kullanıcının seçtiği model sağlayıcısı) | Satın alma şartı | Belge; kod yok |
| K6 | **Merkezi yönetim paneli** (birden çok bilgisayarın durumu, politikası) | Büyüdükçe gerekir | Büyük; sunucu gerektirir. **90 gün içinde yapılmaz** |
| K7 | Tek oturum açma (SSO), rol tabanlı yetki | Büyük kurum şartı | Büyük; **küçük işletme hedefinde gereksiz** |

## 9. En büyük iki engel: hız ve güven

### 9.1 Hız (hedef: modelsiz yanıt < 1 sn; model gerektiren basit iş ilk ses < 3 sn; "bakıyorum" geri bildirimi < 0,5 sn)
| # | İş | Not |
|---|---|---|
| H1 | **Önce ölç:** her istekte aşama süreleri (uyandırma, konuşma tanıma, sınıflama, model ilk parça, araç, ses ilk parça) günlüğe ve HUD tanılama sayfasına | Ölçmeden düzeltme tahmin olur |
| H2 | En sık 30 isteği modelsiz hızlı yola al (2026-11-09'da hatırlatıcı/yapılacaklar başladı) | En ucuz ve en büyük kazanç |
| H3 | Basit işte gönderilen araç listesini küçült (34 aracın tanımı her istekte gidiyor) | Bağlam küçülür, model hızlanır |
| H4 | Anında sesli geri bildirim ("bakıyorum…") ve ilk cümlede ses başlatma (akışlı yanıt var; ilk parça süresi ölçülür) | Algılanan hız |
| H5 | Isınma: ses ve konuşma tanıma modelleri açılışta yüklü; ilk istek soğuk değil | |
| H6 | BYOK uyarısı: ücretsiz model yavaşsa kurulum sihirbazı bunu açıkça söyler ve hızlı seçenekleri fiyatıyla gösterir (seçim kullanıcının) | Sessiz geçiş yok kuralı korunur |

### 9.2 Güven
| # | İş | Not |
|---|---|---|
| G1 | Kullanıcının metni **aynen** korunur (2026-11-09'da hatırlatıcı/yapılacaklarda düzeltildi; e-posta/not/taslakta da denetlenir) | |
| G2 | Dil karışması yok: yanıt dili = HUD dili; karışık yanıt testlerle yakalanır | |
| G3 | Her eylemden sonra sesli ve yazılı tek cümle: "Yaptım: …  Geri almak için 'geri al' deyin." | Makbuz + geri alma zaten var; görünür olmalı |
| G4 | Onay kartı sade dilde: ne olacak, neye dokunacak, geri alınabilir mi | Teknik terim yok |
| G5 | Doğru model rozeti ve "bu yanıt yerelde üretildi / şu sağlayıcıya gitti" bilgisi (rozet 2026-11-09'da düzeltildi) | Dışarı çıkan veri sayacıyla bağlanır |
| G6 | **Kod imzalama:** Windows SmartScreen'in "tanınmayan yayıncı" uyarısı ilk dakikada güveni öldürür | Sertifika kullanıcı adımı (ücretli) |
| G7 | Hata olunca dürüstlük: "yapamadım, nedeni şu" (uydurma başarı yok); kendi kendini sınama sonuçları (14/16) açıkça görünür | |
| G8 | **BYOK rehberi:** "anahtar al" adımı rehberli eşlikle sesli ve ekranda gösterilerek (`screen-tutor` ve `guides`); Mergen anahtarı görmez, kullanıcı yapıştırır | Teknik olmayanın en büyük duvarı |
| G9 | Canlı yeniden deneme: 2026-11-09 §A cümleleri HUD'dan yeniden yazılır | Birleştirme sonrası yapılmadı |

## 10. Lansman ve satış kanalı

ÖNERİ (`LAUNCH-PLAN` ile uyumlu, global, İngilizce):
1. **Açık kaynak lansmanı = huni:** GitHub + Hacker News (Show HN) + r/LocalLLaMA, r/selfhosted + X. Mesaj güven ve yerel öncelik. Tanınırlık buradan gelir, para az gelir.
2. **Satış sayfası** (mergenos.com adayı): üç kart (Ücretsiz / Pro / Kurulum hizmeti) + "işletmeler için: bekleme listesi". Fiyat görüşmeden sonra.
3. **Erişilebilirlik kanalı:** görme engelli toplulukları ve dernekleri (global ve yerel) ile ücretsiz deneme ve geri bildirim. Para değil güven ve hikâye kaynağı. Canlı ekran okuyucu denemesi bitmeden bu iddia kullanılmaz.
4. **Creator/tek kişilik işletme kanalı:** Mergen'in kendi ürettiği kısa videolar (her video kullanıcı onaylı) + "nasıl yaptım" yazıları.
5. Her dış adım (gönderi, hesap açma, alan adı, ödeme altyapısı) kullanıcının onayıyla ya da kendisi tarafından yapılır.

## 11. 30 / 60 / 90 gün hedefleri

| Gün | Hedef | Ölçüt |
|---|---|---|
| **30** (≈ 2026-12-10) | 8 görüşme yapıldı ve notlandı; H1 ölçüm + H2–H4; G1–G4, G9; kurulum hizmeti sayfası taslağı; ödeme altyapısı ve kod imzalama araştırıldı | 8 not; ölçülen medyan yanıt süresi; **ilk 1–2 ücretli kurulum** |
| **60** (≈ 2027-01-09) | Fiyat kararı; Pro içeriği hazır (güncelleme kanalı, 3 premium rehber/workflow paketi, öncelikli destek süreci); G6 kod imzalama; G8 BYOK rehberi; kapalı beta 15–20 kişi; 3 işletme görüşmesi → §8 için karar | beta kullanıcısının 7. gün geri dönme oranı; 3 işletme yanıtı |
| **90** (≈ 2027-02-08) | Halka açık lansman (LAUNCH-PLAN kapıları kapanmışsa); Pro satışta; işletme hedefi doğrulandıysa K1–K5 başlamış | Hedef (tahmin değil): 30–50 Pro, 5 kurulum hizmeti, 1 işletme pilotu |

Açık görüş: 90 gün hedefi iddialıdır. Görüşmeler kimsenin ödemeyeceğini gösterirse doğru hamle fiyat değil, **ürün yönünü** değiştirmektir. Bu da başarıdır, çünkü para harcamadan öğrenilmiş olur.

## 12. Kullanıcıya açık sorular (sırayla)
1. §6.1 görüşme listesine kimleri koyabilirsin? (İsim yazma; yalnız sayı ve grup.)
2. Şirket/vergi kaydı ve global ödeme altyapısı için kimden destek alacaksın? (muhasebeci)
3. Kod imzalama sertifikasına bütçe var mı? (G6)
4. Görüşmelerden sonra: fiyat (§4), gizleme/kesme (§7), işletme hedefi (§8).
