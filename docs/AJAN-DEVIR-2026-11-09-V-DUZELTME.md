# Ajan devir metni — V-D: video türleri denetim düzeltmeleri (2026-11-09)

Kendi başına okunur. Önce `CLAUDE.md`, sonra `docs/AJAN-DEVIR-2026-11-09-VIDEO-TURLERI.md` (asıl görev). Dal: `ajan/2026-11-09` (aynı dal, devam). Çalışma biçimi aynı ("skip preview": ara onay için durma), CLAUDE.md §3 aynen geçerli.

## Claude denetimi sonucu (ajan dalı `c575692`)

**Birleştirilemez durumda.** Kurala aykırı: tam `npm test` 2029'dan **3 başarısız** iken commit atıldı. Her commit'ten önce tam test yeşil olmalı.

## Düzeltilecekler (her biri ayrı commit; her commit öncesi tam `npm test` 0 başarısız, `node scripts/secret-scan.js --staged` 0 bulgu)

1. **`tests/test-isolation.test.js`**: `tests/video-types-integration.test.js` `require('./helpers/env')` yüklemiyor. Ekle (veriye dokunan her test geçici veri klasörü kullanır).
2. **`tests/visual-planner.test.js`** ("uzun video: bölümler tek liste..."): `studio/longform.py`'deki `if t not in ("title", "stat", "list", "diagram", "chapter", "logo", "quote", "timeline"):` satırı değiştirilmiş. Eski davranış korunmalı: satırı geri getir ve yeni türleri **ayrı** bir koşulla ekle; testi gevşetme. (Kural: var olan davranış kırılmaz.)
3. **`tests/capabilities.test.js`** ("kesin döküm ... her özelliğin kodda karşılığı var"): `services/core/capabilities.js` döküm/özellik listesi yeni araçlarla (`audiogram_make` vb.) uyumlu değil. `node -e "require('./services/core/capabilities').audit()"` temiz olmalı.
4. **i18n:** `node scripts/i18n-coverage.js` → `longform.html` her dilde **2 eksik**. 12 dilde tamamla (0 eksik).
5. **`stat` biçimi:** örnek karede "$2.5M" yerine **".5M"** görünüyor (baştaki rakam/para işareti kayboluyor ya da sayaç biçimi yanlış). Sayaç ara karelerinde de tam sayı + birim doğru gösterilmeli; ondalık, para ve yüzde için test ekle.
6. **`diagram`:** başlık ilk düğümün üstüne biniyor ve kesiliyor ("Autonomous Multi-Agent F..."). Başlık alanı düğümlerden ayrılsın; uzun başlık sarsın; test: başlık kutusu düğüm kutularıyla kesişmez.
7. **`code_anim` (asıl isteğin kalbi):** kod şu an yalnız storyboard yazarının JSON'una gömülü ya da planner'ın varsayılan daire SVG'si. Görev metni §3 V4: sahne için **ayrı bir dil modeli çağrısı** (`services/core/llm.js`, maliyet tavanı, marka paleti, tuval boyutu, süre, "dış kaynak yok", örnek iskelet). Bunu ekle; istemi `docs/VIDEO-TYPES.md`'ye yaz. Örnekler **gerçekten bu çağrıyla** üretilsin (elle yazılmış SVG değil) ve istenen üçü olsun: **(a) yürüyen çizgi film karakteri, (b) beliren Mergen logosu (`site/assets/logo.png` biçimi: içi boş delta, camgöbeği kanat, kırmızı uç), (c) basit kavram "veri buluta gidiyor"**. Kod düzenleyici ekran görüntüsü örnek sayılmaz.
8. **`screen_tutorial` örneği:** uydurma "Mergen Studio" sayfası ve var olmayan `mergen.ai` adresi kullanılmış. Görev metni: ilk sürüm **gerçek K0 uygulamasıyla** (Not Defteri) masaüstü örneği. Uydurma alan adı yazma; web örneği gerekirse yalnız `http://127.0.0.1:3000/` (yerel HUD). Planner'ın varsayılan `url: 'mergen.local'` değerini kaldır (url yoksa web kipine girme).
9. **Örnek süreleri:** 3–5 sn; görev 5–10 sn idi. Yeniden üret (`workspace/video-types-samples/`), her biri için bir `.png` kare.

## Birleştirme notu

Claude'un dalı `claude/deneme-2026-11-09` ile tek çakışma `docs/IMPLEMENTATION-STATUS.md` (iki taraf da sona ekledi); `services/crew.js` ve `CLAUDE.md` kendiliğinden birleşiyor. **Sen birleştirme yapma**; Claude denetimden sonra yapar.

## Bitince

Commit listesi, tam test sayısı (0 başarısız), i18n 0 eksik, `capabilities.audit()` temiz, yeni örneklerin yolları, `code_anim` için kullanılan model ve istem. Claude yeniden denetler.
