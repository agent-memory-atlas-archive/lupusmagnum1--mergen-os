# Mergen OS — Ürün Sürümleri (Temel)

Bu belge yalnızca **yetenek manifestlerini** tanımlar (`services/privacy/entitlements.js`, `capability_entitlements` tablosu). Gerçek lisans, ödeme veya abonelik **bağlı değildir**. Hiçbir özellik kilitlenmez (`enforced=false`). Yerel kullanıcıda her şey açık kalır.

| Sürüm | Odak | Ek yetenekler (çekirdeğe ek) |
|---|---|---|
| Free / Local | Tamamen yerel çekirdek | — |
| Creator | İçerik ve gelir | content-quality-gate, content-repurposer, opportunity-radar, revenue-attribution, offer-builder, research-intelligence |
| Developer | Geliştirici ve operasyon | repo-guardian, release-readiness-gate, runbook-library, skills-compiler, skill-marketplace-packager, digital-twin-sandbox, controlled-pc-use, automation-opportunity-miner |
| Research | Araştırma | research-intelligence, opportunity-radar |
| Sales | Satış takibi (gönderim yok) | lead-follow-up-analyst, offer-builder, revenue-attribution |
| Finance | Belge ve paper trading analizi (emir/tavsiye yok) | finance-document-analyst, paper-trading-analyst, entitlement-manager |

**Çekirdek (tüm sürümler):** proof-mode, workflow-health, recovery-brain, contextual-memory, context-time-machine, personal-briefing, policy-simulator, prompt-injection-firewall, secret-hygiene-scanner, config-drift-detector, cost-guard, data-retention-manager, connector-permission-auditor, workflow-canary-runner, failure-rehearsal, knowledge-quarantine, offline-survival-mode, workspace-isolation, attention-firewall, meeting-to-action.

## Namespace altyapısı

- `personal`: varsayılan; bulut bağlamı izinli (hassas öğeler hariç).
- `demo`: sentetik veri için; bulut bağlamı kapalı.
- `customer-<ad>`: gelecekteki müşteri çalışmaları için iskelet. Gerçek hesap bağlamaz; bulut bağlamı varsayılan kapalı.

Hafıza, export ve paket yolları namespace'e göre ayrılır. İzolasyon HUD > Gizlilik'te raporlanır.

## Paketleme

Skill'ler yalnızca yerel olarak paketlenir (`data/skill-packages`). Pazar yeri yükleme, imzalama servisi veya ödeme entegrasyonu yoktur; bunlar ayrı bir ürün kararı ve açık onay gerektirir.
