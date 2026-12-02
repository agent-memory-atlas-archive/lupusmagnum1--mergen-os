---
title: Veritabanını yedekten geri yükleme
risk: write
requiresApproval: true
---
Amaç: `data/mergen.db` dosyasını doğrulanmış bir yedekten geri yüklemek.

1. HUD > Güvenlik > Yedekler bölümünde hedef yedeği seçip **Doğrula** düğmesine basın (hash eşleşmeli).
2. Mergen'i kendi terminalinde Ctrl+C ile durdurun. DB açıkken kopyalama yapılmaz.
3. Mevcut DB'nin de yedeğini alın: `node scripts/db-backup.js pre-restore`
4. Yedekteki `mergen.snapshot.db` dosyasını `data/mergen.db` olarak **kopyalayın** (taşımayın). Eski `mergen.db-wal` ve `mergen.db-shm` dosyalarını silmek yerine bir klasöre taşıyın.
5. Mergen'i test modunda başlatıp verileri kontrol edin, sonra normal modda başlatın.

Geri alma: 3. adımda alınan yedeği aynı yolla geri yükleyin.
