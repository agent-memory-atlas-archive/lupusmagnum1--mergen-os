# Gece denemesi — 2026-11-05: "Mergen yaptığı her şeyi daha kaliteli yapabilir mi?"

Yöntem: HUD `/command` ucu (gerçek sohbet yolu), 4 tur ve ~50 gerçekçi istek; uçlar (`/api/review/*`, `/api/suggestions`, `/api/receipt`, `/api/self-test/run`, `/api/files-index`, `/api/jobs`); denetim (`audit`) ve günlükten (`logs/mergen.log`) araç çağrıları. Gönderme, yayın, ödeme, silme, hesap ve parola işlemi yapılmadı. Testler başta 1723/1723, sonda 1730/1730.

**Kısa cevap: evet, yapabilir.** Mergen'in araçları genelde doğru. Kalitesizliğin çoğu araçlardan gelmiyor; aracı seçen ve sonucu anlatan katmandan geliyor: yönlendirme, uzman ajanların bağlamı, adım sınırı ve ücretsiz modelin dil kalitesi. Bu gece bulunan 15 hatanın 14'ü düzeltildi; her biri ayrı commit.

## 1. Düzeltilen hatalar (commit sırasıyla)

| # | Alan | Ne oluyordu | Düzeltme | Commit |
|---|---|---|---|---|
| 1 | Öneri kartları | `info@` / `noreply` bültenleri "sözünü tutmadı" kartı açıyordu | Otomatik göndericiler ve updates/forums kategorileri atlanıyor | `890bb88` |
| 2 | Tekrar avcısı | Çentik düğmesinin hazır istemi alışkanlık sayılıyordu ("her gün 15:00'da otomatik geri kurayım mı"); aynı öneri her açılışta yeniden geliyordu | Hazır istem sayılmıyor; önerilenler dosyada tutuluyor | `691f4d6` |
| 3 | Uzman ajanlar | Tarihi bilmiyorlardı: e-posta `after:2025/01/13` ile arandı, 2014 takvim etkinliği "bu hafta (2025)" diye anlatıldı | İsteme İstanbul saatiyle tarih eklendi | `22cba96` |
| 4 | Lens düzeltmesi | Yanıt "Haklısınız, yanıtlarımı araç sonuçlarına dayandırmalıyım…" diye başlıyordu | Yeniden yazımda özür ya da düzeltme notu istenmiyor | `5122130` |
| 5 | Döviz | "Dolar kaç TL" sorusuna Kara "aracım yok" dedi | Kara'ya web araması verildi (yanıtta kaynak ve saat söyleniyor) | `6f0d784` |
| 6 | Model maliyeti | Araç turundan sonra zorluk araç çıktısından ölçülüyordu; "bildirimlerimi oku" en pahalı model olan Gemini 2.5 Pro'ya gidiyordu | Zorluk kullanıcının mesajından ölçülüyor | `8aa7962` |
| 7 | Ekran | "Ekranımda ne var" iki turda da görüntüyü buluta gönderen onay kartına düştü | Genel soru yerelde okunuyor, onay istemiyor; resim/grafik sorusu yine bulut + onay | `1459bd3`, `0fdc82c` |
| 8 | Gmail | Yeniden başlatmadan sonra bozuk yerel Google iznine gidildi, "erişim yok" dendi | Yetki hatası izi yeniden başlatmada da kalıyor; hata metni Composio araçlarını öneriyor | `ae94bae` |
| 9 | Onay listesi | "1: [Iris · Mail & Calendar]" — neyin onaylanacağı yazmıyordu; onay kartında modele yazılmış talimatlar görünüyordu | Uzman imzası çıkarıldı, işin ne yaptığı okunuyor; kartta yalnız ilk cümle | `4feed0f` |
| 10 | **Uydurma** | Core 8 adım sınırını sayfalamayla tüketti; orkestratör "Weekly self-improvement başarısız, conversation_review zaman aşımı" diye tamamen uydurma yazdı | Sınırda araçsız son tur; o tur da boş kalırsa "sonuç bilinmiyor, tahmin etme" | `9e7e31b` |
| 11 | İş akışı aracı | Çıktı 19 KB'tı (85 satır, 64'ü kapalı) | Önce sorunlular, kapalılar yalnız sayı: 4,6 KB | `42c28e9` |
| 12 | Görsel | `style:"minimalist poster"` işi 0 sn'de düşürdü, kullanıcıya yine "3 dk 53 sn'de hazır" dendi | Serbest stil tarife ekleniyor; geçersiz istek arka plana girmeden hata veriyor (`precheck`) | `3beb0fc` |
| 13 | Görsel | Nova istemi Türkçe gönderdi; FLUX göl yerine mavi çizgiler üretti | Türkçe istem reddediliyor, model İngilizceye çevirip yeniden deniyor (doğrulandı) | `912caf7` |
| 14 | Dil | Hava durumu yanıtı "🌧️外套" ile bitti | Kullanıcı o alfabeyle yazmadıysa Çince/Japonca/Korece parçalar yanıttan atılıyor | `98601df` |
| 15 | **Uydurma** | "Son bildirimlerimi oku" `media_control`'e gitti; önceki e-posta listesi bildirim diye yazıldı. İş akışı sorusu `schedule_list`'ten "hepsi sağlıklı" diye uyduruldu | Bildirim ve tam yollu dosya Hex'e, iş akışı sağlığı Core'a ilk turda gidiyor (doğrulandı) | `c4b9903` |

Son turda yeniden denendi ve doğru çıktı: bildirimler, iş akışı sağlığı (`mergen_weekly_op_deck` degraded, %40), takvim (2–9 Kasım, boş), e-posta özeti (Composio), dolar (kaynaklı), ekran (yerel), görsel istemi (İngilizce).

## 2. Hâlâ açık sorunlar (öncelik sırasıyla)

1. **Tam yolu verilen dosya bulunamıyor.** Model `H:\Downloads\Mergen OS — İlerleme Kaydı.md` yolunu `Mergen OS\İlerleme Kaydı.md` diye bozuyor (" — " düşüyor). Ardından `file_list` ile dosyayı görüyor ama yeniden denemiyor. Öneri: `file_read` "yok" dediğinde aynı klasörde en yakın adı önersin ya da kullanıcının mesajındaki yolu birebir kullansın. Küçük bir düzeltme.
2. **Her ret kalıcı kurala dönüşüyor.** `agent.decide` her redde "Benzer işlemleri sormadan önerme" hafızası yazıyor. Bu gece bir deneme reddim (#440 screen_look) talimata girdi; e-posta taslağı reddi de aynısını yapardı. Hafızadaki eski kayıtları silecek bir arayüz de yok. Öneri: kural için aynı araç 14 gün içinde en az 2 kez reddedilmeli, kaydın süresi dolmalı ve sohbette "bunu unut" ile silinebilmeli. Bu, kullanıcı kararı olan "onaylardan öğrenme"yi değiştirir, bu yüzden **karar sizin**. Bekleyen: hafızadaki #110 kaydı benim denememden geliyor.
3. **Uydurulmuş alıcı.** "Ayşe'ye taslak yaz" isteğinde Iris alıcıyı `ayse@example.com` diye uydurdu. Taslak (#442) sizin onayınızla Gmail'de oluştu, gönderilmedi. Öneri: alıcı adresi rehberde ya da mesajda yoksa Iris sorsun.
4. **"Kasam kilitli mi?" yanlış anlaşılıyor.** Soru `guard_status`'a ya da `.env` anahtar adlarını listelemeye gidiyor. Mergen Kasa'nın (local-vault) kilit durumu için salt-okunur bir araç yok. Öneri: değer içermeyen bir `vault_status` (kilitli mi, kaç kayıt var) — yeni özellik, §7'ye yazıldı.
5. **Sosyal taslak nota kaydediliyor.** "Instagram taslağı kaydet" isteği `social_drafts` yerine nota gitti (73 sn). Taslak sosyal taslaklar listesine girmeli.
6. **Sistem talimatı bütçeyi aşıyor.** Öz-deneme uyarısı: 10 986 karakter (bütçe 9 500). En büyük parça "UZMAN ARAÇLARI" (3 488). Öneri: uzman araç listesi talimattan çıksın; uzman yalnız rol ve kısa tanımla anılsın.
7. **Türkçe kalitesi (ücretsiz model).** "deşifre edip", "Kalendermize", "sağsız", "Ollama Bulut'u'nda", "✅ Aşağıda"; yetenek listesi Türkçe harfsiz ("yapilacaklar") — kaynak metin ASCII. Öneri: kullanıcıya görünen kaynak metinler Türkçe harfle yazılsın.
8. **Hız.** Uzmana devredilen basit işler 30–90 sn sürüyor. Ücretsiz model 20 sn'de yanıt vermeyince Gemini 2.5 Pro'ya geçiliyor (kullanıcı kararı); bu gece birkaç basit not/e-posta işi Pro'ya gitti. Öneri: zaman aşımı yedeği iş zorluğuna göre seçilsin (basit iş → Flash), Pro yalnız zor işe.
9. **Lens çeviri yanlış alarmı.** İngilizce e-postanın Türkçe özeti, sözcükler araç çıktısında birebir geçmediği için "UNGROUNDED" sayılıyor ("Türk pazarı için", "İran").
10. **Bilinen dış sorunlar** (sizin adımınız): YouTube belirteci geçersiz ("Token has been expired or revoked", iki kanal); yerel Google izni (gw_) geçersiz. Composio Gmail çalışıyor.
11. **Küçükler:** "Morning briefing" iş akışında hata oranı %64 ama durumu "healthy" (puanlama tutarsız); öz-deneme "12 dil" diyor ama 11 örnek deniyor; harcama yanıtında ham anahtar adları görünüyor (`llm-monthly`); öneri kartında "76 video incelemenizi bekliyor" birikmiş.

## 3. Alan alan izlenim

- **İyi:** hatırlatıcı/not/yapılacaklar (3–23 sn, doğru), çeviri (2 sn), tarih hesabı, hava durumu (veri doğru), rehber listesi (24 ms), sabah/akşam/haftalık özetler (doğru, yerel), makbuz, dosya dizini (3 026 belge, hassas klasörler atlanıyor), Bitcoin fiyatı (iki kaynak), haber başlıkları, Python sorusu.
- **Düzeltme sonrası iyi:** takvim, e-posta özeti, döviz, ekran, bildirimler, iş akışı sağlığı.
- **Zayıf:** yerel dosya özetleme (1. madde), kasa durumu (4), sosyal taslak (5), hafıza yanıtı ("Yasin kullanıcısına ait 4 kayıt"; profil kullanılmıyor, üçüncü şahıs anlatım).
- **Öz-deneme:** 8/9 geçti (uyarı: talimat boyutu). Test raporu eski (2026-10-29); `npm run test:report` haftalık turda tazelenmeli.

## 4. Yapısal öneriler: "daha kaliteli" için en büyük üç kaldıraç

1. **Yönlendirme önce kurala, sonra modele.** Bu gecenin en büyük hataları (uydurma bildirim, uydurma iş akışı, dosya) orkestratörün kendinde tuttuğu ve yanlış araca gittiği işlerdi. Her alan için "ilk turda kime" kuralı + `capabilities.audit`'e "kuralı olmayan alan" denetimi eklenmesini öneririm.
2. **"Elde yok" dürüstlüğü katmanlar arası taşınmalı.** Uzman "bilmiyorum" ya da "yapamadım" dediğinde orkestratör boşluğu doldurmamalı. 9e7e31b uzman tarafını çözdü; orkestratör tarafında da "uzman olgusu yoksa kesin bilgi yazma" denetimi (claim-check'e eklenebilir) gerekli.
3. **Ucuz model + yerel denetim.** Ücretsiz modelin dil hatası ve yavaşlığı en çok görünen kalite sorunu. Kullanıcıya giden metinlerde yerel bir yazım/karakter denetimi (CJK, harfsiz Türkçe, ham anahtar adları) ve zaman aşımı yedeğinin zorluğa göre seçilmesi düşük maliyetle büyük fark yaratır.

## 5. Test kayıtları (temizlenmesi gerekenler)

Hatırlatıcı #33 "gece testi hatırlatıcısı" (yarın 09:00), not "gece testi notu", yapılacak #5 "gece testi görevi (silinecek)", Instagram taslak notu #6, Gmail taslağı "Yarınki Toplantının Ertelenmesi" (ayse@example.com, onayınızla oluştu, gönderilmedi), hafıza #110 (benim reddim), `workspace/images/` altında 2 deneme görseli. Silmek kalıcı silme sayıldığı için ben silmedim.
