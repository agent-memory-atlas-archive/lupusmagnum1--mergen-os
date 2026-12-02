# Paper/demo kayıt raporu (Faz T1)

> Durum (2026-10-10): kodda. Canlıda Mergen **yeniden başlatılınca** sohbetten kullanılabilir. Sahte kayıtlarla sınandı (4 test) ve mevcut yerel kayıtlarınızla salt-okunur olarak bir kez çalıştırıldı. **Emir vermez; gerçek işlem hâlâ uygulanmamıştır.**

## Ne yapar
"30+ günlük paper/demo kaydı var mı ve komisyon sonrası net sonuç ne?" sorusunu yanıtlar. Yalnız mevcut emir kayıtlarını okur; hiçbir şey yazmaz, ayar değiştirmez, borsaya bağlanmaz.

Sohbette: "paper trade raporunu göster" (araç: `trade_demo_report`).

## Raporda ne var
- Kayıt kaç günlük, kaç emir, kaç farklı günde işlem yapılmış.
- Net sonuç (tutar ve yüzde), gerçekleşen kâr/zarar, açık pozisyonun değeri ve gerçekleşmemiş kâr/zararı.
- Tahmini komisyon, en büyük düşüş, kazanan ve kaybeden satış sayısı, strateji bazında döküm.
- İki defter ayrı gösterilir: **paper** (yerel simülasyon) ve **demo** (borsanın demo ortamında gerçekleşen dolumlar). Demo kayıtlarında komisyon yoktur; rapor emir başına %0,1 tahmini komisyon düşer.

## Kayıt şartı
En az **30 gün** kayıt, **10 emir** ve **5 farklı işlem günü**. Bu şart yalnız kaydın süresini ve yeterli işlem olup olmadığını ölçer. **Kazanç şartı değildir** ve işlem yapma önerisi değildir: zarar eden bir kayıt da şartı karşılar; kararı siz verirsiniz.

## İlk okuma (2026-10-10, mevcut kayıtlarınız)
Paper defteri: 13 günlük kayıt, 18 emir, 10 işlem günü, net +6,81 (+%0,68), tahmini komisyon 1,80, en büyük düşüş %0,29, bir açık pozisyon. Şart için 17 gün daha kayıt gerekiyor. Bu bir ölçümdür, yatırım tavsiyesi değildir.

## Sınırlar
- En büyük düşüş yalnız emir anlarındaki değerle ölçülür; gün içi gerçek düşüş daha büyük olabilir.
- Açık pozisyon, güncel piyasa fiyatıyla değil son kayıtlı emir fiyatıyla değerlenir.
- Paper portföyü sıfırlandığında eski emirler silinir; rapor yalnız son sıfırlamadan sonrasını kapsar.
- Geçmiş sonuç geleceği göstermez.

## Teknik
`services/trade/demo-report.js` (saf işlevler: `analyzeLedger`, `build`; okuyucu `report`), araç `trade_demo_report` (`read`). `services/trader.js` değişmedi. Testler: `tests/trade-demo-report.test.js`.

## Sırada (Faz T)
T2 (gerçek emir adaptörü) borsa anahtarı ve açık onayınız olmadan başlamaz (`docs/YASIN-ACTIONS.md` 15. adım). T3 (risk düzlemi) ondan önce saf kurallar olarak hazırlanabilir.
