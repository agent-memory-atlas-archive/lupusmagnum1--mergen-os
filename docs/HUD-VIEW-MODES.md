# HUD görünüm modları

> Durum (2026-10-10): **Focus, Quiet ve Review'un yerleşimi değiştiren sürümü kullanıcı isteğiyle geri alındı** ("geçişi abarttık"). Bu üç mod yeniden yalnız vurgu değiştirir; bütün kartlar yerinde kalır. Developer görünümü duruyor. Statik dosyalar: yeniden başlatma gerekmez, sayfayı yenilemek yeterli.

## Modlar
Seçim Daily Briefing kartındaki "HUD View" satırından yapılır. Normal dışındaki modlarda adı durum satırının altında görünür.

| Mod | Ne yapar |
|---|---|
| Normal | Standart pano |
| Focus | Daily Briefing ve işlem çubuğunu vurgular; ikincil kartları soluklaştırır |
| Quiet | Haber bandını gizler, parlamaları yumuşatır |
| Review | Video Studio ve onay kuyruğunu vurgular |
| Developer | Ayrı yerleşim: Konuşma, Depo, Çıktı bölmeleri (aşağıda) |

Hepsi yalnız görünümdür: zamanlayıcıyı, ajanları, trade'i, bildirimleri ve izinleri değiştirmez.

## Geri alınan değişiklik
2026-10-09'da Focus, Quiet ve Review geniş ekranda kart gizleyecek ve sütun düzenini değiştirecek şekilde yeniden yazılmıştı (`fcb715c`). 2026-10-10'da kaldırıldı: ilgili stil bölümü silindi, mod etiketi Normal modda yine gizli, mod açıklamaları eski metinlerine döndü. Modları daha belirgin yapma fikri ertelenen görsel işler listesinde duruyor; yeniden ele alınırsa daha ölçülü bir öneriyle ve önce size sorularak yapılacak.

## Developer görünümü (Adım 3, ilk sürüm)
- **Konuşma:** Mergen ile son mesajlar (yazmak için alttaki komut satırı kullanılır).
- **Depo:** dal, çalışma ağacı durumu, değişen dosyalar, son test sonucu, gizli değer taraması, son commit. Dakikada bir yenilenir.
- **Çıktı:** Mergen'in canlı günlük satırları; hatalar kızıl.
- **Otomatik geçiş:** mesajınızda kod bloğu, kod biçimi veya açık bir kod isteği ("fix the bug…", "bu kodu düzelt", "bir fonksiyon yaz") varsa ya da ajan bir kod/dosya aracı çağırırsa (`self_improve`, `self_merge`, `file_write`, `run_powershell`, `pcuse_apply_edit`, `skill_factory_draft`) görünüm kendiliğinden Developer'a geçer ve kısa bir bildirim çıkar.
- Üstteki **Auto-switch** kutusuyla kapatılır. **Back to …** düğmesi önceki moda döndürür ve 10 dakika boyunca otomatik geçiş yapılmaz.
- **Yalnız görünüm:** hiçbir aracı çalıştırmaz, onay vermez, izin değiştirmez; yalnız iki salt-okunur uç okur. Otomatik geçiş yalnız geniş ekranda çalışır.
- Bu görünüm şimdilik **Mergen'in kendi ajanıyla** çalışır. (Claude Code köprüsü 2026-10-11'de kaldırıldı; görünüm Mergen Code ile çalışır, bkz. `MERGEN-CODE.md`.) Dosya içeriği veya diff henüz gösterilmiyor; depo bölmesi yalnız durum ve dosya listesi verir.
- Eski "Dev Pro" kaplaması (mor) ayrı bir tercih olarak duruyor.

## Teknik
`apps/hud/assets/hud-vnext.css` (mod vurguları ve "Developer gorunumu" bölümü), `hud-vnext.js` ("Developer gorunumu" bölümü), `hud-prefs.js` (mod açıklamaları, `codeSignal` / `toolSignal`). `tests/hud-modes.test.js` (3 test).

## Geri alma
HUD View → Normal. Kod için ilgili commit'in `git revert`'i.
