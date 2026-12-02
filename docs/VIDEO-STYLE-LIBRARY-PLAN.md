# Video stil kütüphanesi — plan ve devir (2026-11-09)

> **Durum (2026-11-09 akşam): 8 adım BİTTİ.** Ayrıntı ve commit'ler: `docs/SESSION-HANDOFF.md` §7 (2026-11-09 (7)), mimari: `docs/VIDEO-TYPES.md` sonu. Planlanan sahnelerde SVG üretimi (uzun video hattı) henüz yok — açık iş.

**Kullanıcı kararı (2026-11-09):** "Sonra senin önerdiğin şekilde bu repolardan faydalanalım." Kaynak: bir Instagram gönderisi ve ona bağlı bir Google Docs rehberi ("Claude Movie Making — 8 GitHub Repositories"); ikisi de Claude tarafından okundu, lisanslar GitHub API'den doğrulandı.

## 1. Amaç

Mergen'in kendi video türlerine (özellikle `code_anim` ve hareketli grafik/kinetik yazı) **stil çeşitliliği** eklemek. Kod kopyalanmaz; açık lisanslı depolardaki **stil tarifleri** (görsel dil, renk, hareket, kamera, tipografi notları) ve **kalite puanlama listesi** veri olarak, kaynak belirtilerek alınır.

## 2. Kaynaklar ve lisanslar (2026-11-09 doğrulandı)

| Depo | Lisans | Alınacak | Not |
|---|---|---|---|
| `lemomo-ai/lemo-opuscar` (★13,9 bin) | MIT | 66 film stilinin **tarifleri** (`styles/<ad>/` altındaki stil/DIRECTOR/TECHNIQUE metinleri) | Ana kaynak. Her stil klasöründe çizim kodu da var; **kod alınmaz**, yalnız metin tarifi. |
| `Vincentwei1021/mg-styles-15` | MIT | 15 hareketli grafik stilinin `prompts/` metinleri + `rubric.md` (kendi kendini puanlama listesi) | Rubric, code_anim'in "önizleme → puanla → düzelt" döngüsüne model. |
| `yihui-dev/awesome-opus5-5-videos` | MIT (liste) | **Alınmaz**, yalnız ilham | 703 prompt asıl yazarlarına ait. |
| `athemeroy/awesome-claude-5-5-videos` | CC-BY-4.0 | **Alınmaz**, yalnız ilham | Araştırma dizini. |
| `JohnHeibel/ClaudeAnimationBase` | MIT | **Alınmaz** | Karakter (Clawd) başkasının markası. Duygu ifadeleri fikri ilham olabilir. |
| `mexicat/pdoom-video` | MIT | **Alınmaz** | Bun + Three.js bağımlılığı. "Söze göre zamanlanmış klip" ayrı bir özellik fikri (§7'ye yazılabilir). |
| `JohnHeibel/PDoomVideo` | **lisans yok** | **Alınmaz** | — |
| `joeseesun/opus-video-prompts` | **lisans yok** | **Alınmaz** | — |

MIT gereği: alınan her stil dosyasında kaynak depo, yol, commit ve lisans metni (telif satırı) korunur; `marketplace/video-styles/LICENSES/` altına iki deponun LICENSE dosyası konur.

## 3. Önerilen mimari (yeniden yazma yok, yalnız ekle)

- **Veri:** `marketplace/video-styles/<id>.json` — rehberli eşlikteki "yeni rehber = veri dosyası" kalıbı (`marketplace/guides/`). Alanlar (öneri):
  `{ id, name: {tr,en}, family: 'cinematic'|'motion'|'kinetic'|..., fitsTypes: ['code_anim','kinetic','chart',...], aspect: ['9:16','16:9'], palette: {bg, fg, accent[]}, motion: '...', camera: '...', typography: '...', do: [...], avoid: [...], promptBlock: '<modele gidecek kısa İngilizce stil tarifi, ≤ 1200 karakter>', source: { repo, path, commit, license: 'MIT' } }`
- **Yükleyici:** `services/video/style-library.js` (yeni; gerekçe IMPLEMENTATION-STATUS'a): dosyaları okur, şemayı doğrular, `promptBlock`'u **injection-firewall** ve **secret-scanner**'dan geçirir (dış içerik; karantina → yüklenmez), `list({type, aspect})`, `get(id)`, `pick(scene, {channel})` (deterministik: kanal + sahne türü + karma ile; rastgele değil).
- **Bağlantı noktaları (mevcut kodu genişlet):**
  - `services/video/code-anim.js` `generateCodeAnim(prompt, {..., style})`: sistem istemine seçili stilin `promptBlock`'u eklenir; marka rengi (`brand.accentHex`) stilin paletinden **önceliklidir** (HUD görsel kimliği korunur, CLAUDE.md §2).
  - `services/video/visual-planner.js` `plan()` / `planLong()`: her sahneye `style` alanı (kanalın varsayılan stili ya da otomatik `pick`); kullanıcı storyboard'da stil adı verirse o.
  - Kinetik yazı / hareketli grafik (`studio/studio.py`): yalnız palet + hareket hızı parametreleri (yeni bağımlılık yok). İlk turda isteğe bağlı; code_anim önce.
- **Kalite döngüsü (rubric):** mg-styles-15 `rubric.md`'den uyarlanmış kısa puanlama listesi `marketplace/video-styles/rubric.json`; code_anim üretiminden sonra modelsiz denetimler (SVG geçerli mi, süre, kontrast, metin taşması) + en fazla 1 düzeltme turu (maliyet tavanı geçerli, `maxRetries` mevcut).
- **HUD:** zorunlu asgari arayüz yalnız Studio/uzun video formunda "Stil" seçici (açılır liste, `auto` varsayılan). Görsel iş kuralı (CLAUDE.md §2): başka görünüm değişikliği yok. Metinler 12 dile (`node scripts/i18n-coverage.js` 0 eksik).
- **Yetenek kaydı:** `services/core/capabilities.js` `FEATURES` listesine "video stil kütüphanesi" (araç değil).

## 4. Yapılmayacaklar

- Depolardan **kod** (JS/Python çizim kodu, render harness) kopyalanmaz; yeni npm/Python paketi yok (Three.js, p5, Bun, Blender yok).
- Stil dosyaları ağdan **çalışma anında indirilmez**; içe aktarma bir kerelik, geliştirici adımıdır (betik: `scripts/import-video-styles.js <klon klasörü>` — klonu kullanıcı onayıyla Claude yapar, sonuç dosyalar depoya commit edilir).
- Stil tarifleri araç çağıramaz, politika değiştiremez (dış içerik kuralı, CLAUDE.md §6).
- Lisanssız depolardan hiçbir metin alınmaz.

## 5. Adımlar (sırayla; her adım ayrı commit, önce tam `npm test`)

1. `git clone --depth 1` iki depo → geçici klasör (`backups/` değil; scratchpad). Commit kimliğini not et. Lisans dosyalarını oku.
2. `scripts/import-video-styles.js`: stil klasörlerinden metin tariflerini çıkarır, `promptBlock` üretir (kısaltma kurallı, model yok), `source` alanını doldurur, `marketplace/video-styles/*.json` yazar. Kalkan + gizli değer taraması betikte de çalışır. İlk tur hedef: lemo-opuscar 66 stilden **code_anim'e uyan ~20**, mg-styles-15'ten 15.
3. `services/video/style-library.js` + `tests/video-style-library.test.js` (şema, kalkan reddi, deterministik `pick`, lisans/kaynak alanı zorunlu).
4. `code-anim.js` + `visual-planner.js` bağlantısı + testler (stil promptBlock sistem istemine giriyor; marka rengi önce; stil yoksa eski davranış birebir).
5. Rubric denetimleri + test.
6. HUD stil seçici (asgari) + i18n + tema denetimi (`node scripts/hud-theme-tokens.js --check`).
7. Örnek üretimi: 3 farklı stille code_anim (`scripts/generate-all-video-samples.py` code_anim adımı, `meta.json`'a `style` + `source` alanı). Kullanıcıya göster.
8. `docs/VIDEO-TYPES.md` + `docs/IMPLEMENTATION-STATUS.md` + `capabilities.audit()` + SESSION-HANDOFF.

## 6. Kabul ölçütü

`npm test` 0 başarısız; `i18n-coverage` 0 eksik; tema 0 sabit renk; `capabilities.audit()` ok; her stil dosyasında `source.license` ve `source.commit` dolu; stil seçilmediğinde mevcut örnekler birebir aynı; 3 yeni stil örneği gözle farklı ve marka rengini koruyor.
