# Otomatik video kurgu (B13)

> Durum (2026-10-10): kodda. Canlıda Mergen **yeniden başlatılınca** sohbetten kullanılabilir. Gerçek ffmpeg ve yerel konuşma tanıma ile geçici klasörde denendi; canlı Mergen üzerinden (sohbet ve onay akışıyla) henüz denenmedi.

## Ne yapar
Çalışma alanındaki bir videoyu kural tabanlı kurgular ve **yeni bir dosya** olarak kaydeder. Dosya yazdığı için onayınıza gelir (isterseniz `/permissions` sayfasından kalıcı izin verebilirsiniz).

| İşlem | Ne yapar |
|---|---|
| Klip | Verdiğiniz başlangıç ve bitiş saniyeleri arasını alır |
| Sessizlik kesme | Sessiz bölümleri ölçer ve atar; konuşmanın iki ucunda küçük bir pay bırakır |
| Dikey | Ortadan 9:16 kırpar ve 1080×1920'ye ölçekler |
| Altyazı | Konuşmayı bilgisayarınızdaki modelle yazıya döker, kısa satırlar hâlinde videoya gömer ve ayrıca bir `.srt` dosyası bırakır (İngilizce, Türkçe veya otomatik) |
| Fon müziği | Çalışma alanındaki bir ses dosyasını düşük seviyede fona karıştırır; müzik kısaysa döner, video boyuna kesilir |
| Giriş / çıkış | Çalışma alanındaki kısa videoları (en çok 60 sn) başa ve sona ekler; ana videonun boyutuna sığdırılır |

İşlemler şu sırayla uygulanır: klip ve sessizlik kesme ve dikey → altyazı → müzik → giriş/çıkış.

## Kısa klip önerisi
`video_clip_suggest` uzun bir videonun (en çok 45 dakika) konuşmasını yazıya döker ve kısa klip için **aralık önerir**: başlangıç, bitiş, metin ve puan. Salt-okunurdur, onay istemez, dosya üretmez. Beğendiğiniz aralığı kurguya "şu aralığı kes" diyerek verirsiniz.

Öneri kuralları: klip bir duraklamadan veya cümle sonundan sonra başlar, istenen uzunlukta bir cümle sonunda biter; konuşma yoğun, soru veya "neden / nasıl / işte" gibi bir açılışla başlayan bölümler öne geçer. **Bu, neyin izleneceğine dair bir tahmin değildir**; yalnız temiz başlayıp temiz biten, yoğun bölümleri bulur.

Örnek istekler: "workspace'teki kayit.mp4 videosunun 30. ile 90. saniyeleri arasını al, sessiz yerleri kes, dikey yap ve İngilizce altyazı ekle"; "uzun.mp4 için üç kısa klip öner"; "klibe audio/fon.mp3 müziğini ve intro.mp4 girişini ekle".

## Sınırlar
- Kaynak dosya değişmez; çıktı yalnız çalışma alanındaki `videos/` klasörüne yazılır ve var olan dosyanın üzerine yazılmaz.
- **Yayınlamaz, yüklemez.** Yayın araçları ayrıdır ve onaylıdır.
- Tamamen yerel: kurulu ffmpeg ve önbellekteki konuşma tanıma modeli kullanılır; hiçbir şey indirilmez.
- Kaynak en çok 3 saat, tek çıktı en çok 30 dakika, altyazılı çıktı en çok 20 dakika olabilir. Daha uzun videoda klip aralığı seçin.
- Dikey kırpma her zaman ortadandır; konuşanı takip etmez.
- Altyazı konuşma tanımanın duyduğunu yazar; özel adlarda hata olabilir (ilk denemede "Peirce" yerine "Pears" yazdı). Yayından önce okuyun.
- Videoda zaten yazı varsa gömülen altyazı onunla üst üste binebilir.
- **Müzik ve giriş/çıkış dosyalarını siz sağlarsınız.** Mergen müzik indirmez; kullandığınız müziğin lisansı sizin sorumluluğunuzdadır.
- Giriş eklendiğinde ayrı `.srt` dosyası bırakılmaz (zamanlar kayar); altyazı videoya gömülü kalır.
- **Bu sürümde yok:** konuşanı takip eden kırpma, sahne algılama, geçiş efektleri, müziğin konuşmada kendiliğinden kısılması, yaratıcı kurgu.

## Doğrulama
- Yapay test videosu (8 sn, ortasında 3 sn sessizlik): sessizlik kesilip 5,3 sn'ye indi, dikey 1080×1920 çıktı üretildi.
- Gerçek anlatımlı bir videonun kopyası: 15 saniyelik klip, 8 altyazı satırı, toplam 13 saniyede; gömülen altyazı bir kareden gözle kontrol edildi.
- Aynı videoda tam zincir (12 sn klip + altyazı + fon müziği + 2 sn giriş + 2 sn çıkış): 16 saniyelik çıktı 13 saniyede üretildi. Müzik ve giriş/çıkış yapay test dosyalarıyla denendi; gerçek bir müzik parçasıyla ses dengesi dinlenmedi.
- Klip önerisi 48 saniyelik gerçek videoda 5 saniyede iki aralık önerdi (biri "Here is what it means for you" ile başlayan 20 saniyelik bölüm).

## Teknik
`services/video-edit.js` (saf işlevler: `validate`, `parseSilence`, `keepSegments`, `encodeArgs`; `musicArgs`, `concatArgs`, `suggestClips`; akışlar `edit` ve `suggest`), `studio/subtitle_tool.py` (faster-whisper, çevrimdışı), araçlar `video_edit` (`write`) ve `video_clip_suggest` (`read`, dış içerik). Yeni paket yok. Testler: `tests/video-edit.test.js`.
