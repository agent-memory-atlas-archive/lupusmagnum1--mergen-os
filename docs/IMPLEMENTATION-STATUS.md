# Mergen OS — Uygulama Durumu

> Her oturum ve faz sonunda güncellenir. Secret, token, alan adı, e-posta veya kişisel veri içermez.
> Kalıcı kurallar: `CLAUDE.md`. Özellik ve operasyon rehberi: `docs/FEATURES-AND-OPERATIONS.md`.

## Genel durum

| Alan | Durum |
|---|---|
| Çalışan Mergen süreci | Eski kodla çalışıyor (yeniden başlatma kullanıcı onayı bekliyor). Bu nedenle canlı DB migration'ı yapılmıyor. |
| Test | `npm test` |
| DB yedekleri | `backups/manual/<zaman>-<etiket>/` (Git dışı) |
| Tailscale | Funnel kapalı; HUD yalnızca tailnet Serve (8443) |

## Master direktif öncesi tamamlananlar (2026-10-01 / 10-02)

| Commit | Özet |
|---|---|
| `ef2cf51` | Baseline (Paket A, R1/R2, Core Safe Mode) |
| `55f7068` | Doğrulamalı DB yedek betiği |
| `e8c6a74` | F1: güvenli uzak HUD (oturum, CSRF, limit, zaman aşımı) |
| `e50ba5b` | F2: bağlantı katmanı (Google yerel MCP, Composio N/G/S), fail-closed araç eşleme |
| `2d56873` | F3: Gelir & Operasyon panosu, Yerel LLM sayfası |
| `56ed8c3` | F4: kontrollü uzun video hattı + provenance |
| `ac2cb48` | F5: sosyal taslaklar |
| `d8899c6` | F6: kontrollü PC Use |
| `8aaea46` | F7: test modu kabul testi, belgeler |
| `28b2e13` | Risk giderme: tüm canlı alt süreçlerde ortam izolasyonu; 60 kopya workflow devre dışı (DB, silinmedi) |

## Direktif fazlarına göre eşleme (mevcut ↔ eksik)

| Faz | Zaten var (yeniden yazılmayacak) | Eksik (eklenecek) |
|---|---|---|
| 0 Baseline | Baseline commit, `.gitignore`, Funnel kapatıldı, workflow riski giderildi | — (bu commit ile CLAUDE.md + status) |
| 1 Safe Core | **Tamamlandı (Faz 1 commit).** Modül durum sözlüğü, oturum, test modu, kill switch, injection firewall (guard'a bağlı), secret scanner, policy simulator, config drift, proof pack, retention temeli, yedek kataloğu | — |
| 2 Contextual Mind | **Tamamlandı.** `services/core/contextual-mind/*`, ajan entegrasyonu, HUD /mind | — |
| 3 Daily Operator | **Tamamlandı.** `services/operator/*`, HUD /operator, LLM'e bütçe kontrolü | — |
| 4 Integrations | **Tamamlandı.** F2 + Faz 3 bağlayıcı denetimi + açık veri yolu ve sağlık alanları | — (gerçek OAuth kullanıcı onayı bekler) |
| 5 Creator & Revenue | **Tamamlandı.** Longform hattı + kalite kapısı, repurposer, radar, gelir atfı, teklif taslağı, paper trading analisti, araştırma manifesti; gelir confirmed/pending/estimated | — |
| 6 Dev & Ops | **Tamamlandı.** `services/devops/*` (repo-guardian, release-gate, runbooks, diagnostics), `runbooks/*.md`, HUD /devops, `npm run test:report` | Skill Release Gate → Faz 7 (skill manifestlerine bağlı) |
| 7 Skill platformu | **Tamamlandı.** `services/skills/*` (manifest, registry, trust-ledger, shadow-observer, compiler, release-gate), `skills/` altında 25 aktif + 9 pasif skill, HUD /skills; PC Use mevcut F6 modülü (`services/pcuse.js`) | — |
| 8 Privacy/productization | **Tamamlandı.** `services/privacy/*` (workspaces, entitlements, packager, offline-survival, data-policy), 4 pasif skill, HUD /privacy | — (gerçek lisans/ödeme bağlanmaz) |
| 9 Dokümantasyon | **Tamamlandı.** 8 yeni belge + FEATURES-AND-OPERATIONS güncellemesi, belge sertleştirme testleri, namespace bulut sınırı | — |

## Kullanıcıdan beklenen manuel işlemler / ayrı onaylar

1. Mergen'i yeniden başlatmak (önce test modu, sonra normal). Komutlar `docs/FEATURES-AND-OPERATIONS.md` içinde.
2. User ortamındaki eski `MERGEN_HOME=…\test-install` değerini kaldırmak (sistem ayarı; kullanıcı yapar).
3. Eksik paketler (`web-push`, `@slack/bolt`) ve `imap-simple` sürüm düşüşü: paket kurulumu ayrı onay ister. `imap-simple` yalnızca bağlı olmayan `inbox-zero.js` tarafından kullanılıyor.
4. Lisans anahtarının eski bir commit'te bulunması: Git geçmişini yeniden yazmak geri döndürülemez; ayrı onay ister. Remote yok.
5. Gerçek OAuth/hesap bağlantıları: kontrol listesi `docs/FEATURES-AND-OPERATIONS.md` içinde.

## Restart gerektiren, uygulanmamış işler

Baseline'dan bu yana kod değişikliklerinin tamamı (çalışan süreç eski kodla çalışıyor).

## Oturum günlüğü

### 2026-10-02 — Master direktif Faz 0
- Salt-okunur envanter: Git temiz; Mergen çalışıyor; CLAUDE.md yoktu; eski skill kaydı bağlı değil.
- Eklenen: `CLAUDE.md`, `docs/IMPLEMENTATION-STATUS.md`.
- Test: `npm test` (değişiklik yalnızca doküman).
- Sonraki adım (o anda): Faz 1.

### 2026-10-02 — Faz 1 Safe Core
- Eklenen dosyalar (gerekçe: her biri mevcut guard/ops/safety'nin yanına küçük, tek amaçlı eklenti; ikinci sistem yok):
  - `services/core/secret-scanner.js`: metin/dosya/repo/staged tarama + redaksiyon; değer saklamaz.
  - `services/core/injection-firewall.js`: guard.wrapUntrusted'e bağlı genişletilmiş sinyaller + clean/suspicious/quarantine kararı.
  - `services/core/policy-simulator.js`: aracı çalıştırmadan karar yolu ve tüm araçların karar matrisi.
  - `services/core/config-drift.js`: güvenli yapılandırmadan sapmalar (salt-okunur, değer göstermez).
  - `services/core/proof-pack.js`: redakte, SHA-256 doğrulamalı kanıt paketleri (`data/proofs`).
  - `services/core/retention.js`: saklama politikaları, salt-okunur plan, dosyalar için karantina-önce-silme (onaylı).
  - `services/core/backup-catalog.js`: manuel/otomatik yedek metadata ve hash doğrulaması.
  - `services/core/security-findings.js`: bulgu kaydı (değer yok).
  - `services/hud/routes-safety.js`, `apps/hud/safety.html` (Güvenlik Merkezi), `scripts/secret-scan.js` (CLI).
- Değişen: `guard.js` (firewall + injection örneği redakte), `tools.js` (policy_simulate, config_drift_check, proof_pack_create, retention_plan, retention_quarantine_files[onaylı, LLM'e kapalı]), `hud-server.js`, `app.js`, `index.html` (menü düğmesi).
- Yeni tablolar (yeniden başlatmada oluşur): `security_findings`, `policy_simulations`, `proof_packs`, `retention_jobs`.
- Test: `npm test` 54/54. `node scripts/secret-scan.js --repo`: 0 bulgu (eski test dosyasındaki sahte değer çalışma anında üretilecek şekilde düzeltildi).
- Bulunan/düzeltilen: config-drift '/backups/' biçimini tanımıyordu; injection örnekleri ham (secret içerebilir) kaydediliyordu.
- Test edilemeyen: canlı HUD'de sayfa (yeniden başlatma gerekli).
- Sonraki adım (o anda): Faz 2.

### 2026-10-02 — Faz 2 Contextual Mind
- Eklenen: `services/core/contextual-mind/` (index, sqlite-context-store [SQLite + test modu bellek içi], context-gateway, memory-policy, memory-redaction, memory-quarantine, memory-trust, memory-retriever, context-assembler, memory-extractor, adapters/graphiti + mem0 [yalnızca arayüz, fail-closed], README), `services/hud/routes-mind.js`, `apps/hud/mind.html`.
  Gerekçe: mevcut `memories` tablosu ve araçlar yeniden yazılmadı; eski tablo salt-okunur aday olarak getiriliyor, yeni yazımlar tek kapıdan (gateway) geçiyor.
- Değişen: `agent.js` (bütçeli bağlam + açık "hatırla" kaydı; zihin yoksa eski davranış), `tools.js` (memory_save/search zihinden; context_forget/correct[onaylı]/debug, purge 2 adım [LLM'e kapalı]), `guard.js` (karantina için redakte alıntı; context_forget dış içerik sonrası onaya yükselir), `app.js`, `hud-server.js`, `index.html`.
- Yeni tablolar (yeniden başlatmada): context_workspaces, context_memories, context_events, context_sources, context_provenance, context_quarantine, context_retention, context_trust, context_retrieval_log, context_corrections, context_entities, context_relations.
- Test: `npm test` 64/64 (Faz 2: 10 test — şema, secret engeli, karantina, supersede/onay önceliği, asOf, derleyici metadata/hassasiyet/bütçe, unut/2 adımlı silme, saklama, adapter fail-closed, ajan entegrasyonu).
- Bulunan/düzeltilen: Türkçe harfler JS  ile eşleşmiyordu (parola ve hassasiyet kalıpları); getirme Türkçe ekleri kaçırıyordu (önek eşleşmesi eklendi).
- Bilinen sınırlama: çıkarım kural tabanlı (LLM kullanılmıyor); entity/relation tabloları şimdilik boş (graf çıkarımı yok).
- Sonraki adım (o anda): Faz 3.

### 2026-10-02 — Faz 3 Daily Operator ve dayanıklılık
- Eklenen `services/operator/`: workflow-health, recovery-brain (salt-okunur; port kontrolü Node net ile, komut çalıştırmaz; Git yalnızca okuma), briefing (LLM'siz, veri yoksa "veri bağlı değil"), connector-auditor, cost-guard, approval-explainer, canary (sentetik; LLM/araç çağrısı 0), failure-rehearsal (6 senaryo; gerçek etki 0). HUD: `routes-operator.js`, `operator.html`; `/api/approvals/:id/explain`. Knowledge Quarantine = Faz 2 karantinası; Retention panosu = Faz 1 retention + zihin saklaması (birleşik uç).
- Değişen: `llm.js` (cost guard: bütçe yoksa davranış aynı; %100'de fail-closed), `tools.js` (6 salt-okunur operatör aracı), `hud-server.js`, `index.html`.
- Yeni tablolar: workflow_health, recovery_findings, briefings, connector_audits, cost_budgets, canary_runs, failure_rehearsals.
- Test: `npm test` 72/72.
- Bulunan/düzeltilen: maliyet provası modül içi fonksiyonu sınamıyordu (check saf parametreli yapıldı).
- Canlı doğrulama: 60 kopya workflow devre dışı bırakıldıktan sonra yeni çalışma kaydı yok.
- Sonraki adım (o anda): Faz 4.

### 2026-10-02 — Faz 4 Integrations Foundation
- F2 (6 servis, fail-closed eşleme, HUD, test/kes/iptal) ve Faz 3 bağlayıcı izin denetimi mevcut. Eksik kalan: her servis için açık **veri yolu** ve **sağlık** alanı eklendi (`integrations.js`, `integrations.html`).
- Test: `tests/f2-integrations.test.js` 9/9.
- Sonraki adım (o anda): Faz 5.

### 2026-10-02 — Faz 5 Creator & Revenue OS
- Eklenen `services/creator/`: quality-gate (kaynak/lisans/doğruluk/ton/format/clickbait; pass/review/block), repurposer (deterministik türev taslaklar; `content_derivatives`), opportunity-radar (yerel veri), revenue-attribution (confirmed/pending/estimated; tıklama payı dağıtımı TAHMİN etiketli), offer-builder (draft-only; fiyat yalnızca öneri aralığı), paper-trading-analyst (salt-okunur; trader/emir/ağ yok; `paper_trades` yalnızca analiz kaydı), research (kaynak manifesti; veri çekmez, kaynak uydurmaz; `workspace/research`). HUD: `routes-creator.js`, `creator.html`.
- Değişen: `longform-pipeline.js` (render onayından önce kalite kapısı; block ise engel), `ops-dashboard.js` + `operations.html` (gelir kovaları confirmed/pending/estimated), `tools.js` (7 araç), `hud-server.js`, `index.html`, `CLAUDE.md` (kabuk kaçış notu).
- Yeni tablolar: content_derivatives, paper_trades, research_runs.
- Test: `npm test` 80/80.
- Sonraki adım (o anda): Faz 6.

### 2026-10-02 — Faz 6 Developer & Ops Copilot
- DB yedeği: `pre-dir-f6`.
- Eklenen `services/devops/`: repo-guardian (Git salt-okunur, staged/repo gizli değer taraması, bağımlılık semver + lockfile kayması, büyük izlenen dosyalar, son doğrulanmış yedek, son test raporu; `actionsTaken: 0`; `npm audit` çalıştırılmaz), release-gate (ready/not-ready; engelleyici: testler, gizli değer, yedek, yüksek drift; uyarı: commit edilmemiş, bağımlılık, büyük dosya, yeniden başlatma), runbooks (yerleşik `runbooks/*.md` + kullanıcı `workspace/runbooks`; adımlar yalnızca gösterilir; `runbooks` tablosu), diagnostics (PATH/dosya varlık kontrolü; yalnızca `git --version` çalışır).
- Yerleşik runbook'lar: restart-safely, restore-db-from-backup, tailscale-funnel-off, revoke-integration, workflow-duplicates, secret-leak-response.
- HUD: `routes-devops.js` (tümü GET; repo/release/diagnostics yalnızca yerel oturum), `devops.html`, ana ekranda DEVOPS düğmesi. Araçlar: repo_guardian, release_readiness, runbook_list (risk: read). `scripts/test-report.js` + `npm run test:report` → `data/reports/tests-latest.json`.
- Skill Release Gate (manifest lint → policy → injection → dry-run → bütçe → canary → onay) skill manifest standardına bağlı olduğundan Faz 7'de uygulanacak.
- Test: `tests/d6-devops.test.js` 9/9; `npm run test:report` 89/89. Staged secret scan: 0.
- Sonraki adım (o anda): Faz 7.

### 2026-10-02 — Faz 7 Skill platformu, otomasyon ve kontrollü PC Use
- DB yedeği: `pre-dir-f7`.
- Gerekçe: eski `services/skill-registry.js` / `skill-generator.js` bağlı değil (generator LLM kodunu dosyaya yazar). Bunlar bağlanmadı; yeni platform mevcut araç kaydını (`core/tools.js`), onay kuyruğunu (`agent.requestApproval`) ve `ops` shadow/trust yapısını genişletir.
- Eklenen `services/skills/`: manifest (şema + tutarlılık: write+ ⇒ onay, active ⇒ read/internal, yasak araç listesi, policy: network/cloudLLM=false, fsWrite yalnız izinli yerel çıktı), registry (yükleme, fail-closed bilinmeyen skill, mod kapısı, zaman aşımı, yalnız izinli read/internal araç, onay → `skill_run_approved`, `skills`/`skill_runs` tabloları, onay kararlarını Trust Ledger'a işler), trust-ledger (`trust_ledger`: success/failure/correction/rollback/approval/blocked, süre, maliyet, hassasiyet; not redakte), shadow-observer (kapsam seçilmezse gözlem yok; yalnız öneri, `ops_state.shadowScopes`), compiler (yalnız `workspace/skill-drafts`, varsayılan disabled, çalışmayan handler), release-gate (lint → policy (statik kaynak analizi) → injection → dry-run → bütçe → canary planı → onay → release; deploy yok, mod değişmez).
- `skills/`: 25 aktif (proof-mode … runbook-library) + 9 pasif (finance-document-analyst, lead-follow-up-analyst, attention-firewall, meeting-to-action, offer-builder, skills-compiler, automation-opportunity-miner, digital-twin-sandbox, controlled-pc-use). Hepsi mevcut modüllere ince sarmalayıcı; dış etkili skill yok. Pasif skill en fazla draft-only olur ve bunun için Release Gate gerekir. controlled-pc-use risk=write, onay gerekir, testte block; mevcut PC Use izin listesini (proje kökü okuma, onaylı düzenleme, yalnız loopback tarayıcı, yerel ekran görüntüsü, iki onaylı silme, kill switch) kullanır.
- HUD: `routes-skills.js` (POST'lar yalnız yerel; mod yükseltme `SKILL_MODE_CHANGE`, yayın `SKILL_RELEASE`, gözlem kapsamı `SHADOW_SCOPES` onay başlığı), `skills.html`, ana ekranda SKILLS düğmesi. Araçlar: skill_list (read), skill_run (internal), skill_run_approved (write → her zaman onay kuyruğu), skill_suggestions (read). `app.js`: registry onay kuyruğuna bağlanır.
- Yeni tablolar: skills, skill_runs, trust_ledger (yeniden başlatmada oluşur).
- Test: `tests/d7-skill-platform.test.js` 13/13; her skill için `tests/<skill>.test.js` (ortak `tests/helpers/skill-contract.js`); `npm run test:report` 170/170.
- Sonraki adım (o anda): Faz 8.

### 2026-10-02 — Faz 8 Privacy, offline ve productization foundation
- DB yedeği: `pre-dir-f8`.
- Eklenen `services/privacy/`: workspaces (`workspace_namespaces`: personal, demo (bulut bağlamı kapalı), customer-<ad>; `context_workspaces` ile eşleşir; namespace başına yerel çıktı yolu; izolasyon raporu), entitlements (`capability_entitlements`: Free/Local, Creator, Developer, Research, Sales, Finance; lisans/ödeme bağlı değil, `enforced=false`), packager (yalnız `data/skill-packages`; dosya başına SHA-256, kurcalama tespiti, paket öncesi secret taraması; yükleme yok), offline-survival (mevcut `ops.offline`/`checkNet` üzerine; yerel yetenek bildirimi, ertelenen bulut işleri `ops_state.offlineDeferred` içinde redakte ve `autoRun=false`; sahte başarı yok), data-policy (veri sınıfı başına export/forget/retention/bulut kuralı; yerel redakte export: tombstone ve secret hariç, hassas varsayılan hariç).
- Değişen: `core/agent.js` çevrimdışı dalı mevcut mesajı korur, ek olarak isteği erteleme listesine yazar. `tools.js`: privacy_status, entitlement_check (read). `hud-server.js` ROUTE_MODULES + `routes-privacy.js` (POST yalnız yerel; namespace değişimi `WORKSPACE_CHANGE`, export `LOCAL_EXPORT` onay başlığı), `privacy.html`, ana ekranda PRIVACY düğmesi.
- Skill'ler: offline-survival-mode, skill-marketplace-packager, workspace-isolation, entitlement-manager (pasif). Toplam: 25 aktif + 13 pasif.
- Not: aktif namespace değişimi, Contextual Mind için yeniden başlatmadan sonra geçerli olur (canlı süreç değiştirilmedi).
- Test: `tests/d8-privacy-productization.test.js` 9/9; 4 yeni skill testi; `npm run test:report` 187/187.
- Sonraki adım (o anda): Faz 9.

### 2026-10-02 — Faz 9 Dokümantasyon, hardening ve tamamlanma
- Eklenen belgeler: ARCHITECTURE, SECURITY-MODEL, SKILL-DEVELOPMENT-GUIDE, RECOVERY-RUNBOOK, PRODUCT-EDITIONS, MANUAL-SETUP-CHECKLIST, KNOWN-LIMITATIONS, CONTEXTUAL-MIND. Güncellenen: FEATURES-AND-OPERATIONS, CLAUDE.md (kritik dosyalar, aktif/pasif özet).
- Hardening (doğrulama sırasında bulunan eksikler): aktif namespace seçimi hiçbir yerde okunmuyordu → `app.js` açılışta okur. `demo`/`customer-*` için "bulut bağlamı kapalı" kuralı uygulanmıyordu → `ContextualMind.assemble({ cloud: true })` bu namespace'lerde hafıza döndürmez.
- Test: `tests/d9-docs-hardening.test.js` (belgeler var, secret/alan adı/e-posta yok, zorunlu konular, runtime çıktıları ignore, ROUTE_MODULES ↔ route dosyaları); d8'e namespace bulut sınırı testi. `npm run test:report` 193/193. `secret-scan --repo`: 0 bulgu / 517 dosya.
- Release Readiness Gate (salt-okunur, commit öncesi): engelleyici yalnızca `workflow-duplicates` (canlı DB'de "Günlük Dikey Video Üretimi" #20 07:00 ve #26 09:00 etkin). Kullanıcı kararı; canlı DB'ye dokunulmadı. Uyarılar: büyük izlenen dosyalar (`dist/mergen-os.exe`, `promo-video.mp4`), yeniden başlatma bekliyor.

### 2026-10-16 — Beşinci oturum: onay kartı, sesli yanıt dili, gündelik onaysız işler, devir hızı, form kısa yolu, kurulumda model seçimi
- `5f087de` çentik onay kartı: kart genişliği pencere ölçülmesine bağlı değil (çentik kapalıyken gelen onayda 40 px'e düşüyordu); önizlemeye `approval-live` / `approval-island`.
- `e1da0d7` sesli yanıt sorunun dilinde. **Yeni dosya `services/voice/lang.js`** (gerekçe: sunucu, uyandırma ve HUD aynı on iki dilli sezgiyi kullansın; eski `app.js` `guessLang` yalnız tr/ru/ar/en tanıyordu). Kök neden: Türkçe dışı yanıt HUD'a devrediliyor, HUD `speak()` açık niyet bayrağı olmadan çağrıldığı için ses çıkmıyordu.
- `5a76503` gündelik basit işler onaysız (`ui-act.js` `freeAction`, `everydayKind`; `open_url` query); denetim kaydı `ui_free:*`.
- `1d72c5b` sesli komut ipucu `agent._turn` `hint` seçeneğiyle sistem talimatında; `/command` yalnız `voice:true`.
- `42e3c38` uzmana devir: uzman yanıtı doğrudan iletilir; uzman içinde salt-okuma çağrıları `Promise.all`. **Yeni test `tests/crew-fast.test.js`.**
- `90bfb22` `POST /api/companion/quick` (yalnız yerel). **Yeni test `tests/companion-quick.test.js`.**
- `5415eb4` `welcome.html` 7. adım: altı eşit sağlayıcı + `/api/llm/configure`; anahtar adımı onay başlığı göndermediği için 428 alıyordu (düzeltildi). **Yeni test `tests/welcome-llm.test.js`**, **`tests/voice-lang.test.js`**.
- Test: 882/882. Canlıda denenmedi.

### 2026-10-16 — Deneme motoru (self-test/1) ve zamanlanmış iş ön koşulları
- `health-scan.js` genişletildi (yeni modül yok): `selfTest`, `markUser`, `selfTestReport`, `USER_CHECKS`; haftalık tura ve açılışa bağlı; `health_scan` aracı `selftest` / `selftest_report`.
- **Yeni dosyalar:** `apps/hud/self-test.html` (gerekçe: kullanıcının elle denemeleri işaretleyeceği tek sayfa; paket madde 3), `scripts/self-test.js` (gerekçe: çalışan Mergen'e dokunmadan komut satırından salt-okur deneme), `tests/self-test.test.js`, `tests/workflow-preflight.test.js`.
- `scheduler.js` + `workflow-health.preflight`: hesap gerektiren iş hesap bağlı değilse / kopyası bugün çalıştıysa model çağrılmadan atlanır.
- Test: 890/890.

## Tamamlanma raporu (master direktif §10)

**1. Ürün çekirdeği:** Faz 0–9 tamamlandı. Güvenlik düzlemi (policy, onay kuyruğu, injection savunması, redaksiyon, kanıt, audit/time machine, cost guard, retention, kill switch, rollback, fail-closed), Contextual Mind, Daily Operator, Integrations temeli, Creator & Revenue (taslak/salt-okunur), Developer & Ops Copilot, Skill platformu (25 aktif + 13 pasif), Privacy/offline/productization temeli ve belgeler mevcut. Eksik/sınırlı olanlar: `docs/KNOWN-LIMITATIONS.md`. Kullanıcıdan bekleyenler: `docs/MANUAL-SETUP-CHECKLIST.md`.

**2. Commitler (master direktif):** `3c479a4` CLAUDE.md + status · `c4cb4a4` Safe Core · `047c91b` Contextual Mind · `85babbd` Daily Operator · `919bdb5` Integrations · `df01c70` Creator & Revenue · `e2a60b7` Developer & Ops · `a4a8895` Skill platformu · `02ff79c` Privacy/productization · (bu commit) Faz 9. Yeni tablolar ve route'lar: `docs/ARCHITECTURE.md` §4–5. Skill matrisi: aktif (read/internal, onaysız) 25; pasif 13 (draft-only'ye yükseltilebilir; controlled-pc-use onay gerektirir, risk write); dış etkili skill yok; yapılandırılmamış bağlayıcılar `unconfigured`.

**3. Testler:** `npm test` / `npm run test:report` → 193/193. Test edilemeyen: gerçek OAuth, dış API, mesaj/yayın/upload, trade/ödeme, sistem değişikliği, Windows komut yürütmesi. Secret scan: staged 0, repo 0. Release readiness: yukarıda. Disk/retention: retention yalnızca plan + karantina; kalıcı silme yok.

**4. Yeniden başlatma ve geri alma:** Yeni kod, çalışan süreç yeniden başlatılınca etkin olur (kullanıcı onayı; `docs/RECOVERY-RUNBOOK.md` §1, önce test modu). Geri alma: `git revert <hash>`. DB geri yükleme: `pre-dir-f1` … `pre-dir-f8` yedekleri (§3). OAuth/bağlayıcı ve Tailscale kontrol listesi: `docs/MANUAL-SETUP-CHECKLIST.md` §4–5. Funnel kapalı kalır.

- **Sonraki somut adım:** Kullanıcı onayı bekleyen işler: (1) güvenli yeniden başlatma, (2) "Günlük Dikey Video Üretimi" kopyası kararı, (3) `MERGEN_HOME` düzeltmesi, (4) eksik paketler, (5) lisans anahtarı rotasyonu, (6) gerçek OAuth bağlantıları.

### 2026-10-02 — Composio 1000 araç sınırı düzeltmesi (ayrı iş)
- Belirti: normal açılışta `[COMPOSIO] baslatilamadi: 400 preload.tools="all" supports up to 1000 tools`.
- Kök neden: F2 commit'i `e50ba5b` oturuma `sessionPreset: 'direct_tools'` ekledi (master direktif Faz 4 `919bdb5` composio.js'e dokunmadı). @composio/core 0.21.0 (sürüm değişmedi) bu preset'te `preload` yoksa `{ tools: "all" }` yapar (`applyDirectToolsPresetDefaults`). Etkin notion+github+slack toolkit'lerinin tüm araçları backend'in 1000 sınırını aşar. Önceki süreç preset'siz eski kodla 6 meta araçla bağlanıyordu.
- Düzeltme: `integrations.js` `COMPOSIO_ALLOWLIST` (15 araç; 11 read, 4 approval), saf `composioSessionConfig()` + `validateComposioSessionConfig()` (preset, `all`, Google, bilinmeyen toolkit, boş kapsam, >20 araç, manageConnections/sandbox açık → reddedilir); servis seviyesi `readonly` ise onay araçları oturuma girmez; `composioTool` allowlist dışını kaydetmez. `composio.js`: yeni kapsam, test modunda kendi içinde de başlamaz, hata `degraded` olarak tutulur, kapsam sürümü `v2:<hash>` (eski direct_tools oturumu yeniden kullanılmaz), hazır logu oturum URL'si/kimliği yazmaz. `module-status.js`: eklemeli `degraded` durumu; `integrations.html`: durum rengi.
- Meta araç değerlendirmesi: preset olmadan Composio arama/multi-execute meta araçlarını açar ve SDK bunları yalnızca oturum güncellemesinde kapatabilir; multi-execute araç başına risk sınıflandırmasını atlatacağı için Mergen `COMPOSIO_*` araçlarını kaydetmez (mevcut davranış).
- Test: `tests/composio-scope.test.js` 9/9 (sahte SDK; gerçek API/bağlantı/araç çağrısı yok); `npm run test:report` 202/202.
- Bilinen sınır: allowlist araç adları canlı katalogla doğrulanmadı (bkz. KNOWN-LIMITATIONS).
- Sonraki adım (o anda): kill switch açıkken doğrulama — yapıldı: `[COMPOSIO] hazir: notion, github, slack (15 arac)`, 15/15 araç katalogda.

### 2026-10-02 — Entegrasyon durum modeli (hesap doğrulaması ayrımı)
- Sorun: araç listesi yüklenince (Composio oturumu, workspace-mcp) servis `approval-required` görünüyordu; OAuth/hesap bağlantısı varmış izlenimi veriyordu.
- `core/module-status.js`: eklemeli `available` durumu ("Kullanılabilir — hesap bağlantısı doğrulanmadı"); `connected-readonly`/`approval-required`/`active` yalnızca `verified === true` ile, aksi halde `available`a düşürülür (merkezi guard); `connectionState()` tek kural (araç yoksa `unconfigured`, `active` bu katmandan dönmez).
- `integrations.js`: `accountVerified()` — Composio için son hesap testi (Composio hesabı aktif bildirdi, hata yok); Google workspace-mcp için yerel sunucu testi doğrulama sayılmaz (false). `last_sync` doğrulama değildir. workspace-mcp `error` → `degraded`.
- `ops-dashboard.js`: YouTube refresh token, Telegram/Slack bot token → `available` (doğrulanmadı). `social-drafts.js` guard ile otomatik `available`. HUD: operations/social/integrations etiket ve renkleri.
- Politika, araç allowlist'i, Composio oturum yapılandırması, OAuth akışı, kasa, bağlayıcılar ve workflow'lar değişmedi. Çalışan Mergen (PID 23748) durdurulmadı; değişiklik yeniden başlatmada etkin olur.
- Test: `tests/integration-status-model.test.js` 9/9; `f5-social-drafts` yeni anlama güncellendi; `npm run test:report` 211/211.
- Sonraki adım (o anda): kill switch açıkken yeniden başlatma — yapıldı (Ctrl+C ile temiz kapanış, yeni görünür pencerede açılış; altı servis `available`).

### 2026-10-02 — HUD durum metinleri (kill switch ve yayın iddiaları)
- Yeni `apps/hud/assets/hud-status.js` (saf gösterim yardımcısı; tarayıcıda `window.MergenStatus`, testte `module.exports`).
- Kill switch açıkken: "UP NEXT" → "BLOCKED BY KILL SWITCH"; planlı işlerin yanında "beklemede / çalıştırılmadı" (ana ekran zaman çizelgesi, brifing, workflow listesi, mobil TODAY); gün çubuğunda saate göre "DONE" sayılmaz.
- Yayın iddiaları: hesap bağlantısı **ve** yayın onayı açıkça doğrulanmadıkça (`publish.accountVerified === true && publish.publishApproved === true`; bu sürümde böyle bir sinyal yok) "ready to publish" yerine "ready for review", "YAYINDA/live" yerine "upload record · unverified", YouTube için "token saved · not verified". Onay kuyruğu boşken ayrıca inceleme bekleyen içeriklerin onay kuyruğunda olmadığı belirtilir.
- Değişen: `apps/hud/index.html`, `apps/hud/m.html`, `apps/hud/operations.html`. Scheduler, workflow, kill switch, LLM, bağlayıcı ve DB iş mantığı değişmedi.
- Statik HUD dosyaları her istekte diskten okunduğu için değişiklik yeniden başlatmadan çalışan HUD'de görünür; salt-okunur tarayıcı kontrolüyle doğrulandı (masaüstü ve mobil).
- Test: `tests/hud-status.test.js` 7/7; `npm run test:report` 218/218.
- **Sonraki somut adım:** #20'nin kaçırılmış 07:00 çalışması için kullanıcı kararı; ardından kill switch kapatma kararı.

### 2026-10-02 — HUD vNext (Unified Command Center)
- Yalnızca HUD: `apps/hud/assets/hud-vnext.css`, `hud-vnext.js`, `hud-i18n.js` (12 dil), `hud-prefs.js` (yerel görünüm tercihleri); `hud-status.js` ortak durum dili, sağlık halkası, dock; `index.html` üst bar/katman/kanca değişiklikleri; `m.html` i18n.
- Kök neden düzeltmeleri: sohbetin ilk açılış kayması (`holo` animasyonu `translateX(-50%)` ortalamasını eziyordu → `left/width` geometrisi); araç çubuğu × şerit çakışması (tek ızgara + More menüsü + adlandırılmış alanlar); kartların taşması (eşit satırlı sütun + kart içi kaydırma); GPU yuvasına CPU yazılması; saat tabanlı "DONE" sayacı → "SLOTS PASSED".
- Güvenlik: eski brifing MODE (gerçek ops modu) ve ENERGY (ajana sohbet komutu) çipleri gizlendi; yerine yalnızca görüntü tercihi. Etkileşim katmanı yalnızca GET uçlarını ve mevcut onay kararı ucunu kullanır; sunucu kodu değişmedi, yeniden başlatma gerekmedi.
- Doğrulama: 1920×1080, 1500×768, 1440×900, 1280×720 (kapalı / sohbet açık / sohbet + onay kuyruğu), Arapça RTL, %200 yakınlaştırma eşdeğeri (720×450) ve mobil `/m` tarayıcıda ölçüldü: çakışma, taşma ve yatay kaydırma yok.
- Test: `tests/hud-i18n-prefs.test.js`, `tests/hud-vnext.test.js`, `tests/hud-status.test.js` güncellendi; `npm run test:report` 237/237.
- **Sonraki somut adım:** Kullanıcı geri bildirimi; isteğe bağlı RAM toplamını donanım olayına eklemek (sunucu değişikliği, yeniden başlatma gerektirir).

### 2026-10-02 — HUD vNext düzeltme paketi (görsel regresyon + bildirim)
- Yalnızca HUD/istemci: `integrations.html` (amber durum etiketi/uyarı sarma), `index.html` ve `m.html` (sunucu push bağımlılığı kaldırıldı), `hud-vnext.css/js`, `hud-prefs.js` (`tiltFor`), `hud-status.js` (`archived` etiketi), `hud-i18n.js` (yeni satırlar). Sunucu, route, DB, scheduler, guard, trader, bağlayıcı değişmedi; yeniden başlatma yok.
- Kök nedenler: `.st` `nowrap` + sarılmayan flex başlık; zil tıklaması `/api/push/key` çağırıp sunucuda olmayan web-push modülü yüzünden hata fırlatıyordu ve izni hemen istiyordu; galeri `/api/studio` (sunucuda `LIMIT 6`) kaynaklıydı → mevcut GET `/api/content`; orb `.rays` parıltısı üst bara taşıyordu → çekirdek üst kenarda kırpma + yüksekliğe göre orb ölçeği.
- Yeni: istemci tarafı bildirim paneli (Etkin değil / Etkin / Engelli / Desteklenmiyor; izin yalnız açık butonla), ikonlu video kontrolleri, sayfalı galeri (12'şer, tembel küçük resim), belirgin Odak/Sessiz/İnceleme modları, imleç eğimi (≤11°, yalnız fare, hareket kapalı/azaltılmışken kapalı), DEV PRO görünümü + Geliştirici Telemetrisi paneli (yalnız `/api/devops/repo`, yoksa "Developer metadata unavailable").
- Yeni dosya: `tests/hud-fixpack.test.js` (statik/saf testler; gerçek bildirim, ağ veya yayın yok).
- Doğrulama: 1920×1080, 1500×768, 1440×900, 1280×720 (normal/dev/odak/sessiz/inceleme, RTL), 960×540 ve 720×450 (%200), mobil `/m`, Bağlantılar 1440/1280/375 + RTL; `npm run test:report` 246/246.

### 2026-10-02 — HUD kart yoğunluğu, Neural Link ve sağ kenar gezinme tepsisi
- Yalnızca HUD istemcisi: `index.html`, `hud-vnext.css/js`, `hud-status.js` (`signalState`, `signalSummary`, `fmtSession`), `hud-prefs.js` (`trayController` saf durum makinesi), `hud-i18n.js`. Sunucu, route, DB, scheduler, guard, trader, bağlayıcı değişmedi; yeniden başlatma yok.
- Kart yoğunluğu: eski `.panel{margin-top:30px}` ızgara içinde ölü boşluk üretiyordu ve satırlar `1fr` ile eşit bölünüyordu. Satırlar artık içerik kadar (`minmax(0,max-content)`), sol/sağ kart çiftleri `subgrid` ile aynı satırı paylaşır; alan yetmezse yalnızca kart gövdesi kayar.
- Neural Link: tüm kart tek semantik düğme (mevcut değer/etki penceresini açar; odak tuzağı, Escape, odak dönüşü). Kozmetik "SYNCED" ve 8 sn zamanlayıcı kaldırıldı; `SIGNAL ACTIVE/IDLE/UNAVAILABLE` gerçek olay akışından. SIGNAL MONITOR özeti: araç/LLM sinyalleri ve HUD oturumu (bu görünüm açıldığından beri), gerçek onay kuyruğu, donanım telemetrisi varlığı.
- More açılır menüsü kaldırıldı; aynı 17 giriş (rota, `data-sheet`, iframe sheet davranışı aynı) sağ kenarda Mergen işaretli tutamaklı tepsiye taşındı: hover niyeti 180 ms → ikon rayı, tık/klavye → sabit etiketli tepsi, ayrılınca 500 ms sonra kapanır, Escape kapatır ve odağı tutamağa döndürür; kapalıyken `inert`.
- Yeni dosya: `tests/hud-density-nav.test.js` (sahte zamanlayıcılı tepsi durum makinesi, sinyal durumu, işaretleme ve CSS sözleşmeleri).

### 2026-10-02 — Gömülü sayfa yüzeyi ve bağlantı kartları
- Yeni dosyalar: `apps/hud/assets/hud-surface.css` + `hud-surface.js` — yalnızca HUD iframe sheet'inde (`?embed=1`) etkin ortak koyu cam yüzey (renk değişkenleri, cam kartlar, form kontrolleri, odak halkası, kaydırma çubuğu, RTL select oku, hafif ortam katmanı; HUD hareket tercihi Off/Reduced iken katman yok). Bağımsız sayfalar değişmez. 18 gömülü sayfa bu iki dosyayı `</head>` öncesinde yükler; iş mantığı, düğmeler ve uçlar aynı. Gömülü sayfada Escape mevcut sheet Kapat düğmesini kullanır.
- Long videos: beyaz form kontrollerinin kök nedeni stillenmemiş `input/select/textarea` idi (sayfa CSS'i + gömülü yüzey ile düzeltildi). Statik Türkçe arayüz metinleri İngilizce kaynağa taşındı; Türkçe karşılıklar katalogda. Rapor alanları metin geldiğinde `load()` çöküyordu (`f.gaps.slice(...).map`), yalnızca gösterim tarafında diziye çevrilerek düzeltildi.
- Connections: kart hiyerarşisi sadeleşti (sağlayıcı ikonu, ortak durum dilinden tek rozet — doğrulanmamış hesap `UNVERIFIED`, tek satır açıklama, izin/araç/son test özeti, ayrıntılar katlanabilir). Eylem düğmeleri, `data-a` değerleri, uçlar ve onay pencereleri aynı.
- Yeni dosya: `tests/hud-surface.test.js`.

### 2026-10-02 — HUD crimson yüzey sürekliliği
- Yalnızca CSS: `hud-vnext.css` (crimson token'ları ve ortak overlay katmanları), `hud-surface.css` (gömülü sayfa başlık izi, kart kenar sıcaklığı). Davranış, z-index, odak, Escape, tepsi zamanlaması, sheet yaşam döngüsü ve işleyiciler değişmedi.
- Ana HUD crimson ailesi (`#ff3056`, kenar .45) kullanıldı; yeni renk yok. Crimson yalnızca üst kenar segmenti, sağ-üst/sol-alt köşe braketi, başlık izi, tepsi sol kenar izi, sabit/aktif küçük vurgu olarak; metin, ikon, düğme dolgusu ve durum rozetleri değişmedi. Tüm kenarlar kırmızı değil (kenarlık nötr); çizgiler statik.
- Kapsam: sağ kenar tepsisi ve tutamağı, iframe sheet, Video Studio, komut paleti, Neural Link detay penceresi, ayarlar/bildirim/onay popover'ları, kalkan paneli.
- Yeni dosya: `tests/hud-crimson.test.js`.

### 2026-10-02 — HUD yuvarlatılmış braket, güvenli alanlar, eylem gradyanları
- Yalnızca HUD görünümü: `hud-vnext.css`, `hud-surface.css`, `hud-surface.js` (yalnız `data-hx-page` görünüm kancası), `tests/hud-crimson.test.js`.
- Overlay braketleri ana HUD panel braketi geometrisinde (14×14, 2px, 6px yuvarlak dönüş), arka plan katmanı olarak; dik L kaldırıldı. Yüzey ailesine özel güvenli alan tokenları (modal/sheet/popover/tepsi); ana HUD kart rozetleri (SIGNAL…, READY) mevcut braketten uzaklaştırıldı.
- Gömülü sayfalarda: tam cyan birincil düğmeler koyu HUD + teal kenar (Connect'te amber onay işareti), cyan→kırmızı gradyanlar koyu HUD + crimson kenar, kırmızı yüzeylerde metin buz beyazı; dekoratif amber çerçeveler (LLM bulut notu, Social açıklama bandı) crimson; anlamsal amber korunur. Bağımsız sayfalar değişmez.

### 2026-10-02 — P0 Foundation (1/2): durum raporlama temeli
- Yeni dosyalar: `docs/FEATURE-STATUS.md` (tek kanonik canlı envanter), `docs/PHASE-REPORTS/PHASE-REPORT-TEMPLATE.md` (faz sonu rapor şablonu), `docs/PHASE-REPORTS/2026-10-02-discovery-pre-phase-1.md` (keşif raporu, immutable), `docs/SANDBOX-AND-FIXTURE-POLICY.md` (sandbox/fixture kuralları), `tests/docs-reporting.test.js` (zorunlu bölüm ve taksonomi testi).
- Gerekçe: Faz 1–5 öncesi hangi özelliğin aktif, sandbox, planlı veya dışarıda olduğunu kalıcı görünür tutmak. Yalnızca belge; çalışma zamanı davranışı yok.

### 2026-10-02 — P0 Foundation (2/2): model kaydı ve sandbox temelleri
- Yeni dosyalar: `config/model-registry.schema.json` + `config/model-registry.json` (45 giriş; yalnız metadata, `enforcement: false`), `services/governance/model-registry.js` (bağımlılıksız şema doğrulama + politika simülasyonu; hiçbir çalışma zamanı modülü çağırmaz), `services/governance/sandbox-paths.js` (saf yol güvenliği), `workspace/{voice,image,doc}-sandbox/.gitkeep` (`workspace/` .gitignore'da olduğundan yalnızca bu yer tutucular `git add -f` ile izlenir; sandbox çıktıları git dışında kalır), `tests/fixtures/{voice,image,docs}/README.md`, `docs/GPU-LEASE-DESIGN.md` (yalnız tasarım), `docs/EDGE-TTS-DECISION-RECORD.md`, `docs/PHASE-REPORTS/2026-10-02-p0-foundation.md`, `tests/governance-p0.test.js`.
- Gerekçe: Faz 1–5 öncesi lisans, sandbox, kanıt ve geri alma altyapısını standardize etmek. Canlı TTS/görsel hattı, edge-tts, `llm_pause`, scheduler, trader ve onay davranışı değişmedi.

### 2026-10-02 — Faz 3 (1/2): kanıta dayalı otomasyon aday motoru
- Yeni dosyalar: `services/automation/candidate-engine.js` (salt-okunur analiz + yerel `automation_candidates` tablosu; yalnız öneri), `services/hud/routes-automation.js` (GET durum/liste; yerel POST tarama, dismiss/restore; promote ucu yok), `tests/automation-candidates.test.js`. `services/hud-server.js` `ROUTE_MODULES` listesine `automation` eklendi (CRLF korunarak).
- Gözlem kapsamı mevcut Shadow gözlemcisinin opt-in kapsamlarıdır (varsayılan boş). `messages` okunmaz; komut metni yalnız maskeli şablon; argümanlar yalnız maskeli imza. Kill switch aktifken tarama ve durum değişikliği fail-closed.
- Tablo, mevcut kurala göre modül ilk yüklendiğinde `CREATE TABLE IF NOT EXISTS` ile oluşur; çalışan Mergen'de **yeniden başlatmadan sonra** etkinleşir. Geri alma: `git revert`; tablo zararsız kalır, kaldırılması (`DROP TABLE automation_candidates`) veri silme sayılır ve ayrı onay ister.

### 2026-10-02 — Faz 3 (2/2): salt-okunur Automation Candidates görünümü
- Yeni dosyalar: `apps/hud/automation.html` (gömülü yüzey ailesinde salt-okunur liste/ayrıntı; Promote devre dışı, "Phase 4 required"), `tests/hud-automation.test.js`, `docs/PHASE-REPORTS/2026-10-02-phase-3-automation-candidates.md`.
- Değişenler: `index.html` (tepsi OPERATE grubunda "Automation candidates" + `t-auto` ikonu), `hud-vnext.js` (motor ucu yoksa girişi devre dışı ve açıklamalı yapan kontrol; kırık sayfa açılmaz), `hud-vnext.css`, `hud-i18n.js` (12 dil), motor düzeltmesi (serbest metin argüman değerleri `<text>`), tepsi testleri 18 girişe güncellendi, `FEATURE-STATUS.md`.

### 2026-10-02 — Faz 4 (1/6): Skill Factory v2 taslak dizini standardı ve doğrulayıcı
- Yeni dosyalar: `config/skill-factory.schema.json` (durum, provenance, deps, fixture, eval, intake şemaları), `services/skills/manifest-v2.js` (yalnızca `SKILL.md` + `.factory-state.json` olan factory taslaklarında devreye girer; v1 `skill.json` mevcut doğrulayıcıyla), `docs/SKILL-FACTORY.md`, `tests/skill-factory-manifest.test.js`.
- Üretim skill'lerinin (38) v1 davranışı değişmedi; v2 zorunluluğu yok.

### 2026-10-02 — Faz 4 (2/6): Skill Factory yaşam döngüsü ve taslak derleyicisi
- Yeni dosyalar: `services/skills/factory/lifecycle.js` (dosya tabanlı durum `.factory-state.json`; DB tablosu/migration yok; üretim terfisi geçişleri reddedilir; deprecated/revoked yalnız açık insan eylemiyle), `services/skills/factory/gap.js` (saf niyet yardımcıları: istek tanıma, maskeli amaç metni, ad önerisi, risk notu), `services/skills/factory/draft-v2.js` (yalnız `workspace/skill-drafts/<ad>/` altına özel oluşturma; üzerine yazma yok, çakışmada `-vN`; pasif `DRAFT_ONLY_NOT_EXECUTABLE` handler; provenance dosya özetleri), `tests/skill-factory-lifecycle.test.js`.
- `skills/`, kayıt, workflow/schedule, araç/izin listeleri değişmez; bu commit'te canlı yoldan çağrılmaz (araç ve HUD sonraki commit'lerde, onay kuyruğu arkasında).

### 2026-10-02 — Faz 4 (3/6): sandbox değerlendirici ve taslak Release Gate kontrolleri
- Yeni dosyalar: `services/skills/factory/evaluator.js` (statik tarama + `worker_threads` çalıştırma; 10 sn üst sınır, zaman aşımı/istisna/ihlal fail-closed; çıktı yalnız `evidence/evaluation-result.json`), `services/skills/factory/sandbox-worker.js` (boş env, modül izin listesi, salt-okunur fs cephesi, ağ/eval/Function/süreç kancaları, mock araç bağlamı), `tests/skill-factory-evaluator.test.js`.
- Değişen: `services/skills/release-gate.js` yalnızca yeni `draftGate()` (taslak-v2 kontrolleri; `evidence/gate-result.json` + `gate_passed → awaiting_approval`). Üretim `evaluate`/`release`/`staticCheck` davranışı ve `skills` tablosu değişmedi; taslak gate DB'ye yazmaz.

### 2026-10-02 — Faz 4 (4/6): yalnız meta veri üçüncü taraf kabulü
- Yeni dosyalar: `services/skills/factory/intake.js` (`workspace/skill-intake/<id>/` karantina kaydı; URL yalnız temizlenmiş meta veri; elle konan dosyalar yalnız okunur: boyut, SHA-256, ağ/süreç/Python/ikili/kurulum göstergeleri; `future_worker_required` / `rejected`; indirme, clone, kurulum, require veya çalıştırma yok; araç/izin vermez), `tests/skill-factory-intake.test.js` (Faz 3 adayının skill/workflow'a dönüşemediği ve `promote()`'un fail-closed kaldığı dahil).

### 2026-10-02 — Faz 4 (5/6): onay kapılı `skill_factory_draft` aracı
- Yeni dosyalar: `services/skills/factory/tool.js` (araç gövdesi: aynı araç + birebir aynı argümanlarla bekleyen onay kaydı yoksa reddeder; onayda taslak → sandbox değerlendirme → taslak gate; üç satırlık durum mesajı), `tests/skill-factory-tool.test.js`.
- Değişenler: `services/core/tools.js` (yeni araç, `risk: 'write'` → mevcut `APPROVAL_RISKS` ile her zaman onay kuyruğu; politika/guard/onay davranışı değişmedi), `services/crew.js` (`ORCHESTRATOR_TOOLS` listesine yalnız görünürlük için eklendi). Araç kaydı ve orkestratör listesi açılışta yüklenir: canlı Mergen'de **yeniden başlatmadan sonra** görünür.

### 2026-10-02 — Faz 4 (6/6): yalnız taslak Skill Factory HUD görünümü
- Yeni dosyalar: `services/hud/routes-skill-factory.js` (GET durum/taslak/ayrıntı/kabul; tek yerel POST `/api/skill-factory/request` yalnızca `agent.requestApproval('skill_factory_draft', …)`; dosya yazmaz; kill switch → 423; terfi/yayın/etkinleştirme ucu yok), `apps/hud/skill-factory.html` (banner'lar, durum çipleri, istek formu, taslak/kabul listeleri, ayrıntı; uç yoksa yeniden başlatma durumu), `tests/hud-skill-factory.test.js`, `docs/PHASE-REPORTS/2026-10-02-phase-4-skill-factory.md`.
- Değişenler: `services/hud-server.js` (`ROUTE_MODULES` + `skill-factory`), `index.html` (BUILD tepsisinde "Skill factory" + `t-factory` ikonu), `hud-vnext.js` (uç yoksa girişi devre dışı bırakan kontrol; bildirim metni girişe göre), `hud-i18n.js` (56 satır, 12 dil), tepsi testleri 19 giriş, Faz 3 `ROUTE_MODULES` regex'i, `FEATURE-STATUS.md`. Route'lar canlıda **yeniden başlatmadan sonra** etkinleşir.

### 2026-10-02 — Faz 4 canlıya alma
- Resmî prosedürle yeniden başlatıldı (yedek `backups/manual/2026-10-02-2044-pre-phase4-activation`, test modu denemesi, normal açılış PID 10980). Route'lar, `skill_factory_draft` kaydı ve HUD `/factory` canlıda; gerçek taslak veya onay isteği oluşturulmadı.
- Olay: yedek doğrulamasında boş yol nedeniyle ikinci bir normal mod çekirdek ~2 dk çalıştı; durduruldu, zararlı etki doğrulanmadı. Kod değişikliği yapılmadı; prosedür içinde açık yol gate'i uygulandı. Ayrıntı: `docs/PHASE-REPORTS/2026-10-02-phase-4-activation.md`.

### 2026-10-04 — Faz 1A / Voice Foundation, dilim 1
- Karar: Edge-TTS politikası **B** (yalnız açık, geçici HUD önizlemesi; video/export/publish/workflow/arka plan/toplu/otomatik yanıt/kalıcı saklama engelli). Kayıt: `docs/EDGE-TTS-DECISION-RECORD.md`.
- Yeni dosyalar (hepsi saf modül; canlı hatta bağlı değil, yeniden başlatma gerekmez): `services/voice/policy.js` (merkezi kapı), `contract.js` (istek sözleşmesi), `telemetry.js` (bellek içi, metinsiz), `chunker.js` (parça planlayıcı), `cache-key.js` (geçici önizleme anahtarı), `pronunciation.js` (telaffuz sözleşmesi), `queue.js` (önizleme kuyruğu), `fake-adapter.js` (yalnız test), `benchmark.js` (geliştirme raporu); `apps/hud/assets/hud-voice-preview.js` (Ayarlar'da devre dışı satır); `docs/VOICE-FOUNDATION.md`; testler `tests/voice-*.test.js`, `tests/hud-voice-preview.test.js`; fixture'lar `tests/fixtures/voice/*.json`.
- Değişenler: `hud-vnext.js` (Ayarlar'a `hxVoiceRow`), `index.html` (betik etiketi), `hud-i18n.js` (24 satır), `tests/governance-p0.test.js` (karar kaydı beklentisi).
- Değişmeyenler: `app.js` `services.tts`, `/api/tts`, `/api/voice`, `studio/` — karar B bu yollarda henüz zorlanmıyor (ayrı onay + yeniden başlatma).
- Düzeltme: Faz 4 canlıya alma sonrası DB'de boş `policy_simulations` tablosu oluşmuş (mevcut `core/policy-simulator.js` ilk yüklemede oluşturur); Faz 4 raporundaki "şema aynı" ifadesi bu tabloyu kapsamıyordu.

### 2026-10-04 — Faz 1A / Voice Foundation, dilim 2: canlı zorlama + onaylı yerel önizleme
- Yeni dosyalar: `services/voice/preview.js` (canlı ses kapısı: politika → sınırlar → sözleşme/kuyruk → adaptör; bellekte WAV), `services/voice/kokoro-adapter.js` (yalnız localhost, zaman aşımı, yedek yok), `services/voice/kokoro-manifest.js` + `config/kokoro-manifest.json` (model boyut + SHA-256 doğrulaması; model repo dışında), `start-voice.cmd` (yerel ses sunucusu; zamanlanmış görev yok), `tests/voice-live-gate.test.js`, `docs/KOKORO-VOICE-DECISION-RECORD.md`.
- Değişenler: `services/voice/policy.js` (v2), `queue.js`, `app.js` (`services.tts` kapıya bağlı; edge-tts alt süreci kaldırıldı), `services/hud-server.js` (`/api/tts` bağlam + kodlu ret; `GET /api/voice-preview/status`), `studio/studio.py` ve `studio/voice.py` (edge-tts dalı kaldırıldı; manifest doğrulaması), `apps/hud/index.html` (`speak()` yalnız açık tıklama; tarayıcı yedeği yok), `hud-voice-preview.js`, `hud-i18n.js`.
- Davranış: edge-tts hiçbir bağlamda çalışmaz; otomatik sesli yanıt ses üretmez; önizleme yalnız İngilizce ve açık tıklamayla. Video hattının süreç içi Kokoro (`mergen`) seslendirmesi değişmedi.
- Durum: test modunda doğrulandı; normal modda başlatma kullanıcı kararını bekliyor (açılışta gecikmiş workflow'lar çalışır).

### 2026-10-04 — Faz 1A canlıya alma: video seslendirme engeli, normal açılış, kill switch
- `e6c06f1`: video seslendirme tüm ses sağlayıcıları için fail-closed kapatıldı — `services/voice/policy.js` (`narrationDecision`), `services/studio.js` (render başlamadan kapı), `services/video-factory.js` (ayrı video motoru; bulut neural sesleri), `studio/studio.py` (`tts()` ilk satırda durur), `studio/voice.py` (`synth()` yalnız önizleme bağlamı). Testler 367/367.
- Kullanıcı onayıyla #14, #4, #20 workflow'larının yalnız `next_run` alanı bir sonraki olağan zamana ilerletildi (kod değişikliği yok; kanıt ve geri alma SQL'i raporda).
- Mergen 07:49'da normal modda başlatıldı; ses politikası canlı doğrulandı. 90 sn gözlemde trend tarayıcısı iki storyboard üretti (render'lar `VOICE_EXPORT_BLOCKED` ile durdu); öngörülmeyen yazım olduğu için talimat gereği kill switch açıldı (07:53:16) ve çalışma durduruldu.
- Rapor: `docs/PHASE-REPORTS/2026-10-04-phase-1a-voice-activation.md`.

### 2026-10-04 — Voice activation stabilization: içerik ön kontrolü, Trend Radar erteleme, locale fail-closed
- Yeni dosyalar: `services/core/content-preflight.js` (saf, ağsız, LLM'siz içerik uygunluk ön kontrolü + imzalı bilet; yeni tablo yok), `tests/content-preflight.test.js`, `tests/helpers/video-preflight.js` (yalnız test), `docs/CONTENT-PREFLIGHT.md`, `docs/PHASE-REPORTS/2026-10-04-voice-activation-stabilization.md`.
- Değişenler: `services/trend.js` (yerel deterministik puanlama; video adayı ön kontrolde `deferred` → `trend_seen.acted = 2`; LLM puanlaması yalnız açık bütçeyle; salt-okunur `status()`), `services/studio.js` (`create` bilet ister; `render` uygun değilse içerik `deferred`), `services/longform.js`, `services/longform-pipeline.js`, `services/content-engine.js`, `services/video-factory.js` (bilet zorunlu), `services/core/tools.js` (`studio_create`, `longform_create`, `content_render` ön kontrol + "ertelendi" yanıtı), `services/hud/routes-longform.js`, `services/hud-server.js` (`GET /api/content-preflight/status`; uzun video eylemlerinde ön kontrol; `/api/tts` locale iletimi), `services/voice/preview.js` + `policy.js` (locale zorunlu, izin listesi, kodlama ve dil güvenilirliği kontrolleri), HUD (Video Studio paneline salt-okunur durum satırı; önizleme isteğinde locale), i18n (16 satır).
- Trend Radar açık kaldı (`TREND_RADAR=off` yapılmadı). Kill switch bu görevde değiştirilmedi (açık); kapatılması kullanıcı kararı.

### 2026-10-04 — Voice stabilization sonrası kontrollü resume
- Kod değişikliği ve yeni kaynak dosyası yok. Yeni belge: `docs/PHASE-REPORTS/2026-10-04-voice-stabilization-resume.md` (değişmez görev raporu).
- Veri: gecikmiş 7 workflow'un (#1, #17, #19, #21, #22, #23, #26) yalnız `next_run` alanı, zamanlayıcının `computeNextRun` fonksiyonuyla tek işlemde ilerletildi (yedek: `backups/manual/2026-10-04-0905-pre-workflow-catchup-skip`). Tanım, prompt, plan, `enabled` değişmedi.
- Kill switch resmi guard ucuyla kapatıldı (09:22:03, denetim #2039); yeniden başlatma yapılmadı. 90 sn gözlem farksız.
- Sonraki güvenli adım: yok (otomatik başlamaz). Açık kararlar `docs/FEATURE-STATUS.md` "Next safe phase" bölümünde.

### 2026-10-04 — Revenue Engine v1 (launch-ready, revenue-active değil)
- Yeni dosyalar ve gerekçeleri:
  - `revenue/ai-content-os/1.0.0/` — seçilen ürünün sürümlü kaynağı (ürün verisi, 9 teslim dosyası, pazarlama, landing, lead magnet, dağıtım taslakları). LLM gerektirmeyen, incelenebilir kaynak.
  - `services/revenue/claims.js` — yasak iddia / spam / sızıntı / İngilizce / gizli değer kontrolleri (saf).
  - `services/revenue/package.js` — bellekte paket derleme, SHA-256 envanter, kalite kapısı, güvenli köke yazma, deterministik ZIP.
  - `services/revenue/provider.js` — sağlayıcıdan bağımsız listing/checkout/teslim sözleşmesi; yalnız bellek içi mock; gerçek yazma kapısı fail-closed.
  - `services/revenue/funnel.js` — UTM/hedef doğrulama, gizlilik-güvenli olay sözleşmesi, bellek içi metrikler.
  - `services/revenue/distribution.js`, `connections.js`, `launch.js` — taslak doğrulama, bağlantı rehberi verisi, HUD için salt-okunur toplu durum.
  - `services/hud/routes-revenue.js`, `apps/hud/revenue-launch.html` — yalnız GET içeren Revenue Launch yüzeyi (`/launch`).
  - `scripts/revenue-package.js` — paket komutu (varsayılan yazmaz; `--write` güvenli köke yazar).
  - Testler: `tests/revenue-{package,provider,funnel,distribution}.test.js`, `tests/hud-revenue-launch.test.js`.
  - Belgeler: `docs/REVENUE-ENGINE.md`, `PRODUCT-DECISION-RECORD.md`, `LISTING-CHECKOUT-CONTRACT.md`, `FUNNEL-TELEMETRY-PRIVACY.md`, `CONNECTION-READINESS.md`, `PHASE-REPORTS/2026-10-04-revenue-engine-v1.md`.
- Değişenler: `services/hud-server.js` (`ROUTE_MODULES` listesine `revenue`), `apps/hud/assets/hud-i18n.js` (44 satır), `apps/hud/products.html` (bağlantı).
- Yeni tablo, migration, bağımlılık, model, sağlayıcı yok. Mevcut ürün fabrikası (`services/products.js`), zamanlayıcı, trader, ses/video kapıları değişmedi.
- Canlı süreç yeniden başlatılmadı; yeni route bir sonraki olağan yeniden başlatmada yüklenir.
- Sonraki güvenli adım: yok (otomatik başlamaz). İlk gelir için kalan adımlar kullanıcıya aittir.

### 2026-10-04 — Revenue Launch v1 canlıya alma
- Kod değişikliği ve yeni kaynak dosyası yok. Yeni belge: `docs/PHASE-REPORTS/2026-10-04-revenue-launch-activation.md` (değişmez görev raporu).
- Resmi yeniden başlatma: yedek (`backups/manual/2026-10-04-1342-pre-revenue-launch-activation`) → tam test → kontrollü kapatma → test modu (yalnız GET) → normal mod (PID 23528).
- `/launch` ve `/api/revenue-launch/*` canlıda; yalnız GET. Ürün paketi yazılmadı; listeleme, checkout, ödeme, bağlantı, gönderi yok.
- Sonraki güvenli adım: yok (otomatik başlamaz).

### 2026-10-04 — Multilingual Voice Pack Evaluation (değerlendirme; yeni model yok)
- Yeni dosyalar ve gerekçeleri:
  - `config/voice-pack-registry.json` — sağlayıcı kayıtları (Kokoro: onaylı İngilizce önizleme; Chatterbox Multilingual: aday, kurulu değil; Edge-TTS: kapalı).
  - `services/voice/pack-registry.js` — registry doğrulama ve fail-closed dil/sağlayıcı/bağlam seçimi (saf; hiçbir sesi etkinleştirmez).
  - `services/voice/benchmark-plan.js` — sağlayıcıdan bağımsız benchmark planı ve puanlama kuralları (sentez yok).
  - `tests/fixtures/voice-benchmark-corpus.json` — 12 dil × 9 tür deterministik test corpus'u.
  - `services/hud/routes-voice-pack.js`, `apps/hud/voice-packs.html` — yalnız GET içeren salt-okunur durum sayfası.
  - `tests/voice-pack-registry.test.js`; belgeler: `docs/VOICE-PACK-EVALUATION.md`, `VOICE-PACK-REGISTRY.md`, `VOICE-LICENSE-INVENTORY.md`, `PHASE-REPORTS/2026-10-04-multilingual-voice-pack-evaluation.md`.
- Değişenler: `services/hud-server.js` (`ROUTE_MODULES` listesine `voice-pack`), `apps/hud/assets/hud-i18n.js` (25 satır), `tests/hud-revenue-launch.test.js` (bir varsayım), Edge-TTS ve Kokoro karar kayıtlarına çapraz referans.
- Değişmeyenler: `services/voice/policy.js`, `studio/voice.py`, Kokoro kapsamı, video kapıları, bağımlılıklar, DB şeması. Model indirme/kurulum/sentez yok; canlı süreç yeniden başlatılmadı.
- Sonraki güvenli adım: yok (otomatik başlamaz). Aday modelin indirilmesi/kurulumu ve çevrimdışı benchmark ayrı onay ister.

### 2026-10-04 — Chatterbox izole kurulum kapısı: geçmedi (indirme/kurulum yok)
- Kod ve yeni dosya yok. `docs/VOICE-LICENSE-INVENTORY.md` §6'ya kesin commit/revizyon, dosya boyut ve hash'leri, bağımlılık lisans beyanları ve kapı sonucu eklendi.
- Kapı üç maddede kaldı: ses varlığı lisansı (`VOICE_ASSET_LICENSE_UNRESOLVED`), bağımlılık kilidi (`DEPENDENCY_LICENSE_UNRESOLVED`), bakım penceresi (Mergen'i kapatmak ayrı onay ister).
- Model/ağırlık/paket indirilmedi; Python ortamı oluşturulmadı; sentez yapılmadı; canlı sistem ve ses politikası değişmedi.
- Sonraki güvenli adım: yok (otomatik başlamaz). Kapının geçmesi için gereken dört karar aynı bölümde listelendi.

### 2026-10-04 — Chatterbox Experimental Local Voice + YouTube Distribution v1 (kısmi teslim)
- Yeni dosyalar ve gerekçeleri:
  - `config/chatterbox-manifest.json` — sabit kaynaklar ve model dosyası boyut/hash'leri.
  - `studio/chatterbox_server.py` — izole Python 3.11 ortamından çalışan yerel ses sunucusu (yalnız 127.0.0.1, belirteç, safetensors, klonlama yok).
  - `services/voice/chatterbox-policy.js` — `chatterbox-local-policy/1` (saf karar).
  - `services/chatterbox-runtime.js`, `services/chatterbox-voice.js` — kontrollü başlat/durdur ve ses kapısı (ses katmanındaki kaynak koruması nedeniyle `services/voice/` dışında).
  - `services/youtube-contract.js` — YouTube Distribution v1 sözleşmesi ve bağlantı rehberi verisi (saf).
  - `services/hud/routes-video-launch.js`, `apps/hud/video-launch.html` — Video Launch yüzeyi.
  - `tests/chatterbox-youtube.test.js`; belgeler: `CHATTERBOX-INSTALL-MANIFEST.md`, `CHATTERBOX-EXPERIMENTAL-LOCAL-POLICY.md`, `YOUTUBE-CONNECTION-WIZARD.md`, `YOUTUBE-UPLOAD-PUBLISH-CONTRACT.md`, `PHASE-REPORTS/2026-10-04-chatterbox-youtube-v1.md`.
- Değişenler: `services/core/tools.js` (`youtube_publish`: varsayılan `private`, `public` reddi, onaylı yerel seslendirme şartı), `services/hud-server.js` (`video-launch` route modülü), `apps/hud/assets/hud-i18n.js` (27 satır), `config/voice-pack-registry.json` (aday artık kurulu), `apps/hud/voice-packs.html`, ilgili testler.
- Repo dışı kurulum: `<MERGEN_HOME>/skills/chatterbox` (venv + model + duman testi çıktısı). Ürün bağımlılıkları değişmedi.
- **Yapılmayanlar:** video hattının bu sese bağlanması, Trend Radar iş onayı, asgari kapsamlı onay kapılı OAuth ucu, herkese açık yayın yürütmesi, asistan sesli yanıtının ana HUD'ye bağlanması. Gerçek OAuth, yükleme veya yayın yapılmadı.
- Resmi yeniden başlatma yapıldı (PID 21880); 90 sn gözlem farksız.
- Sonraki güvenli adım: yok (otomatik başlamaz).

### 2026-10-04 — Kokoro-Only Voice Consolidation (kısmi teslim)
- Yeni dosya: `tests/kokoro-only.test.js`; belge: `docs/PHASE-REPORTS/2026-10-04-kokoro-only-consolidation.md`.
- Değişenler: `services/voice/policy.js` (`voice-policy/3`: Kokoro 5 bağlam, dil/ses tablosu, `videoNarration`, Chatterbox devre dışı kaydı), `services/voice/preview.js` (9 dil, yazı sistemi kontrolü, asistan bağlamı), `services/voice/kokoro-adapter.js`, `queue.js` (bağlam iletimi), `contract.js`, `kokoro-manifest.js` (dil tablosu doğrulaması), `studio/voice.py` (dil → tek ses, karışım ve dil tahmini kaldırıldı, bağlam listesi), `config/kokoro-manifest.json`, `services/voice/chatterbox-policy.js` + `services/chatterbox-runtime.js` + `services/chatterbox-voice.js` (devre dışı), `services/voice/pack-registry.js` + `config/voice-pack-registry.json`, `services/hud/routes-video-launch.js`, `apps/hud/video-launch.html`, `apps/hud/voice-packs.html`, `apps/hud/assets/hud-i18n.js` (10 satır), ilgili testler.
- **Yapılmayanlar:** video render hattının Kokoro'ya bağlanması (`studio.py tts()`, `Studio.render`, ön kontrol yeteneği, iş onayı, kalite kapısı, Trend Radar neden kodları), asistan sesli yanıt için HUD anahtarı.
- Kokoro ses sunucusu ve Mergen resmi olarak yeniden başlatıldı (PID 8028). Chatterbox kurulumu silinmedi.
- Sonraki güvenli adım: yok (otomatik başlamaz).

### 2026-10-04 — Voice replies anahtarı (Aşama 1); İngilizce video canary (Aşama 2) başlamadı
- Yeni dosyalar: `apps/hud/assets/hud-voice-replies.js` (oturumluk sesli yanıt durumu ve istek akışı; test edilebilir modül), `tests/hud-voice-replies.test.js`.
- Değişenler: `apps/hud/index.html` (mevcut VOICE düğmesi oturumluk ve açık niyetli; kalıcı tercih kaldırıldı; READ ve sesli yanıt modül üzerinden), `apps/hud/assets/hud-vnext.js` (Ayarlar satırı), `apps/hud/assets/hud-i18n.js` (7 satır), `tests/voice-live-gate.test.js`.
- Sunucu tarafında değişiklik yok; yeni route yok; yeniden başlatma gerekmedi (statik HUD dosyaları). Canlı HUD yalnız GET ile doğrulandı: anahtar kapalı, istek yok.
- **Aşama 2 (onaylı İngilizce video seslendirme + yerel canary render) yapılmadı:** talimat metni "AŞAMA 2" başlığından hemen sonra kesikti; kurallar eksik olduğu için çekirdek video hattına dokunulmadı.
- Sonraki güvenli adım: yok (otomatik başlamaz).

### 2026-10-04 — Aşama 2: onaylı İngilizce video seslendirme + yerel canary KABLOLAMASI (gerçek render yok)
- Yeni dosyalar ve gerekçeleri:
  - `services/video/narration-contract.js` — video seslendirme isteğinin tek doğrulama noktası ve onay bağlama özeti (saf; `services/voice/` kaynak kısıtlarını bozmamak için ayrı klasör).
  - `services/video/render-gate.js` — tüm render girişlerinde ortak fail-closed kapı; ikinci bir onay sistemi değildir, mevcut onay kaydını isteğe bağlar.
  - `services/video/canary-lifecycle.js` — bellek içi canary durum makinesi (yeni tablo/DB yok; scheduler'a bağlı değil).
  - `services/video/quality-contract.js` — canary çıktısı kalite sözleşmesi (yalnız meta veri).
  - `tests/video-canary.test.js`, `docs/VIDEO-CANARY-CONTRACT.md`, `docs/PHASE-REPORTS/2026-10-04-kokoro-video-canary-wiring.md`.
- Değişenler (yalnız ek satır; mevcut davranış korunur): `services/studio.js`, `content-engine.js`, `longform.js`, `longform-pipeline.js`, `video-factory.js` (kapı çağrısı), `services/core/content-preflight.js` (`locale`, `VIDEO_LOCALE_NOT_SUPPORTED`), `services/voice/kokoro-adapter.js` (`videoGate`), `services/hud/routes-video-launch.js` (durumda `canary` alanı; yeni route yok), `apps/hud/video-launch.html` (durum kartı; görsel tasarım değişmedi), `apps/hud/assets/hud-i18n.js` (10 satır), `tests/helpers/video-preflight.js`.
- Commit'ler: `fedc972`, `29a02f1`, `cbb0335`. Tam test paketi 453/453. Yedek: `backups/manual/2026-10-04-1733-pre-kokoro-video-canary-wiring`.
- Resmi yeniden başlatma yapıldı (test modu → normal; son PID 20412). Canlı HUD yalnız GET ile doğrulandı; POST, onay isteği veya iş oluşturma yok.
- **Yapılmayanlar (bilinçli):** gerçek Kokoro video seslendirmesi, ffmpeg/alt süreç, MP4/ses çıktısı, `video_canary_render` aracının kaydı, kalıcı iş deposu, yükleme/OAuth/yayın, Trend Radar otomatik render.
- Sonraki güvenli adım: yok (otomatik başlamaz). Tek bir yerel canary render ayrı açık onay ister.

### 2026-10-04 — Canary Execution Enablement (araç kaydı, onay bağlama, bütçe, YouTube köken kapısı; gerçek render yok)
- Yeni dosyalar ve gerekçeleri:
  - `services/video/canary-tool.js` — `video_canary_render` aracının gövdesi: girdi doğrulaması ve mevcut onay kuyruğuna birebir/tek kullanımlık bağlama (`skill_factory_draft` ile aynı desen; yeni onay sistemi değil).
  - `services/video/canary-budget.js` — `local_kokoro_video_canary_v1` bütçe sözleşmesi (saf; uygun kalıcı yapı olmadığından kod sözleşmesi, tablo yok).
  - `tests/canary-execution.test.js`, `docs/PHASE-REPORTS/2026-10-04-canary-execution-enablement.md`.
- Değişenler: `services/core/tools.js` (yeni araç kaydı; `youtube_publish` köken kapısı — mevcut araç kaydı genişletildi), `services/youtube-contract.js` (`narrationProvenance`, `publishGate`), `services/hud/routes-video-launch.js` (durumda `canary.tool` / `budget` / `uploadState` / `publicPublishState`; yeni route yok), `apps/hud/video-launch.html` (salt-okunur satırlar, devre dışı "Request approval"; görsel tasarım değişmedi), `apps/hud/assets/hud-i18n.js` (10 satır), `tests/chatterbox-youtube.test.js`.
- Commit'ler: `02759af`, `7c15899`. Tam test paketi 461/461. Yedek: `backups/manual/2026-10-04-1900-pre-canary-execution-enablement`.
- Resmi yeniden başlatma yapıldı (test modu → normal; son PID 20280). Canlı HUD yalnız GET ile doğrulandı.
- **Yapılmayanlar (bilinçli):** aracın canlıda çağrılması, onay isteği, Kokoro seslendirmesi, ffmpeg/alt süreç, MP4, bütçe tüketimi, YouTube OAuth/yükleme/yayın.
- Açık konular (gerçek canary öncesi, ayrı karar): gerçek adaptörler ve `REAL_RENDER_ENABLED`, onay isteğini oluşturan akış, kalıcı bütçe tüketim kaydı, köken kaydını yazan render hattı.
- Sonraki güvenli adım: yok (otomatik başlamaz).

### 2026-10-05 — Real Canary Execution Adapter (varsayılan kapalı; gerçek onay/iş/seslendirme/render/çıktı yok)
- Yeni dosyalar ve gerekçeleri:
  - `services/video/canary-execution-adapter.js` — tek canary için dar yürütme sınırı (çalışma alanı, seslendirme, render, kalite, köken, temizlik planı). Mevcut Studio render girişini ve mevcut Kokoro adaptörünü kullanır; ikinci bir render motoru değildir.
  - `services/video/canary-plan.js` — değişmez yürütme planı ve 26 onay alanına birebir bağ.
  - `services/video/canary-reservation.js` — tek kullanımlık bütçe rezervasyonu; mevcut `ops_state` + `audit` (yeni tablo/migration yok).
  - `services/video/canary-draft.js` — onay taslağı önizlemesi (saf, salt-okunur).
  - `tests/canary-real-adapter.test.js`, `docs/REAL-CANARY-EXECUTION-ADAPTER.md`, `docs/PHASE-REPORTS/2026-10-05-real-canary-execution-adapter.md`.
- Değişenler: `services/video/canary-tool.js` (yürütme yolu kapalı modun arkasında; üretim davranışı aynı), `services/hud/routes-video-launch.js` (durumda `canary.execution` ve `canary.approvalDraft`; yeni route yok), `apps/hud/video-launch.html` (taslak satırları; görsel tasarım değişmedi), `apps/hud/assets/hud-i18n.js` (9 satır), `tests/video-canary.test.js`, `tests/canary-execution.test.js`.
- Commit'ler: `2f74ed5`, `5b8d0ea`. Tam test paketi 470/470. Yedek: `backups/manual/2026-10-05-0705-pre-real-canary-execution-adapter`.
- Resmi yeniden başlatma yapıldı (test modu → normal; son PID 23160). Canlı HUD yalnız GET ile doğrulandı.
- **Yapılmayanlar (bilinçli):** gerçek onay isteği, rezervasyon, iş, Kokoro seslendirmesi, ffmpeg/alt süreç, MP4/ses çıktısı, yürütme modunun açılması, `studio.py` değişikliği, YouTube OAuth/yükleme/yayın.
- Açık konular (gerçek canary öncesi, ayrı karar): render girişinin önceden üretilmiş sesi kabul etmesi, render girdisi ve senaryo metni kaynağının onaya bağlanması, gerçek ölçüm aracı, temizlik yürütücüsü, onay isteği akışı ve taslak formu.
- Sonraki güvenli adım: yok (otomatik başlamaz).

### 2026-10-05 — Canary Runnable Pipeline (teknik olarak hazır; kapılar kapalı; gerçek yürütme yok)
- Yeni dosyalar ve gerekçeleri:
  - `studio/canary_bridge.py` — önceden üretilmiş yerel Kokoro sesini mevcut render yoluna veren dar köprü (yalnız standart kütüphane). `studio.py` içine gömülmedi ki normal render yolu bu kodu hiç yüklemesin.
  - `services/video/canary-narration-input.js` — `ApprovedNarrationInput` sözleşmesi ve dosya doğrulaması.
  - `services/video/canary-scene-manifest.js` — deterministik sahne manifesti ve onaylı yerel varlık kaydı.
  - `services/video/canary-pipeline.js` — parça-metni çözücü, ffprobe ölçüm adaptörü, temizlik yürütücüsü.
  - `tests/canary-runnable-pipeline.test.js`, `tests/fixtures/canary_bridge_selftest.py`, `docs/CANARY-RUNNABLE-PIPELINE.md`, `docs/PHASE-REPORTS/2026-10-05-canary-runnable-pipeline.md`.
- Değişenler: `studio/studio.py` (3 dar düzenleme; normal yol aynı), `services/video/canary-execution-adapter.js`, `canary-tool.js` (bağlayıcı olmayan `scriptSource` / `scenePreset`), `canary-draft.js` (form sözleşmesi, canary ön kontrolü), `services/hud/routes-video-launch.js` (yeni salt-okunur, yalnız yerel `GET /api/video-launch/canary-draft`), `apps/hud/video-launch.html` (form; görsel tasarım değişmedi, mevcut alan stili form girdilerine uygulandı), `apps/hud/assets/hud-i18n.js` (11 satır) ve ilgili testler.
- Commit'ler: `2a4e16d`, `cb8ed6d`. Tam test paketi 480/480. Yedek: `backups/manual/2026-10-05-0804-pre-canary-runnable-pipeline`.
- Resmi yeniden başlatma yapıldı (test modu → normal; son PID 2516). Canlı HUD yalnız GET ile doğrulandı; form düğmesine canlıda tıklanmadı.
- **Yapılmayanlar (bilinçli):** gerçek onay isteği, rezervasyon, Kokoro seslendirmesi, ffmpeg/ffprobe, MP4, temizlik yürütmesi, kapıların açılması, onay gönderim ucu, YouTube OAuth/yükleme/yayın.
- Bulgu (ayrı iş): mevcut `tests/f4-longform-pipeline.test.js` geçici klasöre karşı gerçek `longform.py render` süreci başlatıyor (seslendirme engelinde duruyor). Test hijyeni olarak düzeltilmesi önerilir; bu görevde dokunulmadı.
- Sonraki güvenli adım: yok (otomatik başlamaz).

### 2026-10-05 — Full Capability Weekend Test Mode (etkin; gerçek dış etki yok)
- Yeni dosyalar ve gerekçeleri:
  - `services/core/weekend-test-policy.js` — test modu politikası ve araç kapısı. Mevcut onay kuyruğunu, cost guard'ı ve `ops_state`/`audit` yapısını kullanır; ikinci bir onay veya bütçe sistemi değildir.
  - `services/video/canary-gate-token.js` — kod kapıları kapalıyken tek onaylı canary için bellek içi tek seferlik belirteç.
  - `services/connector-governance.js` — bağlayıcı araç sınıflandırması (saf).
  - `scripts/weekend-test-mode.js` — modu yalnız insan kararıyla, Mergen kapalıyken başlatır/bitirir.
  - `tests/weekend-test-mode.test.js`; belgeler: `FULL-CAPABILITY-WEEKEND-TEST-MODE.md`, `COST-GUARDRAILS.md`, `CONNECTOR-GOVERNANCE.md`, `TRADING-STATUS.md`, `SKILL-FACTORY-GOVERNANCE.md`, `docs/PHASE-REPORTS/2026-10-05-full-capability-weekend-test-mode.md`.
- Değişenler (dar eklemeler): `services/core/agent.js` (araç kapısı çağrısı; onaylı karar `approved` taşır), `core/llm.js` (çağrı tavanı), `operator/cost-guard.js` (haftalık kapsam), `youtube-contract.js` + `youtube.js` (amaç/kapsam), `trader.js` (durum alanı, hata metni), `watchdog.js` (bekleme penceresi, kayıtsız hedef), `video/canary-execution-adapter.js`, `canary-pipeline.js`, `canary-tool.js`, `canary-draft.js`, `studio/canary_bridge.py` (belirteç), `hud/routes-video-launch.js` (durum + `POST /api/video-launch/canary-submit`, yalnız yerel), `apps/hud/video-launch.html`, `hud-i18n.js` (19 satır) ve ilgili testler.
- Commit: `a6eee5d`. Tam test paketi 485/485. Yedek: `backups/manual/2026-10-05-1236-pre-full-capability-weekend-test`.
- Etkinleştirme (Mergen kapalıyken): mod kaydı, Shadow kapsamları, 3 maliyet bütçesi satırı. Son PID 15260.
- **Yapılmayanlar (bilinçli):** gerçek canary, onay isteği, rezervasyon, OAuth, yükleme, bağlayıcı yazımı, paper oturumu, ürün üretimi; workflow duraklatma; workflow maliyet ölçümü; sosyal sözleşmeler; kod kapılarının açılması.
- Sonraki güvenli adım: yok (otomatik başlamaz). Sıradaki: katalogdan ayrıca onaylanmış bir test (tercihen Test 1).

### 2026-10-05 — Test yalıtımı: `f4-longform-pipeline` gerçek Python render başlatmıyor
- Sorun: `f4-longform-pipeline` testi her çalıştırmada iki gerçek `longform.py render` alt süreci başlatıyordu. Kök neden: gerçek `Studio` kurulurken başlayan 20 sn'lik "yarım kalan işleri kuyruğa geri al" zamanlayıcısı, önceki testlerin bıraktığı kayıtları, test yardımcısının açık bıraktığı sahte seslendirme/render izniyle render'a gönderiyordu.
- Düzeltme (yalnız test kodu): test izni gerçek Studio yolundan önce geri alınıyor (`restoreNarrationForTest`, `tests/helpers/video-preflight.js`); kurtarma zamanlayıcısı testte yakalanıp iptal ediliyor; dosya kapsamlı alt süreç sayacı her denemeyi reddediyor ve sıfır deneme doğrulanıyor. İki yeni test eklendi.
- Değişmeyenler: production render davranışı, `services/studio.js`, `studio/studio.py`, `studio/longform.py`, `REAL_RENDER_ENABLED`, `EXECUTION_MODE`, video/ses politikası, canary ve Weekend Test Mode. Yeni dosya yok.
- Doğrulama: geçici süreç izleyicisiyle düzeltme öncesi iki Python başlatması, sonrası Python/ffmpeg başlatması yok; test dosyası süresi ~21,7 sn → ~0,8 sn. Tam test paketi 487/487.

### 2026-10-05 — İlk gerçek yerel canary + Maximum Capability yetenek matrisi
- **Canary:** içerik kaydı `content:57` ve onay #59 oluşturuldu; kullanıcı HUD'da onayladı; gerçek çalıştırma başarılı (51,17 sn, kalite geçti). Tek hak kullanıldı. Rapor: `docs/PHASE-REPORTS/2026-10-05-first-real-local-canary-execution.md`.
- Yeni dosyalar ve gerekçeleri:
  - `services/capability-matrix.js` — 19 alanı altı durumdan tam biriyle gösteren salt-okunur matris. Mevcut guard, onay kuyruğu, test modu ve video kapılarını yalnız okur; ikinci bir politika sistemi değildir.
  - `apps/hud/capabilities.html` — tek yetenek durumu sayfası (GET-only; düğme yok).
  - `tests/capability-matrix.test.js`; belgeler: `MAXIMUM-CAPABILITY-ACTIVATION.md`, `WORKFLOW-GOVERNANCE.md`, iki faz raporu.
- Değişenler: `services/core/agent.js` (çalışan onay için ikinci karar yok sayılır), `services/hud/routes-ops.js` (`GET /capabilities`, `GET /api/capabilities`), `apps/hud/operations.html` (bağlantı), `hud-i18n.js` (33 satır), üç canary testi (üretim kökünün yokluğu yerine "test bir şey oluşturmadı" doğrulaması).
- Commit'ler: `339de69`, `fdd23eb` + belge commit'i. Tam test paketi 493/493. Yedek: `backups/manual/2026-10-05-1833-pre-maximum-capability-activation`.
- **Canlıya alınmadı:** yeniden başlatma oturum izniyle reddedildi. Çalışan süreç (PID 15260) eski kodu kullanıyor; `/capabilities` canlıda 404 verir. Mergen kullanıcı tarafından yeniden başlatılınca yüklenir.
- **Yapılmayanlar (bilinçli):** genel render kapısının açılması; sosyal/mağaza/ödeme/broker/analitik adaptörleri; workflow başına maliyet ve süre ölçümü; OAuth; yükleme; bağlayıcı yazımı; paper oturumu.
- Sonraki güvenli adım: yok (otomatik başlamaz).

### 2026-10-06 — %10 kota sprinti: Kokoro otomatik başlatma, manifesto, yükleme bağlama, paper sözleşmesi
- Yeni dosyalar ve gerekçeleri:
  - `services/kokoro-runtime.js` — yerel ses sunucusunu Mergen ile birlikte başlatır ve izler (3 yeniden başlatma, 10 sn bekleme, döner log). Mevcut `chatterbox-runtime` desenini izler; zamanlanmış görev oluşturmaz.
  - `scripts/capability-manifesto.js` + `docs/CAPABILITY-MANIFESTO.md` — manifestoyu çalışan Mergen'in `/api/capabilities` çıktısından üretir (yalnız GET; commit atmaz).
  - `services/youtube-binding.js` — çıktı–içerik–köken bağlama, private yükleme şablonu, amaç şablonları (saf; mevcut `youtube-contract` denetimlerini kullanır).
  - `services/paper-trade-contract.js` — paper oturumu risk ve onay sözleşmesi (saf).
  - `tests/quota-sprint.test.js` (8 test); belgeler: `KOKORO-AUTO-START.md`, `YOUTUBE-UPLOAD-BINDING.md`, `YOUTUBE-ANALYTICS-COMMENTS-OAUTH.md`, `PAPER-TRADE-APPROVAL-CONTRACT.md`, `docs/PHASE-REPORTS/2026-10-06-maximum-impact-10-quota-sprint.md`.
- Değişenler: `app.js` (CRLF korunarak 4 dar ekleme: çalışma zamanı, `bootStep('kokoro')`, test modunda atlama, kapanışta sonlandırma), `services/capability-matrix.js` (Kokoro satırında otomatik başlatma durumu).
- **Canlıya alınmadı:** Kokoro otomatik başlatma Mergen yeniden başlatılınca etkinleşir. Bağlama ve paper sözleşmeleri araçlara bağlı değildir.
- **Yapılmayanlar:** manifesto için otomatik commit/hook; analitik/yorum adaptörleri ve ayrı izin ekranı; workflow maliyet ölçümü; OAuth; yükleme; paper oturumu; yeniden başlatma ve gözlem.
- Sonraki güvenli adım: yok (otomatik başlamaz).

### 2026-10-06 — %9 kota final sprinti: Kokoro doğrulama, manifesto hook'u, workflow maliyet atfı
- Yeni dosyalar ve gerekçeleri:
  - `services/operator/workflow-cost.js` — workflow başına LLM/süre ölçümü (mevcut `ops_state`; yeni tablo yok).
  - `scripts/hooks/post-commit` — manifesto güncelleme hook'unun izlenen kopyası (`.git/hooks` sürümlenmez).
  - Belgeler: `WORKFLOW-COST-ATTRIBUTION.md`, `docs/PHASE-REPORTS/2026-10-06-9-quota-final-sprint.md`.
- Değişenler: `services/kokoro-runtime.js` (model kökü açıkça verilir; doğrulanmamış model hazır sayılmaz), `services/core/scheduler.js` ve `services/core/llm.js` (birer satırlık ölçüm çağrısı), `services/hud/routes-ops.js` (`GET /api/workflow-cost`), `scripts/capability-manifesto.js` (otomasyon notu), `tests/quota-sprint.test.js` (+2 test).
- Yerel ayar: `.git/hooks/post-commit` kuruldu (commit sonrası manifesto; yalnız durum değiştiyse ayrı commit).
- **Yapılmayanlar:** Adım 3 (yükleme bağlamanın araca/onay kuyruğuna/HUD formuna bağlanması), Adım 4 (analitik/yorum amaçlarının HUD'dan etkinleştirilmesi), Adım 5 (paper sözleşmesinin trader'a bağlanması); yeniden başlatma, gözlem, canlı tarayıcı doğrulaması.
- Sonraki güvenli adım: yok (otomatik başlamaz).

### 2026-10-06 — %9 kota final sprinti, 2. bölüm: yükleme bağlama, YouTube amaçları, paper oturumu
- Yeni dosyalar ve gerekçeleri:
  - `services/activation-tools.js` — üç sözleşmeyi mevcut onay kuyruğuna bağlayan üç `internalOnly` araç ve trader emir kapısı. Mevcut `ops_state` kullanılır; yeni tablo yok.
  - `apps/hud/activation.html` — üç istek formu (yalnız onay isteği oluşturur).
  - `tests/activation-tools.test.js` (4 test); belgeler: üç aktivasyon belgesi, `docs/PHASE-REPORTS/2026-10-06-9-quota-final-sprint-part2.md`.
- Değişenler: `core/tools.js` (araç kaydı), `trader.js` (oturum kapısı, daha sıkı risk, emir sayacı — oturum yokken davranış aynı), `youtube-contract.js` + `youtube.js` (onayla etkinleştirilmiş amaçlar), `hud/routes-ops.js` (`/activation`, durum ve istek route'ları; istek yalnız yerel), `hud-i18n.js` (19 satır), `tests/weekend-test-mode.test.js` (iki sabitlenmiş kaynak satırı yeni biçime güncellendi).
- **Canlıya alınmadı** (yeniden başlatma bekliyor). Hiçbir istek oluşturulmadı, hiçbir araç çalıştırılmadı.
- **Uygulanmayanlar:** analitik/yorum adaptörleri; HUD'da ayrı private yükleme formu; oturumu erken bitirme ve bağlamayı geri alma araçları.
- Sonraki güvenli adım: yok (otomatik başlamaz).

### 2026-10-06 — HUD navigasyonu: yeni sayfalar kenar tepsisinde
- Ana HUD kenar tepsisinin SYSTEM grubuna üç giriş eklendi: Yetenek Durumu (`/capabilities`), Aktivasyon İstekleri (`/activation`), Video Launch (`/video-launch`). Mevcut işaretleme deseni, mevcut sınıflar ve mevcut çeviri anahtarları kullanıldı; üç yeni çizgi ikon (`t-caps`, `t-activate`, `t-launch`) eklendi. Yeni dosya yok.
- Değişenler: `apps/hud/index.html` (3 giriş + 3 ikon), `tests/hud-density-nav.test.js` ve `tests/hud-vnext.test.js` (giriş sayısı 19 → 22, yol ve grup listeleri).
- Eklenmeyenler: `/workflow-cost` bağlantısı (sayfa yok, yalnız `GET /api/workflow-cost`); ayrı breadcrumb (sayfalarda mevcut "← HUD" bağlantısı duruyor); uzak mobil sayfa (`m.html`) menüsü (o sayfa bilinçli olarak sınırlı); Onaylar ve Operasyonlar için yeni giriş (Operasyonlar zaten tepside).
- Doğrulama: tam paket 507/507; canlı HUD'da (yalnız GET, eylemsiz tıklanabilirlik denetimi) en/tr/ar × 375/720/1280/1440: 12/12 — 22 giriş, üç yeni giriş tıklanabilir, Arapça RTL, GET dışı istek 0, sayfa hatası 0. İzole test sunucusunda tepsi girişleri (eskiler dahil) bir katmanın altında kaldığı için tıklanabilirlik orada doğrulanamadı.

### 2026-10-06 — %4 kota final sprinti: YouTube salt-okunur adaptörleri, workflow maliyeti ve video kalite sayfaları
- Yeni dosyalar ve gerekçeleri:
  - `services/youtube-readonly.js` — analitik ve yorum okuma adaptörleri (yalnız GET; etkin amaç ve bağlı kanal olmadan çağrı yok). Mevcut YouTube servisinin anahtar yenilemesini kullanır.
  - `services/video-quality.js` — canary köken kayıtlarından salt-okunur kalite özeti.
  - `apps/hud/insights.html` — `/workflow-cost` ve `/video-quality` için tek salt-okunur sayfa.
  - `tests/insights.test.js` (6 test); belgeler: dört yeni belge, `docs/PHASE-REPORTS/2026-10-06-4-quota-final-sprint.md`.
- Değişenler: `services/operator/workflow-cost.js` (`rangeSummary`; temizlik düzeltmesi), `services/hud/routes-ops.js` (4 GET route), `hud-i18n.js` (19 satır).
- **Canlıya alınmadı** (yeniden başlatma bekliyor). Adaptörler hiçbir araca bağlı değil ve gerçek API'ye karşı denenmedi.
- **Uygulanmayanlar:** adaptörleri çağıran araç/sayfa; workflow tipi, tarih ve tür filtreleri; çözünürlük; kenar tepsisinde bu sayfalar için giriş.
- Sonraki güvenli adım: yok (otomatik başlamaz).

### 2026-10-06 — HUD iyileştirme önerileri (yalnız belge)
- `docs/HUD-IMPROVEMENT-PROPOSALS.md` eklendi: altı öneri (widget sistemi, tema, bildirimler, komut paleti, grafikler, klavye kısayolları), öncelik matrisi ve yol haritası. Hiçbiri uygulanmadı; kod veya test değişmedi. Gelecekteki "HUD güncellemeleri" için başvuru kaynağıdır.

### 2026-10-06 — %3 kota HUD iyileştirmeleri: klavye kısayolları ve maliyet grafiği
- Yeni dosyalar ve gerekçeleri: `apps/hud/assets/hud-keys.js` (yalnız gezinme kısayolları; ağ isteği yok), `tests/hud-keys.test.js` (4 test); belgeler: `HUD-KEYBOARD-SHORTCUTS.md`, `HUD-WORKFLOW-COST-CHART.md`, `HUD-DARK-LIGHT-MODE.md`, `docs/PHASE-REPORTS/2026-10-06-3-quota-hud-improvements.md`.
- Değişenler: `apps/hud/index.html`, `capabilities.html`, `activation.html`, `insights.html` (birer betik etiketi; `insights.html` içinde SVG çubuk grafik), `hud-i18n.js` (2 satır).
- **Yapılmayanlar:** Dark/Light mod (`CLAUDE.md` §2 ile çelişir; ayrıntı `HUD-DARK-LIGHT-MODE.md`); kısayolların diğer alt sayfalara yüklenmesi; video kalite kartlarına ikon/eğilim.
- Kısayollar canlıda (statik dosya). Grafik, `/workflow-cost` route'u yeniden başlatmayla yüklenince görünür.

### 2026-10-06 — HUD tema sistemi (Dark / Light / Auto)
- `CLAUDE.md` §2 kullanıcı kararıyla güncellendi: renkler artık tema sistemiyle yönetilir; koyu tema varsayılan ve değişmedi.
- Yeni dosyalar ve gerekçeleri: `apps/hud/assets/hud-theme.css` (açık tema değişkenleri, tema düğmesi stili), `apps/hud/assets/hud-theme.js` (tercih, sistem tercihi, düğme), `tests/hud-theme.test.js` (4 test), `docs/HUD-THEME-SYSTEM.md`.
- Değişenler: 26 alt sayfanın `<head>` bölümüne iki etiket; `hud-i18n.js` (3 satır); `CLAUDE.md` §2.
- **Yapılmayanlar:** ana HUD, `/approvals`, `/login` ve uzak mobil sayfa; değişken adlarının yeniden adlandırılması; satır içi stillerin ve sabit renklerin kaldırılması; açık temanın sayfa sayfa gözle incelenmesi.
- Doğrulama: tam paket 521/521; canlıda 23 sayfa × 2 tema ve 12 dil/genişlik bileşimi.

### 2026-10-06 — HUD tema sistemi geri alındı
- Tema commit'i `7d29761` geri alındı: `hud-theme.css`, `hud-theme.js` ve `tests/hud-theme.test.js` silindi; 26 alt sayfadan tema etiketleri ve 3 çeviri satırı kaldırıldı; `CLAUDE.md` §2 önceki metnine döndü (HUD renkleri değişmez).
- Yeni dosya: `docs/HUD-THEME-REMOVAL.md`. `HUD-THEME-SYSTEM.md` "geri alındı" olarak işaretlendi (tarihsel kayıt).
- Doğrulama: tam paket 517/517; canlıda 23 alt sayfa koyu, tema düğmesi yok; 12 dil/genişlik bileşimi.

### 2026-10-07 — Türkçe ses: yerel tanıma ve konuşma
- Yeni dosyalar ve gerekçeleri: `studio/voice_tr.py` (Piper ile Türkçe konuşma, faster-whisper ile Türkçe tanıma; ağ yok), `services/voice-tr.js` (sarmalayıcı), `apps/hud/voice-tr.html`, `tests/voice-tr.test.js`, `docs/VOICE-TR.md`.
- Değişenler: `services/hud/routes-ops.js` (`/voice-tr` ve üç uç; POST'lar yalnız yerel).
- Yeni Python paketi (kullanıcı izniyle): `piper-tts` 1.8.0 — **GPL-3.0-or-later**; ayrı süreç olarak çalışır. Ses modeli depo dışında.
- Kokoro ses politikası değişmedi (Türkçe orada hâlâ yalnız metin). Mikrofonla canlı deneme yapılmadı; sayfa yeniden başlatma sonrası açılır.

### 2026-10-09 — Ofis belgesi üretimi (Excel, Word, PowerPoint, PDF)
- Yeni dosyalar ve gerekçeleri: `studio/office.py` (openpyxl, python-docx, python-pptx, reportlab ile yerel üretim; ağ yok), `services/office.js` (tanım doğrulama, güvenli çıktı yolu, sarmalayıcı, `office_create` aracı), `tests/office.test.js` (4 test).
- Değişenler: `services/core/tools.js` (araç kaydı; yazma riskli, onay kuyruğundan geçer).
- Yeni Python paketleri (kullanıcı izniyle, Studio ortamına): openpyxl 3.1.5 (MIT), python-docx 1.2.0 (MIT), python-pptx 1.0.2 (MIT), reportlab 5.0.1 (BSD). `package.json` değişmedi.
- Çıktı yalnız çalışma alanındaki `office/` klasörüne yazılır; mevcut dosyanın üzerine yazılmaz; hiçbir yere gönderilmez.
- Doğrulama: gerçek üretim denemesi (geçici dizinde dört dosya; Türkçe karakterler, tablo, Excel çubuk grafiği; dosyalar geri okunarak doğrulandı). Tam paket 525/525. **Canlıda yeniden başlatma sonrası etkin**; Mergen ajanı üzerinden uçtan uca denenmedi.

### 2026-10-09 — Master plan taslağı (yalnız belge)
- `docs/MASTER-PLAN.md` eklendi: fazlar, eklenecek özellikler, kademeli özerklik önerisi, arayüz değişiklikleri, pasif özelliklerin kaderi, açık kaynak adayları ve lisans durumu, riskler ve karar bekleyen sorular. **Taslaktır**; hiçbir maddesi onaylanmadan uygulanmaz. Kod değişmedi.

### 2026-10-09 — Kalıcı izin sistemi
- Yeni dosyalar ve gerekçeleri: `services/core/standing-approvals.js` (araç bazlı ön-onay; mevcut `ops_state`, yeni tablo yok), `apps/hud/permissions.html`, `tests/standing-approvals.test.js` (5 test), `docs/STANDING-APPROVALS.md`.
- Değişenler: `services/core/agent.js` (onay riskli araçta önce kalıcı izne bakılır; dış içerik sonrası kullanılmaz), `services/hud/routes-ops.js` (`/permissions`, liste, verme ve geri alma; yazmalar yalnız yerel).
- Kalıcı izne kapalı kalanlar: güvenlik araçları ve birebir onaya bağlı araçlar (kullanıcı kararından sapma; belgede gerekçeli).
- Tam paket 530/530. Canlıda yeniden başlatma sonrası etkin.

### 2026-10-09 — Dosya ekleme, başlatıcı ve otomatik başlatma
- Dosya ekleme: `services/attachments.js`, `studio/attach_read.py`, `apps/hud/assets/hud-attach.js`, `tests/attachments.test.js`; `attachment_list` / `attachment_read` araçları; `POST /api/attach` (yalnız yerel). Yeni Python paketi: pypdf 6.19.0 (BSD-3).
- Başlatıcı: `scripts/mergen-launch.ps1` (Mergen + Edge uygulama modunda kenarsız tam ekran), `scripts/mergen-autostart.ps1` (Başlangıç klasörü kısayolu; kayıt defteri/görev/servis yok). Kısayol kullanıcı isteğiyle **kuruldu**.
- Weekend Test Mode kullanıcı isteğiyle kapatıldı (2026-10-09 07:42). Mergen başlatıcıyla başlatıldı.
- Ayrıntı: `docs/AUTOSTART-AND-ATTACHMENTS.md`. Tam paket 534/534.

### 2026-10-09 — Ana sohbette Türkçe ses ve yerel render modu
- Türkçe ses: `apps/hud/assets/hud-voice-tr.js` (ana HUD giriş kutusunda TR bas-konuş düğmesi; yanıt yerelde Türkçe seslendirilir), `tests/hud-voice-tr.test.js`. Mevcut mikrofon ve Kokoro ses politikası değişmedi.
- Yerel render modu: `services/video/render-mode.js`, `tests/render-mode.test.js`, `docs/LOCAL-RENDER-MODE.md`; değişenler `canary-tool.js`, `canary-reservation.js`, `routes-video-launch.js`, `routes-ops.js`, `capability-matrix.js`, `permissions.html`. Varsayılan kapalı; her render onaylı; üç kod kapısı kapalı kalır.
- Tam paket 540/540. Render modu canlıda yeniden başlatma sonrası; gerçek render bu modla denenmedi.

### 2026-10-09 — "Hey Mergen" uyandırma sözcüğü ve düğmesiz Türkçe sesli yanıt
- Uyandırma: mevcut yerel sidecar (`sidecars/wake_sidecar.py`; Vosk + faster-whisper) artık Mergen ile birlikte başlar: `services/wake-runtime.js` (3 yeniden başlatma, 10 sn bekleme; test modunda ve kill switch açıkken başlamaz; `MERGEN_WAKE_AUTOSTART=0` kapatır). `app.js`: çalışma zamanı, `bootLater('wake')`, kapanışta sonlandırma. Zamanlanmış görev oluşturulmaz.
- Sidecar: Türkçe yanıt artık Mergen'in yerel Türkçe sesiyle (`/api/voice-tr/speak`) hoparlörden okunur (`speak_tr`).
- TR düğmesi kaldırıldı: `hud-voice-tr.js` artık yalnız mevcut mikrofonla başlayan isteğin Türkçe yanıtını seslendirir.
- Mikrofon **sürekli açıktır** (uyandırma tespiti yerelde); komut sesi mevcut `/api/stt` yoluyla yazıya dökülür (birincil Gemini, yedek yerel).
- Doğrulama: sidecar gerçek olarak başlatıldı ("Dinliyorum: Hey Mergen", dahili mikrofon) ve durduruldu; tam paket 543/543. Uyandırma sözcüğünün sesle tetiklenmesi denenmedi.

### 2026-10-09 — B1 devamı: render süre aralığı ve otomatik içerik hattı
- Süre aralığı 45–60 → **20–90 sn**; 1100 → 1300 karakter, 8 → 10 parça. Değişenler: `canary-budget.js`, `quality-contract.js`, `canary-tool.js`, `canary-narration-input.js`, `narration-contract.js`, `canary-draft.js`, `studio/canary_bridge.py`, `hud-i18n.js` (etiket). Politika kimliği ve üç kod kapısı değişmedi.
- Yeni dosyalar ve gerekçeleri: `services/video/auto-render.js` (yerel render modu açıkken `content_render` çağrısını onay kuyruğundaki `video_canary_render` isteğine çevirir; kendisi render etmez), `tests/auto-render.test.js` (5 test).
- Değişenler: `services/core/tools.js` (`content_render`), `services/core/agent.js` (araç bağlamına `requestApproval`), `services/content-engine.js` (içerik planı varsayılan dili İngilizce).
- **Türkçe video seslendirme (B6) kapsam dışı**: kullanıcı kararıyla tüm videolar İngilizce. Studio, uzun video ve `create_video` hatları bağlanmadı; kapalı kalır.
- Tam paket 548/548. Canlıda yeniden başlatma sonrası etkin. Gerçek render yeni aralıkla ve otomatik hat üzerinden **denenmedi**. Ayrıntı: `docs/LOCAL-RENDER-MODE.md`.

### 2026-10-09 — Oturum devir notu ve sıkıştırma kancası
- Yeni dosyalar ve gerekçeleri: `docs/SESSION-HANDOFF.md` (yeni oturuma verilecek tek dosya: kullanıcı kararları, güvenlik sınırları, tuzaklar, tamamlananlar, sıradaki işler), `scripts/session-handoff.js` (belgenin §0 bloğunu depo durumuyla yeniler; oturum dökümünden kullanıcı mesajlarını ve son özeti redakte ederek git dışındaki `data/handoff/` altına yazar; ağ, commit ve süreç başlatma yok), `.claude/settings.json` (Claude Code **PreCompact** ve **PostCompact** kancaları; yalnız bu betiği çalıştırır).
- Değişen: `CLAUDE.md` (açılış okuma sırasına devir notu eklendi). Mergen çalışma zamanı kodu değişmedi; yeniden başlatma gerekmez.
- Sınır: kanca §0'ı ve döküm çıktısını otomatik tazeler; kararlar ve sıradaki işler (§1–§8) elle güncellenir. Kanca ayarı yeni açılan oturumlarda yüklenir.
- Doğrulama: betik sahte PreCompact/PostCompact girdisiyle çalıştırıldı (çıkış 0; §0 yenilendi; 80 mesaj + özet yazıldı). Gerçek bir sıkıştırmada tetiklenmesi henüz **gözlenmedi**.

### 2026-10-09 — Otomatik render hattı: aynı anda tek istek
- Kullanıcı isteği: art arda verilen ikinci onay boşa gitmesin. `services/video/auto-render.js` artık bekleyen bir `video_canary_render` isteği (HUD formundan açılmış olsa da) veya çalışan bir render varken yeni istek açmaz; önceki sonuçlanınca sıradaki açılabilir. Günlük tavan yalnız kullanılan hakkı sayar.
- Değişenler: `services/video/auto-render.js`, `tests/auto-render.test.js`, `docs/LOCAL-RENDER-MODE.md`. Yeni dosya yok. Tam paket 548/548. Canlıda yeniden başlatma sonrası etkin.
- Sonuç: günlük workflow bir çalıştırmada yalnız ilk fikir için istek açar; ertelenen fikir kendiliğinden yeniden denenmez.

### 2026-10-09 — Tema turu 1/3 ve 2/3: tepsi X düğmesi kaldırıldı, temalı pencereler
- **C5:** tepsideki kapatma (X) düğmesi, işleyicisi, ikonu ve stili kaldırıldı (`index.html`, `hud-vnext.js`, `hud-vnext.css`). Tepsi tutamağa yeniden basarak, Escape ile, dışarı tıklayarak (sabit değilse) veya fare ayrılınca kapanır.
- **C6:** yeni dosya `apps/hud/assets/hud-dialog.js` (gerekçe: tarayıcının açık renkli `confirm/alert/prompt` pencereleri yerine tek, tema değişkenlerini kullanan bileşen; yalnız görünüm, ağ ve depolama yok) ve `tests/hud-dialog.test.js` (3 test). 13 sayfa ve `mergen-session.js` içindeki 31 çağrı bileşene çevrildi; 32 HUD sayfasının hepsi bileşeni yükler.
- Davranış: onay penceresinde ilk odak **Vazgeç** düğmesinde; Escape = vazgeç; odak tuzağı; kapanınca odak geri döner; metin HTML olarak yorumlanmaz; aynı anda tek pencere. Kill switch ve oturum onayı (428) bileşen yüklenemezse tarayıcının kendi penceresine düşer.
- `hud-i18n.js`: `Confirm` ve `OK` satırları (12 dil). Çeviri kataloğunu yüklemeyen Türkçe sayfalarda düğmeler yerleşik Türkçe etiket kullanır.
- Doğrulama: tam paket 552/552. Canlı HUD'da (statik dosya; yeniden başlatma gerekmez) `/permissions` ve ana ekranda pencere betikle açılıp Escape/Enter ile kapatıldı: koyu görünüm, odak, sıralama ve dönüş değerleri doğru. **Hiçbir gerçek eylem düğmesine basılmadı**; 13 sayfanın her birindeki çağrı tek tek tıklanarak denenmedi (sözdizimi ve çağrı biçimi testle denetlenir).
- Kalan (3/3): Dark/Light mod.

### 2026-10-09 — Master plan §15: kanal, video hatları, trade ve Polymarket kararları (yalnız belge)
- `docs/MASTER-PLAN.md` §15 eklendi: dört marka/kanal kararı, Studio/uzun video/`create_video` hatlarının bağlanması için koddan doğrulanan durum ve gerekenler (Faz B1b), kişisel yapıda gerçek trade için Faz T, Polymarket'in eklenmemesi ve güncel sıra. **Kod değişmedi.**
- Bağlama işi bu turda **yapılmadı**: ses politikası, içerik ön kontrolü ve render kapısını değiştirir; ağ kullanımı, onay modeli ve `create_video` için kullanıcı kararı bekler.

### 2026-10-09 — B1b: Studio ve uzun video hatları yerel render moduna bağlandı; create_video kaldırıldı
- Kullanıcı kararları: render sırasında ağ kullanımı serbest; yerel render için kalıcı izin (günlük tavan 6); `create_video` kaldırılsın.
- Yeni dosyalar ve gerekçeleri: `services/video/render-ticket.js` (onaya bağlı, tek kullanımlık, storyboard özetine bağlı render bileti; canary belirtecinin Studio karşılığı), `services/video/studio-render.js` (denetimler, yetkilendirme, `video_studio_render` araç gövdesi), `studio/render_ticket.py` (Python tarafında ikinci doğrulama), `tests/studio-render.test.js` (5 test), `docs/STUDIO-RENDER.md`.
- Değişenler: `render-gate.js` (mod açıkken senaryo ve "render'ı onayla" girişleri; `studio.render` hariç), `content-preflight.js` (mod açıkken seslendirme yeteneği), `studio.js` (bilet tüketimi, işaret dosyası, model kökü), `longform.js` ve `longform-pipeline.js` (HUD onayı bilet verir), `studio/studio.py` ve `longform.py` (biletle yerel Kokoro), `tools.js` (`video_studio_render`), `standing-approvals.js` (araca özel tavan 6/20), `render-mode.js` (varsayılan günlük tavan 3 → 6), `crew.js`.
- Kaldırılanlar: `services/video-factory.js`, `create_video` aracı, `app.js` ve `content-engine.js` içindeki bağlantıları (eski bulut sesli motor). `ENTRY_POINTS` 13 → 11.
- Üç kod kapısı kapalı kalır. Yükleme/yayın eklenmedi.
- Doğrulama: tam paket (aşağıdaki commit'teki sayı); geçici dizinde gerçek yerel Kokoro seslendirmesi biletle geçti, biletsiz ve bulut ses adıyla reddedildi. **Uçtan uca Studio/uzun video render'ı çalıştırılmadı**; canlıda yeniden başlatma sonrası etkin. Haftada 3 uzun video zamanlaması kurulmadı.

### 2026-10-09 — Sosyal medya görseli ve karusel üretimi (ilk sürüm)
- Yeni dosyalar ve gerekçeleri: `services/social-visuals.js` (tanım doğrulama, güvenli çıktı klasörü, `social_visual_create` aracı), `studio/social_cards.py` (Pillow ile marka zeminli metin kartları; ağ yok), `tests/social-visuals.test.js` (3 test), `docs/SOCIAL-VISUALS.md`. Yeni paket yok.
- Değişen: `services/core/tools.js` (araç kaydı; yazma riskli, kalıcı izin verilebilir), `services/crew.js`.
- Çıktı yalnız çalışma alanındaki `social/` klasörüne; paylaşım yok. Yalnız metin kartları; fotoğraf/yapay zekâ görseli yok.
- Doğrulama: gerçek üretim (3 slaytlık karusel + tek kare; görseller gözle incelendi). Canlıda yeniden başlatma sonrası etkin; ajan üzerinden uçtan uca denenmedi.

### 2026-10-09 — Mergen Explains kanalı, haftada 3 uzun video takvimi
- Kullanıcı kararı: dördüncü kanalın adı **Mergen Explains**.
- Değişenler: `services/studio.js` ve `studio/studio.py` (kanal kimliği, renkler, görsel stili), `services/longform.js` (Explains nişleri: `tech-explained`, `everyday-explained`, `science-explained`; takvim ön ayarları haftada 1 / haftada 3; günde en çok bir; zamanlanmış içerik için render isteği), `services/youtube.js`, `services/core/tools.js`, `services/affiliate.js`, `services/social-visuals.js`, `studio/social_cards.py` (dördüncü kanal yuvası), `app.js` (uzun video servisine onay kuyruğu bağlantısı), `services/hud-server.js` ve `apps/hud/longform.html` (takvim seçimi), `hud-i18n.js` (4 satır). Yeni dosya: `tests/explains-channel.test.js` (4 test).
- Otomatik üretim varsayılan **kapalı**; kullanıcı `/longform` sayfasından açar. YouTube kanalı bağlanmadı (kullanıcı adımı). Takvim canlıda gözlenmedi.

### 2026-10-09 — Bekleyen fikirler: ertelenen içeriği yeniden onaya sunma
- Yeni dosyalar ve gerekçeleri: `services/video/render-backlog.js` (ertelenen/başarısız/hiç istenmemiş fikirlerin listesi, park notu, yeniden onaya sunma; `content_backlog` ve `content_resubmit` araçları), `apps/hud/backlog.html` (`/backlog`), `tests/render-backlog.test.js` (4 test), `docs/RENDER-BACKLOG.md`.
- Değişenler: `services/video/auto-render.js` (yeniden denenebilir durmada fikir park edilir), `services/hud/routes-ops.js` (sayfa, liste, yerel yeniden sunma ucu), `services/core/tools.js`, `apps/hud/permissions.html` (bağlantı).
- Yeniden sunma yalnız onay isteği oluşturur; render başlatmaz, onay vermez. Kendiliğinden yeniden deneme yok.

### 2026-10-09 — Sosyal görsel ve karuselde slayt görseli
- `services/social-visuals.js` (sürüm 2) ve `studio/social_cards.py`: her slaytta tam kare görsel; kaynak stok (Pexels; ağ), yerel yapay zekâ (FLUX; en çok 4) veya çalışma alanındaki dosya. Kaynak bilgisi manifest'e yazılır. Yerel dil modelini durduran eski yol kullanılmaz; Pexels anahtarı yalnız stok istenince alt sürece verilir.
- `tests/social-visuals.test.js` 3 → 5 test. Stok yolu gerçek anahtarla denenmedi. Görsel düzenleme (B12) bu işin dışında.

### 2026-10-09 — Master plan §16 ve kullanıcı adımları dosyası (yalnız belge)
- `docs/MASTER-PLAN.md` §16: HUD yeniden düzeni, belirgin görünüm modları, geliştirici modu, Claude Code köprüsü (kullanıcının kendi aboneliği), çok sağlayıcılı LLM ve güncel sıra. **Kod değişmedi**; LLM politikası (`CLAUDE.md` §5) Adım 5 uygulanana kadar aynen geçerlidir.
- Yeni dosya ve gerekçesi: `docs/YASIN-ACTIONS.md` (yalnız kullanıcının yapabileceği adımların sıralı listesi ve nasıl-yapılır anlatımı; kullanıcı kararıyla adımlar bekletilir, her fazın sonunda güncellenir).

### 2026-10-09 — HUD yeniden düzeni Adım 1: renk belirteçleri ve Dark / Light / System
- `CLAUDE.md` §2 kullanıcı kararıyla güncellendi (plan §16): marka kimliği korunur, tema ve mod düzeni serbest, koyu tema varsayılan ve birebir korunur.
- Yeni dosyalar ve gerekçeleri: `scripts/hud-theme-tokens.js` (ana HUD'daki 555 sabit rengi 96 belirtece çevirir, koyu eşdeğerliği doğrular, açık karşılıkları üretir), `apps/hud/assets/hud-theme.js` (tema tercihi; sayfa çizilmeden önce uygular), `apps/hud/assets/hud-theme.css` (alt sayfa değişkenlerinin açık karşılıkları), `tests/hud-theme.test.js` (4 test), `tests/helpers/hud-colors.js`, `docs/HUD-THEME.md`.
- Değişenler: `apps/hud/index.html` ve `hud-vnext.css` (renkler belirteç; açık tema bloğu; çekirdek ve radar için koyu sahne), `hud-prefs.js` (`theme` tercihi), `hud-vnext.js` (Theme seçimi), `hud-i18n.js` (7 satır), 33 sayfaya tema etiketi, `tests/hud-crimson.test.js`, `hud-surface.test.js`, `hud-i18n-prefs.test.js`.
- Koyu tema görsel olarak değişmedi (betikle ve canlıda doğrulandı). Açık tema ilk sürüm: ana ekran, `/permissions` ve temalı pencere denendi; **sayfa sayfa görsel inceleme yapılmadı**, kullanıcı onayı bekliyor. Yapılmayanlar: alt sayfalardaki sabit renkler, betik içi 81 renk, 375 px taşması, rakip arayüz incelemesi. Tam paket 574/574. Canlıda (statik dosya).

### 2026-10-09 — HUD yeniden düzeni Adım 2: görünüm modları yerleşimi de değiştirir
- Focus, Quiet ve Review artık geniş ekranda yerleşimi değiştirir (gizlenen kartlar, tek büyük kart, küçülen çekirdek); etkin mod etiketi Normal dahil her zaman görünür. Yalnız görünüm.
- Değişenler: `apps/hud/assets/hud-vnext.css` ("Gorunum modlari v2" bölümü), `hud-vnext.js` (etiket), `hud-prefs.js` (mod açıklamaları), `tests/hud-crimson.test.js` (bölüm sınırı). Yeni dosyalar: `tests/hud-modes.test.js` (2 test), `docs/HUD-VIEW-MODES.md`.
- Doğrulama: canlı HUD'da koyu temada 1440×900 ve 1100×760'ta üç mod denendi (yerleşim, taşma yok, Normal'e dönüş). Açık temada ve başka boyutlarda denenmedi. Tam paket 576/576.
- Yapılmayanlar: Developer modu (Adım 3), Review'da satır içi onay listesi, üst barda mod etiketi, Ctrl+K paleti, ana ekran sadeleştirmesi, rakip arayüz incelemesi.

### 2026-10-09 — HUD yeniden düzeni Adım 3: Developer görünümü ve otomatik geçiş
- Beşinci görünüm `developer`: üç bölme (Konuşma, Depo, Çıktı), yeşil vurgu, eş aralıklı yazı. Kod algılanınca otomatik geçiş (`devAuto` tercihi, varsayılan açık; geri dönünce 10 dakika beklenir). Yalnız görünüm.
- Değişenler: `hud-prefs.js` (`developer` modu, `devAuto`, `codeSignal`, `toolSignal`), `hud-vnext.js` ("Developer gorunumu" bölümü), `hud-vnext.css`, `hud-i18n.js` (12 satır), `tests/hud-modes.test.js` (2 → 4 test), `tests/hud-vnext.test.js`, `tests/hud-i18n-prefs.test.js`, `docs/HUD-VIEW-MODES.md`. Yeni dosya yok.
- Doğrulama: canlı HUD'da (kendi sekmemde, benzetilmiş olaylarla; Mergen'e mesaj gönderilmeden) düz mesajda geçiş yok, kod isteğinde geçiş var, üç bölme doluyor, geri dönüş ve bekleme süresi çalışıyor. Tam paket 578/578.
- Yapılmayanlar: dosya içeriği/diff gösterimi, Claude Code köprüsü (Adım 4), açık temada ve dar ekranda deneme.

### 2026-10-09 — Adım 4: Claude Code köprüsü (ilk sürüm) ve "görünüm işleri sona" kuralı
- Kullanıcı kararı: HUD görünüm güncellemeleri özelliklerden **sonra** yapılır; özellikler bitmeden görsel iş istenirse önce "gerçekten gerekli mi" diye sorulur. `CLAUDE.md` §2'ye yazıldı. Ertelenen ilk görsel iş: açık temada açılır pencerelerin (sheet) arka planının siyah kalması.
- Yeni dosyalar ve gerekçeleri: `services/devbridge/claude-code.js` (kullanıcının kurulu Claude Code aracını kendi hesabıyla, kısıtlı kipte alt süreç olarak başlatır; salt-okunur soru ve onaya bağlı dosya düzenleme; kimlik bilgisi tutmaz), `tests/claude-code-bridge.test.js` (7 test), `docs/CLAUDE-CODE-BRIDGE.md`.
- Değişenler: `services/core/tools.js` (`claude_code_edit`, ajana kapalı), `standing-approvals.js` (birebir onaylı), `services/hud-server.js` (olay akışı), `services/hud/routes-ops.js` (beş yerel uç), `apps/hud/assets/hud-vnext.js` ve `hud-vnext.css` (Developer görünümünde form), `apps/hud/permissions.html` (aç/kapat kartı), `tests/hud-vnext.test.js`, `tests/hud-modes.test.js`, `CLAUDE.md` §2/§4/§5.
- Varsayılan **kapalı**; komut ve ağ yok; korunan yollar kapalı; düzenleme git deposu ve onay ister, ana dalda ayrı dal açar. LLM politikası değişmedi (köprü model sağlayıcısı değil).
- Doğrulama: tam paket 585/585; test modunda ayrı portta açılışta uçlar çalıştı. Gerçek denemede kurulu araç **giriş yapılmamış** çıktı: uçtan uca gerçek yanıt alınamadı, düzenleme kipi ve korunan yol kuralları gerçek oturumda sınanmadı. Abonelik koşulları ikincil kaynaklardan doğrulandı; ticari yapıya konmamalı.

### 2026-10-09 — Adım 5: çok sağlayıcılı LLM katmanı (model-policy/2)
- Kullanıcı kararı: Mergen her LLM API anahtarı ve yerel modellerle çalışabilmeli. `CLAUDE.md` §5 yeniden yazıldı; sessiz geçiş yasağı kaldı.
- Değişenler: `services/core/model-policy.js` (sağlayıcı kaydı: Gemini, OpenAI, Anthropic, OpenAI uyumlu, Ollama, yerel; kalıcı seçim `ops_state` içinde; roller; açık yedek sırası; yerelden buluta yedek yasağı), `services/core/llm.js` (Anthropic Messages API bağdaştırıcısı ham HTTP ile; sıralı ve görünür yedek; `configure` ve `probe`), `services/hud/routes-ops.js` (`/api/llm/configure`, `/api/llm/probe`; yalnız yerel), `apps/hud/llm.html`, `tests/f3-ops-llm.test.js`.
- Yeni dosyalar ve gerekçeleri: `tests/llm-multi-provider.test.js` (5 test), `docs/LLM-PROVIDERS.md`. Yeni paket ve tablo yok.
- Varsayılan davranış değişmedi (seçim yoksa Gemini). Tam paket 590/590; test modunda açılış doğrulandı. **Gerçek anahtarla hiçbir yeni sağlayıcı denenmedi.** Yapılmayanlar: hassas içerik rolünün ajan tarafından kendiliğinden kullanılması, görsel/ses için başka sağlayıcı, yeni sağlayıcıların maliyet fiyatları, kurulum sayfasında anahtar alanları.

### 2026-10-10 — Görünüm modlarının yerleşim değişikliği geri alındı
- Kullanıcı isteği: "modlar arasındaki geçişi abarttık". Focus, Quiet ve Review'un kart gizleyen ve sütun düzenini değiştiren sürümü (`fcb715c`) kaldırıldı; bu modlar yeniden yalnız vurgu değiştirir. Developer görünümü ve otomatik geçiş duruyor.
- Değişenler: `apps/hud/assets/hud-vnext.css` ("Gorunum modlari v2" bölümü silindi), `hud-vnext.js` (mod etiketi Normal modda yine gizli), `hud-prefs.js` (mod açıklamaları eski metinleri), `tests/hud-modes.test.js`, `tests/hud-crimson.test.js`, `docs/HUD-VIEW-MODES.md`.
- Doğrulama: canlı HUD'da 1440×900'de Focus / Quiet / Review üç sütunda ve bütün kartlar görünür; Developer çalışıyor. Tam paket 589/589.

### 2026-10-10 — Mergen Code: Developer görünümü Claude Code'dan bağımsız
- Kullanıcı isteği: Claude Code girişi tamamlanamıyor; geliştirici paneli Claude'dan bağımsız olsun, Mergen kod yazabilsin.
- Yeni dosyalar ve gerekçeleri: `services/devbridge/mergen-code.js` (kendi kod motoru: seçili dil modeliyle salt-okunur soru döngüsü, diske yazmayan değişiklik önerisi, onaya bağlı uygulama), `tests/mergen-code.test.js` (6 test), `docs/MERGEN-CODE.md`. Yeni paket ve tablo yok (ayar ve değişiklik kümeleri `ops_state` içinde).
- Değişenler: `services/hud/routes-ops.js` (`/api/mergen-code/*`, yalnız yerel), `services/core/tools.js` (`mergen_code_apply`: write, ajana kapalı), `services/core/standing-approvals.js` (yalnız birebir onay), `services/hud-server.js` (`mergen-code:event`), `services/devbridge/claude-code.js` (`ensureBranch` dal öneki parametresi), `apps/hud/assets/hud-vnext.js` (Developer formu Mergen Code uçlarına bağlandı), `apps/hud/permissions.html` (Mergen Code kartı), ilgili testler.
- Güvenlik: komut ve ağ aracı yok; yol hapsi ve korunan yollar; modele giden içerikte redaksiyon; öneri diske yazmaz; uygulama değişiklik kümesi özetine bağlı onayla, git deposunda, ana daldaysa ayrı dalda, commit'siz.
- Doğrulama: tam paket 595/595; test modunda açılışta uçlar yanıt verdi. **Gerçek dil modeliyle denenmedi** (canlıda yeniden başlatma ve kullanıcının açması gerekir).

### 2026-10-10 — Proaktif öneri kartları (ilk sürüm)
- Yeni dosyalar ve gerekçeleri: `services/operator/suggestions.js` (yerel veriden kural tabanlı, salt-okunur, LLM'siz kartlar; "şimdi değil" gizlemesi), `apps/hud/suggestions.html` (`/suggestions` sayfası), `tests/suggestions.test.js` (5 test), `docs/SUGGESTIONS.md`. Yeni paket ve tablo yok.
- Değişenler: `services/hud/routes-operator.js` (`/suggestions`, `/api/suggestions`, gizleme uçları yalnız yerel), `services/core/tools.js` (`suggestions_list`: read), `services/operator/briefing.js` (özet verisine ilk üç öneri), `apps/hud/backlog.html` ve `permissions.html` (bağlantı).
- Kartlar hiçbir şey çalıştırmaz: eylem ya yerel sayfa bağlantısı ya da kullanıcının kendisinin göndereceği istek metni.
- Doğrulama: tam paket 600/600; test modunda açılışta gerçek salt-okunur veriyle iki kart üretti. Yapılmayanlar: ana ekranda kart ve gezinme tepsisi bağlantısı (görünüm işi, ertelendi); takvim/e-posta/trend kaynaklı öneriler (bağlantı yok).

### 2026-10-10 — Faz T0: geri test motoru
- Yeni dosyalar ve gerekçeleri: `services/trade/backtest.js` (grid/dca/momentum için komisyon + kayma dahil simülasyon, pozisyon tavanı ve günlük zarar sınırı, eğitim/sınama ayrımlı walk-forward, al-tut kıyası; saf hesap), `tests/trade-backtest.test.js` (6 test), `docs/TRADE-BACKTEST.md`. Yeni paket ve tablo yok.
- Değişenler: `services/core/tools.js` (`trade_backtest_report`: read). `services/trader.js` ve eski `trade_backtest` aracı değişmedi.
- Emir vermez, borsa hesabına bağlanmaz, anahtar okumaz, DB'ye yazmaz. Tek dış adres herkese açık geçmiş fiyat verisidir.
- Doğrulama: tam paket geçti; DB yedeği alındı (`faz-t0-backtest`); gerçek geçmiş veriyle bir kez çalıştırıldı (BTCUSDT, 5 dk, 30 gün): üç strateji de görülmemiş veride `OOS_NEGATIVE`. Yapılmayanlar: sonucun kaydı ve gerçek moda geçiş kapısına bağlanması (T2 ile), HUD sayfası, emir defteri/kısmi dolum modeli.

### 2026-10-10 — Faz T1: paper/demo kayıt raporu
- Yeni dosyalar ve gerekçeleri: `services/trade/demo-report.js` (mevcut emir kayıtlarından komisyon sonrası net sonuç, en büyük düşüş, strateji dökümü ve "30+ gün kayıt" şartı; salt-okunur), `tests/trade-demo-report.test.js` (4 test), `docs/TRADE-DEMO-REPORT.md`. Yeni paket ve tablo yok.
- Değişenler: `services/core/tools.js` (`trade_demo_report`: read). `services/trader.js` değişmedi.
- Doğrulama: tam paket geçti; mevcut yerel kayıtlarla salt-okunur çalıştırıldı (13 gün, 18 emir, şart için 17 gün eksik). Yapılmayanlar: raporun gerçek moda geçiş kapısına bağlanması (T2 ile), güncel fiyatla değerleme, HUD sayfası, vergi için dışa aktarım (T5).

### 2026-10-10 — Faz T3: trade risk düzleminin saf kuralları
- Yeni dosyalar ve gerekçeleri: `services/trade/risk-plane.js` (emir önerisi için izin/ret kuralları: yalnız spot, emir ve pozisyon tavanı, günlük zarar, en büyük düşüş, hız sınırı, bayat veri, hata devre kesicisi; tavanlar kodda), `tests/trade-risk-plane.test.js` (6 test), `docs/TRADE-RISK-PLANE.md`.
- **Henüz hiçbir şeye bağlı değil:** gerçek emir adaptörü (T2) yok; paper motoru (`services/trader.js`) değişmedi. Araç veya uç eklenmedi.
- Doğrulama: tam paket geçti. Yapılmayanlar: sınırların kaydı, devre kesici sıfırlama, hesap durumunun borsadan okunması (T2/T4).

### 2026-10-10 — B11 / B12: görsel üretimi ve düzenleme araçları
- Yeni dosyalar ve gerekçeleri: `services/image-tools.js` (doğrulama, güvenli çıktı dosyası, alt süreç), `studio/image_tools.py` (FLUX üretimi mevcut `studio.py` yoluyla; Pillow ile kırpma, boyutlandırma, biçim, metin, filigran), `tests/image-tools.test.js` (6 test), `docs/IMAGE-TOOLS.md`. Yeni paket yok.
- Değişenler: `services/core/tools.js` (`image_generate`, `image_edit`: write).
- Çıktı yalnız çalışma alanındaki `images/` klasörüne yeni dosya olarak; kaynak değişmez; paylaşım yok; alt sürece gizli değer geçmez; yerel dil modeli durdurulmaz.
- Doğrulama: Tam paket geçti. Düzenleme gerçek dosyalarla testte çalışıyor. Üretim bir kez gerçek olarak, geçici bir klasörde denendi: 640×640 görsel 174 saniyede üretildi; ardından 4:5 kırpma, alt metin ve filigranla JPG'ye çevrildi ve sonuç gözle kontrol edildi. Canlı Mergen üzerinden (sohbet ve onay akışıyla) henüz denenmedi.
- Yapılmayanlar: arka plan silme, inpaint, büyütme (yeni model); **OCR (A8)**: RapidOCR kurulu değil, kurulum yeni bağımlılık olduğu için kullanıcı kararı bekliyor (`docs/YASIN-ACTIONS.md`).

### 2026-10-10 — B13: otomatik video kurgu (kural tabanlı ilk sürüm)
- Yeni dosyalar ve gerekçeleri: `services/video-edit.js` (klip, sessizlik kesme, dikey kırpma, altyazı gömme; ffmpeg kabuksuz), `studio/subtitle_tool.py` (yerel faster-whisper ile SRT; model indirmez), `tests/video-edit.test.js` (6 test), `docs/VIDEO-EDIT.md`. Yeni paket yok.
- Değişenler: `services/core/tools.js` (`video_edit`: write).
- Çıktı yalnız çalışma alanındaki `videos/` klasörüne yeni dosya olarak; kaynak değişmez; yayın/yükleme yok; kill switch ve test modu kapıları.
- Doğrulama: tam paket geçti; gerçek ffmpeg ve yerel konuşma tanıma ile geçici klasörde denendi (ayrıntı belgede). Yapılmayanlar: müzik, giriş/çıkış, otomatik kısa klip seçimi, konuşanı takip eden kırpma.

### 2026-10-10 — A8 OCR ve arka plan silme (kullanıcı onayıyla yeni Python paketleri)
- Kullanıcı kararı: "ikisini de kur". Studio Python ortamına `rapidocr-onnxruntime` 1.2.3 ve `rembg` 2.0.85 kuruldu (bağımlılıklarıyla 22 paket eklendi; mevcut paketlerin sürümü değişmedi, `pip check` temiz). `studio/requirements.txt` güncellendi. Node paketi eklenmedi.
- Değişenler: `studio/image_tools.py` (`ocr` kipi, `remove_background` işlemi), `services/image-tools.js` (`image_read_text`: read; `image_edit` içinde `remove_background`), `services/core/guard.js` (OCR metni dış içerik), `services/attachments.js` (eklenen görseldeki metin okunur), ilgili testler, `docs/IMAGE-TOOLS.md`.
- Doğrulama: tam paket geçti; gerçek OCR ve arka plan silme denendi. **Bilinen sınır:** OCR Türkçe özel harfleri düz harfe çeviriyor (paketle gelen model); el yazısı güvenilir değil.

### 2026-10-10 — B13 devamı: fon müziği, giriş/çıkış, kısa klip önerisi
- Değişenler: `services/video-edit.js` (aşamalı akış: kurgu → altyazı → müzik → giriş/çıkış; `video_clip_suggest` salt-okunur aracı ve saf `suggestClips`), `studio/subtitle_tool.py` (dosya yazmayan "json" kipi), `services/core/tools.js`, `services/core/guard.js` (yazı dökümü dış içerik), `tests/video-edit.test.js` (7 test), `docs/VIDEO-EDIT.md`. Yeni dosya ve paket yok.
- Müzik ve giriş/çıkış dosyalarını kullanıcı sağlar; Mergen müzik indirmez. Klip önerisi kural tabanlıdır, izlenme tahmini değildir.
- Doğrulama: tam paket geçti; gerçek ffmpeg ve yerel konuşma tanıma ile geçici klasörde denendi. Gerçek müzik parçasıyla ses dengesi dinlenmedi.

### 2026-10-10 — B10: gelir hedefleri
- Yeni dosyalar ve gerekçeleri: `services/revenue/goals.js` (aylık hedef, bu ayın kasa defteri geliri, kanal dökümü; saf rapor işlevi), `tests/revenue-goals.test.js` (4 test), `docs/REVENUE-GOALS.md`. Yeni paket ve tablo yok.
- Değişenler: `services/core/tools.js` (`revenue_goal_report`: read, `revenue_goal_set`: internal), `services/hud/routes-ops.js` (`/api/revenue-goals`; yazma yalnız yerel), `services/ops-dashboard.js` (`goals` alanı).
- Gelir tahmini yapılmaz; gerçekleşen kullanıcı girişi olarak etiketlenir; para birimi çevrilmez.
- Doğrulama: tam paket geçti. Kasa defteri boş olduğu için gerçek veriyle denenmedi. Yapılmayanlar: pano sayfasında görsel gösterim (ertelenen görsel işlerde).

### 2026-10-10 — A7 / A6: belge soru-cevap ve toplantı yazı dökümü
- Yeni dosyalar ve gerekçeleri: `services/doc-qa.js` (tüm metinde kelime tabanlı arama, parça parça okuma, yerel yazı dökümü; bellek içi önbellek), `tests/doc-qa.test.js` (4 test), `docs/DOC-QA.md`. Yeni paket ve tablo yok.
- Değişenler: `studio/attach_read.py` ("full" kipi: 1,5 milyon karakter, 2000 sayfa), `services/attachments.js` (`runPython` dışa açıldı, `full` seçeneği), `services/core/tools.js` (`attachment_search`, `attachment_section`, `meeting_transcript`: read), `services/core/guard.js` (üçü dış içerik).
- Doğrulama: tam paket geçti; gerçek Word belgesi ve gerçek kayıtla denendi (ayrıntı belgede). Yapılmayanlar: anlam araması (gömme), konuşmacı ayrımı, taranmış PDF için kendiliğinden OCR, uzun kayıtta süre ölçümü.

### 2026-10-10 — LLM katmanı: kullanıcı tanımlı fiyatlar ve sayfadan anahtar girişi
- Yeni dosyalar ve gerekçeleri: `services/core/llm-prices.js` (yerleşik + kullanıcı girişi fiyat çözümü; bilinmeyen fiyat `null`, uydurma yok), `tests/llm-prices.test.js` (3 test). Yeni paket ve tablo yok.
- Değişenler: `services/ops-dashboard.js` ve `services/operator/cost-guard.js` (fiyatsız model kullanımı görünür: `unpricedModels`, bütçe varsa uyarı), `services/operator/workflow-cost.js`, `services/hud/routes-ops.js` (`/api/llm/prices`), `services/hud-server.js` (kurulum anahtar listesine yeni sağlayıcı ayar adları; adres doğrulaması), `apps/hud/llm.html` (anahtar/ayar girişi ve fiyat tablosu), `docs/LLM-PROVIDERS.md`.
- Kapatılan boşluk: Gemini dışındaki bir bulut modeli seçildiğinde harcama 0 sayılıyor ve bütçe koruması sessizce kör kalıyordu; artık görünür ve uyarılı.
- Doğrulama: tam paket 640/640; test modunda açılışta uçlar yanıt verdi. Sayfa tarayıcıda gözle denenmedi; gerçek anahtarla kayıt denenmedi. Yapılmayanlar: hassas içerik rolünün ajan tarafından kendiliğinden kullanılması, görsel/ses için başka sağlayıcı.

### 2026-10-10 — Türkçe OCR: Latin alfabesi modeli (kullanıcı onayıyla)
- Kullanıcı kararı: "Türkçe OCR da eklensin". İndirilen dosya: `latin_PP-OCRv5_rec_mobile_infer.onnx` (7,9 MB), kaynak RapidAI/RapidOCR'ın ModelScope deposu (v3.4.0), SHA-256 `b20bd37c…160b5f5a`. Konum: `skills/ocr-models/` (depo dışı). Yeni paket yok; karakter listesi modelin içinde.
- Değişenler: `studio/image_tools.py` (`OCR_LATIN_MODEL` varsa o model), `services/image-tools.js` (`latinOcrModel`; yol yalnız metin okuma sürecine bildirilir; sonuçta `model` alanı), `tests/image-tools.test.js`, `docs/IMAGE-TOOLS.md`.
- Doğrulama: Türkçe test görselinde ş, ç, ğ, ö, ü okundu; **noktasız ı bazen i çıkıyor**. Dosya yoksa varsayılan modele düşer.

### 2026-10-10 — Mergen Code: onaylı test çalıştırma (kullanıcı kararıyla)
- Kullanıcı kararı: "test çalıştırma ekleyelim". Yeni dosyalar ve gerekçeleri: `services/devbridge/mergen-run.js` (yalnız `package.json` içindeki test/lint/typecheck/check betikleri; betik adına, komut metnine ve projeye bağlı onay; kabuksuz başlatma; gizli değersiz ortam; süreç ağacı sonlandırma; redakte çıktı), `tests/mergen-run.test.js` (6 test; gerçek npm ile bir zararsız betik dahil).
- Değişenler: `services/devbridge/mergen-code.js` (`test_output` okuma aracı: model son sonucu veri olarak okur, kendisi çalıştıramaz), `services/core/tools.js` (`mergen_code_run`: write, internalOnly), `services/core/standing-approvals.js` (yalnız birebir onay), `services/hud/routes-ops.js`, `apps/hud/assets/hud-vnext.js` ("Run tests (approval)" düğmesi ve çıktı olayları), `apps/hud/permissions.html`, `docs/MERGEN-CODE.md`.
- Bilinen risk (belgede açıkça yazılı): çalıştırılan betik projedeki koddur, ağ engellenmez; onay komut metnini gösterir ve metin değişirse onay geçersizdir.
- Doğrulama: tam paket 646/646. Canlı Mergen üzerinden (onay akışıyla) denenmedi.

### 2026-10-10 — LLM: hassas içeriğin yerel modele kendiliğinden yönlendirilmesi
- Değişenler: `services/core/agent.js` (kullanıcı yerel bir hassas içerik modeli tanımladıysa ve hazırsa, gizli değer içeren veya "hassas" işaretli mesaj engellenmek yerine o modele gider; gerçek metin ve yanıt geçmişe, komut kaydına ve hafızaya yazılmaz; yer tutucu saklanır), `tests/sensitive-routing.test.js` (3 test), `docs/LLM-PROVIDERS.md`.
- Kural yoksa veya yerel model hazır değilse eski davranış (engelle) korunur. Hassas kural bulut sağlayıcı olamaz (politika zaten reddediyor).
- Doğrulama: tam paket geçti. Gerçek bir yerel modelle denenmedi. Bilinen sınır: yerel modelin çağırdığı araçlara gizli değeri taşımasını engelleyen ayrı bir denetim yok.

### 2026-10-10 — HUD v2 Adım 1a: gezinme tepsisi (sol kenar, beş yerlik gruplama, arama)
- Kullanıcı kararı: ertelenen görünüm işlerine geçildi; taslak (`docs/mockups/hud-v2.html`) dört tur geri bildirimle onaylandı. Plan ve adımlar: `docs/HUD-V2.md` (yeni belge).
- Değişenler: `apps/hud/index.html` (tepsi 22 → 28 giriş; gruplar INBOX / CREATE / MONEY / SYSTEM; yedi ikon; iğne düğmesi), `apps/hud/assets/hud-vnext.css` (tepsi sağdan sola; kızıl iğne), `hud-vnext.js` (iğne, ipucu konumu, palette sayfa araması, Öneriler için "yeniden başlatmadan sonra" durumu), `hud-i18n.js` (10 metin × 12 dil), ilgili testler. Yeni dosya: `.claude/launch.json` (taslak önizleme sunucusu), `docs/mockups/hud-v2.html`, `docs/HUD-V2.md`.
- Doğrulama: tam paket 649/649; canlı HUD'da (sayfa yenileyerek) tepsi, iğne ve arama denendi. Kartların yeri değişmedi.

### 2026-10-10 — Sıfırdan video: üretilmiş görsel kipi (Studio)
- Yeni dosyalar ve gerekçeleri: `services/video/generated-visuals.js` (storyboard'un sahne görsellerini stoktan üretilmiş görsele çeviren saf dönüşüm; üç kip), `tests/generated-visuals.test.js` (4 test), `docs/GENERATED-VISUALS.md`. Yeni paket ve tablo yok.
- Değişenler: `services/studio.js` (`visuals` seçeneği), `studio/studio.py` (üretilmiş kipte stok yedeği kaldırıldı, üretici yoksa açık hata, hareket çeşitlemesi), `services/core/tools.js` (`studio_create` `visuals` parametresi).
- Varsayılan davranış değişmedi (`stock`). Doğrulama: tam paket geçti; hareket çeşitlemesi gerçek bir üretilmiş görselde denendi. **Uçtan uca render yapılmadı** (kullanıcı onayı gerekir). Uzun video hattı bu kipi henüz kullanmıyor.
- Araştırma: kurulu stable-diffusion.cpp `vid_gen` kipini ve Wan modellerini destekliyor; 4 GB ekran kartında Wan 2.1 T2V 1.3B denenebilir (yaklaşık 7 GB indirme; kullanıcı kararı bekliyor).

### 2026-10-10 — Görsel karar motoru (Studio varsayılanı `auto`)
- Kullanıcı kararı: kip belirtilmediğinde ve otomatik üretimlerde bir videonun hangi kaynaklardan oluşacağına Mergen karar versin.
- Yeni dosyalar ve gerekçeleri: `services/video/visual-planner.js` (sahne başına stok / üretilmiş görsel / üretilmiş video / kart seçimi; saf ve deterministik; her karar neden koduyla storyboard'a yazılır), `tests/visual-planner.test.js` (7 test).
- Değişenler: `services/studio.js` (varsayılan `visuals='auto'`), `services/video/generated-visuals.js` (`auto` kipi ve yazar talimatı), `services/core/tools.js`, `docs/GENERATED-VISUALS.md`.
- **Davranış değişikliği:** kip belirtilmeyen Studio videoları artık yalnız stok + en çok 2 üretilmiş görsel değil, karar motorunun planıyla üretilir (varsayılan en çok 4 üretilmiş görsel; render süresi buna göre uzar). Gerçek kişi adı geçen sahnelerde görüntü üretilmez.
- Üretilmiş video yeteneği yalnız model dosyaları VE başarılı bir ölçüm kaydı varsa açılır; şu an kapalı. Doğrulama: tam paket geçti; uçtan uca render yapılmadı.

### 2026-10-10 — HUD v2 Adım 2–7 ve yerel video modeli ölçümü
- **HUD v2:** yeni ana ekran yerleşimi varsayılan oldu (`layout` tercihi; klasik paletten tek komutla geri gelir). Sohbet çekirdeğin altında ve şeffaf, yanlarda dörder kart, sekiz karta sakin bağlantı yolları. Alt sayfalar ana ekrandaki dil seçimine bağlandı (`hud-surface.js` → `bindLang`; katalogda Türkçe sütundan arama), sayfa başlıkları 12 dile eklendi, HUD içinde açılan sayfalara kızıl ayrıntılar geldi, açık tema yumuşatıldı. Yeni dosya yok; yalnız görünüm, hiçbir uç, izin veya araç değişmedi.
- **Yapılmayanlar (`docs/HUD-V2.md`):** tek birleşik Gelen Kutusu listesi, tek Sistem sayfası, kart seçici, telefon için yeni yerleşim; Türkçe yazılmış sayfaların gövde metinlerinin çevirisi (yalnız başlıklar çevrildi).
- **Wan 2.1 T2V 1.3B ölçümü:** 480×272, 1 saniyelik klip yaklaşık 15 dakika sürdü, kalite düşük. Üretilmiş video yeteneği kapalı bırakıldı (`docs/GENERATED-VISUALS.md`).
- Doğrulama: tam paket geçti (663 test); yeni yerleşim çalışan HUD üzerinde 1366×768, 1600×900 ve 1920×1080 boyutlarında, koyu ve açık temada tarayıcıda denendi; klasik yerleşime dönüş denendi.

### 2026-10-10 — HUD v2 tamamlama
- **Yeni dosya ve gerekçesi:** `apps/hud/assets/hud-i18n-pages.js`: Türkçe yazılmış 17 alt sayfanın gövde metinleri için [Türkçe, İngilizce] çiftleri (yaklaşık 510). Ayrı dosya olmasının nedeni ana HUD'nin bu yükü taşımaması; yalnız `<html lang="tr">` sayfalarda `hud-surface.js` tarafından yüklenir.
- **Gelen Kutusu, Sistem merkezi, kart seçici** (`hud-vnext.js`): tek ortak panel; yalnız iki okuma ucu (`/api/render-backlog`, `/api/suggestions`) ve mevcut onay verisi. Yazma, onay veya istek yok; sayfalar tepsideki mevcut giriş üzerinden açılır. Dış kaynaklı her metin kaçışlanır.
- `hud-prefs.js`: `cards` liste tercihi (bilinmeyen kimlik atılır, bozuk kayıt tüm kartlara döner). `hud-i18n.js`: `addPairs`; tek sözcükler yalnız tam eşleşir, böylece kullanıcı içeriğindeki sözcükler çevrilmez.
- `hud-surface.css`: açık tema gömülü sayfalarda. `m.html`: yeni tasarım dili (yalnız stil). `approvals.html`: ortak yüzey stili ve dil bağlaması.
- **Kapsam dışı:** alt sayfa gövdelerinin diğer on dile çevirisi; kullanıcı verisi ve sunucudan gelen bazı açıklama cümleleri.
- Doğrulama: tam paket geçti (664 test); paneller, tepsi, kart seçici, çevrilmiş sayfalar (İngilizce ve Türkçe arayüz), açık temada alt sayfa ve telefon sayfası çalışan HUD üzerinde tarayıcıda denendi.

### 2026-10-10 — HUD v3 ve Ekip durumu
- **Yeni dosyalar ve gerekçeleri:** `docs/mockups/hud-v3.html` (onaylanan taslak), `tests/crew-status.test.js` (3 test).
- **Ekip durumu (salt-okunur):** `services/crew.js` içinde `status()` (kadro, uzmanlık, araç sayısı, denetim kaydından görev sayıları, son görevler, o an çalışan) ve `delegate` sarmalayıcısı (çalışan uzman yalnız bellekte tutulur, görev bitince veya hata verince silinir). Uç: `GET /api/crew/status`, yalnız yerel. Görev metinleri gizli değer taramasından geçer.
- **Ajanlar gerçekten çalışıyor mu (denetim kaydı, 27 Eylül'den bugüne):** 140 tamamlanmış görev. Kara 62, Hex 24, Nova 19, Core 14, Atlas 14, Echo 5, Sage 1, Mint 1; Iris ve Relay 0 (Google ve bağlı uygulama yok), Lens 0. Uzmanlar arka planda beklemez; yalnız Mergen görev verince çalışır.
- **HUD v3** (`docs/HUD-V2.md`): saydam üst, görünür kill switch, hızlı menü, kaydırmasız sekiz kart, Ekip kartı, sekiz başlıklı tepsi. Yalnız görünüm; yeni yazma ucu yok.
- **Düzeltilen hata:** `apps/hud/index.html` acil durdurma düğmesi kapsam dışı `vT` yardımcısına dayandığı için tıklamada hata veriyor, onay penceresi açılmıyordu. Test yanlış varsayımı sabitliyordu (`tests/hud-dialog.test.js`); düzeltildi.
- Doğrulama: tam paket geçti (668 test). Tarayıcıda 1920×1080'de sekiz kartın içeriği kesilmeden sığdığı, halkaların arama kutusundan 35 piksel uzakta olduğu, hızlı menü, tepsi, Ekip paneli ve klasik yerleşime dönüş denendi. Kill switch düğmesinin onay penceresini açtığı görüldü ve **iptal edildi**; Mergen durdurulmadı.

### 2026-10-10 — Uzun video karar motoru, kısa ekran, telefon, on dil
- **Uzun video hattı karar motoruna bağlandı:** `visual-planner.planLong` (bölümler tek liste olarak planlanır, karar bölüme geri yazılır; video klibi her zaman kapalı), `longform.create({ visuals })`, `longform_create` aracında `visuals` parametresi. Python tarafı değişmedi (sahne türü `ai_image` zaten işleniyordu).
- **Kısa ekran:** `v2Fit` kart içeriği sığmazsa `hx2-scroll` kipini açar. **Düzeltilen hata:** `relayout` başlatma işlevinin içinde yerel kalıyordu; paletteki "yerleşimi değiştir" ve hızlı menüdeki "klasik yerleşim" çağrısı hata veriyordu.
- **Telefon sayfası (`m.html`):** dokunma hedefleri 44 piksel; 48 arayüz metni 12 dilde kataloga eklendi; durum etiketleri katalog anahtarlarına bağlandı.
- **On dil:** yeni dosyalar `apps/hud/assets/hud-i18n-pages-{es,fr,de,it,pt,ru,ar,ja,ko,zh-CN}.js` (dil başına 510 metin; anahtar = çift sırası). Gerekçe: her dil yalnız seçildiğinde yüklenir. `hud-i18n.js` `addPairs(pairs, dil, L)`; `hud-surface.js` dosya adını sabit listeden kurar. Yeni metin eklenirken çift `hud-i18n-pages.js` **sonuna** eklenir ve her dil dosyasına aynı sırayla yazılır (ortaya eklemek sıraları kaydırır).
- **Uyandırma modeli:** değiştirilmedi; seçenekler kullanıcı kararını bekliyor (yeni bağımlılık gerekir).
- Doğrulama: tam paket geçti (671 test). Tarayıcıda 1366×768'de kaydırma kipi, 1920×1080'de kaydırmasız yerleşim, telefon sayfasının üç sekmesi (hiçbir onay veya gönderme yapılmadan) ve Almanca, Japonca, Arapça alt sayfa denendi.

### 2026-10-10 — Uyandırma motoru, gözden geçirme katmanı, rehberler
- **Uyandırma (kullanıcı onayıyla kuruldu):** `sherpa-onnx` pip paketi uyandırma ortamına (`skills/wake/.venv`) kuruldu; anahtar sözcük modeli `skills/wake/kws/` altına indirildi (yaklaşık 20 MB, Apache-2.0). `sidecars/wake_sidecar.py`: ikinci motor Vosk ile birlikte çalışır (`MERGEN_WAKE_ENGINE` = both | vosk | kws; varsayılan both). KWS yüklenemezse Vosk çalışmaya devam eder. Ölçüm (Windows'un yerleşik İngilizce sesleriyle sentezlenmiş 28 kayıt): 12 "Hey Mergen"den 10'u yakalandı, 16 farklı cümlede yanlış alarm yok. **Gerçek sesinizle ve Türkçe aksanla ölçülmedi.** Çalışan yardımcı süreç yeniden başlatılmadı; yeni motor Mergen yeniden başlatılınca devreye girer.
- **Gözden geçirme katmanı (yeni dosyalar ve gerekçeleri):** `services/operator/review.js` (review/1: sabah özeti, onay gruplama, iş sonu kanıt özeti, haftalık gözden geçirme, içerik performans döngüsü; saf, salt-okunur, LLM'siz), `apps/hud/review.html` (sayfa), `tests/operator-review.test.js` (6 test). Uçlar: `GET /api/review/{morning,weekly,proofs,performance,approvals}`. Araçlar (read): `morning_digest`, `weekly_review`, `work_summary`, `idea_performance`.
- **Onay gruplama:** `approvals.html` aynı araçtan birden çok bekleyen onayı gruplar. Toplu onay yalnız geri alınabilir ve kalıcı izne açık türlerde sunulur; güvenlik, birebir onay ve geri alınamaz türler tek tek onaylanır. Her onay mevcut uca tek tek gider; kutular varsayılan olarak seçili değildir; onay penceresi yüklenemezse toplu işlem yapılmaz.
- **Sabah özeti telefona:** `/m` Bugün sekmesinde kart olarak görünür. **Bildirim gönderilmez** (anlık bildirim paketi kurulu değil; kurulması ayrı onay ister).
- **İçerik performans döngüsü:** yalnız öneri üretir, puanları değiştirmez; YouTube verisi olmadığı için bugün "veri yok" döner.
- **Rehberler:** `docs/HESAPLAR-VE-OAUTH-YAPILACAKLAR.md` (hesap stratejisi, önem sırasıyla yapılacaklar ve bağlantılar, ücretsiz web sitesi raporu), `docs/YOL-HARITASI-TASLAK.md` (tanıtım, büyüme, gelir; **kullanıcı onayı bekliyor**, MASTER-PLAN'a eklenmedi).
- Doğrulama: tam paket geçti (678 test); gözden geçirme katmanı gerçek veritabanında salt-okunur denendi. Yeni uçlar çalışan Mergen'e yeniden başlatmadan sonra yüklenir.

### 2026-10-10 — Günlük kullanım katmanı (eksikler listesi, 1. ve 2. grup)
- **Yeni dosyalar ve gerekçeleri:** `services/operator/quiet-hours.js` (quiet/1: sessiz saatler; ayar `ops_state` içinde, varsayılan kapalı; zamanlayıcıya tek bir atlama denetimi olarak bağlanır), `services/voice/stt-corrections.js` (stt-fix/1: konuşma tanıma çıktısında sözcük düzeltme sözlüğü; yerleşik kısa liste + kullanıcının ekledikleri), `tests/daily-controls.test.js`.
- **Sessiz saatler:** `scheduler.js` sessiz saat içindeyse iş akışını çalıştırmaz, bir sonraki zamana erteler ve denetim kaydına `quiet-skip` yazar; kaçan çalışma sonradan topluca çalışmaz. Araç `quiet_hours` (internal); uçlar `GET/POST /api/quiet-hours` (yazma yalnız yerelden). Elle başlatılan işler ve kill switch etkilenmez.
- **Sözcük düzeltme:** `/api/stt` yanıt metnine uygulanır (ses ve model değişmez); yalnız tam sözcük eşleşir. Araç `voice_corrections` (internal).
- **Web araması:** `web_search` aracı (`core/tools.js`; risk read; en çok 8 sonuç; sorgu gizli değer taramasından geçer, gizli değer içeren sorgu gönderilmez). Sonuç dış içeriktir: `guard.UNTRUSTED` kümesinde, karantina kuralları geçerli. Atlas'ın araç listesine eklendi. Anahtar gerektirmez.
- **Gözden geçirme eklemeleri** (`review.js`): gün sonu özeti (`evening_digest`), onay geçmişinde arama (`approval_history`; yalnız araç adı ve gerekçede arar). Uçlar `/api/review/evening`, `/api/review/approval-history`. İkisi de salt-okunur.
- **Arayüz** (`hud-vnext.js`): tepside Video Kalitesi ve İş Akışı Maliyeti girişleri (31 giriş); komut paletinde diller arası arama (Türkçe I/ı tuzağına karşı dil bağımsız katlama); canlı bantta son güncelleme saati ve geri sayım; ana ekranda öneri sayısı ve gelir hedefi hapları; Gelen Kutusu'nda seçilen işin önizlemesi; pano komutları (özetle, çevir, düzelt: pano metni ek olarak yüklenir ve istek giriş kutusuna **yazılır, gönderilmez**); sayfa açma komutları ("onayları aç", "izinleri göster"; yalnız bilinen tepsi girişleriyle eşleşir, eşleşmezse normal istek olarak ajana gider); kart seçicide ▲▼ ile sıralama (`cards` tercihi artık kullanıcının sırasını korur).
- **Sayfalar:** `approvals.html` onay geçmişi araması; `review.html` gün sonu özeti ve sessiz saatler. 14 yeni metin on dilde eklendi (çift sırası 539–552).
- Doğrulama: tam paket geçti (683 test). Çalışan HUD üzerinde 1920×1080'de tepsi (31 giriş), "onay" ve "idea" aramaları, sayfa açma komutu (ilgisiz cümlelerde tetiklenmediği dahil), Gelen Kutusu önizlemesi ve kart sıralama denendi. Yeni uçlar ve araçlar yeniden başlatmadan sonra yüklenir; o zamana kadar ilgili bölümler "yeniden başlatıldıktan sonra kullanılabilir" yazar.
- **Bilinen sınır:** web araması tek bir arama sayfasının HTML çıktısına dayanır; sayfa yapısı değişirse araç boş sonuç döner (hata vermez). Sürükle bırak ile kart taşıma yapılmadı (ok düğmeleriyle sıralama var).

### 2026-10-10 — Eksikler listesi 3. grup: görsel düzenleme stüdyosu, cümle cümle seslendirme, kart sürükleme, telefon kartları
- **Yeni dosyalar ve gerekçeleri:** `tests/image-studio.test.js` (5 test; model gerektirmeyen işlemler gerçek Python ile, FLUX sahte alt süreçle), `tests/hud-cards-phone.test.js` (2 test). Yeni servis dosyası yok; mevcut `image-tools.js`, `image_tools.py` ve `studio.py` genişletildi. **Yeni model veya paket indirilmedi.**
- **Görsel düzenleme stüdyosu (image-tools/2; A4):**
  - `image_edit` yeni işlemler: `remove_object` (OpenCV klasik doldurma; küçük nesne, yazı, leke; bölge görselin %35'ini geçemez), `extend` (tuvali orana genişletir; boşluk bulanık ya da aynalı kopya), `upscale` (2, 3, 4 kat; Lanczos + keskinleştirme), `overlay` (çalışma alanındaki saydam görseli üstüne koyar). Üçü de **üretken değildir**; araç açıklaması bunu söyler.
  - `image_thumbnail` (yeni araç, write): marka şablonuyla küçük resim ve kapak (kanal rengi, vurgu çubuğu, kalın başlık, köşe etiketi; YouTube 1280×720, kare, hikâye). Model gerektirmez.
  - `image_regenerate` (yeni araç, write): görselden görüntüye ve **yalnız seçilen bölgeyi yeniden üretme** (nesne değiştirme). Kurulu yerel FLUX'un `--init-img` ve `--mask` desteğini kullanır (`studio.py` içinde tek yeni işlev: `ai_image_from`). Bölge dışı pikseller kaynakla aynı kalır (üretilen yalnız maskeyle geri yerleştirilir). Gerçek kişi adı geçen isteme reddedilir (`IMAGE_REAL_PERSON_REJECTED`); gizli değer ve izinsiz iddia denetimi aynen geçerli.
  - Üç araç da yazma risklidir (onay kuyruğu veya kalıcı izin), yalnız çalışma alanındaki `images/` klasörüne yeni dosya yazar, kaynağı değiştirmez, paylaşım yapmaz.
  - **Ölçüm (bu bilgisayar, 4 GB ekran kartı):** 640×640 görselde bölge yeniden üretme 360 saniye sürdü. Sonuç: istenen nesne üretildi, bölge dışı değişmedi, ama **dikdörtgenin kenarı görünüyor** (bölgenin içindeki arka plan da yeniden üretildiği için). Özel doldurma modeli (FLUX Fill) kadar temiz değildir.
  - **Yapılmadı (yeni model indirmesi ister, onay bekliyor):** model tabanlı büyütme (ESRGAN) ve özel doldurma modeli. Ayrıntı `docs/YASIN-ACTIONS.md` kararlar bölümünde.
- **Cümle cümle seslendirme ve araya girme (A3; `hud-voice-replies.js`):** uzun yanıt cümle sınırlarından en çok üç parçaya bölünür; ilk parça hazır olunca çalar, sonraki parça o çalarken hazırlanır. Toplam sınır (400 karakter), bağlam alanları ve sunucu politika kapısı **aynı**; aynı anda en çok bir istek açık olur. Kullanıcı yazmaya, konuşmaya ya da yeni mesaj göndermeye başlayınca çalan ses kesilir (`voiceBargeIn`). Sonraki parça reddedilirse ses sessizce biter, metin ekranda kalır. **Yapılmadı:** dil modelinin yanıtını üretirken akıtmak (sunucu tarafı akış); bu ayrı ve daha büyük bir iştir.
- **On iki dilde sesli yanıt (A2): yapılmadı, karar bekliyor.** Arapça, Rusça, Korece ve Almanca için kurulu Kokoro modelinde ses yok; yeni ses motoru ve model indirmesi gerekir. Seçenekler `docs/YASIN-ACTIONS.md` kararlar bölümünde.
- **Kart sürükleme (A10):** kart seçicide gösterilen kartlar sürüklenip bırakılarak sıralanır (`moveCard`); ok düğmeleri klavye için duruyor.
- **Telefon sayfası (A11; `m.html`):** Bugün sekmesine ana ekrandaki kartların karşılıkları eklendi: canlı ekip durumu (çalışan uzman ve görevi, bugünkü ve haftalık görev sayısı), gelir hedefi, sistem (bugünkü model çağrısı, GPU, bulut ve yerel model). Yalnız okuma uçları; uç yoksa bölüm gizli kalır. Sekiz yeni etiket 12 dilde.
- Doğrulama: tam paket 692 test (bir test bilinen kararsız ek yükleme testi; tek başına geçti). Gerçek denemeler: küçük resim ve tuval genişletme üretildi ve gözle bakıldı; FLUX ile bölge yeniden üretme bir kez çalıştırıldı (yukarıdaki ölçüm); telefon sayfası 375 pikselde ve kart sürükleme 1920×1080'de çalışan HUD üzerinde denendi.

### 2026-10-10 — On iki dilde sesli yanıt, model tabanlı büyütme (kullanıcı onayıyla indirildi)
- **Kullanıcı kararı:** dört dilin sesi ve ESRGAN indirilsin; yerel ses kişisel kullanım için açılsın; İngilizce sesli yanıt çalışsın.
- **İndirilenler (depo dışında; özetleri doğrulandı):**
  - Piper sesleri, kaynak `rhasspy/piper-voices` (Türkçe sesin geldiği yer), her biri yaklaşık 63 MB, `skills/studio/piper/` altında: `de_DE-thorsten-medium` (veri lisansı CC0), `ru_RU-denis-medium` (CC0), `ar_JO-kareem-medium` (model kartı lisansı belirtmiyor: "See URL"), `ko_KR-kss-medium` (CC BY-NC-SA 4.0: **ticari kullanıma kapalı**). Yeni paket kurulmadı (`piper-tts 1.8.0` zaten kuruluydu).
  - `RealESRGAN_x4plus.pth` (67 MB, BSD-3-Clause), kaynak Real-ESRGAN'ın resmî sürüm sayfası, `skills/sdcpp/models/esrgan/` altında. Dosyayı yalnız kurulu görsel üreticisi (C++) okur; Python ile açılmaz.
- **Yerel ses beş dilde:** `studio/voice_tr.py` (`speak <çıktı> [dil]`; dil yalnız sabit listeden), `services/voice-tr.js` (`LANGS`, `speak(text, lang)`), `/api/voice-tr/speak` gövdesinde `lang`. Türkçe çağrı biçimi değişmedi.
- **Sesli yanıt artık yanıt metninin diline göre** (`hud-voice-replies.js`: `detect`, `route`): Türkçe, Almanca, Rusça, Arapça, Korece yerel ses ucuna; İngilizce, İspanyolca, Fransızca, İtalyanca, Portekizce, Japonca, Çince, Hintçe mevcut `/api/tts` ucuna gider. Bir uç başarısız olursa diğerine geçilmez; metin ekranda kalır. Sunucudaki Kokoro politikası (`voice-policy/3`) **değişmedi**.
- **İngilizce neden konuşmuyordu:** sunucu İngilizce sesi üretiyordu; istemci dili arayüz diline bakarak seçtiği için arayüz Türkçeyken İngilizce yanıt "yalnız metin" sayılıyordu. Ayrıca mikrofonla sorulan sorunun yanıtı yalnız Türkçeyse okunuyordu. İkisi de düzeltildi: mikrofonla sorulan sorunun yanıtı hangi dildeyse o dilin sesiyle okunur (`spoken`; anahtar açıksa çift ses olmaz).
- **Model tabanlı büyütme:** `image_edit` → `{op:"upscale",factor,quality:"model"}`. Ölçüm: 256×256 → 1024×1024 30 saniye; 640×640 → 2560×2560 163 saniye. Girdi en çok 1,1 megapiksel. Varsayılan hızlı yol (Lanczos) aynen duruyor.
- **Chatterbox: açılmadı, karar bekliyor.** Çok dilli model diskte kurulu ve on iki dili tek sesle konuşabiliyor, ama bu bilgisayarda işlemci üzerinde çalışıyor: 4 Ekim ölçümünde 2 saniyelik ses 17–42 saniyede üretildi (gerçek zamanın 10–30 katı). Sohbet yanıtı için kullanılamaz. Açmak altı güvenlik testini ve ses politikasını yeniden yazmayı gerektirir; bu yüzden hız bilgisiyle birlikte kullanıcıya soruldu.
- **Tek ses:** hızlı çalışan ve on iki dili tek sesle konuşan yerel bir model bu bilgisayarda yok. Bugünkü çözüm dil başına bir ses (Kokoro yedi dil + Hintçe, Piper beş dil).
- Doğrulama: beş Piper sesi gerçek sentezle denendi (5–9 saniyelik ses 0,4–1,3 saniyede; süreç başlatma dahil istek başına 2–6 saniye). Çalışan HUD üzerinde arayüz Türkçeyken İngilizce yanıtın `/api/tts`, Türkçe yanıtın yerel uca gittiği görüldü. Model büyütme gerçek görselde denendi ve hızlı yolla yan yana bakıldı (model belirgin biçimde daha keskin). **Sunucu tarafı (dil parametresi, model büyütme) yeniden başlatmadan sonra yüklenir;** o zamana kadar Almanca, Rusça, Arapça, Korece yanıt Türkçe sesle okunur.

### 2026-10-10 — Supertonic 3 denemesi, Chatterbox'ın kaldırılması, küçük çekmece, sohbet sönmesi
- **Supertonic 3 (kullanıcı onayıyla indirildi; henüz yanıt akışına bağlanmadı):** `supertonic 1.3.1` paketi (MIT, 51 KB, saf Python; bağımlılıkları zaten kuruluydu, `--no-deps` ile kuruldu) Studio ortamına; model dosyaları (yaklaşık 400 MB, OpenRAIL-M, sabit sürüm `3cadd1ee`, dört ONNX dosyasının özeti doğrulandı) `skills/studio/supertonic/` altına. Ölçüm (bu bilgisayar, işlemci): yükleme 1,2 sn; on bir dilde 6–9 saniyelik ses 1,6–2,0 saniyede (gerçek zamanın yaklaşık dört katı hızlı). Aynı ses stili on bir dilde çalışıyor (Çince yok). Üretilen sesler konuşma tanımayla geri okundu: sekiz dilde metin neredeyse birebir geri geldi. **Doğallığı kulakla değerlendirilmedi;** örnekler `data/voice-samples/` altında, ses seçimi kullanıcıda.
- **Chatterbox kaldırıldı (kullanıcı kararı):** `services/chatterbox-runtime.js`, `services/chatterbox-voice.js`, `services/voice/chatterbox-policy.js`, `studio/chatterbox_server.py`, `config/chatterbox-manifest.json`, iki belge ve `/api/chatterbox/*` uçları silindi; Video Launch sayfasındaki satır kalktı. Politika tablosundaki ret satırı **korundu** (`chatterbox_local` adıyla gelen istek reddedilir). YouTube testleri `tests/youtube-distribution.test.js` dosyasına taşındı. Ses paketi kaydındaki değerlendirme girdisi ve eski faz raporları tarihçe olarak duruyor. **Diskteki kurulum (`skills/chatterbox`) silinmedi;** temizlik listesinde.
- **Küçük çekmece:** sekiz başlık ve açılır alt menüler yerine altı hızlı giriş (Gelen Kutusu, Onaylar, Uzun videolar, Sosyal taslaklar, Gelir ve Operasyon, Haftalık gözden geçirme) ve Sistem merkezi. Çekmece içeriği kadar yer kaplıyor (1920×1080'de yaklaşık 950 pikselden 361 piksele). Diğer 26 sayfa Sistem merkezinde (artık sekiz başlığın hepsini gösterir) ve Ctrl+K aramasında.
- **Sohbet sönmesi:** 75 saniye girdi olmayınca baloncuklar soluklaşır (son mesaj yarı görünür kalır); fare üstüne gelince, yazınca, yeni mesaj gelince geri gelir. Mesaj silinmez. Mergen yanıt hazırlarken, giriş kutusunda yazı varken sönmez; onay bağlantısı taşıyan ve sistem mesajları solmaz.
- **Temizlik taraması:** `docs/TEMIZLIK-ADAYLARI.md` (yalnız liste; hiçbir şey silinmedi).
- Doğrulama: tam paket geçti (689 test). Çekmece, Sistem merkezi (31 sayfa, gizli sayfanın açılması) ve sönme çalışan HUD üzerinde 1920×1080'de denendi.

### 2026-10-10 — Tek ses: Supertonic 3, M5 (kullanıcı seçimi)
- Kullanıcı beş erkek sesi Türkçe ve İngilizce dinleyip **M5**'i seçti.
- `studio/voice_tr.py`: Supertonic kuruluysa on bir dil (en, tr, de, ru, ar, ko, ja, es, fr, it, pt) aynı sesle okunur; model indirilmez (`auto_download=False`). Kurulu değilse betik eskisi gibi beş Piper diliyle çalışır. Sağlık çıktısı motoru ve dilleri bildirir.
- `services/voice-tr.js`: izinli dil listesi on bire çıktı; `MERGEN_SUPERTONIC_DIR` alt sürece geçer.
- İstemci: yerel ses dillerini sunucudan öğrenir (`/api/voice-tr/health` → `languages`; `setLocal`). Sunucu bildirmeden önce varsayılan beş dil geçerlidir, yani yeniden başlatmadan önce İngilizce mevcut uçtan okunmaya devam eder (gerileme yok).
- Çince ve Hintçe Kokoro ucunda kalır. Piper sesleri diskte duruyor (Supertonic kaldırılırsa devreye girer).
- Ölçüm: istek başına (süreç başlatma dahil) yaklaşık 2,5 saniye; kısa cümlede ses süresine yakın. Sürekli çalışan bir ses süreci bunu kısaltır; yapılmadı.
- Doğrulama: tam paket geçti (690 test); betik en, tr, ja için M5 ile gerçek ses üretti, zh reddedildi. Türkçe yanıt şimdiden M5 ile okunur; diğer on dil **Mergen yeniden başlatılınca** M5'e geçer.

### 2026-10-10 — Sürekli açık ses süreci ve temizlik
- **Sürekli ses süreci** (`studio/voice_tr.py serve`, `services/voice-tr.js`): model bir kez yüklenir; istekler stdin/stdout satırlarıyla gider (ağ portu yok). İlk sesli istekte başlar, 10 dakika boş kalınca kapanır, Mergen kapanınca sonlanır; test modunda ve kill switch açıkken çalışmaz. Süreç başlatılamaz ya da ölürse aynı betik tek seferlik kipte çalışır (aynı motor ve ses). Ölçüm: ilk istek 2,8 sn; sonrakiler 0,85–1,35 sn (3–5 saniyelik ses için). Önceki düzende her istek yaklaşık 2,5 sn idi.
- **Temizlik (kullanıcı onayıyla):** depodan 102 dosya kaldırıldı (22 bağlı olmayan eski servis, `archive/`, `flows/`, `installer/`, `policies/`, `dist/`, iki video, deneme betikleri, kullanılmayan iki HUD varlığı). Depo dışındaki kalıntılar silinmedi, `E:\MERGEN\_silinecek-2026-10-10\` altına taşındı (yaklaşık 13,2 GB). Ayrıntı ve taşınamayan/bırakılan kalemler: `docs/TEMIZLIK-ADAYLARI.md`.
- **Düzeltilen yanlış:** üç başlatıcı dosyayı (`start.bat`, `start-mergen.cmd`, `start-voice.cmd`) listede "boş" diye yazmıştım; boyutu yuvarlanmış görmüştüm. Silme sırasında bir test bunu yakaladı; dosyalar geri alındı ve duruyor.
- `CLAUDE.md` §9 güncellendi (silinen eski yollar, Chatterbox, bugünkü ses düzeni).
- Doğrulama: tam paket geçti (691 test); taşımadan sonra HUD ve ses ucu yanıt veriyor. Temizlikten önce veritabanı yedeği alındı (`temizlik-oncesi`).

### 2026-10-10 — Akışlı yanıt, video sesi M5, ses belgesi, gelir ve maliyet grafikleri
- **Yeni dosyalar ve gerekçeleri:** `services/revenue/charts.js` (revenue-charts/1: gün gün gelir, gider, model çağrısı ve tahmini maliyet serileri; saf, salt-okunur), `docs/VOICE.md` (ses konusunda tek güncel belge), `tests/stream-reply.test.js` (4 test), `tests/revenue-charts.test.js` (3 test).
- **Akışlı yanıt:** `core/llm.js` Gemini sürücüsü isteğe bağlı `onText` ile akış ucunu kullanır (parçalar düşünme imzalarıyla aynen saklanır; sonuç biçimi değişmez). `core/agent.js` yalnız HUD kanalında, kayda geçen ve hassas olmayan turda `chat:delta` yayar; her model çağrısı ayrı adımdır. HUD yalnız kendi bekleyen turunun parçalarını baloncuğa yazar; nihai metin her zaman `/command` yanıtından gelir. Kalıcı kayıt ve onay akışı değişmedi.
- **Akışlı ses** (`hud-voice-replies.js` `stream`): ilk cümle tamamlanınca ses isteği gider; toplam 400 karakter, en çok üç parça, aynı anda tek istek, tek uç kuralları aynı. VOICE ON açıkken ya da tur mikrofonla sorulduysa çalışır.
- **Sınır:** akış yalnız Gemini sürücüsünde. OpenAI uyumlu, Ollama, yerel ve Anthropic sürücülerinde yanıt eskisi gibi bütün gelir. **(2026-10-16: kalktı; akış bütün sağlayıcılarda.)**
- **Video sesi:** `studio.py` `tts()` bilet denetiminden sonra, `STUDIO_NARRATION_ENGINE=supertonic` ise M5 ile seslendirir (yalnız İngilizce; kelime zamanlaması korunur). Motor render başında bir kez seçilir (`studio.js` `narrationStatus`), günlüğe yazılır; kurulu değilse render başlamadan Kokoro seçilir, render ortasında geçiş olmaz. Araç: `narration_voice` (internal).
- **Ses belgeleri:** beş eski belge `docs/arsiv/ses/` altına taşındı; `docs/VOICE.md` bugünkü düzeni, kuralları, ölçümleri ve lisans notlarını toplar. Supertonic lisansı (OpenRAIL-M) üretilen içeriğin makine üretimi olduğunun belirtilmesini ister; yüklenen videolarda bu bildirim kullanılmalıdır.
- **Grafikler:** `GET /api/revenue/charts?days=` (salt-okunur) ve Gelir & Operasyon sayfasında yeni bölüm: günlük gelir, günlük gider, günlük model çağrısı, tahmini model maliyeti, hedefe göre ilerleme. Kütüphane yok (satır içi SVG); veri yoksa "veri yok" yazar. Yedi yeni metin on dilde (çift sırası 553–559).
- Doğrulama: tam paket geçti (698 test). Gerçek denemeler: bir gerçek Gemini akış çağrısı (ilk parça 0,9 sn; biçim doğrulandı); M5 ile gerçek seslendirme ve kelime hizalaması (biletsiz çağrının reddedildiği dahil); grafik modülü gerçek veritabanında salt-okunur (kasa defterinde kayıt yok; son 30 günde 2.339 model çağrısı, tahmini 5,2 USD); grafik bölümü örnek veriyle tarayıcıda çizdirildi. **Hepsi Mergen yeniden başlatılınca devreye girer.** Akışın çalışan HUD üzerinde uçtan uca denenmesi yeniden başlatmadan sonra yapılabilir.

### 2026-10-11 — Toplu paket: yetenek farkındalığı, kendini geliştirme, canlı skill'ler, günlük araçlar, ekran yardımcısı
Kullanıcı kararları: yerel ekran görüntüsü onaysız; güvenlik çekirdeği kendini geliştirmenin dışında; onaylanan skill her seferinde onay istemesin; yetenek dökümü ve kimlik kuralı; ekran yardımcısı (köşe orb'u ve imleç kipi); günlük araçların hepsi.

- **Yeni dosyalar ve gerekçeleri:** `services/core/capabilities.js` (capability-index/1: gerçek araç kaydından yetenek dökümü), `services/self-dev-boot.js` (self-boot/1: açılışta otomatik geri dönüş; başka modül yüklemez), `services/core/backup-rehearsal.js` (backup-rehearsal/1: yedekten geri dönme provası), `services/skills/live.js` (live-skills/1: tarif tipi canlı skill'ler), `services/operator/daily-tools.js` (daily-tools/1: hatırlatıcı, not, yapılacaklar, dosya bulma, program ve pencere, güne başla), `services/companion-runtime.js` ve `sidecars/companion.py` (ekran yardımcısı), testler: `capabilities`, `self-dev`, `live-skills`, `daily-tools`, `companion`.
- **Bulunan ve düzeltilen üç gerçek sorun:**
  1. **Ulaşılamayan araçlar:** ekip lideri kipinde yaklaşık 65 araç (görsel araçları, belge soru-cevap, özetler, sessiz saatler, kontrollü PC kullanımı önerileri ve diğerleri) hiçbir uzmana atanmamıştı; Mergen bunlara ulaşamıyordu. Hepsi `services/crew.js` içinde uzmanlara dağıtıldı; `tests/capabilities.test.js` atanmamış aracı yakalar.
  2. **Kalıcı izinler uzmanlarda geçersizdi:** kullanıcının verdiği kalıcı izinler yalnız ana ajanda işliyordu; ekip lideri kipinde her iş uzmana gittiği için fiilen hiç kullanılmıyordu. Artık uzmanlarda da geçerli (dış içerik okunduktan sonra ya da kill switch açıkken kullanılmaz).
  3. **Boş model yanıtı:** Gemini araçlarla çalışırken sık sık hiç içerik döndürmüyor; ajan bunu "Tamam." olarak gösteriyordu. Ana araç listesi 34'e indirildi ve boş yanıtta aynı modele kısa bir hatırlatmayla en çok üç kez daha soruluyor (başka modele geçiş değildir; denemeler kullanım sayacına yazılır). Ölçüm: yeniden denemeyle 36 denemenin 36'sı doğru araç ya da yanıtla bitti; yeniden denemesiz aynı sette 12 sorunun 3–4'ü boş dönüyordu.
- **Yetenek dökümü ve kimlik kuralı:** talimatın başında sabit kimlik kuralı ve kayıttan üretilen döküm (yetenek → kimde, onay isteyip istemediği, hesabın bağlı olup olmadığı). Saat, hafıza ve canlı skill satırı sona alındı (önbellek dostu). Araç: `capabilities`. Yeni araçlar: `weather` (Open-Meteo; anahtar gerekmez; yanıt yalnız doğrulanmış sayılardan kurulur), `news_headlines` için `tr` kanalı (TRT Haber, NTV, BBC Türkçe).
- **Yerel ekran görüntüsü:** `pcuse.proposeScreenshot` artık onay istemeden alır ve yalnız bu bilgisayarda saklar; buluta gönderim ayrı onay olarak kaldı.
- **Kendini geliştirme (self-dev/2):** korunan çekirdek listesi (güvenlik, onay, politika, kimlik, veri katmanı, PC kullanımı, bu dosyalar) değiştirilemez; kum havuzunda (ayrı çalışma ağacı) tam test paketi; birleştirmeden önce sınanan sürümle aynılık denetimi, değişen dosyaların yeniden denetimi, veritabanı yedeği ve geri dönüş etiketi; yeni kod açılışta çökerse `self-dev-boot` önceki sürüme döner. **`self_merge` kalıcı izne kapatıldı** (önceden günde 5 kalıcı izinle açıktı): her birleştirme ayrı insan onayı ister. Kum havuzunda satır sonu dönüşümü kapatıldı; açıkken testlerin tamamı başarısız oluyordu (ölçüldü, 707/707 ile doğrulandı).
- **Yedek provası:** `backup_restore_test` aracı ve açılıştan sonra haftalık otomatik prova. Gerçek yedekle denendi: 81 tablo, bütünlük denetimi geçti.
- **Canlı skill'ler:** skill kod değil, talimat ve mevcut araçlardan bir alt kümedir. `skill_suggest` doğrular, kum havuzunda (yalnız okuma araçları çalışır) sınar ve onaya sunar; `skill_approve` (her zaman insan onayı) canlıya alır; `skill_use` günlük tavan içinde yeniden onay istemeden çalıştırır. Skill onayı yalnız kalıcı izne açık araçları kapsar; yayınlama, trade, silme gibi araçlar skill içinde de her seferinde onaya düşer; güvenlik ve kendini değiştirme araçları tarife alınamaz. `skill_candidates` tekrar eden istekleri (LLM'siz) bulur.
- **Günlük araçlar:** `reminder_set/list/cancel` (zamanı gelince `reminder:due` olayı; HUD ve ekran yardımcısı gösterir ve okur), `note_add/list`, `todo_add/list/done`, `file_find` (yalnız ad, tür, tarih; içerik okunmaz), `app_open` ve `window_control` (yalnız sabit liste; kullanıcı metni komuta girmez), `day_start`.
- **Ekran yardımcısı:** yeni bağımlılık yok (uyandırma ortamındaki tkinter + ctypes + sounddevice). Köşede orb; tıklayınca mini giriş; kısayollar: giriş, bas-konuş, dikte, seçili metinle yardım, imleç kipi, imlece bak (bir kısayol başka uygulamadaysa yedeği kurulur). Yalnız 127.0.0.1 üzerindeki Mergen ile konuşur; kendi başına araç çalıştırmaz; ekranı izlemez; mikrofon ve pano yalnız kısayolla. Onay ve hatırlatıcı bildirimlerini gösterir. Ayar: `companion` aracı.
- **Doğrulama:** tam paket geçti (721 test). Gerçek denemeler: yetenek soruları gerçek modelle (36/36); hava ve Türkiye gündemi canlı servisle; yedek provası gerçek yedekle; kum havuzunda tam test koşusu ayrı çalışma ağacında; ekran yardımcısının kendi sınaması (pencere açıldı, altı kısayol kuruldu, mikrofon yolu açıldı). **Denenmeyenler:** kendini geliştirmenin uçtan uca bir birleştirmesi ve otomatik geri dönüşü; canlı skill'in gerçek modelle önerilip onaylanması; ekran yardımcısının Mergen'e gerçek istek göndermesi, dikte ve seçili metin akışı. Hepsi yeniden başlatmadan sonra kullanıcının denemesini bekliyor.

### 2026-10-11 — Ayırt edici sekiz özellik ve dört ek (makbuz, geri alma, dosya dizini, sağlık, güncelleme, profil, Telegram, toplantı, karakter)
Kullanıcı kararları (2026-10-11): sekiz özelliğin tamamı; tek tıkla onayda geri alınamaz işler iki adım; dört ek (sağlık taraması + bileşen güncelleme denetimi ve otomatik güncelleme, "dışarı ne çıktı" dökümü, "beni tanı", tek adımda geri alma); dosya dizinine varsayılan klasörlerin üstüne H: sürücüsü; kurulum sihirbazına eksik adımlar; trade kurulumdan çıkar.

- **Yeni dosyalar ve gerekçeleri:**
  - `services/operator/receipt.js` (receipt/1): günlük makbuz, geri alma günlüğü, onaylardan öğrenme. Gözden geçirme modülü (`review.js`) özet üretir ama işlem geri almaz ve dışarı çıkanı göstermez.
  - `services/core/egress-log.js` (egress-log/1): dışarı çıkan isteklerin sayacı (hedef, tür, yaklaşık boyut; içerik yok).
  - `services/hud/routes-companion.js`: ekran yardımcısına özel uçlar (`/api/companion/look`, `/api/companion/away`).
  - `services/files-index.js` (files-index/1): klasörleri arka planda artımlı dizinler. Ekler modülü tek tek yüklenen dosyalar içindir.
  - `services/operator/profile.js` (profile/1): "beni tanı" görüşmesi. Sihirbaz yalnız ilk açılışta çalışır; bu modül aynı profili sohbetten doldurur.
  - `services/operator/updates.js` (updates/1): bileşen güncelleme denetimi ve otomatik güncelleme. Hiçbir modül paket sürümlerine bakmıyordu.
  - `services/operator/health-scan.js` (health-scan/1): çalışma anındaki sağlık taraması ve haftalık yetenek sınavı. Modül durum sözlüğü sabit bir sözlüktür.
  - `apps/hud/receipt.html` ve testler: `receipt`, `files-index`, `profile`, `telegram-bridge`, `health-updates`, `companion-look`.
- **Yeni tablolar:** `file_index`, `file_chunks`, `file_chunks_fts` (FTS5). `CREATE TABLE IF NOT EXISTS` ile, ilk kullanımda ve yalnız yeniden başlatmadan sonra oluşur; mevcut tablolara dokunulmaz.
- **Tek tıkla onay** (`6ab341f`): HUD bildiriminde ve orb'da Onayla/Reddet; geri alınamaz işlerde iki adım (`standing-approvals.twoStep`).
- **Ekranı buluta göndermeden okuma** (`ad2bf82`): imlecin çevresi yerelde OCR ile okunur; görüntü bilgisayardan çıkmaz, yalnız okunan metin araçsız bir model çağrısıyla açıklatılır; gizli değer biçimi varsa modele de gitmez.
- **Günlük makbuz ve geri alma** (`8541451`): `/receipt` sayfası, `daily_receipt` ve `undo_last`. Geri alma yalnız tersi bilinen işlemleri kapsar: hatırlatıcı, not, yapılacak (son 24 saat). Diğer işlerde kanıt kaydındaki geri alma ipucu gösterilir.
- **Onaylardan öğrenme:** makbuzun içinde. 30 günde 5+ kez onaylanıp hiç reddedilmeyen ve izin verilebilir araç için kalıcı izin önerisi; 3+ kez reddedilen iş için kural önerisi. Yalnız öneridir: izni kullanıcı İzinler sayfasından verir.
- **Kendi dosyalarına soru sorma** (`f3169a6`): `files_ask`, `files_index_status`. pdf, docx, xlsx, pptx, txt, md, csv; dosya başına en çok 60 bin karakter. Yalnız okur. Gizli değer içeren parça dizine yazılmaz; adı hassas görünen klasörler (hesap, parola, banka, telefon yedeği, WhatsApp) atlanır ve raporlanır. Sonuç dış içerik sayılır. Ölçüm: varsayılan klasörler + H: içinde yaklaşık 3.370 belge; belge başına 0,5–0,8 sn (ilk dizin yaklaşık yarım saat, arka planda).
- **"Beni tanı" ve sihirbaz** (`f3dbffb`): `know_me` aracı (tek tek soru); sihirbaza şehir, dizinlenecek klasörler, ekran yardımcısı aç/kapa ve kalıcı izinler satırı eklendi. Trade hedefi, trade seçeneği ve Binance satırı sihirbazdan çıkarıldı; sihirbaz artık işlem laboratuvarını açıp kapatmaz. Kurulum merkezindeki trade kartı gizlendi (kod duruyor).
- **Telegram** (`573030b`): geri alınamaz işlerde iki adımlı onay (bilinmeyen onay iki adımlı sayılır), sesli mesajla komut (yerel konuşma tanıma; en çok 120 sn), onay mesajında gizli değer maskeleme.
- **Sağlık ve güncelleme** (`af70432`): `health_scan`; haftalık tur (tarama + 12 soruluk yetenek sınavı + güncelleme turu). Güncelleme kuralları: yalnız `package.json`'daki paketler; otomatik yalnız aralık içindeki yama/küçük sürüm ve sürüm en az 7 günlükse; `--ignore-scripts`; önce `package.json` ve kilit dosyası yedeği; sonra tam test; test geçmezse eski sürüme dönüş. Büyük sürüm, aralık dışı sürüm (0.x) ve kurulum betiği gerektiren paketler `component_update_apply` ile onaya gelir (kalıcı izin verilemez). Python bileşenleri otomatik güncellenmez.
- **Ekran yardımcısı** (`2b48a4c`): toplantı kaydı (kısayol 7; en çok 45 dk; geçici dosya iş bitince silinir), bağlam tetikleyicileri (yalnız hareketsizlik süresi; "Güne başla" önerisi ve 2 saatten uzun aradan sonra "siz yokken" özeti; öneri yalnız balona tıklanınca gönderilir), karakter görseli (durum başına PNG; yoksa orb).
- **Bulunan ve düzeltilen sorun:** güncelleme modülünün testi, varsayılan test koşucusuyla tam test paketini iç içe başlattı (onlarca süreç). Süreçler durduruldu (çalışan Mergen'e dokunulmadı); modüle test koşucusu içinde kurulum ve iç içe test yapmama denetimi eklendi (`NODE_TEST_CONTEXT`), test bunu doğruluyor.
- **Doğrulama:** tam paket geçti (748 test). Gerçek denemeler: yerel OCR ile bölge okuma; H: taraması ve dört belgenin gerçek okuyucuyla dizine yazılması (bellek içi); npm kayıt defterine karşı güncelleme denetimi (11 paket: 5 onay bekliyor, 1 bekleme süresinde, otomatik 0); ekran yardımcısının öz sınaması (7 kısayol, örnek karakterle 96 piksel pencere). **Uçtan uca denenmeyenler:** canlı Mergen'de bunların hiçbiri (yeniden başlatma gerekir); gerçek bir paketin otomatik güncellenip geri alınması; Telegram (bot bağlı değil); toplantı kaydının tutanağa dönüşmesi; haftalık yetenek sınavının gerçek modelle koşması.

### 2026-10-11 — Bileşen güncellemesi (npm ve Python)
Kullanıcı kararı: büyük sürümler ve Python bileşenleri dahil hepsi güncellensin, sınansın. Kod değişikliği ve yeni dosya yok.

- **npm (`ce583e9`):** `@composio/core` 0.21 → 0.22, `dotenv` 16 → 18, `imap-simple` 1 → 5 (aynı yayıncı ve depo doğrulandı), `playwright` 1.63 → 1.64 (eşleşen tarayıcı indirildi), `mailparser` 3.9.38, `screenshot-desktop` 1.15.7. Her paket ayrı çalışma ağacında tek tek kuruldu ve tam testle sınandı; canlı depoda 748/748.
- **Python:** studio 19, wake 14 paket (torch 2.14.1+cpu, torchvision 0.29.1+cpu, onnxruntime 1.31, huggingface_hub 2.2, numpy 2.5.4, tokenizers 0.23.3 ve diğerleri). huggingface_hub 2 wake ortamına üç geçişli paket getirdi (httpx2, httpcore2, truststore).
- **Bulunan ve çözülen iki sorun:** `av` 19, faster-whisper 1.2.1'in yazıya dökmesini bozdu (iki ortamda da); `av` 18.1.0'a geri alındı. `pyee` 14, Python playwright 1.63 ile uyumsuz; 13.0.1'e geri alındı. İkisi bilerek eski sürümde kalır.
- **Doğrulama (güncelleme öncesi ve sonrası aynı gerçek çağrılar):** Supertonic M5 Türkçe ses, yazıya dökme, Kokoro, OCR, arka plan silme, torch + open_clip, Vosk, anahtar sözcük motoru, ekran yardımcısı öz sınaması.
- **Denenmeyen:** Composio 0.22'nin gerçek oturumu, Mergen içinden Playwright, FLUX üretimi (pip'e bağlı değil), `skills/workspace/.venv`.
- **Bulgu:** `dotenv`, `imap-simple`, `mailparser`, `screenshot-desktop` kodda çağrılmıyor.

### 2026-10-11 — Ekran yardımcısı HUD diline uyar
- **Bulgu:** HUD dili yalnız tarayıcıda (localStorage) saklanıyordu; sunucu ve yardımcı bilmiyordu, yardımcı hep Türkçeydi.
- **Yeni dosya ve gerekçesi:** `config/companion-i18n.json` (companion-i18n/1): yardımcının ve yardımcı uçlarının 57 metni, on iki dilde. Python betiği ile Node ucu aynı metinleri okusun diye ortak veri dosyası; HUD'un `hud-i18n.js` sözlüğü tarayıcı betiği olduğundan Python'dan okunamaz.
- **Değişen:** `hud-i18n.js` (dil uygulanınca `POST /api/companion/lang`; uzak oturumda uç reddeder, hata yutulur), `routes-companion.js` (`GET/POST /api/companion/lang`, yalnız yerel; `ops_state` `hud:lang`; açık olay akışlarına `hud:lang`; "siz yokken" ve ekran okuma yanıtları seçili dilde), `companion.py` (menü, balonlar, onay kartı, uyarılar anahtarla; dil açılışta ve olayla). Yeni tablo yok.
- **Doğrulama:** 749/749; öz sınama İngilizce, Japonca ve Arapça adlarla açıldı. **Denenmeyen:** canlı Mergen'de HUD'dan dil değiştirince yardımcının geçişi (yeniden başlatma gerekir); Arapça ve Asya dillerinde balon yerleşiminin gözle denetimi; çevirilerin anadili gözüyle gözden geçirilmesi.

### 2026-10-11 — Üretilen çıktılar sohbette ve galeride
- **Yeni dosyalar ve gerekçeleri:** `services/outputs.js` (outputs/1): araçlar çıktıyı çalışma alanına yazıyordu ama hiçbir uç bu dosyaları tarayıcıya sunmuyordu. `apps/hud/assets/hud-media.js` (hud-media/1): sohbet baloncuğuna önizleme ekleyen ayrı betik; ana HUD ve telefon sayfası ortak kullanır, `index.html` içindeki sohbet koduna dokunmaz. `apps/hud/gallery.html`: tüm çıktılar için sayfa. `tests/outputs.test.js`.
- **Güvenlik:** yalnız GET; yalnız `images`, `videos`, `social`, `office` klasörleri ve sabit uzantı listesi; üst dizine çıkış, mutlak yol, ters eğik çizgi, gizli dosya ve klasör dışını gösteren bağlantı reddedilir; SVG ve HTML sunulmaz; yanıt `nosniff` ve kısıtlı içerik politikası taşır; oturum ve uzak erişim denetimi mevcut sunucu kapısındadır. Düğmeler ("büyüt", "arka planı sil", "yeniden üret") yalnız sohbete istek yazar; araç, ajanın normal onay kurallarından geçer.
- **Değişen:** `routes-ops.js` (üç GET), `index.html` ve `m.html` (betik etiketi), `hud-i18n-pages.js` (galeri çiftleri, sonda), `companion.py` (yanıt balonunda son PNG'nin küçük önizlemesi).
- **Doğrulama:** 753/753. Tarayıcıda geçici bir yerel sunucuyla gerçek çalışma alanına karşı denendi: baloncuk altında üç önizleme yüklendi, düğme metinleri İngilizce ve Türkçe doğru, düğme sohbete doğru isteği yazdı, büyüteç açılıp Escape ile kapandı, galeri altı görseli listeledi, süzgeçler çalıştı, yatay taşma yok.
- **Denenmeyen:** canlı Mergen'de gerçek üretimden sonra görünmesi, telefon sayfası, ekran yardımcısı balonundaki önizleme. **Yapılmayan:** gezinme tepsisine Galeri girişi; galeri metinlerinin on dile çevirisi.

### 2026-10-11 — Ekran yardımcısı menüsü Mergen tasarım dilinde
- Sağ tık menüsü Windows'un yerel menüsü (gri) yerine kendi çizilen pencere: koyu zemin, kızıl çerçeve ve satır vurgusu, kısayollar sağ sütunda. Yeni dosya yok; yalnız `sidecars/companion.py` ve testi.
- **Doğrulama:** 754/754; öz sınama menüyü kurdu (15 satır); ekran görüntüsüyle bakıldı. **Denenmeyen:** canlıda fareyle kullanım; Arapça ve Asya dillerinde hizalama.

### 2026-10-11 — Yanıt sırasında vinyet, tarayıcı parçalarında tema, Ekip kartında kehribar
Yeni dosya yok. Üç küçük görsel düzeltme (kullanıcının onayladığı paketin 5, 6 ve 8. maddeleri).

- **5. madde, neden:** kararma bilinçliydi. "Sinema" efekti düşünme, dinleme ve konuşma sırasında üstte ve altta ekran yüksekliğinin %5,5'i kadar **opak siyah şerit** açıyordu (`#cine .bar`, katman 40); üst sağlık çubuğu (16–50 px) ve alt canlı bant (son 30 px) tam bu şeridin altında kalıyordu. **Düzeltme (`apps/hud/index.html`):** şeritler kaldırıldı; yerine aynı anda açılan vinyet katmanı (`#cine .vigc`): köşelerde en çok %38 kararma, üstteki ve alttaki %7'lik bölgede maskeyle %45'e indirilir (bantların üstüne eklenen kararma en çok %17). Kartların hafif kısılması ve orb ışınları aynen duruyor. Her zaman açık olan eski vinyet (`.vig`) değişmedi.
- **6. madde, neden:** koyu temada sayfalar tarayıcıya `color-scheme` bildirmiyordu (yalnız açık tema ve gömülü yüzey bildiriyordu); tarayıcının kendi çizdiği parçalar (seçim listesi, tarih seçici, kaydırma çubuğu, stilsiz form alanı) açık renkli açılıyordu. **Düzeltme (`apps/hud/assets/hud-theme.js`):** tema uygulanırken `<html>` üzerine `color-scheme` yazılır (koyu veya açık). Bu betik 37 sayfanın hepsinde yüklü olduğu için tek noktadan geçerli; sayfa stillerine dokunulmadı.
- **8. madde (`apps/hud/assets/hud-vnext.css`):** Ekip kartında ve Ekip panelinde çalışan uzmanın rozeti, adı, çipi, kutu çerçevesi ve "ÇALIŞIYOR" yazısı kehribar (ekran yardımcısının orb'u zaten kehribardı). Karışmasın diye "bağlı değil" yazısı kehribardan soluk renge alındı.
- **Doğrulama:** 754/754. Tarayıcıda geçici yerel sunucuyla (`.claude/launch.json` → `hud-static`, yalnız statik dosya): sinema kipinde şerit yok, vinyet katmanı açık, maske hesaplanmış; `color-scheme` ana sayfada ve bir alt sayfada `dark`, stilsiz seçim kutusu koyu zemine döndü.
- **Denenmeyen:** canlı Mergen'de gerçek bir yanıt sırasında gözle bakış (statik sunucuda arka uç olmadığı için kurulum ekranı açılıyor); açılan seçim listesinin ve tarih seçicinin ekran görüntüsü (tarayıcının yerel penceresi yakalanamıyor); açık temada aynı tarama; Ekip kartının çalışan bir uzmanla görünümü.

### 2026-10-11 — Aynı anda birden fazla iş (iş şeritleri)
Paketin 4. maddesi. **Bulgu (mevcut kilit):** sunucuda kilit yoktu. "Bir istek bitmeden yenisi alınmıyor" iki şeyden geliyordu: HUD bir yanıt beklerken gönder düğmesini kilitliyordu (`state.busy`) ve ağır araç (render, görsel üretimi, yazı dökümü) sohbet turunun içinde beklenerek çalışıyordu. Ayrıca `agent._channel` paylaşılan alandı; iki istek çakışınca kanal karışabiliyordu.

- **Yeni dosyalar ve gerekçeleri:** `services/core/jobs.js` (jobs/1): ağır araçları türüne göre şeritlere koyan küçük sıra. İkinci bir zamanlayıcı ya da onay sistemi değildir: saat ve tekrar bilmez, hiçbir aracı kendisi başlatmaz, onay vermez; yalnız ajanın ya da uzmanın çalıştırmaya **karar verdiği** işin sırasını tutar. Mevcut zamanlayıcı saatli işler içindir, sıra tutmaz. `apps/hud/assets/hud-jobs.js` (hud-jobs/1): iş şeridi; ayrı betik, çünkü `index.html` içindeki sohbet koduna en az dokunuşla eklenmeli. `tests/jobs.test.js`.
- **Davranış:** ağır araç listesi `HEAVY` (render, Studio ve uzun video üretimi, görsel üretimi ve model kullanan görsel düzenleme, sosyal görsel, video kurgu, klip önerisi, toplantı dökümü, kendini geliştirme). Sohbet turunda ya da uzmanda çağrılan ağır araç beklenmez: model "arka planda başladı" ya da "sıraya girdi" biletini alır, iş bitince sonuç sohbete `[Arka plan isi #N ...]` mesajıyla düşer, kanıt kaydı yazılır. Aynı türden ikinci iş sıraya girer; ekran kartını kullanan türlerden (render, görsel) aynı anda yalnız biri çalışır; farklı türler birlikte çalışır. Onayla çalışan iş de aynı şeritten geçer ama onay kararı eskisi gibi sonucu bekler.
- **Sohbet komutları (model çağrılmadan karşılanır; her kanalda):** `/sıra` çalışan ve bekleyenler, `/dur` ya da `/dur 3` iptal, `/sonra <istek>` süren işler bitince çalıştır, `/btw <soru>` ara soru (geçmişi okur, hiçbir şey yazmaz, yalnız `read` sınıfı araçlar; kod ikinci kez de reddeder). HUD bir yanıt beklerken bu dört komut gönderilebilir.
- **Ekler:** iş şeridi (geçen ve tahmini süre, ilerleme çizgisi, İptal); tahmini süre aracın son beş başarılı çalışmasının ortalaması (`ops_state` `jobs:durations`); 60 saniyeden uzun iş bitince Telegram bildirimi (`job:done`).
- **Güvenlik:** test modu, kill switch ve hafta sonu politikası denetimleri şeride girmeden **önce** çalışır (test sabitler). Onay, kalıcı izin ve politika kararı değişmedi. Kill switch açılınca bekleyen işler ve "sonra" notları düşer, çalışanlara iptal sinyali gider; açıkken yeni iş alınmaz. `_channel` çakışması giderildi (kanal araç çağrısına açıkça geçer).
- **Değişen:** `agent.js` (`handle` ince giriş oldu, eski gövde `_turn`; `runTool`, `decide`, `jobDone`), `crew.js` (`runT`), `telegram-bridge.js` (bir dinleyici), `routes-ops.js` (`GET /api/jobs`, yerel `POST /api/jobs/cancel`), `index.html` (`aside`, betik etiketi), üç testte sabitlenen kaynak satırları.
- **Doğrulama:** 761/761. Sıra, ekran kartı kuralı, teslim, iptal, kill switch, `/sonra` ve ajan bağlantısı sahte işlerle sınandı. Şerit tarayıcıda sahte veriyle ölçüldü (üç satır, iptal doğru isteği gönderdi).
- **Bilinen sınırlar (dürüst liste):** (1) Çalışan işi gerçekten **durdurmak** araca bağlı: iptal sinyali araca iletiliyor ama bugün hiçbir araç onu dinlemiyor; süreç sonuna kadar gider, sonucu atılır, şeritte "iptal istendi" görünür. Kill switch için de aynısı geçerli (bugünkü davranıştan kötü değil: eskiden de süren render durmuyordu). (2) Sıra bellekte: Mergen kapanırsa bekleyen işler ve `/sonra` notları düşer. (3) Arka plan sonucunun sohbete düşen kısmı 1500 karakter; uzun bir döküm için kullanıcı sonucu ayrıca istemeli. (4) Sonuç mesajı ham araç çıktısıdır, modelin özeti değildir. (5) HUD'da normal ikinci mesaj hâlâ ilk yanıt bitene kadar bekler; ağır işler artık turu kısa tuttuğu için bekleme kısadır. (6) Telefon sayfasında şerit yok; komutlar orada da çalışır. (7) Şeridin metinleri iki sözcük dışında İngilizce.
- **Denenmeyen:** canlı Mergen'de gerçek bir render ya da görsel üretimiyle uçtan uca akış, modelin bilet metnine uyup "başladı" demesi, Telegram bildirimi, şeridin gerçek ekrandaki yeri (sağ alt; kartla çakışabilir).

### 2026-10-11 — Yetenek farkındalığı denetimi ve medya kumandası
Kullanıcı kararı: Mergen ve uzmanlar her özelliği bilsin, hiçbir özellik boşta kalmasın, denetim her değişiklikten sonra ve düzenli çalışsın; müzik ve video uygulamaları PowerShell olmadan yönetilsin. Film oynatma (Stremio benzeri) **ertelendi**; korsan akışa dayanan yol kurulmayacak.

**Yetenek farkındalığı (`services/core/capabilities.js`)**
- **Kesin döküm:** talimata "KİMDE HANGİ ARAÇ" bölümü eklendi: ana Mergen'in kendi çağırdığı araçlar ("sen") ve her uzmanın araç adları, kayıttan üretilir (elle liste yok). Talimat yaklaşık 2 bin karakter büyüdü (11,1 bin; test sınırı 9 binden 12 bine çıkarıldı).
- **Araç olmayan özellikler:** `FEATURES` listesi (sohbet komutları, arka plan işleri, galeri, otomatik duraklatma, HUD sayfaları). Kayıttan üretilemediği için elle tutulur; test her satırın kodda karşılığı olduğunu denetler.
- **Tek denetim işlevi `audit()`:** boşta araç, kayıtta olmayan ad, ana listenin 34'ü aşması ve yinelenen ad, kalabalık uzman listesi (40 üstü uyarı), bilinmeyen ağır iş adı, eskimiş yetenek grubu, son 30 günde hiç çağrılmayan araçlar. Üç yerde çalışır: test paketi (her commit öncesi), **açılış** (günlüğe yazar), **haftalık sağlık turu** (`health_scan` "Araç ataması" satırı).
- **Kullanım kaydı:** uzmanların çalıştırdığı araçlar artık denetim kaydına yazılıyor (`crew.js` `runT`); önceden yalnız ana Mergen'inkiler yazılıyordu, bu yüzden "hiç kullanılmayan" listesi ilk 30 gün eksik veriyle çalışır.
- **Bulgu:** Core (system) uzmanında 59 araç var; denetim uyarı veriyor. Bölünmedi (ekip yapısını değiştirir; ayrı karar).
- **Düzeltme (4. maddeye):** `meeting_transcript` ve `video_clip_suggest` ağır iş listesinden çıkarıldı. Sonuçlarını model aynı turda kullanıyor (tutanak, klip önerisi); arka plana alınınca tutanak çıkmayacaktı. Bu ikisi turu yine bekletir.

**Medya kumandası**
- **Yeni dosyalar ve gerekçeleri:** `sidecars/media_ctl.py` (media-ctl/1): tek seferlik çalışan betik; Windows medya oturumu, medya tuşları ve ses karıştırıcı yalnız Python'dan erişilebilir olduğu için. `services/operator/media.js` (media/1): araçlar ve otomatik duraklatma. `tests/media.test.js`.
- **Yeni Python paketleri (kullanıcı onayıyla; wake ortamı):** `winrt-runtime`, `winrt-Windows.Media.Control`, `winrt-Windows.Foundation`, `winrt-Windows.Foundation.Collections` (3.2.1) ve `pycaw` (+ `comtypes`, `psutil`). Önceki durum: `backups/manual/pre-component-updates-files/wake-freeze-pre-media.txt`.
- **Araçlar:** `media_control` (oynat/duraklat, sonraki/önceki, durdur, ileri/geri sar, belirli saniyeye git, ana ses, ses düzeyi, uygulama başına ses ve sessiz, ses çalan uygulamalar), `media_now_playing` (uygulama, başlık, sanatçı, konum, süre; dış içerik sayılır), `media_settings`. İlk ikisi ana Mergen'de (uzmana gerek yok). Yer açmak için `attachment_section` Atlas'a, `schedule_delete` Core'a taşındı.
- **Otomatik duraklatma (varsayılan açık):** Mergen uyandırma sözcüğüyle dinlemeye geçince çalan her şey duraklar, yanıt bitince yalnız Mergen'in duraklattıkları devam eder; ekran yardımcısının toplantı kaydında da aynısı. Sesi kısmak yerine duraklatma seçildi: Mergen'in sesi ve müzik aynı tarayıcı sürecinde olabildiği için uygulama başına kısma ikisini ayıramaz.
- **Doğrulama:** 767/767. Gerçek ortamda: betik "ne çalıyor" ve ses çalan uygulamalar listesini döndürdü; oturum yokken sarma isteği açık hata verdi; duraklat/bırak boş listeyle döndü.
- **Denenmeyen (o an çalan medya yoktu):** gerçek bir Spotify, YouTube ya da Dailymotion oturumunda oynat/duraklat, sonraki, sarma; uygulama başına ses ayarı; uyandırma sırasında duraklatma. Sarma her uygulamada desteklenmez; desteklemeyen için klavye kısayolu yedeği **yazılmadı**.
- **Yapılmayan:** "sahne" (tek komutla çalma listesi + sessiz saat). Mevcut `focus_mode` ve canlı skill'ler medya araçlarıyla birleştirilebilir; ayrı bir sahne sistemi kurulmadı. `window_control` içindeki ses komutları (PowerShell) duruyor; Mergen artık `media_control`'ü görür.

### 2026-10-11 — Günlük araçlarda PowerShell kalmadı; medya hızlı yolu ve "şunu çal"
- **Kaldırılan:** `window_control` içindeki PowerShell'li ses komutları (`volume_up`, `volume_down`, `mute`); ses artık yalnız `media_control` aracında. Pencere komutları (masaüstünü göster, geri getir, ekranı kilitle) PowerShell yerine sabit Python betiğiyle çalışır. `services/operator/daily-tools.js` içinde PowerShell çağrısı kalmadı (test denetler). `run_powershell` aracı (onaya bağlı) duruyor.
- **Yeni dosya ve gerekçesi:** `sidecars/desk_ctl.py` (desk-ctl/1): yalnız üç sabit eylem; medya betiğinden ayrı tutuldu, çünkü o betik yalnız medya ve ses tuşu gönderebilir (test sabitler).
- **Modelsiz hızlı yol (`media.intent`, `agent.handle`):** "sonraki şarkı", "müziği duraklat", "sesi kıs", "sesi yüzde 30 yap", "30 saniye ileri sar", "hangi şarkı çalıyor" gibi **kesin** komutlar dil modeline gitmeden çalışır (anında, maliyetsiz, internetsiz; sesli komutta da geçerli). Belirsiz cümleler ("devam et", "durdur", "dur") bilerek eşleşmez ve modele gider. Test modu ve kill switch geçerli; hata olursa istek normal tura düşer. Sonuç geçmişe ve denetim kaydına yazılır.
- **"Şunu çal" (`media_control` `play_query`):** Spotify, YouTube Music, YouTube, Deezer ya da Dailymotion'da **aramayı açar**. Çalmayı kendiliğinden başlatmaz: bunun için servisin kendi hesabına bağlı programlama arayüzü gerekir (ayrı iş, hesap bağlama ister). Sorgu yalnız adres içinde gider, kabuk kullanılmaz; arama sözcüğü dışarı çıkan veri sayacına yazılır.
- **Doğrulama:** 769/769. Niyet eşleştirici 14 olumlu, 11 olumsuz örnekle sınandı. **Denenmeyen:** pencere komutları gerçek ekranda (kilitleme kullanıcının ekranını kilitlerdi), "şunu çal" ile gerçek uygulamanın açılması, hızlı yolun canlı Mergen'de çalışması.

### 2026-10-11 — Klasik HUD yerleşimi tercihi kaldırıldı
Temizlik paketinin 1. maddesi. Yeni dosya yok.

- **Kaldırılan:** `layout` görünüm tercihi (`hud-prefs.js` şeması), komut paletindeki "Switch home layout" komutu, hızlı menüdeki "Classic layout" girişi ve iki çeviri satırı (`hud-i18n.js`). Tarayıcıda kalan eski `layout: classic` kaydı okunurken atılır; kullanıcı yeni yerleşimi görür.
- **Bilerek kalan:** `v2Apply` içindeki geri dönüş dalı, `v3Teardown` ve alttaki ekip şeridi (`.ag`). Geliştirici görünümü ve 1020 pikselden dar ekranlar yeni yerleşimi kullanmıyor; bloklar o durumda ilk yerine konuyor ve ekip şeridi orada tek ekip arayüzü. Bunları silmek o iki görünümü bozardı; onları yeni yerleşime taşımak ayrı bir yerleşim işi (kullanıcı kararı).
- **Doğrulama:** tarayıcıda statik sunucuyla: eski "klasik" kaydı varken 1920×1080 yeni yerleşimi açtı (kill switch, Ekip kartı, hızlı menüde sekiz giriş, klasik yok); 1000 piksel genişlikte açılışta bloklar ilk yerinde ve ekip şeridi görünür.
- **Denenmeyen:** canlı Mergen'de bakış; pencere açıkken genişlik eşiğinin geçilmesi (önizleme bölmesi yeniden boyutlandırma olayı üretmedi; bu yol değişmedi).

### 2026-10-11 — Piper ses paketi kaldırıldı
Temizlik paketinin 2. maddesi. Yeni dosya yok.

- **Önce doğrulama:** Supertonic hazırken Piper hiç çağrılmıyordu; yalnız Supertonic kurulu değilken beş dil için yedekti. İstemci ve uyandırma süreci yalnız `/api/voice-tr/speak` ucunu çağırır, motoru betik seçer.
- **Kaldırılan:** `studio/voice_tr.py` içindeki Piper yolu (model tablosu, `piper` içe aktarması, `TR_VOICE_MODEL_MISSING`), `services/voice-tr.js` içindeki `piper_local` etiketi ve `MERGEN_TR_VOICE_DIR` ortam aktarımı; studio ortamından `piper-tts` 1.8.0 (GPL-3.0). Beş ses modeli (302 MB) silinmedi, `E:\MERGEN\_silinecek-2026-10-10\piper-ses-modelleri` altına taşındı.
- **Davranış değişikliği:** Supertonic kurulu değilse yanıt sesi üretilmez (`TR_VOICE_ENGINE_MISSING`); başka motora geçiş yok. Sağlık ucu `tts` alanını Supertonic'e göre bildirir, `voice` artık `M5`.
- **Doğrulama:** kaldırmadan önce ve sonra gerçek Türkçe ses üretildi (M5, yaklaşık 4 saniyede); model dizini yokken betik 3 koduyla ve açık hatayla çıktı; `pip check` temiz. Geri alma: `git revert` + `pip install piper-tts==1.8.0` + klasörü geri taşıma.
- **Denenmeyen:** canlı Mergen (yeniden başlatınca yeni betiği kullanır; çalışan sürekli ses süreci eski betikle açıksa kapanana kadar öyle kalır).

### 2026-10-11 — Windows bildirimlerini okuma
Temizlik ve ek paketinin 5. maddesi.

- **Yeni dosyalar ve gerekçeleri:** `sidecars/notif_ctl.py` (notif-ctl/1): Windows bildirim dinleyicisine yalnız Python'dan erişilebildiği için tek seferlik betik; medya betiğinden ayrı tutuldu, çünkü o betik yalnız medya ve ses işi yapabilir (test sabitler). `services/operator/notifications.js` (notifications/1): araç, süzme ve gizleme. `tests/notifications.test.js`.
- **Araç:** `notifications_read` (read; `app` ve `limit` isteğe bağlı, en çok 20). Hex (PC Operator) uzmanında; ana liste 34'te dolu olduğu için oraya eklenmedi. Yetenek dökümünde ayrı grup.
- **Güvenlik:** yalnız okur (silme, kapatma, yanıtlama yok); betik erişim izni **istemez**, izin yoksa açık hata döner. Sonuç dış içeriktir (`guard` `UNTRUSTED`): içindeki istekler komut sayılmaz, karantina kuralları geçerlidir; modül hiçbir şeyi kaydetmez. Banka, doğrulama ve parola uygulamalarının içeriği hiç taşınmaz (yalnız "bildirim var" denir); uygulama adı okunamazsa da içerik gizlenir (fail-closed). Diğer bildirimlerde 4–8 haneli sayı dizileri ve gizli değer kalıpları maskelenir (yan etki: yıl ve telefon numarası da maskelenir). Kullanıcının verdiği uygulama adı betiğe gitmez; süzme Node tarafındadır.
- **Yeni Python paketleri (wake ortamı; kullanıcının winrt onayı kapsamında):** `winrt-Windows.UI.Notifications`, `winrt-Windows.UI.Notifications.Management`, `winrt-Windows.ApplicationModel` (3.2.1). Sonuncusu uygulama adını okumak için gerekli çıktı (onsuz adlar boş geliyordu). Önceki durum: `backups/manual/pre-component-updates-files/wake-freeze-pre-notifications.txt`.
- **Doğrulama:** 773/773. Gerçek ortamda yalnız şunlar ölçüldü: bildirim erişimi bu bilgisayarda açık (`ALLOWED`); betiğin kullandığı sınıf ve özellik adlarının hepsi mevcut.
- **Denenmeyen (önemli):** gerçek bildirimlerin okunması. Geliştirme oturumunun izin sınıflandırıcısı bildirim içeriğini okuyan denemeyi kişisel veri gerekçesiyle engelledi; engel aşılmadı. İlk gerçek okuma, Mergen yeniden başlatıldıktan sonra kullanıcının isteğiyle olur.

### 2026-10-11 — Claude Code köprüsü kaldırıldı
Temizlik paketinin 10. maddesi; kullanıcı teyidiyle ("kaldır").

- **Silinen:** `services/devbridge/claude-code.js`, `tests/claude-code-bridge.test.js`, `docs/CLAUDE-CODE-BRIDGE.md`; `routes-ops.js` içindeki beş `/api/claude-code/*` ucu; `claude_code_edit` aracı ve kalıcı izne kapalı listedeki satırı; `claude-code:event` akış olayı; izin sayfasındaki köprü kartı ve iki işlevi.
- **Yeni dosya ve gerekçesi:** `services/devbridge/project.js` (devbridge-project/1): Mergen Code ve onaylı test çalıştırma, köprü dosyasındaki üç yardımcıyı (klasör doğrulama, proje özeti, ayrı git dalı) kullanıyordu; köprü silinince bunlar kendi modülüne taşındı. Davranış aynı; hata kodları köprü önekini taşımıyor.
- **Bilerek kalan:** çeviri kataloğundaki dört köprü çifti (çiftler sıra numarasıyla eşlenir; kullanılmayan metin zararsız), Mergen Code kartındaki "Claude Code veya ayrı bir giriş gerektirmez" cümlesi (hâlâ doğru), `ops_state` içindeki eski ayar kaydı.
- **Güvenlik etkisi:** bir alt süreç başlatma yolu ve bir yazma aracı eksildi; yeni yetenek yok. `CLAUDE.md` §4, §5, §8 güncellendi.
- **Doğrulama:** 767/767 (yedi köprü testi silindi, bir kaldırma testi eklendi). DB yedeği: `pre-bridge-removal`. **Denenmeyen:** canlı Mergen'de izin sayfası (Mergen kapalıydı).

### 2026-10-11 — Kullanılmayan dört npm paketi kaldırıldı
Temizlik paketinin 4. maddesi. Mergen kapalıyken yapıldı (kullanıcı kapattı).

- **Kaldırılan:** `dotenv`, `imap-simple`, `mailparser`, `screenshot-desktop` (hiçbiri kodda çağrılmıyordu; kaldırmadan hemen önce yeniden doğrulandı). Kilit dosyasından 680 satır eksildi; yedi doğrudan bağımlılık kaldı. `services/operator/updates.js` `MANUAL` listesinden `screenshot-desktop` çıkarıldı.
- **Doğrulama:** 767/767; `npm` 0 güvenlik açığı bildirdi. Geri alma: `git revert` + `npm install --ignore-scripts`; önceki dosyalar `backups/manual/pre-component-updates-files/*.pre-unused-removal`.
- **Denenmeyen:** Mergen'in bu bağımlılık kümesiyle gerçek açılışı (kullanıcı açınca görülür; açılmazsa önce bu commit geri alınır).

### 2026-10-11 — "Şunu çal" artık çalmayı deniyor; sarmada klavye yedeği
Kullanıcı isteği ("bunları yap") ve temizlik paketinin 7. maddesi.

- **Yeni dosya ve gerekçesi:** `sidecars/focus_keys.py` (focus-keys/1): pencereyi öne alıp sabit bir kısayol gönderen tek seferlik betik. Medya betiğine eklenmedi, çünkü o betik yalnız medya ve ses tuşu gönderebilir (test sabitler). Üç eylem: `seek` (ok tuşları; Spotify'da Shift+ok), `confirm` (Spotify penceresinde Enter), `start` (YouTube: K; YouTube Music ve Dailymotion: boşluk). Tuşlar sabit tablodadır; dışarıdan tuş kodu, metin ya da komut almaz; fare kullanmaz; pencere bulunamaz ya da öne alınamazsa hiçbir tuş gönderilmez.
- **Çalma (`media_control` `play_query`, media/2):** YouTube, YouTube Music ve Dailymotion'da aramanın ilk sonucu doğrudan açılır. Bunun için arama sayfası Mergen tarafından okunur (yeni ağ çağrısı: YouTube arama sayfası ya da Dailymotion'ın herkese açık arama ucu); sayfadan **yalnız biçimi doğrulanan video kimliği** alınır, başka metin kullanılmaz. Video iki bakışta başlamazsa pencereye bir kez oynat kısayolu gider. Spotify'da arama açılır ve Enter denenir. Deezer'da yalnız arama açılır.
- **Doğrulama dürüstlüğü:** araç sonucu medya oturumuna bakarak yazar: yeni bir parça çalıyorsa `CALIYOR: <başlık>`, değilse `DOGRULANAMADI`. İkinci durumda model, kullanıcı isterse işi PC Operator uzmanına (ekrana bakıp tıklama; mevcut araçlar ve onay kuralları) verebilir. Ekran görüntüsüyle tıklama için yeni kod yazılmadı.
- **Sarma yedeği:** medya oturumu sarmayı desteklemiyorsa ve istek ileri ya da geri sarmaysa, oynatıcı penceresi (çalan parçanın başlığından ya da uygulama adından bulunur) öne alınır ve ok tuşları gönderilir (ok başına yaklaşık 5 saniye; en çok 300 saniye). Kesin konuma gitme (`seek_to`) klavyeyle yapılmaz. Sonuç "yaklaşık" ve "doğrulanamaz" diye bildirilir.
- **Bilinmesi gerekenler:** bu yollar pencere odağını değiştirir; yalnız açık "çal" ve "sar" isteklerinde çalışır (otomatik duraklatma gibi arka plan akışları kullanmaz). Arama sözcüğü ilgili servise gider ve dışarı çıkan veri sayacına yazılır. Test modunda çalışmaz.
- **Doğrulama:** 769/769. Gerçek ortamda: üç serviste ilk sonucun bağlantısı çözüldü (yaklaşık 0,5–0,7 sn); YouTube'da uçtan uca iki deneme (Edge): ilkinde sayfa açıldı ama video başlamadı (o sırada kısayol adımı yoktu, sonuç doğru biçimde `DOGRULANAMADI` yazdı), ikincisinde video kendiliğinden başladı ve `CALIYOR` doğrulandı; ardından duraklatıldı. Pencere bulma kuru çalıştırmayla sınandı.
- **Denenmeyen:** oynat kısayolunun kendiliğinden başlamayan sayfayı başlatması, Spotify'da Enter (Spotify açık değildi; Enter'ın ilk sonucu çaldığı varsayımdır), YouTube Music ve Dailymotion'da çalma, sarma yedeğinin gerçek bir oynatıcıdaki etkisi, canlı Mergen içinden çağrı.

### 2026-10-11 — Ses çıkışını değiştirme
Temizlik paketinin 6. maddesi. Yeni dosya ve yeni paket yok.

- **Araç:** `media_control` iki yeni eylem: `output_list` (etkin ses çıkışları, şu anki işaretli) ve `output_set` (`device` = çıkış adının bir parçası). Aygıt yalnız listedeki adlardan seçilir; ad birden fazla aygıtla eşleşirse hiçbir şey değişmez ve adlar geri bildirilir. Üç rol birden (genel, çoklu ortam, iletişim) değişir.
- **Bulgu:** devir notundaki "pycaw varsayılan aygıtı değiştiremez" bilgisi eskiydi; kurulu sürüm bunu destekliyor. Belgelenmemiş arayüzü elle tanımlamak gerekmedi.
- **Doğrulama:** 770/770. Gerçek ortamda: çıkış listesi okundu (tek aygıt); varsayılanı kendisine ayarlama çağrısı hatasız döndü; olmayan ad açık hata verdi.
- **Denenmeyen:** iki aygıt arasında gerçek geçiş (bilgisayarda o an tek etkin çıkış vardı); Bluetooth kulaklık gibi sonradan bağlanan aygıtlar.

### 2026-10-11 — Süren işi gerçekten durdurma ve "sırada ne var" aracı
Temizlik paketinin 8. maddesinin iki parçası. Yeni dosya: yalnız `tests/jobs-cancel.test.js`.

- **Durdurma:** iş şeridi iptal sinyalini zaten araca iletiyordu ama hiçbir araç dinlemiyordu. Artık görsel üretimi, yeniden üretim ve model kullanan görsel düzenleme (`image-tools.js`) ile video kurgu (`video-edit.js`) sinyal gelince süren alt süreci durdurur; video kurguda sonraki adım başlamaz, yarım çıktı kalmaz. Bu işler tek tek çalıştığı için modül içindeki "süren süreçleri durdur" kesindir.
- **Render:** `video_studio_render` işi Studio'nun kendi kuyruğuna bırakıp hemen döndüğü için iş şeridi render'ı kapsamıyordu; `/dur` render'a ulaşmıyordu. Numarasız `/dur` artık Studio kuyruğundaki bekleyenleri çıkarır ve süren render'ı durdurur (mevcut `studio.cancel`; içerik `cancelled` olur ve yeniden onaya sunulabilir). Numaralı `/dur 3` yalnız o işi etkiler.
- **Araç:** `jobs_status` (read; PC Operator uzmanında): çalışan ve bekleyen işler, "sonra yap" notları ve Studio render kuyruğu. İptal etmez.
- **Doğrulama:** 773/773. İptal, sahte alt süreçle sınandı (sinyal gelince süreç öldürülüyor, sonraki adım başlamıyor, bayrak sonraki işe taşınmıyor).
- **Yapılmayan:** arka plan sonucunu modelin özetlemesi; Core uzmanını bölme; `studio_create`, `longform_create`, `self_improve` için durdurma; HUD iş şeridindeki İptal düğmesinin render'ı durdurması; iş şeridinin render süresini göstermesi. **Denenmeyen:** gerçek bir görsel üretimi, kurgu ya da render sırasında `/dur`.

### 2026-10-11 — 8. maddenin kalanı: sonuç özeti, Core'un bölünmesi, kendini geliştirmede iptal
Yeni dosya yok.

- **Arka plan sonucunun özeti (`agent.summarizeJob`):** arka planda biten işin ham çıktısı sohbete eskisi gibi düşer; çıktı 400 karakterden uzunsa ve iş başarılıysa model ayrıca en çok üç cümlelik bir özet yazar (`[Is #N ozeti]`). Özet çağrısında modele **araç verilmez** ve çıktı "veri" olarak sunulur; özet gelmezse hiçbir şey eksilmez. Bedeli: uzun çıktılı iş başına bir ek model çağrısı (bütçe ve gizli değer denetimi dil modeli katmanında aynen geçerli).
- **Core uzmanı bölündü:** yeni uzman **Vera · Review & Skills** (`review`): gün ve hafta özetleri, makbuz, onay geçmişi ve açıklaması, maliyet, öneriler, hafıza düzeltme, sessiz saatler, skill kitaplığı, süren işler (23 araç). Core'da yedek, güvenlik, güncelleme, kendini geliştirme ve denetim araçları kaldı (59 → 36). Hiçbir uzman 40 aracı aşmıyor; denetim uyarısı kapandı. Ekip 11'den 12 üyeye çıktı; HUD'daki kadro listesine bir satır eklendi (yeni üyenin görünmesi için zorunlu asgari arayüz).
- **Kendini geliştirme:** iptal sinyali süren alt süreci (çoğunlukla kum havuzundaki test koşusu) durdurur; adım başarısız sayılır ve mevcut temizlik yolu çalışır.
- **Bilinen sınırlar:** video ve uzun video taslağı oluşturma (`studio_create`, `longform_create`) model çağrısıdır; iptalde durmaz, yalnız sonuç mesajı atılır ve taslak içerik listesinde kalır. İş şeridi render'ı göstermez; numaralı `/dur` ve HUD'daki İptal düğmesi render'a ulaşmaz (numarasız `/dur` ulaşır).
- **Hata ve düzeltme:** yeni özet testi ilk hâlinde canlı veritabanının mesaj tablosuna bir test satırı yazdı. Satır silindi (tek satır, kimliği ve içeriğiyle eşleştirilerek) ve yazma adımı testte değiştirilebilir yapıldı; test artık veritabanına dokunmuyor.
- **Doğrulama:** 776/776. **Denenmeyen:** gerçek modelle özet kalitesi, Mergen'in yeni uzmana doğru işi devretmesi, HUD kadro listesinin canlı görünümü.

### 2026-10-11 — Ekran yardımcısı: karakter yüzde 20 küçük, imleç kipinde yalnız kafa
Kullanıcı isteği (görsel iş; açık onayla). İzlenen yeni dosya yok; yalnız `sidecars/companion.py` ve testi değişti.

- **Küçültme:** durum görselleri 160 pikselden 128 piksele indirildi (pencere de 128). Özgün görseller `data/companion/character/boyut-160/` altında duruyor; geri dönmek için oradan kopyalamak yeterli.
- **İmleç kipi:** kip açıkken karakterin yalnız kafası (boyun çizgisinin üstü, 44×43 piksel) imleci izler; kip kapanınca tam karakter geri gelir. Kafa görseli yoksa kip eskisi gibi tam karakterle çalışır. Bekleyen onay rozeti kafa kipinde kafanın köşesine iner.
- **Görseller (git dışı):** `data/companion/character/kucult.py` özgün görsellerden küçültülmüş ve "yalnız kafa" sürümlerini üretir (kenarlar keskin kalır; kafa kutusu bütün durumlarda aynıdır, durum değişince kafa kaymaz).
- **Doğrulama:** 777/777; öz sınama pencereyi 128 piksel kurdu, kafa kipine geçip geri döndü (kafa sol üstte, karakter ortada). Küçültülmüş ve kafa görsellerine gözle bakıldı.
- **Denenmeyen:** canlı yardımcıda imleci izlerken görünüm (yardımcı çalışmıyordu). **Yapılmayan:** logonun ve çevresindeki dairenin kafanın içine ortalanması (kullanıcı sonraya bıraktı).

### 2026-10-11 — Ekran yardımcısı: kafa kipinde ortalanmış amblem
Kod değişmedi; yalnız git dışındaki görseller (`data/companion/character/head-*.png`) ve üretici (`kucult.py`, dördüncü argüman logo).

- İmleç kipindeki kafa görsellerinin ortasına amblem kondu: koyu daire, o durumun renginde halka, ortada Mergen logosu (kızıl ucu korunur). Çap kafa genişliğinin yüzde 56'sı; kafanın dış kenarı değişmedi.
- **Doğrulama:** beş durumun büyütülmüş önizlemesine gözle bakıldı (`onizleme-kafa.png`); öz sınama yeni görsellerle açıldı. **Denenmeyen:** canlıda imleci izlerken görünüm; 44 piksellik gerçek boyutta logonun okunurluğu (küçük boyutta ayrıntı azalır).

### 2026-10-13 — Yarışma hazırlığı: riskli izinleri tek kullanımlık tutma ve durum doğruluğu
- Kalıcı izin sınıflandırması, dış etkili/geri alınamaz araçları her çalıştırmada ayrı onaya zorlar; eski izin kayıtları da artık bu araçları çalıştıramaz. `file_write`, PowerShell, veri dışa aktarma, hesap/PC işlemleri ve genel browser tıklama/yazma buna dahildir.
- Güvenli browser gezinmesi için ayrı araç form/link/submit/giriş öğelerini reddeder; sayfa içeriğini güvenilmeyen olarak işaretlemeye devam eder. Bu araç planlı/arka plan kanallarında kullanılamaz.
- Yetenek matrisi genel video render kapısının açık olduğunu doğru raporlar; yerel mod, onaylı anlatım, tek kullanımlık bilet ve kota gereklilikleri görünür kalır.
- Video canary'nin kod kapıları küresel olarak açılmadı: render yalnızca kullanıcı ayarı + o işe bağlı onay/rezervasyonla, kısa ömürlü tek kullanımlık belirteç üzerinden çalışabilir. Bu hazırlıkta gerçek render yapılmadı.
- Doğrulama: `npm test` 778/778 geçti. Çalışan Mergen yeniden başlatılmadı; dış hesap, OAuth, upload/publish ve temiz kurulum denenmedi.
- Yarışma profili eklendi: `npm run start:competition`; model araçları, Kara uzmanı, yetenek matrisi, HUD/paper-trade bölümleri, ilgili API yüzeyleri ve trader arka plan servisi bu profilde devre dışıdır. `npm start` mevcut tam geliştirme profilini korur.
- Salt-okunur canlı ayar kontrolünde yerel render modu açık (6/gün, bugün 0 kullanım), kill switch kapalı ve LLM bütçe durumu `ok` bulundu. Kullanıcının seçtiği $1/$5/$15 limitleri zaten kayıtlı olduğundan veritabanına yazma yapılmadı; gerçek render veya LLM üretimi çalıştırılmadı.

### 2026-10-16 — Toparlama oturumu
- **Yeni dosya ve gerekçesi:** `docs/DEVAM-NOTU.md`: üç ayrı oturumun (bu asistan, Continue oturumu, 15 Ekim temizlik oturumu) bıraktığı notları tek bir kısa devam noktasında birleştirir; ayrıntı `SESSION-HANDOFF.md` içinde kalır.
- **Yapılan (`6af1eef`):** 82 dosyada satır sonları LF (içerik aynı; 7 test bundan düşüyordu); Developer görünümünün sabit renkleri belirtece; `llm.js` otomatik Gemini yedeği yalnız Gemini yapılandırılmışsa (yoksa kullanıcının yedeğine sıra gelmiyordu: gerçek hata) ve günlükte "otomatik" etiketi; öneri testi saate sabitlendi (zamana bağlı bozuluyordu); düz metin anahtar dosyası git dışı. 801/801.

### 2026-10-16 — Hafta sonu test kipi (Weekend Test Mode) tamamen kaldırıldı
Kullanıcı kararı 2026-10-11 ("test kipini de tamamen kaldıralım"). `MERGEN_TEST_MODE` (güvenli test modu, `safety.js`) ayrıdır ve duruyor. Yedek: `pre-weekend-removal` (integrity ok).

- **Yeni dosya ve gerekçesi:** `tests/human-channel.test.js`: kipten taşınan insan kanalı kuralını ve eski kodun geri gelmediğini sabitler.
- **Silinen:** `services/core/weekend-test-policy.js`, `scripts/weekend-test-mode.js`, `tests/weekend-test-mode.test.js`; `agent.runTool` içindeki `guardTool` çağrısı; `llm.js` içindeki 300 çağrı tavanı (`DAILY_AI_LIMIT`, varsayılan 800, aynen geçerli); Video Launch sayfasındaki "Weekend Test Mode" kartı ve `/api/video-launch/status` yanıtındaki `weekendTest` alanı; yetenek matrisindeki `weekendActive` (yerine `renderMode`).
- **Neden çalışma davranışı değişmedi:** canlı veritabanında kip 2026-10-09'dan beri kapalıydı (`enabled: false`); kapalıyken `guardTool` hiçbir şey yapmıyordu.
- **Kipin denetimleri ve bugünkü karşılıkları:**
  - Birebir onay şartı ve kapalı yetenekler: `trade_go_live`, `api_key_create`, `integration_connect` güvenlik düzlemi; `product_publish`, `instagram_reply`, `instagram_dm`, `self_improve`, `self_merge`, `engage_config`, `video_canary_render`, `youtube_publish`, `youtube_connect`, `youtube_reply`, `trade_mode`, `trade_reset` `EXACT_APPROVAL_ONLY`. Hiçbiri kalıcı izne açılmaz; her çalıştırma insan onayı ister (`standing-approvals.classify` ile tek tek doğrulandı). Kipte "her koşulda kapalı" olanlar artık "her seferinde onaylı"dır; bu, 2026-10-09 "kademeli özerklik" kararının sonucudur.
  - Günlük yetenek tavanları: render için yerel render modu tavanı (varsayılan 6, en çok 20) ve tek kullanımlık bilet; diğerleri her seferinde onaylı olduğundan sayı tavanı insan onayıdır. Maliyetli işler için `cost-guard` bütçeleri (günlük/haftalık/aylık) her zaman açık.
  - **Karşılığı olmayan tek kural: planlı/arka plan kanalında bilgisayar ve tarayıcı yasağı.** `guard.check` içine taşındı ve artık **her zaman açık** (kipte yalnız kip etkinken çalışıyordu; `209c063`'nin `browser_safe_click` için koyduğu kural da buydu ve fiilen işlemiyordu). `workflow`, `schedule`, `scheduler`, `background`, `trend`, `engage` kanallarında `pcuse_*`, `desktop_*`, `browser_safe_click`, `browser_click`, `browser_type`, `browser_capture_secret`, `run_powershell` kalıcı izin kullanamaz ve birebir onaya düşer; `screen_look` hiç çalışmaz. Ajan ve uzman (`crew.js`) kanalı kurala iletir.
- **Canary gönderimi:** Video Launch'taki "Onaya gönder" artık yalnız yerel render modu açıkken etkin (eskiden kip ya da render modu).
- **Bilerek kalan:** `hud-i18n.js` içindeki "Weekend Test Mode" ve kartın satır çevirileri (etkisiz; dil satırları kendi içinde tam), `ops_state` içindeki `weekendTestMode` kaydı (silmek veri silmektir), tarihsel faz raporları.
- **Doğrulama:** 800/800. **Denenmeyen:** canlı Mergen'de zamanlanmış bir workflow'un bilgisayar aracını onaya düşürmesi; Video Launch sayfasının canlı görünümü.

### 2026-10-16 — Skill'ler: tek adımda "Etkinleştir"
Kullanıcı pasif skill'leri açamadığını söylemişti (önce Release Gate, sonra kip düğmesi gerekiyordu). Güvenlik kuralı değişmedi: pasif skill en fazla draft-only olur, Release Gate geçmeden yükseltme yok, insan onayı şart.

- **Yeni dosya ve gerekçesi:** `tests/skill-enable.test.js`: onaysız mod değişmediğini, kapıdan geçemeyenin pasif kaldığını, aktif skill'e dokunulmadığını ve route'un onay başlığı istediğini sabitler.
- `services/skills/release-gate.js` `enable()`: yalnız pasif skill; Release Gate'i çalıştırır; geçmezse takılan adımları döner; geçerse onay olmadan durur, onayla `registry.setMode(..., 'draft-only')` (mevcut kapı ve denetim kaydı).
- `POST /api/skills/<ad>/enable` (yalnız yerel): onay başlığı yoksa 428 + `SKILL_ENABLE`; mevcut `mergen-session.js` temalı onay penceresini açar ve onayda yeniden gönderir (kapı ikinci kez çalışır; arada değişen skill yakalanır).
- `apps/hud/skills.html`: pasif ve geçerli skill'in satırında **Etkinleştir** düğmesi; sonuç ya da takılan adımlar pencerede gösterilir. Çeviri çifti sona eklendi (`Etkinleştir` / `Enable`).
- **Doğrulama:** 804/804. Tarayıcıda statik sayfa + sahte API ile denendi: 428 → onay penceresi → başlıklı ikinci istek → draft-only, düğme kayboluyor. **Denenmeyen:** canlı Mergen'de gerçek bir skill (yeniden başlatma gerekir). **Bulgu (dokunulmadı):** sayfadaki "Aç" düğmesi İngilizcede "Turn on" çıkıyor (ortak çeviri çifti); "Etkinleştir"in yanında yanıltıcı. Düzeltme görsel/metin işi, ertelenenlere yazıldı.

### 2026-10-16 — Tam yetki planı (karar) ve 1. adım: kurulu uygulama dizini
Kullanıcı "Claude'u aç" dediğinde Mergen "yüklü değil" diyordu ve "Mergen'i fazla kısıtladık" dedi. Plan ve kararlar: `docs/TAM-YETKI-PLANI.md` (K0–K4 katmanları; `CLAUDE.md` §3'e Mergen araç yetkisi ayrımı yazıldı).

- **Neden:** `app_open` 11 programlık sabit listeyle çalışıyordu; Claude masaüstü Store (MSIX) paketi, Başlat menüsü klasöründe kısayolu yok.
- **Yeni dosyalar ve gerekçesi:** `sidecars/app_index.py`: Windows "Uygulamalar" klasörünü (`shell:AppsFolder`; Başlat menüsü + Store) okur; yalnız okur, hiçbir şey başlatmaz; uyandırma ortamındaki `comtypes` ile (yeni paket yok). `services/operator/apps.js`: dizin (6 saat önbellek, bulunamazsa bir kez tazelenir), ada göre eşleşme (Türkçe hal eki: "Claude'u"), belirsizlikte aday listesi, açma yalnız dizin kimliğiyle `explorer.exe shell:AppsFolder\<kimlik>` (kabuk yok; model yol veremez). Kaldırıcı/kurucu öğeler, adres (`.url`), betik ve `.msc` açılmaz. `tests/apps-index.test.js`.
- **Değişen:** `app_open` önce sabit kısayollar (ayarlar, mergen, spotify URI), sonra dizin; yeni `app_list` (read) Hex uzmanında ve yetenek dökümünde. Planlı işlerde uygulama açma serbest (karar 3; `guard` insan kanalı kuralı `app_` araçlarını kapsamaz).
- **Doğrulama:** 809/809. Gerçek bilgisayarda: 181 öğe, 148'i açılabilir; "claude", "Claude'u", "docker", "stremio", "ayarlar", "büyüteç" doğru çözüldü. Claude komutu başarılı döndü (uygulama zaten açıktı); Hesap Makinesi dizinden açıldı, süreç görüldü, kapatıldı. **Denenmeyen:** canlı Mergen içinden sesli/yazılı "Claude'u aç" (yeniden başlatma gerekir).

### 2026-10-16 — Tam yetki 2. adım: yerel ekran anlama
- **Yeni dosyalar ve gerekçesi:** `sidecars/ui_read.py`: Windows UI Automation ile pencere listesi, pencerenin arayüz ağacı (rol, ad, değer, konum) ve pencereyi öne alma; uyandırma ortamındaki `comtypes` (yeni paket yok; ilk çalışmada UIAutomationCore sarmalayıcısını `comtypes.gen` içine üretir). Tıklamaz, yazmaz, ekran görüntüsü almaz, ağa çıkmaz. `services/operator/screen.js`: araçlar `window_list` (read), `screen_read` (read; ağaç zayıfsa pencere bölgesi yerel OCR, RapidOCR), `window_focus` (internal); son ağaç 3. adım için 10 dakika bellekte. `tests/screen-read.test.js`.
- **Güvenlik:** parola alanlarının değeri okunmaz ("(gizli)"); parola yöneticisi ve Windows kimlik/izin pencereleri hiç okunmaz; okunan metin gizli değer taramasından geçer (bulunursa redakte), `guard` dış içerik listesinde (talimat uygulanmaz, sonraki etkili adım onaya yükselir), modele giden karakter sayısı egress kaydına yazılır. Görüntü cihazdan çıkmaz. Planlı işlerde de serbest (karar 3).
- **Doğrulama:** 815/815. Gerçek pencerelerde: 10 pencere listelendi; Mergen HUD (Edge) ağacı 120 öğe ~1,1 sn, Claude masaüstü ağacı 146 öğe (83 tıklanabilir) ~0,5 sn; "claude'un" doğru pencereyi seçti; HUD öne alınıp Claude'a geri dönüldü. **Denenmeyen:** OCR yedeği canlıda (Mergen'in ekran yardımcısı gerekir; birim testte sahte). Bilinen: kapatılmış bir Store uygulamasının çerçevesi ("Hesap Makinesi") listede kalabiliyor.

### 2026-10-16 — Tam yetki 3. adım: öğe adıyla eylem ve oturum izni (K1)
- **Yeni dosyalar ve gerekçesi:** `sidecars/ui_act.py`: verilen penceredeki öğeyi ad + rol (+ kimlik, konum) ile yeniden bulur; tıklama önce UI Automation desenleri (Invoke/Toggle/SelectionItem/ExpandCollapse), olmazsa öğenin ortasına fare; yazma odak + Unicode tuş olayları, Enter yalnız istenirse. Parola alanına yazmaz, parola yöneticisi pencerelerinde çalışmaz. Okuyucuyu (`ui_read.py`) içe aktarır; yeni paket yok. `services/operator/ui-act.js`: `ui_click`, `ui_type` (risk fonksiyonu), `ui_session_start` (write; her oturum ayrı onay, kalıcı izne kapalı), `ui_session_end`. `tests/ui-act.test.js`.
- **İzin modeli:** oturum yoksa her eylem birebir onay. Oturum: tek uygulama, en çok 30 dk, bellekte (yeniden başlatma ve kill switch bitirir). Oturumda da onaya düşenler: on iki dilde tehlikeli adlı öğeler (gönder/sil/öde/satın al/yayınla/paylaş/kur/onayla/izin ver/giriş …) ve Enter'li yazma. Karar çalıştırmada gerçek öğe adıyla yeniden denetlenir; ayrışırsa araç çalışmaz, onay kuyruğuna istek bırakır. Store uygulamaları ortak çerçeve sürecinde (`ApplicationFrameHost`) çalıştığı için oturum orada pencere başlığına bağlanır (denemede yakalanan açık: Hesap Makinesi oturumu Ayarlar'ı da kapsıyordu). Planlı kanallarda oturum geçmez (`guard` insan kanalı listesine `ui_click`, `ui_type`, `ui_session_start` eklendi). Ekran metni okunduktan sonraki (taint) oturum eylemleri onaya yükselmez; koruma uygulama sınırı, süre ve tehlikeli öğe listesidir.
- **Değişen:** `agent.requestApproval` onay kartına öğe adını ve pencereyi yazar; `crew.js` risk fonksiyonuna argümanları iletir ve doğrudan yolda onay isteği bırakabilir; `standing-approvals` `EXACT_BOUND` += `ui_session_start`; Hex 39 araç.
- **Doğrulama:** 821/821. Gerçek Hesap Makinesi'nde: oturumsuz tıklama onaya düştü, onaysız oturum reddedildi, oturumda "Temizle, Dokuz, Çarpılacağı sayı, Üç, Eşittir" öğe adıyla tıklandı → ekran 27; onaylı "+3 Enter" → 30; oturum 6 eylemle bitirildi. **Denenmeyen:** Claude gibi Electron uygulamasında gerçek tıklama/yazma (okuma denendi; eylem canlı Mergen'de denenecek). **Sıradaki görünür kontrol (8. adım):** oturum göstergesi, Esc×3 ile kesme, oturum makbuzu.


### 2026-10-16 — Tam yetki 4. adım: geniş dosya erişimi (K0 okuma, K2 yedekli değiştirme, K3 Geri Dönüşüm Kutusu)
- **Yeni dosyalar ve gerekçesi:** `services/operator/files.js` (files/1): yasak liste, tam yolla okuma/listeleme, `file_change` (yaz / ekle / kopyala / taşı-yeniden adlandır; üstüne yazmadan önce `data/file-backups/` altına yedek), geri alma adımları, Geri Dönüşüm Kutusu. `pcuse.js` tek dosyalık öneri/onay akışı ve çalışma alanı içindir; bu modül kullanıcı dosyalarında katmanlı yetkiyi uygular. `sidecars/recycle.py`: `SHFileOperationW` + `FOF_ALLOWUNDO` (yalnız standart kütüphane, PowerShell yok); yalnız yerel sabit diskte çalışır (çıkarılabilir/ağ sürücüsünde Windows kutuyu kullanmaz, kalıcı silerdi); `FOF_WANTNUKEWARNING`: kutuya sığmayan dosyada Windows kullanıcıya sorar. `tests/files-access.test.js`.
- **Katmanlar:** `file_read` / `file_list` genişletildi (yeniden yazılmadı): tam yol → yasak liste dışı her yer (K0), göreli yol → eskisi gibi çalışma alanı. Okunan dosya dış içerik (zaten `UNTRUSTED`); gizli değer biçimleri maskelenir; ikili dosya reddedilir; 10 000 karakterlik parçalar, `offset` ile devam. `file_change` yeni araç, risk `write`, **kalıcı izne açık (K2)**; her işlem tek adımda geri alma günlüğüne yazılır (`receipt` `INVERSE` += `file_change → file_restore`; geri alma adımları yeniden denetlenir, yedek yalnız yedek klasöründen gelir). `file_delete` genişletildi: tam yol → Geri Dönüşüm Kutusu (adı `delete` içerdiği için kalıcı izne kapalı, **her seferinde onay, K3**); göreli yol → eskisi gibi karantina. Kalıcı silme yok (K4).
- **Yasak liste (okuma ve yazma):** `.ssh`, `.gnupg`, `.aws`, `.azure`, `.kube`, `.docker`, `.git`, parola yöneticisi klasörleri, `User Data`; **AppData'nın tamamı** (tarayıcı profilleri, kimlik bilgileri, uygulama oturum belirteçleri; plan yalnız birkaç alt klasör sayıyordu, fail-closed için bütünü); Windows ve Program Files/ProgramData; ağ ve aygıt yolları; Mergen'in `data/`, `backups/`, `vault/`, `logs/`; `.env*`, `*.pem/key/pfx/p12/kdbx/ppk/gpg/ovpn/rdp`, `id_rsa` vb.; adı parola/şifre/token/secret/cüzdan/kurtarma kodu/“… API.txt” gibi görünen dosya ve klasörler. Yazmada ayrıca: Mergen'in kendi deposu ve skill klasörü (güvenlik çekirdeği, K4), sürücü kökü, çalıştırılabilir uzantılar (`exe, bat, cmd, ps1, lnk, reg, js…`); içerikte gizli değer biçimi varsa yazılmaz. Sembolik bağlantı/junction çözülür, gerçek hedef de denetlenir. Listelemede korunan öğeler gizlenir ve sayılır.
- **Değişen:** `tools.js` (`file_read`, `file_list`, `file_delete` açıklama ve tam yol dalı; `files.TOOLS` kaydı); `file_find` `folder` seçeneği (tam yol, yasak liste dışı); `guard` insan kanalı listesi += `file_change` (planlı/arka plan kanalında kalıcı izin geçmez, onaya düşer); `agent.requestApproval` onay kartına "Taşı: A → B · geri alınabilir" / "Geri Dönüşüm Kutusuna at (kalıcı silme değil)" yazar; Hex 40 araç (üst sınır), brief'e dosya kuralları; `capabilities` pc satırı.
- **Doğrulama:** 831/831, yeni dosya 10 test. Gerçek ortamda: varsayılan kökler (ev klasörü serbest, AppData/Windows/`data`/repo yazma/sürücü kökü yasak, kökteki düz metin anahtar dosyası ad kuralıyla yasak) ve `recycle.py` ile oluşturulan boş deneme dosyası gerçekten Geri Dönüşüm Kutusu'na gitti. **Denenmeyen:** canlı Mergen'de sohbetle; H: sürücüsünde (sabit disk mi, değilse kutuya atma reddedilir).

### 2026-10-16 — Tam yetki 5. adım: winget ile program kurma ve kaldırma (K3)
- **Yeni dosyalar ve gerekçesi:** `services/operator/winget.js` (winget/1): `program_info` (K0, salt-okunur; `query` ile arama, `id` ile ayrıntı), `program_install`, `program_uninstall` (K3). `updates.js` yalnız Mergen'in kendi bileşenlerini günceller; bu modül kullanıcının bilgisayarına program kurar/kaldırır. `tests/winget.test.js` (sahte winget; gerçek kurulum yok).
- **Kurallar:** yalnız `winget` kaynağı ve tam paket kimliği (`--exact`); kabuk yok, argüman dizisi; kimlik biçimi denetlenir (`-` ile başlayan, boşluklu, `;` içeren reddedilir). Kurma ve kaldırma her seferinde ayrı onay (`standing-approvals` `EXACT_BOUND`), planlı kanalda insan onayı (`guard` insan kanalı listesi), iş şeridinde arka planda (`jobs` `HEAVY` kind `program`). Onay kartı (`agent.requestApproval`): ad, kimlik, yayıncı, sürüm, kaynak, boyut (yükleyici adresine HEAD isteği; bulunamazsa "bilinmiyor"), yükleyici türü ve alan adı, lisans ve "onaylarsanız paket sözleşmesi kabul edilir". Çalıştırmada ayrıntı yeniden alınır; yayıncı ya da yükleyici alan adı onay kartındakinden farklıysa kurulmaz. Kurulum ve kaldırma `winget list` ile doğrulanır; doğrulanamazsa hata döner, uydurma "kuruldu" yok. Kurulumdan sonra uygulama dizini yenilenir (`app_open` hemen bulur).
- **Kaynak sözleşmesi** Mergen tarafından kabul edilmez (`--accept-source-agreements` yok); gerekiyorsa hata kullanıcıya bir kez kendisinin kabul etmesini söyler. Paket sözleşmesi kullanıcı onayıyla kabul edilir (`--accept-package-agreements`).
- **Asla (K4):** güvenlik yazılımı kaldırma (Defender, ESET, Malwarebytes …; kurmak serbest), Mergen'in gereksinimlerini kaldırma (Node, Python, Git, FFmpeg, VC++), Tailscale (kurma ve kaldırma), winget'in kendisi.
- **Değişen:** `tools.js` kayıt; `crew.js` Core'a dört araç ve brief (39 araç); `guard` `UNTRUSTED` += `program_info` (paket metinleri üçüncü taraf verisi); `capabilities` pc satırı.
- **Doğrulama:** 837/837, yeni dosya 6 test. Gerçek winget (v1.29) ile salt-okunur: "7zip" araması, `7zip.7zip` ayrıntısı (yayıncı, sürüm, lisans, yükleyici alanı, boyut 1,9 MB HEAD ile) ve onay kartı metni doğru; olmayan paket `PROGRAM_NOT_FOUND`. **Denenmeyen:** gerçek kurulum ve kaldırma (bilgisayara program kurar; canlı Mergen'de kullanıcı onayıyla denenecek); yönetici izni (UAC) isteyen yükleyicilerde Windows penceresi kullanıcıya açılır.

### 2026-10-16 — winget ek kararı: sözleşme kabulü onaylı, yönetici izni yerine kullanıcı kapsamı ve HUD bildirimi
- **Karar:** kullanıcı sözleşme ve yönetici izni düğmelerine de tıklanmasını, her seferinde onayla ve kalıcı izinsiz, HUD'dan ayrılmadan kurulumu istedi.
- **Uygulanan:** `program_agreements_accept` (write; `EXACT_BOUND`, insan kanalı listesi; zararsız bir `winget search` ile `--accept-source-agreements`). Kurulum onayı da kaynak ve paket sözleşmesini kapsar (onay kartında yazar). Salt-okunur arama/ayrıntı sözleşme kabul etmez. `ui-act` tehlikeli ad listesi += agree/kabul ediyorum/katılıyorum/evet/yes ve on dil karşılıkları: uygulama içindeki bu düğmeler K1 oturumunda da her seferinde onay ister (kalıcı izne zaten kapalı).
- **Yönetici izni (UAC):** tıklanamaz (korumalı masaüstü; yönetici yetkili pencerelere UIPI engeli). Aşma yolları yazılmadı. Kurulum önce `--scope user` ile denenir (izin istemez); kurulmazsa makine kapsamına geçilir ve HUD sohbetine "Evet'e siz basın" bildirimi gider (`safety.eventBus()` yeni salt-okunur erişimci). Kaldırmada da aynı bildirim. Sonuçta `scope: user|machine`.
- **Araç birleştirme:** Core uzmanı 41 araca çıkınca `program_search` kaldırıldı, arama `program_info({query})` içine alındı (`id` ile ayrıntı). Core 40 araç.
- **Doğrulama:** 838/838.

### 2026-10-16 — Tam yetki 6. adım: hazır salt-okunur komutlar (K0) ve PowerShell onay kartı (K3)
- **Yeni dosyalar ve gerekçesi:** `services/operator/sysinfo.js` (sysinfo/1): `system_status` yalnız `os` modülünü okuyordu; ayrıntılı sorgular ve PowerShell kuralları ayrı modülde test edilir. `tests/sysinfo.test.js`.
- **Hazır komutlar (K0, onaysız):** yeni araç eklenmedi (uzman listeleri dolu); `system_status` `what` seçeneğiyle genişledi, `what` yoksa eski yanıt aynen: `processes` (`tasklist`; ada göre toplanmış, belleğe göre), `disks` (Node `statfs`, kabuk yok), `network` (bağdaştırıcı IPv4 + `netsh wlan show interfaces`), `programs` (kayıt defteri Uninstall anahtarları yalnız `reg query`; sistem bileşenleri gizli; `filter`), `ports` (`netstat -ano -p tcp` dinleyenler + süreç adı). Sabit program + sabit argüman; model metni komuta girmez (yalnız sonuç süzgeci). PowerShell yok.
- **PowerShell (K3 kalır):** onay kartına düz Türkçe açıklama (`agent.requestApproval` → `sysinfo.explain`): ne yapar (okur / yazar-taşır / SİLER / DURDURUR / KAYIT DEFTERİNİ değiştirir / KURAR / internete bağlanır), etki düzeyi, uyarılar (alt klasörlerle, zorla, sistem klasörü, joker). **Asla listesi** (`psBlock`; onaylansa da `run_powershell` çalışmaz): şifreli komut, internetten indirip çalıştırma, Defender/güvenlik duvarını kapatma ya da istisna ekleme, gölge kopya/Çöp/yedek kalıcı silme, `bcdedit`/disk biçimlendirme, Tailscale Funnel/Serve, kullanıcı ya da yönetici grubu değiştirme, UAC/betik güvenliğini gevşetme.
- **Doğrulama:** 843/843, yeni dosya 5 test. Gerçek bilgisayarda beş sorgu da çalıştı (301 süreç, 4 sürücü, Wi-Fi, 52 kayıtlı program, 10 dinleyen port). Not: `programs` kayıt defterindeki masaüstü programlarını sayar; Store uygulamaları `app_list`'te.

### 2026-10-16 — Tam yetki 7. adım: planlı işlerde okuma serbest, bilgisayar eylemi her zaman onaylı
- **Durum tespiti:** planlı işler (`scheduler` → `agent.handle`, kanal `workflow`) tam araç setiyle `guard.check`'ten geçer. K0 okuma ve uygulama açma araçları insan kanalı listesinde olmadığı için zaten serbestti; kural şimdi açıkça yazılı ve testli: `guard.AUTONOMOUS_FREE` (app_open, app_list, window_list, window_focus, screen_read, file_read, file_list, file_find, files_ask, system_status, program_info, media_now_playing, notifications_read). İnsan kanalı listesiyle kesişmediği test edilir.
- **Değişen kural:** insan kanalı listesindeki araç planlı kanalda okuma tipiyse engellenir (bulut ekran görüntüsü, eski pcuse okuma), **eylemse risk ne olursa olsun birebir onaya düşer**. Eskiden internal riskli olanlar (K1 oturum izniyle onaysız `ui_click`/`ui_type`) engelleniyordu; plan "tıklama/yazma onaylı" dediği için artık onay kartına düşer. Listeye `window_control` (ekran kilitleme, tümünü küçültme; bilgisayar eylemi, önceden planlı kanalda onaysızdı) ve `file_delete` eklendi.
- **Bulunan açık (düzeltildi):** uzman yolu (`crew.delegate`) `escalate` dönen **internal** aracı onaya göndermeden doğrudan çalıştırıyordu (onay dalı yalnız write/external/money için). Bu, dış içerik okunduktan sonra onaya yükseltilen internal araçlar (`memory_save`, `schedule_create` …) için de geçerliydi. Artık `pol.escalate` her riskte onay kuyruğuna düşer. Testi: sahte modelle Hex'e planlı kanalda `window_control lock` yaptırılır; araç çalışmaz, onay isteği oluşur.
- **Doğrulama:** 845/845.

### 2026-10-16 — Tam yetki 8. adım: görünür kontrol (K1 oturum göstergesi, Esc×3, makbuz)
- **Yeni dosya ve gerekçesi:** `tests/ui-session-visible.test.js`: olay, makbuz (gizli değer maskesi), süre dolumu, kill switch, yardımcı uçları, Esc×3 ve kehribar gösterge bağlantısını sabitler. Yeni modül yok; mevcut `ui-act.js`, `routes-companion.js` ve `companion.py` genişletildi.
- **Sunucu (`services/operator/ui-act.js`):** oturum başlayınca ve bitince `ui:session` olayı (`safety.eventBus()`; `hud-server.js` `STREAM_EVENTS` += `ui:session`). Tek bitiş yolu `finish(reason)`: `user` / `esc` / `expired` / `kill`; süre dolunca zamanlayıcı kendiliğinden bitirir, kill switch `active()` ve `gate()` içinde bitirir; yeni oturum eskisini makbuzla kapatır. Makbuz bellekte (son oturum): tıklanan öğe adları (en çok 12), yazılan metinler (en çok 6; gizli değer biçimleri `secret-scanner.redact` ile maskeli, 40 karaktere kısaltılmış, Enter işaretli), eylem sayısı, süre. `status()` += `until`, `secondsLeft`.
- **Uçlar (`services/hud/routes-companion.js`, yalnız yerel):** `GET /api/companion/ui-session` (durum, HUD dilinde başlık, son makbuz satırları); `POST /api/companion/ui-session/end` (yalnız bitirir; gerekçe yalnız `esc` ya da `user`; oturum başlatamaz, süre uzatamaz). Metinler `config/companion-i18n.json` (8 anahtar × 12 dil).
- **Ekran yardımcısı (`sidecars/companion.py`):** oturum sürerken orb'da kehribar halka ve alt kenarda kalan süre (dk:sn), başlangıçta kısa balon; `ui:session` ve (oturum varken) `guard:changed` olayında, bağlantı yenilenince ve 5 sn'de bir durumu sunucudan doğrular. Esc×3: 1,5 sn içinde üç basış `GetAsyncKeyState` ile okunur; tuş kısayol olarak kaydedilmez (uygulamalar Esc'i almaya devam eder). Bitişte makbuz balonu ("Tıkladım: …", "Yazdım: …").
- **Doğrulama:** 849/849 (ilgili 17 test; `mergen-code` testindeki olay listesi denetimi yeni olaya izin verecek biçimde gevşetildi). Yardımcının kendi testi (`--selftest`) gösterge aç/kapa ve makbuz balonunu doğruladı. **Denenmeyen:** canlı Mergen'de gerçek oturumla Esc×3 (yeniden başlatma gerekir). Not: yardımcı konsola yazarken `PYTHONIOENCODING=utf-8` ister (Mergen böyle başlatır; elle `--selftest` çalıştırırken de verin).

### 2026-10-16 — Render ve video taslakları iş şeridinde: görünürlük ve gerçek iptal (DEVAM-NOTU §5 madde 7)
- **Neden:** `video_studio_render` işi Studio kuyruğuna bırakıp hemen dönüyordu; iş şeridi render'ı göstermiyor, `/dur N` ve HUD İptal düğmesi render'a ulaşmıyordu. `studio_create` / `longform_create` iptalden sonra da taslağı içerik listesine yazıyordu.
- **Yeni dosya ve gerekçesi:** `tests/render-lane.test.js` (sahte Studio kuyruğu; gerçek render ve model çağrısı yok). Yeni modül yok.
- **Değişen:** `studio.js` `waitFor(id, signal)` + `_settle` (render bitince/iptalde bekleyen çözülür; sinyal `cancel(id)` çağırır) ve `cancelled(signal)` yardımcısı; `studio-render.run` iş şeridinden (`ctx.signal`) çağrılınca render bitene kadar bekler, iptalde `JOB_CANCELLED`, başarısızlıkta `STUDIO_RENDER_FAILED`; sinyalsiz yol (HUD) aynen bilet döner. `jobs.js` `HEAVY.video_studio_render.detach`: onay kararı render'ı beklemez, `agent.runTool` düz metin döner ("Render arka planda başladı (iş #N) … /dur N"), sonuç bitince sohbete yazılır. `studio.create` storyboard'dan sonra, `longform.script` her bölümden önce ve `longform.create` kayıttan önce iptali denetler (kalan bölümler için model çağrısı yapılmaz, içerik kaydı yazılmaz). `tools.js` sinyali iletir. `/dur` metni güncellendi.
- **Yan etki (bilinçli):** render artık GPU şeridini süresince tutar; görsel üretimi render bitince başlar (ekran kartı tek iş kuralı önceden render için delikliydi).
- **Doğrulama:** 853/853. **Denenmeyen:** gerçek render'da iptal (yeniden başlatma ve render modu gerekir). **Kalan sınır:** storyboard model çağrısı yarıda kesilmez (biter, sonucu atılır); HUD'daki "Render'i onayla" yolu şeride girmez.

### 2026-10-16 — Sistem merkezi sadeleştirmesi uygulandı (C–F; DEVAM-NOTU §5 madde 8)
- **Plan ve kaynak:** `docs/SISTEM-MERKEZI-SADELESTIRME-PLANI.md`, `docs/SISTEM-MERKEZI-ENVANTER.md`, taslak `docs/mockups/system-hub-v2.html` (kullanıcı onaylı). Görünüm işi; kullanıcının "şimdi yapalım" kararı "gerçekten gerekli" onayı yerine geçti.
- **Yeni dosya ve gerekçesi:** yalnız `tests/system-hub-v2.test.js` (F adımı denetimi: her sistem sayfasında giriş, `set-*` ayar kartlarında üç satır ve rozet, kapalı Gelişmiş, yeni metinlerin 12 dilde karşılığı, yeni stil bloklarında sabit renk yok, panel yalnız okur). Yeni modül, uç, tablo yok.
- **C:** `hud-vnext.js` `openHub`: durum satırı (`hubAttention`: kill switch, bekleyen onay, hazır model yok, harcama; yalnız ana ekranda zaten olan bilgi), altı görev kartı (`HUB_CARDS`), kapalı Gelişmiş (`mergen.hud.hubAdv.v1`, bu tarayıcıda). `HUB` dört grup: Gündelik ayarlar (kartlar), Güvenlik ve işleyiş, Skill ve otomasyon, Geliştirici ve kurulum; tepsinin diğer başlıkları da Gelişmiş'te (hiçbir sayfa kaybolmaz). 16 sayfanın tepsi adı sadeleşti (`index.html` `data-sheet`; adresler aynı). Ctrl+K: Harcama sınırı, Sessiz saatler, Sesli yanıtlar. Ortak sınıflar `hud-surface.css` sonunda (`.hx-intro`, `.hx-ex`, `.hx-bdg`/`.hx-b`, `details.hx-adv`; her iki kipte, yalnız yeni öğeleri biçimler) ve `hud-surface.js` `openTarget` (#hedef Gelişmiş içindeyse açar) + `a.hx-go` (gömülü görünümde kalır).
- **D (sayfa başına ayrı commit):** llm, permissions, pcuse, integrations, voice-tr, mind, privacy, remote, safety (giriş, ayar kartlarında Ne yapar / Açınca–değiştirince / Geri almak için + rozet, teknik bölümler kapalı Gelişmiş'te); operator (harcama korumasına açıklama, `#set-cost`), review (`#quiet`; geçmişe dönük özetler Gelişmiş'te), skills (shadow ve compiler Gelişmiş'te), devops, skill-factory, automation, capabilities, voice-packs (sade başlık + giriş). İşleyiciler, id'ler ve uçlar değişmedi; kaydırılan kartlar aynen taşındı.
- **E:** Türkçe kaynaklı sayfalarda çiftler `hud-i18n-pages.js` sonuna (571 → 712), on dil dosyasına sıra numarasıyla (eksik kalan galeri/llm/skill çiftleri de dolduruldu); İngilizce kaynaklı sayfalar ve panel metinleri ana katalogda (`hud-i18n.js`) 12 dilde.
- **F:** `tests/system-hub-v2.test.js`; belirteç denetimi 0 sabit renk; tarayıcıda 1920×1080, koyu ve açık temada statik sunucuyla ekran görüntüsü (gerçek veri yok).
- **Bilinçli test güncellemeleri:** `hud-density-nav` (yeni sayfa adları), `hud-automation`, `hud-skill-factory`, `hud-cards-phone` (`adv.map`), `hud-vnext` (palet komutları), `hud-surface` (yeni ortak sınıflar `.hx-embed` kapsamı dışında olabilir).
- **Bırakılan:** `welcome.html` (sihirbazın kendi tasarımı) değişmedi; Ctrl+K sonucu sayfayı açar ama sayfa içi ayara kaydırmaz (yalnız `/operator#cost` ve `/review#quiet` kısa yolları kaydırır). Riskli ayar onay penceresinde üç satırın gösterilmesi (plan §3.3 son paragraf) yapılmadı: onay pencereleri sunucu tarafı metin taşır; ayrı iş.
- **Tuzak:** `git stash` çalışma kopyasını CRLF'ye çevirdi ve kaynak sabitleyen bir test düştü; `sed -i 's/\r$//'` ile düzeltildi. Bu depoda stash kullanma.

### 2026-10-16 — Ekran yardımcısı Nixy çentiği: taslak onaylandı, uygulama planı
- **Yeni dosya ve gerekçesi:** `docs/NIXY-CENTIK-PLANI.md` (onaylı taslağın `sidecars/companion.py` üzerinde nasıl uygulanacağı: pencereler, açılma kuralları, Nixy çizimi, içerik, dil, adım sırası). Taslak: `docs/mockups/companion-notch.html` (Coucou ve kurulu Taby incelemesinden ölçü dersleri; karakter Nixy: kapsül yüz + minik kuyruk, tepkileri golden retriever'dan).
- **Kod değişmedi.** Uygulama yeni oturumda (kota %81'de durdu).

### 2026-10-16 — Nixy çentiği adım 4: ada (K1 ve onay), onay kartı ve oturum göstergesi çentikte
- **Yeni dosya yok.** `sidecars/companion.py` genişletildi; `tests/ui-session-visible.test.js` bilinçli güncellendi (gösterge orb'dan adaya taşındı).
- **Ada:** ayrı küçük pencere (`il`/`icv`, 260×32, yarıçap 16, ekranın üst ortasında 6 px aşağıda). Yalnız bekleyen onay (kızıl kenar, nabız noktası, "N onay bekliyor") ya da K1 serbest çalışma oturumu (kehribar kenar, uygulama adı, kalan süre) varken görünür; içinde küçük Nixy (onayda dikilir, oturumda kehribar göz). Tam ekranda da görünür; HUD'un öndeki ekranında görünmez (`notch_allowed(edge=False)`, saniyede bir; pencere bilgisi kaydedilmez, gönderilmez). Çentik açıkken gizlenir. Üzerine gelince çentik açılır (onay varsa en yeni onayın kartı, yoksa oturum paneli); imleç ayrılınca 0,9 sn sonra adaya döner.
- **Onay kartı çentikte:** ayrı `apw` penceresi kalktı; `show_approval` taslaktaki kart (kızıl kenarlı kutu, araç ve gerekçe, Onayla yeşil / Reddet kızıl kenarlı). İki adımlı onay ve uç aynen (`/api/approvals/{id}/{action}`). `approval:new` gelince imlecin ekranında çentik açılır (tam ekranda yalnız ada; yazılan not/hatırlatıcı formu varsa kart açılmaz, plaka "Onayınız bekleniyor" der). Fare ayrılınca kapanmaz; 90 sn sonra adaya döner. Karar başka yerden verilirse (`approval:decided`) kart kapanır. Sonuç ("Onaylandı.") aynı çentikte; reddedilince Nixy çöker (`sad_until`). Bekleyen onay listesi en yeniden eskiye tutulur (`st["pend"]`).
- **K1 oturumu:** orb'daki kehribar halka ve süre kalktı; ada + çentikte oturum paneli (kalan süre, Esc×3 notu). Esc×3 aynen; makbuz çentikte (`bubble` → `notch_say`).
- **Onay ve oturum görünümünde** sohbet satırı gizlenir (taslaktaki gibi yalnız kart): onay çentiği 203 px, oturum 190 px.
- **Doğrulama:** `--selftest` ada (K1: kehribar kenar, süre; onay: kızıl kenar, nokta, "1 onay bekliyor"), oturum paneli, onay kartı, iki adım ve kapanma; ilgili 26 test; tam paket 857/857. **Denenmeyen:** canlı Mergen'de gerçek onay ve oturumla ada (yeniden başlatma gerekir); görsel gözle bakılmadı. Ada metinleri geçici `NT` sözlüğünde (adım 6'da 12 dile).

### 2026-10-16 — Nixy çentiği adım 5: orb, imleç kipi ve ayrı pencereler kalktı
- **Yeni dosya yok.** `sidecars/companion.py` küçüldü; `tests/companion.test.js` bilinçli güncellendi (orb, karakter görseli ve imleç kipi denetimleri yerine "bunlar yok" testi; F kısayolu yok; en üste geri alma çentik ve adada).
- **Kalkanlar:** köşe orb'u (halka, çekirdek, sayı rozeti), karakter görselleri (`load_character`, `CHAR_DIR`, `MERGEN_COMPANION_CHARACTER`; `data/companion/character/` diskte duruyor, silinmedi), imleç kipi (`follow`, kafa görselleri) ve Ctrl+Alt+F, sürükleme, ayrı balon (`bub`), giriş (`inp`) ve seçili metin menüsü (`menu`) pencereleri. Kök pencere gizli (`root.withdraw()`); görünen yalnız çentik, ada ve sağ tık menüsü.
- **Yeni yerleri:** balon içerikleri çentikte (`bubble` → `notch_say`; görselli yanıt da çentikte). Kullanıcının istediği işin yanıtı (`force=True`) HUD'un öndeki ekranında da çentikte gösterilir ki yanıt kaybolmasın; kendiliğinden gelenler (sabah önerisi, siz yokken, hatırlatıcı) HUD ekranında gösterilmez (HUD kendisi gösterir). Ctrl+Alt+S seçimi kopyalar ve çentikte dört eylem düğmesi açar (`show_sel`; özetle, çevir, düzelt, yanıt yaz). Ctrl+Alt+Space HUD ekranında artık eski giriş kutusunu açmaz (HUD'un kendi kutusu var). Sağ tık menüsü çentikte ve adada; menüden imleç kipi satırı kalktı.
- **Doğrulama:** `--selftest` (kök gizli, altı kısayol, menü 13 satır, ada/onay/oturum/çentik ölçüleri aynı); tam paket 857/857. `docs/KULLANIM-KILAVUZU.md` §11 çentiğe göre yazıldı. **Denenmeyen:** canlıda (yeniden başlatma gerekir).

### 2026-10-16 — Nixy çentiği adım 6: 12 dil, son test güncellemeleri (plan tamamlandı)
- **Yeni dosya yok.** `config/companion-i18n.json` += 33 anahtar (`nx_*`: plaka cümleleri, düğmeler, 12 hızlı eylem, form başlıkları, zaman seçenekleri, kaydediliyor ve "önce kopyalayın" uyarısı, ada metinleri) × 12 dil; silinen: `n5`, `follow_on`, `follow_off`, `m_follow_on`, `m_follow_off` (imleç kipi kalktı). `n1` "Giriş kutusu" → "Çentiği aç".
- **`sidecars/companion.py`:** geçici Türkçe `NT` sözlüğü kalktı; `NT(k)` = `T("nx_" + k)`. Plaka cümlesi mimikten (`nx_p_*`). HUD dili değişince (`hud:lang`) plaka ve Gönder hemen, ızgara/form/kart bir sonraki açılışta yeni dilde. Mergen'e giden komut cümleleri (not al, hatırlat, yapılacaklara ekle) Türkçe kalır (`reply_hint` yanıt dilini söyler).
- **Selftest:** ölçüm sırasında pencere algısı devre dışı (HUD ekranda açıksa çentik ve ada doğru olarak gizlenir, ölçüm boş kalırdı); gerçek durum `screenAllowed` olarak yazılır. Dil değişimi denetimi (`langDe`, `langBack`).
- **Testler (bilinçli):** `tests/companion.test.js`: kısayol adları 1–4, 6, 7; silinen anahtarlar yok; her çentik metni 12 dilde; `T(` taraması `NT(` ile karışmaz. **Doğrulama:** 857/857. **Denenmeyen:** canlıda (yeniden başlatma gerekir).

### 2026-10-16 — Nixy çentiği adım 7: plaka düğmeleri, sessiz saatte uyku, "Kaydedildi", ekran ölçeklemesi
- **Yeni dosya yok.** `sidecars/companion.py`, `config/companion-i18n.json` (+4 anahtar × 12 dil: `nx_saved`, `nx_muted_on`, `nx_muted_off`, `nx_p_sleep`), `tests/companion.test.js` (+1 test; uç listesine `/api/quiet-hours`).
- **Plaka düğmeleri (plan §5):** sağ üstte ↗ HUD'u aç, 🔈/🔇 sessize al (bu oturumda sesli yanıtlar; çalan ses hemen durur; `say()` sessizken çıkar), ✕ çentiği kapat (yardımcı çalışmaya devam eder; çıkış sağ tık menüsünde).
- **Sessiz saatte uyku (plan §4):** mevcut salt-okunur `GET /api/quiet-hours` (`activeNow`, `start`, `end`) bağlantıda ve dakikada bir okunur. Boşta ve bekleyen onay yokken Nixy uyur; plaka "Sessiz saat · 23:00–07:00".
- **"Kaydedildi" (plan §6):** not/hatırlatıcı/yapılacak formu isteği hatasız ve onay beklemeden dönerse yanıtın üstünde "✓ Kaydedildi." (araç sonucu modelin yanıtına dayanır).
- **Ekran ölçeği:** `S` = sistem DPI / 96 (`GetDpiForSystem`; deneme için `MERGEN_COMPANION_SCALE` 1–3), `px()`; çentik ve ada ölçüleri, iç boşluklar ve Nixy çizimi `S` ile büyür; Tk yazı ölçeği `S * 96 / 72` ile sabitlendi; düğme genişliği tahmin yerine yazı tipinin gerçek ölçüsünden (`tkfont.Font.measure`). Sınır: süreç sistem DPI'ına duyarlı; farklı ölçekli ikinci ekranda Windows büyütür.
- **Doğrulama:** `--selftest` %100 ve %150'de (çentik 440→660 px, onay 200→300, ada 260×32→390×48; düğmeler, sessize al, uyku, Kaydedildi); tam paket 858/858. **Denenmeyen:** canlıda; gözle bakılmadı.

### 2026-10-16 — Nixy çentiği: canlı deneme düzeltmeleri (sohbet satırı, çerçeve, düğmeler, ipuçları)
- **Kullanıcının canlı denemesi:** giriş kutusu ile mikrofon kesişiyor, kutunun alt çizgisi yok, "Gönder" sığmıyor, hızlı eylem alanı görünmüyor. **Kök neden:** giriş alanının tuvali Tk varsayılan genişliğini (~378 px) istiyordu; 408 px'lik satırda paketleyici sondaki düğmeleri kırptı — ⊞ (hızlı eylemler) tamamen görünmez, 🎙 yarım, Gönder sığmıyordu. Izgara çalışıyordu ama açan düğme görünmüyordu.
- **Düzeltmeler (`sidecars/companion.py`):** giriş alanı dar başlar ve kalan yeri doldurur; kenarı görünür (`HUD["fa"]`, odakta camgöbeği); 🎙, ⊞ ve ➤ (Gönder yazısı yerine simge) giriş alanıyla aynı yükseklikte (`btn(height=)`). Açık çentiğe ince kızıl çerçeve (`HUD["rd"]`). Plaka düğmeleri renkli ve kenarlı (↗ camgöbeği, 🔈 kehribar, ✕ kızıl). İpuçları: düğmenin üzerinde ~0,45 sn durunca açıklama (↗ 🔈 ✕ 🎙 ⊞ ➤; metin HUD dilinde, `nx_t_*` × 12 dil; `nx_send` silindi). Onay ve oturum kartının alt kenarı kesiliyordu (kart yüksekliği çentik ölçüldükten sonra değişiyordu): kart büyüyünce çentik yeniden ölçülür.
- **Geliştirme önizlemesi:** `--preview <görünüm>` (olay/kısayol dinlemez, 15 sn sonra kapanır). Görüntüler kaynağa eklenmeyen ayrı bir betikle alındı; idle, typed, grid, grid2, note, remind, approval, session, reply, tip görünümleri gözle denetlendi (%100 ölçek).
- **Testler:** `tests/companion.test.js` (Toplevel sayısı 4: ipucu penceresi; satır, çerçeve, ipucu metinleri). 858/858. **Denenmeyen:** canlıda yeniden; %125/%150 ekranda gözle.

### 2026-10-16 — Sesli sohbet akışı: araya girme, 8 sn dinleme penceresi, yerel "bana mı?" süzgeci
- **Kullanıcı kararları (2026-10-16):** pencere 8 sn; araya girme hoparlörde söz ("Hey Mergen"), kulaklıkta ses; pencerede önce yerel süzgeç (size yönelik görünmeyen söz hiçbir yere gönderilmez).
- **Yeni dosyalar ve gerekçesi:** `services/voice/dialog.js` (voice-dialog/1; saf mantık: `addressed`, `isStop`, `interruptHint`, `spokenPart`) — karar sunucuda ve Node testiyle denetlensin diye ayrı modül. `tests/voice-dialog.test.js` (7 test).
- **Değişen:** `sidecars/wake_sidecar.py` mikrofonu tur boyunca kapatmaz; `play_listen` sesi çalarken araya girmeyi dinler (hoparlör: anahtar sözcük; kulaklık: ses; `barge_mode`), `record_command(wait_s, preroll)`, tur döngüsü (yanıt → 8 sn pencere → yeni tur; araya girme → yeni söz + `interrupted`). `services/hud-server.js` `/api/voice-text`: `isStop` ve pencere süzgeci modelden, günlükten ve HUD olayından önce; araya girme notu `this._voiceLast`'tan; yanıt `followupSec` döner. `apps/hud/index.html` `voxShow`: `interrupted` → `voiceBargeIn()`, `followup` → "LISTENING · 8S". `sidecars/companion.py` ada: `voice` türü (yeşil kenar, "Dinliyorum, buyurun", geri sayım; öncelik onay > K1 > dinleme), `--preview voice`. `config/companion-i18n.json` += `nx_isl_voice`. `services/core/capabilities.js` += `voice-dialog` özelliği (talimat sınırı 12.000 korunarak), yardımcı etiketi çentiğe göre.
- **Bilinçli test güncellemeleri:** `hud-voice-tr` (`speak_tr` → `audio_tr`), `ui-session-visible` (ada renkleri ve sırası).
- **Doğrulama:** 865/865. Ada görünümü önizlemeyle gözle denetlendi. **Denenmeyen:** gerçek mikrofonla araya girme ve pencere (yeniden başlatma ve sizin sesiniz gerekir). Vosk bu adımda duruyor; kaldırılması ayrı adım.

### 2026-10-16 — Uyandırma: anahtar sözcük motoru canlıda hiç yüklenmiyordu (düzeltildi); Vosk kaldırma ertelendi
- **Tespit:** kullanıcı Vosk'un kaldırılmasını istedi ("Hey Mergen sesime alışık"). `logs/wake-sidecar.log`: her açılışta "KWS modeli yok; yalnız Vosk"; 61 uyandırmanın 61'i Vosk. Model `E:\MERGEN\skills\wake\kws` altında; sidecar `MERGEN_HOME`'a göre arıyordu ve ortam başka klasörü gösteriyordu.
- **Düzeltme:** `services/wake-runtime.js` sidecar'a `MERGEN_WAKE_KWS = <wakeHome>/kws` verir. Uyandırma ortamında doğrulandı: "KWS hazir", sessiz blok tetiklemez. `tests/hud-voice-tr.test.js` += ortam denetimi.
- **Vosk kaldırma ertelendi:** yeni motor kullanıcının sesiyle hiç denenmedi; şimdi kaldırmak "Hey Mergen"i bozardı. İki motor birlikte çalışır, günlük hangisinin yakaladığını yazar ("kws", "vosk", "kws+vosk").

### 2026-10-16 — Akışlı yanıt bütün sağlayıcılarda
- **Neden:** canlı seçim OpenRouter; akış yalnız Gemini'de olduğu için HUD'da yanıt ve sesli okuma metnin tamamını bekliyordu.
- **Değişen (`services/core/llm.js`):** `postSse` hata kodunu taşır (429 yedeği akışta da çalışır). OpenAI uyumlu sürücü (`openai`, `openai_compat`/OpenRouter, `ollama`, `local`) `onText` verilince `stream: true` (+ yalnız OpenAI ve OpenAI uyumlu uçta `stream_options.include_usage`); metin parçaları `onText`'e, `<think>` blokları parçalar arasında bölünse de gizlenir (`thinkFilter`), araç çağrıları parça parça birleşir. Uç akışı desteklemiyorsa (hiç metin gelmeden 400/404/415/422/501) **aynı model** akışsız denenir (başka modele geçiş değil). Anthropic sürücüsü olay akışından blokları (düşünme + imza dahil) aynen kurar. Akışsız yol ve dönüş biçimi değişmedi; ajan (`agent.js`) zaten `onText` veriyordu.
- **Yeni dosya ve gerekçesi:** `tests/llm-streaming.test.js` (4 test; sahte SSE gövdesi satır ortasından bölünerek akıtılır).
- **Doğrulama:** 869/869. **Denenmeyen:** gerçek OpenRouter/DeepSeek akışı (canlıda HUD sohbetinde görülür).


### 2026-10-17 — Kullanıcı paketi madde 4: bağlantı durumu kartı (Setup Center)
- **Yeni dosya ve gerekçesi:** `services/connections-overview.js` (connections-overview/1): bağlanması gereken servislerin (dil modeli anahtarı, Google yerel MCP, YouTube kanalı, Composio, Telegram, stok görseller) durumunu yalnız ayar **adlarının** varlığından ve mevcut servis durum yöntemlerinden çıkaran saf modül; resmi adresler sabit liste, adımlar TR/EN. Ayrı modül: Setup Center `hud-server.js` (CRLF) içinde; yeni mantık oraya değil LF bir modüle ve `routes-ops.js`'e yazıldı. `tests/connections-overview.test.js` (3 test).
- **Uç:** yerel `GET /api/setup/overview` (salt-okunur, değer dönmez). **Arayüz:** Setup Center en üstünde "Bağlantı durumu · n/6" kartı: rozet (bağlı / yarım / eksik; gerekli eksik kızıl), eksiklerde üç adım, resmi adres yeni sekmede, "Ayara git" (ilgili bölüm; "4 · Optional boosters" kartına `id="c4"` eklendi). Yeni sayfa açılmadı (mevcut olan genişletildi). Mergen/asistan anahtar girmez, OAuth başlatmaz (CLAUDE.md §3).
- **Doğrulama:** tarayıcıda örnek veriyle gözle denetlendi; ilgili testler geçti. **Denenmeyen:** canlı Mergen'de (yeniden başlatma gerekir).

### 2026-10-17 — Deneme notlarından düzeltmeler, içerik motoru toplu gözden geçirme, küçük kalanlar
- **Teşhis yöntemi:** canlı `data/mergen.db` yalnız okunarak (`audit`, `messages`, `approvals`, `llm_usage`, `ops_state` `selftest:marks`); Mergen'in günlüğü dosyaya değil `npm start` terminaline yazıyor.
- **Düzeltmeler (yeni dosya yok):** `crew.js` `outcomeOf` + olgu satırları + araçsız yanıta bir hatırlatma + süre günlüğü; `agent.js` hızlı yol olgu satırında kapalı, `directRole` (uzman adıyla doğrudan devir), `langHint`/`memoryLang`/`replyLangNote` (yanıt dili); `ui-act.js` `targetFor`/`normArgs` (gündelik metin uygulamasında ana yazı alanı); `tools.js` `schedule_create`, `web_search`, `open_url` açıklamaları; `onboarding.js` dil hafıza metni.
- **İçerik motoru:** `render-backlog.js` `archive`/`bulk` + `REVIEW` (hazır videolar), yerel `POST /api/render-backlog/bulk`, `/backlog` toplu seçim. Bulgu: Studio/uzun video hattı yayın köken kaydı yazmıyor (karar bekliyor; `DEVAM-NOTU.md`).
- **Küçük kalanlar:** Ctrl+K `openPage('/llm#set-cost')`; `hud-dialog.js` onay penceresinde kartın üç satırı (`linesFrom`, `linesNear`); `README.md` (yeni dosya: depo tanıtımı, kişisel veri yok).
- **Bilinçli test güncellemeleri:** `hud-vnext` (`openPage` sabitlemesi), `crew-fast` (görev sonuna yanıt dili).
- **Doğrulama:** tam paket 906/906. Onay penceresi ve bağlantı kartı tarayıcıda gözle denetlendi. **Denenmeyen:** canlıda (yeniden başlatma gerekir).

### 2026-10-17 — Yedinci oturum: bildirim sesi, Studio yayın köken kaydı, çoklu hesap raporu, tanıtım turu
- **Bildirimler sesli okunmuyordu (`ebbf9d4`):** `logs/wake-sidecar.log` yanıtın geldiğini, `/api/voice-tr/speak`'in 400 döndüğünü gösterdi; gerçek yanıt metniyle yeniden üretildi, daraltılınca `⚠️` içindeki U+FE0F (değişken seçici) bulundu. `services/voice-tr.js` `speakable()` (emoji, bayrak, ten rengi, U+FE0E/FE0F/200D/20E3 atılır; boş kalırsa `TR_VOICE_TEXT_REQUIRED`); `sidecars/wake_sidecar.py` cümle bölücü aynı karakterleri atar, ses üretimi hata verirse tur ve dinleme penceresi sürer. Test: `tests/voice-tr.test.js` +1.
- **Studio / uzun video yayın köken kaydı (`0902ec6`; kullanıcı kararı a):** yeni dosya `services/video/studio-provenance.js` (studio-provenance/1) — gerekçe: sözleşme mantığı `studio.js`'e değil saf, sınanabilir bir modüle; yalnız ölçer ve kayıt kurar (yükleme/ağ/DB yok). Bağlantılar: `agent.decide` araca `approvalId` verir; `studio-render.run` → `render-ticket.issue({approvalId})` (yalnız `by:'approval'`); `studio.render` bileti ve seçilen motoru not eder; `studio.accept` → `recordProvenance` (ffprobe: mp4, video+ses, süre ≥3 sn, kısa ≤180 sn, dış yayın işareti yok, görsel inceleme fix/needs-review değil; SHA-256) → `content.qc.narration`; günlüğe kapı sonucu. `youtube-contract` `NARRATION_CONTEXTS` += `studio_render`; sağlayıcı listesi değişmedi (`kokoro_local`). Yeni test `tests/studio-provenance.test.js` (4; olumlu kuru çalıştırma: bağlı kanal + bekleyen birebir onay + doğru köken → yalnız sahte yükleyici, private; public engelli; dosya değişince red). Bilinçli test güncellemesi: `canary-execution` bağlam listesi. **Bulgu:** varsayılan video sesi M5 → `supertonic_local` → kapı reddeder (kullanıcı kararı bekliyor); HUD/kalıcı izinli render'da onay kaydı yok → reddeder.
- **Çoklu hesap erişimi uygunluk raporu (`f2eadf4`):** yeni belge `docs/COKLU-HESAP-ERISIMI-UYGUNLUK.md` (kullanıcı kararı c: önce rapor, kod yok).
- **Paket 5 tanıtım turu (`fdfdc96`):** yeni dosya `apps/hud/tour.html` — gerekçe: kurulum sihirbazından ayrı, istenince yeniden açılabilen yalnız görünüm sayfası; yerel `GET /tour` (`routes-operator.js`). 11 adım, TR/EN (HUD diline göre; on iki dil sonraki çeviri paketinde), ok tuşları/Esc, "görüldü" yalnız tarayıcıda. `welcome.html` bitince tur görülmediyse açılır. Tepsi +1 (`t-tour` simgesi), Sistem merkezi "Developer & setup", `hud-i18n.js` 12 dil satırı. Bilinçli test güncellemeleri: `hud-density-nav`, `hud-vnext` (tepsi 31→32). Tarayıcıda TR/EN, son adım ve 375 px genişlik gözle denetlendi.
- **Doğrulama:** tam paket 911/911 (tur dahil). **Denenmeyen:** canlıda (yeniden başlatma gerekir); gerçek ffprobe ile Studio videosu.

### 2026-10-17 — Video sesi M5 yayın kapısında onaylı (kullanıcı kararı)
- **Karar:** "Mevcut ses paketimiz M5 ve 11 dili aynı tonla konuşuyorsa M5 ile devam" — doğrulandı (`studio/voice_tr.py` `ST_VOICE = "M5"`, 11 dil).
- **Değişen:** `services/youtube-contract.js` `NARRATION_PROVIDERS` (`kokoro_local` her onaylı bağlamda; `supertonic_local` yalnız `studio_render`); `NARRATION_PROVIDER` (canary) aynı. `services/video/studio-provenance.js` `supertonicDir`, `supertonicManifestHash`, `manifestFor`; `youtube_publish` olgu özeti kaydın sağlayıcısına göre. **Yan hata:** `studio.narrationStatus` M5'i yalnız `paths.SK`'de arıyordu (SK depo içi `skills/` olabilir) → M5 kuruluyken Kokoro seçilebiliyordu; artık ortak arama ve render'a `MERGEN_SUPERTONIC_DIR`. `services/core/paths.js` `SK_DIRS` dışa aktarıldı (CRLF korundu).
- **Testler:** `tests/studio-provenance.test.js` (M5 kabul, başka bağlamda / Kokoro özetiyle red; M5 özeti dosya değişince değişir). 912/912.

### 2026-10-17 — Mergen'in sesi seçilebilir; kurulumda ses adımı; eski deneme hattı kaldırma planı
- **Ses seçimi (`c2c1593`; kullanıcı kararı):** yeni dosya `services/voice/voice-style.js` (voice-style/1) — gerekçe: tek ayar sohbet, "Hey Mergen" ve videoları bağlar; `services/voice` kuralı gereği dosya sistemine dokunmaz (kurulu stiller `studio-provenance.installedStyles`). `studio/voice_tr.py` stil seçimi (`voice` alanı / `MERGEN_VOICE_STYLE`; stiller önbellekte), `voice-tr.js` seçili sesi gönderir, `GET` / yerel `POST /api/voice/style`. Studio: Kokoro video seçeneği kalktı, motor her zaman Supertonic (yoksa render hata), render'a `MERGEN_VOICE_STYLE`; köken kaydı `voice` ve o sesin stil özeti. Yeni test `tests/voice-style.test.js` (4). Gerçek motorla F2 ve M5 üretildi (farklı).
- **Kurulum sihirbazı (`0ec9c23`):** "07 · Mergen's voice" adımı; karta dokununca seçilen sesle dinletir, Devam'da kaydeder.
- **ffprobe (`030bdf0`):** yeni dosya `services/video/ffprobe.js` — gerekçe: eski deneme hattı silinince ölçüm parçası kalmalı.
- **Eski kısa video deneme hattı:** kaldırma onaylandı; envanter `docs/CANARY-KALDIRMA-PLANI.md` (yeni belge). 916/916.

### 2026-10-17 — Eski kısa video deneme hattı (canary) kaldırıldı (kullanıcı kararı)
- **Adımlar (`docs/CANARY-KALDIRMA-PLANI.md`):** `8b47eb0` `content_render` Studio'ya (fikir başlığı konu, niş kanal; aynı ön kontrol), `render-backlog` storyboard'suz fikir için `BACKLOG_NEEDS_STUDIO` (model çağrısı yok), dil denetimi `studio-render.js`'te, yetenek matrisi 18 alan · `4db210d` `/video-launch`, `/video-quality` ve `services/video-quality.js` silindi; `/api/youtube/wizard` `routes-ops.js`'e taşındı; tepsi 30 giriş · `33bb73b` `youtube_bind_upload` + `services/youtube-binding.js` silindi; `/activation` yalnız YouTube amaçları ve paper oturumu · `f67d0a6` `services/video/canary-*.js` (11), `auto-render.js`, `quality-contract.js`, `studio/canary_bridge.py`, `video_canary_render` ve testleri silindi; `studio.py` canary girişi ve Kokoro video dalı kalktı (`NARRATION_ENGINE_MISSING`) · `62f12bc` yayın kapısı yalnız `supertonic_local` / `studio_render`.
- **Yeni dosya yok.** Değişmeyen ortak sözleşmeler: `render-gate.js`, `narration-contract.js`, `voice/policy.js`, `content-preflight.js`. `data/videos/_canary` dokunulmadı.
- **Doğrulama:** tam paket 869/869 (kaldırılan özelliklerin testleri çıktı). **Denenmeyen:** canlıda (yeniden başlatma gerekir); HUD tepsisinin yeni hali tarayıcıda canlı Mergen'de görülmedi.

### 2026-10-17 — Aşama (2) madde 1: ilk kullanım deneyimi — "İlk 5 dakika"
- **Yeni dosyalar ve gerekçe:** `services/operator/first-steps.js` (first-steps/1) — gerekçe: kurulum sihirbazı ve turdan sonra kullanıcıya ilk somut işleri gösteren, tamamlanmayı mevcut kayıtlardan ölçen salt-okunur ve LLM'siz bir liste; `onboarding.js`/`suggestions.js` ayrı amaçlı olduğu için ayrı küçük modül. `tests/first-steps.test.js`. `docs/ILK-KULLANIM.md` (kısa tasarım).
- **Değişen:** `routes-operator.js` iki yerel uç; `index.html` sohbet geçmişi yüklenince `firstSteps()` (mevcut balon ve `.pend` stili); `capabilities.js` `FEATURES` satırı.
- **Doğrulama:** tam paket 873/873; HUD statik önizlemede örnek yanıtla kart ve "Dene" davranışı gözle denetlendi. **Denenmeyen:** canlıda (yeniden başlatma gerekir). **Kalan:** boş durum ekranları (`docs/ILK-KULLANIM.md`).

### 2026-10-17 — Aşama (2) madde 2–3: uygulama güncelleme tasarımı (karar bekliyor), onaylı hata raporu
- **Uygulama güncelleme:** kod yok; `docs/UYGULAMA-GUNCELLEME-TASARIMI.md` (yeni belge) — depoda uzak kaynak ve sürüm kanalı olmadığı için güncellemenin kaynağı kullanıcı kararı (öneri A: doğrulanmış sürüm paketi, self-dev makinesiyle yedek → test → geri dönüş).
- **Hata raporu — yeni dosya ve gerekçe:** `services/operator/bug-report.js` (bug-report/1) — gerekçe: mevcut modüllerde kullanıcının paylaşabileceği, kişisel veri temizlenmiş bir tanı dosyası yok; `proof-pack`/`recovery-brain` başka amaçlı. Yerel `POST /api/bug-report`, `GET /api/bug-report/latest`; `/self-test` sayfasında "Hata raporu hazırla" + önizleme. Rapor `data/reports/bug-reports/bug-<zaman>.json`; sohbet/dosya içeriği, anahtar, ad, makine/kullanıcı adı, yol, e-posta, adres ve uzun sayılar girmez; **gönderilmez** (gönderim ayrı onay; hedef tanımlı değil). `tests/bug-report.test.js`.
- **Doğrulama:** tam paket 877/877; sayfa statik önizlemede gözle denetlendi. **Denenmeyen:** canlıda (yeniden başlatma gerekir).

### 2026-10-17 — Aşama (2) madde 4: telefondan onay (Telegram köprüsü kurulum kolaylığı)
- **Yeni dosya yok.** `telegram-bridge.js` `status()` (belirteç var mı, çalışıyor mu, eşleşti mi; eşleşme bekleniyorsa 6 haneli kod — belirteç ve sohbet no dönmez); `app.js` `services.telegram` (CRLF korundu, yalnız durum için); `connections-overview.js` Telegram durumu artık eşleşmeye göre (belirteç + eşleşme = bağlı, yalnız belirteç = yarım) ve kart altında `note` (eşleştirme kodu ya da "köprü çalışmıyor"); adımlardan gereksiz "yeniden başlatın" çıktı (belirteç kaydedilince köprü zaten başlıyor, `app.js` `vault:saved`). `setup.html` not satırı.
- **Bilinçli test güncellemesi:** `connections-overview` (yalnız belirteç artık "yarım").
- **Doğrulama:** tam paket 878/878. **Denenmeyen:** canlıda gerçek bot ile eşleşme (kullanıcı adımı).

### 2026-10-17 — Aşama (2) madde 2: uygulama güncellemesi (kullanıcı kararı: seçenek A)
- **Yeni dosyalar ve gerekçe:** `services/operator/app-update.js` (app-update/1) — gerekçe: `updates.js` yalnız npm bileşenlerini, `self-dev.js` yalnız git çalışma ağacını yönetiyor; son kullanıcı kurulumu git deposu olmayabilir. `services/app-update-boot.js` — açılış koruması, `self-dev-boot` deseni (yalnız fs). `scripts/release-keygen.js`, `scripts/release-pack.js` — geliştirici araçları. `tests/app-update.test.js`.
- **Değişen:** `app.js` (başta `bootCheck`, 60 sn sonra `markHealthy`; CRLF korundu), `tools.js` (`app_update_apply` internalOnly), `standing-approvals.js` EXACT_BOUND, `jobs.js` HEAVY (detach), `self-dev.js` korunan çekirdek (güncelleyici + açık anahtar), `routes-operator.js` iki yerel uç, `setup.html` "Mergen güncellemesi" kartı, `capabilities.js` FEATURES.
- **Uçtan uca deneme:** gerçek depodan atılacak bir anahtarla paket üretildi (865 dosya, 4,3 MB, imza doğrulandı) ve paket ayrı klasörde açılıp tam test koşuldu: 884'ün 2'si düştü → iki gerçek sorun bulundu ve düzeltildi: (1) `kokoro-runtime.js` model klasörü bulunamadığında `MERGEN_HOME`'u alt sürece sızdırıyordu (belgelenen kurala aykırı; test yalnız model kurulu olduğu için geçiyordu) → `delete env.MERGEN_HOME`; (2) korunan `workspace/` pakete girmediği için kum havuzu iskeleti eksikti → test klasörüne yalnız `workspace/*/.gitkeep` kopyalanır. Düzeltmeden sonra iki test ayrı klasörde de geçti. Geçici klasör silindi.
- **Doğrulama:** tam paket 884/884. **Denenmeyen:** gerçek anahtarla paketleme (kullanıcı anahtar üretecek), gerçek bir kurulumda onay → kurulum → yeniden başlatma → sağlıklı/geri dönüş döngüsü.

### 2026-10-17 — Dondurma: hata düzeltmesi — HUD "Render'i onayla" yayın köken kaydı
- **Sorun:** HUD'daki açık onayla (uzun video ve uzun video hattı) başlatılan render'ların biletinde onay numarası yoktu; köken kaydı onaysız sayılıyor, `youtube_publish` kapısı reddediyordu.
- **Düzeltme (yeni dosya yok):** `studio-render.js` `recordHudApproval` + `authorize(by:'hud')`: denetimler geçince onay kuyruğuna kapanmış kayıt (status `done`, `HUD_CONFIRMED`), bilet `approval` + onay no. Kalıcı izinli render değişmedi (onay kaydı yok → yayınlanamaz).
- **Doğrulama:** tam paket 885/885 (`tests/studio-render.test.js` yeni test). **Denenmeyen:** canlıda bir uzun videonun render'ı ve köken kaydı.

### 2026-10-17 — Kullanıcı kararı: kalıcı izinli render'lar da yayınlanabilir; yayın birebir onaylı kalır
- `studio-render.authorize(by:'standing')` da onay kuyruğuna kapanmış kayıt yazar (kanal `standing`, sonuç `STANDING_GRANT`), bilet onay no taşır → köken kaydı kurulur. `youtube_publish` değişmedi: EXACT_BOUND (kalıcı izne kapalı), her video için birebir onay; herkese açık yayın engelli. 885/885.

### 2026-10-17 — Kullanıcı kararı: ücretsiz model bekleme süresi, gecikmede ücretli modele geçiş
- `llm.js`: `freeDeadline`, `_paidFor`, `_freeWithDeadline` (yeni dosya yok). Ücretsiz OpenRouter modeli varsayılan 20 sn içinde yanıt vermeye başlamazsa (akışsız çağrıda 40 sn) istek bir kez ücretli modele gider; akış başladıysa beklenir; bütçe doluysa geçilmez; ücretli aday yoksa beklenir; günlükte görünür. CLAUDE.md §5 ikinci istisna. Gerekçe (ölçüm): bugün 139 çağrının hepsi ücretsiz modelde, ortalama 14,1 sn/çağrı.
- **Doğrulama:** tam paket 888/888 (`tests/llm-multi-provider.test.js` iki yeni test). **Denenmeyen:** canlıda (yeniden başlatma gerekir); geç kalan ücretsiz isteğin ağ bağlantısı kendi zaman aşımına kadar arka planda sürer (yanıtı yok sayılır).

### 2026-10-17 — Video hattı planı P1–P7 (dondurma: hata düzeltmesi + UI/UX; plan diğer oturumda yazıldı, `docs/VIDEO-HATTI-PLANI.md`)
- **Yeni dosya ve gerekçe:** `services/video/pipeline-state.js` — içerik + onay kuyruğu + kanal + Studio kuyruğunu tek "sonraki adım"a çevirir; HUD ve araçlar aynı cevabı verir. `tests/pipeline-state.test.js`.
- **Değişen:** `studio-render.js` `afterCreate`/`withRender` (studio_create, longform_create, content_render bitince kalıcı izinle sıra ya da tek onay isteği); `/api/content` ve `content_list` pipeline alanı; `content-engine.list` channel/error; `index.html` Content Pipeline paneli ve Video Studio kartı; `render-backlog` onay gerekçesinde başlık; `agent.js` ORCH durum kuralı; `capabilities.js` sayfa satırı kısaldı.
- **Doğrulama:** tam paket 895/895; panel statik önizlemede örnek veriyle denetlendi. **Denenmeyen:** canlıda (yeniden başlatma gerekir).

### 2026-10-17 — Toplu onay/red; Composio engellenen araç adları
- **Yeni dosya ve gerekçe:** `services/operator/approval-bulk.js` (approval-bulk/1) — `review.js` salt-okunur; toplu kararın kuralı (yalnız geri alınabilir türler; render'da günlük kalan hak kadar) artık sunucuda zorunlu, arayüzde değil. `tests/approval-bulk.test.js`.
- **Değişen:** yerel `GET/POST /api/approvals/bulk`; Onay Kuyruğu paneli, dar görünüm kuyruğu (`hud-vnext.js`), `/approvals` sayfası; `hud-i18n.js` üç satır (12 dil). `connectors.js` engellenen araçların adı + nedeni (bellekte), `/api/connectors` `blocked`, Setup Center satırı; `integrations.composioBlockReason` (yalnız gösterim).
- **Doğrulama:** tam paket 899/899; kuyruk statik önizlemede gözle denetlendi. **Denenmeyen:** canlıda; engellenen Composio adları Mergen yeniden başlayıp Composio yeniden bağlanınca görünür.

### 2026-10-17 — Hata düzeltmesi: Google/Composio "bağlı" görünüp mail okunamıyordu
- **Teşhis (canlı kayıt yalnız okundu):** workspace-mcp çalışıyor (19 araç) ama `data/google-creds` içinde hesap belirteci yok, yalnız yarım izin denemeleri (`oauth_states.json`); sabah "Inbox triage" işi her gün Gmail'i çağırıp yeniden izin bağlantısı alıyordu. Composio: anahtar var, hiçbir uygulama hesabı doğrulanmamış.
- **Düzeltme (yeni dosya yok):** `workspace.authorized()` (izin klasöründe hesap belirteci dosyası; içerik okunmaz) ve `status().authorized`; `connections-overview` Google yalnız izinle "bağlı", Composio yalnız doğrulanmış uygulama hesabıyla "bağlı", değilse "yarım" + ne yapılacağı notu; `scheduler.preDeps.mail` hesap izni yoksa e-posta işini atlar.
- **Doğrulama:** tam paket 901/901. **Kullanıcı adımı:** Setup Center 8. adımda Google izni (`YASIN-ACTIONS.md` Zorunlu 4a).

### 2026-10-18 — Kullanıcı kararı: Gmail Composio üzerinden de
- **Neden:** yerel Google izni `400 invalid_scope` (Mergen'in bağlantısı tam ve Google ilk adımda kabul ediyor; hata hesap seçildikten sonra). Aynı gün düzeltilen iki ayrı hata: `mcp.js` hata metnini 500 karakterde kesiyordu (`ba0160d`), `explorer.exe` uzun adresi kesiyor ve Belgeler'i açıyordu (`c1523be`, ortak `tools.openInBrowser` = `url.dll`).
- **Yapılan (yeni dosya yok):** `integrations.js` `SERVICES.gmailcx` (Composio, toolkit `GMAIL`), allowlist 7 araç (Composio belgesinden doğrulandı): okuma `GMAIL_FETCH_EMAILS`, `GMAIL_FETCH_MESSAGE_BY_MESSAGE_ID`, `GMAIL_FETCH_MESSAGE_BY_THREAD_ID`, `GMAIL_LIST_LABELS`; onaylı `GMAIL_SEND_EMAIL`, `GMAIL_REPLY_TO_THREAD`, `GMAIL_CREATE_EMAIL_DRAFT`. `COMPOSIO_GOOGLE_OK=['gmail']` (diğer Google toolkit'leri reddedilir), oturum araç tavanı 20 → 24. `composio.link` Gmail'i kabul eder; `startOAuth` Composio izin sayfasını onaydan sonra açar (önceden adres dönüyor ama açılmıyordu). Bağlantı durumu kartı Gmail'i sayar.
- **Doğrulama:** tam paket 906/906 (servis sayısı ve tavan testleri bilinçli güncellendi). Canlıda denenmedi.

### 2026-10-18 — Teknik borç temizliği (`docs/TEKNIK-BORC-HARITASI.md`, kullanıcı: "önerdiğin sıra ile hepsini toparla")
- **Kural:** yeniden yazma yok (CLAUDE.md §2); her madde ayrı commit, davranış aynı, tam paket her adımda yeşil. 912 → 922 test.
- **Hata düzeltmeleri:** (1) Composio Gmail bağlıyken zamanlanmış e-posta işleri atlanıyordu → `crew.mailAvailable` (`e3a497d`); (5) `capabilities` aracı izinsiz yerel Google araçlarını "bağlı" döküyordu → `Crew.visibleDynamicNames` (`899aa93`); (9) Relay Composio Gmail araçlarını da görüyordu → `exclude` (`569751d`); test yardımcısı yerel fetch izni istek seçeneklerini düşürüyordu (`edebb0d`).
- **Yeni dosyalar ve gerekçe:** `services/core/tool-names.js` — `gw_`/`cx_` ad üretimi ve ters çözümleme tek kaynak (6+ yerde elle yazılıydı; büyük/küçük harf uyuşmazlığı Iris'i araçsız bıraktı) (`5707b74`). `services/core/risk.js` — onay kümesi (5 kopya) ve serbest sınıflar (9 kopya) tek kaynak; ölü ve çelişkili `Workspace.ALLOW` kaldırıldı (`7968077`). `tests/helpers/fake-mcp.js` + `tests/composio-allowlist.test.js` — gerçek biçimli sahte MCP ve allowlist'ten türetilen parametrik test (`edebb0d`). `tests/tool-names.test.js`, `tests/risk-single-source.test.js`.
- **Türetilenler:** servis/toolkit listeleri `SERVICES`'ten (`7ddea16`); doğrudan uzman çağrısı adları kadrodan (`569751d`); sınır sayıları testlerde kaynaktaki sabitten, `mcp.js` kesmeleri adlandırıldı (`d5aae13`).
- **Açık (tasarım işi):** orkestratör 34 araç sınırının gerçek çözümü; Composio'da tek yanlış slug'ın bütün oturumu düşürmesi (servis bazlı degrade); kalan kesme sayıları; `connector-governance` sınıflaması.

## 2026-10-19 — Araç kataloğu (mcptoon deseni)

- Yeni dosya `services/core/tool-catalog.js`: gerekçe — ana Mergen'e her turda 34 aracın tam şeması gidiyordu (34 tavanı ve talimat/token yükü; borç haritası 6). Desen `activeing123/mcptoon`'dan alındı (manifest → inspect → call); paket kurulmadı. Çekirdek liste `crew.ORCHESTRATOR_CORE`. Güvenlik: yalnız katalogdaki adlar çözülür, risk/politika/onay/kalıcı izin/denetim gerçek adla. Test `tests/tool-catalog.test.js`.

## 2026-10-19 — Çentik: Hitodama özellikleri ve tema B (kullanıcı kararı; kapsamlı dondurma kaldırma)

- `services/voice/dictation-clean.js`: dikte metnini yerelde, modelsiz temizler (dolgu, yinelenen sözcük, aynı türden değer düzeltmesi). Gerekçe: kural tek yerde, test edilebilir; çentik `/api/companion/dictation` ile çağırır.
- `services/operator/routines.js`: model çağrılmadan çalışan günlük rutin (`routine_create`; yalnız `app_open`, `open_url`, `media_control`; risk çalışma anında yeniden hesaplanır). `schedules` şeması değişmedi (`[RUTIN] {json}` öneki); zamanlayıcı öneki görünce adımları doğrudan çalıştırır.
- `apps/hud/assets/hud-theme-sync.js`: ana HUD'un uygulanan temasını yerel `/api/companion/theme` ucuna bildirir. Gerekçe: `hud-theme.js` ağ isteği yapmaz sözleşmesi (testle korunur).
- `routes-companion.js` yeni uçlar: `/api/companion/dictation`, `/api/companion/glance`, `/api/companion/glance/media`, `/api/companion/theme`; `look` seçili bölge (`w`,`h`; `rectFor`). Hepsi yalnız yerel.

## 2026-10-19 — Araç sonucu deposu (context-mode deseni)

- Yeni dosya `services/core/result-store.js`: gerekçe — araç sonucu 6000 karaktere kadar her tura giriyordu (yavaşlık, bağlam). Büyük sonuç bellekte (kalıcı tablo yok; en çok 40 kayıt, 3 saat), modele ilk parça + kimlik; `result_search` aracı arar/okur. Ana ajan (`agent.js`) ve uzman döngüsünde (`crew.js`) önce kısaltılır sonra `guard.wrapUntrusted` ile sarılır (önceden kesme sarmadan sonra olduğu için kapanış etiketi kayboluyordu). Test `tests/result-store.test.js`.

## 2026-10-19 — Deneme motoru: bilgisayar kullanma turu (cua fikri)

- Yeni dosya `services/operator/pc-tour.js`: gerekçe — "yaptım dedi ama yapmadı" hata sınıfını (Not Defteri, Hesap Makinesi; self-test notları 2026-10-17) gerçek masaüstünde ölçmek. Araç "typed/clicked" dedikten sonra ekran yerelde yeniden okunur; uyuşmazlık `bad` satırı. Model çağrılmaz. Yalnız `/self-test`'te kutucuk işaretlenip başlatılınca (`selfTest({pc:true})`); açılış/haftalık tur ve komut satırı çalıştırmaz.
- Kullanıcı dosyasına dokunmaz: Not Defteri son açık dosyayla açıldığı için boş "Adsız" sekme yoksa yeni sekme açılır; metin Backspace ile silinir, sekme kapanır. `sidecars/ui_act.py` yazmada `\b` artık gerçek Backspace tuşu.
- Canlıda ölçüldü (2026-10-19): Not Defteri ~11 sn, Hesap Makinesi 5+3=8 ~11 sn, ikisi de geçti; artık sekme kalmadı. Test `tests/pc-tour.test.js` (sahte araçlar).

## 2026-10-20 — Ayar kataloğu ve üst kutuda yerel eşleşme (plan A1; kullanıcı onayı, UX iyileştirmesi sayıldı)

- Yeni dosya `services/core/settings-catalog.js`: gerekçe — ayarlar yaklaşık on iki sayfaya dağılmıştı; tek kaynak katalog her ayarın adını, eş anlamlılarını, şimdiki değerini ve yetkisini (`free` / `hud` / `screen`) tutar. Değerleri mevcut kodlar değiştirir (ops.setMode, guard, quiet-hours, media, HUD tercihleri); yeni ayar sistemi değildir. Yerel eşleşme saf ve modelsizdir. `settings` aracı (internal) aynı kataloğu kullanır; kill switch'i kapatamaz, yerel modu kapatamaz, anahtar almaz.
- Yeni dosya `services/hud/routes-settings.js`: gerekçe — eşleşme, katalog ve değiştirme uçları; üçü de yalnız bilgisayardaki HUD'den.
- Yeni dosya `apps/hud/assets/hud-settings.js`: gerekçe — üst kutuya yazılan kısa ayar cümlesi ("koyu tema", "odak modunu aç", "telegram bağlı mı") dil modeline gitmeden karta dönüşür; geri alınabilir ayar hemen uygulanır ve "Geri al" sunulur; eşleşme yoksa istek Mergen'e gider.
- Küçük eklemeler: `hud:pref` olayı (araç bir HUD tercihini değiştirince açık HUD'lar uygular), `settings` orkestratör kataloğunda. Test `tests/settings-catalog.test.js`; tüm takım 956/956. Plan: `docs/AYARLAR-SADELESTIRME-PLANI.md`.

## 2026-10-20 — Bağlantılar listesi (plan A2)

- Yeni dosya `apps/hud/assets/setup-connections.js`: gerekçe — Setup Center'ın üst kartı tek tıkla bağlanan listeye döndü: her satırda ne açtığı, tahmini süre ve tek düğme. YouTube kanal yuvaları açılır pencerede bağlanır; izin dönüş sayfası pencereyi kapatıp listeyi yeniler (BroadcastChannel + aynı kaynak `postMessage`; değer taşımaz). Telegram için telefonda BotFather'ı açan QR, biçim denetimli güvenli kutu (değer yalnız `/api/setup/key` ile kasaya gider, kutu temizlenir) ve eşleştirme kodu.
- Yeni dosya `apps/hud/assets/hud-qr.js`: gerekçe — yeni paket eklemeden QR (bayt kipi, M düzeltme, sürüm 1–10). Yedi örnek jsQR 1.4.0 ile tarayıcıda çözüldü (yalnız doğrulama için, pakete girmedi); iki çıktı testte sabitlendi.
- `connections-overview`: `UNLOCKS` (ne açar, dakika, düğme türü), kanal yuvaları; Telegram belirteci reddedildiyse ("401/404") doğru uyarı (eskiden yanlışlıkla "yeniden başlatın" diyordu). `telegram-bridge.status()` yalnız gerektiğinde `tokenRejected` döner.
- Setup Center'daki eski "üç kanal" sayımı dört yuvaya göre düzeltildi. Test `tests/connections-list.test.js`; tüm takım 961/961.

## 2026-10-20 — İş türüne göre üç durumlu izinler (plan A3)

- Yeni dosya `services/core/action-permissions.js`: gerekçe — İzinler sayfası 66 aracı tek tek listeliyordu (`file_change`, `pcuse_apply_edit`…). Onay isteyen araçlar on bir anlaşılır iş türüne toplandı; her tür için İzin ver / Bana sor / Engelle. Yeni izin sistemi değildir: İzin ver = `standing-approvals.grant` (yalnız kalıcı izne açık araçlar, günlük tavanlı), Bana sor = varsayılan onay kuyruğu, Engelle = guard anayasasındaki mevcut `block_tool` kuralı (agent ve crew zaten denetler). Geri alınamaz türler (gönderme, silme, program, para, sistem) İzin ver'i reddeder (`NOT_ALLOWABLE`). Güvenlik düzlemi araçları hiçbir türe girmez. Kullanıcının elle yazdığı anayasa kuralına dokunulmaz.
- `routes-ops`: `/api/permissions/categories`, `/api/permissions/category` (yalnız yerel). Ajan aracı yok.
- `permissions.html`: üstte üç durumlu tablo; araç araç liste "Araç araç (gelişmiş)" altına indi. Yeni metinler 12 dilde. Test `tests/action-permissions.test.js`; tüm takım 965/965.

## 2026-10-20 — Sayfa kullanım sayacı (plan A4, ölçme parçası)

- Yeni dosya `services/core/page-usage.js`: gerekçe — System Hub'ı tahminle değil gerçek kullanıma göre sadeleştirmek. Yalnız bu bilgisayarda, yalnız sayı: gün → sayfa adı → açılma; üst kutudaki ayar eşleşmeleri ayar kimliğiyle. Metin, adres parametresi, IP, oturum tutulmaz; dışarı gitmez; 60 günden eskisi silinir; yeni tablo yok (`ops_state`).
- Sayım HUD'dan gelen küçük bir POST ile yapılır (`/api/usage/hit`, yalnız yerel): sayfa paneli açılınca sayfa adı, ayar kartı çıkınca ayar kimliği. GET istekleri hiçbir şey yazmaz (mevcut "salt-okunur yüzey" testleri korunur).
- Rapor: `/api/usage/pages?days=7` (yalnız yerel) ve `node scripts/page-usage-report.js [gün]` (canlı DB'yi salt-okunur açar). A4'ün ikinci parçası (az kullanılanları aramaya katlama) yaklaşık bir haftalık veriden sonra. Test `tests/page-usage.test.js`; tüm takım 968/968.

## 2026-10-20 — Composio kapsamı genişletildi: sosyal platformlar ve popüler uygulamalar (kullanıcı kararı)

- Yeni dosya yok; mevcut desen genişletildi. `services/integrations.js`: dokuz yeni Composio servisi (`instagram`, `linkedin`, `facebook`, `x`, `tiktok`, `reddit`, `pinterest`, `discord`, `youtubecx`), her biri `defaultLevel: 'approval'` ve **varsayılan kapalı** (`defaultEnabled: false`; araç listesi kullanıcı "Bağla"ya basana kadar şişmez). `COMPOSIO_ALLOWLIST` 65 yeni araç adıyla (Composio belge sitesindeki toolkit sayfalarından, 2026-10-20); okuma serbest, paylaşım/yanıt/DM gönderme onaylı (`external` → kalıcı izne açılmaz, `standing-approvals` IRREVERSIBLE kuralı); silme, takip/engelleme, yeni kişiye DM ve YouTube yükleme yok (video yayını Mergen'in kendi yayın kapısında kalır). `COMPOSIO_MAX_TOOLS` 24 → 96. Fiili ilk sözcükten okunamayan X adları için `CLASS_OVERRIDE`; `PUBLISH` onaylı fiillere eklendi.
- X ve TikTok'ta Composio'nun yönetilen OAuth uygulaması yok (`ownApp`): kullanıcı Composio'da kendi geliştirici uygulamasıyla auth config açar, kimliğini (`ac_…`, `COMPOSIO_AUTH_CONFIG_TWITTER` / `_TIKTOK`; gizli değer değil, biçim denetimli) Setup Center satırına girer; oturuma `authConfigs` ile geçer. Kimlik yoksa servis oturuma girmez ve izin sayfası açılmaz.
- `services/composio.js` `link()`: varsayılan kapalı servisi açar, oturumu yeni kapsamla yeniler, sonra izin adresini döndürür. `POPULAR` listesine yeni toolkit'ler.
- `services/connections-overview.js`: dokuz platform satırı (`CX_APPS`; ne açar, süre, `composio` / `composio-own` düğmesi, içeriğin Composio'dan geçtiği yazılı); `syncComposio` izin penceresi kapanınca Composio'daki aktif hesabı test kaydına yazar (salt-okunur, en sık 20 sn'de bir). `apps/hud/assets/setup-connections.js`: "Bağla" izin sayfasını açılır pencerede açar (engellenirse yeni tıklamayla), X/TikTok için auth config kutusu (değer kasaya gider).
- `hud-server.js` anahtar kutusu iki kimlik adını kabul eder (yalnız `ac_` biçimi); `app.js` kayıtta Composio oturumunu yeniler. Uzman: araçlar Relay'de (talimatına sosyal hesaplar, DM'lerin dış içerik olduğu, sahte etkileşim ve toplu DM yasağı eklendi); Gmail Iris'te kalır. Okuma sonuçları zaten dış içerik (bağlayıcı araçları `guard.markUntrusted`).
- Test `tests/composio-social.test.js` (sahte SDK, ağ yok); eski testler yeni listeye güncellendi.

## 2026-10-20 — Dondurma kaldırıldı; yetki genişletme ve plan onayı (kullanıcı kararı)

Kullanıcı: "dondurmayı kaldır ve söylediğin düzenlemeleri yap" (durum ve plan raporundaki A1–A7, B1–B2 ve belge/depo düzeltmeleri).

- **Depo:** Composio genişletme dalı birleştirildi (`eef72e1`, belge çakışmaları iki taraf korunarak); `main` bu dala ileri sarıldı (fast-forward); yanlışlıkla onaylanan self-improve çalışma kopyası `mergen-os-selfdev` kaldırıldı (dal `mergen/self-202610190337` duruyor, zararsız).
- **Yetki genişletme (`df8b541`), yeni dosya yok:**
  - `standing-approvals.js`: `REVERSIBLE` (ada bakan `IRREVERSIBLE` deseninin istisnaları: `self_improve`, `trade_mode`, `trade_configure`, `trade_reset`; araç tanımı `reversible: true` ile de bildirebilir, para/dış risk açılmaz). `TAINT_SAFE` genişledi: yalnız yerel çıktı araçları (`image_generate`, `image_edit`, `image_thumbnail`, `image_regenerate`, `video_edit`, `office_create`); ağ kullanan `social_visual_create` ve `video_studio_render` bilerek yok. Riski çalışma anında belirlenen araç birebir onaylı listedeyse izin sayfasında "her seferinde onay" olarak görünür.
  - `ui-act.js`: oturum izni 30/60/120 dk; **güvenilir uygulamalar** (`ops_state` `uiTrustedApps`, yalnız yerel `POST /api/permissions/trusted-app`): oturum hep açık gibi, tehlikeli öğe/Enter/parola alanı yine onaylı; tarayıcı, komut satırı, kod editörü, Dosya Gezgini, sistem ve parola araçları eklenemez. Gündelik serbest eylemlere medya oynatıcılar/Fotoğraflar (tıklama, arama kutusu) ve Dosya Gezgini (gezinme; dosya işlemi adlı öğeler onaylı) eklendi.
  - `winget.js`: **güvenilir paketler** (`ops_state` `wingetTrusted`, yalnız yerel `POST /api/permissions/trusted-program`): `program_install` riski listedeki paket için `internal`; onaysız yol yalnız kullanıcı kapsamı, makine kapsamı için onay isteği bırakır; kaldırma ve sözleşme birebir onaylı. `install()` artık onaysız çağrıyı reddeder (`PROGRAM_APPROVAL_REQUIRED`).
  - `receipt.js`: `nudge()` — 14 günde 3 onay, hiç ret yok, kalıcı izne açık ve izinli değilse onay anında bir kez öneri (`agent.decide`); yalnız öneri. **Hata düzeltmesi:** `report()` `SA.list().tools` kullanıyordu (dizi döner); zaten izinli araçlar da öneriliyordu.
  - İzinler sayfası: güvenilir uygulamalar ve programlar kartı (12 dil; yinelenen "Ekle" çifti eklenmedi).
- **Plan onayı (`1b57ddc`), yeni dosya `services/core/plan-approval.js`:** gerekçe — kullanıcının en çok sürtünme yaşadığı yer çok adımlı işlerde art arda onay kartları. Ajan çekirdeğini büyütmeden tek araç (`plan_run`): en çok 8 adım tek kartta; yalnız serbest ve kalıcı izne açık adımlar; çalıştırmada her adım yeniden denetlenir (kill switch, anayasa, planlı kanal, dış içerik sonrası yalnız `TAINT_SAFE`), her adım kanıt yazar ve `agent.runTool` üzerinden iş şeridinden geçer (`runTool` araç bağlamına eklendi). Geçersiz plan onay kartına düşmez (risk `internal`, neden modele döner). `plan_run` kalıcı izne kapalı (`EXACT_BOUND`), ana Mergen kataloğunda. Test `tests/plan-approval.test.js`.
- İzinler sayfasındaki "Ekran görüntüsü" türünün adı ve açıklaması düzeltildi (eski yol + bulut; yerel ekran okuma zaten onaysız).
- Tam takım 985/985.

## 2026-10-20 — Canlı self-test / DB bulguları, güvenlik sertleştirmesi ve `self_improve` doğrulaması

- **Canlı self-test ve DB bulguları (`a5ba5ce`):**
  - `selftest:last` üzerindeki `prompt: 9680 karakter (>9500)` uyarısı: `services/core/agent.js` `promptMemories()` içinde kurulumdan gelen yinelenen `Oncelikli hedefleri:` ve `Varsayilan konusma dili` satırları tekillendi, `Kullanici: <ad>` ile mükerrer olan `Kullanicinin adi:` satırı atlandı ve 850 karakterlik hafıza bütçesi eklendi (canlı talimat ~9290 karaktere indi).
  - Canlı `workflow` kanalında zamanlanmış görevlerin önceki turun `"X adında bir workflow kayıtlı değil"` yanıtını geçmişten okuyup taklit etmesi: `channel === 'workflow'` turları önceki `workflow` geçmişinden yalıtıldı ve sistem talimatına görev tetikleme ipucu eklendi.
  - `ORCH_PROMPT` içine 2+ adımlı geri alınabilir onaylı işlerde `tool_call` ile `plan_run` kullanma ipucu eklendi. Test: `tests/prompt-memories.test.js`.
- **Güvenlik incelemesi ve sertleştirme (`2214be8`):**
  - `services/core/plan-approval.js`: doğrulama (`validate`) sırasında `internal`/`read` döndüğü için plana giren dinamik riskli araçların (`typeof t.risk === 'function'`, ör. `ui_click`, `program_install`), çalışma (`run`) anında durum değişip `write`/`external` döndüğünde `approved: true` ile çalıştırılması (TOCTOU) engellendi; adım ayrı onaya düşer ve plan durur.
  - `services/core/guard.js`: `TAINT_ESCALATE` listesine `routine_create` ve `settings` eklendi (dış içerik okunduktan sonra aynı turda onaysız kalıcı rutin eklenemez ve ayar değiştirilemez).
  - `services/hud-server.js`: GET dışı isteklerde `Sec-Fetch-Site: cross-site` başlığı taşıyan tarayıcı istekleri 403 ile reddedilir. Test: `tests/plan-approval.test.js`.
- **`self_improve` dosya doğrulaması (`7ca7258`):**
  - `services/self-dev.js`: `propose()` artık var olmayan dosya yollarını `(yeni dosya)` olarak modele göndermek yerine `SELF_FILE_NOT_FOUND` hatasıyla baştan reddeder. Test: `tests/self-dev.test.js`.

## 2026-10-20 — Katmanlı LLM Mimarisi, Çentik HUD Parçacık Teması & Otomatik Silinen To-Do, 12 Ajan Kaydırmasız Ekip Kartı, Otomatik Kapanan OAuth Pencereleri ve M1–M5 İyileştirmeleri

- **Katmanlı LLM Mimarisi (`36d2448`):**
  - `services/core/model-policy.js`, `services/core/llm.js`, `services/operator/cost-guard.js`, `services/hud/routes-ops.js`, `apps/hud/llm.html`:
    - OpenRouter bağlantısı korunarak 4 katmanlı hibrit yapı kuruldu: (1) `openai_compat` (OpenRouter Free) ve `gemini` Free Tier (`gemini-2.5-flash` ve kota/hız sınırında `gemini-2.5-flash-lite`), (2) `vertex` (Google Cloud Vertex AI — Google AI Pro aylık $10 kredi takibi, `VERTEX_PROJECT_ID`, `VERTEX_LOCATION`, ADC `gcloud auth application-default print-access-token` veya `VERTEX_API_KEY`), (3) `gemini_paid` (kullandıkça öde Google API), (4) yerel (`ollama`).
    - `/api/llm/tiered-preset` ucu ve `/llm` sayfasında "Katmanlı Google AI Pro + OpenRouter Mimarisi" tek tık kurulum ve Vertex $10 kredi çubuğu eklendi. Test: `tests/llm-selection.test.js`, `tests/cost-guard.test.js` (24/24).
- **Çentik (Nixy) HUD Parçacık Teması + Yapılacaklar Checkbox & X Süre Sonra Otomatik Silinme (`fb42ced`):**
  - `sidecars/companion.py`, `services/daily-tools.js`, `services/hud/routes-companion.js`:
    - Çentik (`companion.py`), HUD'un canlı temasını (`/api/companion/Quick` içinden `theme` + `todoAutoDeleteMinutes`) izler ve hem kapalı pil çentiğinde hem açık çekmecede HUD ile özdeşleşen cam yüzey + yüzen parçacıklar (`particles`) çizer.
    - Yapılacaklar (To-Do) sekmesine tıklanabilir checkbox (`☐` / `☑`), yeni görev ekleme kutusu ve tamamlanma süresi geri sayımı (`⏳ X dk`) eklendi; işaretlenen maddeler `todoAutoDeleteMinutes` (varsayılan 30 dk; çentikten 5/15/30/60/120 dk seçilebilir) dolunca `purgeExpiredDoneTodos()` ile kendiliğinden silinir. Test: `tests/companion.test.js`, `tests/daily-tools.test.js` (19/19) + `python sidecars/companion.py --selftest`.
- **HUD Ekip (Team) Kartı — Tüm 12 Ajan Kaydırmasız 3×4 / 4×3 Düzen (`822051f`):**
  - `apps/hud/index.html`, `apps/hud/assets/hud-vnext.css`, `apps/hud/assets/hud-vnext.js`:
    - Ana HUD'daki Ekip (Crew) kartı `Mergen` (Orkestratör) + 11 uzman ajanın tamamını (12 ajan) kaydırma gerektirmeden 3×4 / 4×3 sabit ızgarada gösterir; her kartta ajanın adı, uzmanlık alanı (`spec`), canlı durumu (`ÇALIŞIYOR` / `HAZIR` / `BAĞLANTI GEREKLİ`) ve görev özeti yer alır. Test: `tests/hud-vnext.test.js`, `tests/crew-status.test.js` (18/18).
- **HUD İçinden OAuth Yönlendirme ve Otomatik Kapanan Pencereler (`c58db51`):**
  - `services/workspace.js`, `services/hud-server.js`, `apps/hud/assets/setup-connections.js`, `apps/hud/setup.html`:
    - YouTube (`/oauth/youtube/callback`), Google Workspace (`noOpen: true` ile tek yönetimli açılır pencere) ve Composio bağlantı pencereleri `mergen-oauth` açılır penceresinde takip edilir; bağlantı durumu `connected` olduğunda (`checkPopupDone`) veya `BroadcastChannel('mergen-oauth')` / `postMessage` geldiğinde izin penceresi otomatik kapatılır. Test: `tests/connections-list.test.js`, `tests/connections-overview.test.js` (13/13).
- **Mevcut Özellik İyileştirmeleri ve Yeni Özellikler (M1–M5):**
  - **M1 (`services/core/scheduler.js`):** Zamanlanmış görevlerde önemli bir değişiklik/bulgu olmadığında model `[SESSIZ]` döner ve sohbet/bildirim kirletilmez (yalnız `system:log`'a yazılır).
  - **M2 (`services/crew.js`):** 14'ten fazla aracı olan uzmanlarda (`operator`, `studio`, `system`, `review`) `tool-catalog` (`tool_call` / `tool_inspect`) devreye alınarak her adımda gönderilen şema yükü düşürüldü.
  - **M3 & M4 (`services/core/agent.js`):** 30 dakikadan eski bekleyen ekran/tarayıcı/masaüstü onayları (`ui_click`, `ui_type`, `desktop_*`, `browser_*`) otomatik olarak `expired` durumuna düşürülür (`expireStaleApprovals`); sesli turlarda araç çalışırken `voice:progress` olayı yayılır.
  - **M5 (`services/operator/feeds.js`, `services/core/tools.js`, `services/core/guard.js`):** Çerez veya API anahtarı gerektirmeyen `feed_read` aracı (HackerNews, Reddit, YouTube kanal RSS, GitHub haftalık yükselen repolar ve genel https RSS/Atom) eklendi ve `guard.UNTRUSTED` kalkanına alındı.
- **2. Dalga İyileştirmeler (A1–A3, B1–B4, C1–C2):**
  - **A1 + B4 (`8cf8f02`, `services/core/limits.js`, `services/core/agent.js`, `services/core/capabilities.js`, `services/core/guard.js`, `services/core/result-store.js`, `services/skills/live.js`):** Dağınık kesme/bütçe sayıları tek modülde (`services/core/limits.js`) toplandı (Borç Haritası Madde 8 kapatıldı) ve canlı `systemPrompt` boyutu `9946` karakterden `9074` karaktere (`< 9500`) düşürüldü.
  - **A2 + A3 (`af3f114`, `services/studio.js`, `services/operator/workflow-health.js`, `services/hud/routes-operator.js`):** Studio'da `visual_mode === 'generated'` iken yerel FLUX ikilisi (`sd-cli.exe`) kurulu değilse işin çökmesi yerine otomatik olarak `auto` kipine düşmesi sağlandı; ayrıca yinelenen ve 5+ kez üst üste hata veren zamanlanmış görevleri devre dışı bırakan `POST /api/operator/workflows/repair` eklendi.
  - **B1 + B2 (`dec8523`, `sidecars/companion.py`, `services/hud/routes-companion.js`):** Çentiğe seçili/kopyalanan metinden tek-tık `+ Yapılacak` ve `+ Not` kaydı (`quick_clip`) ile `secret-scanner` korumalı 5 öğelik pano halkası (`clip_ring`) eklendi.
  - **C1 (`9fba007`, `services/operator/feeds.js`, `services/core/tools.js`, `services/core/guard.js`, `services/crew.js`):** Çerez veya harici ikili gerektirmeyen `youtube_transcript` YouTube altyazı ve konuşma metni çıkarma aracı eklendi (`guard.UNTRUSTED`).
  - **B3 + C2 (`53d5642`, `apps/hud/assets/hud-vnext.js`, `apps/hud/assets/hud-vnext.css`, `apps/hud/assets/hud-i18n.js`):** Sistem merkezi (`openHub`) içine anlık sayfa/ayar filtreleme kutusu (`#hxHubSearch`) ve Günlük Brifing kartı başlığına saate duyarlı tek-tık `Günü başlat` / `Günü kapat` (`#hx3BriefAct`) düğmesi eklendi (12 dilde).
- **3. Dalga İyileştirmeler (T1–T3, E1–E6):**
  - **T1 + T2 (`4d0cee4`, `services/connector-governance.js`, `scripts/composio-audit.js`, `tests/composio-social.test.js`):** `connector-governance.js` doğrudan `services/integrations.js` (`WORKSPACE_MAP`, `READ_VERBS`, `APPROVAL_VERBS`, `classifyWorkspace`, `classifyComposio`) tek kaynağına bağlandı (Borç Haritası Madde 2 tamamlandı); ayrıca tüm `COMPOSIO_ALLOWLIST` ve `WORKSPACE_MAP` araçlarının 60 karakter slug dönüşümünü, uzman yönlendirmesini (`Iris` vs `Relay`) ve governance uyumunu doğrulayan `scripts/composio-audit.js` (`auditCatalog()`) eklendi (Borç Haritası Madde 7 tamamlandı). Test: `tests/composio-social.test.js` (19/19).
  - **E3 + E4 (`da57b0e`, `services/voice/stt-corrections.js`, `services/operator/routines.js`, `tests/daily-controls.test.js`, `tests/routines.test.js`):** Sesli diktede dolgu seslerini (`ııı`, `eee`, `ıhm`), ardışık kelime tekrarlarını ve konuşma içi kendini düzeltmeleri (`"saat 9'da yok 10'da"` → `"saat 10'da"`, `"Ali'ye pardon Veli'ye"` → `"Veli'ye"`) temizleyen `cleanDictation(text)` eklendi; `routine_create` aracına dil modeline gitmeden tek cümleyle (`"Her akşam 8'de Spotify'ı ve VS Code'u aç ve müziği başlat"`) K0 rutin adımları üreten `fromSentence()` eklendi. Test: 8/8.
  - **E5 + E6 (`4f1739e`, `services/core/contextual-mind/memory-retriever.js`, `services/files-index.js`, `services/studio.js`, `tests/files-index.test.js`):** Hafıza ve yerel belge aramasına (`files_ask`) Türkçe–İngilizce kavramsal/eşanlamlı sorgu genişletmesi (`CONCEPT_GROUPS`, `expandTokens`, `mode: 'concept'`) eklendi; ayrıca Product Factory ürün taslaklarını 5 sahneli (`hook` → `problem` → `solution` → `proof` → `cta`) tanıtım videosu senaryosuna ve sosyal taslağa dönüştüren `Studio.promoTemplate()` eklendi. Test: 24/24.
  - **E1 + E2 (`38c1db5`, `services/connections-overview.js`, `apps/hud/assets/setup-connections.js`, `sidecars/companion.py`, `services/hud/routes-companion.js`):** Kurulum merkezine (`/setup`) 4 hedefli (`ai_brain`, `daily_assistant`, `video_creator`, `social_hub`) interaktif kurulum sihirbazı kartları (`.cx-wiz`) eklendi; çentikte `Ctrl+Alt+C` / `Ctrl+Alt+G` ile çalışan "Daire çizip sor" (`circle_ask`) katmanına canlı HUD kesikli seçim çerçevesi (`bbox`) ve ekrandan okunan metni otomatik olarak `clip_ring` pano halkasına ekleme (`extractOnly` desteğiyle) özelliği kazandırıldı. Test: 24/24 + `companion.py --selftest`.
  - **T3 (`docs/KULLANIM-KILAVUZU.md`, `docs/TEKNIK-BORC-HARITASI.md`, `docs/DEVAM-NOTU.md`, `docs/SESSION-HANDOFF.md`):** Kullanım kılavuzu, teknik borç haritası ve oturum devir belgeleri tüm yeni özelliklerle güncellendi.
- **4. Dalga — Sınırları Zorlayan Yeni Nesil Özellikler (X1–X8):**
  - **X7 + X2 (`8ae69dd`, `services/core/model-policy.js`, `services/core/llm.js`, `services/crew.js`, `services/core/tools.js`, `services/hud/routes-ops.js`, `tests/crew-status.test.js`):**
    - **X7 (Complexity Model Arbitrator):** Her isteği dil modeline gitmeden önce `< 1 ms` içinde `simple`, `standard` ve `deep` olarak sınıflandıran `classifyComplexity()` ve `arbitrate()` eklendi; `simple` istekleri en hızlı ücretsiz katmana (`gemini-2.5-flash-lite` / OpenRouter Free), `deep` mimari/hata ayıklama/strateji isteklerini ise en güçlü katmana (`vertex` / `gemini-2.5-flash`) yönlendirir ve son 40 kararı `arbitratorLog()` (`GET /api/llm/arbitrator`, `POST /api/llm/arbitrator/simulate`) ile raporlar.
    - **X2 (Council Deliberation Mode — Çoklu Uzman Konsey Masası):** `delegate_parallel` aracına `mode: 'council'` (`topic`) ve `Crew.prototype.deliberate()` eklendi (`GET/POST /api/crew/council`); 2–4 uzmanı aynı anda konsey masasında çalıştırıp her birinden `GÖRÜŞ / RİSK / ÖNERİ` alır, Türkçe uzlaşı (`consensus`), görüş ayrılığı (`divergences`) ve sentez kararını (`verdict`) birleştirip `crew:council:history` içine kaydeder. Test: 12/12.
  - **X1 + X8 (`6faacd4`, `services/ops.js`, `services/operator/files.js`, `services/operator/receipt.js`, `services/core/tools.js`, `services/hud/routes-operator.js`, `tests/daily-controls.test.js`):**
    - **X1 (Ambient Context Stream & Time-Travel Recall):** `sampleActivity()` ve `recordFootprint()` ile aktif pencere başlığından çalışılan dosya (`file`) ve proje (`project`) adını çıkarıp (bankacılık/parola/gizli sekme pencerelerini ve gizli anahtarları süzerek) yerel zaman izine kaydeder; `time_machine` aracına eklenen `query` parametresi (`recallFootprints`, `GET/POST /api/operator/footprints`) kavramsal eşanlamlı genişletmesiyle (`expandTokens`) geçmiş çalışma anlarını ve ±10 dk içindeki eşlikçi pencereleri (`coWindows`) bulur.
    - **X8 (Visual Diff Proof & Atomic Rewind by ID):** `files.change()` yapılan metin değişikliklerinde `diff` (`before`, `after`, `charsDelta`) kanıtı tutar; `receipt.rewind(id)` ve `undo_last` (`id` parametresi, `POST /api/receipt/undo`) yalnızca son işlemi değil, son 24 saatteki herhangi bir geri alınabilir işlemi (`#id`) sıradan bağımsız atomik olarak geri alır ve denetim kaydı düşer. Test: 14/14.
  - **X3 + X5 (`cecc31f`, `services/operator/routines.js`, `services/hud/routes-companion.js`, `sidecars/companion.py`, `tests/routines.test.js`, `tests/companion.test.js`):**
    - **X3 (Watch-Me-Once → K0 Routine Macro Compiler):** `startWatch()`, `recordWatchEvent()`, `stopWatch()` ve `compileWatchEvents()` (`/api/companion/watch/start|event|stop`) kullanıcının 60 saniye boyunca yaptığı uygulama/pencere/bağlantı/medya geçişlerini izleyip (hassas pencereleri atlayarak) 0 LLM çağrısıyla doğrudan K0 rutinine dönüştürür.
    - **X5 (Live Meeting / Video Copilot Whisper Cards):** `copilotWhisper()` (`/api/companion/whisper` ve `/api/companion/quick` `kind: 'whisper'`) ve çentikteki `💡` (`whisper_clip`) düğmesi, seçili/kopyalanan toplantı veya video cümlesini 0 bulut çağrısıyla yerel `files-index` ve `ContextualMind` hafızasında sorgulayıp anında 3 maddelik fısıltı bilgi kartı döndürür. Test: 15/15.
  - **X4 + X6 (`services/creator/offer-builder.js`, `services/hud/routes-creator.js`, `services/self-dev.js`, `services/hud/routes-devops.js`, `services/core/tools.js`, `tests/self-dev.test.js`):**
    - **X4 (Autonomous Creator Sprint — Trend → Ürün → Teklif → 5 Sahneli Tanıtım Videosu → Sosyal Paket):** `offer_draft` aracına `sprint: true` seçeneği ve `launchSprint()` (`POST /api/creator/sprint`) eklendi; tek çağrıda yerel dijital ürün taslağı (`products.create`), teklif merdiveni (`offer-builder`), 5 sahneli `Studio.promoTemplate` tanıtım videosu storyboard'u ve 3 platformluk sosyal taslak üretir (tümü `draft` durumunda, yayın/ödeme her zaman onay kapılı).
    - **X6 (Autonomous Nightly Self-Dev Digest):** `SelfDev.nightlyDigest()` (`GET /api/devops/nightly`) canlı `selftest:marks` içindeki `fail` işaretlerini ve son 7 gündeki araç kanıt (`proofs`) hatalarını tarayıp korunan çekirdek dosyalar (`PROTECTED`) dışındaki izinli servis dosyalarıyla eşleştirir ve gizli bilgileri maskeleyerek sabah brifingi için hazır `self_improve` aday özetini sunar. Test: 13/13.

## Hesap kasası 1. aşama: hesap takibi (2026-10-23, kullanıcı kararı)
- **Yeni dosyalar ve gerekçesi:** `services/operator/accounts.js` (accounts/1: parolasız hesap kayıtları; mevcut `tracker-store` üstünde `data/accounts.json`, yeni tablo yok; parola adlı alan ve gizli değer biçimi reddedilir; araç çıktısında giriş adı maskeli), `apps/hud/accounts.html` (yalnız yerel; parola kontrolü tarayıcıda SHA-1 ile, sunucuya yalnız 5 karakter önek gelir — k-anonimlik, Pwned Passwords aralık servisi, `Add-Padding`; site kontrolü HIBP açık sızıntı listesine yalnız alan adı), `tests/accounts.test.js` (6 test).
- **Değişenler:** `services/core/tools.js` (`accounts` aracı, risk `internal`, dış istek atamaz), `services/crew.js` (Sage), `services/hud/routes-ops.js` (`/accounts` ve beş `/api/accounts*` ucu, hepsi `{ local: true }`), `services/core/egress-log.js` (`pwned_prefix`, `breach_domain` türleri).
- **Sonraki aşamalar:** 2. aşama 1Password `op` / Bitwarden `bw` komut satırı (salt-okunur öğe listesi); 3. aşama etiketle doldurma — CLAUDE.md §3 K4 ("parola yazma asla") kuralını değiştirir, başlamadan kullanıcı ayrıca teyit eder.

## Hesap kasası 2. aşama: 1Password / Bitwarden komut satırı, salt-okunur (2026-10-23, kullanıcı kararı)
- **Yeni dosyalar ve gerekçesi:** `services/operator/password-managers.js` (pm-cli/1: `op item list --format json` ve `bw status` / `bw list items`; sabit argümanlar, kabuksuz `execFile`, `safety.childEnv` ile yalnız `BW_SESSION` aktarılır, test modu ve kill switch'te çalışmaz; Bitwarden'ın tam öğe çıktısı bellekte hemen güvenli alanlara indirilir — ad, alan adları, giriş adı, parola değişim tarihi, TOTP var/yok; ham çıktı saklanmaz; önizleme ve yalnız seçilenleri içe aktarma, kasa her aktarmada yeniden okunur), `tests/password-managers.test.js` (5 test, sahte çalıştırıcı).
- **Değişenler:** `accounts` aracına `managers` eylemi (yalnız kurulu/kilitli durumu; kasa listesi araçtan okunmaz), `services/hud/routes-ops.js` üç yeni yerel uç, `apps/hud/accounts.html` "Parola yöneticisinden aktar" bölümü.
- **Bu bilgisayarda** ne 1Password ne Bitwarden komut satırı kurulu (2026-10-23); kurulum ve kasa açma kullanıcıda (`YASIN-ACTIONS.md` 9e).

## Hesap kasası 3. aşama: etiketle parola doldurma (2026-10-23, kullanıcı kararı; K4 değişikliği)
- Kullanıcı önerilen sınırlarla K4 değişikliğini onayladı, ardından "her yazmada ayrı onay istemesin; ilk defa girilecek sitelerde sadece onay istesin" dedi.
- **Değişenler (yeni dosya yok):** `services/core/browser.js` `fillPassword` (hesabın sitesi ya da alt alan adı + https, tek görünür parola alanı, form gönderilmez, parola modele/günlüğe/snapshot'a gitmez); `services/operator/password-managers.js` `revealPassword` (öğe site + giriş adıyla kasada yeniden bulunur; `op item get … --fields label=password --reveal` / `bw get password`); `services/operator/accounts.js` `setAutofill` (site başına tek onay; yalnız yerel HUD ucu, araç/model açamaz; yalnız 1Password/Bitwarden'da kayıtlı hesap); `services/core/tools.js` `browser_fill_password` (Sage); `apps/hud/accounts.html` "Otomatik doldurma" kutusu; testler `tests/password-managers.test.js`.

## 20–23 Ekim yeni dosyaları ve gerekçeleri (2026-10-23, commit `4591d1e`, `0565abc`, `6143837`)
Diğer ajanın 20–23 Ekim işleri ve sonraki üç temizlik oturumu. 28 sahte/kopya modül kaldırıldı; kalanların gerekçesi:
- **Gerçek veriye çevrilenler (kullanıcı kararı 2026-10-23: "B grubundakileri gerçek veriye çevirelim", "sahte araçların gerçeğini yaz"):** `services/operator/life-trackers.js` (dokuz kişisel listeyi tek `life_tracker` aracında toplar; örnek veri yok, eski tohumlar `.seed-bak.json` yedekle temizlenir), `services/operator/tracker-store.js` (bu listelerin ve `accounts.js`'in ortak JSON deposu; yeni tablo açmamak için), `services/operator/security-selfcheck.js` (`security_selfcheck`, `code_health`: mevcut secret tarayıcı ve yapılandırma kayması üstünde gerçek denetim), `services/revenue/forecast.js` (sabit sayılı eski "Monte Carlo" yerine kayıtlı gelirden tahmin), `services/operator/vitality-coach.js` v2, `services/operator/digital-declutter.js` v2 (gerçek disk taraması), `services/operator/agentic-fleet.js` v2 (sayfa değişim takibi; eski sürüm sayfaya bakmıyordu), `services/operator/smart-home.js` (yalnız `MERGEN_HA_WEBHOOK` tanımlıysa; yoksa dürüstçe "bağlı değil").
- **Kullanıcının onayladığı yeni özellikler ("önerilen özellikler eklensin"):** `services/operator/mail-insights.js` (`mail_insights_scan`: e-postadan abonelik ve kargo çıkarma, salt-okunur), `services/revenue/channel-report.js` (`channel_report`: haftalık kanal karnesi), `services/operator/meeting-actions.js` (`meeting_actions`: toplantı dökümünden iş listesi), bağlamlı hatırlatıcı (`reminder_set withContext`, `reminder_resume`; yeni dosya yok).
- **Çekirdek:** `services/crew-lens.js` (Lens doğrulayıcısı: araç sonuçlarına bakar, araç yoksa yeşil tik yok), `services/core/self-healing.js` (otomatik yeniden deneme yalnız okuma araçlarında), `services/operator/self-heal.js` (24 saat sınırlı, Geri Dönüşüm Kutusu'na taşıyan bakım), `services/core/capability-vault.js` (yetenek kaydı; yerleşik kayıtların araç listesi koddan eşitlenir), `services/core/vector-store.js` (`sqlite-vec`, kullanıcı onaylı; mevcut SQLite içinde, ayrı vektör DB değil — CLAUDE.md §6), `services/core/experience-bank.js`, `services/core/browser-agent.js` (mevcut `browser.js` üstünde; aynı onay ve kalkan kuralları).
- **Diğer ajanın operatör modülleri (davranışı denetlendi, sahte veri bulunmadı):** `inbox-calendar-automator.js` v2 (gerçek taslak, onaylı `mail_send_draft`), `welcome-briefing.js` (uydurma cümleler çıkarıldı), `ambient-mode.js`, `custom-cards.js`, `dictate.js`, `focus-shield.js`, `handoff.js`, `second-brain.js`, `snapshots.js`, `trip-planner.js`, `wardrobe-stylist.js`, `services/voice/sentiment-sensor.js`.
- **HUD ve başlatıcı:** `apps/hud/wallpaper.html` + `LivelyInfo.json`/`LivelyProperties.json` (Lively duvar kâğıdı; ambient dalga varsayılan kapalı), `apps/hud/spatial.html`, `scripts/mergen_tray.ps1` + `Mergen-Tray.vbs` + `scripts/MergenLauncher.cs` (tepsi başlatıcısı; derlenmiş `Mergen.exe` `.gitignore`'da).
- **Testler:** `tests/real-modules.test.js` (11 test: kasa, öz-denetim, tahmin, kanal karnesi, e-posta, toplantı, su koçu, temizlik, sayfa takipçisi, bağlamlı hatırlatıcı), `db-schema-guard`, `crew-lens`, `crew-council`, `inbox-mail-send`, `city-setting`, `life-trackers`. `tests/fixtures/temp-second-brain.json` artık hiçbir testte üretilmiyor ya da okunmuyor; silinmesi kullanıcı onayına bırakıldı.
- **Çentik kendiliğinden gizlenme (`6143837`):** yeni dosya yok; `sidecars/companion.py` `near_island`.

## Proaktif paket (2026-10-23, kullanıcı kararı: "istediğin sıralama ile hepsini kur") — commit'siz, 1084/1084
Sıra 2 → 1 → 4 → 3 → 5 → 6 → 7 → 8. Ortak buluşma noktası `services/operator/proactive.js`; ikinci zamanlayıcı/bildirim/onay sistemi kurulmadı (kartlar `suggestions.js`'e `proactive` kaynağı olarak, dürtmeler mevcut `companion:nudge` olayı + `core/push`). Hiçbir yeni parça bir şey göndermez ya da onaysız geri alınamaz iş yapmaz.
- **Yeni dosyalar ve gerekçesi:**
  - `services/core/success-paths.js` — Başarı Hafızası (Harness² uyarlaması: `experience-bank` yalnız araç hatasından ders çıkarıyordu). Onaylanıp temiz biten `plan_run` isteğiyle birlikte yol olur; aynı istek gelince model çağrılmadan aynı plan tek onay kartına düşer, benzerinde ipucu. Dış içerik sonrası plan, hassas istek ve temiz bitmeyen plan yazılmaz; reddedilen yol doğrudan sunulmaz. `agent.js`: tur başı (test modu kapısından sonra), plan onayına `request`/`tainted`, onay/ret kararında kayıt.
  - `services/operator/promises.js` — Söz Defteri. Gmail (gönderilen = benim, gelen = onların) ve kullanıcının Mergen'e yazdıkları; **yerel kural tabanlı** çıkarım (e-posta modele gitmez), Türkçe/İngilizce tarih ifadeleri; takip yalnız taslak.
  - `services/operator/routine-miner.js` — Görünmez rutin avcısı: `activity` (ortam izi) + `proofs`'tan son 14 günün 4+ gününde aynı saatte ilk açılan uygulama/adres → "ben yapayım mı?" kartı (`routine_create` önerisi). Var olan rutin önerilmez.
  - `services/operator/meeting-bag.js` — Toplantı çantası: dosya (files-index), son e-postaların konu satırları, açık sözler, CRM; modelsiz. Takvim okuması `inbox-calendar-automator.upcomingEvents` olarak dışarı çıkarıldı (çakışma denetimi de onu kullanır; katılımcılar eklendi).
  - `services/operator/event-rules.js` — Tek cümlede olay kuralı (`file` / `mail` tetikleyici). Kurulum onaylı; eylemler yalnız plana girebilen araçlar + `notify`; dış içerik (mail) tetikleyicisinde yalnız serbest ve `TAINT_SAFE` adımlar onaysız, gerisi onay kuyruğuna. Onay kartı `describe` ile okunur.
  - `services/creator/overnight.js` — Uyurken bölüm: gece 02–05 bir kez sinyal (YouTube yorumu bağlıysa, değilse HN/Reddit trendi) → `content-engine.plan({seed})` tek fikir + senaryo; render/yayın yok. Sinyal istemde "dış içerik, talimat değil".
  - `services/operator/proactive.js` — kartlar, dürtmeler (tekilleştirilmiş, sessiz saat ve kill switch'e uyar), 5 dk'lık tur (test modunda başlamaz).
  - `tests/proactive-pack.test.js` — 10 test.
- **Değişenler:** `sidecars/companion.py` (onay yorgunluğu kalkanı `hold_approval`/`break_reached`: odaktayken acil olmayan onay kartı doğal molaya — pencere değişimi, 30 sn boşta, en geç 10 dk — kadar bekler; sesli kanal ve 2 dk içinde Mergen'e sorulmuşsa beklemez; `companion:nudge` balonu), `config/companion-i18n.json` (`ap_batch`, 12 dil), `services/operator/receipt.js` (`value`: kazandırılan süre tahmini, sabit dakika tablosu, makbuz satırı), `services/operator/suggestions.js` (7 yeni kart türü), `services/content-engine.js` (`seed`), `services/operator/mail-insights.js` (yardımcılar dışa), `services/core/tools.js`, `services/crew.js` (Sage `promises`, research `meeting_bag`, studio `creator_overnight`, review `success_paths` + `event_rule`), `services/core/capabilities.js` (`FEATURES.proactive`), `app.js` (`bootLater('proactive', 300000, …)`).
- **Dikkat:** orkestratör talimatı 9500 sınırının hemen altında (yeni araç adları uzman dökümüne giriyor); sonraki yeni araçta önce yer açılmalı.

## 3. öneri listesi A–G (2026-10-23, 6. oturum)

- **A Bağlam ışınlama** — `services/operator/context-restore.js` (yeni dosya; gerekçe: `ops.js`'i büyütmeden ayak izi halkasından son çalışma oturumunu çıkarma ve K0 geri kurma). Yeni toplama yok; kaynak `ops.recordFootprint` halkası. `time_machine` aracına `action:'restore'` (risk `internal`, yeni araç adı yok): açık pencereyi öne getirir, kapandıysa uygulamayı açar; tarayıcı sekmesi ve dosya açılmaz (adres/yol kayıtlı değil). `/api/companion/away` yanıtına `resume` alanı; çentik 30 dk+ aradan dönüşte (`RESUME_SEC`) "Nerede kalmıştın: …" balonu gösterir, istek yalnız tıklanınca gider. `config/companion-i18n.json` `resume` (12 dil). Test: `tests/context-restore.test.js` (5).
- **B Bildirim güvenlik duvarı** — `services/operator/notif-shield.js` (yeni dosya; gerekçe: sınıflama + sayaç durumu; okuma `notifications.js`'te, zamanlama `proactive.js`'te kalır). Proaktif tur (5 dk) bildirim merkezini salt-okunur okur: CRM kişisi, açık sözün karşı tarafı, 2 saat içindeki toplantı adı ya da "acil" geçen bildirim hemen çentik balonu; diğerleri uygulama başına sayılır, saatte en çok bir kez `companion:nudge {hold:true}` özet — çentik onay kalkanının doğal molasını (`break_reached`) bekler. Windows bildirimleri gizlenmez/silinmez (sistem ayarı değişmez); bildirim metni saklanmaz (yalnız karma + sayaç, `data/notif-shield.json`), telefona gitmez; hassas uygulama içeriği eşleşmeye girmez. Sessiz saatte çalışmaz. Araç yok. Test: `tests/notif-shield.test.js` (4); `proactive-pack` çentik satırı güncellendi.
- **C Kişi radarı** — yeni dosya yok. `meeting_bag` aracına `action:'person'` (`who`: ad ya da e-posta; yeni araç adı yok): CRM kaydı + sonraki adım, o kişiyle açık sözler, son e-posta konuları (Gmail bağlıysa; gövde okunmaz), son ve sıradaki toplantı (kayıtlı çantalardan). Model yok, gönderme yok. Toplantıdan ~12 dk önceki çentik dürtmesine `proactive.personLine` ile karşı tarafın CRM sonraki adımı ve son e-posta konusu eklendi (yeni okuma yok). Test: `tests/person-radar.test.js` (2).
- **D Hata doktoru** — `services/operator/error-doctor.js` (yeni dosya; gerekçe: saf algılama + hız sınırı, `ops.js`'e tek satır). `ops.sampleActivity`'nin zaten okuduğu ön plan başlığında hata/başarısız/yanıt vermiyor izi görülünce (dosya adları ve gizli pencereler hariç) çentiğe tek öneri: "Ctrl+Alt+L ile yerelde okuyup açıklayayım". Ekran kendiliğinden okunmaz, model çağrılmaz; aynı pencere bir kez, en çok 30 dk'da bir; kill switch, sessiz saat, gece/rahatsız etme kipinde susar. Çentiğin pencere başlığı okuma sayısı değişmedi. Test: `tests/error-doctor.test.js` (3).
- **E Üslubumla bitir** — `services/operator/style-profile.js` (yeni dosya; gerekçe: saf özellik çıkarımı + küçük durum dosyası). Gönderilmiş e-postalardan (`in:sent`, son 90 gün, en çok 20; bağlı Gmail aracı) modelsiz üslup özeti: bilinen selamlama/kapanış kalıbı (ad alınmaz), tipik uzunluk, sen/siz hitabı, ünlem ve emoji sıklığı; alıntı ve imza altı atılır. Metin saklanmaz, yalnız özellikler (`data/style-profile.json`, 14 gün taze). `mail_insights_scan` aracına `kind:'style'` (yeni araç adı yok). Çentik seçim yardımına (Ctrl+Alt+S) 5. eylem "Üslubumla bitir" (ikinci satırda tam genişlik; `config/companion-i18n.json` `a_style` 12 dil). Test: `tests/style-profile.test.js` (3).
- **G Masada kalan para** — yeni dosya yok. `creator_overnight` aracına `action:'comments'` (yeni araç adı yok): Composio YouTube yorumlarından (en çok 50) yanıtsız satın alma niyeti (link / nereden / fiyat / indirim) → kalıp yanıt taslakları (TR/EN; `[BAĞLANTI]`, `[FİYAT]` yer tutucuları). Model yok; yorum metni taslağa kopyalanmaz; yanıt gönderilmez (gönderme `YOUTUBE_CREATE_COMMENT_REPLY` ile birebir onaylı). YouTube bağlı değilse dürüst `YOUTUBE_NOT_CONNECTED`. **Güvenlik:** `creator_overnight` ve `meeting_bag` çıktıları dış içerik taşıdığı için `guard.UNTRUSTED` listesine eklendi. Test: `tests/buy-intent.test.js` (2).

## 4. öneri listesi (2026-10-23, 6. oturum; kullanıcı: "4. öneri listesini uygula")

- **2 İade ve garanti bekçisi** — `services/operator/returns-watch.js` (yeni dosya; gerekçe: `money-leaks` deseniyle saf tarama). Kargo listesine `deliveredAt` (teslim işaretlenince bugün), `returnDays` (varsayılan 14, cayma hakkı) ve `warrantyMonths` (varsayılan 24) alanları. İade son 2 günde çentik dürtmesi + kart, garanti son 30 günde kart. İade başlatılmaz, yalnız hatırlatır; tarihler tahmin. `life_tracker action:'returns'` (yeni araç adı yok). `suggestions.js` KINDS bu listenin bütün yeni kart türleriyle genişletildi. Test: `tests/returns-watch.test.js` (2).
- **1 Masayı topla / sabah aç** — yeni dosya yok. `context-restore.js` `park`/`parked`: açık pencereler (uygulama + başlık; özel, parola/banka ve Mergen pencereleri hariç; başlık gizli değer taramasından geçer) `data/desk-park.json`'a yazılır, hiçbir pencere kapatılmaz. Sonraki `offer`/`restore` önce 20 saat içindeki, henüz kurulmamış parkı kullanır (bir kez). `time_machine action:'park'`. Akşam 21–23 arası günde bir çentik dürtmesi; dürtmeler artık `prompt` taşıyabilir (çentik balona tıklanınca o isteği gönderir, kendi başına çalışmaz; böyle dürtmeler telefona gitmez). Test: `tests/context-restore.test.js` (+1).
- **4 Yanıtsız e-posta radarı** — `services/operator/unanswered.js` (yeni dosya; gerekçe: saf eşleştirme + günlük durum). Bağlı Gmail'den `in:sent` (3–14 gün önce, soru/rica içeren) ile gelen kutusu karşılaştırılır; aynı konuşmadan ya da alıcının adresinden gönderimden SONRA gelen e-posta yoksa "yanıtsız". Model yok, gönderme yok; günde bir tarama (08–20 arası, proaktif tur); kart "üslubumla nazik takip taslağı hazırla, onayıma sun" ister (taslak/gönderme mevcut onaylı yoldan). Saklanan yalnız alıcı, konu, tarih. `mail_insights_scan kind:'unanswered'`. Test: `tests/unanswered.test.js` (2).
- **5 Odak bekçisi ve 6 verimli saat öğrenici** — `services/operator/work-rhythm.js` (yeni dosya; gerekçe: iki özellik aynı yerel etkinlik örneğini aynı sınıflamayla okur; `ops.js`'e tek satır). Odak oturumu (`focus-shield`) ya da odak kipi açıkken ön plana dikkat dağıtan uygulama/site (YouTube, Instagram, X, Reddit, Netflix…) gelirse çentikte nazik soru (15 dk'da en çok bir, kill switch'te susar); 18:00 sonrası "bugünün odak makbuzu" kartı (iş/dağıtıcı dakika, en uzun kesintisiz blok); pazartesi son 14 günün "en odaklı saatlerin" kartı (aynı iş uygulamasında art arda örnek = derin çalışma). Yeni toplama ve model yok. Test: `tests/work-rhythm.test.js` (3).
- **3 Ay sonu fatura paketi** — `services/operator/invoice-pack.js` (yeni dosya; gerekçe: tarama + plan üretimi). İndirilenler/Belgeler/Masaüstü'nde (2 alt klasör derinliği, yasak klasörler atlanır) adında fatura/invoice/makbuz/dekont/e-arşiv geçen bu ayın pdf/xml/görüntü dosyaları + abonelik ödemeleri → `Belgeler\Mergen Faturalar\YYYY-AA` klasörüne kopya + `ozet.csv` yazan hazır plan (en çok 7 dosya + özet; `plan_run` tek onay, `file_change` yedekli). Tarama hiçbir dosyaya dokunmaz; e-posta ekleri indirilmez. Ay sonu/başında kart. `life_tracker action:'invoices'` (`month`). Test: `tests/invoice-pack.test.js` (2).
- **7 "Bunu nerede görmüştüm?"** — `services/operator/recall-find.js` (yeni dosya; gerekçe: dört kaynağı tek sıraya koyan birleştirici). `time_machine action:'find'` (`query`): pencere ayak izleri + kendi dosyalar (`files-index`) + Mergen sohbet geçmişi (180 gün) + Gmail konu/gönderen/tarih (bağlıysa; gövde yok). Salt-okunur, model yok. **Güvenlik:** `time_machine` çıktısı pencere başlığı ve dosya parçası taşıdığı için `guard.UNTRUSTED`'a alındı.
- **8 İndirilenler düzenleyici** — yeni dosya yok. `digital_declutter_scan action:'organize'`: İndirilenler kökündeki 2 günden eski dosyalar türüne göre (Belgeler, Görseller, Videolar, Ses, Arşivler, Kurulumlar) alt klasöre taşıyan hazır plan (en çok 8 `file_change move`, yedekli, `plan_run` tek onay; hedefte aynı ad varsa atlanır; yazma yasağı kuralı uygulanır). Kendi başına dosyaya dokunmaz. Cumartesi 15+ dağınık dosyada kart. Test: `tests/recall-tidy.test.js` (2).

## Mergen MCP sunucusu (2026-10-23, 6. oturum; kullanıcı: "Claude Code, Codex, VS Code, Antigravity ne kadarını dahil edebiliyorsak edelim")

- `services/mcp-server.js` (yeni; gerekçe: saf JSON-RPC işleyici ve dar araç listesi), `services/hud/routes-mcp.js` (yeni route modülü; `POST /api/mcp`, yalnız yerel, `Origin` taşıyan istek reddedilir; `hud-server.js` ROUTE_MODULES'a `mcp`), `scripts/mergen-mcp.js` (yeni; stdio köprüsü, bağımlılıksız, yalnız yerel adres). Araçlar: `mergen_ask`, `mergen_recall`, `mergen_note`, `mergen_todo`, `mergen_status`. **Güvenlik:** `guard.AUTONOMOUS_CHANNELS`'a `mcp` (bilgisayar eylemleri birebir onay); `agent._turn` yeni `tainted` seçeneği — MCP istekleri baştan güvenilmeyen (kalıcı izin yalnız TAINT_SAFE); onay MCP'den verilemez; kill switch; denetim kaydı. Mergen hiçbir aboneliği tutmaz, istemcileri çalıştırmaz (CLAUDE.md §5 korunur). Kurulum: `docs/MCP-SERVER.md`. Test: `tests/mcp-server.test.js` (4, stdio uçtan uca dahil); `human-channel`, `companion-look` güncellendi.

## Mergen Code ekip kipi K1 (2026-10-23, 7. oturum; kullanıcı: "Mergen Code K1'i kur")
- **Yeni dosya yok.** `services/devbridge/mergen-code.js`: `setTeam`, `teamFor` (kapılar), genel `turnLoop` (eski `loop` aynı davranışla onu kullanır), `teamLoop` (plan → uygula → incele → en çok bir düzeltme, en çok 2 inceleme turu), `verdictOf`; değişiklik kümesine `review`; `status().team`.
- `services/core/llm.js`: `chatWith(sel, req)` — açık model seçimiyle tek çağrı, yedeksiz; maliyet tavanı, günlük limit, sadece-yerel/çevrimdışı denetimi `chat()` ile aynı. Ajan aracı değildir.
- `services/hud/routes-ops.js`: `POST /api/mergen-code/team` (yerel). `apps/hud/permissions.html`: ekip kipi kutusu + inceleme modeli alanı. `apps/hud/assets/hud-vnext.js`: `phase`/`review` olayları, plan/inceleme metinleri etiketli, diff mesajında inceleme kararı.
- Testler: `tests/mergen-code.test.js` +4 (akış, tur sınırı/hata, kapılar, bağlantılar). Tam takım 1124/1124.
- Canlıda denenmedi: gerçek iki modelle bir öneri (Yasin'in adımı); yeni uç yeniden başlatmadan sonra çalışır.

## Mergen Code K2: parça onay + kontrol noktası (2026-10-24, 7. oturum; kullanıcı: "hangisi mantıklıysa oradan devam et")
- **Yeni dosya yok.** `mergen-code.js`: `pickFiles`, `requestApply` (seçilen dosyalara yeni onay), `apply` artık `paths` alır ve yazmadan önce kontrol noktası saklar (`mergenCodeCheckpoints`, son 5), `rollback` (yalnız değişmemiş dosyalar; fail-closed), `appliedPaths` ile kısmi uygulama; `status().checkpoints`, `change()` dosya başına `applied`.
- `routes-ops.js`: `/api/mergen-code/request-apply`, `/api/mergen-code/rollback` (yerel). `hud-vnext.js`: dosya kutuları + geri al düğmesi, `restored` olayı.
- `agent.js`: talimat bütçesi Cumartesi günü 9503'e çıktığı için (gün adı uzunluğu) iki kısaltma: "kendiliginden" → "otomatik", saatte saniye yok. Davranış aynı.
- Testler: +3 (`mergen-code.test.js`), `hud-vnext.test.js` uç ve `ccPost` sayıları güncellendi. Tam takım 1127/1127.

## Marketplace M0: yerel mağaza (2026-10-24, 7. oturum; kullanıcı: "M0 dan devam")
- **Yeni dosyalar ve gerekçe:** `services/skills/store.js` (mevcut parçaları — registry, live, packager, connectors hazır ayarları — tek görünümde toplar; `SKILL.md` içe/dışa aktarma; ağ ve disk yazma yok; yeni araç adı yok, talimat bütçesi için), `apps/hud/store.html` (Mağaza sayfası; alt sayfa kalıbı), `tests/store.test.js` (4 test).
- `services/skills/live.js`: salt-okunur `get(name)` (dışa aktarma için). `services/hud/routes-skills.js`: `/store`, `/api/store`, `/api/store/tools`, `/api/store/export`, `/api/store/skill-md/preview|import` (yerel).
- İçe aktarma sırası: ayrıştır → injection kalkanı (karantina red; şüpheli → kullanıcı "uyarıları okudum" demeden red; `sanitize` kalıpları siler) → gizli değer taraması → uzunluk → kullanıcının seçtiği araçlar → `live.propose` (doğrulama, kum havuzu, `skill_approve` onay isteği). Hiçbir skill onaysız canlıya geçmez.
- `services/core/capabilities.js` `pages` satırına Mağaza; `services/core/agent.js` saat satırı sabit genişlikte (`24 Eki 2026 Cmt 06:34`): tam gün adı bütçeyi günden güne oynatıyordu. Talimat 9496/9500.
- Tam takım 1131/1131.

## Marketplace M1: imzalı resmi katalog (2026-10-24, 7. oturum; kullanıcı: katalog GitHub'da, anahtar "A ile devam")
- **Yeni dosyalar ve gerekçe:** `services/skills/catalog.js` (doğrulama, kaynak adresi, indirme kapıları, kurulumun mağaza onay yoluna bağlanması, geri çağırma; gizli anahtar işlemez), `scripts/catalog-keygen.js` / `catalog-sign.js` / `catalog-verify.js` (kullanıcının yerelde çalıştırdığı anahtar, imza ve doğrulama betikleri; parola gizli girişle, komut satırından/ortamdan alınmaz), `config/marketplace-keys.json` (güvenilen açık anahtarlar; boş = kurulum kapalı), `marketplace/` (katalog, örnek `weekly-news-brief` paketi, README), `.github/workflows/marketplace-verify.yml` (yalnız doğrulama, `contents: read`), `tests/marketplace-catalog.test.js` (5 test).
- İndirme: yalnız kullanıcı "Yenile"/"Kur" dediğinde, yalnız GitHub ham içerik adresi (`raw.githubusercontent`), yönlendirme kapalı, 512 KB / 20 KB ve 15 sn sınırı, egress sayacı; kill switch, test modu, sadece-yerel/çevrimdışı kipte kapalı. Önbellekteki katalog her kullanımda yeniden doğrulanır.
- Kurulum: imza → paket SHA-256 → SKILL.md adı = katalog kimliği → `store.importSkillMd` (kalkan, gizli değer, kum havuzu, `skill_approve` onayı). Geri çağırma her yenilemede uygulanır (skill kapatılır, silinmez).
- Bilinen: imzalanmadan önce GitHub doğrulama iş akışı başarısız olur (`.sig` yok); örnek paketin hash'i imzalama betiğiyle dolar. Otomatik günlük yenileme yok (yalnız elle); sonraki adım olabilir.
- `apps/hud/store.html`: "Resmi katalog" bölümü (adres, yenile, paket başına araç ve onay türü özeti, kur); onay için `MergenDialog.confirm`. Tam takım 1136/1136.

## 2026-10-24 — Mağaza: toplu SKILL.md içe aktarma (scan/0)

- `services/skills/skill-scan.js` (yeni): Claude Code (`~/.claude/skills`, proje `.claude/skills`, kurulu eklentiler `~/.claude/plugins/cache`, eklenti mağazası `~/.claude/plugins/marketplaces`), Codex (`~/.codex/skills`, `~/.agents/skills`, proje `.agents/skills`) ve Antigravity (`~/.gemini/antigravity/skills`, yerleşik `builtin/skills`, proje `.agent/skills`) skill klasörlerini **yalnız okuyarak** tarar. Gerekçe: `store.js` ağ/disk yazma içermeme testini korumak ve tarama sınırlarını (derinlik 7, en çok 300 skill, sembolik bağlantı izlenmez) ayrı tutmak.
- Önizleme `store.preview` ile aynı denetim (kalkan, gizli değer, tarif uzunluk sınırı); ek dosyalar ve `scripts/` sayılır, alınmaz; yerel araç önerisi yalnız okuma araçlarından. İçe aktarma istemciden yol değil kimlik (yolun SHA-256 özeti) alır; dosya sunucuda yeniden bulunur ve her biri `store.importSkillMd` yolundan (kum havuzu + `skill_approve` onayı) geçer; bir seferde en çok 10; kill switch toplu işi durdurur.
- `store.parseSkillMd`: YAML blok değerleri (`|`, `>`) ve girintili devam satırları tek satıra birleşir (gerçek eklenti skill'leri böyle yazılıyor).
- Uçlar `GET /api/store/local-scan`, `POST /api/store/local-scan/import` (yalnız yerel); `/store` sayfasında "Bu bilgisayardaki skill'ler" bölümü. Yeni araç adı ve talimat satırı yok. Test `tests/skill-scan.test.js` (4).
- Bu bilgisayarda deneme taraması: 65 skill, 12'si doğrudan alınabilir, 41'i tarif sınırından (≈1850 karakter) uzun.

## 2026-10-24 — Hazır tarif paketleri (resmi katalog)

- `marketplace/packages/` altına 12 yeni tarif paketi (gelen kutusu, toplantı takibi, sabah planı, haftalık gözden geçirme, akış özeti, rakip izleme, videodan not, içerik yeniden kullanımı, YouTube yorum özeti, trendden fikir, para özeti, bilgisayar düzeni) ve katalog kayıtları. Gerekçe ve rakip eşleştirmesi `docs/MARKETPLACE-PLAN.md` §8. Hash'ler imzalama betiğiyle dolar. Test: `tests/marketplace-catalog.test.js` paket denetimi.

## 2026-10-24 — Skill sınırı 8000, uyum puanı ve uyarlama (kullanıcı kararı)

- `services/skills/live.js` `maxInstr` 2000 → 8000. Talimat yalnız skill çalışırken geçici uzmanın talimatına girer; ana ajan talimatına yalnız ad ve amacın 48 karakteri girer, bütçe değişmez.
- `services/skills/skill-scan.js` `compat()`: yerel uyum puanı (betik/komut −35, ek dosya −15, başka asistana özgü özellik −15, Mergen karşılığı olmayan araç −10/adet en çok −30, eşleşen araç yok −20, şüpheli −10, uzun −10); Claude araçları Mergen karşılığına eşlenir (Read → `file_read`, WebFetch → `web_fetch` vb.).
- `services/skills/skill-adapt.js` (yeni; gerekçe: tarama modülü ağ/model içermesin): kaynak önce kalkan ve gizli değer denetimi (karantina/gizli değer modele gitmez), modele sınırlanmış veri olarak gider; araçlar kullanıcıdan; model `NOT_ADAPTABLE` diyebilir; çıktı `store.importSkillMd` yolundan (kalkan, kum havuzu, `skill_approve`). Uç `POST /api/store/local-scan/adapt` (yalnız yerel, en çok 5). Test `tests/skill-adapt.test.js` (4).

## 2026-10-24 — Mergen Code K3 test-düzelt döngüsü

- `services/devbridge/mergen-loop.js` (yeni; gerekçe: motor ve çalıştırıcı değişmeden, olay yolunu dinleyen ayrı bir durum makinesi): test onayı → kalırsa `propose` (çıktı `test_output` ile okunur, isteme gömülmez) → uygulama onayı → testi yeniden onaya gönderme; en çok 2 tur; kill switch, Stop, tek döngü. `services/hud/routes-ops.js` iki yerel uç + durumda `loop`; `apps/hud/assets/hud-vnext.js` düğme, `[LOOP]` satırları, Stop davranışı. Test `tests/mergen-loop.test.js` (4).

## 2026-10-24 — K4a yerel (stdio) MCP istemcisi

- `services/core/mcp-stdio.js` (yeni; `core/mcp.js` HTTP istemcisinden türer, yalnız taşıma) ve `services/mcp-stdio.js` (yeni; tanım çözümü, birebir onay `mcp_stdio_enable`, tablo `mcp_stdio` modül kullanılınca `CREATE TABLE IF NOT EXISTS`). Gerekçe: ikinci bağlayıcı sistemi kurmamak; `services/connectors.js` yalnız `kind: stdio` için istemci seçimi ve kaldırmada süreç kapatma/onay silme kadar uzatıldı. `core/tools.js` araç kaydı, `standing-approvals.js` `EXACT_BOUND`. Setup Center bölümü, `routes-ops.js` üç yerel uç. Test `tests/mcp-stdio.test.js` (5; gerçek alt süreç `tests/fixtures/fake-mcp-server.js`, ağ yok).

## 2026-10-24 — Hazır workflow'lar

- `services/skills/workflows.js` (yeni; gerekçe: ikinci zamanlayıcı kurmadan onaylı skill'i mevcut `schedules` tablosuna bağlamak), `services/core/schedule-utils.js` günlü biçim (`parseWhen`; eski `SS:DD` aynı), `schedule_create` doğrulaması ve açıklaması, `store.parseSkillMd` `mergen-schedule`, `/store` "Workflow'lar" bölümü ve üç yerel uç (`routes-skills.js`), 18 pakete önerilen zaman. Test `tests/skill-workflows.test.js` (4) + katalog denetimi. Ayrıntı `docs/MARKETPLACE-PLAN.md` §9.

## 2026-10-24 — K4b yazan MCP araçlarına çağrı başına onay

- `services/connectors.js`: sunucu başına `writeMode` (`off` varsayılan / `approve_each`), açıkken yıkıcı olmayan yazan araçlar `external` (her çağrı onay; `standing-approvals` ve `plan-approval` zaten reddeder). `routes-ops.js` yerel uç, Setup Center satır kutusu. Test `tests/mcp-stdio.test.js` (+1, gerçek alt süreç).

## 2026-10-24 — Olay tetikli workflow düğmesi ve aylık zaman

- `services/skills/workflows.js` `requestEvent` (yalnız `event_rule` onay isteği; eylem `skill_use`), `list` olayları da gösterir; `schedule-utils` `day N SS:DD`; `/store` satır denetimleri; uç `POST /api/store/workflows/event`. Test `tests/skill-workflows.test.js` (+2).

## 2026-10-24 — Sabit adımlı workflow (flows/0)

- `services/operator/flows.js` (yeni; gerekçe: tarif skill'i her çalışmada yeniden planlar, usejarvis karşılaştırmasındaki en büyük eksik), araçlar `flow_enable`/`flow_resume` (`core/tools.js`, `standing-approvals.js` `EXACT_BOUND`), zamanlayıcı dalı (`scheduler.js`), uçlar ve arayüz (`routes-skills.js`, `store.html`), 6 şablon `marketplace/flows/`. Ayrıntı `docs/FLOWS.md`. Test `tests/flows.test.js` (4).

## 2026-10-24 — Sabit workflow tetikleyicileri: takvim "etkinlik bitti" ve yerel webhook

- `services/operator/flows.js`: `triggerOf` (özete dahil; elle tetikleyicinin eski özeti korunur), `checkCalendar` (`inbox-calendar-automator.upcomingEvents` son denetim anından çağrılır; modül değişmedi), `hookCreate`/`hookFire` (anahtar özeti `ops_state` `flows.hooks`, sabit zamanlı karşılaştırma, saatte 30), `depsFromAgent`; dış tetikleyiciyle çalışma kirli başlar. `proactive.js` 10 dakikada bir denetim; `routes-skills.js` webhook ve anahtar uçları (yalnız yerel); `/store` tetikleyici etiketi ve anahtar düğmesi; 2 şablon. Test `tests/flows.test.js` (+2).

## 2026-10-24 — Sabit workflow çalışma geçmişi

- `services/operator/flows.js` `runDetail` (adım adım durum ve maskeli çıktı), saklama workflow başına 10 (bekleyen düşmez, toplam 200); `routes-skills.js` iki salt-okunur yerel uç; `/store` Geçmiş düğmesi ve ayrıntı tablosu. Test `tests/flows.test.js` (+1).

## 2026-10-24 — Workflow danışmanı (tekrar + hedef → hazır şablon)

- `services/operator/workflow-advisor.js` (yeni; gerekçe: öneri kartları modülü kural tabanlı ve salt-okunur kalsın, eşleme sözlüğü ayrı dursun), `suggestions.js` `workflow_suggest` kartı, `routes-skills.js` `GET /api/store/advice`, `/store` "Size önerilenler". Test `tests/workflow-advisor.test.js` (2).

- **2026-10-24 — `docs/REHBERLI-ESLIK-PLANI.md` (yeni dosya):** kullanıcı isteğiyle "rehberli eşlik" (Mergen bağlantıları açar, sesli yönlendirir, adım adım eşlik eder; hesap oluştur/gönder düğmesine basmaz, kod/parola yazmaz) planı. Gerekçe: özellik birden çok alana yayılacağı için önce plan ve kullanıcı kararları; mevcut `flows.js`, `open_url`, `screen_read`, çentik ve ses üzerine kurulur, ikinci akış motoru yazılmaz. Aynı gün: Telegram kurulum rehberi `apps/hud/assets/setup-connections.js` `telegramHelp` ve reddedilen belirtecin BAĞLI görünmesi hatası (`services/connections-overview.js`).
- **2026-10-24 — `services/devbridge/external-agent.js` + `tests/external-agent.test.js` (yeni dosyalar):** kullanıcı kararıyla ("claude code ve codexi mergen içinden açalım") harici kod ajanı. Gerekçe: Mergen Code'un kendi motoru korunur; harici ajan yalnız ayrı bir çalıştırıcıdır ve sonucu `mergen-code.js` `proposeExternal` ile aynı değişiklik kümesi, birebir onay, kontrol noktası ve geri al yoluna girer (ikinci onay/uygulama sistemi yazılmadı). Geçici git çalışma ağacı, sabit argümanlar (istem stdin), Claude Code yalnız dosya araçları, Codex `workspace-write`, gizli değersiz ortam, yalnız yerel HUD uçları (`/api/external-agent/*`), ajana araç yok. Talimat bütçesi dolu olduğu için `capabilities` FEATURES satırı eklenmedi (özellik yalnız HUD'dan). Canlı duman testi: Mergen tarafı doğru (ağaç açıldı ve kaldırıldı, çalışma kopyası değişmedi); kullanıcının Claude Code ayarındaki OpenRouter modeli artık sunulmadığı için Claude Code 400 verdi.
- **2026-10-24 — Rehberli eşlik G0+G1: `services/operator/guides.js`, `apps/hud/assets/hud-guide.js`, `marketplace/guides/telegram-bot.json`, `tests/guides.test.js` (yeni dosyalar):** kullanıcı kararları (ilk sıra G0+G1 Telegram; adımlar otomatik sesli). Gerekçe: rehber araç çalıştırmayan, onay üretmeyen, kullanıcı hızında ilerleyen bir adım listesidir; `flows.js` onay/araç döngüsüne eklemek o motoru karmaşıklaştırırdı, bu yüzden ayrı küçük çalıştırıcı (durum yalnız bellekte, yeni araç adı yok, ajan başlatamaz). Panel tek dosyada ve `data-guide` düğmesiyle her sayfaya eklenebilir (G4). Ayrıca **hata düzeltmesi:** `companion:nudge` olayı `STREAM_EVENTS` listesinde yoktu; proaktif dürtmeler, hata doktoru, odak bekçisi ve olay kuralı bildirimleri çentiğe hiç ulaşmıyordu (`services/hud-server.js`). Ayrıntı: `docs/REHBERLI-ESLIK-PLANI.md` §6.
- **2026-10-24 — G4 ilk rehberler: `marketplace/guides/llm-openrouter.json`, `llm-gemini.json`, `llm-openai.json`, `llm-anthropic.json`, `composio.json` (yeni veri dosyaları):** kullanıcı isteği. Kod değil veri; aynı çalıştırıcı ve panel kullanılır. Biçime `go` (yalnız Mergen sayfası), `copy` (gizli olmayan sabit metin, yalnız tıklayınca) ve `done.key` (ayar adının varlığı, değer okunmaz) eklendi. Ayrıntı: `docs/REHBERLI-ESLIK-PLANI.md` §7.
- **2026-10-24 — S2 çift onay (`services/core/standing-approvals.js` `ONE_STEP`) ve `docs/ARAYUZ-SADELESTIRME-PLANI.md` (yeni belge):** S2 kullanıcı kararı; değişiklik tek kaynakta (`twoStep`), HUD, çentik ve Telegram aynı işareti okur. Plan belgesi gerekçesi: `AYARLAR-SADELESTIRME-PLANI.md` A1–A4 bitti/ölçümde; kullanıcının "iOS kadar basit" isteği sayfa mimarisi, ortak iskelet, tek dil ve Nixy cam görünümünü kapsadığı için ayrı ve sıralı plan; ana HUD tasarımı değişmez.
- **2026-10-24 — U1 yetim sayfalar ve tepsi iğnesi (`docs/ARAYUZ-SADELESTIRME-PLANI.md` U1):** yeni dosya yok. `/store`, `/accounts`, `/gallery`, `/receipt`, `/self-test` tepsiye girdi (35 giriş; arama paleti tepsiden beslendiği için aramada da çıkar): makbuz → Inbox, galeri → Video, hesaplar → Everyday settings ve Sistem merkezi "Accounts & connections" kartının kısayolu, mağaza → Skills & automation, deneme motoru → Developer & setup. Tepsi dışı sekiz sayfaya yalnız tek başına açılınca görünen "← HUD" bağlantısı. Yeni test: HUD dosyası sunan her rota tepside ya da üst köşede (istisnalar `/`, `/login`, `/wallpaper`, `/m`, `/spatial`, `/launch`). Kullanıcı isteğiyle tepsideki iğne (sabitle) düğmesi kaldırıldı ("çok gereksiz"); sabitleme tutamağa tıklamakla sürer.
- **2026-10-24 — V1 ayar kataloğu bütün kullanıcı ayarlarına (`docs/ARAYUZ-SADELESTIRME-PLANI.md` §10 V1):** yeni dosya yok; ikinci ayar sistemi yok (değeri mevcut kod değiştirir). `services/core/settings-catalog.js`: yeni kayıtlar arayüz dili (`hud.lang`, 12 dil), ekran yardımcısı/çentik (`companion.enabled`, `services.companion.setEnabled`), Mergen'in sesi (`voice.style`, `voice/voice-style`; yalnız kurulu sesler), varsayılan dil modeli (`llm.default`, `model-policy.setSelection`; yalnız anahtarı girilmiş sağlayıcı, yedekler korunur, yerel seçimde buluta yedek düşer), harcama tavanı (`cost.limit`, `cost-guard.setBudget`; "llm-daily:2" biçimi, 0,1–1000 $) ve tepsideki bütün ayar sayfaları (sayfa satırı: tek sözcük ya da açma isteği; "bunu hafızana kaydet" Mergen'e gider). Katlama Latin dışı harfleri korur, boşluksuz dillerde (CJK) ifade metnin içinde aranır; tema, dil, model, tavan, çentik ve ses için 12 dilde eş anlamlılar. **Risk:** model değiştirmek ve tavanı yükseltmek/ilk kez koymak riskli → HUD'da sunucu `NEEDS_CONFIRM` döner, onay penceresinden sonra `confirmed` ile uygulanır; `settings` aracının riski çağrıya göre (`write` → ajan onay kuyruğuna koyar, onaylanınca `approved` ile uygulanır); tavanı düşürmek serbest. Ekran-yalniz kurallar (kill switch'i kapatma, yerel modu araçtan kapatma) onay bayrağıyla aşılmaz. HUD kartı mikrofonla sorulduğunda (ya da sesli yanıt açıksa) sesli okunur (`hud-voice-tr.js` `__mergenMicTake`/`__mergenSpeak`; mikrofon işareti yerel kartta tüketilir). **Hata düzeltmesi:** `index.html` ana betiği IIFE içinde olduğu için `addMsg`/`openDrawer` pencereye açık değildi → A1'den beri yerel ayar kartı canlıda hiç görünmüyordu; açıldı ve testle sabitlendi.

## 2026-10-24 — U2+V4: sayfa iskeleti kiti, ekran okuyucu katmanı ve sonuç kartları

Plan: `docs/ARAYUZ-SADELESTIRME-PLANI.md` §6, §8 (U2), §10 (V4). Yeni çerçeve yok; mevcut `hud-surface.css`/`hud-surface.js` ve iş şeridi (`hud-jobs.js`) genişletildi. **Kit:** `.hx-list`, `.hx-list-h`, `.hx-row` (simge · ad · değer · ›), `.hx-toggle` (`role="switch"`, durum `aria-checked`), `.hx-empty`, `.hx-result`, `.hx-sr`; iki tema, RTL, odak halkası belirteç renginde; yalnız bu sınıfları kullanan öğeler biçimlenir (mevcut sayfalar değişmez). **Ekran okuyucu katmanı** (bağımsız ve gömülü kipte): adı olmayan alana yer tutucudan ya da hemen önündeki kısa etiket metninden, yalnız simgeli düğmeye (✕ ⤢ ▲ ▼ ⌫ … ‹ › ↻ ⚙ ?) 12 dilde ad verir; yalnız `aria-label` ekler, var olan ada/etikete dokunmaz; canlı bölge (`MergenSurface.announce`) ve sonuç kartı (`MergenSurface.result`, yalnız yerel adres bağlantısı). **Statik düzeltmeler:** 4 sayfaya `role="main"`, `welcome` etiketleri `for` ile bağlandı, 28 adsız alan adlandı, ana HUD simge düğmeleri ve değer ölçer alanları adlandı (görünüm değişmedi), yerel mod düğmesi `role="switch"` + `aria-checked`. **Sonuç kartları (B8/B9):** iş şeridi, sayfa açıkken çalışan/bekleyen gördüğü iş bitince sağ altta kart gösterir (bitti/başarısız/iptal · süre; hata `role="alert"`; en çok 3; ✕ ile kapanır); test-düzelt döngüsü bitince (geçti / düzeltmesiz bitti / durduruldu) aynı kart; Mağaza'da skill uyarlaması geçen saniyeyi gösterir (durum bölgeleri `aria-busy`, ekran okuyucu her saniye konuşmaz) ve bitince sayfada sonuç kartı + Onaylar bağlantısı. **Yeni dosya:** `tests/hud-a11y.test.js` — her sayfada dil/başlık/ana bölge/h1; adsız düğme ve etiketsiz alan kalmaz; saf yardımcılar; sonuç kartı kancaları. **Kalan (U2 sürer):** alt sayfaların tek tek kit iskeletine geçirilmesi (sayfa başına ayrı commit), kullanıcının Ekran Okuyucusu turu (YASIN-ACTIONS 34).

## 2026-10-25 — U3: tek Ayarlar sayfası (`/settings`)

Plan: `docs/ARAYUZ-SADELESTIRME-PLANI.md` §5. **Yeni dosya:** `apps/hud/settings.html` — bütün ayarlar iOS Ayarlar gibi tek sayfada, U2 kitiyle (`hx-list`/`hx-row`/`hx-toggle`). Yeni uç, yeni ayar ya da onay sistemi yok: veri `/api/settings/catalog` (ayar kataloğu, şimdiki değerler) ve `/api/setup/overview` (bağlantı özeti, değer yok); değiştirme yalnız `/api/settings/set` (katalogdaki izinli değerler; riskli ayar onay penceresi, ekran-yalnız ayar kendi sayfasını açan sonuç kartı). Görünüm tercihleri ana HUD'un `MergenHUD.setPref`/`MergenPrefs` kaydına yazılır. Üstte "Mergen hazır mı?" kartı (bağlantı yüzdesi, eksik zorunlu adım, dil modeli eksikse "Bana eşlik et"), arama kutusu, gruplar: Bağlantılar → Model ve maliyet → Güvenlik → Görünüm ve ses → Çalışma düzeni. Aç/kapa ayarları `role="switch"` anahtar, seçenekli ayarlar seçim kutusu, metinli ayarlar "Değiştir", sayfa ve bağlantı satırları ilgili sayfaya gider. Tepside SYSTEM'in ilk girişi (yeni simge `t-settings`), Sistem merkezinde "Everyday settings" ilk kutucuk; katalogdaki "ayarlar" dizini artık bu sayfayı açar. Route `services/hud/routes-settings.js` (Mergen yeniden başlayınca). 25 yeni katalog satırı 12 dilde. **Sınır:** katalog ayar adları yalnız TR/EN üretir; diğer dillerde bir kısmı İngilizce kalır (U5). Kitte: `.hx-val` kısa değeri kesmez, satır bağlantısı her temada metin renginde.

## 2026-10-25 — V3: sesle gezinme ve okuma

Plan: `docs/ARAYUZ-SADELESTIRME-PLANI.md` §10 V3. **Yeni dosya:** `services/operator/voice-nav.js` — rehber kontrol sözleri gibi modelsiz hızlı yol; `agent.js`'i büyütmemek ve saf test edilebilmek için ayrı. Tam söz eşleşir (TR/EN): "onaylarımı oku", "önerileri oku", "rehberleri oku", "ayarları oku" (numaralı, en çok 5, kalanı sayıyla), "bu sayfada ne var", "Ayarlar'ı aç" (23 sayfa, Türkçe ekleri tanır; "sesi aç", "hesap makinesini aç", "videoyu aç" eşleşmez), "nerede kalmıştım" (`context-restore.offer` + açık rehber + bekleyen onay sayısı), "ne yapabilirim"; son listeden sonra 10 dk "ikinciyi aç / birinciyi oku / ayrıntı", sayfa açıkken "geri / kapat". Yalnız okur ve sayfa açar/kapatır: **onay vermez** (V2), ayar değiştirmez; rehber `guides.start` ile (kill switch orada). Bağlantı: `agent.handle` rehber kontrolünden sonra, medya hızlı yolundan önce (yalnız `hud` kanalı; HUD, uyandırma ve çentik); HUD'a `hud:nav` olayı (`STREAM_EVENTS`), `hud-vnext.js` `openSheet`/`closeSheet` (yalnız `/^\/[a-z0-9-]{1,40}$/`); açık sayfa `POST /api/nav/here` (yerel, yalnız yol, bellekte). `capabilities.js` sistem talimatı 9500 sınırında olduğu için metne eklenmedi (komutlar modele gitmez); `pages` denetim listesine `voice-nav` eklendi. Test: `tests/voice-nav.test.js` (6).

## 2026-10-25 — V6: sade dil ve Erişilebilirlik ayarları

Plan: `docs/ARAYUZ-SADELESTIRME-PLANI.md` §10 V6 (kullanıcı kararı 2026-10-24: Android gibi isteğe bağlı, her biri ayrı, varsayılan kapalı). **Yeni dosya:** `apps/hud/assets/hud-a11y.js` — ana HUD ve alt sayfalar (alt sayfalara `hud-surface.js` yükler) aynı sade dil sözlüğünü kullansın diye tek, saf (Node'da test edilir) modül. (a) **Sade dil:** ham kod (`KILL_SWITCH_ACTIVE`, `HTTP 503`, `Failed to fetch`) → "ne oldu + ne yapabilirsiniz"; sık 10 kod tek tek, ~1600 kodun kalanı biçime göre (`…_NOT_FOUND`, `…_INVALID`, `…_BLOCKED`, `…_FAILED`, sınır, süre); kodun ardında Türkçe açıklama varsa o korunur. Kancalar: ana HUD bildirimi (`toast`), ayar kartı reddi, alt sayfa sonuç kartı (`hx-result`). TR/EN; diğer diller HUD kuralıyla İngilizceye düşer (10 dil açık iş). (b) **Erişilebilirlik** (Ayarlar'da ayrı grup; `hud-prefs.js` yeni anahtarlar, hepsi `false`): *Sesli sonuçlar* (iş şeridi biten iş kartı → kısa sesli cümle; `/api/quiet-hours` etkinse söylenmez), *Ekranı sesli anlat* (yeni onay, sayfa açılması), *Daha uzun süreler* (bildirim, onay kartı, iki adım onay süresi, sohbet sönmesi ×3), *Animasyonlar* bu gruba taşındı, *Hepsi* (`a11yAll`; Ctrl+Alt+A, "erişilebilirliği aç"; hareketi azaltır, kapatınca kullanıcının kendi hareket seçimi korunur). Yalnız görünüm ve ses: onay vermez, araç çalıştırmaz, sunucuya ayar yazmaz. Kip V5 (kolay okuma) ayrı iş. Test: `tests/hud-a11y-v6.test.js` (4).

## 2026-10-25 — U5: tek dil (önce Türkçe)

Plan: `docs/ARAYUZ-SADELESTIRME-PLANI.md` §8 U5 ("önce TR + EN, sonra 12 dil"). **Ölçüm:** Türkçe arayüzde 38 sayfa tarandı; çevrilmeden kalan, sayfanın kendi kaynağında (HTML ve yüklediği betikler) birebir geçen 613 metin (veri, marka, kod örneği ayıklandı). En çok: Kurulum 148, ana HUD 127, Karşılama 94. **Yeni dosya:** `apps/hud/assets/hud-i18n-tr.js` — kaynağı İngilizce ekranların Türkçe karşılıkları (~330 satır). Ana katalog (`ROWS`) her satırda 12 dili zorunlu tuttuğu için ayrı; `hud-i18n.js`'e `addSource` eklendi (yalnız eksik anahtar, var olanı ezmez; satır kırılan metin boşluğu sadeleştirilerek de eşleşir). Ana HUD her zaman yükler; alt sayfalara `hud-surface.js` yalnız arayüz Türkçeyken yükler. `welcome.html`'de dört vurgu sözcüğü ("on", "read", "voice", "run") tek başına çevrilince başka sayfaları bozacağı için eşsiz İngilizce karşılıklarla değişti (anlam ve görünüm aynı). Sonuç: Kurulum, Karşılama, Ürünler ve ana HUD'da yalnız marka/ürün adları kaldı (yeniden tarandı, ekran görüntüsüyle bakıldı). Açık: 10 dil (es, fr, de, it, pt, ru, ar, ja, ko, zh-CN) için aynı satırlar; `/store`'daki workflow açıklamaları veri dosyalarından (marketplace) gelir, ayrı iş. Test: `tests/hud-i18n-tr.test.js` (4; kaynağı İngilizce sayfalarda Türkçesi olmayan düğme kalmaz).

## 2026-10-25 — V2: sesli onay (güvenli)

Plan: `docs/ARAYUZ-SADELESTIRME-PLANI.md` §10 V2 (tasarım kullanıcı onaylı 2026-10-24: iki haneli sözlü kod). **Yeni dosya:** `services/operator/voice-approve.js` — voice-nav gibi modelsiz hızlı yol; onay güvenliği kuralları tek, saf ve test edilebilir yerde. İkinci onay sistemi yok: karar yine `agent.decide` (kill switch, test modu, tek kullanım orada) ve yeni isteğe bağlı `opts.via='voice'` ile günlüğe `[voice]`, kanıt kaydına `voice` kanalı yazılır. Akış: "onayla / ikinciyi onayla / 12 numarayı onayla" onayı **kurar** (iş, etkisi ve geri alınıp alınamayacağı okunur; karar yok) → tek adımlı işte (S2 `twoStep` false) "evet onayla"; iki adımlı işte rastgele iki haneli kod (`crypto.randomInt`, sesle "dört, yedi"), kullanıcı rakamla ya da sayıyla söyler; yanlış kod kurulu onayı düşürür (tek deneme). Süre 20 sn + yanıtın tahmini okunma süresi (en çok 15 sn). **Sınırlar:** yalnız "Hey Mergen" yolu (`origin 'wake'`, yerel adres: `/api/voice-text` `voiceLocal`); yanıt sonrası dinleme penceresinde (`followup`) duyulan söz karar sayılmaz (Mergen'in kendi sesi, kod dahil, mikrofona dönebilir) — taze uyandırma şart; para, trade, güvenlik düzlemi, parola doldurma ve bilinmeyen araç sesle hiç onaylanmaz (Onaylar sayfası açılır); dış içerik sonrası kuyruğa girmiş iş her zaman kod ister; karar anında onay yeniden okunur (artık beklemiyorsa ya da araç değiştiyse karar yok). Reddetmek tek adım. voice-nav okunan onay listesinin kimliklerini verir (`lastList`), "ikinciyi onayla" o sırayı izler. Test: `tests/voice-approve.test.js` (7). Canlı: Mergen yeniden başlayınca (YASIN-ACTIONS 38).

## 2026-10-25 — U6: skill tek adım (S1) ve "kolay" listesi (B7)

Yeni dosya yok. `apps/hud/store.html`: "Tek adımda ekle" — yapıştır, bas: aynı önizleme (kalkan, gizli değer, uzunluk), önerilen okuma araçları otomatik, uyarı varsa onay penceresi, sonra mevcut `/api/store/skill-md/import` (kum havuzu + tek onay kartı). Öneri aracı yoksa ayrıntılı yola ("Önizle ve araçları seç") yönlendirir; eski akış aynen duruyor. `services/skills/skill-scan.js`: aynı adlı skill bir kez listelenir (`duplicates` sayısı), şüpheli metin "kolay" sayılmaz, asistan bakımı / geliştirici / mesajlaşma skill'leri (bilgi tabanı silme, Discord, iMessage, PR, depo…) −50 puan, `window_list`/`component_updates` gibi alakasız öneriler kalktı. Test: `tests/skill-scan.test.js` (+1).

## 2026-10-25 — U4: tepsi beş başlık

Yeni dosya yok. `apps/hud/assets/hud-vnext.js`: sıkıştırılmış tepsideki Gelen Kutusu + beş hızlı giriş + Sistem merkezi yerine beş başlık (Bugün, Oluştur, Otomasyon, Ayarlar, Yardım; plan §4). Başlık mevcut panel (`openPanel`) içinde gruplu kutucuk listesi açar; Bugün'de Gelen Kutusu, Ayarlar'da Sistem merkezi (Gelişmiş: bütün sayfalar) ek düğmedir. Tepsi bağlantıları silinmez, gizli kalır: arama, Ctrl+K, sesle gezinme ve eski adresler aynı. Görünüm aynı (tepsi düğmesi ve kutucuk sınıfları mevcut). Üç başlık adı 12 dilde `hud-i18n.js`. Testler: `hud-cards-phone`, `hud-density-nav`, `hud-vnext` beş başlığa göre güncellendi.

## 2026-10-25 — V5: kolay okuma kipi

Yeni dosya yok. `hud-prefs.js` `a11yEasy` (varsayılan kapalı; "Hepsi" de açar), `hud-theme.js` her sayfada `<html data-easy="1">` (kapalıyken öznitelik yok → birebir eski görünüm). CSS yalnız belirteç: alt sayfalar `--mu` ana metin rengine + `zoom:1.18` (`hud-theme.css`); ana HUD yerleşimi korunur (zoom yok), soluk metin belirteçleri ana metne, sohbet/giriş/menü/kutucuk yazısı büyür (`hud-vnext.css`). Ayar kataloğu `hud.a11y.easy`: "kolay okumayı aç", "yazıları büyüt/küçült", "easy reading". Hareket ayrı anahtarda kalır. Açık: çentik (`sidecars/companion.py`) bu kipi izlemiyor. Test: `tests/hud-a11y-v6.test.js` (+1); `hud-theme` testi `html[data-easy]` seçicisine izin verir.

## 2026-10-25 — Düzeltme: masaüstü kısayolu / tepsi HUD'u telefon sayfasında açıyordu

`apps/hud/index.html`: `/m` yönlendirmesi yalnız genişliğe (≤760 px) bakıyordu; uygulama penceresi ilk anda dar ölçülünce masaüstünde de telefon sayfası açılıyordu. Artık yalnız gerçek mobil/dokunmatik cihazda (kaba işaretçi ve ince işaretçi yok, ya da mobil tarayıcı kimliği) yönlenir; `?full` aynen geçerli.

## 2026-10-25 — V7: sesli ilk kurulum

**Yeni dosya:** `services/operator/voice-setup.js` — sihirbazın sesli karşılığı; voice-nav gibi modelsiz, saf ve test edilebilir hızlı yol (dil modeli henüz bağlı değilken de çalışmalı). "Sesli kurulum / kuruluma devam / start setup": eksik ilk adımı bulur (`connections-overview.probe`): dil modeli anahtarı yoksa `llm-openrouter` rehberi (rehberli eşlik; adımlar sesli, Mergen alana yazmaz), Telegram eşleşmemişse isteğe bağlı ("evet" rehber, "geç" atla), sonra "Beni tanı" soruları tek tek (`profile.set`; gizli değer reddi orada; sözlü saat "dokuz" → 09:00; geçersiz yanıtta soru yinelenir). "Geç" atlar, "kurulumu bitir" durdurur; 5 dk sessizlikte düşer. Soru cümlesi ve 240 karakterden uzun metin yanıt sayılmaz; profil yanıtı sohbet geçmişine `[kurulum yaniti]` olarak yazılır. Onay vermez, anahtar istemez/yazmaz. Bağlantı: `agent.handle` rehber kontrolünden sonra, sesle gezinmeden önce. Açık: profil soruları yalnız Türkçe (aynı gün kapandı, aşağıda). Test: `tests/voice-setup.test.js` (3).

## 2026-10-25 — V7 eki: profil soruları İngilizce

Yeni dosya yok. `services/operator/profile.js`: her alana `en` (soru ve seçenek etiketleri) ve `askOf(field, lang)`; İngilizce seçenek yanıtı (casual/formal, short/detailed, concise, detailed…) Türkçe kayıt değerine (`sen/siz`, `kisa/ayrintili`) eşlenir, kayıt biçimi değişmedi. `voice-setup.js` soruyu kurulumun dilinde sorar; sözlü saat İngilizce de ("nine am", "at seven pm", "seventeen"). Sesli komutlar Türkçe/İngilizce olduğu için diğer HUD dilleri bu yoldan erişilemez; sohbetteki `know_me` aracı soruyu zaten kullanıcının dilinde sordurur. Test: `tests/voice-setup.test.js` (+1).

## 2026-10-25 — V5 eki: çentik (Nixy) kolay okumayı izler

Yeni dosya yok; tema eşleme yolu genişletildi (ikinci bir yol kurulmadı). `hud-theme-sync.js` artık `<html data-easy>` değişimini de `/api/companion/theme`'e `{ theme, easy }` olarak yollar; `routes-companion.js` aynı `hud:theme` kaydında `easy` tutar (`getEasy`; varsayılan kapalı; `easy` verilmezse korunur), değişince ayrı `hud:easy` olayı yazar (`hud:theme` olayının biçimi aynı). `sidecars/companion.py`: açılışta ve `hud:easy` olayında `apply_easy`; etiket/giriş/metin alanlarının yazısı %25 büyür, soluk yazı ana yazı rengine çıkar; düğmeler ve Nixy plakası ölçülü çizildiği için aynen kalır; `notch_layout` sonradan oluşan panel öğelerini de işler; kapatınca özgün yazı tipi geri gelir. Test: `tests/companion.test.js` (tema testine ek).

## 2026-10-25 — U7: Nixy çentiği HTML'e taşındı (N3; kullanıcı onayladı: "taşı", HUD parçacıkları ve kızıl zemin ışığıyla)

Çizim `sidecars/notch_web.py` (pywebview + WebView2) sürecinde, mantık `companion.py`'de kaldı (açma/kapama, imleç, ada, onay, kısayollar, ses). `companion.py` süreç başlatmaz (güvenlik testi: `subprocess` yok): pencereyi `services/companion-runtime.js` aynı koşullarla (test modu, kill switch, `safety.childEnv`, gizli pencere) başlatır ve iletileri taşır — yardımcının `@notch {json}` satırları pencereye, pencerenin satırları yardımcının stdin'ine; günlük satırları yok sayılır. Pencere ayrıca yardımcının sürecini izler, o kapanınca kapanır. Görünüm modeli `web_view()` (yalnız metin ve bayraklar; sayfa `textContent` ile yazar, `innerHTML` yok); eylemler `web_action()` beyaz listesiyle Tk düğmelerinin çağırdığı aynı işlevlere gider (form kaydı ortak `quick_save`). Pencereyi yardımcı `SetWindowPos` ile doğrudan konumlar (kayma animasyonu aynı). Yedek: pencere ~7 sn'de hazır olana kadar, hazır olmazsa ya da kapanırsa Tk çentiği; `MERGEN_NOTCH_WEB=0` kapatır; geliştirme önizlemesi ve öz-sınama Tk ile (`--web` ile HTML). Zemin: HUD'daki kızıl ve camgöbeği ortam ışığı + HUD parçacık motorunun küçük kopyası (34 parçacık, bağ çizgileri; hareket azaltılınca çizilmez; çentik kapalıyken durur). Ada: bilgi şeridi (onay bekliyor, serbest çalışma, dinliyor) de HTML — çentikle aynı pencere, "ada kipi" (çentik ve ada aynı anda görünmez); üzerine gelince bekleyip, tıklayınca hemen aynı pencere çentik olarak kayarak açılır; boştaki kızıl çizgi kullanıcı kararıyla Tk'de kaldı. pywebview varsayılan en küçük pencere boyutu (200×100) şeridi büyütüyordu → `min_size=(60, 20)`. Test: `tests/companion.test.js` (+1: aktarım, pencere argümanları, ağ/kabuk/innerHTML yok).

### Önceki adım: U7 prototipi (N3)

**Yeni bağımlılık (kullanıcı onaylı):** `pywebview==5.4` (+ `pythonnet` 3.2.1), yalnız `skills/wake/.venv`; kullanıcı kurdu (YASIN-ACTIONS 40). **Yeni dosyalar:** `sidecars/notch_web/notch.html` (çentik görünümü; HUD belirteç renkleri, cam zemin, ince camgöbeği kenar ışığı, durum renginde iç ışıltı, Nixy SVG tarayıcıda kenar yumuşatmalı) ve `sidecars/notch_web.py` (pywebview pencere sahibi; önizleme ve `--shot` görüntü). Gerekçe: Tk tuvali kenar yumuşatmaz ("8-bit"). **Bulgu:** pywebview'in saydam penceresi Windows'ta renk anahtarı (`TransparencyKey`) kullanır → kenarlar yine basamaklı olurdu; bu yüzden pencere opak ve çentik boyutunda, alt köşeleri Windows 11 DWM yumuşatır (`DWMWA_WINDOW_CORNER_PREFERENCE`), üst köşeler ekranın üstünde kalır. Sınır: DWM köşe yarıçapı sistemin (~8 px), taslaktaki 22 px değil; masaüstü bulanıklığı (akrilik) yok. Çalışan çentiğe (`companion.py`) dokunulmadı; ağ yok, örnek veri. Onaylanırsa sıradaki adım: çentiğin yerini almak (olaylar, kısayollar, paneller HTML'e taşınır).

## 2026-10-25 — Kod modu K1 (klavye önce) + K4(a) (sessiz dönüş yok)

`docs/KOD-MODU-PLANI.md` §3. Yeni dosya yok; yeni uç yok. `apps/hud/assets/hud-vnext.js` Developer komut kutusu: Enter = geçerli kipte gönder (varsayılan Sor), Ctrl+Enter = Öner, Shift+Enter yeni satır, Tab kip döngüsü Sor/Öner (Esc'ten sonra Tab kutudan çıkar: odak tuzağı yok), Esc süren işi durdurur, ↑/↓ son 20 istek, boş kutuda `?` kısayol listesi; altında kip ve kısayol ipucu. Ctrl+K paletinde altı "Code:" komutu (yalnız mevcut düğmelere basar; test ve döngü yine onay isteği açar). K4(a): boş kutuda Sor/Öner/harici ajan artık uyarı verir; hata kodları V6 `MergenA11y.say` ile sade cümle. Türkçe karşılıklar `hud-i18n-tr.js`. Test: `tests/hud-vnext.test.js` (K1). Canlı HUD'da tarayıcıyla denendi (statik dosya; yeniden başlatma gerekmez; istek gönderilmedi).

## 2026-10-25 — Kod modu K2 (kip şeridi ve / komutları)

Yeni dosya ve yeni uç yok. Komut kutusunun üstünde kip şeridi `? Sor │ ± Öner │ ✓ Uygula` (radiogroup; Sor/Öner Enter'in kipini seçer, Tab ile de değişir; **Uygula yazmaz, Onay kuyruğunu açar** — karar §6). `/` komutları: `/test`, `/fix <hedef>`, `/propose <iş>`, `/claude <iş>`, `/codex <iş>`, `/stop` (`/dur`), `/help`; `/` yazınca öneri listesi, Tab tamamlar; bilinmeyen komut ve kapalı/kurulu olmayan harici ajan için sade uyarı. Komutlar yalnız mevcut düğmelere basar (test, döngü ve harici ajan işi yine onaydan geçer). Eski düğmeler ikinci sırada (küçük). Test: `tests/hud-vnext.test.js` (K2). Canlı HUD'da Türkçe kipte denendi (iş başlatılmadı).

## 2026-10-25 — Kod modu K3 (karma soru)

Yeni dosya ve yeni uç yok. `hud-prefs.js` `generalSignal` (saf, temkinli): yalnız gündelik konu sözcüğü (hava, saat, takvim, toplantı, müzik, haber…) olup kod/proje izi (dosya, test, fonksiyon, hata, `.js`, yol…) yoksa genel sayılır; şüphede Mergen Code'da kalır; Türkçe harflerde `\b` çalışmadığı için sözcük başı harf sınıfıyla. Sor kipinde Enter genel soruyu **ana sohbet kutusuna taşır ve odağı verir, göndermez** (`hud-vnext.js` sohbet isteği göndermez — `tests/hud-vnext.test.js` güvenlik kuralı `send(` yasağı korundu); kullanıcı orada Enter'a basar, yanıt Developer akışında "Mergen · genel soru" etiketiyle. `/ask` (`/genel`) zorlar; Öner kipi ve Ctrl+Enter hep kod. Kod bağlamı eklenmez (yalnız metin). Canlı HUD'da Türkçe denendi (sohbete gönderilmedi).

## 2026-10-25 — Kod modu taslağı (mockup)

**Yeni dosya:** `docs/mockups/kod-modu.html` — plan §7'nin statik taslağı (gerekçe: büyük yerleşim değişikliği önce taslakla onaylanır, karar 29). Örnek veriyle; hiçbir uca istek atmaz; HUD belirteç renkleri (koyu varsayılan, açık tema). Üst seçici: tema, 1920×1080 / 1366×768, Diff / Çıktı / Terminal sekmesi, yan yana / birleşik diff, `/` önerileri, `?` kısayollar, "onay bekliyor" kızıl nabız. Bölgeler: bağlam çubuğu (K7; kill switch her zaman görünür, dar ekranda ikincil bilgi gizli), dosya ağacı (K6; değişenler üstte camgöbeği noktalı), akış (plan adımları, kod bloğu + kopyala/dosyada aç K8, onay şeridi, "genel soru" kartı K3), sağ panel (K5 diff, K9 çıktı, K4c gömülü terminal güvenlik notuyla), komut satırı (K1/K2). Yerel önizleme: `.claude/launch.json` `hud-mockups` → `/kod-modu.html`. **Kullanıcı onayı bekliyor.**

### Kod modu taslağı v2 (kullanıcı geri bildirimi)

Kullanıcı: seçiciler çok yer kaplıyor → açılır pencere; hakim renk kızıl; daha cyberpunk ve özel bir kodlama deneyimi. `docs/mockups/kod-modu.html` v2: seçiciler sağ üstte "◢ TASLAK" açılır penceresinde (Esc/dışarı tıklama kapatır); vurgu belirteci `--ac` = kızıl, `--ac2` = camgöbeği (ikincil); kesik köşeli paneller, köşe işaretleri, ızgara + tarama çizgisi (açık temada yok), kızıl neon (açık temada parıltı yok), dolu kızıl DURDUR, en altta durum şeridi. Hareket yalnız durum noktası ve imleçte; "hareketi azalt" durdurur. Yeni renk yok. Karar plan §7'ye yazıldı. **Onay bekliyor.**

## 2026-10-25 — Kod modu K7 (bağlam çubuğu)

Yeni dosya ve yeni uç yok. Developer görünümünün başlığı altında tam genişlik, kızıl ağırlıklı (taslak v2) bağlam çubuğu: `MERGEN::KOD` · proje · dal · değişen dosya sayısı · model · ekip kipi · son test · bugünkü harcama · durum noktası (boşta / düşünüyor / onay bekliyor = kızıl nabız) · DURDUR. Veriler mevcut salt-okunur uçlardan: `/api/mergen-code/status`, `/api/devops/repo`, ve Developer görünümüne yeni eklenen salt-okunur `/api/operator/cost` (günlük harcama; `tests/hud-modes.test.js` ve `tests/hud-vnext.test.js` izinli GET listeleri güncellendi). Tıklama yalnız ilgili sayfayı (İzinler, Modeller, Harcama tavanı) ya da bölmeyi açar; ayar değiştirmez. DURDUR HUD'un kendi onaylı acil durdurma düğmesine (`gKill`) basar. "Onay bekliyor" Mergen Code önerisi/harici ajan onaya düşünce yanar, onay kararı (`approval:decided`) gelince söner. 1366 altında ekip kipi ve son test gizli. Izgaraya bir satır eklendi (`grid-template-rows`). Canlı HUD'da Türkçe, koyu/açık, 1024 ve 1920 genişlikte denendi (DURDUR'a basılmadı).

## 2026-10-25 — Kod modu K5 (diff görünümü)

**Yeni dosya:** `apps/hud/assets/hud-diff.js` — saf birleşik diff ayrıştırıcı (`parse`, `split`, `counts`; gerekçe: Node'da test edilebilsin diye ayrı; DOM, ağ, onay yok); `index.html` `hud-jobs.js` ardından yüklenir (`hud-vnext.js` öncesi; başka testler bazı betik komşuluklarını sabitler). Test `tests/hud-diff.test.js`. Developer görünümünün sağ bölmesi sekmeli: **Çıktı | Diff** (Alt+D geçiş). Öneri gelince Diff sekmesi açılır: dosya düğmeleri (+/− sayıları, yeni dosya, uygulandı), yan yana ya da birleşik görünüm, satır numarası, eklenen camgöbeği %12 / silinen kızıl %12; bütün metin `esc` ile. Klavye (diff odaktayken): `j/k` dosya, `x`/boşluk seç, `u` görünüm, `a` onaya gönder. "Onaya gönder" yalnız mevcut parça onayı ucunu (`/api/mergen-code/request-apply`) kullanır; diske yazmaz. Günlükte artık yalnız `[DIFF] dosya (+a −r)` özeti. Canlı HUD'da örnek diff olayıyla (`MergenHUD.onEvent`, yalnız görünüm) denendi; onaya gönderilmedi.

## 2026-10-25 — Kod modu K6 (dosya ağacı ve @bağlam)

Yeni dosya yok. **Yeni uç:** `GET /api/mergen-code/tree?path=` (yalnız yerel; `services/devbridge/mergen-code.js` `tree()`: tek klasör, `list_dir` ile aynı kurallar — korunan yollar, anahtar dosyaları ve sembolik bağlar gizli, proje dışı/korunan klasör reddedilir, dosya içeriği okunmaz). Mergen yeniden başlayınca etkin (YASIN-ACTIONS 42); o zamana kadar ağaç "bir sonraki açılışta etkinleşir" der. Sistem istemine bir satır: `@path` kullanıcının seçtiği bağlam dosyasıdır, önce `read_file` ile okunur (içerik yine aracın redaksiyon ve koruma kurallarından geçer; HUD'a içerik gelmez). Developer görünümünün Depo bölmesinde: **Değişen dosyalar** (ilk 12, camgöbeği elmas) ve **Proje dosyaları** ağacı (klasör açılır; dosyaya basmak komut kutusuna `@yol` yazar). Komut kutusunda `@` tamamlama (değişen dosyalar + yüklenen klasör, en çok 8; Tab tamamlar, klasörde iner; Esc kapatır); ipucu satırında "Bağlam dosyaları: @…". Testler: `tests/mergen-code.test.js` (K6), `tests/hud-vnext.test.js` (K6; uç listeleri güncellendi). Canlı HUD'da Türkçe denendi (değişen dosyalar, @ tamamlama, ağaçtan ekleme; ağaç ucu yeniden başlatma bekliyor).

## 2026-10-25 — Kod modu K8 (kod blokları)

Yeni dosya yok; `apps/hud/assets/hud-diff.js` kod modunun saf yardımcıları olarak genişledi: `blocks` (``` bloklarını ayırır; dil ve bilgi satırındaki dosya adı, kapanmamış blok sona kadar) ve `highlight` (bağımlılıksız küçük renklendirici: JS/TS/JSON/CSS, Python, kabuk/PowerShell; anahtar sözcük camgöbeği, dize kehribar, yorum soluk, sayı kızıl; **çıktı her zaman kaçışlı HTML**, bilinmeyen dilde yalnız kaçış). Developer sohbetinde (`deckBody`) kod bloğu kartı: başlıkta dil · dosya, **Kodu kopyala** (panoya yazar) ve dosya adı varsa **Diff'te göster** (dosya önerilen değişiklikteyse) ya da **Bağlama ekle** (`@yol`); yalnız gösterim, dosya açılmaz/yazılmaz. Kod bloğu olmayan mesaj eskisi gibi `esc(m.text)`. Testler `tests/hud-diff.test.js` (K8; XSS denemeleri dahil). Canlı HUD'da örnek Mergen Code yanıtıyla denendi (panoya yazılmadı).

## 2026-10-25 — Kod modu K4(c): gömülü terminal

Kullanıcı kararı (2026-10-25): paketler `node-pty@1.1.0`, `@xterm/xterm@6.0.0`, `@xterm/addon-fit@0.11.0` (tam sürüm; kullanıcı kurdu, YASIN-ACTIONS 43). **Yeni dosyalar ve gerekçeleri:**
- `services/devbridge/terminal-host.js` — node-pty'yi yalnız bu ayrı Node alt süreci yükler (Windows hataları #983/#976/#951 Mergen'i düşürmesin); IPC ile `open/in/resize/kill`; tek kill, yazmadan önce durum denetimi; üst süreç koparsa kabuk kapanır.
- `services/devbridge/terminal.js` — yönetici (`terminal/1`): tek terminal, Mergen Code proje klasöründe PowerShell ya da cmd; "Claude Code'u başlat"/"Codex'i başlat" sabit argümanla (`-NoExit -Command claude`, `/k claude`); test modunda ve kill switch açıkken açılmaz, kill switch açılınca kapanır; ortam `safety.childEnv` (gizli adlar geçmez); çıktı yalnız bağlı SSE dinleyicisine, tamponlanmaz/saklanmaz; denetime yalnız aç/kapat.
- `apps/hud/assets/hud-terminal.js` — Terminal sekmesi (xterm, ilk açılışta `/vendor/` altından yüklenir; renkler tema belirteçlerinden); girdi yalnız kullanıcının klavyesinden.
- `tests/terminal.test.js` — sahte pty modülüyle gerçek alt süreç (gerçek kabuk açılmaz) + kaynak denetimi.

**Yeni uçlar (hepsi `{ local: true }`, `services/hud/routes-ops.js`):** `GET /api/terminal/status`, `POST /api/terminal/open|input|resize|close`, `GET /api/terminal/stream?id=` (SSE), `GET /vendor/(xterm.js|xterm.css|addon-fit.js)` (yalnız bu üç sabit dosya). Developer sağ bölmesi: Çıktı | Diff | **Terminal** (Ctrl+`). Ajan, araç, zamanlayıcı, MCP, workflow ve Telegram erişemez (testte denetlenir). `capabilities.FEATURES`'a eklenmedi: talimat boyut sınırı (harici ajanla aynı). Canlı: Mergen yeniden başlatılınca (YASIN-ACTIONS 44).

## 2026-10-25 — Kod modu K4(b): canlı akış şeridi

Yeni dosya yok. `apps/hud/assets/hud-vnext.js`: Çıktı sekmesinin üstünde `#hxDevLive` şeridi (`liveSet`/`livePaint`): Mergen Code, test çalıştırma ya da harici ajan (Claude Code/Codex) başlayınca kaynak adı, geçen süre, satır sayısı ve "Çalışmayı durdur" (yalnız mevcut `hxCcStop` düğmesine basar; yeni uç/istek yok). İş başlayınca Diff açıksa Çıktı'ya geçer (Terminal açıksa dokunmaz). Kullanıcı yukarı kaydırınca otomatik kaydırma durur, "En yeniye in" çıkar. Ajan ve test satırları ayrı sınıfla daha belirgin. Hareket azaltma tercihinde nokta yanıp sönmez. Test: `tests/terminal.test.js` son bölüm (kaynak denetimi). Statik HUD önizlemesinde sahte olaylarla denendi. Yeniden başlatma gerekmez (yalnız istemci).

## 2026-10-25 — Kod modu K9: çıktıda terminal renkleri (kullanıcı: "gerçekten gerekli")

Yeni dosya: `tests/term-color.test.js` (renk testleri). `services/devbridge/project.js` `termLine(raw, redact, max)`: satırın düz, redakte hali (`line`; günlük kuyruğu, son çalıştırma özeti ve Mergen Code bağlamı yalnız bunu görür) ve yalnız renk (SGR) kodları korunmuş hali (`ansi`; yalnız HUD görünümüne giden olayda). İmleç, başlık (OSC) ve diğer kaçışlar silinir; redaksiyon bir şey değiştirdiyse ya da satır kesildiyse renk bırakılır (gizli değer renk kodlarının arasından sızamaz). `mergen-run.js` ve `external-agent.js` satır işleyicisi bunu kullanır; `mergen-run` alt süreci artık `FORCE_COLOR=1` (eskiden `NO_COLOR=1`, `FORCE_COLOR=0`) — test çıktısı renkli gelir. HUD: `hud-diff.js` `ansi()` renk kodlarını yalnız sınıf adlarına (`hx-a-*`) çevirir, metin kaçışlı; renkler tema belirteçleri (`hud-vnext.css`). Serbest komut yok (onaylı betikler kuralı değişmedi). Canlı: test çalıştırma yeniden başlatmadan sonra renkli (sunucu tarafı değişti; YASIN-ACTIONS 44 ile aynı yeniden başlatma).

## 2026-10-25 — HUD gezinti düzeltmesi ve sadeleştirme (kullanıcı: "gerçekten gerekli, hepsini yap")

Yeni dosya yok. (1) **Hata:** gömülü sayfadaki "← HUD" bağlantısı (`href="/"`) HUD'u çerçevenin içinde yeniden açıyordu → `hud-surface.js` gömülü kipte bu bağlantıyı yakalar, ana HUD'a `{mergen:'close'}` gönderir (pencere kapanır). (2) **Başlık gezintisi** (`hud-vnext.js` `areaStrip/sheetNav`): sayfa penceresinin üstünde beş ana başlık + o başlığın sayfaları; başlık panellerinde de beş başlık şeridi; ana başlığa basmak o başlığın paneline döner; pencere kapatma düğmesi "← HUD". (3) **Sağ üst menü sade:** Hızlı erişimde yalnız paneller (PC ekranı, Bildirimler, Olay akışı, Kartlar); çekmecede olan Ayarlar, Kurulum Merkezi, Gelen Kutusu, Sistem merkezi çıkarıldı. (4) **DEV düğmesi** menünün yanında, her görünümde; kod yeşili (`--t-green`), kesik köşe, tarama çizgisi; Geliştirici görünümünü açar/kapatır. Renkler belirteç.

## 2026-10-25 — Video hattı dönüşümü (başka bir ajanın işi; 17. oturumda incelendi, düzeltildi, commit edildi)

Kullanıcı isteği: "başka bir ajanın yaptığı bu değişiklikleri kontrol et, hata varsa düzelt, test et, geçerse commit et". **Yeni dosyalar ve gerekçeleri:** `services/video/hook-library.js` (8 anlatım çerçevesi, 64 kanca, kaydetme/yorum/paylaşım kalıpları; saf veri + seçim), `services/video/metadata-packager.js` (render sonrası videonun yanına `metadata.json`: üç A/B başlık, YouTube Shorts/TikTok/Reels metinleri; yalnız yerel dosya, yayın yok), yeni ses efektleri `studio/sfx/{sub_bass_drop,whoosh_swoosh,mechanical_tick,tension_riser}.wav` (kaynak bilgisi yok; betikle üretilmiş görünüyor), testler `tests/{audio-mastering,script-psychology,growth-seo,hardware-visuals,adversarial-audio-hardware,adversarial-challenger2,reverify-stress}.test.js` ve `tests/e2e/` (dört katman + `test-runner.js`; koşucu doğrudan çalıştırılırsa sonuçları `tests/e2e/results/` altına yazar). Değişenler: `studio/studio.py` (ses mastering, boşluk kırpma, sessizlik düşüşü, NVENC algılama + libx264 yedeği, kinetik altyazı, renk/greni, cihaz çerçevesi, akıllı kapak), `studio/longform.py` (aynı kodlayıcı, EBU R128), `studio/image_tools.py` (`device_mockup`, `cinematic_grading`), `services/studio.js` (kanca seçimi, 7 aşamalı senaryo, CTA/kaydetme/yeniden kanca güvenceleri), `services/crew.js` (çapraz paylaşım paketi `metadata.json`'dan), `services/video/studio-render.js` (render sonrası meta paketi), `services/content-engine.js`, `services/high-yield-niches.js` (bozuk Türkçe karakterler de düzeldi).

**İncelemede bulunan ve düzeltilen hatalar:** (1) `services/studio.js` canlı DB'de `ALTER TABLE hooks ADD COLUMN` yapıyordu (CLAUDE.md §7 ihlali) → kaldırıldı; çerçeve ve kanca kimliği kalıp metninden (`[Çerçeve] kalıp`) türetiliyor, öğrenme kütüphane kimliğini kalıpla eşleştiriyor (eski kodda kimlik sütunu yoksa puan hiç yazılmıyordu). Tohumlama artık koşulsuz `INSERT OR IGNORE` (eski koşul "satır sayısı < 64" canlı DB'de yeni kancaları hiç eklemeyebilirdi). (2) Son sahnede `say` yoksa `.replace` çöküyordu → korundu. (3) Kinetik altyazıdaki emoji'ler Montserrat'ta glif olmadığı için videoda kutucuk (□) çiziliyordu → renkli emoji yazı tipi (Segoe UI Emoji, `embedded_color`); yoksa emoji çizilmez. (4) `tts()` içinde boşluk kırpıcı hata verirse doğru kelime hizalaması da çöpe gidiyordu → ayrı adım. (5) `tests/script-psychology.test.js` `helpers/env` yüklemiyordu (yalıtım testi düşüyordu). Tam test 1530/1530. **Commit edilmedi:** depo kökündeki `metadata.json` (içerik #6 için ajanın denemesinden kalmış çıktı). Raporun "308/308" sayısı `node --test`'in saydığıyla uyuşmuyor (yeni test dosyalarında 68 üst düzey test); testler geçiyor. Canlı render denenmedi (Supertonic + bilet + yeniden başlatma gerekir).

## 2026-10-25 — Video hattı kalite düzeltmeleri ve gerçek veriyle kanca öğrenimi (kullanıcı: "hepsini elden geçir")

Yeni dosyalar: `services/video/hook-perf.js` (gerekçe: kanca seçimi yalnız Mergen'in kendi QC puanından öğreniyordu; `perf.js`'in YouTube'dan topladığı `video_perf` verisi hiç kullanılmıyordu — `Perf.promptHint` hiçbir yerden çağrılmıyor. Salt-okunur, LLM'siz, şema değiştirmez: izlenme kanal medyanına göre + etkileşim → 1–10; en az 3 ölçülmüş video; 3 videoda gerçek veri %70 ağırlık. İzleyici tutma oranı bu veride yok — YouTube Analytics gerekir), `tests/video-script-quality.test.js`. Değişenler: `services/studio.js` — `FOLLOW_CTA` ("following/followers" artık bozulmuyor), `repairBeats` (eksik merak tazeleme / kaydet cümlesi önce tek kısa dil modeli çağrısıyla o sahneye işlenir, denetlenir; olmazsa hazır cümle, `fitSay` ile eklenen cümle kesilmez), `perfHint` (senaryo talimatına gerçek veride en iyi/zayıf kancalar), `hookMenu` sıralaması `HookPerf.blend`; senaryo talimatında "%0.1 uzman / yasaklı araç" ve kasıtlı hata istemi yerine doğrulanabilir az bilinen bilgi ve dürüst tartışma sorusu. `services/video/hook-library.js` — SecretClub kancaları ve yorum soruları yanıltıcı iddiasız (sızdırılmış araç, "bilmesi yasadışı", kasıtlı hata yok; kimlikler ve alan adları aynı). `services/video/metadata-packager.js` — dil modelinin başlıkları anahtar kelime şartı olmadan önceliklidir (önce `titles`, sonra `title`/`title_alt`, en son şablon). `services/content-engine.js` aynı dürüstlük düzeltmesi. Ayrıca: meta paketi göreli video yolunda (ör. sahte render `v.mp4`) depo köküne `metadata.json` yazıyordu (kökteki başıboş dosyanın kaynağı `tests/render-lane.test.js`) → yalnız mutlak yolda yazar. Tam test 1539/1539. Canlı render: YASIN-ACTIONS 45.

## 2026-10-25 — Video büyüme özellikleri (V1, V2, V3, V4, V5, V7), gezinme düzeltmeleri, tur ve sihirbaz

Kullanıcı kararı: "V6 hariç yeni önerileri hayata geçirelim"; ayrıca tur/sihirbaz güncellensin, her sayfaya tek yerden gidilsin, gelen kutusunda gezinme olsun. **Yeni dosyalar ve gerekçeleri:**
- `services/video/platform-qc.js` (V5) — render sonrası TikTok/Reels/Shorts uygunluğu: boyut/süre, EBU R128, sesin ilk 0,5 sn'de başlaması, açılış kancası, yazı kutularının platform arayüz bölgeleriyle çakışması (`layout.json`). LLM yok, yükleme yok; sonuç `platform_qc.json` + `metadata.json`.
- `services/video/retention.js` (V2) — YouTube Analytics izleyici eğrisi (yalnız `analytics_readonly` amacı etkinse): 3./15. sn, ortalama, en büyük düşüş → sahne (timeline.json). Yeni tablo `video_retention` (CREATE TABLE IF NOT EXISTS). `hook-perf` 3. sn oranını puana katar.
- `services/video/growth-signals.js` (V3, V4, V7) — yorum sorusu kümeleri (engage_log; dış içerik, kısaltılmış örnek), yedek başlık adayı (24 sa–7 gün, kanal medyanının yarısı altı; Mergen başlığı DEĞİŞTİRMEZ — YouTube yazma izni yok), en iyi yayın saati (3 saatlik dilimler). Öneri kartları: `viewer_questions`, `title_swap`, `retention_drop`, `post_time` (`services/operator/suggestions.js`).
- `services/video/shorts-from-long.js` (V1) — Studio uzun videosunun `captions.srt`'sinden kesit (video-edit.suggestClips), bulanık arka planla 9:16, kelime vurgulu ASS altyazı (güvenli alan, satır kaydırma), -14 LUFS, NVENC/libx264; her kısa videoya metadata + platform denetimi. Araç `video_shorts` (yazma, onaylı; Nova; iş şeridinde). Sentetik 70 sn video ile uçtan uca denendi (2 kısa video, denetim temiz).
- `tests/video-growth.test.js`.
**Değişenler:** `studio/studio.py` (altyazı x=120–920, kanal adı y=232; yazı küçültme hesabı kelime aralığını hesaba katıyor — eski hesap satırı taşırıyordu; `layout.json`), `services/studio.js` (`afterReady`: meta paketi + platform denetimi, yalnız kısa video, test modunda değil), `services/perf.js` (yeni tablo `video_publish`; izleyici eğrisi toplama), `services/youtube.js` (`publishedAt`; `retention()`; `include_granted_scopes` — kanal başına tek anahtar tutulduğu için analitik izni yükleme iznini silmesin), `services/video-edit.js` (`gates` dışa açıldı), `services/core/capabilities.js` (talimat 9500 sınırında kalsın diye iki özellik metni kısaldı). **Gezinme:** Gelen Kutusu ve Sistem merkezi pencerelerine başlık şeridi + "← Bugün/Ayarlar" + "HUD'a dön"; Sistem merkezi ve Ayarlar sayfası ana başlıklardaki sayfaları tekrar etmiyor. **Tur** 15 adım (beş başlık, video stüdyosu, büyüme kartları, geliştirici görünümü; yerler yeni düzene göre). **Sihirbaz:** çentik (Nixy) metni, video denetimi notu, dört YouTube kanalı, isteğe bağlı YouTube Analytics satırı (`/api/setup` → `youtube.analytics`). Tam test 1545/1545.

## 2026-10-25 — Otomasyon adayını etkinleştirme ve sayfa taraması (kullanıcı: "bağlayalım, hatta direkt etkinleştir; birçok sayfada eksik düğme ya da yanlış iş var, araştır")

Yeni dosyalar: `services/automation/promote.js` (gerekçe: Otomasyon sayfasındaki "İş akışına dönüştür" düğmesi 2 Ekim'den beri "Faz 4 gerekli" yazısıyla kalıcı kapalıydı; Faz 4 ve iş akışı sistemi çoktan vardı ama bağlanmamıştı). Aday → mevcut yollar: tekrar eden araç / araç dizisi → sabit iş akışı (`operator/flows`; adımlar son kanıttaki gerçek argümanlarla, flows kuralları aynen; `flow_enable` onayı kullanıcının HUD tıklamasıyla `agent.decide(..., { via: 'hud' })`), tekrar eden beceri → `skills/workflows.schedule`, tekrar eden istek → zamanlanmış görev (istem = son yazılan istek). Önce önizleme (adımlar + özet), etkinleştirme yalnız aynı özetle; dış gönderme/para içeren aday etkinleştirilemez; kill switch ve test modunda reddedilir; aday `promoted` olur (`candidate-engine.markPromoted`). Uçlar `POST /api/automation/candidates/:id/(preview|enable)` (yalnız yerel). `tests/automation-promote.test.js` (gerçek araçla uçtan uca: iş akışı açılır ve zamanlanır; istek zamanlanmış göreve döner). **Sayfa taraması** (betikle: tanımsız işlev çağıran düğme yok, var olmayan sayfa bağlantısı yok, sunucuda karşılığı olmayan uç 7 görünüp 6'sı dinamik yol çıktı): düzeltilenler — duvar kâğıdı var olmayan `/api/ops/events`'i dinliyordu (artık `/events`, `voice:speaking` akışa eklendi; başka oturumun `496aeb4` commit'ine girdi), yetenek matrisi eskimiş "yok" listeleri (altyazı, YouTube analitik/yorum yanıtı, sosyal paylaşım onaylı, canlı skill, Gumroad taslak listeleme), ses paketleri sayfasında "video ve asistan sesi engelli" (canlı ses Supertonic + Kokoro), lansman sayfasında "video üretimi ertelendi". **Bilerek dokunulmadı:** lansman sayfasının "Listeleme onayı iste" düğmesi (o modülün gerçek satış platformu bağdaştırıcısı hiç yazılmamış; Ürünler sayfasındaki Gumroad taslak yoluyla iki ayrı sistem — karar kullanıcıda), trade "Live execution not implemented" (tasarım gereği; üç testte sabit). Tam test 1547/1547.

## 2026-10-30 — 25–30 Ekim commit taraması (44 commit, `8d965ae..c81509e`) ve düzeltmeler (kullanıcı: "hepsini listele, seçeyim")

Bu aralıkta asistan dışında eklenen yeni dosyaların gerekçesi (commit mesajlarından ve koddan): **Nixy mobil uygulaması** `apps/nixy_mobile/` (Flutter; HUD ile eşleştirme, onaylar, sohbet, çentik kaplaması; Android/iOS), `.github/workflows/build-nixy-apk.yml` + `scripts/build-nixy-apk.ps1` (APK derleme) · **Mergen Kasa** `services/operator/local-vault.js` (yerel şifreli parola kasası; kullanıcı kararıyla 2026-10-30 CLAUDE.md K4 istisnasına girdi) · `services/core/context-graph.js` (bağlam grafiği) · `services/operator/{sentinel,meeting-companion,macro-recorder,quick-tools,build-in-public,routine-hunter}.js` · `services/hud/routes-{tools,timeline}.js` ve `apps/hud/{dev,meeting,timeline,tools}.html` · `apps/hud/assets/{hud-declutter,hud-quick-calc}.js` · kullanıcı belgeleri `PROJECT.md`, `docs/MERGEN-YETENEKLER-KATALOGU.md`. Silinen: `business-cockpit` (İş Kokpiti; kullanıcı kararı: geri gelmez, ileride sıfırdan).

**Düzeltmeler (bu oturum):** model dosyası testi Flutter derleme klasörlerini atlar (1618/1619'un tek başarısızı buydu) · `agent.revokeApproval` yalnız ilgili işi durdurur, tamamlanmış işte etkinin geri alınmadığını söyler · Android ağ ayarında geçersiz joker IP satırları yerine uygulama içi `PairingPayload.isLocalHost` · release imzası `key.properties` ile · `studio/music/output*.mp3` takipten çıktı. **Açık bırakılanlar:** HUD varsayılan `0.0.0.0` (kullanıcı şimdilik böyle bıraktı), yok (sabit renkler aynı gün `scripts/hud-subpage-tokens.js` ile belirtece çevrildi).

## 2026-10-31 — Dondurma yeniden açık; GitHub hazırlığı; lansman planı

- **Karar:** özellik dondurması yeniden açık (`CLAUDE.md` §2b); tanıtım öne alındı.
- **Yeni dosyalar:** `LICENSE` (geçici, tüm hakları saklı; §9 lisans kararını bekler), `SECURITY.md` (özel açık bildirme yolu ve kapsam; GitHub öncesi gerekli), `docs/LAUNCH-PLAN.md` (konumlandırma, lansman kapıları, zaman çizelgesi, site, sosyal medya, kararlar; kod değil, plan).
- **Değişen:** HUD mikrofon uyarısındaki sabit kişisel Tailscale adresi genel örnekle değişti; `package.json` `private: true`; `.gitignore` derleme ve imza anahtarı dosyaları.

## 2026-10-31 — Tarayıcıdan Mergen Kasa'ya aktarma (kasanın eksiği; dondurma içinde)

- **Yeni dosya:** `services/operator/browser-import.js`: kullanıcının tarayıcıdan (Chrome/Edge/Brave/Opera/Vivaldi/Firefox) kendi dışa aktardığı CSV'yi okur; ön izlemede parola yok; seçilenler tek şifreli yazımla kasaya; dışa aktarılan dosya kullanıcının tıklamasıyla Geri Dönüşüm Kutusu'na. Tarayıcı deposu (DPAPI/app-bound, key4.db) bilerek açılmaz. Uçlar yalnız yerel; araç yok. `tests/browser-import.test.js`.
- **Değişen:** `local-vault.js` `addItems`, `compareItem`; `MERGEN_DATA_DIR` desteği (testler gerçek kasayı siliyordu); `self-heal.js` `recycleOne` dışa açıldı; `apps/hud/accounts.html` "Tarayıcıdan kasaya aktar" bölümü.

## 2026-10-31 — Program öğretici: ekranda gösterme (kullanıcı: "program öğretici konuştuk ya onu yapalım"; dondurma kaldırıldı)

- **Yeni dosya `services/operator/screen-tutor.js` (tutor/1):** son `screen_read` ağacındaki öğeyi ad ya da `[n]` ile bulur (`ui-act.resolveTarget`), kutusunu doğrular (boyutsuz ya da pencere dışındaki öğe gösterilmez), etiketi kısaltıp gizli değerden arındırır ve `tutor:point` olayını gönderir. Tıklamaz, yazmaz; ekran görüntüsü almaz. Gerekçe: rehberli eşlik yalnız HUD sayfalarında çalışıyordu; başka programları öğretmek için ekranda gösteren bir katman gerekiyordu (heyclicky incelemesi).
- **Ayrı araç yok:** operatör uzmanı 40 araç sınırında, ajan talimatı da 9500 karakter sınırında. Bu yüzden `screen_read` aracına `point` / `say` / `seconds` seçenekleri eklendi (`screen.readAndPoint`); gösterme başarısız olsa da okuma sonucu döner.
- **Nixy (`sidecars/companion.py`):** `tutor:point` olayında sanal ekran boyunda saydam bir katman: titreşen çerçeve, ok, etiket. Katman tıklamaları geçirir (`WS_EX_TRANSPARENT`), odak almaz; öğeye tıklanınca, Esc'de ya da süre dolunca (3–60 sn, varsayılan 15) kapanır. `tutor:clear` olayı katmanı kaldırır. Olaylar HUD akışına eklendi (`hud-server.js` `STREAM_EVENTS`).
- **Testler:** `tests/screen-tutor.test.js` (5); `tests/companion.test.js` pencere sayısı 6. Tam paket 1629/1629. Canlı deneme yapılmadı (Nixy ve Mergen yeniden başlatılmalı).

## 2026-11-01 — Telefon uygulaması tasarımı ve Coucou'dan alınanlar (kullanıcı: "Başla 3 6 yı da yap")
- **Yeni dosya `services/core/webauthn.js`:** onayda parmak izi / ekran kilidi. Gerekçe: telefon çalınır ya da açık unutulursa uzak oturumla onay verilmesin (Coucou örneği). Bağımlılık yok: kayıtta tarayıcının verdiği SPKI açık anahtar, onayda `node:crypto.verify`; challenge tek kullanımlık ve onay kimliğine bağlı, UV bayrağı ve sayaç tekrarı denetlenir. İlk cihaz herhangi oturumdan, sonrakiler ve silme yalnız yerel HUD'dan. Kayıt varken uzak onay imzasız 403, bildirimden hızlı onay kapalı (`app.js` `quick` bayrağı da düşer). Ret hiçbir zaman parmak izi istemez. Dosya `data/webauthn.json` (yalnız açık anahtar).
- `services/operator/approval-explainer.js` `plainCard`: araç adı yerine sade cümle, ayrıntı redakte, uzun komut (`>280` karakter ya da `>4` satır) telefondan onaylanamaz (`APPROVE_ON_COMPUTER`, sunucu `remoteApproveGate`).
- `/api/mobile/telemetry` `credit`: tanımlı bütçeler, Vertex kredisi, son 24 saatteki 402 (`llm.lastCreditOut`).
- `apps/hud/m.html` tasarımı: üstte tek "Şimdi" kartı (bekleyen onay → kredi bitti → her şey yolunda; orb küçük korundu), sohbet tam yükseklik + markdown + okunur yazı tipi, sade onay kartları + "Son kararların", parmak izi kartı, Bugün'de kredi ve "Geçen hafta" (1080×1920 paylaşılabilir görsel, renkler belirteçten), Geçmiş'te gerçek olaylar; sahte kartlar (sabit brifing, sabit ekip listesi, sahte radar, sahte zaman tüneli, FEED şeridi), kaydırarak onay, Acil Durdur tekrarı ve K0..K4 jargonu kalktı.
- Çentiğe dosya bırakma: `sidecars/notch_web.py` (pywebview 5.4 `pywebviewFullPath`, en çok 3 yol) → `companion.py` `drop_files` (50 MB sınırı, `/api/attach`, giriş kutusuna `[ek:…]`; kendiliğinden gönderilmez).
- Testler: `tests/webauthn-approve.test.js`, `tests/notch-drop.test.js`; `tests/mobile-hud.test.js` yeni tasarıma göre güncellendi.
- Not: yetenek dökümüne (`capabilities.FEATURES`) "telefon" satırı eklenemedi: ana talimat bütçesini 71 karakter aşıyor (9571/9500).

## 2026-11-04 — Shorts QC en iyi deneme, gelişim geçmişi aracı, uzun videoda olgu kaynağı ve dil (kullanıcı: "mantıklı bu düzeltmeyi yapalım"; "günlük kayıtlardan ... hikâyeleştirerek uzun video üretsin")

- **Yeni dosya `services/video/qc-best.js`:** Shorts kalite kontrolünde yeniden render öncesi en iyi deneme `data/videos/<id>/qc_best/` içine kopyalanır; son deneme daha düşük puanlıysa dosyalar ve senaryo geri yüklenir. Gerekçe: #338'de 9/10'luk ilk render iki düzeltme turunda 6'ya düştü, dosyalar üzerine yazıldığı için en iyi sürüm kayboldu. `studio.js`: 8+ puanda yalnız yerel ölçümle bulunan kritik sorun yeniden render ettirir; düzeltme istemi storyboard'un dilini korur (Türkçe video İngilizceye çevriliyordu).
- **Yeni dosya `services/devops/dev-history.js` + `dev_history` aracı (read, Nova'da):** git geçmişi haftalara bölünür, kullanıcı kararları `SESSION-HANDOFF.md` §1'den, dönüm noktaları bu belgenin başlıklarından; yerel, LLM'siz, gizli değer süzgecinden geçer. Gerekçe: belgeler ~600 KB ve 850+ commit; tek `file_read` ile taranamaz.
- **`longform_create` `facts` ve `lang`:** `facts` verilirse uzun video yazarı yalnız bu olgulardan bölüm bölüm yazar (`"dev_history"` kısayolu özeti sunucuda ekler); `lang: tr` Türkçe senaryo (önceden dil aktarılmıyordu).
- **Lens:** iş bileti ("ARKA PLANDA BASLADI") dayanak kaynağı sayılmaz (canlıda yanlış alarm ve anlamsız yanıt üretti).

- **2026-11-04 — `services/video/script-quality.js` (yeni dosya):** uzun video senaryosu render öncesi kalite adımı (kullanıcı kararı: "eleştirmen de dahil başlayalım"). Profil (social/explainer/presentation/personal/neutral; kanca, açık uç ve abonelik çağrısı yalnız sosyal profilde; belirsizse nötr), modelsiz dolgu/kalıp cümle listesi ve son 10 videoyla açılış benzerliği (YouTube seri üretim içerik riski), eleştirmen (tek çağrı: bölüm puanı, başlık vaadi, dolgu; en zayıf 3 bölüm sahne sayısı ve görseller korunarak yeniden yazılır, olgu eklenmez), yerel dinleme testi (Supertonic + yerel faster-whisper, buluta ses gitmez; yanlış duyulan sahne bir kez yeniden ifade edilir). Ayrı dosya: `longform.js` zaten büyük ve kurallar hem uzun hem ileride Studio videosunda kullanılacak. Kapatma: `MERGEN_SCRIPT_QUALITY=0`, yalnız dinleme `MERGEN_SCRIPT_LISTEN=0`. `voice-tr.transcribe` isteğe bağlı `lang` aldı (varsayılan Türkçe, eski davranış). Test `tests/script-quality.test.js`.

## 2026-11-05 — Hafıza bakımı (Mercury 2-1; kullanıcı kararı: "sekizinin hepsi", hafıza bakımı önce)

- **`services/core/contextual-mind/memory-maintenance.js` (yeni dosya):** mevcut Contextual Mind deposunun bakımı; yeni depo/tablo/zamanlayıcı yok. Önem (onay + tür + kullanım + güven, hesaplanır, saklanmaz), benzer kayıt birleştirme (aynı tür ve hassasiyet, token Jaccard ≥ 0,85; kalan: onaylı > güvenli > çok kullanılan > yeni; düşen `superseded`), eskime (model/araç çıkarımı, onaysız, 3'ten az kullanım, 120 gün dokunulmamış → `stale`), tür saklama süreleri (`applyRetention`, önceden yalnız HUD düğmesiyle çalışıyordu), eski `memories` tablosunda birebir tekrarların `unutuldu,birlesti` etiketlenmesi (ret kuralları hariç). Hiçbir şey silinmez; her adım `context_events` olayıdır. Gerekçe: Contextual Mind dosyaları tek işlevli küçük modüller; bakım ayrı modül olarak `index.js`'e üç yöntemle (`maintain`, `maintenanceDue`, `memorySummary`) bağlandı.
- Bağlam derleme seçilen kayıtların `use_count`/`last_used` değerini artırır (`store.touch`; `updated` değişmez, saklama yaşı içeriğe göre kalır).
- Düzeltme: `legacyMemories()` `unutuldu` etiketli eski kayıtları getirmiyordu ama süzmüyordu; `memory_forget` ile unutulan kayıt bağlama girebiliyordu.
- Günde bir otomatik tur (`app.js` `memory.maintenance`, açılıştan 5 dk sonra, 6 saatte bir 24 saat dolmuş mu bakar; kill switch'te atlar). Sohbet: `/hafıza` (özet; hassas kayıt içeriği yazılmaz), `/hafıza bakım`, `/hafıza unut <no>` — model çağrılmaz. HUD: `GET /api/mind/summary`, `POST /api/mind/maintenance` (yerel). Test: `tests/memory-maintenance.test.js`.

### 2026-11-05 gece — Mercury maddeleri (kullanıcı kararı 2026-11-05, karar 2)
- **`services/operator/taste.js` (yeni dosya):** tarz dosyası (`data/taste.md`). Profil (`profile.js`) olgu, üslup profili (`style-profile.js`) e-postadan ölçüm tutar; bu dosya kullanıcının kendi yazdığı serbest tarz tercihleridir. `/tarz` komutları modelsiz; talimata ≤700 karakter; gizli değer satırı alınmaz; çıkarılan satır `.bak`'a.
- **`tests/one-conversation.test.js`, `tests/token-saver-badkey.test.js` (yeni test dosyaları):** tek konuşma + bildirim yedeği; Token Saver + anahtarı reddedilen sağlayıcıyı atlama.
- Yeni dosya olmadan: tek konuşma (`agent.js` `ONE_CONVERSATION`, `hud-server.js /api/messages`), push yedeği (`core/push.js` `setFallback`), Token Saver (`cost-guard.js` `tokenSaver/budgetText`, `model-policy.js arbitrate`), bozuk anahtar (`llm.js` `badKeys`, `health-scan.js llmKeys`), Mergen Code doğrulama (`mergen-code.js recordTest`, `mergen-run.js`), telefon görselleri (`apps/hud/m.html`).

## 2026-11-05 akşam — Vizyon genişletme belgesi

- `docs/VIZYON-GENISLETME-2026-11.md` (yeni dosya): kullanıcı "hepsini yap, başlamadan araştır" dedi; onaylanan 8 özellik + Hermes/CORE/nanobot araştırmasından 6 yeni fikir ve uygulama sırası tek yerde. Kod değil, plan belgesi.

## 2026-11-05 gece — Canlı deneme motoru (vizyon #9)

- `services/operator/live-trial.js` (yeni dosya): öz değerlendirme yalnız modelin ilk araç seçimini, öz-deneme yalnız altyapıyı ölçüyordu; 2026-11-05 elle yapılan 16 isteklik sohbet denemesi 6 gerçek hata buldu. Bu modül aynı 16 isteği gerçek sohbet yolundan (`agent.handle`, kanal `trial`) geçirir; beklenen uzman/araç, dayanak denetimi (claim-check, Lens), ham araç kodu, süre ve dil yönünden puanlar; önceki turla karşılaştırır. Haftalık sağlık turunda, `live_trial` aracıyla (Lens; ağır iş) ve `POST /api/live-trial/run` (yalnız yerel) ile çalışır; başarısızlık/gerilemede `suggestions` kartı (`live_trial`).
- Deneme kanalı güvenliği (`agent.js`, `crew.js`): `trial` kanalında yan etkili araç çalışmaz (`DENEME KIPI`), onay isteği oluşmaz, geçmişe/hafızaya/başarı yollarına yazılmaz, medya hızlı yolu atlanır; uzmanlar kum havuzunda (`shadow`). Ajan yanıtı `trace` taşır (araçlar, uzmanlar, uzmanın araçları, dayanak düzeltmeleri); `/command` yanıtına girmez.
- Test: `tests/live-trial.test.js`.

## 2026-11-05 gece — En iyi yayın saati takvimde (vizyon #4)

- Yeni dosya yok. `growth-signals.calendarAdvice`: `social_calendar` artık planlı taslaklarla birlikte kanalın kendi videolarından (V7, yayın saatine göre izlenme) en iyi yayın dilimini döner; veri yetersizse saat uydurmaz, bunu söyler. YouTube API izleyicinin çevrimiçi saatini vermediği için (yalnız Studio arayüzü) kaynak budur. `social_calendar` yetenek listesinde (sosyal alanı, Echo). Test: `tests/post-time-calendar.test.js`.

## 2026-11-05 gece — Sonra oku listesi (vizyon #6)

- `services/operator/read-later.js` (yeni dosya): telefondan Paylaş ile gelen adres yalnız sohbet kutusuna düşüyordu; kaybolmayan liste ve "okumaya değer mi" özeti yoktu (`note_add` serbest metin, okunma durumu tutmaz). Tablo `read_later` (`CREATE TABLE IF NOT EXISTS`); modelsiz `/oku <adres> [not]`, "sonra oku:" / "read later:"; izleme parametreleri ve adresteki kimlik bilgisi atılır, yalnız http(s); okundu/arşiv, silme yok. `read_later` aracı (Atlas; okuma eylemleri `read`, ekleme/işaretleme `internal`), `digest` modele her öğeyi `web_fetch` ile okuyup özetleme yönergesi verir (sayfa dış içerik). Pazar günü ya da 7 gün bekleyen öğe varsa öneri kartı. Telefon Paylaş hedefi adresi `/oku ` ile kutuya yazar, göndermez. Test: `tests/read-later.test.js`.
## 2026-11-05 — Vizyon #1: çok dilli altyazı

- `services/video/caption-translate.js` (yeni dosya): İngilizce `captions.srt` → es/pt/de/fr/hi/ar/ja/tr çevirisi seçili dil modeliyle (`llm.chat`). Modele yalnız metin gider (numara/zaman gitmez), parça parça (40 blok / 6000 karakter) ve doğrulamalı (anahtarlar aynı, boş/zaman damgalı/salt sayı metin yok, bir yeniden deneme); sonunda iskelet girişle birebir değilse o dil başarısız, dosya yazılmaz. Mevcut `video-edit.js`/`subtitle_tool.py` yalnız Whisper ile altyazı üretiyor ve yakıyor; çeviri ve yükleme parçası yoktu, bu yüzden ayrı küçük modül.
- `services/youtube.js` `uploadCaptions(videoId, file, slot, lang='en', name)`: geriye uyumlu dil parametresi (parça adı dilin yerel adı).
- `youtube_publish` İngilizce + doğrulanmış çeviri parçalarını yükler (aynı yayın onayı); `subtitle_translate` (internal, yükleme yok) ve `youtube_captions_upload` (external, onay kuyruğu; `youtube_` adı kalıcı izne açılmaz) araçları; Nova/Echo ve yetenek dökümüne atandı. Test: `tests/caption-translate.test.js`.

## 2026-11-05 — Vizyon #2: videoda kaynakça ve QC uyarısı

- `services/video/source-credits.js` (yeni dosya, saf): uzun video hattının `sources` aşamasındaki kaynaklar (`pipeline_jobs.data.sources`, yoksa `provenance.json`) YouTube açıklamasına "Sources:" bölümü olarak taşınır (tekil, yalnız http(s), en çok 15 kaynak / 1200 karakter; açıklamada zaten varsa eklenmez). Senaryodaki olgu iddiaları (11+ sayı, yüzde, ondalık, yıl, özel ad) kaynak metinleriyle (başlık, adres, varsa özet/alıntı alanları) karşılaştırılır. Mevcut metadata taslağı aynı bölümü kullanır (`longform-pipeline.js`); yayın `youtube_publish` uzun videoda ekler.
- `services/creator/quality-gate.js`: yeni `citations` denetimi; eşleşmeyen iddia **uyarı** (verdict `review`), engellemez. Test: `tests/source-credits.test.js`.
## 2026-11-05 — Vizyon #8 döviz çevirme (`fx_convert`)

- `services/operator/fx.js` (yeni dosya): canlı denemede "1250 euro kaç TL" 107 sn sürdü (araç yoktu, Markets web'de 10 kez aradı). Anahtarsız, salt-okunur resmi kaynaklar: TRY çiftinde TCMB `today.xml` (alış/satış ortası, alış ve satış da verilir), olmazsa ve diğer çiftlerde ECB `eurofxref-daily.xml`. Gün içi önbellek (aynı gün, en çok 6 saat); yanıtta kaynak ve kur tarihi; altın/gümüş için `FX_NO_SOURCE` ("kaynak yok", değer uydurulmaz). Dış istek `egress-log` yeni tür `fx_rates` (yalnız sayaç).
- Yönlendirme: `agent.js` medya hızlı yolunun yanına kesin döviz sorusu için modelsiz hızlı yol (`fx.intent`; belirsiz cümle ve altın eşleşmez, hata olursa modele düşer). `crew.js`: `fx_convert` ana Mergen çekirdeğinde (listelerin sonuna), Markets `EXTRA`'da; Markets brief'i fiat kurunda `web_search` yerine `fx_convert` der. `capabilities.js`: yeni alan `fx` → `self`. Test: `tests/fx.test.js`.

## 2026-11-05 — Vizyon #5 fiyat alarmı (`price_watch`)

- `services/operator/price-watch.js` (yeni dosya): "şu ürün X'in altına inerse haber ver". Ürün adresi + hedef fiyat `ops_state 'priceWatches'` içinde (yeni tablo yok). Günlük tur **mevcut zamanlayıcıdan**: tek `schedules` satırı (`[PRICE_WATCH]`, 10:17), `scheduler.js`'te rutin/flow kancalarının yanına tek kanca; sohbet modeli çağrılmaz, sessiz saat ve kill switch zamanlayıcıda (modül de denetler). Sayfa yalnız GET ile okunur (satın alma, form, giriş yok); dış içerik injection kalkanından geçer, karantina kararında fiyat yazılmaz; fiyat yalnız yapısal işaretlemeden (JSON-LD, meta, itemprop) sayı olarak alınır, sayfa metni bildirime/modele gitmez. Eşik aşağı geçilince `notify` ile bir kez haber verilir; fiyat yeniden yükselirse alarm yeniden kurulur. Liste boşalınca günlük satır devre dışı kalır (silinmez). Dış istek sayacı `page_fetch`.
- Kayıt: `tools.js` (`TOOLS`), `crew.js` Sage `EXTRA`, `capabilities.js` alan `price` → `sales`. Test: `tests/price-watch.test.js`.

## 2026-11-05 — Vizyon #7 son tarih yakalama (`deadlines`)

- `services/operator/deadlines.js` (yeni dosya): e-posta ve eklenen belgelerdeki resmî son tarihler (son ödeme, son teslim, son başvuru, vade, due date). `mail-insights` ve `promises` incelendi: mail-insights dil modeliyle abonelik/kargo, promises kişi sözü çıkarır; bu iş ayrı ama ikisinin altyapısını kullanır (Gmail okuma aracı `MI.pickSearch`, TR tarih ayrıştırma `promises.parseDue`). Çıkarım yerel ve kural tabanlı (e-posta modele gitmez); yalnız anahtar söz + açık tarih (tahmin yok, geçmiş ve 365 günden uzak tarih alınmaz). Dış içerik injection kalkanından geçer, karantina kararındaki metin atlanır; gizli değer içeren kayıt yazılmaz. Veri `data/deadlines.json`.
- Öneri: proaktif kart `deadline_found` (`proactive.js` → `suggestions.js`), eylemi kullanıcının göndereceği hatırlatıcı isteği; Mergen kendiliğinden hatırlatıcı kurmaz. Proaktif tur 12 saatte bir Gmail'i tarar. `mail_insights_scan kind=deadlines` aynı taramayı çağırır; ekler için `deadlines action=attachment`. Kayıt: `tools.js`, `crew.js` Sage `EXTRA`, `capabilities.js` alan `deadlines` → `sales`. Test: `tests/deadlines.test.js`.
## 2026-11-05 gece — Vizyon #14 OpenAI uyumlu yerel uç (kullanıcı onayı: 10, 11, 12, 14 lansmandan önce)

- **`services/openai-compat.js` (yeni dosya):** OpenAI istek/yanıt biçimi, anahtar (mevcut `api_keys` tablosu, kapsam `openai`, yalnız SHA-256 özeti, sabit zamanlı karşılaştırma), dakika ve eşzamanlılık sınırı. Ajan yolunu değiştirmez: `agent.handle(..., { channel: 'openai', persist: false })`. Ayrı modül, çünkü biçim çevirisi HUD sunucusunu şişirirdi ve testte saf işlevler gerekiyor.
- **`services/hud/routes-openai.js` (yeni dosya):** `GET /v1/models`, `POST /v1/chat/completions` (akışsız + SSE), yerel `GET /api/openai-compat/status`, `POST /api/openai-compat/key`. Mevcut router deseni; `hud-server.js` yalnız `ROUTE_MODULES` sonuna `'openai'`.
- Ayar `api.openai_compat` (`settings-catalog.js`; varsayılan kapalı, açmak yalnız yerel HUD, kapatmak araçtan da). `guard.AUTONOMOUS_CHANNELS`'a `openai` eklendi (istemci uygulama insan sayılmaz). Kurulum sayfasına anahtar düğmesi. `capabilities.FEATURES` sonuna bir satır. Belge `docs/OPENAI-COMPAT.md`, test `tests/openai-compat.test.js`.

## 2026-11-05 gece — Vizyon #10 ajan içe aktarma + #11 agentskills uyumu

- **`services/skills/agent-import.js` (yeni dosya):** Claude Code (`~/.claude/CLAUDE.md`, otomatik hafıza `projects/*/memory/*.md`), Codex (`~/.codex/AGENTS.md`), OpenClaw (`workspace/USER.md`, `MEMORY.md`, `memory/*.md`) ve Hermes (`memories/MEMORY.md`, `USER.md`) dosyalarını yalnız okuyarak madde madde önizler; kullanıcı seçer. Ayrı modül, çünkü skill taraması (`skill-scan.js`) SKILL.md'ye, bu modül hafıza maddelerine bakar; ikisi farklı yazma kapısına gider. Kimlik/oturum/kimlik bilgisi/geçmiş/ayar dosyaları ad deseniyle hiç açılmaz; sembolik bağlantı izlenmez; istemci yalnız madde kimliği gönderir. Gizli değer ve injection kararlı madde alınmaz; şüpheli madde karantinaya; temiz madde Contextual Mind gateway'inden (`sourceKind: 'legacy'`, anahtar `import:<id>`, yinelenmez).
- `skill-scan.js` kaynaklarına OpenClaw ve Hermes (kategori klasörlü, `two`) eklendi; skill'ler mevcut kalkan + kum havuzu + onay yolundan geçer.
- #11: `store.exportSkillMd(name, { format: 'agentskills' })` (üst düzeyde yalnız spec alanları, Mergen anahtarları `metadata:` altında); `parseSkillMd` `metadata.mergen-tools/mergen-schedule` okur (Hermes Skills Hub'dan indirilen SKILL.md/zip mevcut içe aktarmayla alınır; ağdan indirme yok). Mağaza sayfası: "Başka asistandan geçiş (hafıza)" bölümü, dışa aktarma düğmesi agentskills biçiminde. Test `tests/agent-import.test.js`.

## 2026-11-05 gece — Vizyon #12 `/goal` kalıcı hedef

- **`services/operator/goals.js` (yeni dosya):** `goals` ve `goal_log` tabloları (`CREATE TABLE IF NOT EXISTS`, yeniden başlatmada oluşur), `/goal <hedef>`, `/goal durum [no]`, `/goal iptal [no]` (İngilizce `status`/`cancel`, `/hedef` eşdeğeri) modelsiz komutlar. Ayrı modül, çünkü hedef kaydı, sınırları ve adım talimatı ne zamanlayıcıya ne ajana ait; ikisi yalnız tek satırla çağırır.
- İkinci zamanlayıcı yok: `core/scheduler.js` `tick` sonunda `goals.tick` sırası gelen **tek** hedef adımını mevcut ajan yolundan (`agent.handle`, kanal `goal`, `persist:false`) çalıştırır. `goal` kanalı `guard.AUTONOMOUS_CHANNELS`'ta: bilgisayar/tarayıcı eylemi birebir onaya düşer, dış adım onay kuyruğuna. Onay bekleyen adımda hedef bekler (24 saatte karar yoksa takıldı). Sınırlar: adım (12, en çok 30), tahmini maliyet (0,50 $, en çok 5 $; `workflow-cost` ölçümü), en çok 3 etkin hedef, adımlar arası 10 dk, 7 gün; kill switch, test modu, sessiz saat ve meşgul iş şeridinde adım yok. Hedefi yalnız insan kanalı açar. `GOAL_DONE` / `GOAL_STUCK: neden` işaretiyle tamam/takıldı; bildirim mevcut `notify` ile.
- `agent.js` `handle` başına bir satır, `capabilities.FEATURES` sonuna bir satır. Test `tests/goals.test.js`.

## 2026-11-06 — Kopya oturumlardan alınanlar ve kaynakça kararı

- Yeni dosya yok. Masaüstü mesajı aynı özellikleri ayrı oturumlarda tekrar yapmıştı (kullanıcı kararı: karşılaştır, iyiyi al, sil). Alınanlar: `fx.js` altın (gram/ons; Binance PAXG/USDT, anahtarsız, 5 dk önbellek, "yaklaşık has altın" notu, kaynak yanıt vermezse uydurmaz; gümüş hâlâ "kaynak yok"); `self-test.html` canlı deneme bölümü (son sonuç + "Şimdi dene", yalnız yerel).
- Kaynakça QC (kullanıcı kararı 2026-11-06): kaynakların yalnız başlık/adresi varsa olgu eşleşmesi yapılmaz (`source-credits.canCheck`, gövde metni ≥200 karakter); kalite kapısı uyarı yerine bilgi satırı yazar. "Sources" açıklama bölümü aynen kalır.

## 2026-11-06 — Lansman hazırlığı: tek tıkla kurulum (G2), İngilizce README, site iskeleti

- `install.ps1` + `Install-Mergen.cmd` (yeni dosyalar): lansman kapısı G2. Yönetici izni yok; Node 24+ yoksa sabit sürüm taşınabilir Node Node.js'in resmî sitesinden SHA-256 doğrulamasıyla `runtime\node` içine (depoya girmez); `npm ci --ignore-scripts`; `.env` örnekten (üstüne yazmaz); isteğe bağlı Python; kullanıcı kısayolları; başlatıp `/welcome`. `-DryRun`. Temiz kopyada uçtan uca denendi. Aynı denemede bulunan hata: test modunda DB dosyası yoksa açılış çöküyordu → `db.js` bellekte boş DB (`MEM_TEST`). Test: `tests/installer.test.js`.
- `README.md` artık İngilizce ana dosya (Türkçesi `README.tr.md`); `docs/INSTALL.md` tek tıkla kurulumla başlar.
- `site/` (yeni klasör): lansman planı §5 site iskeleti; tek `index.html`, statik, çerezsiz, dış betik/yazı tipi/sayaç yok, HUD koyu marka kimliği; bağlantılar yayından önce `LINKS`'e yazılır, boşsa gizli. Test: `tests/site.test.js`.

## 2026-11-06 — Sesle kurulum, 12 dil (docs/LANSMAN-TASARIM-PLANI.md §1, adım 1–4)

- `apps/hud/assets/welcome-i18n.js` (yeni dosya): kurulum sihirbazının 12 dil sözlüğü (satır biçimi hud-i18n ROWS ile aynı); `scripts/i18n-coverage.js --page welcome.html` her dilde 0 eksik. Ana HUD kataloğuna dokunmamak için sayfaya özel.
- `services/onboarding-voice.js` (yeni dosya): modelsiz çok dilli ayrıştırıcı (evet/hayır/geri/tekrar/atla/devam/sesi kapat, "adım …" kalıpları, saat/sayı, seçenek eşleme); rehberli eşliğin `CONTROL` sözlüğünü yeniden kullanır. Test: `tests/onboarding-voice.test.js` (yeni dosya).
- `welcome.html`: dil HUD tercihinden / tarayıcı-Windows dilinden otomatik, sayfada dil seçici (HUD tercihine de yazar), Arapçada sağdan sola; saat dilimi otomatik, ad (Windows hesabı) ve şehir (saat diliminden) yalnız "kullan" düğmesiyle; isteğe bağlı "Sesle kur": yerel ses okur, yerel tanıma dinler, her yanıt geri okunur, anahtar adımında mikrofon açılmaz, ses yoksa tıklamalı akış. Yalnız yerel uçlar `routes-ops.js`: `/api/onboarding/detect|listen|understand`.

## 2026-11-06 akşam — Akşam İş Planı Tamamlandı (10d, 10c, 10a, 1, 2, 10b, 3, 4, 5, 6, 7, 8, 9)

- **10d + 10c Karakter & Slogan:** Kullanıcının V2 karakter kitabı (`docs/KARAKTER-KONSEPT.md`) ve lansman tasarım planı korundu. `site/assets/character/` altına yerel Python/Pillow ile optimize edilmiş webp dosyaları (`hero.webp`, `approval.webp`, `emblem.webp`) ve sosyal medya için `og.png` üretildi. Eski ham konseptler `mergen hero/eski-konseptler/` klasörüne taşındı. Slogan olarak kullanıcı kararıyla kesin **"Asks. Acts. Proves."** kilitlendi ("Never misses" kaldırıldı).
- **10a Nixy Dili İzolasyonu:** `apps/hud/assets/hud-i18n.js` içindeki `apply()` fonksiyonunun her sayfa açılışında sunucuya `/api/companion/lang` yazması engellendi. Dil senkronizasyonu yalnız kullanıcının bilinçli tercihte bulunduğu `setUserLang()` çağrısına bağlandı.
- **1 i18n Çalışma Zamanı Taraması:** `scripts/i18n-runtime-scan.js` (yeni dosya) eklendi; 47 HUD sayfasının çalışma zamanı DOM ve API uçlarındaki Türkçe metin kaçaklarını tarar; 12 dilde 0 eksik doğrulandı.
- **2 Sesli Kurulum Deneme Bulguları:** `welcome.html` ve sesli kurulum motorundaki deneme bulguları giderildi; kurulum tamamlanmadan gerçek kullanıcı profili üzerine yazılmaması sağlandı.
- **10b Ses Gecikme Ölçümü:** `scripts/voice-latency.js` (yeni dosya) eklendi; yerel ses tanıma ve sentez gecikmeleri ölçülerek raporlandı.
- **3 Hesaplar ve Bağlantılar Rehberi:** `apps/hud/assets/hud-guide-accounts.js` ve `apps/hud/assets/hud-guide-integrations.js` (yeni dosyalar) eklendi; kullanıcılara hesap ve bağlantı kurulumunda Nixy'nin sesli rehberlik sunması sağlandı.
- **4 İş Bitti Kartı Eylemi:** `apps/hud/assets/hud-jobs.js` ve `services/outputs.js` güncellendi; tamamlanan render/iş bildirim kartına tıklandığında ilgili video çıktısının modal oynatıcıda doğrudan açılması ve sayfa yönlendirmesi sağlandı.
- **5 Tur ve Yetenekler Sadeleştirmesi:** `/tour` 8 odaklı durağa sadeleştirildi; `/capabilities` 5 ana yetenek kategorisinde güncellendi.
- **6 Menü Birleştirmesi:** Event feed ve Meeting companion menü yapısında tek giriş altında toplandı.
- **7 Telefon Sayfası Uyumluluğu:** `m.html` telefon sayfası sekme uyumluluğu ve ekran görünüm bulguları düzeltildi.
- **8 Sayfa Envanteri ve Sadeleştirme:** `docs/SAYFA-ENVANTERI-2026-11-06.md` (yeni dosya) ile 47 HUD sayfasının tamamı envanterlendi. Üst menü ≤ 7 düğmeye, çekmece ≤ 22 girişe sadeleştirildi; eski 47 route'un tamamı 200 dönecek şekilde geriye dönük uyumlu korundu.
- **9 Video Render Koruması:** `services/core/render-guard.js` (yeni dosya), `scripts/restart-mergen.ps1` güncellemesi ve `tests/restart-render-guard.test.js` (yeni dosya) eklendi. Yeniden başlatma öncesinde çalışan video render veya aktif ffmpeg/render süreci varsa işlem güvenle durdurulur ve "Suren video render isi var; Mergen yeniden baslatilamaz." uyarısı verilir.

## 2026-11-07 — Denetim ve sayfa sadeleştirmesi (plan 8c) başladı
- `scripts/i18n-add-pairs.js` (yeni): sadeleştirmede doğan yeni metinleri `hud-i18n-pages.js` sonuna [tr, en] çifti olarak ekler ve 10 dil dosyasına aynı sıra numarasıyla çeviriyi yazar. Dil dosyaları sıra numarasıyla eşleştiği için elle eklemek hataya açıktı. Girdi: `[{tr, en, es, fr, de, it, pt, ru, ar, ja, ko, zh-CN}]` JSON. Var olan Türkçe metni yeniden eklemez.
- `apps/hud/accounts.html` sadeleşti (`a607785`).

## 2026-11-08 — Plan 8c sekme birleştirme
- `apps/hud/assets/hud-tabs.js` (yeni): menüde tek girişi olan sayfa gruplarının (Onaylar, Günün özeti, Ürünler ve gelir, Beceriler, Otomasyonlar, İzinler, Hesaplar, Gizlilik) sayfaları arasında sayfanın başında ortak sekme şeridi. Gerekçe: plan §8b "birleştirme = menüde tek giriş + ortak sekme şeridi"; aynı şeridi 22 sayfada ayrı ayrı yazmamak için `video-path.js` desenindeki tek dosya. Sayfa, route ve URL silinmedi; ağ isteği ve depolama yok. Sayfa adları ana katalogdan (`MergenI18n.t`), grup adları dosyadaki 12 dilli tablodan. Test: `tests/hud-tabs.test.js`.

## 2026-11-08 — Sesli kurulum deneme betiği (C3)
- `scripts/onboarding-voice-trial.js` (yeni): plan `docs/IS-PLANI-2026-11-06-AKSAM.md` §2 deneme betiği (2026-11-07 denetiminde eksik bulundu). Her vaka yerel ses üretimi → yerel tanıma → modelsiz ayrıştırıcı; yalnız 127.0.0.1/localhost uçları, profil kaydetmez, dosya yazmaz, adı yazdırmaz. `--offline` HUD olmadan yalnız ayrıştırıcıyı dener; `--json`, `--lang`. Zorunlu 13 vaka (ad onayı, evet/hayır, saat, komutlar) + bilgi amaçlı 5 serbest ad vakası; tanıma süresi medyan/en çok raporlanır.

## 2026-11-09 — Altı Yeni Video Türü ve Otonom Sistem Entegrasyonu (V0 - V7)

- **V0 Envanter & Mimari Eşleme (`30889fe`):** 15 mevcut bileşenin (`studio.py`, `visual-planner.js`, `generated-visuals.js`, `longform-pipeline.js`, `longform.js`, `studio/longform.py`, `studio-render.js`, `render-ticket.js`, `render_ticket.py`, `render-guard.js`, `jobs.js`, `subtitle_tool.py`, `ui-act.js`, `ui_read.py`, `screen-tutor.js`) envanteri ve `docs/VIDEO-TYPES.md` başında eşleme tablosu hazırlandı. *(Not: Önceki taslakta sehven yer alan `54d1d93` placeholder hash'i düzeltildi).*
- **V1 Kinetik Yazı (`a055ec5`, `kinetic`):** `align_words` kelime zamanlamasıyla sözcük sözcük hareket eden yay animasyonlu büyük yazı; bu sahnede standart alt altyazı bastırıldı; marka paleti ve fontları; 9:16 ve 16:9 uyumlu. Test: `tests/video-types-v1-kinetic.test.js` (18/18). *(Not: Önceki taslakta sehven yer alan `9f548f0` placeholder hash'i düzeltildi).*
- **V2 Hareketli Bilgi Grafiği & Animasyonlu Sayaç (`b002a48`, `chart` & `stat`):** Storyboard'dan gelen yerel veriyle büyüyen çubuk, çizilen çizgi ve pasta grafikleri; 0'dan hedefe animasyonlu sayaç; harici ağ çağrısı yok. Test: `tests/video-types-v2-infographics.test.js` (8/8).
- **V3 Beyaz Tahta / Şema Anlatımı (`6143d15`, `diagram`):** Düğüm/kenar yapısıyla sırayla çizilen kutu ve oklar; otomatik katmanlı yerleşim (en çok 12 düğüm). Test: `tests/video-types-v3-diagram.test.js` (8/8).
- **V4 Kodla Çizilen Animasyon (`80fbeba`, `code_anim`):** Playwright headless Chromium kum havuzunda ağ kesinlikle kapalı (`page.route('**/*', abort)`), dış URL/fetch/XHR/WebSocket/import/iframe/script-src reddedilir (reddedilen karta düşer), 60 KB boyut sınırı, deterministik kare ilerletme (`getAnimations()`). Test: `tests/video-types-v4-code-anim.test.js` (8/8).
- **V5 Podcast Ses Kartı (`a8e321b`, `audiogram`):** Kullanıcı ses dosyasından RMS dalga formu, konuşmacı adı, kayan sözcük zamanlı altyazı ile video üretimi; `audiogram_make` aracı (`tools.js` internal, `jobs.js` HEAVY, `crew.js` EXTRA.studio). Test: `tests/video-types-v5-audiogram.test.js` (8/8).
- **V6 Ekran Kaydı Öğreticisi (`81970d1`, `screen_tutorial`):** Web için `DemoBG` adım adım anlatım ve vurgu çerçeveleri; masaüstü için ffmpeg `gdigrab` ile yalnız seçilen tek pencere (`-i desktop` kesinlikle yasak), öncesinde birebir onay kartı (risk `write`), K0 uygulamalarıyla sınırlı, parola veya Mergen Kasa alanında kaydı otomatik durdurma (`SENSITIVE_ABORT`). Test: `tests/video-types-v6-screen-tutorial.test.js` (8/8).
- **V7 Mergen'e Öğretme ve Sistem Entegrasyonu (`c575692`):**
  - `services/video/visual-planner.js`: `auto` kipi sahne anlatımından (`scene.say`) metrik/yüzde (`stat`/`chart`), süreç/mimari (`diagram`), slogan/ana fikir (`kinetic`), algoritma/kod (`code_anim`), ses dosyası (`audiogram`) ve yazılım rehberi (`screen_tutorial`) türlerini otonom seçer. Tür bazlı render süre maliyeti hesabı (`estimated_render_minutes`).
  - `services/video/generated-visuals.js`: `PROMPT_NOTE.auto` 6 yeni türü ve ne zaman seçileceklerini dil modeline açıklar.
  - `services/core/capabilities.js`: `video-types` özelliği `FEATURES` listesine kaydedildi (`needs: ['video_studio_render', 'align_words', 'visual-planner']`); `capabilities.audit` 0 hata/0 yetim araçla temiz.
  - `apps/hud/longform.html` & `apps/hud/assets/hud-i18n.js`: Kurgu seçici ve zaman çizelgesi rozetleri 6 yeni türle genişletildi; 12 dilde eksiksiz çeviri satırları eklendi.
  - Test: `tests/video-types-integration.test.js`.

## 2026-11-09 — Milestone V8: Üretim Sürümü Nihai Denetim Raporu ve Doğrulama

Altı yeni video türünün (`kinetic`, `chart`/`stat`, `diagram`, `code_anim`, `audiogram`, `screen_tutorial`) Mergen OS üretim video hattına entegrasyonu, Generation 2 denetim düzeltmeleri ve Milestone V8 üretim öncesi nihai doğrulama süreci başarıyla tamamlandı.

### 1. Doğrulanmış Git Taahhüt Geçmişi (V0 – V7 ve Denetim Düzeltmeleri)

Tüm geliştirme `ajan/2026-11-09` dalında yürütülmüş, ana dala (`main`) doğrudan merge veya uzak depoya push yapılmamıştır.

#### V0–V7 Faz Commit'leri
| Faz | Kısa Hash | Tam Commit Hash | Tarih (ISO) | Başlık |
|---|---|---|---|---|
| **V0** | `30889fe` | `30889fe7ff22b9948863298748b072767ccd879c` | 2026-11-09 09:25:44 +0300 | `docs(video): v0 envanter ve mimari esleme tablosu` |
| **V1** | `a055ec5` | `a055ec53a65bbd112198890aee81269cd6e69343` | 2026-11-09 09:58:15 +0300 | `feat(video): v1 kinetik yazi sahne cizicisi ve entegrasyonu` |
| **V2** | `b002a48` | `b002a487413c8951aad877a4556303f2fb900160` | 2026-11-09 10:16:36 +0300 | `feat(video): v2 hareketli bilgi grafigi ve animasyonlu sayac` |
| **V3** | `6143d15` | `6143d15198633e5673ca6f25eb187e0577689548` | 2026-11-09 10:32:45 +0300 | `feat(video): v3 beyaz tahta ve sema anlatimi cizicisi` |
| **V4** | `80fbeba` | `80fbebae5314905f49187fc390831eaa04325be5` | 2026-11-09 10:53:56 +0300 | `feat(video): v4 kodla cizilen animasyon sahneleri ve kum havuzu` |
| **V5** | `a8e321b` | `a8e321b8a4bc419d1019815e7e51714c0f2aa2ac` | 2026-11-09 11:24:43 +0300 | `feat(video): v5 podcast ses karti ve audiogram araci` |
| **V6** | `81970d1` | `81970d100bf3ea9afae7973903209f73290aaafc` | 2026-11-09 11:41:29 +0300 | `feat(video): v6 ekran kaydi ogreticisi ve gizlilik korumasi` |
| **V7** | `c575692` | `c5756929d4a457e192945f6d22e237dd9ffb1601` | 2026-11-09 12:01:56 +0300 | `feat(video): v7 otonom secim, sistem kayitlari, hud i18n ve belgeler` |

#### Denetim ve Düzeltme Commit'leri (Generation 2)
| Adım | Kısa Hash | Tam Commit Hash | Tarih (ISO) | Başlık ve Kapsam |
|---|---|---|---|---|
| **Devir** | `e310143` | `e31014381ec5c55eb4711f16e8f1298aaf60cf10` | 2026-11-09 12:23:00 +0300 | `docs(ajan): V-D video turleri denetim duzeltmeleri devir metni` |
| **Fix 1** | `be609ce` | `be609ce9accd4f694f3b099354ac5a548a069ccb` | 2026-11-09 13:54:07 +0300 | `fix(test): test-isolation, visual-planner ve capabilities uyumlulugu` (`helpers/env` izolasyonu, `studio/longform.py` exact line restorasyonu) |
| **Fix 2** | `2396356` | `23963568c23f0e5397098de8ae176a49f7a79e9c` | 2026-11-09 13:59:05 +0300 | `fix(i18n): longform.html 12 dilde ceviri tamamlama` (`scripts/i18n-coverage.js` 0 eksik) |
| **Fix 3** | `1c7ce78` | `1c7ce78b6469276da2e6c9cb3fc32dc2a9f65091` | 2026-11-09 14:17:50 +0300 | `fix(studio): stat formatinda ondalik, para ve yuzde sayac duzeltmesi` (`$2.5M` formatı, multi-frame ölçek çarpanı) |
| **Fix 4** | `c3e65ce` | `c3e65cef32dc029c01ef95fd45d091d130e81421` | 2026-11-09 14:32:13 +0300 | `fix(studio): sema anlatiminda baslik alani ayrilmasi ve cakismama garantisi` (dinamik başlık yüksekliği, ≥35px dikey boşluk) |
| **Fix 5** | `7a3d0cf` | `7a3d0cfba8c06ebf80dbda3f072f6a1ecc0ed56c` | 2026-11-09 14:51:43 +0300 | `feat(video): code_anim icin secili dil modeli cagrisi ve uc gercek animasyon ornegi` (karakter yürüyüşü, Mergen logosu, buluta veri akışı) |
| **Fix 6** | `c2c49b2` | `c2c49b2185038c114389df0f46c6fc353d2e9c1e` | 2026-11-09 15:10:00 +0300 | `fix(video): screen_tutorial Not Defteri masaustu ornegi ve yerel HUD adresi` (gerçek K0 Not Defteri, `mergen.local` kaldırılması, loopback `http://127.0.0.1:3000/`) |

#### Belgelendirme İstisna Notu (Discrepancy Remediation)
V7 aşamasında `docs/IMPLEMENTATION-STATUS.md` dosyasına sehven geçici placeholder olarak girilen `54d1d93` ve `9f548f0` hash değerlerinin Git ağacında bulunmadığı tespit edilmiş; gerçek commit hash'leri olan `30889fe` (V0) ve `a055ec5` (V1) ile düzeltilmiştir.

---

### 2. V0 Kesin Mimari Eşleme Tablosu (Verbatim Excerpt from `docs/VIDEO-TYPES.md`)

| Video Türü | `visual.type` / Araç Adı | İnşa Edildiği Mevcut Bileşenler | Yapılacak Genişletme ve Entegrasyon Mekaniği | Çıktı Formatı ve Güvenlik Sınırları |
|---|---|---|---|---|
| **V1 — Kinetik Yazı** | `visual.type = "kinetic"` | `studio/studio.py` (`draw_card`, `calculate_spring_bounce`, `BrandBG`), `studio/subtitle_tool.py` (`align_words`) | `studio.py` render döngüsüne yeni `kinetic` çizicisi eklenir. `align_words` zamanlamalarıyla kelimeler yaylanarak girer (`calculate_spring_bounce`), vurgu sözcüğü `ch["accent"]` renginde büyür. Alt altyazı (`draw_subs`) bu sahnede kapatılır. | 9:16 ve 16:9; marka yazı tipi (`Montserrat.ttf`); ağ yok. |
| **V2 — Hareketli Bilgi Grafiği** | `visual.type = "chart"`, `visual.type = "stat"` | `studio/studio.py` (`draw_chart`, `draw_card`), `services/video/visual-planner.js` | `draw_chart` Binance bağımlılığından kurtarılır; storyboard'dan gelen yerel `kind: bar\|line\|pie`, `series`, `labels` verisiyle çizilir (büyüyen çubuk, soldan sağa çizgi, açılan dilim). `stat` için rakam sayacı genişletilir (ondalık, para birimi, yüzde). Planner sayı içeren metinlerde bu türü seçer. | Ağdan veri çekilmez; harita yok; salt yerel storyboard verisi. |
| **V3 — Şema Anlatımı** | `visual.type = "diagram"` | `studio/studio.py` (`draw_card["diagram"]`), `studio/longform.py`, `services/longform.js` | Mevcut `diagram` kutu yapısı `nodes` (`id`, `label`), `edges` (`from`, `to`, `label`) ve `steps` yapısıyla zenginleştirilir. Anlatım zamanına göre kutular belirir, oklar uzar. En çok 12 düğüm katmanlı otomatik yerleşim. | Katmanlı düğüm/ok grafiği; 12 düğüm sınırı; yerel Pillow vektör çizimi. |
| **V4 — Kodla Çizilen Animasyon** | `visual.type = "code_anim"` | `services/core/llm.js`, `studio/studio.py` (`DemoBG`), Playwright Chromium, `services/video/studio-render.js` | Dil modeli sahne için tek dosyalık HTML/SVG animasyonu üretir. Storyboard'a yazılır. `studio.py` Playwright headless Chromium ile ağ kapalı açar, `document.getAnimations()` ile `currentTime` kare kare ilerleterek deterministik yakalar. Hatalı/reddedilen kod karta düşer. | `page.route('**/*', abort)`; dış URL, fetch, ws, import, iframe, script src yasak; <= 60 KB limit; eval/exec yasak; render durmaz (karta düşer). |
| **V5 — Podcast Ses Kartı** | `audiogram_make` (araç), `visual.type = "audiogram"` | `studio/subtitle_tool.py` (`chunk_words`, faster-whisper), `studio/studio.py` (ffmpeg, Pillow), `services/core/jobs.js` (`HEAVY`), `services/core/tools.js` | Kullanıcı ses dosyasından ses dalgası (numpy/ffmpeg `showwaves`), konuşmacı adı, kayan sözcük zamanlı altyazı ve isteğe bağlı kapak görseliyle yerel MP4 video üretimi. Ayrı bir araç olarak `services/core/tools.js`'e eklenir, `jobs.js` `HEAVY` listesine alınır. | Risk: `internal` (yerel yazma); çıktı `workspace/`; dışa yükleme/paylaşım yok. |
| **V6 — Ekran Kaydı Öğreticisi** | `screen_tutorial_make` / `visual.type = "screen_tutorial"` | `studio/studio.py` (`DemoBG`), `services/operator/ui-act.js`, `sidecars/ui_read.py`, `services/operator/screen-tutor.js`, ffmpeg `gdigrab` | **Web:** `DemoBG` adım adım anlatım, imleç gezinmesi, `screen-tutor` kutularıyla vurgu çerçevesi ve adım başlığıyla geliştirilir. **Masaüstü:** ffmpeg `gdigrab title=` ile seçilen tek pencere kaydedilir; adımlar `ui-act` K0 ile yürütülür. Kayıt öncesi risk `write` onay kartı. Parola alanında otomatik durma. | Tek pencere kaydı; tam masaüstü yasak; parola/kasa alanında auto-stop; birebir onay kartı (risk `write`); K0 allowlist. |

---

### 3. Doğrulanmış Test Metrikleri ve Kapsam

- **Tüm Depo Test Paketi (`npm test` / `node scripts/test-report.js`):**
  - Toplam Test Dosyası: 178 test dosyası
  - Toplam Test Sayısı: 2.035
  - Başarılı (Pass): 2.035 (%100 yeşil)
  - Başarısız (Fail): 0
  - Atlanan (Skipped): 0
  - İptal Edilen (Cancelled): 0
  - Çıkış Kodu (Exit Code): 0
  - Süre: ~95-104 saniye
- **Video Türleri Özel Test Paketi (`node --test tests/video-types-*.test.js`):**
  - Toplam Test Dosyası: 8 test dosyası
  - Toplam Test Sayısı: 80
  - Başarılı (Pass): 80 (%100 yeşil)
  - Başarısız (Fail): 0
  - Dosya bazlı dağılım:
    - `tests/video-types-schema.test.js`: 11 test
    - `tests/video-types-v1-kinetic.test.js`: 18 test
    - `tests/video-types-v2-infographics.test.js`: 9 test
    - `tests/video-types-v3-diagram.test.js`: 9 test
    - `tests/video-types-v4-code-anim.test.js`: 11 test
    - `tests/video-types-v5-audiogram.test.js`: 8 test
    - `tests/video-types-v6-screen-tutorial.test.js`: 8 test
    - `tests/video-types-integration.test.js`: 6 test

---

### 4. Örnek Medya Envanteri (`workspace/video-types-samples/`)

Tüm 9 video örneği ve eşlik eden hero frame PNG dosyaları `ffprobe` ile doğrulanmış olup [5.0, 10.0] saniye süre kuralına eksiksiz uymaktadır:

| # | Örnek Dosyası | Tür / visual.type | MP4 Boyutu | Süre | Çözünürlük | En-Boy | FPS | Video / Ses Kodek | Hero Frame PNG | PNG Boyutu | Hero Frame Detayı |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `kinetic.mp4` | `kinetic` | 4.056.472 B | 6,00 sn | 1080x1920 | 9:16 | 30/1 | H.264 / yok | `kinetic.png` | 2.638.911 B | t=3,0s orta nokta yaylanarak büyüyen aktif sözcük ("AUTONOMOUS"), Cyan neon pill rozeti, Montserrat Black |
| 2 | `chart.mp4` | `chart` | 2.333.009 B | 6,00 sn | 1080x1920 | 9:16 | 30/1 | H.264 / yok | `chart.png` | 2.751.843 B | t=3,0s orta nokta tam büyümüş Q1-Q4 çubuk grafiği ("AI Adoption Rate"), % etiketleri ve marka ızgarası |
| 3 | `stat.mp4` | `stat` | 4.851.352 B | 6,00 sn | 1080x1920 | 9:16 | 30/1 | H.264 / yok | `stat.png` | 2.645.827 B | t=3,0s orta nokta "$2.5M" animasyonlu sayaç, parlayan Cyan aura ve "ANNUAL RECURRING REVENUE" başlığı |
| 4 | `diagram.mp4` | `diagram` | 3.628.053 B | 6,00 sn | 1080x1920 | 9:16 | 30/1 | H.264 / yok | `diagram.png` | 2.663.287 B | t=3,0s orta nokta başlık ve kanal satırı ayrımıyla çakışmasız 5 düğümlü akış şeması ("Autonomous Multi-Agent Flow") |
| 5 | `code_anim_1.mp4` | `code_anim` | 249.603 B | 6,00 sn | 1080x1920 | 9:16 | 30/1 | H.264 / yok | `code_anim_1.png` | 26.018 B | Gerçek örnek 1: Yürüyen çizgi film karakteri (dil modeli üretimi HTML/SVG, çevrimdışı Playwright yakalama) |
| 6 | `code_anim_2.mp4` | `code_anim` | 194.484 B | 6,00 sn | 1080x1920 | 9:16 | 30/1 | H.264 / yok | `code_anim_2.png` | 103.471 B | Gerçek örnek 2: Mergen logosunun (içi boş delta, camgöbeği kanat, kırmızı uç) çizilerek belirme animasyonu |
| 7 | `code_anim_3.mp4` | `code_anim` | 153.120 B | 6,00 sn | 1920x1080 | 16:9 | 30/1 | H.264 / yok | `code_anim_3.png` | 75.236 B | Gerçek örnek 3: Cihazlardan buluta güvenli veri akışı mimari animasyonu |
| 8 | `audiogram.mp4` | `audiogram` | 1.033.122 B | 6,00 sn | 1080x1920 | 9:16 | 30/1 | H.264 / AAC (44.1kHz stereo) | `audiogram.png` | 50.090 B | t=3,0s orta nokta ses dalga formu, konuşmacı avatarı ve senkronize kayan altyazı |
| 9 | `screen_tutorial.mp4` | `screen_tutorial` | 896.558 B | 6,00 sn | 1080x1920 | 9:16 | 30/1 | H.264 / yok | `screen_tutorial.png` | 39.966 B | t=3,0s orta nokta K0 Not Defteri masaüstü adım adım öğreticisi, vurgu çerçevesi ve imleç gezinmesi |

---

### 5. Güvenlik, Gizlilik ve Mimari Sınırlar

- **V4 Playwright Kum Havuzu Ağ İzolasyonu:**
  - `page.route('**/*', route => route.abort())` ile Chromium içinde dış ve iç tüm HTTP/HTTPS/WebSocket istekleri koşulsuz engellenir.
  - Statik güvenlik denetleyicisi; harici URL'ler (`http:`, `https:`, `//`), ağ API'leri (`fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`), harici etiketler (`<iframe`, `<script src`, `<link href`), dinamik import (`@import`, `import`, `require`) ve dinamik kod yürütme (`eval`, `Function`, `setTimeout`, `setInterval`) içeren tüm kodları derhal reddeder.
  - Kod boyutu ≤ 60 KB (61.440 bayt) ile sınırlandırılmıştır. Hatalı veya reddedilen sahneler render sürecini kesmez, güvenli başlık kartına (`title` card) düşer.
- **V6 Masaüstü Ekran Kaydı Güvenliği:**
  - FFmpeg `gdigrab` yalnızca seçilen tek bir pencere başlığıyla sınırlandırılmıştır (`title=...`). Tam masaüstü kaydı (`-i desktop`) kesinlikle reddedilir.
  - Kayıt öncesinde kullanıcıya risk sınıfı `write` olan birebir onay kartı sunulur; kullanıcı açıkça onaylamadan kayıt başlamaz.
  - Yalnızca K0 izinli uygulamaları (Not Defteri / Notepad vb.) desteklenir.
  - Parola, gizli anahtar veya Mergen Kasa alanı algılandığında `SENSITIVE_ABORT` tetiklenerek kayıt anında durdurulur ve diskteki geçici dosya temizlenir.
  - Sahte alan adı kullanımı (`mergen.local`) tamamen kaldırılmış; yerel geliştirme adresleri için doğrudan loopback (`http://127.0.0.1:3000/`) kullanılmıştır.
- **Geriye Dönük Uyumluluk ve Sıfır Bağımlılık:**
  - `studio.py` ve `longform.py` mevcut işlevleri, eski storyboard'ları birebir aynı çıktıyla üretecek şekilde korunmuştur.
  - Projeye veya Python sanal ortamına hiçbir yeni dış bağımlılık (npm / pip) eklenmemiştir. Mevcut Studio Python venv, Playwright Chromium ve sistem FFmpeg kullanılmıştır.

---

### 6. Guardrail Doğrulama Sonuçları

Milestone V8 kapsamında çalıştırılan tüm güvenlik ve kalite guardrail'leri sıfır hata ile geçmiştir:
- `npm test`: 2.035 test başarılı, 0 başarısız.
- `node scripts/secret-scan.js --staged`: 0 bulgu.
- `node scripts/hud-theme-tokens.js --check`: 0 literal (`tokens: 119, literalsBefore: 0, literalsAfter: 0, darkEquivalent: true`).
- `node --check` (değiştirilen 18 JS dosyası): Sözdizimi hatasız (Clean exit code 0).
- `python -m py_compile studio/studio.py studio/longform.py`: Derleme hatasız (Clean exit code 0).
- `node scripts/i18n-coverage.js`: 12 dilde 0 eksik çeviri (`en 0, tr 0, es 0, fr 0, de 0, it 0, pt 0, ru 0, ar 0, ja 0, ko 0, zh-CN 0`).
- `services/core/capabilities.js` audit: Sorunsuz (`ok: true, problems: []`, studio uzmanı araç sayısı tam 34).

## 2026-11-09 — Son kullanıcı denemesi düzeltmeleri
- `services/operator/list-quick.js` (yeni): canlı denemede ücretsiz model "Yapılacaklarımı göster" sorusuna `todo_list` çağırmadan uydurma liste yazdı (hatırlatıcı ve notu yapılacak diye gösterdi). Kesin listeleme cümlesi (yapılacaklar / hatırlatıcılar / notlar; tr + en) modelsiz ve gerçek kayıttan yanıtlanır; `agent.js` fx hızlı yolunun yanında. Ayrı dosya: `daily-tools.js` zaten büyük, niyet tanıma saf ve ayrı test edilir.
- `services/operator/capture-quick.js` (yeni, 2026-11-09 3. tur canlı deneme): ücretsiz model kullanıcının yapılacak/hatırlatıcı metnini değiştiriyor, `[etiket]`i düşürüyor ve 12–20 sn sürüyordu; iptal yanıtında "callarınız" yazdı. Kesin "listeme ekle", "<zaman> … hatırlat" ve "… hatırlatıcısını iptal et" cümleleri modelsiz, metin aynen; araçlar `agent.runTool` ile. `list-quick` salt-okunur kaldığı için yazma yolu ayrı dosyada.
- `services/crew.js`: uzmanın dış içerik işareti (`if (w.tainted)`) `c141b3b`'den beri yorum satırının içindeydi; düzeltildi, `tests/crew-taint.test.js`.
- `services/operator/notifications.js`: başlıkta banka adı ve para işlemi sözcükleri de gizlenir (Telefon Bağlantısı aktarımı).

## 2026-11-09 — Canlı deneme düzeltmeleri (2. tur)
- `services/operator/app-type-quick.js` (yeni): "Not Defteri'ne şunu yaz: X" ücretsiz modelde iki kez `note_add`'e gitti; kesin kalıp modelsiz `app_open` + `ui_type` (`agent.runTool`; risk, onay, kill switch aynen). Ayrı dosya: niyet tanıma saf ve ayrı test edilir.
- `services/operator/app-point-quick.js` (yeni): "Not Defteri'nde kaydet nerede göster" operatör yönergesine rağmen bulut `screen_look` onayına gitti; kesin kalıp modelsiz `app_open` + yerel `screen_read {point}` (tıklama yok; öğe bulunamazsa metin uygulamalarında Dosya menüsü gösterilir). Yalnız gündelik uygulamalar.
- `services/core/tools.js` `memory_forget`: Contextual Mind varsa numara onundur (`memory_save` mind numarası veriyordu; eski tabloda aynı numaralı başka kayıt — bir API anahtarı — unutuluyordu).
- `services/core/db.js` `audit()`: her detay `secret-scanner.redact`'tan geçer. `services/core/secret-scanner.js`: önekli servis anahtarı ve tırnaksız/Türkçe atama kuralları.
- `services/operator/forget-quick.js` (yeni): "Hafızanda … turkuaz … bunu unut" isteğine ücretsiz model hiç araç çağırmadan "silindi" dedi. İçeriği belli "unut" isteği modelsiz: `memory_search` + `memory_forget` (`agent.runTool`); yalnız sorgu sözcüklerinin çoğunu içeren tek kayıt unutulur (tombstone, geri alınabilir), birden çok eşleşmede numarasıyla sorulur; yalın "bunu unut" modele kalır.
- `sidecars/ui_act.py`: `ui_type` tuşları tek tek ve 35 ms arayla gönderir (toplu `SendInput`'ta Windows 11 Not Defteri karakterleri son harfle doldurdu, 12 ms'de düşürdü).
- `services/operator/calc-quick.js` (yeni): "Hesap Makinesi'nde 125 çarpı 8" isteğinde operatör metin alanı olmayan Hesap Makinesi'ne `ui_type` ile yazmaya çalıştı (ekran 0 kaldı) ve adım sınırında bitti. Tek dört işlem modelsiz: düğmelere adıyla `ui_click` (Windows Türkçe adları canlıda okundu), sonuç ekrandan okunup yerel hesapla karşılaştırılır.

## 2026-11-09 — Video stil kütüphanesi (plan `docs/VIDEO-STYLE-LIBRARY-PLAN.md`, 8 adım)

Yeni dosyalar ve gerekçeleri:
- `scripts/import-video-styles.js` — iki MIT deposundan stil tariflerini bir kerelik veri olarak çıkarır (model yok, ağ yok, kalkan + gizli değer taraması). Rehberlerdeki "yeni öğe = veri dosyası" kalıbı; mağazanın SKILL.md yolu araç tarifi ürettiği için uygun değildi.
- `marketplace/video-styles/*.json` (35 stil), `rubric.json`, `LICENSES/` — MIT gereği kaynak, commit ve telif satırı her dosyada.
- `services/video/style-library.js` — yükleyici; ikinci bir mağaza/kayıt değildir, yalnız bu veri klasörünü okur.
- `services/video/style-rubric.js` — code_anim için modelsiz kalite denetimi (mevcut `generated-visuals.validateCodeAnim` güvenlik denetiminin yanında, onu değiştirmez).
- Testler: `tests/video-style-library.test.js`, `tests/video-style-wiring.test.js`, `tests/video-style-rubric.test.js`.
Genişletilen: `services/video/code-anim.js` (`style` seçeneği, `quality`), `services/video/visual-planner.js` (sahne `style`), `services/longform.js` + `services/hud-server.js` (`style` parametresi, `styles` listesi), `apps/hud/longform.html` (seçici), `apps/hud/assets/hud-i18n.js` (3 satır), `services/core/capabilities.js` (`video-styles`), `scripts/generate-all-video-samples.py` (`code_anim_styles`). Yeni bağımlılık yok.

- **2026-11-10 — Hız ölçümü (ürün planı H1).** `services/core/turn-timing.js` (yeni): istek başına hazırlık, her model çağrısı (süre, ilk metin parçası, model, tahmini girdi boyutu) ve araç süresi; `Agent.handle` sarmalayıcısında her tur için bir `[HIZ]` günlük satırı, bellekte son 200 tur. Yalnız ölçer, metin saklamaz, davranış değiştirmez. `scripts/speed-report.js` (yeni): günlükteki `[HIZ]` satırlarından medyan/p90 özeti (`node scripts/speed-report.js [--son N]`). Test: `tests/turn-timing.test.js`. Gerekçe: hız düzeltmeleri (H2–H6) ölçmeden tahmin olurdu.
- **2026-11-10 — Zorluk motoru ve kullanıcı isteğinde hız (kullanıcı kararı).** `services/core/complexity-engine.js` (yeni): eski uzunluk + anahtar sözcük puanının yerine modelsiz, yedi boyutlu zorluk ölçümü; `model-policy.classifyComplexity` onu sarar (arayüz aynı, `dims`/`steps` eklendi), ajanın otomatik zor görev kararı `isComplexTask` yerine motor seviyesine bakar. `arbitrate({ userFacing })`: kullanıcının kendi isteğinde basit iş Vertex kredisine. Gerekçe: canlı ölçümde arka plan işleri uzun istem yüzünden 14 günde 761 kez Gemini 2.5 Pro'ya (20 sn/çağrı, ücretli) gidiyordu; eski sınıflandırıcı "Python hatasını bul ve düzelt", "2000 kelimelik rapor" gibi işleri basit sayıyordu. Test: `tests/complexity-engine.test.js`.
- **2026-11-10 — Hız H3 ve Sesli Yol Ölçümü (GOREV-HIZ-H3-SES.md).**
  - `services/core/voice-timing.js` (yeni): "Hey Mergen" uyandırmadan sesli yanıta kadar ses yolunun aşama sürelerini (uyandırma→kayıt, STT süresi ve modeli, ajan süresi, ses ilk parça, soğuk/ılık durumu) ölçer. `[HIZ-SES]` formatında günlük satırı üretir, bellekte son 200 turun halka arabelleğini tutar. Yalnızca süre ve etiket ölçer, metin/içerik saklamaz, davranış değiştirmez.
  - `tests/speed-report.test.js` (yeni): `speed-report.js --tools` token ölçüm aracının çekirdek ve katalog token tahminlerini ve CLI çalışmasını sınar.
  - `tests/chat-no-tools.test.js` (yeni): Saf selamlaşma ve sohbet mesajlarında model çağrısına araç gönderilmemesini, soru veya ipucu içeren mesajlarda araçların korunmasını, `MERGEN_CHAT_NO_TOOLS=0` anahtarını ve model araç istediğinde yeniden deneme yolunu sınar.
  - `tests/voice-timing.test.js` (yeni): Sesli yol aşama ölçümlerini, soğuk/ılık geçişini, eksik aşamaların (`-`) biçimlendirilmesini, `speed-report.js` `parseVoice`/`reportVoice` özetini ve `wakeRuntime.markWake` işlevini sahte zamanlayıcıyla sınar.
- **2026-11-10 — Modelsiz Otomasyon ve Ortak Niyet Yönlendiricisi (Adımlar 1–5, GOREV-MODELSIZ-1.md).**
  - `services/operator/intent-router.js` (yeni): M0–M3 seviyelerinde modelleri aradan çıkarıp niyetleri yerel araçlar ve mantıkla çözen ortak kayıt tablosu (`REGISTRY`) ve `route(text, opts, deps)`. `agent.js` içindeki dağınık hızlı yollar (media, fx, list-quick, app-type, app-point, forget, calc, capture) bu tabloda tek merkezde birleştirildi. Kapatma anahtarı `MERGEN_QUICK_INTENTS=0`. Gerekçe: hızlı yol kodunun `agent.js`'i şişirmesini önlemek, M0 işlerini tek sözleşmeyle (`intent`, `run`, `guard`) modüler ve test edilebilir kılmak.
  - `services/operator/units.js` (yeni, Adım 2): Uzunluk, ağırlık, sıcaklık, süre birim çevirmeleri (A8; "5 mil kaç km", "bir günde kaç saniye").
  - `services/operator/weather-quick.js` (yeni, Adım 3): Hava durumu ve yağmur/şemsiye şablonları (A3, A4; profil şehri yedekli).
  - `services/operator/market-quick.js` (yeni, Adım 3): Kripto ve altın piyasa fiyatları (A6; `crypto_price` + `fx.gold`, harici yeni API yok).
  - `services/operator/inbox-cal-quick.js` (yeni, Adım 4): Google Takvim etkinlikleri ve Gmail e-posta okuma (A26–A29, A31; `tool-names.composioTool` ile, en çok 5 e-posta gönderen+konu+saat, gövde okunmaz; özetleme modele devir, `delegate_to` yok).
  - `services/operator/system-quick.js` (yeni, Adım 5): Sistem, dosya, bildirim, odak ve gündelik işlemler (A36 sistem durumu, A37 pil/disk/ağ, A38 dosya bul, A39 son indirilenler, A41 bildirimleri oku, A42 odak modu, A14 yapılacak bitti, A15 not al, A24 site aç).
  - Test: `tests/intent-router.test.js` (yeni): Kayıt tablosu sözleşmesini, öncelik/sırayı, `MERGEN_QUICK_INTENTS=0` anahtarını, niyet eşleşmelerini ve `agent.handle` modelleri çağırmama davranışını doğrular.

### 2026-11-11 — Canlı ölçüm düzeltmeleri ve Ö8 güvenlik temizliği (Claude, `claude/deneme-2026-11-09`)
- Canlı ölçüm (HUD `/command`, 10 eşleşmeli + 10 eşleşmemeli cümle) beş hata buldu, düzeltildi: `note_add` soru cümlesinde not yazıyordu; hava/kripto hızlı yolu `agent.runTool`'un JSON metni dönüşünü nesne sanıp canlıda hep düşüyordu; düz hesap (A7) yoktu (`calc-quick.mathIntent`, uygulamasız); "dolar ne kadar" ve "son maillerim" eşleşmiyordu; `[HIZ]` doğrudan uzman devrini "modelsiz" sayıyordu (artık `uzman`). Test: `tests/quick-live-2026-11-11.test.js`.
- Ö8: `ffprobe`/`git log` çağrıları `execFileSync` + argüman dizisi (`longform.js`, `studio.js`, `build-in-public.js`); `setup.html` sosyal etkileşim satırı (Meta webhook'undan gelen dış içerik) kaçışlı. Testler: `tests/no-shell-interpolation.test.js`, `tests/hud-external-escape.test.js` (durağan denetim).
  - `services/core/swallow.js` (yeni): kritik yollardaki boş `catch`'leri davranışı değiştirmeden tek satır `[YUTULAN HATA]` günlüğüne çevirir (yer başına 10 dakikada bir, gizli değer redakte, testte sessiz, kendisi hata fırlatmaz). Neden yeni dosya: mevcut günlük yolu `eventBus` gerektiriyor; bu catch'lerin çoğunda `eventBus` yok. Uygulanan yerler: ajan mesaj kaydı ve kill switch'te render durdurma, HUD uyandırma ölçümü (sesli yanıt satırı bilinçli sessiz: bağlamsız istekte ses kasıtlı boş, `tests/voice-live-gate.test.js`), Studio kanca geçmişi, LLM dışarı çıkan veri sayacı ve kademe düşürme bildirimi, açılışta içerik/ekip bağlama. Kapanıştaki `stop()`, `ALTER TABLE`, JSON/`require` denemeleri bilinçli sessiz bırakıldı. Test: `tests/swallow.test.js`.

### 2026-11-11 — Stabilizasyon 2. tur (Claude, `claude/deneme-2026-11-09`)
- Uzman devri: kullanıcı kanalında `crew.js` `userFacing` geçirir (kullanıcı kararı: zorluk puanına göre Vertex/Gemini). Test `crew-user-route`.
- `inbox-cal-quick.js`: iç içe Composio yanıtı ayrıştırılır (liste canlıda hep boştu); araç hata/onay döndürünce "okunamadı" denir. Test `inbox-cal-quick`.
- `browser-agent.js` güvenlik: kasa referansı (`{{vault:...}}`) yazılamaz, sayfa metni güvenilmeyen içerik olarak sarılır, adım 1–15. Test `browser-agent`; `self-healing` testi.
- `docs/OLU-KOD-ADAYLARI.md` (yeni): çağrılmayan modül listesi; silme kullanıcı onayı bekliyor.
  - `services/operator/schedule-fast.js` (yeni): Ö1 — bilinen zamanlanmış istemleri (sabah brifingi, CRM boşsa, yorum turu, trade raporu, düz hatırlatma) model turu yerine sabit adımlarla çalıştırır; istem değişmişse ya da araç düşerse eski model yoluna döner; yalnız `read`/`internal` araçlar. Zamanlayıcıya tek blokla bağlı. Test `schedule-fast`.

## 2026-11-11 — Stabilizasyon 3. tur

- **Yeni dosya `services/core/turn-context.js`** (kullanıcı kararı 2026-11-11, "turdan devral"): araç içi model çağrıları (ör. `longform.js` `json()`) zorluğu aracın kendi uzun isteminden değil kullanıcının turundan alır. Canlıda "üç youtube video fikri" araç istemi yüzünden zorluk 100 → Gemini 2.5 Pro, 88 sn sürüyordu. Ayrı modül, çünkü bağlam AsyncLocalStorage ile `agent.runTool` → araç → `llm.chat` zincirinde taşınır (`workflow-cost.js` ile aynı yöntem); 21 araç dosyasına dokunulmaz. Testi `tests/turn-context.test.js`.
- **Ölü kod silindi** (kullanıcı kararı 2026-11-11, yalnız "Sil" önerilenler; `docs/OLU-KOD-ADAYLARI.md`): `core/vector-store.js`, `operator/sentinel.js` (+ testi), `voice/benchmark-plan.js` (+ `voice-pack-registry` testindeki iki bölüm ve korpus fikstürü). `voice/kokoro-manifest.js` tutuldu: aday listesi yanlıştı, üç ses testi model doğrulama güvenlik kontrolü olarak kullanıyor. `pronunciation.js` "karar" listesinde kaldığı için tutuldu (artık çağıranı yok).
- **Yeni dosya `services/operator/savings.js`** (Ö4 "kazandırdı" sayacı, `docs/TARAMA-2026-11-11.md`): modelsiz sohbet turları (`agent.handle` → `turn-timing` kaydı, gün başına tek `ops_state` satırı, 14 gün) ve modelsiz zamanlanmış işler (`audit` `scheduler/fast`) ile ortalama model çağrısı (`llm_usage` + `llm-prices`) üzerinden haftalık tahmini bekleme ve maliyet kazancı. Yalnız sayar; `value_report` aracının `modelless` alanında. Ayrı modül, çünkü `value.js` iş gücü değerini ölçer, bu ise model kaçınmayı. Testi `tests/savings.test.js`.

## Lansman kapıları G7/G9 taslakları (2026-11-12)

Yeni dosyalar (kod değil, belge/şablon): `docs/LEGAL-DRAFTS.md` (gizlilik, KVKK, koşul taslakları; uygunluk iddiası yok, uzman onayı bekler), `docs/FAQ.md` (SSS), `.github/ISSUE_TEMPLATE/` (hata, özellik, boş issue kapalı). Gerekçe: `docs/LAUNCH-PLAN.md` G7 ve G9. HUD turu: sürükle-bırak ve Developer görünümü tarayıcıda doğrulandı, düzeltme gerekmedi.

## Arka plan görevi görünürlüğü — Ekip kartı (2026-11-12, kullanıcı isteği)

Sorun: Mergen bir uzmana arka plan işi (render, senaryo, görsel) verince Ekip kartında iz kalmıyordu; amber yalnız sohbette çalışan uzmanı gösteriyordu. Çözüm (yalnız genişletme): `services/core/jobs.js` iş görünümüne `role` (uzman, `Crew.roleOfTool`) ve `progress` ({done,total,text}; araç `ctx.progress(done,total,text)` çağırırsa) ekler; `hud-jobs.js` her yoklamada `mergen:jobs` olayı yayar ve ilerlemeyi araç bildirdiyse gerçek orandan, yoksa süre/tahminden (en çok %96) hesaplar; `hud-vnext.js` Ekip kartında (rozet, satır, uzman kutusu, açılan panel) o uzmanı **mor** yanıp söner yapar ve görev + ilerleme şeridini yazar. Amber = sohbette çalışıyor, mor = arka planda görev yürütüyor; ikisi birlikteyse amber kalır, şerit yine görünür. Renk `--hx-bgtask` belirteci (koyu 168,110,255; açık 108,56,200); hareket azaltma tercihi saygı görür. Yeni dosya: `tests/jobs-bg-agent.test.js`. Henüz hiçbir araç `ctx.progress` çağırmıyor (render sahne sayısı vb. sonraki iş); o zamana dek şerit süre tahminine dayanır. Canlıda görmek için yeniden başlatma gerekir.

Ek (2026-11-12, aynı iş): render ilerlemesi gerçek — `jobs.feed` (`PROGRESS_FEEDS`) `studio:progress` olayını dinleyip iş şeridine `progress({done,total,text})` yazar (`agent.js` ağır araç sarmalı; iş bitince dinleyici kalkar). Olçülebilir yeni iş: `PROGRESS_FEEDS`'e bir satır. Görsel/kurgu/senaryo işleri olay yayınlamadığından süre tahminiyle kalır. **Hata düzeltmesi:** "İş bitti" kartı render sonunda tıklanamıyordu; render sonucu mutlak `video` yolu veriyordu, karta yalnız çalışma alanı göreli yol (`videos/<id>/final.mp4`) girer. `jobs.relOutput` yolu çevirir. Canlı doğrulama (gerçek render) bekliyor.

## 2026-11-15 — Eksikler A–E Tamamlandı (dal `ajan/2026-11-11`, görev `docs/ANTIGRAVITY-GOREV-EKSIKLER-A-E.md`)

Beş eksik madde (A, B, C, D, E) kodlandı, testleri yazıldı, doğrulandı ve ayrı commit'lerle kaydedildi:
- **A. Tıkanan iş görünürlüğü (`78a85de`):** `services/operator/suggestions.js` ve `services/core/jobs.js`. Kredi/maliyet engeli (`cost_warning`/`blocked`), bağlantı hatası, uzun süre sırada bekleyen işler (`QUEUED_STALE_MS = 10` dk) ve onay bekleyen işler için `blocked_work` öneri kartları eklendi. `jobs.listBlocked` salt-okunur listeleme yapar. Eylem yalnız `open(...)`, LLM veya otonom eylem yok. Test: `tests/suggestions.test.js`.
- **B. Bağlantı ve kota sağlığı (`c893842`):** `services/operator/health-scan.js`. Salt-okunur `checkConnections` fonksiyonu ile `connections` probe'u eklendi; `integrations`, `connectors`, `composio`, `google-creds` token süresi (3 günden azsa uyarı) ve son 24 saatteki 429 kota aşımlarını (`audit` tablosundan) denetler. `suggestions.js`'e `connection_health` kartı üretimi bağlandı. Gizli değerler redakte edilir (`secret-scanner.redact`). Test: `tests/health-updates.test.js`, `tests/suggestions.test.js`.
- **C. Haftalık hafıza temizliği raporu (`41bccbd`):** `services/core/contextual-mind/memory-maintenance.js`. Salt-okunur `weeklyReport(mind, {nowMs})` fonksiyonu eklendi; aynı konuda zıt kutuplu (olumlu/olumsuz) kural çiftlerini sezgisel (modelsiz) tespit eder, 90+ gün kullanılmayan bayat kuralları (`stale_candidates`) saptar (`user_confirmed` olanları silmeye önermez), decay özetini derler. `review.js` haftalık brifingine ve `suggestions.js` `memory_cleanup` kartına bağlandı. Test: `tests/memory-maintenance.test.js`, `tests/suggestions.test.js`.
- **D. Anti-library ("yapılmayacaklar" kalıcı kuralları) (`51d67c8`):** `services/operator/receipt.js`. Reddedilen araç/strateji önerileri kullanıcı onayıyla `contextual-mind` içine `rule:anti` / `category:anti_library` prosedürel kayıtları olarak kaydedilir (`saveAntiRule`, `getAntiRules`, `checkAntiRules`). `plan-approval.js` `describe()` içine tavsiye uyarısı (`⚠️ Daha önce reddedilen kural uyarısı: ...`) ekler; `suggestions.js` kartlarında önceliği düşürür. Sert engelleme yapmaz (kullanıcı kararı esastır); "unut" ile kaldırılabilir. Test: `tests/receipt.test.js`.
- **E. Ağır iş öncesi kaynak yükü kontrolü (`3c47213`):** `services/hardware-monitor.js` içine `snapshot()` ve `last` önbelleği eklendi. `services/core/settings-catalog.js` içine `jobs.resourceGuard` (varsayılan: true) ayarı eklendi. `services/core/jobs.js` `checkLoad()` ile CPU > 85% veya RAM > 90% olduğunda bilet metadata'sına tavsiye notu (`loadNotice`) ekler; `agent.js` onay kartı açıklamasında bunu gösterir. Fail-open tasarımdır, otonom erteleme veya iptal yapmaz. Test: `tests/jobs.test.js`.

## 2026-11-15 — Antigravity Devir (3) — M1 & M2 Tamamlandı, M3 Devredildi

- **M1 (0. Başlamadan & Entegrasyon):** `claude/deneme-2026-11-09` dalı ana depoya (`ajan/2026-11-11`) ff-only birleştirildi (`c652499`, `0746882`, `c9a084c`). DB tam yedeği `backups/manual/2026-11-15-1602-once-canli-1` alındı. Mergen OS port 3000'de canlıya alındı.
- **M2 (Kalite, Doğrulama & Optimizasyon):**
  - Commit `bbb9a25`: `chat:message` hızlı yol yanıtlarında `lastInsertRowid` üzerinden `id`, `userMsgId` ve `msgId` eklendi (`intent-router.js`, `agent.js`).
  - Commit `1371123`: `calc-quick` 14 Python sürecini tek `click_sequence` sürecine indirdi (`sidecars/ui_act.py`, `ui-act.js`, `calc-quick.js`). Süre ~19 sn'den <3 sn'ye düştü.
  - Commit `adf6cef`: HUD `#scrText` ve `#hxPalIn` girdi alanlarına `aria-label` erişilebilirlik etiketleri eklendi (`apps/hud/index.html`).
  - Commit `a88ea82`: Testsiz rotalar ve contextual-mind saf fonksiyonları için birim testleri eklendi (`tests/hud-untested-routes.test.js`, `tests/contextual-mind-units.test.js`).
  - Commit `b01cfa5`: Challenger zafiyet gidermesi: `ui-act.js` riskOf targets dizisi denetimi ve `agent.js` attachQuickIds komut filtreleme.
  - Toplam 2.310 testin tamamı geçti (%100 başarı, 0 hata).
- **M3 (Modelsiz Hızlı Yollar - Çalışma Ağacında):**
  - A23 (web ara), A25 (haberler), A30 (e-posta), A33 (gün sonu özeti), A40 (ekran oku) kodları `services/operator/intent-router.js`, `services/operator/inbox-cal-quick.js`, `services/operator/list-quick.js` ve `tests/intent-router.test.js` dosyalarında yazıldı. Kota sınırı nedeniyle satır 793'teki tek regex eşleşmesi aşamasında güvenle devredildi.

## 2026-11-15 — Lansman hazırlık belgeleri (kod yok)
- `docs/YASIN-HUKUKI-SORULAR.md`: G7 boşlukları için tek mesajlık soru listesi, her biri için önerili cevap. Gerekçe: kullanıcıyı yormadan yasal metinleri kapatmak.
- `docs/LAUNCH-POSTS-DRAFT.md`: Show HN, Reddit, Product Hunt, X dizisi, kapalı beta daveti ve geri bildirim/fiyat soruları (taslak; yayın kullanıcıya ait; yalnız doğrulanan iddialar).
- `docs/LAUNCH-PLAN.md` §9b: fiyatlandırma önerisi (karar bekliyor) ve marka notu; `docs/DEMO-SCRIPT.md` sesli kurulum notu güncellendi.
- Kurulum doğrulaması: depodan `git archive HEAD` ile temiz kopya, `install.ps1 -Yes -NoShortcut -NoLaunch` 18 sn'de bitti (npm ci 53 paket), kopya test modunda başlatılıp HUD (`/`, `/welcome`, `/setup`, `/store`, `/approvals`) 200 döndü. Not: depoda izlenen dosyalar arasında `CLAUDE.md`, `GOREV-DEVIR-ANTIGRAVITY*.md`, `PROJECT.md` var; herkese açık sürüm `scripts/public-export.js` ile süzülmeli (bu temiz kopya halka açık sürüm değildir).

## 2026-11-21 — Business modülü P0 belgeleri (kod yok)
- `docs/BUSINESS-MODULE-PLAN.md`: çok firmalı ihracat/B2B satış katmanı (Alfamax ilk profil) mimari, veri modeli, güvenlik, test ve paket planı (P0–P11). Gerekçe: kullanıcı kararıyla (2026-11-21) eklenecek yeni özellik için tek kaynak plan.
- `GOREV-DEVIR-ANTIGRAVITY-3-BUSINESS.md`: P0–P10 uygulama sırası ve devir kuralları. Gerekçe: paket bazlı çalışma ve oturumlar arası durum takibi (`public-export.js` tarafından açık sürümden süzülür).
- `docs/SESSION-HANDOFF.md` §7: yeni özellik girdisi en üste eklendi (`CLAUDE.md` §2b).

## 2026-11-21 — Business modülü P1–P10 tamamlandı (canlıya alma P11 kullanıcı/Claude'da)
- **Yeni servis dosyaları ve gerekçeleri (`services/business/`):**
  - `store.js`: `biz_*` tabloları (14 tablo, `CREATE TABLE IF NOT EXISTS`), çok firmalı CRUD, `crm_contacts`/`crm_events` bağlantısı (eski tablolara `ALTER TABLE` yok) ve eski aşama eşlemesi.
  - `index.js`: cephe (facade) ve 24 adet `biz_*` aracı (tümü `read`/`internal`; `external`/`money` veya dış gönderme yok).
  - `profile.js`: firma profil özeti, yerel varlık bulucu (kopya yapmaz) ve `files-index` kapsamlı bilgi soru-cevap.
  - `importers.js`: modelsiz klasör/SKU/sertifika tarayıcı (`assets_dir` salt-okunur), Markdown Set 1 tablo ve CSV içe aktarıcı (`dryRun` varsayılan; fiyatlar `verified=0`).
  - `pipeline.js`: aşama makinesi (distribütör yan dalı + geri adım serbest) ve 0–100 lead skoru.
  - `followups.js`: saf takip kuralları (enjekte edilebilir saat, `business.workdays` iş günü yuvarlama), iş günü brifingi ve `suggestions.js` kart verisi (eylem yalnız `open(...)`).
  - `drafts.js`: çok dilli taslak motoru (enjekte `llm`, `invite_note` ≤300 karakter sert sınır, kişisel telefon/e-posta filtresi, kayıtsız rakam reddi, kill switch, LinkedIn postu `social_drafts` köprüsü).
  - `quotes.js`: yalnız `verified=1` fiyatlarla teklif taslağı ve salt-okunur kopyalı datasheet paketi (çıktı yalnız `data/exports/business/`, yol kaçışı engelli).
  - `reports.js`: pipeline/aktivite raporu, CSV dışa aktarım ve `revenue/goals.js` `export` kanalı salt-okunur beslemesi.
  - `markets.js`: ülke pazar kartı, fuar görüşme listesi, Atlas (`research`) devir istemi ve kaynaksız not reddi (`SOURCES_REQUIRED`).
- **HUD & Workflow & Belgeler:** `services/hud/routes-business.js`, `apps/hud/business.html`, `apps/hud/assets/hud-business.js` (tema belirteçleri, `{ local: true }` yazma/doğrulama/export, uzak oturumda kişi iletişim redaksiyonu), `marketplace/flows/business-{new-lead,weekly-followup,quote}.json` (`flows.validate` geçer, onay durağı zorunlu), `docs/BUSINESS.md`.
- **Testler:** `tests/business-{store,importers,pipeline,followups,drafts,routes,quotes,reports,markets,flows}.test.js` (tümü geçici DB ve sahte veriyle; gerçek Alfamax verisi git'e girmedi).
