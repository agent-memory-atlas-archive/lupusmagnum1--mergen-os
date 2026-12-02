# MERGEN OS — FEATURE STATUS REPORT · Faz 3 — Proactive Automation Candidate Engine

> Immutable tarihli rapor. Faz 3 yalnızca **öneri** üretir: workflow, schedule, skill, onay veya araç çalıştırma yok.
> Güncel durum: `docs/FEATURE-STATUS.md`.

## Report header
- **Timestamp:** 2026-10-02 17:25
- **Phase:** Faz 3 — Proactive Automation Candidate Engine (ilk sürüm: yalnız öneri)
- **Commit hashes:** `20419d8` feat(automation): add evidence-based candidate engine · Faz 3 commit 2 = bu raporun eklendiği commit (`git log -1 -- docs/PHASE-REPORTS/2026-10-02-phase-3-automation-candidates.md`)
- **Baseline and final system state:** 17:10 ve 17:25 anlık görüntüleri birebir aynı · Mergen PID 9928 (08:40'tan beri) · portlar 3000/3100 (9928), 8012
- **Kill switch:** false → false
- **Trader:** paper / enabled → paper / enabled (ayar özeti aynı)
- **Scheduler/workflow state:** 18 workflow, gecikmiş 0; tüm `next_run`/`last_run` değerleri birebir aynı
- **External action count:** 0

Sayaçlar başta ve sonda aynı: approvals 58 · proofs 309 · audit 2006 · commands 1488 · messages 2724 · schedulerRuns 1074 · trade_orders 10.
Canlı DB'de `automation_candidates` tablosu **yok** (yeniden başlatmada oluşur); gözlem kapsamları **boş**.

## ACTIVE — Production Ready
| Feature | Evidence / test | Risk level | Approval requirement | Known limitations |
|---|---|---|---|---|
| — | Faz 3 kodu commit edildi ama çalışan Mergen'e yeniden başlatmadan sonra yüklenir | — | Yeniden başlatma kullanıcı onayı ister | Bkz. Sandbox satırı |

## ACTIVE — Sandbox / Local Only
| Feature | Allowed scope | Prohibited scope | Promotion criteria |
|---|---|---|---|
| Automation Candidate Engine (`services/automation/candidate-engine.js`) | Opt-in kapsamlarda salt-okunur analiz; yerel `automation_candidates` tablosuna öneri yazma; geri alınabilir dismiss/restore; denetim kaydı | Workflow/schedule/skill oluşturma, `next_run` değişikliği, araç/workflow çalıştırma, onay kuyruğuna yazma, `messages` okuma, ham argüman/komut saklama, dış/para eylemi önerme | Faz 4 (Skill Factory) + açık kullanıcı onayı ile draft-only terfi tasarımı |
| HUD Automation Candidates görünümü (`/automation`, sağ kenar tepsisi OPERATE) | Liste, ayrıntı, kanıt, risk, tetik önerisi, süre dolumu, dismiss/restore | Promote (devre dışı: "Phase 4 required"), workflow/eylem başlatma | Yeniden başlatma sonrası etkin; o zamana kadar tepsi girişi devre dışı ve açıklamalı |

## IN PROGRESS
| Feature | Completed work | Remaining work | Blocker / dependency |
|---|---|---|---|
| Faz 3 canlı etkinleştirme | Kod, testler, belgeler | Mergen'in yeniden başlatılması; kullanıcının gözlem kapsamı seçmesi | Yeniden başlatma ve kapsam seçimi kullanıcı kararı |

## PLANNED — Not Implemented
| Feature | Target phase | Prerequisite | Risk and license notes |
|---|---|---|---|
| "Promote to workflow" (draft-only, onaylı) | Faz 4 | Skill Factory yaşam döngüsü | Mevcut onay kuyruğu ve politika üzerinden |
| Mergen Voice 12 dil | Faz 1 | edge-tts kararı, Chatterbox indirme onayı, GPU kira onayı | — |
| Image Edit Studio, Belge, Masaüstü | Faz 2 / 5A / 5B | Bkz. FEATURE-STATUS | — |

## EXPLICITLY EXCLUDED
| Feature or capability | Reason | Security / license / cost / policy rationale |
|---|---|---|
| Otomatik workflow/schedule/skill oluşturma | İlk sürüm yalnız öneri | Politika |
| Dış/para araçları için otomasyon aksiyonu | Varsayılan kapalı | Güvenlik (approval_required + automation_blocked) |
| `messages` içeriği analizi | Gizlilik | Politika |
| Yeni aday için tarayıcı bildirimi | Gürültü / gizlilik | Politika |

## Changes this phase
- **Commit 1 (`20419d8`):** `services/automation/candidate-engine.js`, `services/hud/routes-automation.js`, `services/hud-server.js` (`ROUTE_MODULES` + `automation`, CRLF korundu), `tests/automation-candidates.test.js`, `docs/IMPLEMENTATION-STATUS.md`.
- **Commit 2:** `apps/hud/automation.html`, `apps/hud/index.html` (tepsi girişi + `t-auto` ikonu), `apps/hud/assets/hud-vnext.js` (motor yoksa girişi devre dışı bırakan kontrol), `apps/hud/assets/hud-vnext.css`, `apps/hud/assets/hud-i18n.js` (59 satır + 4 kalıp, 12 dil), `services/automation/candidate-engine.js` (düzeltme: serbest metin argüman değerleri artık `<text>`), `tests/hud-automation.test.js`, `tests/hud-vnext.test.js` ve `tests/hud-density-nav.test.js` (18 giriş), bu rapor, `docs/FEATURE-STATUS.md`, `docs/IMPLEMENTATION-STATUS.md`.

### DB migration ve geri alma
- `CREATE TABLE IF NOT EXISTS automation_candidates (…)` + `automation_candidates_status` indeksi; mevcut kurala göre modül ilk yüklendiğinde (yeniden başlatmada) oluşur. Canlı DB'de migration çalıştırılmadı.
- Durum `CHECK (status IN ('new','dismissed','promoted','expired'))`; tarama tek işlem (BEGIN/COMMIT, hata → ROLLBACK; testte zorlanmış hata ile doğrulandı).
- Geri alma: `git revert <commit 2> 20419d8`. Tablo kalırsa zararsızdır (hiçbir modül okumaz). Kaldırma `DROP TABLE IF EXISTS automation_candidates` veri silme sayılır → ayrı açık onay.

### Aday şeması
`id` (desen imzasının SHA-256 öneki; yeniden taramada çoğalmaz) · `kind` (repeated-tool / tool-sequence / repeated-command / repeated-skill) · `scope` · `title` · `pattern` (maskeli) · `evidence` (yalnız `tablo:id`) · `repetition_count` · `distinct_days` · `distinct_sessions` · `first_seen` · `last_seen` · `est_minutes_month` (tahmin) · `risk` · `proposed_trigger` (günlük HH:MM veya kullanıcı tanımlı) · `proposed_actions` · `permissions` · `approval_required` · `automation_blocked` · `rollback_plan` · `expires_at` (+30 gün) · `status` · `created_at` · `updated_at` · `dismissed_at`.

### Kapsam politikası
- Mevcut Shadow gözlemcisinin opt-in kapsamları (`tools`, `workflows`, `skills`); varsayılan boş = analiz kapalı. Değiştirmek Skills sayfasında açık onay başlığı ister; motor kapsamı kendisi açmaz.
- `tools`: `proofs` (yalnız elle: `workflow` ve `crew:*` kaynakları hariç, gölge kayıt hariç). `workflows`: yalnız `hud` kanalı komutları (maskeli şablon). `skills`: `skill_runs` (hud kanalı). `schedules` yalnız tekrar bastırma için okunur.
- `messages` tablosu hiçbir koşulda okunmaz. Motor kendi denetim/araç kayıtlarını dışlar.

### Maskeleme politikası
- Mevcut gizli değer temizleyici + e-posta, URL, Windows/POSIX yolu, UUID/uzun onaltılık kimlik, tarih, saat ve sayılar maskelenir; metin küçük harfe ve 120 karaktere indirilir.
- Argümanlar yalnız imza olarak: hassas anahtar adlarının (parola, token, anahtar, oturum, çerez, kart, hesap…) değeri `[REDACTED]`; yalnız tek kelimelik enum benzeri değerler tutulur, serbest metin `<text>`.
- Ham komut/argüman/mesaj içeriği saklanmaz; kanıt yalnız kayıt kimliğidir.

### Risk sınıflandırması
- Risk mevcut araç kaydından (`read/internal/write/external/money`); bilinmeyen veya komut kümesi `unclassified`.
- `write` / `unclassified` → `approval_required`. `external` / `money` → `approval_required` + `automation_blocked`, önerilen eylem listesi boş.
- Eşikler: ≥5 tekrar ve (≥3 ayrı gün veya ≥3 oturum); oturum aralığı 30 dk; günlük tetik ≥4 günde ±30 dk.

### Tekrar bastırma
- Mevcut workflow'un adı/istemi aday şablonunun anlamlı kelimelerinin ≥%70'ini içeriyorsa veya istem adayın tüm araçlarını anıyorsa aday üretilmez (sayı raporlanır).
- Kararlı kimlik nedeniyle yeniden tarama aynı adayı günceller; kullanıcının dismiss kararı korunur; süresi dolmuş aday yeni kanıtla yeniden açılır.

### UI davranışı
- Gömülü sayfa: "Proposal only — no workflow created" bandı; kapsam / kill switch / son analiz çipleri; New/Dismissed/Expired/All filtresi; kart başına başlık, risk ve durum rozeti, maskeli desen, tekrar, tahmini tasarruf, tetik önerisi, süre, ayrıntılar (kanıt, ilk/son görülme, oturum, eylemler, izinler, onay, geri alma).
- Boş durum: "No eligible automation patterns observed yet." Motor yoksa: "The candidate engine activates after the next Mergen restart."
- "Promote to workflow" devre dışı + "Phase 4 required — no workflow is created." Promote ucu yok.
- Kill switch açıkken "Analyze now" devre dışı; sunucu da 423 ile reddeder; dismiss/restore reddedilir.
- Tepsi girişi: çalışan Mergen'de motor yüklenene kadar devre dışı, açıklamalı; tıklama sayfa açmaz, bilgi mesajı gösterir.

## Tests
- `tests/automation-candidates.test.js` (14), `tests/hud-automation.test.js` (3), güncellenen tepsi testleri; tam paket `npm run test:report` yeşil (sayı commit mesajında ve final raporda).
- Tarayıcı: canlı HUD'da tepsi girişi devre dışı (1440×900). Tek kullanımlık yerel doğrulama sunucusunda (127.0.0.1:3477, geçici DB, sentetik kayıtlar; Mergen değil, iş sonunda kapatıldı): boş durum, analiz, 7 aday, ayrıntı, dismiss/restore, Arapça RTL, 375/720/1280/1440 genişlik, gömülü ve bağımsız sayfa — yatay taşma yok.

## Secret scan
- Commit öncesi `--staged`: 0 bulgu (ilk denemede test dosyasındaki sahte token örnekleri yakalandı; tarayıcının izinli test biçimine çevrildi). Depo taraması: 0 bulgu.

## License state
- Değişmedi (45 giriş; yeni bağımlılık yok).

## Risk
- Yanlış pozitif öneriler: eşik + dismiss + 30 gün süre ile sınırlı; hiçbir öneri kendiliğinden eylem üretmez.
- Komut şablonları kullanıcı ifadelerinin maskeli halini içerir (yalnız yerel DB).

## Approval requirements
- Mergen'in yeniden başlatılması (Faz 3'ü canlıya alır), gözlem kapsamı seçimi (Skills sayfası onay başlığı), Faz 4 terfi tasarımı, tablo kaldırma: her biri ayrı açık onay.

## Known limitations
- Çalışan Mergen'de Faz 3 yeniden başlatmaya kadar etkin değil.
- Tahmini süre kazancı sezgiseldir (risk sınıfı başına dakika).
- Komut kümelemesi kelime benzerliğine dayanır; anlamsal eşleştirme yok.

## Rollback
- `git revert <commit 2> 20419d8` (yeniden başlatma gerekmez; çalışan süreç bu kodu henüz yüklemedi).

## No-change guarantees
- Scheduler, workflows (`next_run` dahil), trade, kill switch, guard, onay politikası, connectors, OAuth, LLM, external actions: değişmedi.
- Mevcut `shadow-observer` ve `automation-opportunity-miner` davranışı değişmedi.

## Next safe phase
- Önerilen: Faz 3'ün canlıya alınması için **kullanıcı onaylı yeniden başlatma** ve isteğe bağlı kapsam seçimi; ardından **Faz 1A — TTS temeli** (edge-tts kararı A/B/C ile birlikte). Faz 4, Faz 3 adaylarının gerçek veriyle bir süre gözlenmesinden sonra daha anlamlıdır.
