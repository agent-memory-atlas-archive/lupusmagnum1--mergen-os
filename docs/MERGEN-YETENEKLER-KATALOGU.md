# Mergen OS: Kapsamlı Yetenekler Kataloğu & Mimari Rehberi

> **Sürüm:** 3.0.0 (Kasım 2026)  
> **Konum:** `docs/MERGEN-YETENEKLER-KATALOGU.md`  
> **Güvenlik Standardı:** Zero-Upload, Local-First, Safe Core K0..K4

---

## 1. Giriş ve Mimari Vizyon

**Mergen OS**, kullanıcının bilgisayarında çalışan, internete veri sızdırmayan (**Zero-Leakage**), yerel yapay zeka ve hibrit modellerle desteklenen, kişisel bir işletim katmanı ve otonom iş ortağıdır. 

### Temel Prensipler:
1. **Local-First & Sıfır Bulut Bağımlılığı (Zero-Upload):** Tüm dosya işlemleri, ekran analizi, ses transkripsiyonu (Faster-Whisper) ve video işleme yerel araçlarla (FFmpeg, SQLite, Python) yapılır.
2. **K0..K4 Güvenlik Kademesi:**
   * **K0 (Serbest / Read & Internal):** Zararsız bilgi okuma, uygulama açma (`app_open`), adres açma (`open_url`), medya kumandası. Onaysız çalışır.
   * **K1 (Korumalı / Geri Alınabilir Write):** Dosya oluşturma (`file_change`), hatırlatıcı ekleme, not alma. Günlük makbuza yazılır, tek tıkla geri alınabilir (`undo_last`).
   * **K2 (Etkili Sistem İşlemleri):** Dosya silme (`file_delete`), program kurma (`program_install`), komut satırı (`run_powershell`). Kullanıcıdan birebir onay ister.
   * **K3 (Dışarı Giden Veri / External):** E-posta gönderme, sosyal medya paylaşımı, YouTube yayınlama. Sadece duraklı ve onaylı akışlarda (`flow_enable`) çalışır.
   * **K4 (Hassas / Parola & Para):** Parola kasası doldurma, finansal işlemler. Model parolayı asla göremez; sadece şifreli tek kullanımlık kanaldan forma basılır.
3. **Ekip Lideri ve Uzman Ajan Mimarisi:** Ana orkestratör görevleri analiz eder ve uzman ajanlara devreder.

---

## 2. Uzman Ajan Filosu (Agentic Fleet)

Mergen OS bünyesinde her biri belirli bir görev ve araç setinde uzmanlaşmış **9 çekirdek uzman ajan** ve 3 destekçi rol görev yapar:

| Uzman Ajan | Kod Adı | Uzmanlık Alanı | Temel Araçlar |
|:---|:---|:---|:---|
| **Atlas** | `research` | Derin Araştırma, Analiz, Raporlama | `web_search`, `web_fetch`, `news_headlines`, `weather`, `trend_recent`, `files_ask`, `meeting_transcript` |
| **Nova** | `studio` | Video & İçerik Üretimi (Shorts, 16:9) | `studio_create`, `longform_create`, `image_generate`, `video_edit`, `narration_voice`, `quick_tool` |
| **Echo** | `social` | Sosyal Medya & Topluluk Yönetimi | `social_visual_create`, `youtube_publish`, `youtube_stats`, `youtube_comments`, `crosspost_pack` |
| **Kara** | `markets` | Finans & Trading Laboratuvarı | `trade_status`, `trade_backtest`, `trade_mode`, `crypto_price`, `paper_trading_report` (Gerçek emir YOK) |
| **Mint** | `revenue` | Gelir Operatörü & Dijital Ürünler | `affiliate_list`, `product_ideas`, `product_build`, `ledger_summary`, `revenue_goal_report` |
| **Sage** | `sales` | Kişisel Şef, CRM & Hesap Takibi | `crm_list`, `life_tracker`, `accounts`, `browser_fill_password`, `promises`, `mail_insights_scan` |
| **Hex** | `operator` | PC & Tarayıcı Operatörü (UI Act) | `screen_look`, `ui_click`, `ui_type`, `ui_session_start`, `browser_open`, `file_change`, `app_open` |
| **Core** | `system` | Sistem Güvenliği, Yedekleme, Sağlık | `guard_status`, `backup_now`, `backup_restore`, `quarantine_list`, `program_install`, `kill_switch` |
| **Vera** | `review` | Gözden Geçirme, Makbuz & Yetenekler | `morning_digest`, `weekly_review`, `daily_receipt`, `undo_last`, `approval_history`, `macro_record` |
| **Iris** | `mail` | E-Posta & Takvim (Workspace/Composio) | `gw_mail_*`, `gw_calendar_*`, `inbox_triage_auto`, `mail_send_draft` |
| **Relay** | `relay` | Harici Uygulama Entegratörü (MCP) | `cx_notion_*`, `cx_github_*`, `cx_slack_*`, `cx_discord_*` |
| **Lens** | `verifier` | Kanıt Denetmeni ve Doğrulayıcı | `proof_list`, `trust_report`, `studio_qc`, `content_quality_check` |

---

## 3. 70+ Çekirdek Araç Kataloğu

Mergen araçları, sistemin güvenli API uçlarıdır. Model doğrudan işletim sistemine kontrolsüz erişemez; bu araçlar üzerinden denetlenir:

### A. Web ve Araştırma Araçları (K0/Read)
* `web_search`: Google ve DuckDuckGo üzerinden gizlilik odaklı arama yapar.
* `web_fetch`: Verilen web sayfasını temiz metne çevirir; zararlı kod ve enjeksiyonları süzer.
* `news_headlines`: Güncel haber başlıklarını çeker.
* `weather`: Yerel ve küresel doğrulanmış meteoroloji verisi sunar.
* `feed_read`: RSS/Atom beslemelerini okur.
* `youtube_transcript`: YouTube videolarının altyazı dökümünü yerel olarak çeker.

### B. Bilgisayar ve Tarayıcı Kullanımı (Hex / K0..K2)
* `app_open`: Windows Başlat ve Store uygulamalarını (Notepad, Spotify, VS Code, AutoCAD vb.) açar.
* `app_list` & `window_list`: Açık olan ve sistemde kayıtlı program ve pencereleri listeler.
* `screen_read`: UI Automation ağacını tarayarak ekrandaki düğme, metin ve menü öğelerini adlarıyla okur.
* `ui_click`: Ekrandaki düğmeye **öğe adıyla** tıklar (Kör fare koordinatı yerine UIA Invoke/Toggle).
* `ui_type`: İlgili form alanına odaklanıp metin yazar. (Parola alanına yazmaz).
* `ui_session_start`: Belirli bir uygulamada (örn: Paint, Photoshop) 30-120 dk onay almadan serbest çalışma oturumu başlatır.
* `browser_open`: Playwright tabanlı izole tarayıcıyı başlatır.
* `browser_navigate_goal`: Belirtilen hedefe doğru sayfada otonom gezinir.
* `browser_safe_click`: Sekmeler ve gezinme kontrollerine onaysız tıklar.
* `browser_fill_password`: K4 kuralı dahilinde, kullanıcının kasasındaki parolayı dil modeli görmeden form alanına doğrudan basar.

### C. Dosya ve İçerik İşlemleri (K1/K2)
* `file_find`: Bilgisayardaki dosyaları ad veya uzantıya göre arar.
* `file_read`: Belirtilen dosyanın içeriğini okur (Korumalı sistem dizinlerine erişim engellidir).
* `file_change`: Dosya yazma, ekleme, kopyalama veya taşıma yapar. **Otomatik yedek alır**; `undo_last` ile geri alınabilir.
* `file_delete`: Dosyayı kalıcı silmez, Windows Geri Dönüşüm Kutusu'na (Recycle Bin) taşır.
* `files_ask`: İndirilenler veya çalışma klasöründeki belgeler hakkında soru yanıtlar.
* `declutter_desk`: Masaüstü ve İndirilenler klasörünü tek tıkla organize eder.

### D. Medya ve Video Stüdyosu (Nova / K1)
* `studio_create`: Dikey (9:16) YouTube Shorts/Reels/TikTok videoları üretir (senaryo, altyazı, görsel, TTS).
* `longform_create`: Yatay (16:9) YouTube videoları üretir; eksik sahneleri yerel FLUX AI ile infill eder.
* `image_generate`: Yerel veya API üzerinden prompt ile görsel üretir.
* `image_edit`: Mevcut görselleri düzenler ve varyasyon üretir.
* `quick_tool`: Dosyayı internete yüklemeden yerel FFmpeg/Faster-Whisper ile transkribe eder, sesi ayırır veya GIF yapar.

### E. Görev, Takip ve Yaşam Araçları (Sage / K0..K1)
* `reminder_set`: Belirtilen tarihte masaüstü bildirimi ve alarm kurar.
* `note_add`: Günlük not defterine not ekler.
* `todo_add` & `todo_list`: Görev listesini yönetir.
* `life_tracker`: Abonelikler, kargolar, bütçe ve bakım görevlerini takip eder.
* `accounts`: Hesap ve parola yöneticisi durumlarını parolasız olarak izler.
* `meeting_companion`: Toplantıları yerel mikserden dinleyip görevleri ve canlı fısıldamaları yakalar.

### F. Güvenlik, Denetim ve Makbuz (Vera & Core / K0..K2)
* `daily_receipt`: Mergen'in gün içinde yaptığı her şeyin kanıt dökümünü çıkarır.
* `undo_last`: Mergen'in son yaptığı işlemi (dosya hareketi, not, to-do) tek hamlede geri alır.
* `time_machine`: Gün içinde ne zaman hangi pencerede çalışıldığını ve geri sarma noktalarını listeler.
* `macro_record`: Kullanıcının AutoCAD, Photoshop, VS Code eylemlerini izleyip akışa derler.
* `kill_switch`: Tüm otonom ve planlı eylemleri tek tuşla dondurur.
* `backup_now`: SQLite veritabanı ve durum dosyalarının anlık yedeğini alır.

---

## 4. Creator OS & Video Hattı

Mergen'in içerik üretim hattı, dış kaynaklı bulut araçlarına ihtiyaç duymadan **yerel CPU/GPU** ile uçtan uca içerik çıkarır:

1. **Trend ve Konu Analizi (`trend_recent`):** YouTube ve Google üzerindeki güncel trendleri haritalandırır.
2. **Senaryo ve Seslendirme Hattı (`studio`):** Türkçe fonetik kurallarına uygun yerel ses motoru (piper/edge-tts) ile doğal seslendirme yapar.
3. **FLUX Gap-Fill Teknolojisi:** Kullanıcının kendi görselleri eksik kaldığında, senaryodaki boşlukları yerel FLUX AI modeliyle anlamsal olarak tamamlar.
4. **Altyazı ve Dinamik Vurgular:** Konuşmacının ritmine göre kelime kelime senkronize SRT/VTT altyazıları üretir ve videoya gömer.
5. **Zero-Upload Quick Tools:** 
   - 30 dakikalık bir videodan tek tıkla ses ayırma (WAV).
   - Video boyutunu kalite kaybetmeden %70 küçülten yerel H.264/H.265 sıkıştırma.
   - Saniyeler içinde optimize GIF üretimi.

---

## 5. Safe Core Güvenlik Sistemi

Mergen OS, kullanıcı güvenliğini tavizsiz korumak için tasarlanmıştır:

* **Model Policy & Maskeleme:** Kredi kartı, TC kimlik, API anahtarı veya parola benzeri hassas desenler algılandığında dil modeline gitmeden önce `***` şeklinde maskelenir.
* **Secret Scanner:** Kod veya log yazılırken özel anahtarların (`.env`, `key.pem`) diske açık düşmesini engeller.
* **Karantina Havuzu (`quarantine_list`):** Şüpheli dosyalar asla doğrudan çalıştırılmaz, izole karantina dizininde bekletilir.
* **Geri Alınabilir Eylem Günlüğü (Receipt Journal):** Mergen'in yazdığı her dosya önceki haliyle birlikte saklanır (`files.change`); tek tıkla `undo_last` ile eski haline döner.
* **Sıfır Video / Sıfır Ekran Kaydı:** Zaman tüneli diski asla doldurmaz; sadece pencere başlıkları, zaman damgaları ve dosya hash'leri tutulur.

---

## 6. HUD ve Görünümler

Mergen OS, modern cyberpunk cam estetiğine sahip hafif ve hızlı bir yerel HUD sunar:

* **Ana Panel (`/`):** Sistem durumu, donanım kaynakları, aktif görevler ve hızlı sohbet.
* **Zaman Tüneli (`/timeline`):** Günün hareketlerinin kartlar halinde aktığı, dosya diff'lerinin ve "Rollback" butonlarının yer aldığı görsel akış.
* **Toplantı Eşlikçisi (`/meeting`):** Canlı ses transkripsiyonu, yakalanan To-Do listesi ve anlık fısıldama ipucu kartları.
* **Hesaplar & Şifre Kasası (`/accounts`):** Parola sızıntı denetimi, AES-256-GCM yerel şifreli kasa kilidi ve form otomatik doldurma yetkilendirmesi.
* **Öneriler (`/suggestions`):** Kullanıcının alışkanlıklarına göre dil modelsiz üretilen akıllı "sıradaki adım" kartları.
* **Nixy Çentiği (Ambient Notch):** Ekranın üst kısmında yer alan, kopyalanan panoya göre akıllı haplar sunan ambient yardımcı.

---

## 7. Geliştirici Modülleri & Otomasyon

* **Mergen Code:** VS Code veya tarayıcı üzerinden çalışan yerel kodlama ve proje geliştirme ortamı.
* **PTY Terminal:** Windows Pseudo-Console (conpty) tabanlı izole yerel terminal erişimi.
* **Sabit Adımlı Workflow Motoru (`flows.js`):** Model kararsızlıklarını ortadan kaldıran, adımları ve girdileri önceden kullanıcı onayından geçmiş (`flow_enable`) deterministik iş akışları.
* **Hayalet Makro Kaydedici (`macro-recorder.js`):** Kullanıcının fare ve klavye eylemlerini dinleyip güvenli akışlara çeviren makro motoru.

---

## 8. Yeni Eklenen 5 UX Yeteneği & Yerel Kasa

Bu sürümle birlikte Mergen OS'e 5 devrimsel kullanıcı deneyimi yeteneği ve harici CLI gerektirmeyen yerel şifreli kasa kazandırılmıştır:

### 1. UX-1: Akıllı Pano (Smart Clipboard & Nixy Action Pills)
* `hud-quick-calc.js` içindeki pano algılayıcısı Nixy çentiğine bağlanmıştır.
* Kopyalanan metin YouTube linki, GitHub deposu, hata mesajı veya URL olduğunda, ekranda 4 saniye boyunca küçük aksiyon hapları ("Özetle", "Analiz Et") belirir.

### 2. UX-2: Sessiz Görüşme & Toplantı Eşlikçisi (Silent Meeting Companion)
* Zoom, Google Meet veya Discord görüşmelerinde arka planda çalışır.
* Yerel mikser üzerinden Faster-Whisper ile 16kHz WAV transkripsiyonu yapar.
* "Haftaya hazırlayalım", "Ben bakarım" gibi ifadelerden otomatik To-Do çıkarır ve tek tıkla Mergen yapılacaklar listesine ekler.
* Fiyat, deadline veya bütçe soruları geçtiğinde ekrana anlık fısıldama öneri kartları düşürür.

### 3. UX-3: "Masamı Topla" (Desk & Downloads Organizer)
* `digital-declutter.js` motoru hem Desktop hem Downloads klasörlerini tarar.
* Belgeler, Görseller, Kod Dosyaları (js, ts, py, sql vb.), Kurulumlar ve Arşivler kategorilerine ayırır.
* HUD üzerinde taşınacak dosyaların görsel diff/önizleme tablosunu sunar; kullanıcı onayladığında güvenle taşır.

### 4. UX-4: "Beni İzle ve Öğren" Hayalet Makro (Ghost Macro)
* AutoCAD, Photoshop, VS Code veya Windows pencerelerinde eylemleri izler.
* Pencere geçişleri, klavye kısayolları (`Ctrl+J`, `Ctrl+T`) ve UIA element adlarını sıralı kaydeder.
* Şifre ve PIN girişlerini otomatik olarak süzer (`SENSITIVE_INPUT_IGNORED`).
* Durdurulduğunda doğrudan `flows.js` uyumlu, tek tıkla onaylanıp çalıştırılabilen bir akışa derler.

### 5. UX-5: Zaman Tüneli & Görsel Geri Alma (Timeline & Rollback)
* `ops.timeline()` verisini interaktif bir zaman akışına dönüştürür.
* Gün içinde hangi projede kaç dakika çalışıldığını, hangi Mergen araçlarının çalıştığını gösterir.
* Geri alınabilir eylemlerin yanındaki "Rollback" butonuyla dosyaları anında eski haline döndürür.

### 6. Bitwarden Benzeri Yerel Şifreli Kasa (Mergen Local Vault)
* 1Password veya Bitwarden CLI kurulu olmasa dahi çalışır.
* Kullanıcının belirlediği Ana Parola ile **scrypt PBKDF + AES-256-GCM** şifreli yerel dosya (`data/vault.enc`) oluşturur.
* 15 dakika hareketsizlikte bellekteki anahtarı temizleyerek kendini kilitler.
* Tarayıcı form doldurmada (K4 istisnası) şifreyi modele göstermeden Playwright üzerinden ilgili web alanına enjekte eder.

---

## 9. Gelecek Vizyonu ve Açık Kaynak İnovasyonları

Mergen OS mimarisine önümüzdeki süreçte eklenebilecek en değerli açık kaynak inovasyonları:

1. **Florence-2 & Moondream2 (HuggingFace):** Yerel CPU'da dahi 200ms'de koşan 0.5B-1.6B görsel anlama modelleri; AutoCAD çizimlerini ve ekran tasarımlarını anında analiz eder.
2. **KeePassXC-CLI / rbw (Rust):** Sıfır bağımlılıkla yerel kasa yönetimini genişleten tek ikili (binary) çözümler.
3. **Surya / GOT-OCR2 (HuggingFace):** Taranmış PDF ve teknik tabloları doğrudan yapılandırılmış JSON'a dönüştüren çok dilli yerel OCR.
4. **ShowUI / OS-Atlas (GitHub):** Masaüstü arayüzlerini anlama ve otonom gezinme konusunda yeni nesil agentic GUI temelleri.
5. **Canlı Hata Radarı (Live Error Sentinel):** Terminal veya VS Code'da derleme hatası çıktığı anda Nixy çentiğinde otomatik çözüm sunan arka plan nöbetçisi.
