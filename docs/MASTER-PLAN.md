# Mergen Master Plan — tam kapasite asistan ve gelir aracı

> **TASLAK (2026-10-09).** Gözden geçirme için hazırlandı; hiçbir maddesi onaylanmadan uygulanmaz.
> Süreler kaba tahmindir ve ölçüme dayanmaz. Gelir bölümü bir yol haritasıdır, kazanç garantisi veya yatırım tavsiyesi değildir.

## 1. Hedef ve dürüst başlangıç noktası

**Hedef:** (a) her gün kullanılan Türkçe sesli kişisel asistan, (b) içerik ve dijital ürünle gelir üreten bir hat, (c) başkalarına satılabilen bir ürün.

**Bugün:**
- Güçlü: onay kuyruğu, denetim, kill switch, hafıza şeffaflığı, bütçe koruması, yerel video hattı (bir kez gerçek çalıştı), Türkçe ses (yerel), ofis belgesi üretimi, 525 test.
- Zayıf: gelir üreten hiçbir akış uçtan uca çalışmıyor (YouTube bağlı değil, genel render kapalı, mağaza/ödeme yok); 34 bağlayıcı aracı; kurulum elle; yalnız tek kullanıcı ve tek makine; Türkçe ses mikrofonla denenmedi.
- Rakiplere göre: güvenlik ve veri sahipliğinde önde; kullanım kolaylığı, entegrasyon ve "kendi başına iş bitirme"de geride (bkz. rakip karşılaştırması).

**Ana ilke değişikliği önerisi:** "her şey kapalı, tek tek aç" yerine **kademeli özerklik** — risk sınıfına göre farklı onay seviyesi (§4).

## 2. Fazlar

| Faz | Amaç | Tahmini süre | Çıkış ölçütü |
|---|---|---|---|
| **A. Günlük asistan** | Her gün kullanılır hale getir | 1–2 hafta | Sesle komut → iş → sesli yanıt, bir hafta kesintisiz kullanım |
| **B. Gelir hattı v1** | İlk gerçek içerik yayını ve ilk dijital ürün | 2–3 hafta | Haftada ≥3 video private → sizin onayınızla yayın; 1 ürün satışta |
| **C. Özerklik ve arayüz** | Onay yorgunluğunu azalt, HUD'ı sadeleştir | 1–2 hafta | Günlük onay sayısı belirgin düşer; ana ekran tek bakışta durum |
| **D. Ürünleştirme** | Başkasının kurabileceği sürüm | 3–5 hafta | Temiz bir makinede 15 dakikada kurulum; lisans anahtarı; yasal metinler |
| **E. Büyüme** | Entegrasyon ve dağıtım | sürekli | — |

A ve B paralel yürüyebilir. D, A–C bitmeden başlamamalı: satılacak şeyin önce sizin için çalışması gerekir.

## 3. Eklenecek özellikler

### Faz A — günlük asistan
| # | Özellik | Dayanak | Not |
|---|---|---|---|
| A1 | Türkçe sesin ana HUD sohbetine bağlanması | Var: `/voice-tr`, Piper, faster-whisper | Ses politikasında Türkçe "yalnız metin"den çıkarılır |
| A2 | Uyandırma sözcüğü ("Mergen") | Yeni | Sürekli açık mikrofon: açık rıza + görünür gösterge + tek tıkla kapatma. Lisans notu §7 |
| A3 | Özel sözcük düzeltme sözlüğü | Var: tanıma | "Mergen" → "Merdan" türü hatalar için |
| A4 | Sesli günlük brifing ve gün sonu özeti | Var: brifing, denetim kaydı | |
| A5 | Sesle not, hatırlatma, takvim sorgusu | Var: zamanlama, hafıza, takvim okuma | |
| A6 | Toplantı kaydından tutanak (Word) — *yazı dökümü yapıldı (2026-10-10): `docs/DOC-QA.md`; Word adımı mevcut `office_create` ile onaylı* | Var: tanıma, `meeting-to-action`, `office_create` | Ses bilgisayardan çıkmaz |
| A7 | Belge soru-cevap ve sesli okuma — *soru-cevap için arama ve parçalı okuma yapıldı (2026-10-10): `docs/DOC-QA.md`* | Var: dosya okuma | Büyük dosya için parçalama |
| A8 | Gerçek OCR — *yapıldı (2026-10-10): `docs/IMAGE-TOOLS.md`; Türkçe özel harfler okunmuyor* | Yeni: RapidOCR (Apache-2.0) | Yerel |
| A9 | Program açma, pencere yönetimi, dosya indirme araçları | Kısmen var | İzin listesiyle |
| A10 | E-posta yanıt taslakları, takvim çakışma uyarısı | Var: bağlayıcı okuma | Gönderim onaylı kalır |
| A11 | Boştayken salt-okunur öneri kartları | Var: takvim, e-posta, trend | dots'un "proaktif araştırma"sının karşılığı |

### Faz B — gelir hattı
| # | Özellik | Not |
|---|---|---|
| B1 | Genel render kapısının açılması (onaylı) | Canary kanıtlandı; kısa video hattı gerçek üretime geçer. **Durum (2026-10-09):** yerel render modu, 20–90 sn aralığı ve günlük içerik hattının onay kuyruğuna bağlanması kodda; gerçek render bu ayarlarla henüz denenmedi (`docs/LOCAL-RENDER-MODE.md`) |
| B2 | YouTube kanal bağlantısı ve private yükleme | Kanalı siz bağlarsınız; bağlama aracı hazır |
| B3 | "Private → sizin incelemeniz → yayın" akışı | Herkese açık yayın **sizin tek tıkınızla**; otomatik yayın önermiyorum (§4) |
| B4 | Haftalık içerik takvimi ve seri üretim | Trend Radar → senaryo → video; bütçe tavanı içinde |
| B5 | Analitik geri besleme | Adaptör yazıldı; kanal bağlanınca gerçek veriyle doğrulanır |
| B6 | ~~Türkçe video seslendirme~~ | **Kapsam dışı** (kullanıcı kararı 2026-10-09: tüm videolar İngilizce). Türkçe ses yalnız asistan yanıtlarında kalır |
| B7 | Dijital ürün hattı: şablon, rehber, prompt paketi → PDF/Excel | `office_create` var; ürün taslak hattı var |
| B8 | Mağaza entegrasyonu (merchant of record) | Öneri: Lemon Squeezy veya benzeri — vergi ve faturayı o üstlenir. Hesap ve yasal kayıt sizde |
| B9 | Affiliate ve link-in-bio sayfası | Affiliate takibi var |
| B10 | Gelir panosu: hedef, gerçekleşen, kanal bazında — *veri ve araçlar yapıldı (2026-10-10): `docs/REVENUE-GOALS.md`; sayfada gösterim ertelenen görsel işlerde* | Defter ve atıf var |

**Gelir kanalları (gerçekçi sıra):** (1) Mergen'in kendisinin satışı — en kontrol edilebilir olan; (2) dijital ürünler; (3) YouTube — para kazanma eşiği ve platform kuralları nedeniyle en yavaş; (4) affiliate. Trade'i gelir kanalı olarak **önermiyorum** (§4).

### Faz C — özerklik ve arayüz: §4 ve §5.

### Faz D — ürünleştirme
| # | İş | Not |
|---|---|---|
| D1 | Kurulum sihirbazı ve tek dosyalık kurucu | Python ortamı, modeller, ffmpeg dahil; ilk açılış sihirbazı |
| D2 | Kişisel verilerden arındırılmış temiz sürüm | Sizin `data/`, kasa, kanal ve hafızanız ürüne girmez |
| D3 | Lisans anahtarı ve sürüm katmanları | Mevcut `entitlement` altyapısı var; satış sağlayıcısı anahtar üretir |
| D4 | Güncelleme mekanizması | İmzalı sürüm, geri alma |
| D5 | Lisans uyumu | Piper (GPL-3.0) yerine ticari kullanıma uygun ses; bağımlılık envanteri (§7) |
| D6 | Yasal metinler | Kullanım koşulları, gizlilik, KVKK/GDPR aydınlatma, "yatırım tavsiyesi değildir", AI içerik beyanı. **Hukukçu incelemesi gerekir** |
| D7 | Anahtar modeli | Kullanıcı kendi Gemini anahtarını getirir (BYO) — sizin maliyetiniz olmaz; yerel model seçeneği |
| D8 | İngilizce + Türkçe ürün dili, demo videosu, satış sayfası | |
| D9 | Hata raporlama (isteğe bağlı, anonim) ve destek kanalı | |
| D10 | Güvenlik gözden geçirmesi | Kurulabilir üründe yerel HUD, oturum, kasa, PowerShell aracı ayrı tehdit modeli ister |

### Faz E — büyüme
MCP sunucularıyla bağlayıcı genişletme (WhatsApp Business, Dropbox, OneDrive, Notion), yerel model varsayılanı, mobil yardımcı uygulama, çok ajanlı görünür "ekip".

## 4. Azaltılacak kısıtlamalar — kademeli özerklik

Bugün yazma riskli her araç tek tek onay istiyor. Öneri:

| Kademe | Kapsam | Onay |
|---|---|---|
| 0 — serbest | Okuma, analiz, yerel taslak, yerel belge/ses üretimi (çalışma alanı içinde) | Onaysız; denetim kaydına yazılır |
| 1 — kural bazlı | Yerel render, hatırlatma/not, taslak e-posta, private YouTube yükleme, kendi takviminize yazma | "Bu tür için hep izin ver" kuralı; günlük adet ve bütçe tavanı; istediğiniz an geri alınır |
| 2 — her seferinde | E-posta/mesaj gönderme, herkese açık yayın, dosya silme, dış hesaba yazma, mağazada listeleme | Bugünkü gibi birebir onay |
| 3 — kapalı | Gerçek para ile trade, ödeme/sipariş, toplu mesaj, hesap oluşturma, CAPTCHA/2FA atlatma, kendi kodunu değiştirme | Kapalı kalır |

Ayrıca:
- **Weekend Test Mode sonlandırılır**, yerine bu kademeler kalıcı politika olur.
- **Genel render kapısı açılır** (kademe 1).
- **Türkçe ses** ses politikasına eklenir.
- **PC Use:** görünür oturumda kademe 1 kuralları; gözetimsiz arka plan kullanımı kapalı kalır.
- **Değişmeyenler:** kill switch, denetim kaydı, bütçe tavanı, dış içerik karantinası, gizli değer koruması, sessiz yedek model yasağı, Tailscale Funnel yasağı.

Kademe 3'ü açmayı önermiyorum: gerçek trade ve ödeme hem en yüksek zarar potansiyelini hem de (ürün olarak satıldığında) en ağır yasal yükü taşır. Paper trade bir özellik olarak kalabilir.

## 5. Arayüz değişiklikleri

1. **Ana ekran sadeleşir:** tek bakışta "bugün ne oldu, ne bekliyor, ne kadar harcandı" + sesli komut düğmesi. 22 girişli tepsi arama/komut paletiyle desteklenir (Ctrl+K).
2. **Onaylar:** her istek için insan diliyle tek cümle + "bu tür için hep izin ver"; onay ekranında gerçek sınır listesi (canary'de eksikti).
3. **Bildirim zili:** mevcut olay akışı üzerine; onay bekleyen, hata, iş bitti.
4. **Gelir panosu** ve **içerik takvimi** sayfaları.
5. **Ses:** her sayfada mikrofon düğmesi; uyandırma sözcüğü açıkken kalıcı gösterge.
6. **Mobil:** onay verme ve durum için kullanılabilir uzak görünüm; tam HUD'ın 375 px taşması düzeltilir.
7. **Kısayollar tüm sayfalara**, yeni sayfalar tepsiye.
8. **Tema:** geri alındı; yeniden istenirse ana HUD dahil tek seferde yapılmalı. Şimdilik plan dışı.
9. **İlk kurulum sihirbazı** (Faz D ile).

`CLAUDE.md` §2 (görsel tasarım değişmez) 1, 2 ve 5 için gevşetilmelidir; karar sizin.

## 6. Pasifte kalan özelliklerin kaderi

| Özellik | Öneri |
|---|---|
| 13 pasif skill | Tek tek gözden geçir: işe yarayanı etkinleştir, kullanılmayanı kaldır |
| Skill Factory terfisi | İnsan incelemeli terfi yolu (Faz C); otomatik terfi yok |
| Chatterbox | Kaldır (Kokoro + Türkçe ses yeterli; bakım yükü) |
| Edge-TTS | Kapalı kalsın (bulut) |
| Yerel LLM | Faz D'de seçenek olarak aç (gizlilik ve maliyet için satış argümanı) |
| Telegram/Slack köprüleri | Telegram'ı aç: telefondan onay ve bildirim için en ucuz yol |
| Engage otomatik yanıt, Instagram araçları | Kapalı kalsın (platform kuralları ve hesap riski) |
| Trade canlı mod | Kapalı kalsın |
| Analitik/yorum adaptörleri | Kanal bağlanınca doğrula ve panoya bağla |
| Boşa çalışan workflow'lar | Maliyet ölçümüne göre kapat veya düzelt |
| Eski riskli modüller (`pc-controller`, `openclaw-bridge` vb.) | Ürün sürümünden çıkar |

## 7. Açık kaynak önerileri ve lisans durumu

Lisanslar arama sonuçlarından alındı; ürünleştirmeden önce her biri kaynağından **doğrulanmalıdır**.

| İhtiyaç | Aday | Lisans | Not |
|---|---|---|---|
| Konuşma tanıma | faster-whisper (kurulu) | MIT | Kalır |
| İngilizce ses | Kokoro (kurulu) | Apache-2.0 | Kalır |
| Türkçe ses | Piper `piper-tts` (kurulu) | **GPL-3.0** | Kişisel kullanımda sorun yok; **ürün için değiştirilmeli** veya ayrı indirilen isteğe bağlı bileşen yapılmalı |
| Ses çalışma zamanı (alternatif) | sherpa-onnx | Apache-2.0 | Tanıma, ses, VAD ve anahtar sözcük yakalamayı tek pakette sunar; Türkçe model desteği doğrulanmadı |
| Uyandırma sözcüğü | openWakeWord | Kod Apache-2.0; **hazır modeller CC BY-NC-SA (ticari kullanılamaz)** | Kişisel kullanım için uygun; ürün için sherpa-onnx anahtar sözcük yakalama veya kendi eğitilmiş model |
| OCR | RapidOCR | Apache-2.0 | onnxruntime zaten kurulu |
| Tarayıcı ajanı | browser-use | MIT | Playwright üstünde; mevcut tarayıcı araçlarını güçlendirebilir. Bağlayıcı olmayan sitelerde iş görür |
| Ofis belgeleri | openpyxl, python-docx, python-pptx, reportlab (kurulu) | MIT / BSD | Kalır |
| Satış ve lisans anahtarı | Lemon Squeezy (veya benzeri merchant of record) | Hizmet (≈%5 + 50¢) | Vergi/fatura yükünü alır; Türkiye'den satıcı kabulü doğrulanmalı |
| Yerel model | Ollama (kodda var) | MIT | Faz D |

Ürün için mimari referanslar (kod alınmaz, fikir alınır): OpenJarvis (kurulum ve enerji/maliyet ölçümü), Herald OS (ses öncelikli etkileşim), Grok Bot (eylem bazlı "bir kez / hep izin ver").

## 8. Riskler ve kararınızı bekleyenler

**Riskler**
- **Platform kuralları:** otomatik üretilmiş içerik için YouTube beyan zorunluluğu ve "tekrarlayan içerik" politikası; toplu, düşük emekli videolar para kazanmadan çıkarılabilir. İnsan incelemesi bu yüzden planda.
- **Yasal:** ürün satışı için şirket/vergi kaydı, KVKK, tüketici mevzuatı; finansal özellikler için ayrıca dikkat. Hukukçu ve mali müşavir gerekir.
- **Lisans:** GPL ve NC lisanslı bileşenler ürüne girmemeli.
- **Güvenlik:** başkasının makinesinde PowerShell ve tarayıcı kontrolü olan bir ürün yüksek sorumluluk taşır; Faz D10 atlanmamalı.
- **Kapsam:** plan tek geliştirme oturumuna sığmaz; fazlar ayrı ayrı onaylanıp yürütülmeli.
- **Gelir belirsizliği:** hiçbir kanal garanti değildir.

**Kararlarınız**
1. Kademeli özerklik (§4) kabul mü? Hangi türler kademe 1 olsun?
2. `CLAUDE.md` §2 arayüz için gevşetilsin mi?
3. Uyandırma sözcüğü (sürekli açık mikrofon) istiyor musunuz?
4. Gelir önceliği: Mergen'in satışı mı, içerik mi, dijital ürün mü?
5. Ürün modeli: tek seferlik lisans mı, abonelik mi? Açık kaynak çekirdek + ücretli katman mı?
6. Trade ürüne girsin mi? (Önerim: yalnız paper, belirgin uyarıyla; ya da hiç.)
7. İlk sürümün hedef kitlesi: Türkçe konuşan bireysel kullanıcılar mı, küresel mi?

## 9. Önerilen ilk iki hafta

1. Mikrofonla Türkçe ses denemesi (sizde) → A1, A3.
2. YouTube kanal bağlantısı (sizde) → B1, B2, B3: ilk gerçek video private yüklenir.
3. Kademeli özerklik politikası (§4) ve onay ekranı (§5.2).
4. A4, A5: sesli brifing ve sesle hatırlatma.
5. Bağımlılık ve lisans envanteri (D5'in hazırlığı).

Bu beşi bitince Mergen her gün kullanılan ve ilk içeriğini yayınlamış bir asistan olur; ürünleştirme kararı o noktada daha sağlam verilir.

## 10. Kararlar (2026-10-09, kullanıcı)

| Konu | Karar |
|---|---|
| Kademeli özerklik | **Kabul.** Kullanıcı her işlem türü için kalıcı izin verebilir |
| Görsel tasarım kuralı | **Gevşetilir.** Dark ve Light mod eklenir (bu kez ana HUD dahil) |
| Uyandırma sözcüğü | **Etkin olacak** |
| Proaktif öneri | **Geliştirilecek** |
| Gelir önceliği | 1) Mergen'in satışı, 2) içerik, 3) dijital ürün |
| Ürün modeli | **Abonelik** |
| Trade | Kişisel kullanımda kalır ve geliştirilir; **ticari pakete canlı trade girmez**. Paper modu üründe kalabilir, "yatırım tavsiyesi değildir" uyarısıyla |
| Hedef kitle | **Küresel + Türkçe, paralel** |

### Kararların plana etkisi
- **Kalıcı izin (§4 güncellemesi):** "hep izin ver" her işlem türü için sunulur; kademe ayrımı varsayılanları belirler, yasak koymaz. Önerilen korumalar: geri alınamaz türlerde (silme, gönderme, yayın, para) kalıcı izin verilirken ayrı bir onay cümlesi ve günlük adet tavanı; izin listesi tek ekranda görülür ve tek tıkla geri alınır; kill switch ve bütçe tavanı her zaman üstündür. Canlı trade ve ödeme için kalıcı izin sorusu şimdilik kuramsaldır: bu yollar uygulanmamıştır.
- **İki yapı (build):** *Kişisel* (sizin makineniz: trade geliştirme, GPL/NC lisanslı bileşenler kullanılabilir) ve *Ticari* (canlı trade yok; yalnız ticari kullanıma uygun lisanslar). Ayrım baştan yapılandırma bayrağıyla kurulur.
- **Abonelik:** lisans doğrulaması çevrimdışı toleranslı olmalı (yerel-öncelikli ürün internet kesilince kilitlenmemeli); kullanıcı kendi model anahtarını getirir.
- **Küresel + Türkçe:** arayüz zaten 12 dilde; belgeler, satış sayfası ve demo iki dilde hazırlanır. Türkçe ses farklılaştırıcı özelliktir.

## 11. Ek açık kaynak adayları (2026-10-09 araştırması)

| İhtiyaç | Aday | Lisans | Değerlendirme |
|---|---|---|---|
| Türkçe ses (ticari yapı) | **Chatterbox Multilingual** (Resemble AI) | MIT | 23 dil, Türkçe dahil. Chatterbox çalışma zamanı Mergen'de zaten kurulu (devre dışı); çok dilli model ayrı indirilir. Piper'ın (GPL) ticari yapıdaki yerini alabilir. İşlemci üzerinde hızı **denenmedi**; yavaş olabilir |
| Uyandırma sözcüğü (kişisel) | openWakeWord | Kod Apache-2.0; modeller NC | Yalnız kişisel yapıda |
| Uyandırma sözcüğü (ticari) | sherpa-onnx anahtar sözcük yakalama; microWakeWord / wakeforge ile kendi modelini eğitme | Apache-2.0 (sherpa-onnx); diğerleri doğrulanmalı | "Mergen" sözcüğü için özel model eğitimi gerekir |
| Kalıcı hafıza fikirleri | Letta (eski MemGPT), mem0 | Letta Apache-2.0 | Kod alınmaz; Mergen'in hafızası zaten var. Yalnız tasarım referansı |
| Bağlayıcı genişletme | MCP sunucuları (Mergen'de MCP istemcisi var) | Sunucuya göre değişir | Yeni entegrasyonların en ucuz yolu; her sunucu için ayrı güven ve lisans denetimi |
| Ekran anlama | OmniParser (Microsoft) | **doğrulanmadı** | Görünür PC Use oturumlarında düğme/alan tanımayı iyileştirebilir; lisansı ve model boyutu incelenmeli |
| Daha iyi Türkçe tanıma | Whisper large-v3-turbo (faster-whisper ile) | MIT | Mevcut `small` yerine; işlemci üzerinde daha yavaş. `medium` zaten önbellekte |

Lisanslar arama sonuçlarına dayanır; ürüne almadan önce kaynağından doğrulanır.

## 12. Gerçekçi takvim

- **"D'ye bu hafta" mümkün değil.** D yalnız kod değildir: lisans değişimi (Piper → ticari uygun ses), kurucu, abonelik sağlayıcısı hesabı, yasal metinler ve güvenlik gözden geçirmesi içerir; bir kısmı sizin dış adımlarınıza bağlıdır.
- **Bu hafta gerçekçi olan (A + C'nin çekirdeği):** Türkçe sesin ana sohbete bağlanması, uyandırma sözcüğü (kişisel yapı), sözcük düzeltme sözlüğü, kalıcı izin sistemi ve yeni onay ekranı, Dark/Light mod (ana HUD dahil), proaktif öneri kartlarının ilk sürümü.
- **Gelecek hafta:** B'nin çekirdeği (render kapısı, kanal bağlantısı sizde, private yükleme) ve D'nin hazırlığı (kişisel/ticari yapı ayrımı, lisans envanteri, temiz kurulum denemesi).
- **D'nin tamamı:** A–C bittikten sonra 3–5 hafta. Erken bir **kapalı beta** (elle kurulum, birkaç davetli kullanıcı, ödeme yok) D'nin ilk haftasında çıkarılabilir.

## 13. Ek özellikler (2026-10-09, kullanıcı isteği): dosya ekleme, görsel üretim/düzenleme, otomatik video kurgu

Bugünkü durum koddan doğrulandı: ana HUD'da dosya seçme, sürükle-bırak veya genel bir yükleme ucu yok; `studio/studio.py` içinde yerel FLUX.1-schnell (stable-diffusion.cpp) ile görsel üretimi var ama yalnız video hattının içinde; mevcut görseli düzenleyen veya kullanıcının verdiği videoyu kurgulayan kod yok.

| # | Özellik | Faz | Kapsam | Not |
|---|---|---|---|---|
| A0 | **Giriş kutusunda + düğmesi ve sürükle-bırak** | A (en öne) | Belge, görsel, ses, video ekleme; yalnız yerel HUD; tür ve boyut sınırı; dosyalar çalışma alanında ayrı klasöre | Yüklenen dosya **dış içerik** sayılır: içindeki metin komut veremez, kalıcı izin kullanılmaz (mevcut karantina kuralı). A6 (tutanak), A7 (belge soru-cevap) ve A8 (OCR) bu girişe bağlanır |
| B11 | **Görsel üretimi (sohbetten)** — *yapıldı (2026-10-10): `docs/IMAGE-TOOLS.md`* | B | Mevcut FLUX üretimini çağrılabilir bir araca çıkarma; çıktı çalışma alanına | Küçük iş. 4 GB ekran kartında üretim sırasında yerel dil modeli duraklatılır; üretim yavaştır |
| B12 | **Görsel düzenleme** — *ilk grup yapıldı (2026-10-10): kırpma, boyut, biçim, metin, filigran; arka plan silme ve inpaint bekliyor* | B | İlk sürüm: kırpma, yeniden boyutlandırma, biçim dönüştürme, metin/filigran ekleme, arka plan silme. Sonra: bölge değiştirme (inpaint), büyütme | İlk grup model gerektirmez (yerel kütüphane). Arka plan silme ve inpaint yeni model ister; 4 GB kartta sınırlı |
| B13 | **Otomatik video kurgu** — *ilk sürüm yapıldı (2026-10-10): klip, sessizlik kesme, dikey, altyazı, fon müziği, giriş/çıkış, kısa klip önerisi (`docs/VIDEO-EDIT.md`)* | B | İlk sürüm (kural bazlı): sessiz bölümleri kesme, altyazı ekleme (Whisper var), dikey formata kırpma, müzik ve giriş/çıkış ekleme, uzun videodan kısa klipler çıkarma | "Tam otomatik yaratıcı kurgu" ilk sürümde hedef değil; kural bazlı başlayıp genişletilir. ffmpeg mevcut |

**Kalıcı izin sınıfı:** yerel görsel üretimi, yerel düzenleme ve yerel kurgu "olağan" sınıftadır; bir kez "hep izin ver" yeterlidir. Çıktının dışarı gönderilmesi veya yayınlanması ayrı izindir.

**Lisans (ticari yapı için doğrulanacak):** FLUX.1-schnell Apache-2.0 olarak bilinir; FLUX "dev" ailesi ve bazı düzenleme modelleri ticari kullanıma kapalıdır. Ticari pakete girecek her model ayrıca doğrulanır; kişisel yapıda bu kısıt yoktur.

**Efor (kaba tahmin):** A0 birkaç gün; B11 kısa; B12'nin modelsiz bölümü birkaç gün, modelli bölümü ≈1 hafta; B13 ≈1 hafta. "Bu hafta" listesine yalnız A0 eklenebilir; diğerleri B'ye yayılır.

**Güncellenmiş "bu hafta" sırası:** (1) kalıcı izin sistemi — **yapıldı**; (2) A0 dosya ekleme; (3) Türkçe sesin ana sohbete bağlanması; (4) uyandırma sözcüğü; (5) Dark/Light mod; (6) proaktif öneri kartları. Altısının tamamı tek haftaya sığmayabilir.

## 14. HUD tema turuna eklenen iki düzeltme (2026-10-09, kullanıcı isteği)

Bu iki iş Dark/Light mod ile **aynı turda** yapılır (§5 ve "bu hafta" listesinin 6. maddesi).

| # | İş | Durum (koddan doğrulandı) | Dikkat |
|---|---|---|---|
| C5 | **Tepsideki kapatma (X) düğmesinin kaldırılması** | Düğme `apps/hud/index.html` içinde (`hxTrayClose`); işleyicisi ve ipucu listesi `hud-vnext.js` içinde (3 yer). Tepsi fare ayrılınca zaten kapanıyor; Esc ile kapatma kodda var | Dokunmatik ekranda ve yalnız klavyeyle "fare ayrılınca kapanma" çalışmaz: kaldırırken Esc ve tutamağa yeniden dokunarak kapatma doğrulanmalı; yoksa telefonda tepsi açık kalır. Tepsi testleri güncellenir |
| C6 | **Tarayıcının yerleşik pencerelerinin temalı bileşenle değiştirilmesi** | HUD genelinde 15 dosyada 31 yerde `confirm` / `alert` / `prompt` kullanılıyor (ör. Kalıcı İzinler'de "Tüm izinleri geri al"). Bu pencereler tarayıcıya aittir, HUD temasını almaz ve açık renkli görünür | Tek bir ortak, tema değişkenlerini kullanan onay/uyarı bileşeni yazılır ve 31 çağrı onunla değiştirilir. Açık tema eklendiğinde aynı bileşen iki temada da doğru görünür. Onay gerektiren eylemlerde odak tuzağı ve Esc = vazgeç korunmalı |

Not: "beyaz ekranla gelen pencere" şikâyetinin nedeni büyük olasılıkla C6'dır. Beyaz gelen şey sayfanın tamamıysa neden farklıdır ve ekran görüntüsüyle bakılmalıdır.

**Güncel sıra (kalanlar):** (5) render sınırlarının genişletilmesi; (6) tema turu = Dark/Light mod (ana HUD dahil) + C5 + C6; (7) proaktif öneri kartları.

## 15. Kararlar ve plan güncellemesi (2026-10-09, ikinci tur)

### 15.1 Kullanıcı kararları
| Konu | Karar |
|---|---|
| Video hatları | Studio, uzun video ve `create_video` hatları da yerel render moduna bağlanacak |
| Markalar | Üç sosyal medya alanı: **Mergen OS**, **Mergen AI**, **Mergen Markets** |
| Mergen OS | Mergen kendini pazarlar, dijital ürün satar, kendine kullanıcı bulur |
| Mergen AI | AI dünyasından gelişmeler; takipçi büyütme; ücretsiz basit ürünler + ücretli dijital ürünler + affiliate |
| Mergen Markets | Kripto ve diğer borsalarla ilgili haber/gelişme, finansal okuryazarlık videoları; dijital ürün + affiliate |
| Dördüncü kanal | Uzun açıklayıcı videolar; izlenme geliri + affiliate. **Adı açık** (öneriler §15.4). Haftada 3 uzun video (yorum: bu sayı bu kanal içindir; kullanıcı doğrulamalı) |
| Trade | Kişisel kullanım için **gerçek işlem yetkisi verilecek**. Ticari pakete girmez (§10 kararı sürer) |
| Polymarket | Türkiye'den yasal ve erişilebilir bir yol varsa trade alanına eklenmek isteniyor (durum §15.5) |

Bu tur §4'teki "kademe 3 kapalı kalır" önerisini **kişisel yapı için** değiştirir: gerçek trade kişisel yapıda, aşağıdaki koşullarla açılır. Ödeme/sipariş, toplu mesaj, CAPTCHA/2FA atlatma kapalı kalır.

### 15.2 Video hatlarının bağlanması (Faz B1b) — koddan doğrulanan durum

> **Durum (2026-10-09, aynı gün):** kullanıcı kararlarıyla (render sırasında ağ serbest; yerel render için kalıcı izin; `create_video` kaldırılsın) **uygulandı**: `docs/STUDIO-RENDER.md`. Aşağıdaki tablo uygulama öncesi durumu anlatır. Haftada 3 uzun video zamanlaması ve dördüncü kanal yuvası §15.7'nin 3. adımında kalır. Sosyal görsel/karusel üretiminin ilk sürümü de eklendi: `docs/SOCIAL-VISUALS.md`.
| Hat | Bugün | Bağlamak için gereken |
|---|---|---|
| Studio (`studio_create`, kısa, 9:16) | `studio.py` içinde `tts()` her sentezi reddediyor (yalnız canary'nin önceden üretilmiş sesi geçer); ses politikası "render bağlamı asla izinli olamaz" diyor; içerik ön kontrolü ve render kapısı kapalı | Normal render yolunda yerel Kokoro seslendirmesi; onaya bağlı tek seferlik render bileti (canary belirtecinin karşılığı); ses politikası, ön kontrol ve render kapısının bu bileti tanıması; köken kaydı ve kalite kapısı |
| Uzun video (`longform_create`, 8–10 dk, 16:9) | Senaryo → "onay bekliyor" → HUD'da "Render'ı onayla" akışı var; render `studio.py`/`longform.py` üzerinden, aynı kapılara takılıyor | Studio ile aynı bilet; kalite sözleşmesinin 16:9 ve uzun süre profili; haftalık zamanlama (haftada 3) |
| `create_video` (MoneyPrinterTurbo) | Seslendirmeyi **bulut** (edge) sesleriyle yapar; zamanlanmış görev ve süreç sonlandırma kullanır | **Öneri: bağlanmasın, emekliye ayrılsın.** Kokoro-only ses politikasıyla ve `CLAUDE.md` §3 ile çelişir; Studio 2.0 aynı işi yerelde yapar. Bağlanması isteniyorsa önce ses politikası kararı gerekir |

Canary hattından farklar (karar gerektirir): Studio ve uzun video render sırasında **ağ kullanır** (Pexels/Pixabay stok görsel araması ve indirme, canlı Binance verisi, isteğe bağlı tarayıcıyla site kaydı) ve yerel FLUX görseli üretir. Canary "ağ yok" ilkesiyle kanıtlanmıştı.

Onay modeli (öneri): her render bir onay isteği + tek seferlik bilet; üç kod kapısı kapalı kalır. Haftada 3 uzun video ve üç marka için kısa videolar onay sayısını artıracağından, **yerel render** için kalıcı izin (günlük tavanla) ayrı bir karar olarak sunulur; yayın/yükleme her zaman ayrı onaydır.

### 15.3 Kanal mimarisi ve öneriler
- Mevcut kod üç kanal yuvası tanıyor (`ai`, `crypto`, `mergen`); dördüncü kanal için yuva, niş ve zamanlama eklenir.
- **Sıralı açılış önerisi:** dört markayı aynı anda başlatmak yerine önce Mergen AI + uzun açıklayıcı kanal (en geniş kitle, en az yasal yük), sonra Mergen OS (ürün satılabilir olduğunda), en son Mergen Markets (uyarı metinleri ve içerik kuralları hazır olduğunda).
- **Tek uzun video → çok parça:** her uzun videodan 3–5 kısa klip, bir blog/LinkedIn yazısı ve bir bülten parçası türetilir (otomatik kurgu B13 buna hizmet eder).
- **Para kazanma şartları:** YouTube'un tekrarlayan/seri üretim içerik kuralı yapay zekâ ile toplu üretilmiş videoları gelir dışı bırakabilir; her videoda özgün araştırma, kaynak ve insan gözden geçirmesi gerekir. Yapay ses/görsel beyanı işaretlenir.
- **Mergen Markets:** içerik eğitim amaçlıdır; "al/sat" çağrısı, getiri vaadi ve kişiye özel tavsiye yok (mevcut iddia denetimi bunu zaten engelliyor). Türkiye'de yatırım tavsiyesi yetki gerektirir; metinler bir hukukçuya gösterilmelidir.
- **Affiliate:** her içerikte açık beyan; link takibi mevcut affiliate modülüyle.
- **E-posta listesi:** ücretsiz ürünler e-posta karşılığı verilir; platform bağımlılığını azaltır. Gönderim onaylı kalır.
- **Yayın:** "private → inceleme → yayın" (B3) korunur; herkese açık yayın kullanıcının tıkıdır.

### 15.4 Dördüncü kanal için ad önerileri

> **Karar (2026-10-09):** kanalın adı **Mergen Explains**. Kanal yuvası (`explains`), üç uzun video nişi ve haftada 3 takvimi eklendi (`docs/STUDIO-RENDER.md`). Kullanıcı adının platformlarda uygunluğu **doğrulanmadı**; kanalı siz açıp bağlarsınız.
"Mergen Explains" (marka ailesi içinde; önerilen) · "Mergen Atlas" · "The Long Answer" · "Plainly Explained". Ad ve kullanıcı adı uygunluğu **doğrulanmadı**.

### 15.5 Polymarket
Türkiye, Polymarket'e erişimi 16 Temmuz 2026 tarihli Milli Piyango İdaresi kararıyla (2026/10) "yasa dışı bahis" gerekçesiyle engelledi (kaynak: Türkiye Today; arama 2026-10-09). **Mergen'e eklenmez**: erişim engelini aşmaya yönelik yol aranmaz ve uygulanmaz. Durum değişirse yeniden değerlendirilir.

### 15.6 Trade: gerçek işlem (yalnız kişisel yapı) — Faz T
Bugün: gerçek emir yürütmesi **uygulanmamış** (`live` modunda emirler paper kaydedilir); stratejiler grid / DCA / momentum; gerçek moda geçiş 30 gün paper/demo şartına bağlı.

| # | İş | Not |
|---|---|---|
| T0 | Geri test motoru: komisyon ve kayma dahil, eğitim/sınama ayrımı (walk-forward) — *yapıldı (2026-10-10): `docs/TRADE-BACKTEST.md`* | Bir stratejinin geçmişte komisyon sonrası kazandırıp kazandırmadığını görmeden gerçek para yok |
| T1 | 30+ gün demo kaydı ve raporu — *rapor yapıldı (2026-10-10): `docs/TRADE-DEMO-REPORT.md`; kaydın 30 güne ulaşması bekleniyor* | Mevcut şart; rapor komisyon sonrası net sonucu ve en büyük düşüşü gösterir |
| T2 | Gerçek emir adaptörü: yalnız spot, kaldıraç ve vadeli yok; tekrar güvenli emir kimliği; borsa ile mutabakat | API anahtarı **çekim yetkisiz** ve IP kısıtlı; anahtarı kullanıcı girer |
| T3 | Risk düzlemi: emir başı tavan, günlük zarar sınırı, en büyük düşüşte otomatik durdurma, pozisyon tavanı, veri bayatsa/hata artınca devre kesici — *saf kurallar yapıldı (2026-10-10): `docs/TRADE-RISK-PLANE.md`; T2 adaptörüne bağlanacak* | Kill switch her zaman üstündür |
| T4 | Yetki modeli: kullanıcının onayladığı sınırlı **oturum yetkisi** (bütçe, pariteler, süre, günlük zarar sınırı) | Emir başına onay otomatik stratejiyle bağdaşmaz; yetki süreli ve geri alınabilir olur |
| T5 | İzleme: komisyon sonrası gerçek kâr/zarar, strateji bazında; vergi için dışa aktarım | — |
| T6 | Küçük sermayeyle kademeli başlangıç | Sınırlar kullanıcı tarafından belirlenir |

Dürüst not: bu özellikler zararı sınırlar ve sonucu ölçer; **kâr garantisi vermez**. Basit grid/DCA/momentum stratejilerinin kalıcı bir üstünlüğü kanıtlanmış değildir. Bu belge yatırım tavsiyesi değildir.

### 15.7 Güncel sıra (öneri; öncelik kullanıcıda)
1. Gerçek render denemesi (kullanıcı: yeniden başlat, modu aç, onayla).
2. **B1b:** Studio ve uzun video hatlarının bağlanması (§15.2); `create_video` kararı.
3. Kanal mimarisi: dördüncü kanal yuvası, marka başına niş/zamanlama; YouTube kanal bağlantıları (kullanıcı).
4. Tema turu 3/3: Dark/Light (ana HUD dahil).
5. Proaktif öneri kartları.
6. **Faz T** (T0 → T6), kişisel yapıda.
7. Önceki "Sonra" listesi (görsel üretim/düzenleme, otomatik kurgu, OCR, lisans değişimleri, ürünleştirme).

## 16. HUD yeniden düzeni, geliştirici modu, Claude Code köprüsü ve çok sağlayıcılı LLM (2026-10-09, üçüncü tur)

### 16.1 Kullanıcı kararları
| Konu | Karar |
|---|---|
| HUD | Rakip arayüzler incelenerek yeniden düzenlenecek: ana renkler ve palet korunur, işlev kaybı yok, karmaşıklık artmaz, Mergen OS ruhu kaybolmaz; Light/Dark uyumlu |
| Görünüm modları | Modlar arasındaki fark **belirgin** olacak (yalnız vurgu değil, yerleşim de değişir) |
| Geliştirici modu | Yeni görünüm; kod yazma algılanınca **otomatik** geçiş |
| Claude Code | Mergen'e gömülecek; **kullanıcının kendi Claude aboneliğini** gerektirir. Amaç: Mergen ana ekranından ayrılmadan, aynı OS duygusu ve görseliyle kodlamak ve Mergen'den yardım alabilmek |
| LLM | Mergen **her LLM API anahtarı ve yerel modellerle** çalışabilir olmalı |
| Kullanıcı adımları | Bekletilir; hepsi `docs/YASIN-ACTIONS.md` içinde sırayla ve nasıl-yapılır anlatımıyla tutulur. Her şey hazır olunca birlikte uygulanır |

### 16.2 Başlangıç durumu (koddan, 2026-10-09)
- Ana HUD'da dört görünüm modu var (`normal`, `focus`, `quiet`, `review`); kendi açıklamaları "yalnız vurgu" diyor, yani fark bugün bilerek küçük. `devView` adında bir tercih zaten var (varsayılan kapalı).
- Ana HUD renkleri az sayıda ailede toplanıyor: camgöbeği (`40,217,236` / `#28d9ec`; iki dosyada ~165 kullanım), beyaz saydam katmanlar (~85), kızıl (`255,48,86` / `#ff3056`; ~95), siyah gölgeler (~35), yeşil, kehribar, mor. `index.html` içinde 33 farklı rgb üçlüsü ve 64 farklı hex; `hud-vnext.css` içinde 23 ve 15. Yani dönüşüm "her renge bir değişken" değil, **8–10 anlamlı belirteç** ile yapılabilir.
- Alt sayfalar zaten ortak değişken kullanıyor. Temalı pencere bileşeni (`hud-dialog.js`) renklerini bu değişkenlerden alıyor.
- HUD dosyaları diskten canlı sunulur: tema çalışması **ayrı bir git çalışma ağacında** yapılmalı, bitince birleştirilmelidir; aksi halde yarım iş çalışan HUD'da görünür.

### 16.3 Rakiplerden alınacak dersler
Genel bilgiye dayanır; **arayüzler bu plan yazılırken incelenmedi**. Adım 1'in ilk işi güncel ekranları inceleyip bu tabloyu doğrulamaktır.

| Ürünler | Ders |
|---|---|
| Linear, Raycast | Tek vurgu rengi, bol boşluk, komut paleti (Ctrl+K) birincil gezinme |
| Cursor, VS Code, Claude Code masaüstü | Geliştirici görünümü üç bölmeli: sohbet, dosya/diff, çıktı. Düz yüzeyler, parlama yok |
| ChatGPT, Claude | Açık temada saf beyaz yerine hafif tonlu zemin |
| Home Assistant, Grafana | Mod değişince yerleşim gerçekten değişir; yoğunluk kullanıcıya bırakılır |

Ortak ders: "komuta merkezi" kimliği ana ekranda kalır; çalışma ekranlarında sade ve düz yüzeylere geçilir.

### 16.4 Adımlar

**Adım 1 — Renk altyapısı ve Light/Dark (ana HUD dahil, tek seferde)** — *ilk sürüm yapıldı (2026-10-09): `docs/HUD-THEME.md`. Kalan: sayfa sayfa görsel inceleme ve kullanıcı onayı, alt sayfalardaki sabit renkler, betik içi renkler, 375 px taşması.*
- Sabit renkler anlamlı belirteçlere çevrilir (zemin/yüzey düzeyleri, metin, mürekkep katmanı, vurgu aileleri). Koyu değerler **birebir aynı** kalır; dönüşümden sonra belirteçler yerine konduğunda CSS metninin eskisiyle aynı olduğu betikle kanıtlanır.
- Light tema: hafif soğuk tonlu açık zemin; kızıl ve camgöbeği koyulaştırılmış halleriyle (metin kontrastı en az 4,5:1); parlama efektleri gölgeye dönüşür.
- Çekirdek görseli açık temada koyu, yuvarlak bir "sahne" içinde kalır.
- Seçim: Dark / Light / Sistem. `CLAUDE.md` §2 karara göre güncellenir. Kullanıcı gözle onaylamadan kalıcı sayılmaz (önceki tema denemesi geri alınmıştı).
- Aynı turda: 375 px taşması.

**Adım 2 — Görünüm modlarının belirginleştirilmesi** (hepsi yalnız görünüm; işlevi ve izinleri etkilemez) — *2026-10-09'da yapılan yerleşim değiştiren sürüm 2026-10-10'da kullanıcı isteğiyle **geri alındı** ("abarttık"): `docs/HUD-VIEW-MODES.md`. Focus / Quiet / Review yeniden yalnız vurgu. Yeniden ele alınırsa daha ölçülü ve önce sorularak.*

| Mod | Yerleşim | Ayırt edici işaret |
|---|---|---|
| Normal | Bugünkü tam pano | Kızıl vurgu |
| Focus | Tek sütun: brifing + sohbet; diğer kartlar gizli | Camgöbeği vurgu, çekirdek küçülür |
| Quiet | Haber bandı ve parlama yok, yalnız durum satırı | Gri tonlar |
| Review | İki sütun: onay kuyruğu + önizleme | Kehribar vurgu |
| Developer (yeni) | Üç bölme: sohbet, diff/dosya, çıktı | Yeşil vurgu, eş aralıklı yazı |

Üst barda etkin mod adı ve rengi her zaman görünür; geçiş kısa animasyonla (hareket tercihi kapalıysa animasyonsuz). Sadeleştirme: ana ekranda "ne oldu, ne bekliyor, ne harcandı"; tepsi kalır, Ctrl+K komut paleti birincil gezinme olur.

**Adım 3 — Geliştirici modu görünümü ve otomatik geçiş** — *ilk sürüm yapıldı (2026-10-09): `docs/HUD-VIEW-MODES.md`. Kalan: dosya içeriği/diff bölmesi; Claude Code köprüsü Adım 4'te aynı bölmelere bağlanır.*
- Tetikleyiciler: kullanıcı mesajında kod bloğu veya kod isteği; ajanın kod/dosya araçlarını çağırması.
- Otomatik geçiş bir tercihtir (varsayılan açık), üstte "Normal'e dön" düğmesi. Mod değişimi **yalnız görünümdür**; hiçbir izni değiştirmez.
- İlk sürümde içi mevcut Mergen ajanıyla çalışır.

**Adım 4 — Claude Code köprüsü** (güvenlik düzlemi; yüksek efor) — *ilk sürüm yapıldı (2026-10-09): `docs/CLAUDE-CODE-BRIDGE.md`. Gerçek oturumla sınanmadı (araç giriş yapılmamış). Sapma: onay araç başına değil istek düzeyinde; komut çalıştırma yok. Abonelik koşulları nedeniyle ticari yapıya konmaz.*
- Mergen Claude'u bir model sağlayıcısı olarak çağırmaz: bilgisayarda kurulu ve **kullanıcının aboneliğiyle giriş yapılmış** Claude Code'u alt süreç olarak başlatır, çıktısını geliştirici görünümünde Mergen temasıyla gösterir.
- Mergen hiçbir Anthropic anahtarı veya oturum bilgisi **tutmaz**. Kurulu değilse veya giriş yoksa panel bunu söyler.
- Mergen'in kendi ajanı aynı ekranda ayrı bir sohbet olarak kalır; hangi ajanın yanıt verdiği etiketle görünür.
- Claude Code'un dosya yazma ve komut çalıştırma istekleri Mergen'in temalı onay penceresine düşer. Kill switch alt süreci durdurur.
- Yalnız seçilen proje klasöründe çalışır; `.env`, `vault/`, `data/` dışarıda tutulur.
- **Doğrulanacak:** Anthropic'in abonelik girişinin başka bir ürün içinden kullanımına ilişkin koşulları. Kişisel yapıda kullanıcının kendi kurulu Claude Code'unu başlatmak düşük riskli görünür; ticari yapıda özellik eklenmeden önce koşullar okunur ve gerekirse isteğe bağlı eklenti olarak kalır.

**Adım 5 — Çok sağlayıcılı LLM katmanı** (güvenlik düzlemi; yüksek efor; `CLAUDE.md` §5 yeniden yazılır) — *ilk sürüm yapıldı (2026-10-09): `docs/LLM-PROVIDERS.md`. Gerçek anahtarla denenmedi. Kalan: hassas içerik rolünün kendiliğinden kullanımı, görsel/ses için başka sağlayıcı, maliyet fiyatları, kurulumda anahtar alanları.*
- Bugün: Gemini tek birincil sağlayıcı; OpenAI, yerel ve Ollama yalnız geliştirici bayrağıyla.
- Hedef: Gemini, OpenAI, Anthropic API, OpenAI uyumlu uçlar (OpenRouter, LM Studio vb.), Ollama ve yerel model **eşit statüde**; kullanıcı birini seçer, anahtarını kendisi girer.
- **Sessiz geçiş yasağı kalır.** Yedek, ancak kullanıcı açıkça bir yedek sırası tanımladıysa ve her geçiş ekranda görünerek çalışır.
- Görev bazlı model ataması (sohbet, yüksek akıl yürütme, hassas veri); hassas içerik için "yalnız yerel" kuralı.
- Kurulumda yetenek denemesi (araç çağrısı, görsel girdi, bağlam uzunluğu); eksik yetenek açıkça söylenir.
- Değişmeyenler: buluta gönderimden önce gizli değer taraması; sağlayıcıdan bağımsız maliyet tavanı. Muse yolları kapalı kalır.

### 16.5 Güncel sıra
1. Adım 1: renk altyapısı ve Light/Dark.
2. Adım 2: görünüm modları.
3. Adım 3: geliştirici modu ve otomatik geçiş.
4. Adım 4: Claude Code köprüsü.
5. Adım 5: çok sağlayıcılı LLM.
6. Proaktif öneri kartları — *ilk sürüm yapıldı (2026-10-10): `docs/SUGGESTIONS.md`; ana ekran kartı ertelenen görsel işlerde*; ardından Faz T (trade) ve §15.7'deki "sonra" listesi.

Her adım **ayrı oturumda**; 1, 4 ve 5 yüksek eforla. *(Kullanıcı 2026-10-09'da Adım 4'ün aynı oturumda yapılmasını istedi; yapıldı.)*

**Öncelik kuralı (2026-10-09):** görünüm işleri özellik işlerinden sonra gelir. Adım 1–3'ten kalan görsel işler ve açık temadaki kusurlar ertelendi; sıradaki işler özelliklerdir: Adım 5 (çok sağlayıcılı LLM), proaktif öneri kartları, Faz T. §15.7'deki "tema turu 3/3" bu bölümün Adım 1'idir.
