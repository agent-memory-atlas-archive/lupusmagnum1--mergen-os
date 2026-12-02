# MERGEN OS — FEATURE STATUS REPORT · İlk gerçek yerel canary çalıştırması

> Değişmez (immutable) rapor. Sonradan düzeltme gerekirse dosyanın sonuna tarihli "Correction" bölümü eklenir.
> Tek onaylı yerel canary gerçek olarak çalıştı ve kalite kapısını geçti. Yükleme, OAuth, yayın, mesaj, bağlayıcı yazımı, ödeme veya trade yok.

## Report header
- **Timestamp:** 2026-10-05 18:45
- **Phase:** Test 1 — tek gerçek yerel video canary (ön kontrol 1/1A/1B/1C, kayıt + onay isteği 1D, kullanıcı onayı, gerçek yürütme)
- **Commit hashes:** kod değişmedi (yürütme `1b4d6b1` üzerinde çalışan süreçte yapıldı) · bu rapor = raporu içeren belge commit'i
- **Baseline and final system state:** Mergen PID 15260 (2026-10-05 12:52:26), portlar 3000/3100; Kokoro ses sunucusu sağlıklı; yeniden başlatma yok. Sonuç: canary hakkı kullanıldı, kapı belirteci `used`, üç kod kapısı kapalı.
- **Kill switch:** false → false
- **Trader:** paper / enabled → aynı; emir 14 → 14
- **Scheduler/workflow state:** 82 satır / 18 etkin; değiştirilmedi
- **External action count:** 0

## Çalıştırma özeti
| Alan | Değer |
|---|---|
| İçerik kaydı | `content:57` (`status = canary_source`, `niche = video_canary_source`; bayraklar `qc` JSON alanında) |
| Onay | #59, `video_canary_render`, risk `write`, kanal `hud`; kullanıcı tarafından HUD'da onaylandı (18:30:53) |
| İş | `canary-76f46319ded9f8e430e37b31` |
| Senaryo | 704 karakter (sözleşmede 698), 111 kelime, 7 parça; özet `7d814d3f…c7338792` |
| Ses | `kokoro_local` · en-US · `am_michael` · `approved_video_canary`; 7 parça, toplam 47,36 sn |
| Video | `out/final.mp4`, 6 058 999 bayt, **51,17 sn**, SHA-256 `e16f87eb…21de5eef` |
| Kalite | `video-quality/1` **geçti** (gerçek dosyadan ffprobe ile ölçüldü; başarısız denetim yok) |
| Süre | onaydan bitişe ≈2 dk 12 sn (seslendirme ≈28 sn, render ≈1 dk 40 sn) |
| Köken | `out/provenance.json` (plan, onay parmak izi, rezervasyon, parça özetleri, sahne düzeni) |
| Temizlik | `retain_for_review`: `out/` korundu, `work/` boşaltıldı |
| Rezervasyon | `res-0ed734300322a84a` → `consumed` (kalıcı; yeniden kullanılamaz) |

Ön kontrol tahmini (nominal 51,21 sn; seslendirme 47,44 sn) gerçek ölçümle 0,1 sn içinde örtüştü.

## Gözlenen kusurlar
1. **Çift karar yarışı.** Onay kaydı çalıştırma sırasında birkaç dakika `failed: WEEKEND_TEST_LIMIT_REACHED` gösterdi. Neden: araç çalışırken kayıt `pending` kaldığı için ikinci bir karar isteği (çift tıklama) aracı yeniden denedi; günlük limit bunu reddetti ve sonucu geçici olarak yazdı. İkinci çalıştırma **olmadı**; ilk çalıştırma bitince kayıt `done` oldu. Düzeltme: `339de69`.
2. **Zaman damgası.** Özetteki `finishedAt`, `startedAt` ile aynı değeri taşıyor. Düzeltilmedi (ayrı küçük iş).
3. **Altyazı dosyası.** `out/subtitles.srt` senaryo metnini içerir; yalnız yerel inceleme kökünde durur.
4. **Onay ekranı metni.** Onay kaydı sabit gerekçeyi gösterir; kararın istediği sınır listesi ekranda yer almadı (sınırlar kodda uygulanır).

## ACTIVE — Production Ready
- Onaylı tek yerel canary zinciri: onay → rezervasyon → tek seferlik belirteç → Kokoro → `studio.py canary-render` → ffprobe → kalite → köken → temizlik. Gerçek çalıştırmayla doğrulandı.

## ACTIVE — Sandbox / Local Only
- Üretilen video yalnız yerel incelemededir (`local_review_only`). Yükleme veya yayın yolu yoktur.

## IN PROGRESS
- Yok.

## PLANNED — Not Implemented
- Canary çıktısını içerik kaydına ve YouTube private yüklemesine bağlayan akış.
- Genel (canary dışı) render kapısının açılması: ayrı karar.

## EXPLICITLY EXCLUDED
- İkinci canary, yeniden deneme, toplu çalıştırma, yedek sağlayıcı, yükleme, OAuth, yayın, sosyal eylem, mesaj, ödeme, trade.

## Tests
- Bu görevde kod değişmedi; çalıştırma öncesi tam paket 487/487 (`1b4d6b1`).

## Secret scan
- Belge commit'i öncesi staged tarama: temiz.

## License state
- Değişmedi; yeni bağımlılık, model veya ikili dosya yok.

## Risk
- Canary hakkı tükendi; yeni bir çalıştırma ayrı karar ister.
- Hızlı uç süre payı ön kontrolde 0,022 sn idi; gerçek sonuç nominal değere denk geldi.

## Approval requirements
- Onay #59 kullanıcı tarafından Mergen'in Onaylar ekranında verildi. Geliştirme oturumu onay vermedi, tüketmedi veya aracı çağırmadı.

## Known limitations
- İçerik bayrakları sütun değildir; kod bunları okumaz.
- İçerik kaydı çalışan veritabanına doğrudan SQL ile eklendi (elle içerik oluşturan resmi API yok).

## Rollback
- Kod değişikliği yok. Çıktı `data/videos/_canary/<iş>` altında, git dışında; silmek ayrı onay ister.
- İçerik kaydı #57 hiçbir akışa girmez; arşivlemek için durumunu `archived` yapmak yeterlidir.

## No-change guarantees
- Üç kod kapısı kapalı: `EXECUTION_MODE = 'disabled'`, `REAL_RENDER_ENABLED = false`, `CANARY_BRIDGE_ENABLED = False`.
- Şema (79 tablo), zamanlama tanımları, trader, vault, `.env` ve bağlantılar değişmedi.

## Next safe phase
- Yok (otomatik başlamaz). Sıradaki adımlar ayrı karar ister: videonun incelenmesi; private YouTube yüklemesi için kanal bağlantısı (kullanıcı girişi).
