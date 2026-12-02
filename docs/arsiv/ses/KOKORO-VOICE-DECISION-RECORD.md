# Karar Kaydı — Kokoro Yerel Ses Önizlemesi (`kokoro_local`)

- **Durum:** Karar verildi ve uygulandı (2026-10-04, kullanıcı kararı; Faz 1A / dilim 2).
- **Karar:** Kokoro-82M, onaylı **yerel önizleme** sağlayıcısıdır. Yalnızca kullanıcının açıkça başlattığı, etkileşimli
  oturumdaki, geçici HUD ses önizlemesi için kullanılır.
- **Bu karar şunları kapsamaz:** export, publish, upload, mesaj eki, connector teslimi, workflow, schedule, arka plan
  yanıtı, otomatik sesli yanıt, toplu üretim, kalıcı asset/proof/evidence. Önizleme katmanı üzerinden video seslendirme de kapsam dışıdır.

## Sağlayıcı sınırları (`services/voice/policy.js`, `preview.js`)
| Alan | Değer |
|---|---|
| Provider id | `kokoro_local` |
| İzinli bağlam | `explicit_user_hud_preview` |
| Açık kullanıcı niyeti / etkileşimli oturum | zorunlu / zorunlu |
| Kalıcılık, export, publish, upload, mesaj eki | hayır |
| Workflow, schedule, arka plan, toplu, otomatik yanıt | hayır |
| En fazla metin | 400 karakter |
| En fazla parça | 4 (parça başına en fazla 220 karakter) |
| En fazla süre | 30 saniye |
| Dil | yalnız İngilizce (mevcut ses karışımı) |
| Locale | istekte zorunlu; izin listesi `en`, `en-US`, `en-GB`; metin ayrıca güvenilir İngilizce olmalı; bozuk kodlama reddedilir (2026-10-04 stabilizasyon) |
| Çıktı | bellekte WAV; `no-store`; dosya yok |
| Cache | yalnız anahtar/metadata; kalıcı medya cache'i yok |
| Yedek (fallback) | **yok** — edge-tts veya başka sağlayıcıya düşülmez |
| Uç nokta | yalnız `127.0.0.1:8769` |

## Model ve doğrulama
- Manifest: `config/kokoro-manifest.json`.
- Model: Kokoro-82M, `kokoro-v1.0` (kokoro-onnx `model-files-v1.0`, 2025-01-28 yayını). Lisans: Apache-2.0.
- Dosyalar (repo dışında, `<MERGEN_HOME>/skills/studio/kokoro`):

| Dosya | Bayt | SHA-256 |
|---|---|---|
| `kokoro-v1.0.onnx` | 325532387 | `7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5` |
| `voices-v1.0.bin` | 28214398 | `bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d` |

- **İndirme yapılmadı:** dosyalar 2026-09-26'da kurulum betiğiyle indirilmişti ve yerinde bulundu.
- **Doğrulama düzeyi:** bayt boyutları yukarı akış yayın meta verisiyle eşleşiyor (2026-10-04'te kontrol edildi).
  Yukarı akış SHA-256 özeti yayımlamadığı için özetler yerel kurulumdan sabitlendi (ilk kullanımda güven). Bu, dosyaların
  kurulumdan sonra değişmediğini kanıtlar; yukarı akışla bayt düzeyinde özdeşliği kanıtlamaz.
- `studio/voice.py` modeli yüklemeden önce boyut + SHA-256 doğrular. Uyuşmazlıkta model yüklenmez, `/health`
  `model_verified: false` döner ve önizleme `VOICE_MODEL_UNVERIFIED` ile reddedilir.
- Çalışma zamanı: mevcut studio venv'i (Python 3.13.15, kokoro-onnx 0.6.1, onnxruntime 1.30.0). Yeni paket kurulmadı.
- Lisans notu: ağırlıklar Apache-2.0; phonemizer ve espeak-ng GPL-3.0'dır (yalnız yerel kullanım; dağıtımda yükümlülük doğar).
  Bu kayıt hukuki görüş değildir.

## Servis
- Başlatma: `start-voice.cmd` (elle; zamanlanmış görev oluşturulmadı). Log: `logs/voice.log`.
- Sunucu yalnız `127.0.0.1`'e bağlanır; dış ağa açık değildir.
- Servis kapalıysa Mergen fail-closed kalır: önizleme "Voice provider unavailable." gösterir; edge-tts çağrılmaz.

## Video seslendirme (güncelleme, 2026-10-04, `e6c06f1`)
- Kullanıcı kararıyla mevcut varsayılan Kokoro video seslendirme/render yolu da fail-closed kapatıldı.
- `services/studio.js` render başlamadan merkezi politikaya sorar (`VOICE_EXPORT_BLOCKED`); `studio/studio.py` `tts()` sentezden önce durur; `studio/voice.py` `synth()` yalnız önizleme bağlamını kabul eder (`KOKORO_PREVIEW_ONLY`).
- Ayrı video motoru (`services/video-factory.js`, bulut neural sesleri) `EDGE_TTS_EXPORT_BLOCKED` ile kapatıldı.
- Canlı kanıt: 2026-10-04 07:51'de trend tarayıcısının ürettiği iki storyboard (#55, #56) render aşamasında `VOICE_EXPORT_BLOCKED` ile durdu; sentez veya video oluşmadı.

## Çok dilli değerlendirme (2026-10-04)
- Kokoro'nun kapsamı **genişletilmedi**: yalnız açık İngilizce HUD önizlemesi.
- Resmi ses listesine göre 12 hedef dilin 7'si var (en, ja, zh, es, fr, it, pt); Türkçe, Arapça, Almanca, Rusça ve Korece yok. İngilizce dışı destek resmi olarak uyarılı.
- Registry kaydı ve 12 dil değerlendirmesi: `docs/VOICE-PACK-EVALUATION.md`, `docs/VOICE-PACK-REGISTRY.md`, `docs/VOICE-LICENSE-INVENTORY.md`.

## Kokoro-only birleştirmesi (2026-10-04, `voice-policy/3`)
- Kokoro, Mergen'in **tek etkin** yerel ses sağlayıcısıdır. İzinli bağlamlar: açık HUD önizlemesi, açık asistan sesli yanıtı, onaylı video canary/render ve onaylı yerel yükleme hazırlığı.
- Diller ve sesler (dil başına tek resmi ses; karışım, çapraz dil ve klonlama yok): en-US `am_michael`, en-GB `bm_george`, es `ef_dora`, fr `ff_siwis`, hi `hf_alpha`, it `if_sara`, ja `jf_alpha`, pt-BR `pf_dora`, zh-CN `zf_xiaobei`. Tablo `config/kokoro-manifest.json` içinde sabittir ve politika ile birebir doğrulanır.
- Önceki İngilizce karışım sesi (`mergen`) kaldırıldı; İngilizce artık `am_michael`.
- tr, ar, ru, ko: yalnız metin (`VOICE_LOCALE_NOT_SUPPORTED`). Yanlış ses: `KOKORO_VOICE_LOCALE_MISMATCH`.
- Video seslendirme yalnız İngilizce ve yalnız onaylı işler için tanımlıdır; render hattına henüz bağlı değildir.
- Yukarıdaki "yalnız önizleme" ifadeleri bu güncellemeden önceki durumu anlatır. Ayrıntı: `docs/PHASE-REPORTS/2026-10-04-kokoro-only-consolidation.md`.

## Voice replies anahtarı (2026-10-04, `00782bd`)
- Ana HUD sohbet başlığındaki düğme ve Ayarlar satırı: **varsayılan kapalı**, yalnız etkin HUD oturumunda, yalnız bellekte. Kalıcı tercih okunmaz ve yazılmaz (eski `mergen.tts` anahtarı artık kullanılmaz); sayfa yeniden yüklenince kapanır.
- Açıkken yalnız kullanıcının o oturumda gönderdiği mesajın yanıtı `assistant_explicit_voice_reply` bağlamıyla Kokoro'ya gider. Geçmiş, başka oturumdan gelen mesaj, bildirim, araç çıktısı, workflow veya arka plan olayı ses başlatamaz. Mobil yüzeyde (`/m`) sesli yanıt yoktur.
- HUD görünüm dili → Kokoro dili: en, es, fr, it, pt, ja, zh-CN. tr, ar, ru, ko, de (veya metnin yazısı bu dillere aitse): istek gönderilmez, "Text-only for this language" gösterilir.
- Ses hatası, zaman aşımı, sağlayıcı kapalı veya dil uyuşmazlığında metin yanıtı aynen kalır ("Voice unavailable — text reply remains available"); yedek sağlayıcı çağrılmaz, yeniden deneme yoktur.
- Kapatınca bekleyen istek iptal edilir ve geçici ses temizlenir. Uzun yanıtlarda yalnız ilk ~400 karakter seslendirilir.
- Sınır: yanıtın dili HUD görünüm dilinden farklıysa (ör. İngilizce HUD'de Türkçe yanıt) ses üretilmez; sunucu dil uyuşmazlığını reddeder.

## Onaylı İngilizce video seslendirme — kablolama (2026-10-04, `fedc972`, `29a02f1`, `cbb0335`)
- Kablolama hazır: seslendirme sözleşmesi, render kapısı, bellek içi canary yaşam döngüsü, kalite sözleşmesi (`docs/VIDEO-CANARY-CONTRACT.md`).
- Yalnız İngilizce: `en-US` → `am_michael`, `en-GB` → `bm_george`. Diğer diller `VIDEO_LOCALE_NOT_SUPPORTED`.
- **Gerçek canary render çalıştırılmadı.** Kokoro video bağlamında çağrılmadı; `kokoro-adapter.videoGate` yalnız karar döndürür ve geçerli + onaylı istekte bile `VIDEO_CANARY_RENDER_NOT_ENABLED` verir.
- İnsan onayı ve `local_review_only` hedefi zorunludur. Yükleme, OAuth ve herkese açık yayın kapalıdır. Trend Radar otomatik render başlatamaz. Edge-TTS, Chatterbox veya bulut yedeği yoktur.
- Sonraki adım: belirli bir aday/konu/senaryo için tek bir yerel canary render — ayrı açık onay. Rapor: `docs/PHASE-REPORTS/2026-10-04-kokoro-video-canary-wiring.md`.

## Canary execution enablement (2026-10-04, `02759af`, `7c15899`)
- `video_canary_render` aracı kayıtlı (`write`, ajana kapalı); onay birebir ve tek kullanımlık; bütçe politikası `local_kokoro_video_canary_v1`; YouTube köken kapısı artık yalnız onaylı Kokoro seslendirmesini kabul eder (Chatterbox kabul edilmez).
- Araç girdisi Kokoro manifest özetini taşır ve çalıştırma anındaki manifestle eşleşmezse `VOICE_MODEL_UNVERIFIED` ile reddedilir.
- **Kokoro video bağlamında hâlâ çağrılmadı.** Onay isteği, seslendirme, ffmpeg, MP4, yükleme, OAuth veya yayın gerçekleşmedi. Geçerli ve onaylı çağrı `CANARY_EXECUTION_NOT_YET_APPROVED_FOR_RUN` ile durur.
- Rapor: `docs/PHASE-REPORTS/2026-10-04-canary-execution-enablement.md`.

## Real canary execution adapter (2026-10-05, `2f74ed5`, `5b8d0ea`)
- Video bağlamı için gerçek Kokoro anlatıcısı tanımlandı: yalnız doğrulanmış plan, `approved_video_canary`, `en-US`/`am_michael` veya `en-GB`/`bm_george`, parça sırası ve özet doğrulaması, parça başına zaman aşımı, iptal, geçici ses yalnız iş kökünde. Yedek ve yeniden deneme yok.
- Anlatıcı yürütme kapısının arkasındadır ve **bu görevde oluşturulmadı, çağrılmadı**; yalnız sahte adaptörle sınandı. Kokoro ses sunucusu yeniden başlatılmadı ve video bağlamında hiç istek almadı.
- Yürütme varsayılan olarak kapalıdır. Rapor: `docs/PHASE-REPORTS/2026-10-05-real-canary-execution-adapter.md`.

## Canary runnable pipeline (2026-10-05, `2a4e16d`, `cb8ed6d`)
- Kokoro'nun ürettiği ses, render'a yalnız doğrulanmış `ApprovedNarrationInput` ile verilir: `kokoro_local`, `approved_video_canary`, dil/ses eşlemesi, manifest özeti, parça sırası ve özetleri, ses dosyası özetleri, tüketilmiş rezervasyon. Chatterbox, Edge-TTS, bulut veya bilinmeyen sağlayıcı reddedilir.
- Ses dosyaları yalnız iş kökünün `work/` klasöründe, mantıksal referansla (`work/chunk-NN.wav`) tutulur; tam yol, adres veya blob kabul edilmez.
- **Kokoro video bağlamında hâlâ çağrılmadı**; ses sunucusu yeniden başlatılmadı. Köprü ve kapılar kapalı. Rapor: `docs/PHASE-REPORTS/2026-10-05-canary-runnable-pipeline.md`.

## Geri alma
- `git revert` ile dilim 2 commit'leri geri alınır ve Mergen yeniden başlatılır. Model dosyaları ve venv değişmedi.
