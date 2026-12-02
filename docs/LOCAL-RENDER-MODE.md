# Yerel render modu

> **EMEKLİ (2026-10-17):** eski kısa video deneme hattı (canary) kullanıcı kararıyla kaldırıldı; bu belge tarihseldir. Kod, araç (`video_canary_render`), HUD sayfaları (`/video-launch`, `/video-quality`) ve testler silindi. Videolar yalnız Studio / uzun video hattıyla ve seçili Supertonic sesiyle üretilir (`docs/STUDIO-RENDER.md`, `docs/CANARY-KALDIRMA-PLANI.md`). `data/videos/_canary` kullanıcı verisi olarak duruyor.

> Durum (2026-10-13): yerel mod varsayılan kapalıdır; genel render kod kapısı açıktır. Mod açıkken render yine yalnız geçerli onay/bilet ve günlük kota ile başlar. Bu ayar tek başına render başlatmaz.

## Ne yapar
Gerçek çalıştırmayla kanıtlanmış canary hattını (onay → rezervasyon → tek seferlik belirteç → Kokoro seslendirme → render → ffprobe → kalite kapısı → köken kaydı) Weekend Test Mode olmadan ve günde birden çok kez kullanılabilir hale getirir.

| Kural | Ayrıntı |
|---|---|
| Kim açar | Yalnız siz, yalnız yerel HUD'dan: `/permissions` sayfasının üstündeki "Yerel video render" kartı. Ajanın çağırabileceği bir araç yoktur |
| Onay | **Her render yine birebir, tek kullanımlık onay ister.** Mod yalnız "tek hak" ve "test modu" koşullarının yerini alır |
| Günlük tavan | Varsayılan **6**, en çok 20 (2026-10-09'da 3'ten yükseltildi; Studio ve uzun video render'ları da bu sayaçtan düşer). Başarısız çalıştırma da sayılır |
| Eşzamanlılık | Çalışan bir render varken yenisi başlamaz |
| Kill switch | Her zaman üstündür |
| Kod kapıları | Genel `REAL_RENDER_ENABLED` kapısı açıktır. Canary'ye özel `EXECUTION_MODE` ve `CANARY_BRIDGE_ENABLED` kapalı kalır; canary yürütmesi bu yüzden ayrıca devre dışıdır |

## Nasıl kullanılır
1. `/permissions` → "Yerel video render" → Aç.
2. `/video-launch` → canary formu: içerik kaydı, başlık, özet → taslak → onaya gönder.
3. Onaylar ekranında isteği onaylayın. Çıktı `data/videos/_canary/<iş>/out` altına yazılır; yükleme veya yayın yapılmaz.

## Sınırlar (2026-10-09 güncellemesi)
- **Süre 20–90 saniye** (önceden 45–60). Bütçe politikası, kalite kapısı, araç doğrulaması ve Python köprüsü aynı aralığı kullanır. Ölçülen hız: 704 karakter ≈ 51 sn video; yani yaklaşık 250–1250 karakter.
- En çok **1300 karakter ve 10 parça** (önceden 1100 / 8); maliyet tavanı 0 USD. Parça sayısı 10'u aşamaz: sahne manifestindeki parça referansı tek hanelidir.
- **Yalnız İngilizce** (en-US / en-GB). Türkçe video seslendirme kapsam dışıdır (kullanıcı kararı: tüm videolar İngilizce).
- Yalnız `scene:brand_kinetic_v1` sahne ailesi (marka zemini, kinetik metin, logo kapanışı).
- Senaryo bir içerik kaydında (`content:<id>`) durmalıdır.

## Otomatik içerik hattı (2026-10-09)
Yerel render modu **açıkken** `content_render` aracı (sohbetten veya planlı "Günlük içerik hattı" workflow'undan) artık ertelenmez; içerik kaydından HUD formuyla aynı taslağı kurar ve **onay kuyruğuna bir `video_canary_render` isteği bırakır**. Render yalnız siz o isteği Onaylar ekranında onaylarsanız başlar.

| Kural | Ayrıntı |
|---|---|
| Kendiliğinden render | **Yok.** Hat yalnız istek açar; her video sizin onayınızı bekler |
| Tek istek | **Bekleyen bir render isteği veya çalışan bir render varken yeni istek açılmaz** (`AUTO_RENDER_REQUEST_PENDING` / `AUTO_RENDER_RENDER_RUNNING`). HUD formundan açılmış bekleyen istek de sayılır. Önceki istek sonuçlanınca (onaylandı ve render bitti, ya da reddedildi) sıradaki açılabilir |
| Günlük tavan | Günlük hak dolduysa istek açılmaz. İstek açmak hak tüketmez; hak render başlarken düşer |
| Dil | Türkçe harf veya Latin dışı yazı içeren senaryo reddedilir (`VIDEO_LOCALE_NOT_SUPPORTED`) |
| Süre | Tahmin (karakter / 14,87 + 3,8 sn) 20–90 sn dışındaysa istek açılmaz; günlük hak yanmaz |
| Varsayılanlar | en-US (`am_michael`), `scene:brand_kinetic_v1`, başarısız çıktı incelemeye bırakılır |
| İçerik planı | `content_plan` artık varsayılan olarak İngilizce başlık, açıklama ve senaryo üretir |

**Studio ve uzun video:** `studio_create` ve `longform_create` hatları 2026-10-09'da ayrı bir yolla bağlandı (onaya bağlı render bileti; ağ kullanır): bkz. `docs/STUDIO-RENDER.md`. `create_video` kaldırıldı.

Bilinen davranışlar: bekleyen bir otomatik istek varken `/video-launch` formundan elle yeni istek gönderilemez (409). Aynı anda yalnız bir istek bekleyebildiği için art arda iki onay verilemez; ikinci onayın boşa gitmesi durumu kalmadı. Sonucu: günlük workflow iki fikir üretse de bir çalıştırmada yalnız **ilki** için istek açılır; ikincisi ertelenir ve kendiliğinden yeniden denenmez (`content_render` ile yeniden istenebilir).

## Teknik
- `services/video/render-mode.js` (ayar ve günlük sayaç; mevcut `ops_state`, yeni tablo yok).
- `canary-tool.js`: mod açık ve başlatılabilir ise belirteç üretimi için "politika etkin" koşulu sağlanır; rezervasyon tamamlanmış kaydın yerine yenisini açabilir (`allowAfterConsumed`), geçmiş korunur. Canary adaptörünün ayrıca `EXECUTION_MODE=real` ve Python köprüsünün etkinleştirilmesini gerektirdiğini unutmayın; ikisi de kapalıdır.
- `routes-video-launch.js`: onay gönderimi artık test modu **veya** render modu etkinken kabul edilir.
- Yetenek matrisi: Canary satırı render moduna göre "onaylı" veya engel nedeniyle gösterilir.
- `services/video/auto-render.js`: `content_render` → onay isteği köprüsü (render, alt süreç, ağ veya DB yazımı yok; yazma mevcut `agent.requestApproval` ile). `agent.js` araç bağlamına `requestApproval` eklendi.

## Doğrulama
`tests/render-mode.test.js` (4 test) ve `tests/auto-render.test.js` (5 test: aralık, istek oluşturma, dil/tek istek/tavan/kill switch sınırları, bağlantılar ve kapalı kalan kod kapıları). Tam paket 548/548. **Gerçek render bu modla ve yeni aralıkla denenmedi**: onayı sizin vermeniz gerekir. 45 sn altı ve 60 sn üstü videolar için ölçüm yok; süre tahmini tek bir gerçek ölçüme dayanır.

## Kapatma
`/permissions` → Kapat. Kod için ilgili commit'in `git revert`'i.
