# MERGEN OS — FEATURE STATUS REPORT · Canary Execution Enablement

> Değişmez (immutable) rapor. Sonradan düzeltme gerekirse dosyanın sonuna tarihli "Correction" bölümü eklenir.
> Gerçek canary render için gereken onay, bütçe ve köken altyapısı hazırlandı. **Onay isteği, Kokoro seslendirmesi, ffmpeg/alt süreç, MP4, yükleme, OAuth veya yayın GERÇEKLEŞMEDİ.**
> `video_canary_render` aracı canlıda hiç çağrılmadı. Sosyal hesap, otomatik video, yorum/DM veya trade işlemi yapılmadı.

## Report header
- **Timestamp:** 2026-10-04 19:05
- **Phase:** Canary Execution Enablement — `video_canary_render` araç kaydı (write), tek kullanımlık birebir onay bağlama, `local_kokoro_video_canary_v1` bütçe politikası, YouTube Kokoro köken kapısı, HUD salt-okunur durum, resmi yeniden başlatma
- **Commit hashes:** `02759af` (araç + bütçe + köken kapısı), `7c15899` (HUD + testler) · belge commit'i = bu raporu içeren commit
- **Baseline and final system state:** önce Mergen PID 20412 (17:48:56) · test modu PID 11256 (19:00:36, kapatıldı) · sonra **PID 20280** (19:01:10 normal açılış), portlar 3000/3100, 8012; Kokoro ses sunucusu 8769 (değişmedi); Chatterbox süreci yok
- **Kill switch:** false → false (değiştirilmedi)
- **Trader:** paper / enabled → aynı; ayar hash'i `f73b35f09ede`, portföy hash'i `08a121722d3a`, emir 13 → 13
- **Scheduler/workflow state:** 82 satır / 18 etkin; tanım hash'i `31f08df315a8` aynı; `next_run` / `last_run` hash'leri aynı; gecikmiş 0
- **External action count:** 0

## Scope delivered versus requested
| İstenen | Durum |
|---|---|
| 1. `video_canary_render` aracı, `risk: write`, katı girdi | **yapıldı** (ajana kapalı: `internalOnly`) |
| 2. Onay bağlama: birebir, tek kullanımlık | **yapıldı** (mevcut onay kuyruğu; yeni mekanizma yok) |
| 3. Dar bütçe politikası `local_kokoro_video_canary_v1` | **yapıldı** (kod sözleşmesi; tüketim yok) |
| 4. YouTube köken kapısı Kokoro'ya göre | **yapıldı**; yükleme/yayın açılmadı |
| 5. HUD salt-okunur görünürlük | **yapıldı** |
| 6. Testler | **yapıldı** (8 yeni test) |
| 7. Yedek, test modu, normal mod, 90 sn gözlem | **yapıldı** |
| Gerçek araç çalıştırma, onay isteği, render | **yapılmadı** (talimat gereği kapsam dışı) |

## Tool registry and write-risk proof
- `services/core/tools.js`: `{ name: 'video_canary_render', risk: 'write', internalOnly: true }`; gövde `services/video/canary-tool.js` (`video-canary-tool/1`).
- `write` riski mevcut onay kuyruğuna düşer (`agent.js`: `APPROVAL_RISKS = write | external | money`). `internalOnly` olduğu için LLM/ajan araç listesinde ve hiçbir uzman ajanın listesinde yoktur; ajan kendi başına onay isteği oluşturamaz.
- Girdi (26 bağlayıcı alan + isteğe bağlı `reason`): aday veya kaynak özeti, iş kimliği, başlık, senaryo özeti (SHA-256), kısa senaryo özeti (≤160 karakter), dil, ses, sağlayıcı, bağlam, karakter sayısı, sıralı parça özetleri, tahmini süre, tahmini maliyet, bütçe politikası, bütçe tavanı, ön kontrol kimliği/özeti, çıktı kökü (`job:<iş>`), hedef, temizlik politikası, politika sürümü, Kokoro manifest özeti, `noUpload` / `noPublicPublish` / `noOAuth`.
- Reddedilenler: eksik/bilinmeyen alan (`VIDEO_CANARY_INPUT_INVALID`); tam senaryo, yol, adres, gizli değer (`VIDEO_RAW_CONTENT_REJECTED`); klonlama/yedek/yeniden deneme/toplu iş alanı (`VOICE_CLONING_BLOCKED`); dil (`VIDEO_LOCALE_NOT_SUPPORTED`); ses (`KOKORO_VOICE_LOCALE_MISMATCH`); sağlayıcı (`VOICE_PROVIDER_NOT_APPROVED`); bağlam (`VOICE_CONTEXT_NOT_APPROVED`); hedef/kök (`VIDEO_DESTINATION_NOT_APPROVED`); bayraklar (`VIDEO_CANARY_FLAGS_REQUIRED`); 45–60 sn dışı süre (`VIDEO_CANARY_DURATION_INVALID`); ön kontrol (`CONTENT_PREFLIGHT_REQUIRED`); bütçe (`VIDEO_BUDGET_POLICY_REQUIRED`); manifest (`VOICE_MODEL_UNVERIFIED`); kill switch (`KILL_SWITCH_ACTIVE`); iddia güvenliği (`VIDEO_CLAIM_SAFETY_FAILED`).
- Gövde sırası: kill switch → girdi → bütçe → onay eşleşmesi → onayın tüketilmesi → **dur**: `CANARY_EXECUTION_NOT_YET_APPROVED_FOR_RUN`. Gövdede Kokoro çağrısı, alt süreç, dosya yazımı, ağ veya kuyruk yazımı yoktur (kaynak taramasıyla sınanır).

## Approval binding matrix
| Durum | Sonuç |
|---|---|
| Onay kaydı yok | `VIDEO_JOB_APPROVAL_REQUIRED` |
| Kayıt başka araca ait / bekleyen değil (done, rejected, failed) / kimlik geçersiz / argüman bozuk | `VIDEO_JOB_APPROVAL_REQUIRED` |
| 26 bağlayıcı alandan herhangi biri farklı (her biri ayrı sınandı) | `VIDEO_JOB_APPROVAL_REQUIRED` |
| Argümanlar birebir aynı değil (ör. sonradan `reason` eklendi) | `VIDEO_JOB_APPROVAL_REQUIRED` |
| Kuyruk okunamıyor | `VIDEO_JOB_APPROVAL_REQUIRED` (fail-closed) |
| Birebir eşleşen bekleyen onay | onay tüketilir → `CANARY_EXECUTION_NOT_YET_APPROVED_FOR_RUN` (render yok) |
| Aynı onay ikinci kez | `VIDEO_JOB_APPROVAL_REQUIRED` veya `VIDEO_APPROVAL_ALREADY_CONSUMED` |
| Geçersiz girdi / aşılmış bütçe / kill switch | onaya bakılmadan reddedilir; onay tüketilmez |
- Bağlayıcı alanlar: aday, kaynak özeti, iş kimliği, başlık, senaryo özeti (hash), senaryo kısa özeti, dil, ses, sağlayıcı, bağlam, karakter sayısı, parça özetleri, tahmini süre, tahmini maliyet, bütçe politikası, bütçe tavanı, ön kontrol kimliği ve özeti, çıktı kökü, hedef, temizlik politikası, politika sürümü, Kokoro manifest özeti, üç bayrak.
- Mekanizma: mevcut `approvals` tablosu ve `agent.decide` (yeni tablo/sistem yok). Karar verilen kayıt `pending` olmaktan çıktığı için yeniden kullanılamaz; ayrıca süreç içi tüketim kaydı tutulur.
- Geçici DB'de uçtan uca sınandı: istek → onay → araç `failed / CANARY_EXECUTION_NOT_YET_APPROVED_FOR_RUN`, içerik kaydı 0, dosya 0. **Canlıda onay isteği oluşturulmadı** (onay 58 → 58, bekleyen 0).

## Budget policy matrix (`local_kokoro_video_canary_v1`)
| Alan | Değer |
|---|---|
| maxCanaryCount | 1 |
| Süre | 45–60 sn (`maxDurationSeconds: 60`) |
| maxNarrationChars | 1100 |
| maxChunks | 8 |
| maxRenderMinutes | 15 |
| maxDiskBytes | 200 MB |
| maxEstimatedCost | 0 USD (yerel hesaplama; ücretli servis yok) |
| allowedProvider / allowedLocales | `kokoro_local` / `en-US`, `en-GB` |
| allowedContext / allowedDestination | `approved_video_canary` / `local_review_only` |
| singleUse / approvalValidHours | true / 24 |
| requireApproval / requireKillSwitchFalse | true / true |
| retry, batch, externalApi, upload, publicPublish, oauth | hepsi false |
- Eksik veya belirsiz (politika kimliği, tavan, maliyet, süre, karakter, parça, tüketim sayısı, kill switch durumu, kapsam dışı sağlayıcı/dil/bağlam/hedef, süresi dolmuş onay): `VIDEO_BUDGET_POLICY_REQUIRED`.
- Sınır aşımı (ikinci canary, süre, karakter, parça, render süresi, disk, maliyet, tavan): `VIDEO_CANARY_BUDGET_EXCEEDED`.
- Politika saf bir kod sözleşmesidir (`services/video/canary-budget.js`); saat, ortam veya DB okumaz, hiçbir şey tüketmez (`liveConsumption: false`). Canlı bütçe durumu değişmedi: içerik ön kontrolü hâlâ belirsiz bütçeyle erteler.

## YouTube provenance guard proof
- `services/youtube-contract.js`: `narrationProvenance` ve `publishGate` eklendi (saf). `youtube_publish` içindeki sabit `chatterbox_local` kontrolü kaldırıldı.
- Kabul koşulları: sağlayıcı `kokoro_local`; manifest doğrulanmış ve özeti güncel manifestle aynı; bağlam `approved_video_canary` / `approved_video_render`; tüketilmiş onay + bağlama özeti; iş kimliği; gerçek dosya üzerinde geçmiş kalite kapısı; dosya özeti kayıtla aynı.
- Kapı sırası: gizlilik geçersiz `YT_PRIVACY_INVALID` → `public` **her durumda** `YOUTUBE_PUBLIC_PUBLISH_BLOCKED` → köken `YT_VIDEO_JOB_NOT_APPROVED [ayrıntı kodu]` → bağlantı yok `YOUTUBE_NOT_CONNECTED` → birebir bekleyen yükleme onayı yok `YOUTUBE_UPLOAD_APPROVAL_REQUIRED`.
- Chatterbox, Edge-TTS, bulut ve bilinmeyen sağlayıcı reddedilir. Yükleme öncesi uzak dosya indirme yolu kaldırıldı (dosya yalnız yerelden okunur).
- Canlı: YouTube `not_connected`; bu köken kaydını taşıyan içerik yok (hiç canary üretilmedi). OAuth başlatılmadı, yükleme ucu açılmadı, ağ çağrısı yapılmadı. Uyumluluk: `public` hata metni eski kodu da içerir (`YT_PUBLIC_REQUIRES_SEPARATE_APPROVAL`).

## HUD read-only proof
- `/video-launch` canary kartı: `video_canary_render` — "Registered" / "Write approval required" / "Execution not enabled"; "Budget policy: Local Kokoro Video Canary v1 · Single canary · Local review only"; "Upload: Not connected · Disabled"; "Public publish: Blocked"; "No canary has been created or rendered."; Kokoro `en-US · am_michael`, `en-GB · bm_george`; Chatterbox ve Edge-TTS satırları (devre dışı / yedek yok) değişmedi.
- Düğmeler: "Prepare canary video" ve "Request approval" **devre dışı** ve hiçbir işleme bağlı değil. Yükleme/yayın/OAuth düğmesi yok. Sayfadaki tek etkin düğme mevcut ses denemesidir.
- Yeni route yok; durum `GET /api/video-launch/status` içindeki `canary.tool`, `canary.budget`, `canary.uploadState`, `canary.publicPublishState` alanlarından okunur. 10 yeni çeviri satırı (12 dil).
- Tarayıcı (tıklama yok), izole ve canlı: en/tr/ar × 375/720/1280/1440; yatay taşma yok, Arapçada RTL, GET dışı istek 0, dış adres 0, yasak kontrol metni 0. İzole çalıştırmalardan birinde tek bir yüklemede bir konsol hatası görüldü; ardışık iki izole çalıştırmada ve canlı çalıştırmada (36 yükleme) tekrarlanmadı, nedeni belirlenemedi.

## Backup and restart proof
- Yedek: `backups/manual/2026-10-04-1900-pre-canary-execution-enablement`; boyut + SHA-256 eşleşti; `integrity_check` ok; 79 tablo. Yol kapısı 7/7 geçersiz yolu reddetti.
- Kapatma: süreç zinciri doğrulandı, Ctrl+C, portlar kapandı.
- Test modu (PID 11256, yalnız GET): araç `registered`, `write`, `not_enabled`; bütçe `consumed: 0`; durum farkı yok.
- Normal mod (PID 20280): `/`, `/video-launch`, `/voice-packs`, `/launch` 200; Kokoro kullanılabilir; Chatterbox `experimental_disabled`; Edge-TTS kapalı, yedek değil; LLM `gemini:gemini-2.5-flash`, otomatik yedek yok.

## Stability observation (normal mod, 90 sn, 10 sn aralık)
- 10 ölçüm. Tek fark: `trend_seen` 428 → 429 (Trend Radar'ın olağan taraması; eşik altı başlık, içerik kaydı yok). Görev başından sona toplam: 427 → 429.
- Değişmeyenler: kill switch false, onay 58 (bekleyen 0), proof 310, denetim 2044, emir 13, içerik 56, LLM 9, tablo 79, şema hash'i `6dd6308e0961`, zamanlama tanımları, trader ayarı/portföyü, 38 skill.
- ffmpeg süreci 0; Chatterbox süreci 0.

## ACTIVE — Production Ready
| Feature | State |
|---|---|
| `video_canary_render` araç kaydı (write, ajana kapalı) | Canlı; yürütme etkin değil |
| YouTube Kokoro köken kapısı | Canlı; yükleme kapalı, `public` engelli |
| Video Launch durum satırları | Canlı (salt-okunur) |

## ACTIVE — Sandbox / Local Only
| Feature | State |
|---|---|
| Canary bütçe politikası | Kod sözleşmesi; tüketim yok |
| Onay bağlama | Sahte kuyruk ve geçici DB ile sınandı; canlıda onay isteği yok |

## IN PROGRESS
| Feature | Remaining |
|---|---|
| Tek yerel canary render | Aday/konu/senaryo seçimi; ayrı açık onay; gerçek seslendirme/render adaptörleri; `REAL_RENDER_ENABLED`; onay isteğini oluşturan HUD akışı; bütçe tüketim kaydı |

## PLANNED — Not Implemented
| Feature | Dependency |
|---|---|
| Kalıcı canary iş ve bütçe tüketim kaydı | Ayrı karar (yeni tablo gerektirir) |
| YouTube asgari kapsamlı bağlantı ve private/unlisted yükleme yürütmesi | Ayrı onaylar |

## EXPLICITLY EXCLUDED
| Feature | Reason |
|---|---|
| Herkese açık yayın | Araç düzeyinde engelli |
| Chatterbox, Edge-TTS, bulut TTS, yedek sağlayıcı | Devre dışı / kapalı |
| Yeniden deneme, toplu video, Trend Radar otomatik render | Kesin sınır |
| OAuth, sosyal hesaplar, yorum/DM, trade | Bu görevin dışında |

## Tests
- Yeni: `tests/canary-execution.test.js` — 8 test (araç kaydı ve şema; girdi doğrulaması; onay bağlama, tek kullanım ve geçersiz kılma; geçici DB'de `agent.decide` akışı; bütçe politikası; YouTube köken kapısı; `youtube_publish` aracı; HUD). Testlerde ağ çağrısı 0, alt süreç 0.
- Güncellenen: `tests/chatterbox-youtube.test.js` (`youtube_publish` testi yeni köken kapısına uyarlandı; Chatterbox kökenli içerik artık reddedilir).
- Tam paket (`npm run test:report`): **461 / 461 geçti, 0 başarısız** (önceki 453 + 8). Commit'ler tam paket geçtikten sonra atıldı.

## Secret scan
- `--staged` (her commit): 0 bulgu · `--repo`: 0 bulgu (698 dosya).

## License state
- Yeni model, paket veya indirme yok. `package.json`, `package-lock.json`, `studio/requirements.txt` hash'leri aynı. Kokoro manifesti değişmedi.

## Risk
- `youtube_publish` davranışı sıkılaştı: eski (Chatterbox) köken kaydıyla veya bekleyen birebir onay olmadan yükleme artık mümkün değil. Canlıda YouTube bağlı olmadığından etkilenen akış yok.
- Araç kayıtlı olduğu için, onay isteği oluşturan bir akış eklendiğinde kullanıcı onayı aracı çalıştırır; gövde bu aşamada her durumda render'sız durur.

## Approval requirements
- Tek yerel canary render: ayrı açık onay (kontrol listesi: `docs/VIDEO-CANARY-CONTRACT.md` §12).
- YouTube bağlantısı, yükleme, herkese açık yayın, kalıcı iş/bütçe kaydı: her biri ayrı onay.

## Known limitations
- Gerçek canary hiç çalıştırılmadı; kalite sözleşmesi gerçek dosyayla sınanmadı.
- Bütçe tüketimi kalıcı değildir; "tek canary" sınırı için tüketim sayısını çağıran verir. Gerçek çalıştırmadan önce kalıcı bir sayaç kararı gerekir.
- Onayın tek kullanımlığı, mevcut kuyruğun durum geçişine (pending → done/failed) ve süreç içi kayda dayanır.
- Onay isteğini oluşturan HUD akışı yok ("Request approval" devre dışı).
- Köken kaydını (`qc.narration`) yazan bir render hattı henüz yok.

## Rollback
```
git revert <belge commit'i> 7c15899 02759af
```
- Ardından resmi Mergen yeniden başlatması. Kokoro ses sunucusu etkilenmez.
- Acil durum: HUD'deki kill switch düğmesi veya `POST /api/guard {"killSwitch":true}`.
- DB'de geri alınacak kayıt, diskte silinecek çıktı yok. Tam geri dönüş için yukarıdaki yedek (Mergen kapalıyken).

## No-change guarantees
- Kill switch, trader, workflow/schedule/`next_run`, 38 skill, Faz 3, Skill Factory, connectors, onay 58, proof 310, DB şeması (79 tablo), Revenue Engine, bağımlılıklar: değişmedi.
- Voice replies davranışı, Kokoro-only politikası, render kapısı (`REAL_RENDER_ENABLED = false`), Chatterbox kurulum klasörü: değişmedi.

## Next safe phase
- Otomatik başlayan bir sonraki adım yok. Sıradaki iş ayrı onay ister: belirli bir aday/konu/senaryo için tek bir yerel canary render.

## Correction — 2026-10-05
- Bu rapordaki "testlerde alt süreç 0" ifadesi yalnız bu fazın kendi test dosyaları için doğrudur. Tam test paketinde, daha önceden var olan `tests/f4-longform-pipeline.test.js` geçici klasöre karşı iki gerçek `longform.py render` Python süreci başlatır; süreçler ilk seslendirme çağrısında `VOICE_EXPORT_BLOCKED` ile yaklaşık bir saniyede biter (ffmpeg, ses, ağ veya canlı veri yok; artık süreç kalmaz).
- Canlı sistemle ilgili beyanlar (onay, içerik, render, yükleme yok) etkilenmez. Ayrıntı: `docs/PHASE-REPORTS/2026-10-05-canary-runnable-pipeline.md`.
