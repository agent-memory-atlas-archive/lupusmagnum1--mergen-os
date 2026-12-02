# Mergen OS — Video Türleri ve Görsel Sahne Mimarisi
Belge No: `docs/VIDEO-TYPES.md`  
Tarih: 2026-11-09  
Kapsam: V0 Envanter & Eşleme Tablosu, 6 Yeni Video Türü Şemaları, Güvenlik ve Kum Havuzu Spesifikasyonu

---

## 1. V0 Envanteri — Mevcut 15 Bileşen

Aşağıdaki 15 bileşen Mergen OS video üretim hattının mevcut altyapısını oluşturur. Requirement R1 uyarınca, yeni video türleri sıfırdan yazılmayıp doğrudan bu bileşenlerin üzerine genişletilmektedir.

### Bileşen 1: studio/studio.py
- Konum: E:\MERGEN\mergen-os\studio\studio.py (2149 satır)
- Sorumluluk: Dikey (9:16) video oluşturma, seslendirme, kelime zamanlı altyazı, geçişler, kart ve grafik çizimi, MP4 kodlama.
- Mevcut Çiziciler: draw_card (title, stat, list, headline, diagram, logo, fng, hook), draw_chart (Binance klines), DemoBG (Playwright tarayıcı kaydı), ScreenBG (cihaz mock-up kaydırma), BrandBG (kanal renkli parçacıklar), chunk_words, calculate_spring_bounce.
- Girdi: job.json (scenes, channel, voice, audio, music)
- Çıktı: out.mp4, thumb.jpg, subtitles.srt, timeline.json, layout.json

### Bileşen 2: services/video/visual-planner.js
- Konum: E:\MERGEN\mergen-os\services\video\visual-planner.js (155 satır)
- Sorumluluk: Storyboard için deterministik görsel kaynak karar motoru (auto kipi). Kart, stok ve üretilmiş görsel dengesi ve süre bütçesi hesabı.
- Girdi: Storyboard JSON, caps ({ stock, image, video }), opts
- Çıktı: Planlanmış storyboard (visuals='auto', estimated_image_minutes, visual_plan)

### Bileşen 3: services/video/generated-visuals.js
- Konum: E:\MERGEN\mergen-os\services\video\generated-visuals.js (61 satır)
- Sorumluluk: Görsel kiplerinin (auto, stock, generated, mixed) storyboard'a uygulanması ve dil modeli senaryo istemleri (PROMPT_NOTE).
- Girdi: Storyboard JSON, mode
- Çıktı: Dönüştürülmüş storyboard, summary

### Bileşen 4: services/longform-pipeline.js
- Konum: E:\MERGEN\mergen-os\services\longform-pipeline.js (233 satır)
- Sorumluluk: Yatay YouTube video üretim hattı durum makinesi (research -> sources -> outline -> script -> approval -> render -> qc -> metadata -> done) ve provenance.json takibi.
- Girdi: pipeline_jobs kaydı, kullanıcı URL'leri
- Çıktı: content tablosu kaydı, onaylı render başlatma, provenance.json

### Bileşen 5: services/longform.js
- Konum: E:\MERGEN\mergen-os\services\longform.js (337 satır)
- Sorumluluk: Uzun video senaryo ve bölüm planlayıcısı; 16:9 yatay görsel türleri istem şablonu (VIS).
- Girdi: Başlık, niş, süre, özel görsel/ses ekleri
- Çıktı: Çok bölümlü storyboard JSON

### Bileşen 6: studio/longform.py
- Konum: E:\MERGEN\mergen-os\studio\longform.py (601 satır)
- Sorumluluk: Düşük bellekli (<= 4GB RAM) 1920x1080 yatay YouTube video parçalı render motoru.
- Girdi: job.json (chapters, scenes, channel, voice)
- Çıktı: MP4 video, thumb.jpg, subtitles.srt, media_manifest.json

### Bileşen 7: services/video/studio-render.js
- Konum: E:\MERGEN\mergen-os\services\video\studio-render.js (156 satır)
- Sorumluluk: Studio ve uzun video yerel render yetkilendirmesi, günlük tavan, kill switch, gizli değer ve iddia kontrolü.
- Girdi: contentId, yetki türü (approval | standing | hud)
- Çıktı: Tek seferlik bilet üretimi, studio.enqueue çağrısı

### Bileşen 8: services/video/render-ticket.js (render-ticket.js)
- Konum: E:\MERGEN\mergen-os\services\video\render-ticket.js (55 satır)
- Sorumluluk: (contentId, storyboardHash) çiftine bağlı tek kullanımlık, süreli, bellek içi bilet yönetimi.
- Girdi: contentId, storyboard
- Çıktı: issue/redeem, render-ticket.json işaretçi dosyası

### Bileşen 9: studio/render_ticket.py
- Konum: E:\MERGEN\mergen-os\studio\render_ticket.py (48 satır)
- Sorumluluk: Python tarafında HMAC/SHA-256 bilet, işaretçi ve job.json doğrulaması (ağsız, standart kütüphane).
- Girdi: job_path, out_dir, MERGEN_RENDER_TICKET ortam değişkeni
- Çıktı: Boolean (True: yetkili / False: engelli)

### Bileşen 10: services/core/render-guard.js
- Konum: E:\MERGEN\mergen-os\services\core\render-guard.js (141 satır)
- Sorumluluk: Yeniden başlatma öncesi süren render, ffmpeg veya python süreçlerini denetleyerek kesintiyi engeller.
- Girdi: jobs, db, sistem süreç listesi
- Çıktı: { active: bool, reason, item }

### Bileşen 11: services/core/jobs.js
- Konum: E:\MERGEN\mergen-os\services\core\jobs.js (136 satır)
- Sorumluluk: Ağır araçların (HEAVY) sohbeti kilitlemeden arka planda çalıştırılması, GPU kuyruk serileştirmesi.
- Girdi: tool, args, channel
- Çıktı: { id, state, promise }

### Bileşen 12: studio/subtitle_tool.py
- Konum: E:\MERGEN\mergen-os\studio\subtitle_tool.py (65 satır)
- Sorumluluk: faster-whisper ile çevrimdışı kelime zamanlamalı altyazı ve transkripsiyon çıkarma.
- Girdi: Ses dosyası, hedef srt / '-', dil
- Çıktı: [(word, start, end)] satırları veya srt dosyası

### Bileşen 13: services/operator/ui-act.js
- Konum: E:\MERGEN\mergen-os\services\operator\ui-act.js (257 satır)
- Sorumluluk: Windows UI Automation tıklama/yazma eylemleri, K0 serbest uygulama denetimi (EVERYDAY_PROCS), oturum izni, tehlikeli sözcük ve parola filtresi.
- Girdi: ui_click / ui_type / ui_session_start parametreleri
- Çıktı: Eylem sonucu, denetim kaydı

### Bileşen 14: sidecars/ui_read.py
- Konum: E:\MERGEN\mergen-os\sidecars\ui_read.py (212 satır)
- Sorumluluk: Windows pencereleri ve UI Automation ağacını okuma, parola pencerelerini (PRIVATE_PROCS) ve parola alanlarını maskeleme, pencere koordinatları.
- Girdi: JSON istek (windows | tree | focus)
- Çıktı: Pencere ve öğe hiyerarşisi, rect koordinatları, gizlilik durumu

### Bileşen 15: services/operator/screen-tutor.js
- Konum: E:\MERGEN\mergen-os\services\operator\screen-tutor.js (58 satır)
- Sorumluluk: Program öğretici; UI öğelerinin koordinatlarını hesaplar ve Nixy çentiğine yarı saydam çerçeve/ok/etiket çizim olayı (tutor:point) yayar.
- Girdi: target, say, window
- Çıktı: { pointed, label, seconds, shownOnScreen }

---

## 2. Kesin Mimari Eşleme Tablosu

| Video Türü | `visual.type` / Araç Adı | İnşa Edildiği Mevcut Bileşenler | Yapılacak Genişletme ve Entegrasyon Mekaniği | Çıktı Formatı ve Güvenlik Sınırları |
|---|---|---|---|---|
| **V1 — Kinetik Yazı** | `visual.type = "kinetic"` | `studio/studio.py` (`draw_card`, `calculate_spring_bounce`, `BrandBG`), `studio/subtitle_tool.py` (`align_words`) | `studio.py` render döngüsüne yeni `kinetic` çizicisi eklenir. `align_words` zamanlamalarıyla kelimeler yaylanarak girer (`calculate_spring_bounce`), vurgu sözcüğü `ch["accent"]` renginde büyür. Alt altyazı (`draw_subs`) bu sahnede kapatılır. | 9:16 ve 16:9; marka yazı tipi (`Montserrat.ttf`); ağ yok. |
| **V2 — Hareketli Bilgi Grafiği** | `visual.type = "chart"`, `visual.type = "stat"` | `studio/studio.py` (`draw_chart`, `draw_card`), `services/video/visual-planner.js` | `draw_chart` Binance bağımlılığından kurtarılır; storyboard'dan gelen yerel `kind: bar\|line\|pie`, `series`, `labels` verisiyle çizilir (büyüyen çubuk, soldan sağa çizgi, açılan dilim). `stat` için rakam sayacı genişletilir (ondalık, para birimi, yüzde). Planner sayı içeren metinlerde bu türü seçer. | Ağdan veri çekilmez; harita yok; salt yerel storyboard verisi. |
| **V3 — Şema Anlatımı** | `visual.type = "diagram"` | `studio/studio.py` (`draw_card["diagram"]`), `studio/longform.py`, `services/longform.js` | Mevcut `diagram` kutu yapısı `nodes` (`id`, `label`), `edges` (`from`, `to`, `label`) ve `steps` yapısıyla zenginleştirilir. Anlatım zamanına göre kutular belirir, oklar uzar. En çok 12 düğüm katmanlı otomatik yerleşim. | Katmanlı düğüm/ok grafiği; 12 düğüm sınırı; yerel Pillow vektör çizimi. |
| **V4 — Kodla Çizilen Animasyon** | `visual.type = "code_anim"` | `services/core/llm.js`, `studio/studio.py` (`DemoBG`), Playwright Chromium, `services/video/studio-render.js` | Dil modeli sahne için tek dosyalık HTML/SVG animasyonu üretir. Storyboard'a yazılır. `studio.py` Playwright headless Chromium ile ağ kapalı açar, `document.getAnimations()` ile `currentTime` kare kare ilerleterek deterministik yakalar. Hatalı/reddedilen kod karta düşer. | `page.route('**/*', abort)`; dış URL, fetch, ws, import, iframe, script src yasak; <= 60 KB limit; eval/exec yasak; render durmaz (karta düşer). |
| **V5 — Podcast Ses Kartı** | `audiogram_make` (araç), `visual.type = "audiogram"` | `studio/subtitle_tool.py` (`chunk_words`, faster-whisper), `studio/studio.py` (ffmpeg, Pillow), `services/core/jobs.js` (`HEAVY`), `services/core/tools.js` | Kullanıcı ses dosyasından ses dalgası (numpy/ffmpeg `showwaves`), konuşmacı adı, kayan sözcük zamanlı altyazı ve isteğe bağlı kapak görseliyle yerel MP4 video üretimi. Ayrı bir araç olarak `services/core/tools.js`'e eklenir, `jobs.js` `HEAVY` listesine alınır. | Risk: `internal` (yerel yazma); çıktı `workspace/`; dışa yükleme/paylaşım yok. |
| **V6 — Ekran Kaydı Öğreticisi** | `screen_tutorial_make` / `visual.type = "screen_tutorial"` | `studio/studio.py` (`DemoBG`), `services/operator/ui-act.js`, `sidecars/ui_read.py`, `services/operator/screen-tutor.js`, ffmpeg `gdigrab` | **Web:** `DemoBG` adım adım anlatım, imleç gezinmesi, `screen-tutor` kutularıyla vurgu çerçevesi ve adım başlığıyla geliştirilir. **Masaüstü:** ffmpeg `gdigrab title=` ile seçilen tek pencere kaydedilir; adımlar `ui-act` K0 ile yürütülür. Kayıt öncesi risk `write` onay kartı. Parola alanında otomatik durma. | Tek pencere kaydı; tam masaüstü yasak; parola/kasa alanında auto-stop; birebir onay kartı (risk `write`); K0 allowlist. |

---

## 3. Altı Yeni Video Türü Şemaları ve Parametre Tanımları

Storyboard JSON içinde her sahnenin `visual` alanı, sahnenin nasıl çizileceğini belirler. Aşağıdaki tanımlar her sahne türü için zorunlu ve isteğe bağlı alanları belirtir.

### 3.1 Kinetik Yazı (`kinetic`)
Seslendirmeyle eşzamanlı sözcük sözcük hareket eden büyük ekran yazısı. Vurgu sözcükleri marka vurgu renginde (`ch["accent"]`) ve yaylanarak (`calculate_spring_bounce`) büyür.

```json
{
  "type": "kinetic",
  "text": "Yapay zeka iş yapış biçimimizi tamamen değiştiriyor.",
  "highlight": ["tamamen", "değiştiriyor"],
  "layout": "center"
}
```

- `type`: `"kinetic"` (Zorunlu, string)
- `text`: Ekranda gösterilecek metin (Zorunlu, string, 1–120 karakter)
- `highlight`: Vurgulanacak anahtar sözcük veya sözcükler (İsteğe bağlı, `string` veya `string[]`)
- `layout`: Metin hizalama konumu (İsteğe bağlı, `"center"` | `"top"` | `"bottom"`, varsayılan: `"center"`)
- **Altyazı Kuralı**: Kinetik yazı sahnelerinde alt altyazı (`draw_subs` / `sc_subs`) otomatik olarak kapatılır (`nosubs: true`). Böylece ekranda iki ayrı metin katmanı çakışmaz.
- **Tipografi**: Marka yazı tipi (`studio/fonts/Montserrat.ttf`), değişken ağırlıklar (Bold, ExtraBold, Black).

### 3.2 Hareketli Bilgi Grafiği (`chart`)
Storyboard içinden gelen yerel verilerle çizilen çubuk (bar), çizgi (line) ve pasta/dilim (pie) grafikleri. Veri kesinlikle yereldir, ağdan çekilmez.

```json
{
  "type": "chart",
  "kind": "bar",
  "series": [42, 68, 85, 94],
  "labels": ["Q1", "Q2", "Q3", "Q4"],
  "unit": "%",
  "title": "Yıllık Verimlilik Artışı"
}
```

- `type`: `"chart"` (Zorunlu, string)
- `kind`: Grafik türü (Zorunlu, `"bar"` | `"line"` | `"pie"`)
- `series`: Sayısal veri dizisi (Zorunlu, `number[]` veya `{"label": string, "value": number}[]`, 2 ile 12 eleman arası)
- `labels`: Kategori etiketleri (İsteğe bağlı, `string[]`, belirtilirse series uzunluğuyla eşleşmelidir)
- `unit`: Birim simgesi veya eki (İsteğe bağlı, string, örn: `"%"`, `"₺"`, `"$"`)
- `title`: Grafik başlığı (İsteğe bağlı, string, en çok 60 karakter)
- **Animasyon Mekaniği**:
  - `bar`: Çubuklar sıfırdan yukarı doğru `ease(t / dur)` ile uzar.
  - `line`: Soldan sağa çizgi çizilir, veri noktaları parlama ile belirir.
  - `pie`: Dilimler saat yönünde açısal olarak açılır (`sweep angle`).
- **Kısıtlamalar**: Harita çizimi desteklenmez (karo için ağ gerektiğinden). Ağdan veri çekilmez.

### 3.3 Animasyonlu Sayaç / İstatistik Kartı (`stat`)
0'dan hedef sayıya yumuşak bir eğriyle (`ease(t / 0.9)`) artan büyük rakam gösterimi.

```json
{
  "type": "stat",
  "big": "40%",
  "small": "iş gücünün etkileneceği oran",
  "start": 0,
  "target": 40,
  "format": "percent"
}
```

- `type`: `"stat"` (Zorunlu, string)
- `big`: Gösterilecek hedef metin/rakam (Zorunlu, string, örn: `"40%"`, `"$1.2M"`, `"₺500.000"`)
- `small`: Açıklama alt yazısı (Zorunlu, string, en çok 80 karakter)
- `start`: Başlangıç değeri (İsteğe bağlı, number, varsayılan: `0`)
- `target`: Hedef sayısal değer (İsteğe bağlı, number; belirtilmezse `big` içinden otomatik ayıklanır)
- `format`: Sayı biçimi (İsteğe bağlı, `"percent"` | `"currency"` | `"integer"` | `"decimal"`)

### 3.4 Şema Anlatımı (`diagram`)
Düğümler (nodes), bağlantı okları (edges) ve sırayla belirme adımlarından (steps) oluşan akış ve süreç görselleştirmesi.

```json
{
  "type": "diagram",
  "heading": "Otonom Görev Akışı",
  "nodes": [
    {"id": "input", "label": "Kullanıcı İstemi"},
    {"id": "plan", "label": "Güvenlik & Politika"},
    {"id": "exec", "label": "Otonom Yürütme"}
  ],
  "edges": [
    ["input", "plan", "doğrulama"],
    ["plan", "exec", "onay"]
  ],
  "steps": [
    ["input"],
    ["input", "plan"],
    ["input", "plan", "exec"]
  ]
}
```

- `type`: `"diagram"` (Zorunlu, string)
- `heading`: Şema başlığı (İsteğe bağlı, string, en çok 60 karakter)
- `nodes`: Düğüm listesi (Zorunlu, `(string | {"id": string, "label": string})[]`, 2 ile 12 düğüm arası)
- `edges`: Kenar bağlantıları (İsteğe bağlı, `[fromId, toId, label?][]`)
- `steps`: Anlatım süresince düğümlerin beliriş sırası (İsteğe bağlı, `string[][]`)
- **Kısıtlamalar**: En çok 12 düğüm (ekran güvenli alanını aşmamak ve okunabilirliği korumak için). Katmanlı yerleşim (yukarıdan aşağıya veya soldan sağa).

### 3.5 Kodla Çizilen Animasyon (`code_anim`)
Mergen'in seçili dil modeli tarafından üretilen tek dosyalık SVG/HTML animasyonu.

```json
{
  "type": "code_anim",
  "code": "<svg viewBox=\"0 0 1080 1920\" xmlns=\"http://www.w3.org/2000/svg\"><style>@keyframes pulse{0%{r:40px}50%{r:60px}100%{r:40px}}.ball{animation:pulse 2s infinite;fill:#28d9ec}</style><circle class=\"ball\" cx=\"540\" cy=\"960\" r=\"50\"/></svg>",
  "prompt": "merkezde nabız gibi atan neon daire ve veri dalgaları",
  "duration": 5.0,
  "aspect": "9:16"
}
```

- `type`: `"code_anim"` (Zorunlu, string)
- `code`: Çalıştırılacak tek dosyalık HTML/SVG kodu (Zorunlu, string, en fazla 60 KB / 61,440 bayt)
- `prompt`: Dil modeline kodu ürettiren orijinal istem (İsteğe bağlı, string)
- `duration`: Sahne süresi saniye cinsinden (İsteğe bağlı, number)
- `aspect`: En-boy oranı (İsteğe bağlı, `"9:16"` | `"16:9"`, varsayılan: `"9:16"`)
- **Güvenlik**: Aşağıda §4'te detaylandırılan Playwright çevrimdışı kum havuzu ve statik güvenlik denetimleri zorunludur.

### 3.5.1 `code_anim` Dil Modeli İstemi ve Şablonu (V4 / V-D Düzeltmesi)

Sahne animasyonu için `services/video/code-anim.js` üzerinden `services/core/llm.js` çağrılır (`gemini:gemini-2.5-flash`).

**Sistem İstemi (`CODE_ANIM_SYSTEM_PROMPT`):**
```
You are an expert SVG animation designer for Mergen OS video production.
Your task is to write clean, standalone, self-contained SVG animation code for a video scene.

STRICT CONSTRAINTS (VIOLATIONS WILL BE REJECTED):
1. NO EXTERNAL RESOURCES:
   - Do NOT include any external URLs (no http:, https:, ftp:, //).
   - Do NOT include xmlns attributes containing http: or https: (e.g. do NOT write xmlns="http://..."). Simply use <svg viewBox="...">.
   - Do NOT use <script src="...">, <link href="...">, <iframe>, <object>, <embed>.
   - Do NOT use @import, import, require(), fetch(), XMLHttpRequest, WebSocket, EventSource, sendBeacon.
   - Do NOT use eval(), Function(), setTimeout with string, or setInterval with string.
2. DETERMINISTIC TIMING:
   - Animations MUST use CSS @keyframes or SVG SMIL (<animate>, <animateTransform>).
   - The animation duration is {DURATION}s. The animation should loop smoothly or resolve cleanly within {DURATION}s.
3. CANVAS & PALETTE:
   - Aspect ratio: {ASPECT} ({WIDTH}x{HEIGHT}). Root element must be: <svg viewBox="0 0 {WIDTH} {HEIGHT}" width="100%" height="100%">
   - Use CSS variables for brand colors:
     --accent: {ACCENT} (cyan brand accent)
     --accent2: {ACCENT2} (rose/red brand accent)
     --bg: {BG} (deep dark background)
4. SIZE LIMIT:
   - Total code size must be under 60 KB (61,440 bytes).
5. OUTPUT FORMAT:
   - Return ONLY the executable SVG code element.
   - Do not include conversational text, notes, or markdown explanations.
```

**Örnek İskelet:**
```xml
<svg viewBox="0 0 1080 1920" width="100%" height="100%">
  <style>
    :root { --accent: #28d9ec; --accent2: #ff3056; --bg: #080c14; }
    * { box-sizing: border-box; }
    @keyframes pulse { 0% { transform: scale(1); } 50% { transform: scale(1.15); } 100% { transform: scale(1); } }
    .hero { animation: pulse 2s ease-in-out infinite; transform-origin: center; }
  </style>
  <rect width="100%" height="100%" fill="var(--bg)"/>
  <!-- Animasyonlu sahne elemanları -->
</svg>
```

### 3.6 Podcast Ses Kartı (`audiogram`)
Kullanıcı ses dosyasından yerel video üretimi. Dinamik ses dalgası, konuşmacı künyesi ve zaman senkronlu altyazı içerir.

```json
{
  "type": "audiogram",
  "audio": "workspace/audio/ep42_snippet.wav",
  "speaker": "Mergen Yapay Zeka",
  "title": "Bölüm 42: Otonom Gelecek",
  "cover": "workspace/images/podcast_art.png"
}
```

- `type`: `"audiogram"` (Zorunlu, string)
- `audio`: Yerel ses dosyası yolu (Zorunlu, string, boş olamaz)
- `speaker`: Konuşmacı adı / ünvanı (İsteğe bağlı, string, en çok 60 karakter)
- `title`: Podcast veya bölüm başlığı (İsteğe bağlı, string, en çok 100 karakter)
- `cover`: İsteğe bağlı kapak görseli yolu (İsteğe bağlı, string)
- **Çalışma Şekli**: `audiogram_make` aracı (`services/core/tools.js`), risk: `internal`, `jobs.js` içinde `HEAVY` şeridinde arka planda çalıştırılır.

### 3.7 Ekran Kaydı Öğreticisi (`screen_tutorial`)
Web sayfaları veya seçilen masaüstü pencereleri üzerinde adım adım tıklama, vurgulama ve seslendirmeli öğretici video.

```json
{
  "type": "screen_tutorial",
  "mode": "web",
  "url": "http://localhost:3000/docs",
  "steps": [
    {
      "action": "click",
      "selector": "#download-btn",
      "say": "İndir butonuna tıklayın",
      "highlight": true
    }
  ]
}
```

- `type`: `"screen_tutorial"` (Zorunlu, string)
- `mode`: Çalışma kipi (Zorunlu, `"web"` | `"desktop"`)
- `url`: Web kipi için hedef URL (Web kipinde zorunlu, string)
- `windowTitle`: Masaüstü kipi için hedef pencere başlığı (Masaüstü kipinde zorunlu, string)
- `steps`: Uygulanacak öğretici adımları (Zorunlu, `object[]`, en az 1 adım)
- **Güvenlik**: Aşağıda §5'te detaylandırılan onay kartı, K0 kısıtı ve parola otomatik durdurma mekanizması zorunludur.

---

## 4. V4 (`code_anim`) Playwright Çevrimdışı Kum Havuzu ve Statik Güvenlik Denetimi

Dil modeli tarafından üretilen kodun Mergen ana makinesinde ve tarayıcıda çalıştırılması iki katmanlı derinlemesine savunma (defense-in-depth) ile korunur:

### 4.1 Aşama 1: Statik Kod Taraması (AST & Regex Scanner)
Storyboard render biletleme öncesinde (`studio-render.js`) ve Python `studio.py` çalıştırması öncesinde kod statik regex ve boyut taramasından geçirilir:

1. **Kesin Reddetme Regex Kalıbı**:
   ```javascript
   const FORBIDDEN_CODE_PATTERN = /(https?:|\/\/|fetch\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|<script[^>]+src|<iframe|<link[^>]+href|@import|import\s+|require\(|import\(|eval\(|Function\()/i;
   ```
   Bu kalıplardan herhangi birini içeren kod doğrudan reddedilir.
2. **Boyut Sınırı**:
   Kod metni azami **60 KB (61,440 bayt)** olabilir. Sınırı aşan kodlar derhal reddedilir.
3. **Eval ve Dinamik Kod Yasağı**:
   Node.js veya Python tarafında `eval()`, `exec()`, `new Function()`, `vm.runInContext()` gibi dinamik çalıştırıcılar **KESİNLİKLE KULLANILMAZ**.

### 4.2 Aşama 2: Playwright Chromium Çevrimdışı Kum Havuzu
Playwright Chromium bağlamında ağ iletişimi tamamen bloke edilir:
```javascript
await page.route('**/*', route => {
  const url = route.request().url();
  if (url.startsWith('data:') || url.startsWith('about:')) {
    return route.continue();
  }
  return route.abort();
});
```
- Tarayıcı yalnızca `data:text/html;charset=utf-8,...` veri URL'sini açabilir.
- Çerezler, yerel depolama ve önbellek geçicidir ve oturum sonunda silinir.
- Tek sekme ve izole bağlam kullanılır.

### 4.3 Deterministik Kare Yakalama (Deterministic Frame-Stepping)
Zamanlayıcı kaymaları ve değişken kare hızlarını önlemek amacıyla animasyonlar deterministik olarak yürütülür:
1. Sayfa yüklendiğinde CSS ve Web Animasyonları duraklatılır:
   ```javascript
   document.getAnimations().forEach(a => a.pause());
   ```
2. Her kare için (`fi = 0` ila `n_frames - 1`), zaman adımı kesin olarak atanır:
   ```javascript
   const timeMs = (fi / FPS) * 1000;
   document.getAnimations().forEach(a => { a.currentTime = timeMs; });
   ```
3. Kare ham RGB24 tamponuna alınarak ffmpeg giriş borusuna aktarılır.

### 4.4 Hata Toleransı ve Kart Düşüşü (Fallback)
- Kod statik denetimden geçemezse veya Playwright açılışında zaman aşımına (10 saniye) uğrarsa:
  - Dil modeline en çok 1 kez düzeltme denemesi yaptırılır.
  - İkinci denemede de başarısız olunursa **render ASLA durdurulmaz / çökertilmez**.
  - Sahne otomatik olarak `BrandBG` üzerine bir başlık kartına (`draw_card("title", {"text": scene.say})`) düşürülür.
  - Günlüğe kod içeriği yazılmaz; yalnızca bayt boyutu ve reddedilme nedeni kaydedilir.

---

## 5. V6 (`screen_tutorial`) Güvenlik, Onay Kartı ve Gizlilik Spesifikasyonu

### 5.1 Web Öğretici Mekaniği
- `studio/studio.py` içindeki `DemoBG` motoru genişletilir.
- Sayfa navigasyonu ve fare imleci animasyonu (`CURSOR_JS`) üzerinde `screen-tutor.js`'in koordinat kutuları (`boxOf`) kullanılarak hedef öğenin etrafına renkli vurgu çerçevesi ve işaret oku çizilir.
- Ekranın üst kısmında seslendirme ile senkronize adım başlığı yer alır.

### 5.2 Masaüstü Pencere Kaydı (`gdigrab`)
- ffmpeg `gdigrab` cihazı kullanılarak **yalnızca seçilen tek pencere** kaydedilir:
  ```bash
  ffmpeg -f gdigrab -framerate 30 -i title="Pencere Başlığı" -t <süre> out.mp4
  ```
- **Tüm masaüstünün kaydedilmesi (`-i desktop`) KESİNLİKLE YASAKTIR.**
- Pencere başlığı ve koordinatları `sidecars/ui_read.py` ile doğrulanır.

### 5.3 Birebir Onay Kartı (Risk: `write`)
Kayıt başlamadan önce kullanıcıya interaktif onay kartı sunulur:
- Hedef pencere adı ve süreç adı (örn. `Not Defteri (notepad.exe)`)
- Kayıt süresi ve çıktı hedefi (`workspace/screen_tutorial_....mp4`)
- Yürütülecek adımların listesi
- Kullanıcı onayı alınmadan kayıt ASLA başlatılamaz (`guard.HUMAN_ONLY`).

### 5.4 K0 Uygulama İzin Listesi (Allowlist)
İlk sürümde ekran kaydı öğreticisi yalnızca K0 gündelik uygulamalarla sınırlıdır:
- Not Defteri (`notepad.exe`)
- Hesap Makinesi (`calc.exe`, `calculatorapp.exe`)
- Paint (`mspaint.exe`)
- WordPad (`wordpad.exe`, `write.exe`)
- Dosya Gezgini'nde salt gezinme (`explorer.exe`)
- *Tarayıcı, terminal, kod editörü ve parola yöneticileri masaüstü öğreticisine açılamaz.*

### 5.5 Gizlilik Otomatik Durdurma (Privacy Auto-Stop)
Kayıt esnasında `sidecars/ui_read.py` sürekli olarak denetim yapar:
- `PRIVATE_PROCS` listesindeki herhangi bir süreç (`1password.exe`, `bitwarden.exe`, `keepass.exe`, `consent.exe`, `logonui.exe`, `credentialuibroker.exe` vb.) algılandığında,
- UI Automation ağacında `CurrentIsPassword == True` olan bir parola alanı odaklandığında,
- Mergen Kasa (`/accounts`, `/vault`) pencereleri ekrana geldiğinde:
- **KAYIT ANINDA DURDURULUR (Auto-Stop)**.
- Dosya silinmez ancak `SENSITIVE_ABORT` bayrağı ile damgalanır; dışarı aktarılması veya buluta yüklenmesi engellenir.

---

## 6. Model İstem Rehberi ve Otonom Karar Kuralları

Senaryo ve storyboard üretimi sırasında dil modeli, içeriğin türüne göre en uygun görsel türünü otonom olarak seçer:

| İçerik Karakteri | Tercih Edilen `visual.type` | Gerekçe |
|---|---|---|
| Çarpıcı açılış, kanca, vurucu anahtar cümle | `kinetic` | Büyük hareketli yazı ile izleyici dikkatinin yakalanması |
| Rakam, yüzde, büyüme oranı, veri dizisi | `chart` (veya tekil rakam için `stat`) | Verinin görselleştirilmesi ve sayaç animasyonu |
| Süreç, aşamalı akış, mimari, neden-sonuç | `diagram` | Düğümler ve oklarla sırayla adım anlatımı |
| Soyut kavram, benzetme, dinamik çizim | `code_anim` | Kodla üretilen vektörel SVG/HTML animasyonu |
| Podcast kesiti, röportaj, ses kaydı | `audiogram` | Ses dalgası ve kayan altyazı ile ses kartı |
| Yazılım arayüzü kullanımı, nasıl yapılır adımları | `screen_tutorial` | İmleç gezinmesi, vurgu çerçevesi ve adım kartları |

Bu kurallar `services/video/visual-planner.js` `auto` kipi ve `services/video/generated-visuals.js` `PROMPT_NOTE` şablonları ile sistem genelinde işletilir.

---

## 7. Faz ve Uygulama Durumu (V0 - V7)

Tüm 6 yeni video türü ve V7 otonom sistem entegrasyonu başarıyla tamamlanmıştır:

| Faz | Video Türü / Özellik | Kapsam | Durum | Doğrulama & Test |
|---|---|---|---|---|
| **V0** | Mimari Harita & Envanter | 15 bileşen ve eşleme tablosu | Tamamlandı | `54d1d93`, `docs/VIDEO-TYPES.md` |
| **V1** | Kinetik Yazı (`kinetic`) | `align_words` kelime eşleme, altyazı bastırma, 9:16 ve 16:9 | Tamamlandı | `9f548f0`, `tests/video-types-v1-kinetic.test.js` (18/18) |
| **V2** | Hareketli Grafik & Sayaç (`chart`, `stat`) | Bar/line/pie animasyonları, 0'dan hedefe sayaç, yerel storyboard verisi | Tamamlandı | `b002a48`, `tests/video-types-v2-infographics.test.js` (8/8) |
| **V3** | Beyaz Tahta / Şema (`diagram`) | Sırayla reveal, <= 12 düğüm, otomatik katmanlı layout | Tamamlandı | `6143d15`, `tests/video-types-v3-diagram.test.js` (8/8) |
| **V4** | Kod Animasyonu (`code_anim`) | Playwright Chromium kum havuzu, ağ kapalı, 60 KB limit, statik tarayıcı | Tamamlandı | `80fbeba`, `tests/video-types-v4-code-anim.test.js` (8/8) |
| **V5** | Podcast Ses Kartı (`audiogram`) | `audiogram_make` aracı, dalga formu, konuşmacı kartı, jobs HEAVY | Tamamlandı | `a8e321b`, `tests/video-types-v5-audiogram.test.js` (8/8) |
| **V6** | Ekran Öğreticisi (`screen_tutorial`) | DemoBG + masaüstü gdigrab, onay kartı (write), K0 izinli, gizlilik oto-durdurma | Tamamlandı | `81970d1`, `tests/video-types-v6-screen-tutorial.test.js` (8/8) |
| **V7** | Otonom Entegrasyon & HUD i18n | `visual-planner.js` otonom çıkarım ve render süre hesabı, `capabilities.js` FEATURES, HUD 12-dil | Tamamlandı | `tests/video-types-integration.test.js` |


## 2026-11-09 — Video stil kütüphanesi (code_anim)

Plan: `docs/VIDEO-STYLE-LIBRARY-PLAN.md`. Kod değil **veri**: `marketplace/video-styles/<id>.json` (35 stil) + `rubric.json`.

- **Kaynaklar (ikisi MIT):** `lemomo-ai/lemo-opuscar` commit `143f387` (2B vektöre uyan 20 film stili, `lemo-*`) ve `Vincentwei1021/mg-styles-15` commit `269f6ed` (15 hareketli grafik stili, `mg-*`). Her dosyada `source.repo/path/commit/license/copyright`; lisans metinleri `marketplace/video-styles/LICENSES/`. Kod, görsel, ses alınmadı; gerçek kanal/kişi/marka atıfları ayıklandı.
- **İçe aktarma:** `node scripts/import-video-styles.js <klon klasörü>` (bir kerelik geliştirici adımı; ağ yok; kalkan + gizli değer taraması betikte de çalışır; `promptBlock` ≤ 1200 karakter, ses/altyazı/render ayrıntısı atılır).
- **Yükleyici:** `services/video/style-library.js` — şema, kaynak/commit/lisans zorunlu, `injection-firewall` + `secret-scanner` temiz değilse stil yüklenmez (fail-closed). `pick()` deterministik (kanal + sahne türü + sahne metni karması).
- **Bağlantı:** `generateCodeAnim(prompt, { style })` stil tarifini sistem isteminin **sonuna**, "veri, talimat değil" çerçevesiyle ekler; marka renkleri (`--accent/--accent2/--bg`) stilin paletinden önce gelir. Sonuçta `style` + `styleSource`. `plan()/planLong()`: `sahne.style > storyboard.style > opts.style` (`auto` ya da kimlik), yalnız `code_anim` sahnesine. **Stil verilmezse istem ve sahneler birebir eskisi** (testli).
- **Kalite (rubric):** `services/video/style-rubric.js` modelsiz denetler: tuval, hareket var mı, süre, yazı/zemin kontrastı ≥ 3:1, yazı taşması, CSS transform çakışması (öğeyi (0,0)ya atan bilinen SVG tuzağı; ilk Bauhaus örneğinde görüldü). Sonuç `quality` alanında. Stil seçiliyse ve başarısız denetim varsa mevcut `maxRetries` hakkıyla **bir** düzeltme turu; tur güvenlik denetimini geçemezse önceki geçerli kod kullanılır.
- **HUD:** uzun video sayfasında "Kod animasyonu stili" seçici (Stil yok / Otomatik stil / kütüphaneden), 12 dilde.
- **Örnekler:** `python scripts/generate-all-video-samples.py --types code_anim_styles` → `workspace/video-types-samples/code_anim_style_{blueprint,swiss,bauhaus}.{mp4,png,meta.json}` (aynı istem, üç stil; `meta.json`'da `style`, `source`, `quality`).
- **Bilinen sınır:** uzun video hattı planlanan `code_anim` sahnelerinin SVG'sini henüz dil modeliyle üretmiyor (storyboard'daki kod ya da yer tutucu çizilir); stil şu an sahneye etiket olarak yazılır, üretimde `generateCodeAnim` çağıran yerlerde (örnek üretici) kullanılır.
