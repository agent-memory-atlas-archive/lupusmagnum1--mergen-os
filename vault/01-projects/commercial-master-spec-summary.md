# Commercial Master Spec (v2.0.0) - Integration Notes

Bu dosya, Mergen OS'in ticari bir SaaS ürününe dönüşmesi için gerekli ana manifestodur.

## 1. Mimari ve Ajan Sistemi (Agent Forge)
- Sistem tek bir monolitik ajan yerine "Geçici ve Dar Yetkili Uzman Ajanlar" (Research, Desktop, Coder, Content Studio) kuracak.
- Eylemler plan, kanıt, log ve rollback (geri alma) prensibiyle çalışacak.

## 2. İnsan Durum Motoru (Human State Engine)
- Kullanıcının enerji, odak ve hata riskine göre arayüz tepki verecek (Focus, Night, Recovery, Protection modları).
- Tıbbi iddia yok; tamamen iş yükü bazlı öneri.

## 3. Ticari Paketleme ve Fiyatlandırma
- **Free/Local:** BYO-Key (Kullanıcı kendi API anahtarını girer), Ollama kullanımı.
- **Pro:** Yönetilen AI kredisi, Tarayıcı/Masaüstü ajanı, Agent CI/CD.
- **Business/Enterprise:** Workspace, ekip yönetimi, merkezi politika, özel modüller (Sales Ops, Finance Ops).
- Değer birimleri: Agent Run, Render Minute, Document Page.

## 4. Güvenlik ve Uyumluluk
- Risk katmanları (Low, Medium, High, Critical). Canlı trade veya production deploy için çift onay zorunlu.
- Prompt injection savunması ve Kill Switch mekanizmaları.
