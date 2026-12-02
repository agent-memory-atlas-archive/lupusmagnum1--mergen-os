# Mergen OS — Güvenlik Modeli

## 1. İlkeler

- **Varsayılan kapalı / salt-okunur / taslak.** Dış etkili her eylem ayrı kullanıcı onayı ister. PC Use hizmetinin hazır olması masaüstü veya bulut veri izinlerini kendiliğinden açmaz.
- **Fail-closed.** Bilinmeyen araç, skill, bağlayıcı eylemi, uç nokta veya hedef engellenir.
- **Tek onay sistemi.** Tüm onaylar `approvals` tablosundaki onay kuyruğundan geçer. Skill platformu da bunu kullanır (`skill_run_approved`).
- **Gizli değer hiçbir yere yazılmaz.** Loglar, kanıt paketleri, exportlar, hafıza ve Trust Ledger notları redakte edilir. Kalan kalıp varsa yazma iptal edilir.
- **Dış içerik güvenilmezdir.** Web, PDF, e-posta, bağlayıcı ve MCP çıktıları injection firewall'dan geçer. Şüpheli içerik karantinaya girer ve araç yetkilendiremez.

## 2. Risk sınıfları

| Risk | Anlamı | Davranış |
|---|---|---|
| `read` | Okuma | Doğrudan çalışır |
| `internal` | Yerel kayıt/taslak | Doğrudan çalışır; shadow modda simüle edilir |
| `write` | Yerel veya hesap içi yazma | Onay kuyruğu; geri alınabilir araçlarda kullanıcı kalıcı izin verebilir |
| `external` | Dışarıya etki (gönderme, yayın) | Onay kuyruğu |
| `money` | Para, emir, ödeme | Onay kuyruğu; bazıları tamamen engelli |

Dış içerik okunduktan sonra (`tainted`) gelen bazı araç çağrıları onaya yükseltilir. Dış etkili ve geri alınamaz araçlar kalıcı izne kapalıdır.
Tarayıcı yalnızca Mergen'e ait, kişisel Chrome profilinden ayrı kalıcı profili kullanır. Genel web gezinmesi mümkündür; site içeriği güvenilmeyen kabul edilir. Bulut modele sayfa içeriği aktarımı varsayılan olarak tekil onay ister; kullanıcı PC Use ekranında profil kapsamlı açık izin verebilir. Form/gönderme, mesaj/paylaşım, ödeme/satın alma, yükleme/silme ve güvenlik ayarı değişiklikleri onay gerektirir. Sır/giriş bilgisi, ödeme veya dosya alanları otomasyonla doldurulamaz. Genel `browser_click` / `browser_type` her çağrıda onaylıdır; web sitesinin JavaScript etkileri tam güvenilir biçimde sınıflandırılamaz.

## 3. Kontrol düzlemleri

| Kontrol | Konum |
|---|---|
| Test modu (`MERGEN_TEST_MODE=1`): DB salt-okunur proxy, yan etkiler engelli | `core/safety.js`, `core/db.js` |
| Kill switch: tüm araç, skill ve onay yürütmesini durdurur | `core/guard.js` |
| Injection firewall: sinyal puanı → clean / suspicious / quarantine | `core/injection-firewall.js` |
| Gizli değer tarayıcı: repo, staged diff, metin; değer göstermez | `core/secret-scanner.js`, `scripts/secret-scan.js` |
| Politika simülatörü: bir aracın kanal ve koşula göre kararı | `core/policy-simulator.js` |
| Yapılandırma kayması: gitignore, Funnel, test modu, model politikası | `core/config-drift.js` |
| Kanıt paketleri: redakte, SHA-256 doğrulamalı | `core/proof-pack.js` |
| Retention: önce karantina, kalıcı silme yok | `core/retention.js` |
| Cost guard: bütçe dolarsa LLM çağrısı engellenir | `operator/cost-guard.js` |
| HUD oturumu: yerel/uzak ayrımı, CSRF, istek limiti, `local: true` route'lar | `core/session.js`, `hud/router.js` |
| Skill Release Gate: statik kaynak analizi (yasak modül, ağ, eval, kabuk, izinsiz require, dosya yazma) | `skills/release-gate.js` |

## 4. Kesinlikle ayrı onay gerektirenler

OAuth veya gerçek hesap bağlama · API anahtarı/token isteme, girme, saklama, dışa aktarma, rotate etme · e-posta, mesaj, DM, gönderi, bildirim gönderme · takvim yazma · Drive/Notion/GitHub/Slack yazma · YouTube/sosyal yükleme veya yayın · trade, emir, ödeme, cüzdan · dış servise hassas veri gönderme · kalıcı dosya silme · Windows servis, zamanlanmış görev, registry, firewall, kullanıcı, ağ veya Tailscale ayarı · Funnel/Serve değişikliği · localhost dışı tarayıcı yazma veya giriş · çalışan Mergen'i durdurma/yeniden başlatma · yeni bağımlılık, major yükseltme, `npm audit fix --force`, lockfile yeniden üretimi · `git reset --hard`, `git clean -fd`, force push · `.env`, `vault/`, `data/`, `backups/`, `logs/`, `node_modules/` silme/taşıma.

## 5. LLM politikası

Varsayılan `gemini-2.5-flash`. `gemini-2.5-pro` yalnızca açık `high_reasoning` seçimiyle. Otomatik veya sessiz fallback yoktur. Yerel/Ollama yalnızca `MERGEN_LLM_DEV=1` ve açık seçimle. Muse fail-closed. Gizli değer içeren mesaj açık onay olmadan buluta gitmez.

## 6. Skill güvenliği

- Manifest: aktif skill yalnızca `read/internal` ve dış etkisiz. `write+` ise `requiresApproval=true`. Yasak araçlar (`youtube_publish`, `trade_*`, `send_*`, kabuk vb.) `allowedTools` içine giremez.
- Policy: `network=false`, `cloudLLM=false`, `fsWrite` yalnızca izinli yerel çıktı klasörü.
- Çalışma: `ctx.tool` yalnızca izinli, mevcut ve `read/internal` araçları çağırır; her reddedilen çağrı kaydedilir.
- Pasif skill çalışmaz. Yükseltme için önce Release Gate gerekir. Pasif skill en fazla `draft-only` olur.
- Skills Compiler yalnızca `workspace/skill-drafts` altına taslak yazar; `skills/` klasörüne yazmaz.

## 7. Uzak erişim

Yalnızca Tailscale **Serve** (tailnet içi). **Funnel yasaktır** ve açılmaz. HUD `127.0.0.1` üzerinde dinler. Uzak oturumlar anahtar kaydedemez ve `local: true` route'ları kullanamaz.

## 8. Doğrulama

```bash
npm test
```

```bash
node scripts/secret-scan.js --repo
```

HUD > Güvenlik ve HUD > Geliştirici & Ops > Yayın hazırlığı kapısı.
