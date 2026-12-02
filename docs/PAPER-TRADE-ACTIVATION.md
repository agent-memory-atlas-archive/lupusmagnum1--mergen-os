# Paper trade oturumu — aktivasyon

> Durum (2026-10-06): kodda; **canlıda yeniden başlatma sonrası.** Oturum başlatılmadı; emir verilmedi.
> **Live execution not implemented.**

## Araç: `trade_paper_session` (risk: money)
Ortak kurallar: araç `internalOnly`'dir (ajana/LLM'e açılmaz); istek yalnız yerel HUD'daki `/activation` sayfasından (`POST /api/activation/request`) oluşturulur; aynı türden tek bekleyen istek olur; araç gövdesi birebir aynı argümanlı bekleyen onay yoksa çalışmaz (`ACTIVATION_APPROVAL_REQUIRED`); kill switch açıkken çalışmaz. Kod: `services/activation-tools.js`.

- Onay isteği alanları: `mode` (paper/demo), `target` (`local_paper` / `binance_demo`), `symbol`, `strategy`, `risk` (günlük zarar, pozisyon tavanı, emir sayısı, süre, durdurma kuralları), `budgetCapUSD: 0`, `realMoney: false`, `singleUse`.
- Onaylanınca: `ops_state` içinde etkin bir oturum kaydı oluşur (kimlik, bitiş zamanı, emir sayacı). Aynı anda tek oturum.

## Trader'a etkisi
| Durum | Davranış |
|---|---|
| Etkin oturum yok | **Değişmez** (mevcut paper motoru kendi ayarlarıyla çalışır) |
| Etkin oturum var | Emir sayısı sınırına ulaşınca yeni emir verilmez; farklı sembolde emir verilmez; kill switch açıksa emir verilmez |
| Risk | Günlük zarar ve pozisyon tavanı için **daha sıkı olan** geçerlidir (oturum sınırı trader ayarını gevşetemez) |
| Süre dolunca | Oturum `expired` sayılır; ek sınırlar kalkar |

## Sınırlar
- Oturum motoru başlatmaz, durdurmaz veya yeniden yapılandırmaz; yalnız daha sıkı sınır ekler. Oturum bitince motor kendi ayarlarıyla çalışmaya devam eder.
- HUD formu sembolü `BTCUSDT`, stratejiyi `grid` olarak gönderir.
- `binance_demo` hedefi için API kurulumu kullanıcının işidir; bu araç anahtar istemez, kabul etmez.
- Oturumu erken bitiren araç yok (süre veya emir sınırı bitirir).
