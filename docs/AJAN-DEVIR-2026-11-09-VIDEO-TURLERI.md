# Ajan devir metni — V: yeni video türleri ve Mergen'e öğretilmesi (2026-11-09)

Bu metin kendi başına okunur. Önce `CLAUDE.md`'yi oku; çelişkide `CLAUDE.md` geçerlidir.

## 1. Kullanıcı kararı

Kullanıcı (2026-11-09): "Blender hariç hepsini yapalım ve Mergen'e öğretelim." Altı yeni video türü Mergen'in video hattına eklenir ve Mergen (ajan, uzmanlar, görsel karar motoru) bunları **kendisi seçip kullanabilir** hale gelir. Claude ve Antigravity Mergen'in içinden çağrılmaz; yetenek, Mergen'in **kendi seçili dil modeliyle** çalışan özellik olarak kurulur.

**Çalışma biçimi ("skip preview", kullanıcı kararı):** ara önizleme ya da onay için durma; fazları sırayla bitir, her fazı ayrı commit'le, sonunda tek rapor ver. Claude denetler. Bu, **CLAUDE.md §3'ü kaldırmaz** (yeni bağımlılık, dış gönderim, silme vb. yine yasak) ve **ürünün kendi onaylarını kaldırmaz**: Mergen'de render yine onaylı render biletiyle çalışır.

## 2. Önce envanter (Faz V0, kod yazmadan)

Video hattında bunlar **zaten var**; yeniden yazma, genişlet:
- `studio/studio.py`: `draw_card` (sahne türleri `title`, `headline`, `hook`, `stat`, `list`, `diagram`, `logo`, `fng`), `draw_chart` (bugün yalnız `binance_klines` verisiyle), `DemoBG` (Playwright ile web sayfasında imleçli gezinme kaydı), `ScreenBG` (sayfa ekran görüntüsünü telefon çerçevesinde kaydırma), `chunk_words` (sözcük zamanlı altyazı), `ease`, `calculate_spring_bounce`, `BrandBG`.
- `services/video/visual-planner.js` (auto kip, sahne sahne karar), `services/video/generated-visuals.js` (kipler), `services/longform-pipeline.js`, `services/longform.js`, `studio/longform.py`.
- Render yetkisi: `services/video/studio-render.js`, `render-ticket.js`, `studio/render_ticket.py`; render koruması `services/core/render-guard.js`; iş şeritleri `services/core/jobs.js` (`HEAVY`).
- Yazı dökümü: faster-whisper (`studio/subtitle_tool.py`, `align_words`).
- Ekran: `services/operator/ui-act.js`, `sidecars/ui_read.py`, `services/operator/screen-tutor.js`.

V0 çıktısı: `docs/VIDEO-TYPES.md` başında, her yeni tür için "hangi var olan parçanın üstüne kurulacak" tablosu. Bu tablo yazılmadan V1'e geçilmez.

**Ortam (doğrulandı 2026-11-09):** Studio Python `E:\MERGEN\skills\studio\.venv` (`paths.venvPy('studio')`); `playwright` kurulu, Chromium ve headless shell `%LOCALAPPDATA%\ms-playwright` altında; `ffmpeg` PATH'te. **Yeni Python/npm paketi eklenmez.** Bir şey eksikse dur, raporda yaz.

## 3. Yeni türler (fazlar bu sırayla; her faz ayrı commit)

Her tür = storyboard'da yeni bir sahne `visual.type` değeri + `studio.py`'de çizici + Node tarafında doğrulayıcı/şema + test.

### V1 — Kinetik yazı (`kinetic`)
- Tam ekran, seslendirmeyle eşzamanlı sözcük sözcük hareket eden büyük yazı (vurgu sözcüğü renkli/büyük, yaylanma ile giriş). Zamanlama `align_words` çıktısından.
- Mevcut alt altyazıdan (`chunk_words`) ayrı bir **sahne türü**; altyazıyla çakışmasın (bu sahnede alt altyazı kapalı).
- Marka paleti ve yazı tipleri (`studio/fonts`); 9:16 ve 16:9.

### V2 — Hareketli bilgi grafiği (`chart` ve `stat` genişletmesi)
- `draw_chart` storyboard'dan gelen **veriyle** çalışsın: `{"type":"chart","kind":"bar|line|pie","series":[...],"labels":[...],"unit":"..."}`; çubuklar büyüyerek, çizgi soldan sağa çizilerek, dilimler açılarak.
- `stat`: rakam 0'dan hedefe sayarak (ondalık, para birimi, yüzde biçimi; dil biçimi).
- Veri yalnız storyboard'dan; ağdan veri çekilmez (binance yolu olduğu gibi kalır).
- Harita yok (karo için ağ gerekir); yalnız yerel SVG varlığı varsa ileride.

### V3 — Beyaz tahta / şema anlatımı (`diagram` genişletmesi)
- Kutular, oklar ve etiketler anlatım zamanına göre **sırayla çizilsin** (çizgi uzayarak, kutu belirerek). Şema verisi: `{"type":"diagram","nodes":[{"id","label"}],"edges":[["a","b","etiket"]],"steps":[["a"],["a","b"]]}`.
- Basit otomatik yerleşim (katmanlı soldan sağa ya da yukarıdan aşağı); 12 düğüm sınırı.

### V4 — Kodla çizilen animasyon sahnesi (`code_anim`)
- Mergen'in seçili dil modeli sahne için **tek dosyalık SVG/HTML animasyonu** yazar (çizgi film tarzı karakter, nesne, hareket). Model çağrısı Node tarafında `services/core/llm.js` üzerinden; maliyet tavanı ve "sessiz geçiş yok" kuralları geçerli; karmaşıklık yönlendirmesi var olan politikayla.
- Kod storyboard'a yazılır; render sırasında **Playwright headless Chromium**'da çalışır:
  - **Ağ tamamen kapalı** (`page.route('**/*', abort)`; yalnız `data:` ve sayfanın kendisi).
  - Dış URL, `fetch`, `XMLHttpRequest`, `WebSocket`, `import`, `<iframe>`, `<script src>` içeren kod **reddedilir** (render öncesi statik denetim; reddedilen sahne var olan bir karta düşer, render durmaz).
  - Boyut sınırı (ör. 60 KB), sahne başına zaman sınırı, tek sekme.
  - Kareler **deterministik** yakalanır: CSS/SVG animasyonları duraklatılıp `document.getAnimations()` ile `currentTime` kare kare ilerletilir; JS zamanlayıcıları kullanılmaz ya da sanal saatle sürülür.
  - Kod dosyası ve kareler yalnız iş klasöründe; günlükte kodun kendisi değil, özeti/boyutu.
- Model istemi: marka paleti, 9:16/16:9 tuval, süre, "dış kaynak yok", örnek bir iskelet. İstem `docs/VIDEO-TYPES.md`'de belgelenir.
- Model kötü kod üretirse en çok 1 yeniden deneme; sonra karta düşer. **Kesinlikle** Python/Node içinde `eval` yok; kod yalnız tarayıcı kum havuzunda çalışır.

### V5 — Podcast ses kartı (`audiogram`)
- Girdi: kullanıcının ses dosyası (ek ya da çalışma alanı). Çıktı: ses dalgası (numpy ile çizim ya da ffmpeg `showwaves`), konuşmacı adı, kayan sözcük zamanlı altyazı (faster-whisper), kapak görseli isteğe bağlı.
- Ayrı bir araç olarak: `audiogram_make` (risk `internal`/yerel yazma; çıktı `workspace/` altında). Yükleme/paylaşım yok.
- Ağır iş → `services/core/jobs.js` `HEAVY` listesine.

### V6 — Ekran kaydı öğreticisi (`screen_tutorial`)
- **Web için** var olan `DemoBG`'yi kullan; eksik olan: adım adım anlatım + üstte ok/çerçeve vurgusu + adım başlıkları.
- **Masaüstü için** yeni: yalnız **seçilen tek pencere** kaydedilir (ffmpeg `gdigrab` `title=`); adımları Mergen'in var olan `ui_act` yolu yapar ve **izin katmanları aynen geçerlidir** (K0 dışı her tıklama onaylı; tarayıcı/komut satırı/kod editörü güvenilir uygulama olamaz).
  - Kayıt başlamadan **birebir onay kartı** (risk `write`): hangi pencere, kaç saniye, nereye kaydedilecek. Onaysız kayıt yok; planlı/arka plan kanallarında çalışmaz.
  - Parola alanı ya da Mergen Kasa/Hesaplar sayfası görünürse kayıt durur ve dosya silinmez ama işaretlenir; bulut/dış servise gitmez.
  - İlk sürümde yalnız K0 uygulamaları (Not Defteri, Hesap Makinesi, Paint, Dosya Gezgini'nde gezinme) ile örnek öğretici.
- Vurgu konumları `screen-tutor.js`'in öğe kutularından.

## 4. Mergen'e öğretme (her türle birlikte, son fazda toplu denetim)

- **Senaryo yazarı / storyboard üreticisi** yeni türleri bilsin: hangi içerikte hangisi (rakam varsa `stat`/`chart`, süreç anlatımı `diagram`, vurgu cümlesi `kinetic`, soyut kavram/karakter `code_anim`). Bu bilgi istemlerde ve `visual-planner.js`'in `auto` kararında.
- `visual-planner.js` `auto`: sahne sahne yeni türleri seçebilsin; kullanıcının açık seçimi her zaman üstün; tahmini süre hesabına eklensin.
- Yeni araçlar `services/core/tools.js`'e risk sınıfıyla, uzman ataması `services/crew.js` `EXTRA`'ya (ana liste 34 sınırı), ağır olanlar `jobs.js` `HEAVY`'ye, araç olmayan yetenek `services/core/capabilities.js` `FEATURES`'a. `capabilities.audit` temiz kalmalı.
- Sohbetten istenebilsin: "bu videoda kinetik yazı kullan", "şu rakamları grafikle göster", "bana Not Defteri'nde kaydetmeyi anlatan ekran öğreticisi yap", "şu podcast'ten ses kartı yap".
- HUD: uzun video oluşturma ekranında görsel tür seçimine yeni türler (zorunlu asgari arayüz; 12 dil `hud-i18n` ile; sabit renk yok, `node scripts/hud-theme-tokens.js --check`).
- Belge: `docs/VIDEO-TYPES.md` (türler, storyboard şeması, model istemleri, güvenlik sınırları), `docs/IMPLEMENTATION-STATUS.md` (yeni dosyaların gerekçesi), `CLAUDE.md` §4 tablosuna tek satır.

## 5. Test ve örnek çıktı

- Her faz: birim testleri (`tests/video-types-*.test.js`): şema doğrulama, kod denetimi (V4: dış URL/fetch/script src reddi, boyut sınırı), planner seçimi, araç kaydı, i18n. Sahte `fetch`, geçici DB, `MERGEN_TEST_MODE=1`.
- Her faz sonunda **örnek klip** (5–10 sn, 9:16, sesli ya da sessiz): `workspace/video-types-samples/<tür>.mp4` + bir kare `.png`. Başka render sürüyorsa bekle (`render-guard`). Örnekler yerel kalır, yüklenmez.
- `code_anim` için en az 3 örnek: çizgi film karakteri yürüyor, logo beliriyor, basit kavram (ör. "veri buluta gidiyor").
- Her commit öncesi: tam `npm test` yeşil, `node scripts/secret-scan.js --staged` 0 bulgu, `node --check` değişen JS'lerde, Python için `python -m py_compile`.

## 6. Kurallar (özet; ayrıntı CLAUDE.md)

- Dal: `ajan/2026-11-09` (güncel `ajan/2026-11-08` ucundan). **Push yok, birleştirme yok** (Claude denetler, kullanıcı onaylarsa birleştirir).
- Yeniden yazma yok; `studio.py`'de var olan fonksiyonlara dokunurken davranışı koru (eski storyboard'lar aynı çıktıyı verir — test et).
- Yeni bağımlılık yok. Canlı DB'de migration yok. `.env`, `vault/`, `data/`, `backups/`, `logs/` dokunulmaz.
- Mergen'i durdurma/yeniden başlatma: yalnız `scripts/restart-mergen.ps1` ve önce süren render yok mu bak.
- Satır sonlarını koru (CRLF/LF). Git Bash `node -e` içindeki ters eğik çizgileri bozar; betik dosyası kullan.
- Commit mesajı sonunda **kendi** model adınla `Co-Authored-By`.

## 7. Bitince kullanıcıya ver

Faz başına commit hash'i, test sayısı, örnek klip yolları, `docs/VIDEO-TYPES.md` V0 tablosu, yapılamayan/eksik kalan madde ve nedeni. Claude örnek klipleri izler, kodu denetler (özellikle V4 kum havuzu ve V6 kayıt onayı).
