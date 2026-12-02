# MERGEN OS — FEATURE STATUS REPORT · <Faz adı>

> Şablon. Her faz sonunda bu dosya kopyalanır: `docs/PHASE-REPORTS/YYYY-MM-DD-<faz>.md`.
> Tarihli raporlar **değiştirilmez** (immutable). Düzeltme gerekirse yeni tarihli bir rapor eklenir ve eskisine atıf yapılır.
> Güncel canlı envanter yalnızca `docs/FEATURE-STATUS.md` içindedir; o dosya her fazda güncellenir.
> Bu belgelerde gizli değer, token, alan adı, e-posta veya kişisel veri bulunmaz.

## Report header
- **Timestamp:** YYYY-MM-DD HH:MM (yerel saat)
- **Phase:** <P0 / Faz 1 / …>
- **Commit hashes:** `<hash>` <başlık> · …
- **Baseline and final system state:** <başlangıç ve bitiş anlık görüntüsü özeti>
- **Kill switch:** <başta> → <sonda>
- **Trader:** <mod/enabled başta> → <sonda> (değişti mi?)
- **Scheduler/workflow state:** <workflow sayısı, gecikmiş iş, next_run değişimi>
- **External action count:** <bu fazda yapılan dış eylem sayısı; 0 değilse listele>

## ACTIVE — Production Ready
| Feature | Evidence / test | Risk level | Approval requirement | Known limitations |
|---|---|---|---|---|

## ACTIVE — Sandbox / Local Only
| Feature | Allowed scope | Prohibited scope | Promotion criteria |
|---|---|---|---|

## IN PROGRESS
| Feature | Completed work | Remaining work | Blocker / dependency |
|---|---|---|---|

## PLANNED — Not Implemented
| Feature | Target phase | Prerequisite | Risk and license notes |
|---|---|---|---|

## EXPLICITLY EXCLUDED
| Feature or capability | Reason | Security / license / cost / policy rationale |
|---|---|---|

## Changes this phase
- **Commits:** …
- **Files:** …

## Tests
- Komut ve sonuç (ör. `npm run test:report` → N/N).

## Secret scan
- `node scripts/secret-scan.js --staged` ve `--repo` sonuçları.

## License state
- `config/model-registry.json` özeti: approved / unverified / prohibited / evaluate sayıları ve bu fazdaki değişiklikler.

## Risk
- Bu fazın getirdiği veya azalttığı riskler.

## Approval requirements
- Bu fazda hangi eylemler açık onay gerektirdi; hangi gelecek adımlar onay bekliyor.

## Known limitations
- …

## Rollback
- `git revert <hash> …` (yeniden başlatma gerekiyorsa belirt).

## No-change guarantees
- Scheduler: … · Workflows: … · Trade: … · Kill switch: … · Connectors: … · OAuth: … · External actions: …

## Next safe phase
- Önerilen sonraki faz ve gerekçesi.
