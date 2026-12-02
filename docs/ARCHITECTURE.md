# Mergen OS — Mimari

Mergen OS tek bir Node.js sürecidir (`app.js`). Yerel SQLite (`node:sqlite`), tek bir eventBus, tek bir zamanlayıcı, tek bir onay kuyruğu ve tek bir HUD sunucusu kullanır. Master direktif fazları bunların **yerine geçmez**; hepsi bunların üzerine eklenir.

```
Niyet → Plan → Risk/politika/maliyet/veri sınıfı → Onay → Eylem → Kanıt → Doğrulama → Öğrenme → Geri alma
```

## 1. Katmanlar

| Katman | Dosyalar | Görev |
|---|---|---|
| Açılış ve servis bağlama | `app.js` | Servisleri oluşturur, boot izolasyonu (bir servis düşerse diğerleri açılır) |
| Çekirdek güvenlik | `services/core/safety.js`, `guard.js`, `session.js`, `secret-scanner.js`, `injection-firewall.js`, `policy-simulator.js`, `config-drift.js` | Test modu, kill switch, injection kalkanı, karantina, HUD oturumu, gizli değer taraması |
| Ajan ve araçlar | `services/core/agent.js`, `tools.js` | LLM döngüsü, risk sınıfları (read/internal/write/external/money), onay kuyruğu |
| LLM | `services/core/llm.js`, `model-policy.js` | Gemini-first, sessiz fallback yok, maliyet kontrolü (cost guard) |
| Hafıza | `services/core/contextual-mind/*` | Contextual Mind: redaksiyon, karantina, güven, zaman çizelgesi, unutma (bkz. `CONTEXTUAL-MIND.md`) |
| Operatör | `services/operator/*` | Brifing, workflow sağlığı, kurtarma tanısı, maliyet, canary, hata provası, bağlayıcı denetimi |
| Creator & Revenue | `services/creator/*`, `longform-pipeline.js`, `social-drafts.js`, `ops-dashboard.js` | Kalite kapısı, türev taslaklar, radar, gelir atfı, teklif taslağı, paper trading analizi |
| Developer & Ops | `services/devops/*`, `runbooks/*.md` | Repo koruyucu, release gate, runbook kütüphanesi, salt-okunur tanı |
| Skill platformu | `services/skills/*`, `skills/<ad>/` | Manifest doğrulama, kayıt, Trust Ledger, Shadow gözlemcisi, derleyici, Skill Release Gate |
| Gizlilik ve ürünleştirme | `services/privacy/*` | Namespace, sürüm manifestleri, yerel paketleyici, Offline Survival, veri politikası |
| Bağlantılar | `services/integrations.js`, `workspace.js`, `connectors.js`, `composio.js` | Google (yerel workspace-mcp), Notion/GitHub/Slack (Composio); fail-closed fiil tablosu |
| Kontrollü PC Use | `services/pcuse.js` | Mergen ile yönetilen oturum; izinler ayrı, hassas eylemler onaylı; plan → önizleme → yürütme → kanıt |
| HUD | `services/hud-server.js`, `services/hud/router.js`, `services/hud/routes-*.js`, `apps/hud/*.html` | Yerel arayüz; uzak (tailnet) oturumlar ek kısıtlı |

## 2. İstek akışı (ajan)

1. Kanal (HUD, Telegram, workflow) → `agent.handle()`.
2. Test modu veya kill switch → istek çalıştırılmaz.
3. Hassas veri içeren metin, açık onay olmadan buluta gönderilmez.
4. Contextual Mind bütçeli bağlamı derler (hassas öğeler bulut bağlamına girmez).
5. LLM araç çağrısı önerir → `guard.check()` → risk `write/external/money` ise **onay kuyruğu**; dış içerikten sonra gelen çağrılar yükseltilir.
6. Araç sonucu güvenilmeyen kaynaktansa injection firewall'dan geçer, gerekirse karantinaya alınır.
7. Etkili eylemler `proofs` tablosuna kanıt olarak yazılır.

## 3. Skill çalıştırma akışı

`skill_run` aracı veya HUD → `services/skills/registry.run()`:
bilinmeyen skill → hata · geçersiz manifest / disabled / passive → blocked · kill switch → blocked · test modu davranışı (run/mock/block) · `requiresApproval` → `skill_run_approved` onay kuyruğu · handler dar bağlamla çalışır (`ctx.tool` yalnızca izinli read/internal araçlar) · süre sınırı · `skill_runs` + `trust_ledger` kaydı.

## 4. HUD route modülleri

`services/hud-server.js` içindeki `ROUTE_MODULES`: remote, integrations, ops, longform, social, pcuse, safety, mind, operator, creator, devops, skills, privacy. `{ local: true }` route'lar uzak (Tailscale) oturumlarda reddedilir. Mod yükseltme, yayın, export, namespace değişimi gibi işlemler `428 confirmRequired` + `X-Mergen-Confirm` başlığıyla açık onay ister (`apps/hud/assets/mergen-session.js`).

| Sayfa | Amaç |
|---|---|
| `/safety` | Gizli değer taraması, injection testi, politika simülatörü, drift, kanıt paketleri, retention, yedekler |
| `/mind` | Hafıza, zaman çizelgesi, karantina, bağlam hata ayıklama |
| `/operator` | Brifing, workflow sağlığı, kurtarma, maliyet, bağlayıcı denetimi, prova |
| `/creator` | Kalite kapısı, türevler, radar, gelir atfı, teklif, araştırma, paper trading |
| `/devops` | Release gate, repo koruyucu, bağımlılıklar, araç tanısı, runbook'lar |
| `/skills` | Skill kataloğu, mod, Release Gate, yayın, Trust Ledger, Shadow önerileri, derleyici |
| `/privacy` | Çevrimdışı durum, namespace, veri politikası, yerel export, sürüm manifestleri, paketler |
| `/integrations`, `/pcuse`, `/remote`, `/operations`, `/llm`, `/longform`, `/social` | Önceki turlardan |

## 5. Veritabanı

Tek dosya: `data/mergen.db` (Git dışı). Yeni tablolar modül yüklenince `CREATE TABLE IF NOT EXISTS` ile oluşur. Canlı DB'de migration yapılmaz. Master direktifle eklenen tablolar:

`security_findings, policy_simulations, proof_packs, retention_jobs, context_* (12 tablo), briefings, workflow_health, recovery_findings, cost_budgets, connector_audits, canary_runs, failure_rehearsals, research_runs, content_derivatives, paper_trades, runbooks, skills, skill_runs, trust_ledger, workspace_namespaces, capability_entitlements`.

Hiçbir tabloda gizli değer saklanmaz. Not ve özet alanları redakte edilir. Geri alma: tablolar eklemelidir; `git revert` sonrası kullanılmayan tablolar zararsız kalır. DB geri yükleme için `RECOVERY-RUNBOOK.md`.

## 6. Yerel çıktılar (Git dışı)

`data/proofs/`, `data/exports/`, `data/quarantine/`, `data/retention/`, `data/skill-packages/`, `data/reports/`, `data/pcuse/`, `workspace/research/`, `workspace/runbooks/`, `workspace/skill-drafts/`, `backups/manual/`. Namespace'e özel çıktılar `data/workspaces/<ad>/…` altındadır.

## 7. Bilerek kullanılmayan eski yollar

`services/pc-controller.js`, `pc-agent-bridge.js`, `openclaw-bridge.js`, `media-controller.js`, `media-factory.js` (kabuk/exec), `skill-registry.js` ve `skill-generator.js` (bağlı olmayan eski skill kaydı). Skill Release Gate'in statik kontrolü bu yollara referans veren handler'ları engeller.
