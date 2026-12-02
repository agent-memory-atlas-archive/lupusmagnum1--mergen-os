# İlk kullanım deneyimi (aşama 2, madde 1)

> Kısa tasarım ve uygulanan kısım (2026-10-17). Kişisel veri, anahtar veya alan adı içermez.

## Bugün ilk açılışta olan
1. HUD açılır; kurulum tamamlanmamışsa **kurulum sihirbazı** (`/welcome`) kendiliğinden açılır (ad, dil, şehir, ses, model seçimi; anahtarı kullanıcı kendisi girer).
2. Sihirbaz bitince **tanıtım turu** (`/tour`) bir kez açılır.
3. **Yeni (first-steps/1):** sohbette **"İlk 5 dakika"** listesi görünür.

## İlk 5 dakika
| Adım | Ne zaman ✓ olur (mevcut kayıtlardan ölçülür) | Kullanıcıya verilen |
|---|---|---|
| Dil modelini seçin | seçili sağlayıcı yapılandırılmış (anahtar adı var; değer okunmaz) | Language models sayfası bağlantısı |
| İlk sorunuzu sorun | HUD/Telegram'da en az bir kullanıcı mesajı | örnek cümle |
| Hatırlatıcı ya da not | not/hatırlatıcı/yapılacak listesinde kayıt | örnek cümle |
| Onay kartı görün | HUD/Telegram kanalından en az bir onay isteği | örnek cümle + kısa açıklama |
| "Hey Mergen" deyin | uyandırma günlüğünün son 256 KB'inde algılama satırı | kısa açıklama |

- Liste yalnız kurulum bitmişse, kullanıcı kapatmamışsa ve en az bir adım eksikse görünür. Hepsi bitince kendiliğinden kaybolur.
- **Dene** örnek cümleyi yazı kutusuna koyar, **göndermez**; bağlantı sayfayı açar; **Listeyi kapat** tek bayrak yazar (`ops_state`).
- Salt-okunur ve LLM'siz; araç çalıştırmaz, onay vermez. Uçlar yalnız bu bilgisayardan: `GET /api/first-steps`, `POST /api/first-steps/dismiss`.
- Metinler TR/EN; diğer HUD dillerinde İngilizce (on iki dil çevirisi ertelenen dil paketinde).
- Görünüm: mevcut sohbet balonu ve `.pend` bağlantı stili; yeni renk ya da CSS yok.

## Kalan (UI/UX; dondurma sırasında da serbest)
- **Boş durum ekranları — YAPILDI (2026-10-18):** Onaylar, Bekleyen fikirler, Galeri, Öneriler ve Makbuz boşken "nasıl dolar + örnek cümle" satırı; TR/EN çiftleri `hud-i18n-pages.js` sonunda, diğer on dil çeviri paketinde. Eski not: Onaylar, Bekleyen fikirler, Galeri, Öneriler ve Makbuz boşken şu an tek cümle ("Bekleyen onay yok."). Öneri: her birine "nasıl dolar" satırı ve örnek cümle (ör. Onaylar: "Mergen dosya yazmak gibi işlerden önce burada sorar — deneyin: …"). Türkçe kaynaklı sayfalarda çeviri çiftleri gerektiği için dil paketiyle birlikte yapılması önerilir.
