# Kod modu planı (Developer görünümü yeniden düzeni)

Durum: **tamamlandı** (2026-10-25). K1, K4(a), K2, K3, taslak (onaylı, v2), K7, K5, K6, K8, K4(c) gömülü terminal, K4(b) canlı akış şeridi ve K9 çıktı renkleri bitti; plan tamamlandı.
Kapsam: `apps/hud/assets/hud-vnext.js` Developer görünümü (`hxCc*`), `services/devbridge/` (Mergen Code, harici ajan). Güvenlik kuralları aynen kalır: yazma birebir onaylı, commit/push yok, harici ajan yalnız kullanıcı başlatır (CLAUDE.md §5).

## 1. Bugünkü sorunlar (gözlem)

1. **"Run with external agent" sessizce hiçbir şey yapmıyor.** Durum ucu: harici ajan açık, Claude Code kurulu, ama hiç çalıştırma kaydı yok. Düğme kutu boşken (`hxCcPrompt`) hiçbir uyarı vermeden döner; hata metinleri İngilizce kod. Ayrıca bu düğme Claude Code'a **geçiş değil**, tek seferlik iş gönderimi (`claude -p`); kullanıcı "içeriden Claude Code'a geçmek" bekliyor.
2. **Fareye bağımlı.** Soru göndermek için "Ask (read-only)" düğmesine basmak gerekiyor; Enter ile gönderme, kısayol, kip değiştirme yok.
3. **Kip karmaşası.** Ask / Propose / Run tests / Test-fix loop / Stop / harici ajan aynı sırada düz düğmeler; hangisinin dosya değiştirdiği, hangisinin onay istediği bir bakışta anlaşılmıyor.
4. **Sohbet ve kod ayrı dünyalar.** Kodlama sırasında normal bir soru ("yarın hava nasıl") sorulamıyor; Developer görünümü yalnız Mergen Code'a konuşuyor.
5. **Kod görünmüyor.** Değişiklik önerisi metin olarak düşüyor; dosya ağacı, yan yana fark (diff), satır numarası, sözdizimi renklendirmesi yok.
6. **Bağlam belirsiz.** Hangi proje, hangi dal, hangi dosyalar bağlamda, hangi model, ne kadar harcandı — tek satırda görünmüyor.

## 2. Hedef: "gerçek kod modu" hissi

Tek ekran, klavyeyle uçtan uca, IDE ve terminal karışımı:

```
┌ üst çubuk: proje ▾ · dal · model ▾ · kip [Sor | Öner | Uygula] · harcama · ● çalışıyor ┐
├ sol: dosya ağacı + değişen dosyalar ├ orta: sohbet/iş akışı (kod blokları) ├ sağ: diff / çıktı / test ┤
└ alt: komut satırı  >  /komut, @dosya, Enter gönder, Shift+Enter yeni satır                 ┘
```

## 3. Yapılacaklar (sıralı, her biri ayrı commit)

| # | İş | Ayrıntı | Bitti sayılır |
|---|---|---|---|
| **K1** | **Klavye önce** | Enter = gönder (varsayılan kip), Shift+Enter = yeni satır, Ctrl+Enter = "Öner", Esc = durdur, Ctrl+K komut paleti, ↑ önceki istek, Tab ile kip döngüsü. Kısayol listesi `?` ile. | Fare kullanmadan sor → öner → onaya gönder akışı |
| **K2** | **Tek komut satırı, kip seçici** | Düz düğmeler yerine kip şeridi: **Sor** (salt-okunur), **Öner** (diff üretir, yazmaz), **Uygula** (onaya gönderir). Test, test-düzelt, harici ajan `/` komutları ve paletten: `/test`, `/fix`, `/claude <iş>`, `/codex <iş>`, `/stop`. | Her işlem klavyeden; düğmeler ikinci sırada |
| **K3** | **Karma soru** | Komut satırı kodla ilgisiz soruyu da kabul eder: kod niyeti yoksa (`hud-prefs.codeSignal` tersine) istek normal Mergen ajanına gider, yanıt aynı akışta "genel" etiketiyle görünür; `/ask` ile zorlanabilir. Kod bağlamı genel soruya eklenmez. | "Yarın hava nasıl" kod modunda yanıtlanır |
| **K4** | **Harici ajanı düzelt + gerçek geçiş** | (a) Boş kutu, kapalı ayar, kurulu değil, git değil → sade Türkçe uyarı (V6 `plain`). (b) Canlı çıktı akışı paneli (ajan ne yazıyor). (c) **"Claude Code'a geç"**: kullanıcı isterse kendi terminalinde etkileşimli Claude Code'u proje klasöründe açan düğme (Windows Terminal; Mergen yalnız açar, oturumu tutmaz, okumaz — §5 sınırı içinde). | Tek tıkla/komutla Claude Code oturumu açılır; tek seferlik iş de çalışır ve sonucu diff olarak gelir |
| **K5** | **Diff görünümü** | Önerilen değişiklik sağ panelde yan yana ya da birleşik diff: satır numarası, renklendirme, dosya başına "seç / onaya gönder" (K2 parça onayı mevcut). Klavye: `j/k` dosyalar arası, `a` seçileni onaya gönder. | Değişiklik metin değil, okunabilir diff |
| **K6** | **Dosya ağacı ve @bağlam** | Sol panel: proje ağacı (salt-okunur, `list_dir`), değişen dosyalar işaretli; komut satırında `@dosya` otomatik tamamlama bağlama ekler. | Kullanıcı bağlamı kendisi seçer |
| **K7** | **Bağlam çubuğu** | Proje, dal, model, ekip kipi, bu oturumun harcaması, son test sonucu; tıklayınca ilgili ayar. | Bir bakışta durum |
| **K8** | **Kod blokları** | Yanıttaki kodda renklendirme (bağımlılık yok: küçük yerel renklendirici), "kopyala", "dosyada aç" (yalnız gösterim). | Kod okunur |
| **K9** | **Terminal hissi (isteğe bağlı)** | Test çıktısı ve harici ajan akışı için monospace çıktı paneli, ANSI renkleri; serbest komut **yok** (yalnız onaylı dört betik, mevcut kural). | Çıktı terminal gibi akar |

Görsel kimlik korunur (cam, camgöbeği/kızıl, belirteç renkleri); koyu tema varsayılan. Büyük yerleşim değişikliği olduğu için önce `docs/mockups/kod-modu.html` taslağı gösterilir, onaydan sonra canlıya alınır (karar 29).

## 4. Fazla olanlar (sadeleştirme)

- Developer görünümündeki kartlar ve dekoratif öğeler kod modunda tamamen gizli (bugün kısmen).
- Ekip kipi, inceleme modeli gibi ayarlar ana ekrandan `/settings` → Model ve maliyet'e.
- "Harici ajan" kutusu sürekli görünmez; `/claude`, `/codex` ve paletten.

## 5. Önerilen sıra

K4(a) hızlı düzeltme (hemen) → K1 → K2 → K3 → taslak (mockup) onayı → K5 → K7 → K6 → K8 → K4(b,c) → K9.

## 6. Kullanıcı kararları (2026-10-25)

1. **Gömülü terminal.** "Claude Code'a geç" HUD içinde gömülü terminal sekmesinde açılır. Yeni bağımlılık gerekir (`node-pty` + `@xterm/xterm`): kurulum ve sürüm seçimi ayrıca birebir onaya sunulur (CLAUDE.md §3); onaylanmazsa geçici çözüm ayrı Windows Terminal penceresi.
2. **Enter = Sor, Ctrl+Enter = Öner.** Uygula her zaman onay kartından.
3. **Sıra:** arayüz sadeleştirme (U5 → V2 → U6 → U4 → V5 → V7 → U7 → U8) bittikten sonra bu plana geçilir.

## 7. Tasarım ayrıntısı (uygulama)

Ruh: HUD'un cam dili korunur ama kod modunda süs söner, bilgi yoğunluğu artar (IDE + terminal). **Kullanıcı kararı (2026-10-25, taslak v2):** kod modunda hakim renk **kızıl** (camgöbeği ikincil: eklenen satır, @bağlam, bağlantılar); cyberpunk havası — kesik köşeli paneller, köşe işaretleri, ince ızgara ve tarama çizgileri, kızıl neon vurgu, en altta durum şeridi (yerel · kalkan · dış çağrı sayısı). Koyu tema varsayılan; bütün renkler belirteç (`hud-theme-tokens.js`), yeni renk sabiti yazılmaz.

**Yerleşim (1920×1080, kod modu açıkken kartlar, çekirdek animasyonu ve haber bandı gizli):**

| Bölge | Genişlik | İçerik |
|---|---|---|
| Üst bağlam çubuğu | tam, 36 px | proje ▾ · dal · değişen dosya sayısı · model ▾ · kip şeridi `Sor │ Öner │ Uygula` · oturum harcaması · durum noktası (boşta / düşünüyor / onay bekliyor = kızıl nabız) · kill switch (her zaman görünür) |
| Sol panel | 240 px, daraltılabilir (Ctrl+B) | dosya ağacı (salt-okunur), değişen dosyalar üstte ve camgöbeği nokta, arama (Ctrl+P hızlı dosya aç) |
| Orta akış | esnek | istek/yanıt akışı: kullanıcı satırı `›` önekli; Mergen yanıtı kart; kod bloğu renkli + kopyala; "genel" (K3) yanıtlar soluk etiketli; plan adımları işaret kutularıyla |
| Sağ panel | 40 %, sekmeli | **Diff** (yan yana / birleşik, Alt+D) · **Çıktı** (test ve ajan akışı) · **Terminal** (gömülü, Ctrl+`) |
| Alt komut satırı | tam, 1–6 satır büyür | `›` istem; `/` komut önerileri, `@` dosya tamamlama; sağda kip etiketi ve "Enter sor · Ctrl+Enter öner" ipucu |

**Tipografi ve renk:** kod ve komut satırı monospace (sistem `Cascadia Code` → `Consolas` → `ui-monospace`), 13 px; arayüz metni mevcut HUD yazısı. Diff: eklenen satır camgöbeği zemin %12, silinen kızıl %12, satır numarası soluk. Sözdizimi renkleri yalnız mevcut belirteçlerden türetilir (anahtar sözcük camgöbeği, dize kehribar, yorum soluk, hata kızıl).

**Hareket:** durum noktası dışında animasyon yok; "Hareketi azalt" (V6) her şeyi durdurur. Panel açılıp kapanırken 120 ms.

**Klavye haritası:** Enter sor · Ctrl+Enter öner · Shift+Enter yeni satır · Esc durdur · ↑/↓ geçmiş · Tab kip döngüsü · Ctrl+K palet · Ctrl+P dosya · Ctrl+B sol panel · Ctrl+` terminal · Alt+D diff · j/k diff'te dosya · a seçili dosyayı onaya gönder · ? kısayol listesi. Odak halkası belirteç renginde; ekran okuyucuda her bölge `role` ve ad taşır (V4), yeni yanıt ve onay canlı bölgeden okunur.

**Gömülü terminal güvenliği:** yalnız kullanıcı açar, yalnız yerel HUD; proje klasöründe kullanıcının kendi kabuğu; Mergen terminale yazmaz, çıktıyı okumaz ve modele göndermez, kaydetmez; Mergen kapanınca süreç kapanır; ajan, zamanlayıcı, MCP ve Telegram erişemez. Harici ajan tek seferlik işleri (K4) eski yolda kalır: geçici çalışma ağacı + birebir onay.

**Taslak:** önce `docs/mockups/kod-modu.html` (statik, gerçek veriyle değil örnekle; koyu ve açık tema, 1920 ve 1366 genişlik) → kullanıcı onayı → canlı.

**Uygulama sırası (güncel):** K4(a) → K1 → K2 → K3 → taslak onayı → K7 → K5 → K6 → K8 → gömülü terminal bağımlılık onayı → K4(c) terminal → K4(b) → K9.
