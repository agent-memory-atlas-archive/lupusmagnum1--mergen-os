# Cost Guardrails

> Durum (2026-10-13): **uygulanıyor; bu kurulumda bütçeler tanımlı ve canlı kontrol `ok`.** Bu belgede gizli değer bulunmaz.

## Katmanlar
| Katman | Yer | Değer | Davranış |
|---|---|---|---|
| LLM maliyet bütçesi | `services/operator/cost-guard.js`, mevcut `cost_budgets` tablosu | günlük 1 USD · haftalık 5 USD · aylık 15 USD | %80'de uyarı, %100'de engel (fail-closed) |
| Günlük LLM çağrı tavanı | `services/core/llm.js` | `DAILY_AI_LIMIT` (varsayılan 800) | Tavan dolunca çağrı reddedilir |
| İçerik ön kontrolü | `services/core/content-preflight.js` | bütçe `ok` değilse | Model kullanan içerik işleri duraklar |
| Canary bütçesi | `services/video/canary-budget.js` | 0 USD, tek canary | Ayrı ve dar sözleşme |

## Kurallar
- Sessiz veya otomatik yedek sağlayıcı yoktur; Gemini hata verirse başka modele geçilmez.
- Haftalık kapsam (`llm-weekly`) mevcut tabloya yeni bir satır olarak eklendi; şema değişmedi.
- Bütçe limitleri kullanıcı tarafından 2026-10-13'te teyit edildi: günlük $1, haftalık $5, aylık $15; mevcut veritabanındaki değerler zaten aynıydı. Gelecekte değiştirme: HUD > Operator veya `cost-guard.setBudget` (insan kararı). Bütçeyi kaldırmak model kullanan içerik işlerini ve maliyetli test yeteneklerini durdurur.
- Bütçe tanımı Trend Radar'ın LLM puanlamasını yeniden açar (tavan içinde). Video üretimi bundan bağımsız olarak ertelenmeye devam eder.

## Sınırlar
- Maliyet, liste fiyatı tablosundan tahmin edilir; faturayla birebir olmayabilir.
- Yerel render ve ses için parasal maliyet 0 kabul edilir; süre ve disk canary bütçesiyle sınırlanır.

## Güncelleme — 2026-10-05 18:45
- İlk gerçek canary 0 USD ile tamamlandı (yerel ses, yerel render; LLM çağrısı yok). Bütçe durumu `ok/ok/ok`.
- Bütçe durumu artık `/capabilities` özetinde de gösterilir (salt-okunur). Workflow başına maliyet ölçümü hâlâ yok.

## Güncelleme — 2026-10-06
- Workflow başına maliyet atfı eklendi (yalnız ölçüm; `docs/WORKFLOW-COST-ATTRIBUTION.md`). Bütçe sınırları ve uygulaması değişmedi.
