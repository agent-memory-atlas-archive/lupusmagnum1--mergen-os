# Trade risk düzlemi (Faz T3)

> Durum (2026-10-10): kurallar kodda ve sınandı (6 test), ama **henüz hiçbir şeye bağlı değil**. Gerçek emir adaptörü (T2) yazıldığında her emir önce bu kurallardan geçecek. Paper motoru değişmedi; bugünkü davranışınızda fark yok.

## Ne yapar
Bir emir önerisinin geçip geçemeyeceğine karar veren saf kurallardır: girdi emir + hesap durumu + sınırlar, çıktı izin veya ret ve nedeni. Emir vermez, borsaya bağlanmaz, anahtar okumaz.

## Kurallar

| Kural | Varsayılan | Tavan (aşılamaz) |
|---|---|---|
| Emir başı tutar | 50 | 1000 |
| Pozisyon tavanı (hesabın yüzdesi) | %25 | %50 |
| Günlük zarar sınırı | %2 | %5 |
| En büyük düşüşte durdurma (zirveden) | %10 | %20 |
| Saatlik / günlük emir sayısı | 10 / 50 | 30 / 200 |
| Fiyat verisinin azami yaşı | 60 sn | 120 sn |
| Hata devre kesicisi | 15 dakikada 3 hata | 5 hata |
| İzinli pariteler | yalnız BTCUSDT | en çok 5 parite |

Sınırları siz belirlersiniz, ama yalnız tavanın altında: daha sıkı seçebilirsiniz, daha gevşek seçemezsiniz.

- **Yalnız spot:** kaldıraç, marjin, vadeli ve açığa satış reddedilir. Eldekinden fazlası satılamaz.
- **Eksik veya bayat veri ret demektir:** hesap durumu okunamıyorsa, fiyat eskiyse veya kill switch durumu bilinmiyorsa emir geçmez.
- Emir fiyatı son bilinen fiyattan %2'den fazla sapıyorsa reddedilir.
- **Kill switch her şeyi durdurur**, satış dahil.
- **Devre kesiciler yapışkandır:** günlük zarar, düşüş veya hata sınırı aşıldığında yeni alım durur ve siz açıkça sıfırlayana kadar açılmaz. Bu sırada yalnız riski azaltan emir (eldeki varlığın satışı) geçebilir.

## Sınırlar
- Bu kurallar zararı sınırlar; **kâr garantisi vermez** ve yatırım tavsiyesi değildir.
- Ani fiyat boşluklarında gerçekleşen zarar sınırı aşabilir: kurallar yeni emri durdurur, açık pozisyonu kendiliğinden kapatmaz.
- Devre kesiciyi sıfırlama, sınırları kaydetme ve hesap durumunu borsadan okuma henüz yok; bunlar T2 ve T4 ile gelecek.

## Teknik
`services/trade/risk-plane.js` (bağımlılığı olmayan saf modül: `normalizeLimits`, `breakers`, `evaluate`). Testler: `tests/trade-risk-plane.test.js`.

## Sırada (Faz T)
T2 (gerçek emir adaptörü) ve T4 (oturum yetkisi) borsa anahtarı ve açık onayınız olmadan başlamaz (`docs/YASIN-ACTIONS.md` 15. adım).
