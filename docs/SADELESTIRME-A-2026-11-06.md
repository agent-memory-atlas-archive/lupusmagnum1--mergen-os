# Sadeleştirme turu A — ana HUD, Ayarlar, Kurulum, Giriş, Tur, Duvar kâğıdı (2026-11-06)

> Kullanıcı kararı (2026-11-06): "HUD, ayarlar, otomasyonlar gibi tüm sayfalar bir tur sadeleştirme yaşamalı; yarım kalan iş olmamalı."
> Hedef kitle: teknik bilgisi olmayanlar ve görme engelliler. Ana dil İngilizce; 12 dil çevirisi ayrı dalga (çeviri dosyalarına dokunulmadı).
> Kapsam (bu dal): `apps/hud/index.html`, `settings.html`, `setup.html`, `login.html`, `tour.html`, `wallpaper.html`, `assets/hud-settings.js`, `assets/setup-connections.js` (yalnız Kurulum sayfası kullanır).
> Görsel kimlik (palet, logo, tipografi, çekirdek, koyu tema) değişmez; yalnız yerleşim, içerik ve erişilebilirlik.

## 0. Ölçüm

- `node scripts/page-usage-report.js 7` (canlı veride, salt-okunur): son 7 günde yalnız 1 kayıt (longform). Sayaç yeterli veri biriktirmemiş; sadeleştirme **kullanım verisiyle değil, denetimle** yapıldı. Sayfa gizleme/kaldırma yapılmadı (plan A4 kuralı: tahminle sayfa gizlenmez).
- Ana HUD gezintisi (beş başlık + Sistem merkezi + "Gelişmiş") `hud-vnext.js` içinde zaten sadeleştirilmiş durumda (2026-10-25); tepsi yeniden düzenlenmedi.

## 1. Ana HUD (`apps/hud/index.html`)

| # | Bulgu | Yapılacak | Durum |
|---|---|---|---|
| H1 | `toolsBtn` gizli, tıklama işleyicisi yok (ölü düğme). `/tools` sayfası aramadan ve hızlı menüden açılıyor. | Düğmeyi kaldır. | Yapıldı |
| H2 | Üst köşede **Meeting** ve **Timeline** düğmeleri, geniş ekranda hızlı menüde ("Quick access") zaten var → iki kez gösteriliyor. Simge kipinde Meeting = Chat simgesi, Timeline = Event feed simgesi (ayırt edilemiyor). | Geniş görünümde (hx2) köşeden gizle; hızlı menü tek yer. Dar görünümde yerleri korunur. | Yapıldı |
| H3 | **Companion** düğmesi PC screen ile aynı simgeyi kullanıyor; başlık/etiket ve bildirimler Türkçe ("Ekran Takip Eden Yardımcı…"). | Ayrı simge (`i-target`), İngilizce etiket ve bildirim (TR kullanıcıya Türkçe yedek). | Yapıldı |
| H4 | "Bugünün 3 kritik odağı" kutusu: başlık, yer tutucu, düğme etiketleri ve boş durum Türkçe sabit; satır içi **sabit renkler** (`#28d9ec`, `rgba(255,255,255,…)`) — tema kuralı ihlali; açık temada okunmuyor. | İngilizce metin, satır içi stiller sınıfa ve belirteçlere taşındı; giriş kutusuna `aria-label`, sayaç `aria-live`. | Yapıldı |
| H5 | Video Studio penceresinin süzgeç sekmeleri Türkçe ("Oynatılabilir", "Tümü"); `role=tablist` var ama sekmelerde `role=tab`/`aria-selected` yok. | İngilizce ("Playable", "All"), `role=tab` + `aria-selected`. | Yapıldı |
| H6 | **HUD içi tarayıcı** (`inHudBrowser`): onaylanan herhangi bir araç sonucundaki *herhangi bir* http(s) adresi kendiliğinden HUD içinde `iframe`'e yükleniyor; iframe'e **kamera/mikrofon/pano izni** verilmiş. Google/Composio OAuth sayfaları çerçeve içinde açılmayı reddeder → pencere boş kalıyor (çalışmayan özellik) ve dış içerik HUD kökeninde izinli çerçevede açılıyor (güvenlik). | iframe kaldırıldı. Pencere artık adresi gösterir ve tek düğmeyle **yeni sekmede** (`noopener`) açar; yalnız http(s). Başlık/metin İngilizce. | Yapıldı |
| H7 | Medya oynatıcı: bütün etiketler Türkçe ("OYNAT", "DURDUR", "5sn Geri", "Döngü", "Tam Ekran"); döngü düğmesinin durumu yalnız kenar rengiyle (ekran okuyucu duymaz); ilerleme çubuğu fareyle tıklanır, klavyeyle değil. | İngilizce etiketler, `aria-pressed` (döngü), ilerleme çubuğuna `role=slider` + ok tuşları. | Yapıldı |
| H8 | Ekran (PC screen) çubuğu: düğme metinleri karışık dil ve tutarsız (başta "STREAM", basınca "LIVE"/"DURDU"; "CLICK: LEFT" → "TIK: SOL/RIGHT"; "HD"/"HIZLI"). Durum yalnız renkle. | Tutarlı İngilizce ("LIVE"/"PAUSED", "CLICK: LEFT/RIGHT", "HD"/"FAST"), `aria-pressed`. "MERGEN, LOOK" isteği İngilizce. | Yapıldı |
| H9 | Mikrofon hata bildirimleri yalnız Türkçe. | İngilizce; Türkçe arayüzde Türkçe kalır. | Yapıldı |
| H10 | Açılış ekranı (boot) her satırı sabit "ONLINE" yazıyor (MARKETS · live feed, VIDEO STUDIO · 3 channels) — gerçek durumu yansıtmıyor. | Görsel kimliğin parçası (animasyon); görünüm işi olduğu için bu turda **ertelendi** (§7'ye öneri). | Ertelendi |
| H11 | Sohbet çekmecesi "VOICE OFF" düğmesi durum metniyle; `aria-pressed` yok. Tam ekran/kapat düğmeleri etiketli. | `aria-pressed` eklendi (metin aynen). | Yapıldı |
| H12 | Kalkan (Shield) açılır kutusunda satır içi sabit renk (`#8a93a3`). | Belirteç. | Yapıldı |
| H13 | Ajan düğmeleri (Atlas, Nova…) Türkçe hazır istek gönderiyor; sohbette Türkçe kullanıcı mesajı olarak görünüyor. | Mergen her dili anlar; istek metinleri çeviri dalgasında ele alınmalı (ajan yönlendirmesi Türkçe adlara dayanıyor, `services/crew.js`). **Ertelendi**, dokunulmadı. | Ertelendi |

## 2. Ayarlar (`apps/hud/settings.html`, `assets/hud-settings.js`)

| # | Bulgu | Yapılacak | Durum |
|---|---|---|---|
| S1 | ~32 satır tek düz liste; nadir kullanılanlar (görünüm kipi, yoğunluk, hareket, bulut görseller, OpenAI uyumlu uç, stok görüntü bağlantısı, medya otomatik duraklatma) gündelik olanlarla aynı düzeyde. | Bu satırlar her grubun sonunda değil, sayfanın sonunda tek bir **"Advanced"** açılır bölümünde. Aramada eşleşirse bölüm kendiliğinden açılır. | Yapıldı |
| S2 | Arama kutusu sonuç sayısını ekran okuyucuya söylemiyor. | Arama sonrası `#msg` durum satırına "N settings" yazılır. | Yapıldı |
| S3 | Anahtar (switch) değişince odak kayboluyor (liste yeniden çiziliyor). | Yeniden çizimden sonra odak aynı ayara geri verilir. | Yapıldı |
| S4 | Uçlar: `/api/settings/catalog`, `/api/settings/set`, `/api/setup/overview` — hepsi `routes-settings.js`/`routes-*.js` içinde var; ölü düğme yok. | — | Denetlendi |
| S5 | `hud-settings.js` (üst kutu eşleşmesi) doğru çalışıyor; TR/EN metinleri yerinde. | Değişiklik yok. | Denetlendi |

## 3. Kurulum merkezi (`apps/hud/setup.html`)

| # | Bulgu | Yapılacak | Durum |
|---|---|---|---|
| K1 | İngilizce sayfanın en üstünde **Türkçe** "Sesli Bağlantı Rehberi" kartı; sabit renkli satır içi stil. Beş rehber düğmesinin hepsi başka yerde de var: model rehberleri `/llm`'de, Telegram ve Composio bağlantılar listesinde, Composio ayrıca 9. kartta (yinelenen arayüz). | Kart kaldırıldı; rehberler bulundukları satırlarda kalır. | Yapıldı |
| K2 | Kart numaraları karışık (1, 2, 5, 6, 7, 8, 9, 4) ve hepsi aynı düzeyde: geliştiriciye yönelik adımlar (Google OAuth istemcisi, kişisel API, MCP sunucusu, satış ortağı bağlantıları, otomatik yanıt, anahtar durumu) sade kullanıcıyı boğuyor. Bağlantıların tek-düğmeli yolu (üst kart, plan A2) zaten var. | Üstte yalnız "Connections at a glance" ve Composio kartı; diğer bütün kartlar **"Advanced setup"** açılır bölümünde, numarasız ve konu sırasıyla. `#c2`, `#c4`, `#c8` gibi bağlantılar ve rehber odakları bölümü kendiliğinden açar. | Yapıldı |
| K3 | Composio kartındaki "başka MCP sunucusu" ve "yerel MCP sunucusu (stdio)" kısımları teknik. | Aynı kartın içinde ayrı bir "Other MCP servers (advanced)" açılır bölümüne alındı. | Yapıldı |
| K4 | JS ile çizilen listelerde sabit renkler (`#e8ecf2`, `#35e0a1`, `rgba(255,255,255,.06)`, `#ff8a9f` vb.) — açık temada okunmuyor. | Belirteçlere (`var(--tx)`, `var(--gr)`, `var(--ln)`, `var(--rd)`) çevrildi. | Yapıldı |
| K5 | Durum etiketleri (`DONE/NEXT/PENDING`) yalnız renk ve kısa metin. | Etiketlere `role=status` gerekmez; metin zaten okunuyor. Değişiklik yok. | Denetlendi |
| K6 | Telegram anahtar kutusu "Optional boosters" içinde de var; bağlantılar listesinde güvenli kutu + QR ile aynı iş. Rehber `TELEGRAM_BOT_TOKEN` kimliğine değil satıra odaklanıyor. | Yinelenen kutu Advanced'de bırakıldı (yedek yol; QR çalışmazsa elle giriş). Kaldırılmadı. | Denetlendi |

## 4. Giriş (`apps/hud/login.html`)

| # | Bulgu | Yapılacak | Durum |
|---|---|---|---|
| G1 | Sayfa tamamen Türkçe (`lang="tr"`); ana dil İngilizce. | İngilizce; tarayıcı dili Türkçe ise Türkçe metin (sayfa i18n yüklemiyor, küçük yerel sözlük). | Yapıldı |
| G2 | "Hatırla" kutusunda satır içi stiller. | Sınıfa taşındı. | Yapıldı |
| G3 | Hata satırı `role=alert` — doğru. Gönderirken düğme metni değişmiyor. | "Signing in…" durumu. | Yapıldı |

## 5. Tur (`apps/hud/tour.html`)

| # | Bulgu | Yapılacak | Durum |
|---|---|---|---|
| T1 | İçerik güncel (beş başlık, Sistem merkezi, DEV, makbuz) — `hud-vnext.js` AREAS ile uyumlu. | — | Denetlendi |
| T2 | İlerleme çubuğu yalnız görsel; adım değişince odak "İleri"de kalıyor, ekran okuyucu yeni başlığı ancak `aria-live` ile duyuyor. | İlerleme `role=progressbar` + `aria-valuenow`; kart `aria-labelledby` başlık. | Yapıldı |

## 6. Duvar kâğıdı (`apps/hud/wallpaper.html`)

| # | Bulgu | Yapılacak | Durum |
|---|---|---|---|
| W1 | CPU/GPU/RAM değerleri Lively veri vermediğinde **rastgele uyduruluyor** (18/24/42'den başlayıp rastgele yürüyor). | Gerçek veri gelene kadar "—"; rastgele yürüyüş kaldırıldı. | Yapıldı |
| W2 | Kayan şeritte açılışta **uydurma kripto fiyatları** (BTC $83,433 …) ve sunucu yanıt vermezse tarayıcıdan doğrudan `api.binance.com`'a istek (yerel-öncelik ve dışarı çıkan veri sayacı dışında). | Uydurma fiyatlar kaldırıldı; veri yalnız Mergen'in kendi `/api/ticker` ucundan. | Yapıldı |
| W3 | Hava durumu **sabit koordinatla** (tek bir şehir) ve hata olursa uydurma "18°C · Partly Cloudy". | Konum yalnız adres parametresiyle (`?lat=..&lon=..`) verilirse hava gösterilir; yoksa hücre gizlenir; hata olursa gizlenir. | Yapıldı |
| W4 | Başlığa tıklamak "Audio simulation (Test)" açıyor — geliştirme kalıntısı, kullanıcıya görünür ipucu. | İpucu kaldırıldı; `window.testAudio()` geliştirici yolu kalır. | Yapıldı |

## 7. Ertelenenler / bu dalın dışında kalanlar

- H10 açılış ekranı metinleri (görsel iş; kullanıcıya "gerçekten gerekli mi?" sorulacak).
- H13 ajan hazır istekleri (çeviri dalgası + `services/crew.js` yönlendirmesi).
- `hud-vnext.js` içindeki "Platform Bağlantısı" gibi tek tük Türkçe metinler — çeviri dalgasında.
- Kullanım sayacı yeterli veri toplayınca (plan A4) Sistem merkezi "Gelişmiş" listesinin yeniden gözden geçirilmesi.
