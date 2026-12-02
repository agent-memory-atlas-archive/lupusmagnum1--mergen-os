# HUD tema sisteminin geri alınması

> Durum (2026-10-06): tema sistemi **kaldırıldı**. HUD yalnız koyu temadadır; canlıda doğrulandı.

## Ne geri alındı
Tema commit'i (`7d29761`) `git revert` ile geri alındı:
- `apps/hud/assets/hud-theme.css` ve `apps/hud/assets/hud-theme.js` silindi.
- 26 alt sayfanın `<head>` bölümündeki iki tema etiketi kaldırıldı. Tema düğmesi betik tarafından ekleniyordu; betikle birlikte gitti (sayfalarda ayrıca düğme işaretlemesi yoktu).
- `tests/hud-theme.test.js` ve üç çeviri satırı (Theme: Dark / Light / Auto) kaldırıldı.
- `CLAUDE.md` §2 önceki metnine döndü: HUD'ın görsel tasarımı (renk dahil) değişmez.

## Değişmeyenler
- Koyu palet ve sayfa stilleri: tema sistemi bunlara hiç dokunmamıştı.
- Klavye kısayolları, yetenek/aktivasyon/içgörü sayfaları ve workflow maliyeti grafiği yerinde.

## Tarayıcıda kalan tercih
Temayı denediyseniz tarayıcınızda `mergen.hud.theme` anahtarı kalmış olabilir. Onu okuyan kod artık yok; **etkisizdir** (canlı doğrulamada tercih bilerek `light` bırakıldı, sayfalar yine koyu açıldı). Silmek gerekmez.

## Doğrulama
- Tam paket: 517/517 (tema testleri kaldırıldığı için 521'den 517'ye).
- Canlı HUD (yalnız GET, tıklama yok): 23 alt sayfa — tema düğmesi yok, tema özniteliği yok, tema dosyası isteği yok, zemin koyu, sayfa hatası yok. en/tr/ar × 375/720/1280/1440: 12/12.
- Üç sayfa (`insights`, `revenue-launch`, `skill-factory` dosyaları) adresleri tahmin edilemediği için canlıda denetlenmedi; dosyalarında tema etiketi kalmadığı testle değil, depo aramasıyla doğrulandı.

## Not: satır sonları
Geri alma sırasında Git, 28 dosyayı çalışma kopyasına CRLF ile yazdı ve bir HUD testi bu yüzden başarısız oldu. Dosyalar çalışma kopyasında yeniden LF'ye çevrildi; depodaki içerik değişmedi.

## Yeniden uygulamak
`git revert <bu geri alma commit'i>` tema sistemini geri getirir; önce `CLAUDE.md` §2 için yeni karar gerekir.
