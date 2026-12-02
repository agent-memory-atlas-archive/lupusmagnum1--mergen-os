# YouTube yukleme izni (Google Cloud OAuth)
Hedef: YOUTUBE_CLIENT_ID ve YOUTUBE_CLIENT_SECRET (Masaustu uygulama OAuth istemcisi). Refresh token daha sonra Mergen'in izin akisiyla alinir.
1. browser_open https://console.cloud.google.com/projectcreate . Giris yoksa ask_user ile Google girisini kullaniciya birak.
2. Proje adi "mergen-os" ile proje olustur; olusmasini bekle ve projeyi sec.
3. browser_open https://console.cloud.google.com/apis/library/youtube.googleapis.com → "Etkinleştir / Enable".
4. browser_open https://console.cloud.google.com/auth/overview → uygulama adi "Mergen OS", destek e-postasi kullanicinin e-postasi, kitle "External", iletisim e-postasi. Kaydet.
5. "Audience / Kitle" bolumunde "Test users" kismina kullanicinin Gmail adresini ekle (uygulama test modunda kalir, dogrulama gerekmez).
6. browser_open https://console.cloud.google.com/auth/clients/create → tur "Desktop app / Masaüstü uygulaması", ad "Mergen Desktop" → Olustur.
7. Acilan pencerede Client ID ogesini YOUTUBE_CLIENT_ID, Client secret ogesini YOUTUBE_CLIENT_SECRET olarak browser_capture_secret ile kaydet.
8. Kullaniciya bildir: "YouTube izni icin istemci hazir. Kanal baglama adimi API asamasinda yapilacak."

## Kanal baglama (istemci olustuktan sonra)
9. Kullaniciya ayni Google hesabinin test kullanicisi oldugunu teyit ettir.
10. youtube_connect aracini cagir; izin sayfasi bilgisayarda acilir. Kullanici hesap secer ve izin verir (ask_user). "Google bu uygulamayi dogrulamadi" uyarisinda Gelismis > Mergen OS'a git (guvenli degil) > Devam.
11. Basari sayfasinda "YouTube kanali baglandi" yazar. youtube_stats ile dogrula.
