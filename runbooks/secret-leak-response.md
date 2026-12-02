---
title: Gizli değer sızıntısına müdahale
risk: external
requiresApproval: true
---
1. HUD > Güvenlik > Gizli veri taraması: bulgunun kuralını ve dosya:satır bilgisini not edin. Değer gösterilmez.
2. Değer Git'e henüz commit edilmediyse: dosyayı düzeltin, `git restore --staged <dosya>` ile index'ten çıkarın ve `.gitignore`'u kontrol edin.
3. Commit edildiyse: anahtarı **sağlayıcıda hemen yenileyin (rotate)**. Git geçmişini yeniden yazmak geri döndürülemez bir işlemdir ve ayrı onay ister.
4. Yeni anahtarı yalnızca HUD > Kurulum üzerinden, onay penceresiyle şifreli kasaya kaydedin. `.env` dosyasına düz metin olarak yazmayın.
5. Kanıt paketi oluşturun: HUD > Güvenlik > Kanıt paketleri.

Not: Remote tanımlı değilse sızıntı yereldir, ama anahtarı yine de yenileyin.
