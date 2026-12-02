# Temizlik adayları (tarama: 2026-10-10)

> **Durum (2026-10-10, kullanıcı onayıyla uygulandı):**
> - **Depodan kaldırıldı (git ile geri alınır):** 1. gruptaki 22 servis dosyası; üç deneme betiği (`inject-test.js`, `test-hud-flow.js`, `trigger-test.js`); `denetim-raporu.md`; iki video dosyası; `dist/`, `archive/`, `flows/`, `installer/`, `policies/`; `scripts/build.js`, `scripts/hud-smoke.js`; iki kullanılmayan HUD varlığı.
> - **Düzeltme:** `start.bat`, `start-mergen.cmd`, `start-voice.cmd` için "boş" demiştim; yanlıştı (100–400 baytlık gerçek başlatıcılar, biri testle sabitli). **Silinmedi.**
> - **Bırakıldı:** ses karşılaştırma dosyaları (`voice/benchmark*.js`, `fake-adapter.js`: testler kullanıyor), yönetişim kaydı, `risk-plane`, `pronunciation`, `youtube-readonly`, `sandbox-worker`.
> - **Depo dışı:** silinmedi, `E:\MERGEN\_silinecek-2026-10-10\` klasörüne **taşındı** (aşağıdaki "Taşınanlar" bölümü). Klasörü siz silersiniz.
> - **Dokunulmadı:** kökteki `data`, `vault`, `backups`; `mergen-anahtarlar.ps1`, `mergen-rdp-ac.ps1`; `EMERGENclaude-context`, `.agents`; `mergen-os-selfdev` (git çalışma ağacı, kendini geliştirme servisi kullanıyor).

Bu belge yalnız **listedir**: hiçbir şey silinmedi, taşınmadı. `E:\MERGEN` altındaki her şey tarandı.
Yöntem: `app.js`'ten başlayan yükleme zinciri (HUD rotaları ve skill klasörleri dahil) çıkarıldı; zincirde olmayan dosyalar, hiçbir yerde adı geçmeyen sayfalar ve betikler, depo kökündeki ve depo dışındaki eski kalıntılar listelendi.
Sınır: yükleme zinciri metin taramasıdır; dosya adını çalışma anında kuran bir kod varsa kaçabilir. Bu yüzden her grup silinmeden önce testlerle doğrulanır.

Temizlik kuralı: depo içindekileri ben kaldırırım (git ile geri alınır). Depo dışındaki klasörleri ve `.env`, `vault/`, `data/`, `backups/`, `logs/` altını **siz** silersiniz.

## 1. Depo içi: çalışmayan eski servis dosyaları (güvenle kaldırılabilir)

Hiçbiri `app.js` zincirinde değil, testi yok, başka dosya yüklemiyor. Çoğu `CLAUDE.md` §9'da "asla kullanılmayacak" diye geçiyor.

| Dosya | Not |
|---|---|
| `services/pc-controller.js`, `services/pc-agent-bridge.js`, `services/openclaw-bridge.js` | Eski kabuk/exec yolları (§9). Yeni PC Use bunlara bağlı değil |
| `services/media-controller.js`, `services/media-factory.js`, `services/content-studio.js` | `exec()` kullanan eski medya yolu (§9); yalnız `flows/templates/moneyprinter-flow.js` anıyor (o da kullanılmıyor) |
| `services/skill-registry.js`, `services/skill-generator.js` | Eski skill kaydı (§9) |
| `services/agent.js` | Kökteki eski ajan; canlı ajan `services/core/agent.js` |
| `services/ai-router.js`, `services/google-ai-connector.js`, `services/ollama-connector.js` | Eski model yönlendirme; yerini `core/llm.js` aldı |
| `services/briefing-engine.js`, `services/cli-handler.js`, `services/crypto-trader.js`, `services/flow-manager.js`, `services/inbox-zero.js`, `services/license-manager.js`, `services/policy-enforcer.js`, `services/vision-engine.js`, `services/workflow-synthesizer.js`, `services/zettelkasten-memory.js` | 1–2 KB'lık ilk dönem taslakları; hiçbir yerde anılmıyor |

Toplam 22 dosya.

## 2. Depo içi: zincirde olmayan ama testi olan modüller (karar gerekir)

Bunlar çalışan sisteme bağlı değil, ama testleri var ve bir tasarımı belgeliyor. Silmek testlerini de silmek demek.

| Dosya | Durum |
|---|---|
| `services/trade/risk-plane.js` | Trade risk düzlemi (Faz T3). Gerçek emir bağdaştırıcısı ertelendiği için bağlı değil. **Tutun** |
| `services/voice/pronunciation.js` | Telaffuz sözlüğü sözleşmesi; bağlanmadı. Supertonic'e geçilirse işe yarayabilir. **Tutun** |
| `services/voice/benchmark.js`, `benchmark-plan.js`, `fake-adapter.js` | Ses karşılaştırma planı (4 Ekim). Chatterbox kalktı; plan eskidi. **Kaldırılabilir** |
| `services/youtube-readonly.js` | YouTube salt-okunur istemci; kanal bağlanınca gerekecek. **Tutun** |
| `services/governance/model-registry.js`, `sandbox-paths.js` | Yönetişim kaydı; yalnız testler kullanıyor. **Karar sizde** |
| `services/skills/factory/sandbox-worker.js` | Alt süreç olarak başlatılıyor olabilir (ad çalışma anında kuruluyor). **Dokunmayın** |

## 3. Depo içi: kök dizindeki kalıntılar

| Dosya | Not |
|---|---|
| `inject-test.js`, `test-hud-flow.js`, `trigger-test.js` | 0 KB, boş dosyalar |
| `start.bat`, `start-mergen.cmd`, `start-voice.cmd` | 0 KB, boş; gerçek başlatıcılar `scripts/mergen-launch.ps1` ve `mergen-autostart.ps1` |
| `denetim-raporu.md` | Eski denetim notu (3 KB); `docs/` dışında kalmış |
| `promo-video.mp4` (6,7 MB), `media/exports/mergen_promo_final.mp4` (1,6 MB) | Depoda izlenen video dosyaları; depoyu şişiriyor. Başka yere taşınabilir |
| `dist/mergen-os.exe` (36 MB) | Eski tek dosya derleme, depoda izleniyor; yalnız `scripts/build.js` anıyor |
| `hud-smoke.png`, `hud.log`, `hud-server.log`, `mergen-test-boot.log` | İzlenmiyor (git dışı); eski deneme çıktıları |

## 4. Depo içi: eski klasörler

| Klasör | İçerik | Öneri |
|---|---|---|
| `archive/2026-09-26/` (51 dosya, 1,6 MB) | 20 Eylül'den `index.html` yedekleri, eski yama betikleri | Git geçmişi zaten tutuyor; **kaldırılabilir** |
| `flows/` (6 dosya) | Eski akış şablonları (`moneyprinter-flow.js` dahil); yalnız `scripts/build.js` anıyor | **Kaldırılabilir** |
| `installer/` (6 dosya), `scripts/build.js` | Eski kurulum paketi betikleri; hiçbir yerde anılmıyor | Ürünleştirme yeniden ele alınacaksa tutun; yoksa kaldırılabilir |
| `policies/` (4 dosya) | Kodda anılmıyor | İçeriğine bakıp karar verelim |
| `studio/.venv/` | Depo içindeki eski Python ortamı (git dışı). Kullanılan ortam `skills/studio/.venv` | Siz silersiniz; önce `paths.js` önceliğini doğrularım |
| `apps/hud/assets/mergen-approvals.js`, `mergen-logo.png` | Hiçbir sayfa yüklemiyor | **Kaldırılabilir** |
| `scripts/hud-smoke.js` | Hiçbir yerde anılmıyor | **Kaldırılabilir** |

`playbooks/`, `revenue/`, `runbooks/`, `config/` kullanılıyor; dokunulmaz.

## 5. Depo içi: eskimiş belgeler

- `docs/PHASE-REPORTS/` altındaki 4–5 Ekim raporları Chatterbox, canary ve "weekend test" dönemini anlatıyor. Tarihçe olarak durabilir; istenirse `docs/arsiv/` altına toplanır.
- `docs/VOICE-PACK-EVALUATION.md`, `VOICE-PACK-REGISTRY.md`, `KOKORO-VOICE-DECISION-RECORD.md`, `EDGE-TTS-DECISION-RECORD.md`: bugünkü ses düzeni (Piper sesleri, yanıt diline göre seçim, Supertonic denemesi) bunlarda yok. Güncellenmeli ya da tek bir `docs/VOICE.md` altında birleştirilmeli.
- `docs/KONUSULUP-EKLENMEYENLER.md`: neredeyse tamamı kapandı; kalan maddeler `SESSION-HANDOFF.md` §7'ye taşınıp belge arşivlenebilir.

## 6. Depo dışı: `E:\MERGEN` altı (siz silersiniz)

| Yol | Ne | Öneri |
|---|---|---|
| `skills\chatterbox\` | Kaldırılan Chatterbox'ın modeli ve Python ortamı (4,98 GB) | **Silin** |
| `skills\MoneyPrinterTurbo\` | 9 Ekim'de kaldırılan eski video aracı | **Silin** |
| `skills\sdcpp\models\wan\` | Wan 2.1 video modeli (yaklaşık 6,7 GB); saniyelik klip 15 dakika sürdüğü için kullanılmıyor | Kullanmayacaksanız silin |
| `skills\sdcpp\*.zip` (2 dosya) | Kurulumdan kalan arşivler; içerikleri `bin\` altında açık | **Silin** |
| `skills\llm1.ps1`–`llm3.ps1`, `wk1.ps1`–`wk3.ps1`, `fw.ps1`, `fw.py`, `wtest.py` | Kurulum denemesi betikleri | İçeriklerine bakmadım; büyük olasılıkla silinebilir |
| `test-install\` | 30 Eylül kurulum denemesi (depo kopyası, ayrı `data`). Bu kabukta `MERGEN_HOME` hâlâ burayı gösteriyor | Silmeden önce `MERGEN_HOME` ortam değişkenini düzeltin |
| `mergen-os-selfdev\` | 29 Eylül "kendini geliştirme" kopyası; `services/self-dev.js` anıyor | Özellik kullanılmıyorsa silin |
| `build\` | Eski kurulum derlemesi: `MergenOS-Setup-2.1.0.exe`, Node arşivi, NSIS | **Silin** |
| `_paketA-yedek\`, `_core-safe-mode-backup\`, `_arsiv-proje-disi\`, `paket-a-v3.patch` | 26 Eylül – 1 Ekim elle alınmış yedekler | Git geçmişi var; **silin** |
| `_ops-state\` | 1 Ekim Tailscale durum dökümü | **Silin** |
| `repomix-output.xml` (21 MB), `setup-master.js`, `master.py`, `build-log.txt`, `voice-samples\`, `voice-samples*.log`, `skills-lock.json` | 14–28 Eylül kalıntıları | **Silin** |
| `EMERGENclaude-context\`, `.agents\` | Eski oturum bağlamı | İçeriğine siz bakın |
| `mergen-anahtarlar.ps1`, `mergen-rdp-ac.ps1` | Adından anahtar ve uzak masaüstü betikleri. **İçeriklerini okumadım** | Anahtar içeriyorsa silmeden önce anahtarların kasada olduğunu doğrulayın |
| `data\`, `vault\`, `backups\` (kök) | 18–27 Eylül; depo içindekilerden ayrı | Canlı veri olabilir; **dokunmayın**, önce birlikte bakalım |

**Ölçülen boyutlar (2026-10-10):**

| Yol | Boyut |
|---|---|
| skills/chatterbox | 4,98 GB |
| skills/sdcpp/models/wan | 6,4 GB |
| skills/MoneyPrinterTurbo | 1,99 GB |
| build | 721 MB |
| backups (kök) | 539 MB |
| mergen-os-selfdev | 49 MB |
| test-install | 47 MB |
| _arsiv-proje-disi | 43 MB |
| mergen-os/studio/.venv | 85 MB |
| mergen-os/dist | 36 MB |

İlk dört kalem silinirse yaklaşık 14 GB açılır. Karşılaştırma için: skills toplamı 32,6 GB (çoğu kullanılan modeller: görsel üretici 11,5 GB, yerel dil modeli 4,4 GB, Studio ortamı 2,7 GB); mergen-os/data 2,5 GB (canlı veri, dokunulmaz).

## 7. Önerdiğim sıra

1. **Hemen, risksiz (ben yaparım):** 1. grup (22 dosya), 3. gruptaki boş dosyalar, `archive/`, `flows/`, iki kullanılmayan HUD varlığı, `scripts/hud-smoke.js`. `CLAUDE.md` §9 buna göre kısalır.
2. **Kararınızla (ben yaparım):** 2. gruptaki ses karşılaştırma dosyaları, `installer/` + `scripts/build.js` + `dist/`, video dosyalarının depodan çıkarılması, belgelerin birleştirilmesi.
3. **Sizin sileceğiniz:** 6. grup. En çok yer açanlar: `skills\chatterbox`, `skills\sdcpp\models\wan`, `build`, `test-install`.

## Taşınanlar (2026-10-10)

Hiçbir şey silinmedi. Aşağıdakiler `E:\MERGEN\_silinecek-2026-10-10\` klasörüne taşındı (toplam yaklaşık 13,2 GB). Bir süre sorunsuz kullandıktan sonra bu tek klasörü silebilirsiniz; bir şey eksik çıkarsa aynı adla geri taşımak yeter.

- `skills\chatterbox`, `skills\sdcpp\models\wan`, `skills\sdcpp` altındaki iki kurulum arşivi
- `build`, `test-install`, `_paketA-yedek`, `_core-safe-mode-backup`, `_arsiv-proje-disi`, `_ops-state`, kökteki `voice-samples`
- `paket-a-v3.patch`, `repomix-output.xml`, `setup-master.js`, `master.py`, `build-log.txt`, `voice-samples.log`, `voice-samples2.log`, `skills-lock.json`
- Depo içinden (git dışı): `hud-smoke.png`, `hud.log`, `hud-server.log`, `mergen-test-boot.log`, `studio\.venv` (kullanılan ortam `skills\studio\.venv`; doğrulandı)

**Taşınamadı:** `skills\MoneyPrinterTurbo` (1,99 GB) "erişim reddedildi" verdi; bir dosyası açık ya da izni farklı. Yerinde duruyor; siz silebilirsiniz.

**Bilerek taşınmadı:** `skills` altındaki `llm1–3.ps1`, `wk1–3.ps1`, `fw.ps1`, `fw.py`, `wtest.py` (yerel model ya da uyandırma görevleri bunları çalıştırıyor olabilir; içeriklerine bakmadım).

Taşımadan sonra doğrulama: tam test paketi geçti (691 test), HUD ve yerel ses ucu yanıt veriyor.
