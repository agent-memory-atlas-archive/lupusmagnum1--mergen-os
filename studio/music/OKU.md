# Video müzik kitaplığı

Mergen videonun başlığına ve bölüm başlıklarına bakıp tonunu bulur, müziği o tonun klasöründen seçer.
Klasör boşsa ya da ton bulunamazsa bu klasördeki genel parçaları (`*.mp3`) kullanır.

| Klasör | Ne zaman | Örnek başlık sözcükleri |
|---|---|---|
| `gerilimli/` | kriz, çöküş, skandal, gizem, uyarı | crash, crisis, scam, secret, warning |
| `enerjik/` | rekor, patlama, yükseliş, liste | record, rally, surge, all-time high, top 10 |
| `ilham/` | gelecek, başarı, hikâye, rehber | future, success, story of, how to, guide |
| `sakin/` | açıklama, tarih, temel bilgi | explained, history of, basics, beginner |

- Desteklenen biçimler: mp3, wav, m4a, ogg. Her klasöre en az 3 parça koymak bölüm geçişlerinde çeşitlilik sağlar.
- **Lisans:** her klasöre `LISANS.txt` koyun (ör. "YouTube Ses Kitaplığı, atıf gerekmez" ya da parça adı + atıf metni).
  Mergen bunu videonun manifestine yazar; dosya yoksa yayın kalite kapısı "müzik lisansı bilinmiyor" uyarısı verir.
- Bir işte `music_mood` alanı verilirse otomatik ton yerine o kullanılır.
- Parçalar ve lisans dosyaları depoya girmez (`.gitignore`).
