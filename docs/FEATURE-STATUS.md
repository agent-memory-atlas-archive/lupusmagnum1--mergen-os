# MERGEN OS — FEATURE STATUS (canlı envanter)

> Tek kanonik güncel durum belgesi. Her faz sonunda güncellenir; tarihli geçmiş `docs/PHASE-REPORTS/` altındadır
> (immutable). Şablon: `docs/PHASE-REPORTS/PHASE-REPORT-TEMPLATE.md`.
> Bu belgede gizli değer, token, alan adı, e-posta veya kişisel veri bulunmaz.

## Report header
- **Timestamp:** 2026-10-13 (genel render kod kapısı açıldı; değişiklik Mergen yeniden başlatılınca yüklenir. Yerel render modu ve birebir onay/bilet koşulları sürüyor; canary'ye özel yürütme kapıları kapalı)
- **Phase:** Faz 3, Faz 4 ve Faz 1A canlı · Stabilizasyon: içerik ön kontrolü / maliyet kapısı, Trend Radar video adaylarını erken erteliyor, önizleme locale kontrolü fail-closed · Revenue Engine v1: ürün paketi, mock listing/checkout/teslim, funnel/telemetri sözleşmesi, dağıtım taslakları, bağlantı rehberi (canlı: `/launch`, yalnız GET) · Voice Pack Evaluation: 12 dil için registry, fail-closed seçim politikası, benchmark corpus/planı (değerlendirme; hiçbir ses etkinleştirilmedi) · Chatterbox + YouTube v1 (kısmi): yerel ses kurulu ve açık HUD ses denemesi için etkin; YouTube sözleşmesi ve bağlantı rehberi; video hattı ve yayın yürütmesi bağlı değil · Kokoro-only (`voice-policy/3`): 9 dil, dil başına tek ses, açık önizleme + açık asistan yanıtı; Chatterbox `experimental_disabled`
- **Commit hashes:** P0: `220e6f2`, `16c881e` · Faz 3: `20419d8`, `a325a27` · Faz 4: `d488967`, `06e9429`, `5d9dab5`, `26bb9b3`, `ad0f214`, `d427105`, `d33f121`, canlıya alma `b561460` · Faz 1A dilim 1: `88c7eb0`, `089cdeb`, `17b8f62`, `27d5160`, `e1e8022` · Faz 1A dilim 2: `d27a3e8`, `65e0354`, `8166b83`, `e6c06f1` (video seslendirme engeli), `a7123c1` · Stabilizasyon: `514dda1`, `d7919e5`, `8456cdf` · Kontrollü resume: kod değişikliği yok, belge commit'i · Revenue Engine v1: `20a1db3`, `dc6bff2`, `6b30504` + belge commit'i · Revenue Launch aktivasyon belgesi: `4db8ea7` · Voice Pack Evaluation: `9e5606d`, `ba3d8c3` + belge commit'i, `a539be9`, `aa99bd2` · Chatterbox + YouTube v1: `9266f6b` + belge commit'i, `a1777c3` · Kokoro-only: `0f0009f` + belge commit'i, `5fe45dd` · Voice replies: `00782bd` + belge commit'i · Video canary kablolaması: `fedc972`, `29a02f1`, `cbb0335` + belge commit'i · Canary execution enablement: `02759af`, `7c15899` + belge commit'i · Real canary execution adapter: `2f74ed5`, `5b8d0ea` + belge commit'i · Canary runnable pipeline: `2a4e16d`, `cb8ed6d` + belge commit'i · Weekend test mode: `a6eee5d` + belge commit'i · f4 test yalıtımı: `1b4d6b1` · onay çift karar düzeltmesi + yetenek matrisi: `339de69`, `fdd23eb` + belge commit'i · %10 kota sprinti: bu raporu içeren commit'ler (`docs/PHASE-REPORTS/2026-10-06-maximum-impact-10-quota-sprint.md`) · %9 kota final sprinti (`docs/PHASE-REPORTS/2026-10-06-9-quota-final-sprint.md`) · raporlar: `docs/PHASE-REPORTS/2026-10-04-phase-1a-voice-foundation-slice-1.md`, `…-slice-2.md`
- **Baseline and final system state:** Mergen PID 22736 (2026-10-06 06:15:07 normal açılış, `0f3ed2b`), port 3000; Kokoro ses sunucusu kapalı (otomatik başlatma bir sonraki açılışta); Chatterbox süreci yok. Test modu etkin. Son rapor: `docs/PHASE-REPORTS/2026-10-06-maximum-impact-10-quota-sprint.md`
- **Kill switch:** **false** (2026-10-04 09:22:03, denetim #2039, resmi guard ucu). Önceki durum: true (07:53:16, denetim #2037)
- **Trader:** paper / enabled (kullanıcı tarafından açık; bu iş kapsamında değiştirilmez)
- **Scheduler/workflow state:** 18 workflow; tanımlar değişmedi. Gecikmiş 7 workflow'un (#1, #17, #19, #21, #22, #23, #26) yalnız `next_run` alanı zamanlayıcının `computeNextRun` fonksiyonuyla 2026-10-05'e alındı; telafi çalışması olmadı; gecikmiş 0. Olağan planlı workflow'lar çalışıyor
- **External action count:** 0

## 2026-11-09 kullanıcı testi / yarışma hazırlığı
- Trade yarışma profilinde kapsam dışıdır: `npm run start:competition` trading araçlarını/uzmanını, HUD panellerini, paper-trade aktivasyonunu ve ilgili API'leri kaldırır; varsayılan `npm start` geliştirme profilini korur.
- Genel render kod kapısı açıktır. Bu kurulumda yerel render modu da açık olarak bulundu (günlük 6, bugün 0 kullanım); gerçek canary yürütmesi yine geçerli senaryo, tek kullanımlık birebir onay ve kota ister. Bu hazırlıkta render çalıştırılmadı.
- LLM bütçeleri günlük/haftalık/aylık $1/$5/$15 olarak tanımlı; canlı ön kontrolde bütçe `ok`, kill switch kapalı okundu. Bütçe tabloda zaten aynı değerlerdeydi; yeniden yazılmadı.
- Riskli veya dış etkili araçlar her çalıştırmada insan onayı ister. Salt-okunur ve geri alınabilir işler için araç bazlı kalıcı izin mümkündür; dosya yazma, silme, gönderme, yayınlama, ödeme ve genel browser etkileşimleri kalıcı izne açılmaz.
- Yerel kod testleri 2026-10-13'te 778/778 geçti. Bu, çalışan Mergen'in yeniden başlatıldığını, hesap bağlantılarının yapıldığını veya temiz makine kurulumunun doğrulandığını göstermez.
- Hesap/insan adımları: Google/YouTube ve sosyal hesapların kullanıcı tarafından bağlanması, gerekli izinlerin verilmesi ve yarışma test bilgisayarında canlı deneme.
- Teknik olarak eksik kalabilen bileşenler (ör. sosyal gönderim, ödeme/teslim, YouTube analitik/yorum ve imzalı kurulum/güncelleme) yalnızca mevcut kod kapılarını açarak tamamlanamaz; yarışma kapsamına alınmadan önce ayrı uygulama ve uçtan uca doğrulama ister.

## ACTIVE — Production Ready
| Feature | Evidence / test | Risk level | Approval requirement | Known limitations |
|---|---|---|---|---|
| HUD vNext (komut merkezi, sağ kenar tepsisi, gömülü sayfa yüzeyi, 12 dil) | `tests/hud-*.test.js`; tarayıcı matrisi (1920→720, RTL, mobil) | Düşük (yalnız görünüm) | Yok (eylemler kendi onayına bağlı) | Neural Link sayaçları yalnızca açık HUD oturumundan |
| Onay kuyruğu, kill switch, guard, injection kalkanı | Safe Core testleri | — | Politika değişikliği onaylı | — |
| Gemini LLM politikası (varsayılan flash, fallback yok) | `model-policy` testleri | Orta (bulut) | Gizli içerik buluta onaysız gitmez | Yerel LLM yalnız geliştirici modu |
| Scheduler + 18 workflow | `scheduler` testleri, workflow health | Orta | Riskli araçlar onaylı | — |
| Skill platformu (38 skill, Release Gate, trust ledger) | skill sözleşme testleri | Düşük | Mod yükseltme onaylı | Skill'ler yalnız JS (Python çalıştıramaz) |
| Video Studio dikey video (FLUX.1-schnell metinden görsel, ffmpeg) | üretilmiş içerik kayıtları | Orta (GPU, lisans) | Yayın/yükleme onaylı | İngilizce dışı seslendirme edge-tts (lisans doğrulanmadı) |
| Uzun video hattı (araştırma → senaryo → ONAY → render) | `longform` testleri | Orta | Render onaylı | Otomatik üretim kapalı |
| Paper trader | trade testleri, emergency disable | Orta | Canlı trade yok | Yalnız paper |
| Mergen Voice — İngilizce (Kokoro-82M, yerel) | `studio/voice.py` | Düşük | Yok | Ses sunucusu ayrıca başlatılmalı; akış yok |
| Yerel STT (faster-whisper) | `/api/voice` | Düşük | Yok | Sunucu ayrıca başlatılmalı |

## ACTIVE — Sandbox / Local Only
| Feature | Allowed scope | Prohibited scope | Promotion criteria |
|---|---|---|---|
| Kontrollü PC Use | Proje içi metin okuma/onaylı düzenleme, iki onaylı silme (karantina), kalıcı Mergen web profili, yerel ekran görüntüsü | Masaüstü GUI girişi izin verilmeden, hassas tarayıcı eylemleri onaysız, özel ağ adresleri | Faz 5B denetimi + ayrı onay |
| Bağlantılar (Google workspace-mcp, Composio) | Okuma, yerel taslak; yazma onaylı | Onaysız gönderme/oluşturma/silme | Hesap bağlantısı doğrulanır (OAuth onayı) |
| automation-opportunity-miner | Seçilen kapsamlarda öneri (bugün kapsam boş) | Workflow oluşturma | Faz 3 motoru ile birlikte |
| Automation Candidate Engine + HUD görünümü (Faz 3, **canlı**) | Kapsam yalnız `tools`; kullanıcı "Analyze now" ile yerel öneri; dismiss/restore | workflows/skills kapsamı, workflow/schedule/skill oluşturma, eylem, `messages` okuma, dış/para otomasyonu | Promote Faz 4 + onay |
| skills-compiler | Yalnız `workspace/skill-drafts` taslağı | `skills/` yazma, çalıştırma | Faz 4 |
| Skill Factory v2 (Faz 4, **canlı**) — `services/skills/factory/`, `manifest-v2.js`, `draftGate()` | Onay kuyruğundan geçen `skill_factory_draft` ile devre dışı taslak (`workspace/skill-drafts/<ad>/`); dosya tabanlı yaşam döngüsü; `worker_threads` sandbox değerlendirme; taslak gate kanıtı; yalnız meta veri üçüncü taraf kabulü; HUD `/factory` (salt-okunur + onaya giden istek) | Üretim terfisi, `skills/` yazma, kayıt etkinleştirme, workflow/schedule, izin/araç genişletme, paket/model indirme, ağ, alt süreç, Python, üçüncü taraf kod çalıştırma | Açık kullanıcı onayı → insan incelemesi → git commit → Release Gate → ayrı terfi fazı |
| Sosyal taslaklar, Creator/Operator/DevOps görünümleri | Salt-okunur/taslak | Yayın | Mevcut onay akışı |
| Model/lisans kaydı + politika simülasyonu (P0) | Metadata, şema doğrulama, karar simülasyonu (`enforced: false`) | Canlı hatta engelleme/yönlendirme | Faz 1 başında açık onayla zorlama |
| Sandbox kökleri ve yol güvenliği yardımcısı (P0) | `workspace/{voice,image,doc}-sandbox/`, saf yol doğrulama | Gerçek ses/görsel/belge işleme | İlgili fazın onayı |
| edge-tts (bulut TTS) | **Hiçbir bağlamda çalışmaz.** Karar B canlı yollarda zorlanıyor; önizleme adaptörü açık değil; çağrı kodu `app.js`, `studio.py`, `voice.py` içinden kaldırıldı | Video seslendirme, export, render, publish, upload, mesaj eki, workflow/schedule, arka plan, toplu üretim, otomatik yanıt, kalıcı saklama, önizleme | Ayrı karar (`docs/EDGE-TTS-DECISION-RECORD.md`) |
| Kokoro yerel ses önizlemesi (`kokoro_local`, Faz 1A dilim 2) | Yalnız açık tıklamayla başlayan, geçici, bellekte tutulan HUD önizlemesi (Ayarlar "Voice preview", mesajda "Read aloud"); İngilizce; 400 karakter / 4 parça / 30 sn; yalnız `127.0.0.1:8769`; model manifest doğrulaması | Otomatik sesli yanıt, export, publish, upload, mesaj eki, workflow, schedule, arka plan, toplu üretim, kalıcı medya; edge-tts yedeği | Çok dilli lisanslı sağlayıcı veya model: ayrı karar (`docs/KOKORO-VOICE-DECISION-RECORD.md`) |
| Video üretimi (Studio, uzun video, ayrı video motoru) | **Ertelenir** (`deferred`): içerik ön kontrolü storyboard/LLM/render'dan önce durdurur (`CONTENT_NARRATION_PROVIDER_REQUIRED`); başarısız içerik kaydı oluşmaz, yeniden deneme yok | Storyboard LLM, render, TTS, export, publish; biletsiz giriş (`CONTENT_PREFLIGHT_REQUIRED`) | Render için onaylı ses sağlayıcısı: ayrı karar (`docs/CONTENT-PREFLIGHT.md`) |
| Genel video render kapısı + onaylı İngilizce video hattı (`docs/LOCAL-RENDER-MODE.md`) | Genel render kapısı kodda açık; yerel mod, geçerli içerik ön kontrolü, anlatım isteği, birebir onay/bilet ve günlük limit gerekir | Canary'nin gerçek yürütmesi ayrıca kapalı (`EXECUTION_MODE=disabled`, `CANARY_BRIDGE_ENABLED=False`); yükleme, OAuth, herkese açık yayın, otomatik render, yeniden deneme, paralel/toplu iş ve yedek sağlayıcı yok | Yerel `/permissions` ayarını kullanıcı açar; her render'ı ayrı onaylar |
| Full Capability Weekend Test Mode (`docs/FULL-CAPABILITY-WEEKEND-TEST-MODE.md`) — **kaldırıldı (2026-10-16)**; aşağıdaki satır tarihsel | Yerel/salt-okunur/taslak yetenekler; Shadow tüm kapsamlar; Trend Radar LLM puanlaması (günlük 1 USD tavanı); onaylı ve günlük limitli: 1 yerel canary, 1 private yükleme, 1 OAuth bağlantısı, 1 yorum yanıtı, 1 bağlayıcı yazımı, 2 ürün taslağı, 1 paper oturumu | Public/unlisted yayın, sosyal gönderi, e-posta/DM, gerçek trade, mağaza listeleme, ödeme, kendi kodunu değiştirme, planlı kanaldan bilgisayar/tarayıcı eylemi, Chatterbox, Edge-TTS | Bitiş: açık insan kararı (`scripts/weekend-test-mode.js stop`); her test ayrı onay |
| İlk gerçek yerel canary (`docs/PHASE-REPORTS/2026-10-05-first-real-local-canary-execution.md`) — **tamamlandı** | Onay #59 ile tek çalıştırma: 51,17 sn, kalite geçti, yalnız yerel inceleme | Yükleme, yayın, ikinci çalıştırma | Hak kullanıldı; yeni çalıştırma ayrı karar ister |
| Yetenek matrisi (`docs/MAXIMUM-CAPABILITY-ACTIVATION.md`) — **canlıda** | 19 alan, altı durumdan biri; `/capabilities` (salt-okunur) | Hiçbir eylem düğmesi yok | Manifesto: `docs/CAPABILITY-MANIFESTO.md` |
| %10 kota sprinti (`docs/PHASE-REPORTS/2026-10-06-maximum-impact-10-quota-sprint.md`) — kodda | Kokoro otomatik başlatma; manifesto üreticisi; YouTube yükleme bağlama ve amaç şablonları; paper oturum sözleşmesi | OAuth, yükleme, oturum, emir yok; sözleşmeler araçlara bağlı değil | Kokoro: Mergen yeniden başlatılınca |
| %9 kota final sprinti (`docs/PHASE-REPORTS/2026-10-06-9-quota-final-sprint.md`) — kodda | Kokoro çalışma zamanı gerçek sunucuyla doğrulandı; manifesto commit hook'u; workflow başına maliyet/süre ölçümü (`/api/workflow-cost`) | Yükleme, OAuth, oturum yok; Adım 3–5 yapılmadı | Mergen yeniden başlatılınca etkin |
| %9 kota final sprinti, 2. bölüm (`docs/PHASE-REPORTS/2026-10-06-9-quota-final-sprint-part2.md`) — kodda | `/activation`: yükleme bağlama, YouTube amaç etkinleştirme ve paper oturumu için onay istekleri; trader oturum kapısı | İstek oluşturulmadı; OAuth, yükleme, oturum, emir yok; analitik/yorum adaptörleri yok | Mergen yeniden başlatılınca etkin |
| %4 kota final sprinti (`docs/PHASE-REPORTS/2026-10-06-4-quota-final-sprint.md`) — kodda | `/workflow-cost` ve `/video-quality` (salt-okunur); YouTube analitik/yorum okuma adaptörleri (fail-closed) | Adaptörler bağlı değil ve gerçek API ile denenmedi; OAuth yok | Mergen yeniden başlatılınca sayfalar etkin |
| Trend Radar (açık) | Kaynak toplama, tekilleştirme, yerel deterministik puanlama, aday önceliklendirme; video adayını `deferred` işaretleme; LLM puanlaması yalnız açık bütçeyle | Storyboard/render/publish başlatma; kill switch açıkken her tür toplama/yazım | — |
| Voice Foundation katmanı (`services/voice/`) | Politika kapısı v2, istek sözleşmesi, parça planlayıcı, önizleme cache anahtarı, kuyruk/iptal, telaffuz sözleşmesi, bellek içi telemetri, benchmark, canlı kapı (`preview.js`) | Kalıcı cache, gerçek sağlayıcı ölçümü olarak sunulan benchmark | — (`docs/VOICE-FOUNDATION.md`) |
| Revenue Engine v1 (`docs/REVENUE-ENGINE.md`) | Ürün paketi + 21 kontrollü kalite kapısı; mock listing/checkout/teslim; funnel/telemetri sözleşmesi; 20 dağıtım taslağı; bağlantı rehberi; HUD `/launch` (yalnız GET, canlı) | Gerçek listeleme, checkout, ödeme, payout, e-posta, gönderi, OAuth, genel hosting; mock tutarın gelir sayılması | Kullanıcı: içerik incelemesi, satış platformu hesabı, listeleme ve yayın onayı |
| Voice Pack Evaluation (`docs/VOICE-PACK-EVALUATION.md`) | Registry + seçim politikası (bugün yalnız `en` + Kokoro + açık HUD önizlemesi), 108 örnekli benchmark corpus'u, puanlama planı, salt-okunur `/voice-packs` (yeniden başlatmada yüklenir) | Model indirme/kurulum, sentez, asistan sesli yanıtı, video seslendirme/render/export/publish, ses klonlama, Edge-TTS yedeği | Aday sağlayıcının lisans açıkları + ayrı onayla indirme, yalıtılmış kurulum ve çevrimdışı benchmark |
| Kokoro yerel ses — tek etkin sağlayıcı (`voice-policy/3`) | Açık HUD önizlemesi (READ) ve oturumluk "Voice replies" anahtarıyla açık asistan yanıtı (varsayılan kapalı; yalnız kullanıcının o oturumda gönderdiği mesajın yanıtı): en-US, en-GB, es, fr, hi, it, ja, pt-BR, zh-CN (dil başına tek resmi ses); onaylı İngilizce video seslendirme yalnız politika düzeyinde | tr/ar/ru/ko TTS (yalnız metin), ses karışımı, çapraz dil ses, klonlama, otomatik/arka plan/toplu konuşma, yayın/workflow bağlamları; video render hattı bağlı değil | Video hattı bağlantısı için ayrı onay; dil başına ana dili incelemesi |
| Chatterbox — `experimental_disabled` (`docs/CHATTERBOX-EXPERIMENTAL-LOCAL-POLICY.md`) | Yok: kurulum diskte duruyor, sağlayıcı kullanılamaz | Her bağlam (`CHATTERBOX_EXPERIMENTAL_DISABLED`); başlatma; yedek olarak kullanım | Ayrı karar (yeniden etkinleştirme) |
| YouTube Distribution v1 (`docs/YOUTUBE-UPLOAD-PUBLISH-CONTRACT.md`) | Bağlantı rehberi; sözleşme (onay bağlama, ayrı yayın onayı, kanıt); `youtube_publish` varsayılanı `private` | OAuth başlatma (asgari kapsamlı uç yok), herkese açık yayın (reddedilir), onaylı Kokoro seslendirme kökeni (doğrulanmış manifest, bağlı onay, geçen kalite kapısı, eşleşen dosya özeti) olmayan içeriğin yüklenmesi; Chatterbox kökenli içerik, diğer platformlar, otomatik paylaşım | Kullanıcının hesap/kanal/OAuth adımları; yürütme yolunun bağlanması için ayrı onay |

## IN PROGRESS
| Feature | Completed work | Remaining work | Blocker / dependency |
|---|---|---|---|
| Planlı workflow'larda ajan yanıtı | Gözlem: ajan, planlı workflow metnini "workflow oluşturma isteği" sanıp araç çağırmadan yanıt veriyor (2026-10-01'den beri) | İnceleme | Kullanıcı kararı; bu görevde dokunulmadı |
| İlk gerçek Skill Factory taslağı | Faz 4 canlı; route, araç ve HUD yüklendi | Kullanıcının isteği + Onaylar'da onayı | Kullanıcı kararı |

## PLANNED — Not Implemented
| Feature | Target phase | Prerequisite | Risk and license notes |
|---|---|---|---|
| Çok dilli Mergen sesi (12 dil), düşük gecikme yolu | Faz 1 | P0 kaydı + GPU kira | Chatterbox (MIT, filigranlı) değerlendirme; Piper sesleri tek tek lisans |
| Image Edit Studio | Faz 2 | P0 + GPU kira | Yalnız ticari kullanıma açık modeller |
| Skill terfi fazı (taslak → passive/active) ve "Promote to workflow" | Ayrı faz (onaylı) | Faz 4 taslakları + insan incelemesi + git commit + Release Gate | Kendi yetkisini genişletemez; terfi yalnız insanla |
| Python/ağ gerektiren skill'ler için iş birimi (worker) | Faz 2/5A öncesi ayrı karar | `future_worker_required` kabul kayıtları | Yeni port/firewall/servis gerektirir → ayrı onay |
| Belge yetkinliği (DOCX/XLSX/CSV/PPTX/PDF/ODF) | Faz 5A | Faz 4 + Python iş birimi kararı | PyMuPDF hariç (AGPL) |
| Denetimli masaüstü / ileri uygulamalar | Faz 5B | 4 + 5A + PC Use denetimi | Uygulamalar kurulu değil |
| GPU kira yöneticisi (çalışma zamanı) | Faz 1 öncesi, ayrı onay | `docs/GPU-LEASE-DESIGN.md` (tasarım tamam) | Mevcut `schtasks`/`taskkill` davranışı değişene kadar korunur |
| Model kaydı zorlaması (enforcement) | Faz 1, ayrı onay | `config/model-registry.json` + simülasyon | P0'da yalnız metadata ve simülasyon |

## EXPLICITLY EXCLUDED
| Feature or capability | Reason | Security / license / cost / policy rationale |
|---|---|---|
| Ses klonlama / referans ses | Kullanıcı kararı | Politika |
| XTTS-v2, F5-TTS, Fish/OpenAudio | Ticari olmayan lisans | Lisans |
| FLUX.1 dev / Kontext dev / Fill dev (varsayılan) | FLUX Non-Commercial | Lisans |
| BRIA RMBG | Ticari olmayan lisans | Lisans |
| PyMuPDF | AGPL-3.0 | Lisans |
| OpenInterpreter | AGPL + geniş yürütme | Güvenlik / lisans |
| 12B+ görsel düzenleme modelleri | 4 GB VRAM | Donanım |
| Otomatik workflow oluşturma, skill terfisi, yayın/yükleme | İnsan onayı zorunlu | Politika |
| Dış/para araçları için otomasyon önerisi | Varsayılan kapalı | Güvenlik |
| `messages` içeriğinin analizi | Gizlilik | Politika |
| Tailscale Funnel / public exposure | Kalıcı yasak | Güvenlik |
| Skill Factory çıktısının otomatik terfisi / kayda etkinleştirme / adaydan otomatik skill | Faz 4 yalnız taslak | Politika (insan terfisi zorunlu) |
| Üçüncü taraf skill kodunun indirilmesi, kurulması veya çalıştırılması (değerlendirme dahil) | Yalnız meta veri + karantina | Güvenlik / tedarik zinciri |

## Tests
- `npm run test:report` → her commit öncesi tam paket yeşil (sayılar faz raporlarında). Faz 4 yeni: `tests/skill-factory-{manifest,lifecycle,evaluator,intake,tool}.test.js`, `tests/hud-skill-factory.test.js`.

## Secret scan
- Her commit öncesi `--staged`: 0 bulgu · `--repo`: 0 bulgu.

## License state
- `config/model-registry.json` (şema: `config/model-registry.schema.json`): **45 giriş** — approved 20, unverified 3 (edge-tts, Qwen3.5-4B GGUF, Vosk Türkçe modeli), evaluate 15, prohibited 7. `enforcement: false`.
- edge-tts karar kaydı: `docs/EDGE-TTS-DECISION-RECORD.md` (A/B/C; uygulama ayrı onay).

## Risk
- edge-tts: metin makineden çıkar; video/yayın lisansı doğrulanmadı.
- `llm_pause`: zamanlanmış görev ve süreç sonlandırma ile GPU paylaşımı.
- GPL bileşenleri yerel kullanımda uygun; dağıtımda yükümlülük.

## Approval requirements
- Model/paket indirme, yeni servis, GPU kira geçişi, edge-tts kısıtlaması, Faz 1–5 uygulaması: ayrı açık onay.

## Known limitations
- Office kaydı var ama çalıştırılabilir dosyalar yok; LibreOffice/Krita/Photoshop/Tesseract kurulu değil.
- Yerel ses/STT sunucuları Mergen ile otomatik başlamıyor.

## Rollback
- Belgeler: `git revert <hash>`; yeniden başlatma gerekmez.

## No-change guarantees
- Scheduler, workflows, trade, kill switch, guard, onay politikası, connectors, OAuth, DB şeması, mevcut 38 skill ve v1 manifest davranışı, dış eylemler: Faz 4 kapsamında değişmedi.

## Next safe phase
- Revenue Engine v1 launch-ready (revenue-active değil). Açık kararlar (hiçbiri otomatik başlamaz):
  1. İlk gelir yolu: içerik incelemesi → satış platformu hesabı/KYC → listeleme onayı → ilk gönderi onayı (`docs/CONNECTION-READINESS.md`).
  2. İlk gerçek yerel canary (Test 1): **tamamlandı** (2026-10-05, onay #59; `docs/PHASE-REPORTS/2026-10-05-first-real-local-canary-execution.md`). Sıradaki video adımları ayrı karar ister: videonun incelenmesi, kanal bağlantısı (kullanıcı girişi), çıktı–yükleme bağlama akışı.
  2b. YouTube: asgari kapsamlı, onay kapılı bağlantı ucu ve yükleme/yayın yürütmesi (`docs/YOUTUBE-UPLOAD-PUBLISH-CONTRACT.md` §6).
  3. Maliyet bütçesi tanımı (tanımsızken Trend Radar LLM puanlaması yapmaz).
  4. Planlı workflow'larda ajanın görevi yanlış yorumlaması (inceleme).
