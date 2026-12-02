# YouTube Connection Wizard — tek kanal: Mergen OS (İngilizce)

> Kod: `services/youtube-contract.js` (`wizard()`) · HUD: `/video-launch` → "View YouTube connection guide" · Uç: `GET /api/youtube/wizard`.
> Rehber yalnız yerel ve salt-okunurdur: hesap açmaz, sözleşme kabul etmez, tarayıcıyı kendiliğinden açmaz, kimlik bilgisi istemez veya saklamaz.
> **Bu görevde gerçek OAuth bağlantısı başlatılmadı; hiçbir video yüklenmedi veya yayınlanmadı.**

## 1. Önerilen kanal
| Alan | Değer |
|---|---|
| Kanal adı | Mergen OS |
| Dil | English |
| Handle adayları | `@mergenos`, `@mergen-os`, `@mergenos_ai` (uygunluk kontrol edilmedi) |
| Bio | "Mergen OS is a local-first personal AI operations system. Short, practical videos about building and running your own AI assistant: workflows, safety and tools. AI-assisted production; narration is synthetic." |
| Banner brief | Koyu arka plan, tek vurgu rengi, "Mergen OS" ve "Local-first personal AI". Üçüncü taraf logosu veya gerçek kişi fotoğrafı yok |
| Avatar brief | Mevcut Mergen işareti, koyu kare; 98 px'te okunur |
| İçerik sütunları | Yerel-öncelikli AI asistanı kurmak · Güvenli otomasyon (onay, kill switch, denetim) · Creator iş akışı · Mergen OS perde arkası |

## 2. Yalnız kullanıcının yapacağı adımlar
Google hesabına giriş · iki adımlı doğrulama / SMS / CAPTCHA · YouTube marka kanalını oluşturma · Google Cloud projesini oluşturma ve şartlarını kabul etme · OAuth izin ekranını yapılandırma · izin ekranında onay verme · ilk özel/liste dışı yüklemeyi onaylama · ilk herkese açık yayını onaylama.

Mergen bu ekranlarda durur ve kullanıcıyı bekler. Parola, kod, kimlik veya ödeme bilgisi Mergen'e girilmez.

## 3. Adımlar
1. **Siz:** Google'a giriş yapın ve YouTube Studio'da "Mergen OS" marka kanalını oluşturun.
2. **Siz:** Google Cloud Console'da proje oluşturun, YouTube Data API v3'ü etkinleştirin, OAuth izin ekranını yapılandırın (harici, test modu, test kullanıcısı olarak kendi hesabınız).
3. **Siz:** "Desktop app" türünde OAuth istemcisi oluşturun.
4. **Siz:** İstemci kimliğini ve gizli anahtarını Mergen Setup ekranına girin. Şifreli kasada saklanır; bir daha gösterilmez.
5. **Siz:** Bağlantıyı başlatın ve izin sayfasında onay verin.
6. **Mergen:** Kanalı doğrular ve bağlantıyı gösterir.
7. **Siz:** Her yüklemeyi onaylayın. Herkese açık yayın ayrı bir onay ister.

## 4. OAuth
| Alan | Değer |
|---|---|
| Asgari kapsam | `https://www.googleapis.com/auth/youtube.upload` |
| Geri dönüş adresi | `http://127.0.0.1:3000/oauth/youtube/callback` |
| İstemci türü | Desktop app |
| Gizli değer saklama | yalnız Mergen şifreli kasası; dosya, log veya sohbet değil |

### Asgari kapsamın sonuçları
`youtube.upload` yalnız yüklemeye izin verir. Bu kapsamla Mergen:
- kanal kimliğini API'den **okuyamaz** → hedef kanal kimliği kullanıcı tarafından sağlanır ve yükleme yanıtındaki kanal kimliğiyle karşılaştırılır;
- videonun gizliliğini sonradan **değiştiremez** ve videoyu **silemez** → yayından kaldırma ve herkese açık yapma, kullanıcı tarafından YouTube Studio'da yapılır.

## 5. Bağlantı durumları
`not_connected` · `pending_user_authorization` · `connected_readonly` · `connected_upload_limited` · `revoked` · `error`.
Kanal kimliği çözülmeden bağlantı "bağlı" sayılmaz. Bugün: **`not_connected`** (OAuth istemcisi kasada tanımlı; Mergen OS yuvası için bağlantı yok).

## 6. OAuth başlatma kuralı (`oauthProposal`)
Onay önerisi yalnız şu koşullarda üretilir: açık kullanıcı tıklaması · kanal yuvası `mergen` · istemci tanımlı · geri dönüş adresi yukarıdaki yerel adres · kapsam listesi **yalnız** asgari kapsam. Fonksiyon tarayıcı açmaz, istek göndermez, kuyruğa yazmaz.

**Bugünkü sınır:** bu öneriyi onay kuyruğuna bağlayan HUD ucu henüz yoktur. Mevcut eski bağlantı yolu (`/oauth/youtube/start` ve ilgili araç) daha geniş kapsam ister (yükleme + okuma + yorum); bu görevde değiştirilmedi ve kullanılmadı. Asgari kapsamla bağlanmak için yeni uç ayrı bir adımdır.

## 7. Politika / açıklama kontrol listesi
Değiştirilmiş veya sentetik içeriği platformun istediği şekilde işaretleyin · anlatımın AI üretimi olduğunu belirtin · yanıltıcı başlık/küçük resim yok · lisanssız üçüncü taraf görüntü veya müzik yok · finans/sağlık/hukuk tavsiyesi iddiası yok · çocuklara yönelik: hayır.

## 8. Bağlantıyı kesme
Google Hesabı → Güvenlik → Üçüncü taraf erişimi: Mergen istemcisini kaldırın · Mergen kasasından yenileme belirtecini silin · gerekmiyorsa Google Cloud Console'da OAuth istemcisini silin.

## 9. Kapsam dışı
TikTok, Instagram, Facebook, X, LinkedIn · otomatik paylaşım · yorum yanıtı · DM.
