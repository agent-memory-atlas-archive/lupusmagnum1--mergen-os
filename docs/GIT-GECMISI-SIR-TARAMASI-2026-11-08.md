# Git Geçmişi Sır Taraması Raporu — 2026-11-08

Bu rapor, deponun açık kaynak / herkese açık yayına hazırlanması kapsamında tüm Git geçmişindeki (tüm dallar ve tüm commit'ler) potansiyel sır ve kimlik bilgisi sızıntılarını tespit etmek amacıyla salt-okunur olarak üretilmiştir.

> [!IMPORTANT]
> **Güvenlik Kuralı:** Değerler hiçbir şekilde tam metin olarak yazılmamıştır; yalnızca ilk 4 karakter ve maskeleme (`…****`) formatında sunulmuştur.
> Geçmişi yeniden yazma (`git filter-repo`, BFG, `rebase`, force push) veya anahtar rotasyonu bu aşamada **yapılmamıştır**; kullanıcı onayı ve kararı beklenmektedir.

---

## 1. Tarama Kapsamı ve Yöntemi

- **Tarih:** 2026-11-08
- **Taranan Dal Sayısı:** 14 yerel dal (`ajan/2026-11-08`, `claude/a11y-2026-11-08`, `claude/composio-genisletme-bc1eb4`, `feat/m1-migration`, `feat/m3-m4-ops-skills`, `feat/m5-m6-lang-site`, `feat/m7-i18n-wave`, `main`, `mergen/code-20261012-070341`, `mergen/code-20261015-020111`, `mergen/self-202609262245`, `mergen/self-202609271800`, `mergen/self-202609280855`, `mergen/self-202609280856`, `mergen/self-202609281325`, `mergen/self-202610190337`)
- **Taranan Toplam Commit:** 1127 commit
- **Taranan Veri:** Tüm Git geçmişi diff'lerindeki eklenen satırlar (`git log --all -p --no-color -U0`) ve silinmiş dosya adları (`git log --all --diff-filter=D --summary`)
- **Kullanılan Kurallar ve Kalıplar:**
  - `services/core/secret-scanner.js` kural seti (`google-api-key`, `google-oauth-secret`, `openai-key`, `anthropic-key`, `slack-token`, `github-token`, `aws-access-key`, `telegram-bot-token`, `private-key`, `jwt`, `mergen-api-key`, `generic-api-token`, `assignment-secret`)
  - Ek kalıplar: `sk-`, `sk-or-`, `AIza`, `ghp_`, `github_pat_`, `xox[bp]-`, `AKIA`, `-----BEGIN .* PRIVATE KEY-----`, Telegram bot token, `Bearer`, `password\s*[:=]`, `client_secret`, `refresh_token`
  - Hassas silinmiş dosya uzantıları ve adları: `.env*`, `*.pem`, `*.key`, `id_rsa`, `credentials*.json`, `token*.json`, `vault*`, `*.enc`, `*.sqlite`, `*.db`

---

## 2. Sonuç Özeti

- **Genel Durum:** ⚠️ **Gerçek bulgu var (2 commit)**
- **Gerçek Sızıntı Sayısı:** 2 adet (aynı Pexels API anahtarı, geçmiş commit'lerde 2 farklı eski dosyada)
- **Yanlış Pozitif Sayısı:** 31 adet (test fixture'ları, bilinçli sahte anahtarlar, yerel kasa testi sahte parolaları)
- **Silinmiş Hassas Dosya Taraması:** 1 dosya (`data/license.key` — sahte test lisansı: `MRGN-2026-XPRO-9999`)

---

## 3. Bulgu Tablosu

| Kural | Commit | Dosya:Satır | Maskeli Önizleme | Durum | Açıklama ve Öneri |
|---|---|---|---|---|---|
| `generic-api-token` | `1618b48` | `services/media-factory.js:276` | `7PaW…****` | **Gerçek Bulgu** | Pexels API anahtarı. İlgili dosya 2026-10-10 temizliğinde silinmiştir ancak Git geçmişinde yer almaktadır. Anahtar geçersiz kılınmalı/rotate edilmeli. |
| `generic-api-token` | `ca83c76` | `services/media-pipeline.py:24` | `7PaW…****` | **Gerçek Bulgu** | Aynı Pexels API anahtarı. Eski video hattında geçmiştir; dosya silinmiştir ancak geçmiştedir. |
| `silinmiş-dosya` | `ef2cf51` | `data/license.key` | `MRGN…****` | Yanlış Pozitif | Sahte lisans anahtarı (`MRGN-2026-XPRO-9999`); dosya repodan çıkarılmış ve ignore edilmiştir. |
| `generic-api-token` | `5b9d22f` | `tests/secret-scanner-generic.test.js:61` | `xY9k…****` | Yanlış Pozitif | Secret scanner için yazılmış sahte jenerik token test fixture'ı (`FAKE = 'Ab3' + ...`). |
| `openai-key` | `e87f26a` | `tests/adversarial-hud-overhaul.test.js:2464` | `sk-p…****` | Yanlış Pozitif | Prompt injection testinde kullanılan sahte `sk-proj-123456...` dizisi. |
| `assignment-secret` | `519bdfc` | `tests/local-vault.test.js:2357` | `GhSe…****` | Yanlış Pozitif | Yerel kasa birim testlerinde kullanılan sahte parola. |
| `assignment-secret` | `519bdfc` | `tests/local-vault.test.js:2391` | `GitL…****` | Yanlış Pozitif | Yerel kasa birim testlerinde kullanılan sahte parola. |
| `openai-key` | `d74b935` | `tests/proactive-pack.test.js:167` | `sk-a…****` | Yanlış Pozitif | Hassas veri filtresi birim testinde sahte anahtar (`sk-abc...`). |
| `openai-key` | `d74b935` | `tests/proactive-pack.test.js:197` | `sk-a…****` | Yanlış Pozitif | Hassas veri filtresi birim testinde sahte anahtar. |
| `openai-key` | `09a73d1` | `tests/accounts.test.js:469` | `sk-a…****` | Yanlış Pozitif | Hesap kasası birim testinde sahte anahtar. |
| `assignment-secret` | `09a73d1` | `tests/password-managers.test.js:534` | `CokG…****` | Yanlış Pozitif | Bitwarden içe aktarma testinde sahte parola fixture'ı. |
| `assignment-secret` | `3d456f2` | `tests/connections-overview.test.js:100` | `cok-…****` | Yanlış Pozitif | Bağlantı genel bakış testinde sahte test sabiti (`cok-gizli...`). |
| `generic-api-token` | `84f3310` | `tests/screen-read.test.js:393` | `a1B2…****` | Yanlış Pozitif | OCR / ekran okuma testinde sahte anahtar maskeleme testi. |
| `openai-key` | `bbda926` | `tests/automation-candidates.test.js` | `sk-t…****` | Yanlış Pozitif | Otomasyon adayları testlerinde sahte test anahtarı değeri. |
| `github-token` | `bbda926` | `tests/automation-candidates.test.js` | `ghp_…****` | Yanlış Pozitif | Otomasyon adayları testlerinde sahte token değeri. |
| `assignment-secret` | `bbda926` | `tests/automation-candidates.test.js` | `ghp_…****` | Yanlış Pozitif | Otomasyon adayları testlerinde sahte token ataması. |
| `openai-key` | `bbda926` | `tests/skill-factory-lifecycle.test.js` | `sk-t…****` | Yanlış Pozitif | Skill fabrikası yaşam döngüsü testlerinde sahte test anahtarı. |
| `openai-key` | `5d9dab5` | `tests/skill-factory-lifecycle.test.js` | `sk-t…****` | Yanlış Pozitif | Skill fabrikası yaşam döngüsü testlerinde sahte test anahtarı. |
| `openai-key` | `20419d8` | `tests/automation-candidates.test.js` | `sk-t…****` | Yanlış Pozitif | Otomasyon maskeleme testlerinde sahte test verisi. |
| `github-token` | `20419d8` | `tests/automation-candidates.test.js` | `ghp_…****` | Yanlış Pozitif | Otomasyon maskeleme testlerinde sahte test verisi. |
| `assignment-secret` | `20419d8` | `tests/automation-candidates.test.js` | `ghp_…****` | Yanlış Pozitif | Otomasyon maskeleme testlerinde sahte test verisi. |
| `openai-key` | `2d56873` | `tests/f3-ops-llm.test.js:370` | `sk-a…****` | Yanlış Pozitif | `policy.looksSensitive` fonksiyonu testi için sahte anahtar. |

---

## 4. Kullanıcı Kararı Gerektiren Eylemler

Proje politikası (§3 ve A3 devir yönergesi) uyarınca ajan geçmişi yeniden yazamaz ve anahtarları kendi kendine değiştiremez. Aşağıdaki iki adım **kullanıcının onay ve kararına** sunulmuştur:

1. **Anahtar Rotasyonu:**
   - İlgili Pexels API anahtarının (`7PaW…****`) Pexels geliştirici kontrol panelinden iptal edilmesi (revoke) ve gerekiyorsa yenilenmesi.
2. **Git Geçmişi Temizliği (Repo Açılmadan Önce):**
   - Depo herkese açık hâle getirilmeden önce, `1618b48` ve `ca83c76` commit'lerindeki ilgili satırların veya bu dosya geçmişlerinin `git filter-repo` / BFG Repo-Cleaner ile geçmişten arındırılması kullanıcı onayıyla planlanabilir.
