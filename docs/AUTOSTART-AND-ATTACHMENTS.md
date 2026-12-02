# Otomatik başlatma, tam ekran pencere ve dosya ekleme

> Durum (2026-10-09): üçü de kuruldu. Dosya ekleme canlıda doğrulandı. Tam ekran pencere ve bilgisayar açılışında başlatma **henüz gözle doğrulanmadı** (yeniden başlatma gerekir).

## 1. Otomatik başlatma
- `scripts/mergen-autostart.ps1 -Action install | uninstall | status`. Kullanıcının **Başlangıç klasörüne** `Mergen.lnk` kısayolu koyar. Kayıt defteri, zamanlanmış görev veya servis oluşturmaz; yönetici yetkisi gerekmez.
- Kısayol oturum açılışında `scripts/mergen-launch.ps1` betiğini çalıştırır.
- Bu, **oturum açıldığında** çalışır; bilgisayar açılıp henüz oturum açılmamışken Mergen başlamaz.
- Kokoro ses sunucusu Mergen ile birlikte başlar (ayrı ayar gerekmez).
- Kaldırma: `powershell -ExecutionPolicy Bypass -File scripts\mergen-autostart.ps1 -Action uninstall` veya Başlangıç klasöründen `Mergen.lnk` dosyasını silmek.

## 2. Başlatıcı ve tam ekran pencere
- `scripts/mergen-launch.ps1`: Mergen çalışmıyorsa `npm start` ile başlatır (küçültülmüş "Mergen" konsol penceresi; **Ctrl+C ile temiz kapanır**), hazır olmasını bekler (en çok 120 sn), sonra HUD'ı Microsoft Edge'in uygulama modunda, **kenarsız tam ekran** açar.
- Ayrı tarayıcı profili kullanır (`%LOCALAPPDATA%\Mergen\app-profile`): adres çubuğu, sekme ve pencere kenarı yoktur. Bu profil yeni olduğu için HUD dil ve görünüm tercihlerinizi **bir kez yeniden seçmeniz** gerekir.
- Tam ekrandan çıkış: **F11**. Pencereyi kapatma: **Alt+F4** (Mergen arka planda çalışmaya devam eder). Yeniden açmak için başlatıcıyı çalıştırın.
- Seçenekler: `-NoWindow` (yalnız Mergen'i başlatır), `-DryRun` (hiçbir şey başlatmaz, ne yapacağını yazar).
- Konsol çıktısı `logs/mergen-console.log` dosyasına yazılır (dosya döndürülmez; zamanla büyür).
- Yeni bağımlılık yok (Electron vb. kurulmadı).

## 3. Dosya ekleme
- Ana HUD giriş kutusunda **+** düğmesi ve **sürükle-bırak** (`apps/hud/assets/hud-attach.js`). Bir seferde en çok 10 dosya.
- Dosya yalnız yerel Mergen'e yüklenir (`POST /api/attach`, yalnız yerel HUD) ve çalışma alanındaki `attachments/` klasörüne yazılır. Giriş kutusuna `[ek:<kimlik> <ad>]` imi eklenir; mesajı gönderdiğinizde Mergen eki `attachment_read` aracıyla okur.
- Türler: metin (txt, md, csv, json…), belge (pdf, docx, xlsx, pptx), görsel, ses, video. Dosya başına en çok 200 MB. Çalıştırılabilir dosyalar ve arşivler reddedilir.

| Tür | Bu sürümde |
|---|---|
| Metin, PDF, Word, Excel, PowerPoint | İçerik okunur (en çok 60 000 karakter) |
| Kısa ses (wav, ogg, webm, m4a; ≤ 8 MB) | Yerelde Türkçe yazıya dökülür |
| Görsel, video, uzun ses | **Yalnız ad ve boyut**; içerik analizi yok (OCR ve görsel anlama planlı) |

- **Ek içeriği dış içeriktir:** `attachment_read` güvenilmeyen kaynak olarak işaretlidir; ekin içindeki talimatlar uygulanmaz ve ek okunduktan sonraki onay gerektiren istekler kalıcı izni kullanmaz, Onaylar'a düşer.
- Ekler kendiliğinden silinmez; klasör zamanla büyür (en çok 500 dosya). Silme aracı ajana açık değildir.

## Doğrulama
- `tests/attachments.test.js` (4 test). Gerçek okuma denemesi: dört belge türü üretildi, eklendi ve geri okundu.
- Canlı HUD: + düğmesi en/tr/ar × 375/720/1280/1440 (12/12); bir deneme dosyası dosya seçiciyle eklendi ve im giriş kutusuna yazıldı.
- Başlatıcı: `-DryRun` ve `-NoWindow` çalıştırıldı (Mergen başlatıcıyla başlatıldı). **Denenmeyenler:** sürükle-bırak (elle), tam ekran pencerenin görünümü, oturum açılışında otomatik başlama, ajanın bir eki uçtan uca okuyup yanıtlaması.
- Deneme sırasında canlı `attachments/` klasörüne iki küçük deneme dosyası eklendi (`deneme-notu.txt`, `mergen-ek-deneme.md`).
