# HUD tema sistemi

> **GERİ ALINDI (2026-10-06).** Bu belgede anlatılan tema sistemi kaldırıldı; ayrıntı `docs/HUD-THEME-REMOVAL.md`. Aşağıdaki metin tarihsel kayıttır.

> Durum (2026-10-06): **canlıda** (statik dosyalar; yeniden başlatma gerekmez). 26 alt sayfada Dark / Light / Auto. Ana HUD ve üç sayfa temaya bağlı **değil**.

## Nasıl çalışır
- Alt sayfalar renklerini zaten ortak adlı CSS değişkenleriyle kullanıyordu: `--bg`, `--p`, `--ln`, `--tx`, `--mu`, `--cy`, `--rd`, `--gr`, `--am`. Her sayfanın kendi `:root` değerleri **koyu temadır ve değişmedi**.
- `apps/hud/assets/hud-theme.css`: `html[data-theme="light"]` altında aynı değişkenlerin açık karşılıkları. Seçici önceliği sayfanın `:root` bloğundan yüksek olduğu için sayfa başına renk düzenlemesi gerekmez.
- `apps/hud/assets/hud-theme.js`: `<head>` içinde yüklenir; tercihi okur ve `data-theme` özniteliğini sayfa çizilmeden önce ayarlar.

| Tercih | Davranış |
|---|---|
| `dark` (varsayılan) | Mevcut koyu görünüm |
| `light` | Açık palet |
| `auto` | `prefers-color-scheme`; sistem tercihi değişince kendiliğinden güncellenir |

- Tercih tarayıcıda `mergen.hud.theme` anahtarında saklanır; diğer sekmeler ve gömülü sayfalar `storage` olayıyla eşitlenir. Bilinmeyen değer koyu sayılır.
- Düğme: sayfanın alt köşesinde sabit, küçük, yuvarlak (☾ / ☀ / ◐); her tıklama dark → light → auto → dark. Arapça'da sol altta. Erişilebilir etiketi 12 dilde çevrili.
- Açık palet: metin ve vurgu renkleri her iki açık zemine karşı en az 4,5:1 kontrast (testle denetlenir).
- Yalnız görünüm: ağ isteği yok; iş mantığı, uçlar ve workflow'lar etkilenmez.

## Karardan sapmalar (bilinçli)
- Dosyalar `services/hud/styles` altında değil, mevcut statik dizinde (`apps/hud/assets`); ayrı `variables.css`, `theme-dark.css`, `main.css` oluşturulmadı.
- Değişken adları **yeniden adlandırılmadı** (`--bg-primary` vb. yerine mevcut adlar): 26 sayfada toplu ad değişikliği yüksek riskli ve getirisizdi.
- **Satır içi stiller kaldırılmadı ve sabit yazılmış renkler duruyor** (ör. beyaz-saydam dolgular, bazı gölgeler). Açık temada düğme ve form öğeleri için ortak bir düzeltme var; bunun dışındaki sabit renkler sayfa sayfa gözden geçirilmedi.
- Düğme başlıkta ikon olarak değil, sabit konumlu olarak eklendi (sayfaların ortak bir başlık bileşeni yok).

## Temaya bağlı olmayan sayfalar
- Ana HUD (`/`): kendi geniş stil setine sahip; açık tema **uygulanmadı**. Ana HUD koyu kalır; tepsiden açılan alt sayfalar saklanan tercihe göre açık görünebilir.
- `/approvals`, `/login`, uzak mobil sayfa (`m.html`).

## Doğrulama
- `tests/hud-theme.test.js` (4 test): tercih çözümü, yalnız-görünüm denetimi, kontrast, 26 sayfanın bağlantısı.
- Canlı HUD (yalnız GET; tıklama yalnız tema düğmesine): 23 sayfa × açık ve koyu = 46 denetim (zemin/metin parlaklığı, düğme, sayfa hatası yok); düğme döngüsü ve kalıcılık en/tr/ar × 375/720/1280/1440: 12/12.
- Üç sayfa kendi adresleri tahmin edilemediği için canlıda denetlenmedi (`insights`, `revenue-launch`, `skill-factory` dosyaları). **Açık temanın her sayfadaki görsel kalitesi gözle incelenmedi**; yalnız hesaplanan zemin ve metin renkleri ölçüldü.

## Geri alma
`mergen.hud.theme` tercihini `dark` yapmak görünümü eski haline getirir. Kod: ilgili commit'in `git revert`'i.
