# Video kalite panosu

> **EMEKLİ (2026-10-17):** eski kısa video deneme hattı (canary) kullanıcı kararıyla kaldırıldı; bu belge tarihseldir. Kod, araç (`video_canary_render`), HUD sayfaları (`/video-launch`, `/video-quality`) ve testler silindi. Videolar yalnız Studio / uzun video hattıyla ve seçili Supertonic sesiyle üretilir (`docs/STUDIO-RENDER.md`, `docs/CANARY-KALDIRMA-PLANI.md`). `data/videos/_canary` kullanıcı verisi olarak duruyor.

> Durum (2026-10-06): kodda; **canlıda Mergen yeniden başlatılınca.** Salt-okunur.

- Adres: `/video-quality`. Veri: `GET /api/video-quality` (`services/video-quality.js`).
- Kaynak: yalnız onaylı yerel canary çıktılarının köken kayıtları (`_canary/<iş>/out/provenance.json`). Dosya ölçülmez, süreç başlatılmaz.
- Satır: iş kimliği, tür (canary), kalite kapısı (geçti/başarısız), süre, boyut, dil, dosya özetinin ilk 16 hanesi, oluşturulma zamanı. İstatistik: toplam, geçme oranı, ortalama süre ve boyut.
- Filtre (tarayıcıda): durum (tümü / geçti / başarısız).
- Tam dosya yolu, senaryo metni veya altyazı gösterilmez.
- **Yok:** çözünürlük (köken kaydında tutulmuyor); tarih aralığı ve tür filtreleri; canary dışı (eski Studio) videolar — onların köken kaydı yok.
- Bugün listede tek kayıt var: ilk canary (51,17 sn, geçti).

## Güncelleme — 2026-10-06 (2): istatistik kartları
- Dört özet kartı (toplam video, geçme oranı, ortalama süre, ortalama boyut) sayfanın ilk sürümünde zaten vardı; bu görevde değişmedi. Izgara genişliğe göre kendiliğinden 4 / 2 / 1 sütuna iner.
- Eklenmeyenler: kart ikonları ve eğilim göstergesi (zaman serisi verisi yok).
