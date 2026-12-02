# Canary Runnable Pipeline — ilk gerçek yerel canary için uçtan uca hazırlık

> **EMEKLİ (2026-10-17):** eski kısa video deneme hattı (canary) kullanıcı kararıyla kaldırıldı; bu belge tarihseldir. Kod, araç (`video_canary_render`), HUD sayfaları (`/video-launch`, `/video-quality`) ve testler silindi. Videolar yalnız Studio / uzun video hattıyla ve seçili Supertonic sesiyle üretilir (`docs/STUDIO-RENDER.md`, `docs/CANARY-KALDIRMA-PLANI.md`). `data/videos/_canary` kullanıcı verisi olarak duruyor.

> Durum (2026-10-13): genel render kapısı açık, ancak canary'ye özel yürütme kapıları kapalı. Bu canary hattıyla gerçek yürütme ayrıca açılmadı.
> Onay isteği, rezervasyon, Kokoro seslendirmesi, ffmpeg/ffprobe, MP4, temizlik yürütmesi, yükleme, OAuth veya yayın **gerçekleşmedi**.
> Gerçek çalıştırma ayrı bir açık karar, doldurulmuş birebir `CanaryExecutionPlan` ve write-risk onayı gerektirir. Yükleme ve yayın tamamen kapalıdır.
> Bu belgede gizli değer, token, alan adı, e-posta veya kişisel veri bulunmaz.

## 1. Akış
`taslak formu → onay (write) → rezervasyon → değişmez plan → tüketim → sahne manifesti → parça metni (bellekte) → iş klasörü → Kokoro seslendirmesi → onaylı seslendirme girdisi → render (studio.py köprüsü) → ffprobe ölçümü → kalite kapısı → köken kaydı → temizlik`
Her adım bir öncekinin özetine bağlıdır; herhangi bir uyuşmazlıkta yürütme güvenli biçimde durur (yeniden deneme, yedek sağlayıcı, toplu veya paralel iş yok).

## 2. Kapılar (üçü de kod sabiti; ortam değişkeni, ayar dosyası veya HUD ile açılamaz)
| Kapı | Yer | Bugün |
|---|---|---|
| `EXECUTION_MODE` | `services/video/canary-execution-adapter.js` | `'disabled'` |
| `REAL_RENDER_ENABLED` | `services/video/render-gate.js` | `true` (genel render kapısı; canary yürütmesi ayrıca kapalı) |
| `CANARY_BRIDGE_ENABLED` | `studio/canary_bridge.py` | `False` |
- Canary yürütmesinde `EXECUTION_MODE` veya Python köprüsü kapalıysa: `CANARY_EXECUTION_DISABLED`. Genel render kapısı tek başına canary yürütmesini etkinleştirmez.
- Canary'nin `EXECUTION_MODE` ve Python köprüsünü açmak ayrı, açık, insan onaylı bir kod değişikliği kararıdır.
- Kapılar açık olsa bile sırayla doğrulanır: kill switch kapalı → geçerli değişmez plan → birebir tüketilmiş onay → tüketilmiş rezervasyon → sahne manifesti → senaryo kaynağı → güvenli iş klasörü → seslendirme kökeni → yalnız yerel hedef ve üç bayrak → kalite profili.

## 3. Önceden üretilmiş ses köprüsü
- `studio/studio.py`: üç dar düzenleme. (a) `_CANARY = None` modül değişkeni; (b) `tts()` başında, yalnız `_CANARY` doluyken önceden üretilmiş sesi kullanan dal; (c) yeni `canary-render <iş kökü>` girişi (iş tanımı stdin'den okunur, diske yazılmaz). Normal `render` girişi ve seslendirme engeli aynen duruyor.
- `studio/canary_bridge.py` (yalnız standart kütüphane; sentez, ağ veya süreç yok):
  - `ApprovedNarrationInput` doğrulaması: `kokoro_local_pre_generated`, `kokoro_local`, `approved_video_canary`, dil/ses eşlemesi, üç bayrak + `localReviewOnly`, tüketilmiş rezervasyon, kapalı kill switch, özetler.
  - İş kökü tam olarak `…/_canary/<iş kimliği>` olmalı; `work/` ve `out/` gerçek alt klasörler olmalı (junction kanonik yol karşılaştırmasıyla reddedilir).
  - Ses referansları yalnız `work/chunk-NN.wav`; her dosya render başlamadan önce kök içinde, düzenli dosya ve özeti eşleşiyor olmalı.
  - Sahneler yalnız yerel türler: `brand`, `title`, `headline`, `logo`, `photo` (yalnız özeti doğrulanmış onaylı marka varlığı). Stok video, yapay zekâ görseli, tarayıcı kaydı, canlı grafik, adres, sorgu veya dosya yolu reddedilir. Müzik klasörü ve hizalama modeli kullanılmaz.
  - Her sahne metni, sıradaki onaylı parça özetiyle birebir eşleşmelidir.
  - Bitişte çıktı `out/final.mp4` olarak yerleştirilir; sahne metni içeren zaman çizelgesi saklanmaz; sonuç ham metin veya tam yol içermez.
- Kodlar: `CANARY_APPROVED_NARRATION_REQUIRED`, `CANARY_AUDIO_PROVENANCE_INVALID`, `CANARY_AUDIO_OUTSIDE_SAFE_ROOT`, `CANARY_AUDIO_HASH_MISMATCH`, `CANARY_NARRATION_PLAN_MISMATCH`, `CANARY_RENDER_CONTEXT_NOT_ALLOWED`, `CANARY_EXECUTION_DISABLED`.
- Node tarafı aynı sözleşmeyi önce kendisi doğrular (`services/video/canary-narration-input.js`): plan, onay parmak izi, rezervasyon, manifest, parça ve ses özetleri; ardından dosyaları güvenilir çözümleyiciyle denetler.

## 4. SceneManifest (`services/video/canary-scene-manifest.js`)
- Değişmez ve deterministik. Ham senaryo, dış adres veya dosya yolu taşımaz.
- Sahne türleri: `kinetic_text`, `approved_local_image`, `approved_local_capture`, `approved_local_chart`, `logo_endcard`. Geçiş ve hareket ön ayarları izin listesindedir.
- Görsel kaynak yalnız onaylı yerel mantıksal referanstır. Kayıtlı tek varlık: `brand:logo` (özetiyle). Onaylı ekran yakalaması veya grafik henüz kayıtlı değildir.
- Her seslendirme parçası tam bir kez ve sırayla bir sahneye bağlanır (yalnız özet/referans). Toplam süre 45–60 sn ve hedef süreyle uyumlu olmalıdır.
- **Onaya bağlama:** onaylanan `videoJobId`, senaryo özeti + sahne manifesti özetinden türetilir (`canary-<24 hex>`). 26 bağlayıcı alan değişmeden sahne düzeni de onaya bağlanır; manifest değişirse iş kimliği ve onay geçersiz olur.
- Hazır düzen: `scene:brand_kinetic_v1` (her parça için marka zeminli kinetik metin + logo kapanışı).
- Kodlar: `CANARY_SCENE_MANIFEST_REQUIRED`, `…_INVALID`, `…_HASH_MISMATCH`, `…_PLAN_MISMATCH`, `CANARY_SCENE_ASSET_REJECTED`.

## 5. Parça-metni çözücü (`canary-pipeline.resolveChunks`)
- Girdi: yerel içerik kaydı referansı (`content:<kimlik>`), senaryo özeti, sıralı parça özetleri, plan özeti, onay parmak izi.
- Çıktı: yalnız bellekte duran koleksiyon. JSON veya inceleme çıktısında metin görünmez; yürütme bitince, iptalde veya hatada `dispose()` ile silinir.
- Diske, loga, denetim kaydına veya HUD'e yazmaz; ağ, LLM, bağlayıcı veya yedek kullanmaz.
- Kaynak metnin özeti onaylanan senaryo özetiyle, parçalar onaylanan parça özetleriyle birebir eşleşmelidir. Parçalama deterministiktir (`canary-chunker/1`); taslak ve yürütme aynı fonksiyonu kullanır.
- Kodlar: `CANARY_SCRIPT_SOURCE_REJECTED`, `CANARY_SCRIPT_HASH_MISMATCH`, `CANARY_CHUNK_HASH_MISMATCH`, `CANARY_CHUNKS_DISPOSED`.

## 6. Ölçüm adaptörü (`canary-pipeline.measureCanaryArtifact`)
- Mevcut yerel `ffprobe` yalnız PATH taranarak bulunur (süreç çalıştırılmaz, hiçbir şey kurulmaz). Bu makinede mevcut.
- Sabit argümanlar: `-v error -print_format json -show_format -show_streams <dosya>`. Kabuk yok, kullanıcı girdisi yok, sabit çalışma dizini, asgari ortam, 30 sn zaman aşımı, iptal ve süreç temizliği; çıktı yalnız JSON olarak ayrıştırılır, hata çıktısı redakte edilir.
- Dosya yoksa veya kök dışındaysa/bağlantıysa ffprobe çalıştırılmaz.
- Ölçülenler: düzenli dosya, kök içinde, `.mp4`, kap, süre, video akışı, ses akışı, çözünürlük, 9:16, ses/video süresi, kodek ve örnekleme hızı, boyut, SHA-256, dış hedef işareti, plan özeti.
- Kalite kapısı gerçek ölçümle 29 kontrol yapar. Kodlar: `CANARY_MEASUREMENT_FAILED`, `…_TIMEOUT`, `…_COMMAND_REJECTED`.

## 7. Temizlik yürütücüsü (`canary-pipeline.executeCleanup`)
- Yalnız tam (iş kimliği + plan özeti + güvenli kök) eşleşmesiyle çalışır; iş klasöründeki iş işareti (`canary-job.json`) bu plana ait olmalıdır.
- `delete_on_fail` + başarısız iş: `work/` ve `out/` içeriği silinir. `retain_for_review` veya başarılı iş: yalnız geçici dosyalar (`work/`) silinir, çıktı yerinde kalır; dış aktarım yoktur.
- Üst dizin, kardeş iş, genel veri kökü, depo kökü, dış yol, junction/symlink asla silinmez veya izlenmez. İş klasörünün kendisi ve işareti silinmez.
- Idempotenttir; hata durumunda yeniden deneme zamanlamaz; sonuç tam yol içermez.

## 8. Onay taslağı formu (`/video-launch`)
- Alanlar: aday/kaynak referansı, konu, başlık, senaryo kaynağı referansı, kısa senaryo özeti, dil (ses otomatik), hedef süre, sahne manifesti, temizlik politikası. Sabitler görünür: bütçe politikası, yalnız yerel inceleme, `noUpload`, `noPublicPublish`, `noOAuth`, `noRetry`, `noFallback`, `noBatch`.
- "Prepare canary approval draft": yalnız kullanıcı tıklamasıyla, yalnız yerel ve salt-okunur `GET /api/video-launch/canary-draft` çağrısı yapar. Sunucu senaryo kaynağını okur, özetleri hesaplar, sahne manifestini ve iş kimliğini türetir, canary ön kontrolünü çalıştırır ve değişmez plan özetini (parmak izi dahil) döndürür.
- Onay kuyruğuna, rezervasyona, işe, render'a veya içerik kaydına yazmaz. Tam senaryo, dosya yolu veya gizli değer göstermez. İlk yükleme yalnız GET'tir ve taslak isteği içermez.
- "Submit for approval" görünür ama devre dışıdır: "Approval submission is intentionally disabled in this phase".
- Canary ön kontrolü (`canary-preflight/1`) dardır ve ayrıdır: kill switch, dil, kaynak bütünlüğü, iddia güvenliği, gizli değer taraması. Genel içerik ön kontrolü değişmedi (otomatik video ertelenir).

## 9. Bu görevde nasıl doğrulandı
- Node: sahte adaptörler, sahte süreç, bellek içi depo, geçici DB ve geçici klasörde yer tutucu baytlar.
- Python köprüsü: Studio Python'u ile çalıştırılan öz-test (yalnız standart kütüphane, yer tutucu baytlar; ses sentezi, ffmpeg veya ağ yok). `studio.py` yalnız sözdizimi olarak ayrıştırıldı.
- **Çalıştırılmayanlar:** `studio.py` içindeki canary dalı (ffmpeg gerektirir), gerçek Kokoro çağrısı, gerçek ffprobe, gerçek render. Bunlar ilk gerçek canary ile doğrulanacaktır.

## 10. Gerçek çalıştırma için kalanlar (her biri ayrı karar)
1. Üç kod kapısının açılması.
2. Onay isteğini oluşturan akış: "Submit for approval" bugün devre dışı ve `video_canary_render` ajana kapalı; taslağın ürettiği birebir girdiyi onay kuyruğuna yazan bir uç yoktur.
3. Belirli aday, konu, başlık ve yerel senaryo kaynağı seçimi.
4. İlk çalıştırmada gözlem: `studio.py` canary dalı ve gerçek ffprobe ölçümü ilk kez orada çalışacaktır.

## 11. Geri alma
`git revert` ile ilgili commit'ler geri alınır ve Mergen resmi olarak yeniden başlatılır. DB'de geri alınacak kayıt, diskte silinecek çıktı yoktur.
