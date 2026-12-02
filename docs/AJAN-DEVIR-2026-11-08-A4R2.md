# Ajan devir metni — A4-R2: ESKİ (v3) görselleri düzelt (2026-11-08)

Bu metin kendi başına okunur. `docs/AJAN-DEVIR-2026-11-08-A4R.md` §2'nin "sıfırdan üret" kuralının **yerine geçer**; diğer kurallar (yerleşim, boyut, doğrulama, commit) aynen geçerlidir. Çelişirse bu metin geçerlidir.

## 1. Kullanıcı kararı

v5 çizimleri **reddedildi** (commit `1853929` ile siteden geri alındı; dosyalar `v5\` klasöründe kalır, kullanılmaz). Gerekçe, kullanıcının sözüyle: eski çizimler daha iyiydi; Nixy çirkinleşti; ok ucu Mergen logosu değil; kıyafet değişti.

**İş:** `E:\MERGEN\mergen hero\v3\` içindeki üç görseli (hero, emblem, approval) **koruyarak** düzelt. Karakterin yüzü, saçı, kırmızı ip saç bağları, zırhlı kaftan (göğüs plakası, kırmızı devre desenleri, camgöbeği meander şerit, koçboynuzu), Nixy'nin yuvarlak kapsül gövdesi, sevimli yüzü ("ω" ağız) ve alev biçimli kuyruğu, renkler, çizgi stili ve kompozisyon **aynı kalır**. Kıyafet ve Nixy için tek kaynak `v3\mergen_v3_sheet.png` (karakter sayfası).

Bütünleşik yerleşim (`3165f39`) kabul edildi, **dokunma** (yalnız §5'teki tek satır).

## 2. Yöntem (kesin)

1. **Görsel düzenleme modeli** kullan: v3 dosyasını modele **girdi görseli** olarak ver ve yalnız §3'teki değişiklikleri iste ("edit this image; keep everything else identical"). Gerekirse her düzeltmeyi ayrı bir geçişte yap; her geçişin girdisi bir öncekinin çıktısıdır.
2. Ok ucu için `site/assets/logo.png` dosyasını **ikinci referans görsel** olarak ver.
3. **Yasak:** Pillow/ImageMagick ile kesme, yapıştırma, logo bindirme, klonlama, elle maske. İzinli tek son işlem: yeniden boyutlandırma, kırpma (yüz ve Nixy kesilmeden), webp/png dönüştürme.
4. Model düzenleme yapamıyor ve görseli baştan çiziyorsa (yüz, kıyafet veya Nixy v3'ten farklı çıkıyorsa) o aday **reddedilir**. Her görsel için en çok 12 deneme. Geçen aday çıkmazsa o görsel için dur, siteye koyma, raporda "geçen aday yok" de.
5. Bu oturumda görsel **düzenleme** aracın yoksa hiçbir şey yapma; kullanıcıya tek satırla söyle ve dur.
6. Çıktı: `E:\MERGEN\mergen hero\v6\` (adaylar `v6\adaylar\`). Eski klasörler silinmez, üzerine yazılmaz.

## 3. Görsel başına düzeltme listesi

### Hero (`mergen_v3_hero_p1.png`)
- **Kaldır:** çeken elden sağ alta inen **iki kırmızı lazer** (gövdeyi ve kaftanı kesiyor). Yerleri, altındaki kaftan ve zırh deseniyle doğal biçimde tamamlanır.
- **Kaldır:** üst kenardan başın sol üstüne inen **kırmızı çizgi**.
- **Kaldır:** göğsün solunda, çeken kolun altındaki **bulanık leke**; sol alttaki soluk sayılar ("0.220" vb.); sağdaki köşeli nişan çerçevesi ve yanındaki soluk "6". Arka plan düz koyu kalır.
- **Değiştir:** ok ucu → **Mergen logosu**: içi boş, kâğıt uçak / delta biçimli ince hat; kanatlar camgöbeği, uç kırmızı (logo.png'deki gibi). Boyutu bugünkü ok ucundan büyük olmaz.
- **Kiriş (tercihen):** ince kırmızı kiriş, tam iki düz parça: yayın üst ucu → çeken el, çeken el → yayın alt ucu. Gerçek okçulukta kiriş çeken ele gider; omuz/çene önünden geçmesi doğrudur. Model temiz bir kiriş ekleyemiyorsa (ek çizgi, kırık parça, bozulma oluyorsa) **kirişsiz bırak**; bugünkü v3 de kirişsiz ve kullanıcı bu çizimi beğeniyor. Lazer ya da başka çizgi kirişin yerine konmaz.

### Amblem (`mergen_v3_emblem.png`)
- **Kaldır:** gövdeyi çapraz kesen kırmızı çizgiler (çeken elden göğse inen çizgi ve gövdeden aşağı inen kırmızı çizgi) ve sağ koldaki dikey camgöbeği çizgi.
- **Değiştir:** dev ok ucu → **küçük Mergen logosu** ok ucu; başın üçte birinden küçük.
- **Kaldır:** sol kenardaki beyaz leke, sol alttaki soluk sayılar.
- Sekizgen çerçeve kesintisiz kalır. 32×32 px'e küçültüldüğünde yüz ve topuz siluet olarak okunur.

### Onay (`mergen_v3_approval_p4.png`)
- **Kaldır:** sol kenardaki dikey kırmızı neon çizgi ve beyaz lekeler; soluk sayılar ("0.20", "5"); sağdaki köşeli nişan çerçevesi.
- Yaydaki kiriş yayın kendi uçları arasında kalıyorsa dokunma; gövdeyi kesiyorsa kaldır.
- Onay kartı, parmak ve Nixy aynen kalır.

## 4. Her aday için denetim (hepsi "evet")

1. v3 ile yan yana konduğunda yüz, saç ve saç bağları, kıyafet, Nixy **aynı** (karakter sayfasıyla tutarlı).
2. Gövdeyi, yüzü ya da saçı kesen lazer, ışın veya rastgele çizgi **yok** (doğru çizilmiş kiriş hariç).
3. Ok ucu logo biçiminde (içi boş delta, camgöbeği kanat, kırmızı uç) ve orantılı.
4. Eller doğal, beş parmak.
5. Harf, sayı, yazı, filigran, nişan çerçevesi yok.
6. Leke, bulanık yama, kayık şerit, kırık parça yok.
7. Kenarlar düz koyu (site maskesi zemine eritebilsin).

Sonuç tablosunu (görsel × madde × evet/hayır) rapora koy.

## 5. Siteye koyma

- Webp: hero ≤ 220 KB (1600 px), approval ≤ 160 KB (1200 px), emblem ≤ 80 KB (512 px); `og.png` ≤ 300 KB (1200×630, yazısız, düzeltilmiş hero'dan kırpılır). `width`/`height` gerçek boyutla eşleşir. Toplam `site/assets` ≤ 1 MB.
- Yerleşimi değiştirme. Ölçüleri yeniden ölç (`site-static`, port 3992): 1440 px'te hero ≥ 760 px geniş, 390 px'te yatay kaydırma yok.
- `npm test` tam geçer; `node scripts/secret-scan.js --staged` 0 bulgu.
- Commit: `feat(site): v3 gorselleri duzeltildi (lazer, logo ok ucu, kir)`, sonunda **kendi** model adınla `Co-Authored-By`.

## 6. Bitince kullanıcıya ver

Her görsel için deneme sayısı, seçilen dosya, §4 tablosu, v3 ile yan yana karşılaştırma görüntüsü (`v6\karsilastirma\`), 1440 ve 390 ekran görüntüleri, commit hash'i. Claude görselleri v3 ile yan yana açıp denetler.
