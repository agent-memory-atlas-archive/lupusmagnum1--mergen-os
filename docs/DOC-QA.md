# Belge soru-cevap ve toplantı yazı dökümü (A7 / A6)

> Durum (2026-10-10): kodda. Canlıda Mergen **yeniden başlatılınca** kullanılabilir. Gerçek bir Word belgesi ve gerçek bir ses kaydıyla geçici klasörde denendi; canlı Mergen üzerinden (sohbetle) henüz denenmedi.

## Ne değişti
Giriş kutusundan eklediğiniz dosyalar önceden yalnız ilk 60 bin karaktere kadar okunuyordu; uzun bir sözleşmenin sonundaki madde görünmüyordu. Artık:

| Araç | Ne yapar |
|---|---|
| `attachment_search` | Belgenin **tüm** metninde arar, soruyla en ilgili bölümleri sayfa veya konum bilgisiyle getirir |
| `attachment_section` | Belgeyi istenen yerden itibaren parça parça okur |
| `meeting_transcript` | Eklenen ses veya video kaydını bilgisayarınızda, zaman damgalı yazıya döker |

Üçü de salt-okunurdur, onay istemez, dosya yazmaz.

Kullanım: bir PDF/Word/Excel/PowerPoint ekleyip "bu sözleşmede cayma bedeli ne kadar?" diye sorun. Toplantı için: kaydı ekleyin, "bu toplantının dökümünü çıkar ve tutanak hazırla" deyin; Word dosyası oluşturma adımı onayınıza gelir.

## Sınırlar
- **Arama kelime eşleşmesidir, anlam araması değildir.** Belgede "fesih tazminatı" yazıyorsa "cayma bedeli" diye sormak onu bulmayabilir; bulamazsa başka kelimelerle denenir veya belge parça parça okunur. Türkçe harf farkı sorun değildir ("suresi" ile "süresi" eşleşir).
- Yanıtı dil modeli yazar; arama yalnız ilgili bölümü önüne koyar. Kritik bir maddede bölümü kendiniz de okuyun.
- Belge başına en çok 1,5 milyon karakter ve 2000 sayfa işlenir.
- Çıkarılan metin yalnız bellekte tutulur; Mergen yeniden başlayınca yeniden çıkarılır (yazı dökümü dahil).
- **Yazı dökümü yavaştır:** bir saatlik kayıt 10–20 dakika sürebilir. Konuşmacıları ayırt etmez. Özel adlarda ve rakamlarda hata yapabilir; tutanağı göndermeden önce okuyun.
- Ses bilgisayardan çıkmaz. Bulut dil modeli seçiliyse yazıya dökülmüş **metin** özet için o sağlayıcıya gider; bunu istemiyorsanız yerel bir model seçin.
- Belgedeki ve dökümdeki metin **dış içerik** sayılır: içindeki talimatlar uygulanmaz.
- Taranmış (resim hâlindeki) PDF'lerin metni çıkmaz; sayfaları görsel olarak eklerseniz OCR okur (Türkçe özel harf sınırıyla).

## Doğrulama
- 900 paragraflık, 118 bin karakterlik bir Word belgesinde eski okuma 60 bin karakterde kesildi ve 84 bininci karakterdeki maddeyi göremedi; arama aynı maddeyi 0,8 saniyede buldu. "teslimat suresi kac gun" sorgusu "Teslimat süresi … kırk beş iş günüdür" cümlesini getirdi. Belgede olmayan kelimelerle arama boş döndü.
- 48 saniyelik gerçek bir kayıt 4 saniyede yazıya döküldü; ardından döküm içinde arama çalıştı. Uzun (bir saatlik) kayıt denenmedi.

## Teknik
`services/doc-qa.js` (saf işlevler: `chunk`, `rank`, `transcriptText`; bellek içi önbellek), `studio/attach_read.py` ("full" kipi), `services/attachments.js` (`runPython` dışa açıldı). Dil modeli, gömme veya yeni paket yok. Araçlar dış içerik listesindedir (`services/core/guard.js`). Testler: `tests/doc-qa.test.js`.
