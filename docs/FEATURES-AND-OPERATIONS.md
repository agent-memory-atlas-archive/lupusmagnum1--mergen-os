# Mergen OS — Özellikler ve Operasyon Rehberi

Bu belge F0–F7 turunda ve master direktif Faz 0–9'da eklenen veya sıkılaştırılan modülleri anlatır. Ayrıntı: `ARCHITECTURE.md`, `SECURITY-MODEL.md`, `CONTEXTUAL-MIND.md`, `SKILL-DEVELOPMENT-GUIDE.md`, `RECOVERY-RUNBOOK.md`, `PRODUCT-EDITIONS.md`, `MANUAL-SETUP-CHECKLIST.md`, `KNOWN-LIMITATIONS.md`. Secret, token, gerçek alan adı veya kişisel bilgi içermez.
Genel ilke: **riskli izinler varsayılan kapalı / salt-okunur / yalnızca taslak**. PC Use oturumu Mergen ile açılır, fakat masaüstü kontrolü ve bulut sayfa-içeriği paylaşımı ayrı izin ister. Dış etkili her eylem kullanıcı onayı ister. Bilinmeyen araç, uç nokta veya bağlayıcı eylemi **engellenir** (fail-closed).

---

## 1. Modül durumu

Her modül HUD'de şu durumlardan biriyle gösterilir (`services/core/module-status.js`):

| Durum | Anlamı |
|---|---|
| `disabled` | Kullanıcı kapattı veya varsayılan kapalı |
| `unconfigured` | API anahtarı, OAuth veya hesap bağlantısı yok (HUD "Sonraki adım"ı gösterir) |
| `available` | Araçlar politika olarak yüklü, ama hesabın bağlı olduğu **doğrulanmadı** |
| `degraded` | Bağlantı, hizmet veya politika hatası; araç açılmaz, Mergen çalışmaya devam eder |
| `connected-readonly` | Hesap bağlantısı doğrulandı; yalnızca okuma araçları açık |
| `draft-only` | Okuma + yerel/taslak; dış yazma yok |
| `approval-required` | Hesap bağlı; dış yazma araçlarının her biri onay kuyruğuna gider |
| `active` | Onaysız dış etkili çalışma. **Hiçbir modülde varsayılan değildir**; görünürse her zaman uyarı metniyle gösterilir |

`connected-readonly`, `draft-only`, `approval-required` ve `active` yalnızca gerçek hesap doğrulamasıyla gösterilir. Bu sürümde doğrulama sinyali olarak yalnızca Composio'nun "Bağlantıyı test et" sonucu (hesap aktif) sayılır. Araç listesinin yüklenmesi, yerel sunucunun cevap vermesi veya kayıtlı bir token doğrulama değildir.

| Modül | HUD | Varsayılan durum | Faz |
|---|---|---|---|
| Uzak erişim (Tailscale Serve + oturum) | `/remote` (yalnızca yerel), giriş `/login` | Oturum koruması açık; Funnel kapalı | F1 |
| Bağlantılar: Gmail, Takvim, Drive | `/integrations` | `unconfigured` | F2 |
| Bağlantılar: Notion, GitHub, Slack | `/integrations` | `unconfigured` | F2 |
| Gelir & Operasyon | `/operations` | Salt-okunur pano | F3 |
| Dil modelleri / Yerel LLM | `/llm` | Gemini; yerel model kapalı | F3 |
| Uzun video hattı | `/longform` | Hiçbir iş kendiliğinden başlamaz | F4 |
| Sosyal medya taslak ve analiz | `/social` | Yalnızca taslak | F5 |
| PC Use | `/pcuse` | Mergen çalışma oturumu otomatik; masaüstü izinleri kapalı | F6 |
| Safe Core: secret tarayıcı, injection firewall, politika simülatörü, drift, kanıt paketi, retention | `/safety` | Aktif (salt-okunur analiz; retention önce karantina) | D1 |
| Contextual Mind | `/mind` | Aktif; dış içerik karantinada, secret yazılmaz | D2 |
| Daily Operator: brifing, workflow sağlığı, kurtarma, cost guard, canary, prova, bağlayıcı denetimi | `/operator` | Aktif (salt-okunur; bütçe dolunca LLM engellenir) | D3 |
| Creator & Revenue: kalite kapısı, türevler, radar, gelir atfı, teklif, paper trading analizi | `/creator` | Yalnızca taslak/salt-okunur | D5 |
| Developer & Ops: repo koruyucu, release gate, runbook, araç tanısı | `/devops` | Salt-okunur | D6 |
| Skill platformu (25 aktif + 13 pasif) | `/skills` | Aktif skill'ler read/internal; pasifler çalışmaz | D7 |
| Shadow gözlemcisi | `/skills` | Kapsam seçilmeden kapalı; yalnızca öneri | D7 |
| Namespace, sürüm manifestleri, Offline Survival, yerel export ve paket | `/privacy` | Aktif; lisans/ödeme bağlı değil | D8 |

---

### HUD vNext (ana ekran)

- **Üst bar:** saat + yerel tarih, telemetri şeridi (CPU/RAM yüzdesi: Mergen donanım izleyicisi, 2 sn; GPU: `nvidia-smi`, yoksa `Unavailable`), araç çubuğu ve **More** menüsü (sayfa bağlantıları). Sığmazsa önce etiketler, sonra ikincil öğeler gizlenir; üst üste binmez.
- **Kartlar:** her sütun iki eşit satır; sığmayan içerik kart içinde kayar.
- **Sohbet kapsülü:** orta sütunda, giriş alanından yukarı açılır; kartlara ve orba binmez; onay kuyruğu sohbet açıkken de açılır.
- **Orb:** sağlık halkası (`SYSTEM STABLE` / `ACTION REQUIRED` / `GUARD ACTIVE` / `TELEMETRY UNAVAILABLE`), imlece hafif yönelme (hareket açıkken, fareyle), bağlamsal hatlar.
- **NOW / NEXT / NEEDS YOU** dock'u: guard, gerçek `next_run` ve bekleyen onay sayısından.
- **Video Studio:** HUD içi galeri + yalnızca yerel önizleme (`/api/video/:id/file`), sessiz; render/yayın yok.
- **Komut paleti:** Ctrl/Cmd+K; yalnızca HUD içi güvenli komutlar. Riskli işlem çalıştırmaz.
- **Ayarlar (dişli):** dil (12 dil, İngilizce varsayılan), hareket (On/Reduced/Off), yoğunluk (Calm/Standard/Dense), Developer View, tarayıcı bildirimleri (varsayılan kapalı; izin yalnızca butona basınca istenir). Hepsi yalnızca bu tarayıcıda saklanır; scheduler, ajan, trade, bağlayıcı veya LLM davranışını değiştirmez.
- **Brifing görünüm modları** (Normal/Focus/Quiet/Review): yalnızca vurgu. Eski MODE (gerçek bildirim modu) ve ENERGY (ajana komut) çipleri ana ekrandan kaldırıldı; bildirim modu mobil HUD'de kalır.
- Sohbette `Set HUD language to English` / `HUD dilini Türkçe yap` gibi komutlar ajana gitmez, yalnızca HUD dilini değiştirir.

## 2. Açma/kapama yönergesi

| Ne | Nasıl açılır | Nasıl kapatılır |
|---|---|---|
| Güvenli test modu | Yalnızca o süreç için `MERGEN_TEST_MODE=1` ile başlatın. Kalıcı ortam değişkeni olarak **ayarlamayın**. | Değişken olmadan başlatın |
| Uzak HUD (telefon) | `/remote` sayfasındaki `tailscale serve` komutunu siz çalıştırın; telefondan girişte tek kullanımlık eşleştirme kodu kullanın | `/remote` sayfasındaki geri alma komutu; "Tüm uzak oturumları kapat" |
| HUD oturum koruması | Varsayılan açık | `MERGEN_HUD_SESSION=0` (yalnızca uyumluluk/geri alma için) |
| Bağlantı servisi | `/integrations` > Etkinleştir > Bağla (onay ister) | Bağlantıyı kes / Yerel yapılandırmayı iptal et |
| Servis izin seviyesi | `/integrations` > seviye: salt-okunur / okuma+taslak / onaylı yazma | Aynı yer |
| Yerel LLM | Mergen'i `MERGEN_LLM_DEV=1` ile başlatın, sonra `/llm` > Yerel sunucu / Ollama (onay penceresi). Seçim bellekte tutulur. | `/llm` > Gemini, veya yeniden başlatma |
| Gemini Pro (zor görev) | HUD `/command` isteğinde `tier: "high_reasoning"` | Varsayılan: Flash |
| Uzun video otomatik haftalık senaryo | `/longform` > haftalık kutusu (açık onay sayılır) | Kutuyu kaldırın |
| PC Use | `/pcuse` > PC Use'u aç (onay penceresi); çalışma oturumu Mergen ile otomatik başlar | PC Use'u kapat / DURDUR / kill switch |
| Kill switch | HUD veya mobil HUD > EMERGENCY STOP (büyük onay penceresi) | Aynı düğme |
| Skill modu | `/skills` > skill > Release Gate > Yayınla > mod (onay penceresi) | Aynı yer > `disabled` |
| Shadow gözlem kapsamı | `/skills` > kapsam kutuları > Kaydet (onay penceresi) | Kutuları kaldırıp kaydedin |
| Aktif namespace | `/privacy` > Aktif yap (onay penceresi; yeniden başlatmada geçerli) | `personal`'ı aktif yapın |
| LLM bütçesi | `/operator` > Maliyet | Aynı yer |

---

## 3. Gerekli hesap ve anahtarlar

Anahtarlar **yalnızca** HUD Kurulum sayfasından, açık onay penceresiyle şifreli kasaya kaydedilir. `.env` dosyasına düz metin secret yazılmaz. Uzak (telefon) oturumdan anahtar kaydedilemez.

| Servis | Gerekenler |
|---|---|
| Gemini | Google AI Studio API anahtarı |
| Gmail / Takvim / Drive | Google Cloud OAuth istemcisi (Desktop app) kimliği ve sırrı + `skills/workspace` altında kurulu `workspace-mcp` + kullanıcının OAuth onayı |
| Notion / GitHub / Slack | Composio hesabı ve API anahtarı + her servis için kullanıcının OAuth onayı |
| YouTube | Aynı Google OAuth istemcisi + kanal bağlama onayı (yükleme/yayın her seferinde ayrıca onaylı) |
| Instagram (Meta) | Meta geliştirici uygulaması, profesyonel hesap, sayfa token'ı (yalnızca yanıt/DM taslak + onay) |
| TikTok, X | Bu sürümde entegrasyon yok; yalnızca taslak |
| Stok medya (Studio) | Pexels ve/veya Pixabay anahtarı |
| Tailscale | Bu bilgisayar ve telefon aynı tailnet'te |

---

## 4. Veri akışı

- **Google (Gmail, Takvim, Drive) — yerel workspace-mcp:** Bu bilgisayar ile Google API arasında doğrudan. Composio'dan **geçmez**. Kimlik dosyaları `data/google-creds` altında (Git dışı).
- **Notion, GitHub, Slack — Composio:** İstekler Composio sunucuları üzerinden gider. Oturum yalnızca bu üç toolkit'le ve küçük bir araç allowlist'iyle (en fazla 20 araç) sınırlıdır. `direct_tools` / `preload: "all"` kullanılmaz. Meta araçlar (arama/çoklu yürütme) Mergen'de kaydedilmez. Bağlantı yönetimi ve sandbox oturuma verilmez. Oturum açılamazsa servis `degraded` (Hatalı) görünür ve Mergen çalışmaya devam eder.
- **LLM:** Varsayılan Gemini (bulut); yazılan metin Google'a gider. API anahtarı, `parola=...` veya geçerli kart numarası gibi gizli değer içeren mesajlar, açık onay olmadan buluta gönderilmez. Muse Contributor kapalıdır, API çağrısı yoktur.
- **Gelir panosu:** Yalnızca yerel veritabanını okur; dış API çağırmaz.
- **Uzun video:** Kaynaklar kullanıcı URL'leri ve YouTube arama sonuçlarıdır (yalnızca referans). Medya Pexels/Pixabay'den, yerel AI'dan veya Mergen kartlarından gelir. Her videonun klasöründe `provenance.json` ve `media_manifest.json` bulunur.
- **Skill'ler:** Doğrudan ağ veya bulut LLM kullanmaz. Yalnızca izinli yerel modülleri ve read/internal araçları çağırır. Çalışmalar `skill_runs` ve `trust_ledger` tablolarına redakte yazılır.
- **Namespace:** `demo` ve `customer-*` hafızası bulut bağlamına girmez. Export ve paketler yalnızca yereldir (`data/exports`, `data/skill-packages`).
- **PC Use:** Kanıtlar (günlük, ekran görüntüleri, yedekler) `data/pcuse` altında yerelde kalır. Ekran görüntüsü yalnızca ayrı onayla buluta gider.
- **Alt süreçler:** `process.env` toplu aktarılmaz; izin listesi `policies/SAFE-MODE-NOTES.md` içinde.

---

## 5. Onay gerektiren eylemler (dış etki sınırları)

Aşağıdakiler **her seferinde** ayrı kullanıcı onayı ister (onay kuyruğu veya onay penceresi):

- E-posta gönderme, Gmail etiket değiştirme
- Mesaj, DM, yorum yanıtı, gönderi paylaşma (Slack, Instagram, YouTube)
- Takvim etkinliği veya görev oluşturma/değiştirme/silme
- Drive, Notion, GitHub yazma (dosya/sayfa/issue/PR/yorum/merge/push)
- OAuth bağlantısı başlatma (`integration_connect`, `youtube_connect`, eski `/api/workspace/auth` ve `/api/composio` uçları)
- API anahtarı/token kaydetme (onay penceresi; değer onay kuyruğuna veya DB'ye yazılmaz)
- Trade ayarı/mod değişikliği, emir, gerçek parayla moda geçiş
- YouTube/sosyal yükleme veya yayın
- `run_powershell`, dosya yazma/silme, self-dev branch işlemleri
- Tarayıcıda tıklama/yazma, sayfadan secret yakalama
- Ekran görüntüsünün buluta gönderilmesi
- Gelir/operasyon dışa aktarımı (yalnızca `data/exports` altına)
- Uzun video render'ı (onay penceresi: tahmini süre ve disk ihtiyacı)
- PC Use: her düzenleme; her silme için **iki** ayrı onay (karantina; kalıcı silme yok); her tarayıcı görevi; her ekran görüntüsü

**Engellenen** (onayla bile açılmayan) işlemler:
- Composio'da tabloda olmayan veya yıkıcı fiiller (DELETE/ARCHIVE/TRANSFER…) ve `COMPOSIO_*` meta araçları
- Özel MCP bağlayıcılarında açıkça read-only olmayan araçlar
- PC Use'da izinsiz genel masaüstü, kabuk, özel/yerel ağ adresleri, registry, servis, zamanlanmış görev, uygulama indirme

Zamanlanmış bir workflow kendi içinden yeni workflow oluşturamaz. Aynı adla ikinci etkin workflow da oluşturulmaz.

---

## 6. Tailscale Serve ve Funnel farkı

- **Serve (tailnet only):** HUD yalnızca sizin Tailscale ağınızdaki cihazlara açılır. Mergen bu yolu destekler. Uzak istekler oturum, CSRF ve istek limitiyle korunur.
- **Funnel:** Bir hizmeti **herkese açık internete** yayınlar. Mergen'de **yasaktır**. Bu turda açık bulunan Funnel kapatıldı (443 → 127.0.0.1:8766). Önceki yapılandırma, Git dışındaki `E:\MERGEN\_ops-state\` klasöründe saklanır. `/remote` sayfası Funnel açık görünürse kırmızı uyarı verir.
- HUD her zaman `127.0.0.1` üzerinde dinler. Dış arayüze bağlanmak için `HUD_HOST` + en az 24 karakterlik `HUD_TOKEN` gerekir; token yoksa HUD `127.0.0.1`'e geri düşer.

---

## 7. Geri alma adımları

Her faz ayrı bir commit'tir (commit listesi için `git log --oneline`). Tek bir fazı geri almak için:

```bash
git revert <commit-hash>
```

- **DB:** Her fazdan önce doğrulanmış yedek alındı (`backups/manual/<zaman>-pre-fN/`; ham kopya + SHA-256 + tutarlı snapshot + integrity_check). Geri yüklemek için Mergen'i durdurup `mergen.snapshot.db` dosyasını `data/mergen.db` olarak elle kopyalayın (önce mevcut dosyayı yedekleyin).
- **Yeni yedek almak için:** `node scripts/db-backup.js <etiket>`
- **Funnel:** Yeniden açılmaz. Önceki durum kayıtlıdır ama Mergen kurallarına aykırıdır.
- **Uzak erişimi tamamen kapatmak için:** `tailscale serve --https=8443 off`
- **Oturum katmanını devre dışı bırakmak için (acil uyumluluk):** `MERGEN_HUD_SESSION=0`
- Bu turda `git reset --hard`, `git clean` veya geçmiş yeniden yazma kullanılmadı.

---

## 8. Bilinen sınırlamalar

Güncel ve tam liste: `KNOWN-LIMITATIONS.md`.


- Uzak oturumlar bellekte tutulur; Mergen yeniden başlayınca telefonda yeniden giriş gerekir.
- Composio araç adlarının fiil tablosuyla eşleşmesi bu sürümde gerçek bir hesapla doğrulanmadı (OAuth yapılmadı). Eşleşmeyen araçlar engellenir. Gerçek bağlantıdan sonra `/integrations` araç sayısını kontrol edin.
- Google hesap yetkisi ilk okuma isteğinde doğrulanır. "Bağlantıyı test et" yalnızca yerel sunucuyu yoklar.
- Uzun video render seslendirmesi şu an yalnızca İngilizcedir; Türkçe senaryo yazılabilir ama render edilemez. Müzik ve ekran görüntüsü medyası "incele" risk etiketlidir.
- Uzun video kaynak toplama YouTube arama sayfasına dayanır. Erişilemezse kullanıcı URL'si gerekir; kaynaksız senaryo yazılmaz.
- LLM maliyetleri liste fiyatı tahminidir.
- Gelir: platform senkronu yalnızca Gumroad ürün satışlarından gelir. Diğer kalemler "kaydedilmiş/doğrulanmamış"tır. Tahmini gelir gösterilmez.
- TikTok ve X entegrasyonu yoktur (yalnızca taslak). Instagram yalnızca yanıt/DM taslağı + onay.
- PC Use diff önizlemesi basit bir ortak-baş/son karşılaştırmasıdır. Uygulanan içerik tam dosyadır; yedek alınır.
- Tüm canlı alt süreçler (PowerShell aracı, kasa, Chrome, self-dev git, video-factory, watchdog, Studio, Workspace, TTS) izin listeli ortamla başlatılır; bağlı olmayan eski modüller (pc-controller, pc-agent-bridge, media-*) kapsam dışıdır ve çalıştırılmaz.
- Çalışan Mergen süreci yeniden başlatılana kadar bu değişiklikler etkin değildir.
- 60 kopya "Canlı Piyasa/Akış Güncellemesi" workflow'u **devre dışı** bırakıldı (silinmedi). Kimlik listesi ve geri alma SQL'i: `backups/manual/*-pre-workflow-cleanup/disabled-workflow-ids.json`.

---

## 9. Testler

```bash
npm test
```

```bash
npm run test:report
```

`node --test` ile çalışır; yeni bağımlılık yoktur. `test:report` sonucu `data/reports/tests-latest.json` dosyasına yazar; Release Gate bunu okur. Testler geçici bir DB kullanır; ağ çağrıları yasaktır (yalnızca 127.0.0.1 test sunucuları). Gerçek OAuth, yayın, trade veya sistem değişikliği yapılmaz. Her skill'in `tests/<skill>.test.js` dosyası vardır. PC Use tarayıcı politikası ve planları sahte profil ile test edilir; gerçek Chrome profili açılmaz.
