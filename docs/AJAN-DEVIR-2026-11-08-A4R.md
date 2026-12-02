# Ajan devir metni — A4-R: karakter görselleri, YENİDEN (2026-11-08)

Bu metin kendi başına okunur. Önce `CLAUDE.md` ve `docs/AJAN-DEVIR-2026-11-08.md` §0 (genel kurallar) ile §A4'ü oku. Bu metin §A4'ün yerine geçer; çelişirse bu metin geçerlidir.

## 1. Önceki deneme neden reddedildi (Claude denetimi, 2026-11-08)

`E:\MERGEN\mergen hero\v4\` ve commit `f5361ec` reddedildi, site görselleri `6ac5ca3` ile eski hâline döndü. v4 dosyaları diskte kalıyor ama **kullanılmaz**:
- **Hero v4:** v3'ün neredeyse aynısı. Çeken elden sağ alta inen kırmızı lazer gövdeyi **hâlâ** kesiyor. Sol üstten saç topuzuna inen çizgi **hâlâ** var. Yayın **kirişi yok**. Çeken elin yanında yeni bir leke ve bozulma oluşmuş.
- **Amblem v4:** hero'dan kesilmiş bir parça sekizgen çerçeveye **yapıştırılmış**. Üstte kayık yatay bir şerit, altta dikey kırık parçalar var, kol kenardan kesik, lazer gövdeyi kesiyor. Kullanılamaz.
- **Approval v4:** sol altta bulanık lekeler, sağda soluk sayılar ("0.205", "6").
- **Yerleşim (`dc7c82b`):** karakter hâlâ sağda küçük, kenarı belli bir dikdörtgen resim. Bütünleşik değil.

Kök neden: görsel **sıfırdan üretilmedi**; eski görsel kesilip yapıştırılarak ve rötuşlanarak "düzeltilmeye" çalışıldı. Bu yol **yasak**.

## 2. Kesin kurallar

1. **Her görsel, görsel üretme modeliyle sıfırdan üretilir** (v1–v3'ü ürettiğin yolla). Pillow/ImageMagick ile kesme, yapıştırma, katman bindirme, klonlama, "inpainting"le çizgi silme **yasak**. İzin verilen tek son işlem: yeniden boyutlandırma, kırpma (yüz ve Nixy kesilmeden), webp/png dönüştürme.
2. Referans olarak v2/v3 görsellerini modele **karakter referansı** diye verebilirsin (yüz, kıyafet, Nixy aynı kalsın diye). Ama çıktı yeni bir üretim olmalı.
3. Her görsel için **en az 4 aday** üret. §4'teki denetim listesini her adayda uygula. Hepsini geçen ilk adayı seç. 12 denemede geçen aday çıkmazsa o görsel için **dur**: siteye koyma, raporda "geçen aday yok" de, en iyi adayın yolunu ve neyin kaldığını yaz.
4. **Bu oturumda görsel üretme aracın yoksa hiçbir şey yapma.** Kullanıcıya tek satırla "Bu oturumda görsel üretme aracım yok" de ve dur. Elle düzeltip "düzelttim" demek kabul edilmez.
5. Çıktı klasörü: `E:\MERGEN\mergen hero\v5\`. Eski klasörler (v2, v3, v4, `eski-konseptler`) silinmez, üzerine yazılmaz. Reddedilen adayları `v5\adaylar\` altına koy (silme).

## 3. Hazır istemler (İngilizce; her biri tek parça kullanılır)

**Ortak karakter tanımı (her istemin başına ekle):**
> Modern anime-style illustration, clean line art, cyberpunk steppe aesthetic. Character: Mergen, a charismatic young Turkic steppe archer, sharp features, black hair tied back in a high bun with a glowing neon red (#ff3056) hair ribbon. High-collared dark tactical steppe kaftan-armor, a red glowing ram-horn emblem on the chest, Altai infinity knots on the shoulders, cyan (#28d9ec) geometric meander embroidery on the collar and sash, faint circuit light traces on the sleeves. Companion: Nixy, a small floating horizontal capsule-shaped digital spirit in matte obsidian black (#0b0e14), red side ring, glowing cyan-green eyes, tiny red mouth line, a wavy holographic cyan and red energy tail; no body, no legs. Background: flat very dark near-black (#05070b), soft red and cyan glow, very sparse faint grid only near the center, edges fade to plain dark. No text, no letters, no numbers, no watermark, no labels, no UI text anywhere.

**P1 Hero (1600×900, yatay):**
> Wide shot, character on the right half of the frame, the left 45% of the image is empty dark background (space for text). Mergen at full draw in correct archery form, side-on, facing right: bow arm fully extended to the right, holding a dark composite recurve bow (cyan back, red inner edge) vertically. The draw hand is pulled back to the corner of his jaw/cheek. The bowstring is a single thin neon red line in exactly two straight segments: from the bow's top tip to the draw hand, and from the draw hand to the bow's bottom tip; the string runs beside the face, never across the face or chest. One straight arrow shaft from the draw hand, across the bow grip, to the arrowhead. The arrowhead is the Mergen OS logo: a delta / cursor-shaped arrowhead with cyan wings and a glowing red tip, small and proportional. Nixy floats above his rear shoulder. NO other lines, beams, lasers or rays anywhere; nothing crosses his body, face or hair.

**P4 Approval (1200×675, yatay):**
> Character on the left-center. Mergen stands relaxed, bow lowered and unstrung-looking at his side, and with his other hand's index finger touches a floating translucent holographic approval card showing only a large glowing green check mark (no text). The fingertip is in front of the card. Natural hands, five fingers. Nixy floats near his shoulder, looking at the card. Right third of the image is empty dark background. No lines or beams crossing the character.

**Amblem (1024×1024, kare):**
> Centered bust portrait (chest up) of Mergen, three-quarter view, calm confident expression, bow held diagonally in front at the lower right, with a nocked arrow whose arrowhead is the small Mergen OS logo (cyan wings, red tip), arrowhead no larger than one third of his head. Nixy small at the upper right. Simple thin octagonal frame in red and cyan around the bust, fully inside the image, unbroken. Must read clearly as a silhouette at 32×32 px. No lines crossing the face or body.

**Cutout (hero için, isteğe bağlı):** P1 ile aynı istem, arka plan "transparent background, PNG with alpha". Model saydamlık vermezse cutout'u **atla** (elle maske yapma).

## 4. Her aday için denetim listesi (hepsi "evet" olmalı)

Adayı tam boyutta aç ve tek tek yanıtla. Sonuç tablosunu rapora koy.
1. Gövdeyi, yüzü ya da saçı kesen herhangi bir çizgi, ışın veya lazer **yok**.
2. (P1) Kiriş var ve tam iki düz parça: üst uç → çeken el, çeken el → alt uç.
3. (P1) Çeken el yanak/çene hizasında; ok şaftı tek düz çizgi.
4. Ok ucu logo biçiminde ve orantılı (amblemde baş boyutunun üçte birinden küçük).
5. Eller doğal (beş parmak, tutuş mantıklı).
6. Görselde hiçbir harf, sayı, yazı, filigran yok (HUD çerçevesi yazısızsa olabilir).
7. Leke, bulanık yama, kayık şerit, kırık parça, kesik uzuv yok.
8. Karakter, karakter kitabıyla tutarlı: yüz, kırmızı saç bağı, koçboynuzu, sonsuzluk düğümleri, camgöbeği bordür, Nixy'nin kapsül biçimi ve kuyruğu.
9. Kenarlar ve köşeler düz koyu; görsel kenarı ile site zemini arasında belirgin çizgi oluşmayacak.

## 5. Bütünleşik yerleşim (dc7c82b üzerine düzelt)

Kullanıcının istediği: karakter küçük bir resim kartı gibi değil, sayfanın parçası gibi durmalı (Cindy sitesindeki gibi). Ölçülebilir kabul ölçütleri:
- **1440×900 masaüstü:** hero görselinin ekrandaki genişliği **en az 760 px**, yüksekliği hero bölümünün en az **%85'i**. Görsel, sağ kenarda viewport kenarına kadar uzanır.
- Görselin **dört kenarı da** maskeyle zemine erir (`mask-image` + `-webkit-mask-image`, örneğin radial ya da dört yönlü linear gradyanların kesişimi). Dikdörtgen kenar çizgisi görünmez: ekran görüntüsünde görselin sınırı seçilemez olmalı.
- Metin solda görselin önünde kalır; okunurluk için metnin arkasına zeminden saydama gradyan; kontrast 4.5:1.
- Kenarlık, `panel`/`cut` sınıfı, köşe HUD yazıları (`.hud.tl`, `.hud.br`) ve figcaption kutusu hero'da kullanılmaz. `alt` kalır.
- Onay bölümünde (`#how`) approval görseli de aynı şekilde: kartsız, kenarları eriyen, mock kartların yanına/arkasına taşan.
- **390×844:** yatay kaydırma yok (`scrollWidth <= innerWidth`); görsel tam genişlik, en az 300 px yüksek; yüz ve Nixy kırpılmaz.
- `prefers-reduced-motion: reduce`: hareket yok. Dış betik, çerez, dış font yok.

## 6. Dosyalar, boyut, doğrulama

- Dokunulabilir: `site/index.html`, `site/assets/character/*`, gerekirse `tests/site.test.js` (kurallar gevşetilmez). Başka dosya yok.
- Webp'ler v5'ten: hero ≤ 220 KB (1600 px), approval ≤ 160 KB (1200 px), emblem ≤ 80 KB (512 px), `og.png` ≤ 300 KB (1200×630, yazısız). Toplam `site/assets` ≤ 1 MB. `width`/`height` gerçek boyutla eşleşir.
- Kendi doğrulaman: siteyi yerel sunucuyla aç (`.claude/launch.json` → `site-static`, port 3992). 1440 px ve 390 px ekran görüntüsü al. 1440 px'te görselin `getBoundingClientRect()` genişliğini ölç ve rapora yaz.
- `npm test` tam geçer; `node scripts/secret-scan.js --staged` 0 bulgu.
- Commit'ler (iki ayrı; mesaj sonunda **kendi** model adınla `Co-Authored-By`): `feat(site): v5 karakter gorselleri (sifirdan uretim)` ve `fix(site): butunlesik yerlesim olculeri`.

## 7. Bitince

Kullanıcıya şunları ver:
- Her görsel için aday sayısı, seçilen aday ve §4 tablosu.
- 1440 px'teki görsel genişliği.
- İki ekran görüntüsünün yolu.
- Commit hash'leri.

Claude görselleri tek tek açıp denetler. Bir madde tutmazsa iş yeniden reddedilir.
