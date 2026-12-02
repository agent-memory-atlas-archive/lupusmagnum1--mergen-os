# Mergen OS — Bilinen Sınırlamalar

## Etkinleştirme

- Çalışan Mergen süreci eski kodla çalışıyor. Master direktif fazları (Safe Core'dan Privacy'ye kadar) **yeniden başlatmadan sonra** etkin olur. Yeniden başlatma kullanıcı onayı gerektirir.
- Yeni tablolar canlı DB'de henüz yok; ilk açılışta `CREATE TABLE IF NOT EXISTS` ile oluşur.
- Aktif namespace değişimi Contextual Mind için yeniden başlatmadan sonra geçerli olur.

## Bağlantılar ve dış servisler

- Composio oturumu küçük bir araç allowlist'iyle açılır (Notion 4, GitHub 7, Slack 4; en fazla 20; `services/integrations.js` `COMPOSIO_ALLOWLIST`). Araç adları Composio katalog adlarıdır ama canlı katalogla henüz doğrulanmadı. Katalogda olmayan bir ad varsa oturum reddedilir ve modül `degraded` görünür; Mergen çalışmaya devam eder. Genişletmek için allowlist'e açıkça ekleme gerekir.
- Google (workspace-mcp), YouTube, Instagram, Telegram ve Slack köprüsü için hesap doğrulama sinyali yok; bu servisler araçları yüklü olsa da en fazla `available` ("hesap bağlantısı doğrulanmadı") görünür.
- Gerçek OAuth yapılmadı. Composio araç adlarının fiil tablosuyla eşleşmesi gerçek hesapla doğrulanmadı; eşleşmeyen araçlar engellenir.
- `npm audit` çalıştırılmaz (ağ gerektirir). Bağımlılık görünümü yalnızca yerel `node_modules` ile `package.json`/lockfile uyumunu gösterir.
- `web-push` ve `@slack/bolt` paketleri eksik; ilgili özellikler devre dışı kalır.
- Gelir: yalnızca Gumroad ürün satışları "confirmed"dır. Diğerleri "pending" (kullanıcı girişi) veya "estimated" (etiketli tahmin) olarak gösterilir.
- LLM maliyetleri liste fiyatı tahminidir.

## Skill platformu

- Mod yükseltme Release Gate sonucuna bağlıdır. Release Gate'in injection testi heuristiktir (metin analizi + zararlı girdiyle dry-run); kapsamlı bir güvenlik denetimi değildir.
- Statik kaynak analizi regex tabanlıdır; kasıtlı gizlenmiş kodu yakalamayabilir. Skill'ler yalnızca repoya elle eklenir. Derleyici çalışan kod üretmez.
- Shadow gözlemcisi yalnızca mevcut kayıtları (proofs, trust_ledger, workflow sağlığı) okur. Gerçek zamanlı ekran veya uygulama gözlemi yapmaz.
- Trust Ledger maliyeti skill düzeyinde 0 kaydeder (skill'ler doğrudan LLM çağırmaz).
- Eski `services/skill-registry.js` ve `skill-generator.js` bağlı değildir ve kullanılmaz.

## Gizlilik ve ürünleştirme

- Sürüm manifestleri yalnızca tanımdır; lisans, ödeme ve abonelik bağlı değildir ve kilit yoktur.
- Çevrimdışı ertelenen işler otomatik yeniden denenmez. Kullanıcı yeniden istemelidir.
- Export yalnızca hafıza ve mesajları kapsar. Diğer tablolar için mevcut Gelir & Operasyon exportu kullanılır.

## HUD vNext

- RAM toplamı (GB) donanım olayında yayınlanmıyor; HUD yalnızca yüzde gösterir. GPU yalnızca `nvidia-smi` varsa raporlanır.
- Tarayıcı bildirimleri yalnızca HUD sekmesi açıkken çalışır (Notification API; service worker/push sağlayıcısı yok).
- Developer View manueldir: canlı "kod yazılıyor" sinyali yoktur; yalnızca repo durumu (dal, değişen dosya sayısı, test raporu, secret taraması, son commit başlığı) gösterilir.
- Çeviriler HUD arayüz metinlerini kapsar; sohbet içeriği, ajan yanıtları ve alt sayfalar (iframe sayfaları) çevrilmez. Mobil HUD'nin kaynak metinleri Türkçedir.
- 1020 px altı (ve %200 yakınlaştırma) tablet düzeninde sayfa kayar; alt komut çubuğu sabittir.

## İçerik ve PC Use

- Uzun video seslendirmesi yalnızca İngilizce. Türkçe senaryo yazılabilir ama render edilemez.
- TikTok ve X entegrasyonu yok (yalnızca taslak). Instagram yalnızca yanıt/DM taslağı + onay.
- PC Use diff önizlemesi basittir. Uygulanan içerik tam dosyadır ve yedek alınır.
- Masaüstü kontrolü uygulama bazlı sandbox değildir: etkin masaüstü oturumunu kullanır. Son gözlenen pencere/işlem kimliği eylemden hemen önce doğrulanır; bu odak yarışı ve OS düzeyinde izolasyon riskini tamamen ortadan kaldırmaz.
- Genel koordinat tabanlı masaüstü girdilerinin düşük riskte olduğunu güvenilir biçimde sınıflandıramadığımız için her girdi ayrı onay ister. Ekranın bulut modele gönderilmesi de her seferinde ayrı onaylıdır.
- Seçilen klasörler kanonik yollarla sınırlandırılır; symlink/reparse-point ile kapsam dışına çıkış reddedilir. Dosya yazma izni silme izni vermez.
- Tarayıcı Mergen'e özel kalıcı bir Chrome/Edge profili kullanır; kişisel tarayıcı profiline bağlanmaz. Bu profildeki giriş oturumları/cookie'ler yerel Mergen veri alanında uygulama kapanınca da kalır; HUD'de profili sıfırlama düğmesi henüz yoktur. Public host adlarının DNS çözümü uygulama katmanında private IP'lere karşı yalıtılmadığından DNS rebinding koruması tam değildir. Dış web istekleri, sayfa yönlendirmeleri ve içerik yine güvenilmeyen kabul edilir.

## Git

- Remote tanımlı değil; push yapılmadı.
- Eski bir commit'te lisans anahtarı bulunuyor. Geçmiş yeniden yazma ayrı onay gerektirir; önerilen yol anahtarı sağlayıcıda yenilemektir.

## Test edilemeyen alanlar

Gerçek OAuth, dış API'ler, mesaj gönderme, yayın, upload, trade, ödeme, sistem değişiklikleri ve Windows komut yürütmesi test edilmez. Testler geçici DB ve sahte `fetch` kullanır.
