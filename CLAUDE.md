# CLAUDE.md — Mergen OS kalıcı çalışma bağlamı

Her yeni oturumda önce bu dosyayı, sonra `docs/SESSION-HANDOFF.md` (oturum devir notu: kararlar, tuzaklar, sıradaki işler) ve `docs/IMPLEMENTATION-STATUS.md` dosyalarını oku ve kalınan güvenli fazdan devam et.
Her fazın sonunda ve kullanıcı yeni bir karar verdiğinde `docs/SESSION-HANDOFF.md` §1–§8 güncellenir; §0'ı `scripts/session-handoff.js` sıkıştırma kancasıyla kendisi yeniler.
Bu dosyada secret, token, alan adı, e-posta, kişisel veri veya vault içeriği **bulunmaz**.
Yalnız kullanıcının yapabileceği adımlar (yeniden başlatma, izin, anahtar, hesap, onay) kullanıcıdan istenmez; `docs/YASIN-ACTIONS.md` dosyasına sırayla ve nasıl-yapılır anlatımıyla yazılır ve her fazın sonunda güncellenir.

## 1. Ürün vizyonu

Mergen OS yerel-öncelikli kişisel AI operasyon sistemidir:
`Niyet → Plan → Risk/politika/maliyet/veri-sınıfı kontrolü → Onay → Eylem → Kanıt → Doğrulama → Öğrenme → Geri alma`

Üç rol: **Personal Chief of Staff**, **Creator & Revenue Operator**, **Developer & Operations Copilot**.
Zorunlu güvenlik düzlemi: policy, approval queue, prompt injection savunması, secret redaction, proof/evidence, audit/time machine, cost guard, data retention, kill switch, rollback, fail-closed.

## 2. Temel ilke: YENİDEN YAZMA, YALNIZ EKLE/GENİŞLET

- `app.js`, agent, policy, safety, guard, eventBus, DB, scheduler, connectors, Composio, workspace, studio, longform, HUD ve mevcut araç (skill) sistemi baştan yazılmaz.
- Önce mevcut implementasyonu ara; varsa extension/adapter/plugin ile genişlet.
- İkinci bir scheduler, approval sistemi, event bus, DB, vault, LLM router veya HUD server **kurma**.
- Route, event, tablo ve ortam değişkeni davranışı uyumluluk katmanı olmadan kırılmaz.
- HUD'nin görsel kimliği (marka paleti, logo, tipografi, çekirdek görseli) korunur. Kullanıcı kararıyla (2026-10-09, `docs/MASTER-PLAN.md` §16) Dark/Light tema ve görünüm modlarının yeniden düzeni serbesttir; **koyu tema varsayılandır ve birebir korunur**. Ana HUD stiline sabit renk yazılmaz: renkler belirteçtir (`node scripts/hud-theme-tokens.js --apply`; bkz. `docs/HUD-THEME.md`). Plan dışı görsel değişiklik yapılmaz.
- **Görünüm işleri özellik işlerinden sonra gelir** (kullanıcı kararı, 2026-10-09). Kullanıcı özellikler bitmeden bir görsel güncelleme isterse önce "bu gerçekten gerekli mi?" diye sorulur; "gerçekten gerekli" yanıtı gelmeden görsel iş yapılmaz, istek `docs/SESSION-HANDOFF.md` §7'deki ertelenenler listesine yazılır. Yeni bir özelliğin çalışması için zorunlu asgari arayüz bu kuralın dışındadır.
- Yeni dosyaların gerekçesi `docs/IMPLEMENTATION-STATUS.md` içine yazılır.

## 2b. Yol haritası ve yeni özellik dondurma (kullanıcı kararı 2026-10-16; 2026-10-20'de kaldırıldı; 2026-10-31'de YENİDEN AÇILDI)

Sıra: **(1)** yarım kalanlar: küçük kalanlar, içerik motoru, zamanlanmış işler, kullanıcı paketi 3–5 → **(2)** değer sırasına göre eklenecekler (deneme motoru, ilk kullanım deneyimi, uygulama güncelleme, onaylı hata raporu, telefondan onay) → **(3) DONDURMA** → **(4)** deneme motoru etkin; kullanıcı hesapları bağlar → **(5)** deneme motoru bitip hesaplar bağlanınca Mergen kendini pazarlar (her dış adım yine onaylı) → **(6)** "geliştirme tamam" denince web sitesi gibi tanıtım alanları → **(7)** ticarileşme.

**DONDURMA YENİDEN AÇIK (kullanıcı kararı 2026-10-31: "yap hadi artık insanlık mergeni tanımaya başlamalı").** Özellik genişliği doygun kabul edildi; bu dönemin işi derinlik ve güvenilirliktir: canlı denemeler ve bulduğu hatalar, yerel kullanım haritası ve sadeleştirme, taşınma ve tek tıkla kurulum paketi, lansman hazırlığı. **Aynı kararla (5)–(6) öne alındı:** tanıtım sitesi, sosyal medya ve lansman planlanır ve hazırlanır (`docs/LAUNCH-PLAN.md`); yayın, gönderi, alan adı/hosting satın alma ve hesap açma yine kullanıcının ayrı onayıyla ya da kendisi tarafından yapılır (§3). 2026-10-20'deki kaldırma kararı bu kararla değişti.

**DONDURMA YENİDEN KALDIRILDI (kullanıcı kararı 2026-10-31, aynı gün: "dondurmayı kaldır"; ekranda gösteren program öğretici için).** Yeni özellik yine önce `docs/SESSION-HANDOFF.md` §7'ye yazılır ve kullanıcıya sunulur; lansman hazırlığı (`docs/LAUNCH-PLAN.md`) sürer. Aşağıdaki kural yalnız kullanıcı dondurmayı yeniden açarsa geçerlidir.

**Dondurma kuralı (yalnız dondurma yeniden açılırsa):** yeni özellik **eklenmez**. Serbest olanlar: hazır servislerde görülen hataların düzeltilmesi, UI/UX iyileştirmesi, deneme motorunun bulduğu sorunlar, güvenlik düzeltmeleri, belgeler. Kullanıcı yeni özellik isterse istek `docs/SESSION-HANDOFF.md` §7 ertelenenlerine yazılır ve "dondurma sürüyor" denir; kullanıcı açıkça "dondurmayı kaldır" demeden yapılmaz.

**Kullanıcının zorunlu adımları:** hesap bağlama (YouTube/Google, Composio, Telegram, dil modeli anahtarları), "Hey Mergen" denemesi ve canlı denemeler **zorunlu kural**dır: `docs/YASIN-ACTIONS.md` başındaki "Zorunlu" listesinde sıralı tutulur, her oturum sonunda güncellenir ve (4)–(5)'e geçiş bunlar bitmeden yapılmaz. Asistan bu adımları kendisi yapmaz (§3).

## 3. Ayrı ve açık kullanıcı onayı gerektirenler (bu dosyaya dayanarak YAPMA)

OAuth/gerçek hesap bağlama · API anahtarı/token isteme, girme, saklama, dışa aktarma, rotate etme · e-posta/mesaj/DM/post/bildirim gönderme · takvim yazma · Drive/Notion/GitHub/Slack yazma (silme, yükleme, yorum, issue, PR, commit, push) · YouTube/sosyal yükleme veya yayın · trade, emir, ödeme, cüzdan · dış servise hassas veri gönderme · kalıcı dosya silme · Windows servis/zamanlanmış görev/registry/firewall/kullanıcı/ağ/Tailscale ayarı · Funnel/Serve değişikliği · localhost dışı tarayıcı yazma/giriş · çalışan Mergen'i durdurma veya yeniden başlatma · yeni bağımlılık, major yükseltme, `npm audit fix --force`, lockfile'ı yeniden üretme · `git reset --hard`, `git clean -fd`, force push · `.env`, `vault/`, `data/`, `backups/`, `logs/`, `node_modules/` veya kullanıcı dosyalarını silme/taşıma.

Belirsiz araç, uç nokta, bağlayıcı eylemi, skill veya hedef: **fail-closed / blocked**.

Bu bölüm **geliştirme asistanının** yapmayacaklarıdır. **Mergen'in kendi araçlarının** yetkisi kullanıcı kararıyla (2026-10-16) katmanlıdır: K0 serbest (uygulama listesi/açma, yerel ekran okuma, yasak liste dışı dosya okuma, salt-okunur sistem komutları; kullanıcı kararıyla 2026-10-16 gündelik uygulamalarda — Not Defteri, Hesap Makinesi, Paint, WordPad — tehlikesiz öğeye tıklama/yazma, tarayıcıda arama/adres kutusuna yazıp aramak ve arama sayfası açmak; kaydet/gönder/sil/öde ve parola alanı yine onaylı, `services/operator/ui-act.js` `freeAction`), K1 süreli ve uygulamaya bağlı oturum izni (uygulama içinde tıklama/yazma; 2026-10-20: 30/60/120 dk ve kullanıcının yerel HUD'dan eklediği **güvenilir uygulamalar** — tarayıcı, komut satırı, kod editörü, Dosya Gezgini, sistem ve parola araçları eklenemez; medya oynatıcılar ve Dosya Gezgini'nde gezinme K0), K2 kalıcı izin (yedekli dosya yazma/taşıma; 2026-10-20: `self_improve` kum havuzu ve paper/demo trade ayarları da; dış içerikten sonra yalnız yerel çıktı araçları `TAINT_SAFE`), **plan onayı** (2026-10-20, `services/core/plan-approval.js`: çok adımlı iş tek kartta bir kez onaylanır; yalnız K0 ve K2'ye açık adımlar girer), K3 birebir onay (program kurma/kaldırma `winget` — 2026-10-20: kullanıcının güvenilir paket listesi onaysız ve yalnız kullanıcı kapsamında —, sözleşme kabulü — winget kaynağı/paketi ve uygulama içi kabul/evet düğmeleri, kullanıcı kararı 2026-10-16 —, sistem ayarı, Geri Dönüşüm Kutusu'na silme, serbest PowerShell, gönderme), K4 asla (kart yazma, parolayı elle/modelle yazma — tek istisna: kullanıcı kararıyla 2026-10-23 hesap kasası 3. aşama `browser_fill_password`: parola 1Password/Bitwarden kasasından, dil modeli görmeden, yalnız hesabın sitesinde (https) tek görünür parola alanına, form gönderilmeden; onay site başına bir kez, kullanıcı Hesaplar sayfasında açar; kullanıcı kararıyla 2026-10-30 parolanın kaynağı **Mergen Kasa** da olabilir: `services/operator/local-vault.js`, `data/vault.enc`, ana parolayla scrypt + AES-256-GCM, otomatik kilit, uçları yalnız yerel HUD'dan; parola dil modeline, günlüğe, uzak oturuma gitmez —, güvenlik yazılımını kapatma, Funnel, kalıcı silme, canlı trade). Windows yönetici izni (UAC) penceresine tıklanmaz: Windows güvenlik sınırıdır, aşılmaz; önce kullanıcı kapsamında kurulum denenir, gerekirse HUD kullanıcıya "Evet'e basın" der. Ayrıntı: `docs/TAM-YETKI-PLANI.md`. Kill switch, kanıt, injection kalkanı ve buluta veri onayı her katmanda geçerlidir.

## 4. Kritik mimari dosyalar

| Alan | Dosya |
|---|---|
| Açılış, servis bağlama, boot izolasyonu | `app.js` |
| Yollar (ROOT/HOME/skills, Studio venv önceliği) | `services/core/paths.js` |
| Test modu, yan etki kapısı, alt süreç ortamı | `services/core/safety.js` |
| DB (test modunda salt-okunur proxy) | `services/core/db.js` |
| LLM katmanı, model politikası, fiyatlar | `services/core/llm.js`, `services/core/model-policy.js`, `services/core/llm-prices.js` |
| Ajan, araçlar (risk sınıfları), onay kuyruğu | `services/core/agent.js`, `services/core/tools.js` |
| Kill switch, anayasa, injection kalkanı, karantina | `services/core/guard.js` |
| Zamanlayıcı | `services/core/scheduler.js` |
| HUD sunucu + ek route'lar | `services/hud-server.js`, `services/hud/router.js`, `services/hud/routes-*.js` |
| HUD oturum güvenliği | `services/core/session.js` |
| HUD teması ve renk belirteçleri | `scripts/hud-theme-tokens.js`, `apps/hud/assets/hud-theme.js`, `hud-theme.css` (bkz. `docs/HUD-THEME.md`) |
| Mergen Code (Developer görünümünün kendi kod motoru; seçili dil modeli; varsayılan kapalı ekip kipi: plan → uygula → farklı modelle yedeksiz inceleme, `llm.chatWith`) ve onaylı test çalıştırma | `services/devbridge/mergen-code.js`, `services/devbridge/mergen-run.js`, `services/devbridge/project.js` (bkz. `docs/MERGEN-CODE.md`) |
| Modül durum sözlüğü | `services/core/module-status.js` |
| Ayar kataloğu (tek kaynak; üst kutuda modelsiz yerel eşleşme, `settings` aracı; yeni ayar buraya yazılır, değeri mevcut kod değiştirir) | `services/core/settings-catalog.js`, `services/hud/routes-settings.js`, `apps/hud/assets/hud-settings.js` (bkz. `docs/AYARLAR-SADELESTIRME-PLANI.md`) |
| Bağlantılar (Google yerel MCP + Composio; Gmail Composio üzerinden de — kullanıcı kararı 2026-10-18, servis `gmailcx`, okuma serbest/gönderme onaylı; Google Takvim `gcalcx` ve Drive `gdrivecx` de Composio üzerinden — kullanıcı kararı 2026-10-23: okuma serbest, oluşturma/güncelleme/yükleme onaylı, silme/çöp/paylaşım yok; Docs/Sheets ve diğer Google toolkit'leri yasak; araç adı yalnız `tool-names.composioTool(slug)` ile kurulur; sosyal ve popüler uygulamalar Composio üzerinden — kullanıcı kararı 2026-10-20: Instagram, LinkedIn, Facebook Sayfaları, X ve TikTok (kendi auth config kimliğiyle), Reddit, Pinterest, Discord, YouTube istatistik; varsayılan kapalı, okuma ve DM okuma serbest, paylaşım/DM gönderme onaylı) | `services/integrations.js`, `services/workspace.js`, `services/connectors.js`, `services/composio.js` |
| Operasyon: yedek, proof, zaman makinesi, mod | `services/ops.js` |
| Gelir & Operasyon panosu | `services/ops-dashboard.js` |
| Gelir hedefleri (aylık hedef, kanal bazında gerçekleşen) | `services/revenue/goals.js` (bkz. `docs/REVENUE-GOALS.md`) |
| Studio görsel kaynağı: karar motoru (varsayılan `auto`) ve kipler | `services/video/visual-planner.js`, `services/video/generated-visuals.js` (bkz. `docs/GENERATED-VISUALS.md`) |
| 6 video türü: kinetik yazı, hareketli grafik/istatistik, şema anlatımı, kod animasyonu (kum havuzu), podcast ses kartı, ekran öğreticisi; otonom görsel planlayıcı | `services/video/visual-planner.js`, `services/video/generated-visuals.js`, `studio/studio.py`, `studio/longform.py` (bkz. `docs/VIDEO-TYPES.md`) |
| Uzun video hattı | `services/longform-pipeline.js`, `services/longform.js`, `services/studio.js`, `studio/longform.py` |
| Studio / uzun video render yetkisi | `services/video/studio-render.js`, `services/video/render-ticket.js`, `studio/render_ticket.py` (bkz. `docs/STUDIO-RENDER.md`) |
| Bekleyen fikirler (yeniden onaya sunma) | `services/video/render-backlog.js`, `apps/hud/backlog.html` (bkz. `docs/RENDER-BACKLOG.md`) |
| Sosyal taslaklar | `services/social-drafts.js` |
| Sosyal görsel ve karusel | `services/social-visuals.js`, `studio/social_cards.py` (bkz. `docs/SOCIAL-VISUALS.md`) |
| Görsel üretimi ve düzenleme | `services/image-tools.js`, `studio/image_tools.py` (bkz. `docs/IMAGE-TOOLS.md`) |
| Otomatik video kurgu (kural tabanlı) | `services/video-edit.js`, `studio/subtitle_tool.py` (bkz. `docs/VIDEO-EDIT.md`) |
| Üretilen çıktıların sohbette gösterimi ve galeri (salt-okunur; yol kaçışı yok) | `services/outputs.js`, `apps/hud/assets/hud-media.js`, `apps/hud/gallery.html` |
| Dosya ekleri; belge soru-cevap ve toplantı yazı dökümü | `services/attachments.js`, `services/doc-qa.js` (bkz. `docs/DOC-QA.md`) |
| Kontrollü PC Use | `services/pcuse.js` |
| DB yedeği (doğrulamalı) | `scripts/db-backup.js` |
| Tanı CLI (`mergen doctor`: salt-okunur, `--json`, redaksiyonlu) | `scripts/mergen-doctor.js` (bkz. `docs/DOCTOR.md`) |
| Safe Core analizleri | `services/core/secret-scanner.js`, `injection-firewall.js`, `policy-simulator.js`, `config-drift.js`, `proof-pack.js`, `retention.js` |
| Contextual Mind | `services/core/contextual-mind/` (bkz. `docs/CONTEXTUAL-MIND.md`) |
| Operatör / Creator / DevOps | `services/operator/`, `services/creator/`, `services/devops/`, `runbooks/` |
| Trade geri test, kayıt raporu, risk düzlemi (Faz T0, T1, T3; saf hesap, emir vermez) | `services/trade/backtest.js`, `demo-report.js`, `risk-plane.js` (bkz. `docs/TRADE-BACKTEST.md`, `TRADE-DEMO-REPORT.md`, `TRADE-RISK-PLANE.md`) |
| Gözden geçirme: sabah ve gün sonu özeti, onay gruplama ve geçmiş araması, kanıt özeti, haftalık gözden geçirme, performans döngüsü (salt-okunur, LLM'siz) | `services/operator/review.js`, `apps/hud/review.html` |
| Sessiz saatler (zamanlayıcı atlama denetimi) ve konuşma tanıma sözcük düzeltme sözlüğü | `services/operator/quiet-hours.js`, `services/voice/stt-corrections.js` |
| Uyandırma sözcüğü (Vosk + sherpa-onnx anahtar sözcük tespiti) | `services/wake-runtime.js`, `sidecars/wake_sidecar.py` |
| Ses (yanıt sesi: Supertonic M5 + Kokoro; akışlı yanıt; video sesi) | `services/voice-tr.js`, `studio/voice_tr.py`, `apps/hud/assets/hud-voice-replies.js`, `services/voice/` (bkz. `docs/VOICE.md`) |
| Gelir ve maliyet grafik serileri (salt-okunur) | `services/revenue/charts.js` |
| Yetenek dökümü, kimlik kuralı, kesin araç dökümü ve denetim (`audit`; açılışta, haftalık turda ve testte çalışır). Araç olmayan yeni özellik `FEATURES` listesine yazılır | `services/core/capabilities.js` |
| Araçların uzmanlara atanması (yeni araç buraya yazılır; ana liste en çok 34) | `services/crew.js` (`EXTRA`, `ORCHESTRATOR_TOOLS`) |
| Plan onayı (çok adımlı iş tek onay; yalnız serbest ve kalıcı izne açık adımlar; adımlar çalıştırmada yeniden denetlenir), iş türüne göre izinler, güvenilir uygulama/paket listeleri | `services/core/plan-approval.js`, `services/core/action-permissions.js`, `services/core/standing-approvals.js`, `services/operator/ui-act.js`, `services/operator/winget.js` |
| Kendini geliştirme (korunan çekirdek, kum havuzu testi, yedek, otomatik geri dönüş) ve yedek provası | `services/self-dev.js`, `services/self-dev-boot.js`, `services/core/backup-rehearsal.js` |
| Sabit adımlı workflow (araç / AI kararı / onay durağı; açmak ve durak sonrası devam birebir onay; gönderme yalnız duraktan sonra) | `services/operator/flows.js`, `marketplace/flows/` (bkz. `docs/FLOWS.md`) |
| Canlı skill'ler (tarif tipi; öneri, kum havuzu, insan onayı, onaysız çalışma) | `services/skills/live.js` |
| İş şeritleri: ağır araçlar arka planda, aynı tür sırada, ekran kartı tek iş; `/btw`, `/dur`, `/sıra`, `/sonra` (yeni ağır araç `HEAVY` listesine yazılır; araç başlatmaz, onay vermez) | `services/core/jobs.js`, `apps/hud/assets/hud-jobs.js` |
| Medya kumandası (PowerShell'siz: medya oturumu, medya tuşları, uygulama başına ses; otomatik duraklatma) | `services/operator/media.js`, `sidecars/media_ctl.py`, `sidecars/focus_keys.py` (pencereyi öne alan sabit kısayollar: "şunu çal" ve sarma yedeği) |
| Windows bildirimlerini okuma (yalnız okur; dış içerik; hassas uygulama içeriği ve doğrulama kodları gizlenir) | `services/operator/notifications.js`, `sidecars/notif_ctl.py` |
| Günlük araçlar (hatırlatıcı, not, yapılacaklar, dosya bulma, program ve pencere, güne başla) | `services/operator/daily-tools.js` |
| Ekran yardımcısı (ekranın üstündeki çentik, adı Nixy — köşe orb'u artık yok; kısayollar, toplantı kaydı, karakter; yalnız yerel Mergen ile konuşur; 2026-10-31 program öğretici: `screen_read` `point` seçeneğiyle öğeyi tıklama geçiren çerçeve/okla gösterir, tıklamaz — `services/operator/screen-tutor.js`) | `services/companion-runtime.js`, `sidecars/companion.py`, çentiğin HTML çizimi `sidecars/notch_web.py` + `sidecars/notch_web/notch.html` (pywebview/WebView2; yardımcı süreç başlatmaz, çalışma zamanı başlatır ve iletiyi taşır; Tk yedek), `services/hud/routes-companion.js`, metinler `config/companion-i18n.json` (on iki dil; HUD diline uyar) |
| Günlük makbuz, tek adımda geri alma, onaylardan öğrenme; dışarı çıkan veri sayacı | `services/operator/receipt.js`, `apps/hud/receipt.html`, `services/core/egress-log.js` |
| Hesap kasası 1.–2. aşama ve tarayıcıdan aktarma (yalnız tarayıcının kendi CSV dışa aktarımı, onay kutularıyla; tarayıcı deposu açılmaz): parolasız hesap takibi (parola saklanmaz; sızıntı kontrolü yalnız HUD'dan, k-anonim önek / yalnız alan adı) ve 1Password/Bitwarden komut satırından salt-okunur içe aktarma | `services/operator/accounts.js`, `services/operator/password-managers.js`, `services/operator/browser-import.js`, `apps/hud/accounts.html` |
| Kendi dosyalarına soru sorma (yerel tam metin dizini; yalnız okur) | `services/files-index.js` |
| "Beni tanı" profili ve kurulum sihirbazı | `services/operator/profile.js`, `services/onboarding.js`, `apps/hud/welcome.html` |
| Sağlık taraması, haftalık yetenek sınavı, bileşen güncelleme (testli, geri dönüşlü) | `services/operator/health-scan.js`, `services/operator/updates.js` |
| Telegram köprüsü (iki adımlı onay, sesli komut) | `services/telegram-bridge.js` |
| Rehberli eşlik (kullanıcı başlatır; adımlar otomatik sesli; düğmeye basmaz, alana yazmaz; "tamam/geri/tekrar/rehberi durdur" modelsiz; yeni rehber = veri dosyası + `data-guide` düğmesi) | `services/operator/guides.js`, `apps/hud/assets/hud-guide.js`, `marketplace/guides/` (bkz. `docs/REHBERLI-ESLIK-PLANI.md`) |
| Proaktif öneri kartları (salt-okunur, LLM'siz) | `services/operator/suggestions.js`, `apps/hud/suggestions.html` (bkz. `docs/SUGGESTIONS.md`) |
| Skill platformu | `services/skills/` + `skills/<ad>/` + `tests/<ad>.test.js` (bkz. `docs/SKILL-DEVELOPMENT-GUIDE.md`) |
| Yerel mağaza (Marketplace M0; ağ yok; `SKILL.md` içe aktarma kalkan + kum havuzu + onaydan geçer, araçları kullanıcı seçer) ve imzalı resmi katalog (M1; GitHub, ed25519, güvenilen açık anahtarlar `config/marketplace-keys.json`, boşsa kurulum kapalı; gizli anahtar yalnız kullanıcıda, imza `scripts/catalog-sign.js` ile yerelde) | `services/skills/store.js`, `services/skills/catalog.js`, `apps/hud/store.html`, `marketplace/` (bkz. `docs/MARKETPLACE-PLAN.md`) |
| Gizlilik / ürünleştirme | `services/privacy/` |
| Test raporu | `npm run test:report` → `data/reports/tests-latest.json` |

## 5. LLM politikası (kullanıcı kararıyla 2026-10-09'da yeniden yazıldı; bkz. `docs/LLM-PROVIDERS.md`)

- Sağlayıcılar **eşit statüdedir**: Gemini, OpenAI, Anthropic API, OpenAI uyumlu uçlar, Ollama, yerel sunucu. Kullanıcı birini seçer ve anahtarını kendisi girer. Seçim yapılmamışsa varsayılan `gemini:gemini-2.5-flash`. Canlı seçim (2026-10-16): varsayılan `openai_compat:openrouter/free`, zor görev rolü ücretli DeepSeek. **Kullanıcı kararı (2026-10-16):** ajan karmaşık bulduğu isteği (`model-policy.isComplexTask`) zor görev modeline kendisi yönlendirir; maliyet tavanları (günlük/haftalık/aylık) bunu sınırlar. Bu karar kullanıcı değiştirmeden geri alınmaz.
- **Üç kademeli otomatik yönlendirme (kullanıcı kararı 2026-10-23; bkz. `docs/LLM-PROVIDERS.md`):** seçim Google (Gemini/Vertex) ya da OpenRouter ücretsizse Mergen zorluğu yerel puanla ölçer (`model-policy.classifyComplexity`, orta eşik 40): basit → OpenRouter ücretsiz (anahtar yoksa Gemini 2.5 Flash), orta → Vertex AI (aylık 10 $ kredi), en zor → Gemini 2.5 Pro (kullandıkça öde). Yedekler yalnız 429'da, `auto_on_429`/`paid_tier` etiketiyle günlükte görünerek; yalnız yapılandırılmış adaylar; maliyet tavanları geçerli. Kullanıcı başka sağlayıcı seçtiyse kademeler devreye girmez. Yerel modelin en basit işlerde kullanılması ve hassas olmayan istekte yerelden buluta yedek kullanıcı kararı bekler. Bu karar kullanıcı değiştirmeden geri alınmaz.
- **Zorluk motoru ve kullanıcı isteğinde hız (kullanıcı kararı 2026-11-10; hız ölçümü: ücretsiz model 2–10 sn, Vertex Flash-Lite ~1,4 sn):** kademe seçimi `services/core/complexity-engine.js` ile yapılır (modelsiz; akıl yürütme, adım, iş yükü, çıktı boyu, alan, okunacak malzeme, sohbet söndürücü; uzunluk tek başına zor saymaz; `model-policy.classifyComplexity` bunu sarar, ajanın otomatik zor görev kararı da buradan). **Kullanıcının kendi isteğinde** (HUD/ses/Telegram; `userFacing`, workflow ve canlı deneme hariç) basit iş Vertex kredisine gider (`auto_tier1_user_vertex`; 429'da ücretsiz OpenRouter, sonra Gemini); arka plan işleri eski sırada kalır. **Uzmana devredilen kullanıcı işi de (kullanıcı kararı 2026-11-11: "devredilen işler Vertex ya da Gemini ile çalışsın, zorluk puanına göre")** aynı yoldan gider: `services/crew.js` kullanıcı kanalında `userFacing` geçirir (basit/orta → Vertex, en zor → Gemini 2.5 Pro); `workflow`, canlı deneme ve skill kum havuzu eski sırada. Bu karar kullanıcı değiştirmeden geri alınmaz.
- **Araç içi model çağrıları (kullanıcı kararı 2026-11-11: "turdan devral"):** bir aracın kendi içinde yaptığı model çağrısı (ör. `longform.js` `json()`) zorluğu aracın uzun isteminden değil kullanıcının turundan alır (`services/core/turn-context.js`, AsyncLocalStorage; istek kendi `tier`/`taskKind`/`userFacing`/`sensitive` taşıyorsa dokunulmaz). Basit kullanıcı isteğinde araç Vertex'e, gerçekten zor istekte Gemini 2.5 Pro'ya gider. Basit "video fikri" isteği ağır `longform_analyze`'a gitmez (`crew.plainIdeaTask`). Bu karar kullanıcı değiştirmeden geri alınmaz.
- **Bilgisayar operatörü (kullanıcı kararı 2026-11-09: "Bilgisayar Vertex öncelikli yönlendirilsin, Vertex de yavaş kalıyorsa paralı API Gemini'ye gitsin"):** PC operatör uzmanının (Hex, `crew` rolü `operator`, `taskKind: 'pc_operator'`) işleri ücretsiz modele gitmez: önce Vertex kredisi; Vertex bekleme süresinde (`MERGEN_FREE_TIMEOUT_SEC`) yanıt vermezse ya da hata verirse bir kez kullandıkça öde Gemini 2.5 Flash (günlükte `otomatik: Vertex N sn icinde yanit vermedi`); Vertex hazır değilse doğrudan kullandıkça öde Flash; ikisi de yoksa eski kademe. En zor iş Tier 3'te kalır; maliyet tavanları geçerli. Bu karar kullanıcı değiştirmeden geri alınmaz.
- **Sessiz geçiş yok.** Seçili model hata verirse başka modele kendiliğinden geçilmez. Yedek, yalnız kullanıcının açıkça tanımladığı sırayla ve günlükte görünerek çalışır. Yerelden buluta yedek tanımlanamaz ve uygulanmaz.
- **Tek istisna (kullanıcı kararı, 2026-10-16):** seçili model OpenRouter'ın ücretsiz modeliyse ve HTTP 429 dönerse, Gemini yapılandırılmışsa tek yedek olarak **otomatik Gemini** denenir; günlüğe `YEDEK MODELE GECILIYOR (otomatik: ucretsiz model 429 dondu)` yazılır. Gemini yapılandırılmamışsa kullanıcının tanımladığı ilk yedek denenir. 429 dışındaki hatalarda yedeğe gidilmez (`services/core/llm.js`, testi `tests/llm-multi-provider.test.js`).
- **İkinci istisna (kullanıcı kararı, 2026-10-17):** seçili model OpenRouter'ın ücretsiz modeliyse ve bekleme süresinde (varsayılan 20 sn, `MERGEN_FREE_TIMEOUT_SEC`, 5–300; akışta ilk metin parçasına kadar, akışsız çağrıda tam yanıt için iki katı) yanıt vermeye başlamazsa istek **bir kez ücretli modele** gider; hedef **işin zorluğuna göre** seçilir (kullanıcı kararı 2026-11-05): basit/orta iş → Gemini 2.5 Flash, o yoksa Vertex kredisi; zor iş ya da ikisi de yoksa zor görev rolündeki model, o yoksa ya da ücretsizse kullanıcının tanımladığı ilk ücretli yedek; hiçbiri yoksa geçilmez, beklenir. Günlüğe `YEDEK MODELE GECILIYOR (otomatik: ucretsiz model N sn icinde yanit vermedi)` yazılır; maliyet tavanı doluysa geçilmez; geç gelen ücretsiz yanıt yok sayılır; akış başladıysa beklenir. Bu karar kullanıcı değiştirmeden geri alınmaz.
- **Kredi bitti (HTTP 402) — kullanıcı kararı 2026-11-01:** yalnız 429'da değil kredi bittiğinde de **bir alt kademeye** inilir: aynı sağlayıcının kalan adayları (aynı bakiye) ve ücretli/üst adaylar atlanır, OpenRouter ücretsiz yapılandırılmışsa en alta eklenir; geçiş günlükte `kredisi bitti (402), bir alt kademe` diye görünür, maliyet tavanı geçerli. Mergen yanıtın sonunda hangi modelin kredisinin bittiğini açıkça söyler ve kredi ekleme sayfasını önerir (yalnız sağlayıcının bilinen adresi; `services/core/credit-notice.js`). Bu karar kullanıcı değiştirmeden geri alınmaz.
- Hassas içerik kuralı yalnız yerel bir sağlayıcıya yönlendirebilir.
- Gizli değer içeren metin, açık onay olmadan buluta gönderilmez; bu denetim ve maliyet tavanı sağlayıcıdan bağımsızdır.
- Anahtar değerleri hiçbir uçtan, günlükten veya belgeden geçmez; yalnız ayar **adları** raporlanır.
- Sağlayıcı sürücüsü sunucu tarafı yedek (ör. Anthropic `fallbacks`) kullanmaz.
- Muse / Muse Spark / Muse Contributor **fail-closed**: adapter, API, fallback açılmaz.
- Claude Code köprüsü 2026-10-11'de **kaldırıldı** (kullanıcı kararı); eski köprü geri getirilmez. Claude Code bir model sağlayıcısı değildir; Mergen Anthropic aboneliği veya oturumu tutmaz. Anthropic yalnız kullanıcının kendi API anahtarıyla, diğer sağlayıcılarla eşit statüde kullanılır. MCP yönü sürer: Claude Code, Codex, VS Code ve Antigravity Mergen'i araç olarak kullanabilir (`docs/MCP-SERVER.md`).
- **Harici kod ajanı (kullanıcı kararı 2026-10-24: "claude code ve codexi mergen içinden açalım"; 2026-10-23'teki "yalnız MCP" kararını değiştirir):** `services/devbridge/external-agent.js` kullanıcının **kendi kurduğu ve kendi girişini yaptığı** Claude Code ya da Codex'i çalıştırır. Sınırlar (`docs/HARNESS-TERMS-CHECK.md`): varsayılan kapalı; yalnız kullanıcı, yalnız yerel HUD Developer görünümünden başlatır (ajan, zamanlayıcı, MCP, workflow, Telegram çağıramaz; arka planda döngü yok); program değiştirilmez, Mergen oturum dosyalarını okumaz, alt sürece gizli değer geçmez; iş projenin HEAD'inden açılan geçici git çalışma ağacında, Claude Code yalnız dosya araçlarıyla (Bash/web/MCP kapalı), Codex `--sandbox workspace-write`; sonuç Mergen Code'un birebir onay + kontrol noktası yolundan geçer, commit/push yok. **Antigravity yapılmaz** (koşulları üçüncü taraf erişimini yasaklıyor).

## 6. Contextual Mind politikası (Faz 2)

- Mevcut Node.js + SQLite + eventBus + agent + policy + audit üzerine kurulur. Python servisi, Docker, graf veritabanı, vektör DB veya harici memory API kurulmaz.
- Secret/token/parola/çerez/özel anahtar hafızaya **yazılmaz**: redakte edilir, güvenlik bulgusu oluşturulur, yazma engellenir.
- Dış içerik (web/PDF/e-posta/pano/MCP/bağlayıcı) önce **karantinaya** girer. Karantinadaki içerik araç çağrısı, politika değişikliği veya kalıcı semantik hafıza üretemez.
- Çelişen eski bilgi silinmez; `superseded`/`stale` olarak işaretlenir. Kullanıcının onayladığı tercih, model çıkarımından üstündür.
- Hassas hafıza bulut bağlamına girmez. "Bunu unut" isteği aktif aramadan çıkarır, tombstone ve denetim kaydı oluşturur; kalıcı silme ikinci onay ister.
- Graphiti/Mem0 adapter'ları yalnızca arayüzdür ("kurulu değil") ve fail-closed çalışır.

## 7. Test, yedek, commit ve geri alma standardı

- Testler: `npm test` (= `node --test "tests/**/*.test.js"`). Bu Node sürümünde `node --test tests/` dizini modül sanır; glob kullanılır.
- Yeni npm paketi eklenmez. Testler geçici DB, sahte `fetch` ve gerekirse `MERGEN_TEST_MODE=1` alt süreci kullanır. Gerçek OAuth, dış API, yayın, trade veya sistem değişikliği test edilmez.
- Büyük fazdan önce: `node scripts/db-backup.js <etiket>` (boyut + SHA-256 + snapshot + integrity_check). Canlı DB'de migration **yapılmaz**; yeni tablolar modül yüklenince `CREATE TABLE IF NOT EXISTS` ile ve yalnızca yeniden başlatmada oluşur.
- Commit öncesi staged diff'te secret taraması yapılır. Her faz ayrı, açıklayıcı bir commit olur. Sonuna `Co-Authored-By` satırı eklenir.
- Geri alma: `git revert <commit>`. `git reset --hard`, `git clean`, force push kullanılmaz.
- CRLF/LF: depoda (index) bütün dosyalar LF'dir (2026-10-20 doğrulandı: `git ls-files --eol`). `core.autocrlf=true` yüzünden bazı çalışma kopyaları (ör. `services/core/paths.js`) CRLF görünür; düzenlerken mevcut satır sonunu koru. Birleştirme/geri alma `git -c core.autocrlf=false` ile yapılırsa çalışma kopyası LF kalır (HUD testleri `\n` bekler).
- Ortam notu: bu Windows kabuğu (Git Bash) `node -e` ve heredoc içindeki ters eğik çizgileri yorumlar. Kaçış içeren düzenlemeler için Edit aracı veya Write ile yazılmış betik kullanılır; her düzenlemeden sonra `node --check` çalıştırılır.

## 8. Aktif / pasif modüller (özet; ayrıntı `docs/FEATURES-AND-OPERATIONS.md`)

- **Aktif:** çok sağlayıcılı LLM politikası (kod varsayılanı Gemini; canlı seçim §5), onay kuyruğu, plan onayı, iş türüne göre izinler ve güvenilir uygulama/paket listeleri (2026-10-20), kill switch, test modu, HUD + uzak oturum koruması, Gelir & Operasyon panosu (salt-okunur), sosyal taslaklar, Safe Core analizleri, Contextual Mind, Daily Operator, Creator taslakları, DevOps görünümleri, 25 aktif (read/internal) skill.
- **Pasif skill'ler (13):** çalışmaz; Release Gate + onayla en fazla draft-only. Shadow gözlemcisi kapsam seçilmeden kapalı.
- **Varsayılan kapalı veya bağlantı bekleyen:** PC Use (`disabled`), Google ve Composio bağlantıları (`unconfigured`), uzun video otomatik üretimi (`auto=false`), engage otomatik yanıt (açık onay şartı), Mergen Code (`disabled`), Gemini dışındaki dil modeli sağlayıcıları (kullanıcı seçene ve anahtar girene kadar).

## 9. Asla kullanılmayacak eski riskli yollar

- Eski kabuk/exec yolları (`pc-controller`, `pc-agent-bridge`, `openclaw-bridge`, `media-controller`, `media-factory`) ve ilk dönem taslak servisleri 2026-10-10 temizliğinde **silindi**; geri getirilmez, benzeri yazılmaz. Skill yayın kapısı bu adları hâlâ reddeder.
- `services/video-factory.js` ve `create_video` aracı (MoneyPrinterTurbo; bulut sesi) 2026-10-09'da **kaldırıldı**; geri getirilmez. Video seslendirmesi yalnız yerel Kokoro ile ve onaya bağlı render biletiyle yapılır.
- Eski skill kaydı (`skill-registry`, `skill-generator`) 2026-10-10'da silindi. Skill platformu mevcut araç kaydını (`core/tools.js`) genişletir.
- Chatterbox (deneysel yerel ses) 2026-10-10'da **kaldırıldı**; geri getirilmez. Yanıt sesi: Supertonic 3 (on bir dil, tek ses) + Kokoro (Çince, Hintçe); bkz. `services/voice-tr.js`.
- Eski kısa video deneme hattı (canary: `video_canary_render`, `services/video/canary-*`, `auto-render.js`, `youtube_bind_upload`, `/video-launch`, `/video-quality`, `studio/canary_bridge.py`) 2026-10-17'de kullanıcı kararıyla **kaldırıldı**; geri getirilmez, benzeri yazılmaz. Videolar yalnız Studio / uzun video hattıyla ve seçili Supertonic sesiyle; yayın kapısı yalnız `supertonic_local` / `studio_render`.
- Tailscale Funnel / public exposure: hiçbir koşulda açılmaz.

## 10. Faz sırası (master direktif)

0 Baseline/envanter → 1 Safe Core → 2 Contextual Mind → 3 Daily Operator ve dayanıklılık → 4 Integrations Foundation → 5 Creator & Revenue OS → 6 Developer & Ops Copilot → 7 Skill platformu, otomasyon, kontrollü PC Use → 8 Privacy/offline/productization → 9 Dokümantasyon, hardening, tamamlanma.

Durum ve sonraki adım için: `docs/IMPLEMENTATION-STATUS.md`.
