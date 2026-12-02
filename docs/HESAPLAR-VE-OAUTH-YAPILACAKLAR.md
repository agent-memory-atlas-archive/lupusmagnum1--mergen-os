# Hesaplar, OAuth ve web sitesi: yapılacaklar rehberi

> Hazırlanma: 2026-10-10. Bu dosyadaki adımları **siz** yaparsınız; Mergen hesap açmaz, parola veya anahtar girmez, sizin adınıza onay vermez. Anahtar ve gizli değerleri bu dosyaya, sohbete veya bir belgeye **yazmayın**; yalnız HUD → Kurulum ekranındaki alanlara girin (şifreli kasada saklanır, bir daha gösterilmez).
> Bağlantılar resmî sayfalardır. Limit ve koşullar değişebilir; ücret veya kota içeren maddelerde ilgili sayfayı açıp doğrulayın.

## 1. Önce karar: hesaplar kimin adına açılmalı?

**Önerim: kanallar Mergen markası adına, kişisel hesabınızdan ayrı bir "iş" Google hesabı altında açılsın; kişisel hesabınız yalnız yedek sahip olsun.**

| Seçenek | Artısı | Eksisi |
|---|---|---|
| **Ayrı Mergen hesabı + marka kanalları (önerilen)** | Bir ihlal veya askıya alma kişisel Gmail, Drive ve fotoğraflarınızı etkilemez. Mergen'e verdiğiniz OAuth izni kişisel postanıza uzanamaz. Kanal ileride devredilebilir veya ekip üyesi eklenebilir. Üç marka tek hesaptan yönetilir. | Bir hesap daha yönetirsiniz; iki adımlı doğrulamayı ayrıca kurmanız gerekir. |
| Kişisel hesabınız altında kanallar | En hızlı başlangıç; ek hesap yok. | Risk ve izinler kişisel verinizle aynı sepette. Devir ve ekip erişimi zor. |
| Her marka için ayrı Google hesabı | En güçlü ayrım. | Üç ayrı giriş, üç ayrı OAuth kurulumu; bu aşamada gereksiz yük. |

Uygulama notları:
- YouTube'da tek Google hesabı altında birden çok **marka kanalı** açılabilir (kanal değiştirici). Marka kanalına kişisel hesabınızı **sahip** olarak ekleyin; iş hesabına erişimi kaybederseniz kanal elinizde kalır.
- **Kişisel hesaplarınız boşa gitmesin:** X ve LinkedIn'de "ürünü geliştiren kişi" olarak kendi adınızla yazmak marka hesabından daha çok güven ve etkileşim getirir. Önerim karma model: kanallar marka adına, "yapım günlüğü" paylaşımları kişisel hesabınızdan. Mergen bu paylaşımlar için yalnız taslak hazırlar; göndermek sizin tıkınızdır.
- Kullanıcı adlarını (handle) dört platformda aynı tutmaya çalışın. `docs/MASTER-PLAN.md` §15.4'te belirtildiği gibi adların uygunluğu **doğrulanmadı**; açmadan önce her platformda arayın.

## 2. Yapılacaklar (önem sırasıyla)

### A. Temel (bunlar olmadan diğerleri ilerlemez)

| # | İş | Neden | Bağlantı |
|---|---|---|---|
| A1 | Mergen için ayrı bir Google hesabı açın; iki adımlı doğrulamayı ve kurtarma seçeneklerini kurun | Bütün YouTube ve Google bağlantılarının sahibi bu hesap olacak | [Hesap oluştur](https://accounts.google.com/signup) · [İki adımlı doğrulama](https://myaccount.google.com/signinoptions/two-step-verification) |
| A2 | Mergen'i yeniden başlatın | Bu oturumlarda eklenen özellikler (Öneriler, Ekip geçmişi, gözden geçirme, Mergen Code, yeni uyandırma motoru) ancak o zaman yüklenir | `docs/YASIN-ACTIONS.md` |
| A3 | İlk iki kanalı açın: **Mergen AI** ve **Mergen Explains** | Plan sıralı açılış öneriyor: en geniş kitle, en az yasal yük | [Kanal oluştur](https://www.youtube.com/create_channel) · [Kanal değiştirici](https://www.youtube.com/channel_switcher) · [Kullanıcı adı](https://www.youtube.com/handle) |
| A4 | Kişisel hesabınızı her kanala sahip olarak ekleyin | Yedek erişim | [Kanal izinleri](https://support.google.com/youtube/answer/9481328) |

### B. YouTube OAuth (yükleme ve istatistik için)

| # | İş | Not | Bağlantı |
|---|---|---|---|
| B1 | Google Cloud'da bir proje oluşturun (iş hesabıyla) | Ücretsiz; kart gerekmez | [Proje oluştur](https://console.cloud.google.com/projectcreate) |
| B2 | **YouTube Data API v3**'ü etkinleştirin | Yükleme ve kanal bilgisi | [API sayfası](https://console.cloud.google.com/apis/library/youtube.googleapis.com) |
| B3 | İsterseniz **YouTube Analytics API**'yi de etkinleştirin | İçerik performans döngüsü ve haftalık gözden geçirme bununla dolar | [API sayfası](https://console.cloud.google.com/apis/library/youtubeanalytics.googleapis.com) |
| B4 | OAuth izin ekranını yapılandırın: kullanıcı türü **Harici**, yayın durumu **Test**, test kullanıcısı olarak iş hesabınız | Uygulama adı, destek e-postası ve geliştirici e-postası istenir | [İzin ekranı](https://console.cloud.google.com/apis/credentials/consent) |
| B5 | Kimlik bilgisi oluşturun: **OAuth istemci kimliği → Masaüstü uygulaması** | İstemci kimliği ve gizli anahtarı (client secret) burada üretilir | [Kimlik bilgileri](https://console.cloud.google.com/apis/credentials) |
| B6 | HUD → Kurulum → YouTube adımında istemci kimliğini ve gizli anahtarı girin, bağlantıyı başlatın, Google ekranında izin verin | Ayar adları: `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`. Değerleri başka hiçbir yere yazmayın | `docs/YOUTUBE-CONNECTION-WIZARD.md` |
| B7 | **API denetimine başvurun** | Aşağıdaki "bilmeniz gereken iki tuzak"a bakın | [Denetim ve kota formu](https://support.google.com/youtube/contact/yt_api_form) |

**Bilmeniz gereken iki tuzak:**
1. **Denetimden geçmemiş projeden yüklenen videolar gizli (private) kalır.** Google, 28 Temmuz 2020'den sonra oluşturulan ve denetlenmemiş API projelerinden yüklenen videoları, istekte "herkese açık" yazsa bile gizli olarak kilitler; bu videolar sonradan açılamaz, yeniden yüklenmeleri gerekir. Mergen zaten "gizli yükle → incele → siz yayınlayın" akışını kullandığı için başlangıçta sorun olmaz: videoyu YouTube Studio'dan elle herkese açık yaparsınız. Otomatik yayın istediğinizde denetim şarttır ve takvim süresi alır; erken başvurun.
2. **Test durumundaki uygulamada izin kısa ömürlü olabilir.** Google'ın belgelerine göre "Test" durumundaki harici uygulamalarda yenileme belirteci yaklaşık yedi gün sonra geçersiz olur; bağlantı koparsa yeniden izin vermeniz gerekir. Kalıcı olması için izin ekranını "Üretimde" durumuna almanız, hassas kapsamlar için de Google doğrulamasından geçmeniz gerekir. Bunu B7 ile birlikte planlayın.

Günlük kota sınırlıdır ve yükleme pahalı bir çağrıdır; güncel rakamı Cloud Console'daki kota sayfasından doğrulayın ([kotalar](https://console.cloud.google.com/iam-admin/quotas)).

### C. Stok görsel anahtarları (video kalitesi için; ücretsiz)

| # | İş | Bağlantı |
|---|---|---|
| C1 | Pexels API anahtarı alın ve HUD → Kurulum'a girin (`PEXELS_API_KEY`) | [Pexels API](https://www.pexels.com/api/) |
| C2 | İsterseniz Pixabay anahtarı (`PIXABAY_API_KEY`) | [Pixabay API](https://pixabay.com/api/docs/) |

Karar motoru stok anahtarı yoksa bütün sahneleri üretilmiş görsele çevirir; anahtar girince somut sahnelerde stok kullanır.

### D. Sosyal hesaplar (kısa klipler için)

| # | İş | Not | Bağlantı |
|---|---|---|---|
| D1 | Instagram: marka hesabı açın, **profesyonel hesaba** çevirin | API erişimi profesyonel hesap ve bağlı bir Facebook sayfası ister | [Kayıt](https://www.instagram.com/accounts/emailsignup/) · [Profesyonel hesap](https://help.instagram.com/502981923235522) |
| D2 | TikTok: marka hesabı açın | Otomatik yükleme için geliştirici uygulaması ve inceleme gerekir; başlangıçta elle yükleyin | [Kayıt](https://www.tiktok.com/signup) · [Geliştirici](https://developers.tiktok.com/) |
| D3 | X: marka hesabı (ve kişisel hesabınız) | API ile gönderim ücretli katman gerektirebilir; başlangıçta Mergen taslak hazırlasın, siz gönderin | [Kayıt](https://x.com/i/flow/signup) · [Geliştirici](https://developer.x.com/) |
| D4 | LinkedIn: şirket sayfası | Ürün aşamasında işe yarar; acil değil | [Sayfa oluştur](https://www.linkedin.com/company/setup/new/) |
| D5 | Meta geliştirici uygulaması (Instagram API için) | Yalnız otomatik yükleme isterseniz; inceleme süreci vardır | [Meta for Developers](https://developers.facebook.com/apps/) |

**Önerim:** D1–D3'te yalnız hesabı açıp elle paylaşarak başlayın. Mergen her video için platforma özel metin ve dosya paketini hazırlıyor (`crosspost_pack`); otomatik yükleme bağlantıları kanal ritmi oturduktan sonra gelsin. Her bağlantı ayrı bir inceleme süreci ve ayrı bir kırılma noktasıdır.

### E. Google Workspace bağlantısı (posta, takvim; isteğe bağlı)

| # | İş | Not |
|---|---|---|
| E1 | HUD → Bağlantılar'dan Google'ı bağlayın | Iris uzmanı (posta ve takvim) bununla çalışır. İş hesabını bağlamanızı öneririm; kişisel postanızı bağlamak istiyorsanız kapsamları okuyup karar verin |
| E2 | Bağlı uygulamalar (Composio veya başka bir MCP sunucusu) | Relay uzmanı bununla çalışır; acil değil |

### F. Para kazanma ön koşulları (şimdi değil, ama bilin)

| Konu | Bağlantı |
|---|---|
| YouTube İş Ortağı Programı koşulları ve eşikleri | [Genel bakış](https://support.google.com/youtube/answer/72851) |
| Kanal para kazanma politikaları (tekrarlayan ve seri üretim içerik kuralı dahil) | [Politikalar](https://support.google.com/youtube/answer/1311392) |
| Değiştirilmiş veya yapay içerik beyanı | [Beyan kuralı](https://support.google.com/youtube/answer/14328491) |
| AdSense hesabı (İş Ortağı Programı'na kabulde istenir) | [AdSense](https://adsense.google.com/start/) |

## 3. Rapor: Mergen için ücretsiz web sitesi yayınlanabilir mi?

**Evet. Barındırma için ücret ödemeden yayınlanabilir; tek olası maliyet özel alan adıdır.**

| Seçenek | Ücretsiz katman | Ticari kullanım | Değerlendirme |
|---|---|---|---|
| **Cloudflare Pages (önerilen)** | Ayda 500 derleme, proje başına 100 özel alan adı, site başına 20.000 dosya, dosya başına 25 MiB. Resmî limit sayfasında bant genişliği sınırı listelenmiyor | Belgelerinde tanıtım sitesi için bir yasak görmedim; hesabı açmadan önce koşulları okuyun | Tanıtım sitesi, bekleme listesi ve belgeler için yeterli. `*.pages.dev` adresi ücretsiz gelir |
| GitHub Pages | Site en çok 1 GB, ayda 100 GB yumuşak bant genişliği sınırı | **Uygun değil:** GitHub, Pages'in çevrimiçi iş, e-ticaret veya ticari yazılım hizmeti sunan siteler için kullanılmasına izin vermiyor | Yalnız açık kaynak belge sitesi için düşünülebilir |
| Vercel (Hobby) | Cömert | **Uygun değil:** Hobby katmanı yalnız kişisel, ticari olmayan kullanım içindir (reklam veya ödeme almak ticari sayılır) | Ürün satacaksanız ücretli katman gerekir |
| Netlify (ücretsiz) | 2025'te kredi sistemine geçti: aylık kredi bitince siteler duraklatılıyor | İzinli | Kredi tükenince sitenin durması tanıtım sitesi için kötü bir risk |

**Maliyet tablosu:**
- Barındırma: 0.
- `*.pages.dev` alt alan adı: 0.
- Özel alan adı (ör. bir `.com`): yıllık ücretlidir; **ücretsiz değil**. Başlangıçta şart değil, ama e-posta listesi ve güven için erken almak iyi olur. Fiyatı kayıt firmasından doğrulayın ([Cloudflare Registrar](https://www.cloudflare.com/products/registrar/) maliyetine satar).
- E-posta toplama formu: ücretsiz katmanı olan bir bülten hizmeti gerekir; hizmet seçimi ayrı bir karar.

**Nasıl yapılır:**
1. Siteyi ben hazırlarım: depo içinde ayrı bir klasörde, yalın HTML ve CSS, Mergen'in HUD kimliğiyle (ana sayfa, ne yapar, güvenlik yaklaşımı, kanallar, bekleme listesi). Yeni bağımlılık gerekmez.
2. Yayın adımı sizindir: Cloudflare hesabı açıp klasörü panelden sürükleyip bırakırsınız (Git bağlantısı şart değil) veya bir Git deposuna bağlarsınız. Depoya gönderme ve hesap işlemleri benim yapmayacağım adımlardır.

**Sitede olmaması gerekenler:** gelir vaadi, yatırım tavsiyesi izlenimi veren ifadeler, kanıtlanmamış kullanıcı sayıları, üçüncü taraf logoları. Ürün satışı başlamadan önce gizlilik politikası ve kullanım koşulları metinleri gerekir (plandaki "yasal metinler" işi).

Kaynaklar: [Cloudflare Pages limitleri](https://developers.cloudflare.com/pages/platform/limits) · [GitHub Pages limitleri](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) · [Vercel Hobby planı](https://vercel.com/docs/plans/hobby) · [Vercel adil kullanım](https://vercel.com/docs/limits/fair-use-guidelines) · [Netlify fiyatlandırma](https://www.netlify.com/pricing/)

## 4. Bu dosyanın dışında kalanlar
- Büyüme, tanıtım ve gelir sıralaması: `docs/YOL-HARITASI-TASLAK.md` (onayınızı bekliyor).
- Mergen'i yeniden başlatma ve özellikleri deneme adımları: `docs/YASIN-ACTIONS.md`.
