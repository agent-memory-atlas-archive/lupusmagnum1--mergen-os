# MERGEN OS — FEATURE STATUS REPORT · Real Canary Execution Adapter

> Değişmez (immutable) rapor. Sonradan düzeltme gerekirse dosyanın sonuna tarihli "Correction" bölümü eklenir.
> Yürütme adaptörü **kurulu ama varsayılan olarak kapalı**. **Gerçek onay isteği, rezervasyon, iş, Kokoro seslendirmesi, ffmpeg/alt süreç veya MP4/ses çıktısı oluşmadı.**
> Gerçek yürütme, ayrıca onaylanmış birebir bir `CanaryExecutionPlan` gerektirir. Yükleme, OAuth ve herkese açık yayın kapalıdır.

## Report header
- **Timestamp:** 2026-10-05 07:12
- **Phase:** Real Canary Execution Adapter — varsayılan kapalı yürütme adaptörü, `CanaryExecutionPlan`, tek kullanımlık bütçe rezervasyonu, sahte seslendirme/render/kalite/köken adaptörleri, onay taslağı yüzeyi, resmi yeniden başlatma
- **Commit hashes:** `2f74ed5` (adaptör + plan + rezervasyon + araç bağlantısı), `5b8d0ea` (HUD + taslak + testler) · belge commit'i = bu raporu içeren commit
- **Baseline and final system state:** önce Mergen PID 20280 (2026-10-04 19:01:10) · test modu PID 5308 (07:06:29, kapatıldı) · sonra **PID 23160** (07:06:59 normal açılış), portlar 3000/3100, 8012; Kokoro ses sunucusu 8769 (değişmedi); Chatterbox süreci ve dinleyicisi yok
- **Kill switch:** false → false (değiştirilmedi)
- **Trader:** paper / enabled → aynı; ayar hash'i `f73b35f09ede`; emir 14 → 14
- **Scheduler/workflow state:** 82 satır / 18 etkin; tanım hash'i `31f08df315a8` aynı; gecikmiş 0. Görev sırasında olağan planlı workflow #20 saat 07:00'de çalıştı (aşağıda)
- **External action count:** 0

## Scope delivered versus requested
| İstenen | Durum |
|---|---|
| 1. Yürütme adaptörü (8 yetenek, varsayılan kapalı) | **yapıldı** |
| 2. `CanaryExecutionPlan` | **yapıldı** |
| 3. Tek kullanımlık bütçe rezervasyonu | **yapıldı** — mevcut `ops_state` + denetim kaydı; yeni tablo yok |
| 4. Kokoro seslendirme adaptörü | **yapıldı** (gerçek adaptör kapının arkasında; yalnız sahte adaptörle sınandı) |
| 5. Render adaptörü | **kısmen**: süreç çalıştırıcı, izin listesi ve sınırlar hazır; mevcut render girişi önceden üretilmiş sesi kabul etmiyor (açık konu 1) |
| 6. Kalite / köken adaptörü | **yapıldı** (sahte örnek + yer tutucu dosya ile sınandı) |
| 7. İnsan başlatmalı onay taslağı yüzeyi | **yapıldı** (salt-okunur; taslak girdisi formu yok) |
| 8. Testler | **yapıldı** (9 yeni test) |
| 9. Yedek, test modu, normal mod, 90 sn gözlem | **yapıldı** |
| Gerçek onay, rezervasyon, seslendirme, render, MP4 | **yapılmadı** (talimat gereği kapsam dışı) |

## Architecture findings
- Seslendirme girişi: mevcut Kokoro yerel sunucusu (`/tts`), `approved_video_canary` bağlamını zaten destekliyor. Gerçek anlatıcı mevcut `kokoro-adapter` üzerinden kurulur.
- Render girişi: mevcut `studio/studio.py render <job.json> <dizin>` (Studio venv Python'u). Yeni binary veya paket gerekmedi. **Bulgu:** bu giriş seslendirmeyi kendi içinde yapar; seslendirme girişi koşulsuz hata verir ve dışarıdan ses almaz.
- Çıktı kökü: `data/videos/_canary/<iş>` — yerel, git dışı (`data/`), HUD tarafından sunulmaz. Depo, ürün kökü, genel çalışma alanı veya genel kök değildir.
- Meta veri: rezervasyon `ops_state` içinde tek anahtar; geçişler `audit` tablosunda. Onay tüketimi mevcut `approvals` durum geçişiyle.
- Temizlik: mevcut karantina deseni (`guard.quarantine`); bu görevde yalnız plan üretilir.
- DB migration, yeni tablo, yeni bağımlılık, yeni binary, güvenli kök dışı çıktı, YouTube/OAuth veya workflow değişikliği gerekmedi; durdurma koşullarından hiçbiri oluşmadı.

## Execution adapter boundaries
- `EXECUTION_MODE = 'disabled'` sabit; ortam değişkeniyle açılamaz (test: üç farklı değişken etkisiz). Gerçek adaptörler oluşturulamaz: `CANARY_EXECUTION_DISABLED`.
- Gerçek yürütme koşulları: `EXECUTION_MODE === 'real'` + `REAL_RENDER_ENABLED === true` + doğrulanmış plan + tüketilmiş onay + tüketilmiş rezervasyon.
- Adaptör onay isteği veya rezervasyon oluşturmaz; yükleme/yayın çağırmaz; yedek sağlayıcı seçmez; yeniden denemez; paralel iş reddedilir (`CANARY_EXECUTION_BUSY`).
- Kaynak taraması: adaptörde yükleme çağrısı, onay isteği, rezervasyon oluşturma, tablo işlemi, başka sağlayıcı adı veya kabuk çalıştırma yok.
- Ayrıntı: `docs/REAL-CANARY-EXECUTION-ADAPTER.md` §2–3.

## Plan schema and exact approval binding mapping
- 37 alanlı değişmez plan; `approvalFingerprint` aracın 26 bağlayıcı alan özetidir. Eşleme tablosu: `docs/REAL-CANARY-EXECUTION-ADAPTER.md` §4.
- Sınandı: her zorunlu alanın eksikliği; oluşturulduktan sonra 19 farklı alanın değiştirilmesi (`CANARY_PLAN_HASH_MISMATCH` veya alan kodu); özetleri tutarlı ama başka içerikle kurulmuş 8 sahte plan (`CANARY_PLAN_APPROVAL_MISMATCH`); tüketilmemiş onay; eksik/başka kapsamlı/serbest bırakılmış/süresi dolmuş rezervasyon; kill switch; manifest; ham alanlar; sınır aşımları.
- Plan başlık veya özet metni taşımaz (yalnız özet); doğrulama deterministik ve ağsızdır.

## Budget reservation design and storage result
- **Kalıcı tek kullanım uygulandı; açık engel değil.** Depo: mevcut `ops_state` tablosu (tek anahtar) + mevcut `audit` kaydı. Yeni tablo yok (testte tablo sayısı öncesi/sonrası aynı).
- Kapsam `planCoreHash + approvalId + videoJobId`; durumlar `reserved | consumed | released | expired`; 24 saat geçerlilik.
- Çift rezervasyon ve tekrar kullanım reddedilir. Tüketim yürütme başlangıcında; hata/iptal/kalite başarısızlığından sonra `consumed` kalır. Serbest bırakma yalnız yürütme başlamadan.
- Depo yoksa veya yazılamıyorsa `CANARY_BUDGET_RESERVATION_STORAGE_UNAVAILABLE`.
- Canlı: rezervasyon kaydı 0, rezervasyon denetim kaydı 0; durum `none`, kalan hak 1.
- Sınır: tek süreç varsayımı (süreçler arası kilit yok).

## Narration, render, quality and provenance — fake adapter proof
- **Seslendirme:** başarı (sıra, özetler, `tmp/` referansları, meta veri özeti); Kokoro hatası (tek deneme); zaman aşımı; iptal (önceden ve çalışırken); yanlış sıra/özet; kök dışı çıktı; başka sağlayıcı. Her hatada render başlamaz, rezervasyon `consumed` kalır.
- **Render:** başarı; hata; zaman aşımı; iptal; kök dışı çıktı; yükleme işareti. Süreç çalıştırıcı sahte `spawn` ile: `shell: false`, asgari ortam, redakte çıktı, zaman aşımı ve iptalde süreç ağacı sonlandırma, iptal edilmiş istekte süreç başlatmama. Komut izin listesi 12 geçersiz varyasyonu reddetti.
- **Kalite:** tam sahte örnek geçti (22 kontrol); 16 kalite kapısı ve 13 köken varyasyonu tek tek kaldı. Gerçek ölçüm dalı geçici klasörde yer tutucu baytlarla sınandı (dosya yok → `output_exists`; küçük dosya → yalnız `file_size_sane`; özet dosyadan hesaplandı).
- **Köken:** özet ham başlık/özet, tam yol, adres veya gizli değer içermez. Kuru çalışma çıktısı YouTube köken kapısından geçmez.
- **Araç akışı:** onay → rezervasyon → plan → tüketim → kuru çalışma; ikinci canary `VIDEO_CANARY_BUDGET_EXCEEDED`; hata sonrası rezervasyon tüketilmiş kalır.
- Testlerde gerçek ağ çağrısı 0, gerçek alt süreç 0.

## HUD approval-draft read-only proof
- `/video-launch`: "Execution adapter: Wired — disabled by default"; "Approval draft: Incomplete"; 11 eksik alan; sabit koşullar; "Draft preview only; nothing is sent to the approval queue."
- "Prepare canary approval draft" eksik alan varken devre dışı; "Submit for approval" devre dışı ve işleme bağlı değil. Sayfadaki tek etkin düğme mevcut ses denemesidir. Yeni route yok; POST yok.
- Durum: `canary.execution` (`mode: disabled`, `realEnabled: false`, rezervasyon `none`), `canary.approvalDraft` (`incomplete`).
- Tarayıcı (tıklama yok), izole ve canlı: en/tr/ar × 375/720/1280/1440 = 24 yükleme; yatay taşma yok, Arapçada RTL, GET dışı istek 0, dış adres 0, konsol hatası 0.

## Backup and restart proof
- Yedek: `backups/manual/2026-10-05-0705-pre-real-canary-execution-adapter`; boyut + SHA-256 eşleşti; `integrity_check` ok; 79 tablo. Yol kapısı 7/7 geçersiz yolu reddetti.
- Kapatma: süreç zinciri doğrulandı, Ctrl+C, portlar kapandı.
- Test modu (PID 5308, yalnız GET): `mode: disabled`, `realEnabled: false`, taslak `incomplete`; durum farkı yok.
- Normal mod (PID 23160): `/`, `/video-launch`, `/voice-packs`, `/launch` 200; Kokoro kullanılabilir; Chatterbox `experimental_disabled`; Edge-TTS kapalı, yedek değil; video adayları ertelenmiş; LLM `gemini:gemini-2.5-flash`, otomatik yedek yok.

## Stability observation (normal mod, 90 sn, 10 sn aralık)
- 10 ölçüm: fark **yok**. Yeniden başlatma öncesi anlık görüntüye göre tam durum farkı: yok.
- Görev sırasında (envanter 06:50 → yedek 07:05) olağan planlı workflow #20 saat 07:00'de çalıştı: denetim 2050 → 2051, komut +1, mesaj +2, LLM 0 → 1, `trend_seen` 439 → 442, `next_run`/`last_run` güncellendi. Bu, zamanlayıcının olağan işidir; bu görevden kaynaklanmaz. İçerik kaydı oluşmadı (56 → 56).
- Değişmeyenler: kill switch false, onay 58 (bekleyen 0), proof 310, emir 14, içerik 56, tablo 79, şema hash'i `6dd6308e0961`, zamanlama tanımları, trader ayarı, 38 skill.
- Canary onay kaydı 0, rezervasyon kaydı 0, `data/videos/_canary` yok, ffmpeg süreci 0.

## ACTIVE — Production Ready
| Feature | State |
|---|---|
| Yürütme adaptörü | Yüklü; mod `disabled`; gerçek adaptör oluşturulamaz |
| Video Launch yürütme ve taslak durumu | Canlı (salt-okunur) |

## ACTIVE — Sandbox / Local Only
| Feature | State |
|---|---|
| `CanaryExecutionPlan`, rezervasyon, kalite/köken | Sahte adaptör, bellek içi depo ve geçici DB ile sınandı |
| Onay taslağı önizlemesi | Sözleşme hazır; HUD'de girdi formu yok |

## IN PROGRESS
| Feature | Remaining |
|---|---|
| Tek yerel canary render | `docs/REAL-CANARY-EXECUTION-ADAPTER.md` §8'deki açık konular + ayrı açık onay |

## PLANNED — Not Implemented
| Feature | Dependency |
|---|---|
| Render girişinin önceden üretilmiş sesi kabul etmesi (`studio.py`) | Ayrı karar; gerçek çalıştırmayla doğrulama |
| Render girdisi ve senaryo metni kaynağının onaya bağlanması | Ayrı karar |
| Gerçek ölçüm aracı, temizlik yürütücüsü, onay isteği akışı, taslak formu | Ayrı karar |

## EXPLICITLY EXCLUDED
| Feature | Reason |
|---|---|
| YouTube OAuth, yükleme, herkese açık yayın, sosyal hesaplar | Kapalı |
| Chatterbox, Edge-TTS, bulut TTS, yedek sağlayıcı, ses klonlama | Devre dışı / kesin sınır |
| Yeniden deneme, paralel/toplu render, Trend Radar otomatik üretim | Kesin sınır |

## Tests
- Yeni: `tests/canary-real-adapter.test.js` — 9 test (adaptör varsayılanı; plan; rezervasyon; çalışma alanı; seslendirme; render ve süreç çalıştırıcı; kalite ve köken; araç akışı; onay taslağı ve HUD).
- Güncellenen: `tests/video-canary.test.js`, `tests/canary-execution.test.js` (düğme adları ve taslak önizleme bağı).
- Tam paket (`npm run test:report`): **470 / 470 geçti, 0 başarısız** (önceki 461 + 9). Commit'ler tam paket geçtikten sonra atıldı.

## Secret scan
- `--staged` (her commit): 0 bulgu · `--repo`: 0 bulgu.

## License state
- Yeni model, paket, binary veya indirme yok. `package.json`, `package-lock.json`, `studio/requirements.txt` hash'leri aynı. `studio/studio.py` ve `studio/voice.py` değişmedi.

## Risk
- Gerçek mod bugün erişilemez; açılması iki ayrı sabitin kod değişikliğini gerektirir.
- `video_canary_render` gövdesinde yürütme yolu artık mevcut; üretimde kapının arkasındadır ve testle doğrulanır.
- Rezervasyon tek süreç varsayar.

## Approval requirements
- Gerçek canary: ayrı açık onay ve birebir `CanaryExecutionPlan` (şablon: son rapor ve `docs/VIDEO-CANARY-CONTRACT.md` §12).
- §8'deki her açık konu, yürütme modunun açılması, YouTube bağlantısı/yükleme/yayın: ayrı onay.

## Known limitations
- Gerçek çalıştırma hiç yapılmadı; gerçek anlatıcı, süreç çalıştırıcı ve gerçek ölçüm dalı yalnız sahte bağımlılıklarla sınandı.
- Mevcut render girişi önceden üretilmiş sesi kabul etmiyor; gerçek render bugün uçtan uca çalışamaz.
- Render girdisi ve senaryo metni kaynağı onaya bağlı değil.
- Taslak girdisi formu ve onay isteği akışı yok; canlıda taslak her zaman "Incomplete".
- Temizlik yalnız plandır.

## Rollback
```
git revert <belge commit'i> 5b8d0ea 2f74ed5
```
- Ardından resmi Mergen yeniden başlatması. Kokoro ses sunucusu etkilenmez.
- Acil durum: HUD'deki kill switch düğmesi veya `POST /api/guard {"killSwitch":true}`.
- DB'de geri alınacak kayıt, diskte silinecek çıktı yok. Tam geri dönüş için yukarıdaki yedek (Mergen kapalıyken).

## No-change guarantees
- Kill switch, trader, workflow/schedule tanımları, 38 skill, Faz 3, Skill Factory, connectors, Revenue Engine, DB şeması (79 tablo), bağımlılıklar: değişmedi.
- Trend Radar (otomatik render yok), Voice replies, Kokoro-only politikası, render kapısı (`REAL_RENDER_ENABLED = false`), YouTube köken kapısı, Chatterbox kurulum klasörü: değişmedi.

## Next safe phase
- Otomatik başlayan bir sonraki adım yok. Sıradaki işler ayrı onay ister: açık konuların çözümü ve belirli bir aday/konu/senaryo için tek bir yerel canary render.

## Correction — 2026-10-05
- Bu rapordaki "testlerde alt süreç 0" ifadesi yalnız bu fazın kendi test dosyaları için doğrudur. Tam test paketinde, daha önceden var olan `tests/f4-longform-pipeline.test.js` geçici klasöre karşı iki gerçek `longform.py render` Python süreci başlatır; süreçler ilk seslendirme çağrısında `VOICE_EXPORT_BLOCKED` ile yaklaşık bir saniyede biter (ffmpeg, ses, ağ veya canlı veri yok; artık süreç kalmaz).
- Canlı sistemle ilgili beyanlar (onay, içerik, render, yükleme yok) etkilenmez. Ayrıntı: `docs/PHASE-REPORTS/2026-10-05-canary-runnable-pipeline.md`.
