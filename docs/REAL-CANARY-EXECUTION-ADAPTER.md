# Real Canary Execution Adapter — tek onaylı İngilizce yerel Kokoro video canary

> **EMEKLİ (2026-10-17):** eski kısa video deneme hattı (canary) kullanıcı kararıyla kaldırıldı; bu belge tarihseldir. Kod, araç (`video_canary_render`), HUD sayfaları (`/video-launch`, `/video-quality`) ve testler silindi. Videolar yalnız Studio / uzun video hattıyla ve seçili Supertonic sesiyle üretilir (`docs/STUDIO-RENDER.md`, `docs/CANARY-KALDIRMA-PLANI.md`). `data/videos/_canary` kullanıcı verisi olarak duruyor.

> Durum (2026-10-05): yürütme adaptörü **kurulu ama varsayılan olarak kapalı**. Gerçek onay isteği, rezervasyon, iş, Kokoro seslendirmesi, ffmpeg/alt süreç veya MP4/ses çıktısı **oluşmadı**.
> Gerçek yürütme, ayrıca onaylanmış birebir bir `CanaryExecutionPlan` gerektirir. Yükleme, OAuth ve herkese açık yayın kapalıdır.
> Bu belgede gizli değer, token, alan adı, e-posta veya kişisel veri bulunmaz.

## 1. Modüller (`services/video/`)
| Dosya | Sürüm | Görev |
|---|---|---|
| `canary-execution-adapter.js` | `video-canary-exec/1` | Plan doğrulama, iş çalışma alanı, seslendirme, render, kalite kapısı, köken özeti, temizlik planı, güvenli duruş |
| `canary-plan.js` | `video-canary-plan/1` | Değişmez `CanaryExecutionPlan`; 26 onay alanına birebir bağ; deterministik özetler |
| `canary-reservation.js` | `video-canary-reservation/1` | Tek kullanımlık bütçe rezervasyonu; mevcut `ops_state` + denetim kaydı |
| `canary-draft.js` | `video-canary-draft/1` | Onay taslağı önizlemesi (yalnız gösterim) |

## 2. Yürütme modu
- `EXECUTION_MODE = 'disabled'` kod içinde sabittir. Ortam değişkeni, ayar veya HUD ile açılamaz.
- Gerçek yürütme yalnız `EXECUTION_MODE === 'real'` **ve** render kapısında `REAL_RENDER_ENABLED === true` iken mümkündür. İkisi de bugün kapalıdır; açmak kod değişikliği ve ayrı onay ister.
- Kapalıyken: gerçek adaptörler oluşturulamaz (`CANARY_EXECUTION_DISABLED`); yalnız sahte (`fake: true`) adaptörlerle kuru çalışma yapılabilir. Kuru çalışma Kokoro'ya, alt sürece, ağa veya (testteki geçici klasör dışında) dosya sistemine dokunmaz.
- `video_canary_render` aracı üretimde değişmedi: birebir onay tüketildikten sonra `CANARY_EXECUTION_NOT_YET_APPROVED_FOR_RUN` ile durur; rezervasyon oluşturmaz.

## 3. Adaptör sınırları
| Yetenek | Kural |
|---|---|
| `validateExecutionPlan` | Deterministik, ağsız; plan + onaylanan girdi + tüketilmiş onay + rezervasyon + canlı durum |
| `createLocalJobWorkspace` | Kök `data/videos/_canary/<iş>` (yerel, git dışı, HUD tarafından sunulmaz). `..`, mutlak dış yol, UNC, junction/symlink ve dolu klasör reddedilir. Kuru çalışmada klasör oluşturulmaz |
| `runNarration` | Parçalar sırayla; sıra ve özetler planla aynı olmalı; parça başına 60 sn zaman aşımı; iptal; yeniden deneme ve yedek yok; geçici ses yalnız iş kökünün `tmp/` altında |
| `runRender` | Yalnız tamamlanmış seslendirme meta verisiyle; 15 dk zaman aşımı; iptal; çıktı yalnız `out/final.mp4`; yükleme/dış adres işareti reddedilir |
| `runProcess` | Kabuk yok (`shell: false`); argümanlar izin listesinden; asgari, gizli değersiz ortam; zaman aşımı/iptalde süreç ağacı sonlandırılır; çıktı redakte edilip kısaltılır |
| `runQualityGate` | 17 kalite kontrolü + 5 köken kontrolü (gerçek modda + 3 dosya kontrolü) |
| `writeProvenanceSummary` | Yalnız özetler ve referanslar; ham senaryo, tam yol, gizli değer yok |
| `createCleanupPlan` | Yalnız plan (uygulamaz). Kalıcı silme yok: reddedilen çıktı karantinaya |
| `failClosed` | `blocked` / `failed` / `cancelled` / `failed_quality_gate`; `retry: false`, `fallback: null`, yükleme yok |
Adaptör hiçbir zaman onay isteği veya rezervasyon oluşturmaz, YouTube/yükleme/yayın çağırmaz, paralel veya toplu iş çalıştırmaz (`CANARY_EXECUTION_BUSY`).

## 4. CanaryExecutionPlan
Alanlar: `executionId`, `videoJobId`, `approvalId`, `approvalFingerprint`, `candidateId` / `sourceContentHash`, `titleHash`, `scriptHash`, `locale`, `voiceId`, `provider`, `context`, `contentPreflightId`, `contentPreflightHash`, `budgetPolicyId`, `budgetCap`, `estimatedRenderCost`, `budgetReservationId`, `kokoroManifestHash`, `orderedChunkHashes`, `narrationCharCount`, `chunkCount`, `estimatedDurationSeconds`, `estimatedRenderSeconds`, `estimatedDiskBytes`, `safeArtifactRootRef`, `cleanupPolicy`, `localReviewOnly`, `noUpload`, `noPublicPublish`, `noOAuth`, `policyVersion`, `killSwitchSnapshot`, `createdAt`, `planCoreHash`, `planHash`.

Onay alanı → plan alanı eşlemesi (26 bağlayıcı alan):
| Onay alanı | Plan alanı |
|---|---|
| `candidateId`, `sourceContentHash`, `videoJobId`, `scriptHash`, `locale`, `provider`, `context` | aynı adla |
| `title` | `titleHash` (SHA-256) |
| `scriptSummary` | `approvalFingerprint` içinde |
| `voice` | `voiceId` |
| `narrationCharCount`, `orderedChunkHashes` (+ `chunkCount`), `estimatedDurationSeconds`, `estimatedRenderCost` | aynı adla |
| `budgetPolicyId`, `budgetCap`, `contentPreflightId`, `contentPreflightHash` | aynı adla |
| `targetArtifactRoot` | `safeArtifactRootRef` |
| `intendedDestination` | `localReviewOnly: true` |
| `cleanupPolicy`, `policyVersion`, `kokoroManifestHash`, `noUpload`, `noPublicPublish`, `noOAuth` | aynı adla |
- `approvalFingerprint` = aracın 26 alan üzerindeki bağlama özeti. `planCoreHash` = yürütme kimliği, rezervasyon kimliği ve zaman damgası dışındaki içerik; rezervasyon buna bağlanır. `planHash` = tüm alanlar.
- Sınırlar: yalnız `en-US`/`am_michael` ve `en-GB`/`bm_george`; 45–60 sn; ≤1100 karakter; ≤8 parça; render ≤15 dk; disk ≤200 MB; maliyet 0; hedef yalnız yerel inceleme; üç bayrak `true`; kill switch kapalı.
- Ret kodları: `CANARY_PLAN_INVALID`, `CANARY_PLAN_HASH_MISMATCH`, `CANARY_PLAN_APPROVAL_MISMATCH`, `CANARY_PLAN_APPROVAL_NOT_CONSUMED`, `CANARY_BUDGET_RESERVATION_REQUIRED` ve araçla ortak kodlar. Ham senaryo, yol, adres, gizli değer, bağlayıcı alanı: `VIDEO_RAW_CONTENT_REJECTED`; yedek/yeniden deneme/toplu/yükleme alanı: `VOICE_CLONING_BLOCKED`.

## 5. Bütçe rezervasyonu
- Depo: **mevcut** `ops_state` anahtar/değer tablosunda tek anahtar (`videoCanaryReservation:local_kokoro_video_canary_v1`); her geçiş mevcut `audit` tablosuna yazılır. Yeni tablo veya migration yok. Tablo yoksa ya da yazılamıyorsa (ör. test modu): `CANARY_BUDGET_RESERVATION_STORAGE_UNAVAILABLE`.
- Kapsam: `planCoreHash` + `approvalId` + `videoJobId`. Durumlar: `reserved` → `consumed` | `released` | `expired`. Geçerlilik 24 saat.
- Tek canary: `reserved` veya `consumed` kayıt varken yeni rezervasyon `VIDEO_CANARY_BUDGET_EXCEEDED`. Tüketilen canary kalıcıdır; yeni hak ayrı bir insan kararı gerektirir.
- **Karar:** tüketim yürütme başlangıcında yapılır ve geri alınmaz. Hata, iptal veya kalite kapısı başarısızlığından sonra rezervasyon `consumed` kalır (otomatik ikinci deneme yok). `released` yalnız yürütme hiç başlamadıysa mümkündür; süresi dolan rezervasyon hakkı tüketmez.
- Kodlar: `CANARY_BUDGET_RESERVATION_REQUIRED`, `…_MISMATCH`, `…_EXPIRED`, `…_REPLAY`.
- Canlıda rezervasyon oluşturulmadı (kayıt 0). Sınır: tek süreçli kullanım varsayılır; birden çok süreç arasında kilit yoktur.

## 6. Kalite ve köken
- Kalite sözleşmesinin 17 kontrolüne ek: `narration_chunk_hashes_match`, `kokoro_manifest_voice_locale_match`, `approval_reservation_plan_match`, `file_size_within_budget`, `no_upload_no_publish_no_oauth`; gerçek ölçümde ayrıca `output_exists`, `regular_file_no_link`, `safe_root_containment`.
- Başarısızlık: `failed_quality_gate`; köken özeti üretilmez; çıktı hiçbir şey için uygun sayılmaz; temizlik planı insan kararı ister.
- Köken özeti YouTube köken kapısının beklediği seslendirme kaydını içerir. Kuru çalışmada `measuredFromRealArtifact: false` olduğundan bu kayıt yükleme kapısından **geçmez**.

## 7. Onay taslağı yüzeyi (`/video-launch`)
- "Approval draft: Incomplete" ve eksik alan listesi; sabit koşullar (yalnız yerel inceleme, yükleme yok, yayın yok, hesap bağlama yok, yeniden deneme/toplu iş/yedek yok).
- "Prepare canary approval draft": alanlar eksikken devre dışı; tamamlandığında yalnız yerel önizlemeyi açar. Onay kuyruğuna yazmaz, iş veya rezervasyon oluşturmaz.
- "Submit for approval": devre dışı ve hiçbir işleme bağlı değil. Yeni route veya POST yok. Tam senaryo gösterilmez (yalnız özet ve kısa özet).
- HUD'de taslak girdisi alan bir form henüz yoktur; bu nedenle canlıda taslak her zaman "Incomplete" görünür.

## 8. Gerçek çalıştırmadan önce açık konular
Hiçbiri bu görevde çözülmedi; her biri ayrı karar ister.
1. **Render girişi önceden üretilmiş sesi kabul etmiyor.** `studio/studio.py` içindeki seslendirme girişi koşulsuz hata verir ve dışarıdan ses dosyası almaz. Gerçek render için bu dosyada dar bir değişiklik gerekir; gerçek çalıştırma olmadan doğrulanamaz.
2. **Render girdisi (`input/job.json`: sahneler ve görseller)** hazırlayan ve onaya bağlayan akış yok; onay yalnız senaryo özetini bağlar.
3. **Senaryo metninin kaynağı:** plan yalnız özet taşır; gerçek seslendirme için parça metinlerini sağlayan (özetle doğrulanan) kaynak tanımlı değil.
4. **Gerçek ölçüm aracı (probe)** enjekte edilir; varsayılan bir gerçek probe bağlı değil.
5. **Temizlik yürütücüsü** yok (yalnız plan).
6. **Onay isteğini oluşturan akış ve taslak girdisi formu** yok.
7. `EXECUTION_MODE` ve `REAL_RENDER_ENABLED` kapalı.

## 9. Geri alma
`git revert` ile ilgili commit'ler geri alınır ve Mergen resmi olarak yeniden başlatılır. DB'de geri alınacak kayıt, diskte silinecek çıktı yoktur.

## 10. Güncelleme — 2026-10-05: Canary Runnable Pipeline
§8'deki açık konuların durumu (ayrıntı: `docs/CANARY-RUNNABLE-PIPELINE.md`):
| # | Konu | Durum |
|---|---|---|
| 1 | Render girişinin önceden üretilmiş sesi kabul etmesi | **Eklendi** (`studio.py` köprüsü + `canary_bridge.py`); Python öz-testiyle sınandı; canary dalı gerçek ffmpeg ile henüz çalıştırılmadı |
| 2 | Render girdisi (sahneler/görseller) ve onaya bağlama | **Eklendi** (SceneManifest; iş kimliği türetimiyle onaya bağlı; girdi stdin'den) |
| 3 | Senaryo metninin kaynağı | **Eklendi** (bellek içi parça-metni çözücü; yerel içerik kaydı) |
| 4 | Gerçek ölçüm aracı | **Eklendi** (ffprobe adaptörü; yalnız sahte süreçle sınandı) |
| 5 | Temizlik yürütücüsü | **Eklendi** (yalnız iş kökü; geçici klasörde sınandı) |
| 6 | Onay isteği akışı ve taslak formu | **Kısmen**: form ve salt-okunur taslak ucu var; kuyruğa yazan gönderim yok (devre dışı) |
| 7 | Kapılar | **Kapalı**; üçüncü bir kapı eklendi (`CANARY_BRIDGE_ENABLED`, Python) |
- §3'teki `createCleanupPlan` satırı güncellendi: `delete_on_fail` başarısız çıktıyı yalnız iş kökünde siler (karantinaya taşımaz); yürütücü `canary-pipeline.executeCleanup`.
- Gerçek yürütme hâlâ yapılmadı.
