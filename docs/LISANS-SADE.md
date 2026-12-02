# Lisans, sade dille (karar belgesi)

*2026-11-04. Hukuki tavsiye değildir; seçim yapıldıktan sonra son metni bir avukata ya da açık kaynak deneyimi olan birine göstermek iyi olur.*

## 1. Lisans ne işe yarar?

Kodu GitHub'a koymak, başkalarına onu **kullanma izni vermek** demek değildir. İzni lisans verir. Lisans üç soruyu yanıtlar:

1. Başkası Mergen'i indirip **kullanabilir mi**?
2. Değiştirip **kendi ürünü gibi dağıtabilir ya da satabilir mi**?
3. Değiştirdiyse **değişikliklerini paylaşmak zorunda mı**?

**Bugünkü durum:** `LICENSE` "Tüm hakları saklıdır" diyor, `package.json` da `UNLICENSED`. Depo açılsa bile kimse Mergen'i yasal olarak kullanamaz, değiştiremez ya da katkı veremez; insanlar yalnız bakabilir. Bu geçici bir durum. "İnsanlık Mergen'i tanısın" hedefi için bir seçim yapılması gerekiyor.

## 2. Seçenekler, senin hedeflerine göre

Senin üç hedefin var: **(A)** Mergen yayılsın ve insanlar katkı versin, **(B)** Mergen'den para kazan, **(C)** büyük bir şirket Mergen'i kopyalayıp senin yerine satmasın.

| Lisans | Kısaca | (A) Yayılma | (B) Para | (C) Kopyaya karşı |
|---|---|---|---|---|
| **MIT / Apache-2.0** | "Ne istersen yap, adımı sil yeter." | En hızlı | Zayıf: herkes ücretsiz satabilir | Yok |
| **AGPL-3.0** | "Ücretsiz kullan. Değiştirip dağıtırsan ya da internet hizmeti olarak sunarsan, değişikliklerini de aynı lisansla açmak zorundasın." | Hızlı (gerçek açık kaynak) | İyi: kodunu kapatmak isteyen şirket senden **ticari lisans** satın alır | Güçlü |
| **FSL / BUSL** | "Kaynak görünür, kullan; ama benimle **rekabet eden** ticari ürün yapamazsın. 2–4 yıl sonra MIT/Apache'ye döner." | Orta (bazı topluluklar "gerçek açık kaynak değil" der) | İyi | Çok güçlü |
| **Kapalı kaynak** (ücretsiz + Pro) | "İndir kullan; kod benim." | En yavaş | İyi | En güçlü |

### Gerçek hayattan örnekler

- **AGPL + ticari lisans:** Grafana, MongoDB'nin eski hâli, Nextcloud, Bitwarden sunucusu. Bireysel kullanıcı hiçbir şey ödemez ve hiçbir şey açmak zorunda kalmaz. Kodu kendi kapalı ürününe gömmek isteyen şirket ise ya kodunu açar ya da sana öder.
- **FSL:** Sentry. Kod açık, rakip ürün yapılamıyor, iki yıl sonra serbest kalıyor.
- **MIT:** Çoğu küçük kütüphane. Yayılır, ama bir şirket kopyalayıp satarsa elinde hiçbir şey kalmaz.

## 3. Mergen'e özel durum

- **Mergen bir masaüstü uygulaması; kullanıcılar bireyler.** AGPL bireysel kullanıcıyı hiç etkilemez: kurar, kullanır, değiştirir. Yükümlülük yalnız Mergen'i değiştirip **başkasına dağıtan** ya da **internet hizmeti olarak sunan** kişide doğar.
- **En büyük risk**, birinin Mergen'i alıp "bulut Mergen" diye para karşılığı sunması. AGPL tam olarak bunu engeller: hizmet olarak sunan, değişikliklerini açmak zorundadır.
- **Ticari lisansla para kazanmak için bir şart var: katkı sözleşmesi (CLA).** Başkalarının kodunu da ticari lisansla satabilmek için katkı verenlerin "bu katkıyı ticari lisansla da dağıtabilirsin" diye onay vermesi gerekir. Bu, GitHub'da her PR'da tek tıklık bir onaydır (CLA Assistant); `CONTRIBUTING.md`'ye eklenir.
- **Trade kodu** zaten açık depoya girmeyecek (kararın 2026-10-31); lisans onu etkilemez.

## 4. Kullandığımız parçaların lisansları (seçimi kısıtlıyor mu?)

| Parça | Lisansı | Etkisi |
|---|---|---|
| Supertonic ses modeli | **Open RAIL-M** | Ticari kullanım serbest, ama kötüye kullanım yasakları (yanıltıcı içerik, taciz vb.) modelle birlikte aktarılmalı. Modeli depoya koymuyoruz; kurulumda indiriliyor, belgeye not yeter. |
| Kokoro ses modeli | Apache-2.0 | Serbest |
| FLUX.1-schnell (görsel) | Apache-2.0 | Serbest. Not: FLUX.1-**dev** ticari kullanıma kapalı; kodda yalnız schnell var. |
| Node paketleri (playwright, node-pty, xterm, web-push…) | MIT / Apache | AGPL ile uyumlu |
| `ccxt` | MIT | Trade ile birlikte açık depodan çıkıyor |
| Video arka plan müzikleri (`studio/music`, MoneyPrinterTurbo'dan 29 mp3) | **Belirsiz** | Depoda yok, iyi. Ama YouTube'da gelir için kaynakları doğrulanmalı (telif tespiti riski). Ayrı iş. |

Sonuç: hiçbir parça AGPL'yi ya da ticari lisansı engellemiyor.

## 5. Önerim

**AGPL-3.0 + ticari lisans + katkı sözleşmesi (CLA).** Gerekçesi:

1. Gerçek açık kaynak olduğu için Hacker News, Reddit ve yerel yapay zeka topluluğu güvenir ve yayar (hedef A).
2. "Yerel ve güvenli" iddiasının kanıtı kodun kendisidir: herkes okuyabilir.
3. Bulut kopyasını engeller (hedef C).
4. Gelir yolları açık kalır (hedef B): şirketlere ticari lisans, Pro paket/destek, mağazadaki ücretli paketler, kurulum hizmeti.

İkinci seçenek **FSL** olur: daha korumacı, ama "gerçek açık kaynak değil" eleştirisi alır ve katkı daha az gelir.

## 6. Senden beklenen kararlar

1. **Lisans:** AGPL-3.0 + ticari (önerilen) / FSL / MIT / kapalı?
2. **Telif sahibi adı:** `LICENSE`'ta kendi adın mı, yoksa ileride kurulacak şirketin adı mı yazsın? (Şimdilik ad, sonra şirkete devir mümkün.)
3. **CLA:** her katkıda tek tıklık onay istensin mi? (Ticari lisans seçilirse gerekli.)

Seçimden sonra benim yapacaklarım: `LICENSE` metni, `package.json` lisans alanı, README'ye lisans bölümü, `CONTRIBUTING.md`'ye CLA, ticari lisans için kısa bir "iletişim" sayfası taslağı. Yayın ya da dış hesap açma senin onayınla.
