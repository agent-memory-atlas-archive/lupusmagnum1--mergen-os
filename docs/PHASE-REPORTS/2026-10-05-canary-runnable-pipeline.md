# MERGEN OS — FEATURE STATUS REPORT · Canary Runnable Pipeline

> Değişmez (immutable) rapor. Sonradan düzeltme gerekirse dosyanın sonuna tarihli "Correction" bölümü eklenir.
> Sistem teknik olarak **canary'ye hazır, ancak kapılar kapalı**. **Gerçek yürütme henüz yapılmadı.**
> Onay isteği, rezervasyon, Kokoro seslendirmesi, ffmpeg/ffprobe, MP4, temizlik yürütmesi, yükleme, OAuth veya yayın gerçekleşmedi. Gerçek çalıştırma ayrı onay ister; yükleme ve yayın tamamen kapalıdır.

## Report header
- **Timestamp:** 2026-10-05 08:12
- **Phase:** Canary Runnable Pipeline — `studio.py` önceden-üretilmiş-ses köprüsü, `ApprovedNarrationInput`, deterministik `SceneManifest`, parça-metni çözücü, ffprobe ölçüm adaptörü, temizlik yürütücüsü, onay taslağı formu, yürütme kapıları, resmi yeniden başlatma
- **Commit hashes:** `2a4e16d` (boru hattı + köprü), `cb8ed6d` (form + testler) · belge commit'i = bu raporu içeren commit
- **Baseline and final system state:** önce Mergen PID 23160 (07:06:59) · test modu PID 3848 (08:05:05, kapatıldı) · sonra **PID 2516** (08:05:30 normal açılış), portlar 3000/3100, 8012; Kokoro ses sunucusu 8769 (değişmedi, yeniden başlatılmadı); Chatterbox süreci ve dinleyicisi yok
- **Kill switch:** false → false (değiştirilmedi)
- **Trader:** paper / enabled → aynı; ayar hash'i `f73b35f09ede`; emir 14 → 14
- **Scheduler/workflow state:** 82 satır / 18 etkin; tanım hash'i `31f08df315a8` aynı; gecikmiş 0. Görev sırasında olağan planlı workflow #22 saat 08:00'de çalıştı (aşağıda)
- **External action count:** 0

## Scope delivered versus requested
| İstenen | Durum |
|---|---|
| 1. Önceden üretilmiş ses köprüsü | **yapıldı** (`studio.py` 3 dar düzenleme + `canary_bridge.py`); Python öz-testiyle sınandı, canary dalı ffmpeg ile çalıştırılmadı |
| 2. Deterministik SceneManifest | **yapıldı**; onaya iş kimliği türetimiyle bağlı |
| 3. Güvenli parça-metni çözücü | **yapıldı** |
| 4. Ölçüm adaptörü (ffprobe) | **yapıldı**; yalnız sahte süreçle sınandı |
| 5. Temizlik yürütücüsü | **yapıldı**; geçici klasörde sınandı |
| 6. Onay taslağı formu | **yapıldı**; salt-okunur; gönderim devre dışı |
| 7. Yürütme kapıları | **yapıldı**; hepsi kapalı |
| 8. Testler | **yapıldı** (10 yeni test) |
| 9. Yedek, test modu, normal mod, gözlem | **yapıldı** |
| Onay isteği akışı ("Submit") | **hazırlık**: taslak birebir girdiyi üretir; kuyruğa yazan uç yok |
| Gerçek onay, rezervasyon, seslendirme, ffmpeg/ffprobe, MP4 | **yapılmadı** (talimat gereği) |

## Stop-condition review
- Yeni Python bağımlılığı/binary/model: gerekmedi (köprü yalnız standart kütüphane).
- Güvenli iş klasörü dışında çıktı kökü: yok. Yeni tablo/migration: yok.
- Sahne girdisi için adres, indirme veya bulut kimliği: gerekmedi (yalnız marka zemini, metin, logo ve özeti kayıtlı yerel varlık).
- Gerçek ffprobe/ffmpeg testi: gerekmedi. Normal render akışı: korundu (aşağıda kanıt).

## Pre-generated audio bridge
- `studio/studio.py` farkı: 16 ekleme, 1 değişiklik. `_CANARY` yalnız `canary-render` girişinde atanır; normal yolda `None` kalır ve `tts()` yine `VOICE_EXPORT_BLOCKED` verir. `studio/voice.py` ve `studio/requirements.txt` değişmedi.
- `studio/canary_bridge.py`: `CANARY_BRIDGE_ENABLED = False`; yalnız `hashlib, json, os, re`.
- Python öz-testi (Studio Python'u, yer tutucu baytlar): 71 kontrolün tamamı geçti — kapı kapalı (ortam değişkeni ve "truthy" değer açamaz), geçerli sahte girdi, sıra, sağlayıcı/bağlam/dil/ses, bayraklar, rezervasyon, kill switch, yol kaçışları (`..`, adres, UNC, mutlak, data URL), ses özeti uyuşmazlığı, junction kaçışı, sahne türleri, varlık özeti, bitiş (çıktı yerleşimi, zaman çizelgesinin silinmesi, sonuçta metin/yol yok).
- **Testin yakaladığı gerçek hata:** köprü ilk halinde junction ile dışarı yönlendirilmiş `work/` klasörünü kabul ediyordu (Windows'ta `islink()` junction için yanlış döner). Kanonik yol karşılaştırmasıyla düzeltildi.
- Normal akışın geriye uyumluluğu: mevcut `f4-longform-pipeline` testi geçici klasöre karşı gerçek `longform.py render` süreci başlatıyor (aşağıda "Tests"); değiştirilmiş `studio.py` ile bu süreçler yine ilk seslendirme çağrısında `VOICE_EXPORT_BLOCKED` ile durdu.

## SceneManifest contract and integrity model
- Ayrıntı: `docs/CANARY-RUNNABLE-PIPELINE.md` §4. İki özet: içerik özeti (`sceneManifestHash`, taslakta hesaplanır) ve tam özet (`manifestHash`, plana bağlandıktan sonra).
- Onaylanan `videoJobId` = senaryo özeti + içerik özetinden türetilir; yürütmede manifest önce kendi bütünlüğü ve plan alanlarıyla, sonra plana bağlı haliyle doğrulanır.
- **Testin yakaladığı gerçek hata:** yürütme ilk halinde taslak manifesti doğrulamadan plana bağlıyordu; bağlama tam özeti yeniden hesapladığı için sonradan değiştirilmiş bir manifest kabul ediliyordu. Bağlamadan önce bütünlük doğrulaması eklendi.

## Chunk-text resolver boundary
- Ayrıntı: §5. Kaynak yalnız `content:<kimlik>`; varsayılan okuyucu mevcut `content` tablosunu salt-okur. Onay, senaryo özetinin birebir eşleşmesiyle sağlanır.
- Metin yalnız bellekte; `dispose()` sonrası erişim `CANARY_CHUNKS_DISPOSED`. Çözücü kodunda yazma, loglama, denetim kaydı, ağ veya LLM çağrısı yoktur (kaynak taramasıyla sınanır). Canlıda kaynak çözümlemesi yapılmadı.

## Measurement adapter — fake ffprobe proof
- Geçerli JSON → tam meta veri; bozuk çıktı (5 biçim), süreç hatası (redakte), başlatma hatası, zaman aşımı ve iptal (süreç sonlandırma), önceden iptal (süreç başlamaz).
- Eksik ses/video akışı, süre, çözünürlük/oran, ses/video uyumu, kap, dış hedef işareti: her biri ilgili kalite kapısında kaldı. Yer tutucu dosya yalnız boyut kapısında kaldı; özet dosyadan hesaplandı.
- Komut izin listesi 9 geçersiz varyasyonu ve 5 geçersiz çalıştırılabilir dosyayı reddetti. Sahte işaretli olmayan süreç kapalı kapıda `CANARY_EXECUTION_DISABLED`.
- Gerçek ffprobe çalıştırılmadı; yalnız varlığı PATH taramasıyla tespit edildi (mevcut).

## Cleanup executor scope proof
- `delete_on_fail`: yalnız iş kökündeki 5 dosya + 1 alt klasör silindi; kardeş iş ve üst dizin dosyası yerinde. İkinci çağrı: temiz (idempotent).
- `retain_for_review` ve başarılı iş: çıktı yerinde, yalnız geçici dosyalar silindi; dış aktarım yok.
- Reddedilenler: başka plan, başka iş, işaret uyuşmazlığı/eksikliği, kuru çalışma alanı, üst dizin, geçici kök, depo kökü, `data/`, dış yol; üretim kökünde `CANARY_EXECUTION_DISABLED`. Junction izlenmedi, hedefi silinmedi.
- Canlıda temizlik çağrılmadı; `data/videos/_canary` hiç oluşmadı.

## Human approval-draft form — read-only proof
- Form ve sunucu sözleşmesi aynı kurallardan beslenir (`formRules`). Eksik → "Missing fields"; geçerli → değişmez plan özeti (iş kimliği, parmak izi, senaryo özeti, parça sayısı, sahne manifesti, canary ön kontrolü, uyarılar); geçersiz → neden kodları.
- Yeni uç: `GET /api/video-launch/canary-draft` (yalnız yerel HUD). POST/PUT/DELETE reddedilir. Sayfada form için POST yok; gönderim düğmesi devre dışı ve işleme bağlı değil; ilk yüklemede taslak isteği yok.
- Geçici DB'de: taslak istekleri öncesi ve sonrası tablo, onay, içerik, denetim ve `ops_state` sayıları aynı; senaryo metni değişmedi; yanıtta tam senaryo veya yol yok.
- Tarayıcı: canlı ve izole, tıklama yok, en/tr/ar × 375/720/1280/1440: taşma yok, RTL doğru, GET dışı istek 0, konsol hatası 0. Yalnız izole test sunucusunda tıklama: eksik ve geçerli önizleme göründü, 2 GET, POST 0, ham senaryo yok. Canlı HUD'de düğmeye tıklanmadı.

## Execution gates disabled proof
- `EXECUTION_MODE = 'disabled'`, `REAL_RENDER_ENABLED = false`, `CANARY_BRIDGE_ENABLED = False`; dört farklı ortam değişkeni etkisiz; kapı içeren modüller ortam veya ayar okumaz.
- Gerçek adaptörler oluşturulamıyor; gerçek biçimli adaptörlerle yürütme `mode` adımında duruyor ve senaryo kaynağı bile okunmuyor.
- `video_canary_render` üretimde: `CANARY_EXECUTION_NOT_YET_APPROVED_FOR_RUN`.
- Canlı durum: `mode: disabled`, `realEnabled: false`, rezervasyon `none`.

## End-to-end fake integration
- Form → taslak → onaylanacak girdi (parmak izi eşit) → sahte kuyruk → rezervasyon → plan → tüketim → sahne manifesti → parça metni → geçici iş klasörü → sahte seslendirme → seslendirme girdisi → sahte render → kalite → köken dosyası → temizlik.
- Köken dosyası ve tüm çıktılarda ham parça metni veya tam yol yok; kuru çalışmada video/ses dosyası üretilmedi.
- Araç akışı sahne manifestini onaylanan girdiden yeniden kuruyor; senaryo onaydan sonra değişirse `CANARY_SCRIPT_HASH_MISMATCH`, iş kimliği manifestle uyuşmazsa `CANARY_SCENE_MANIFEST_PLAN_MISMATCH`.
- İkinci canary `VIDEO_CANARY_BUDGET_EXCEEDED`; hata sonrası tek deneme; paralel iş `CANARY_EXECUTION_BUSY`.
- YouTube köken kapısı kuru çıktıyı reddediyor; `public` her durumda engelli; Chatterbox devre dışı, Edge-TTS video bağlamında tanımsız.

## Backup and restart proof
- Yedek: `backups/manual/2026-10-05-0804-pre-canary-runnable-pipeline`; boyut + SHA-256 eşleşti; `integrity_check` ok; 79 tablo. Yol kapısı 7/7 geçersiz yolu reddetti.
- Kapatma: süreç zinciri doğrulandı, Ctrl+C, portlar kapandı.
- Test modu (PID 3848, yalnız GET): kapılar kapalı, taslak `incomplete`; durum farkı yok.
- Normal mod (PID 2516): `/`, `/video-launch`, `/voice-packs`, `/launch` 200; Kokoro kullanılabilir; Chatterbox `experimental_disabled`; Edge-TTS kapalı; YouTube bağlı değil, yükleme kapalı, yayın engelli; video adayları ertelenmiş.

## Stability observation (normal mod, 90 sn, 10 sn aralık)
- 10 ölçüm. Tek fark: `trend_seen` 443 → 445 (Trend Radar'ın olağan taraması; içerik kaydı yok).
- Görev sırasında (envanter → yedek) olağan planlı workflow #22 saat 08:00'de çalıştı: denetim 2051 → 2052, komut +1, mesaj +2, LLM 1 → 2, `next_run`/`last_run` güncellendi. Bu görevden kaynaklanmaz.
- Değişmeyenler: kill switch false, onay 58 (bekleyen 0), proof 310, emir 14, içerik 56, tablo 79, şema hash'i `6dd6308e0961`, zamanlama tanımları, trader ayarı, 38 skill.
- Canary onayı 0, rezervasyon 0, rezervasyon denetim kaydı 0, `data/videos/_canary` yok, ffmpeg/ffprobe süreci 0. Kokoro'ya video isteği gönderilmedi.

## ACTIVE — Production Ready
| Feature | State |
|---|---|
| Onay taslağı formu ve salt-okunur taslak ucu | Canlı (yalnız yerel, yalnız GET) |
| Boru hattı modülleri | Yüklü; kapılar kapalı |

## ACTIVE — Sandbox / Local Only
| Feature | State |
|---|---|
| Ses köprüsü, sahne manifesti, çözücü, ölçüm, temizlik | Sahte adaptör/süreç, geçici klasör ve Python öz-testiyle sınandı |

## IN PROGRESS
| Feature | Remaining |
|---|---|
| İlk gerçek yerel canary | Üç kod kapısı, onay isteği akışı, aday/konu/senaryo seçimi, ayrı açık onay |

## PLANNED — Not Implemented
| Feature | Dependency |
|---|---|
| Onay isteğini kuyruğa yazan uç ("Submit for approval") | Ayrı karar |
| Onaylı yerel ekran yakalaması / grafik varlıkları | Varlık kaydı ve onay |

## EXPLICITLY EXCLUDED
| Feature | Reason |
|---|---|
| YouTube OAuth, yükleme, herkese açık yayın, sosyal hesaplar | Tamamen kapalı |
| Stok video, yapay zekâ görseli, tarayıcı kaydı, web kazıma, müzik | Canary sahnelerinde yok |
| Chatterbox, Edge-TTS, bulut TTS, yedek, yeniden deneme, toplu/paralel render | Devre dışı / kesin sınır |

## Tests
- Yeni: `tests/canary-runnable-pipeline.test.js` (10 test) + `tests/fixtures/canary_bridge_selftest.py`.
- Güncellenen: `voice-live-gate`, `video-canary`, `canary-execution`, `canary-real-adapter`, `chatterbox-youtube` (köprü dalı, yeni salt-okunur uç, form düğmeleri). Seslendirme engelini doğrulayan iki kaynak testi zayıflatılmadı: köprü dalı tanındı ve engel satırı hâlâ aranıyor.
- Tam paket (`npm run test:report`): **480 / 480 geçti, 0 başarısız** (önceki 470 + 10). Commit'ler tam paket geçtikten sonra atıldı.
- **Paket genelinde gerçek alt süreçler (açık beyan):**
  - Yeni test, Studio Python'u ile köprü öz-testini çalıştırır (sentez/ffmpeg/ağ yok).
  - **Mevcut** `tests/f4-longform-pipeline.test.js` (bu görevde eklenmedi), test yardımcısıyla kapıları açık bırakıp geçici klasöre karşı iki gerçek `longform.py render` süreci başlatıyor. Süreçler ilk seslendirme çağrısında `VOICE_EXPORT_BLOCKED` ile yaklaşık bir saniyede bitiyor; ffmpeg, ses, ağ veya canlı veri yok; artık süreç kalmıyor. Bu davranış önceki fazlarda da vardı ve bu görevde `studio.py` değişince fark edildi.
  - Bu nedenle önceki üç faz raporundaki "testlerde alt süreç 0" ifadesi yalnız o fazların kendi test dosyaları için doğrudur; ilgili raporlara "Correction" eklendi.

## Secret scan
- `--staged` (her commit): 0 bulgu · `--repo`: 0 bulgu.

## License state
- Yeni model, paket, Python kütüphanesi, binary veya indirme yok. `package.json`, `package-lock.json`, `studio/requirements.txt`, `studio/voice.py` hash'leri aynı.

## Risk
- `studio.py` canary dalı ve gerçek ffprobe ölçümü ilk kez gerçek canary sırasında çalışacak; orada hata çıkarsa iş güvenli biçimde `failed` olur ve rezervasyon tüketilmiş kalır (tek hak).
- Yeni salt-okunur uç bir içerik kaydının senaryosunu okur (yalnız yerel HUD; yanıt yalnız özet döndürür).
- Mevcut `f4` testinin gerçek süreç başlatması test hijyeni sorunudur (ayrı iş olarak işaretlendi).

## Approval requirements
- İlk gerçek canary: ayrı açık onay + birebir `CanaryExecutionPlan` + write-risk onayı (şablon: son rapor).
- Kapıların açılması, onay isteği akışı, yeni görsel varlık kaydı, YouTube bağlantısı/yükleme/yayın: her biri ayrı onay.

## Known limitations
- Gerçek yürütme hiç yapılmadı.
- Onay isteğini kuyruğa yazan akış yok; canlıda taslak yalnız önizlenebilir.
- Kayıtlı tek görsel varlık marka logosu; sahneler marka zemini + kinetik metin + logo kapanışıdır.
- Altyazı zamanlaması canary modunda kelimeleri eşit aralıkla dağıtır (hizalama modeli kullanılmaz).
- Tek canary hakkı: başarısız çalıştırma hakkı tüketir.

## Rollback
```
git revert <belge commit'i> cb8ed6d 2a4e16d
```
- Ardından resmi Mergen yeniden başlatması. Kokoro ses sunucusu etkilenmez.
- Acil durum: HUD'deki kill switch düğmesi veya `POST /api/guard {"killSwitch":true}`.
- DB'de geri alınacak kayıt, diskte silinecek çıktı yok. Tam geri dönüş için yukarıdaki yedek (Mergen kapalıyken).

## No-change guarantees
- Kill switch, trader, workflow/schedule tanımları, 38 skill, Faz 3, Skill Factory, connectors, Revenue Engine, DB şeması (79 tablo), bağımlılıklar: değişmedi.
- Trend Radar (otomatik render yok), Voice replies, Kokoro-only politikası, genel içerik ön kontrolü, YouTube köken kapısı, Chatterbox kurulum klasörü: değişmedi.

## Next safe phase
- Otomatik başlayan bir sonraki adım yok. Sıradaki iş ayrı onay ister: ilk gerçek yerel canary.
