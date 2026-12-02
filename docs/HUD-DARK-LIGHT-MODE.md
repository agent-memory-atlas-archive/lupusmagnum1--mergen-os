# HUD Dark/Light mod — uygulanmadı

> Durum (2026-10-06): **yapılmadı.** Bu belge nedenini ve en dar tamamlama planını kaydeder.

## Neden yapılmadı
1. `CLAUDE.md` §2: HUD'ın görsel tasarımı (renk dahil) değişmez; yalnız işlevsel ekleme yapılır. Açık tema bu kuralla doğrudan çelişir; kural değiştirilmeden uygulanmamalıdır.
2. Renkler ortak bir dosyada değil: ≈30 sayfanın her biri kendi `:root` bloğunu taşır; ana HUD (`index.html`) ayrı ve çok daha geniş bir stil setine sahiptir.
3. Ortak yüzey dosyaları (`hud-surface.css/js`) testlerle yalnız gömülü görünüme sınırlandırılmıştır; tema oraya eklenemez.
4. Yalnız birkaç yeni sayfada çalışan bir tema tutarsız olurdu; yarım özellik teslim edilmedi.

## En dar tamamlama planı (ayrı karar gerekir)
1. `CLAUDE.md` §2 için açık istisna kararı.
2. Ortak `hud-theme.css`: `html[data-theme="light"]` altında mevcut değişken adlarının (`--bg`, `--p`, `--ln`, `--tx`, `--mu`) açık karşılıkları; koyu tema değerleri değişmez.
3. `hud-prefs` içine `theme: dark | light | auto`; `prefers-color-scheme` ile otomatik.
4. Önce bağımsız alt sayfalar, sonra ana HUD; her sayfada kontrast denetimi.
5. Geçiş denetimi: ilgili sayfa testlerinin güncellenmesi ve en/tr/ar × dört genişlikte tarayıcı doğrulaması.

## Güncelleme — 2026-10-06: uygulandı (alt sayfalarda)
- `CLAUDE.md` §2 kullanıcı kararıyla güncellendi. Tema sistemi 26 alt sayfada etkin: `docs/HUD-THEME-SYSTEM.md`. Ana HUD ve üç sayfa kapsam dışı kaldı.

## Güncelleme — 2026-10-06 (2): geri alındı
- Tema sistemi kullanıcı kararıyla kaldırıldı (`docs/HUD-THEME-REMOVAL.md`). HUD yalnız koyu temadadır; `CLAUDE.md` §2 önceki metnine döndü.
