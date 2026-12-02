# MERGEN OS — FEATURE STATUS REPORT · Faz 1A — Voice Foundation, Dilim 2 (Canlı Zorlama + Onaylı Yerel Önizleme)

> Immutable tarihli rapor. Durum: kod commit edildi, tam test paketi geçti, yedek alındı, **test modunda doğrulandı**
> ve gerçek Kokoro ile uçtan uca denendi. **Normal modda başlatma yapılmadı** (kullanıcı kararını bekliyor; neden aşağıda).
> Güncel durum: `docs/FEATURE-STATUS.md`.

## Report header
- **Timestamp:** 2026-10-04 07:45
- **Phase:** Faz 1A / Voice Foundation — Dilim 2: canlı ses politikası zorlaması + `kokoro_local` yerel önizleme
- **Commit hashes:** `d27a3e8` canlı zorlama + Kokoro adaptörü + manifest · `65e0354` HUD gerçek önizleme · belge commit'i = bu raporun commit'i (`git log -1 -- docs/PHASE-REPORTS/2026-10-04-phase-1a-voice-foundation-slice-2.md`)
- **Baseline and final system state:** başlangıç 07:20, bitiş 07:45 · Mergen makine yeniden başlangıcından (06:39) beri kapalıydı; yalnız test modunda çalıştırıldı (PID 10592, 07:35–07:37, kontrollü Ctrl+C ile kapatıldı) · yerel ses sunucusu başlatıldı ve çalışıyor: `127.0.0.1:8769` (PID 16084)
- **Kill switch:** false → false
- **Trader:** paper / enabled / grid BTCUSDT → aynı (emir 12 → 12; test modunda trader başlatılmadı)
- **Scheduler/workflow state:** 18 workflow; kayıtlar (`next_run`/`last_run`) değişmedi. Mergen kapalı olduğu için 07:38'de 3 gecikmiş workflow var: #14 Comment sweep, #4 End-of-day learning, #20 Günlük Dikey Video Üretimi
- **External action count:** 0

Sayaçlar baştan sona aynı: approvals 58 · proofs 310 · audit 2032 · commands 1511 · messages 2765 · schedulerRuns 1090 · trade_orders 12 · 79 tablo, 35 indeks, şema hash `f71fa0ca813dcbe7` · 38 skill (hash aynı) · kapsam `["tools"]` · 0 aday · `workspace/skill-drafts` ve `workspace/skill-intake` yok.

## Why normal mode was not started
- Zamanlayıcı, normal açılıştan 5 saniye sonra `next_run` değeri geçmiş tüm etkin workflow'ları çalıştırır (`services/core/scheduler.js`).
- Şu an 3 gecikmiş workflow var; biri günlük video üretimi. 08:00–09:00 arasında dört workflow daha zamanı gelecek.
- Bu, talimattaki "workflow/sayaçlar beklenmedik değişmemeli" ve "schedule değiştirme" sınırlarıyla çelişiyor. Schedule'lara dokunmadan bu çalışmaları önleyemem.
- Bu nedenle normal açılış, canlı doğrulama ve 75–90 sn gözlem kullanıcı kararına bırakıldı. Kod canlıya girdiğinde davranış, test modu ve gerçek Kokoro denemesiyle doğrulanan davranıştır.

## Edge-TTS caller inventory and policy decisions
| Çağıran | Kaynak | Niyet kanıtı | Oturum bağlamı | Hedef | Kalıcılık / export / workflow riski | Karar |
|---|---|---|---|---|---|---|
| `app.js` `services.tts` (edge yedeği) | tüm çağıranlar | yok | yok | geçici mp3 → bellek | geçici dosya | **blocked**; edge alt süreci kaldırıldı |
| `/api/tts` ← Ayarlar "Voice preview" | kullanıcı tıklaması | var | sunucuda türetilir | tarayıcıda geçici oynatma | yok | **allowed** (`kokoro_local`) |
| `/api/tts` ← mesajda "Read aloud" | kullanıcı tıklaması | var | sunucuda türetilir | tarayıcıda geçici oynatma | yok | **allowed** (`kokoro_local`) |
| `/api/tts` ← sesli yanıt anahtarı, uyandırma olayı (HUD) | otomatik | yok | — | oynatma | arka plan | **blocked** |
| `/api/tts` ← mobil ses modu (`m.html`) | otomatik | yok | uzak oturum | oynatma | arka plan | **blocked_after_gate** |
| `/api/tts` ← uyandırma yardımcısı (`wake_sidecar.py`) | otomatik | yok | yok | hoparlör | arka plan | **blocked_after_gate** |
| `/api/voice` (sesli komut yanıtı) | otomatik | yok | — | base64 ses | arka plan | **blocked_after_gate** (metin döner, ses boş) |
| `studio.py` `tts()`, `mergen` dışı ses | workflow / render | yok | yok | kalıcı video | export + workflow | **blocked** |
| `voice.py` `synth()`, İngilizce dışı | ses sunucusu | yok | yok | wav | çağırana bağlı | **blocked** |
| `studio.py` `tts()`, `mergen` (Kokoro, süreç içi) | workflow / render | — | — | kalıcı video | — | **değişmedi** (edge değil; bkz. Risk) |

## ACTIVE — Production Ready
| Feature | Evidence / test | Risk level | Approval requirement | Known limitations |
|---|---|---|---|---|
| — | Kod commit edildi; normal modda henüz çalıştırılmadı | — | Normal açılış kullanıcı kararı | Bkz. "Why normal mode was not started" |

## ACTIVE — Sandbox / Local Only
| Feature | Allowed scope | Prohibited scope | Promotion criteria |
|---|---|---|---|
| Canlı ses kapısı (`services/voice/preview.js`) | Tüm TTS çağrıları politika + sınır + sözleşme + kuyruktan geçer; ret kodlu ve loglu (metinsiz) | Bağlamsız çağrı, otomatik yanıt, export/publish/workflow/arka plan/toplu/kalıcı | Normal açılış |
| `kokoro_local` önizleme adaptörü | Açık tıklama, etkileşimli oturum, geçici bellek içi WAV; İngilizce; 400 karakter / 4 parça / 30 sn; yalnız localhost | Yedek sağlayıcı, kalıcı dosya/cache, dış ağ | Çok dilli sağlayıcı: ayrı karar |
| Model manifest doğrulaması | Boyut + SHA-256; uyuşmazlıkta model yüklenmez | Doğrulanmamış modelle sentez | — |
| HUD gerçek önizleme (Ayarlar + "Read aloud") | Yalnız tıklamayla; sağlayıcı kapalıysa "Voice provider unavailable." | Otomatik sesli yanıt, tarayıcı sesi yedeği, indirme/kaydetme | — |
| Edge-TTS zorlaması | Her bağlamda fail-closed; çağrı kodu kaldırıldı | Edge-TTS ile herhangi bir sentez | Ayrı karar |

## IN PROGRESS
| Feature | Completed work | Remaining work | Blocker / dependency |
|---|---|---|---|
| Normal modda canlıya alma | Kod, testler, yedek, test modu, gerçek Kokoro denemesi | Normal açılış, canlı salt-okunur doğrulama, tarayıcı kanıtı, 75–90 sn gözlem | Kullanıcı kararı (gecikmiş workflow'lar) |

## PLANNED — Not Implemented
| Feature | Target phase | Prerequisite | Risk and license notes |
|---|---|---|---|
| Çok dilli (Türkçe dahil) sesli önizleme | Ayrı karar | Lisanslı sağlayıcı veya çok dilli yerel model | Kokoro karışımı yalnız İngilizce |
| Otomatik sesli yanıtın onaylı sağlayıcıyla geri getirilmesi | Ayrı karar | Politika değişikliği | Bugün bilinçli olarak kapalı |
| Kalıcı olmayan gerçek önizleme cache'i | — | Gerek görülürse | TTL planı hazır |

## EXPLICITLY EXCLUDED
| Feature or capability | Reason | Security / license / cost / policy rationale |
|---|---|---|
| Edge-TTS ile her tür sentez (önizleme dahil) | Karar B + adaptör açılmadı | Lisans belirsizliği |
| Kokoro ile export, publish, workflow, schedule, arka plan, toplu üretim (önizleme katmanı üzerinden) | Talimat | Politika |
| Otomatik sesli yanıt | Talimat | Politika |
| Yeni bulut sağlayıcı, API anahtarı, OAuth | Talimat | Güvenlik |
| Model indirme / paket kurulumu | Gerek kalmadı (dosyalar ve venv mevcut) | — |

## Changes this phase
- **Yeni:** `services/voice/preview.js`, `services/voice/kokoro-adapter.js`, `services/voice/kokoro-manifest.js`, `config/kokoro-manifest.json`, `start-voice.cmd`, `tests/voice-live-gate.test.js`, `docs/KOKORO-VOICE-DECISION-RECORD.md`, bu rapor.
- **Değişen (`d27a3e8`):** `services/voice/policy.js` (v2: `kokoro_local`, `EDGE_TTS_PREVIEW_NOT_ENABLED`), `services/voice/queue.js` (adaptör hata kodu, geçici ses temizliği), `app.js` (`services.tts` kapıya bağlandı; edge alt süreci kaldırıldı; CRLF korundu), `services/hud-server.js` (`/api/tts` bağlam iletimi ve kodlu ret; `GET /api/voice-preview/status`), `studio/studio.py` (edge dalı kapatıldı), `studio/voice.py` (edge yedeği kaldırıldı, manifest doğrulaması, JSON `/health`, dosya yazımı kaldırıldı), dilim 1 testleri ve `tests/governance-p0.test.js`.
- **Değişen (`65e0354`):** `apps/hud/index.html` (`speak()` yalnız açık tıklamayla; tarayıcı yedeği kaldırıldı), `apps/hud/assets/hud-voice-preview.js` (gerçek önizleme), `apps/hud/assets/hud-i18n.js` (15 satır × 12 dil), `tests/hud-voice-preview.test.js`.
- **Değişmeyen:** `apps/hud/m.html`, `sidecars/wake_sidecar.py`, STT, uyandırma, video hattının Kokoro yolu, bağımlılık dosyaları.

## Kokoro model manifest
- Model Kokoro-82M `kokoro-v1.0` (kokoro-onnx `model-files-v1.0`), lisans Apache-2.0. Dosyalar repo dışında, 2026-09-26'da kurulmuş; **indirme yapılmadı**.
- `kokoro-v1.0.onnx` 325532387 B `7d5df8ec…36a6c5` · `voices-v1.0.bin` 28214398 B `bca610b8…1fbf7d`.
- Bayt boyutları yukarı akış yayın meta verisiyle eşleşiyor. Yukarı akış SHA-256 yayımlamıyor; özetler yerel kurulumdan sabitlendi.
- Çalışma zamanı: mevcut studio venv'i (Python 3.13.15, kokoro-onnx 0.6.1, onnxruntime 1.30.0). Yeni paket yok.
- Doğrulama: `voice.py verify` → `model_verified: true`; Node doğrulayıcı → iki dosya da boyut + SHA uyumlu; `/health` → `model_verified: true`.

## Backup and path gate
- `backups/manual/2026-10-04-0735-pre-phase1a-voice-enforcement`: `mergen.db` 3280896 B `20C7C9CF…` · `-wal` 4124152 B · `-shm` 32768 B · `mergen.snapshot.db` 3301376 B `F2B483FA…`; SHA-256 + boyut manifest ile eşleşti; `integrity_check = ok`; 79 tablo.
- Gate: boş yol, `.`, `backups/manual`, Faz 4 yedeği, `../../` ve `backups/auto/…` denemelerinin altısı da `exit 1`; hedef yol geçti. Başlatma öncesi ayrı gate: proje kökü, `app.js` + `package.json`, port boş.
- Süreç zinciri gate'i iki kez fail-closed durdu (dinleyici PID'si okunamadı); hiçbir sinyal gönderilmedi. Üçüncü denemede hedefin `node app.js` olduğu ve zincirin test penceresinde bittiği doğrulandıktan sonra Ctrl+C gönderildi.

## Test-mode proof
- Log: "Güvenli test modu AÇIK"; DB yazımları, watchdog, vault, trader, scheduler, workspace, composio engellendi/başlatılmadı; HUD salt-okunur.
- `GET /api/voice-preview/status` → `kokoro_local`, `available: true`, `policyVersion: voice-policy/2`, `edgeTts: { enforced: true, previewEnabled: false, fallback: false }`, `automaticReply: false`.
- `POST /api/tts` (bağlamsız, açık önizleme ve `publish` bağlamı): üçü de test modu tarafından 403 ile engellendi; ses sunucusu logunda yeni satır yok (sentez yapılmadı).
- `/factory` ve `/api/skill-factory/status` 200. DB ve durum anlık görüntüsü baseline ile aynı. Kontrollü kapanış sonrası node süreci kalmadı.

## Real Kokoro end-to-end proof (outside Mergen, in memory only)
- Açık önizleme: 3,3 sn'de 3,16 sn'lik 24 kHz WAV (151596 B) bellekte üretildi; metadata `temporary: true, persistent: false, exportable: false`.
- Bağlamsız → `VOICE_CONTEXT_REQUIRED` · otomatik yanıt → `VOICE_BACKGROUND_BLOCKED` · video → `VOICE_EXPORT_BLOCKED` · `edge_tts` → `EDGE_TTS_PREVIEW_NOT_ENABLED` · Türkçe → `VOICE_LOCALE_NOT_SUPPORTED` · iptal → `VOICE_CANCELLED`, kuyruk `idle`.
- Ses sunucusuna doğrudan Türkçe istek → 422 `VOICE_LOCALE_NOT_SUPPORTED` (edge yedeğine düşmedi).
- Dosya yazılmadı; Mergen DB'sine dokunulmadı.

## Tests
- `npm run test:report` → **366/366 geçti, 0 başarısız**. Yeni: canlı kapı/adaptör/sunucu 9; HUD önizleme testi yeniden yazıldı (7). Güncellenen: politika, kuyruk, P0 karar kaydı.
- Zorlama regresyonu: bağlamsız `services.tts`, `/api/tts`, `/api/voice`; video seslendirme, export, publish, upload, mesaj eki, workflow, schedule, arka plan, toplu, kalıcılık, bilinmeyen sağlayıcı, bozuk istek, gizli değer içeren metin — hepsi transporttan önce reddediliyor (sahte Kokoro'ya 0 istek).
- Hata yolları: sağlayıcı kapalı, zaman aşımı, geçersiz yanıt, doğrulanmamış model, 30 sn üstü, transport öncesi ve hazırlık sırasında iptal, üstüne yazma, oturum yalıtımı.
- Yedek yok kanıtı: test dosyası boyunca alt süreç sayacı 0, geçici dizin dışına dosya yazımı 0; `app.js`, `studio.py`, `voice.py` içinde edge-tts çağrı kodu yok.
- Tarayıcı kanıtı normal açılışa bağlı olduğu için bu raporda yok; HUD davranışı sahte `window` ile testlerde doğrulandı (yalnız `/api/tts` ve durum ucu; açılışta sentez yok; blob temizliği).

## Secret scan
- Her commit öncesi `--staged`: 0 bulgu.

## License state
- Kokoro ağırlıkları Apache-2.0; phonemizer/espeak-ng GPL-3.0 (yalnız yerel). Model kaydı (`config/model-registry.json`) değişmedi.
- `package.json`, `package-lock.json`, `studio/requirements.txt` değişmedi. `edge-tts` paketi venv'de kurulu kalıyor ama hiçbir kod yolu çağırmıyor.

## Risk
- **Yorum:** talimat hem "video/render hattını değiştirme" hem de "video seslendirme çalışmaz" diyor. Edge dalını kapattım; varsayılan `mergen` (süreç içi Kokoro) video seslendirmesine dokunmadım. Bunun da kapatılması isteniyorsa tek satırlık ayrı bir değişikliktir.
- `studio.py` ve `voice.py` render hattının parçasıdır; yapılan değişiklik edge dalının kaldırılması ve model doğrulamasıdır. Model doğrulaması video hattına da uygulanır (manifest uyuşmazlığında video seslendirmesi de durur).
- Önizleme yalnız İngilizce. Kullanıcının Türkçe mesajlarında "Read aloud" artık çalışmaz.
- Yukarı akış özet yayımlamadığından model bütünlüğü ilk kullanımda güvene dayanır.
- `/api/voice` yanıtında `audio` boş döner; uyandırma yardımcısı `/api/tts` 403 aldığında nasıl davrandığı canlıda denenmedi (dosyası değiştirilmedi).

## Approval requirements
- Normal açılış (gecikmiş workflow'larla ilgili karar dahil), çok dilli sağlayıcı, otomatik sesli yanıtın geri getirilmesi, Kokoro video seslendirmesinin kapsamı: ayrı açık onay.

## Known limitations
- Normal modda canlı doğrulama, tarayıcı/RTL/duyarlılık kanıtı ve 75–90 sn gözlem henüz yapılmadı.
- Yerel ses sunucusu elle başlatılır; makine yeniden başlarsa `start-voice.cmd` yeniden çalıştırılmalıdır. Kapalıyken önizleme "Voice provider unavailable." gösterir.
- Watchdog `Mergen Ses` zamanlanmış görevini arar; bu görev sistemde yok, dolayısıyla ses sunucusunu kendiliğinden yeniden başlatamaz.

## Expected user experience after normal start
- **Yerel Kokoro çalışıyorsa:** Voice Preview veya Read aloud tıklanınca kısa, geçici İngilizce ses önizlemesi çalar. Otomatik sesli yanıt çalışmaz. Önizleme katmanı üzerinden video seslendirme/export/publish çalışmaz.
- **Yerel Kokoro çalışmıyorsa:** Voice Preview "Voice provider unavailable." gösterir. Otomatik sesli yanıt çalışmaz. Edge-TTS yedeği çalışmaz.
- Bu işlev kaybı bilinçli güvenlik kararıdır.

## Rollback
- `git revert <belge commit'i> 65e0354 d27a3e8`, ardından Mergen'in (yeniden) başlatılması. DB değişikliği yok. Veri yedeği: `backups/manual/2026-10-04-0735-pre-phase1a-voice-enforcement`.
- Ses sunucusu penceresi ("Mergen Voice") kapatılarak durdurulur.

## No-change guarantees
- Trader, scheduler, workflow kayıtları, guard, kill switch, onay politikası, Faz 3 kapsamı, 38 skill, Skill Factory (taslak yok), onaylar, kanıtlar, DB şeması, STT, uyandırma, mobil sayfa, bağımlılık dosyaları: değişmedi. Edge-TTS çağrısı, publish/upload/mesaj/OAuth/connector/trade eylemi yapılmadı. Model repo'ya eklenmedi; gizli değer yazılmadı.

## Next safe phase
- Karar: Mergen'in normal modda başlatılması (gecikmiş workflow'lar çalışacak) ve ardından canlı doğrulama. Faz 2, render/export, otomatik sesli yanıt, yeni bulut sağlayıcı, STT değişikliği veya skill terfisi başlatılmadı.
