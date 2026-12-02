# Workflow maliyeti sayfası

> Durum (2026-10-06): kodda; **canlıda Mergen yeniden başlatılınca.** Salt-okunur.

- Adres: `/workflow-cost` (aynı "İçgörüler" sayfası `/video-quality` adresinden de açılır; sıra adrese göre değişir).
- Veri: `GET /api/workflow-cost/range?range=7|14` → workflow başına çalıştırma, hata, LLM çağrısı, token, tahmini maliyet, toplam ve ortalama süre.
- Sıralama (tarayıcıda): maliyet (varsayılan), süre, çalıştırma sayısı. Aralık: 7 veya 14 gün.
- Düğme, form veya otomatik yenileme yok; ilk yükleme yalnız GET.
- **Yok:** "workflow tipi" filtresi — yalnız zamanlanmış workflow'lar ölçülür; isteğe bağlı çalıştırmalar atfedilmez.
- Ölçüm ancak atıf kodunun yüklendiği 2026-10-06 15:49 yeniden başlatmasından sonraki çalıştırmaları kapsar; maliyet tahmindir (`docs/WORKFLOW-COST-ATTRIBUTION.md`).
- Dar ekranda tablo, kartının içinde yatay kaydırılır; sayfa taşmaz.

## Güncelleme — 2026-10-06 (2)
- Tablonun üstüne çubuk grafik eklendi: `docs/HUD-WORKFLOW-COST-CHART.md`. Sayfada klavye kısayolları yüklü.
