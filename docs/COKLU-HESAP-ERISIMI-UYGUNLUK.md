# Çoklu hesap erişimi ("agent-reach benzeri") — uygunluk ve tasarım raporu

> Tarih: 2026-10-17 · Durum: **ERTELENDİ** (kullanıcı kararı 2026-10-17: "yeni özellik olduğu için şimdilik ertelensin"; `SESSION-HANDOFF.md` §7) · Kod yok.
> Soru (kullanıcı kararı c, 2026-10-17): agent-reach'teki gibi "tek noktadan birçok platforma erişim" modülünü Mergen kuralları içinde yazabilir miyiz?

## 1. Kısa yanıt

**Evet, ama agent-reach'in kendisi değil, Mergen'e özgü ve dar bir sürümü.** Mevcut bağlantı katmanının (`services/integrations.js` sınıflandırması + `services/connectors.js` araç kaydı + `guard.markUntrusted` + `egress-log`) üzerine **eklenti** olarak yazılabilir. Yeni scheduler, onay sistemi, kasa veya LLM yönlendirici gerekmez.

Yazılamayacak kısım: agent-reach'in asıl gücü olan **tarayıcı çerezleriyle giriş yapılmış hesaplardan veri çekmek** (X/Twitter, Xiaohongshu, LinkedIn vb.). Bu hem platform kullanım koşullarını çiğner, hem hesabı kapatma riski taşır, hem de §3 / K4 ile çakışır. Bu yol tasarımda **kapalı** (fail-closed) kalır.

## 2. agent-reach ne yapıyor, Mergen'de neden olduğu gibi olmaz

| agent-reach | Mergen kuralı | Sonuç |
|---|---|---|
| Ajan serbest kabukla `yt-dlp`, `twitter-cli`, OpenCLI çalıştırır | Serbest kabuk yok (CLAUDE.md §9; `safety.childEnv`, sabit argümanlı alt süreç) | Her kanal **sabit işlevli bir araç**: argüman listesi kodda, kabuk yok |
| Çerezler kendi dosyasında | Gizli değer yalnız kasada (`core/vault`); çerez hafızaya yazılmaz (§6) | Çerezli giriş **yok**; anahtar gerekiyorsa kullanıcı kasaya kendisi girer |
| Okuma ve yazma aynı CLI'da | Okuma serbest, yazma onaylı | Bu modülde **yalnız okuma**; yazma (gönderi, yanıt, DM) bu kapsamda yok |
| Jina/Exa gibi dış servislere sorgu | Dışarı çıkan veri sayılır, buluta veri onayı | Her istek `egress-log`'a; dış arama servisi isteğe bağlı ve anahtarlı |
| Dönen metin doğrudan ajana | Dış içerik karantinada (§6) | Araçlar `markUntrusted`; içerik araç çağrısı / kalıcı hafıza üretemez |
| Python paketleri kurulur | Yeni bağımlılık ayrı onay (§3, §7) | A aşaması **sıfır yeni bağımlılık** |

## 3. Önerilen tasarım (eklenti)

- **Yer:** `services/reach/` (kanal başına küçük bağdaştırıcı) + tek kayıt dosyası. Araçlar ana listeye değil bir uzmana verilir (ana liste 34'te dolu; `services/crew.js` `EXTRA` → Atlas/araştırma). Her araç `risk: 'read'`, `UNTRUSTED`.
- **Kanal düzeni** (agent-reach'ten alınan tek fikir): her kanal için *asıl yol → yedek yol → doctor*. Doctor satırı mevcut `health-scan.js` / bağlantı durumu kartına (`connections-overview.js`) eklenir; yeni sayfa açılmaz.
- **Ağ:** yalnız `fetch`, sabit alan adı izin listesi (kanal başına), zaman aşımı, boyut tavanı; yönlendirme izin listesi dışına çıkarsa durur. Her istek `egress-log.record('web', <kanal>, …)`.
- **Kill switch / test modu:** `safety.blocked` + `guard.killed` her çağrıda (mevcut kalıp).
- **Planlı işler:** arka plan kanalında da okuma serbest; ama sorgu metni kullanıcının kişisel verisini içeriyorsa (ör. e-posta adresi) dış servise gitmez (`secret-scanner` + mevcut buluta veri kuralı).

### Kanallar

| Aşama | Kanal | Yol | Anahtar | Yeni bağımlılık | Not |
|---|---|---|---|---|---|
| A | RSS / Atom (blog, haber, podcast) | Herkese açık besleme | yok | yok | `studio.headlines` zaten RSS okuyor; genelleştirilir |
| A | YouTube (kanal / oynatma listesi son videoları) | Herkese açık besleme (`feeds/videos.xml`) | yok | yok | Video **altyazısı** A'da yok |
| A | Reddit (alt forum, gönderi + yorum okuma) | Herkese açık JSON uçları, düşük hız | yok | yok | Reddit'in API koşulları ticari kullanımda anahtar ister: ticarileşmede (aşama 7) yeniden bakılır |
| A | Hacker News | Resmî açık API | yok | yok | |
| A | GitHub (herkese açık depo, sürüm, issue okuma) | Resmî REST, anahtarsız (düşük kota) | isteğe bağlı | yok | Composio GitHub bağlantısı varsa o kullanılır |
| B | YouTube altyazısı / video metni | `yt-dlp` (sabit argüman) | yok | **evet** (ayrı onay) | Uzun video araştırmasına değer katar |
| B | Web araması (Exa / Jina okuyucu) | Kullanıcının anahtarıyla | evet | yok | Mevcut `web_search` yeterliyse gereksiz |
| C | X/Twitter, Instagram, LinkedIn, TikTok, Xiaohongshu | Yalnız resmî API ya da Composio, kullanıcı bağlarsa | evet | — | **Çerezli kazıma yok** (koşullar + hesap riski) |
| — | Herhangi bir platformda yazma | Mevcut onaylı araçlar (`youtube_reply`, Composio onay sınıfı, sosyal taslaklar) | — | — | Bu modülün kapsamı dışında |

## 4. CLAUDE.md açısından gerekenler

- **§2b (dondurma):** bu **yeni bir özelliktir** ve aşama (2) listesinde yok (liste: deneme motoru ✓, ilk kullanım, uygulama güncelleme, onaylı hata raporu, telefondan onay). Üç seçenek:
  1. **Önerilen:** aşama (2) listesinin sonuna yalnız **A aşaması** olarak eklensin (sıfır bağımlılık, yalnız okuma). Kullanıcının açık kararı gerekir; liste değişikliği CLAUDE.md §2b'ye yazılır.
  2. Ertelenenlerde kalsın (`SESSION-HANDOFF.md` §7); dondurmadan sonra "dondurmayı kaldır" denince yapılır.
  3. Hiç yapılmasın.
  B aşaması (yt-dlp) ayrıca **yeni bağımlılık onayı** ister; C aşaması kullanıcının hesap bağlamasına bağlıdır (zorunlu adımlar listesi).
- **§3:** asistan hesap bağlamaz, anahtar istemez/girmez; Mergen yalnız yönlendirir (bağlantı durumu kartı). Yeni bağımlılık yok (A).
- **§6:** dönen içerik karantinada; kalıcı hafızaya yalnız kullanıcı onayıyla özet.
- **§9:** eski kabuk yolları geri gelmez; skill yayın kapısındaki yasak adlar etkilenmez.

## 5. İş büyüklüğü (A aşaması)

Tahmini 1 modül + 5 bağdaştırıcı + doctor satırı + testler (sahte `fetch`, ağ yok): ~500 satır, 2–3 commit. Canlı deneme kullanıcıda (gerçek ağ).

## 6. Kullanıcıdan beklenen karar

"A aşamasını aşama (2) listesine ekle" · "ertelenenlerde kalsın" · "yapma". Karar gelmeden kod yazılmaz.
