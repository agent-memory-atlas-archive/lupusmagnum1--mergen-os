# Jarvis → Mergen OS Karşılaştırması (Temiz Oda Analizi)

> **TEMİZ ODA KURALI (pazarlık yok):** Jarvis (`usejarvis.dev`) **Jarvis Source Available License 2.0 (RSALv2 tabanlı)** lisanslıdır ve açık kaynak değildir. Jarvis'in kaynak kodu **açılmaz, okunmaz, kopyalanmaz, uyarlanmaz veya çevrilmez.** Bu belge yalnız kamuya açık ürün/README davranış tariflerine dayanır; Mergen OS'a eklenecek her özellik Mergen'in kendi AGPL mimarisiyle, mevcut modülleri genişleterek yazılır (`CLAUDE.md` §2).

## Doğrulanmış Karşılaştırma Tablosu (2026-11-21)

| Davranış (ürün/README tarifi) | Mergen OS'taki doğrulanmış durum (`dosya:satır`) | Karar |
|---|---|---|
| Sabit adımlı workflow: araç + AI adımı + onay durağı; elle/zamanlı/olay/webhook tetikleyici | **VAR:** `services/operator/flows.js:64` (`validate`), `flows.js:142` (`requestEnable`), `flows.js:182` (`resumeTool`), koşullu adım (`when`), `calendar_end`/`webhook`/`file_new`/`mail_new` tetikleyicileri | VAR |
| Biten çalışmayı adım adım inceleme | **VAR:** `services/operator/flows.js:249` (`runDetail`), `flows.js:258` (`runList`) | VAR |
| Yeniden başlatmayla yarıda kalan onaylı/çalışan iş "çözülmemiş" görünür, asla kendiliğinden tekrar çalışmaz; kullanıcı "bir kez çalıştır" (yeni onayla) ya da "kapat" der | **EKSİK:** `flows.js` çalışmalarını `ops_state`'te tutar ancak açılışta `running` kalanları `interrupted` işaretleyen boot adımı yok. `services/core/jobs.js:5` bellek içi ("süreç kapanınca bekleyen işler düşer"). Onaylı araç yürütmesinin açılışta yakalanan "yürütülüyor" izi yok. | **J1** |
| Acil Duraklat (eylemler bekletilir, Devam ile sürer) ≠ Kill (çalışanı da durdurur) | **EKSİK:** `services/core/guard.js:58-60` yalnız `killed()` / `setKill()` içerir; bekletici `paused()`/`setPaused()` yok. | **J2** |
| Tekrarlayan işi sohbette tarif edip workflow taslağı kurma | **KISMİ:** `services/operator/flows.js:142` yalnız yerel HUD'dan etkinleştirilir (`flow_enable` `internalOnly`); `services/operator/workflow-advisor.js` yalnız hazır şablon önerir. Sohbetten `flows.validate` uyumlu taslak üreten `flow_draft` aracı yok. | **J3** |
| Tek tanı/durum CLI'ı (`mergen doctor`: durum, yarıda kalanlar, test raporu, yedek yaşı, log hataları, disk) | **KISMİ:** Ayrı betikler var (`scripts/self-test.js`, `scripts/db-backup.js`, `scripts/migrate-export.js`, `services/operator/health-scan.js`), tek salt-okunur `scripts/mergen-doctor.js` yok. | **J4** |
| Sade izin dili (izin ver / onay iste / engelle) | **KISMİ:** `services/core/action-permissions.js:11-39` ve `standing-approvals.js` K0–K4 katmanlarını uygular; arayüzde teknik katman kodları yerine sade etiket eşlemesi tek kaynakta (`PLAIN_LABELS`) değil. | **J5** |
| Salt-okunur workflow akış görünümü | **YOK** (görünüm işi; `CLAUDE.md` §2 gereği J1–J5 sonrası kullanıcıya "gerçekten gerekli mi?" sorulur). | **J6 (isteğe bağlı)** |
| Owner-only mesajlaşma kanalı (boş izin listesiyle açılmaz) | **VAR:** `services/telegram-bridge.js:2,14,23,70` (`TELEGRAM_ALLOWED_CHAT_ID`) | VAR |
| Kalıcı hafıza ve hedefler | **VAR:** `services/core/contextual-mind/`, `services/operator/goals.js`, `services/revenue/goals.js` | VAR |
| Tekrarlayan işi yakalayıp otomasyon önerme | **VAR:** `services/operator/routine-miner.js`, `services/operator/workflow-advisor.js`, `services/operator/suggestions.js` | VAR |
| Yüzen masaüstü yardımcısı, ses, uyandırma sözcüğü | **VAR:** Nixy (`services/companion-runtime.js`, `sidecars/companion.py`), Hey Mergen (`services/wake-runtime.js`) | VAR |
| Telemetri varsayılan kapalı / veri bilgisayarda kalır | **MERGEN ARTISI:** Yerel SQLite, varsayılan telemetri yok, dışarı çıkan veri sayacı (`services/core/egress-log.js`). `docs/LAUNCH-PLAN.md` §1'e eklendi. | Avantaj |

## Ertelenenler (Bu Görevde Yazılmaz)
- Düzenlenebilir görsel workflow tuvali
- Birden çok masaüstünü tek beyne bağlama
- Discord kanalı (Composio Discord okuma zaten var)
- Birleşik "Fırsatlar" ekranı
- Workflow sürüm geçmişi
