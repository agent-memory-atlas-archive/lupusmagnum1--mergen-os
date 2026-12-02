# Devam notu (2026-10-23)

> Yeni oturumun açılış cümlesi:
> *"CLAUDE.md, docs/DEVAM-NOTU.md, docs/SESSION-HANDOFF.md ve docs/IMPLEMENTATION-STATUS.md'yi oku; önce `/api/self-test` işaretlerini oku, sonra DEVAM-NOTU başındaki SIRADAKİ listesine sırayla devam et; her madde ayrı commit."*
>
> Bu not kısa yoldur. Kararlar ve tuzaklar `docs/SESSION-HANDOFF.md` §1–§3'te; 2026-10-19'a kadarki devam notları `docs/arsiv/` içinde. Çelişki olursa kod ve git geçmişi üstündür.

## KALDIĞIMIZ YER (2026-10-23, on üçüncü oturum)

- **Dal:** `mergen/code-20261015-020111`.
- **Son 3 Günün Özeti (20–23 Ekim 2026):**
  Son 3 gün içerisindeki tüm kullanıcı ve sistem konuşmaları (818 mesaj) `son_3_gun_konusmalari.md` dosyasına tam metin olarak arşivlendi.
  
### Tamamlanan Kritik İyileştirmeler (20–23 Ekim):

1. **Model Yönlendirme (Model Policy) Düzeltmesi ve Çapalama:**
   - Basit ve rutin görevlerin harici/zayıf `openrouter/free` havuzuna gitmesi durduruldu; birincil Tier 1 modeli **Gemini 2.5 Flash** yapıldı (`services/core/model-policy.js`).
   - Sistem istemine (`services/core/agent.js`) gün adı (`Cuma`), tam Türkçe takvim tarihi ve `Denizli, Türkiye` konumu açıkça bağlandı; gün/şehir uydurmaları ve çeviri bozuklukları engellendi.
   - Veritabanındaki zamanı boş ve tekrarlayan `Hesap Makinesi Serbest Çalışma` görevi (ID 86) tamamen silindi.

2. **Açılış Karşılama Brifingi (Welcome Briefing):**
   - `services/operator/welcome-briefing.js` modülü açılışta Denizli hava durumunu, CRM takvimini, senkronize e-postaları ve günün planlı işlerini sözlü aktarır hale getirildi.
   - Veritabanından zamanlanmış iş çekilirken saati belirsiz (`daily_at IS NULL`) kayıtlar filtrelendi.

3. **HUD ve Mobil Tasarım Eşitlemesi (Siber Estetik):**
   - **Mobil Sohbet (`apps/hud/m.html`):** Mergen yanıtları ana HUD'daki imza kırmızı siber cam balonu (`linear-gradient(135deg, rgba(255, 48, 86, 0.14), rgba(20, 22, 30, 0.85))`) ile eşitlendi. `MERGEN` (kırmızı neon) ve `SEN` (cyan neon) başlıkları eklendi.
   - **Ana HUD Orb Logosu (`apps/hud/index.html`):** Aşırı parlayan beyaz tepe ışıma kaldırıldı; nefes alma genliği (`scale 0.98 ↔ 1.02`) ve parıltı yarı yarıya düşürülerek yumuşatıldı.
   - **Longform Sayfası:** Düğme renkleri ve parlaklık ana HUD amber/kırmızı diline uyumlu hale getirildi.

4. **Dikte Modu — Aktif Belgeye / Not Defterine Doğrudan Yazma:**
   - `services/operator/dictate.js` ve `sidecars/desk_ctl.py` (`type_active`): Konuşulan metni `stt-corrections` ile temizleyip (dolgu sesleri ve konuşma içi düzeltmeleri ayıklayarak) Windows 64-bit Unicode panosu üzerinden imlecin bulunduğu aktif pencereye (`Ctrl+V`) anında yazma yeteneği kuruldu.
   - `dictate_type_active` aracı Hex (Operator) kadrosuna eklendi; `POST /api/operator/dictate-type` HTTP ucu açıldı.

5. **Canlı E-posta ve Takvim Otomasyonu (Taslak & Çakışma Radarı):**
   - `services/operator/inbox-calendar-automator.js`:
     - `inbox_triage_auto`: Gelen kutusundaki okunmamış e-postaları tarar, Gemini 2.5 Flash ile yanıt taslağı oluşturur ve `approvals` tablosuna tek tıkla onaylama/gönderme kartı bırakır.
     - `calendar_conflict_check`: Takvim ve CRM etkinliklerini tarayarak saat çakışmalarını önceden tespit eder ve sesli/görsel rapor sunar.
   - Iris (Mail & Calendar) kadrosuna bağlandı.

6. **Proaktif Ajan İşbirliği & Kendi Kendine Görev Denetimi (Lens / Verifier):**
   - `services/crew-lens.js`:
     - Uzman ajanların görevlerini bağımsız denetler; kanıtsız başarı iddialarını yakalar, 0–100 puanlama ve onay mührü (`🔍 [Lens · Verifier] ✅ Doğrulandı`) basar.
     - Proaktif işbirliği zincirlerini (Atlas araştırır ➔ Nova kurgular ➔ Echo paylaşır) otomatik olarak sezip önerir.
   - `services/crew.js` `delegate` akışına bağlandı.

---

## SIRADAKİ

1. **Video Hattı Uçtan Uca Testi:** Dışarıdan sağlanan kaynaklarla (8 resim + ses) dikey video kurgu hattının uçtan uca çalıştırılması.
2. **Kurgu Hattı / Dahili Oynatıcı UI:** Video Studio arayüzünde timeline (kurgu şeridi) ve dahili oynatıcı penceresinin görselleştirilmesi.
3. **Çentik Otomatik Gizleme (Autohide):** Farenin yaklaşmadığı durumlarda çentiğin ince bir çizgiye küçülmesi/gizlenmesi.
4. **PC Başlangıç Kilidi (Single Instance):** Windows açılışında çifte Mergen sürecinin çalışmasını engelleyen mutex kilidinin kesinleştirilmesi.

---

## Durum

- **Sunucu:** Node.js çekirdeği `http://127.0.0.1:3000` portunda aktif.
- **Canlı model seçimi:** Gemini 2.5 Flash (Tier 1 Default) + Vertex Pro ($10 Kredi) + Gemini Paid (Tier 3) + OpenRouter Free (Fallback).
- **Konuşma arşivi:** `E:\MERGEN\son_3_gun_konusmalari.md`.
