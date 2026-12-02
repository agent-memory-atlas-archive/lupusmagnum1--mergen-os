# Hukuki Metin Taslakları (G7) — TASLAK, UZMAN ONAYI GEREKİR

> Bu dosya **hukuki tavsiye değildir** ve hiçbir uygunluk (KVKK/GDPR) iddiası taşımaz. Köşeli parantezli yerler doldurulmadan ve bir avukat/KVKK uzmanı okumadan site ya da üründe yayınlanmaz (`docs/LAUNCH-PLAN.md` G7). Teknik doğruluk kaynağı: `CLAUDE.md` §3, §5, §6; `docs/PRIVACY.md` varsa o; `services/core/egress-log.js`.

## A. Gizlilik Politikası (site + ürün)

**Kısaca:** Mergen OS yerel-öncelikli bir yazılımdır. Verileriniz sizin bilgisayarınızda kalır; biz (geliştirici) bunları görmeyiz, toplamayız.

1. **Neyi nerede tutarız.** Sohbetler, hafıza, onaylar, günlükler, yedekler ve kasa (`data/`, `vault/`, `backups/`) yalnız sizin bilgisayarınızdadır. Geliştirici sunucusuna veri gönderilmez; bir hesabımız/bulutumuz yoktur.
2. **Dışarı çıkan veri.** Yalnız sizin seçip anahtarını girdiğiniz hizmetlere gider: dil modeli sağlayıcısı (ör. Gemini, OpenAI, Anthropic, OpenRouter) ve bağladığınız hesaplar (Google, Composio, Telegram vb.). Bu hizmetlerin kendi gizlilik koşulları geçerlidir. Gizli değer içeren metin açık onayınız olmadan buluta gönderilmez. Dışarı çıkan verinin sayacı uygulamada görünür (Makbuz/Egress).
3. **Yerel model seçeneği.** Hassas içerik yalnız yerel bir sağlayıcıya yönlendirilebilir; yerel modelle hiçbir şey makinenizden çıkmaz.
4. **Parolalar ve anahtarlar.** API anahtarları `.env` içinde sizde durur; günlüğe ve hafızaya yazılmaz (redakte edilir). Mergen Kasa ana parolayla şifrelidir (scrypt + AES-256-GCM), parola dil modeline gitmez.
5. **Telemetri.** Varsayılan olarak telemetri **yoktur**; yalnız siz açıkça açarsanız anonim kurulum/hata raporu gönderilir. Reklam/izleyici yoktur. Sitede çerez ve analitik kullanılmaz (bu nedenle çerez bildirimi yoktur).
6. **Silme.** "Bunu unut" hafızadan çıkarır; kalıcı silme ikinci onay ister. Tüm veriyi klasörü silerek kaldırabilirsiniz.
7. **Çocuklar.** Mergen OS 18 yaş altına yönelik değildir.
8. **İletişim.** [E-POSTA/ADRES: BOŞ — `SECURITY.md` bildirim adresiyle aynı mı karar verilsin.]
9. **Değişiklik.** Sürüm notlarında duyurulur; tarih: [BOŞ].

## B. KVKK Aydınlatma Metni (Türkiye; site ziyaretçisi + destek yazışması)

> Ürünü kullanırken veri sizin cihazınızda kaldığından, bu metin esas olarak **siteyi ziyaret eden ve bize yazan** kişiler içindir. Veri sorumlusu statüsü ve gerekçeler uzman tarafından belirlenmelidir.

- **Veri sorumlusu:** [AD/UNVAN, ADRES, İLETİŞİM: BOŞ]
- **İşlenen veri:** siteyi ziyaretinizde barındırma sağlayıcısının sunucu günlüğü (IP adresi, tarayıcı bilgisi); bize e-posta ya da GitHub üzerinden yazarsanız yazdığınız içerik. Başka veri toplanmaz. [Sağlayıcı seçilince doğrulanır.]
- **Amaç / hukuki sebep:** site güvenliği ve işletimi, destek taleplerini yanıtlama, hukuki yükümlülük. [Hukuki sebep maddeleri: uzman]
- **Aktarım:** site yurt dışındaki bir barındırma sağlayıcısında ve GitHub'da yayınlanır; yurt dışı aktarım vardır. [Sağlayıcı adı: BOŞ]
- **Saklama süresi:** barındırma sağlayıcısının sunucu günlükleri sağlayıcının varsayılan süresince (genelde en çok 30 gün) tutulur; biz ayrıca saklamayız. [Sağlayıcı seçilince doğrulanır.]
- **Haklarınız (KVKK m.11):** öğrenme, düzeltme, silme, itiraz, zarar giderim talebi; başvuru yolu: yukarıdaki iletişim e-postası; yanıt süresi en çok 30 gün. [E-posta: BOŞ]

## C. Kullanım Koşulları (taslak iskelet)

1. **Lisans.** Yazılım AGPL-3.0-only ile, ayrıca ticari lisansla sunulur (`LICENSE`, `COMMERCIAL-LICENSE.md`, `CLA.md`).
2. **Garanti yok.** Yazılım "olduğu gibi" verilir; AGPL'deki garanti reddi geçerlidir. [Ek sorumluluk sınırı: uzman — AGPL metni taslak olarak yeterlidir.]
3. **Kullanıcı sorumluluğu.** Mergen'in kendi adınıza yaptığı dış eylemler (mesaj, yayın, ödeme, kurulum) sizin onayınıza bağlıdır ve sorumluluğu sizindir; üçüncü taraf hizmetlerin koşullarına uymak sizdedir.
4. **Finansal/trade.** Mergen finansal tavsiye vermez; canlı trade kapalıdır, paper/demo yalnız deneme amaçlıdır.
5. **Güvenlik.** Zafiyet bildirimi `SECURITY.md` yoluyla yapılır.
6. **Marka.** "Mergen" adı için G6 sonucu burada belirtilir: [BOŞ].
7. **Uyuşmazlık / yetkili mahkeme:** [BOŞ].
