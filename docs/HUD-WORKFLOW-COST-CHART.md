# Workflow maliyeti çubuk grafiği

> Durum (2026-10-06): kodda; **canlıda Mergen yeniden başlatılınca** (`/workflow-cost` route'u henüz yüklü değil).

- Yer: `/workflow-cost`, tablonun üstünde. Kod sayfanın içinde (`apps/hud/insights.html`, `chart()`); kütüphane yok, satır içi SVG.
- Dikey çubuklar: tahmini maliyete göre ilk 8 workflow; çubuk altında workflow numarası, üstünde maliyet. Genişlik kapsayıcıya uyar.
- İpucu (üzerine gelince): workflow adı, maliyet, LLM çağrısı sayısı, toplam süre. Metin kaçışlıdır.
- Veri: sayfanın zaten okuduğu `GET /api/workflow-cost/range` (seçili 7 veya 14 gün); ek istek yok.
- **Veri yoksa veya tüm maliyetler 0 ise grafik çizilmez**; örnek değer gösterilmez. Maliyet tahmindir.
- Doğrulama: izole sunucuda, sayfanın çizim işlevine tarayıcı belleğinde örnek satırlar verilerek (12/12). Gerçek veriyle canlıda görülmedi.
