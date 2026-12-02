# MERGEN OS · Android Mobil Uygulama ve Entegrasyon Kılavuzu

Mergen OS mobil komuta merkezi (`/m.html`), Android ve iOS platformlarıyla %100 uyumlu, cyberpunk cam neon tasarım dilini taşıyan modern bir arayüze sahiptir.

Bu kılavuz, Mergen OS'in bir Android uygulaması (APK / AAB) olarak nasıl derlenebileceğini, telefonunuza nasıl yüklenebileceğini ve yerel bildirim/mikrofon izinlerinin nasıl yapılandırılacağını açıklar.

---

## 1. Yöntem 1: PWA Olarak Anında Yükleme (Sıfır Kurulum, Önerilen)

Mergen OS, `/m.webmanifest` ve `sw.js` (Service Worker) içerdiği için Android cihazlarda doğrudan yerel bir uygulama gibi yüklenebilir:

1. Telefonunuzun tarayıcısında (Chrome, Brave veya Edge) Mergen adresini açın:
   - Yerel ağ veya Tailscale IP'niz: `http://<bilgisayar-ip>:3000/m.html` veya `https://...`
2. Tarayıcı menüsünü (sağ üstteki **⋮** simgesi) açın.
3. **"Uygulamayı Yükle"** veya **"Ana Ekrana Ekle"** seçeneğine dokunun.
4. Mergen logosu telefonunuzun ana ekranına ve uygulama çekmecesine bağımsız bir uygulama olarak yerleşir; adres çubuğu olmadan tam ekran cyberpunk modunda açılır.

---

## 2. Yöntem 2: Google Bubblewrap (TWA) ile Gerçek Android APK Üretimi

Google'ın resmi **Trusted Web Activity (TWA)** standardı, web uygulamasını doğrudan bağımsız bir Android APK / AAB paketine dönüştürür.

### Ön Gereksinimler
- Node.js (v18+)
- Java JDK 17+
- Android SDK (Android Studio kurulu ise otomatik gelir)

### Adım Adım APK Oluşturma:

```bash
# 1. Bubblewrap CLI aracını global yükleyin
npm install -g @bubblewrap/cli

# 2. Mergen mobil manifestinden proje oluşturun
bubblewrap init --manifest="http://127.0.0.1:3000/m.webmanifest"

# Size sorulacak parametreler:
# - Application Name: Mergen OS Mobile
# - Package Name: com.mergen.os.mobile
# - Display mode: standalone (veya fullscreen)
# - Orientation: portrait
# - Status Bar Color: #030508
# - Splash Screen: #030508

# 3. İmzalı APK veya Release derlemesi oluşturun
bubblewrap build
```

Derleme tamamlandığında dizinde `app-release-signed.apk` dosyası oluşur. Bu dosyayı telefonunuza USB kablosu veya yerel ağ üzerinden gönderip tek tıkla kurabilirsiniz.

---

## 3. Yöntem 3: Capacitor ile Tam Yerel Hibrit Uygulama

Arka plan ses dinleme, Bluetooth donanım eşleşmesi ve doğrudan yerel dosya erişimi gerekiyorsa Capacitor entegrasyonu kullanılır:

```bash
# Mergen kök dizininde:
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "Mergen OS" com.mergen.os.mobile --web-dir apps/hud

# Android platformunu ekleyin
npx cap add android

# Android Studio'da açıp APK derleyin
npx cap open android
```

---

## 4. Mobil Güvenlik ve Eşleşme (Tailscale / Token)

Telefonunuz ile masaüstü Mergen OS arasındaki bağlantıyı güvenceye almak için:
1. **Tailscale:** Mergen masaüstü ve Android telefonunuz aynı Tailscale tailnet ağında olduğunda, hiçbir port açmaya gerek kalmadan güvenli uçtan uca şifreli iletişim sağlanır (`http://mergen-pc:3000/m.html`).
2. **Güvenilir Cihaz Listesi:** Eşleşme yapıldıktan sonra cihaz ID'si sistemin güvenilen cihazlar listesine kaydedilir; böylece her defasında doğrulama kodu girmeye gerek kalmaz (10 cihaza kadar desteklenir).
