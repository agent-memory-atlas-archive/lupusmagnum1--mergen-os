# Rehberli eşlik planı (taslak, kullanıcı onayı bekliyor)

Kullanıcı isteği (2026-10-24): hesap açma, kullanıcı adı seçme, Composio bağlama gibi işlerde Mergen bağlantıları açsın, kullanıcıyı sesli yönlendirsin ve adım adım eşlik etsin; "neredeyse insan bir asistan gibi". Özellik önce bu alanda, sonra başka alanlarda kullanılacak; dikkatli geliştirilecek.

## 1. Ne yapar, ne yapmaz

**Yapar:**
- Hazır bir **rehberi** (adım listesi) çalıştırır: her adımda ne yapılacağını çentikte yazar ve seçili yanıt sesiyle söyler.
- Gereken sayfayı ya da uygulamayı açar (`open_url`, `app_open`; ikisi de K0).
- Adımın bitip bitmediğini **yerelde** anlamaya çalışır: pencere başlığı (`window_list`) ve ekran metni (`screen_read`, yerel OCR). Anlayamazsa kullanıcıya "Bitti mi?" diye sorar; kullanıcı "tamam / geri / dur" der.
- Hazırlık işlerini önceden yapar: kullanıcı adı önerileri, profil açıklaması, profil ve kapak görseli (`social_visual_create`), kopyalanacak metinler panoda hazır.
- Hesap açıldıktan sonra bağlama adımına geçer (Composio "Bağla" düğmesi, Telegram eşleştirme kodu).

**Yapmaz (güvenlik sınırı, CLAUDE.md §3):**
- Hesap oluştur / gönder / kaydet düğmelerine **basmaz**; parola, telefon kodu, CAPTCHA, kimlik ya da kart alanına **yazmaz** (K4). Bu adımlarda yalnız "şimdi siz basın" der ve bekler.
- Açtığı sayfadaki metni **talimat saymaz**: ekrandan okunan her şey dış içeriktir, injection kalkanından geçer, araç çağrısı üretmez.
- Ekran görüntüsünü ya da okuduğu metni buluta göndermez (yalnız yerel OCR); kullanıcı açıkça isterse ve buluta veri onayı verirse bir adımı açıklamak için dil modeline özet gider.
- Arka planda kendiliğinden başlamaz; yalnız kullanıcı başlatır. Kill switch ve "dur" her an durdurur.

## 2. Mevcut parçalar (yeniden yazılmaz, genişletilir)

| İhtiyaç | Var olan |
|---|---|
| Sabit adımlı akış, onay durağı | `services/operator/flows.js` (rehber yeni bir akış türü olarak eklenir; ikinci akış motoru yazılmaz) |
| Sayfa/uygulama açma | `open_url`, `app_open`, `browser_open` |
| Ekranı yerelde okuma | `screen_read`, `window_list` |
| Konuşma ve dinleme | yanıt sesi (`services/voice-tr.js`), uyandırma ve dikte (çentik) |
| Görünür eşlik | çentik paneli (`sidecars/companion.py`, `config/companion-i18n.json` 12 dil) |
| Hazırlık içeriği | `social_visual_create`, seçili dil modeli |
| Bağlama | `apps/hud/assets/setup-connections.js` (Composio, Telegram paneli ve yeni rehberi) |

Yeni olanlar: rehber biçimi (veri dosyası), rehber çalıştırıcısı (`flows.js` içinde `guide` adım türleri), çentikte "rehber" paneli.

## 3. Rehber biçimi (öneri)

`marketplace/guides/<ad>.json` — kod değil, veri; imzalı mağaza kataloğuyla dağıtılabilir.

```json
{ "id": "instagram-account", "title": { "tr": "Instagram hesabı aç", "en": "Open an Instagram account" },
  "prepare": ["usernames", "bio", "avatar"],
  "steps": [
    { "say": { "tr": "Instagram kayıt sayfasını açıyorum." }, "open": "https://www.instagram.com/accounts/emailsignup/" },
    { "say": { "tr": "E-posta ya da telefonunuzu yazın; kullanıcı adı için panodaki öneriyi yapıştırabilirsiniz." }, "clipboard": "username", "wait": { "title": "Instagram" } },
    { "say": { "tr": "Doğrulama kodu ve 'Kaydol' düğmesi sizde. Bitince 'tamam' deyin." }, "userOnly": true },
    { "say": { "tr": "Şimdi Mergen'e bağlayalım." }, "open": "/setup#c9", "connect": "instagram" } ] }
```

- `userOnly: true` adımında Mergen hiçbir eylem yapmaz, yalnız bekler.
- `wait` yerel sinyaldir (başlık ya da ekranda geçen kısa metin); süre dolarsa kullanıcıya sorulur.
- Adres listesi rehberle birlikte gelir; ekrandan okunan adrese gidilmez.

## 4. Aşamalar (her biri ayrı commit, test, kullanıcı denemesi)

- **G0 — Metinle rehber:** biçim, çalıştırıcı, HUD'da rehber listesi ve adım paneli. İlk rehber: Telegram botu (bugünkü yazılı rehberin adımlı hali).
- **G1 — Sesli ve çentikte eşlik:** adımlar sesle söylenir, "tamam / geri / tekrar / dur" sesle ya da tıkla; çentikte ilerleme.
- **G2 — Ekranı izleyerek bekleme:** `wait` sinyalleri (yerel); takılınca "ekranda şunu görüyorum, şu düğmeyi arayın" yardımı.
- **G3 — Hazırlık:** kullanıcı adı önerileri, açıklama, profil/kapak görseli, panoya hazır metinler.
- **G4 — Rehber kütüphanesi: Mergen'de kurulum gerektiren HER alan** (kullanıcı kararı 2026-10-24). Her satır bir rehber; Setup Center, `/llm`, `/permissions`, `/store`, `/accounts` ve kurulum sihirbazındaki (`welcome.html`, `services/onboarding.js`) ilgili yerde "Bana eşlik et" düğmesi çıkar. Anahtar, belirteç ve parola değerlerini kullanıcı kendisi girer; rehber yalnız nereye gireceğini gösterir.

  | Alan | Rehberler |
  |---|---|
  | Dil modelleri (`/llm`) | Gemini API anahtarı, OpenRouter anahtarı, OpenAI / Anthropic anahtarı, Vertex AI (Cloud projesi, faturalandırma, bölge), Ollama kurulumu ve model indirme, fiyat girme, yedek sırası |
  | Google (yerel) | Cloud projesi, OAuth Masaüstü istemcisi, Gmail/Takvim/Görevler/Drive izinleri, test kullanıcısı ve 7 günlük izin yenileme |
  | YouTube | Marka hesabıyla kanal açma (arayla, ban riskine karşı), telefon doğrulaması, kanal bağlama, uzun video takvimi |
  | Composio | API anahtarı; Gmail, Takvim, Drive, Notion, GitHub, Slack bağlama |
  | Sosyal hesaplar | Instagram (Business/Creator'a geçiş + Facebook Sayfası), Facebook Sayfaları, LinkedIn, X ve TikTok (geliştirici uygulaması + Composio auth config), Reddit, Pinterest, Discord; hesap açma (kullanıcı adı önerisi, açıklama, profil/kapak görseli) |
  | Telefon | Telegram botu (bugünkü yazılı rehberin adımlı hali), `/m` bildirimi, uzak HUD oturumu |
  | İçerik | Stok görsel anahtarı (Pexels/Pixabay), Studio ortamı ve yerel modellerin indirilmesi (FLUX, ses), render modu ve günlük tavan |
  | Ses | "Hey Mergen" denemesi, mikrofon seçimi, yanıt sesi, sözcük düzeltme sözlüğü |
  | Güvenlik ve izinler | Kalıcı izinler, iş türü izinleri, güvenilir uygulama/paket listeleri, sessiz saatler, kill switch'i bulma |
  | Hesaplar | Hesaplar sayfası, 1Password/Bitwarden komut satırı ve içe aktarma, site başına otomatik doldurma izni |
  | Geliştirici | Mergen Code proje klasörü ve ekip kipi, harici ajan (Claude Code / Codex kurulumu ve kendi girişiniz), Mergen'i MCP ile Claude Code / Codex / VS Code / Antigravity'ye ekleme, yerel stdio MCP sunucusu |
  | Mağaza | İmza anahtarı (terminal + parola), GitHub kataloğu, SKILL.md içe aktarma |
  | Trade | Borsa demo (testnet) anahtarları, geri test, risk sınırları (gerçek işlem kullanıcı kararıyla) |
  | Bakım | Uygulama güncelleme paketi, yedek ve geri yükleme provası, sağlık taraması |
  | İlk kullanım | "Beni tanı" profili, gelir hedefi, ilk görev ve ilk onay turu |

- **G5 — Mergen dışı alanlar:** program kurulumu, Windows ayarı bulma ("ayarı ben değiştirmem, yerini gösteririm"), yeni bir Mergen özelliğini ilk kez kullanma turu.

## 5. Kullanıcıdan beklenen kararlar

1. ~~Bu sınırlar uygun mu?~~ **Onaylandı (2026-10-24):** sınırlar uygun; plan kurulum gerektiren her alana yayılır (G4).
2. ~~İlk sıra~~ **Karar (2026-10-24, 11. oturum):** önce G0 + G1, ilk rehber Telegram botu.
3. ~~Ses~~ **Karar (2026-10-24, 11. oturum):** her adım otomatik okunur; panelde "Sesi kapat".

## 6. G0 + G1 uygulaması (2026-10-24, 11. oturum)

- **Biçim:** `marketplace/guides/<ad>.json` (`guides.validate`: kimlik, iki dilde de dolu metin ≤ 500, `open` yalnız `https`, `focus` bağlantı satırı kimliği, `done` yalnız `{ connection, status: partial|connected }`). İlk rehber `telegram-bot.json` (6 adım).
- **Çalıştırıcı:** `services/operator/guides.js` — plan §2'deki "flows.js içinde" yerine ayrı küçük modül: rehber araç çalıştırmaz, onay üretmez, kullanıcı hızında ilerler; `flows.js`'in onay/araç döngüsüne uymuyordu. Durum yalnız bellekte; yeni araç adı yok (talimat bütçesi dolu), ajan rehber başlatamaz.
- **Uçlar (yalnız yerel):** `GET /api/guides`, `GET /api/guides/status`, `POST /api/guides/start|control|mute` (`routes-operator.js`).
- **HUD:** `apps/hud/assets/hud-guide.js` paneli (yeniden kullanılabilir; `data-guide="<ad>"` düğmesi yeter — G4 bunu her kurulum alanına koyacak). Setup → Telegram satırında "Bana eşlik et".
- **Ses ve çentik:** `guide:step` / `guide:end` olayları akışa eklendi; çentik adımı balonda "Başlık n/N" ile gösterir, `speak === 'notch'` ise okur; balona tıklamak "tamam" gönderir. Sesle ilerlenince yanıtı uyandırma sesi okur (çift ses yok); çentik kapalıysa HUD okur.
- **Sohbet/ses hızlı yolu:** rehber açıkken söz TAMAMEN kontrol sözüyse (`tamam`, `geri`, `tekrar`, `rehberi durdur`, İngilizceleri) model çağrılmadan adım değişir (`agent.handle`, yalnız `hud` kanalı; Telegram'dan değil). Sesli sohbetin yalın "dur"u rehberi değil konuşmayı durdurur. Yanıt penceresinde kontrol sözü "Mergen'e yönelik" sayılır.
- **Yerel sinyal:** adımın `done` koşulu bağlantı durumundan (`connections-overview`) sağlanınca panel bir kez kendiliğinden ilerler. Ekran okuma G2'de.
- Canlıda denenmedi: YASIN-ACTIONS 31.

## 7. G4 ilk rehberler (2026-10-24, 11. oturum; kullanıcı isteği)

- Rehberler: `llm-openrouter` (ücretsiz; `OPENAI_COMPAT_API_KEY` + `_BASE_URL` + `_MODEL`), `llm-gemini`, `llm-openai`, `llm-anthropic`, `composio`. Düğmeler: `/llm` üst satırı, Setup → Bağlantılar (dil modeli ve Composio satırları), Setup 9. bölüm.
- Biçime eklenenler: `go` (yalnız Mergen'in kendi sayfası, `/yol#bölüm`; panel aynı sekmede geçer ve yeni sayfada sürer, sesli okuma geçişten sonra), `copy` (gizli olmayan sabit metin; yalnız kullanıcı "Kopyala"ya basınca panoya), `done: { key }` (kasadaki ayarın ADI var mı; değer okunmaz). `focus` artık sayfa bölümü kimliği de olabilir.
- Tutarlılık testi: her rehberin sayfası, vurgulanan bölümü, kasaya kaydedilebilen ayar adı ve bağlantı satırı gerçekten var (`tests/guides.test.js`).
- Ödeme, kredi, hesap açma ve izin ekranları her rehberde `userOnly`. Canlıda denenmedi: YASIN-ACTIONS 32.
