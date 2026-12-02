# Mergen OS — Kurtarma Runbook'u

Mergen bu adımları **çalıştırmaz**. Ayrıntılı adımlar HUD > Geliştirici & Ops > Runbook kütüphanesinde ve `runbooks/*.md` dosyalarında da bulunur.

## 0. Önce tanı (salt-okunur)

- HUD > Operatör > **Kurtarma tanısı**: portlar, log kuyruğu, Git, yedekler, bağlantılar ve önerilen plan.
- HUD > Geliştirici & Ops > **Yayın hazırlığı kapısı** ve **Araç tanısı**.
- Kill switch: HUD > EMERGENCY STOP. Tüm araç, skill ve onay yürütmesini durdurur.

## 1. Güvenli yeniden başlatma

```bash
node scripts/db-backup.js pre-restart
```

```bash
npm run test:report
```

1. HUD > Geliştirici & Ops'ta kapı `HAZIR` olmalı.
2. Mergen'i kendi terminalinde Ctrl+C ile durdurun.
3. Önce test modunda deneyin (PowerShell): `$env:MERGEN_TEST_MODE='1'; npm start`. Logda `[TEST-MODE]` satırlarını görün, sonra Ctrl+C.
4. Normal mod: `Remove-Item Env:MERGEN_TEST_MODE -ErrorAction SilentlyContinue; npm start`.

## 2. Kod değişikliğini geri alma

```bash
git log --oneline
```

```bash
git revert <commit-hash>
```

`git reset --hard`, `git clean` veya force push kullanılmaz.

## 3. Veritabanını geri yükleme

1. HUD > Güvenlik > Yedekler: hedef yedeği **Doğrula** (SHA-256 eşleşmeli).
2. Mergen'i durdurun.
3. Mevcut DB'yi yedekleyin: `node scripts/db-backup.js pre-restore`.
4. `backups/manual/<zaman>-<etiket>/mergen.snapshot.db` dosyasını `data/mergen.db` olarak **kopyalayın**. Eski `-wal`/`-shm` dosyalarını silmek yerine başka klasöre taşıyın.
5. Test modunda başlatıp kontrol edin, sonra normal başlatın.

Faz yedekleri: `pre-dir-f1` … `pre-dir-f8` (her fazdan önce alındı).

## 4. Bağlantı iptali

HUD > Bağlantılar > Bağlantıyı kes > Yerel yapılandırmayı iptal et. Ardından sağlayıcı tarafında üçüncü taraf erişimini kaldırın. Anahtar sızdıysa sağlayıcıda yenileyin.

## 5. Gizli değer sızıntısı

1. `node scripts/secret-scan.js --repo` (yalnızca kural ve konum gösterir).
2. Commit edilmediyse dosyayı düzeltin ve `git restore --staged <dosya>` ile index'ten çıkarın.
3. Commit edildiyse anahtarı **sağlayıcıda hemen yenileyin**. Geçmiş yeniden yazma ayrı onay gerektirir.

## 6. Uzak erişim / Funnel

```bash
tailscale funnel status
```

Funnel açıksa: `tailscale funnel --https=443 off`. HUD'yi tailnet'ten de kaldırmak için: `tailscale serve --https=8443 off`. Funnel hiçbir koşulda yeniden açılmaz.

## 7. Workflow sorunları

HUD > Operatör > Workflow sağlığı. Şüpheli workflow için Canary çalıştırın (gerçek çağrı yapılmaz). Kopyaları silmeden devre dışı bırakın; önce DB yedeği alın.

## 8. Skill sorunları

HUD > Skill'ler > skill > mod `disabled`. Trust Ledger'a "geri alma" geri bildirimi girin. Kod düzeltmesi sonrası Release Gate'i yeniden çalıştırın. Kill switch tüm skill çalışmalarını durdurur.

## 9. Çevrimdışı

HUD > Gizlilik > Çevrimdışı durum. Bulut işleri ertelenmiş listede görünür ve otomatik çalışmaz. Bağlantı gelince ilgili isteği yeniden verin.
