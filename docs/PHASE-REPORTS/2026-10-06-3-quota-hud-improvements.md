# MERGEN OS — FEATURE STATUS REPORT · %3 kota HUD iyileştirmeleri

> Değişmez (immutable) rapor. Sonradan düzeltme gerekirse dosyanın sonuna tarihli "Correction" bölümü eklenir.
> Dört adımdan ikisi teslim edildi (kısayollar, maliyet grafiği), biri zaten mevcuttu (video istatistik kartları), biri bilerek yapılmadı (Dark/Light mod). Dış eylem yok; Mergen yeniden başlatılmadı.

## Report header
- **Timestamp:** 2026-10-06
- **Phase:** %3 kota HUD iyileştirmeleri — klavye kısayolları, workflow maliyeti çubuk grafiği
- **Commit hashes:** bu raporu içeren commit ve hemen önceki kod commit'i (kesin değerler git geçmişinde)
- **Baseline and final system state:** Mergen PID 2668 (2026-10-06 15:49:08) — yeniden başlatılmadı. Statik dosyalar (kısayol betiği, ana HUD) canlıda; `/workflow-cost` ve `/video-quality` route'ları henüz yüklü değil.
- **Kill switch:** false → false
- **Trader:** paper / enabled → aynı
- **Scheduler/workflow state:** 82 satır / 18 etkin; değiştirilmedi
- **External action count:** 0

## Scope delivered versus requested
| Adım | Durum |
|---|---|
| 1. Klavye kısayolları | **Yapıldı**; ana HUD ve dört yeni sayfada yüklü. Diğer alt sayfalarda yüklü değil |
| 2. Dark/Light mod | **Yapılmadı** (`CLAUDE.md` §2 ile çelişir; renkler ortak dosyada değil). Plan: `docs/HUD-DARK-LIGHT-MODE.md` |
| 3. Workflow maliyeti çubuk grafiği | **Yapıldı** (satır içi SVG). Gerçek veriyle canlıda görülmedi |
| 4. Video kalite istatistik kartları | **Zaten vardı** (önceki sprint); ikon ve eğilim göstergesi eklenmedi |

## ACTIVE — Production Ready
- Klavye kısayolları (canlı HUD'da doğrulandı).

## ACTIVE — Sandbox / Local Only
- Workflow maliyeti çubuk grafiği: izole sunucuda doğrulandı.

## IN PROGRESS
- `/workflow-cost` ve `/video-quality` sayfalarının canlıya alınması: Mergen'in yeniden başlatılmasını bekliyor.

## PLANNED — Not Implemented
- Dark/Light mod.
- Kısayolların tüm alt sayfalara yüklenmesi.
- Video kalite kartlarında ikon ve eğilim.

## EXPLICITLY EXCLUDED
- Kısayolla onay verme, form gönderme veya araç çalıştırma.
- Yeni bağımlılık, grafik kütüphanesi, DB tablosu.
- OAuth, yükleme, yayın, sosyal eylem, e-posta, DM, ödeme, trade, bağlayıcı yazımı.

## Tests
- Yeni: `tests/hud-keys.test.js` (4 test): yedi kısayol ve yardım/kapatma; yazı alanı, değiştirici tuş, süre aşımı ve bilinmeyen harf; betiğin yalnız gezinmesi ve hedef route'ların varlığı; grafik (SVG, kütüphanesiz, veri yoksa çizilmez).
- Tam paket: **517/517**.
- Canlı HUD (gerçek tuş basışı, yalnız GET gezinmesi): en/tr/ar × 375/720/1280/1440, 12/12 — liste 7 satır ve ekrana sığıyor, Esc kapatıyor, `g a` ve `g v` doğru sayfaya gidiyor, sayı kutusu odaktayken kısayol çalışmıyor, ana HUD'da `g c` çalışıyor, GET dışı istek 0, sayfa hatası 0.
- İzole sunucu (grafik): 12/12 — veri yokken grafik yok; örnek satırlarla 2 çubuk (maliyeti 0 olan çizilmez), ipucu metni kaçışlı, sayfa taşması yok, dört istatistik kartı.

## Secret scan
- Her commit öncesi staged tarama ve depo geneli tarama: temiz.

## License state
- Değişmedi. `package.json` ve lockfile değişmedi.

## Risk
- Ana HUD'a bir betik etiketi eklendi; ana HUD'ın kendi tuş işleyicileriyle çakışma gözlenmedi, ancak tüm paneller tek tek denenmedi.
- `g w` ve `g q` hedefleri yeniden başlatmaya kadar 404 verir.

## Approval requirements
- Değişmedi.

## Known limitations
- Kısayol betiği yalnız beş sayfada yüklü.
- `?` tuşu farklı klavye düzenlerinde denenmedi.

## Rollback
- İlgili commit'ler için `git revert <commit>`; veri değişikliği yok.

## No-change guarantees
- HUD renkleri, logo, tipografi ve yerleşim değişmedi (kısayol listesi yalnız `?` ile açılan geçici bir penceredir).
- Video kapıları, politikalar, trader, zamanlama tanımları, vault, `.env` ve DB şeması değişmedi.

## Next safe phase
- Yok (otomatik başlamaz). Kullanıcı kararı gerektirenler: Mergen'in yeniden başlatılması; Dark/Light mod için tasarım kuralı kararı.
