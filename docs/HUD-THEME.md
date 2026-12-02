# HUD teması: Dark / Light / System

> Durum (2026-10-09): kodda ve **canlıda** (statik dosyalar; yeniden başlatma gerekmez). Varsayılan **koyu**; koyu tema görsel olarak **değişmedi**. Açık tema ilk sürümdür: ana ekran ve iki alt sayfa tarayıcıda denendi, **her sayfa gözle incelenmedi** ve kullanıcı onayı bekliyor (`docs/YASIN-ACTIONS.md` 18. adım).
> Bu belge `MASTER-PLAN.md` §16 Adım 1'in sonucudur. Eski `HUD-THEME-SYSTEM.md` ve `HUD-THEME-REMOVAL.md` geri alınan önceki denemenin tarihsel kaydıdır.

## Nasıl kullanılır
Ana ekranda Daily Briefing kartındaki **Theme** satırı: Dark · Light · System. Seçim anında uygulanır, tarayıcıda saklanır ve tepsiden açılan bütün alt sayfalara yansır. "System" işletim sisteminin açık/koyu tercihini izler.

## Nasıl çalışır
| Parça | Görev |
|---|---|
| `scripts/hud-theme-tokens.js` | Ana HUD'daki sabit renkleri CSS değişkenlerine (belirteç) çevirir ve açık tema karşılıklarını üretir |
| `apps/hud/index.html` (stil bloğunun başı) | Koyu belirteç değerleri: her biri yerini aldığı rengin **kendisi** |
| `apps/hud/assets/hud-vnext.css` (sonu) | Açık belirteç değerleri (`html[data-theme="light"]`), koyu sahne kapsamı ve elle yazılmış birkaç ince ayar |
| `apps/hud/assets/hud-theme.js` | Tercihi okur, sayfa çizilmeden önce `<html data-theme="light">` özniteliğini ayarlar; yalnız görünüm |
| `apps/hud/assets/hud-theme.css` | Alt sayfaların ortak değişkenleri (`--bg --p --ln --tx --mu --cy --rd --gr --am`) için açık karşılıklar |

- **Koyu tema birebir korunur.** 555 sabit renk 96 belirtece çevrildi; betik, belirteçler yerine konunca stil metninin eskisiyle aynı çıktığını doğrulamadan hiçbir şey yazmaz. Koyu tema için öznitelik yoktur; sayfaların kendi stilleri koyu temadır.
- **Açık değerler kuralla üretilir:** yüzeyler açılır (koyu ne kadar koyuysa o kadar beyaz), metin koyulaşır, vurgular kontrast için koyulaşır; ton korunur. Marka renkleri elle seçildi: camgöbeği, kızıl, kehribar, yeşil ve mor beyaz zeminde en az 4,5:1 kontrast verir.
- **Koyu sahne:** çekirdek (`#orb`) ve radar (`#radar`) açık temada da koyu kalır; bu bölgelerde belirteçler koyu değerlerine döner. Mergen'in kimliğini taşıyan parça ve tuvalle çizilen renkler koyu zemin için tasarlandı.
- Temalı onay penceresi (`hud-dialog.js`) renklerini aynı değişkenlerden aldığı için iki temada da uyumludur.

## Yeni renk eklerken
Ana HUD stiline sabit renk (`#…` veya `rgba(…)`) yazarsanız test uyarır. Çalıştırın:
```bash
node scripts/hud-theme-tokens.js --apply
```
Betik yeni rengi belirtece çevirir ve açık karşılığını üretir. Açık değer uygun değilse betikteki `OVERRIDES` tablosuna yazılır; koyu değerler elle değiştirilmez.

## Alt sayfa belirteçleri (2026-10-30)
`scripts/hud-subpage-tokens.js` (`--check` / `--apply`): `hud-theme.css` yükleyen 45 alt sayfanın `<style>` blokları, HTML `style=""` öznitelikleri ve `hud-surface.css` içindeki sabit renkleri `--s-*` belirteçlerine çevirir (ilk geçişte 1497 renk, 98 belirteç). Ad renkten türetilir (marka renkleri `cyan`, `red`…; diğerleri `rol-hex`, ör. `surf-05070b`); koyu ve açık değerler `hud-theme.css` içindeki işaretli blokta. Koyu değer rengin kendisidir; betik geri çözülen metin eskisiyle aynı değilse yazmaz. Açık değerler ana betiğin kurallarıyla üretilir. Alt sayfaya yeni sabit renk yazılırsa `tests/hud-theme.test.js` uyarır: betiği `--apply` ile çalıştırın. `<script>` içindeki renkler (tuval, JS ile yazılan stiller) kapsam dışıdır.

## Bu sürümde olmayanlar
- **Alt sayfalar açık temada sayfa sayfa incelenmedi.** `approvals`, `timeline`, `m` açık temada denendi (2026-10-30); JS içinden yazılan renkler (ör. `m.html` sohbet balonu) açık temada soluk kalabilir.
- Betik içinde (JS ve tuval) yazılmış 81 renk dönüştürülmedi; çekirdek ve radar bu yüzden koyu sahnede tutuluyor. Arka plan parçacıkları açık temada soluk görünebilir.
- `/login` ve uzak mobil sayfa (`/m`) temayı yükler ama açık görünümleri denenmedi.
- 375 px taşması bu turda düzeltilmedi.
- Rakip arayüzlerin incelenmesi (plandaki ön koşul) yapılmadı; yerleşim değişmediği için bu adımı etkilemedi, Adım 2'den önce yapılacak.

## Doğrulama
- `tests/hud-theme.test.js` (4 test): sabit renk kalmadığı ve koyu eşdeğerlik, açık tema kontrastları ve koyu sahne, tema tercihi, 33 sayfanın bağlantısı.
- Renk sabitleyen eski testler belirteçleri koyu değerleriyle çözerek aynı beklentileri doğrular (`tests/helpers/hud-colors.js`).
- Canlı HUD (yalnız kendi tarayıcı sekmemde): koyu tema dönüşümden sonra aynı; Theme → Light ile ana ekran açık, çekirdek ve radar koyu sahnede; `/permissions` ve temalı pencere açık zeminde. Tam paket 574/574.

## Geri alma
Theme → Dark görünümü eski haline getirir. Kod için ilgili commit'in `git revert`'i (koyu tema belirteçli haliyle de aynı görünür; geri almak zorunlu değildir).
