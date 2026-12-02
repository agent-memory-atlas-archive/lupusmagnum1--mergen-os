# Uygulama güncelleme — kısa tasarım ve karar (aşama 2, madde 2)

> 2026-10-17. Kişisel veri, anahtar veya alan adı içermez. **Karar verildi (kullanıcı, 2026-10-17): A.** İlk sürüm "dosyadan güncelle" (ağ yok); yayın kanalı (web sitesi / GitHub Releases) aşama 6'da aynı paket biçimiyle eklenir. Uygulandı: `5471795`.

## Bugün olan
- `services/operator/updates.js` (updates/1): yalnız **bileşen** (npm paketi) güncellemesi; yama/küçük sürüm otomatik, büyük sürüm onaylı; önce yedek, sonra tam test, başarısızsa geri dönüş.
- `services/self-dev.js` + `self-dev-boot.js`: Mergen'in kendi kodunu ayrı çalışma ağacında değiştirir; tam test, veritabanı yedeği, geri dönüş etiketi, açılışta otomatik geri dönüş. **Uygulama güncellemesi bu makineyi yeniden kullanmalı** (ikinci bir güncelleme/yedek sistemi kurulmaz).
- Depoda **uzak kaynak tanımlı değil** ve henüz yayımlanmış bir sürüm kanalı yok. Mergen'in "yeni sürüm var mı" diye bakabileceği bir yer yok.

## Seçenekler
| | Kaynak | Artı | Eksi |
|---|---|---|---|
| **A (öneri)** | Sürüm paketi: imzalı/özetli zip + `manifest.json` (sürüm, SHA-256, değişiklik notu). İlk aşamada kullanıcının indirdiği dosya ("dosyadan güncelle"); yayına geçince aynı biçim GitHub Releases'tan okunur | Ağ olmadan çalışır; doğrulanabilir; yayına geçince değişmez | Paketleme betiği gerekir |
| B | Git: `git fetch` + etiket | Basit | Uzak depo, kimlik ve git kurulu olması gerekir; son kullanıcıya uygun değil |
| C | Yalnız bildirim | En az iş | Kurulum elle; geri dönüş yok |

## A'nın akışı (onaylandığında)
1. Paket seçilir → manifest ve SHA-256 doğrulanır (uymazsa reddedilir; fail-closed).
2. **Onay kuyruğu** (K3 birebir onay): "Mergen x.y → x.z; değişiklik notu; yeniden başlatma gerekir".
3. `node scripts/db-backup.js` + geri dönüş etiketi; paket ayrı çalışma ağacına açılır; korunan dosyalar (`.env`, `vault/`, `data/`, `logs/`, `backups/`) **asla** üzerine yazılmaz.
4. Tam test paketi; geçmezse hiçbir şey değişmez.
5. Birleştirme → kullanıcıya "yeniden başlatın"; açılışta sağlık denetimi başarısızsa `self-dev-boot` otomatik geri döner.
6. Yeni npm bağımlılığı içeren paket ayrıca onay ister (CLAUDE.md §3).

## Karar (verildi 2026-10-17: A; önce "dosyadan güncelle", yayın kanalı aşama 6)
- Kaynak: **A** (önerilen) / B / C?
- A ise: ilk sürüm yalnız "dosyadan güncelle" ile mi başlasın (ağ yok), yoksa yayın kanalı (GitHub Releases) da şimdi mi tasarlansın? Not: depo herkese açılmadan Releases kullanılamaz.

## Uygulanan (app-update/1)
- **Geliştirici (siz):** bir kez `node scripts/release-keygen.js <depo dışı klasör>` → özel anahtar o klasörde, açık anahtar `config/release-pubkey.pem` (commit edilir). Her sürümde: `package.json` sürümünü artırıp commit → `node scripts/release-pack.js --key <özel anahtar> --notes "..."` → `data/updates/out/mergen-<sürüm>.mergenpkg`. Betik hiçbir yere yüklemez.
- **Kullanıcı:** paketi kendi Mergen klasöründe `data/updates/inbox/` altına koyar → Setup Center → **Mergen güncellemesi** → "Onaya gönder" → Onaylar ekranında onay → arka planda yedek + tam test → "yeniden başlatın".
- **Paket:** gzip JSON; manifest (sürüm, not, bağımlılık özeti, dosya başına SHA-256) Ed25519 ile imzalı. HEAD'deki izlenen dosyalar; korunan yerler girmez.
- **Reddedilenler:** imza yanlış / anahtar yok (fail-closed), dosya özeti uymuyor, güvensiz yol, eski ya da aynı sürüm, bağımlılık değişikliği (yeni paket ayrı karar).
- **Geri dönüş:** testler geçmezse hiçbir şey yazılmaz; kurulumdan sonra yeni sürüm açılışta 60 sn içinde sağlıklı işaretlenmezse sonraki açılışta eski dosyalar `backups/app-update/...` altından geri konur, yeni eklenen dosyalar silinmez (yedek klasörüne taşınır).
- **Sınırlar (v1):** eski sürümde olup yeni pakette olmayan dosyalar silinmez; testlerin bir kısmı git ister (son kullanıcı bilgisayarında git kurulu olmalı); ağdan "yeni sürüm var mı" denetimi yok (aşama 6).
