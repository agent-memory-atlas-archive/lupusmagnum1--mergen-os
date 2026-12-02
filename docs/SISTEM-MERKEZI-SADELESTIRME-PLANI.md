# Sistem merkezi sadeleştirme planı (taslak, 2026-10-16)

> Durum: **kabul edildi (2026-10-16).** Kullanıcı: altı kart ve adları uygun; "Gelişmiş" her sayfada ayrı bölüm; sayfa adları sadeleşsin; "şimdi yapalım" (görünüm kuralındaki "gerçekten gerekli" onayı yerine geçer). Uygulama §4'teki sırayla.
> İstek (kullanıcı, 2026-10-16): Sistem merkezi son kullanıcı için rahat kullanılsın. Teknik özellikler "Gelişmiş" altında toplansın. Her sayfada ve her ayarda neyin değişeceği ve neyin açılacağı yazsın. Renk paletinden ve Mergen tasarım anlayışından ödün verilmesin.
> Kural notu: `CLAUDE.md` §2 gereği görünüm işleri özellik işlerinden sonra gelir. HUD v3 kararı (SESSION-HANDOFF §1 madde 29) gereği büyük görsel değişiklik önce `docs/mockups/` altında taslakla gösterilir. Uygulamaya geçmek için bu planın onayı ve "şimdi yapılsın" kararı gerekir.

## 1. Bugünkü durum (ölçüldü)

- Sistem merkezi (`apps/hud/assets/hud-vnext.js`, `openHub`) 18 sayfayı dört başlık altında simge düğmeleri olarak gösterir: **Modeller ve erişim** (Dil modelleri, İzinler, Bağlantılar, Uzak erişim, PC Use), **Güvenlik ve veri** (Güvenlik merkezi, Gizlilik, Ne biliyor?, Yetenek durumu), **Skill'ler ve otomasyon** (Skill'ler, Skill Factory, Otomasyon adayları, Geliştirici ve Ops, Günlük operatör, Gözden geçirme), **Ses ve kurulum** (Türkçe ses, Ses paketleri, Hoş geldiniz). Üstte dört durum kutusu var: kalkan, bulut model, yerel model, maliyet tavanı.
- **Sorunlar:**
  1. Kullanıcı ne yapmak istediğini değil, sayfanın teknik adını aramak zorunda. Örneğin "Ses dilini değiştirmek" için hangi sayfaya gidileceği belli değil.
  2. Teknik ve gündelik ayarlar aynı düzeyde duruyor. Örnekler: Güvenlik merkezinde "Politika simülatörü", "Prompt injection testi" ve "Yapılandırma kayması"; Gizlilikte "Çalışma alanları (namespace)" ve "Sürüm yetenek manifestleri"; Skill'lerde "Shadow gözlemcisi" ve "Skills Compiler".
  3. Sayfaların başında "bu sayfa ne işe yarar" açıklaması yok. Ayarların çoğunda "açarsam ne olur, geri alınır mı, buluta veri gider mi" bilgisi de yok.
  4. Başlıklarda Türkçe ve İngilizce karışık (ör. "Capability Status", "Automation Candidates", "Voice Pack Evaluation").
  5. Kalabalık sayfalar: Dil modelleri 8 bölüm ve 13 alan; PC Use 9 bölüm; Güvenlik merkezi 8 bölüm; Günlük operatör 8 bölüm.

## 2. Değişmeyecekler (tasarım ve güvenlik sınırları)

- **Renk:** yalnız mevcut belirteçler kullanılır (`--cy` camgöbeği, `--rd` kızıl, `--am` kehribar, `--gr` yeşil, `--mu` soluk, `--ln` çizgi, `--bg` / `--p` zemin, `--tx` yazı; `hud-vnext.css` içindeki `--hx-*` karşılıkları). Yeni renk eklenmez, sabit renk yazılmaz (`node scripts/hud-theme-tokens.js --apply` denetimi). Koyu tema varsayılan kalır ve birebir korunur; açık tema aynı belirteçlerle çalışır.
- **Mergen dili:** yarı saydam kutular, yuvarlak köşeler, ince çizgiler, camgöbeği vurgu ve kızıl ayrıntı. Karar bekleyen şey kızıl, süren iş kehribar, sağlıklı durum camgöbeği ya da yeşil. Logo, tipografi ve çekirdek görseline dokunulmaz. Yeni bileşen yazılmaz; mevcut `hx-hubg` (açılır başlık), `hx-tile`, `hx-note`, `hx-st` (durum rozeti) ve `hx-row` genişletilir.
- **Hiçbir özellik silinmez ya da kapatılmaz.** Teknik bölümler yalnız "Gelişmiş" altına taşınır. Adresler (`/llm`, `/safety` …), uçlar ve izin kuralları değişmez. Onay, kill switch ve kanıt davranışı aynı kalır.
- **Dil:** bütün yeni metinler 12 dilde. Çeviri çiftleri `hud-i18n-pages.js` dosyasının **sonuna** eklenir (sıra numarası tuzağı).
- **Ölçü (karar 19):** yerleşim küçük ve geri alınabilir adımlarla değişir. Ana ekran ve kart düzenine dokunulmaz; değişiklik yalnız Sistem merkezi paneli ve sistem sayfalarının içindedir.

## 3. Yeni düzen: "ne yapmak istiyorsunuz?"

### 3.1 Sistem merkezi paneli

Üstte tek satırlık durum: "Her şey yolunda" ya da "2 şey dikkatinizi istiyor". Dikkat isteyen her madde tıklanabilir. Yeşil, kehribar ve kızıl rozetler yalnız var olan belirteçlerle çizilir.

Altında **altı görev kartı**. Her kartta bir simge, bir başlık ve tek cümlelik açıklama bulunur:

| Kart | Açıklama satırı (örnek) | Açtığı yer |
|---|---|---|
| **Mergen'in beyni** | Hangi yapay zekâ modeli çalışsın, ne kadar harcayabilsin | Dil modelleri (temel bölüm) |
| **Mergen neleri yapabilir** | İzin verdiğiniz işler, onay isteyenler, bilgisayar kullanımı | İzinler + PC Use (temel bölüm) |
| **Hesaplar ve bağlantılar** | Google, sosyal medya ve diğer hesaplar | Bağlantılar |
| **Ses ve konuşma** | "Hey Mergen", sesli yanıt, ses dili | Türkçe ses + sesli yanıt ayarı |
| **Gizlilik ve verilerim** | Mergen'in hatırladıkları, neler bilgisayardan çıkar, yedekler | Ne biliyor? + Gizlilik (temel bölüm) |
| **Telefondan erişim** | Telefonu eşleştir, açık oturumlar | Uzak erişim |

En altta kapalı bir **"Gelişmiş"** bölümü durur. Açıldığında bugünkü dört başlık ve simgeler aynen görünür, yani hiçbir sayfa kaybolmaz. Açık ya da kapalı olması bu tarayıcıda hatırlanır. Gelişmiş bölümün başında şu not yazar: "Bu bölüm geliştirme, denetim ve sorun giderme içindir. Günlük kullanım için gerekmez."

### 3.2 Sayfaların iç düzeni (her sistem sayfası için aynı kalıp)

1. **Başlık + "Bu sayfa ne işe yarar"**: iki cümle. Ne yapılır ve hangi verilere dokunulur.
2. **Temel ayarlar**: son kullanıcının değiştirdiği birkaç ayar.
3. **"Gelişmiş" açılır bölümü** (kapalı başlar): teknik tablolar, testler, tanılar, ham günlükler.

Sayfa bazında öneri:

| Sayfa | Temelde kalan | Gelişmiş'e taşınan |
|---|---|---|
| Dil modelleri | Etkin model, zor görev modeli, anahtar girişi, maliyet tavanı | Sağlayıcı listesi ayrıntısı, fiyat tablosu, yerel model sağlığı, veri hassasiyeti kuralları |
| İzinler | Verilen kalıcı izinler ve "geri al" düğmesi | Araç sınıfları, günlük tavan ayrıntısı |
| PC Use | Durum, masaüstü izinleri, klasör erişimi, süren oturum | Tarayıcı profili, hızlı plan, izin listesi, oturum planları |
| Güvenlik merkezi | Kill switch durumu, son bulgular (sade dille), yedekler | Yapılandırma kayması, politika simülatörü, injection testi, depo taraması, kanıt paketleri, saklama planı |
| Gizlilik | Çevrimdışı durum, dışarı çıkan veri özeti, dışa aktarma | Çalışma alanları, sürüm manifestleri, yerel skill paketleri |
| Ne biliyor? | Hatırlananlar, "bunu unut", yeni bilgi ekle | Olay günlüğü, ham kayıt türleri |
| Skill'ler | Etkin ve pasif skill'ler, Etkinleştir | Shadow gözlemcisi, Skills Compiler, Skill Factory, Otomasyon adayları |
| Günlük operatör / Gözden geçirme | Sabah ve gün sonu özeti, sessiz saatler | Kurtarma beyni, arıza provası, bağlayıcı denetimi, iş akışı sağlığı |
| Geliştirici ve Ops, Yetenek durumu, Ses paketleri | Tamamı Gelişmiş'te | — |

### 3.3 Her ayarın açıklaması: üç satır ve rozetler

Her ayarın altında küçük yazıyla şu üç satır bulunur:

- **Ne yapar:** tek cümle.
- **Açınca / değiştirince:** neyin değişeceği ve neyin açılacağı. Örnek: "Mergen bu uygulamada 30 dakika onaysız tıklar; gönder ve sil yine onay ister."
- **Geri alma:** "Her an kapatabilirsiniz" ya da "Bu işlem geri alınamaz".

Sağda **rozetler** bulunur. Hepsi mevcut renklerdir:

- `Yerel` camgöbeği
- `Buluta veri gider` kehribar
- `Onay ister` kızıl kenarlı
- `Maliyet` kehribar
- `Yeniden başlatma gerekir` soluk

Riskli bir ayar değiştirilirken açılan onay penceresi (mevcut temalı onay penceresi) aynı üç satırı gösterir. Kullanıcı ne olacağını görmeden onay vermez.

### 3.4 Sade dil (teknik ad Gelişmiş'te küçük yazıyla kalır)

| Bugün | Önerilen |
|---|---|
| Prompt injection testi | Kötü niyetli metin denemesi |
| Yapılandırma kayması | Ayar değişikliği denetimi |
| Politika simülatörü | "Bu istek onay ister mi?" denemesi |
| Shadow gözlemcisi | Alışkanlık gözlemcisi |
| Runbook kütüphanesi | Hazır çözüm adımları |
| Namespace | Çalışma alanı |
| Capability Status | Mergen neler yapabiliyor |
| Automation Candidates | Otomatikleştirilebilecek işler |

### 3.5 Arama

Ctrl+K araması ayarları sade adlarıyla da bulur ("ses dili", "harcama sınırı", "telefon"). Sonuç, ilgili sayfayı açar ve o ayara kaydırır. Yalnız mevcut komut paletine kayıt eklenir.

## 4. Uygulama adımları

| Adım | İş | Çıktı | Onay |
|---|---|---|---|
| A | **Ayar envanteri:** 18 sayfadaki her ayar için sayfa, ad, temel/gelişmiş, üç satır açıklama ve rozetler | `docs/SISTEM-MERKEZI-ENVANTER.md` | Sizin okumanız ve düzeltmeniz |
| B | **Taslak:** Sistem merkezi paneli + bir örnek sayfa (Dil modelleri), koyu ve açık tema | `docs/mockups/system-hub-v2.html` | Gözle onay (karar 29) |
| C | Açıklama satırı, rozet ve "Gelişmiş" bölümü için ortak küçük yardımcı (mevcut sınıfların uzantısı) + Sistem merkezi paneli | `hud-vnext.js`, `hud-vnext.css` | — |
| D | Sayfalar sırayla, önce en çok kullanılanlar: Dil modelleri, İzinler, PC Use, Gizlilik, Ne biliyor?, Güvenlik merkezi, sonra diğerleri | Sayfa başına küçük ve geri alınabilir commit | — |
| E | 12 dile çeviri (çiftler sona eklenir) | `hud-i18n-pages.js` | — |
| F | **Denetim:** her ayar satırında açıklama var mı (kaynak testi), sabit renk yok (belirteç denetimi), tarayıcıda iki temada ve 1920×1080'de ekran görüntüsü | Testler + ekran görüntüleri | Son gözden geçirme |

Tahmini süre: A ve B bir oturum, C ve D iki oturum, E ve F bir oturum.

## 5. Kararınız gereken noktalar

1. Altı görev kartı ve adları uygun mu? Başka bir kart (ör. "Video ve içerik ayarları") istiyor musunuz?
2. "Gelişmiş" nasıl açılsın? İki seçenek var: her sayfada ayrı açılır bölüm (önerilen), ya da ayarlarda tek bir "Gelişmiş ayarları göster" anahtarı.
3. Sayfa adları da sadeleşsin mi (ör. "Capability Status" yerine "Mergen neler yapabiliyor")? Adresler değişmez.
4. Zamanlama: kurala göre görünüm işi özelliklerden sonra gelir. A (envanter, yalnız belge) hemen yapılabilir. B–F için "gerçekten gerekli, şimdi yapılsın" onayı gerekir; yoksa plan SESSION-HANDOFF §7'deki ertelenenler listesine girer.
