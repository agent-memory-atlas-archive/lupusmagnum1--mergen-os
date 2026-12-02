# Mergen OS - Mevcut Durum ve Oturum Devir Raporu

**Tarih:** 2026-10-15  
**Konum:** `E:\MERGEN`  
**Hedef:** OpenRouter Free tier ile sıfır API maliyeti, temiz çalışma alanı ve güvenli geliştirme devamlılığı.

---

## 1. Bu Oturumda Tamamlanan İşler

### A. Alan ve Kopya Temizliği (~500+ MB Kazanç)
1. **`mergen-os-selfdev/` klasörü tamamen silindi:**
   - Bozuk git worktree ve eski kopya kaldırıldı (~45+ MB).
   - İçindeki 37 MB `dist/mergen-os.exe`, 6.9 MB `promo-video.mp4`, `archive/` ve ölü test script'leri (`inject-test.js`, `test-hud-flow.js`, `trigger-test.js`) temizlendi.
   - `git worktree prune` çalıştırıldı.
   - `mergen/self-202609281325` dalı korundu (üzerindeki `affce17` commiti git geçmişinde güvenli).
2. **Kök `backups/` tekilleştirildi:**
   - `backups/2026-09-27_0250/` açılmış klasörü (2423 dosya), `mergen-backup-2026-09-27_0250.zip` arşiviyle birebir eşleştiği ve zip bütünlüğü doğrulandıktan sonra silindi.
3. **Manuel checkpoint temizliği:**
   - `mergen-os/backups/manual/` altındaki 44 checkpoint'ten en eski 34'ü silindi, en yeni 10 tanesi korundu: **525 MB → 220 MB** (~305 MB kazanç).
   - `mergen-os/backups/auto/` (son 7 gün rotasyonu) korundu.
4. **Dokümantasyon düzenlemesi:**
   - Kök dizindeki `Yedeği geri yüklemek için aşağıdaki.txt` → `mergen-os/docs/BACKUP-RESTORE.md` konumuna taşındı ve git'e commitlendi (`de7203e`).

### B. Bağımlılık ve Kod Hijyeni
1. **Kullanılmayan paketler kaldırıldı:**
   - `node-os-utils` (aynı işi `services/hardware-monitor.js` yerleşik `node:os` ile yapıyor) kaldırıldı.
   - `pdf-parse` (aynı işi `services/attachments.js` -> `studio/attach_read.py` Python sidecar ile yapıyor) kaldırıldı.
2. **Sürüm senkronizasyonu:**
   - `mergen-os/package.json` sürümü `app.js` VERSION ile eşitlendi: **`3.0.0`**.

---

## 2. LLM / OpenRouter Free Yapılandırması ve Maliyet Koruması

Kullanıcının OpenRouter API kredilerinin tükenmemesi için gereken politikalar:

### Mergen OS İçi Durum
- **Mevcut Kayıt (`ops_state.llmSelection`):**
  ```json
  {
    "version": "model-policy/2",
    "default": { "provider": "openai_compat", "model": "openrouter/free" },
    "highReasoning": { "provider": "openai_compat", "model": "deepseek/deepseek-v4-flash-0731" },
    "sensitive": null,
    "fallback": [{ "provider": "openai_compat", "model": "deepseek/deepseek-v4-flash-0731" }]
  }
  ```
- **ÖNEMLİ RİSK:** Mevcut seçimde `highReasoning` ve `fallback` için `deepseek/deepseek-v4-flash-0731` tanımlı. Mergen OS'te `isComplexTask()` karmaşık görev algıladığında bu **ücretli** modele otomatik yönlendirme yapar ve 429 yanıtında yine bu ücretli yedek denenir.
- **SIFIR MALİYET İÇİN YAPILMASI GEREKEN (Önerilen Mergen Ayarı):**
  - `fallback` zinciri **boş** (`[]`) olmalı veya sadece ücretsiz varyantlara yönlenmeli.
  - `highReasoning` modeli de `openrouter/free` veya ücretsiz listedeki bir modele (`meta-llama/llama-3.3-70b-instruct:free`, `google/gemini-2.0-flash-exp:free` vb.) çekilmeli.
  - Bu sayede karmaşık görev yönlendirmesi veya 429 hataları asla ücretli bakiyeden harcamaz.

### Continue / VS Code Durumu
- `docs/CONTINUE-HANDOFF.md` uyarınca:
  - Model zaten `openrouter/free` olarak tanımlı.
  - Başlatma betiği: `%USERPROFILE%\.continue\Launch-Mergen-Continue.ps1`.
  - Anahtar Windows DPAPI kasasından güvenli çözülür ve sadece ilgili VS Code profiline geçici ortam değişkeni olarak verilir.

### Claude Masaüstü / Gateway Durumu
- Claude Desktop üzerinden OpenRouter Gateway kullanırken, OpenRouter paneli üzerinden anahtara **0 $ kredi limiti / harcama sınırı** (spend limit) koymak en kesin güvenliktir.
- Model çağrılarında model adının `:free` sonekine sahip modeller (`openrouter/free`, `meta-llama/llama-3.3-70b-instruct:free` vb.) olduğundan emin olunmalıdır.

---

## 3. Açık Kalan Geliştirme Maddeleri (Kaldığımız Yer)

1. **Mergen OS içi LLM seçimini %100 ücretsiz yapmak:**
   - `highReasoning` ve `fallback` rollerindeki ücretli DeepSeek modelini kaldırmak (`fallback: []`, `highReasoning: { provider: 'openai_compat', model: 'openrouter/free' }`).
2. **README.md eksikliği:**
   - `mergen-os/README.md` oluşturulmalı (kurulum adımları, `npm start`, test çalıştırma, HUD portu).
3. **Basit CI/Workflow:**
   - GitHub Actions test pipeline'ı eklenebilir (`npm test`).
4. **`mergen-rdp-ac.ps1` iyileştirmesi:**
   - Güvenlik duvarı kurallarını toptan kapatıp yeniden açmak yerine, doğrudan 3389 numaralı portu Tailscale subnet'iyle (`100.64.0.0/10`) sınırlayan idempotent bir yapı kurulmalı.
5. **`app.js` mikro temizlik:**
   - `app.js:175` erken `services.crew` kontrolü ve `app.js:249` `if (false)` ölü bloğu temizlenebilir.

---

## 4. Hızlı Komutlar
- **Mergen'i başlat:** `start-mergen.cmd` veya `node app.js`
- **Testleri çalıştır:** `npm test`
- **HUD arayüzü:** `http://127.0.0.1:8080/` (veya yapılandırılan port)
