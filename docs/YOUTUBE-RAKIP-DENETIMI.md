# YouTube rakip kanal denetimi (2026-11-10)

Niş: Türkçe, yüzsüz, ekran anlatımlı **yapay zekâ araçları ve iş otomasyonu öğreticileri** (seçim gerekçesi: `docs/SESSION-HANDOFF.md` §7 (21)).

Yöntem: eklenti kurulu değil (`ListPlugins` boş). Veriler tarayıcıyla, YouTube'un herkese açık arama ve kanal "Videolar" sayfalarından, oturum açmadan okundu. Yayın, yorum, abonelik yok. Mergen kodu değişmedi.

Etiketler: **[G]** gözlem (sayfada görülen), **[H]** hesap (gözlemden türetilen), **[T]** tahmin (yorum; doğrulanmadı).

Sınırlar: izlenme sayıları YouTube'un yuvarladığı değerlerdir ("B" = bin). Son 1–2 günün videoları henüz olgunlaşmamıştır. Kapak görselleri ve yüzlü/yüzsüz ayrımı **doğrulanamadı** (panelde küçük resimler yüklenmedi). Toplam izlenme ve kuruluş tarihi okunmadı.

## Özet tablo

| Kanal | Abone [G] | Video [G] | Son 10 videoda sıklık [H] | Son 10 ortanca izlenme [H] | Ortanca / abone [H] |
|---|---|---|---|---|---|
| Mert Durmazer \| Digital Academy (`@DigitalAcademyTurkiye`) | 33,9 B | 380 | 9 günde 10 video (günde ~1) | ~3,7 B | 0,11 |
| AI Mevzuları (`@aimevzulari`) | 21,9 B | 285 | ~4 haftada 10 video (haftada ~2,5) | ~2,9 B | 0,13 |
| Forn AI (`@FornYapayZeka`) | 2,9 B | 37 | ~4 haftada 10 video (haftada ~2,5) | ~4,4 B | 1,5 |

Yan not, küçük emsal: Cepksat (`@cepksat`) 476 abone, 77 video, ~3 haftada 10 video, ortanca ~0,9 B (abonenin 1,9 katı) [G/H].

## 1. Digital Academy

- **[G]** Son 10 video: 1,3 B · 2,3 B · 2,1 B · 6,1 B · 6,8 B · 1,4 B · 5,1 B · 6,6 B · 1,4 B · 21 B. Süre 5–17 dk.
- **[G]** Başlık konuları: Claude / Claude Code (4), model haberi (Qwen, Kling, OpenAI), para kazanma ve danışmanlık (2), karşılaştırma testi (2).
- **[G]** Başlık kalıbı: yıl + sayı ("2027'de … 31 Yolu"), "Tam Kurs / Kapsamlı Rehber", birinci tekil deney ("Kurdum, Yarıştırdım"), merak boşluğu ("Kazanan Beklediğin Değil").
- **[H]** En iyi iki video (21 B, 17 B) büyük model/fiyat haberine aynı gün tepki; rehber videolar 5–7 B bandında dengeli; "genel fikir" videoları 1,3–1,5 B'de kalıyor.
- **[T]** Günlük yayın temposu tek kişilik yüzsüz bir kanalın eşleşemeyeceği bir haber hızı; bu alanda yarışılmaz.

## 2. AI Mevzuları

- **[G]** Son 10 video: 14 B · 3 B · 2,8 B · 1,7 B · 4,7 B · 2,7 B · 47 B · 2,4 B · 7,3 B · 0,99 B. Süre 7–53 dk.
- **[G]** Konular: yapay zekâyla animasyon/video üretimi (5), Claude istem rehberi (2), model haberi (3).
- **[G]** Başlık kalıbı: büyük harfli tepki başlıkları ("OPENAI ÇITAYI ARŞA ÇIKARDI!") ile uzun açıklayıcı öğretici başlıkları karışık.
- **[H]** En çok izlenen video 53 dakikalık "Full Kurs" (47 B, ortancanın ~16 katı); listenin 11. videosu olan resmi istem rehberi de 12 B. Uzun, eksiksiz öğretici bu kanalda haberden daha çok tutuyor.
- **[T]** Kitle "yapay zekâyla içerik üreten"lere kaymış; iş otomasyonu tarafı boş.

## 3. Forn AI

- **[G]** Son 10 video: 3,7 B · 4,7 B · 4 B · 2 B · 3,8 B · 10 B · 19 B · 12 B · 9,5 B · 1,9 B. Süre 6–41 dk.
- **[G]** Konular: model karşılaştırma ve "yanlış kullanıyorsunuz" (3), kişisel deney ("beyin ameliyatı yaptım", "CS2'yi kopyaladım") (4), sıfırdan başlangıç dersi (2).
- **[G]** Başlık kalıbı: kısa (4–8 sözcük), birinci tekil, iddialı; yıl/sayı yok.
- **[H]** 37 videoyla ortanca izlenme abone sayısının 1,5 katı: izlenmenin çoğu abone dışından (öneri/arama) geliyor; üç kanal içinde en hızlı büyüyen profil.
- **[T]** Küçük kanalın büyüme yolu burada görünüyor: haber kovalamak değil, tek bir somut deneyi kısa başlıkla anlatmak.

## Ortak kalıplar

- **[G]** Dört kanalın son ~45 başlığında "n8n", "Make", "Zapier" **hiç geçmiyor**; "otomasyon" sözcüğü yok. Baskın konu Claude / Claude Code ve model çıkışları.
- **[G]** Başlıklarda ev/ofis işi (e-posta, takvim, fatura, dosya, rapor) geçmiyor; hedef kitle geliştirici ya da içerik üretici.
- **[H]** Ortancanın 3 katını aşan videolar iki türde: büyük model haberine aynı gün tepki ve uzun "tam kurs".
- **[G]** Küçük emsallerde kişisel asistan ilgisi var: "Herkes Jarvis Yapıyor…" (Cepksat, 926), "Kendi Kişisel Yapay Zeka Asistanınızı Kurun" (RepoAvcısı).

## Boşluklar (hepsi [T])

1. **Kod bilmeyenler için iş otomasyonu:** "her sabah e-postalarımı özetleyen akış", "faturaları klasörleyen akış" gibi tek iş, tek video. Aramada bu sorguya yalnız birkaç yüz abonelik kanallar çıktı.
2. **Yerel ve gizlilik öncelikli kurulum:** buluta veri göndermeden çalışan asistan/araç; rakiplerde yalnız model karşılaştırması olarak geçiyor.
3. **Ekran anlatımlı "adım adım, birlikte yap" biçimi:** rakiplerin güçlü videoları ya haber ya uzun kurs; 8–12 dakikalık tek sonuçlu öğretici orta bant boş.
4. **Haber yarışı önerilmez:** günlük yayın yapan 30 B'lik kanalla hızda yarışmak yerine kalıcı (arama ile bulunan) öğreticiler.

## Öneri (Claude'un görüşü)

- Niş daraltılsın: "yapay zekâ araçları" geneli dolu; **"kod yazmadan iş otomasyonu ve kişisel asistan"** alt nişi boş. Model haberleri kanalın işi olmasın.
- Başlık kalıbı Forn AI'dan: kısa, birinci tekil, tek somut sonuç. Biçim AI Mevzuları'nın tuttuğu "eksiksiz öğretici"den.
- Tempo: haftada 2 video; Studio'nun ekran öğreticisi ve şema anlatımı türleriyle üretilebilir.
- İlk 5 konu taslağı ayrı adımda, kullanıcı onayıyla çıkarılır. Yükleme her zaman kullanıcının hesabıyla ve video başına onayla.

## Doğrulanması gerekenler

- Kapak kalıbı ve yüzlü/yüzsüz ayrımı (kullanıcı kanalları açıp bakabilir ya da eklenti kurulunca yeniden ölçülür).
- Seçilen alt niş için arama hacmi (eklenti ya da YouTube arama önerileriyle).
