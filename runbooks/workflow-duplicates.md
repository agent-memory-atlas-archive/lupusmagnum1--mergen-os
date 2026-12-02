---
title: Kopyalanan / sağlıksız workflow'ları düzeltme
risk: internal
requiresApproval: false
---
1. HUD > Operatör > Workflow sağlığı: "kopya", "ardışık hata" ve "gecikmiş" uyarılarını inceleyin.
2. Şüpheli workflow için **Canary** çalıştırın. Gerçek LLM veya araç çağrısı yapılmaz; hangi adımın engelleneceği ve hangisinin onay isteyeceği görünür.
3. Kopyaları **silmeden** devre dışı bırakın. DB'yi değiştirmeden önce yedek alın: `node scripts/db-backup.js pre-workflow-fix`
4. Kök neden: zamanlanmış bir workflow kendi içinden yeni workflow oluşturamaz (bu engel kodda var). Aynı adla ikinci etkin workflow da oluşturulmaz.

Geri alma: Devre dışı bırakılan id listesi yedek klasöründeki `disabled-workflow-ids.json` dosyasındaki SQL ile yeniden etkinleştirilebilir.
