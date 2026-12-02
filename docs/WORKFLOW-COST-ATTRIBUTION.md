# Workflow maliyet atfı

> Durum (2026-10-06): kodda; **canlıda Mergen yeniden başlatılınca etkinleşir.** Yalnız ölçer; hiçbir workflow'u durdurmaz veya engellemez (bütçe uygulaması `cost-guard`'ın işidir).

## Ne ölçer
Zamanlanmış bir workflow çalışırken yapılan her başarılı LLM çağrısı o workflow'a yazılır.
| Alan | Anlamı |
|---|---|
| `runs`, `failures` | Çalıştırma ve hata sayısı |
| `llmCalls`, `tokensIn`, `tokensOut` | Çağrı ve token toplamı |
| `estCostUSD` | Token × yerel fiyat tablosu (`ops-dashboard` `PRICES`); **tahmindir** |
| `unpricedCalls` | Fiyatı bilinmeyen model çağrıları (maliyete eklenmez) |
| `durationMs`, `lastDurationMs`, `avgDurationMs` | Süre |
| `lastRun` | Son çalıştırma zamanı |

## Nasıl çalışır
- `services/operator/workflow-cost.js`: zamanlayıcı her workflow'u `run({ id, name }, …)` ile sarar; LLM katmanı her çağrıdan sonra `recordLLM` çağırır. Bağlam `AsyncLocalStorage` ile taşınır; eş zamanlı workflow'lar karışmaz.
- Workflow dışındaki çağrılar (sohbet, Trend Radar puanlaması) **atfedilmez**; toplam kullanım `llm_usage` tablosunda kalır.
- Depolama: mevcut `ops_state` tablosunda gün başına tek JSON kaydı (`workflowCost:<gün>`); yeni tablo yok. Son 14 gün tutulur.
- Ölçüm hatası workflow'u asla bozmaz.

## Okuma
`GET /api/workflow-cost` (isteğe bağlı `?day=YYYY-MM-DD`): workflow başına satırlar, maliyete göre sıralı. Ayrı HUD sayfası **yok**.

## Sınırlar
- Token sayıları sağlayıcı bildirmezse metin uzunluğundan tahmin edilir.
- Onay sonrası çalışan araçların LLM çağrıları (workflow bağlamı dışında) atfedilmez.
- Girdi/çıktı sayısı, yeniden deneme sayısı, `next_run` sapması ve bağımlılık engeli ölçülmez.

## Güncelleme — 2026-10-06 (2)
- 7/14 günlük toplam (`rangeSummary`, `GET /api/workflow-cost/range`) ve HUD sayfası eklendi: `docs/WORKFLOW-COST-HUD.md`.
- Düzeltme: eski kayıt temizliği artık yalnız eşikten **eski** günleri siler.
