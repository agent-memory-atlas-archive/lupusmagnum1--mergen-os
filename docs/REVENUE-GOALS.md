# Gelir hedefleri (B10)

> Durum (2026-10-10): kodda. Canlıda Mergen **yeniden başlatılınca** sohbetten kullanılabilir. Sahte defterle sınandı (4 test). Kasa defterinizde henüz gelir kaydı yok; gerçek veriyle denenmedi.

## Ne yapar
Aylık bir gelir hedefi koyarsınız; Mergen bu ay kasa defterine girdiğiniz gelirleri hedefle karşılaştırır.

- Sohbette: "aylık gelir hedefimi 1000 dolar yap, Mergen AI için 400" ve "gelir hedefinde neredeyim?".
- Rapor: hedef, gerçekleşen, yüzde, kalan, ayın kalan günlerinde günde gereken tutar, kanal bazında döküm (Mergen AI, Mergen Markets, Mergen OS, Mergen Explains, diğer).
- Aynı rapor Gelir & Operasyon panosunun verisine de eklenir.

## Bilmeniz gerekenler
- **Gerçekleşen, sizin girdiğiniz kayıtlardır.** Kasa defterindeki gelir kayıtları hiçbir platformla doğrulanmaz; gelir girmezseniz rapor sıfır gösterir.
- **Kanal, kaydın "kaynak" metninden çıkarılır.** Kayıt eklerken kaynağa kanal adını yazın ("Gumroad - Mergen AI paketi" gibi); eşleşmeyenler "diğer"e düşer.
- **Para birimi çevrilmez.** Hedef hangi para birimindeyse yalnız o birimdeki gelir sayılır; diğerleri ayrı listelenir.
- **Gelir tahmini yapmaz.** "Gidişat" satırı yalnız ayın şimdiye kadarki günlük ortalamasının ay sonuna düz uzatılmasıdır; bir öngörü veya gelir vaadi değildir.
- Hedef yalnız bir ölçüdür; hiçbir işlemi başlatmaz, hiçbir otomasyonu değiştirmez.

## Teknik
`services/revenue/goals.js` (hedef `ops_state` içinde; yeni tablo yok), araçlar `revenue_goal_report` (`read`) ve `revenue_goal_set` (`internal`), uçlar `GET /api/revenue-goals` ve `POST /api/revenue-goals` (yalnız yerel), `services/ops-dashboard.js` (`goals` alanı). Testler: `tests/revenue-goals.test.js`.

## Bu sürümde olmayanlar
Pano sayfasında görsel gösterim (veri hazır; görünüm işi ertelendi), platform satışlarıyla doğrulama, geçmiş ayların karşılaştırması, döviz çevirimi.
