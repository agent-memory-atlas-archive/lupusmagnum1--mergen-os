# Sıfırdan video: üretilmiş görsel kipi

> Durum (2026-10-10): kodda. Canlıda Mergen **yeniden başlatılınca** kullanılabilir. Storyboard dönüşümü ve hareket çeşitlemesi sınandı; **uçtan uca bir video henüz render edilmedi** (render sizin onayınızı gerektirir).

## Ne yapar
Kısa video (Studio) üretirken sahne görsellerinin nereden geleceğini seçersiniz:

| Kip | Sahne görselleri | Ağ |
|---|---|---|
| `auto` (**varsayılan**) | Mergen her sahne için kendisi seçer (aşağıda) | Stok seçilen sahneler için gerekir |
| `stock` | Stok video ve fotoğraf; en çok 2 üretilmiş görsel | Stok araması için gerekir |
| `generated` | **Hepsi Mergen'in kendi ürettiği görsel**; stok araması ve stok yedeği yok | Gerekmez |
| `mixed` | Yarısı üretilmiş, yarısı stok | Stok için gerekir |

Sohbette: "Mergen Explains için bütçeler neden başarısız olur konusunda **kendi görsellerinle** bir video hazırla" (veya "stoksuz", "sıfırdan"). Kart sahneleri (başlık, rakam, liste, grafik, logo) her kipte aynıdır.

## Karar motoru (`auto`)
Bir kip belirtmediğinizde, zamanlanmış otomatik üretimler dahil, Mergen her görsel sahne için kaynağı kendisi seçer ve **nedenini storyboard'a yazar**. Dil modeli kullanmaz; aynı storyboard aynı planı verir. Siz "yalnız kendi görsellerinle" veya "yalnız stok" derseniz o seçim geçerlidir.

| Kural | Sonuç |
|---|---|
| Kart sahnesi (başlık, rakam, liste, grafik, logo) | Değişmez |
| **Anlatımda gerçek bir kişinin adı geçiyor** | Görüntü üretilmez (uydurma tasvir riski): stok, o da yoksa kart |
| Stok anahtarı yok | Üretilmiş görsel |
| Görsel üretici kurulu değil | Stok |
| Soyut, kavramsal veya stokta bulunmayacak sahne | Üretilmiş görsel |
| Somut, gerçek dünyada çekilmiş olabilecek sahne (insan, şehir, ofis, para) | Stok: daha hızlı ve gerçekçi |
| Açılış sahnesi | Üretilmiş görsel (özgün açılış) |
| Mergen Explains kanalı | Çizim diline yatkın: belirsiz sahnelerde üretim |
| Belirgin bir işaret yok | Stok |

**Bütçe:** otomatik kipte varsayılan en çok 4 üretilmiş görsel ve 20 dakikalık üretim süresi. Tavan dolunca en yüksek öncelikli sahneler üretilir, kalanı stoka döner. Üretilmiş video yeteneği açıksa en çok bir klip, açılış sahnesine verilir.

Kişi adı sezgisi kabadır: unvan + ad veya art arda iki özel ad arar. Yanlış alarm güvenli yöndedir (üretim yerine stok seçilir); tanınmayan tek kelimelik adları kaçırabilir.

## Uzun videolar (2026-10-10)
Uzun video hattı da karar motorunu kullanır: `longform_create` varsayılan olarak `visuals=auto` ile çalışır ve her sahne için stok, üretilmiş görsel veya kart seçer. Bütçe uzun videoda daha geniştir (varsayılan en çok 8 üretilmiş görsel, 30 dakika). Uzun videoda üretilmiş video klibi yoktur. "Yalnız stok" derseniz yazarın sahne türleri aynen kalır; "yalnız kendi görsellerinle" derseniz stok kapanır ve bütçeyi aşan sahneler karta döner. Uçtan uca render denenmedi.

## Bilmeniz gerekenler
- **Hareketli video üretmez.** Her sahne, yerel modelle üretilen tek bir karedir; yavaş yakınlaşma, uzaklaşma ve kaydırmayla canlandırılır. Hareket sahneden sahneye değişir.
- **Yavaştır:** görsel başına yaklaşık 3 dakika. 8 görselli bir video için render'dan önce 25 dakika kadar bekler. Aynı tarif yeniden istenirse önbellekten gelir.
- En çok 12 üretilmiş görsel; daha fazla görsel sahnesi varsa fazlası stoka değil başlık kartına döner.
- Bir görsel üretilemezse o sahne stok yerine marka arka planıyla çıkar. Üretici kurulu değilse render açık bir hatayla durur; sessizce stoka dönmez.
- Aynı karakter sahneden sahneye birebir aynı çıkmaz; ortak stil tarifi ve kanal renk diliyle yakınlaştırılır.
- Render yine onayınıza gelir; seslendirme yereldir; hiçbir şey kendiliğinden yayınlanmaz.
- **Uzun videolar (Mergen Explains uzun format) henüz bu kipi kullanmıyor.**

## Gerçek video üretimi (araştırma, 2026-10-10)
Kurulu görsel üreticisi (stable-diffusion.cpp) video kipini ve Wan modellerini zaten destekliyor; yani yeni bir program gerekmez, yalnız model dosyaları gerekir. Bu bilgisayardaki ekran kartı (GTX 1650, 4 GB) için tek gerçekçi aday **Wan 2.1 T2V 1.3B** (Apache-2.0 lisanslı). Kaynakların çoğu bu sınıf modeller için 6–8 GB öneriyor; 4 GB'ta çalışıp çalışmadığı ve hızı **denenmeden bilinemez**. Deneme yaklaşık 7 GB model dosyası indirmeyi gerektirir ve kullanıcı kararı bekliyor (`docs/YASIN-ACTIONS.md`).

## Yerel video modeli ölçümü (2026-10-10)
Wan 2.1 T2V 1.3B bu bilgisayarda (GTX 1650, 4 GB ekran belleği) denendi. Dosyalar `skills/sdcpp/models/wan/` altında (yaklaşık 6,7 GB).

| Ölçüm | Sonuç |
|---|---|
| Deneme | 480×272, 17 kare (16 kare/sn ile yaklaşık 1 saniye), 12 adım |
| Toplam süre | **yaklaşık 15 dakika** (887,6 sn); adım başına 46–50 sn, kare çözme 237 sn ve bellek yetersizliği nedeniyle yeniden denemeler |
| Kalite | Gerçek hareket var; düşük çözünürlük, bulanık, renkler aşırı doygun |

**Sonuç:** model çalışıyor ama bu donanımda üretim için uygun değil: 5 saniyelik tek bir sahne bir saatten uzun sürer ve kalitesi stok videonun ve üretilmiş görselin altında kalır. Bu yüzden **üretilmiş video yeteneği kapalı** bırakıldı (ölçüm kaydı yazılmadı, render tarafında `ai_video` yolu kurulmadı). Karar motoru bugün stok video, üretilmiş görsel ve kart arasında seçim yapar. Daha güçlü bir ekran kartıyla (12 GB ve üzeri) aynı dosyalar yeniden ölçülebilir; örnek çıktı `workspace/wan-test/` altında.

## Teknik
`services/video/visual-planner.js` (karar motoru; saf), `services/video/generated-visuals.js` (saf dönüşüm), `services/studio.js` (`visuals` seçeneği; render işine `visual_mode` ve `max_ai_images`), `studio/studio.py` (üretilmiş kipte stok yedeği yok; `PhotoBG(..., vary=True)`), araç `studio_create` (`visuals`). Testler: `tests/visual-planner.test.js`, `tests/generated-visuals.test.js`.
