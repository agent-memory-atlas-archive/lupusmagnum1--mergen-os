# Skill Factory Governance

> Durum (2026-10-05): taslak üretimi etkin (sandbox); **terfi yok.** Bu görevde taslak oluşturulmadı ve Skill Factory kodu değiştirilmedi.

| Yetenek | Durum | Koruma |
|---|---|---|
| Boşluk analizi, taslak isteği | Etkin | `skill_factory_draft` (write): onay kuyruğundan geçer |
| Taslak üretimi | Etkin | Yalnız `workspace/skill-drafts/<ad>/`; devre dışı taslak |
| Sandbox değerlendirme | Etkin | `worker_threads`; ağ, süreç, dosya sistemi dışı erişim reddedilir |
| Taslak kapısı (draft gate) | Etkin | Kanıt üretir |
| Üçüncü taraf skill kabulü | Yalnız meta veri + karantina | Kod indirilmez, çalıştırılmaz |
| Terfi (taslak → pasif/aktif) | **Yok** | Uygulanmadı |
| Kayıt etkinleştirme, araç/izin genişletme, workflow oluşturma | **Yok** | Uygulanmadı |
| Kendi kodunu değiştirme (`self_improve`, `self_merge`) | Her çalıştırma birebir insan onayı | `EXACT_APPROVAL_ONLY` (kalıcı izne açılmaz) |

## Kurallar
- Bir taslak kendi yetkisini genişletemez; istenen ama verilmeyen riskler taslakta ayrıca listelenir.
- Terfi ancak ayrı bir fazda: insan incelemesi + git commit + Release Gate + ayrı onay.
- 13 pasif skill çalışmaz; mod yükseltme skill başına onay ister.

## Not
- Haftalık "self-improvement" workflow'u duraklatılmadı (bu görevde hiçbir workflow duraklatılmaz). Test modu etkinken bu workflow'un `self_improve` çağrıları araç kapısında reddedilir.

## Güncelleme — 2026-10-05 18:45
- Durum `ACTIVE_SANDBOX_ONLY`; terfi `NOT_IMPLEMENTED`. Bu görevde taslak oluşturulmadı, Skill Factory kodu değişmedi.
