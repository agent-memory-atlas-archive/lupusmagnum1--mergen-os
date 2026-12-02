# Son kullanıcı denemesi (3. tur) ve video denetimi — 2026-11-09 akşam

Claude, kullanıcı isteğiyle ("bizzat ben kullanmışım gibi"): HUD tarayıcıda açılıp sohbet kutusuna klavyeyle yazıldı. Ayrıca bugün render edilen 7 kısa videonun (420–426) her birinden 20 kare incelendi.

## A. Sohbet denemeleri (sürüyor)

| İstek | Süre | Sonuç |
|---|---|---|
| "Günaydın Mergen, bugün beni neler bekliyor?" | ~15 sn | Geçti: işler, onay, harcama, içerik havuzu doğru |
| "yarın sabah 9'da dişçiyi aramamı hatırlat [ajan denemesi]" | 12 sn | Kısmen: kuruldu, ama `[ajan denemesi]` etiketi düştü, metin "Dişçiyi arayın" oldu |
| "1250 euro kac tl ediyo" | 26 sn | Geçti (TCMB kuru, 45 sn altı) |
| "hatırlatıcılarımı göster" | 7 sn | **Hata:** canlı ekranda kullanıcı mesajı ve yanıt **iki kez** basıldı (yenileyince tek). Model etiketi tutarsız: canlıda "OpenRouter Free", geçmişte "Gemini 2.5 Flash"; yanıt modelsizdi |
| "dişçi hatırlatıcısını iptal et, vazgeçtim" | 20 sn | Kısmen: iptal oldu; yanıtta "dişçi **callarınız**" (Türkçe yanıta İngilizce sözcük karıştı) |
| "yapılacaklar listeme ekle: market alışverişi, faturayı öde [ajan denemesi]" | 15 sn | Kısmen: eklendi, metinler değiştirildi ("market satın alma"), etiket yine düştü |
| Arayüz | — | Türkçe kipte "COPY", "READ" düğmeleri İngilizce; ana sayfada "114 video onaya sunulmadı" |

## B. Video denetimi (420–426, 9:16 kısa videolar)

1. **En-boy uyumsuzluğu:** dikey (telefon) ekran görüntüleri yatay **dizüstü/PC mockup** içinde, iki yanda siyah boşlukla (420, 425). Dikey videoda PC mockup'ı ekranın yalnız küçük bir şeridini kaplıyor, içi okunmuyor (423, 426).
2. **HUD mockup'ı boş/açılış ekranında çekilmiş** (426 "SUGGESTION I MADE": neredeyse boş ekran).
3. **Dil sızıntısı:** İngilizce videoda Türkçe başlık "Çok Yönlü Otomasyon" (423).
4. **Sayaç hatası:** "1000s of micro-commits" sayacı ara karede "784s" gösteriyor; "s" eki sayıya yapışık sayılıyor (425).
5. **Taşma/çakışma:** "Self-Improving" başlığı kadraj kenarından taşıyor ve bitiş kartına hayalet olarak biniyor (423); şemanın son kutusu altyazıyla çakışıyor ("Execute Action" / "CONFIRMED BY YOU", 426); altyazı makale metninin üstüne biniyor (425).
6. **Ölü kareler:** neredeyse tamamen siyah kare ("BUT GIVING AN", 423); bozuk/glitch kare (425, 15. kare).
7. **Alakasız stok:** "AI upgrades its own code" sahnesinde yaşlı bir kadın fotoğrafı (426); "crypto whales" için gerçek balina köpekbalığı (424).
8. **Dikey alan boşa gidiyor:** şemalar ve haber kartları ekranın üst üçte birinde, altı boş.
9. **Altyazı parçalanması:** "LETS ME WORK", "CLOUD FOR HEAVY", "BUT GIVING AN" gibi anlamsız bölünmeler; bazı altyazılarda tofu/ikon kutusu ("I AM MERGEN" önünde kırmızı kutu).
10. **Kanal adı tutarsız:** "Mergen OS", "Mergen AI", "Mergen", "Mergen Markets".
11. **Tek kalıp:** yedi videonun yedisi de aynı iskelet: büyük başlık kartı → stok + kelime kelime altyazı → oklu kutu şeması → dizüstü mockup → "Send this to…" kâğıt uçak bitiş kartı.
12. **Bozuk dosya:** `data/videos/426/final.mp4` yarım ("moov atom not found"); iş "deferred", `qc_best` sağlam.

## C. Araştırma özeti (video kalitesi)

Ayrıntı sohbette. Ana fikir: serbest SVG yerine hazır bileşen kitaplığı + parametre (HyperFrames, Apache-2.0; HTML→MP4, ~450 hazır blok, GPU gerekmez) ve render sonrası kare kare görsel denetim. Remotion lisans nedeniyle uygun değil. 4 GB GPU'da yerel video modelleri önerilmiyor. Yeni bağımlılık kullanıcı onayı ister.
