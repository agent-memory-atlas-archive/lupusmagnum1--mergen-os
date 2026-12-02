# G7 — Yasal metin boşlukları: tek mesajlık soru listesi

Amaç: `docs/LEGAL-DRAFTS.md` içindeki `[BOŞ]` yerleri kapatmak. Her soru için **önerim** yazılı; "hepsi önerdiğin gibi" demen yeter, farklı olanı belirt. Bu belge hukuki görüş değildir; metinler yine de bir avukat/KVKK uzmanı okumadan yayınlanmaz (`LAUNCH-PLAN.md` G7).

Bağlam (karar özeti): ürün yerel çalışır, geliştirici sunucusu/hesabı yoktur; topluluk yalnız GitHub Discussions; bekleme listesi/e-posta toplama yok; site statik. Bu yüzden KVKK metni küçük kalır: yalnız siteyi ziyaret edenler ve GitHub üzerinden yazanlar.

| # | Boşluk | Soru | Önerim | Senin cevabın |
|---|---|---|---|---|
| 1 | Veri sorumlusu (KVKK B) | Kimin adına yayınlanacak: kişi (ad-soyad) mi, şirket mi? Adres/unvan? | Şirket yoksa kişi adıyla; adres yerine yalnız e-posta ile başvuru yolu (uzman onaylarsa) | |
| 2 | İletişim e-postası (A.8, B) | Gizlilik/destek için tek bir adres: hangisi? `SECURITY.md` ile aynı mı? | Ayrı bir proje adresi (kişisel adresin değil); güvenlik için ayrıca GitHub özel güvenlik bildirimi | |
| 3 | Telemetri (A.5) | Üründe telemetri varsayılan kapalı, yalnız açıkça açılan anonim rapor mu? | Evet: varsayılan **yok**, yalnız kullanıcı açarsa anonim kurulum/hata raporu (`LAUNCH-PLAN.md` §8 ile uyumlu) | |
| 4 | Site analitiği / çerez (A.5) | Sitede analitik veya çerez olacak mı? | **Hiç olmasın** (ya da çerezsiz, kişisel veri tutmayan sayaç). Çerez yoksa çerez bildirimi de gerekmez | |
| 5 | Saklama süresi (B) | Barındırma sunucu günlükleri ne kadar tutulur? | Barındırma sağlayıcısının varsayılanı (genelde en çok 30 gün); biz ayrıca saklamayız. Sağlayıcıyı seçince kesinleşir | |
| 6 | Yaş sınırı (A.7) | Çocuklar için ne yazalım? | "18 yaş altına yönelik değildir." (sözleşme ehliyeti ve KVKK rızası için en sade) | |
| 7 | Veri aktarımı (B) | Barındırma yurt dışında mı olacak (GitHub Pages / Cloudflare vb.)? | Evet, yurt dışı barındırma ve GitHub; metinde açıkça yazılır. Sağlayıcıyı seçince doldururum | |
| 8 | Başvuru yolu, KVKK m.11 (B) | Haklarını kullanmak isteyen nereye yazsın? | Soru 2'deki e-posta; yanıt süresi 30 gün (yasal azami süre) | |
| 9 | Yetkili mahkeme (C.7) | Uyuşmazlıkta hangi şehir/ülke? | Yaşadığın şehrin mahkemeleri ve icra daireleri; yurt dışı kullanıcılar için tüketici hakları saklı | |
| 10 | Sorumluluk sınırı (C.2) | Metin AGPL garanti reddine dayanıyor; ek sınır eklensin mi? | Avukata bırak; AGPL metni yeterli taslak | |
| 11 | Marka (C.6) | "Mergen OS" marka sorgusu (G6) sonucu? | ABD/AB sorgusu bitince buraya yazılır; çıkmazsa "tescil başvurusu yapılmamıştır / başvuru yapıldı" | |
| 12 | Yayın tarihi (A.9) | Yürürlük tarihi? | Site yayın günü | |

**Sonra:** cevapların gelince `LEGAL-DRAFTS.md` boşluklarını doldurur, `site/privacy.html` ve `site/terms.html` taslaklarını hazırlarım (bağlantısız, yayında değil). Uzman onayı sana kalır.

**Not (araştırma, 2026-11-15):** Türkiye'de Mergen Yazılım A.Ş. (MERGENTECH, 1993) adlı bir yazılım şirketi var; "MERGEN" tescilini doğrulayamadım. Türkiye pazarı lansman dalgası 2'de olduğundan G6'da önce ABD (USPTO) ve AB (EUIPO) sorgusu yeterli; Türkiye sorgusu TR dalgasından önce yapılabilir.
