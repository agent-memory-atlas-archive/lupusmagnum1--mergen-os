# HUD klavye kısayolları

> Durum (2026-10-06): **canlıda** (statik dosya; yeniden başlatma gerekmez). Yalnız gezinme.

| Kısayol | Hedef |
|---|---|
| `g` sonra `c` | `/capabilities` |
| `g` sonra `a` | `/activation` |
| `g` sonra `o` | `/operations` |
| `g` sonra `p` | `/approvals` |
| `g` sonra `w` | `/workflow-cost` |
| `?` | Kısayol listesi (tekrar `?`, Esc veya dışına tıklama kapatır) |

- Kod: `apps/hud/assets/hud-keys.js`. Ağ isteği atmaz, form göndermez, onay vermez, araç çalıştırmaz.
- Devre dışı kaldığı durumlar: metin kutusu, sayı kutusu, seçim kutusu veya düzenlenebilir alan odaktayken; Ctrl/Alt/Meta basılıyken. `g` sonrası ikinci tuş için 1,5 sn.
- **Yüklü olduğu sayfalar:** ana HUD (`/`), `/capabilities`, `/activation` ve `/workflow-cost`. Diğer sayfalarda (Operasyonlar, Onaylar vb.) **yüklü değil**: o sayfalardan kısayolla çıkılamaz.
- Ana HUD'da bir sayfa tepsi üzerinden gömülü pencerede açıkken odak o penceredeyse ve sayfa kısayol betiğini yüklemiyorsa kısayol çalışmaz.
- `g v` (`/video-launch`) ve `g q` (`/video-quality`) 2026-10-17'de sayfalarla birlikte kaldırıldı.
- `?` tuşunun Türkçe ve diğer klavye düzenlerindeki davranışı ayrıca denenmedi (tarayıcının bildirdiği karakter kullanılır).
