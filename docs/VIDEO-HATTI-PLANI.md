# Video hattı: fikirden Galeri'ye ve yayına tek, anlaşılır yol — plan

> 2026-10-17. Kullanıcının sözü: "Galeri işine kadar video hattını daha düzgün hale getirmemiz gerek, çok can sıkıcı oldu; Mergen'in en temel işlerinden biri bu. Mesela content pipeline 'waiting approval' var ama nereden approve edeceğim belli değil. Güzelce planla, sonra ana pencerede işi gerçekten bitirelim."
> Dondurma kapsamı: **hata düzeltmesi + UI/UX** (yeni özellik değil). Kişisel veri yok.
> **Durum (2026-10-17, ana oturum): P1–P7 uygulandı** — `dca3219` P1 tek render yolu · `48e2eb1` P2 `pipeline-state` · `1bdd46d` P3+P5 panel, tek eylem, toplu onaya sun/arşivle, ana kartta sayı · P4 onay kartında başlık · `eb86a1c` P6 model kuralı (talimat 9485). Bilinçli eksik: Video Studio galeri katmanı (`hud-vnext.js`) yalnız dosyası olan videoları gösterir; onay bekleyenler Content Pipeline panelinde ve ana kartta. Onay kartında küçük resim yok (render öncesi dosya yok); başlık var.

## 1. Ölçülen durum (canlı DB yalnız okundu)
- İçerik durumları: `awaiting_approval` **36**, `ready` 24, `failed` 29, `archived` 14.
- Onay kuyruğunda bekleyen `video_studio_render` isteği: **0**. Yani "onay bekliyor" yazan 36 videonun hiçbiri için onaylanacak bir kayıt yok.
- Canlı deneme (16:57–17:17): "Mergen'i tanıtan shorts" → `studio_create` #104 `awaiting_approval`. "Onaya gönder" → model render aracını **çağırmadı**, "işlem başladı" dedi; sonra "zaten onay kuyruğunda" ve "render edildi" diye uydurdu. Kullanıcı onaylayacak yer bulamadı.
- Ayrıca: aynı saatlerde görülen "tümünü iptal / studio iptal #7,#8,#5 / video_edit k.wav" kayıtları **testlerden** canlı DB'ye yazılıyordu → düzeltildi (`bd40a7f`, koruma testi `tests/test-isolation.test.js`).

## 2. Bugünkü yüzeyler ve kopukluklar
| Yüzey | Ne gösteriyor | Eksik |
|---|---|---|
| Ana ekran **Video Studio** kartı (`index.html` `loadStudio`) | yalnız render ilerlemesi + son 3 video | onay bekleyen işi göstermiyor |
| **Content Pipeline** yan paneli (`showContent`) | başlık + ham etiket (`AWAITING_APPROVAL`), yalnız `ready`'de "Publish" (sohbete metin yollar) | "onay bekliyor" satırında düğme yok; etiket ham |
| **Video Studio katmanı** (`hud-vnext.js`, `VIDEO_STATUSES`) | ready/published/archived/rendering/qc_review | `awaiting_approval` ve `failed` hiç listelenmiyor |
| `/longform` | "Render'i onayla" | yalnız uzun video |
| `/backlog` | "Yeniden onaya sun", toplu | gizli bir sayfa; ana akışta yok |
| **Onaylar** | kuyruk kartı (`video_studio_render`, args `{id}`) | video başlığı/küçük resmi yok |
| `/gallery` | üretilen dosyalar | yayın/durum bağı yok |

**Kök nedenler**
- **K1** `studio_create` videoyu `awaiting_approval`'a alıyor ama **onay isteği bırakmıyor**; istek ayrı bir araç (`video_studio_render`) ister ve bu araç yalnız Nova'da. Ana model çağırmadan "gönderdim" diyebiliyor.
- **K2** Kalıcı izin verilmiş olsa bile render kendiliğinden başlamıyor (yine aynı ayrı araç çağrısı gerekiyor) → kullanıcının "otonom üretsin, yalnız yayın için sorsun" kararı fiilen işlemiyor.
- **K3** Arayüz içerik durumunu kuyruktaki kayıtla bağlamıyor: "onay bekliyor" yazıyor ama hangi onay, nerede, belli değil.
- **K4** Durum soruları araç çıktısından değil modelin tahmininden yanıtlanıyor ("render edildi" uydurması).
- **K5** 36 yetim `awaiting_approval` kaydı.

## 3. Hedef akış (tek doğru yol)
```
Fikir/istek → Senaryo + storyboard (studio_create)
   → Render onayı: kalıcı izin varsa OTOMATİK; yoksa Onaylar'da TEK kart (aynı video için ikinci kart yok)
   → Render (iş şeridinde ilerleme, /dur ulaşır) → kalite + köken kaydı
   → Hazır: Galeri'de izlenir
   → Yayın onayı (her video, birebir; kalıcı izne kapalı) → Yayınlandı (bağlantı)
```
Her durumda kullanıcıya **"şimdi ne bekleniyor + tek düğme"**:
| Durum | Etiket (TR / EN) | Tek eylem |
|---|---|---|
| render onayı bekliyor (kuyrukta #N var) | Render onayınızı bekliyor / Waiting for your render approval | **Onayla** · Reddet (kartın içinde) |
| onay isteği yok (yetim) | Onaya sunulmadı / Not submitted | **Onaya sun** |
| render sırada / sürüyor | Render ediliyor %x / Rendering | İptal |
| hazır, kanal bağlı değil | Hazır — kanal bağlı değil / Ready — no channel | İzle · Kanalı bağla (Setup) |
| hazır, kanal bağlı | Hazır / Ready | İzle · **Yayın onayı iste** |
| yayın onayı bekliyor | Yayın onayınızı bekliyor | Onayla · Reddet |
| yayınlandı | Yayınlandı | Bağlantı |
| hata | Hata: neden | Yeniden dene |

## 4. İş paketleri (ana oturumda, her biri ayrı commit, sırayla)
1. **P1 — Tek yol (arka uç, K1/K2):** `studio_create` (ve `longform_create`) bitince `studio-render.afterCreate(out, ctx)`: kill switch kapalı ve yerel render modu açıksa → kalıcı izin varsa (`standing-approvals.take`) doğrudan `run({approved:true, standing:true})`; yoksa aynı içerik için bekleyen istek yoksa `ctx.requestApproval('video_studio_render', {id, reason: başlık})`. Araç yanıtı: "Onaylar'da #N" ya da "kalıcı izinle render sırada". Mod kapalıysa yanıt bunu söyler. Bu iş bu oturumda araştırıldı: `agent.js` 292 kalıcı izin yolu, `crew.js` 121 `requestApproval` bağlamı.
2. **P2 — Durum bağı (K3/K4):** saf `services/video/pipeline-state.js` (yeni dosya; gerekçe: içerik durumu + kuyruk + kanal + iş şeridini tek "sonraki adım"a çeviren ortak fonksiyon; HUD ve araçlar aynı cevabı versin). `/api/content` ve `studio_status`/`content_list` çıktısına `stage`, `pendingApprovalId`, `next` alanları (`render-backlog.pendingMap` yeniden kullanılır).
3. **P3 — Arayüz (UI/UX):** Content Pipeline paneli ve Video Studio katmanı yukarıdaki tabloya göre: anlaşılır etiket, satırda tek eylem; Onayla/Reddet mevcut onay uçlarını kullanır (yeni onay yolu yok); `awaiting_approval` ve `failed` katmanda da görünür. Ana ekran Video Studio kartında "onayınızı bekleyen N video" satırı. Mevcut sınıflar ve belirteçler; yeni renk yok.
4. **P4 — Onay kartında video:** render/yayın onay kartında başlık (+ varsa küçük resim). İstek `reason`'ına başlık yazılır; kart küçük resmi `/api/video/:id/thumb`'dan.
5. **P5 — Yetim kayıtlar (K5):** P2'den sonra 36 kayıt "Onaya sunulmadı" görünür; panelde "Seçilenleri onaya sun / arşivle" (mevcut `render-backlog.bulk`). Veri silinmez, DB'de toplu düzeltme yapılmaz.
6. **P6 — Model kuralı (K4):** video durumu sorulursa araç çıktısındaki `next` aynen söylenir; "gönderdim/render edildi" ancak araç sonucu bunu söylüyorsa. Talimat bütçesi: ≤ 9500 karakter (şu an 9475) → mevcut satır yerine konur, ekleme yapılmaz.
7. **P7 — Testler + canlı deneme:** her paket testli; `YASIN-ACTIONS.md`'ye 5 adımlık deneme: istek → kart → onay → render → Galeri → yayın onayı.

## 5. Kapsam dışı
Yeni video özelliği, yeni kanal, otomatik yayın (yayın her zaman birebir onay), herkese açık yayın, görsel kimlik değişikliği.
