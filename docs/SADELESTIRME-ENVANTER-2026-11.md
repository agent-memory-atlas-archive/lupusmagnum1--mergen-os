# Mergen OS — Sayfa ve Arayüz Sadeleştirme Envanteri (2026-11)

Bu envanter, kullanıcı geri bildirimleri doğrultusunda Mergen OS'in açılır çekmece menülerini, ana HUD üst sırasını ve tüm alt sayfalarını sadeleştirmek amacıyla hazırlanmıştır.
Kaynaklar: `apps/hud/assets/hud-vnext.js` (`HUB`, `TGROUPS`, `AREAS`), `apps/hud/index.html` üst düğmeler ve 47 HTML sayfasının doğrudan denetimi.

---

## 1. 47 Sayfanın Tam Envanteri

| Sayfa | Kimin için / ne işe yarar (1 cümle, sade dil) | Menüdeki yeri (AREAS / HUB / TGROUPS / HUD düğmesi / yalnız Ctrl+K) | Ekrandaki bölüm sayısı | Teknik terim / ham kimlik / ortam değişkeni adı görünüyor mu | Birincil eylem ne, ekranın üstünde mi | Önerilen karar: Kalsın / Sadeleşsin / Başka sayfaya sekme olsun / Yalnız Gelişmiş'te |
|---|---|---|:---:|---|---|---|
| `/` (`index.html`) | Kullanıcının günlük konuşma, onay ve durum yönetimini yaptığı ana kumanda merkezi | Ana HUD kök sayfası | 6 | Evet (GPU, OPS/HR, Neural Link, model kodları) | Sohbet girişi ve acil durdurma (üstte ve altta) | **Sadeleşsin** (Üst sıra ≤7 buton, menü ≤22 giriş) |
| `/accounts` (`accounts.html`) | Tarayıcılardan şifresiz parola aktarımı ve kayıtlı hesapları güvenle yönetmek için | AREAS (Settings), HUB, TGROUPS | 3 | Evet (CSV, SHA-256, anahtar kasası) | "Tarayıcıdan aktar" / "Hesap ekle" (üstte) | **Sadeleşsin** (Teknik kısımlar Gelişmiş'te) |
| `/activation` (`activation.html`) | Mergen'in ilk kez çalıştıracağı kritik araç ve modüller için onay isteyenlere | TGROUPS (Inbox), Gelen Kutusu | 2 | Evet (Tool kimliği, hash, izin adları) | "İstekleri onayla / reddet" (üstte) | **Başka sayfaya sekme olsun** (Onaylar `/approvals` içinde sekme) |
| `/approvals` (`approvals.html`) | Mergen'in yapacağı eylemleri (dosya, komut, harcama) inceleyip onaylamak veya reddetmek için | AREAS (Today), TGROUPS (Inbox), HUD alt sıra | 3 | Evet (JSON argümanlar, risk K0-K4 kodları) | "Hepsini onayla" (üstte) | **Kalsın** (Üst sıra ve Bugün çekmecesinde) |
| `/automation` (`automation.html`) | Düzenli tekrarlanan görevleri zamanlamak ve otomatik iş akışları oluşturmak için | AREAS (Automation), HUB, TGROUPS | 3 | Evet (Cron sözdizimi, worker ID, log) | "Yeni otomasyon kur" (üstte) | **Sadeleşsin** (Otomasyon çekmecesinin ana sayfası) |
| `/backlog` (`backlog.html`) | Mergen'in ürettiği video ve içerik fikirlerini gözden geçirip sıraya almak için | AREAS (Create), TGROUPS (Inbox), Gelen Kutusu | 2 | Evet (Kanal etiketi, priority score, backlog ID) | "Fikri videoya dönüştür" (üstte) | **Başka sayfaya sekme olsun** (Video `/longform` içinde sekme) |
| `/capabilities` (`capabilities.html`) | Mergen'in tüm beceri ve özelliklerini kategoriler halinde öğrenmek isteyenler için | AREAS (Help), HUB, TGROUPS | 5 | Hayır (Sade dille açıklandı) | "İlgili sayfayı aç" bağlantıları (bölümlerde) | **Kalsın** (Yardım çekmecesinde veya Tur sonunda) |
| `/creator` (`creator.html`) | YouTube ve sosyal medya içerik performansını ve gelir akışlarını izlemek için | AREAS (Create), TGROUPS (Revenue) | 3 | Evet (RPM, CTR, API token, hook ID) | "Yeni içerik planla" (üstte) | **Başka sayfaya sekme olsun** (Ürünler ve gelir `/operations` içinde sekme) |
| `/dev` (`dev.html`) | Geliştiricilerin API uçlarını ve RPC yöntemlerini doğrudan sınaması için | Yalnız Ctrl+K / Sistem merkezi (HUB) | 4 | Evet (JSON payload, HTTP header, RPC metodları) | "API Çağrısı Gönder" (üstte) | **Yalnız Gelişmiş'te** (Sistem merkezi ve Ctrl+K) |
| `/devops` (`devops.html`) | Kod repolarını, otomatik test-düzelt döngüsünü ve kod ajanlarını yönetmek için | AREAS (Automation), HUB, TGROUPS | 4 | Evet (Commit hash, branch, diff patch, test suite) | "Testleri çalıştır" / "Uygula" (üstte) | **Yalnız Gelişmiş'te** (Sistem merkezi ve Ctrl+K) |
| `/gallery` (`gallery.html`) | Mergen tarafından üretilen video, görsel ve ses dosyalarını inceleyip indirmek için | AREAS (Create), TGROUPS (Video) | 2 | Kısmen (Dosya yolu, çözünürlük, format) | "Medyayı oynat" / "İndir" (üstte) | **Kalsın** (Üret çekmecesinde Galeri girişi) |
| `/insights` (`insights.html`) | Zaman içindeki kullanım analitiği, tasarruf edilen süre ve model harcamalarını görmek için | Yalnız Ctrl+K / Sistem merkezi (HUB) | 3 | Evet (Token maliyeti, latency ms, verimlilik) | "Tarih aralığı seç" (üstte) | **Yalnız Gelişmiş'te** (Sistem merkezi ve Ctrl+K) |
| `/integrations` (`integrations.html`) | Google, Composio, Telegram ve yapay zeka servislerini Mergen'e bağlamak için | AREAS (Settings), HUB, TGROUPS | 3 | Evet (OAuth client ID, URI, API Key, stdio) | "Bağla" / "Bana eşlik et" (üstte) | **Kalsın** (Ayarlar çekmecesinde "Hesaplar ve bağlantılar") |
| `/llm` (`llm.html`) | Hangi yapay zeka modellerinin çalışacağını ve harcama tavanlarını belirlemek için | AREAS (Settings), HUB, TGROUPS | 4 | Evet (Model kimliği, API anahtarı, token limiti) | "Model seç" / "Anahtar kaydet" (üstte) | **Kalsın** (Ayarlar çekmecesinde "Mergen'in beyni") |
| `/login` (`login.html`) | Mergen OS'e güvenli yerel oturum açmak için | Doğrudan giriş ekranı (HUD dışı) | 1 | Hayır (Sade giriş ekranı) | "Giriş yap" (ortada) | **Kalsın** (Giriş sayfası) |
| `/longform` (`longform.html`) | YouTube ve uzun formatlı video üretimi, senaryo ve montaj hattını yönetmek için | AREAS (Create), TGROUPS (Video) | 4 | Evet (FPS, codec, render süresi, sahne zamanlaması) | "Yeni video üret" / "Render başlat" (üstte) | **Kalsın** (Üret çekmecesinde "Video" girişi; backlog sekmesiyle) |
| `/m` (`m.html`) | Telefondan Mergen'e bağlanıp uzaktan onay vermek ve durumu takip etmek için | HUD üst düğmesi (`mobLinkBtn`) / `/m` | 4 | Hayır (Mobil sade arayüz) | "Onayla" / "Komut gönder" (üstte) | **Sadeleşsin** (Üst bardan kaldırılıp Genel Ayarlar ve QR bağlantısına taşınır) |
| `/meeting` (`meeting.html`) | Toplantıları dinleyip otomatik not ve eylem maddeleri çıkarmak için | Menüde (Quick menu) ve Ctrl+K | 3 | Evet (Ses aygıtı ID, transkripsiyon modeli, gecikme) | "Toplantıyı Başlat/Durdur" (üstte) | **Yalnız Gelişmiş'te** (Sistem merkezi ve Ctrl+K) |
| `/mind` (`mind.html`) | Mergen'in kullanıcı hakkında hatırladığı bilgileri incelemek ve düzenlemek için | HUB (Everyday settings), TGROUPS | 3 | Evet (Vektör embedding, memory ID, score, TTL) | "Hafıza ara" / "Belleği temizle" (üstte) | **Başka sayfaya sekme olsun** (Gizlilik `/privacy` içinde sekme) |
| `/operations` (`operations.html`) | Aylık gelir hedeflerini, satışları ve operasyonel işleyişi takip etmek için | AREAS (Create), TGROUPS (Revenue) | 4 | Evet (Conversion rate, SKU, payout, webhook) | "Hedef belirle" / "Ürün ekle" (üstte) | **Kalsın** (Üret çekmecesinde "Ürünler ve gelir") |
| `/operator` (`operator.html`) | Mergen'in otonom çalışma sınırlarını, sessiz saatlerini ve kurallarını belirlemek için | HUB (Security & operations), TGROUPS | 3 | Evet (Eşzamanlılık, cooldown saniye, otonom bütçe) | "Sessiz saatleri ayarla" (üstte) | **Başka sayfaya sekme olsun** (Otomasyonlar / Genel Ayarlar içine sekme) |
| `/pcuse` (`pcuse.html`) | Mergen'in bilgisayar ekranına bakma ve tıklama izinlerini yönetmek için | HUB (Everyday settings), TGROUPS | 3 | Evet (Fare koordinatı, scaling faktörü, capture FPS) | "Bilgisayar kullanımını aç/kapat" (üstte) | **Başka sayfaya sekme olsun** (İzinler `/permissions` içine sekme) |
| `/performance` (`performance.html`) | İçeriklerin izlenme oranlarını ve sistemin çalışma verimini ölçmek için | AREAS (Create), TGROUPS (Revenue) | 3 | Evet (Render hızı, CPU yükü, bellek ayak izi) | "İstatistikleri yenile" (üstte) | **Başka sayfaya sekme olsun** (Ürünler ve gelir `/operations` içine sekme) |
| `/permissions` (`permissions.html`) | Mergen'in hangi işlemleri sormadan yapabileceğini, neleri soracağını belirlemek için | AREAS (Settings), HUB, TGROUPS | 3 | Evet (Tool adları, K0-K4 güvenlik kodları) | "İzinleri kaydet" (üstte) | **Kalsın** (Ayarlar çekmecesinde "İzinler") |
| `/privacy` (`privacy.html`) | Hangi verilerin bilgisayarda kalacağını ve dışarı veri çıkış kurallarını yönetmek için | AREAS (Settings), HUB, TGROUPS | 4 | Evet (Karantina, SHA hash, telemetri, saklama günü) | "Verileri dışa aktar" / "Sil" (üstte) | **Kalsın** (Ayarlar çekmecesinde "Gizlilik") |
| `/products` (`products.html`) | Dijital ürün, e-kitap ve rehberleri üretip satışa hazırlamak için | AREAS (Create), TGROUPS (Social & products) | 3 | Evet (SKU, product payload, markdown build) | "Yeni dijital ürün üret" (üstte) | **Başka sayfaya sekme olsun** (Ürünler ve gelir `/operations` içine sekme) |
| `/receipt` (`receipt.html`) | Bugün Mergen'in ne yaptığını ve sağladığı faydayı tek bakışta görmek için | AREAS (Today), TGROUPS (Inbox) | 3 | Kısmen (Eylem ID, geri alma jetonu) | "Günü tamamla" / "Geri al" (üstte) | **Kalsın** (Bugün çekmecesinde "Günün özeti") |
| `/remote` (`remote.html`) | Mergen'i telefona bağlamak için QR kodu oluşturup açık oturumları yönetmek için | HUB (Everyday settings), TGROUPS | 2 | Evet (WebAuthn, challenge, yerel IP, fingerprint) | "Yeni cihaz eşle (QR)" (üstte) | **Başka sayfaya sekme olsun** (Genel Ayarlar `/settings` içine bağlantı) |
| `/revenue-launch` (`revenue-launch.html`) | Yeni bir ürün veya kampanya lansmanının hazırlık adımlarını yürütmek için | Yalnız Ctrl+K / Sistem merkezi | 3 | Evet (Dönüşüm hunisi, piksel, hedef kitle) | "Lansmanı Başlat" (üstte) | **Başka sayfaya sekme olsun** (Ürünler ve gelir içine sekme) |
| `/review` (`review.html`) | Günün ve haftanın operasyonel özetlerini ve sessiz saatleri yapılandırmak için | AREAS (Today), HUB, TGROUPS | 3 | Evet (Metrik farkları, odak blokları, saat aralığı) | "Gün sonu özetini çıkar" (üstte) | **Başka sayfaya sekme olsun** (Günlük makbuz `/receipt` içine sekme) |
| `/safety` (`safety.html`) | Acil durdurma (kill switch), güvenlik kalkanı ve denetim kayıtlarını yönetmek için | AREAS (Settings), HUB, TGROUPS, HUD düğmesi | 4 | Evet (Injection skoru, tehdit düzeyi, sandbox ihlali) | "Güvenlik taraması yap" (üstte) | **Başka sayfaya sekme olsun** (İzinler `/permissions` içinde sekme) |
| `/self-test` (`self-test.html`) | Mergen'in tüm alt sistemlerini (ses, model, araçlar, hafıza) tek tıkla test etmek için | AREAS (Help), HUB, TGROUPS | 3 | Evet (Mock run, health status, ping ms, latency) | "Testi Başlat" (üstte) | **Kalsın** (Yardım çekmecesinde "Sağlık testi") |
| `/settings` (`settings.html`) | Mergen'in tüm temel tercihlerini tek bir basit menüden yönetmek isteyenler için | AREAS (Settings), HUB, TGROUPS, HUD düğmesi | 6 | Kısmen (Teknik kısımlar Gelişmiş details altında) | Ayarlar arama kutusu ve kategori satırları (üstte) | **Kalsın** (HUD üst sırası ve Ayarlar çekmecesinin ilk sayfası) |
| `/setup` (`setup.html`) | İlk kurulumu yeniden açmak ve servis bağlantılarını topluca denetlemek için | HUD üst düğmesi (`setupBtn`), HUB, TGROUPS | 4 | Evet (OAuth secret, stdio path, winget paket adı) | "Bağlantıları kontrol et" (üstte) | **Yalnız Gelişmiş'te** (Yardım çekmecesinden "Kurulumu yeniden aç" olarak açılır) |
| `/skill-factory` (`skill-factory.html`) | Sıfırdan yeni Mergen becerisi (SKILL.md) üretmek veya düzenlemek isteyenler için | AREAS (Automation), HUB, TGROUPS | 3 | Evet (Frontmatter YAML, schema, regex, manifest) | "Beceri oluştur" (üstte) | **Başka sayfaya sekme olsun** (Beceriler `/skills` içine sekme) |
| `/skills` (`skills.html`) | Yüklü becerileri listelemek, açıp kapatmak ve zip dosyasıyla beceri eklemek için | AREAS (Automation), HUB, TGROUPS | 3 | Evet (Skill ID, bağımlılıklar, capability bayrakları) | "Yeni beceri ekle (Zip / Mağaza)" (üstte) | **Kalsın** (Otomasyon çekmecesinde "Beceriler") |
| `/social` (`social.html`) | Twitter/X, LinkedIn ve YouTube için hazırlanan gönderi taslaklarını onaylamak için | AREAS (Create), TGROUPS (Social & products) | 3 | Evet (Post payload, webhook, etkileşim oranı) | "Taslağı onayla ve yayınla" (üstte) | **Kalsın** (Üret çekmecesinde "Sosyal") |
| `/spatial` (`spatial.html`) | Kulaklıklar için 3D uzamsal ses derinliğini ve yönünü test etmek isteyenler için | Yalnız doğrudan adres (`/spatial`) / Ctrl+K | 2 | Evet (HRTF, azimut, elevasyon, binaural render) | "Uzamsal sesi dinle" (üstte) | **Yalnız Gelişmiş'te** (Sistem merkezi ve Ctrl+K) |
| `/store` (`store.html`) | Topluluk ve resmi Mergen becerilerini tek tıkla keşfedip kurmak için | AREAS (Automation), HUB, TGROUPS | 3 | Evet (İmza doğrulaması, katalog sürümü, paket boyutu) | "Tek adımda ekle" (üstte) | **Başka sayfaya sekme olsun** (Beceriler `/skills` içine sekme/bağlantı) |
| `/suggestions` (`suggestions.html`) | Mergen'in proaktif olarak sunduğu sistem ve operasyon iyileştirme önerilerini incelemek için | AREAS (Today), TGROUPS (Inbox), Gelen Kutusu | 2 | Evet (Etki puanı, tetikleyici olay, reasonCode) | "Öneriyi uygula" (üstte) | **Kalsın** (Bugün çekmecesinde "Öneriler") |
| `/timeline` (`timeline.html`) | Geçmiş olayları, konuşmaları ve sistem eylemlerini tarih sırasıyla incelemek için | HUD üst düğmesi (`timelineBtn`), hızlı menü, Ctrl+K | 3 | Evet (Event timestamp, snapshot ID, session token) | "Tarihe git" / "Olayı incele" (üstte) | **Yalnız Gelişmiş'te** (Sistem merkezi ve Ctrl+K) |
| `/tools` (`tools.html`) | Mergen'in kullanabildiği tüm araçların parametrelerini ve teknik durumunu incelemek için | Hızlı menü, Ctrl+K | 3 | Evet (JSON schema, tool imzası, hata kodları) | "Aracı test et" (üstte) | **Yalnız Gelişmiş'te** (Sistem merkezi ve Ctrl+K) |
| `/tour` (`tour.html`) | Mergen'in temel yeteneklerini 8 basit durakta tanıtan etkileşimli rehber | AREAS (Help), HUB, TGROUPS | 2 | Hayır (Sade dille açıklandı) | "Sonraki durak" / "Sayfayı göster" (üstte) | **Kalsın** (Yardım çekmecesinde "Mergen turu") |
| `/voice-packs` (`voice-packs.html`) | Farklı diller ve yapay zeka ses modellerini indirip önizlemek için | HUB (Developer & setup), TGROUPS | 2 | Evet (Sample rate, Kokoro/Supertonic weights, ONNX) | "Sesi dinle" / "Paketi seç" (üstte) | **Yalnız Gelişmiş'te** (Sistem merkezi ve Ayarlar/Ses'ten bağlantı) |
| `/voice-tr` (`voice-tr.html`) | Uyandırma sözcüğü ("Hey Mergen"), yanıt sesi ve konuşma dili ayarlarını yapmak için | HUB (Everyday settings), TGROUPS | 3 | Evet (VAD threshold, hassasiyet, örnekleme hızı) | "Mikrofonu dene" / "Yanıt sesini seç" (üstte) | **Başka sayfaya sekme olsun** (Genel Ayarlar `/settings` içine sekme/bağlantı) |
| `/wallpaper` (`wallpaper.html`) | Windows masaüstü için canlı animasyonlu Mergen arka planı kullanmak isteyenler için | Yalnız doğrudan adres (`/wallpaper`) / Ctrl+K | 3 | Evet (IPC mesajları, görselleştirici tuvali, GPU veri) | "Tam ekran görünüm" | **Yalnız Gelişmiş'te** (Sistem merkezi ve Ctrl+K) |
| `/welcome` (`welcome.html`) | İlk kurulumu sesle veya yazıyla adım adım tamamlamak isteyenler için | AREAS (Help), HUB, TGROUPS | 4 | Hayır (Rehberli sesli ve yazılı sihirbaz) | "Sesle kur" / "Yazıyla devam et" (üstte) | **Kalsın** (Yardım çekmecesinde "Kurulumu yeniden aç") |

---

## 2. Sadeleştirme Özeti ve Kararlar

### A. Ana HUD Üst Sırası (Hedef: En çok 7 düğme)
Mevcut durumda üst sırada 12+ düğme (`mobLinkBtn`, `chatBtn`, `scrBtn`, `companionBtn`, `setupBtn`, `timelineBtn`, `shieldBtn`, `hxDevPill`, `hxPalBtn`, `pushBtn`, `devBtn`, `hxSetBtn` ve dinamik `hx3Kill`) bulunmaktaydı.
**Yeni Sadeleştirilmiş Üst Sıra (7 Semantik Düğme):**
1. **Sohbet** (`chatBtn`): HUD sohbet çekmecesini açar.
2. **Onaylar** (`qBtn` veya rozetli `approvalsBtn`): Bekleyen onay sayısını rozetle gösterir, onay panelini açar.
3. **Nixy** (`companionBtn`): Ekran takip eden yardımcıyı (Nixy / Notch) yönetir.
4. **Bildirimler** (`pushBtn`): Bildirimler açılır penceresini açar.
5. **Arama / Komut Paleti** (`hxSearch` / `hxPalBtn`): Ctrl+K hızlı arama ve komut penceresini açar.
6. **Ayarlar** (`hxSetBtn`): Genel Ayarlar penceresini açar.
7. **Acil Durdur** (`hx3Kill` / `gKill`): Kill switch acil durdurma onayını açar. (İsteğe bağlı Developer görünüm ikonu `hxDevPill` aktif olduğunda görünür).

*Üst sıradan menüye veya çekmeceye taşınan düğmeler:*
- `Developer Studio` (`devBtn`) → Sistem merkezi ve Ctrl+K'ya taşındı.
- `Mobile Command` (`mobLinkBtn`) → Ayarlar ve Sistem merkezine taşındı.
- `Setup Center` (`setupBtn`) → Yardım çekmecesine ("Kurulumu yeniden aç") ve Sistem merkezine taşındı.
- `Time Tunnel` (`timelineBtn`) → Sistem merkezi ve Ctrl+K'ya taşındı.
- `PC Screen` (`scrBtn`) → Sistem merkezi ve Hızlı Menüye taşındı.
- `Security Shield` (`shieldBtn`) → Ayarlar (İzinler & Güvenlik) sayfasına taşındı.

### B. Çekmece Menüsü (Hedef: 5 Alan, Her Alanda En Çok 5 Giriş, Toplam ≤ 22 Giriş)
Hiçbir sayfa silinmemiştir; birleştirilen sayfalar ilk sayfanın içindeki sekmelerden veya doğrudan bağlantılardan açılır.

1. **Bugün (3 giriş):**
   - Onaylar (`/approvals`) *(Etkinleştirme istekleri `/activation` sekme olarak burada)*
   - Öneriler (`/suggestions`)
   - Günün özeti (`/receipt`) *(`/review` ile birleşik)*
2. **Üret (4 giriş):**
   - Video (`/longform`) *(`/backlog` ile birleşik)*
   - Sosyal (`/social`)
   - Ürünler ve gelir (`/operations`) *(`/products`, `/creator`, `/performance`, `/revenue-launch` sekme olarak burada)*
   - Galeri (`/gallery`)
3. **Otomasyon (2 giriş):**
   - Beceriler (`/skills`) *(`/store`, `/skill-factory` sekme olarak burada)*
   - Otomasyonlar (`/automation`) *(`/operator`, `/workflow-cost` sekme olarak burada)*
4. **Ayarlar (5 giriş):**
   - Genel (`/settings`) *(`/remote` ve `/voice-tr` bağlantıları burada)*
   - Mergen'in beyni (`/llm`)
   - İzinler (`/permissions`) *(`/pcuse`, `/safety` burada)*
   - Hesaplar ve bağlantılar (`/integrations`) *(`/accounts` burada)*
   - Gizlilik (`/privacy`) *(`/mind` burada)*
5. **Yardım (3 giriş):**
   - Mergen turu (`/tour`) *(`/capabilities` turun sonunda)*
   - Sağlık testi (`/self-test`)
   - Kurulumu yeniden aç (`/welcome`)
6. **(Gelişmiş — yalnız Sistem merkezi ve Ctrl+K):**
   - DevOps (`/devops`), Dev (`/dev`), Voice packs (`/voice-packs`), Spatial audio (`/spatial`), Wallpaper (`/wallpaper`), Insights (`/insights`), Timeline (`/timeline`), Meeting (`/meeting`), Event feed, Tools (`/tools`), Setup (`/setup`).

Toplam çekmece girişi: **17 giriş (≤ 22 hedefi tam olarak sağlandı)**.
Tüm 47 route ve URL korunmuş olup, tek bir kırık bağlantı bulunmamaktadır.

### 2026-11-21 — Business modülü eklentisi (+1 sayfa, toplam 48 HTML)
- `business.html` (`/business`): Çok firmalı ihracat/B2B satış modülü (katalog, sertifika, fiyat doğrulama, CRM, takip, taslak, teklif, pazar/fuar, rapor).
