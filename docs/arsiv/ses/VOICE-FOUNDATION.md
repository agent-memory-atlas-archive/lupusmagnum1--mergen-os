# Voice Foundation — Faz 1A (Dilim 1 + Dilim 2)

> Dilim 1 güvenli, iptal edilebilir, test edilebilir ve ölçülebilir ses katmanının temelini kurdu (gerçek sentez yoktu).
> Dilim 2 bu katmanı canlı TTS yollarına bağladı: edge-tts her bağlamda fail-closed engelli ve çağrı kodu kaldırıldı;
> onaylı yerel sağlayıcı `kokoro_local` yalnızca kullanıcının açıkça başlattığı, geçici HUD önizlemesi için etkin.
> Otomatik sesli yanıt, video seslendirme (önizleme katmanı üzerinden), export, publish ve kalıcı medya **yoktur**.

## 1. Edge-TTS politikası (Karar B, 2026-10-04)
- **Gerekçe:** lisans belirsizliği / yayın için açık hak yok. Hukuki görüş değildir; ürün güvenlik ve uyumluluk varsayılanıdır.
- **İzinli:** yalnızca kullanıcının açıkça başlattığı, etkileşimli oturumdaki, geçici HUD önizlemesi.
- **Engelli:** bunun dışındaki her şey (varsayılan ret).
- Kod: `services/voice/policy.js` (`POLICY_VERSION = voice-policy/1`). Saf fonksiyon, fail-closed.

### İzinli / engelli bağlam matrisi (`edge_tts`)
| Karar kodu | Bağlamlar |
|---|---|
| `VOICE_PREVIEW_ALLOWED` | `explicit_user_hud_preview` (ek şartlar aşağıda) |
| `EDGE_TTS_PREVIEW_ONLY` | `internal_test` |
| `EDGE_TTS_EXPORT_BLOCKED` | `video_narration`, `video_render`, `audio_render`, `render_pipeline`, `export_audio`, `export_video`, `export` |
| `EDGE_TTS_PUBLISH_BLOCKED` | `publish`, `scheduled_publish`, `social`, `youtube`, `podcast`, `advertising`, `commerce`, `monetization`, `upload`, `share`, `connector_delivery`, `message_attachment` |
| `EDGE_TTS_WORKFLOW_BLOCKED` | `workflow`, `scheduled_workflow`, `schedule` |
| `EDGE_TTS_BACKGROUND_BLOCKED` | `background_response`, `background_job`, `automatic_reply` |
| `EDGE_TTS_BATCH_BLOCKED` | `batch` |
| `EDGE_TTS_PERSISTENCE_BLOCKED` | `artifact`, `asset`, `proof`, `evidence` |
| `VOICE_CONTEXT_REQUIRED` | eksik, boş veya listede olmayan bağlam |

İzinli bağlamda da ek şartlar aranır; biri eksikse istek reddedilir:
- `explicitUserIntent === true`, yoksa `VOICE_EXPLICIT_USER_INTENT_REQUIRED`.
- Boş olmayan `sessionId` ve etkileşimli oturum, yoksa `VOICE_INTERACTIVE_SESSION_REQUIRED`.
- `source: hud_preview`, yoksa `VOICE_SOURCE_REQUIRED` veya `EDGE_TTS_PREVIEW_ONLY`.
- `persistence: temporary | prohibited`, başka değer `EDGE_TTS_PERSISTENCE_BLOCKED`.
- `batch`, `background`, `automaticReply`, `workflowId` veya `scheduleId` taşıyan istek ilgili kodla reddedilir.
- Bilinmeyen sağlayıcı `VOICE_PROVIDER_NOT_APPROVED`; nesne olmayan istek `VOICE_REQUEST_MALFORMED`.

Kodların kullanıcıya gösterilen metinleri `REASON_MESSAGES` içindedir (12 dile çevrili). Endpoint, kimlik bilgisi veya hassas ayar içermezler.

### Politikanın kapsamı
- **Dilim 1:** kapı yalnızca yeni ses katmanında (önizleme kuyruğu) uygulanıyordu; canlı yollar bağlı değildi.
- **Dilim 2 (güncel):** kapı tüm canlı TTS yollarına bağlandı ve edge-tts çağrı kodu kaldırıldı. Ayrıntı: bölüm 11 ve `docs/EDGE-TTS-DECISION-RECORD.md`.
- `edge_tts` için önizleme adaptörü açılmadı: izinli bağlamdaki istek de `EDGE_TTS_PREVIEW_NOT_ENABLED` ile sonlanır. Yukarıdaki matristeki `VOICE_PREVIEW_ALLOWED` satırı artık yalnızca onaylı yerel sağlayıcı `kokoro_local` için geçerlidir.

## 2. Ses isteği sözleşmesi (`services/voice/contract.js`, `voice-request/1`)
| Alan | Kural |
|---|---|
| `requestId` | İsteğe bağlı; verilmezse üretilir (`vr_…`) |
| `source` | `hud_preview` \| `internal_test` (zorunlu) |
| `explicitUserIntent` | boolean (zorunlu) |
| `sessionId` | etkileşimli oturum bağlamı |
| `text` | boş/yalnız boşluk olamaz; en fazla 1500 karakter; gizli değer biçimi içeremez |
| `locale` | BCP-47; desteklenen diller: en, tr, es, fr, de, it, pt, ru, ar, ja, ko, zh |
| `voice` | güvenli kimlik deseni |
| `rate` / `pitch` | 0.5–2.0 (varsayılan 1) / −12…+12 (varsayılan 0) |
| `provider` | politika tarafından bilinen sağlayıcı |
| `useContext` | hedef/kullanım bağlamı (zorunlu; bilinmeyen değer `VOICE_DESTINATION_INVALID`) |
| `persistence` | `temporary` (varsayılan) \| `prohibited` |
| `signal` / `cancel()` | iptal tutamağı (`AbortController`) |
| `createdAt` / `createdMono` | duvar saati ve monoton oluşturma zamanı |

- Bilinmeyen alan reddedilir (`VOICE_UNKNOWN_FIELD`). Adı gizli değer çağrıştıran alan (`apiKey`, `token`, `cookie`, …) reddedilir ve alan adı hata çıktısına yazılmaz.
- Doğrulama ve politika, sağlayıcı çağrısından **önce** çalışır. Reddedilen istek için istek nesnesi oluşmaz.

## 3. Cümle / parça planlayıcı (`services/voice/chunker.js`, `chunker/1`)
- Öncelik sırası: cümle sonu → virgül/noktalı virgül → boşluk → (son çare) kelime içi bölme.
- Kısaltma (Dr., vb., e.g., p.m.), ondalık (3.14), saat (14.30), sıra numarası (1. madde), URL ve e-posta bölünmez.
- Türkçe, İngilizce, Arapça (RTL), CJK ve emoji desteklenir; grapheme kümeleri (ör. ZWJ emoji) ortadan bölünmez.
- Her parça: `index`, `start`, `end` (özgün metindeki aralık), `text`, `boundary`, `length`. Kullanıcı metni değiştirilmez.
- Varsayılan en fazla parça uzunluğu 220 karakter (20–1000 arası ayarlanabilir); en fazla 64 parça.
- Sessiz kırpma yok:
  - Parça sınırı aşılırsa `CHUNK_LIMIT_EXCEEDED` hatası döner.
  - Çok uzun tek token bölünürse parça `boundary: 'hard'` olur ve `CHUNK_HARD_SPLIT` uyarısı döner; `onOversizeToken: 'error'` ile hata istenebilir.
- ICU sürümüne bağlı değildir; çıktı deterministiktir.

## 4. Cache politikası (`services/voice/cache-key.js`, `voice-cache/1`)
- Bu dilimde gerçek medya cache'i **oluşturulmaz**; yalnız anahtar, metadata sözleşmesi ve TTL/temizlik planı vardır.
- Anahtar alanları: provider, providerVersion, voice, locale, normalize metin, rate, pitch, format, policyVersion, chunkerVersion, pronunciationVersion.
- Anahtara **girmeyenler:** API anahtarı, çerez, yetki başlığı, kullanıcı kimliği, oturum kimliği, çalışma alanı yolu, zaman damgası, istek kimliği.
- Kapsam `temporary_preview`. Cache yalnızca `explicit_user_hud_preview` bağlamında kullanılabilir; export/publish dahil diğer her bağlam `VOICE_CACHE_REUSE_BLOCKED`.
- TTL 10 dakika. Plan: oynatma bitince sil, iptalde sil, oturum bitince oturumun tümünü sil, açılışta tümünü sil; yalnız bellek veya işletim sistemi geçici alanı; kalıcı kopya yok.

## 5. Önizleme kuyruğu ve iptal modeli (`services/voice/queue.js`)
Durumlar: `idle`, `queued`, `preparing`, `ready`, `playing`, `paused`, `cancelled`, `completed`, `failed`, `blocked`.

| Kaynak durum | Geçebileceği durumlar |
|---|---|
| `queued` | `preparing`, `cancelled`, `failed` |
| `preparing` | `ready`, `cancelled`, `failed` |
| `ready` | `playing`, `cancelled`, `failed` |
| `playing` | `paused`, `completed`, `cancelled`, `failed` |
| `paused` | `playing`, `cancelled`, `failed` |
| `cancelled`, `completed`, `failed`, `blocked` | son durum (oturum `idle`'a döner) |

- Kapsam tek bir açık HUD önizleme bağlamıdır; oturum başına tek etkin istek vardır.
- Aynı oturumdaki yeni istek öncekini iptal eder (`VOICE_SUPERSEDED`). Oturumlar birbirini etkilemez.
- Politika veya sözleşme reddi kuyruğa **alınmaz** (`blocked`) ve adaptör çağrılmaz.
- İptal transport çağrısından önce gelirse hiçbir adaptör çağrısı yapılmaz; hazırlık veya oynatma sırasında gelirse kuyruk temiz kapanır.
- Hata sonrası oturum `idle`'a döner ve kuyruk kullanılmaya devam eder.
- Kuyruğun başka sisteme bağlantısı yoktur; iptal veya hata publish/export gibi eylemlere yayılamaz.
- Adaptörler: testlerde sahte adaptör (`services/voice/fake-adapter.js`); canlıda yalnızca `kokoro_local` (`services/voice/kokoro-adapter.js`). `edge_tts` için adaptör yoktur ve istek kuyruğa girmeden reddedilir.
- Adaptör hata kodları (`VOICE_TRANSPORT_NOT_CONNECTED`, `VOICE_PREVIEW_TIMEOUT`, `VOICE_INVALID_RESPONSE`, `VOICE_MODEL_UNVERIFIED`) işe taşınır. İptal veya hata sonrası geçici ses tutamakları silinir; tamamlanan işin tutamakları tek seferlik verilir.

## 6. Telaffuz sözlüğü sözleşmesi (`services/voice/pronunciation.js`)
- Şema `mergen.voice.pronunciation/1`; giriş alanları: `id`, `locale`, `match` (`exact` \| `normalized`), `term`, `say`, `source` (`user` \| `builtin` \| `imported` + `ref`), `status` (`approved` \| `pending` \| `rejected`).
- Girişler locale kapsamlıdır; `*` veya boş locale reddedilir (global sessiz geçersiz kılma yok). Yalnız `approved` girişler uygulanır.
- Eşleşme düz metindir (regex yok), tam kelime sınırında, en uzun terim önce, çakışmasız. `exact` büyük/küçük harfe duyarlı; `normalized` NFC + locale küçük harf.
- `term`/`say` içinde kontrol karakteri, işaretleme (`<`, `>`), şablon/kod karakteri, URL veya `javascript:`/`data:` kabul edilmez.
- Etki:
  - Kullanıcı metni değişmez; çözümleme ayrı bir `spoken` metni ve uygulanan girişlerin listesini (`applied`) döndürür.
  - Cache anahtarı `spoken` metin ve sözlük sürüm özeti (`pd-…`) ile hesaplanır; sözlük değişirse anahtar değişir.
  - Önizleme metadata'sı uygulanan giriş kimliklerini taşır.

## 7. Gözlemlenebilirlik ve gizlilik (`services/voice/telemetry.js`)
- Olay türleri: `policy_decision`, `request_rejected`, `request_accepted`, `queue_state`, `transport_call`.
- Varsayılan hedef bellek içi halkadır; DB, dosya veya yeni migration yok.
- Kullanıcı metni saklanmaz: yalnız uzunluk ve SHA-256 ön eki. Oturum kimliği kısa özet olarak tutulur. İzinli alanlar dışındaki her alan düşürülür.
- Bu dilimde gerçek önizleme çağrısı olmadığından üretimde yeni audit kaydı oluşmaz.

## 8. Benchmark (`services/voice/benchmark.js`)
- Ölçümler: girdi normalizasyonu, parça planlama, politika değerlendirme, cache anahtarı üretimi, kuyrukta hazır olma süresi, iptal gecikmesi, hatadan `idle`'a dönüş.
- Deterministik fixture (`tests/fixtures/voice/benchmark-fixture.json`), sahte adaptör, ağ yok.
- Sonuç "DEVELOPMENT/TEST ONLY" olarak etiketlenir ve gerçek sağlayıcı gecikmesini temsil etmez. Testler yalnızca gevşek üst sınır denetler.

## 9. HUD
- Ayarlar panelinde tek satır: "Voice preview" (`apps/hud/assets/hud-voice-preview.js`). Her zaman görünen metin: "Preview only — not available for export, publishing, workflows, or automation."
- Dilim 2'den itibaren düğme gerçek, geçici önizleme başlatır; yalnızca tıklamayla. Panel açıldığında yalnız salt-okunur durum sorgusu (`GET /api/voice-preview/status`) yapılır; sayfa açılışında sentez veya ses isteği yoktur.
- Sağlayıcı kapalıysa "Voice provider unavailable." gösterilir; başka sağlayıcıya veya tarayıcı sesine düşülmez.
- Ses yalnız bellekte (blob URL) tutulur; oynatma bitince, iptalde veya hatada temizlenir. Kaydetme/indirme yoktur.
- Mesajlardaki "Read aloud" düğmesi aynı yolu kullanır (açık tıklama; en fazla ~400 karakterlik önizleme). Otomatik sesli yanıt anahtarı artık ses üretmez; bir kez bilgilendirme gösterilir.
- Sahte adaptör yalnızca test harness'ı `window.__MERGEN_VOICE_TEST_ADAPTER__` enjekte ederse çalışır; üretim kodu bunu kendisi kurmaz.
- Video seslendirme, export, publish, schedule, otomatik yanıt, toplu üretim veya terfi kontrolü yoktur.

## 10. Bilinen sınırlar
- Önizleme yalnızca İngilizce metinde çalışır (mevcut Kokoro ses karışımı İngilizce). Diğer dillerde `VOICE_LOCALE_NOT_SUPPORTED` döner.
- Otomatik sesli yanıt, sesli komut yanıtının sesi, mobil ses modu ve uyandırma yardımcısının konuşması artık ses üretmez (bilinçli güvenlik kararı).
- Export/publish kesin engelli. Kalıcı medya cache'i veya artifact yok.
- Kokoro model özetleri yukarı akış tarafından yayımlanmıyor; SHA-256 değerleri yerel kurulumdan sabitlendi (bayt boyutları yukarı akışla eşleşiyor).
- Lisans incelemesi tamamlanmış sayılmaz: Kokoro ağırlıkları Apache-2.0; çalışma zamanındaki phonemizer/espeak-ng GPL-3.0 (yalnız yerel kullanım).
- Yerel ses sunucusu elle başlatılır (`start-voice.cmd`); zamanlanmış görev oluşturulmadı.
- Locale (stabilizasyon, 2026-10-04): istekte `locale` zorunludur (`VOICE_LOCALE_REQUIRED`), biçimi doğrulanır (`VOICE_LOCALE_INVALID`), yalnız `en`, `en-US`, `en-GB` kabul edilir (`VOICE_LOCALE_NOT_SUPPORTED`). İngilizce beyan edilse bile metin güvenilir biçimde İngilizce değilse (`VOICE_LOCALE_AMBIGUOUS`) veya kodlama bozuksa (`VOICE_TEXT_ENCODING_INVALID`) önizleme başlamaz. İstemci beyanı tek başına yetki değildir; sunucuda güvenilir ikinci bir locale kaynağı yoktur.
- Video üretimi (Studio, uzun video, ayrı video motoru) çalışmaz. Stabilizasyondan itibaren adaylar storyboard'dan önce `deferred` olur; `failed` içerik kaydı oluşmaz (`docs/CONTENT-PREFLIGHT.md`).

## 11. Dilim 2 — canlı zorlama ve onaylı yerel önizleme
### Canlı çağrı yolları ve kararlar
| Çağıran | Niyet / oturum kanıtı | Karar |
|---|---|---|
| `app.js` `services.tts` (bağlamsız) | yok | **blocked** `VOICE_CONTEXT_REQUIRED`; edge-tts alt süreci kaldırıldı |
| `POST /api/tts` ← Ayarlar "Voice preview", mesajda "Read aloud" | açık tıklama; oturum sunucuda türetilir | **allowed** → `kokoro_local` geçici önizleme |
| `POST /api/tts` ← HUD sesli yanıt anahtarı, uyandırma olayı | yok | **blocked** (istemci istek göndermez; sunucu da reddeder) |
| `POST /api/tts` ← mobil ses modu, uyandırma yardımcısı | yok | **blocked_after_gate** (dosyaları değişmedi; sunucu 403 döner) |
| `POST /api/voice` (sesli komut) | yok | **blocked_after_gate**: yanıt metni döner, `audio` boş |
| `studio.py` `tts()` — `mergen` dışı ses | yok | **blocked** `EDGE_TTS_EXPORT_BLOCKED` |
| `studio.py` `tts()` — `mergen` (Kokoro, süreç içi) | yok | **blocked** `VOICE_EXPORT_BLOCKED` (`e6c06f1`): render başlamadan Node kapısında, ayrıca `tts()` ve `voice.synth()` içinde |
| `video-factory.js` `start()` (ayrı video motoru, bulut neural sesleri) | yok | **blocked** `EDGE_TTS_EXPORT_BLOCKED` (`e6c06f1`): motora istek gönderilmez |
| `voice.py` `synth()` — İngilizce dışı | yok | **blocked** `VOICE_LOCALE_NOT_SUPPORTED` |

Not (2026-10-04, `e6c06f1`): video seslendirme artık **hiçbir sağlayıcıyla** çalışmaz. `services/studio.js` render başlamadan önce merkezi kararı (`narrationDecision`) sorar; iş dosyası yazılmaz, alt süreç başlatılmaz, içerik `failed` + `VOICE_EXPORT_BLOCKED` olur. Python tarafında `studio.tts()` ilk satırda durur ve `voice.synth()` yalnız `explicit_user_hud_preview` bağlamını kabul eder (`KOKORO_PREVIEW_ONLY`). Sonuç: günlük video workflow'u ve trend tarayıcısının otomatik videoları storyboard üretir ama render edilemez.

### Kapı (`services/voice/preview.js`)
- İstemci sağlayıcı veya oturum seçemez: sağlayıcı sunucuda `kokoro_local`, oturum kimliği sunucuda türetilir.
- Sıra: politika → önizleme sınırları (400 karakter, 4 parça, 30 sn, yalnız İngilizce) → sözleşme + kuyruk → adaptör.
- Çıktı: bellekte WAV, `Cache-Control: no-store`, `X-Voice-Preview: temporary`. Dosya, kalıcı cache, artifact yok. Yalnız cache anahtarı metadata'sı üretilir.
- Yanıtlar: politika reddi 403, sağlayıcı kullanılamıyor/zaman aşımı/geçersiz yanıt/doğrulanmamış model 503; hepsi `{ code, error }` ile.
- Loglar: `[VOICE] <kod> provider=… ctx=… len=… hash=… policy=…`. Kullanıcı metni, uç nokta veya kimlik bilgisi yazılmaz.

### Kokoro adaptörü (`services/voice/kokoro-adapter.js`)
- Yalnız `http://127.0.0.1`/`localhost`; başka adres reddedilir. Yönlendirme takip edilmez.
- Zaman aşımı 20 sn (`VOICE_PREVIEW_TIMEOUT`); sunucu kapalı `VOICE_TRANSPORT_NOT_CONNECTED`; bozuk yanıt `VOICE_INVALID_RESPONSE`; doğrulanmamış model `VOICE_MODEL_UNVERIFIED`.
- Yeniden deneme ve yedek yok. Sağlık sorgusu (`/health`) sentez yapmaz.

### Model doğrulaması
- `config/kokoro-manifest.json`: kaynak URL, dosya adı, bayt boyutu, SHA-256, lisans, model/sürüm, çalışma zamanı sürümleri.
- `studio/voice.py` modeli yüklemeden önce boyut + SHA-256 doğrular; uyuşmazlıkta model yüklenmez ve `/health` `model_verified: false` döner.
- Model dosyaları repo dışındadır (`<MERGEN_HOME>/skills/studio/kokoro`).

### Video bağlamı kapısı (2026-10-04)
- `kokoro-adapter.videoGate(request, { approval, facts, contract })`: video seslendirme isteğini sözleşmeyle (`services/video/narration-contract.js`) doğrular; ses sunucusuna **istek göndermez**. Sözleşme verilmezse `VIDEO_NARRATION_APPROVAL_REQUIRED`; onay isteğe bağlı değilse `VIDEO_JOB_APPROVAL_REQUIRED`; her şey geçerliyse `VIDEO_CANARY_RENDER_NOT_ENABLED`.
- Video seslendirme yalnız `en-US` / `en-GB`; yedek sağlayıcı yok. Etkileşimli `/api/tts` kapısı video bağlamlarını kabul etmez (değişmedi).
- Gerçek video seslendirmesi yapılmadı. Ayrıntı: `docs/VIDEO-CANARY-CONTRACT.md`.
