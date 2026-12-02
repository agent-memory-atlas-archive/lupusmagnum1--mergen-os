# Geri test motoru (Faz T0)

> Durum (2026-10-10): kodda. Canlıda Mergen **yeniden başlatılınca** sohbetten kullanılabilir. Yapay serilerle sınandı (6 test) ve herkese açık gerçek geçmiş veriyle bir kez çalıştırıldı. **Emir vermez; gerçek işlem hâlâ uygulanmamıştır.**

## Ne yapar
"Bu strateji geçmişte, komisyon ve kayma düşüldükten sonra kazandırdı mı?" sorusunu ölçer. Faz T'nin ilk adımıdır: bu ölçüm olmadan gerçek para aşamasına geçilmez.

- Stratejiler: **grid**, **dca**, **momentum**. Kurallar canlı motordakiyle aynıdır (örneğin grid maliyetin altında satmaz).
- Maliyetler: her emirde komisyon (varsayılan %0,1) ve kayma (varsayılan %0,05; alışta pahalı, satışta ucuz fiyat).
- Risk kuralları: pozisyon tavanı ve günlük zarar sınırı (aşılırsa o gün işlem durur).
- Kıyas: aynı maliyetle "başta al ve tut".
- **Eğitim/sınama ayrımı (walk-forward):** dönem ardışık dilimlere bölünür. Her dilimde parametre yalnız eğitim kısmında seçilir, sonuç hiç görülmemiş sınama kısmında ölçülür. Eğitim ve sınama getirisi arasındaki fark ("aşırı uyum farkı") raporlanır.

## Nasıl kullanılır
Sohbette: "grid stratejisini BTCUSDT için 30 günlük veriyle geri test et" (araç: `trade_backtest_report`). Seçenekler: strateji, parite, aralık (`1m`, `5m`, `15m`, `1h`), gün (3–180), dilim sayısı, komisyon, kayma ve strateji parametreleri.

## Sonuç nasıl okunur

| Karar kodu | Anlamı |
|---|---|
| `OOS_NEGATIVE` | Görülmemiş veride, maliyetler sonrası para kaybetti |
| `OOS_POSITIVE_BELOW_HOLD` | Görülmemiş veride kazandı ama al-tutun gerisinde kaldı |
| `OOS_POSITIVE_BEATS_HOLD` | Görülmemiş veride kazandı ve o dönemde al-tutu geçti |
| `INSUFFICIENT_DATA` | Ölçmeye yetecek veri veya işlem yok |

Ayrıca: tüm dönem sonucu, en büyük düşüş, işlem sayısı, ödenen komisyon, kayma maliyeti, günlük zarar sınırına takılma sayısı, dilim dilim sonuçlar.

## İlk gerçek ölçüm (2026-10-10, BTCUSDT, 5 dakikalık, son 30 gün, varsayılan ayarlar)

| Strateji | Tüm dönem net | Al-tut | Görülmemiş veride net | Karar |
|---|---|---|---|---|
| grid | %0,92 | %5,24 | −%0,04 | `OOS_NEGATIVE` |
| dca | %0,82 | %5,24 | −%0,05 | `OOS_NEGATIVE` |
| momentum | −%0,13 | %5,24 | −%0,27 | `OOS_NEGATIVE` |

Bu tek bir dönemin ölçümüdür; başka dönem ve paritelerde sonuç değişir. Üç stratejinin de bu dönemde görülmemiş veride kazandırmamış olması, planın "basit stratejilerin kalıcı üstünlüğü kanıtlanmış değildir" notuyla uyumludur.

## Sınırlar
- **Ölçümdür, yatırım tavsiyesi değildir.** Geçmiş sonuç geleceği göstermez.
- Yalnız kapanış fiyatı kullanılır; emir defteri derinliği, kısmi dolum ve gecikme modellenmez. Kayma sabit bir yüzdedir.
- Canlı motor fiyata dakikada bir bakar; `1m` dışındaki aralıklar yaklaşıktır.
- Haber riski kuralı (canlı motorda alımı atlatabilir) geri testte yoktur.
- Günlük zarar sınırı geri testte yalnız o günü durdurur; canlı motor kendini kapatır ve sizin açmanızı bekler.
- Veri kaynağı: herkese açık geçmiş fiyat verisi (mevcut `trade_backtest` aracıyla aynı). Kimlik bilgisi veya hesap verisi gönderilmez.
- Sonuç kaydedilmez; her çağrıda yeniden hesaplanır.

## Teknik
`services/trade/backtest.js` (saf işlevler: `simulate`, `walkForward`, `pickParams`; `loadCandles`, `report`), araç `trade_backtest_report` (`read`). Eski `trade_backtest` aracı ve `services/trader.js` değişmedi. Testler: `tests/trade-backtest.test.js`.

## Sırada (Faz T)
T1: 30+ gün demo kaydı ve komisyon sonrası raporu. T2 (gerçek emir adaptörü) ve sonrası, borsa anahtarı ve açık onayınız olmadan başlamaz.
