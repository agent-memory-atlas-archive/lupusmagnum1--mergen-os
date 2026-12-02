# MERGEN OS — FEATURE STATUS REPORT · Faz 3 canlıya alma

> Immutable tarihli rapor. Faz 3 kodu (`20419d8`, `a325a27`) kontrollü yeniden başlatma ile canlıya alındı ve yalnız
> `tools` gözlem kapsamı açıldı. **Aday analizi elle tetiklenmedi.** Önceki rapor: `2026-10-02-phase-3-automation-candidates.md`.

## Report header
- **Timestamp:** 2026-10-02 17:51
- **Phase:** Faz 3 — canlıya alma (activation)
- **Commit hashes:** `90a2613` · `220e6f2` · `16c881e` · `20419d8` · `a325a27` (çalışan kod) · bu rapor ayrı belge commit'i
- **Baseline and final system state:** öncesi PID 9928 (08:40) → sonrası PID 14916 (17:48:45); portlar 3000/3100 (14916); workspace-mcp 8012 Mergen tarafından yeniden başlatıldı (PID 8584)
- **Kill switch:** false → false (yeniden başlatma boyunca korundu)
- **Trader:** paper / enabled → paper / enabled (ayar özeti aynı)
- **Scheduler/workflow state:** 18 workflow; tüm `next_run`/`last_run` değerleri birebir aynı; gecikmiş 0
- **External action count:** 0

Sayaçlar (öncesi → sonrası, 80 sn kararlılık dahil): approvals 58 → 58 · proofs 309 → 309 · commands 1488 → 1488 · messages 2724 → 2724 · schedulerRuns 1074 → 1074 · trade_orders 10 → 10 · audit 2006 → 2007 (tek yeni kayıt: kapsam ayarı).

### Yeniden başlatma (runbook §1)
1. `node scripts/db-backup.js pre-phase3-activation` → bütünlük `ok`.
2. `npm run test:report` → 299/299.
3. HUD Geliştirici & Ops yayın kapısı: `ready`, engel yok.
4. Mergen kendi konsolunda Ctrl+C ile durduruldu (konsolda başka süreç olmadığı önce doğrulandı) → 0,5 sn'de temiz çıkış.
5. Test modu denemesi: `[TEST-MODE]` satırları görüldü (DB yazımı, watchdog, kasa engelli; HUD salt-okunur), yeni uç `200`; Ctrl+C ile kapatıldı.
6. Normal mod: `npm start` (görünür pencere). Açılış normal: Gemini politikası değişmedi (fallback kapalı), kasa yüklendi, Composio aynı 15 araçla hazır.

### Migrasyon kanıtı
- Tablolar 77 → 78 (`automation_candidates`), indeksler 33 → 35 (`automation_candidates_status` + metin birincil anahtar için SQLite iç indeksi). Başka şema değişikliği yok.
- Tablo, motor modülünün ilk yüklenmesinde oluştu (tembel yükleme; ilk durum isteği).
- Mevcut kayıtlar değişmedi. Bağlayıcı etkin/seviye durumu aynı; Composio servislerinin `last_sync` zamanı her açılışta olduğu gibi güncellendi.

### Kapsam ve denetim kanıtı
- Resmi uç (`POST /api/skills/shadow/scopes`, yalnız yerel oturum): onay başlığı olmadan `428` (onay ister); `x-mergen-confirm: SHADOW_SCOPES` ile `200`.
- Kalıcı değer: `["tools"]` (workflows ve skills kapalı). Denetim: #2007 `user · shadow:scopes · ["tools"]`.
- Aday satırı 0; `automation:*` denetim kaydı 0 (tarama, dismiss, restore, promote çağrılmadı).

## ACTIVE — Production Ready
| Feature | Evidence / test | Risk level | Approval requirement | Known limitations |
|---|---|---|---|---|
| — | Faz 3 bilerek "Sandbox / Local Only" olarak tutuluyor | — | — | — |

## ACTIVE — Sandbox / Local Only
| Feature | Allowed scope | Prohibited scope | Promotion criteria |
|---|---|---|---|
| Automation Candidate Engine (canlı) | Kapsam: yalnız `tools`; kullanıcı "Analyze now" ile yerel öneri üretir | workflows/skills kapsamı, `messages`, otomatik workflow/schedule/skill, dış/para otomasyonu | Faz 4 ile draft-only terfi tasarımı + onay |
| HUD Automation Candidates (canlı) | Liste, ayrıntı, dismiss/restore | Promote (Faz 4) | — |

## IN PROGRESS
| Feature | Completed work | Remaining work | Blocker / dependency |
|---|---|---|---|
| Faz 4 Skill Factory v2 | Salt-okunur uygulama planı | Uygulama | Yeni açık talimat |

## PLANNED — Not Implemented
| Feature | Target phase | Prerequisite | Risk and license notes |
|---|---|---|---|
| Skill Factory v2 | Faz 4 | Plan onayı | Bkz. FEATURE-STATUS |
| Faz 1A, 2, 5A, 5B | — | Bkz. FEATURE-STATUS | — |

## EXPLICITLY EXCLUDED
| Feature or capability | Reason | Security / license / cost / policy rationale |
|---|---|---|
| Analizin bu adımda elle tetiklenmesi | Kullanıcı direktifi | Politika |
| workflows / skills gözlem kapsamı | Kullanıcı direktifi | Politika |

## Changes this phase
- Kod değişikliği yok. Yalnız çalışma zamanı: yeniden başlatma, tablo/indeks oluşumu, `shadowScopes = ["tools"]`.
- Belgeler: bu rapor, `docs/FEATURE-STATUS.md`.

## Tests
- Yeniden başlatma öncesi `npm run test:report` 299/299. HUD smoke (1280×720, Arapça RTL): menü etkin, sayfa açılıyor, kapsam çipleri doğru, boş durum ve "Proposal only — no workflow created" görünür, yatay taşma yok, sayfa yüklemesinden beri başarısız kaynak yok, POST gönderilmedi.

## Secret scan
- Belge commit'i öncesi `--staged` ve `--repo` (commit mesajında).

## License state
- Değişmedi.

## Risk
- Kapsam açık olduğu için kullanıcı "Analyze now" dediğinde `tools` kayıtlarından öneri üretilecek; öneri hiçbir eylem başlatmaz.

## Approval requirements
- workflows/skills kapsamı, Faz 4 uygulaması, tablo kaldırma: ayrı açık onay.

## Known limitations
- Promote kontrolü aday kartında görünür; aday olmadığından canlıda henüz görünmüyor (yerel doğrulama sunucusunda doğrulandı).

## Rollback
- Kod: `git revert a325a27 20419d8` ve ardından runbook'a göre yeniden başlatma.
- Kapsam: Skills sayfasından kapsamı kaldırmak (`[]`, onaysız izinli).
- Veritabanı: tablo zararsız kalabilir; `DROP TABLE IF EXISTS automation_candidates` veri silme sayılır → ayrı onay. Yedek: `backups/` altında `pre-phase3-activation`.

## No-change guarantees
- Scheduler, workflows (`next_run`/`last_run`), trade, kill switch, guard, onay politikası, connectors, OAuth, LLM, external actions: değişmedi.

## Next safe phase
- Faz 4 Skill Factory v2 uygulaması (plan hazır; yeni açık talimat bekleniyor).
