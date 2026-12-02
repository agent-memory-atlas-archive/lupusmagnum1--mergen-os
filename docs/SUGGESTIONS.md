# Proaktif öneri kartları

> Durum (2026-10-10): kodda. Canlıda Mergen **yeniden başlatılınca** kullanılabilir. Test modunda gerçek (salt-okunur) veriyle denendi: iki kart üretti.

## Ne yapar
`/suggestions` sayfası, Mergen'in yerel verinize bakarak hazırladığı "sıradaki yararlı iş" kartlarını gösterir. Sohbette "ne önerirsin" veya "sıradaki iş ne" dediğinizde de aynı liste gelir (`suggestions_list` aracı). Günlük özetin verisine ilk üç öneri eklenir.

Kartlar **hiçbir şeyi çalıştırmaz**. Her kartın tek bir eylemi vardır:
- **Aç:** ilgili sayfaya götürür (Onaylar, Bekleyen Fikirler, Operatör, ana ekran).
- **İsteği kopyala:** kendiniz gönderebileceğiniz bir istek metni verir. Metin siz komut satırına yapıştırıp göndermeden hiçbir şey başlatmaz.

Dil modeli kullanılmaz, dışarıya veri gitmez, maliyeti yoktur.

## Kartlar

| Kart | Ne zaman çıkar | Öncelik |
|---|---|---|
| Kill switch açık | Kill switch açıkken | Önemli |
| Onay isteği bir günden uzun bekliyor | En az bir istek 24 saati geçtiyse | Önemli |
| İş akışı sağlıksız | Etkin bir otomatik iş hata veriyorsa | Önemli |
| Dil modeli bütçesi | Bütçe uyarı veya engel seviyesindeyse | Önemli / Bekliyor |
| Onay isteği bekliyor | Bekleyen istek var, hiçbiri eski değil | Bekliyor |
| Mergen Code önerisi bekliyor | Uygulanmamış bir değişiklik önerisi varsa | Bekliyor |
| İçerik fikri yeniden onaya sunulabilir | Ertelenmiş, yeniden sunulabilir fikir varsa (en yüksek puanlı gösterilir) | Bekliyor |
| Video incelemenizi bekliyor | Hazır durumda video varsa | Bekliyor |
| Yeni içerik fikri yok | 3 gündür fikir yoksa ve bekleyen fikir/video da yoksa | Fikir |
| Yeni sosyal medya taslağı yok | 4 gündür taslak yoksa | Fikir |
| Yedek eski | Son yedek 7 günden eskiyse | Fikir |

En çok altı kart gösterilir. Bir veri okunamazsa o kart çıkmaz; kart uydurulmaz.

## "Şimdi değil"
Kartı bir gün gizler. "Gizlenenleri geri getir" hepsini yeniden açar. Gizleme yalnız bu bilgisayardan yapılabilir.

## Bu sürümde olmayanlar
- Ana ekranda kart görünümü ve gezinme tepsisinde bağlantı yok (görünüm işleri ertelendi). Sayfaya `/suggestions` adresinden veya Kalıcı İzinler ile Bekleyen Fikirler sayfalarındaki bağlantıdan gidilir.
- Takvim, e-posta ve trend kaynaklı öneriler yok: Google bağlantısı kurulu değil ve bu kartlar dış servise çıkmaz.
- Bildirim göndermez; kendiliğinden sohbete yazmaz.
- Öneriler öğrenmez: neyi gizlediğinize göre sıralama değişmez.

## Teknik
`services/operator/suggestions.js` (kurallar saf işlevdir; gizleme kaydı `ops_state` içinde, yeni tablo yok), `services/hud/routes-operator.js` (`/suggestions`, `/api/suggestions`, `POST /api/suggestions/snooze|restore` yalnız yerel), `services/operator/briefing.js` (özete ilk üç öneri), `apps/hud/suggestions.html`. Testler: `tests/suggestions.test.js`.
