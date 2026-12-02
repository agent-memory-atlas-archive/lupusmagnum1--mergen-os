# MERGEN OS — FEATURE STATUS REPORT · Faz 1A — Voice Foundation, Dilim 1

> Immutable tarihli rapor. Bu dilim ses sentezi kapasitesi eklemez: gerçek sağlayıcı, yerel model, gerçek sentez ve gerçek
> oynatma **yok**. Güvenli ses katmanının temeli (politika, sözleşme, planlayıcı, cache anahtarı, kuyruk, telaffuz
> sözleşmesi, telemetri, benchmark) ve devre dışı bir HUD satırı eklendi. Güncel durum: `docs/FEATURE-STATUS.md`.

## Report header
- **Timestamp:** 2026-10-04 08:20
- **Phase:** Faz 1A / Voice Foundation — Dilim 1 (Edge-TTS kararı B kayda geçti)
- **Commit hashes:** `88c7eb0` politika + sözleşme + telemetri · `089cdeb` planlayıcı + cache anahtarı + telaffuz sözleşmesi · `17b8f62` kuyruk + sahte adaptör + benchmark · HUD commit'i ve bu raporun commit'i (`git log -2 -- docs/PHASE-REPORTS/2026-10-04-phase-1a-voice-foundation-slice-1.md apps/hud/assets/hud-voice-preview.js`)
- **Baseline and final system state:** başlangıç 06:52, bitiş 08:15 · Mergen **çalışmıyor** (makine 06:39'da yeniden başlamış; 3000/3100/8012/8768/8769 dinlenmiyor); bu dilimde başlatılmadı · canlı DB anlık görüntüsü baştan sona aynı
- **Kill switch:** false → false
- **Trader:** paper / enabled / grid BTCUSDT → aynı (emir 12 → 12)
- **Scheduler/workflow state:** 18 workflow; kayıtlar değişmedi. Mergen kapalı olduğu için gecikmiş workflow sayısı saat ilerledikçe artıyor (06:52'de 2: #14 Comment sweep, #4 End-of-day learning)
- **External action count:** 0

Sayaçlar baştan sona aynı: approvals 58 · proofs 310 · audit 2032 · commands 1511 · messages 2765 · schedulerRuns 1090 · trade_orders 12 · 79 tablo, şema hash `f71fa0ca813dcbe7` · 38 skill (hash aynı) · kapsam `["tools"]` · 0 aday · `workspace/skill-drafts` ve `workspace/skill-intake` yok.

## Read-only architecture findings (before any change)
**Mevcut ses akışları**
- `app.js` `services.tts`: önce yerel ses sunucusu (`127.0.0.1:8769`, Kokoro); yanıt yoksa veya hata olursa `python -m edge_tts` ile işletim sistemi geçici klasörüne mp3 yazar, okur ve hemen siler. Bağlam veya niyet bilgisi almaz.
- Çağıranlar: `POST /api/tts` (HUD "Read aloud" düğmesi, HUD sesli yanıt anahtarı `state.tts`, mobil ses modu, uyandırma yardımcısı) ve `POST /api/voice` (sesli komutun yanıtı).
- `services.stt`: Gemini, yedek olarak yerel faster-whisper (`127.0.0.1:8768`).
- `studio/studio.py` `tts()`: kanal sesi `mergen` (varsayılan) iken Kokoro, başka ses adı verilirse edge-tts ile **video seslendirmesi**. `studio/voice.py` `synth()`: İngilizce dışı metinde edge-tts.
- Yerel ses (8769) ve STT (8768) servisleri şu an çalışmıyor; kurulum betiği ve watchdog üzerinden başlatılıyorlar.

**Mevcut güvenlik yüzeyleri**
- Onay riskleri `write/external/money` (`core/agent.js`); test modu kapısı `safety.assertAllowed`.
- Model/lisans kaydı (`config/model-registry.json`, zorlama kapalı): edge-tts `unverified`.
- Sandbox kökü `workspace/voice-sandbox/` (boş). Saklama politikaları `core/retention.js`.
- İptal için mevcut desen `AbortSignal.timeout`. HUD'da i18n satırları ve gömülü yüzey ailesi.

**Test yüzeyleri**
- `node --test`, `tests/helpers/env.js` (geçici DB/çalışma alanı, ağ yasağı), `HUDServer` `port: 0`, izole harness (127.0.0.1:3477).
- `tests/fixtures/voice/` yalnız README içeriyordu.

**Tasarım sonucu**
- Politika kararı B ile mevcut canlı davranış arasında fark var: canlı yollar edge-tts'i otomatik yanıtta ve (varsayılan dışı seste) video seslendirmesinde kullanabiliyor.
- Bu dilimin sınırları (hattı değiştirme, yeniden başlatma yok) gereği kapı yeni katmanda kodlandı; canlı yollar değiştirilmedi. Fark karar kaydına yazıldı ve sonraki karar noktası olarak bırakıldı.

## Correction to the Phase 4 activation report
- Faz 4 canlıya alma raporu "DB şeması aynı (78 tablo)" diyordu. Bugünkü baseline'da 79 tablo var: boş `policy_simulations` tablosu.
- Tablo, mevcut `core/policy-simulator.js` modülü ilk yüklendiğinde `CREATE TABLE IF NOT EXISTS` ile oluşur. Büyük olasılıkla Faz 4 doğrulamasındaki `GET /api/safety/matrix` çağrısı modülü ilk kez yükledi; şema anlık görüntüsü o çağrıdan önce alınmıştı.
- Tablo boş (0 satır), Faz 4 koduna ait değil ve zararsız. Kesin tetikleyici doğrulanamadı (Güvenlik Merkezi sayfasının açılması da aynı etkiyi yapar).

## ACTIVE — Production Ready
| Feature | Evidence / test | Risk level | Approval requirement | Known limitations |
|---|---|---|---|---|
| — | Bu dilim üretimde yeni bir yetenek etkinleştirmez | — | — | HUD satırı devre dışıdır |

## ACTIVE — Sandbox / Local Only
| Feature | Allowed scope | Prohibited scope | Promotion criteria |
|---|---|---|---|
| Ses politikası kapısı (`services/voice/policy.js`) | `edge_tts`: yalnız `explicit_user_hud_preview` + açık niyet + etkileşimli oturum + geçici çıktı | Render, export, publish, upload, mesaj eki, workflow/schedule, arka plan, toplu üretim, otomatik yanıt, kalıcı saklama; bilinmeyen sağlayıcı/bağlam | Canlı yollara bağlama: ayrı onay |
| İstek sözleşmesi (`contract.js`) | Katı doğrulama, iptal tutamağı | Bilinmeyen/gizli alan, boş/aşırı metin, geçersiz locale/ses/hız/perde | — |
| Parça planlayıcı (`chunker.js`) | Cümle → yan cümle → boşluk → (son çare) kelime içi; kaynak aralığı | Sessiz kırpma, metni değiştirme | — |
| Önizleme cache anahtarı (`cache-key.js`) | Deterministik anahtar, metadata, 10 dk TTL planı | Gizli/oturum/kullanıcı/zaman bilgisinin anahtara girmesi; önizleme dışı yeniden kullanım; medya dosyası | Gerçek cache: sağlayıcı kararıyla |
| Önizleme kuyruğu (`queue.js`) + sahte adaptör | Oturum başına tek istek, iptal, üstüne yazma, oturum yalıtımı, hatadan `idle`'a dönüş | Gerçek transport; başka sisteme yayılım | Onaylı adaptör |
| Telaffuz sözleşmesi (`pronunciation.js`) | Locale kapsamlı, onaylı, düz metin girişler | Global geçersiz kılma, regex, işaretleme, URL, kod | — |
| Telemetri (`telemetry.js`) ve benchmark (`benchmark.js`) | Bellek içi olaylar (uzunluk + özet); geliştirme raporu | Kullanıcı metni, DB/dosya, gerçek sağlayıcı ölçümü | — |
| HUD "Voice preview" satırı (Ayarlar) | Devre dışı düğme + açıklama; yalnız-önizleme metni | Ağ isteği, ses oynatma, export/publish/schedule/otomatik/toplu/terfi kontrolü | Onaylı sağlayıcı bağlanınca |

## IN PROGRESS
| Feature | Completed work | Remaining work | Blocker / dependency |
|---|---|---|---|
| Karar B'nin canlı yollarda uygulanması | Merkezi kapı ve karar kaydı | `services.tts`, `/api/tts`, `/api/voice`, `studio` yollarının kapıya bağlanması | Ayrı onay + yeniden başlatma; işlev kaybı değerlendirmesi |

## PLANNED — Not Implemented
| Feature | Target phase | Prerequisite | Risk and license notes |
|---|---|---|---|
| Lisanslı sağlayıcı adaptörü | Faz 1A sonraki dilim | Sağlayıcı/lisans seçimi | Yayın hakkı açık olmalı |
| Yerel model (ör. Chatterbox, Piper) | Faz 1 | İndirme, GPU kirası, lisans doğrulaması onayı | Model kaydında `evaluate` |
| Gerçek geçici önizleme cache'i | Faz 1A | Sağlayıcı kararı | TTL ve temizlik planı hazır |

## EXPLICITLY EXCLUDED
| Feature or capability | Reason | Security / license / cost / policy rationale |
|---|---|---|
| edge-tts ile video seslendirme, export, publish, upload, mesaj eki, workflow/schedule, arka plan, toplu üretim, otomatik yanıt, kalıcı saklama | Karar B | Lisans belirsizliği / yayın için açık hak yok (ürün güvenlik varsayılanı; hukuki görüş değil) |
| Bu dilimde gerçek bulut sentezi, model indirme, Python worker, paket kurulumu | Talimat | Güvenlik / tedarik zinciri |

## Changes this phase
- `services/voice/{policy,contract,telemetry}.js`, `tests/voice-policy.test.js` (`88c7eb0`).
- `services/voice/{chunker,cache-key,pronunciation}.js`, `tests/voice-chunker-cache.test.js`, `tests/fixtures/voice/pronunciation-fixture.json` (`089cdeb`).
- `services/voice/{queue,fake-adapter,benchmark}.js`, `tests/voice-queue.test.js`, `tests/fixtures/voice/benchmark-fixture.json` (`17b8f62`).
- HUD commit'i: `apps/hud/assets/hud-voice-preview.js`, `apps/hud/assets/hud-vnext.js` (Ayarlar'a satır), `apps/hud/index.html` (betik etiketi), `apps/hud/assets/hud-i18n.js` (24 satır × 12 dil), `tests/hud-voice-preview.test.js`.
- Belge commit'i: `docs/VOICE-FOUNDATION.md`, `docs/EDGE-TTS-DECISION-RECORD.md`, `docs/FEATURE-STATUS.md`, `docs/IMPLEMENTATION-STATUS.md`, bu rapor, `tests/governance-p0.test.js` (karar kaydı beklentisi).
- Eklenmeyenler: gerçek sağlayıcı adaptörü, gerçek medya cache'i, yeni route, DB tablosu, canlı TTS yollarında değişiklik, geniş telaffuz sözlüğü, HUD'da gerçek önizleme.

## Tests
- `npm run test:report` → **354/354 geçti, 0 başarısız**. Yeni: politika/sözleşme/telemetri 5, planlayıcı/cache/telaffuz 10, kuyruk/benchmark 10, HUD 4.
- Mock/sahte transport kanıtı:
  - Kuyruk testlerinde `fetch` sayacı 0 kaldı.
  - `services/voice/` altında `child_process`, `http(s)`, `net`, `fs`, `os`, `fetch`, `execFile`, `spawn`, dosya yazımı ve `new Audio` olmadığı testle doğrulanır.
  - `edge_tts` isteği `VOICE_TRANSPORT_NOT_CONNECTED` ile sonlanır.
- Tarayıcı (izole harness, geçici DB, 127.0.0.1:3477; TTS/STT servisleri çağrılırsa hata verecek tuzakla):
  - Normal modda düğme devre dışı ve açıklamalı; sahte adaptör tanımsız.
  - 720, 1280 ve 1440 genişliklerde taşma yok; satır Ayarlar panelinin genişliğini değiştirmiyor (433 px, satırsız haliyle aynı).
  - Arapça `dir=rtl` doğru.
  - Sahte adaptör enjekte edildiğinde `Queued → Preparing → Playing → Completed` ve iptal akışı çalıştı.
  - Tüm istekler GET; `/api/tts` veya `/api/voice` çağrısı ve `<audio>` öğesi yok.
- 375 px notu: ana HUD 760 px ve altında mobil sayfaya (`/m`) yönlenir; Ayarlar paneli orada yoktur. Tarayıcı bölmesi `?full=1` ile en dar 700 px'e indi; orada taşma yok.
- Canlı sistem: Mergen kapalı olduğu için HTTP doğrulaması yapılmadı; durum salt-okunur DB anlık görüntüsüyle karşılaştırıldı.

## Secret scan
- Her commit öncesi `--staged`: 0 bulgu · `--repo`: 0 bulgu (604 dosya).

## License state
- Model kaydı değişmedi (edge-tts `unverified`, zorlama kapalı). Karar B bir lisans doğrulaması değildir; yalnız kullanım sınırıdır.
- `package.json`, `package-lock.json` ve `studio/requirements.txt` değişmedi (SHA-256 ön ekleri baştan sona aynı; `git diff` boş). Paket kurulmadı.

## Risk
- **Politika ile canlı davranış arasındaki fark:** mevcut `services.tts` yolu kapıya bağlı değil. Yerel ses sunucusu çalışmadığında HUD'daki sesli yanıtlar (otomatik olanlar dahil) edge-tts kullanır; varsayılan dışı ses seçilirse video seslendirmesi de edge-tts'e gider. Karar B bu yollarda henüz zorlanmıyor.
- İstemci tarafındaki sahte adaptör kancası (`window.__MERGEN_VOICE_TEST_ADAPTER__`) yalnız durum metni gösterir; ağ veya ses erişimi yoktur.

## Approval requirements
- Canlı TTS yollarının kapıya bağlanması, sağlayıcı seçimi, model indirme, gerçek önizlemenin etkinleştirilmesi: her biri ayrı açık onay.

## Known limitations
- Gerçek sağlayıcı entegrasyonu yok; yerel model yok; gerçek ses sentezi yok; gerçek oynatma yok.
- Export/publish kesin engelli.
- Lisans incelemesi tamamlanmış sayılmaz.
- Gelecekte sağlayıcı seçimi ve açık onay gerekecek.
- Cümle bölücü sezgiseldir (ör. "Plan B. Sonra…" gibi tek büyük harfle biten cümleleri bir sonrakine bağlayabilir); metin kaybı olmaz.

## Rollback
- `git revert <belge commit'i> <HUD commit'i> 17b8f62 089cdeb 88c7eb0` (sondan başa). DB değişikliği ve yeniden başlatma yok; HUD dosyaları statik olarak sunulur.

## No-change guarantees
- Trader, scheduler, workflows, guard, kill switch, onay politikası, Faz 3 kapsamı, 38 skill, Skill Factory (taslak yok), onaylar, kanıtlar, DB şeması, `app.js`, `services/hud-server.js`, `studio/`, bağımlılık dosyaları: değişmedi. Gerçek sentez, ağ çağrısı, dosya yazımı veya dış eylem yapılmadı.

## Next safe phase
- Karar noktası (hiçbiri otomatik başlatılmadı): (1) sağlayıcı/lisans seçimi, (2) yerel model onayı, (3) gerçek açık-kullanıcı önizlemesinin etkinleştirilmesi ve canlı TTS yollarının politika kapısına bağlanması.

## Correction (2026-10-04) — timestamps
- Bu rapordaki "Timestamp: 08:20" ve "bitiş 08:15" değerleri yaklaşık bir saat ileridir; dilim 1 yaklaşık 07:15'te tamamlandı (commit zaman damgaları doğrudur).
- Dilim 2 ile birlikte "mevcut canlı yollar kapıya bağlı değil" ifadesi geçerliliğini yitirdi; bkz. `2026-10-04-phase-1a-voice-foundation-slice-2.md`.
