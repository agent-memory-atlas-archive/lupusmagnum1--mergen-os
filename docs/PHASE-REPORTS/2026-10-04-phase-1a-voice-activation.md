# MERGEN OS — FEATURE STATUS REPORT · Faz 1A Canlıya Alma (Ses Politikası Zorlaması + Kokoro Önizleme)

> Immutable tarihli rapor. Faz 1A kodu normal modda canlıya alındı ve ses politikası canlı doğrulandı.
> 90 saniyelik gözlem sırasında **öngörülmeyen otonom yazımlar** (trend tarayıcısı) görüldü; talimat gereği resmî guard
> ucuyla **kill switch açıldı** ve çalışma durduruldu. Güncel durum: `docs/FEATURE-STATUS.md`.

## Report header
- **Timestamp:** 2026-10-04 07:56
- **Phase:** Faz 1A canlıya alma — video seslendirme engeli, üç workflow için `next_run` ilerletme, normal açılış, canlı doğrulama
- **Commit hashes:** `d27a3e8` canlı zorlama + Kokoro adaptörü · `65e0354` HUD önizleme · `8166b83` dilim 2 belgeleri · `e6c06f1` video seslendirme engeli · bu rapor = rapor commit'i (`git log -1 -- docs/PHASE-REPORTS/2026-10-04-phase-1a-voice-activation.md`)
- **Baseline and final system state:** önce Mergen kapalı (06:39 makine yeniden başlangıcından beri); test modu PID 10592 (07:35–07:37) · sonra Mergen PID 9696 (07:49:03 normal açılış; npm 19480, konsol 2840), portlar 3000/3100 (9696), 8012 (workspace-mcp), yerel ses sunucusu 8769 (PID 10504; yeni kodla 07:48'de yeniden başlatıldı)
- **Kill switch:** false → **true** (07:53:16, `POST /api/guard`, denetim kaydı #2037)
- **Trader:** paper / enabled / grid BTCUSDT → aynı ayar (`cfgOtherHash 38537efbd5ae`), emir 12 → 12, portföy aynı; yalnız kayan fiyat penceresi ve gün başı alanı ilerledi
- **Scheduler/workflow state:** 18 workflow; kullanıcı onayıyla #14, #4, #20'nin yalnız `next_run` alanı ilerletildi; açılıştan sonra hiçbir zamanlanmış workflow çalışmadı (schedulerRuns 1090 → 1090)
- **External action count:** 0 (yayın, yükleme, mesaj, OAuth, connector eylemi, emir yok). Okuma amaçlı olağan açılış bağlantıları ve trend tarayıcısının haber okuması + LLM çağrıları oldu.

## Incident — unexpected autonomous writes during the stability smoke (kill switch engaged)
- **Ne oldu:** Mergen'in trend tarayıcısı (`services/trend.js`; zamanlanmış workflow değil) açılıştan 90 sn sonra olağan taramasını yaptı, eşiği geçen iki haber için LLM ile storyboard üretti ve render'a gönderdi.
  - 07:51:01 içerik #55 (ai) · 07:51:20 içerik #56 (crypto); denetim kayıtları #2033–#2036 (`studio:create`, `trend:video`).
  - İki render da yeni ses kapısında başlamadan durdu: `status = failed`, `VOICE_EXPORT_BLOCKED`. Sentez, alt süreç, video dosyası, yayın yok.
- **Neden öngörülmedi:** açılış öncesi kontrolüm yalnız zamanlanmış workflow'lara bakıyordu; trend tarayıcısının açılışta kendi kendine tarama yaptığını hesaba katmadım.
- **Tespit:** 90 sn gözlemin sayaç karşılaştırması (audit 2034 → 2036, content 55 → 56).
- **Müdahale:** talimattaki kural uygulandı — 07:53:16'da resmî guard ucuyla kill switch TRUE; başka düzeltme yapılmadı.
- **Kill switch sonrası:** 60 sn içinde yeni içerik, workflow, onay, kanıt, komut, mesaj veya emir yok. Tek yeni denetim kaydı Mergen'in olağan otomatik yerel yedeği (#2038, 07:54:06).
- **Kalıcı etki:** iki `failed` içerik kaydı ve dört denetim kaydı; LLM kullanımı (iki tarama + iki storyboard). Trend tarayıcısı günde en fazla 2 video kuralını bugün için doldurdu ve kill switch'e uyar.
- **Devam eden sonuç:** seslendirme engelli kaldıkça tarayıcı ve günlük video workflow'u storyboard üretip `failed` kaydı bırakır. Bu, video seslendirmeyi kapatma kararının doğrudan sonucudur; kapsam kararı kullanıcıya aittir.

## Second finding — one unplanned real synthesis during verification
- Canlı doğrulamada Türkçe açık-önizleme isteği gönderirken kabuk Türkçe karakterleri `?` yaptı; dil tespiti metni İngilizce saydı ve kapı izinli bir açık önizleme olarak **bir kez gerçek sentez** yaptı (07:49:38, `VOICE_PREVIEW_OK`, 24 karakter).
- Ses yalnız HTTP yanıtı olarak döndü; oynatılmadı, Mergen tarafında dosyaya veya DB'ye yazılmadı. Yanıtın ham baytları araç çıktı dosyasına metin olarak düştü (geçerli bir medya dosyası değil).
- Doğru UTF-8 gövdeyle tekrarlanan istek beklenen sonucu verdi: 403 `VOICE_LOCALE_NOT_SUPPORTED`.
- Bulgu: dil tespiti sezgisel; Türkçe karakter içermeyen Türkçe metin İngilizce sanılır.

## Video narration fix (`e6c06f1`)
- `services/studio.js` `render()`: iş dosyası ve alt süreçten önce merkezi karar (`narrationDecision('kokoro_local','video_narration')`) → `VOICE_EXPORT_BLOCKED`; içerik `failed`.
- `studio/studio.py` `tts()`: ilk çalışan satırda durur. `studio/voice.py` `synth()`: yalnız `explicit_user_hud_preview` bağlamı; aksi `KOKORO_PREVIEW_ONLY` (model yüklenmeden).
- `services/video-factory.js` `start()`: ayrı video motoru bulut neural sesleriyle seslendiriyordu (envanterde sonradan bulunan üçüncü Edge yolu; `content_render` aracı onay gerektirmiyor). `EDGE_TTS_EXPORT_BLOCKED`; motora istek gönderilmez.
- Testler: 366 → **367/367**. Yeni test: 7 render/export bağlamı × sağlayıcılar için merkezi karar; 19 bağlam + 6 bayrakta Kokoro transportuna 0 istek; video motoruna 0 istek; Studio render'da alt süreç yok ve içerik `failed`; kaynak sırası (kapı → iş dosyası → spawn) ve Python korumaları.
- Canlı kanıt: yukarıdaki #55 ve #56.

## Workflow `next_run` update (user-approved, Option 2)
| id | Ad | Plan | Eski `next_run` | Yeni `next_run` | Tanım hash'i (önce = sonra) |
|---|---|---|---|---|---|
| 14 | Comment sweep | günlük 20:00 | 2026-10-03 20:00:00 | 2026-10-04 20:00:00 | `cd6d77951d0f…` |
| 4 | End-of-day learning | günlük 23:30 | 2026-10-03 23:30:00 | 2026-10-04 23:30:00 | `ec55c9de40a5…` |
| 20 | Günlük Dikey Video Üretimi | günlük 07:00 | 2026-10-04 07:00:00 | 2026-10-05 07:00:00 | `8c82f7d9a05a…` |

- Yeni zaman, zamanlayıcının kendi `computeNextRun` fonksiyonuyla hesaplandı ve plan saatiyle eşleştiği doğrulandı.
- Yazım 07:48:32'de, Mergen kapalıyken, tek işlemde yapıldı; her satır `WHERE id=? AND next_run=<eski> AND enabled=1` ile ve tam 1 satır değişimiyle.
- İşlem içinde tüm tablo yeniden okundu: satır sayısı aynı, üç satırda yalnız `next_run` farklı, diğer tüm satır ve alanlar birebir aynı; aksi halde ROLLBACK olacaktı.
- Tablo hash'i `fb3d93600958…` → `0b48e409bd79…`. Bağımsız karşılaştırma: 18 etkin workflow'da yalnız bu üç `next_run` farkı; gecikmiş 3 → 0.
- Workflow çalıştırma, dry-run veya dispatch yapılmadı. Yedek `backups/manual/2026-10-04-0735-pre-phase1a-voice-enforcement` yazımdan önce açık yol gate'iyle yeniden doğrulandı.

## ACTIVE — Production Ready
| Feature | Evidence / test | Risk level | Approval requirement | Known limitations |
|---|---|---|---|---|
| Canlı ses kapısı (`/api/tts`, `/api/voice`, `services.tts`) | Canlı: bağlamsız → 403 `VOICE_CONTEXT_REQUIRED`; niyet yok → `VOICE_EXPLICIT_USER_INTENT_REQUIRED`; 9 engelli bağlam → doğru kod; ses sunucusu logunda bu isteklerden sentez yok | Düşük | — | `/api/voice` canlıda çağrılmadı (ajanı tetikler); testle doğrulandı |
| Edge-TTS zorlaması | Çağrı kodu yok; durum ucu `edgeTts: { enforced: true, previewEnabled: false, fallback: false }` | — | Ayrı karar | — |
| Kokoro açık-tıklama önizlemesi | Durum ucu `available: true`; Ayarlar satırı etkin ("Voice provider ready."); 31 mesajda Read aloud | Düşük | Kullanıcı tıklaması | Yalnız İngilizce; dil tespiti sezgisel |
| Video seslendirme engeli | Canlı: #55, #56 `VOICE_EXPORT_BLOCKED` | — | Ayrı karar | Video üretimi çalışmaz |

## ACTIVE — Sandbox / Local Only
| Feature | Allowed scope | Prohibited scope | Promotion criteria |
|---|---|---|---|
| Yerel ses sunucusu (`start-voice.cmd`) | `127.0.0.1:8769`, model doğrulanmış, yalnız önizleme bağlamı | Dış ağ, önizleme dışı sentez | Elle başlatılır |

## IN PROGRESS
| Feature | Completed work | Remaining work | Blocker / dependency |
|---|---|---|---|
| Canlıya alma sonrası kararlar | Kod canlıda, doğrulandı | Kill switch'in kapatılması; trend/otomatik video kararı | Kullanıcı kararı |

## PLANNED — Not Implemented
| Feature | Target phase | Prerequisite | Risk and license notes |
|---|---|---|---|
| Render için onaylı ses sağlayıcısı | Ayrı karar | Lisans/sağlayıcı seçimi | Bugün video üretimi kapalı |
| Çok dilli önizleme, otomatik sesli yanıt | Ayrı karar | — | — |

## EXPLICITLY EXCLUDED
| Feature or capability | Reason | Security / license / cost / policy rationale |
|---|---|---|
| Gerçek ses oynatma testi, Preview/Read aloud tıklaması | Talimat | — |
| `/api/voice` canlı çağrısı | Ajanı ve LLM'i tetikler | Yan etki |
| Kill switch sonrası başka düzeltme | Talimat: dur ve kanıt topla | — |

## Live voice verification (normal mode)
- `GET /api/voice-preview/status`: `kokoro_local`, `available: true`, `policyVersion: voice-policy/2`, `automaticReply: false`, `edgeTts.fallback: false`.
- `POST /api/tts` (sentezden önce reddedilenler): bağlamsız ×2 → 403 `VOICE_CONTEXT_REQUIRED`; niyet yok → `VOICE_EXPLICIT_USER_INTENT_REQUIRED`; `video_narration`, `video_render`, `export_audio` → `VOICE_EXPORT_BLOCKED`; `publish`, `upload` → `VOICE_PUBLISH_BLOCKED`; `scheduled_workflow` → `VOICE_WORKFLOW_BLOCKED`; `background_response` → `VOICE_BACKGROUND_BLOCKED`; `batch` → `VOICE_BATCH_BLOCKED`; `artifact` → `VOICE_PERSISTENCE_BLOCKED`; Türkçe açık önizleme (doğru kodlamayla) → `VOICE_LOCALE_NOT_SUPPORTED`.
- Loglar yalnız kod + uzunluk + özet + politika sürümü içeriyor; kullanıcı metni yok.
- "Kokoro kapalıyken yedek yok" canlıda denenmedi (sunucuyu durdurmak gerekirdi); testlerle ve test modu öncesi denemeyle doğrulandı.

## HUD / browser (GET only, no clicks on Preview or Read aloud)
- Sayfa açılışında `/api/tts` isteği ve `<audio>` öğesi yok; yalnız salt-okunur durum GET'i.
- Ayarlar: "Voice preview" satırı, tek düğme "Preview" (etkin), yalnız-önizleme metni, durum "Voice provider ready.".
- 31 asistan mesajının 31'inde Read aloud düğmesi; sesli yanıt anahtarı "VOICE OFF"; tarayıcı sesi yedeği yok; test adaptörü tanımsız.
- 720 / 1280 / 1440: panel görünüm içinde, yatay taşma yok, satır panel genişliğini değiştirmiyor (433 px; 720'de 210 px).
- Arapça: `dir=rtl`, metinler çevrili, taşma yok. Ağ kaydında yalnız GET; konsoldaki tek hata bilinen PWA servis çalışanı kaydı.

## Stability smoke (90 s, read-only, no POST)
- 07:51:08 → 07:52:38, 10 ölçüm.
- Değişmeyen: approvals 58, factory onayı 0, proofs 310, commands 1511, messages 2765, trade_orders 12, schedulerRuns 1090, schedule hash `b8f5399e43e9`, adaylar 0, `skill-factory` audit 0, taslak/kabul klasörü yok, ses sunucusu logu +0 satır.
- **Değişen:** audit 2034 → 2036, content 55 → 56 (trend tarayıcısı; yukarıdaki olay). Gözlem başlamadan 7 sn önce de #55 oluşmuştu (audit 2032 → 2034).

## Tests
- `npm run test:report` → **367/367 geçti, 0 başarısız** (video seslendirme engeli sonrası, açılıştan önce).

## Secret scan
- Her commit öncesi `--staged`: 0 bulgu.

## License state
- Değişmedi. Bağımlılık dosyaları değişmedi; paket kurulmadı; model indirilmedi.

## Risk
- Video üretimi (günlük workflow, trend tarayıcısı, uzun video, ayrı video motoru) artık render edemez; tarayıcı çalıştıkça LLM harcayıp `failed` kayıt bırakır.
- Kill switch açıkken trader, zamanlayıcı ve ajan araçları durur; 08:00 ve sonrasında zamanı gelen workflow'lar kill switch kapatılınca çalışır.
- Dil tespiti sezgisel (yukarıdaki ikinci bulgu).

## Approval requirements
- Kill switch'in kapatılması, trend/otomatik video kararı, render için ses sağlayıcısı: ayrı açık onay.

## Known limitations
- Canlıda gerçek önizleme tıklaması ve ses oynatma test edilmedi (talimat).
- Yerel ses sunucusu elle başlatılır; makine yeniden başlarsa `start-voice.cmd` yeniden çalıştırılmalıdır.

## Rollback
- Ses commit'leri: `git revert e6c06f1 8166b83 65e0354 d27a3e8` (ardından resmî yeniden başlatma). Yalnız video seslendirme engelini geri almak için: `git revert e6c06f1`.
- Üç workflow'un `next_run` değerlerini eski haline döndürmek (Mergen kapalıyken; eski zamanlar geçmişte olduğundan açılışta hemen çalışırlar):
  - `UPDATE schedules SET next_run='2026-10-03 20:00:00' WHERE id=14 AND next_run='2026-10-04 20:00:00';`
  - `UPDATE schedules SET next_run='2026-10-03 23:30:00' WHERE id=4 AND next_run='2026-10-04 23:30:00';`
  - `UPDATE schedules SET next_run='2026-10-04 07:00:00' WHERE id=20 AND next_run='2026-10-05 07:00:00';`
- Tam veri geri dönüşü: resmî restore prosedürü ile `backups/manual/2026-10-04-0735-pre-phase1a-voice-enforcement` (schedule yazımından ve açılıştan önce alındı).
- Kill switch: HUD'daki kırmızı düğme veya guard ucu ile kapatılır (kullanıcı kararı).

## No-change guarantees
- Onaylar (58), kanıtlar (310), komutlar, mesajlar, emirler (12), trader ayarı, zamanlanmış çalışma sayısı, 38 skill (25 aktif / 13 pasif; hash aynı), Faz 3 kapsamı `["tools"]` ve adaylar (0), DB şeması (79 tablo, 35 indeks, hash `f71fa0ca813dcbe7`), `workspace/skill-drafts` ve `workspace/skill-intake` (yok): değişmedi. Draft skill oluşturulmadı, Skill Factory aracı çalıştırılmadı.
- Değişenler: üç workflow'un `next_run` alanı (onaylı), kill switch (talimat gereği), iki `failed` içerik kaydı ve altı denetim kaydı (trend ×4, guard ×1, otomatik yedek ×1), trader'ın kayan fiyat/gün başı alanları.

## Next safe phase
- Dur. Kararlar: kill switch'in kapatılması; trend tarayıcısı / otomatik video üretimi; render için ses sağlayıcısı. Faz 2, STT, otomatik sesli yanıt, gerçek önizleme oynatma testi, publish/export veya başka workflow değişikliği başlatılmadı.
