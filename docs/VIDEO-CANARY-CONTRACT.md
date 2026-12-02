# Video Canary Contract — onaylı İngilizce seslendirme ve yerel canary (kablolama)

> **EMEKLİ (2026-10-17):** eski kısa video deneme hattı (canary) kullanıcı kararıyla kaldırıldı; bu belge tarihseldir. Kod, araç (`video_canary_render`), HUD sayfaları (`/video-launch`, `/video-quality`) ve testler silindi. Videolar yalnız Studio / uzun video hattıyla ve seçili Supertonic sesiyle üretilir (`docs/STUDIO-RENDER.md`, `docs/CANARY-KALDIRMA-PLANI.md`). `data/videos/_canary` kullanıcı verisi olarak duruyor.

> Durum (2026-10-04): **kablolama hazır, gerçek canary render ÇALIŞTIRILMADI.** Gerçek Kokoro seslendirme çağrısı, ffmpeg/alt süreç, MP4 veya ses dosyası üretilmedi.
> Yükleme, YouTube OAuth ve herkese açık yayın kapalıdır. Trend Radar otomatik render başlatamaz. Edge-TTS, Chatterbox veya bulut yedeği yoktur.
> Bu belgede gizli değer, token, alan adı, e-posta veya kişisel veri bulunmaz.

## 1. Kapsam
- Yalnız İngilizce: `en-US` → `am_michael`, `en-GB` → `bm_george`. Diğer tüm diller: `VIDEO_LOCALE_NOT_SUPPORTED` (erteleme; storyboard/LLM/render yok).
- Tek sağlayıcı: `kokoro_local`. Başka sağlayıcı: `VOICE_PROVIDER_NOT_APPROVED`. Yedek zinciri yok.
- Tek hedef: `local_review_only` (yerel inceleme çıktısı). Başka hedef: `VIDEO_DESTINATION_NOT_APPROVED`.
- İnsan onayı zorunludur ve onay, isteğin tam özetine bağlıdır.

## 2. Modüller (`services/video/`)
| Dosya | Sürüm | Görev |
|---|---|---|
| `narration-contract.js` | `video-narration/1` | Seslendirme isteğinin doğrulanması ve onay bağlama özeti. Saf fonksiyon: ağ, dosya, DB yok |
| `render-gate.js` | `video-render-gate/1` | Render'a götüren her giriş noktasında fail-closed kapı. Genel kapı açık; geçerli istek ve aynı isteğe bağlı onay zorunlu. Canary yürütmesi ayrı kapılarla devre dışı |
| `canary-lifecycle.js` | `video-canary/1` | Bellek içi canary iş durumu makinesi. Yalnız sahte (`fake: true`) adaptör çalıştırır |
| `quality-contract.js` | `video-quality/1` | Canary çıktısı için kalite sözleşmesi (yalnız meta veri üzerinde) |

## 3. Seslendirme isteği
İstek yalnız özet ve referans taşır; ham senaryo, başlık metni, ses/video verisi, tam dosya yolu, adres veya gizli değer taşıyamaz.

Zorunlu alanlar: `requestId`, `videoJobId`, `approvalId`, `sourceCandidateId` (veya `sourceContentHash`), `scriptHash`, `titleHash`, `locale`, `voiceId`, `provider`, `context`, `narrationTextHash`, `chunkPlanVersion`, `orderedChunkHashes`, `estimatedDurationSec`, `targetArtifactRoot` (`job:<kimlik>` biçiminde iş-yerel referans), `intendedDestination`, `contentPreflight { id, result: 'allowed' }`, `budgetPolicy { id, result: 'ok' }`, `killSwitchSnapshot: false`, `requestedAt`, `cancelRef`, `policyVersion`.

İzinli bağlamlar: `approved_video_canary`, `approved_video_render`, `approved_local_upload_preparation`. Canary bağlamında tahmini süre en çok 90 sn.

### Ret kodları
| Kod | Anlam |
|---|---|
| `VIDEO_JOB_CONTEXT_REQUIRED` | İş kimliği yok |
| `VIDEO_JOB_APPROVAL_REQUIRED` | Onay yok, onay bu isteğe ait değil veya içerik onaydan sonra değişti |
| `VIDEO_SOURCE_INTEGRITY_REQUIRED` | Kaynak/senaryo/başlık/parça özetleri eksik veya bozuk |
| `VOICE_CONTEXT_NOT_APPROVED` | Bağlam video bağlamı değil |
| `VOICE_PROVIDER_NOT_APPROVED` | Sağlayıcı `kokoro_local` değil |
| `VIDEO_LOCALE_NOT_SUPPORTED` | Dil `en-US` / `en-GB` değil |
| `KOKORO_VOICE_LOCALE_MISMATCH` | Ses, dilin resmi sesi değil |
| `CONTENT_PREFLIGHT_REQUIRED` | İçerik ön kontrolü `allowed` değil |
| `VIDEO_BUDGET_POLICY_REQUIRED` | Bütçe tanımsız, belirsiz veya engelli |
| `KILL_SWITCH_ACTIVE` | Kill switch açık ya da durumu bilinmiyor |
| `VOICE_MODEL_UNVERIFIED` | Kokoro manifesti doğrulanmadı |
| `VOICE_TRANSPORT_NOT_CONNECTED` | Yerel ses sunucusu sağlıklı değil |
| `VIDEO_DESTINATION_NOT_APPROVED` | Hedef `local_review_only` değil veya çıktı kökü iş-yerel değil |
| `VIDEO_RAW_CONTENT_REJECTED` | Ham metin, yol, adres veya gizli değer alanı |
| `VOICE_CLONING_BLOCKED` | Klonlama, referans ses, ses karışımı veya yedek sağlayıcı alanı |
| `VIDEO_NARRATION_REQUEST_INVALID` | Biçim, süre, politika sürümü veya iptal referansı hatalı |
| `VIDEO_NARRATION_APPROVAL_REQUIRED` | Giriş noktasına seslendirme isteği verilmedi |
| `VIDEO_CANARY_RENDER_NOT_ENABLED` | Canary yaşam döngüsünün sahte olmayan adaptör çalıştırması devre dışı |

## 4. Onay bağlama
- Onay aracı adı: `video_canary_render` (risk: `write`). Araç 2026-10-04 itibarıyla **kayıtlıdır** (§11) ama ajana kapalıdır ve yürütmesi etkin değildir; canlıda onay isteği oluşturulmadı.
- `bindingHash`: iş kimliği, kaynak, senaryo özeti, başlık özeti, dil, ses, sağlayıcı, bağlam, seslendirme özeti, parça özetleri, çıktı kökü ve hedef üzerinden hesaplanır.
- Onaydan sonra senaryo, başlık, dil, ses, bağlam veya kaynak değişirse onay geçersiz olur (`VIDEO_APPROVAL_INVALIDATED`), iş `awaiting_approval` durumuna döner ve eski onay yeniden kullanılamaz.
- Onay metni şunları gösterir: iş kimliği, aday, konu özeti, başlık, senaryo özeti, dil, ses, tahmini süre, karakter ve parça sayısı, hedef ("Local review artifact only"), "No upload", "No public publish", "No sign-in or account connection", temizlik ve geri alma notu. Senaryo metni onay kaydına yazılmaz.

## 5. Yaşam döngüsü
`draft → awaiting_approval → approved → narration_queued → narrating → rendering → quality_check → ready_for_local_review`
Sonlanma durumları: `ready_for_local_review`, `blocked`, `failed`, `cancelled`.
- `draft` ve `awaiting_approval` durumlarında yan etki yoktur (seslendirme, render, onay kaydı, DB, dosya: 0).
- Yalnız `approved` iş çalıştırılabilir. Kill switch her adımdan önce yeniden okunur.
- Canary yaşam döngüsüne sahte olmayan bir seslendirme/render adaptörü verilirse iş `blocked / VIDEO_CANARY_RENDER_NOT_ENABLED` olur; bu dar canary adaptörü genel render kapısından bağımsızdır.
- Hata veya zaman aşımında yeniden deneme ve başka sağlayıcıya geçiş yoktur. İptal sonraki adımı başlatmaz.
- Durum **yalnız bellektedir**: kalıcı iş deposu ve yeni tablo yok. Mergen yeniden başlayınca canary durumu kaybolur. Kalıcı iş kaydı gerekiyorsa ayrı karar gerekir.

## 6. Render kapısı
Kapı şu çağrı yerlerine bağlıdır: `studio.create`, `studio.render`, `content.render`, `video_factory.start`, `longform.create`, `longform.approve_render`, `longform_pipeline.start`, `longform_pipeline.approve_render`, `longform_pipeline.retry`. Araçlar (`content_render`, `create_video`, `studio_create`, `longform_create`) bu servis yöntemlerini çağırdığı için aynı kapıdan geçer.
- Mevcut imzalı içerik ön kontrol bileti şartı aynen sürer; kapı ek bir koşuldur ve storyboard LLM çağrısından, iş dosyasından ve alt süreçten önce çalışır.
- İçerik ön kontrolünün seslendirme yeteneği (`narrationCapability`) bilinçli olarak kapalı bırakıldı: bütçe tanımlansa bile onaysız storyboard/LLM çalışmaz.
- `studio/studio.py` içindeki seslendirme girişi koşulsuz hata verir; `studio/voice.py` video bağlamında İngilizce dışı dili reddeder. Bu dosyalar değişmedi.
- Kokoro adaptöründeki `videoGate` yalnız karar döndürür; ses sunucusuna istek göndermez.

## 7. Kalite sözleşmesi (canary çıktısı)
MP4 · 9:16 dikey · 20–90 sn · ses izi var · ses/video süreleri sıfır değil ve uyumlu (en çok 1.5 sn fark) · seslendirme süresi videoyla uyumlu · altyazı ve senaryo meta verisi · en az iki sahne · boyut 500 KB – 200 MB · SHA-256 · iş-yerel çıktı kökü · gizli değer sızıntısı yok · iddia güvenliği (gelir/garanti vaadi yok) · dış yükleme yok · durum `local_review_only`.
Sözleşme yalnız meta veri üzerinde çalışır; dosya okumaz, araç çalıştırmaz. Bugüne kadar yalnız örnek meta veriyle sınandı (`measuredFromRealArtifact: false`).

## 8. HUD
`/video-launch`: "Kokoro English narration — Available for approved local canary jobs", "Capability wired — no canary created", "Canary state: Not created", "Local review artifact only; upload and public publish are not enabled.", Trend Radar: "Active; no automatic render." "Prepare canary video" düğmesi **devre dışıdır** ("Coming after explicit canary approval") ve hiçbir işleme bağlı değildir. Yeni route veya POST yoktur; durum `GET /api/video-launch/status` içindeki `canary` alanından okunur.

## 9. Sonraki adım: tek bir yerel canary render için ayrı onay
Gerçek render ayrı bir açık kullanıcı kararı ister. Karar verilmeden önce belirli bir aday, konu ve senaryo seçilmelidir. Onay metni şablonu (köşeli alanlar seçim yapıldıktan sonra doldurulur):

```
KARAR — TEK YEREL CANARY RENDER (İngilizce, yalnız yerel inceleme)
Aday: [aday kimliği]            Konu: [tek satır konu özeti]
Başlık: [başlık]                Senaryo özeti (SHA-256): [senaryo özeti]
Dil / ses: [en-US · am_michael | en-GB · bm_george]
Tahmini süre: [20–90] sn        Parça sayısı: [n]
İzin verilen: 1 adet yerel Kokoro seslendirmesi, 1 adet yerel render, kalite kontrolü.
Çıktı: yalnız yerel inceleme dosyası (iş klasörü). Yükleme yok. Herkese açık yayın yok. Hesap bağlama/OAuth yok.
Bütçe: [maliyet politikası kimliği ve sınırı]
Hata durumunda: yeniden deneme yok, yedek sağlayıcı yok; iş "failed" olarak kalır.
Temizlik: reddedilen çıktı [silinir | saklanır].
```

## 10. Geri alma (kablolama)
`git revert` ile ilgili commit'ler geri alınır ve Mergen resmi olarak yeniden başlatılır. DB'de geri alınacak kayıt, dosya sisteminde silinecek çıktı yoktur.

## 11. Canary Execution Enablement (2026-10-04, `02759af`, `7c15899`)
Gerçek render öncesinde eksik kalan dört parça eklendi. **Onay isteği, seslendirme, ffmpeg, MP4, yükleme, OAuth veya yayın gerçekleşmedi.**

### 11.1 Araç: `video_canary_render`
- `services/core/tools.js` içinde `risk: 'write'`, `internalOnly: true` (LLM/ajan araç listesinde yok). Gövde: `services/video/canary-tool.js` (`video-canary-tool/1`).
- Girdi yalnız özet ve referans taşır: `candidateId` veya `sourceContentHash`, `videoJobId`, `title`, `scriptHash`, `scriptSummary` (≤160 karakter), `locale`, `voice`, `provider`, `context` (`approved_video_canary`), `narrationCharCount`, `orderedChunkHashes`, `estimatedDurationSeconds` (45–60), `estimatedRenderCost`, `budgetPolicyId`, `budgetCap`, `contentPreflightId`, `contentPreflightHash`, `targetArtifactRoot` (`job:<iş kimliği>`), `intendedDestination` (`local_review_only`), `cleanupPolicy` (`delete_on_fail` | `retain_for_review`), `policyVersion`, `kokoroManifestHash`, `noUpload`, `noPublicPublish`, `noOAuth` (üçü de `true`).
- Tam senaryo, yol, adres, gizli değer, klonlama/yedek/yeniden deneme/toplu iş alanı reddedilir. Ek kodlar: `VIDEO_CANARY_INPUT_INVALID`, `VIDEO_CANARY_FLAGS_REQUIRED`, `VIDEO_CANARY_DURATION_INVALID`, `VIDEO_CLAIM_SAFETY_FAILED`, `VIDEO_APPROVAL_ALREADY_CONSUMED`, `VIDEO_CANARY_BUDGET_EXCEEDED`.
- Gövde sırası: kill switch → girdi → bütçe → onay eşleşmesi → onayın tüketilmesi → `CANARY_EXECUTION_NOT_YET_APPROVED_FOR_RUN`. Gerçek seslendirme/render bağlı değildir.

### 11.2 Onay bağlama
- Mevcut onay kuyruğu kullanılır (`approvals` tablosu, `agent.decide`). Araç yalnız **aynı araç + birebir aynı argümanlarla bekleyen** bir kayıt varken ilerler.
- 26 bağlayıcı alanın herhangi biri değişirse eski onay geçersizdir. Onay tek kullanımlıktır: karar verilen kayıt yeniden kullanılamaz; ayrıca süreç içi tüketim kaydı vardır.
- Geçersiz girdi, aşılmış bütçe veya açık kill switch durumunda onaya bakılmaz ve onay tüketilmez.

### 11.3 Bütçe politikası `local_kokoro_video_canary_v1`
- `services/video/canary-budget.js` (saf kod sözleşmesi; tablo/DB yok; hiçbir şey tüketmez).
- 1 canary · 20–90 sn · en çok 1300 karakter · 10 parça · 15 dk render · 200 MB disk · tahmini maliyet 0 (ücretli servis yok) · yalnız `kokoro_local`, `en-US`/`en-GB`, `approved_video_canary`, `local_review_only` · tek kullanımlık, onay 24 saat geçerli · yeniden deneme/toplu iş/dış API/yükleme/yayın/OAuth yok.
- Eksik veya belirsiz: `VIDEO_BUDGET_POLICY_REQUIRED`. Sınır aşımı: `VIDEO_CANARY_BUDGET_EXCEEDED`.
- Canlı bütçe tüketimi gerçek canary çalıştırmasıyla birlikte ayrı onayda yapılır. Tüketim sayısı kalıcı tutulmaz; bu gerçek çalıştırmadan önce çözülmesi gereken açık konudur.

### 11.4 Köken kaydı (yükleme için)
Canary çıktısının ileride yüklenebilmesi için içerik kaydında şu seslendirme kaydı bulunmalıdır: `provider: kokoro_local`, `context`, `manifestVerified: true`, `manifestHash`, `approvalId`, `bindingHash`, `approvalConsumed: true`, `videoJobId`, `quality { pass, qualityVersion, measuredFromRealArtifact: true }`, `artifactSha256`. Ayrıntı: `docs/YOUTUBE-UPLOAD-PUBLISH-CONTRACT.md` §8. Bu kaydı yazan bir render hattı henüz yoktur.

### 11.5 HUD
`/video-launch`: araç "Registered / Write approval required / Execution not enabled"; bütçe "Local Kokoro Video Canary v1 · Single canary · Local review only"; "Upload: Not connected · Disabled"; "Public publish: Blocked"; "No canary has been created or rendered." "Prepare canary video" ve "Request approval" devre dışıdır.

## 12. Gerçek canary onayı için kontrol listesi
Aşağıdaki alanların tamamı belirlenmeden onay istenmez. Sistem tarafından sabit olanlar doldurulmuştur; köşeli alanlar aday seçilince belirlenir.

| Alan | Değer |
|---|---|
| Aday (`candidateId`) | [seçilecek] |
| Konu | [seçilecek — tek satır] |
| Başlık (5–100 karakter, iddia içermez) | [seçilecek] |
| Senaryo özeti (`scriptHash`, SHA-256) | [senaryo yazılınca hesaplanır] |
| Dil / ses | `en-US` · `am_michael` (varsayılan) veya `en-GB` · `bm_george` |
| Süre | 20–90 sn |
| Parça sayısı | en çok 10; en çok 1300 karakter |
| Bütçe | `local_kokoro_video_canary_v1`; tavan 0 USD (yerel); 1 canary |
| Çıktı kökü | `job:<videoJobId>` (yalnız yerel inceleme) |
| Temizlik politikası | `retain_for_review` veya `delete_on_fail` [seçilecek] |
| Ön kontrol | `allowed` sonucu ve özeti [o an üretilir] |
| Kokoro manifest özeti | çalıştırma anında hesaplanır ve doğrulanır |
| Bayraklar | `noUpload`, `noPublicPublish`, `noOAuth` = true |

Ayrıca canary gerçek çalıştırmasından önce ayrı kararla çözülmesi gerekenler: canary yürütme modu ve Python köprüsünün etkinleştirilmesi, onay isteğini oluşturan akış ve bütçe tüketiminin nerede kaydedileceği. Genel `REAL_RENDER_ENABLED` kapısı artık açıktır; tek başına canary'yi etkinleştirmez.

## 13. Geri alma (execution enablement)
`git revert 7c15899 02759af` ve resmi Mergen yeniden başlatması. DB'de geri alınacak kayıt yoktur.

## 14. Real Canary Execution Adapter (2026-10-05, `2f74ed5`, `5b8d0ea`)
- Yürütme adaptörü, `CanaryExecutionPlan`, tek kullanımlık bütçe rezervasyonu ve onay taslağı yüzeyi eklendi. Ayrıntı: `docs/REAL-CANARY-EXECUTION-ADAPTER.md`.
- **Canary adaptörü kapalıdır** (`EXECUTION_MODE = 'disabled'`, `CANARY_BRIDGE_ENABLED = False`). Genel render kapısı açık olsa da bu canary yürütme yolunu etkinleştirmez. Gerçek onay isteği, rezervasyon, iş, seslendirme, render veya çıktı oluşmadı.
- §11.3'teki açık konu çözüldü: bütçe tüketimi artık kalıcıdır (mevcut `ops_state` + denetim kaydı; yeni tablo yok). Tüketim yürütme başlangıcında yapılır ve hata/iptal sonrası geri alınmaz.
- `video_canary_render` üretimde değişmedi: onay tüketildikten sonra `CANARY_EXECUTION_NOT_YET_APPROVED_FOR_RUN` ile durur ve rezervasyon oluşturmaz.
- HUD: "Prepare canary video" → "Prepare canary approval draft" (alanlar eksikken devre dışı; yalnız yerel önizleme); "Request approval" → "Submit for approval" (devre dışı).
- Gerçek yürütme, ayrıca onaylanmış birebir bir `CanaryExecutionPlan` ve `docs/REAL-CANARY-EXECUTION-ADAPTER.md` §8'deki açık konuların çözümünü gerektirir. Yükleme, OAuth ve herkese açık yayın kapalıdır.

## 15. Canary Runnable Pipeline (2026-10-05, `2a4e16d`, `cb8ed6d`)
- Sistem teknik olarak canary'ye hazır, ancak üç kod kapısı kapalı. Gerçek yürütme yapılmadı. Ayrıntı: `docs/CANARY-RUNNABLE-PIPELINE.md`.
- `video_canary_render` girdisine bağlayıcı OLMAYAN iki yardımcı alan eklendi: `scriptSource` (`content:<kimlik>`) ve `scenePreset`. 26 bağlayıcı alan ve parmak izi değişmedi. Bütünlük: kaynak metni `scriptHash` ile, sahne düzeni manifest özetinden türetilen `videoJobId` ile doğrulanır.
- İş klasörü alt dizinleri: `input/`, `work/` (geçici ses ve render), `out/` (çıktı, köken dosyası) + iş işareti.
- Temizlik planındaki `delete_on_fail` eylemi artık `delete_failed_output`'tur (yalnız iş kökünde); §8'deki "karantinaya taşı" ifadesinin yerini alır.
- HUD: onay taslağı formu eklendi; "Submit for approval" devre dışı ("Approval submission is intentionally disabled in this phase").
- Onay isteği, rezervasyon, seslendirme, ffmpeg/ffprobe, MP4, yükleme, OAuth veya yayın yok. Gerçek çalıştırma ayrı onay ister.

## 16. Weekend Test Mode (2026-10-05, `a6eee5d`)
- Durum: `armed_requires_exact_approval`. Üç kod kapısı kapalı kalır; gerçek yürütme yalnız **tek seferlik kapı belirteci** ile mümkündür (`services/video/canary-gate-token.js`).
- Belirteç: tüketilmiş onay + tüketilmiş rezervasyon + etkin test modu + kapalı kill switch olmadan üretilemez; onay kimliği, plan özeti, rezervasyon kimliği ve iş kimliğine bağlıdır; yalnız bellekte tutulur; 25 dk; tek çalıştırma; her sonuçta kapanır.
- Onay isteği: `POST /api/video-launch/canary-submit` (yalnız yerel HUD, yalnız test modu, yalnız geçerli taslak, tek bekleyen istek). Yalnız onay kuyruğuna kayıt ekler; hiçbir şey çalıştırmaz.
- Onay verildiğinde araç, rezervasyondan **önce** ön koşulları denetler (sahne düzeni, senaryo kaynağı özeti, ffprobe, Studio Python'u, yerel ses sunucusu); böylece eksik bir ön koşul tek hakkı tüketmez.
- Test modu kapalıyken davranış öncekiyle aynıdır (`CANARY_EXECUTION_NOT_YET_APPROVED_FOR_RUN`).
- Gerçek canary çalıştırılmadı.

## 17. İlk gerçek çalıştırma (2026-10-05 18:30–18:33)
- Onay #59 kullanıcı tarafından HUD'da verildi; iş `canary-76f46319ded9f8e430e37b31`; kaynak `content:57`.
- Sonuç: `CANARY_READY_FOR_LOCAL_REVIEW` — 51,17 sn, 6 058 999 bayt, kalite kapısı geçti (gerçek dosyadan ölçüm). Seslendirme 7 parça / 47,36 sn.
- Rezervasyon `consumed`; tek hak kullanıldı. Belirteç `used`; üç kod kapısı kapalı kaldı.
- Çıktı yalnız yerel inceleme kökünde; yükleme, OAuth, yayın yok. Ayrıntı: `docs/PHASE-REPORTS/2026-10-05-first-real-local-canary-execution.md`.
- Düzeltilen kusur: çalışan onay için ikinci karar (`339de69`). Açık kusur: özetteki `finishedAt` değeri `startedAt` ile aynı.
