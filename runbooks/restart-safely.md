---
title: Mergen'i güvenli yeniden başlatma
risk: write
requiresApproval: true
---
Amaç: Yeni kodu devreye almak için Mergen'i veri kaybı olmadan yeniden başlatmak.

1. Doğrulanmış DB yedeği alın: `node scripts/db-backup.js pre-restart`
2. Testleri çalıştırın ve raporu yazın: `npm run test:report`
3. HUD > Geliştirici > Yayın hazırlığı kapısının "ready" olduğunu kontrol edin.
4. Çalışan Mergen'i **kendi terminalinde** Ctrl+C ile durdurun (kontrollü kapanış).
5. Önce test modunda deneyin: `$env:MERGEN_TEST_MODE='1'; npm start`. Logda `[TEST-MODE]` satırlarını görün, sonra Ctrl+C.
6. Normal modda başlatın: `Remove-Item Env:MERGEN_TEST_MODE -ErrorAction SilentlyContinue; npm start`

Geri alma: Sorun çıkarsa durdurun, `git revert <commit>` ile son değişikliği geri alın ve yeniden başlatın. Gerekirse DB'yi `restore-db-from-backup` runbook'u ile geri yükleyin.
