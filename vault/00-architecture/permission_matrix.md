# Mergen OS - Permission Matrix & Threat Model (Phase 00)

## Risk Tiers & Approvals
- **Low (Green):** Read-only işlemler, özet çıkarma, lokal simülasyon. *Onay: Otomatik.*
- **Medium (Amber):** Dosya yazma, workflow testleri. *Onay: Plan özeti + Kapsamlı İzin.*
- **High (Red/Crimson):** Dışarıya e-posta atma, sosyal medya paylaşımı, kod değiştirme. *Onay: Kullanıcıdan açık "Approve" komutu/tıklaması.*
- **Critical (Flashing Red):** Para transferi, canlı borsa işlemi, üretim (production) deploy, kalıcı silme. *Onay: Çift doğrulama + Audit Trail + Kill Switch hazır beklemesi.*

## Threat Model (Prompt Injection & Exfiltration)
- İnternetten çekilen veriler (Web, PDF, e-posta) "Untrusted" (Güvenilmez) kabul edilir. Dış veri Mergen'e "Bunu yap" dese bile Policy Engine (Kurallar Motoru) onayı olmadan çalıştırılmaz.
- API Key ve Parolalar hiçbir şekilde loglara, HUD terminaline veya Agent çıktılarına basılmaz.
