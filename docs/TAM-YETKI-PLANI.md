# Tam yetki planı (2026-10-16) — KARARA BAĞLANDI

> Durum: **kabul edildi (2026-10-16).** §4'teki beş sorunun hepsinde önerilen seçenek seçildi; program kurma/kaldırma ve hazır sistem komutları eklendi; `CLAUDE.md` §3 ve `SESSION-HANDOFF.md` §1 güncellendi. Uygulama §3'teki sırayla, her adım ayrı commit.
> Amaç: Mergen'in bilgisayarı gerçekten kullanabilmesi (uygulamaları görmek, açmak, içinde iş yapmak, dosyalarla çalışmak), insan müdahalesini en aza indirmek; güvenlik düzlemini (kill switch, kanıt, denetim, injection kalkanı, gizli değer koruması, buluta veri onayı) **gevşetmeden**.

## 1. Bugünkü tıkanıklıklar (ölçüldü)

| # | Sorun | Neden | Kanıt |
|---|---|---|---|
| 1 | "Claude'u aç" → "yüklü değil" | `app_open` 11 programlık sabit liste; Claude masaüstü Store (MSIX) paketi, Başlat menüsü klasöründe kısayolu yok | `services/operator/daily-tools.js:89`; `%LOCALAPPDATA%\Packages\Claude_…` var |
| 2 | Mergen ekranı yalnız bulutla "görüyor" | `screen_look` ekranı Gemini'ye gönderir, her seferinde onay ister | `tools.js:236` |
| 3 | Uygulama içinde iş yapamıyor | `desktop_click/type` koordinatla çalışır, `IRREVERSIBLE` listesinde olduğu için kalıcı izin alamaz → her tık onay | `standing-approvals.js` `IRREVERSIBLE` |
| 4 | Dosya okuma dar | `file_read` yalnız çalışma alanı; `file_find` yalnız Masaüstü/Belgeler/İndirilenler (+H:) | `tools.js:184`, `daily-tools.js` |
| 5 | Dosya yazma her seferinde onay | `file_write` `EXACT_BOUND` | `standing-approvals.js` |
| 6 | Program kurma/kaldırma yok | araç yok | — |

## 2. İlke: yetki katmanları (her araç tam bir katmanda)

| Katman | Ne demek | Örnek |
|---|---|---|
| **K0 Serbest** | Onaysız, kanıt + denetim kaydıyla | uygulama listesi, uygulama açma/öne alma, pencere listesi, çalışan programlar, yerel ekran okuma (OCR + arayüz ağacı), dosya arama ve okuma (yasak liste dışı), medya |
| **K1 Oturum izni** | Tek onayla **süreli** (ör. 30 dk) ve **uygulamaya bağlı** serbest çalışma; ekranda görünür gösterge; Esc×3 / kill switch anında keser | bir uygulamanın içinde tıklama, yazma, menü gezme |
| **K2 Kalıcı izin** | Kullanıcı bir kez "hep izin ver" der, günlük tavan, her an geri alınır | yedekli dosya yazma/taşıma/kopyalama (tek adımda geri alınır), programı kapatma |
| **K3 Birebir onay** | Her seferinde ayrı onay | program kurma/kaldırma (winget), sistem ayarı, dosyayı Geri Dönüşüm Kutusu'na atma, serbest PowerShell, mesaj/e-posta gönderme, satın alma |
| **K4 Asla** | Kullanıcı istese de yapılmaz | parola/kart/kimlik yazma, antivirüs/güvenlik duvarı kapatma, Funnel, kalıcı silme (Çöp boşaltma), canlı trade, kill switch'i atlatma, güvenlik çekirdeğini değiştirme |

**Değişmeyen korumalar:** kill switch her katmanın üstünde; dış içerik okunduktan sonra (web, e-posta, ekrandaki metin) etkili adım bir üst katmana yükselir; ekran görüntüsü/dosya içeriği buluta yalnız onayla gider; gizli değer içeren dosyalar (aşağıda) hiç okunmaz; her eylem kanıt ve "tek adımda geri al" kaydı üretir.

**Netleştirme (2026-10-16, 2. adım):** ekran **görüntüsü** bilgisayardan çıkmaz (buluta görüntü yalnız `screen_look` ile ve onayla). Ekrandan ya da dosyadan **okunan metin** ise sohbet modeline araç sonucu olarak gider (seçili model bulutsa buluta): önce gizli değer redaksiyonu, dış içerik işareti (talimat uygulanmaz) ve "dışarı çıkan veri" sayacı. Ekran yardımcısının 2026-10-11'den beri uyguladığı kural budur. Hassas içerik yalnız yerel modele gitsin isteniyorsa yerel mod (`localOnly`) açılır.

## 3. Yapılacak işler (öneri sırası)

1. **BİTTİ (2026-10-16).** **Uygulama dizini (K0).** Başlat menüsü kısayolları + Store uygulamaları (`shell:AppsFolder`; yeni paket gerekmez, uyandırma ortamındaki `comtypes` yeter). Açılışta ve günde bir kez yenilenir. `app_open` her kurulu uygulamayı adıyla açar ("Claude", "Docker", "Stremio"…); bulanık eşleşme, birden çok aday çıkarsa sorar. Sabit liste kısayol olarak kalır. Ek araçlar: `app_list`, `window_list`, `window_focus`, `app_close` (nazik kapatma K0, zorla kapatma K2).
2. **BİTTİ (2026-10-16).** **Yerel ekran anlama (K0).** Windows UI Automation arayüz ağacı (`comtypes`, yeni paket yok) + yerel OCR (RapidOCR, kurulu). Mergen ekranı **buluta göndermeden** okur: hangi pencere açık, hangi düğmeler var, metin ne. `screen_look` (bulut) isteğe bağlı kalır.
3. **BİTTİ (2026-10-16).** **Öğe adıyla eylem (K1).** `ui_click("Yeni sohbet")`, `ui_type(alan, metin)`, `ui_menu("Dosya > Kaydet")`: koordinat yerine arayüz ağacındaki öğe. Oturum izni: "Claude'da 30 dk serbest çalış" → tek onay, yalnız o uygulamanın pencerelerinde. "Gönder/Satın al/Sil/Yayınla/Öde" adlı öğeler oturum içinde de birebir onaya düşer (ad listesi on iki dilde).
4. **BİTTİ (2026-10-16).** **Geniş dosya erişimi.** Okuma (K0): kullanıcı klasörü + seçilen sürücüler. **Yasak liste:** `.ssh`, `.gnupg`, tarayıcı profilleri, parola yöneticileri, `.env*`, `*.pem/*.key/*.pfx`, `vault/`, `AppData\…\Credentials`, Windows sistem klasörleri, Mergen'in kendi `data/` ve `backups/` klasörleri. Yazma/taşıma/kopyalama/yeniden adlandırma (K2): her yazmadan önce yedek, "tek adımda geri al". Silme (K3): yalnız Geri Dönüşüm Kutusu'na.
5. **BİTTİ (2026-10-16).** **Program kurma/kaldırma (K3).** Ek karar (aynı gün): sözleşme kabulü her seferinde onayla (`program_agreements_accept`, kurulum onayı, uygulama içi Kabul/Evet düğmeleri); yönetici izni (UAC) penceresine tıklanamaz, önce kullanıcı kapsamında kurulur, gerekirse HUD "Evet'e basın" der. `winget` ile; onay kartında paket adı, yayıncı, kaynak, boyut. Yalnız `winget` kaynağı; rastgele indirme yok.
6. **BİTTİ (2026-10-16).** **Komut çalıştırma.** Salt-okunur hazır komutlar K0 (çalışan süreçler, disk, ağ durumu, kurulu programlar). Serbest PowerShell K3 kalır; onay kartı komutu ve ne yapacağını düz Türkçe açıklar.
7. **BİTTİ (2026-10-16).** **Planlı işler (workflow).** Bugünkü kural (bilgisayar/tarayıcı eylemi birebir onay) korunur; yalnız K0 okuma ve uygulama açma serbest olur.
8. **BİTTİ (2026-10-16).** **Görünür kontrol.** K1 oturumu sürerken ekran yardımcısının orb'u kehribar + kalan süre; Esc'e üç kez basmak ya da kill switch oturumu anında bitirir. Oturum sonunda kısa makbuz ("şunlara tıkladım, şunları yazdım").

Tahmini iş: 1–2 bir oturum; 3 ve 8 bir oturum; 4–7 bir oturum. Her adım ayrı commit, testli; canlı deneme yeniden başlatma ister.

## 4. Kararınız gereken noktalar

1. Uygulama içinde tıklama/yazma için **oturum izni (K1)** modeli kabul mü? (Alternatif: kalıcı izin ya da bugünkü gibi her tık onaylı.)
2. Dosya erişimi: **okuma geniş (yasak liste dışı), yazma yedekli kalıcı izinle** kabul mü?
3. Planlı işlerde **uygulama açma ve yerel okuma serbest**, tıklama/yazma onaylı kalsın mı?
4. Program kurma/kaldırma (`winget`, her seferinde onaylı) eklensin mi?
5. Bu kararlar `CLAUDE.md` §3'teki "Windows ayarı / program" maddelerini değiştirir; §3 buna göre yeniden yazılsın mı?

## 5. Genişletme (kullanıcı kararı 2026-10-20: "izin sayısını azalt, yetkiyi genişlet")

| Katman | Değişiklik | Değişmeyen |
|---|---|---|
| K0 | Medya oynatıcılar ve Fotoğraflar'da tıklama, arama kutusuna yazma; Dosya Gezgini'nde gezinme (adres/arama kutusu) | Dosya işlemi adlı öğeler (yeniden adlandır, kes, yapıştır, taşı, yönetici olarak çalıştır…), tehlikeli öğeler, parola alanı onaylı |
| K1 | Oturum 30/60/120 dk; kullanıcının yerel HUD'dan eklediği **güvenilir uygulamalarda** oturum hep açık gibi | Tarayıcı, komut satırı, kod editörü, Dosya Gezgini, sistem ve parola araçları listeye eklenemez; Enter, tehlikeli öğe, parola alanı onaylı; planlı kanalda insan onayı |
| K2 | `self_improve` (kum havuzu) ve paper/demo trade ayarları kalıcı izne açık; dış içerikten sonra yerel çıktı araçları kalıcı izinle çalışır | `self_merge`, `skill_approve`, ağ kullanan araçlar, gönderme ve silme |
| Plan onayı | Çok adımlı iş tek kartta bir kez onaylanır (`plan_run`) | Plana yalnız K0/K2'ye açık adımlar girer; her adım çalıştırmada yeniden denetlenir |
| K3 | Kullanıcının **güvenilir winget paketleri** onaysız, yalnız kullanıcı kapsamında kurulur | Makine kapsamı, kaldırma, sözleşme kabulü birebir onaylı; UAC'ye tıklanmaz |
| K4 | — | Aynı |

Ayrıca: aynı geri alınabilir işi 14 günde 3 kez onaylayınca Mergen bir kez "kalıcı izne çevireyim mi?" önerir (izni yine kullanıcı verir). Ayrıntı ve dosyalar: `docs/IMPLEMENTATION-STATUS.md` 2026-10-20.
