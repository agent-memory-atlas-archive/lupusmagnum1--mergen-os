# Sık Sorulan Sorular (G9)

**Mergen OS nedir?** Bilgisayarınızda çalışan, yerel-öncelikli kişisel AI operasyon sistemi. Niyetinizi plana çevirir, riskli adımlarda onayınızı ister, yaptığını kanıtlar ve geri alabilir.

**Verilerim nereye gidiyor?** Varsayılan olarak hiçbir yere. Dışarı yalnız seçtiğiniz dil modeli sağlayıcısına ve bağladığınız hesaplara çıkar; çıkan veri uygulamada sayılır. Gizli değer içeren metin onayınız olmadan buluta gitmez.

**Ücretli mi? Hangi modelle çalışır?** Yazılım AGPL-3.0 (ayrıca ticari lisans). Modeller sizin: Gemini, OpenAI, Anthropic, OpenRouter, Ollama/yerel. Anahtarı siz girersiniz; ücretsiz modellerle de çalışır, maliyet tavanı koyabilirsiniz.

**Benim adıma kendiliğinden mesaj/yayın/ödeme yapar mı?** Hayır. Gönderme, yayın, ödeme, kurulum ve sistem ayarı onay ister; canlı trade ve kart yazma yoktur. Acil durdurma (kill switch) her yerde çalışır.

**Nasıl kurarım?** Windows: `Install-Mergen.cmd` (yönetici izni gerekmez). Ayrıntı: `docs/INSTALL.md`. Windows SmartScreen imzasız betik için uyarı verebilir: "Daha fazla bilgi → Yine de çalıştır" (kaynağı depodan doğrulayın).

**Başka bilgisayara nasıl taşırım?** `docs/MIGRATION.md`. Anahtarlar varsayılan olarak dışarıda kalır.

**"Hey Mergen" yanıt vermiyor / yanlış uyanıyor.** Mikrofon iznini ve ayardaki uyandırma eşiğini kontrol edin; eşik değeri `MERGEN_WAKE_KWS_THRESHOLD` (yüksek = daha az yanlış uyanma). Bilgisayar sessize alınmışsa HUD'dan yazarak devam edebilirsiniz.

**Bir hata buldum.** Uygulama içi "hata raporu" onayınızla hazırlanır (gizli değerler çıkarılır); ya da GitHub'da hata şablonuyla issue açın. Güvenlik açığı için issue **açmayın**: `SECURITY.md`.

**Bir şeyi geri alabilir miyim?** Evet: günlük makbuzdan tek adımda geri alma, dosya yazmalarında yedek, kendini geliştirmede otomatik geri dönüş.

**Mergen X'i yapabilir mi?** Yetenek listesi uygulamada "Yetenekler" sayfasında ve `docs/FEATURES-AND-OPERATIONS.md` içindedir. Olmayan bir şeyi uydurmaz; yapamıyorsa söyler.
