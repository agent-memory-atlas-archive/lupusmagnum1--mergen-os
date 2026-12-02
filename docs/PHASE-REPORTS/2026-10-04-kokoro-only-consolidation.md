# MERGEN OS — FEATURE STATUS REPORT · Kokoro-Only Voice Consolidation (kısmi teslim)

> Değişmez (immutable) rapor. Sonradan düzeltme gerekirse dosyanın sonuna tarihli "Correction" bölümü eklenir.
> Kokoro tek etkin yerel ses sağlayıcısı; Chatterbox devre dışı; Edge-TTS kapalı. **Video render hattı ve asistan sesli yanıt düğmesi bu politikaya bağlanmadı** (aşağıda).
> YouTube OAuth, yükleme, herkese açık yayın, sosyal hesap, otomatik video, yorum/DM veya trade işlemi yapılmadı.

## Report header
- **Timestamp:** 2026-10-04 16:05
- **Phase:** Kokoro-only voice consolidation — `voice-policy/3`, 9 dil / dil başına tek resmi ses, 5 izinli bağlam (politika), Chatterbox `experimental_disabled`, HUD güncellemesi, resmi yeniden başlatma
- **Commit hashes:** `0f0009f` kod + testler · belge commit'i = bu raporu içeren commit
- **Baseline and final system state:** önce Mergen PID 21880 (15:18:04) · test modu PID 10164 (15:59:13, kapatıldı) · sonra **PID 8028** (15:59:46 normal açılış), portlar 3000/3100, 8012; Kokoro ses sunucusu yeni kodla yeniden başlatıldı (8769, 15:59:08); Chatterbox süreci yok
- **Kill switch:** false → false (değiştirilmedi)
- **Trader:** paper / enabled → aynı; ayar hash'i `f73b35f09ede`, portföy hash'i `08a121722d3a`, emir 13 → 13
- **Scheduler/workflow state:** 82 satır / 18 etkin; tanım, `next_run`, `last_run` hash'leri aynı; gecikmiş 0
- **External action count:** 0

## Scope delivered versus requested
| İstenen | Durum |
|---|---|
| Kokoro tek etkin yerel sağlayıcı | **yapıldı** (`voice-policy/3`) |
| 9 dil, dil başına tek resmi ses, karışım/çapraz dil/klonlama yok | **yapıldı**; her dil için teknik duman testi yapıldı |
| tr / ar / ru / ko: yalnız metin, `VOICE_LOCALE_NOT_SUPPORTED` | **yapıldı** |
| `KOKORO_VOICE_LOCALE_MISMATCH` | **yapıldı** |
| Chatterbox `experimental_disabled`, başlatılamaz, her bağlamda `CHATTERBOX_EXPERIMENTAL_DISABLED` | **yapıldı**; kurulum diskte duruyor |
| Edge-TTS kapalı, yedek yok | değişmedi (kapalı) |
| Açık HUD önizlemesi (9 dil) | **yapıldı** (`/api/tts`, `/video-launch` ses denemesi) |
| Açık asistan sesli yanıtı | politika ve canlı kapı **hazır** (`assistant_explicit_voice_reply`); HUD'de "Voice replies: On" anahtarı **yapılmadı** |
| Onaylı İngilizce video seslendirme / render | politika kararı **hazır** (`videoNarration`); **render hattına bağlanmadı** |
| Video kalite kapısı, artifact kaydı | **yapılmadı** |
| Trend Radar uygunluk ve `VIDEO_LOCALE_NOT_SUPPORTED` erteleme kodu | **yapılmadı**; mevcut erteleme davranışı aynı (`CONTENT_NARRATION_PROVIDER_REQUIRED`) |
| HUD güncellemesi (Video Launch, Voice Packs) | **yapıldı**; ana HUD'de ayrı "Voice Settings" yüzeyi eklenmedi |
| Yedek, resmi yeniden başlatma, test modu, 90 sn gözlem | **yapıldı** |

Video hattı (storyboard → onaylı iş → seslendirme → render → kalite kapısı) çekirdek üretim kodunda geniş bir değişikliktir ve bu turda bağlanmadı; yarım bağlı bir hat yerine mevcut erteleme korundu.

## Kokoro-only decision matrix
| Sağlayıcı | Durum | Canlı karar |
|---|---|---|
| `kokoro_local` | **tek etkin** | 5 bağlamda izinli (koşullarla) |
| `chatterbox_local` | `experimental_disabled` | her bağlamda `CHATTERBOX_EXPERIMENTAL_DISABLED` |
| `edge_tts` | kapalı | önizleme adaptörü açık değil; yedek değil |
| bilinmeyen / bulut | — | `VOICE_PROVIDER_NOT_APPROVED` |
Yedek zinciri yoktur: Kokoro kullanılamıyorsa istek hata ile biter.

## Supported locale and voice manifest (`config/kokoro-manifest.json`)
| Locale | Kokoro dil kodu | Ses |
|---|---|---|
| en-US | en-us | `am_michael` |
| en-GB | en-gb | `bm_george` |
| es | es | `ef_dora` |
| fr | fr-fr | `ff_siwis` (CC BY atıf notu) |
| hi | hi | `hf_alpha` |
| it | it | `if_sara` |
| ja | ja | `jf_alpha` |
| pt-BR | pt-br | `pf_dora` |
| zh-CN | cmn | `zf_xiaobei` |
- Takma adlar: `en` → en-US, `pt` → pt-BR, `zh` → zh-CN. Diğer bölge kodları (ör. `pt-PT`, `zh-TW`, `es-MX`) reddedilir.
- Yalnız metin: `tr`, `ar`, `ru`, `ko` (ve tabloda olmayan her dil, ör. `de`).
- Önceki İngilizce ses iki sesin karışımıydı (`mergen`); karışım kuralı gereği tek resmi sese (`am_michael`) geçildi. **İngilizce önizleme sesi değişti.**
- Model dosyaları ve hash'leri değişmedi (2 dosya; manifestteki SHA-256 ile doğrulanır).

### Dil duman testi (2026-10-04, yeni `voice.py`, çevrimdışı, dosya yazılmadan)
9 / 9 dilde sabitlenen sesle ses üretildi (tek kısa cümle; 24 kHz; sentez 0.7–2.5 sn). Reddedilenler doğrulandı: tr/ar/ru/ko/de/boş dil → `VOICE_LOCALE_NOT_SUPPORTED`; yanlış ses → `KOKORO_VOICE_LOCALE_MISMATCH`; bağlamsız / `public_publish` / `workflow` → `KOKORO_CONTEXT_BLOCKED`; İspanyolca video bağlamı → `VIDEO_LOCALE_NOT_SUPPORTED`.
**Teknik çalışırlık testidir; kalite değerlendirmesi değildir.** Kaynağın notuna göre İngilizce dışı destek zayıf olabilir; Japonca, Çince ve Hintçe için kurulu çalışma zamanının espeak tabanlı fonemlemesi kullanılır. Hiçbir ses dinleyici tarafından değerlendirilmedi.

## Chatterbox disabled proof
- `services/voice/chatterbox-policy.js`: `ENABLED = false`; `evaluate` her istek için `CHATTERBOX_EXPERIMENTAL_DISABLED`; `narrationCapability` → `available: false`.
- `services/chatterbox-runtime.js`: `start()` ilk satırda reddeder; süreç başlatılmaz; `autoStart: false`. `app.js` içinde Chatterbox başlatma yok.
- Canlı: `/api/video-launch/status` → `state: experimental_disabled`, `enabled: false`, `runtime: stopped`, izinli bağlam 0. Chatterbox süreci 0, 8770 dinleyicisi yok.
- Registry: `approvalStatus: experimental_disabled`; seçim `VOICE_PACK_PROVIDER_DISABLED`.
- Kurulum klasörü (`<MERGEN_HOME>/skills/chatterbox`: venv, model, deneme çıktıları) dokunulmadan duruyor; silinmedi.

## Edge-TTS absent proof
- `/api/voice-preview/status` → `edgeTts: { enforced: true, previewEnabled: false, fallback: false }`, `cloud: false`.
- Politika matrisinde `edge_tts` için izinli bağlam 0. Kaynak taramaları (mevcut testler) Edge çağrı kodunun olmadığını doğrular.

## Allowed and blocked context matrix (`kokoro_local`)
| Bağlam | Karar | Koşul |
|---|---|---|
| `explicit_user_hud_preview` | izinli | açık niyet + etkin oturum |
| `assistant_explicit_voice_reply` | izinli | açık niyet + etkin oturum; otomatik değil |
| `approved_video_canary`, `approved_video_render`, `approved_local_upload_preparation` | izinli | iş kimliği + onay kimliği + içerik ön kontrolü + kill switch kapalı |
| `public_publish`, `publish`, `social_post`, `upload`, `connector` | engelli | — |
| `workflow`, `schedule`, `background`, `automatic_reply`, `batch` | engelli | — |
| `email`, `dm`, `message_attachment` | engelli | — |
| bilinmeyen / bağlamsız | engelli | — |
Kill switch açıkken tüm bağlamlar engellidir. Etkileşimli ses kalıcı olamaz. Video bağlamları etkileşimli `/api/tts` kapısından geçemez.

## Video narration policy
- `Policy.videoNarration`: yalnız `approved_video_canary` / `approved_video_render`, yalnız `en-US` / `en-GB`, iş + onay + ön kontrol + kapalı kill switch. Diğer diller `VIDEO_LOCALE_NOT_SUPPORTED`.
- Varsayılan video dili `en-US`. Python sunucusu video bağlamında İngilizce dışı dili ayrıca reddeder.
- **Bağlı olmayanlar:** `Studio.render`, `studio.py tts()`, içerik ön kontrolünün seslendirme yeteneği ve Trend Radar hâlâ eski kapıyı kullanır. Canlı `/api/content-preflight/status`: video `deferred / CONTENT_NARRATION_PROVIDER_REQUIRED`. Storyboard, seslendirme, render, ffmpeg: 0.
- Herkese açık yayın ayrı onay ister ve `youtube_publish` aracı `public`'i reddeder (önceki görev).

## Trend Radar behavior
- Açık, yerel puanlama; değişmedi. Video adayları ertelenmeye devam ediyor; hiçbir video işi başlamadı.
- Gözlem sırasında iki yeni başlık görüldü (eşik altı; `trend_seen` 420 → 422). Bu, Trend Radar'ın olağan taramasıdır; sentez veya içerik kaydı oluşmadı.

## HUD and browser validation
- `/video-launch`: "Kokoro local voice" (etkin, hazır), dil ve ses listesi, yalnız metin dilleri notu, "Local voice only — no export, publishing, workflows, or automation", diğer sağlayıcılar (Chatterbox: "Experimental provider disabled."; Edge-TTS: "Disabled; no fallback."), İngilizce video seslendirme notu, ayrı yayın onayı notu. Sağlayıcı kurma/indirme/etkinleştirme, otomatik yayın, otomatik video, yorum/DM kontrolü yok.
- Chatterbox başlat/durdur düğmeleri kaldırıldı. Ses denemesi mevcut Kokoro kapısını (`/api/tts`) kullanır; yalnız tıklamada.
- Canlı HUD (tıklama yok): en/tr/ar × 375/720/1280/1440 = 12 yükleme; yatay taşma yok, Arapçada RTL, GET dışı istek 0, dış adres 0, konsol hatası 0. Açılış istekleri: `GET /api/video-launch/status`, `/api/content-preflight/status`, `/api/revenue-launch/status`.
- `/voice-packs`: Kokoro "Active", Chatterbox "Experimental provider disabled."

## Backup and restart proof
- Yedek: `backups/manual/2026-10-04-1540-pre-kokoro-only-activation`; boyut + SHA-256 eşleşti; `integrity_check` ok; 79 tablo. Yol kapısı 7/7 geçersiz yolu reddetti.
- Kapatma: süreç zinciri doğrulandı, Ctrl+C, portlar kapandı.
- Kokoro ses sunucusu: yalnız `voice.py serve` süreçleri sonlandırılıp `start-voice.cmd` ile yeniden başlatıldı; `/health` → 9 dil, `voice_blend: false`, `voice_cloning: false`, `fallback: false`.
- Test modu (PID 10164, yalnız GET): yeni durum uçları 200; Kokoro `available`, Chatterbox `experimental_disabled`; durum farkı yok.
- Normal mod: PID 8028; `/video-launch`, `/voice-packs`, `/launch`, `/products` 200.

## Stability observation (normal mod, 90 sn, 10 sn aralık)
- Pencere 16:00:00 → 16:01:30, 10 ölçüm. Tek fark: `trend_seen` 421 → 422 (Trend Radar'ın açılış taraması; eşik altı başlık).
- Değişmeyenler: kill switch false, onay 58, proof 310, denetim 2043, komut 1515, mesaj 2773, emir 13, zamanlayıcı kaydı 1094, içerik 56 (ertelenen 0), LLM 8, tablo 79.
- Kullanıcı başlatmadan sentez yok: ses sunucusu günlüğünde yalnız açılış satırı. Chatterbox süreci 0. Bulut/Edge çağrısı yok.
- Önizleme tıklaması, gerçek sentez, video işi veya herkese açık eylem canlıda yapılmadı.

## ACTIVE — Production Ready
| Feature | State |
|---|---|
| Kokoro açık HUD önizlemesi (9 dil) | Canlı |
| `voice-policy/3`, dil/ses tablosu, bağlam kuralları | Canlı |
| İçerik ön kontrolü, Trend Radar erteleme | Değişmedi |

## ACTIVE — Sandbox / Local Only
| Feature | State |
|---|---|
| Açık asistan sesli yanıtı | Politika + kapı canlı; HUD anahtarı yok |
| Onaylı İngilizce video seslendirme | Yalnız politika kararı; hatta bağlı değil |

## IN PROGRESS
| Feature | Remaining |
|---|---|
| Video hattının Kokoro'ya bağlanması | `studio.py tts()`, `Studio.render` kapısı, ön kontrol yeteneği, iş onayı aracı, kalite kapısı, artifact kaydı, Trend Radar neden kodları |
| "Voice replies: On" (oturumluk) | Ana HUD anahtarı ve oturum durumu |

## PLANNED — Not Implemented
| Feature | Dependency |
|---|---|
| tr / ar / ru / ko için yerel ses | Onaylı ses paketi (ayrı karar) |
| Dil başına kalite incelemesi | Ana dili dinleyicileri |

## EXPLICITLY EXCLUDED
| Feature | Reason |
|---|---|
| Chatterbox, Edge-TTS, bulut TTS | Devre dışı / kapalı |
| Ses karışımı, çapraz dil ses, klonlama | Kesin sınır |
| Otomatik / arka plan / toplu konuşma | Kesin sınır |
| YouTube OAuth/yükleme, herkese açık yayın, sosyal hesaplar, yorum/DM, trade | Bu görevin dışında |

## Tests
- Yeni: `tests/kokoro-only.test.js` — 6 test (sağlayıcı seçimi, dil/ses tablosu, bağlamlar, video kararı, canlı kapı 9 dil + retler, Python sunucusu).
- Güncellenen: `voice-policy`, `voice-live-gate`, `content-preflight`, `voice-pack-registry`, `chatterbox-youtube` (eski politikayı doğrulayan 22 test yeni kurallara uyarlandı; Chatterbox testleri "devre dışı" durumunu doğrular, tasarım kuralları `evaluateDesign` üzerinden korunur).
- Tam paket (`npm run test:report`): **437 / 437 geçti, 0 başarısız**. Commit, tam paket geçtikten sonra atıldı.
- Testlerin yakaladığı gerçek hata: bağlam bilgisi ses sunucusuna iletilmiyordu (asistan yanıtı önizleme olarak gidecekti); düzeltildi.

## Secret scan
- `--staged`: 0 bulgu · `--repo`: 0 bulgu (685 dosya).

## License state
- Kokoro: ağırlık ve sesler Apache-2.0; `ff_siwis` için CC BY atıf notu manifestte. Yeni model, paket veya indirme yok.
- `package.json`, `package-lock.json`, `studio/requirements.txt` hash'leri aynı.

## Risk
- İngilizce önizleme sesi değişti (karışım → tek ses).
- İngilizce dışı dillerde kalite doğrulanmadı; ja/zh/hi fonemlemesi sınırlı olabilir.
- Latin alfabeli diller (es/fr/it/pt) için metin-dil uyumu yalnız sezgisel kontrol edilir.

## Approval requirements
- Video hattı bağlantısı, asistan sesli yanıt anahtarı, yeni dil veya sağlayıcı, Chatterbox'ın yeniden etkinleştirilmesi: ayrı açık onay.

## Known limitations
- Türkçe, Arapça, Rusça ve Korece için TTS yok (yalnız metin).
- Video seslendirme politika düzeyinde yalnız İngilizce; render hattı bağlı değil, video üretimi hâlâ ertelenir.
- Herkese açık yayın ayrı onaya bağlı ve araç düzeyinde reddedilir.
- Otomatik arka plan konuşması ve sosyal dağıtım yok.
- Asistan sesli yanıtı için HUD anahtarı yok.

## Rollback
```
git revert <belge commit'i> 0f0009f
```
- Ardından: Kokoro ses sunucusunu yeniden başlatın (`start-voice.cmd`) ve resmi Mergen yeniden başlatması.
- Politikayı geri yükleme: revert `voice-policy/2`'ye, tek dilli önizlemeye ve Chatterbox'ın önceki (etkin deneysel) durumuna döndürür.
- Acil durum: HUD'deki kill switch düğmesi veya `POST /api/guard {"killSwitch":true}` — tüm ses bağlamlarını ve araçları durdurur.
- DB'de geri alınacak kayıt yok. Tam geri dönüş için yukarıdaki yedek (Mergen kapalıyken).

## No-change guarantees
- Kill switch, trader, workflow/schedule/`next_run`, 38 skill, Faz 3, Skill Factory, onay 58, proof 310, DB şeması (79 tablo, hash `6dd6308e0961`), Revenue Engine, YouTube sözleşmesi, içerik ön kontrolü, Trend Radar politikası, bağımlılıklar: değişmedi.
- Chatterbox model/venv/çıktı klasörü: dokunulmadı.

## Next safe phase
- Otomatik başlayan bir sonraki adım yok. Sıradaki işler ayrı onay ister: video hattının Kokoro'ya bağlanması ve asistan sesli yanıt anahtarı.
