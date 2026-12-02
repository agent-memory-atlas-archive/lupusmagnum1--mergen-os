# MERGEN OS — FEATURE STATUS REPORT · Faz 4 Canlıya Alma (Skill Factory v2)

> Immutable tarihli rapor. Faz 4 kodu resmî yeniden başlatma prosedürüyle çalışan Mergen'e yüklendi.
> Canlıda **hiçbir gerçek draft skill veya onay isteği oluşturulmadı**; araç çalıştırılmadı. Güncel durum: `docs/FEATURE-STATUS.md`.

## Report header
- **Timestamp:** 2026-10-02 21:57
- **Phase:** Faz 4 canlıya alma — Skill Factory v2 (yalnız taslak; insan terfisi zorunlu)
- **Commit hashes:** Faz 4: `d488967`, `06e9429`, `5d9dab5`, `26bb9b3`, `ad0f214`, `d427105`, `d33f121` · bu rapor = rapor commit'i (`git log -1 -- docs/PHASE-REPORTS/2026-10-02-phase-4-activation.md`)
- **Baseline and final system state:** önce Mergen PID 14916 (npm 24088, cmd 25980, konsol 23416), portlar 3000/3100 (14916), 8012 (8584) · test modu PID 3408 (21:52, kapatıldı) · sonra Mergen PID 10980 (21:53:12, normal mod, görünür pencere), portlar 3000/3100 (10980), 8012 (9204)
- **Kill switch:** false → false (hiç değiştirilmedi)
- **Trader:** paper / enabled / grid BTCUSDT → aynı (`cfgOtherHash 38537efbd5ae` aynı; emir sayısı 12 → 12)
- **Scheduler/workflow state:** 18 workflow, gecikmiş 0; `next_run`/`last_run` yeniden başlatma öncesi ve sonrası birebir aynı
- **External action count:** 0

## Incident — contained, no confirmed harmful action
- **Ne oldu (20:44:15):** Yedek doğrulama komutu yedek klasörünü yanlış glob ile aradı, boş yol aldı ve bu boş yol proje kökünü `require` etti. Bu da `app.js` üzerinden **ikinci bir normal mod Mergen çekirdeği** başlattı.
- **Kök neden:** Boş glob/yol için geri dönüş davranışı. Yol doğrulaması yoktu.
- **Etki:**
  - Portlar dolu olduğu için ikinci süreç HUD'u ve 3100 portunu açamadı; workspace sunucusu sürekli kapandı.
  - Composio bağlantısı ve trader haber riski okuması gibi okuma amaçlı dış bağlantılar açtı.
  - Yaklaşık 2 dakika içinde durduruldu (arka plan görevi sonlandırıldı). Yetim alt süreç kalmadı.
- **Doğrulama (DB, salt-okunur, 20:43:57 baseline'ına göre):**
  - workflow, onay, kanıt, audit, şema, emir ve guard durumu değişmedi.
  - `trade_state.hist` değişti. Bu 240'lık kayan fiyat penceresi; paper trader tikinden kaynaklanmış olabilir. Emir oluşmadı.
  - commands +1 ve messages +2: 20:46:10'da özgün sürecin HUD'undan girilen kullanıcı komutu.
- **Önlem:** Yeni kod veya sistem değişikliği yapılmadı. Prosedürün geri kalanında **açık yol gate'i** uygulandı (aşağıda).

## Explicit backup path gate
- Gate betiği hedef yolu çözer. Şu durumlarda **hiçbir modül yüklemeden ve süreç başlatmadan** `exit 1` verir:
  - yol boş, `null` veya `undefined`
  - yol proje kökü
  - yalnız izinli `backups/manual/2026-10-02-2044-pre-phase4-activation` dışında bir yol
  - klasör adı beklenen desen dışında
  - beklenen dosyalar eksik
- Negatif denemeler (6/6 `exit 1`): boş, `.`, proje kökü, `backups/manual`, Faz 3 yedeği, `backups/manual/../../`.
- Başlatma öncesi ayrı gate: çalışma dizini tam olarak proje kökü, `app.js` + `package.json` mevcut, normal başlatmada 3000 portu boş.
- Loga yalnız maskeli yol (`<repo>\backups\...`) ve sonuç yazıldı.

## Backup
- `backups/manual/2026-10-02-2044-pre-phase4-activation` (20:44, ikinci süreç başlamadan önce alındı):
  - `mergen.db` 3178496 B `05DC3242…` · `mergen.db-wal` 4124152 B `AAB0E64D…` · `mergen.db-shm` 32768 B `00A9E47C…` · `mergen.snapshot.db` 3219456 B `2EBD9B51…`
  - SHA-256 + boyut manifest ile eşleşti · snapshot `integrity_check = ok` · 78 tablo · manifest ok (iki kez doğrulandı).

## ACTIVE — Production Ready
| Feature | Evidence / test | Risk level | Approval requirement | Known limitations |
|---|---|---|---|---|
| Skill Factory v2 route'ları (`/factory`, `/api/skill-factory/{status,drafts,intake,drafts/:ad}`) | Normal modda GET 200; durum: `draftOnly:true`, `promotionAvailable:false`, `toolRegistered:true`, 0 taslak, 0 kabul | Düşük (salt-okunur) | Taslak isteği → onay kuyruğu | Canlıda henüz taslak yok |
| `skill_factory_draft` aracı | Politika matrisinde `risk=write`, karar `approval` (`skill_run_approved`, `file_write` ile aynı); test modunda `blocked` | Orta (yazma, yalnız taslak kökü) | Her çağrı onay kuyruğundan | Çalıştırılmadı |
| HUD Skill Factory görünümü | Tepside 19 giriş; Skill factory girişi etkin; sheet `/factory?embed=1` açılıyor; boş durum ve üç banner görünür; Create Draft görünür (tıklanmadı); terfi/yayın/workflow kontrolü yok | Düşük | — | — |

## ACTIVE — Sandbox / Local Only
| Feature | Allowed scope | Prohibited scope | Promotion criteria |
|---|---|---|---|
| Taslak yaşam döngüsü, `worker_threads` değerlendirici, taslak gate, yalnız meta veri kabul | `workspace/skill-drafts/` ve `workspace/skill-intake/` (henüz oluşmadı) | Üretim terfisi, `skills/` yazma, kayıt etkinleştirme, workflow/schedule, paket, ağ, Python, üçüncü taraf kod çalıştırma | Ayrı terfi fazı |
| Faz 3 Automation Candidate Engine | Kapsam `["tools"]` (korundu), 0 aday, son tarama `null` | Workflow/skill oluşturma | Değişmedi |

## IN PROGRESS
| Feature | Completed work | Remaining work | Blocker / dependency |
|---|---|---|---|
| İlk gerçek taslak | Canlı yükleme ve doğrulama | Kullanıcının isteği + Onaylar'da onayı | Kullanıcı kararı (bu raporla başlatılmadı) |

## PLANNED — Not Implemented
| Feature | Target phase | Prerequisite | Risk and license notes |
|---|---|---|---|
| Skill terfi fazı; "Promote to workflow" | Ayrı onaylı faz | İnsan incelemesi + git commit + Release Gate | — |
| Python/ağ iş birimi | Ayrı karar | `future_worker_required` kayıtları | Yeni port/firewall → ayrı onay |
| Faz 1A ve sonrası | — | Ayrı açık talimat | — |

## EXPLICITLY EXCLUDED
| Feature or capability | Reason | Security / license / cost / policy rationale |
|---|---|---|
| Canlıda taslak oluşturma veya onay isteği (bu işlemde) | Talimat: yalnız yükleme ve salt-okunur doğrulama | Politika |
| Kill switch değişikliği | Yan etki yok; talimat: FALSE kalır | Politika |
| Olay için kod/sistem değişikliği | Talimat: yalnız prosedür içi gate | Politika |

## Test-mode proof
- 21:52 `MERGEN_TEST_MODE=1`. Log açıkça şunları yazdı:
  - "Güvenli test modu AÇIK"; DB yazımları (`CREATE TABLE`, `ALTER`, `INSERT`, `UPDATE schedules`) engellendi.
  - watchdog engellendi; vault yüklenmedi; HUD salt-okunur.
  - trader, scheduler, workspace, ops ve engage başlatılmadı.
- `/factory` ve `/api/skill-factory/{status,drafts,intake}` 200, bilinmeyen taslak 404. Araç kayıtlı (`risk=write`); test modunda matris kararı `blocked` (fail-closed).
- DB ve durum anlık görüntüsü yeniden başlatma öncesiyle **birebir aynı**. Taslak/kabul klasörü yok, logda hata yok.
- Süreç zinciri: node 3408 ← cmd 23660 ← npm 18672 ← powershell 24568 (izin listesi doğrulandı); kontrollü Ctrl+C ile kapandı; portlar boşaldı.

## Normal-mode proof
- Kapanış:
  - Ctrl+C öncesi konsolda yalnız izinli zincir vardı (23416 → 24088 → 25980 → 14916) ve kontrol eden kendi PowerShell sürecim.
  - Ctrl+C sonrası 14916 ve 24088 kapandı; 3000, 3100 ve 8012 boşaldı; node/python süreci kalmadı.
- Açılış: 21:53:12'de HUD ve link sunucusu aktif, Composio ve Google Workspace olağan biçimde bağlandı.
- Yeniden başlatma öncesine göre değişmeyenler: kill switch, trader ayarı, portföy, emirler (12), workflow'lar, `next_run`/`last_run`, onaylar 58, kanıtlar 309, audit 2009, commands 1494, messages 2736, schedulerRuns 1076.
- DB şeması aynı: 78 tablo, 35 indeks, hash `ef46926e284fbb12`. Yalnız `trade_state.hist` (kayan fiyat penceresi) ilerledi.
- 38 skill: 25 aktif, 13 pasif; skill tablosu hash'i `14a6fcc300fbb176` aynı.
- Faz 3: kapsam `["tools"]`, 0 aday, aday hash'i aynı.
- `workspace/skill-drafts` ve `workspace/skill-intake` yok (başlangıçla aynı).
- Tarayıcı (1280×720): Skill Factory sheet'i yalnız GET yaptı (`/factory?embed=1`, status, drafts, intake). Arapça `dir=rtl`, taşma yok.
- Konsoldaki tek hata, eski PWA servis çalışanı kaydı (`/sw.js`, tarayıcı bölmesi izin vermiyor; kod hatayı yakalıyor). Faz 4 ile ilgisi yok.

## Stability smoke
- 21:54:56–21:56:16 arası 80 sn, 10 sn arayla 9 ölçüm: approvals 58, factory onayları 0, proofs 309, audit 2009, commands 1494, messages 2736, trade_orders 12, schedulerRuns 1076, schedule hash `1e6d576b2e9e`, adaylar 0, `skill-factory` audit 0, taslak/kabul klasörü yok, kill switch false → **fark yok**.
- Açılış logunda yayın, yükleme, mesaj, OAuth, connector eylemi veya emir yok.

## Tests
- `npm run test:report` → 325/325 geçti, 0 başarısız (yeniden başlatmadan önce). Sağlık/yayın kapısı `ready`, engel yok.

## Secret scan
- Rapor commit'i öncesi `--staged`: 0 bulgu.

## License state
- Değişmedi (model kaydı 45 giriş, `enforcement: false`; factory şablonu iç kaynaklı).

## Risk
- Olay, prosedür betiğinde yol doğrulaması olmamasından kaynaklandı. Bu çalıştırmada açık yol gate'i ile kapatıldı; kalıcı betik/runbook değişikliği bu işlemin kapsamı dışında.
- Normal modda araç her çağrıda onay kuyruğuna düşer. Onaydan sonra yalnız taslak kökü yazılır.

## Approval requirements
- İlk gerçek taslak: kullanıcı isteği + Onaylar'da onay. Terfi, Python worker, paket/model indirme ve üçüncü taraf çalıştırma için ayrı açık onay gerekir.

## Known limitations
- `@composio/core` güncelleme uyarısı bilgi amaçlı; yükseltme yapılmadı (ayrı onay).
- Önceki konsol penceresi (PowerShell 23416, `-NoExit`) boş olarak açık kalabilir; zararsız.

## Rollback
- Kod: `git revert d33f121 d427105 ad0f214 26bb9b3 5d9dab5 06e9429 d488967`, ardından resmî yeniden başlatma. DB değişikliği yok.
- Veri: `backups/manual/2026-10-02-2044-pre-phase4-activation` (doğrulanmış).

## No-change guarantees
- Scheduler, workflows, cron, `next_run`/`last_run`, kill switch, guard, onay politikası, trader ve trade ayarları, emirler, portföy, OAuth, vault, connector ve Composio politikası, DB şeması, mevcut 38 skill, Faz 3 kapsamı ve adayları: değişmedi. Gerçek draft skill veya onay isteği oluşturulmadı.

## Next safe phase
- Dur. Faz 1A veya ilk gerçek draft-skill denemesi ayrı açık talimat ister.

## Correction (2026-10-04) — DB schema statement
- Bu rapor "DB şeması aynı: 78 tablo, 35 indeks" diyordu. İfade eksikti: 2026-10-04 baseline'ında 79 tablo var.
- Fazlalık, **boş** `policy_simulations` tablosudur (0 satır). Tablo Faz 4 koduna ait değildir; mevcut `services/core/policy-simulator.js` modülü ilk yüklendiğinde `CREATE TABLE IF NOT EXISTS` ile oluşturur.
- Neden eksik kaldı: şema anlık görüntüsü, normal mod doğrulamasındaki `GET /api/safety/matrix` çağrısından **önce** alınmıştı; 80 saniyelik gözlem de şemayı değil sayaçları karşılaştırıyordu.
- Kesin tetikleyici kanıtlanamadı: en olası neden o GET çağrısıdır, ancak Güvenlik Merkezi sayfasının açılması da modülü yükler.
- Veri veya üretim eylemi yoktur: tabloya satır yazılmadı, başka tablo veya kayıt değişmedi. Faz 4 migration'ı yoktur.
