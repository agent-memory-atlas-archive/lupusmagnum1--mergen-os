# MERGEN OS — FEATURE STATUS REPORT · Approved English Video Narration + Local Canary Wiring (Aşama 2)

> Değişmez (immutable) rapor. Sonradan düzeltme gerekirse dosyanın sonuna tarihli "Correction" bölümü eklenir.
> **Kablolama hazır; gerçek canary render ÇALIŞTIRILMADI.** Gerçek Kokoro seslendirme çağrısı, ffmpeg/alt süreç, MP4 veya ses dosyası üretilmedi.
> YouTube OAuth, yükleme, herkese açık yayın, sosyal hesap, otomatik video, yorum/DM veya trade işlemi yapılmadı.

## Report header
- **Timestamp:** 2026-10-04 17:52
- **Phase:** Aşama 2 — onaylı İngilizce video seslendirme sözleşmesi, fail-closed render kapısı, bellek içi canary yaşam döngüsü, kalite sözleşmesi, HUD durum kartı, resmi yeniden başlatma
- **Commit hashes:** `fedc972` (sözleşme + kapı + yaşam döngüsü), `29a02f1` (HUD + testler), `cbb0335` (ön kontrol dil iletimi düzeltmesi) · belge commit'i = bu raporu içeren commit
- **Baseline and final system state:** önce Mergen PID 8028 (15:59:46) · test modu PID 15628 (17:44:56, kapatıldı) · normal PID 11040 (17:45:25) · düzeltme commit'inden sonra **PID 20412** (17:48:56 normal açılış), portlar 3000/3100, 8012; Kokoro ses sunucusu 8769 (yeniden başlatılmadı, değişmedi); Chatterbox süreci yok
- **Kill switch:** false → false (değiştirilmedi)
- **Trader:** paper / enabled → aynı; ayar hash'i `f73b35f09ede`, portföy hash'i `08a121722d3a`, emir 13 → 13
- **Scheduler/workflow state:** 82 satır / 18 etkin; tanım (`31f08df315a8`), `next_run`, `last_run` hash'leri aynı; gecikmiş 0
- **External action count:** 0

## Scope delivered versus requested
| İstenen | Durum |
|---|---|
| 2A Video seslendirme sözleşmesi (alanlar, ret kodları, ham metin/gizli değer/klonlama reddi) | **yapıldı** (`video-narration/1`) |
| 2B Onay bağlama ve değişiklikte onayın düşmesi | **yapıldı** (sözleşme düzeyinde; `video_canary_render` aracı kayıtlı değil, canlı onay isteği yok) |
| 2C Canary yaşam döngüsü | **yapıldı** (bellek içi; yalnız sahte adaptörlerle) |
| 2D Render giriş noktalarında kapı | **yapıldı** (9 çağrı yeri; araçlar bu yöntemler üzerinden) |
| 2D Kalite sözleşmesi | **yapıldı** (yalnız meta veri; gerçek çıktı ölçülmedi) |
| 2E HUD durum kartı, devre dışı "Prepare canary video" | **yapıldı** |
| `VIDEO_LOCALE_NOT_SUPPORTED` ön kontrol ertelemesi | **yapıldı** |
| 2F Testler | **yapıldı** (9 yeni test) |
| 2G Yedek, test modu, normal mod, tarayıcı, 90 sn gözlem | **yapıldı** |
| Gerçek canary render, seslendirme, MP4 | **yapılmadı** (talimat gereği kapsam dışı) |

## Architecture inventory
- Render'a götüren tüm yollar zaten imzalı içerik ön kontrol bileti istiyordu (`requireVideo`). Tek alt süreç başlatan yer `Studio.render`'dır; bulut sesli ayrı video motoru (`video-factory`) Edge kuralıyla kapalıdır.
- Karar: ön kontrolün seslendirme yeteneği kapalı bırakıldı (bütçe tanımlansa bile onaysız storyboard/LLM çalışmasın); render kapısı her giriş noktasına **ek** koşul olarak eklendi ve `REAL_RENDER_ENABLED = false`.
- `studio/studio.py` (seslendirme girişi koşulsuz hata) ve `studio/voice.py` (video bağlamında yalnız İngilizce) değişmedi.

## Narration contract and reason codes
- `services/video/narration-contract.js`. İstek yalnız özet/referans taşır. Ayrıntı ve tam kod listesi: `docs/VIDEO-CANARY-CONTRACT.md` §3.
- Kodlar: `VIDEO_JOB_CONTEXT_REQUIRED`, `VIDEO_JOB_APPROVAL_REQUIRED`, `VIDEO_SOURCE_INTEGRITY_REQUIRED`, `VOICE_CONTEXT_NOT_APPROVED`, `VOICE_PROVIDER_NOT_APPROVED`, `VIDEO_LOCALE_NOT_SUPPORTED`, `KOKORO_VOICE_LOCALE_MISMATCH`, `CONTENT_PREFLIGHT_REQUIRED`, `VIDEO_BUDGET_POLICY_REQUIRED`, `KILL_SWITCH_ACTIVE`, `VOICE_MODEL_UNVERIFIED`, `VOICE_TRANSPORT_NOT_CONNECTED`, `VIDEO_DESTINATION_NOT_APPROVED`, `VIDEO_RAW_CONTENT_REJECTED`, `VOICE_CLONING_BLOCKED`, `VIDEO_NARRATION_REQUEST_INVALID`, `VIDEO_NARRATION_APPROVAL_REQUIRED`, `VIDEO_CANARY_RENDER_NOT_ENABLED`, `VIDEO_APPROVAL_INVALIDATED`.

## Approval binding
- Onay, isteğin `bindingHash` değerine bağlıdır (iş, kaynak, senaryo/başlık özeti, dil, ses, sağlayıcı, bağlam, parça özetleri, çıktı kökü, hedef). Herhangi biri değişirse onay geçersizdir; eski onay yeniden kullanılamaz.
- Onay aracı `video_canary_render` yalnız sözleşmede tanımlıdır; araç kaydına eklenmedi. Canlıda onay isteği oluşturulmadı (onay 58 → 58).

## Canary lifecycle
- `draft → awaiting_approval → approved → narration_queued → narrating → rendering → quality_check → ready_for_local_review`; sonlanma: `blocked`, `failed`, `cancelled`.
- Taslak ve onay bekleyen durumda yan etki 0. Gerçek adaptör reddedilir. Yeniden deneme ve yedek yok. Durum yalnız bellekte.

## Render and export gates
- Kapı bağlı çağrı yerleri: `studio.create`, `studio.render`, `content.render`, `video_factory.start`, `longform.create`, `longform.approve_render`, `longform_pipeline.start`, `longform_pipeline.approve_render`, `longform_pipeline.retry`.
- İstek yoksa `VIDEO_NARRATION_APPROVAL_REQUIRED`; onay uymuyorsa `VIDEO_JOB_APPROVAL_REQUIRED`; her şey geçerliyse bile `VIDEO_CANARY_RENDER_NOT_ENABLED`.
- Export, yükleme ve yayın için yeni yol eklenmedi; `youtube_publish` kuralları değişmedi.

## Quality gate
- `services/video/quality-contract.js`: 17 kontrol (MP4, 9:16, 45–60 sn, ses izi, süre uyumu, altyazı/senaryo meta verisi, sahne sayısı, boyut, SHA-256, iş-yerel kök, gizli değer, iddia güvenliği, dış yükleme yok, `local_review_only`).
- Yalnız örnek meta veriyle sınandı; gerçek bir çıktı ölçülmedi.

## Trend Radar behavior
- Açık, yerel puanlama; değişmedi. Video adayları ertelenmeye devam ediyor (`CONTENT_NARRATION_PROVIDER_REQUIRED`); dil beyan edilip desteklenmiyorsa `VIDEO_LOCALE_NOT_SUPPORTED`. Trend Radar kodu canary veya onay yolunu çağırmaz. Gözlem süresince yeni içerik kaydı veya video işi oluşmadı.

## HUD and browser validation
- `/video-launch`: yeni kart ("Kokoro English narration", "Available for approved local canary jobs", "Capability wired — no canary created", "Canary state: Not created", "Local review artifact only; upload and public publish are not enabled."), devre dışı "Prepare canary video" + "Coming after explicit canary approval"; Trend Radar kartında "Active; no automatic render." 10 yeni çeviri satırı (12 dil).
- İzole tarayıcı ve canlı HUD (tıklama yok): en/tr/ar × 375/720/1280/1440 = 12 yükleme; yatay taşma yok, Arapçada RTL, GET dışı istek 0, dış adres 0, konsol hatası 0, yasak kontrol metni 0, 8 kart. Açılış istekleri: `GET /api/video-launch/status`, `/api/content-preflight/status`, `/api/revenue-launch/status`.
- Yeni route yok. `/api/video-canary*` yolları 404.

## Backup and restart proof
- Yedek: `backups/manual/2026-10-04-1733-pre-kokoro-video-canary-wiring`; boyut + SHA-256 eşleşti; `integrity_check` ok; 79 tablo. Yol kapısı 7/7 geçersiz yolu reddetti.
- Kapatma: süreç zinciri doğrulandı, Ctrl+C, portlar kapandı (üç kez: canlı → test modu → normal → düzeltme sonrası normal).
- Test modu (PID 15628, yalnız GET): `/video-launch` 200, durum `capability_wired_no_canary_created`, `realRenderEnabled: false`; durum farkı yok.
- Normal mod (PID 20412): `/`, `/video-launch`, `/voice-packs`, `/launch` 200; Kokoro `available`; Chatterbox `experimental_disabled`; Edge-TTS `disabled`, `fallback: false`; LLM `gemini:gemini-2.5-flash`, otomatik yedek yok.

## Stability observation (normal mod, 2 × 90 sn, 10 sn aralık)
- İki pencerede 10'ar ölçüm: fark **yok**. Kill switch false, onay 58, proof 310, denetim 2043, komut 1515, mesaj 2773, emir 13, zamanlayıcı kaydı 1094, içerik 56, `trend_seen` 425, LLM 8, tablo 79.
- Başlangıç anlık görüntüsüne göre tam durum farkı: yok (şema hash'i `6dd6308e0961`). ffmpeg veya Chatterbox süreci 0.

## ACTIVE — Production Ready
| Feature | State |
|---|---|
| Render kapısı ve seslendirme sözleşmesi (fail-closed) | Canlı; her video girişini durdurur |
| Video Launch canary durum kartı | Canlı (salt-okunur) |
| İçerik ön kontrolü, Trend Radar erteleme | Canlı; dil ertelemesi eklendi |

## ACTIVE — Sandbox / Local Only
| Feature | State |
|---|---|
| Canary yaşam döngüsü | Bellek içi; yalnız sahte adaptörlerle (testte) |
| Kalite sözleşmesi | Yalnız meta veri; gerçek çıktı ölçülmedi |

## IN PROGRESS
| Feature | Remaining |
|---|---|
| Tek yerel canary render | Aday/konu/senaryo seçimi + ayrı açık onay; gerçek adaptörler; `REAL_RENDER_ENABLED`; onay aracının kaydı; bütçe tanımı |

## PLANNED — Not Implemented
| Feature | Dependency |
|---|---|
| Kalıcı canary iş kaydı | Ayrı karar (yeni tablo gerektirir) |
| Gerçek çıktı üzerinde kalite ölçümü | İlk onaylı canary |
| YouTube yükleme / yayın | Ayrı onaylar (`docs/YOUTUBE-UPLOAD-PUBLISH-CONTRACT.md`) |

## EXPLICITLY EXCLUDED
| Feature | Reason |
|---|---|
| tr / ar / ru / ko / de ve diğer dillerde video seslendirme | Yalnız İngilizce |
| Chatterbox, Edge-TTS, bulut TTS, yedek sağlayıcı | Devre dışı / kapalı |
| Trend Radar'ın otomatik video başlatması | Kesin sınır |
| Yükleme, OAuth, herkese açık yayın, sosyal hesaplar, yorum/DM, trade | Bu görevin dışında |

## Tests
- Yeni: `tests/video-canary.test.js` — 9 test (sözleşme alanları ve retler, ham metin/gizli değer/klonlama reddi, onay bağlama ve geçersiz kılma, yaşam döngüsü geçişleri/iptal/zaman aşımı/hata, tüm giriş noktalarında kapı, Kokoro video kapısı, kalite örnekleri, ön kontrol dil ertelemesi, HUD). Testlerde ağ çağrısı 0, alt süreç 0.
- Güncellenen yardımcı: `tests/helpers/video-preflight.js` (render kapısını yalnız testte geçici açar ve geri alır).
- Tam paket (`npm run test:report`): **453 / 453 geçti, 0 başarısız**. Commit'ler tam paket geçtikten sonra atıldı.
- Testlerin yakaladığı eksik: `forVideo` beyan edilen dili ön kontrole iletmiyordu; düzeltildi (`cbb0335`).

## Secret scan
- `--staged` (her commit): 0 bulgu · `--repo`: 0 bulgu (693 dosya).

## License state
- Yeni model, paket veya indirme yok. `package.json`, `package-lock.json`, `studio/requirements.txt` hash'leri aynı. Kokoro: Apache-2.0 (değişmedi).

## Risk
- Kapı, mevcut ertelemeye ek bir engeldir; video üretimi bu commit'lerle açılmadı. Yanlışlıkla açılma yolu: `REAL_RENDER_ENABLED` sabitinin değiştirilmesi (test bunu doğrular).
- Canary durumu bellekte olduğundan yeniden başlatmada kaybolur.

## Approval requirements
- Tek yerel canary render: ayrı açık onay (şablon: `docs/VIDEO-CANARY-CONTRACT.md` §9; aday/konu/senaryo seçildikten sonra doldurulur).
- Yükleme, OAuth, herkese açık yayın, başka dil veya sağlayıcı, kalıcı iş kaydı: her biri ayrı onay.

## Known limitations
- Gerçek canary render hiç çalıştırılmadı; kalite sözleşmesi gerçek dosyayla sınanmadı.
- Video seslendirme yalnız `en-US` / `en-GB`.
- Onay aracı `video_canary_render` kayıtlı değil; "Prepare canary video" düğmesi devre dışı.
- Kalıcı iş deposu yok (bellek içi).
- Bütçe tanımsız (`uncertain`); tanımlanmadan seslendirme isteği geçerli sayılmaz.
- `youtube_publish` köken kontrolü hâlâ eski sağlayıcı adını arar; yükleme zaten kapalıdır, canary yüklemeye açılmadan önce güncellenmelidir.

## Rollback
```
git revert <belge commit'i> cbb0335 29a02f1 fedc972
```
- Ardından resmi Mergen yeniden başlatması (kod yüklü olduğu için gerekir). Kokoro ses sunucusu etkilenmez.
- Acil durum: HUD'deki kill switch düğmesi veya `POST /api/guard {"killSwitch":true}`.
- DB'de geri alınacak kayıt, diskte silinecek çıktı yok. Tam geri dönüş için yukarıdaki yedek (Mergen kapalıyken).

## No-change guarantees
- Kill switch, trader, workflow/schedule/`next_run`, 38 skill, Faz 3, Skill Factory, connectors, onay 58, proof 310, denetim 2043, DB şeması (79 tablo), Revenue Engine, YouTube sözleşmesi, bağımlılıklar: değişmedi.
- Voice replies (Aşama 1): varsayılan kapalı, oturumluk; davranışı değişmedi. Chatterbox kurulum klasörü dokunulmadı.

## Next safe phase
- Otomatik başlayan bir sonraki adım yok. Sıradaki iş ayrı onay ister: belirli bir aday/konu/senaryo için tek bir yerel canary render.

## Correction — 2026-10-05
- Bu rapordaki "testlerde alt süreç 0" ifadesi yalnız bu fazın kendi test dosyaları için doğrudur. Tam test paketinde, daha önceden var olan `tests/f4-longform-pipeline.test.js` geçici klasöre karşı iki gerçek `longform.py render` Python süreci başlatır; süreçler ilk seslendirme çağrısında `VOICE_EXPORT_BLOCKED` ile yaklaşık bir saniyede biter (ffmpeg, ses, ağ veya canlı veri yok; artık süreç kalmaz).
- Canlı sistemle ilgili beyanlar (onay, içerik, render, yükleme yok) etkilenmez. Ayrıntı: `docs/PHASE-REPORTS/2026-10-05-canary-runnable-pipeline.md`.
