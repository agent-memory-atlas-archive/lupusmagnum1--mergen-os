# Workflow Governance

> Durum (2026-10-05): 82 zamanlama tanımı, 18'i etkin. Bu görevde hiçbir workflow duraklatılmadı, değiştirilmedi veya eklenmedi.

## Kurallar
- Workflow'lar mevcut zamanlayıcıda (`services/core/scheduler.js`) çalışır; ikinci bir zamanlayıcı yoktur.
- Bir workflow'un çağırdığı her araç, elle çağrılan araçla aynı yoldan geçer: kill switch → politika (`guard.check`; bu kanalda bilgisayar ve tarayıcı araçları birebir onaya düşer, `screen_look` engellenir) → risk sınıfı → onay kuyruğu. Yazma, dış ve para riskli araçlar onaysız çalışmaz.
- Yayın, yükleme, trade, gönderim, silme veya kod değiştirme yapabilecek hiçbir workflow sessizce üretim eylemi yapamaz.
- Test modu etkinken planlı kanallardan bilgisayar/tarayıcı eylemi ve `self_improve` reddedilir.
- LLM kullanan workflow'lar günlük/haftalık/aylık bütçeye ve günlük çağrı tavanına tabidir.

## Gözlemlenebilirlik
| Ölçüm | Kaynak | Durum |
|---|---|---|
| Son çalışma / sonraki çalışma | `schedules.last_run`, `next_run` | var; `/capabilities` özetinde |
| Çalıştırma kaydı | `audit` (`actor = scheduler`) | var |
| Sağlık / hata sınıfı | `workflow_health`, `services/operator/workflow-health.js` | var |
| LLM çağrısı ve maliyet (toplam) | `llm_usage`, `cost_budgets` | var |
| Workflow başına LLM maliyeti | — | **yok** (uygulanmadı) |
| Çalıştırma süresi, girdi/çıktı sayısı, yeniden deneme sayısı | — | **yok** (uygulanmadı) |
| `next_run` sapması, bağımlılık engeli | — | **yok** (uygulanmadı) |

## Bilinen durum
- Video üreten planlı workflow'lar (ör. "Daily Mergen OS video") çalışır ama render kapısı kapalı olduğu için üretim adımı ertelenir; LLM çağrısı tüketebilirler.
- Haftalık "self-improvement" workflow'u duraklatılmadı; test modunda `self_improve` çağrıları araç kapısında reddedilir.

## Güncelleme — 2026-10-06
- Workflow başına maliyet ve süre ölçümü (Adım 6, isteğe bağlı) **yapılmadı**. Gözlemlenebilirlik tablosu değişmedi.

## Güncelleme — 2026-10-06 (2): maliyet atfı
- Workflow başına LLM çağrısı, token, tahmini maliyet ve süre ölçümü eklendi: `docs/WORKFLOW-COST-ATTRIBUTION.md`. Canlıda yeniden başlatma sonrası.
- Hâlâ ölçülmeyenler: girdi/çıktı sayısı, yeniden deneme sayısı, `next_run` sapması, bağımlılık engeli.
