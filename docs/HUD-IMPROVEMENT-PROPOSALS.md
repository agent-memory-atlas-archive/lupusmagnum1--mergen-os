# HUD İyileştirme Önerileri

> Bu belge yalnız **öneri** içerir; hiçbiri uygulanmadı. "HUD güncellemeleri" dendiğinde başvuru kaynağı budur.
> Efor değerleri kaba tahmindir (ölçüme dayanmaz) ve geliştirme kotasının yüzdesi olarak verilmiştir. Her öneri ayrı karar ister.

## 1. Özet

### Mevcut HUD durumu
- Ana HUD (`/`), kenar tepsisinde 22 giriş ve sayfa başına ayrı HTML dosyaları (`apps/hud/*.html`). Derleme adımı ve arayüz kütüphanesi yok; her sayfa kendi satır içi stilini taşır.
- Görünüm tercihleri `hud-prefs.js` ile tarayıcıda saklanır; 12 dilde çeviri (`hud-i18n.js`), Arapça için RTL.
- Sunucudan tarayıcıya olay akışı zaten var (`hud-server.js`, `STREAM_EVENTS`: onay, log, hata, video, brifing vb.).
- Son eklenen salt-okunur sayfalar: `/capabilities`, `/activation`, `/workflow-cost`, `/video-quality`.
- Bilinen kusur: tam HUD 375 px genişlikte yatay taşar.

### Önerilerin özeti
| # | Öneri | Tek cümleyle |
|---|---|---|
| 1 | Widget sistemi | Ana sayfada sürüklenebilir, kişiselleştirilebilir özet kartları |
| 2 | Dark/Light mod | Tema seçimi (koyu, açık, otomatik) |
| 3 | Gerçek zamanlı bildirimler | Zil simgesi ve okunmamış bildirim listesi |
| 4 | Arama ve komut paleti | Ctrl+K ile sayfa ve komut arama |
| 5 | Grafikler | Maliyet, video ve yetenek verisi için grafikler |
| 6 | Klavye kısayolları | `g` + harf ile sayfalar arası geçiş |

### Öncelik sırası (öneri)
6 → 4 → 3 → 5 → 1 → 2. Gerekçe: en düşük eforla en çok günlük kullanım kolaylığı önce; mevcut görsel tasarım kuralıyla çelişen tema değişikliği en sona.

### Tüm öneriler için geçerli kısıtlar
- `CLAUDE.md` §2: HUD'ın görsel tasarımı (renk, logo, tipografi, animasyon, yerleşim) **değişmez**; yalnız işlevsel route, kart, durum ve onay ekranı eklenir. Bununla çelişen her öneri önce bu kuralın açıkça değiştirilmesini gerektirir.
- Yeni npm paketi yok. Grafik, sürükle-bırak ve bulanık arama kütüphanesiz yazılmalıdır.
- Hiçbir arayüz öğesi onay kuyruğunu atlayamaz; ilk sayfa yüklemesi yalnız GET olmalıdır.
- Her yeni metin 12 dilde çeviri satırı ister; Arapça RTL ve 375/720/1280/1440 px doğrulaması zorunludur.
- Gizli değer, tam dosya yolu ve ham senaryo metni arayüzde gösterilmez.

## 2. Öneri 1 — Widget Sistemi

- **Açıklama:** Ana sayfada kullanıcının seçip sıraladığı özet kartları.
- **Kapsam:** sürükle-bırak yerleşim; kart ekleme/çıkarma; yerleşimin tarayıcıda saklanması (`hud-prefs`); kart türleri: yetenek durumu, workflow maliyeti, video kalite özeti, son onaylar, sistem sağlığı, Trend Radar etkinliği, Kokoro durumu, paper trade P&L.
- **Teknik detaylar:** her kart mevcut salt-okunur bir API'yi okur (`/api/capabilities`, `/api/workflow-cost/range`, `/api/video-quality`, `/api/ops-dashboard`, `/api/activation/status`). Sürükle-bırak için HTML Drag and Drop veya pointer olayları; klavye ile sıralama alternatifi gerekir (erişilebilirlik). Yerleşim yalnız tarayıcıda tutulur; sunucu durumu yok.
- **Efor:** ≈%6–8. En büyük öneri: ana sayfanın yerleşimine dokunur ve dokunmatik/klavye desteği ister.
- **Getiri:** orta. Tek bakışta durum; ancak aynı bilgiler bugün ayrı sayfalarda zaten var.
- **Yasaklar:** kartlarda eylem düğmesi yok (yalnız ilgili sayfaya bağlantı); otomatik yenileme sıklığı sınırlı olmalı; mevcut ana sayfa panelleri kaldırılmaz.
- **Risk:** görsel tasarım kuralıyla çelişme olasılığı yüksek (yerleşim değişir).

## 3. Öneri 2 — Dark/Light Mode

- **Açıklama:** Koyu, açık ve sisteme göre otomatik tema.
- **Kapsam:** tema seçici; tercihin tarayıcıda saklanması; tüm sayfalarda tutarlı renkler.
- **Teknik detaylar:** sayfalar renkleri zaten CSS değişkenleriyle tanımlar (`--bg`, `--p`, `--tx` …), ancak her sayfa kendi `:root` bloğunu taşır; ortak bir tema dosyasına taşınmaları gerekir (≈30 HTML dosyası). `prefers-color-scheme` ile otomatik mod.
- **Efor:** ≈%4–5 (çoğu, sayfa sayfa renk taşıma ve açık temada kontrast doğrulaması).
- **Getiri:** düşük–orta (kişisel tercih; işlev eklemez).
- **Yasaklar:** mevcut koyu tema görünümü değişmemeli; marka renkleri korunmalı.
- **Risk:** `CLAUDE.md` §2 ile **doğrudan çelişir** (renk değişikliği). Kural değiştirilmeden yapılmamalıdır.

## 4. Öneri 3 — Gerçek Zamanlı Bildirimler

- **Açıklama:** Zil simgesi, okunmamış sayacı ve açılır bildirim listesi.
- **Kapsam:** bildirim türleri: workflow tamamlandı, onay bekliyor, hata, sistem sağlığı uyarısı, Kokoro başladı/durdu, video render tamamlandı; "okundu" işaretleme.
- **Teknik detaylar:** yeni bir akış gerekmez; mevcut olay akışı (`approval:new`, `approval:decided`, `system:error`, `video:done` …) kullanılır. Eksik olaylar (Kokoro durumu, workflow bitişi) olay listesine eklenmelidir. Okunmuş durumu tarayıcıda tutulur. Bağlantı koparsa mevcut API'lerle seyrek yoklama.
- **Efor:** ≈%3–4.
- **Getiri:** yüksek. Onay bekleyen işler ve hatalar sayfa değiştirmeden görünür (canary sırasında yaşanan "durum belirsizliği" türü sorunları azaltır).
- **Yasaklar:** bildirimden doğrudan onay verme yok (yalnız Onaylar sayfasına bağlantı); bildirim metninde ham araç argümanı, gizli değer veya senaryo metni yok; dış kanala (Telegram, Slack, push) yeni gönderim eklenmez.
- **Risk:** ana HUD'ın üst çubuğuna yeni öğe eklenir (küçük görsel değişiklik).

## 5. Öneri 4 — Arama ve Komut Paleti

- **Açıklama:** Ctrl+K / Cmd+K ile açılan arama kutusu.
- **Kapsam:** kalıp üstü pencere; sayfa adlarında ve sabit komut listesinde bulanık arama; ok tuşları ve Enter ile gezinme; Esc ile kapatma.
- **Teknik detaylar:** komut listesi kenar tepsisindeki girişlerden türetilir (tek kaynak). Bulanık eşleştirme kütüphanesiz, basit alt dizi puanlamasıyla. İlk sürümde yalnız **gezinme** komutları.
- **Efor:** ≈%3.
- **Getiri:** yüksek (22 girişli tepside hızlı erişim).
- **Yasaklar:** paletten araç çalıştırma, onay verme veya ajan komutu gönderme yok; serbest metin ajana iletilmez.
- **Risk:** düşük (yeni kalıp üstü pencere; mevcut yerleşim değişmez).

## 6. Öneri 5 — Grafikler ve Görselleştirmeler

- **Açıklama:** Sayısal tabloların yanında grafikler.
- **Kapsam:** çubuk, çizgi ve alan grafikleri; workflow maliyeti (gün bazında), video süre/boyut, yetenek durumu zaman içinde; üzerine gelince değer gösterimi; dar ekrana uyum.
- **Teknik detaylar:** kütüphane yok; satır içi SVG ile. Pasta grafiği önerilmez (az kategoriyle bile okunması zor; yerine yatay çubuk). Yetenek eğilimi için veri kaynağı `CAPABILITY-MANIFESTO.md` geçmişi veya yeni bir günlük kayıt gerekir — bugün zaman serisi **tutulmuyor**. Workflow maliyeti gün bazında `ops_state` içinde mevcut (son 14 gün).
- **Efor:** ≈%4–5.
- **Getiri:** orta. Bugün veri azdır (bir video; maliyet ölçümü yeni başladı); grafiklerin anlamı veri biriktikçe artar.
- **Yasaklar:** veri yokken örnek/uydurma değer gösterilmez; tahmin olan değerler (maliyet) grafikte de "tahmin" olarak etiketlenir.
- **Risk:** düşük–orta.

## 7. Öneri 6 — Klavye Kısayolları

- **Açıklama:** Sayfalar arası hızlı geçiş.
- **Kapsam:**

| Kısayol | Hedef |
|---|---|
| `g` sonra `c` | `/capabilities` |
| `g` sonra `a` | `/activation` |
| `g` sonra `o` | `/operations` |
| `g` sonra `p` | `/approvals` |
| `g` sonra `v` | `/video-launch` |
| `g` sonra `w` | `/workflow-cost` |
| `g` sonra `q` | `/video-quality` |
| `?` | Kısayol listesini göster |

- **Teknik detaylar:** ortak bir betik (`hud-surface.js` zaten her sayfada yüklü). Metin kutusu, seçim kutusu veya düzenlenebilir alan odaktayken kısayollar devre dışı kalmalı; `g` sonrası kısa bir zaman penceresi. Türkçe ve diğer klavye düzenlerinde `?` tuşunun konumu farklıdır; doğrulanmalı.
- **Efor:** ≈%1–2.
- **Getiri:** orta–yüksek (sık kullanan için); düşük risk.
- **Yasaklar:** kısayolla onay verme, form gönderme veya araç çalıştırma yok; yalnız gezinme.
- **Risk:** düşük.

## 8. Öncelik matrisi

| Öneri | Kota (tahmin) | Getiri | Zorluk | Tasarım kuralıyla çelişki | Öncelik |
|---|---|---|---|---|---|
| 6. Klavye kısayolları | %1–2 | Orta–yüksek | Düşük | Yok | 1 |
| 4. Arama ve komut paleti | %3 | Yüksek | Düşük–orta | Düşük | 2 |
| 3. Bildirimler | %3–4 | Yüksek | Orta | Düşük | 3 |
| 5. Grafikler | %4–5 | Orta | Orta | Düşük | 4 |
| 1. Widget sistemi | %6–8 | Orta | Yüksek | Yüksek | 5 |
| 2. Dark/Light mod | %4–5 | Düşük–orta | Orta | **Doğrudan** | 6 |

Toplam tahmin ≈%21–27: mevcut kalan kotayı aşar. Hepsi birlikte yapılamaz; sıra ve kapsam seçimi gerekir.

## 9. Yol haritası önerisi

- **Kısa vade (1–2 hafta):** Öneri 6 (kısayollar) ve Öneri 4 (yalnız gezinme komutlarıyla palet). Ayrıca bağımsız küçük işler: `/workflow-cost` ve `/video-quality` için kenar tepsisi girişi; tam HUD'ın 375 px taşması.
- **Orta vade (1 ay):** Öneri 3 (bildirimler, mevcut olay akışı üzerine) ve Öneri 5'in ilk dilimi (workflow maliyeti günlük çubuk grafiği — veri birikince).
- **Uzun vade (3+ ay):** Öneri 1 (widget sistemi) ve Öneri 2 (tema) — ikisi de önce görsel tasarım kuralı hakkında açık karar ister.

## 10. Notlar

### Kullanıcı tercihleri
- Arayüz dili ve görünüm tercihleri yalnız görünümü etkiler; workflow, zamanlayıcı veya ajan davranışını değiştirmez. Yeni tercihler (tema, yerleşim, okunmuş bildirimler) aynı kurala uymalıdır.
- Türkçe HUD ve konuşma dili; herkese açık içerik İngilizce.

### Teknik kısıtlar
- Derleme adımı yok, sayfalar bağımsız HTML dosyaları: ortak bileşen eklemek ya her sayfaya dokunmayı ya da ortak betikleri (`hud-surface.js`, `hud-i18n.js`) genişletmeyi gerektirir.
- Ana HUD işaretlemesi testlerle sabitlenmiştir (tepsi giriş sayısı, grup listeleri, ikonlar); her değişiklik bu testlerin güncellenmesini gerektirir.
- Uzak (mobil) görünüm `m.html` bilinçli olarak sınırlıdır; yeni özellikler varsayılan olarak yalnız yerel tam HUD'a eklenir.
- İzole test sunucusunda tepsi girişlerinin tıklanabilirliği doğrulanamıyor (bir katman üstte kalıyor); arayüz değişiklikleri canlı HUD'da da denetlenmelidir.

### Bağımlılıklar
- Öneri 3 → mevcut olay akışı; Kokoro ve workflow olaylarının eklenmesi.
- Öneri 4 → kenar tepsisi giriş listesi (tek kaynak). Öneri 6 ile aynı gezinme tablosunu paylaşmalı.
- Öneri 5 → workflow maliyet atfı (var); yetenek zaman serisi (yok).
- Öneri 1 → Öneri 5 (grafik kartları) ve mevcut salt-okunur API'ler.
- Öneri 2 → renklerin ortak dosyaya taşınması; `CLAUDE.md` §2 kararı.

---
Son güncelleme: 2026-10-06

## Durum güncellemesi — 2026-10-06
- Öneri 6 (klavye kısayolları): **uygulandı** (`docs/HUD-KEYBOARD-SHORTCUTS.md`); beş sayfada yüklü.
- Öneri 5'in ilk dilimi (workflow maliyeti çubuk grafiği): **uygulandı** (`docs/HUD-WORKFLOW-COST-CHART.md`).
- Öneri 2 (Dark/Light mod): **uygulanmadı**; neden ve plan `docs/HUD-DARK-LIGHT-MODE.md` içinde.
- Öneri 2 (Dark/Light mod), 2026-10-06 ikinci güncelleme: **alt sayfalarda uygulandı** (`docs/HUD-THEME-SYSTEM.md`); ana HUD hariç.
- Öneri 2 (Dark/Light mod), 2026-10-06 üçüncü güncelleme: **geri alındı** (`docs/HUD-THEME-REMOVAL.md`).
- 2026-10-09: Tema turuna iki düzeltme eklendi — tepsideki kapatma (X) düğmesinin kaldırılması ve tarayıcının yerleşik onay/uyarı pencerelerinin (15 dosya, 31 çağrı) ortak temalı bileşenle değiştirilmesi. Ayrıntı: `docs/MASTER-PLAN.md` §14. Henüz uygulanmadı.
