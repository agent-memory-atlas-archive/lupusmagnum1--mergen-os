# Ayarlar ve bağlantılar: sadeleştirme planı (taslak, 2026-10-20)

> Durum: kullanıcı onayladı (2026-10-20; UX iyileştirmesi sayıldı). **A1 yapıldı** (`services/core/settings-catalog.js`, `services/hud/routes-settings.js`, `apps/hud/assets/hud-settings.js`). **A2 yapıldı** (Setup Center üst kartı: `apps/hud/assets/setup-connections.js`, `apps/hud/assets/hud-qr.js`). **A3 yapıldı** (`services/core/action-permissions.js`, İzinler sayfasında üç durumlu tablo). **A4 ölçme parçası yapıldı** (`services/core/page-usage.js`; rapor `node scripts/page-usage-report.js 7`). **Composio kapsamı genişletildi** (2026-10-20, kullanıcı kararı: Instagram, LinkedIn, Facebook Sayfaları, X, TikTok, Reddit, Pinterest, Discord, YouTube satırları bağlantılar listesinde; ana dala birleştirildi). Sıradaki: yaklaşık bir hafta veri birikince (~2026-10-27) A4'ün sadeleştirme parçası.
> Kapsam: mevcut ayarların ve bağlantıların **kullanım biçimi** (UX). Yeni yetenek eklenmez; dondurmada serbest olan "UI/UX iyileştirmesi" sayılır. Kullanıcı aksini derse §7 ertelenenlere taşınır.

## 1. Sorun

- Ayar ve bağlantı işleri yaklaşık on iki sayfaya dağılmış (setup, llm, permissions, privacy, safety, integrations, activation, voice-tr, voice-packs, remote, pcuse, capabilities). Kullanıcı hangi ayarın nerede olduğunu bilmiyor.
- Bağlantı kurmak HUD'dan çıkmayı, resmi siteyi kendisinin bulmasını ve sonucun tuttuğunu tahmin etmesini gerektiriyor. Bağlantısı eksik kullanıcı özelliklerin yarısını hiç görmüyor.

## 2. Rakiplerden alınan üç fikir

| Kaynak | Fikir | Mergen'e uyarlaması |
|---|---|---|
| OpenJarvis (`jarvis init`) | Donanımı kendisi algılayıp **makul varsayılanlarla** başlar; ayar yapmadan çalışır, anahtarlar sonradan eklenir. | Kurulum soru sormaz; algılar, varsayılanı seçer, "sonra değiştirebilirsiniz" der. |
| usejarvis (Authority) | Her eylem türü için yalnız **üç durum**: İzin ver / Bana sor / Engelle. | İzinler sayfası tek tabloya iner: satır = eylem türü, sütun = üç durum. Mevcut K0–K4 katmanları bunun arkasında aynen kalır; K4 satırları "Engelle"de kilitli görünür. |
| Zoey OS | **Tek anahtar gir, her şey çalışsın.** | İlk açılışta tek zorunlu adım: bir dil modeli. Diğer her bağlantı isteğe bağlı ve neyi açtığı yazılı. |

## 3. Temel ilke: "Söyle, Mergen yapsın; ekran yalnız göstersin ve onaylatsın"

Kullanıcı ne görmek, ne değiştirmek, ne bağlamak isterse **üstteki kutuya yazar ya da söyler**. Mergen ilgili ayarı bulur, şimdiki değerini gösterir, değiştirir ya da onaya sunar.

**Neden yalnız konuşma değil, "konuşma öncelikli + küçük bir yedek ekran":**
1. **Keşif:** kullanıcı var olduğunu bilmediği ayarı soramaz. Ekran "neler yapılabilir" listesidir.
2. **Dil modeli yokken:** ilk açılışta henüz anahtar yok; kill switch ve izinler model çökse de çalışmalı. Bu yüzden arama önce **yerel ve modelsiz** eşleşir.
3. **Gizli değerler:** anahtar ve belirteç sohbetten geçmez, modele gitmez. Mergen sohbete bir **güvenli kutu** koyar; değer kutudan doğrudan kasaya gider.
4. **Maliyet:** "temayı aç" gibi işler için model çağrılmaz; yerel eşleşme bedavadır ve anında olur.

## 4. Parçalar (az ve sade)

1. **Ayar kataloğu (tek kaynak).** Her ayar için: ad, eş anlamlılar ("koyu tema", "karanlık mod"), grup, şimdiki değeri okuyan fonksiyon, izinli değerler, risk düzeyi (serbest / onaylı / yalnız ekrandan) ve açtığı özellikler. Değerleri **mevcut** kodlar değiştirir; katalog yalnız onları adresler. Yeni ayar sistemi kurulmaz.
2. **Üst kutuda yerel eşleşme.** Yazılan metin önce katalogda aranır; tek ve net bir eşleşme çıkarsa küçük bir kart açılır ("Tema: Koyu → Açık yap?"). Eşleşme yoksa istek her zamanki gibi Mergen'e gider.
3. **Tek ajan aracı `settings` (bul / göster / değiştir).** Onaylı ayarlar onay kuyruğuna gider; "yalnız ekrandan" ayarlar (kill switch kapatma, K4) araçla değiştirilmez, yalnız oraya götüren bağlantı verilir.
4. **Bağlantılar listesi (tek liste).** Her satırda: ne açtığı, tahmini süre, durum (Mergen kendisi denetler), tek düğme.
   - OAuth olanlar (Google/YouTube, Composio): küçük **açılır pencere** → izin → pencere kendiliğinden kapanır → satır "BAĞLI ✓".
   - Belirteç isteyenler (Telegram, model anahtarları): kısa tarif + telefona **QR** + **güvenli kutu** + Mergen'in sınaması ("çalışıyor ✓").
   - Üstte özet: "Özelliklerin %X'i açık; kalan N bağlantı şunları açar."
5. **Tek "Ayarlar" sayfası, dört bölüm:** Bağlantılar · Model ve maliyet · İzinler (üç durumlu tablo) · Görünüm ve ses. Eski sayfalar silinmez; adresleri çalışmaya devam eder, aramadan da bulunur (uyumluluk).

## 5. Sıra (her adım ayrı commit, testli)

| # | İş | Bitti sayılır |
|---|---|---|
| A1 | Ayar kataloğu + üst kutuda yerel eşleşme + `settings` aracı | "koyu tema", "maliyet tavanı ne", "Telegram bağlı mı" modelsiz yanıtlanır; testler geçer |
| A2 | Bağlantılar listesi: açılır pencere OAuth, QR, güvenli kutu, kendiliğinden denetim | YouTube ve Telegram bu listeden HUD'dan çıkmadan bağlanır |
| A3 | İzinler üç durumlu tablo | Her eylem türü tek satırda; K4 kilitli görünür |
| A4 | System Hub sadeleştirme: önce hangi sayfaların açıldığını **yerelde** sayıp (dışarı veri yok) bir hafta ölçmek, sonra az kullanılanları aramaya katlamak | Hub'da yalnız sık kullanılanlar kalır; geri kalan aramadan bulunur |

A4 bilerek en sonda: önce ölçülür, sonra sadeleştirilir; tahminle sayfa gizlenmez.

## 6. Değişmeyenler

- Koyu tema varsayılan ve görsel kimlik korunur; renkler belirteç.
- Onay kuyruğu, K0–K4, kill switch, kanıt ve injection kalkanı aynen geçerli; katalog ve araç bunların üstünde çalışır, yerine geçmez.
- Gizli değerler sohbetten, günlükten ve modelden geçmez.
- Yeni npm paketi, ikinci ayar/onay sistemi, gömülü tarayıcı yok.

## 7. Kullanıcının karar vereceği iki şey

1. Bu iş dondurmada "UX iyileştirmesi" sayılsın mı (önerim: evet; yeni yetenek değil).
2. Başlangıç: A1'den mi (önerim: herkesi etkiler, en ucuzu), yoksa hesap işini kolaylaştıran A2'den mi?
