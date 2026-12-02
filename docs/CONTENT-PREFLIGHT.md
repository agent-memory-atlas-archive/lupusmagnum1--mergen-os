# İçerik Ön Kontrolü ve Maliyet Kapısı (Content Eligibility Preflight)

> Amaç: bir içerik adayını (özellikle video) storyboard, LLM, render, TTS, export veya publish aşamasına geçmeden **önce**,
> ucuz ve deterministik biçimde durdurmak. Trend Radar açık kalır; video adayları, video seslendirme için onaylı bir
> sağlayıcı olana kadar `deferred` olur. Kod: `services/core/content-preflight.js` (`content-preflight/1`).

## 1. Akış
```
Trend kaynaklarını topla → normalize / tekilleştir → yerel konu skorlama
→ içerik ön kontrolü → video seslendirme/render yetenek kontrolü
→ uygun değilse `deferred`  (LLM storyboard yok, render yok, TTS yok, export yok, publish yok)
```

## 2. Ön kontrolün özellikleri
- Saf karar fonksiyonu (`evaluate`): ağ, LLM, DB, dosya, araç veya connector çağrısı yapmaz; aynı girdi aynı çıktıyı verir.
- Kaynak metnini almaz ve loglamaz; aday yalnız deterministik bir kimlik/özetle tanımlanır.
- Gizli değer çağrıştıran alan (`apiKey`, `token`, …) veya bilinmeyen alan içeren istek reddedilir.
- Eksik veya geçersiz bağlam fail-closed: `CONTENT_PREFLIGHT_INVALID`.
- Kill switch ve bütçe durumunu `evaluate` okumaz; çağıran verir. Canlı sarmalayıcılar (`forVideo`, `forResearch`) bu iki değeri **yalnız okur**; okuma hatasında kill switch açık ve bütçe belirsiz sayılır.

### Girdi sözleşmesi
`candidateId` (kimlik veya kaynak özeti) · `outputType` (`video | text_briefing | research_candidate`) · `origin` (`trend_radar | workflow | manual | other`) · `channels` · `narrationRequirement` (`required | optional | none`) · `selectedProvider` · `useContext` · `renderIntent` / `exportIntent` / `publishIntent` · `interactiveUserIntent` · `background` · `killSwitch` · `budgetState` (`ok | uncertain | blocked`) · `policyVersion`.

Çıktı: `decision` (`allowed | deferred | blocked`), `reasonCode`, `estimatedCostClass` (`none | low | medium | high`), `downstream` (izinli adımlar), `autoRetry: false`, `policyVersion`, `preflightVersion` ve imza (`sig`).

## 3. Karar matrisi
| Çıktı türü | Koşul | Karar | Neden kodu | Maliyet sınıfı |
|---|---|---|---|---|
| video | render bağlamında izinli ses sağlayıcısı yok (bugünkü durum) | `deferred` | `CONTENT_NARRATION_PROVIDER_REQUIRED` | none |
| video | seçilen sağlayıcı `edge_tts`, `kokoro_local` veya bilinmeyen | `deferred` | `CONTENT_NARRATION_PROVIDER_REQUIRED` | none |
| video | seslendirme `none` (sessiz video hattı yok) | `deferred` | `CONTENT_VIDEO_PIPELINE_POLICY_BLOCKED` | none |
| video | sağlayıcı izinli + kill switch açık | `blocked` | `CONTENT_KILL_SWITCH_ACTIVE` | none |
| video | sağlayıcı izinli + bütçe `ok` değil | `blocked` | `CONTENT_BUDGET_UNCERTAIN` / `CONTENT_BUDGET_BLOCKED` | none |
| video | sağlayıcı izinli + kill switch kapalı + bütçe `ok` | `allowed` | `CONTENT_ALLOWED` | high |
| metin (briefing / research) | render, export veya publish niyeti | `blocked` | `CONTENT_OUTPUT_NOT_PUBLISHABLE` | none |
| metin | kill switch açık | `blocked` | `CONTENT_KILL_SWITCH_ACTIVE` | none |
| metin | bütçe belirsiz / dolu | `blocked` | `CONTENT_BUDGET_UNCERTAIN` / `CONTENT_BUDGET_BLOCKED` | none |
| metin | kill switch kapalı + bütçe `ok` | `allowed` | `CONTENT_ALLOWED` | low |
| herhangi | eksik/geçersiz alan, bilinmeyen alan, eski politika sürümü | `blocked` | `CONTENT_PREFLIGHT_INVALID` | none |

Video seslendirme yeteneği `services/voice/policy.js` `narrationDecision` üzerinden sorulur. Genel durumda `kokoro_local` yalnız açık HUD önizlemesi içindir ve `edge_tts` hiçbir zaman yedek sayılmaz; yerel render modu açık olduğunda onaylı render yolu için Kokoro kullanılabilir. Yerel render modu kapalıysa sağlayıcı uygunluğu yoktur ve aday ertelenir.

Bütçe durumu: `cost_budgets` boşsa veya herhangi bir kapsam tanımsızsa `uncertain`; dolmuş kapsam varsa `blocked`; tüm kapsamlar tanımlı ve en az biri `ok` ise `ok`. 2026-10-13'te bu kurulumda günlük/haftalık/aylık bütçeler $1/$5/$15 olarak tanımlı ve canlı durum `ok` okundu; LLM metin/araştırma işlemleri yalnız bu sınırlar içinde ilerleyebilir.

## 4. Bilet ve bypass koruması
- Her karar süreç başına rastgele bir anahtarla imzalanır. Aşağı akış giriş noktaları bileti `requireVideo` / `requireText` ile doğrular.
- Bilet eksik, değiştirilmiş, başka süreçten/eski politika sürümünden veya yanlış çıktı türündense: `CONTENT_PREFLIGHT_REQUIRED`.
- Bilet geçerli ama karar `allowed` değilse giriş noktası kararın neden koduyla durur.
- Metin bileti video akışına geçemez.

| Giriş noktası | Kapı |
|---|---|
| Trend Radar → Studio | `forVideo` sonucu olmadan `studio.create` çağrılmaz |
| `Studio.create` (storyboard LLM + içerik kaydı) | `requireVideo(…, 'storyboard')` |
| `Studio.render` | ses politikası + seslendirme yeteneği; uygun değilse içerik `deferred` olur (`failed` değil), alt süreç başlamaz |
| `LongForm.create`, `LongForm.approveRender` | `requireVideo` |
| `LongformPipeline.start`, `approveRender`, `retry` | `requireVideo` |
| `ContentEngine.render` → `VideoFactory.start` (ayrı video motoru) | `requireVideo(…, 'render')` + `EDGE_TTS_EXPORT_BLOCKED` |
| Araçlar `studio_create`, `longform_create`, `content_render` | ön kontrol; `deferred` ise aşağı akış çağrılmadan güvenli "ertelendi" yanıtı |
| Araç `create_video` | `VideoFactory.start` kapısında durur; motora istek gitmez |
| HUD: uzun video oluştur/onayla, pipeline başlat/onayla/yeniden dene | ön kontrol; `deferred` ise 409 + "ertelendi" yanıtı |
| Python `studio.tts()`, `voice.synth()` | sentezden önce durur (`VOICE_EXPORT_BLOCKED`, `KOKORO_PREVIEW_ONLY`) |

## 5. Trend Radar davranışı (`services/trend.js`)
- Açık kalır (`TREND_RADAR=off` yapılmadı). Açılıştan 90 sn sonra ve 30 dakikada bir tarar.
- **Kill switch açıkken:** tarama hiçbir şey yapmaz — kaynak toplamaz, LLM çağırmaz, aday/ertelenmiş/içerik kaydı yazmaz. Yalnız salt-okunur durum sunulur.
- **Puanlama:** varsayılan yerel ve deterministik (anahtar sözcük sinyalleri: son dakika fiilleri, büyüklük, büyük aktörler, kanal uyumu). LLM puanlaması yalnız metin ön kontrolü `allowed` ise (kill switch kapalı + açık bütçe) çalışır.
- **Video adayı (eşik üstü):** `forVideo` → `deferred` ise aday `trend_seen.acted = 2` olarak işaretlenir ve bellek içi listeye eklenir. Storyboard LLM, Studio çağrısı, render, TTS, export, publish, bildirim, onay isteği ve yeniden deneme yoktur. Başarısız içerik kaydı oluşmaz.
- Otomatik yeniden deneme yok: görülen başlık yeniden işlenmez; ertelenen aday kendiliğinden yürütülmez.

### Ertelenmiş aday kaydı
- Yeni tablo veya migration yok. Mevcut `trend_seen` tablosu kullanılır: `acted` sütununda `0` görüldü, `1` video başlatıldı, `2` ertelendi.
- Kalıcı tutulan: başlık anahtarı, kanal, başlık (kısa), puan, zaman, `acted`.
- Neden kodu, politika sürümü ve maliyet sınıfı yalnız bellekte tutulur (son 50 aday) ve yeniden başlatmada kaybolur; durum ucu nedeni güncel politikadan yeniden hesaplar.
- Tutulmayan: tam kaynak içeriği, LLM çıktısı, storyboard, ses/video verisi, uç nokta, kimlik bilgisi.

## 6. Görünürlük (yalnız gözlem)
- `GET /api/content-preflight/status`: Trend Radar durumu, video kararı ve neden kodu, ertelenen aday sayıları. Yazmaz; ağ veya LLM kullanmaz.
- HUD Video Studio panelinde durum satırı: "Trend Radar active / paused", "Video generation deferred", "Narration provider required", "No storyboard, render, or publish attempt was made", "Deferred candidates: N". Eylem düğmesi yoktur.

## 7. Bilinen sınırlar
- Ertelenen adayların neden kodu yeniden başlatmada bellekten silinir (`acted = 2` işareti kalır).
- Yerel puanlama sezgiseldir; LLM puanlaması kadar isabetli değildir.
- Ertelenen adaylar otomatik yürütülmez; render için onaylı ses sağlayıcısı ayrı bir karardır.
- `create_video` aracı "ertelendi" yanıtı yerine `CONTENT_PREFLIGHT_REQUIRED` metni döndürür (motora istek gitmez).

## 8. Güncelleme — 2026-10-04: Chatterbox yerel sesi
- Yerel bir ses sağlayıcısı (`chatterbox_local`, `experimental_local_only`) kuruldu ve video bağlamları için politika tanımlandı (`approved_video_canary`, `approved_video_render`; iş kimliği + onay kimliği zorunlu).
- **Bu ön kontrol değişmedi.** `narrationCapability()` hâlâ `voice-policy/2` üzerinden sorar ve hiçbir sağlayıcıyı render için uygun görmez; video adayları `deferred / CONTENT_NARRATION_PROVIDER_REQUIRED` olmaya devam eder.
- Render hattının bu sese bağlanması ayrı bir adımdır. Bağlandığında da ön kontrolün kill switch ve bütçe koşulları aynen geçerli kalır; bütçe tanımsızken (`uncertain`) video üretimi başlamaz.

## 9. Güncelleme — 2026-10-04: Kokoro-only
- Video seslendirme için politika kararı artık Kokoro üzerindedir (`Policy.videoNarration`: yalnız İngilizce, onaylı iş + ön kontrol + kapalı kill switch). Chatterbox geçerli sağlayıcı sayılmaz.
- **Bu ön kontrol yine değişmedi:** `narrationCapability()` eski render bağlamını sorar ve video adayları `deferred / CONTENT_NARRATION_PROVIDER_REQUIRED` olmaya devam eder. `VIDEO_LOCALE_NOT_SUPPORTED` erteleme kodu ön kontrole henüz eklenmedi.
- Render hattının Kokoro'ya bağlanması ayrı bir adımdır.

## 10. Güncelleme — 2026-10-04: video canary kablolaması
- Ön kontrol artık isteğe bağlı `locale` alanını kabul eder. Video adayı için dil beyan edilmişse ve `en-US` / `en-GB` değilse karar `deferred / VIDEO_LOCALE_NOT_SUPPORTED` olur (storyboard, render, yayın yok; otomatik yeniden deneme yok). `forVideo` dili değerlendirmeye iletir.
- Dil verilmezse veya İngilizce ise mevcut davranış aynıdır: `deferred / CONTENT_NARRATION_PROVIDER_REQUIRED`. `narrationCapability()` bilinçli olarak kapalı bırakıldı; ön kontrol tek başına render açmaz.
- Render'a götüren her giriş noktası, imzalı bilete **ek olarak** onaya bağlı geçerli bir seslendirme isteği ister (`services/video/render-gate.js`). Gerçek render kapalıdır (`VIDEO_CANARY_RENDER_NOT_ENABLED`). Ayrıntı: `docs/VIDEO-CANARY-CONTRACT.md`.
- Trend Radar video başlatamaz; adaylar ertelenmeye devam eder.

## 11. Güncelleme — 2026-10-04: canary execution enablement
- `video_canary_render` aracı, girdisinde içerik ön kontrolünün kimliğini ve özetini (`contentPreflightId`, `contentPreflightHash`) zorunlu tutar; eksikse `CONTENT_PREFLIGHT_REQUIRED`. Bu alanlar onayı bağlar.
- Canary bütçe politikası (`local_kokoro_video_canary_v1`) ayrı ve dardır; içerik ön kontrolünün genel bütçe durumunu **değiştirmez**. Ön kontrol hâlâ `deferred / CONTENT_NARRATION_PROVIDER_REQUIRED` döner ve `narrationCapability()` kapalıdır.
- Trend Radar video başlatamaz; araç ajana kapalıdır.

## 12. Güncelleme — 2026-10-05: yürütme planı
- `CanaryExecutionPlan` içerik ön kontrolünün kimliğini ve özetini taşır; plan doğrulaması onaylanan girdiyle birebir uyum ister. Ön kontrol sonucu değişirse plan ve onay geçersizdir.
- İçerik ön kontrolünün kendisi değişmedi: video adayları `deferred / CONTENT_NARRATION_PROVIDER_REQUIRED`; `narrationCapability()` kapalı; Trend Radar video başlatamaz.

## 13. Güncelleme — 2026-10-05: canary ön kontrolü
- İnsan tarafından başlatılan tek canary için dar ve ayrı bir ön kontrol tanımlandı (`canary-preflight/1`, `services/video/canary-draft.js`): kill switch, dil, kaynak bütünlüğü, iddia güvenliği ve gizli değer taraması (başlık, kısa özet ve senaryo metni üzerinde; metin saklanmaz). Kimliği ve özeti onayı bağlar.
- **Genel içerik ön kontrolü değişmedi:** otomatik/arka plan video adayları `deferred / CONTENT_NARRATION_PROVIDER_REQUIRED`; `narrationCapability()` kapalı; Trend Radar video başlatamaz. Canary ön kontrolü yalnız onay taslağı akışında kullanılır.
