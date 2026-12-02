# MERGEN OS — FEATURE STATUS REPORT · Faz 4 — Skill Factory v2 (Draft Only, Human Promotion Required)

> Immutable tarihli rapor. Faz 4, Mergen'in istek üzerine **devre dışı skill taslağı** hazırlamasını sağlar.
> Taslak oluşturma yetkisi, üretim skill'i etkinleştirme yetkisi değildir. Güncel durum: `docs/FEATURE-STATUS.md`.

## Report header
- **Timestamp:** 2026-10-02 20:10
- **Phase:** Faz 4 — Skill Factory v2 (yalnız taslak; insan terfisi zorunlu)
- **Commit hashes:** `d488967` v2 şema + doğrulayıcı · `06e9429` doğrulayıcı düzeltmesi (P0 yönetişim ayrımı) · `5d9dab5` yaşam döngüsü + derleyici · `26bb9b3` sandbox değerlendirici + taslak gate · `ad0f214` yalnız meta veri kabul · `d427105` onaylı araç · HUD commit'i = bu raporun eklendiği commit (`git log -1 -- docs/PHASE-REPORTS/2026-10-02-phase-4-skill-factory.md`)
- **Baseline and final system state:** başlangıç 18:01 (HEAD `986dc12`), bitiş 20:01 · Mergen PID 14916 (17:48:45'ten beri; bu fazda yeniden başlatılmadı) · portlar 3000/3100 (14916), 8012 (8584)
- **Kill switch:** false → false
- **Trader:** paper / enabled → paper / enabled (ayar özeti aynı)
- **Scheduler/workflow state:** 18 workflow, gecikmiş 0 → 18 workflow, gecikmiş 0; yalnız zamanında çalışan iki workflow'un `last_run`/`next_run` alanı ilerledi
- **External action count:** 0

Sayaç farkları (18:01 → 20:01) ve kaynakları, salt-okunur sorguyla doğrulandı:
- commands +5 ve messages +10: 18:06–18:09 arasında HUD sohbetine girilen 3 komut ve yanıtları, 18:30 ile 20:00'deki 2 zamanlanmış workflow çalışması ve yanıtları.
- audit +2 ve schedulerRuns +2: aynı iki zamanlanmış çalışma.
- trade_orders +1: 18:52'de otonom **paper** BTCUSDT alımı.

Bu fazın işlemleri canlı sisteme yalnızca GET gönderdi. Onay kaydı (approvals 58), kanıt (proofs 309), tablo sayısı (78), skill durumları (25 aktif / 13 pasif) ve trust ledger (0) değişmedi. Canlı `workspace/` altında `skill-drafts/` ve `skill-intake/` klasörleri **yok**.

## ACTIVE — Production Ready
| Feature | Evidence / test | Risk level | Approval requirement | Known limitations |
|---|---|---|---|---|
| — | Faz 4 kodu commit edildi; araç kaydı, orkestratör listesi ve route'lar çalışan Mergen'e yalnızca yeniden başlatmadan sonra yüklenir | — | Yeniden başlatma kullanıcı onayı ister | Bkz. Sandbox satırları |

## ACTIVE — Sandbox / Local Only
| Feature | Allowed scope | Prohibited scope | Promotion criteria |
|---|---|---|---|
| Taslak dizini standardı v2 (`manifest-v2.js`, `config/skill-factory.schema.json`) | Yalnız `SKILL.md` ve `.factory-state.json` birlikte varsa devreye girer; v1 `skill.json` mevcut doğrulayıcıyla (bilinmeyen alan reddi korunur) | Üretim skill'lerine v2 zorunluluğu; v1 davranış değişikliği | — |
| Dosya tabanlı yaşam döngüsü (`factory/lifecycle.js`) | gap_detected → research_planned → drafted → sandboxed → evaluated → (gate_passed → awaiting_approval \| drafted); deprecated/revoked yalnız açık insan eylemiyle | released_passive, active_read_internal, kayıt etkinleştirme, workflow/schedule geçişi; DB tablosu/migration | Ayrı terfi fazı |
| Taslak derleyicisi (`factory/draft-v2.js`, `factory/gap.js`) | `workspace/skill-drafts/<ad>/` altında özel oluşturma; çakışmada `-vN`; pasif `DRAFT_ONLY_NOT_EXECUTABLE` handler; maskeli amaç metni; provenance + dosya SHA-256 | Üzerine yazma, `skills/` yazma, yol kaçışı (`..`, mutlak, sürücü, UNC, sembolik bağlantı/junction), izin/araç ekleme, paket | — |
| Sandbox değerlendirici (`factory/evaluator.js`, `factory/sandbox-worker.js`) | Önce statik tarama, sonra `worker_threads`: boş env, bellek sınırı, modül izin listesi (fs salt-okunur yalnız fixtures/evals, path, crypto), ağ/eval/Function/süreç kancaları, sahte araç bağlamı, en fazla 10 sn; kanıt yalnız `evidence/evaluation-result.json` | Ağ, `child_process`, dinamik kod/import, Python, kabuk, gerçek araç, sandbox dışı yazma; üçüncü taraf kod | — |
| Taslak gate (`release-gate.js` → `draftGate()`) | v2 şema, provenance, lisans/kaynak, boş `deps.packages`, fixture/eval, gizli değer ve yasak modül taraması, read/internal izin, taze değerlendirme, v1 regresyonu; kanıt `evidence/gate-result.json` | Aktif/yayınlanmış/üretim durumu, `skills` tablosu yazımı, mod değişikliği | — |
| Yalnız meta veri kabul (`factory/intake.js`) | `workspace/skill-intake/<id>/` karantina kaydı; URL temizlenmiş meta veri; elle konan dosyalar yalnız okunur (boyut, SHA-256, göstergeler) | İndirme, clone, fetch, kurulum, require, çalıştırma; izin/araç verme | `future_worker_required` → ayrı iş birimi kararı |
| `skill_factory_draft` aracı (`factory/tool.js`, `core/tools.js`) | `risk: 'write'` → mevcut onay kuyruğu; gövde ayrıca aynı argümanlarla bekleyen onay kaydını doğrular; onayda taslak → değerlendirme → gate; üç satırlık yanıt | Onaysız yazma; "learned/activated/ready for autonomous use" iddiası; kayıt, workflow, izin, paket, ağ | — |
| HUD Skill Factory görünümü (`/factory`, tepsi BUILD) | Durum, taslak listesi ve ayrıntı (GET), kabul listesi (GET), taslak **isteği** (yerel POST → yalnız onay kuyruğu) | Promote/Release/Activate/Workflow kontrolleri; dış gezinme; salt-okunur görünümlerde POST | Yeniden başlatma sonrası etkin; o zamana kadar tepsi girişi devre dışı ve açıklamalı |

## IN PROGRESS
| Feature | Completed work | Remaining work | Blocker / dependency |
|---|---|---|---|
| Faz 4 canlı etkinleştirme | Kod, 22 yeni test, belgeler, izole tarayıcı doğrulaması | Resmî yeniden başlatma prosedürü; ardından yalnız GET doğrulaması | Yeniden başlatma kullanıcı kararı |

## PLANNED — Not Implemented
| Feature | Target phase | Prerequisite | Risk and license notes |
|---|---|---|---|
| Skill terfi fazı (taslak → passive → active read/internal) | Ayrı onaylı faz | İnsan incelemesi, git commit, Release Gate | Kendi yetkisini genişletemez |
| "Promote to workflow" (Faz 3 adayları) | Terfi fazı | Aday → taslak bağlantısı (bu fazda **eklenmedi**) | Onay kuyruğu üzerinden |
| Python/ağ gerektiren skill'ler için iş birimi | Faz 2/5A öncesi ayrı karar | `future_worker_required` kayıtları | Yeni port/firewall/servis gerektirir |
| Mergen Voice 12 dil, Image Edit, Belge, Masaüstü | Faz 1 / 2 / 5A / 5B | Bkz. FEATURE-STATUS | — |

## EXPLICITLY EXCLUDED
| Feature or capability | Reason | Security / license / cost / policy rationale |
|---|---|---|
| Üretim terfisi, aktif kayıt yazımı, passive release | Faz 4 yalnız taslak | Politika (insan terfisi zorunlu) |
| Otomatik skill terfisi; adaydan otomatik skill/workflow | İnsan onayı zorunlu | Politika |
| Python worker, npm/pip kurulumu, model/repo indirme | Ayrı onay | Güvenlik / tedarik zinciri |
| Üçüncü taraf kodun çalıştırılması (değerlendirme dahil) | Yalnız karantina | Güvenlik |
| Süreç geneli `--disallow-code-generation-from-strings` | Çalışan Mergen'i etkiler; worker `execArgv` V8 bayrağı kabul etmez | Yerine iş parçacığı içi kancalar + statik tarama |

## Changes this phase
- `config/skill-factory.schema.json`, `services/skills/manifest-v2.js`, `docs/SKILL-FACTORY.md`, `tests/skill-factory-manifest.test.js` (`d488967`, `06e9429`).
- `services/skills/factory/{lifecycle,gap,draft-v2}.js`, `tests/skill-factory-lifecycle.test.js` (`5d9dab5`).
- `services/skills/factory/{evaluator,sandbox-worker}.js`, `services/skills/release-gate.js` (yalnız yeni `draftGate`), `tests/skill-factory-evaluator.test.js` (`26bb9b3`).
- `services/skills/factory/intake.js`, `tests/skill-factory-intake.test.js` (`ad0f214`).
- `services/skills/factory/tool.js`, `services/core/tools.js` (+1 araç), `services/crew.js` (`ORCHESTRATOR_TOOLS` +1, yalnız görünürlük), `tests/skill-factory-tool.test.js` (`d427105`).
- HUD commit'i: `services/hud/routes-skill-factory.js`, `services/hud-server.js` (`ROUTE_MODULES` + `skill-factory`), `apps/hud/skill-factory.html`, `apps/hud/index.html` (tepsi + `t-factory` ikonu), `apps/hud/assets/hud-vnext.js` (uç yoksa devre dışı giriş), `apps/hud/assets/hud-i18n.js` (56 satır × 12 dil), `tests/hud-skill-factory.test.js`, tepsi testleri (19 giriş), Faz 3 testinde `ROUTE_MODULES` regex'i, bu rapor, `docs/FEATURE-STATUS.md`, `docs/IMPLEMENTATION-STATUS.md`.

### Kanıt özeti
- **Dosya tabanlı yaşam döngüsü:** durum `.factory-state.json` içinde; bayraklar her yazımda `draft_only/disabled/sandbox_only=true`, `production_runnable/registered=false` olarak sabitlenir; DB tablosu yok.
- **Mevcut skill regresyonu:** 38/38 v1 manifest geçerli; `git diff 986dc12 -- skills/` boş; taslak gate her çalışmada v1 regresyonu denetler.
- **Worker yalıtımı:** testler, statik tarama atlanarak doğrudan worker'da `child_process`, `https`, göreli modül, `fetch`, `eval`, `Function` kurucusu, `process.exit`/`binding`, fixtures dışı okuma, araç çağrısı ve env sızıntısının reddedildiğini; sonsuz döngünün zaman aşımıyla sonlandırıldığını gösterir.
- **Onay kapısı:** ajan isteği onay kuyruğuna düşer, onaydan önce dosya yok; ret ve kill switch'te yazma yok; aynı onay ikinci kez çalışmaz.
- **Kabul:** `fetch` sayacı 0; işaretçi dosyalı kötü niyetli `index.js` çalışmadı; izin listesi dışı `require` yok.
- **HUD:** izole sunucuda (geçici DB, 127.0.0.1:3477) boş durum, drafted, başarısız değerlendirme ve insan terfisi bekleyen taslak durumları gösterildi; 375/720/1280/1440 genişliklerde yatay taşma yok; Arapça `dir=rtl`; yükleme yalnız GET, tek POST yalnızca düğmeye tıklanınca sahte onay kuyruğuna gitti. Canlı HUD'da 19 tepsi girişi var; Skill factory girişi `aria-disabled` ve "Activates after the next Mergen restart" ile işaretli; `/api/skill-factory/status` 404.

## Tests
- `npm run test:report` → **325/325 geçti, 0 başarısız**. Faz 4 yeni testleri: manifest 3, yaşam döngüsü 5, değerlendirici 6, kabul 3, araç 6, HUD 3. Güncellenen: tepsi testleri (19 giriş, `/api/skill-factory/status` probe'u) ve Faz 3 `ROUTE_MODULES` regex'i.

## Secret scan
- Her commit öncesi `--staged`: 0 bulgu. Taslak gate, taslak dosyalarını test değerlerine izin vermeden (`allowTestValues: false`) tarar.

## License state
- Factory şablonu iç kaynaklıdır (`original-template`, `internal-template`); üçüncü taraf kod veya paket yok. Model kaydı değişmedi (45 giriş; `enforcement: false`).

## Risk
- `worker_threads` bir güvenlik sınırı değil, bir yalıtım katmanıdır. Bu nedenle yalnız factory şablonu ve insanın yazdığı taslak kodu çalışır; üçüncü taraf kod hiç çalışmaz.
- İnsan, kancalarla korunan bir worker'da yine de kaçış arayan bir kod yazabilir. Statik tarama, 10 sn sınırı, bellek sınırı ve boş env bu riski azaltır; terfi her zaman insan incelemesi gerektirir.

## Approval requirements
- Taslak oluşturma: `skill_factory_draft` onayı (onay kuyruğu). Yeniden başlatma, terfi, Python worker, paket/model indirme ve üçüncü taraf çalıştırma için ayrı açık onay gerekir.

## Known limitations
- Canlı etkinleştirme yeniden başlatma gerektirir. Bu fazda canlıda gerçek taslak oluşturulmadı ve create-draft ucu çağrılmadı.
- Taslak handler'ı pasif bir şablondur. Gerçek işlevi insan yazar.
- HUD'da revoke/deprecate kontrolü yok (yaşam döngüsü API'si hazır; bu fazda arayüz eklenmedi).
- Faz 3 `promote()` hata mesajı hâlâ "requires Phase 4" diyor. Faz 3 davranışını değiştirmemek için olduğu gibi bırakıldı; terfi ayrı fazdır.

## Rollback
- `git revert <HUD commit> d427105 ad0f214 26bb9b3 5d9dab5 06e9429 d488967` (sondan başa). DB değişikliği yok.
- Taslak ve kabul klasörleri `workspace/` altında, git dışındadır. Silinmeleri ayrı onay ister.

## No-change guarantees
- Scheduler, workflows, cron, `next_run`, kill switch, guard, onay politikası, trader ve trade ayarları, OAuth, anahtarlar, vault, connector ve Composio politikası, TTS/görsel/video hattı, GPU, DB şeması, mevcut 38 skill, v1 manifest davranışı, üretim Release Gate `evaluate`/`release` davranışı, Mergen portları: değişmedi. Bu fazda yeniden başlatma, kurulum veya indirme yapılmadı.

## Next safe phase
- **Faz 4 canlıya alma:** resmî yeniden başlatma prosedürü (yedek → testler → test modu denemesi → normal açılış) ayrı onayla; ardından yalnız GET doğrulaması. İlk gerçek taslak, kullanıcının sohbetten veya HUD'dan isteği ve Onaylar'dan onayıyla oluşur.
