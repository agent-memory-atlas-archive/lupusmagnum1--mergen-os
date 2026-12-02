# Production Readiness Audit — pasif bekleyen yeteneklerin gerçek kullanım değerlendirmesi

> Tarih: 2026-10-05 09:55 · HEAD `213e122` · Yalnız **salt-okunur** denetim.
> Bu görevde hiçbir gerçek dış eylem, özellik aktivasyonu, upload, publish, trade, OAuth, hesap oluşturma, mesaj, ödeme veya production write yapılmadı. Hiçbir kapı açılmadı.
> Yöntem: canlı HUD'e yalnız GET istekleri, veritabanına salt-okunur sorgular, kaynak kod incelemesi. Gizli değerler okunmadı veya yazdırılmadı; yalnız ad, var/yok ve sayı raporlanır.
> Bu belgede gizli değer, token, alan adı, e-posta veya kişisel veri bulunmaz.

## 1. Envanter (2026-10-05 09:45–09:55)
| Alan | Durum |
|---|---|
| Git | HEAD `213e122`, çalışma ağacı temiz, 205 commit |
| Mergen | PID 2516 (08:05:30), portlar 3000 (HUD), 3100 (yerel link sunucusu, 127.0.0.1), 8012 (Google Workspace MCP), 8769 (Kokoro) |
| Kill switch | kapalı (genel ve trader) |
| Onaylar | 58 kayıt, bekleyen 0 |
| Kanıt / denetim / komut / mesaj | 311 / 2059 / 1530 / 2802 |
| İçerik | 56 (20 hazır, 30 başarısız, 6 arşiv); yayınlanan 0 |
| LLM (bugün) | 10 çağrı, `gemini-2.5-flash`, otomatik yedek yok |
| DB | 79 tablo, 35 indeks, şema özeti `6dd6308e0961` |
| Zamanlayıcı | 82 satır, 18 etkin, gecikmiş 0 |
| Trader | paper, etkin, grid BTCUSDT; 14 emir; öz sermaye ≈ 1008.6 (sanal); günlük zarar %3, pozisyon %30 |
| Skill | 38 (25 aktif, 13 pasif); risk: 30 read, 7 internal, 1 write |
| Faz 3 / Faz 4 | Aday 0 · taslak 0 |
| Gelir | 15 ürün (hepsi `idea`), satış 0; abone 0; affiliate link 0 |
| Video kapıları | `EXECUTION_MODE=disabled`, `REAL_RENDER_ENABLED=false`, `CANARY_BRIDGE_ENABLED=False`; canary onayı 0, rezervasyon 0, `data/videos/_canary` yok |
| Ses | Kokoro kullanılabilir (manifest doğrulanmış); Chatterbox `experimental_disabled`; Edge-TTS kapalı |
| YouTube | OAuth istemcisi kasada tanımlı; kanal **bağlı değil**; yükleme kapalı; yayın engelli |
| Diğer sosyal | TikTok / Meta / X anahtarı yok; Telegram ve Slack köprüsü bağlı değil |
| Bağlantılar | Google Workspace **bağlı** (19 araç) · Composio **bağlı** (15 araç; 3'ü politikayla engelli) |
| Kasa | 9 kayıt (yalnız adlar): Pexels, Pixabay, YouTube istemci kimliği ve gizli değeri, Gemini anahtarı ve model adı, LLM zinciri, Google kullanıcı kimliği, Composio |
| `.env` | 11 ad (PC agent adresi/token, Ollama, Google API, HUD kökenleri, LLM zinciri, yerel LLM, Pexels, kurulum yolları) |
| Yedek | Günlük otomatik (5 kopya; son 2026-10-05 04:01) + doğrulamalı elle yedekler |
| Bekçi | Çalışıyor; yerel model görevi bulunamadığı için yeniden başlatma denemeleri başarısız |
| PC Use | **açık** (2026-10-02'de kullanıcı açtı); plan 0, kayıt 0 |
| Bildirim modu | `dnd`; 43 bildirim bekliyor |
| Bağımlılıklar | `package.json` `d97d2b03…`, lockfile `03460685…`, `studio/requirements.txt` `1bd6d398…` (değişmedi) |
| Testler | 480 / 480 · gizli değer taraması 0 bulgu (714 dosya) |

Denetlenen özellik sayısı: **89**.

## 2. Önce bilinmesi gereken bulgular
Bunlar aktivasyon önerisi değil; mevcut canlı durumda dikkat isteyen noktalardır. Hiçbiri bu görevde değiştirilmedi.
1. **PC Use canlıda açık.** Belgeler "varsayılan kapalı" diyor; 2026-10-02'de kullanıcı tarafından açılmış, hiç kullanılmamış. Kullanılmıyorsa kapatılması önerilir (HUD üzerinden, kullanıcı kararı).
2. **YouTube bağlantı aracı geniş kapsam ister.** Mevcut `authUrl` üç kapsam talep ediyor (yükleme + okuma + yorum yönetimi dahil tam yetki); sözleşme yalnız yükleme kapsamını öngörüyor. OAuth istemcisi kasada hazır olduğu için, bağlanmadan önce kapsamın daraltılması gerekir.
3. **Gerçek trade uygulanmamış.** `live` modunda emirler paper olarak kaydediliyor; canlı emir adaptörü yok. Ayrıca `goLive` hata metni "7 gün" derken kod 30 gün arıyor.
4. **Zamanlanmış workflow'lar boşa çalışıyor.** 18 etkin workflow'un 6'sı günlük video üretimi istiyor ve hiçbir şey üretmiyor (video ertelenir). Ajan planlı metni "workflow oluştur" isteği sanıyor: son 7 günde `schedule_create` 14, `delegate_to` 11 başarısız kanıt. Her çalıştırma LLM çağrısı harcıyor.
5. **Maliyet bütçesi tanımsız.** `cost_budgets` boş; bu yüzden Trend Radar LLM puanlaması kapalı, ama planlı workflow'lar LLM kullanmaya devam ediyor.
6. **Haftalık kendini geliştirme workflow'u etkin.** Son 7 günde 4 başarısız `self_improve` kanıtı var. Birleştirme onaylı olsa da bu akışın otomatik tetiklenmesi önerilmez.
7. **Bekçi gürültüsü.** "Mergen Yerel Model" zamanlanmış görevi yok; Bekçi saatte 4 kez yeniden başlatmayı deneyip vazgeçiyor.
8. **Google Workspace ve Composio bağlı.** Proje belgeleri bunları "bağlantı bekliyor" olarak anıyor; canlıda ikisi de hazır. Yazma araçları onay kuyruğundan geçiyor.
9. **Uzun video `auto: true`, otomatik yorum yanıtı "istendi"** olarak kayıtlı; ikisi de açık rıza alanı olmadığı için çalışmıyor (beklenen davranış).
10. **Test hijyeni.** Mevcut `f4-longform-pipeline` testi gerçek `longform.py` süreci başlatıyor (seslendirme engelinde duruyor); ayrı iş olarak işaretlendi.

## 3. Sınıflandırma

### 1. ŞİMDİ GÜVENLİ AKTİVE EDİLEBİLİR (1)
| Özellik | Durum | Neden / ilk adım |
|---|---|---|
| Shadow gözlemcisi (ek kapsamlar) | Kapsam `tools` seçili; `skills` ve `workflows` kapsamları kapalı | Bir ek kapsam (ör. `workflows`) seçip öneri almak (HUD üzerinden, kullanıcı) |

### 2. İNSAN ONAYIYLA AKTİVE EDİLEBİLİR (22)
| Özellik | Durum | Neden / ilk adım |
|---|---|---|
| Kokoro yerel seslendirme (video bağlamı) | Önizleme/sesli yanıt canlı; video bağlamı politikada tanımlı, hiç çağrılmadı | İlk canary içinde |
| Video canary (sözleşme + araç + onay bağlama + bütçe) | Kablolu; `video_canary_render` kayıtlı, ajana kapalı, yürütme kapalı | Senaryo 1 |
| Real Canary Execution Adapter | Yüklü; `EXECUTION_MODE=disabled` | Senaryo 1 |
| Canary Runnable Pipeline | Uçtan uca hazır; üç kapı kapalı | Senaryo 1 |
| studio.py canary köprüsü | `CANARY_BRIDGE_ENABLED=False` | Senaryo 1 |
| Scene manifest | Hazır; tek kayıtlı varlık marka logosu | Senaryo 1 (marka zemini + logo) |
| ffprobe ölçümü | Adaptör hazır; yalnız sahte süreçle sınandı | Senaryo 1 |
| Cleanup executor | Hazır; canlıda çağrılmadı | Senaryo 1 |
| Kinetik kanca sahneleri | Kod var (`hook`, `title`, `headline`); canary'de `brand`/`title`/`headline` | Senaryo 1 |
| Sahne geçişleri | Kod var; manifestte izin listesi | Senaryo 1 |
| Ses efektleri | Yerel sfx dosyaları depoda; canary'de açık, müzik kapalı | Senaryo 1 |
| Cross-posting | Yalnız elle yükleme paketi (`crosspost_pack`, internal) | İlk onaylı video sonrası paket |
| Dijital ürün fabrikası | 15 ürün `idea`; `product_build` (internal) kullanılabilir | Senaryo 7 (tek ürün) |
| Workflow engine + Scheduler | **Canlı**: 18 etkin workflow; gecikmiş 0 | Üretmeyen workflow'ları duraklatma kararı |
| Pasif skill'ler (13) | Çalışmaz | Tek skill, draft-only |
| Phase 4 (Skill Factory v2) | **Canlı** (`/factory`); 0 taslak | İlk taslak (Senaryo 10'un güvenli yarısı) |
| Kontrollü PC Use | **Canlıda AÇIK** (2026-10-02, kullanıcı); 0 plan, 0 kayıt | Kullanılmıyorsa kapatılması önerilir (belgeler "varsayılan kapalı" diyor) |
| MCP tarayıcı kontrolü (yerleşik tarayıcı araçları) | `browser_*` araçları mevcut; click/type onaylı | Tek rehberli kurulum |
| Bağlantılar: Google Workspace | **Bağlı** (19 araç, port 8012) | Okuma zaten açık; ilk onaylı taslak |
| Bağlantılar: Composio (Slack/Notion/GitHub) | **Bağlı** (15 araç, 3'ü politikayla engelli) | Okuma zaten açık |
| Service watchdog (Bekçi) | **Canlı**; "Mergen Yerel Model" görevi bulunamadığı için saatte 4 başarısız yeniden başlatma denemesi | Senaryo 11: ses servisi için görev tanımı |
| Maliyet bütçesi (cost guard) | Tanımsız (`cost_budgets` 0 satır) → Trend Radar LLM puanlaması kapalı | Günlük tavan tanımı |

### 3. DIŞ KURULUM/GİRİŞ BEKLİYOR (17)
| Özellik | Durum | Neden / ilk adım |
|---|---|---|
| YouTube OAuth bağlantısı | Bağlı değil; `youtube_connect` aracı (external) mevcut ve tarayıcı açar | Asgari kapsam + kanal doğrulama + sözleşmedeki bağlantı durumu modeli bağlı değil |
| Upload (private/unlisted) | Kapalı: bağlantı yok, köken kaydı taşıyan içerik yok | Canary çıktısını içerik kaydına + köken kaydına bağlayan akış yok; `uploadDecision` sözleşmesi araca bağlı değil |
| Yorumların alınması | Kod var (`youtube_comments`, read); bağlantı yok; "Comment sweep" workflow'u her gün 20:00 çalışıp boş dönüyor | Bağlantı yok |
| Yorum yanıtları | `youtube_reply` (external, onaylı); otomatik yanıt kapalı (`autoReplyConsent` yok, ayar "istendi") | Bağlantı yok |
| Performans analitiği | Yerel metrikler canlı; YouTube istatistikleri bağlantı bekliyor | Bağlantı yok |
| Product listing | `product_publish` (external, onaylı) Gumroad taslağı; anahtar yok | Listeleme sözleşmesi araca bağlı değil |
| Link-in-bio sayfası | Yerel link sunucusu çalışıyor (127.0.0.1:3100, `/links`); public adres tanımsız | Genel erişim yok (bilinçli); barındırma kararı yok |
| E-posta listesi | Tablo ve `/subscribe` (yerel link sunucusunda) var; 0 abone; gönderim yok | Form yalnız localhost'ta; çift onay (double opt-in) ve gönderim yok |
| Affiliate linkleri | 0 link; `affiliate_add` (write, onaylı) | Public adres yok → izleme yalnız yerel |
| Lead capture | Yerel `/subscribe` + lead magnet alanı | Public form yok |
| Sales funnel | Sözleşme + telemetri tanımı (mock) | Gerçek olay kaynağı yok |
| Product delivery | Mock teslim | Gerçek teslim platformda |
| Binance demo trade | Kapalı: demo anahtarları yok | ccxt demo yolu hiç çalışmadı |
| Order execution | Paper canlı; demo/live yukarıda | — |
| Alerts | Bildirimler `dnd` modunda biriktiriliyor (43 bekleyen); Telegram/Slack bağlı değil | Dış kanal yok |
| Telegram / Slack köprüleri | Bağlı değil | Bot token |
| Code signing | Yok | Sertifika ve imzalama adımı yok |

### 4. TEKNİK OLARAK HAZIR DEĞİL (16)
| Özellik | Durum | Neden / ilk adım |
|---|---|---|
| Video Studio 2.0 (dikey kısa video) | Kod canlı; her giriş ertelenir (`CONTENT_NARRATION_PROVIDER_REQUIRED`) | Genel yol seslendirmeyi engelliyor; yalnız canary yolu sese sahip |
| Longform pipeline (8–10 dk yatay) | Kod canlı; `auto: true` ama `autoConsent` yok → çalışmaz; render ertelenir | Seslendirme engelli; uzun video için onaylı ses yolu yok; kalite kapısı canary için 45–60 sn |
| FLUX / yerel görsel üretimi | Binary kurulu (`skills/sdcpp`); render ertelendiği için çalışmıyor; canary sahnelerinde yok | Canary manifestinde izinli tür değil; varlık onay akışı yok |
| Manim / diyagram üretimi | Yok (kodda Manim yok); `diagram` kart türü var | Manim entegrasyonu yok; diyagram kartı canary izin listesinde değil |
| Tarayıcı yakalama / demo kaydı | Kod var (`screen`, `demo` türleri); canary'de reddedilir | Adres gerektirir; canary yalnız yerel |
| HUD ekran kaydı | Ayrı özellik yok; PC Use ekran görüntüsü planı var | Kayıt (video) yok; yalnız ekran görüntüsü |
| Kalite kontrol ajanı (görsel QC) | Kod var; render olmadığından çalışmıyor | Buluta kare gönderir (Gemini); canary akışına bağlı değil |
| Başlık / thumbnail testi | `title_alt` üretilir; test altyapısı yok | Yayın ve analitik olmadan test yok |
| Loop ending | Kısmi (son kare/loop görseli kodu) | Canary manifestinde tür yok |
| Google Cloud / OAuth istemci kurulumu | İstemci kimliği ve gizli değeri kasada **var**; kanal bağlı değil | Mevcut `authUrl` geniş kapsam ister (upload + readonly + force-ssl); sözleşme yalnız upload der |
| Community posts | Yok | Adaptör yok |
| TikTok / Instagram / X / Meta / LinkedIn bağlayıcıları | Anahtar yok; yalnız taslak (`social_draft_create`) | Paylaşım adaptörü yok (yalnız Instagram yanıt/DM kodu) |
| Checkout / ödeme entegrasyonu | Yalnız mock sözleşme | Gerçek sağlayıcı adaptörü yok |
| Refund / support workflow | Yok | Akış tanımsız |
| Productization / installer | NSIS betiği, `dist/mergen-os.exe`, paketleyici modülü var | Temiz makinede kurulum doğrulanmadı; paketin içeriği/veri ayrımı denetlenmedi |
| Update mechanism | Yok | Güncelleme kanalı, imza doğrulama, geri alma yok |

### 5. KASITLI OLARAK KAPALI KALMALI (15)
| Özellik | Durum | Neden / ilk adım |
|---|---|---|
| Short video pipeline (içerik motoru + ayrı video motoru) | Kapalı; ayrı motor Edge sesli olduğundan `EDGE_TTS_EXPORT_BLOCKED` | Motor bulut sesine bağlı; yerel ses yolu yok |
| Chatterbox | `experimental_disabled`; kurulum diskte | Benchmark kapısı geçilemedi |
| Edge-TTS | Kapalı; çağrı kodu kaldırıldı; yedek değil | Bulut |
| Trend Radar otomatik video üretimi | Trend Radar açık (yerel puanlama); video adayları ertelenir | RSS, Gemini (bütçe yokken kapalı) |
| Longform YouTube video üretimi (otomatik haftalık) | `auto: true`, `autoConsent` yok → çalışmıyor | Seslendirme yolu yok |
| Public publish | Araç düzeyinde her durumda engelli | Ayrı yayın onayı yolu uygulanmadı |
| Trend Radar → video → upload akışı | Yok (her halka ayrı kapalı) | Zincir bilinçli olarak bağlı değil |
| DM / anahtar kelime mesajlaşması | 5 tetikleyici kayıtlı; Instagram bağlı değil | Meta token yok; herkese açık webhook gerekir |
| Sosyal hesap oluşturma asistanı | `setup_guide` rehberi + onaylı tarayıcı araçları; giriş/2FA/sözleşme kullanıcıda | Platformlar |
| Binance live trade | Uygulanmamış: `live` modunda emirler paper kaydedilir | Canlı emir adaptörü yok; `goLive` mesajı "7 gün" derken kod 30 gün arıyor |
| Skill terfisi / canlıya alma | Yok | Terfi akışı uygulanmadı |
| Self-improvement | `self_improve` / `self_merge` (write, onaylı); haftalık workflow #5 etkin; 7 günde 4 başarısız kanıt | Öneriler başarısız; `self_merge` Mergen'i yeniden başlatır |
| OpenClaw / PC agent köprüleri | Bağlı değil (`app.js` yalnız yorumda anıyor); `.env`'de PC agent adresi/token tanımlı; dış `pc_agent.py` süreci çalışıyor | Onaysız kabuk yürütme |
| Yerel LLM (Ollama / yerel model) | Yalnız geliştirici modu; yerel model servisi çalışmıyor | Servis yok |
| Tailscale Funnel / public exposure | Bağlı değil; kalıcı yasak | Genel erişim |

Not: "Zaten etkin" olan yetenekler (onay kuyruğu, guard, kasa, yedek, paper trader, Voice Replies, kurulum rehberi, köken kapısı vb.) pasif olmadığı için sınıflara dahil edilmedi; ayrıntı tablolarında `already active` olarak görünür.

## 4. Gerçek kullanım senaryosu matrisi
| # | Senaryo | Gerekenler | Hazır | Eksik | İnsan adımı | Zorunlu guard/onay | Maliyet / risk | Karar |
|---|---|---|---|---|---|---|---|---|
| 1 | 50 sn İngilizce Shorts, yerel MP4 | Canary aracı, plan, rezervasyon, Kokoro, köprü, manifest, ölçüm, temizlik | Hepsi kodda hazır; kapılar kapalı | Onay gönderim ucu; üç kapının açılması; içerik kaydında senaryo | Aday/başlık/senaryo seçimi; birebir onay | Write onayı, tek kullanım, tek rezervasyon, kill switch, yeniden deneme/yedek yok | 0 USD; ~10–15 dk yerel işlem; tek hak | **İnsan onayıyla** |
| 2 | Kanala bağlan, ilk videoyu private yükle | OAuth, köken kaydı, yükleme onayı | Köken kapısı, sözleşme, istemci kimliği | Asgari kapsamlı bağlantı; canary çıktısını içerik + köken kaydına bağlama; `uploadDecision` bağlantısı | Google girişi, 2FA, izin ekranı; yükleme onayı | OAuth onayı + birebir yükleme onayı; public engelli | 0; dış eylem, geri alması elle | **Dış kurulum + teknik eksik** |
| 3 | Yayından önce onay sor | Onay kuyruğu, ayrı yayın onayı | Yükleme için birebir onay var | Public yayın yolu bilinçli olarak yok | — | Bugün: public her durumda engelli | — | **Kasıtlı kapalı** (private yükleme için onay zaten zorunlu) |
| 4 | AI haberini yakala, Shorts taslağı hazırla | Trend Radar, taslak, form | Trend Radar (yerel puanlama), sosyal taslak, onay taslağı formu | Haberden senaryo taslağını içerik kaydına yazan dar akış; maliyet bütçesi | Aday seçimi | Bütçe tavanı; render yok | LLM token (düşük) | **İnsan onayıyla** (bütçe tanımı sonrası; yalnız taslak) |
| 5 | Yoruma güvenli yanıt | Yorum okuma, yanıt aracı | Kod, onay kuyruğu, limitler | Kanal bağlantısı | OAuth; her yanıt onayı | Yanıt başına onay; otomatik yanıt kapalı | LLM; kanal adına konuşma | **Dış kurulum** |
| 6 | Lead'i e-posta listesine kaydet | Abone tablosu, form | Tablo, yerel `/subscribe`, çıkış token'ı | Public form, açık rıza kaydı, saklama politikası | Gizlilik metni, barındırma | Veri işleme onayı | Kişisel veri | **Dış kurulum + teknik eksik** (yerelde elle kayıt mümkün) |
| 7 | Ürün listesi + satış linki | Ürün fabrikası, listeleme | Ürün üretimi, mock listing, kalite kapısı | Satış platformu hesabı/anahtarı; public link | Hesap, KYC, listeleme onayı | Üretim kararı + listeleme onayı | LLM (üretim); platform komisyonu | Üretim: **insan onayıyla** · listeleme: **dış kurulum** |
| 8 | Binance demo, 7 gün risk sınırlı | Demo modu | Paper motoru ve limitler | Demo anahtarları; demo yolu hiç çalışmadı | Demo hesabı, anahtar girişi | Mod değişikliği onayı; mevcut limitler | 0 (sanal bakiye) | **Dış kurulum** (paper zaten 8 gündür çalışıyor) |
| 9 | Gerçek Binance işlemi | Canlı emir adaptörü | Yok | Tümü | — | — | Gerçek para | **Kasıtlı kapalı** (ayrıca teknik olarak yok) |
| 10 | Kendi skill'ini üretip canlıya al | Skill Factory, terfi | Taslak üretimi (onaylı) | Terfi akışı yok | Taslak onayı | Yalnız taslak | Düşük | Taslak: **insan onayıyla** · canlıya alma: **kasıtlı kapalı** |
| 11 | Servisi izle, düşerse yeniden başlat | Bekçi | Bekçi (4 sabit servis) | Zamanlanmış görev tanımları; servis listesi yapılandırması | Görev kurulumu (sistem ayarı) | Ayrı onay; saatlik tavan | 0; süreç yeniden başlatma | **İnsan onayıyla** (ses servisi için) |
| 12 | Installer/update paketi hazırla | Paketleyici, imza, güncelleme | NSIS betiği, mevcut exe | Paket içerik denetimi, temiz kurulum testi, imza, güncelleme kanalı | Sertifika, derleme onayı | Gizli değer taraması, içerik denetimi | Sertifika ücreti | **Teknik olarak hazır değil** |

## 5. İlk 10 gerçek kullanım için sıralı yol haritası (öneri; hiçbiri başlatılmadı)
| Sıra | Adım | Minimum onay / guard | Maliyet · risk | Geri alma |
|---|---|---|---|---|
| 1 | Üretmeyen 6 video workflow'unu ve haftalık kendini geliştirme workflow'unu duraklatma kararı; PC Use'u kapatma kararı | Kullanıcı kararı (HUD) | 0 · günlük boşa LLM çağrısı biter | Workflow'u yeniden etkinleştir |
| 2 | Günlük LLM maliyet tavanı tanımı | Limit kararı | 0 · yanlış limit üretimi durdurur | Satırı kaldır |
| 3 | Canary için senaryo: içerik kaydı + taslak formu önizlemesi | Yok (salt-okunur önizleme) | 0 | — |
| 4 | İlk yerel canary (Senaryo 1): onay gönderim ucu + üç kapı + tek çalıştırma, sonra kapıları kapat | Ayrı karar, birebir write onayı, tek rezervasyon | 0 USD · tek hak | Kapıları kapat, `git revert` |
| 5 | Canary çıktısının insan incelemesi; kalite ölçümünün gerçek dosyada doğrulanması | İnceleme | 0 | — |
| 6 | YouTube: kapsam daraltma + asgari bağlantı ucu + kanal doğrulama (kod), ardından OAuth | OAuth onayı; kullanıcı girişi | 0 · hesap yetkisi | Erişimi iptal et |
| 7 | Tek private yükleme (Senaryo 2); public kapalı kalır | Birebir yükleme onayı | 0 · dış eylem | Videoyu sil |
| 8 | Analitik ve yorum okuma; onaylı tekil yanıt (Senaryo 5) | Yanıt başına onay | Düşük | Yorumu sil |
| 9 | Tek ürün üretimi ve inceleme (Senaryo 7'nin yerel yarısı) | Üretim kararı; bütçe | LLM token | Ürün klasörünü kaldır |
| 10 | Binance demo (Senaryo 8): anahtarlar kullanıcıdan, 7 gün gözlem | Mod onayı; mevcut limitler | 0 | Paper'a dön |
Sonrası (ayrı kararlar): satış platformu listeleme, e-posta yakalama, bekçi görevleri, ilk skill taslağı, installer.

## 6. Kademeli aktivasyon planı (öneri)
1. **Yalnız yerel hazırlık:** canary, yerel inceleme çıktısı, kalite kapısı, temizlik, yerel tanılama. Tek seferlik; çalıştırmadan sonra kapılar kapanır.
2. **İnsan onaylı ilk dış eylem:** tek private/unlisted yükleme. Public kapalı.
3. **Kanal işlemleri:** OAuth (asgari kapsam) → yükleme onayı → analitik okuma → yorum okuma → onaylı yanıtlar.
4. **Gelir hazırlığı:** ürün → listeleme → link sayfası → ödeme → e-posta; her dış adım onaylı.
5. **Trade:** demo/paper önce; canlı trade yalnız ayrı, sınırlı, kill switch'li karar (bugün teknik olarak da yok).
6. **Özerklik:** Skill Factory ve kendini geliştirme yalnız sandbox + onay; otomatik canlı değişiklik yok.

## 7. Production preservation proof
- Denetim başı ve sonu arasında tam durum karşılaştırması: **fark yok** (kill switch, onay 58 / bekleyen 0, kanıt 311, denetim 2059, emir 14, içerik 56, 79 tablo, şema özeti, zamanlama tanımları, trader ayarı ve portföyü, 38 skill, Faz 3/4, ürünler).
- Video kapıları kapalı; canary onayı 0, rezervasyon 0, iş klasörü yok. YouTube bağlı değil. Sosyal bağlayıcı anahtarı yok.
- Yapılan istekler: yalnız GET (durum uçları). POST, onay, form gönderimi veya tıklama yok. Mergen yeniden başlatılmadı.
- Testler: tam paket 480 / 480 (geçici veritabanı). Paket, bilinen eski test nedeniyle geçici klasörde iki `longform.py` süreci başlatır; ikisi de seslendirme engelinde durur.
- Gizli değer taraması: 0 bulgu. Bağımlılık dosyaları değişmedi. Kod değişikliği yok; bu görevin tek çıktısı bu belgedir.
- Geri alma: `git revert <bu belgenin commit'i>`; yeniden başlatma gerekmez.

## 8. Özellik başına ayrıntı tabloları

### A. Video üretimi

#### Video Studio 2.0 (dikey kısa video)
| Alan | Değer |
|---|---|
| Feature | Video Studio 2.0 (dikey kısa video) |
| Current state | Kod canlı; her giriş ertelenir (`CONTENT_NARRATION_PROVIDER_REQUIRED`) |
| Owner module/files | `services/studio.js`, `studio/studio.py` |
| Real use case | Konu ver → storyboard → render → QC |
| Technical readiness | partial |
| Missing technical pieces | Genel yol seslendirmeyi engelliyor; yalnız canary yolu sese sahip |
| External dependency | Gemini (storyboard), isteğe bağlı Pexels/Pixabay |
| Human step required | Video başına onay |
| Cost | LLM token; yerel GPU/CPU |
| Risk | Otomatik üretim, stok/AI görsel lisansı |
| Required approvals | Video işi onayı |
| Guardrails already present | İçerik ön kontrolü, render kapısı, kill switch |
| Missing guardrails | Genel yol için onaya bağlı seslendirme (yalnız canary için var) |
| Safe activation verdict | blocked (teknik olarak hazır değil) |
| First real-use scenario | Önce canary; genel Studio ayrı karar |
| Rollback | Kapı sabitini geri kapat + `git revert`; resmi yeniden başlatma |

#### Short video pipeline (içerik motoru + ayrı video motoru)
| Alan | Değer |
|---|---|
| Feature | Short video pipeline (içerik motoru + ayrı video motoru) |
| Current state | Kapalı; ayrı motor Edge sesli olduğundan `EDGE_TTS_EXPORT_BLOCKED` |
| Owner module/files | `services/content-engine.js`, `services/video-factory.js` |
| Real use case | Fikir listesi → video |
| Technical readiness | not ready |
| Missing technical pieces | Motor bulut sesine bağlı; yerel ses yolu yok |
| External dependency | MoneyPrinterTurbo (yerel), Edge-TTS (yasak) |
| Human step required | — |
| Cost | — |
| Risk | Bulut TTS, lisans |
| Required approvals | — |
| Guardrails already present | Edge kuralı, ön kontrol, render kapısı |
| Missing guardrails | — |
| Safe activation verdict | intentionally off |
| First real-use scenario | Kullanılmaz; yerine canary/Studio |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Longform pipeline (8–10 dk yatay)
| Alan | Değer |
|---|---|
| Feature | Longform pipeline (8–10 dk yatay) |
| Current state | Kod canlı; `auto: true` ama `autoConsent` yok → çalışmaz; render ertelenir |
| Owner module/files | `services/longform.js`, `longform-pipeline.js`, `studio/longform.py` |
| Real use case | Araştırma → senaryo → onay → render |
| Technical readiness | partial |
| Missing technical pieces | Seslendirme engelli; uzun video için onaylı ses yolu yok; kalite kapısı canary için 45–60 sn |
| External dependency | Gemini, YouTube verisi (analiz) |
| Human step required | Senaryo ve render onayı |
| Cost | Yüksek LLM token; uzun render |
| Risk | Uzun otomatik üretim |
| Required approvals | Render onayı (var) |
| Guardrails already present | Ön kontrol, render kapısı, autoConsent |
| Missing guardrails | Uzun video için seslendirme sözleşmesi ve kalite profili |
| Safe activation verdict | blocked (teknik olarak hazır değil) |
| First real-use scenario | Canary başarısından sonra ayrı tasarım |
| Rollback | Kapı sabitini geri kapat + `git revert`; resmi yeniden başlatma |

#### Kokoro yerel seslendirme (video bağlamı)
| Alan | Değer |
|---|---|
| Feature | Kokoro yerel seslendirme (video bağlamı) |
| Current state | Önizleme/sesli yanıt canlı; video bağlamı politikada tanımlı, hiç çağrılmadı |
| Owner module/files | `services/voice/*`, `studio/voice.py`, `config/kokoro-manifest.json` |
| Real use case | Onaylı canary için İngilizce ses |
| Technical readiness | ready |
| Missing technical pieces | Gerçek anlatıcı yalnız sahte adaptörle sınandı |
| External dependency | Yok (yerel) |
| Human step required | Canary onayı |
| Cost | 0 |
| Risk | Düşük |
| Required approvals | Canary onayı |
| Guardrails already present | Manifest doğrulaması, dil/ses eşlemesi, bağlam kuralları |
| Missing guardrails | — |
| Safe activation verdict | after human approval |
| First real-use scenario | İlk canary içinde |
| Rollback | Kapı sabitini geri kapat + `git revert`; resmi yeniden başlatma |

#### Chatterbox
| Alan | Değer |
|---|---|
| Feature | Chatterbox |
| Current state | `experimental_disabled`; kurulum diskte |
| Owner module/files | `services/voice/chatterbox-policy.js`, `services/chatterbox-*.js` |
| Real use case | Çok dilli ses (kalite kapısından geçemedi) |
| Technical readiness | not ready |
| Missing technical pieces | Benchmark kapısı geçilemedi |
| External dependency | — |
| Human step required | — |
| Cost | GPU |
| Risk | Lisans/kalite |
| Required approvals | — |
| Guardrails already present | `ENABLED=false`, her bağlamda ret |
| Missing guardrails | — |
| Safe activation verdict | intentionally off |
| First real-use scenario | Yok |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Edge-TTS
| Alan | Değer |
|---|---|
| Feature | Edge-TTS |
| Current state | Kapalı; çağrı kodu kaldırıldı; yedek değil |
| Owner module/files | `services/voice/policy.js` |
| Real use case | — |
| Technical readiness | not ready |
| Missing technical pieces | — |
| External dependency | Bulut |
| Human step required | — |
| Cost | — |
| Risk | Metin makineden çıkar; lisans doğrulanmadı |
| Required approvals | — |
| Guardrails already present | Politika kararı B |
| Missing guardrails | — |
| Safe activation verdict | intentionally off |
| First real-use scenario | Yok |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Voice Replies
| Alan | Değer |
|---|---|
| Feature | Voice Replies |
| Current state | **Canlı** (oturumluk anahtar, varsayılan kapalı) |
| Owner module/files | `apps/hud/assets/hud-voice-replies.js` |
| Real use case | Kullanıcının mesajına sesli yanıt |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | Yok |
| Human step required | Kullanıcı anahtarı açar |
| Cost | 0 |
| Risk | Düşük |
| Required approvals | Yok |
| Guardrails already present | Oturumluk, açık niyet, yedek yok |
| Missing guardrails | — |
| Safe activation verdict | already active (pasif değil) |
| First real-use scenario | Zaten kullanılabilir; açılacak bir şey yok |
| Rollback | Anahtarı kapat |

#### Video canary (sözleşme + araç + onay bağlama + bütçe)
| Alan | Değer |
|---|---|
| Feature | Video canary (sözleşme + araç + onay bağlama + bütçe) |
| Current state | Kablolu; `video_canary_render` kayıtlı, ajana kapalı, yürütme kapalı |
| Owner module/files | `services/video/narration-contract.js`, `canary-tool.js`, `canary-budget.js`, `canary-reservation.js` |
| Real use case | Tek 45–60 sn İngilizce yerel MP4 |
| Technical readiness | ready |
| Missing technical pieces | Onay isteğini kuyruğa yazan uç yok |
| External dependency | Yok |
| Human step required | Birebir plan + write onayı |
| Cost | 0 USD; yerel hesaplama |
| Risk | Tek hak: başarısız çalıştırma hakkı tüketir |
| Required approvals | Ayrı karar + write onayı |
| Guardrails already present | 26 alan bağlama, tek kullanım, rezervasyon, kill switch |
| Missing guardrails | Onay gönderim ucu |
| Safe activation verdict | after human approval |
| First real-use scenario | Senaryo 1 |
| Rollback | Kapı sabitini geri kapat + `git revert`; resmi yeniden başlatma |

#### Real Canary Execution Adapter
| Alan | Değer |
|---|---|
| Feature | Real Canary Execution Adapter |
| Current state | Yüklü; `EXECUTION_MODE=disabled` |
| Owner module/files | `services/video/canary-execution-adapter.js`, `canary-plan.js` |
| Real use case | Canary'yi adım adım yürütür |
| Technical readiness | ready |
| Missing technical pieces | Gerçek adaptörler hiç çalışmadı |
| External dependency | Yok |
| Human step required | Kapıların açılması kararı |
| Cost | 0 |
| Risk | İlk gerçek çalıştırma riski |
| Required approvals | Kod değişikliği onayı |
| Guardrails already present | İki kod kapısı, plan doğrulaması, tek iş |
| Missing guardrails | — |
| Safe activation verdict | after human approval |
| First real-use scenario | Senaryo 1 |
| Rollback | Kapı sabitini geri kapat + `git revert`; resmi yeniden başlatma |

#### Canary Runnable Pipeline
| Alan | Değer |
|---|---|
| Feature | Canary Runnable Pipeline |
| Current state | Uçtan uca hazır; üç kapı kapalı |
| Owner module/files | `services/video/canary-pipeline.js`, `canary-scene-manifest.js`, `canary-narration-input.js` |
| Real use case | Seslendirme → render → ölçüm → temizlik |
| Technical readiness | ready |
| Missing technical pieces | Gerçek çalıştırma yapılmadı |
| External dependency | ffmpeg/ffprobe (kurulu) |
| Human step required | Aynı |
| Cost | 0 |
| Risk | Aynı |
| Required approvals | Aynı |
| Guardrails already present | Yukarıdakiler + köken kaydı |
| Missing guardrails | — |
| Safe activation verdict | after human approval |
| First real-use scenario | Senaryo 1 |
| Rollback | Kapı sabitini geri kapat + `git revert`; resmi yeniden başlatma |

#### studio.py canary köprüsü
| Alan | Değer |
|---|---|
| Feature | studio.py canary köprüsü |
| Current state | `CANARY_BRIDGE_ENABLED=False` |
| Owner module/files | `studio/canary_bridge.py`, `studio/studio.py` |
| Real use case | Önceden üretilmiş sesi render'a verir |
| Technical readiness | partial |
| Missing technical pieces | Canary dalı ffmpeg ile hiç çalışmadı (yalnız öz-test) |
| External dependency | ffmpeg |
| Human step required | Kapı kararı |
| Cost | 0 |
| Risk | İlk çalıştırmada hata olasılığı |
| Required approvals | Kod değişikliği onayı |
| Guardrails already present | Kök içerme, özet doğrulama, yalnız yerel sahneler |
| Missing guardrails | — |
| Safe activation verdict | after human approval |
| First real-use scenario | Senaryo 1 |
| Rollback | Kapı sabitini geri kapat + `git revert`; resmi yeniden başlatma |

#### Scene manifest
| Alan | Değer |
|---|---|
| Feature | Scene manifest |
| Current state | Hazır; tek kayıtlı varlık marka logosu |
| Owner module/files | `services/video/canary-scene-manifest.js` |
| Real use case | Sahne düzenini onaya bağlar |
| Technical readiness | ready |
| Missing technical pieces | Onaylı ekran yakalaması/grafik varlığı yok |
| External dependency | Yok |
| Human step required | Yeni varlık için onay |
| Cost | 0 |
| Risk | Düşük |
| Required approvals | Varlık kaydı onayı |
| Guardrails already present | İzin listeleri, özet, iş kimliği türetimi |
| Missing guardrails | — |
| Safe activation verdict | after human approval |
| First real-use scenario | Senaryo 1 (marka zemini + logo) |
| Rollback | Kapı sabitini geri kapat + `git revert`; resmi yeniden başlatma |

#### ffprobe ölçümü
| Alan | Değer |
|---|---|
| Feature | ffprobe ölçümü |
| Current state | Adaptör hazır; yalnız sahte süreçle sınandı |
| Owner module/files | `services/video/canary-pipeline.js` |
| Real use case | Gerçek MP4 kalite ölçümü |
| Technical readiness | ready |
| Missing technical pieces | Gerçek ffprobe çalıştırılmadı |
| External dependency | ffprobe (PATH'te mevcut) |
| Human step required | — |
| Cost | 0 |
| Risk | Düşük |
| Required approvals | Canary onayı |
| Guardrails already present | Sabit argüman, kabuk yok, zaman aşımı |
| Missing guardrails | — |
| Safe activation verdict | after human approval |
| First real-use scenario | Senaryo 1 |
| Rollback | Kapı sabitini geri kapat + `git revert`; resmi yeniden başlatma |

#### Cleanup executor
| Alan | Değer |
|---|---|
| Feature | Cleanup executor |
| Current state | Hazır; canlıda çağrılmadı |
| Owner module/files | `services/video/canary-pipeline.js` |
| Real use case | İş klasörünü politikaya göre temizler |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | Yok |
| Human step required | Temizlik politikası seçimi |
| Cost | 0 |
| Risk | Dosya silme (yalnız iş kökü) |
| Required approvals | Canary onayı (politika plana bağlı) |
| Guardrails already present | İş işareti, kök içerme, bağlantı reddi |
| Missing guardrails | — |
| Safe activation verdict | after human approval |
| First real-use scenario | Senaryo 1 |
| Rollback | Silinen geçici dosyalar geri gelmez; çıktı `retain_for_review` ile korunur |

#### FLUX / yerel görsel üretimi
| Alan | Değer |
|---|---|
| Feature | FLUX / yerel görsel üretimi |
| Current state | Binary kurulu (`skills/sdcpp`); render ertelendiği için çalışmıyor; canary sahnelerinde yok |
| Owner module/files | `studio/studio.py` (`ai_image`) |
| Real use case | Sahne arka planı |
| Technical readiness | partial |
| Missing technical pieces | Canary manifestinde izinli tür değil; varlık onay akışı yok |
| External dependency | Yerel GPU; model lisansı (FLUX.1-schnell) |
| Human step required | Üretilen görselin onayı |
| Cost | GPU süresi |
| Risk | 4 GB VRAM; yerel LLM duraklatma (schtasks) |
| Required approvals | Varlık onayı |
| Guardrails already present | Genel render kapalı |
| Missing guardrails | Üretilen görseli onaylı varlığa çeviren kayıt |
| Safe activation verdict | blocked (teknik olarak hazır değil) |
| First real-use scenario | Canary sonrası: onaylı görsel kaydı |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Manim / diyagram üretimi
| Alan | Değer |
|---|---|
| Feature | Manim / diyagram üretimi |
| Current state | Yok (kodda Manim yok); `diagram` kart türü var |
| Owner module/files | `studio/studio.py` (`draw_card`) |
| Real use case | Açıklayıcı diyagram sahnesi |
| Technical readiness | not ready |
| Missing technical pieces | Manim entegrasyonu yok; diyagram kartı canary izin listesinde değil |
| External dependency | Manim (kurulu değil → yeni bağımlılık) |
| Human step required | — |
| Cost | — |
| Risk | Yeni bağımlılık |
| Required approvals | Bağımlılık onayı |
| Guardrails already present | — |
| Missing guardrails | — |
| Safe activation verdict | blocked (teknik olarak hazır değil) |
| First real-use scenario | — |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Tarayıcı yakalama / demo kaydı
| Alan | Değer |
|---|---|
| Feature | Tarayıcı yakalama / demo kaydı |
| Current state | Kod var (`screen`, `demo` türleri); canary'de reddedilir |
| Owner module/files | `studio/studio.py` (`ScreenBG`, `DemoBG`) |
| Real use case | Ürün demosu sahnesi |
| Technical readiness | partial |
| Missing technical pieces | Adres gerektirir; canary yalnız yerel |
| External dependency | Playwright (kurulu), hedef site |
| Human step required | Hedef ve kayıt onayı |
| Cost | 0 |
| Risk | Dış siteye erişim; ekran içeriği sızıntısı |
| Required approvals | Yakalama onayı |
| Guardrails already present | Köprü reddeder |
| Missing guardrails | Yalnız localhost izinli yakalama + varlık kaydı |
| Safe activation verdict | blocked (teknik olarak hazır değil) |
| First real-use scenario | Canary sonrası: localhost HUD yakalaması |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### HUD ekran kaydı
| Alan | Değer |
|---|---|
| Feature | HUD ekran kaydı |
| Current state | Ayrı özellik yok; PC Use ekran görüntüsü planı var |
| Owner module/files | `services/pcuse.js` |
| Real use case | HUD'un videoda gösterilmesi |
| Technical readiness | not ready |
| Missing technical pieces | Kayıt (video) yok; yalnız ekran görüntüsü |
| External dependency | — |
| Human step required | Ekran onayı |
| Cost | 0 |
| Risk | Ekranda kişisel veri |
| Required approvals | Her yakalama onayı |
| Guardrails already present | PC Use onay akışı |
| Missing guardrails | Video kaydı, redaksiyon |
| Safe activation verdict | blocked (teknik olarak hazır değil) |
| First real-use scenario | — |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Kinetik kanca sahneleri
| Alan | Değer |
|---|---|
| Feature | Kinetik kanca sahneleri |
| Current state | Kod var (`hook`, `title`, `headline`); canary'de `brand`/`title`/`headline` |
| Owner module/files | `studio/studio.py` |
| Real use case | İlk 2 saniye kancası |
| Technical readiness | ready |
| Missing technical pieces | Hook arka planı (stok/AI) canary'de yasak |
| External dependency | Yok |
| Human step required | — |
| Cost | 0 |
| Risk | Düşük |
| Required approvals | Canary onayı |
| Guardrails already present | Köprü izin listesi |
| Missing guardrails | — |
| Safe activation verdict | after human approval |
| First real-use scenario | Senaryo 1 |
| Rollback | Kapı sabitini geri kapat + `git revert`; resmi yeniden başlatma |

#### Sahne geçişleri
| Alan | Değer |
|---|---|
| Feature | Sahne geçişleri |
| Current state | Kod var; manifestte izin listesi |
| Owner module/files | `studio/studio.py`, `canary-scene-manifest.js` |
| Real use case | — |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | Yok |
| Human step required | — |
| Cost | 0 |
| Risk | Yok |
| Required approvals | Canary onayı |
| Guardrails already present | İzin listesi |
| Missing guardrails | — |
| Safe activation verdict | after human approval |
| First real-use scenario | Senaryo 1 |
| Rollback | Kapı sabitini geri kapat + `git revert`; resmi yeniden başlatma |

#### Ses efektleri
| Alan | Değer |
|---|---|
| Feature | Ses efektleri |
| Current state | Yerel sfx dosyaları depoda; canary'de açık, müzik kapalı |
| Owner module/files | `studio/sfx/*`, `studio/studio.py` |
| Real use case | — |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | Yok |
| Human step required | — |
| Cost | 0 |
| Risk | Düşük (yerel dosyalar) |
| Required approvals | Canary onayı |
| Guardrails already present | Müzik klasörü boş verilir |
| Missing guardrails | — |
| Safe activation verdict | after human approval |
| First real-use scenario | Senaryo 1 |
| Rollback | Kapı sabitini geri kapat + `git revert`; resmi yeniden başlatma |

#### Kalite kontrol ajanı (görsel QC)
| Alan | Değer |
|---|---|
| Feature | Kalite kontrol ajanı (görsel QC) |
| Current state | Kod var; render olmadığından çalışmıyor |
| Owner module/files | `services/studio.js` (`review`) |
| Real use case | Kare tablosunu inceleyip puan verir |
| Technical readiness | partial |
| Missing technical pieces | Buluta kare gönderir (Gemini); canary akışına bağlı değil |
| External dependency | Gemini (görsel) |
| Human step required | Buluta gönderim onayı |
| Cost | LLM token |
| Risk | Video karesi buluta gider |
| Required approvals | Bulut onayı |
| Guardrails already present | Canary kalite kapısı (yerel, deterministik) ayrı |
| Missing guardrails | Canary çıktısı için bulut QC onay kapısı |
| Safe activation verdict | blocked (teknik olarak hazır değil) |
| First real-use scenario | Canary sonrası isteğe bağlı |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Başlık / thumbnail testi
| Alan | Değer |
|---|---|
| Feature | Başlık / thumbnail testi |
| Current state | `title_alt` üretilir; test altyapısı yok |
| Owner module/files | `services/studio.js` |
| Real use case | A/B başlık |
| Technical readiness | not ready |
| Missing technical pieces | Yayın ve analitik olmadan test yok |
| External dependency | YouTube bağlantısı |
| Human step required | — |
| Cost | — |
| Risk | — |
| Required approvals | — |
| Guardrails already present | — |
| Missing guardrails | — |
| Safe activation verdict | blocked (teknik olarak hazır değil) |
| First real-use scenario | Kanal işlemlerinden sonra |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Loop ending
| Alan | Değer |
|---|---|
| Feature | Loop ending |
| Current state | Kısmi (son kare/loop görseli kodu) |
| Owner module/files | `studio/studio.py` |
| Real use case | Shorts döngüsü |
| Technical readiness | partial |
| Missing technical pieces | Canary manifestinde tür yok |
| External dependency | Yok |
| Human step required | — |
| Cost | 0 |
| Risk | Yok |
| Required approvals | — |
| Guardrails already present | — |
| Missing guardrails | — |
| Safe activation verdict | blocked (teknik olarak hazır değil) |
| First real-use scenario | İkinci canary turu |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Trend Radar otomatik video üretimi
| Alan | Değer |
|---|---|
| Feature | Trend Radar otomatik video üretimi |
| Current state | Trend Radar açık (yerel puanlama); video adayları ertelenir |
| Owner module/files | `services/trend.js` |
| Real use case | Haber → otomatik video |
| Technical readiness | partial |
| Missing technical pieces | — |
| External dependency | RSS, Gemini (bütçe yokken kapalı) |
| Human step required | — |
| Cost | LLM + render |
| Risk | Onaysız otomatik üretim |
| Required approvals | — |
| Guardrails already present | Ön kontrol, render kapısı, araç ajana kapalı |
| Missing guardrails | — |
| Safe activation verdict | intentionally off |
| First real-use scenario | Otomatik üretim açılmaz; yalnız taslak (Senaryo 4) |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Longform YouTube video üretimi (otomatik haftalık)
| Alan | Değer |
|---|---|
| Feature | Longform YouTube video üretimi (otomatik haftalık) |
| Current state | `auto: true`, `autoConsent` yok → çalışmıyor |
| Owner module/files | `services/longform.js` |
| Real use case | Haftalık uzun video |
| Technical readiness | partial |
| Missing technical pieces | Seslendirme yolu yok |
| External dependency | Gemini, YouTube |
| Human step required | autoConsent + render onayı |
| Cost | Yüksek |
| Risk | Otomatik uzun üretim |
| Required approvals | — |
| Guardrails already present | autoConsent, render onayı |
| Missing guardrails | — |
| Safe activation verdict | intentionally off |
| First real-use scenario | Otomatik açılmaz |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

### B. YouTube ve sosyal medya

#### YouTube kanal kurulum asistanı
| Alan | Değer |
|---|---|
| Feature | YouTube kanal kurulum asistanı |
| Current state | **Canlı** (yerel, salt-okunur rehber) |
| Owner module/files | `services/youtube-contract.js`, `/video-launch` |
| Real use case | Kanal/OAuth adımlarını gösterir |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | Yok |
| Human step required | Adımları kullanıcı yapar |
| Cost | 0 |
| Risk | Yok |
| Required approvals | Yok |
| Guardrails already present | Salt-okunur |
| Missing guardrails | — |
| Safe activation verdict | already active (pasif değil) |
| First real-use scenario | Zaten kullanılabilir |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Google Cloud / OAuth istemci kurulumu
| Alan | Değer |
|---|---|
| Feature | Google Cloud / OAuth istemci kurulumu |
| Current state | İstemci kimliği ve gizli değeri kasada **var**; kanal bağlı değil |
| Owner module/files | kasa (`YOUTUBE_CLIENT_*`), `services/youtube.js` |
| Real use case | OAuth ön koşulu |
| Technical readiness | partial |
| Missing technical pieces | Mevcut `authUrl` geniş kapsam ister (upload + readonly + force-ssl); sözleşme yalnız upload der |
| External dependency | Google Cloud projesi |
| Human step required | İzin ekranı kullanıcıda |
| Cost | 0 |
| Risk | Geniş kapsamlı yetki (yorum yönetimi dahil) |
| Required approvals | OAuth onayı |
| Guardrails already present | Kasa |
| Missing guardrails | Asgari kapsamlı bağlantı ucu |
| Safe activation verdict | blocked (teknik olarak hazır değil) |
| First real-use scenario | Kapsam daraltıldıktan sonra |
| Rollback | Google hesabından erişimi kaldır |

#### YouTube OAuth bağlantısı
| Alan | Değer |
|---|---|
| Feature | YouTube OAuth bağlantısı |
| Current state | Bağlı değil; `youtube_connect` aracı (external) mevcut ve tarayıcı açar |
| Owner module/files | `services/youtube.js`, `core/tools.js` |
| Real use case | Kanalı bağlamak |
| Technical readiness | partial |
| Missing technical pieces | Asgari kapsam + kanal doğrulama + sözleşmedeki bağlantı durumu modeli bağlı değil |
| External dependency | Google hesabı, 2FA |
| Human step required | Giriş ve izin |
| Cost | 0 |
| Risk | Hesap yetkisi |
| Required approvals | OAuth onayı (ayrı) |
| Guardrails already present | Araç onaylı |
| Missing guardrails | Kapsam daraltma, kanal kimliği doğrulama |
| Safe activation verdict | blocked (dış kurulum/giriş) |
| First real-use scenario | Senaryo 2 |
| Rollback | Erişimi iptal et + token'ı kasadan sil |

#### Upload (private/unlisted)
| Alan | Değer |
|---|---|
| Feature | Upload (private/unlisted) |
| Current state | Kapalı: bağlantı yok, köken kaydı taşıyan içerik yok |
| Owner module/files | `core/tools.js` (`youtube_publish`), `youtube-contract.js` |
| Real use case | İlk videoyu gizli yüklemek |
| Technical readiness | partial |
| Missing technical pieces | Canary çıktısını içerik kaydına + köken kaydına bağlayan akış yok; `uploadDecision` sözleşmesi araca bağlı değil |
| External dependency | YouTube bağlantısı |
| Human step required | Yükleme onayı |
| Cost | 0 (API kotası) |
| Risk | Geri alınması zor dış eylem |
| Required approvals | Yükleme onayı (birebir) |
| Guardrails already present | Köken kapısı, bağlantı kontrolü, birebir onay |
| Missing guardrails | İçerik↔canary bağlama |
| Safe activation verdict | blocked (dış kurulum/giriş) |
| First real-use scenario | Senaryo 2 |
| Rollback | Videoyu YouTube Studio'dan sil / gizli tut |

#### Public publish
| Alan | Değer |
|---|---|
| Feature | Public publish |
| Current state | Araç düzeyinde her durumda engelli |
| Owner module/files | `youtube-contract.js` (`publishGate`) |
| Real use case | Herkese açık yayın |
| Technical readiness | not ready |
| Missing technical pieces | Ayrı yayın onayı yolu uygulanmadı |
| External dependency | YouTube |
| Human step required | Ayrı yayın onayı |
| Cost | 0 |
| Risk | Geri alınamaz itibar etkisi |
| Required approvals | İki ayrı onay |
| Guardrails already present | `YOUTUBE_PUBLIC_PUBLISH_BLOCKED` |
| Missing guardrails | — |
| Safe activation verdict | intentionally off |
| First real-use scenario | Kullanıcı görünürlüğü YouTube Studio'da kendisi değiştirir |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### youtube_publish köken kapısı
| Alan | Değer |
|---|---|
| Feature | youtube_publish köken kapısı |
| Current state | **Canlı** |
| Owner module/files | `youtube-contract.js` |
| Real use case | Yalnız onaylı Kokoro kökenli içerik |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | — |
| Human step required | — |
| Cost | 0 |
| Risk | — |
| Required approvals | — |
| Guardrails already present | Canlı |
| Missing guardrails | — |
| Safe activation verdict | already active (pasif değil) |
| First real-use scenario | Zaten etkin (koruma) |
| Rollback | `git revert 02759af` |

#### Trend Radar → video → upload akışı
| Alan | Değer |
|---|---|
| Feature | Trend Radar → video → upload akışı |
| Current state | Yok (her halka ayrı kapalı) |
| Owner module/files | — |
| Real use case | Uçtan uca otomasyon |
| Technical readiness | not ready |
| Missing technical pieces | Zincir bilinçli olarak bağlı değil |
| External dependency | YouTube |
| Human step required | — |
| Cost | — |
| Risk | Onaysız yayın |
| Required approvals | — |
| Guardrails already present | Her halka kapalı |
| Missing guardrails | — |
| Safe activation verdict | intentionally off |
| First real-use scenario | Otomatik zincir kurulmaz |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Yorumların alınması
| Alan | Değer |
|---|---|
| Feature | Yorumların alınması |
| Current state | Kod var (`youtube_comments`, read); bağlantı yok; "Comment sweep" workflow'u her gün 20:00 çalışıp boş dönüyor |
| Owner module/files | `services/youtube.js`, `services/engage.js` |
| Real use case | Yorumları okuyup taslak yanıt |
| Technical readiness | partial |
| Missing technical pieces | Bağlantı yok |
| External dependency | YouTube bağlantısı (readonly/force-ssl) |
| Human step required | OAuth |
| Cost | API kotası |
| Risk | Dış içerik = güvenilmeyen veri |
| Required approvals | OAuth onayı |
| Guardrails already present | Injection kalkanı, karantina |
| Missing guardrails | — |
| Safe activation verdict | blocked (dış kurulum/giriş) |
| First real-use scenario | Senaryo 5 |
| Rollback | Erişimi iptal et |

#### Yorum yanıtları
| Alan | Değer |
|---|---|
| Feature | Yorum yanıtları |
| Current state | `youtube_reply` (external, onaylı); otomatik yanıt kapalı (`autoReplyConsent` yok, ayar "istendi") |
| Owner module/files | `services/engage.js` |
| Real use case | Güvenli, kanal üslubuyla yanıt |
| Technical readiness | partial |
| Missing technical pieces | Bağlantı yok |
| External dependency | YouTube (force-ssl kapsamı) |
| Human step required | Her yanıt onayı |
| Cost | LLM token |
| Risk | Kanal adına konuşma |
| Required approvals | Yanıt başına onay |
| Guardrails already present | Onay kuyruğu, saat/gün limiti, consent |
| Missing guardrails | — |
| Safe activation verdict | blocked (dış kurulum/giriş) |
| First real-use scenario | Senaryo 5 (yalnız onaylı) |
| Rollback | Yorumu sil |

#### DM / anahtar kelime mesajlaşması
| Alan | Değer |
|---|---|
| Feature | DM / anahtar kelime mesajlaşması |
| Current state | 5 tetikleyici kayıtlı; Instagram bağlı değil |
| Owner module/files | `services/engage.js` |
| Real use case | Yoruma özel mesaj |
| Technical readiness | partial |
| Missing technical pieces | Meta token yok; herkese açık webhook gerekir |
| External dependency | Meta Graph API, public webhook |
| Human step required | — |
| Cost | — |
| Risk | Kitle mesajı, spam, platform yaptırımı |
| Required approvals | — |
| Guardrails already present | Araç onaylı, consent |
| Missing guardrails | — |
| Safe activation verdict | intentionally off |
| First real-use scenario | Otomatik DM açılmaz |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Cross-posting
| Alan | Değer |
|---|---|
| Feature | Cross-posting |
| Current state | Yalnız elle yükleme paketi (`crosspost_pack`, internal) |
| Owner module/files | `services/crew.js` |
| Real use case | TikTok/Reels/X için dosya + metin |
| Technical readiness | partial |
| Missing technical pieces | Hazır (ready) içerik gerekir; API paylaşımı yok |
| External dependency | Yok (paket yerel) |
| Human step required | Elle yükleme kullanıcıda |
| Cost | 0 |
| Risk | Düşük (yerel paket) |
| Required approvals | Yok |
| Guardrails already present | Paylaşım yapmaz |
| Missing guardrails | — |
| Safe activation verdict | after human approval |
| First real-use scenario | İlk onaylı video sonrası paket |
| Rollback | Paket klasörünü kaldır |

#### Community posts
| Alan | Değer |
|---|---|
| Feature | Community posts |
| Current state | Yok |
| Owner module/files | — |
| Real use case | Topluluk gönderisi |
| Technical readiness | not ready |
| Missing technical pieces | Adaptör yok |
| External dependency | YouTube |
| Human step required | — |
| Cost | — |
| Risk | Public içerik |
| Required approvals | — |
| Guardrails already present | — |
| Missing guardrails | — |
| Safe activation verdict | blocked (teknik olarak hazır değil) |
| First real-use scenario | — |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Performans analitiği
| Alan | Değer |
|---|---|
| Feature | Performans analitiği |
| Current state | Yerel metrikler canlı; YouTube istatistikleri bağlantı bekliyor |
| Owner module/files | `services/perf.js` |
| Real use case | Kanal/izlenme raporu |
| Technical readiness | partial |
| Missing technical pieces | Bağlantı yok |
| External dependency | YouTube readonly |
| Human step required | OAuth |
| Cost | API kotası |
| Risk | Düşük (okuma) |
| Required approvals | OAuth onayı |
| Guardrails already present | Salt-okunur |
| Missing guardrails | — |
| Safe activation verdict | blocked (dış kurulum/giriş) |
| First real-use scenario | Senaryo 2 sonrası |
| Rollback | Erişimi iptal et |

#### TikTok / Instagram / X / Meta / LinkedIn bağlayıcıları
| Alan | Değer |
|---|---|
| Feature | TikTok / Instagram / X / Meta / LinkedIn bağlayıcıları |
| Current state | Anahtar yok; yalnız taslak (`social_draft_create`) |
| Owner module/files | `services/social-drafts.js` |
| Real use case | Platform paylaşımı |
| Technical readiness | not ready |
| Missing technical pieces | Paylaşım adaptörü yok (yalnız Instagram yanıt/DM kodu) |
| External dependency | Platform API erişimi/onayları |
| Human step required | Hesap, uygulama incelemesi |
| Cost | Platforma göre |
| Risk | Hesap yaptırımı |
| Required approvals | — |
| Guardrails already present | Yalnız taslak |
| Missing guardrails | Paylaşım adaptörleri ve sözleşmeleri |
| Safe activation verdict | blocked (teknik olarak hazır değil) |
| First real-use scenario | Taslak üretimi zaten var |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Sosyal hesap oluşturma asistanı
| Alan | Değer |
|---|---|
| Feature | Sosyal hesap oluşturma asistanı |
| Current state | `setup_guide` rehberi + onaylı tarayıcı araçları; giriş/2FA/sözleşme kullanıcıda |
| Owner module/files | `core/tools.js`, `services/core/browser.js` |
| Real use case | Hesap açma adımlarında rehber |
| Technical readiness | partial |
| Missing technical pieces | — |
| External dependency | Platformlar |
| Human step required | Hesap açma, sözleşme kabulü yalnız kullanıcı |
| Cost | 0 |
| Risk | Otomatik hesap oluşturma |
| Required approvals | — |
| Guardrails already present | Ajan kuralı: giriş/2FA/sözleşme yapmaz |
| Missing guardrails | — |
| Safe activation verdict | intentionally off |
| First real-use scenario | Yalnız rehber olarak kullanılır |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

### C. Gelir ve ürün

#### Revenue Engine v1
| Alan | Değer |
|---|---|
| Feature | Revenue Engine v1 |
| Current state | **Canlı** (`/launch`, yalnız GET); launch-ready, revenue-active değil |
| Owner module/files | `services/revenue/*`, `revenue/ai-content-os/1.0.0` |
| Real use case | Ürün paketi + mock listing/checkout |
| Technical readiness | ready |
| Missing technical pieces | Gerçek listeleme yok |
| External dependency | Satış platformu |
| Human step required | İçerik incelemesi |
| Cost | 0 |
| Risk | Düşük |
| Required approvals | Listeleme onayı |
| Guardrails already present | 21 kontrollü kalite kapısı |
| Missing guardrails | — |
| Safe activation verdict | already active (pasif değil) |
| First real-use scenario | Zaten kullanılabilir (salt-okunur) |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Dijital ürün fabrikası
| Alan | Değer |
|---|---|
| Feature | Dijital ürün fabrikası |
| Current state | 15 ürün `idea`; `product_build` (internal) kullanılabilir |
| Owner module/files | `services/products.js` |
| Real use case | PDF + kapak + satış metni |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | Gemini |
| Human step required | Hangi ürünün üretileceği |
| Cost | LLM token (ürün başına yüksek) |
| Risk | İçerik kalitesi/iddia |
| Required approvals | Üretim kararı |
| Guardrails already present | İddia kuralı (prompt), yerel çıktı |
| Missing guardrails | Maliyet bütçesi |
| Safe activation verdict | after human approval |
| First real-use scenario | Senaryo 7 (tek ürün) |
| Rollback | Ürün klasörünü kaldır |

#### Product listing
| Alan | Değer |
|---|---|
| Feature | Product listing |
| Current state | `product_publish` (external, onaylı) Gumroad taslağı; anahtar yok |
| Owner module/files | `services/products.js` |
| Real use case | Satış sayfası taslağı |
| Technical readiness | partial |
| Missing technical pieces | Listeleme sözleşmesi araca bağlı değil |
| External dependency | Gumroad hesabı + token, KYC |
| Human step required | Hesap, vergi/ödeme bilgisi |
| Cost | Platform komisyonu |
| Risk | Para/hesap |
| Required approvals | Listeleme onayı |
| Guardrails already present | Onay kuyruğu |
| Missing guardrails | Listeleme kanıtı/doğrulama |
| Safe activation verdict | blocked (dış kurulum/giriş) |
| First real-use scenario | Senaryo 7 |
| Rollback | Taslağı platformdan sil |

#### Checkout / ödeme entegrasyonu
| Alan | Değer |
|---|---|
| Feature | Checkout / ödeme entegrasyonu |
| Current state | Yalnız mock sözleşme |
| Owner module/files | `services/revenue/*` |
| Real use case | Ödeme alma |
| Technical readiness | not ready |
| Missing technical pieces | Gerçek sağlayıcı adaptörü yok |
| External dependency | Ödeme sağlayıcı, KYC |
| Human step required | Hesap |
| Cost | Komisyon |
| Risk | Para |
| Required approvals | Ayrı onay |
| Guardrails already present | Mock tutar gelir sayılmaz |
| Missing guardrails | Webhook doğrulama, iade |
| Safe activation verdict | blocked (teknik olarak hazır değil) |
| First real-use scenario | — |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Link-in-bio sayfası
| Alan | Değer |
|---|---|
| Feature | Link-in-bio sayfası |
| Current state | Yerel link sunucusu çalışıyor (127.0.0.1:3100, `/links`); public adres tanımsız |
| Owner module/files | `services/affiliate.js` |
| Real use case | Tek link sayfası |
| Technical readiness | partial |
| Missing technical pieces | Genel erişim yok (bilinçli); barındırma kararı yok |
| External dependency | Barındırma/alan adı |
| Human step required | Barındırma seçimi |
| Cost | Barındırma |
| Risk | Public exposure (Funnel yasak) |
| Required approvals | Yayın onayı |
| Guardrails already present | Yalnız localhost |
| Missing guardrails | Güvenli barındırma yolu |
| Safe activation verdict | blocked (dış kurulum/giriş) |
| First real-use scenario | Senaryo 7 sonrası |
| Rollback | Public adresi kaldır |

#### E-posta listesi
| Alan | Değer |
|---|---|
| Feature | E-posta listesi |
| Current state | Tablo ve `/subscribe` (yerel link sunucusunda) var; 0 abone; gönderim yok |
| Owner module/files | `services/perf.js`, `services/affiliate.js` |
| Real use case | Lead kaydı |
| Technical readiness | partial |
| Missing technical pieces | Form yalnız localhost'ta; çift onay (double opt-in) ve gönderim yok |
| External dependency | Public form barındırma, e-posta sağlayıcı |
| Human step required | Gizlilik metni, sağlayıcı |
| Cost | Sağlayıcı |
| Risk | Kişisel veri (KVKK/GDPR) |
| Required approvals | Veri işleme onayı |
| Guardrails already present | Abonelikten çıkma token'ı |
| Missing guardrails | Açık rıza kaydı, saklama politikası |
| Safe activation verdict | blocked (dış kurulum/giriş) |
| First real-use scenario | Senaryo 6 (yerel elle kayıt mümkün) |
| Rollback | Kaydı sil / dışa aktar |

#### Affiliate linkleri
| Alan | Değer |
|---|---|
| Feature | Affiliate linkleri |
| Current state | 0 link; `affiliate_add` (write, onaylı) |
| Owner module/files | `services/affiliate.js` |
| Real use case | İzlenen yönlendirme |
| Technical readiness | partial |
| Missing technical pieces | Public adres yok → izleme yalnız yerel |
| External dependency | Affiliate programı üyeliği |
| Human step required | Program başvurusu |
| Cost | 0 |
| Risk | Açıklama yükümlülüğü |
| Required approvals | Link ekleme onayı |
| Guardrails already present | Onay, açıklama metni |
| Missing guardrails | — |
| Safe activation verdict | blocked (dış kurulum/giriş) |
| First real-use scenario | Program üyeliğinden sonra |
| Rollback | Linki pasifleştir |

#### Lead capture
| Alan | Değer |
|---|---|
| Feature | Lead capture |
| Current state | Yerel `/subscribe` + lead magnet alanı |
| Owner module/files | `services/affiliate.js` |
| Real use case | Form → abone |
| Technical readiness | partial |
| Missing technical pieces | Public form yok |
| External dependency | Barındırma |
| Human step required | — |
| Cost | — |
| Risk | Kişisel veri |
| Required approvals | — |
| Guardrails already present | — |
| Missing guardrails | Rıza kaydı |
| Safe activation verdict | blocked (dış kurulum/giriş) |
| First real-use scenario | Senaryo 6 |
| Rollback | — |

#### Sales funnel
| Alan | Değer |
|---|---|
| Feature | Sales funnel |
| Current state | Sözleşme + telemetri tanımı (mock) |
| Owner module/files | `services/revenue/*` |
| Real use case | Huni ölçümü |
| Technical readiness | partial |
| Missing technical pieces | Gerçek olay kaynağı yok |
| External dependency | Listeleme + trafik |
| Human step required | — |
| Cost | 0 |
| Risk | Düşük |
| Required approvals | — |
| Guardrails already present | Gizlilik sözleşmesi |
| Missing guardrails | — |
| Safe activation verdict | blocked (dış kurulum/giriş) |
| First real-use scenario | Senaryo 7 sonrası |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Product delivery
| Alan | Değer |
|---|---|
| Feature | Product delivery |
| Current state | Mock teslim |
| Owner module/files | `services/revenue/*` |
| Real use case | Dosya teslimi |
| Technical readiness | partial |
| Missing technical pieces | Gerçek teslim platformda |
| External dependency | Satış platformu |
| Human step required | — |
| Cost | 0 |
| Risk | Düşük |
| Required approvals | — |
| Guardrails already present | — |
| Missing guardrails | — |
| Safe activation verdict | blocked (dış kurulum/giriş) |
| First real-use scenario | Senaryo 7 |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Refund / support workflow
| Alan | Değer |
|---|---|
| Feature | Refund / support workflow |
| Current state | Yok |
| Owner module/files | — |
| Real use case | İade/destek |
| Technical readiness | not ready |
| Missing technical pieces | Akış tanımsız |
| External dependency | Platform |
| Human step required | — |
| Cost | — |
| Risk | Para/itibar |
| Required approvals | — |
| Guardrails already present | — |
| Missing guardrails | Tümü |
| Safe activation verdict | blocked (teknik olarak hazır değil) |
| First real-use scenario | — |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

### D. Trade ve finans

#### Trader (paper)
| Alan | Değer |
|---|---|
| Feature | Trader (paper) |
| Current state | **Canlı**: paper, enabled, grid BTCUSDT, 14 emir, 8 gün |
| Owner module/files | `services/trader.js` |
| Real use case | Sanal işlem |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | Binance genel fiyat verisi |
| Human step required | — |
| Cost | 0 |
| Risk | Yok (sanal) |
| Required approvals | — |
| Guardrails already present | Günlük zarar %3, pozisyon %30, haber riski |
| Missing guardrails | — |
| Safe activation verdict | already active (pasif değil) |
| First real-use scenario | Zaten çalışıyor |
| Rollback | `trade_configure enabled=false` |

#### Binance demo trade
| Alan | Değer |
|---|---|
| Feature | Binance demo trade |
| Current state | Kapalı: demo anahtarları yok |
| Owner module/files | `services/trader.js` (`demoOrder`) |
| Real use case | Gerçek emir defteri, sanal bakiye |
| Technical readiness | partial |
| Missing technical pieces | ccxt demo yolu hiç çalışmadı |
| External dependency | Binance Demo hesabı + API anahtarı |
| Human step required | Hesap, anahtar girişi (kullanıcı) |
| Cost | 0 |
| Risk | Düşük (sanal bakiye); anahtar yönetimi |
| Required approvals | `trade_mode` (write) onayı |
| Guardrails already present | Paper ile aynı limitler |
| Missing guardrails | Demo için ayrı emir limiti/gün |
| Safe activation verdict | blocked (dış kurulum/giriş) |
| First real-use scenario | Senaryo 8 |
| Rollback | `trade_mode paper` |

#### Binance live trade
| Alan | Değer |
|---|---|
| Feature | Binance live trade |
| Current state | Uygulanmamış: `live` modunda emirler paper kaydedilir |
| Owner module/files | `services/trader.js` |
| Real use case | Gerçek para |
| Technical readiness | not ready |
| Missing technical pieces | Canlı emir adaptörü yok; `goLive` mesajı "7 gün" derken kod 30 gün arıyor |
| External dependency | Borsa API anahtarı |
| Human step required | — |
| Cost | Gerçek para |
| Risk | Para kaybı |
| Required approvals | `money` riski + ayrı karar |
| Guardrails already present | `trade_go_live` money riskli |
| Missing guardrails | Canlı emir limiti, çekim yasağı, anahtar kapsamı |
| Safe activation verdict | intentionally off |
| First real-use scenario | Açılmaz |
| Rollback | Kill switch (HUD veya `POST /api/guard`) |

#### Portfolio state
| Alan | Değer |
|---|---|
| Feature | Portfolio state |
| Current state | **Canlı** (yerel) |
| Owner module/files | `trade_state` |
| Real use case | — |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | — |
| Human step required | — |
| Cost | 0 |
| Risk | — |
| Required approvals | — |
| Guardrails already present | — |
| Missing guardrails | — |
| Safe activation verdict | already active (pasif değil) |
| First real-use scenario | Zaten etkin |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Risk limitleri
| Alan | Değer |
|---|---|
| Feature | Risk limitleri |
| Current state | **Canlı**: %3 günlük zarar, %30 pozisyon |
| Owner module/files | `services/trader.js` |
| Real use case | — |
| Technical readiness | ready |
| Missing technical pieces | Kod varsayılanı %50, canlı ayar %30 |
| External dependency | — |
| Human step required | — |
| Cost | 0 |
| Risk | — |
| Required approvals | Değişiklik write onaylı |
| Guardrails already present | Limit aşımında motor durur |
| Missing guardrails | — |
| Safe activation verdict | already active (pasif değil) |
| First real-use scenario | Zaten etkin |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Kill switch (genel + trader)
| Alan | Değer |
|---|---|
| Feature | Kill switch (genel + trader) |
| Current state | **Canlı**; ikisi de kapalı |
| Owner module/files | `services/core/guard.js`, `trader.js` |
| Real use case | Acil durdurma |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | — |
| Human step required | Kapatma yalnız kullanıcı |
| Cost | 0 |
| Risk | — |
| Required approvals | — |
| Guardrails already present | — |
| Missing guardrails | — |
| Safe activation verdict | already active (pasif değil) |
| First real-use scenario | Zaten etkin |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Order execution
| Alan | Değer |
|---|---|
| Feature | Order execution |
| Current state | Paper canlı; demo/live yukarıda |
| Owner module/files | `services/trader.js` |
| Real use case | — |
| Technical readiness | partial |
| Missing technical pieces | — |
| External dependency | — |
| Human step required | — |
| Cost | — |
| Risk | — |
| Required approvals | — |
| Guardrails already present | Test modu yan etki kapısı |
| Missing guardrails | — |
| Safe activation verdict | blocked (dış kurulum/giriş) |
| First real-use scenario | Senaryo 8 |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Market data pipeline
| Alan | Değer |
|---|---|
| Feature | Market data pipeline |
| Current state | **Canlı** (genel Binance fiyatı, okuma) |
| Owner module/files | `services/market-monitor.js` |
| Real use case | — |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | İnternet |
| Human step required | — |
| Cost | 0 |
| Risk | — |
| Required approvals | — |
| Guardrails already present | — |
| Missing guardrails | — |
| Safe activation verdict | already active (pasif değil) |
| First real-use scenario | Zaten etkin |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Alerts
| Alan | Değer |
|---|---|
| Feature | Alerts |
| Current state | Bildirimler `dnd` modunda biriktiriliyor (43 bekleyen); Telegram/Slack bağlı değil |
| Owner module/files | `services/ops.js`, `telegram-bridge.js` |
| Real use case | Fiyat/olay bildirimi |
| Technical readiness | partial |
| Missing technical pieces | Dış kanal yok |
| External dependency | Telegram bot token |
| Human step required | Bot kurulumu |
| Cost | 0 |
| Risk | Mesaj gönderimi |
| Required approvals | Kanal bağlama onayı |
| Guardrails already present | Attention firewall |
| Missing guardrails | — |
| Safe activation verdict | blocked (dış kurulum/giriş) |
| First real-use scenario | HUD içi bildirim zaten var |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Position sizing
| Alan | Değer |
|---|---|
| Feature | Position sizing |
| Current state | **Canlı** (`orderQuote` 100, pozisyon tavanı) |
| Owner module/files | `services/trader.js` |
| Real use case | — |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | — |
| Human step required | — |
| Cost | 0 |
| Risk | — |
| Required approvals | — |
| Guardrails already present | — |
| Missing guardrails | — |
| Safe activation verdict | already active (pasif değil) |
| First real-use scenario | Zaten etkin |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

### E. Otomasyon ve sistem

#### Workflow engine + Scheduler
| Alan | Değer |
|---|---|
| Feature | Workflow engine + Scheduler |
| Current state | **Canlı**: 18 etkin workflow; gecikmiş 0 |
| Owner module/files | `services/core/scheduler.js` |
| Real use case | Zamanlı görevler |
| Technical readiness | ready |
| Missing technical pieces | Ajan, planlı metni "workflow oluştur" sanıyor: 7 günde `schedule_create` 14, `delegate_to` 11 başarısız kanıt |
| External dependency | Gemini |
| Human step required | — |
| Cost | Günlük LLM çağrısı (boşa) |
| Risk | Boşa maliyet; 6 günlük video workflow'u hiçbir şey üretmiyor |
| Required approvals | — |
| Guardrails already present | Riskli araçlar onaylı |
| Missing guardrails | Maliyet bütçesi (tanımsız) |
| Safe activation verdict | after human approval |
| First real-use scenario | Üretmeyen workflow'ları duraklatma kararı |
| Rollback | Workflow'u yeniden etkinleştir |

#### Overdue detection / next_run
| Alan | Değer |
|---|---|
| Feature | Overdue detection / next_run |
| Current state | **Canlı** |
| Owner module/files | `services/core/schedule-utils.js` |
| Real use case | — |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | — |
| Human step required | — |
| Cost | 0 |
| Risk | — |
| Required approvals | — |
| Guardrails already present | — |
| Missing guardrails | — |
| Safe activation verdict | already active (pasif değil) |
| First real-use scenario | Zaten etkin |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Skills (25 aktif)
| Alan | Değer |
|---|---|
| Feature | Skills (25 aktif) |
| Current state | **Canlı** (read/internal) |
| Owner module/files | `services/skills/*`, `skills/*` |
| Real use case | — |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | — |
| Human step required | — |
| Cost | Düşük |
| Risk | — |
| Required approvals | — |
| Guardrails already present | Yalnız izinli araçlar |
| Missing guardrails | — |
| Safe activation verdict | already active (pasif değil) |
| First real-use scenario | Zaten etkin |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Pasif skill'ler (13)
| Alan | Değer |
|---|---|
| Feature | Pasif skill'ler (13) |
| Current state | Çalışmaz |
| Owner module/files | `skills/*` |
| Real use case | Taslak üreten yardımcılar |
| Technical readiness | partial |
| Missing technical pieces | Release Gate çalıştırılmadı |
| External dependency | — |
| Human step required | Mod yükseltme onayı |
| Cost | Düşük |
| Risk | Yetki genişlemesi |
| Required approvals | Skill başına onay |
| Guardrails already present | Release Gate, draft-only tavanı |
| Missing guardrails | — |
| Safe activation verdict | after human approval |
| First real-use scenario | Tek skill, draft-only |
| Rollback | Modu pasife al |

#### Phase 3 (Automation Candidate Engine)
| Alan | Değer |
|---|---|
| Feature | Phase 3 (Automation Candidate Engine) |
| Current state | **Canlı**; kapsam `tools`; 0 aday |
| Owner module/files | `services/automation/*` |
| Real use case | Yerel otomasyon önerisi |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | — |
| Human step required | "Analyze now" kullanıcıda |
| Cost | 0 |
| Risk | Düşük |
| Required approvals | — |
| Guardrails already present | Workflow oluşturmaz |
| Missing guardrails | — |
| Safe activation verdict | already active (pasif değil) |
| First real-use scenario | Zaten kullanılabilir |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Shadow gözlemcisi (ek kapsamlar)
| Alan | Değer |
|---|---|
| Feature | Shadow gözlemcisi (ek kapsamlar) |
| Current state | Kapsam `tools` seçili; `skills` ve `workflows` kapsamları kapalı |
| Owner module/files | `services/skills/shadow-observer.js` |
| Real use case | Tekrarlayan işleri fark edip önerir |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | Yok |
| Human step required | Kapsam seçimi |
| Cost | 0 |
| Risk | Yerel gözlem (gizlilik) |
| Required approvals | Kapsam kararı |
| Guardrails already present | Yalnız öneri; otomasyon başlatmaz; kapsam değişikliği denetim kaydına yazılır |
| Missing guardrails | — |
| Safe activation verdict | now |
| First real-use scenario | Bir ek kapsam (ör. `workflows`) seçip öneri almak (HUD üzerinden, kullanıcı) |
| Rollback | Kapsamı geri çıkar |

#### Phase 4 (Skill Factory v2)
| Alan | Değer |
|---|---|
| Feature | Phase 4 (Skill Factory v2) |
| Current state | **Canlı** (`/factory`); 0 taslak |
| Owner module/files | `services/skills/factory/*` |
| Real use case | Devre dışı skill taslağı |
| Technical readiness | ready |
| Missing technical pieces | Terfi fazı yok |
| External dependency | — |
| Human step required | Taslak onayı |
| Cost | Düşük |
| Risk | Düşük (yalnız taslak) |
| Required approvals | `skill_factory_draft` onayı |
| Guardrails already present | Sandbox değerlendirme, taslak kapısı |
| Missing guardrails | — |
| Safe activation verdict | after human approval |
| First real-use scenario | İlk taslak (Senaryo 10'un güvenli yarısı) |
| Rollback | Taslak klasörünü kaldır |

#### Skill terfisi / canlıya alma
| Alan | Değer |
|---|---|
| Feature | Skill terfisi / canlıya alma |
| Current state | Yok |
| Owner module/files | — |
| Real use case | Taslağı etkin skill yapmak |
| Technical readiness | not ready |
| Missing technical pieces | Terfi akışı uygulanmadı |
| External dependency | — |
| Human step required | İnsan incelemesi + commit |
| Cost | — |
| Risk | Kendi yetkisini genişletme |
| Required approvals | — |
| Guardrails already present | — |
| Missing guardrails | Tümü |
| Safe activation verdict | intentionally off |
| First real-use scenario | Otomatik terfi olmaz |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Self-improvement
| Alan | Değer |
|---|---|
| Feature | Self-improvement |
| Current state | `self_improve` / `self_merge` (write, onaylı); haftalık workflow #5 etkin; 7 günde 4 başarısız kanıt |
| Owner module/files | `services/self-dev.js` |
| Real use case | Kendi kodunda öneri |
| Technical readiness | partial |
| Missing technical pieces | Öneriler başarısız; `self_merge` Mergen'i yeniden başlatır |
| External dependency | Gemini |
| Human step required | Birleştirme onayı |
| Cost | LLM token |
| Risk | Kendi kodunu değiştirme |
| Required approvals | Her adım onaylı |
| Guardrails already present | Ayrı worktree, izinli dosya listesi, onay |
| Missing guardrails | Birleştirme öncesi tam test + insan incelemesi |
| Safe activation verdict | intentionally off |
| First real-use scenario | Otomatik birleştirme olmaz; haftalık workflow'u duraklatma önerilir |
| Rollback | `git revert` |

#### OpenClaw / PC agent köprüleri
| Alan | Değer |
|---|---|
| Feature | OpenClaw / PC agent köprüleri |
| Current state | Bağlı değil (`app.js` yalnız yorumda anıyor); `.env`'de PC agent adresi/token tanımlı; dış `pc_agent.py` süreci çalışıyor |
| Owner module/files | `services/openclaw-bridge.js`, `pc-agent-bridge.js`, `pc-controller.js` |
| Real use case | Kabuk/GUI kontrolü |
| Technical readiness | not ready |
| Missing technical pieces | — |
| External dependency | — |
| Human step required | — |
| Cost | — |
| Risk | Onaysız kabuk yürütme |
| Required approvals | — |
| Guardrails already present | Bağlı değil |
| Missing guardrails | — |
| Safe activation verdict | intentionally off |
| First real-use scenario | Açılmaz |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Kontrollü PC Use
| Alan | Değer |
|---|---|
| Feature | Kontrollü PC Use |
| Current state | **Canlıda AÇIK** (2026-10-02, kullanıcı); 0 plan, 0 kayıt |
| Owner module/files | `services/pcuse.js` |
| Real use case | Proje içi okuma/onaylı düzenleme, localhost tarayıcı |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | — |
| Human step required | Her eylem onayı |
| Cost | 0 |
| Risk | Dosya düzenleme (proje içi) |
| Required approvals | Plan başına onay |
| Guardrails already present | Dar izin listesi, iki onaylı silme, yedek |
| Missing guardrails | — |
| Safe activation verdict | after human approval |
| First real-use scenario | Kullanılmıyorsa kapatılması önerilir (belgeler "varsayılan kapalı" diyor) |
| Rollback | HUD > PC Use > kapat |

#### MCP tarayıcı kontrolü (yerleşik tarayıcı araçları)
| Alan | Değer |
|---|---|
| Feature | MCP tarayıcı kontrolü (yerleşik tarayıcı araçları) |
| Current state | `browser_*` araçları mevcut; click/type onaylı |
| Owner module/files | `services/core/browser.js` |
| Real use case | Kurulum adımlarında gezinme |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | Hedef site |
| Human step required | Giriş/2FA kullanıcıda |
| Cost | 0 |
| Risk | Dış sitede eylem |
| Required approvals | Tıklama/yazma başına onay |
| Guardrails already present | Onay, kasa yer tutucusu, ajan kuralı |
| Missing guardrails | — |
| Safe activation verdict | after human approval |
| First real-use scenario | Tek rehberli kurulum |
| Rollback | Tarayıcıyı kapat |

#### Bağlantılar: Google Workspace
| Alan | Değer |
|---|---|
| Feature | Bağlantılar: Google Workspace |
| Current state | **Bağlı** (19 araç, port 8012) |
| Owner module/files | `services/workspace.js` |
| Real use case | Gmail/Takvim/Drive okuma, onaylı yazma |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | Google hesabı (bağlı) |
| Human step required | Yazma onayı |
| Cost | 0 |
| Risk | E-posta/takvim yazma |
| Required approvals | Yazma başına onay |
| Guardrails already present | Onay kuyruğu |
| Missing guardrails | — |
| Safe activation verdict | after human approval |
| First real-use scenario | Okuma zaten açık; ilk onaylı taslak |
| Rollback | Bağlantıyı kes |

#### Bağlantılar: Composio (Slack/Notion/GitHub)
| Alan | Değer |
|---|---|
| Feature | Bağlantılar: Composio (Slack/Notion/GitHub) |
| Current state | **Bağlı** (15 araç, 3'ü politikayla engelli) |
| Owner module/files | `services/composio.js`, `connectors.js` |
| Real use case | Uygulama işlemleri |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | Composio hesabı (bağlı) |
| Human step required | Yazma onayı |
| Cost | Composio planı |
| Risk | Dış uygulamada yazma |
| Required approvals | Yazma başına onay |
| Guardrails already present | Araç politikası |
| Missing guardrails | — |
| Safe activation verdict | after human approval |
| First real-use scenario | Okuma zaten açık |
| Rollback | Bağlayıcıyı pasifleştir |

#### Telegram / Slack köprüleri
| Alan | Değer |
|---|---|
| Feature | Telegram / Slack köprüleri |
| Current state | Bağlı değil |
| Owner module/files | `services/telegram-bridge.js`, `slack-bridge.js` |
| Real use case | Uzaktan komut/bildirim |
| Technical readiness | partial |
| Missing technical pieces | — |
| External dependency | Bot token |
| Human step required | Bot kurulumu |
| Cost | 0 |
| Risk | Uzaktan komut yüzeyi |
| Required approvals | Bağlama onayı |
| Guardrails already present | — |
| Missing guardrails | Uzaktan komut kapsamı |
| Safe activation verdict | blocked (dış kurulum/giriş) |
| First real-use scenario | — |
| Rollback | Token'ı kaldır |

#### Vault / gizli değer yönetimi
| Alan | Değer |
|---|---|
| Feature | Vault / gizli değer yönetimi |
| Current state | **Canlı**: 9 kayıt (yalnız adlar görüldü) |
| Owner module/files | `services/core/vault.js` |
| Real use case | — |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | — |
| Human step required | — |
| Cost | 0 |
| Risk | — |
| Required approvals | — |
| Guardrails already present | Şifreli kasa, redaksiyon, tarama |
| Missing guardrails | — |
| Safe activation verdict | already active (pasif değil) |
| First real-use scenario | Zaten etkin |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Audit trail / Proof
| Alan | Değer |
|---|---|
| Feature | Audit trail / Proof |
| Current state | **Canlı**: denetim 2059, kanıt 311 |
| Owner module/files | `services/core/db.js`, `ops.js` |
| Real use case | — |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | — |
| Human step required | — |
| Cost | 0 |
| Risk | — |
| Required approvals | — |
| Guardrails already present | — |
| Missing guardrails | — |
| Safe activation verdict | already active (pasif değil) |
| First real-use scenario | Zaten etkin |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Approvals
| Alan | Değer |
|---|---|
| Feature | Approvals |
| Current state | **Canlı**: 58 kayıt, bekleyen 0 |
| Owner module/files | `services/core/agent.js` |
| Real use case | — |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | — |
| Human step required | — |
| Cost | 0 |
| Risk | — |
| Required approvals | — |
| Guardrails already present | — |
| Missing guardrails | — |
| Safe activation verdict | already active (pasif değil) |
| First real-use scenario | Zaten etkin |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Guard / anayasa / injection kalkanı
| Alan | Değer |
|---|---|
| Feature | Guard / anayasa / injection kalkanı |
| Current state | **Canlı**: 7 kural, karantina 0 |
| Owner module/files | `services/core/guard.js` |
| Real use case | — |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | — |
| Human step required | — |
| Cost | 0 |
| Risk | — |
| Required approvals | — |
| Guardrails already present | — |
| Missing guardrails | — |
| Safe activation verdict | already active (pasif değil) |
| First real-use scenario | Zaten etkin |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Service watchdog (Bekçi)
| Alan | Değer |
|---|---|
| Feature | Service watchdog (Bekçi) |
| Current state | **Canlı**; "Mergen Yerel Model" görevi bulunamadığı için saatte 4 başarısız yeniden başlatma denemesi |
| Owner module/files | `services/watchdog.js` |
| Real use case | Düşen yerel servisi yeniden başlatır |
| Technical readiness | partial |
| Missing technical pieces | Yalnız 4 sabit servis; zamanlanmış görev yoksa başarısız |
| External dependency | Windows zamanlanmış görevleri |
| Human step required | Görev kurulumu (sistem ayarı → ayrı onay) |
| Cost | 0 |
| Risk | Süreç yeniden başlatma |
| Required approvals | Görev kurulumu onayı |
| Guardrails already present | Saatlik 4 deneme tavanı |
| Missing guardrails | İzlenen servis listesi yapılandırması |
| Safe activation verdict | after human approval |
| First real-use scenario | Senaryo 11: ses servisi için görev tanımı |
| Rollback | Görevi kaldır |

#### Backups
| Alan | Değer |
|---|---|
| Feature | Backups |
| Current state | **Canlı**: günlük otomatik (5 kopya) + elle doğrulamalı |
| Owner module/files | `services/ops.js`, `scripts/db-backup.js` |
| Real use case | — |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | — |
| Human step required | — |
| Cost | 0 |
| Risk | — |
| Required approvals | Geri yükleme write onaylı |
| Guardrails already present | — |
| Missing guardrails | — |
| Safe activation verdict | already active (pasif değil) |
| First real-use scenario | Zaten etkin |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Maliyet bütçesi (cost guard)
| Alan | Değer |
|---|---|
| Feature | Maliyet bütçesi (cost guard) |
| Current state | Tanımsız (`cost_budgets` 0 satır) → Trend Radar LLM puanlaması kapalı |
| Owner module/files | `services/operator/cost-guard.js` |
| Real use case | LLM harcama tavanı |
| Technical readiness | ready |
| Missing technical pieces | — |
| External dependency | — |
| Human step required | Limit değeri kararı |
| Cost | 0 |
| Risk | Limit yanlışsa üretim durur/açılır |
| Required approvals | Limit kararı |
| Guardrails already present | Bütçe belirsizken model kullanımı duraklar |
| Missing guardrails | — |
| Safe activation verdict | after human approval |
| First real-use scenario | Günlük tavan tanımı |
| Rollback | Satırı kaldır |

#### Productization / installer
| Alan | Değer |
|---|---|
| Feature | Productization / installer |
| Current state | NSIS betiği, `dist/mergen-os.exe`, paketleyici modülü var |
| Owner module/files | `installer/*`, `services/privacy/packager.js` |
| Real use case | Kurulum paketi |
| Technical readiness | partial |
| Missing technical pieces | Temiz makinede kurulum doğrulanmadı; paketin içeriği/veri ayrımı denetlenmedi |
| External dependency | NSIS (derleme aracı) |
| Human step required | Derleme ve test |
| Cost | 0 |
| Risk | Pakete veri/gizli değer sızması |
| Required approvals | Derleme onayı |
| Guardrails already present | Gizli değer taraması |
| Missing guardrails | Paket içerik denetimi, temiz kurulum testi |
| Safe activation verdict | blocked (teknik olarak hazır değil) |
| First real-use scenario | Senaryo 12 |
| Rollback | Paketi dağıtma |

#### Code signing
| Alan | Değer |
|---|---|
| Feature | Code signing |
| Current state | Yok |
| Owner module/files | — |
| Real use case | İmzalı kurulum |
| Technical readiness | not ready |
| Missing technical pieces | Sertifika ve imzalama adımı yok |
| External dependency | Kod imzalama sertifikası |
| Human step required | Sertifika alımı |
| Cost | Yıllık ücret |
| Risk | İmzasız paket uyarısı |
| Required approvals | — |
| Guardrails already present | — |
| Missing guardrails | Tümü |
| Safe activation verdict | blocked (dış kurulum/giriş) |
| First real-use scenario | Senaryo 12 |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Update mechanism
| Alan | Değer |
|---|---|
| Feature | Update mechanism |
| Current state | Yok |
| Owner module/files | — |
| Real use case | Otomatik güncelleme |
| Technical readiness | not ready |
| Missing technical pieces | Güncelleme kanalı, imza doğrulama, geri alma yok |
| External dependency | Barındırma |
| Human step required | — |
| Cost | — |
| Risk | Tedarik zinciri |
| Required approvals | — |
| Guardrails already present | — |
| Missing guardrails | Tümü |
| Safe activation verdict | blocked (teknik olarak hazır değil) |
| First real-use scenario | — |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Yerel LLM (Ollama / yerel model)
| Alan | Değer |
|---|---|
| Feature | Yerel LLM (Ollama / yerel model) |
| Current state | Yalnız geliştirici modu; yerel model servisi çalışmıyor |
| Owner module/files | `services/core/llm.js` |
| Real use case | Bulutsuz çalışma |
| Technical readiness | partial |
| Missing technical pieces | Servis yok |
| External dependency | Yerel model + GPU |
| Human step required | Açık seçim |
| Cost | GPU |
| Risk | Kalite |
| Required approvals | Açık seçim |
| Guardrails already present | Sessiz yedek yok |
| Missing guardrails | — |
| Safe activation verdict | intentionally off |
| First real-use scenario | Politika gereği varsayılan değil |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

#### Tailscale Funnel / public exposure
| Alan | Değer |
|---|---|
| Feature | Tailscale Funnel / public exposure |
| Current state | Bağlı değil; kalıcı yasak |
| Owner module/files | `services/tailscale.js` (bağlı değil) |
| Real use case | — |
| Technical readiness | not ready |
| Missing technical pieces | — |
| External dependency | — |
| Human step required | — |
| Cost | — |
| Risk | Genel erişim |
| Required approvals | — |
| Guardrails already present | Bağlı değil |
| Missing guardrails | — |
| Safe activation verdict | intentionally off |
| First real-use scenario | Açılmaz |
| Rollback | Gerekmez (hiçbir şey açılmadı) |

## 9. Güncelleme — 2026-10-05 13:10: Weekend Test Mode etkin
Denetimden sonra, ayrı bir kararla `full_capability_weekend_test_v1` etkinleştirildi (`docs/PHASE-REPORTS/2026-10-05-full-capability-weekend-test-mode.md`). Denetimdeki bulguların durumu:
| Bulgu | Durum |
|---|---|
| PC Use canlıda açık | Açık bırakıldı (karar gereği); test modu planlı kanallardan bilgisayar/tarayıcı eylemini reddeder |
| YouTube bağlantı aracı geniş kapsam ister | **Düzeltildi**: ilk bağlantı yalnız `youtube.upload` ister |
| Gerçek trade uygulanmamış; "7 gün" metni | **Düzeltildi**: durum ve metin doğru |
| Workflow'lar boşa çalışıyor | Değişmedi (bu görevde workflow duraklatılmaz) |
| Maliyet bütçesi tanımsız | **Tanımlandı**: günlük 1 / haftalık 5 / aylık 15 USD |
| Haftalık kendini geliştirme workflow'u | Duraklatılmadı; test modunda `self_improve` araç kapısında reddedilir |
| Bekçi gürültüsü | **Düzeltildi**: kayıtsız hedef yalnız gözlenir |
| Shadow gözlemcisi ek kapsamları (sınıf 1) | **Açıldı** |
Sınıf 2'deki video canary zinciri artık "hazır — onaylı tek çalıştırma" durumundadır; diğer sınıflar değişmedi.

## 10. Güncelleme — 2026-10-05 18:45: ilk gerçek canary ve yetenek matrisi
- Sınıf 2'deki video canary zinciri gerçek çalıştırmayla doğrulandı (`docs/PHASE-REPORTS/2026-10-05-first-real-local-canary-execution.md`). Tek hak kullanıldı.
- Tüm alanların tek durumlu, ölçüme dayalı görünümü eklendi: `docs/MAXIMUM-CAPABILITY-ACTIVATION.md`, HUD `/capabilities` (canlıda yeniden başlatma sonrası).
- Değişmeyenler: genel render kapısı kapalı; gerçek trade, sosyal gönderim, mağaza/ödeme ve skill terfisi uygulanmamış.
