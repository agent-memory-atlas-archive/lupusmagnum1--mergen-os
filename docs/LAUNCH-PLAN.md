# Mergen lansman planı — "Mergen dünyayla, dünya Mergen'le tanışıyor"

> Durum (2026-10-31): **plan**. Kullanıcı kararıyla (2026-10-31) özellik dondurması yeniden açıldı ve tanıtım (yol haritası (5)–(6)) öne alındı.
> Bu belgede hiçbir dış adım yapılmadı. Alan adı/hosting satın alma, hesap açma, gönderi, yayın ve e-posta gönderimi **kullanıcının** işidir ya da her biri ayrı onay ister (`CLAUDE.md` §3).
> Bu belge hukuki görüş değildir; marka, KVKK ve sözleşme metinleri yayından önce bir uzmana gösterilmelidir.

## 0. Güncel kararlar (2026-11-06; aşağıdaki eski önerilerin önüne geçer)

| Konu | Karar | Etkisi |
|---|---|---|
| Dil ve pazar | **Önce dünya, İngilizce**; Türkçe tanıtım ve Türk creator'lar T+2–3 hafta | Site, README, videolar, duyurular İngilizce; §2'de 2. kitle (gizlilik odaklı teknoloji meraklıları) birinci sıraya çıkar, Türk creator'lar ikinci dalgaya |
| Ad | **Mergen OS** (alan adı adayı `mergenos.com`); marka kontrolü G6 hâlâ kullanıcıda | Bütün metinlerde "Mergen OS"; ürün içinde kısa ad "Mergen" kalabilir |
| Yüz | **Yalnız Mergen + ekran**: ekran kaydı + Mergen'in kendi sesi (Supertonic) | "This video was made by Mergen OS, approved by its owner" mesajı; kullanıcıdan çekim istenmez |
| Topluluk | **Yalnız GitHub Discussions** (SSS, fikir, yardım, skill paylaşımı); güvenlik `SECURITY.md` özel bildirim | Discord/Telegram topluluğu açılmaz; §7 buna göre |
| Lisans | **AGPL-3.0-only + ticari lisans + CLA** (kullanıcı kararı 2026-11-04) | G5 kapandı; HN/Reddit tonu "open source, local-first" |

**Yeni lansman kancaları (2026-11-06'da üründe):**
1. **OpenAI-compatible local endpoint:** Open WebUI, Raycast, Obsidian eklentileri Mergen OS'u model gibi kullanır; araçlar ve onay kuyruğu dahil (`docs/OPENAI-COMPAT.md`). Mesaj: "Plug your favourite chat app into an agent that asks before it acts."
2. **Switch in one minute:** Claude Code / Codex / OpenClaw / Hermes hafıza ve skill'lerini önizlemeli içe aktarma; skill'ler agentskills biçiminde dışa/içe.
3. **`/goal`:** çok günlük hedef, her dış adım onaylı, maliyet tavanlı.
4. **Kendini haftalık sınar:** canlı deneme motoru (16 gerçek istek, gerileme kartı). Mesaj: "It tests itself every week and tells you when it got worse." İlk sonuç 14/16 (2026-11-06); site rozetleri yalnız gerçek sonuçla.

**Kapı durumu (2026-11-06):** G5 kapandı. G1 kısmen (canlı deneme motoru çalışıyor; kullanıcı denemeleri YASIN-ACTIONS 60). G2 **asistan tarafı bitti** (Install-Mergen.cmd + install.ps1; temiz kopyada uçtan uca denendi: taşınabilir Node + SHA-256, npm ci, açılış 4 sn) — kapanması için kullanıcının **temiz bir Windows**ta (ya da başka bir kullanıcı hesabında) denemesi gerekir (YASIN-ACTIONS 61). G10 kısmen: README.md artık İngilizce ve güncel (Türkçesi README.tr.md), INSTALL.md tek tıkla kurulumla başlıyor; 3 dk demo videosu kaldı.

## 1. Tek cümlede Mergen

**TR:** Mergen, bilgisayarında çalışan, her işi önce sana soran ve yaptığını kanıtlayan kişisel yapay zekâ operasyon sistemidir.
**EN:** Mergen is a local-first personal AI operating system that asks before it acts and proves what it did.

Kısa slogan adayları (biri seçilir):
- "Senin bilgisayarın. Senin kuralların. Senin yapay zekân." / "Your machine. Your rules. Your AI."
- "Soran, yapan, kanıtlayan asistan." / "Asks. Acts. Proves."
- "Yapay zekâya kontrolü bırakma; yanına al." / "Don't hand AI the keys. Hand it a checklist."

### Neden farklı (her mesajın dayanağı)
| Fark | Kanıtı (ürün içinde) | Söylenebilir mi |
|---|---|---|
| Yerel öncelikli: veri bilgisayarda kalır | yerel SQLite, yerel ses/OCR/hafıza, dışarı çıkan veri sayacı | Evet |
| Varsayılan telemetri yok | analiz/telemetri gönderimi kapalı; veri bilgisayardan izinsiz çıkmaz (`egress-log.js`) | Evet |
| Onaysız dış eylem yok | onay kuyruğu, plan onayı, K0–K4 katmanları | Evet |
| Her eylemin kanıtı ve geri alınması | proof pack, zaman makinesi, günlük makbuz, tek adımda geri alma | Evet |
| Model bağımsız: kendi anahtarın, istediğin sağlayıcı | Gemini/OpenAI/Anthropic/OpenRouter/Ollama eşit statü | Evet |
| Türkçe öncelikli, 12 dil | HUD ve çentik on iki dilde, yerel Türkçe ses | Evet |
| Sesle ve ekran okuyucuyla tam kullanım | "Hey Mergen", rehberli eşlik, erişilebilirlik | Canlı denemeden sonra |
| "Tamamen güvenli", "hiç hata yapmaz", "para kazandırır" | — | **Hayır, asla** |

**Yasak iddialar:** kesin gelir vaadi, "hacklenemez", "%100 gizli", trade getirisi, gerçek kullanıcı sayısı/yorum uydurma, başka bir markayı taklit. Kullanılan her ekran görüntüsü gerçek Mergen çıktısı olmalı.

## 2. Kime anlatıyoruz (öncelik sırasıyla)

1. **Türk içerik üreticileri ve tek kişilik işletmeler:** video, sosyal medya, e-posta ve faturayla boğulanlar. Türkçe ses ve Türkçe arayüz burada rakipsiz bir fark.
2. **Gizlilik odaklı teknoloji meraklıları (dünya):** yerel model kullananlar, kendi sunucusunu kuranlar, "AI ajanına bilgisayarımı veremem" diyenler. Kanallar: r/LocalLLaMA, r/selfhosted, Hacker News, X.
3. **Erişilebilirlik toplulukları:** görme engelli ve teknik bilgisi olmayan kullanıcılar için sesle tam kullanım. Küçük ama sadık, haber değeri yüksek bir kitle; canlı denemeyle doğrulanmadan bu iddia kullanılmaz.
4. **Geliştiriciler:** Mergen Code, MCP sunucusu (Claude Code / Codex / VS Code Mergen'i araç olarak kullanır), skill mağazası.

## 3. Lansman kapıları (hepsi "evet" olmadan halka açık lansman yok)

*Tablo 2026-11-10'da depodaki dosyalara göre gerçeğe çekildi. "Hazır" = depoda var ve testli; "eksik" = kapıyı kapatmak için kalan; "kim" = kalan işi kim yapar.*

| # | Kapı | Durum | Hazır | Eksik | Kim |
|---|---|---|---|---|---|
| G1 | Kritik canlı denemeler bitti (kurulum, sohbet, onay, ses, bir bağlantı, bir video) | **kısmen** | Sohbet, onay, günlük araçlar (hatırlatıcı/not/yapılacak), makbuz ve geri alma, ek okuma, Word/Excel, sosyal taslak, video fikri → onay kartı denendi (tur 1: 2026-11-11 (25), tur 2: 2026-11-10 (27)); bulunan hatalar düzeltildi | "Hey Mergen" sesli deneme; bir hesap bağlantısı (Google/Composio/Telegram); bir videonun uçtan uca render'ı ve izlenmesi; temiz kurulumdan ilk açılış | Kullanıcı (ses, hesap, video izleme); asistan düzeltir |
| G2 | Tek tıkla kurulum paketi (Node/Python/model indirme dahil) temiz bir Windows'ta çalıştı | **kısmen** | `Install-Mergen.cmd` + `install.ps1` (yönetici izni yok; taşınabilir Node SHA-256 doğrulamalı; `npm ci`; `.env` örnekten; isteğe bağlı Python; kısayol; `-DryRun`, `-Import`); temiz kopyada test kipinde denendi; `tests/installer.test.js` | **Gerçek temiz Windows'ta** (Windows Sandbox ya da ikinci bilgisayar) deneme; ses/video modellerinin (Supertonic, Kokoro, FLUX) indirilmesi kurulumda yok; imzasız betik için SmartScreen uyarısı açıklaması | Asistan (betik); kullanıcı (temiz makinede çift tıklama) |
| G3 | Taşınma/yedek: Mergen başka bilgisayara aktarılabiliyor | **kısmen** | `scripts/migrate-export.js` / `migrate-import.js` (SHA-256 manifest, DB anlık görüntü + integrity_check, anahtarlar varsayılan dışarıda, `--with-keys` scrypt + AES-256-GCM), `install.ps1 -Import`, `docs/MIGRATION.md`, `tests/migrate.test.js`, `scripts/db-backup.js` | Gerçek iki bilgisayar arasında uçtan uca taşıma denemesi | Kullanıcı (ikinci bilgisayar); asistan rehber |
| G4 | Güvenlik turu: dış güvenlik taraması, `SECURITY.md`, gizli değer taraması, geçmiş temizliği | **kısmen** | `SECURITY.md`, `scripts/secret-scan.js` (staged/repo; her commit öncesi), injection kalkanı, kill switch | Bağımsız dış güvenlik taraması; (analiz yapıldı: , ) açık depo için git geçmişi temizliği (trade ve eski gizli değer izleri: kullanıcı kararı 2026-10-31: trade açık depoya girmez, açık depo temiz geçmişle ayrı kurulur); özel bildirim yolunun (e-posta/GitHub güvenlik bildirimi) gerçek adresi | Asistan (tarama, temiz depo hazırlığı); kullanıcı onayı (depo açma, adres) |
| G5 | Lisans ve sürüm modeli kararı (§9) | **kapandı** | AGPL-3.0-only + ticari lisans + CLA (kullanıcı kararı 2026-11-04): `LICENSE`, `NOTICE`, `CLA.md`, `CONTRIBUTING.md`, `docs/LISANS-SADE.md` | Son metnin bir uzmana gösterilmesi (öneri, kapıyı tutmaz) | Kullanıcı |
| G6 | Marka kontrolü: "Mergen" adı yazılım sınıfında (Nice 9 ve 42) TÜRKPATENT ve EUIPO'da çakışıyor mu; gerekirse "Mergen OS" | açık | — | Sorgu ve karar | **Kullanıcı** (gerekirse marka vekili) |
| G7 | Gizlilik politikası, KVKK aydınlatma metni, kullanım koşulları (site ve ürün için) | **kısmen** | Taslaklar `docs/LEGAL-DRAFTS.md` (2026-11-12; köşeli boşlukları var, uygunluk iddiası yok); telemetri notu (`docs/FUNNEL-TELEMETRY-PRIVACY.md`) | Boşlukların doldurulması (veri sorumlusu, iletişim, telemetri kararı, yaş sınırı, mahkeme); uzman onayı | Kullanıcı (bilgiler), uzman onay |
| G8 | Alan adı ve site yayında | **kısmen** | Site iskeleti `site/index.html` (yayında değil) | Alan adı ve barındırma satın alma; slogan kararı; sitede gizlilik/koşullar sayfaları (G7'ye bağlı); yayın | **Kullanıcı** satın alır ve onaylar, asistan hazırlar |
| G9 | Destek kanalı: SSS, hata bildirme yolu, topluluk alanı | **kısmen** | Uygulama içi onaylı hata raporu (`services/operator/bug-report.js`); `docs/FAQ.md`; `.github/ISSUE_TEMPLATE/` (hata, özellik; boş issue kapalı) | SSS'nin site sayfasına dönüşmesi (G8); topluluk alanı (Discord/Telegram) kararı ve açılması | Kullanıcı (topluluk hesabı) |
| G10 | İngilizce README, kurulum rehberi, 3 dakikalık demo videosu | **kısmen** | İngilizce `README.md`, `docs/INSTALL.md`, `docs/DEMO-SCRIPT.md` (senaryo) | README/INSTALL'un güncel yeteneklerle karşılaştırılması (2026-11-10 yapıldı, bkz. `docs/SESSION-HANDOFF.md` §7 (27)); demo videosunun çekilmesi | Asistan (metin); kullanıcı (demo kaydı ve sesi onayı) |

## 4. Zaman çizelgesi (T = halka açık lansman günü; öneri: kapılar kapandıktan sonra bir salı)

### Aşama 0 — Temel (T-8 → T-5 hafta)
- Dondurma sürer: yalnız hata düzeltme, sadeleştirme, kurulum paketi, taşınma.
- Marka kontrolü, alan adı, sosyal medya kullanıcı adlarının ayrılması (aynı ad her yerde: ör. `@mergenos`).
- Site iskeleti ve bekleme listesi yayında ("yakında" sayfası).
- **Build in public başlar:** haftada 2–3 kısa gönderi: "Mergen bugün neyi reddetti", "bir işin kanıt makbuzu", geliştirme günlüğü. Mevcut `services/operator/build-in-public.js` ve sosyal taslaklar kullanılır; her gönderi onaylı.

### Aşama 1 — Kapalı beta (T-4 → T-1 hafta)
- 20–50 kişi: bekleme listesinden, Türk creator'lar ve r/LocalLLaMA tarzı meraklılar karışık.
- Beta kuralları: onaylı hata raporu, haftalık kısa anket, Discord/Telegram beta kanalı.
- Ölçülenler: kurulum başarı oranı, ilk 10 dakikada ilk başarılı iş, 7. gün geri dönüş, en çok takılınan adım.
- Beta kullanıcılarından izinli, gerçek alıntılar toplanır (uydurma yorum yok).

### Aşama 2 — Lansman haftası (T)
| Gün | Ne |
|---|---|
| T-2 | Basın/creator kiti hazır; ilk gönderiler zamanlanmaya hazır (onay bekler) |
| T (salı) | Site "indir" düğmesi açılır · YouTube tanıtım videosu · X/LinkedIn duyuru dizisi · Product Hunt (00:01 PT) |
| T+1 | Hacker News "Show HN" (İngilizce, teknik, güvenlik ve yerel öncelik vurgusu) · r/LocalLLaMA, r/selfhosted (kurallarına uygun, kendi tanıtım oranına dikkat) |
| T+2 | Türk teknoloji toplulukları, Türk YouTube/teknoloji creator'larına kişisel mesaj (kullanıcı gönderir) |
| T+3..7 | Gelen soruların her birine yanıt; ilk hataların hızlı düzeltmesi; "ilk hafta" şeffaf rapor |

### Aşama 3 — Lansman sonrası (T+30 / 60 / 90)
- T+30: ilk sürüm notu, en çok istenen 3 düzeltme, kullanıcı hikâyeleri.
- T+60: İngilizce içerik serisi, skill mağazasına topluluk katkısı yolu.
- T+90: ticari sürüm (Pro) kararı veriye göre (§9).

## 5. Web sitesi

### Alan adı
Önce uygunluk kontrolü ve marka kontrolü (G6). Aday sırası: `mergen.ai` · `mergenos.com` · `mergen.app` · `getmergen.com` · `mergen.com.tr` (Türkiye için). Kısa, tek yazılışlı ve sosyal medya adlarıyla aynı olan seçilir. **Satın alma kullanıcıdadır.**

### Teknik
- Statik site (HTML/CSS, yerel-öncelik ilkesine uygun, çerezsiz). Depoda ayrı klasör (`site/`), Cloudflare Pages veya GitHub Pages ile ücretsiz barındırma.
- Ölçüm: çerezsiz, kişisel veri toplamayan sayaç (ör. Plausible/Umami ya da yalnız sunucu günlüğü). Çerez bandı gerektirmeyen kurgu.
- Bekleme listesi: tek alan (e-posta), çift onaylı (double opt-in), KVKK aydınlatma bağlantısı. Hizmet seçimi kullanıcıda.
- Diller: Türkçe + İngilizce ilk günden; diğer diller sonra (HUD'un 12 dil metinlerinden yararlanılır).
- Görsel kimlik: HUD'un marka paleti, logo ve çekirdek görseli; koyu varsayılan.

### Sayfalar
1. **Ana sayfa:** tek cümle + 30 sn döngü video (çekirdek, onay kartı, kanıt makbuzu) · üç rol (Chief of Staff, Creator & Revenue, Developer & Ops) · "Önce sorar, sonra yapar, sonra kanıtlar" şeridi · indir / bekleme listesi.
2. **Nasıl çalışır:** Niyet → Plan → Denetim → Onay → Eylem → Kanıt → Geri alma akışı, gerçek ekran görüntüleriyle.
3. **Güvenlik ve gizlilik:** veri nerede durur, ne zaman dışarı çıkar, kill switch, injection kalkanı, K0–K4 izin katmanları, açık bildirme yolu. (Bu sayfa güven satar; en özenli sayfa olmalı.)
4. **Özellikler:** rol başına 6–8 kart; her kartta "canlı denendi" rozeti yalnız gerçekten denenmişse.
5. **Erişilebilirlik:** sesle tam kullanım, ekran okuyucu, rehberli eşlik (G1'den sonra).
6. **Geliştiriciler:** MCP sunucusu, skill geliştirme rehberi, Mergen Code.
7. **Fiyat:** §9 kararından sonra.
8. **İndir / kurulum**, **SSS**, **Günlük (blog)**, **Basın kiti**, yasal sayfalar.

## 6. Sosyal medya

### Kanallar ve rolleri
| Kanal | Rol | Biçim | Sıklık (öneri) |
|---|---|---|---|
| YouTube | Ana vitrin, arama trafiği | 8–12 dk demo/rehber + Shorts | haftada 1 uzun + 3 Shorts |
| X | Geliştirici ve AI topluluğu, build in public | dizi, kısa video, ekran görüntüsü | günde 1 |
| LinkedIn | Profesyonel güven, iş ortağı | hikâye + tek görsel/karusel | haftada 2 |
| Instagram / TikTok | Geniş kitle, Türkiye | 20–40 sn dikey demo | haftada 3–4 |
| Reddit | Teknik kitle | yalnız değer veren gönderi, topluluk kurallarına uygun | lansman + ayda 1–2 |
| Discord veya Telegram | Topluluk ve destek | beta, sürüm notu, soru-cevap | sürekli |
| Product Hunt, Hacker News | Lansman anı | tek seferlik | T ve T+1 |

### İçerik sütunları
1. **"Mergen bunu benim yerime yaptı":** gerçek bir gündelik işin 30 saniyelik baştan sona gösterimi (e-posta özeti, fatura paketi, video taslağı).
2. **"Mergen neden hayır dedi?":** onay kartı ve reddedilen tehlikeli istek; güvenlik ilkesini eğlenceli anlatır. En özgün sütun budur.
3. **Kanıt makbuzu:** her işin ardından çıkan makbuz ve tek tuşla geri alma.
4. **Build in public:** geliştirme günlüğü, kararlar, hatalar, sayılar (gerçek).
5. **Erişilebilirlik hikâyeleri:** izinli, gerçek kullanıcılarla (uydurma persona yok).
6. **Nasıl yapılır:** kurulum, model seçimi, ilk otomasyon.

### Dogfooding: Mergen kendini tanıtır
Mergen'in kendi hattı (sosyal taslaklar, sosyal görseller, Studio/uzun video, Supertonic ses) tanıtım içeriğini **taslak olarak** üretir; kullanıcı onaylar ve yayımlar. "Bu videoyu Mergen hazırladı, ben onayladım" cümlesi başlı başına mesajdır. Her paylaşım birebir onaylı kalır; otomatik yayın açılmaz.

### Rakamlar ve nerede kullanılır (2026-11-10; sonra yeniden değerlendirilebilir)
Ölçüm 2026-11-10 (`git ls-files`, bağımlılık/veri/medya hariç): ~125.000 satır kod (JS 93.335, bunun 36.429'u test; HTML 18.555; Python 10.644; CSS 1.855; PowerShell 510), 2.100+ otomatik test, 1.234 commit, ilk commit 2026-09-17 (~8 hafta). Satırlar yoğun yazılı (tek satırda çok iş); olağan yazımla 1,5–2 katı olurdu. Lansmandan önce sayılar yeniden ölçülür.
- **Ana kitle (site ana sayfası, son kullanıcı videoları): kullanılmaz.** Teknik olmayan kullanıcıya satır sayısı "karmaşık" der. Onlara: sesle konuşursun, onaysız bir şey yapmaz, veri bilgisayarında kalır, hız (ör. basit soru 10 sn → 1,6 sn).
- **Geliştirici kanalı ("nasıl yaptım" yazısı, HN/Reddit/X/LinkedIn, Geliştiriciler sayfası): tek cümle, hep testler ve güvenlikle birlikte.** Örnek: "8 weeks, one person + AI agents: ~125k lines, 2,100+ tests, every action approved." Satır sayısı tek başına geçmez ("AI slop" kuşkusu); öne çıkan test oranı (~%39) ve onay/kanıt/geri alma katmanı.
- Hız ve maliyet rakamları (modelsiz otomasyon sonrası "çoğu iş 0 sn, 0 $") yalnız canlı ölçümle (`speed-report`) ve ölçüm tarihiyle kullanılır.

### Lansman günü video listesi
1. 90 sn tanıtım filmi (sorun → Mergen → onay → kanıt → "indir").
2. 3 dk "ilk 10 dakika": kurulumdan ilk başarılı işe.
3. 60 sn "Mergen neden hayır dedi".
4. 8–10 dk derin tur (YouTube).
5. Geliştiriciler için 2 dk MCP/Mergen Code.

## 7. Topluluk ve destek
- Tek topluluk alanı (Discord veya Telegram; karar kullanıcıda). Kanallar: duyuru, yardım, fikir, skill paylaşımı, beta.
- GitHub Issues hata için; güvenlik açıkları yalnız özel bildirimle (`SECURITY.md`).
- SSS ilk 20 soruyla açılır; beta sorularından beslenir.
- Yanıt hedefi: lansman haftası 24 saat, sonrası 72 saat.

## 8. Başarı ölçütleri (yalnız gerçek, kişisel veri toplamadan)
| Ölçüt | T+30 hedef önerisi |
|---|---|
| Bekleme listesi | 1.000 |
| İndirme | 500 |
| Kurulum başarı oranı (onaylı, anonim rapor) | %80 üzeri |
| 7. gün geri dönen kullanıcı | %30 |
| GitHub yıldızı (depo açıksa) | 500 |
| YouTube aboneliği | 1.000 |
| Kritik güvenlik açığı | 0 açık kalan |

Ürün içi telemetri **varsayılan kapalı** kalır; ölçüm yalnız kullanıcının açıkça açtığı anonim raporla yapılır.

## 9. Kullanıcının vermesi gereken kararlar
1. **Lisans ve ticari model** (en büyük karar; site, GitHub ve HN tonu buna bağlı):
   - (a) **Açık çekirdek:** çekirdek açık kaynak (ör. AGPL-3.0), Pro özellikler/destek ücretli. En hızlı yayılır, HN/Reddit en iyi karşılar.
   - (b) **Kaynağı görünür, ticari kullanım kısıtlı** (ör. FSL/BUSL): güven verir, kopyalamayı sınırlar.
   - (c) **Kapalı kaynak, ücretsiz + Pro:** en çok kontrol, en yavaş yayılım; "yerel ve güvenli" iddiasının kanıtı zayıflar.
   Öneri: (a) ya da (b). Şu anki `LICENSE` geçicidir (tüm hakları saklı).
2. Ürün adı ve alan adı (G6, §5).
3. Yüz: tanıtımda kurucunun yüzü/sesi görünsün mü, yoksa yalnız Mergen ve Nixy mi?
4. Önce Türkiye mi, önce dünya mı, aynı gün mü? (Öneri: aynı gün, TR + EN; Türkiye'de creator'lar, dünyada yerel AI topluluğu.)
5. Topluluk alanı: Discord mu Telegram mı?
6. Lansman tarihi: kapılar kapandıktan sonraki ilk uygun salı.

### 9b. Fiyatlandırma önerisi (2026-11-15; KARAR BEKLİYOR, dış bir "SaaS planı" ve 19,99 $ × 500 üye fikri değerlendirildi)
Mevcut karar (site ve lisans): AGPL-3.0 açık çekirdek + şirketler için ticari lisans. Aşağıdakiler **öneridir**, hiçbiri uygulanmadı; fiyat lansmandan önce kafadan değil, kapalı beta cevaplarıyla (`LAUNCH-POSTS-DRAFT.md` §5, soru 6) konur.
- **Neden aylık abonelik zor:** yerel öncelikli kitle zaten kendi model anahtarının ücretini ödüyor; aylık 20–30 $ daha eklemek "kilit açma" gibi görünür. 500 ödeyen üye için (dönüşüm %1–3) 17 bin–50 bin aktif kullanıcı gerekir.
- **Ücretsiz bulut token / sunucu hizmeti verilmez:** yerel-öncelikli ve AGPL kararıyla çelişir, LLM faturasını bize yükler.
- **Önerilen yapı (beta sonrası doğrulanacak):** (1) çekirdek ücretsiz ve tam çalışır; (2) isteğe bağlı tek seferlik lisans (aralık: 49–79 $, beta fiyat sorusuyla belirlenir) = kolaylık paketi: kurulum paketi, otomatik güncelleme, öncelikli destek; (3) ileride isteğe bağlı küçük aylık hizmet (bulut yedek / cihazlar arası senkron / kredi paketi; aralık: ~10 $); (4) şirketler için ticari lisans.
- **Değişmez ilke:** güvenlik özellikleri (onay kapısı, kill switch, Mergen Kasa, kanıt/geri alma) hiçbir katmanda ücretli olmaz.
- **Pazarlamada kaçınılacaklar:** "ilk Kişisel Dijital İşletim Sistemi", "sınırsız ajan gücü", piyasa tarama/trade vurgusu (canlı trade kapalı, yatırım tavsiyesi izlenimi).
- **Marka (G6) notu:** Türkiye'de Mergen Yazılım A.Ş. (MERGENTECH) adlı bir yazılım şirketi var; USPTO/EUIPO sorgusu kullanıcıda; Türkiye sorgusu TR dalgasından (T+2–3 hafta) önce.
- **Topluluk notu:** karar GitHub Discussions (Discord/Telegram açılmaz, §0).

## 10. Kim ne yapar
| İş | Asistan | Kullanıcı |
|---|---|---|
| Site kodu, metinler (TR/EN), yasal metin taslakları | ✓ hazırlar | onaylar, yayınlar |
| Alan adı, hosting, sosyal hesaplar, bekleme listesi hizmeti | — | ✓ |
| Tanıtım videoları ve gönderi taslakları (Mergen'in kendi hattıyla) | ✓ taslak | onaylar, yayınlar |
| Kurulum paketi, taşınma, hata düzeltmeleri, güvenlik turu | ✓ | canlı dener |
| Marka başvurusu, sözleşmeler | — | ✓ (gerekirse uzmanla) |
| Creator'lara, basına mesaj | taslak | ✓ gönderir |

## 11. Riskler
| Risk | Önlem |
|---|---|
| Lansmanda güvenlik açığı bulunur | G4, özel bildirim yolu, hızlı yama süreci, şeffaf açıklama |
| Kurulum zorluğu ilk izlenimi bozar | G2; kapalı betada temiz bilgisayarlarda deneme |
| "Bilgisayarıma ajan sokmam" tepkisi | Güvenlik sayfası, "neden hayır dedi" içerikleri, varsayılan kapalı yetkiler |
| Marka çakışması | G6 lansmandan önce |
| Kullanıcının model maliyeti şaşırtır | Ücretsiz/yerel model ile başlangıç, maliyet tavanları ilk ekranda |
| Destek yükü | SSS, topluluk, rehberli eşlik, onaylı hata raporu |
| Abartılı iddia güveni bozar | §1 yasak iddialar; her rozet gerçek denemeye bağlı |

## 12. Hemen başlanabilecekler (dondurma içinde serbest)
1. Kritik canlı denemeler (G1) — `docs/YASIN-ACTIONS.md`.
2. Kurulum paketi ve taşınma (G2, G3).
3. İngilizce README ve kurulum rehberi (G10).
4. Site iskeleti ve "yakında" sayfası (`site/`), alan adı seçildikten sonra yayın.
5. Build in public gönderi taslakları (onaylı).
