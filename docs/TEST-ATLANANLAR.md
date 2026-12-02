# Atlanan Testlerin Dökümü (`docs/TEST-ATLANANLAR.md`)

Tarih: 2026-11-11  
Kapsam: `tests/**/*.test.js` altındaki tüm koşullu atlama (`{ skip: ... }` ve `t.skip(...)`) noktaları, çalışma ağacında (`.claude/worktrees/claude-deneme`) atlanan **20 testin** kök nedeni ve temiz bir Windows kurulumunda hangi testlerin koşup hangilerinin atlanacağı.

> **Güncelleme (2026-11-11, sonra):** A grubundaki 14 test artık `paths.venvPy` kullanıyor ve çalışma ağacında da koşuyor. Çalışma ağacında atlanan: **6** (yalnız B grubu, git dışı örnek medya). Tam test: 2213 / 2207 geçti / 6 atlandı / 0 başarısız.

---

## 1. Özet Tablo: Ortamlara Göre Durum

| Ortam | Geçen Test | Atlanan (`skip`) | Başarısız | Açıklama |
|---|---:|---:|---:|---|
| **Ana Klasör (`e:\MERGEN\mergen-os`)** | 2195 | **0** | 0 | `../skills/studio/.venv`, `workspace/video-types-samples/`, `ffmpeg`, `git` ve özel depo dosyaları (`services/trader.js`, `CLAUDE.md`, `docs/PHASE-REPORTS`) mevcuttur. |
| **Git Çalışma Ağacı (`.claude/worktrees/...`)** | 2175 | **20** | 0 | Göreli yol (`path.join(ROOT, '..', 'skills', 'studio', '.venv')`) çalışma ağacında üst dizine çıktığında `.claude/worktrees/skills` aradığı için **14 Python testi**, git dışı `workspace/video-types-samples` klasörü çalışma ağacında bulunmadığı için **6 örnek medya testi** (toplam **20 test**) atlanır. |
| **Temiz Windows (Sadece Node.js + Git, Studio venv/FFmpeg yok)** | ~2166 | **29** | 0 | Studio Python sanal ortamı (`skills/studio/.venv`), `workspace/video-types-samples/` ve `ffmpeg` henüz kurulmadığında ilgili 29 medya/ses/görsel testi güvenli şekilde (`skip`) atlanır; hiçbir test çökmez. |
| **Açık Kaynak Depo (`public-export`, Trade ve iç belgeler hariç)** | — | **+12** | 0 | `tests/helpers/edition.js` üzerinden `needTrade` (6 test) ve `needDoc` (6 test) açık depoda otomatik atlanır. |

---

## 2. Çalışma Ağacında (`worktree`) Atlanan 20 Testin Tam Listesi

Git çalışma ağacında (`npm test` çalıştırıldığında) atlanan **20 test** iki nedene dayanır:

### A. Göreli Studio Python Venv Yolu (`!HAS_PYTHON` — 14 Test)
`tests/video-types-v2..v6` dosyaları Studio Python yorumlayıcısını `services/core/paths.js` (`venvPy('studio')`) yerine doğrudan `path.join(ROOT, '..', 'skills', 'studio', '.venv', 'Scripts', 'python.exe')` ile arar. Ana klasörde `ROOT/..` dizini `e:\MERGEN\skills` iken, `.claude/worktrees/<ad>` altında `ROOT/..` dizini `.claude/worktrees` olduğundan `HAS_PYTHON = false` döner ve şu **14 test** atlanır:

1. `tests/video-types-v2-infographics.test.js:470` — `python animated stat counter: preserves currencies, decimals, percentages, and units throughout frames` (`!HAS_PYTHON`)
2. `tests/video-types-v3-diagram.test.js:144` — `python diagram: backward compatibility with legacy 5-node string list` (`!HAS_PYTHON`)
3. `tests/video-types-v3-diagram.test.js:172` — `python diagram: progressive step reveal and animated arrow drawing` (`!HAS_PYTHON`)
4. `tests/video-types-v3-diagram.test.js:218` — `python diagram: enforces safe boundaries for 9:16 vertical and 16:9 horizontal` (`!HAS_PYTHON`)
5. `tests/video-types-v3-diagram.test.js:272` — `python diagram: clamps nodes to maximum 12 if more provided` (`!HAS_PYTHON`)
6. `tests/video-types-v3-diagram.test.js:298` — `python longform: card() and scene_visual() diagram routing` (`!HAS_PYTHON`)
7. `tests/video-types-v3-diagram.test.js:364` — `python diagram: title bounding box never intersects node bounding boxes` (`!HAS_PYTHON`)
8. `tests/video-types-v4-code-anim.test.js:125` — `python code_anim: offline network routing abort in Playwright sandbox` (`!HAS_PYTHON`)
9. `tests/video-types-v4-code-anim.test.js:163` — `python code_anim: deterministic frame-stepping via document.getAnimations() and currentTime` (`!HAS_PYTHON`)
10. `tests/video-types-v4-code-anim.test.js:209` — `python code_anim: graceful fallback to title card on rejected or malformed code` (`!HAS_PYTHON`)
11. `tests/video-types-v4-code-anim.test.js:252` — `python code_anim: supports both 9:16 vertical and 16:9 horizontal canvas dimensions` (`!HAS_PYTHON`)
12. `tests/video-types-v4-code-anim.test.js:283` — `python longform routing: card() and scene_visual() support 16:9 code_anim` (`!HAS_PYTHON`)
13. `tests/video-types-v5-audiogram.test.js:277` — `python audiogram: compute_audio_waveform and AudiogramBG frame rendering (9:16 and 16:9)` (`!HAS_PYTHON`)
14. `tests/video-types-v6-screen-tutorial.test.js:394` — `python screen_tutorial: ScreenTutorialBG and draw_screen_tutorial frame rendering (9:16 and 16:9)` (`!HAS_PYTHON`)

### B. Git Dışı Örnek Medya Klasörü (`workspace/video-types-samples` — 6 Test)
`workspace/` dizini `.gitignore` içindedir. Ana klasörde `workspace/video-types-samples/` altında önceden üretilmiş örnek MP4/PNG dosyaları bulunduğu için bu testler koşar; yeni bir çalışma ağacında (`worktree`) veya yeni klonlanmış depoda bu klasör bulunmadığından şu **6 test** atlanır:

15. `tests/video-types-v1-kinetic.test.js:292` — `sample media clips: workspace/video-types-samples/kinetic.mp4 and kinetic.png exist and are valid`
16. `tests/video-types-v2-infographics.test.js:411` — `sample media clips: workspace/video-types-samples/ chart and stat files exist and have valid dimensions`
17. `tests/video-types-v3-diagram.test.js:324` — `sample media clips: workspace/video-types-samples/diagram files exist and have valid metadata`
18. `tests/video-types-v4-code-anim.test.js:309` — `sample media clips: code_anim_1, code_anim_2, code_anim_3 exist and have valid H.264 streams`
19. `tests/video-types-v5-audiogram.test.js:350` — `sample media clips: audiogram.mp4 and audiogram.png exist with valid streams`
20. `tests/video-types-v6-screen-tutorial.test.js:506` — `sample media clips: screen_tutorial.mp4 and screen_tutorial.png exist with valid streams`

---

## 3. Depodaki Diğer Tüm Koşullu Atlama (`skip`) Noktaları

Çalışma ağacındaki 20 teste ek olarak, test paketinde ortam bileşenlerine göre devreye giren **27 koşullu atlama** noktası daha vardır:

### C. `paths.venvPy('studio')` ve Python Paketlerine Bağlı Testler (13 Test)
Bu testler `require('../services/core/paths').venvPy('studio')` kullanır. Ana klasörde (veya `MERGEN_SKILLS` ortam değişkeni tanımlıysa) Python ortamını bulur; **temiz Windows'ta Studio Python sanal ortamı (`numpy`, `PIL`, `soundfile`) kurulmamışsa** atlanır:

1. `tests/image-studio.test.js:61,64` — `gercek Python: arka plan silme + iyilestirme + boyutlar + kesim birlestirme` (`Studio ortami yok` / `Pillow yok`)
2. `tests/image-tools.test.js:87,89` — `gercek Python: 4 islem + akilli kirpma + seffaf arka plan PNG uretir` (`Studio ortami yok` / `Pillow yok`)
3. `tests/social-visuals.test.js:57` — `arac ve betik: ... gercek uretim (Studio ortami varsa) PNG yazar` (`Studio Python ortami yok`)
4. `tests/social-visuals.test.js:86` — `stok gorsel anahtari yoksa uretim baslamaz; dosya gorseliyle gercek uretim` (`Studio Python ortami yok`)
5. `tests/studio-render.test.js:42` — `Python dogrulamasi: gizli deger + isaret + is dosyasi ozeti + sure; biri eksikse seslendirme kapali` (`Studio Python ortami yok`)
6. `tests/swallowed-words.test.js:35` — `bosluk kirpici: gercek sessizligi kirpar, yanlis hizalamada konusmayi kesmez` (`!hasPy`: `numpy, soundfile`)
7. `tests/video-audio-expressive.test.js:19` — `ifadeli okuma plani: soru yavas, unlem hizli...` (`!hasPy`: `numpy, soundfile`)
8. `tests/video-audio-expressive.test.js:31` — `bosluk kirpici: sentence_pause ile cumle sonu nefesi korunur...` (`!hasPy`)
9. `tests/video-audio-expressive.test.js:47` — `efekt kazanci olculur: konusma ustunde konusmanin %30u...` (`!hasPy`)
10. `tests/video-audio-expressive.test.js:76` — `muzik tonu: basliktan ton bulunur; tona uyan klasor once...` (`!hasPy`)
11. `tests/video-hook-thumb.test.js:16` — `kapak: siyah bant kirpilir; canli kare sonuk/karanliktan yuksek puan alir...` (`!hasPy`: `numpy, PIL`)
12. `tests/video-hook-thumb.test.js:34` — `acilis: ilk 6 sn altyazi en cok 4 sozcuk...` (`!hasPy`: `numpy, PIL`)
13. `tests/voice-numbers.test.js:10` — `Ingilizce para ve buyuk sayilar sozcukle okunur...` (`studio Python ortami yok`)

### D. Harici İkili Araçlara (`ffmpeg`, `git`, `npm`) ve Dosya Sistemine Bağlı Testler (7 Test)
1. `tests/video-edit.test.js:88,90` — `gercek ffmpeg (PATH'te varsa): sessizlik kesilir, dikey 1080x1920 olur...` (`ffmpeg` / `ffprobe` PATH üzerinde yoksa atlanır)
2. `tests/dev-history.test.js:21` — `gercek depoda ozet uretilir ve sinir icinde kalir` (`.git` klasörü yoksa — örn. ZIP indirmesinde — atlanır)
3. `tests/external-agent.test.js:36` — `kapilar: kapali, bilinmeyen ajan, kurulu degil...` (`!hasGit`)
4. `tests/external-agent.test.js:47` — `mutlu yol: gecici agacta degisir, calisma kopyasi degismez...` (`!hasGit`)
5. `tests/external-agent.test.js:63` — `cakisma ve gizli deger: kaydedilmemis degisikligin ustune yazilmaz...` (`!hasGit`)
6. `tests/mergen-run.test.js:72` — `MR.npmCli()` bulunamazsa atlanır (Node.js ile birlikte kurulu olduğundan standart Windows'ta her zaman koşar).
7. `tests/files-access.test.js:37` ve `tests/skill-factory-lifecycle.test.js:76` — Windows `junction` sembolik bağlantısı oluşturulamazsa (`fs.symlinkSync(..., 'junction')` hatası) atlanır. Standart Windows 10/11'de yönetici izni gerekmeden `junction` oluşturulabildiği için **temiz Windows'ta koşar**.

### E. Açık Kaynak Sürüm (`edition.js`) Koşulları (12 Test)
`tests/helpers/edition.js` içindeki `needTrade` (`services/trader.js` varlığı) ve `needDoc` (`CLAUDE.md` veya `docs/PHASE-REPORTS` varlığı) kontrolleridir. Tam depoda **hiçbiri atlanmaz (0 skip)**; yalnızca `scripts/public-export.js` ile üretilen açık kaynak pakette atlanır:
- **`needTrade` (6 test):** `activation-tools.test.js:29`, `competition-edition.test.js:12,38`, `d5-creator-revenue.test.js:61`, `hud-vnext.test.js:68`, `quota-sprint.test.js:79`.
- **`needDoc` (6 test):** `d9-docs-hardening.test.js:14,19,30`, `docs-reporting.test.js:34,44`, `external-agent.test.js:72`.

---

## 4. Temiz Windows Kurulumunda Kaçı Koşar?

1. **Sadece Node.js 22+ ve Git kurulu temiz bir Windows makinede (Studio Python `.venv` ve `ffmpeg` henüz kurulmamışken):**
   - Toplam **2195** testin **2166 tanesi (%98,7)** doğrudan koşar ve geçer.
   - Atlanan **29 test**: 27 Studio Python/Pillow/NumPy/Soundfile testi (`B.A` 14 + `3.C` 13), 1 `ffmpeg` testi (`video-edit.test.js:88`) ve `workspace/video-types-samples` klasörü yoksa 6 örnek medya testi (toplamda Python + örnek medya + ffmpeg kesişimiyle 28–34 test).
2. **Tek tık kurulum (`mergen-launch.ps1` / Studio `.venv` + `ffmpeg` kurulumu) tamamlanmış temiz bir Windows makinede:**
   - `skills/studio/.venv` ve `ffmpeg` hazır olduğundan Python ve FFmpeg testlerinin tamamı koşar (**2189 / 2195**).
   - Yalnızca git dışı olan `workspace/video-types-samples/` klasörü (`node scripts/import-video-styles.js` veya `python scripts/generate-all-video-samples.py` çalıştırılmadıysa) **6 örnek klip testini** atlar; örnekler üretildiğinde **2195 / 2195 (0 atlanan)** koşar.
