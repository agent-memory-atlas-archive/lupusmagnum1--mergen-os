# Görsel üretimi ve düzenleme (B11 / B12)

> Durum (2026-10-10): kodda. Canlıda Mergen **yeniden başlatılınca** sohbetten kullanılabilir. Üretim, düzenleme, arka plan silme ve metin okuma geçici klasörde gerçek olarak denendi ("Doğrulama" bölümü); canlı Mergen üzerinden henüz denenmedi.

## Ne yapar
Sohbetten üç iş istenebilir. Üretim ve düzenleme dosya yazdığı için onayınıza gelir (isterseniz `/permissions` sayfasından kalıcı izin verebilirsiniz); metin okuma salt-okunurdur ve onay istemez.

| Araç | Ne yapar | Hız |
|---|---|---|
| `image_generate` | Yerel yapay zeka modeliyle (FLUX) görsel üretir | Yavaş: görsel başına birkaç dakika |
| `image_edit` | Çalışma alanındaki bir görseli düzenler | Saniyeler; arka plan silme 40–60 saniye |
| `image_read_text` | Görseldeki metni okur (OCR) | 2–3 saniye |

Örnek istekler: "Mergen AI için masada klasör düzenleyen bir robot görseli üret", "bu görseli 4:5 kırp, altına 'Automate the boring parts' yaz, köşeye Mergen AI filigranı ekle ve JPG kaydet".

## Üretim
- İstem İngilizce sahne tarifidir (en çok 300 karakter). Stil: `ai`, `crypto`, `mergen`, `explains` (marka görsel dili). Biçim: kare, dikey, yatay, hikâye.
- Model görselin içine yazı üretmez; yazı için ardından düzenleme kullanılır.
- Ağa çıkmaz. Yerel dil modelini durdurmaz; 4 GB ekran kartında bu yüzden yavaştır.
- Üretilen görselin yanına bir kayıt dosyası yazılır ve görsel "yapay zeka üretimi" olarak işaretlenir.

## Düzenleme
Sırayla uygulanan işlemler (en çok 8):
- **Kırpma:** hazır oran (1:1, 4:5, 9:16, 16:9, 3:2; ortadan) veya piksel kutusu.
- **Yeniden boyutlandırma:** genişlik ve/veya yükseklik; oran korunur.
- **Metin:** üstte, ortada veya altta; okunaklı olması için arkasına yarı saydam bant konur.
- **Filigran:** sağ alt köşede yarı saydam kısa metin.
- **Biçim dönüştürme:** PNG, JPG veya WebP.
- **Arka plan silme:** konuyu ayırır, arka planı saydam yapar. Çıktı PNG veya WebP olmalıdır (JPG saydamlık tutmaz). Model bir kez indirildi; artık yerel çalışır.

## Düzenleme stüdyosu (image-tools/2, 2026-10-10)

Yeni model indirilmeden eklendi.

| İş | Araç ve işlem | Nasıl çalışır | Sınırı |
|---|---|---|---|
| Nesne, yazı, leke silme | `image_edit` → `{op:"remove_object",x,y,w,h}` | Bölgeyi çevresindeki piksellerden doldurur (OpenCV) | Üretken değil; düz veya yumuşak zeminde iyi, karmaşık zeminde iz bırakır. Bölge görselin %35'ini geçemez, en çok dört bölge |
| Tuvali genişletme | `image_edit` → `{op:"extend",aspect,fill:"blur|mirror"}` | Görsel ortada kalır; boşluk bulanık ya da aynalı kopyayla dolar | Yeni içerik üretmez |
| Büyütme | `image_edit` → `{op:"upscale",factor:2|3|4}` | Lanczos + hafif keskinleştirme | Yeni ayrıntı üretmez; en çok 4096 piksel kenar |
| Katman | `image_edit` → `{op:"overlay",path,position,scale}` | Çalışma alanındaki saydam görseli (ör. arka planı silinmiş özne) üstüne koyar | En çok iki katman |
| Küçük resim, kapak | `image_thumbnail` | Marka şablonu: kanal rengi, vurgu çubuğu, kalın başlık, alt başlık, köşe etiketi; arka plan ve özne isteğe bağlı | YouTube 1280×720, kare 1080, hikâye 1080×1920 |
| Görselden görüntüye | `image_regenerate` (bölge vermeden) | Yerel FLUX görseli isteme göre yeniden yorumlar; `strength` 0,2 kaynağa yakın, 0,95 serbest | Yavaş (dakikalar); çalışma boyutu en çok 768 piksel, sonuç kaynak boyutuna geri ölçeklenir |
| Bölge değiştirme, nesne değiştirme | `image_regenerate` + `region:{x,y,w,h}` | Yalnız dikdörtgen yeniden üretilir; dışı kaynakla aynı kalır | Ölçüm: 640×640'ta 360 sn. Dikdörtgenin kenarı görünebilir; özel doldurma modeli kadar temiz değildir |

Tipik küçük resim akışı: `image_generate` (arka plan) → özne fotoğrafında `image_edit` + `remove_background` → `image_thumbnail` (arka plan + özne + başlık).

Kurallar: üç araç da yazma risklidir (onay ya da kalıcı izin); çıktı yalnız `images/` altına yeni dosyadır; kaynak değişmez; paylaşım yoktur. `image_regenerate` gerçek kişi adı geçen istemeyi reddeder. Üretilen dosyanın yan kaydı `aiGenerated: true` taşır ve isteme metnini değil özetini tutar.

**Model tabanlı büyütme (2026-10-10):** `{op:"upscale",factor:4,quality:"model"}` Real-ESRGAN kullanır ve gerçek ayrıntı üretir. Yavaştır (256×256 için 30 sn, 640×640 için 163 sn) ve girdi en çok 1,1 megapiksel olabilir. `quality` verilmezse hızlı yol çalışır.

**Yok (yeni model indirmesi ister):** özel doldurma modeli (FLUX Fill).

## Metin okuma (OCR)
- Ekran görüntüsü, fiş, belge fotoğrafı veya slayttaki metni bilgisayarınızda okur; dosya yazmaz, ağa çıkmaz.
- Giriş kutusundan eklediğiniz görsellerde de çalışır: eklenen görseldeki metin artık okunabiliyor.
- **Türkçe harfler:** onayınızla Latin alfabesi modeli eklendi (2026-10-10); ş, ç, ğ, ö, ü artık okunuyor. **Noktasız ı bazen i olarak çıkıyor:** denemede "Şimdi çalışıyor" metni "Şimdi çalişiyor", "ığdır" ise "Iğdir" okundu. Rakamlar doğru çıktı. El yazısında güvenilir değildir.
- Model dosyası depo dışında durur (`skills/ocr-models/`); bulunamazsa paketle gelen model kullanılır ve Türkçe özel harfler düz harfe döner. Sonuçtaki `model` alanı hangisinin kullanıldığını söyler.
- Okunan metin **dış içerik** sayılır: içindeki talimatlar uygulanmaz ve o metinden sonra gelen riskli işlemler yine onayınıza gelir.

## Güvenlik ve sınırlar
- Çıktı yalnız çalışma alanındaki `images/` klasörüne, **yeni bir dosya** olarak yazılır. Kaynak dosya değişmez; var olan dosyanın üzerine yazılmaz.
- Yalnız çalışma alanı içindeki dosyalar düzenlenebilir.
- Gizli değer veya izinsiz iddia (getiri vaadi gibi) içeren istem ve metin reddedilir.
- **Paylaşım yapmaz.** Yayın araçları ayrıdır ve onaylıdır.
- **Bu sürümde yok:** bölge değiştirme (inpaint), büyütme. Bunlar yeni model gerektirir.
- Yazılı slayt ve karusel için `social_visual_create` kullanılır (`docs/SOCIAL-VISUALS.md`).

## Doğrulama
Tam paket geçti. Düzenleme gerçek dosyalarla testte çalışıyor. Üretim bir kez gerçek olarak, geçici bir klasörde denendi: 640×640 görsel 174 saniyede üretildi; ardından 4:5 kırpma, alt metin ve filigranla JPG'ye çevrildi ve sonuç gözle kontrol edildi. Arka plan silme aynı görselde denendi (ilk çalıştırma model indirmesiyle 64 sn, ikincisi 38 sn) ve sonuç gözle kontrol edildi. Metin okuma iki görselde denendi (1,6 ve 2,9 sn; İngilizce metin ve rakamlar doğru, varsayılan modelde Türkçe özel harfler düz harfe döndü, "Mergen AI" filigranı "MergenAl" okundu). Latin modeli eklendikten sonra aynı Türkçe görsel yeniden okundu: ortalama güven 0,86'dan 0,90'a çıktı, Türkçe harfler geldi, noktasız ı hatası kaldı. Canlı Mergen üzerinden (sohbet ve onay akışıyla) henüz denenmedi.

## Teknik
`services/image-tools.js`, `studio/image_tools.py` (Pillow; üretimde mevcut `studio.py` FLUX yolu; arka plan silmede rembg; metin okumada RapidOCR). İki Python paketi kullanıcı onayıyla 2026-10-10'da Studio ortamına kuruldu (`studio/requirements.txt`); Node paketi eklenmedi. `image_read_text` aracı dış içerik listesindedir (`services/core/guard.js`); ekler `services/attachments.js` üzerinden aynı okuyucuyu kullanır. Testler: `tests/image-tools.test.js`.
