# Trading Status

> Durum (2026-10-05): **yalnız paper.** `Live execution not implemented; paper/demo only`. Bu görevde hiçbir işlem veya oturum başlatılmadı; borsa kimlik bilgilerine dokunulmadı.

| Mod | Durum | Açıklama |
|---|---|---|
| paper | Etkin (8 gün, 14 emir) | Tamamen sanal; emirler yerel tabloya yazılır |
| demo (Binance Demo) | Hazır değil | Demo anahtarları yok; demo yolu hiç çalışmadı |
| live | **Uygulanmadı** | `live` modunda emirler paper olarak kaydedilir; canlı emir adaptörü yoktur |

## Risk motoru (kaynak incelemesi)
- Günlük zarar sınırı (%3): aşılınca motor durur.
- Pozisyon tavanı (%30) ve emir büyüklüğü (`orderQuote`).
- Trader kill switch'i ve genel kill switch.
- Haber riski göstergesi.
- **Emir sayısı tavanı yoktur.** Süreli bir paper/demo oturumu, süre sınırıyla tanımlanmalıdır.

## Düzeltilen yanlış ifadeler
- `goLive` hata metni "en az 7 gün" diyordu; kod 30 gün arıyor. Metin 30 gün olarak düzeltildi ve canlı yürütmenin uygulanmadığı eklendi.
- Trader durumu artık `liveExecution: not_implemented` alanını taşır.

## Test modunda
- `trade_go_live`: güvenlik düzlemi aracı; kalıcı izne açılmaz, her çalıştırma birebir onay ister; gerçek emir yürütmesi kodda yok.
- `trade_mode` / `trade_reset`: birebir onay + günde bir oturum.
- Gerçek para taşıyan hiçbir yol yoktur.

## Güncelleme — 2026-10-05 18:45
- Durum `ACTIVE_SANDBOX_ONLY`: **Live execution not implemented**; yalnız paper emirleri. Emir sayısı 14 → 14. Binance kurulumu, demo/paper oturumu veya emir başlatılmadı.

## Güncelleme — 2026-10-06
- Paper oturumu onay sözleşmesi yazıldı (`docs/PAPER-TRADE-APPROVAL-CONTRACT.md`); trader'a bağlı değil. Live execution not implemented.
- 2026-10-05 19:17'de paper motoru bir BTCUSDT alım kaydı oluşturdu (emir 14 → 15); olağan paper davranışı.

## Güncelleme — 2026-10-06 (2): paper oturumu
- `trade_paper_session` aracı eklendi; trader emir yoluna oturum kapısı ve "daha sıkı olan geçerli" risk kuralı bağlandı. Etkin oturum yokken davranış aynıdır. Live execution not implemented. Oturum başlatılmadı; emir 15 → 15.
