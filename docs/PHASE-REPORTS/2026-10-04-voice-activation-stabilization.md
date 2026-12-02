# MERGEN OS — FEATURE STATUS REPORT · Voice Activation Stabilization (Trend Radar açık, video adayları erken erteleniyor)

> Immutable tarihli rapor. Trend Radar açık bırakıldı; video adayları storyboard/LLM/render aşamasından önce
> `deferred` oluyor. Önizleme locale kontrolü sıkılaştırıldı. Kod canlıda. **Kill switch hâlâ AÇIK**: 12 koşulun tamamı
> sağlandı, ancak kapatıldığı anda 7 gecikmiş workflow çalışacağı için kapatma kararı kullanıcıya bırakıldı.
> Güncel durum: `docs/FEATURE-STATUS.md`.

## Report header
- **Timestamp:** 2026-10-04 08:58
- **Phase:** Voice activation stabilization — içerik ön kontrolü / maliyet kapısı, Trend Radar erteleme, locale fail-closed
- **Commit hashes:** `514dda1` ön kontrol + Trend Radar + giriş noktası kapıları + locale · `d7919e5` HUD durum satırı + i18n · belge commit'i = bu raporun commit'i (`git log -1 -- docs/PHASE-REPORTS/2026-10-04-voice-activation-stabilization.md`)
- **Baseline and final system state:** önce Mergen PID 9696 (07:49'dan beri, kill switch açık) · test modu PID 8144 (08:51–08:52, kapatıldı) · sonra Mergen PID 5028 (08:52:30 normal açılış; npm 15784, konsol 13360), portlar 3000/3100 (5028), 8012 (workspace-mcp), yerel ses sunucusu 8769 (PID 10504, değişmedi)
- **Kill switch:** true → **true** (07:53:16'da açıldı, denetim #2037; bu görevde değiştirilmedi)
- **Trader:** paper / enabled / grid BTCUSDT → aynı (emir 12 → 12; kill switch açıkken işlem yapmaz)
- **Scheduler/workflow state:** 18 workflow; tanımlar ve `next_run` değerleri değişmedi (tanım hash'i `31f08df315a8` aynı). Kill switch açık olduğundan 08:56'da 3, 09:00 itibarıyla 7 workflow gecikmiş durumda; hiçbiri çalışmadı (schedulerRuns 1090 → 1090)
- **External action count:** 0

Sayaçlar baştan sona aynı (08:38 → 08:56): approvals 58 · proofs 310 · audit 2038 · commands 1511 · messages 2765 · trade_orders 12 · schedulerRuns 1090 · content 56 (failed 30, deferred 0) · trend_seen 418 · LLM bugün 4 çağrı / 14933 token · 79 tablo, şema hash `f71fa0ca813dcbe7` · 38 skill (hash aynı) · kapsam `["tools"]` · 0 aday · taslak/kabul klasörü yok.

## Why the kill switch was not released
- Yetki koşulları (1–12) sağlandı (aşağıda). Kapatma yetkisi verildi, zorunluluk değil.
- Kill switch kapatılır kapatılmaz zamanlayıcı gecikmiş 7 workflow'u çalıştırır: #22 YouTube SEO, #17 gelen kutusu taraması (Gmail taslağı hazırlar), #23 grid trading stratejileri, #1 sabah brifingi, #19 ve #26 günlük video üretimi, #21 affiliate içerik üretimi ve sosyal yayın.
- Bu çalışmalar LLM çağrısı, komut/mesaj kaydı, olası içerik kaydı (`content_plan`), connector okuması/taslağı ve onay istekleri üretir. 90 saniyelik gözlemdeki "beklenmeyen LLM / içerik yazımı / connector / publish" kuralını neredeyse kesin tetikler ve kill switch'i yeniden açmam gerekirdi.
- `next_run` alanlarını değiştirmem bu görevde yasak; önceki turda kullanıcı gecikmiş workflow'ların açılışta çalışmasını istememişti.
- Video workflow'ları (#19, #26, #21) çalışsa bile video üretimi başlamaz: `studio_create`, `longform_create`, `content_render` "ertelendi" yanıtı döner, `create_video` kapıda durur.

## Kill switch incident record
- **07:53:16:** Faz 1A canlıya alma gözleminde Trend Radar'ın öngörülmeyen yazımları (2 storyboard, 4 denetim kaydı, LLM kullanımı; render'lar ses kapısında durdu) görüldü; resmî guard ucuyla kill switch açıldı (denetim #2037, `user/guard:kill true`).
- **Kök neden:** Trend Radar, ses sağlayıcısı uygun olmasa da LLM ile storyboard üretip render'a gönderiyordu; engel yalnız render aşamasındaydı.
- **Düzeltme (bu görev):** ön kontrol storyboard'dan önceye alındı; video adayları `deferred` olur, LLM/kayıt/render denenmez. Bütçe belirsizken puanlama LLM'siz yapılır.
- **Durum:** kill switch açık; 07:54:06'dan beri yeni denetim kaydı yok.

## Why Trend Radar stays on
- Kullanıcı kararı: haber/trend toplama, tekilleştirme, yerel skorlama ve aday önceliklendirme değeri korunacak.
- Maliyet ve yan etki sorunu Trend Radar'dan değil, adayın video hattına koşulsuz gönderilmesinden kaynaklanıyordu; kapı o noktaya kondu.

## Preflight decision matrix
| Çıktı | Koşul | Karar | Neden kodu |
|---|---|---|---|
| video | render için izinli ses sağlayıcısı yok (bugün) | deferred | `CONTENT_NARRATION_PROVIDER_REQUIRED` |
| video | seçilen sağlayıcı `edge_tts` / `kokoro_local` / bilinmeyen | deferred | `CONTENT_NARRATION_PROVIDER_REQUIRED` |
| video | seslendirme `none` | deferred | `CONTENT_VIDEO_PIPELINE_POLICY_BLOCKED` |
| video | eksik / değiştirilmiş / başka türden bilet | durur | `CONTENT_PREFLIGHT_REQUIRED` |
| metin | kill switch açık | blocked | `CONTENT_KILL_SWITCH_ACTIVE` |
| metin | bütçe belirsiz / dolu | blocked | `CONTENT_BUDGET_UNCERTAIN` / `CONTENT_BUDGET_BLOCKED` |
| metin | render/export/publish niyeti | blocked | `CONTENT_OUTPUT_NOT_PUBLISHABLE` |
| metin | kill switch kapalı + bütçe `ok` | allowed | `CONTENT_ALLOWED` |
| herhangi | eksik/geçersiz girdi | blocked | `CONTENT_PREFLIGHT_INVALID` |

Tam tasarım: `docs/CONTENT-PREFLIGHT.md`.

## Locale reason-code matrix (voice preview)
| Durum | Kod |
|---|---|
| `locale` yok / boş | `VOICE_LOCALE_REQUIRED` |
| Biçim bozuk (`english`, `en_US`, `en-us`, sayı, nesne, çok uzun) | `VOICE_LOCALE_INVALID` |
| İzin listesi dışı (`tr-TR`, `ar`, `de-DE`, `und`, `en-AU`…) — metin İngilizce görünse bile | `VOICE_LOCALE_NOT_SUPPORTED` |
| `tr-TR` + düzgün Türkçe veya ASCII Türkçe ("bugun nasilsin") | `VOICE_LOCALE_NOT_SUPPORTED` |
| `en-US` beyan edilmiş ama metin güvenilir biçimde İngilizce değil (ASCII Türkçe, Türkçe karakter, Arapça, Kiril, İspanyolca/Almanca, `?` ile bozulmuş kelime, yalnız özel ad/sayı) | `VOICE_LOCALE_AMBIGUOUS` |
| Sunucu dil ipucu İngilizce değil | `VOICE_LOCALE_AMBIGUOUS` |
| Unicode yer tutucu (U+FFFD), eşleşmemiş vekil, kontrol karakteri | `VOICE_TEXT_ENCODING_INVALID` |
| `en` / `en-US` / `en-GB` + güvenilir İngilizce + açık niyet + oturum | izinli (geçici önizleme) |

- İstemci locale beyanı tek başına yetki değildir: politika (bağlam, niyet, oturum) önce uygulanır ve metin ayrıca doğrulanır.
- Sunucuda güvenilir ikinci bir locale kaynağı yoktur; yalnız kaba dil ipucu (`guessLang`) ve metin sezgisi vardır. Beyan izni genişletemez, yalnız daraltabilir.
- Sınırlar korundu: 400 karakter, 4 parça, 30 saniye, yalnız localhost, yalnız geçici.

## ACTIVE — Production Ready
| Feature | Evidence / test | Risk level | Approval requirement | Known limitations |
|---|---|---|---|---|
| İçerik ön kontrolü + giriş noktası kapıları | Canlı: `GET /api/content-preflight/status` → `deferred`, `CONTENT_NARRATION_PROVIDER_REQUIRED`; 7 test | Düşük | — | Neden kodu bellekte |
| Trend Radar (açık; kill switch açıkken beklemede) | Canlı: `enabled: true`; 08:54 taraması `CONTENT_KILL_SWITCH_ACTIVE` ile atlandı | Düşük | — | Kill switch kapalıyken canlı tarama henüz gözlenmedi |
| Önizleme locale fail-closed | Durum ucu `localeRequired: true`, `locales: [en, en-US, en-GB]`; testler | Düşük | Kullanıcı tıklaması | Yalnız İngilizce |
| HUD durum satırı | Video Studio paneli; eylem kontrolü yok | — | — | — |

## ACTIVE — Sandbox / Local Only
| Feature | Allowed scope | Prohibited scope | Promotion criteria |
|---|---|---|---|
| Yerel puanlama | Deterministik anahtar sözcük sinyalleri | LLM (bütçe açıkça `ok` değilken) | Bütçe tanımı kullanıcı kararı |

## IN PROGRESS
| Feature | Completed work | Remaining work | Blocker / dependency |
|---|---|---|---|
| Kill switch'in kapatılması | 12 koşul sağlandı | Kapatma + 90 sn gözlem | Kullanıcı kararı: 7 gecikmiş workflow çalışacak |

## PLANNED — Not Implemented
| Feature | Target phase | Prerequisite | Risk and license notes |
|---|---|---|---|
| Render için onaylı ses sağlayıcısı | Ayrı karar | Lisans/sağlayıcı seçimi | Ertelenen adaylar o zamana kadar bekler |
| Ertelenen adaylar için kalıcı neden kaydı | — | Gerekirse | Yeni tablo gerektirir (bu görevde yasak) |

## EXPLICITLY EXCLUDED
| Feature or capability | Reason | Security / license / cost / policy rationale |
|---|---|---|
| `TREND_RADAR=off` | Kullanıcı kararı | — |
| Yeni TTS/STT/video sağlayıcısı, Edge-TTS'in açılması | Talimat | Politika |
| Video narration/render/export/publish | Talimat | Politika |
| `next_run` değişikliği, yeni workflow/schedule | Talimat | — |
| Canlıda önizleme tıklaması, `/api/tts` veya `/api/voice` POST, gerçek sentez | Talimat | — |

## Kill-switch release conditions
| # | Koşul | Durum |
|---|---|---|
| 1 | Trend Radar açık | ✓ `enabled: true` |
| 2 | Video adayları için ön kontrol aktif | ✓ durum ucu + testler |
| 3 | Sağlayıcı yokken storyboard LLM / render / TTS / export / publish = 0 | ✓ testlerde sayaçlar 0 |
| 4 | Locale fail-closed testleri geçti | ✓ |
| 5 | Edge-TTS tüm bağlamlarda kapalı | ✓ `edgeTts.fallback: false`; çağrı kodu yok |
| 6 | Kokoro yalnız açık İngilizce HUD önizlemesi | ✓ |
| 7 | Video/render/export/publish/workflow/arka plan TTS blokları | ✓ |
| 8 | Tam paket, sağlık kapısı, secret scan temiz | ✓ 375/375, `ready`, 0 bulgu |
| 9 | Test modu temiz | ✓ |
| 10 | Normal modda kill switch açıkken GET doğrulaması temiz | ✓ |
| 11 | 60 sn gözlemde beklenmeyen yazım yok | ✓ 70 sn, fark yok |
| 12 | DB şeması ve üretim durumunda açıklanamayan değişiklik yok | ✓ |
| — | Kapatma | **Yapılmadı** (yukarıdaki neden) |

## Zero-call evidence for video candidates
- Test (`tests/content-preflight.test.js`), iki eşik üstü aday: LLM çağrısı 0, `studio.create` 0, alt süreç 0, ağ isteği 0, içerik kaydı 0 (failed dahil), `trend:video` denetim kaydı 0, bildirim 0, schedule sayısı aynı; adaylar `acted = 2`; ikinci taramada yeniden işlenmedi.
- Açık bütçeyle: yalnız 1 puanlama LLM çağrısı; storyboard 0; video yine ertelendi.
- Kill switch açıkken: kaynak toplama 0, LLM 0, `trend_seen` yazımı 0.
- Bypass: biletsiz / değiştirilmiş / ertelenmiş biletle 11 giriş noktasında LLM 0, içerik kaydı 0, alt süreç 0, ağ 0.
- Canlı: açılıştan beri içerik 56 → 56, failed 30 → 30, deferred 0, LLM 4 → 4 çağrı, ses sunucusu logu +0 satır, `[TREND]`/`[STUDIO]`/`[WORKFLOW]` log satırı yok.

## Backup and path gate
- `backups/manual/2026-10-04-0850-pre-voice-stabilization`: `mergen.db` 3301376 B `38BE6CD1…` · `-wal` 527392 B · `-shm` 32768 B · `mergen.snapshot.db` 3317760 B `BE69BEC6…`; SHA-256 + boyut manifest ile eşleşti; `integrity_check = ok`; 79 tablo.
- Gate: boş yol, `.`, `backups/manual`, önceki yedek, `../../` → 5/5 `exit 1`; hedef yol geçti. Başlatma gate'leri: proje kökü, `app.js`, port boş, kill switch DB'de `true`.
- Kapatmalar: hedefin `node app.js` olduğu ve zincirin beklenen konsolda bittiği doğrulandıktan sonra kontrollü Ctrl+C; her iki kapanışta node süreci kalmadı.

## Test-mode proof
- "Güvenli test modu AÇIK"; watchdog, vault, trader, scheduler ve Trend Radar başlatılmadı; HUD salt-okunur.
- Kill switch `true`; `/api/content-preflight/status` → video `deferred`; ses durumu `edgeTts.fallback: false`, `localeRequired: true`.
- `POST /api/tts` ve `POST /api/pipeline/1/start` → 403 (test modu); ses sunucusu logu +0 satır; DB durumu aynı.

## Normal-mode proof (kill switch on, GET only)
- Sağlık 200; sağlık kapısı `ready`; kill switch `true`.
- `/api/content-preflight/status`: `trendRadar.enabled: true`, `active: false` (kill switch), `scoring: local`; `video.decision: deferred`, `reasonCode: CONTENT_NARRATION_PROVIDER_REQUIRED`, `storyboard/render/publish: false`, `autoRetry: false`; ertelenen 0.
- `/api/voice-preview/status`: `kokoro_local`, `previewOnly: true`, `automaticReply: false`, `locales: [en, en-US, en-GB]`, `localeRequired: true`, `edgeTts: { enforced: true, previewEnabled: false, fallback: false }`.
- 38 skill (25 aktif / 13 pasif); Faz 3 kapsamı `["tools"]`, 0 aday; `/factory` ve Skill Factory durumu 200.
- HUD (yalnız GET): Video Studio panelinde durum satırı — "Trend Radar paused (kill switch) · Video generation deferred · Narration provider required · No storyboard, render, or publish attempt was made · Deferred candidates: 0"; satırda düğme/bağlantı/girdi 0; 720/1280/1440'ta taşma yok; Arapça `dir=rtl`; `/api/tts` isteği ve `<audio>` yok.

## Stability observation
- **Kill switch açık, 70 sn (08:53:11 → 08:54:21), 8 ölçüm:** kill switch, approvals, proofs, audit, commands, messages, trade_orders, schedulerRuns, schedule tanım hash'i ve sayısı, content (toplam/failed/deferred), trend_seen (toplam/video/deferred), LLM çağrı ve token, adaylar, tablo sayısı, taslak/kabul klasörü → **fark yok**. Gözlem, Trend Radar'ın 08:54:00 taramasını kapsadı; tarama `CONTENT_KILL_SWITCH_ACTIVE` ile atlandı.
- **Kill switch kapalı 90 sn gözlemi:** yapılmadı (kill switch kapatılmadı).

## Tests
- `npm run test:report` → **375/375 geçti, 0 başarısız** (önceki 367 + 8).
- Yeni: `tests/content-preflight.test.js` (7): karar matrisi, saflık ve bilet doğrulaması, Trend Radar erteleme sayaçları, kill switch, açık bütçe, bypass koruması, araç/HUD çağıranları. `tests/voice-live-gate.test.js` (+1): locale fail-closed.
- Güncellenen: uzun video testleri (test yardımcısı `tests/helpers/video-preflight.js` ile; yalnız testte "onaylı sağlayıcı" durumu), ses kapısı testleri (locale zorunlu, render `deferred`), HUD testleri.

## Secret scan
- Her commit öncesi `--staged`: 0 bulgu.

## License state
- Değişmedi. `package.json`, `package-lock.json`, `studio/requirements.txt` aynı (SHA-256 ön ekleri değişmedi; `git diff` boş). Paket kurulmadı, model indirilmedi.

## Risk
- Kill switch açık kaldıkça trader, zamanlayıcı ve ajan araçları duruyor; gecikmiş workflow sayısı artıyor.
- Video üretimi kapalı; günlük video workflow'ları çalıştığında "ertelendi" yanıtı alır (ajanın kendi LLM çağrısı yine yapılır).
- Yerel puanlama sezgisel; dil tespiti sezgisel (belirsiz her durum reddedilir, bu yüzden bazı geçerli İngilizce kısa metinler de reddedilebilir).

## Approval requirements
- Kill switch'in kapatılması ve gecikmiş workflow'lar için karar; render için ses sağlayıcısı; maliyet bütçesi tanımı.

## Known limitations
- Türkçe önizleme yok. Video narration/export/publish kapalı.
- Ertelenen adaylar otomatik yürütülmez; neden kodu yeniden başlatmada bellekten silinir.
- Yeni ses sağlayıcısı için ayrı karar gerekir.
- Kill switch kapalıyken canlı Trend Radar taraması ve "ertelendi" kaydı henüz gözlenmedi; davranış testlerle doğrulandı.

## Rollback
- `git revert <belge commit'i> d7919e5 514dda1`, ardından resmî yeniden başlatma. DB şeması değişmedi; `trend_seen.acted = 2` değerleri zararsızdır.
- Veri yedeği: `backups/manual/2026-10-04-0850-pre-voice-stabilization`.

## No-change guarantees
- Trader, schedule tanımları ve `next_run` alanları, skill'ler, Faz 3 kapsamı, onaylar, kanıtlar, taslaklar, DB şeması, bağımlılık dosyaları, ses sunucusu: değişmedi. Edge-TTS çağrısı, sentez, render, publish, upload, mesaj, OAuth, connector eylemi, emir yok. Kill switch değiştirilmedi.

## Next safe phase
- Dur. Karar: kill switch'in kapatılması (7 gecikmiş workflow ile birlikte) veya önce bu workflow'lar için ayrı talimat. Faz 2, yeni TTS/STT sağlayıcısı, model indirme, video/render/export/publish veya başka otomasyon başlatılmadı.
