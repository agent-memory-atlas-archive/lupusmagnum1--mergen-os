# Mergen Marketplace planı

> Durum (2026-10-24): **M0 ve M1 kuruldu; toplu SKILL.md içe aktarma eklendi** (`services/skills/skill-scan.js`) (M1: imzalı GitHub kataloğu; anahtar adımları kullanıcıda, `docs/YASIN-ACTIONS.md` 21). **M0 kuruldu** (kullanıcı: "M0 dan devam"): `services/skills/store.js`, `/store` sayfası. M1–M3 plan aşamasında. İlk durum (2026-10-23): yalnız plan. Kullanıcı isteği: "mergen için bir marketplace planı hazırlayalım ya da araklayalım". Kararlar §7'de kullanıcıda; onay gelmeden uygulanmaz.

## 1. Neyi satacağız / paylaşacağız (paket türleri)

| Tür | Bugün Mergen'de | Mağazada ne olur |
|---|---|---|
| **Tarif skill'i** (araç adımları, kod yok) | `services/skills/live.js` (öneri → kum havuzu → insan onayı) | En güvenli ve en çok paket: "her pazartesi gelir raporu", "fatura klasörü" gibi |
| **Kod skill'i** | `skills/<ad>/` (`skill.json`, `policy.json`, `handler.js`) + Release Gate | Yalnız doğrulanmış yayıncı; en fazla `draft-only` başlar |
| **Bağlayıcı** (MCP sunucusu) | `services/connectors.js` hazır ayarlar (Composio, Activepieces, Klavis, özel) | Katalogdan tek tıkla ekle; varsayılan yalnız okuma araçları |
| **Rutin / iş akışı şablonu** | `routine_create`, olay kuralları, plan onayı | "Tek cümlede kur" şablonları |
| **Ses paketi** | `config/voice-pack-registry.json` | Lisanslı yerel sesler |
| **Görünüm** (çentik karakteri, tema) | HUD belirteçleri | Özellik işlerinden sonra (CLAUDE.md §2) |

## 2. Kimden ne alıyoruz ("araklama" listesi: desen alınır, kod kopyalanmaz)

| Kaynak | Alınacak desen | Mergen'deki karşılığı |
|---|---|---|
| **Claude Code eklenti mağazası** | Mağaza = tek bir `marketplace.json` kataloğu taşıyan herhangi bir git deposu. Eklenti = skill + komut + ajan + kanca + `.mcp.json` paketi. Merkezi sunucu şart değil. | `mergen-marketplace.json`; resmi katalog bir GitHub deposu, kullanıcı başka katalog da ekleyebilir |
| **Agent Skills açık biçimi** (`SKILL.md`, ad + açıklama ön bilgisi; Claude, Codex, Antigravity kullanıyor) | Hazır skill havuzu ve taşınabilirlik | `SKILL.md` içe aktarma → Mergen tarif skill'ine çevirme (talimat metni dış içerik sayılır, araç izni ayrıca seçilir) |
| **MCP Registry** (resmi sunucu kataloğu, `server.json`) | Bağlayıcı keşfi | Bağlayıcı sekmesi bu kataloğu okur; yalnız "doğrulanmış" etiketliler tek tıkla |
| **Chrome Web Store** | Paket izin bildirir; güncellemede izin genişlerse kullanıcı yeniden onaylar | `skill.json` `risk`, `allowedTools`, `externalEffects` zaten var; güncellemede izin farkı gösterilir |
| **Raycast Store** | Tek depo, katkı = PR, her eklenti insan tarafından incelenir | İlk topluluk aşaması: PR ile gönderim, Release Gate + insan incelemesi |
| **VS Code Marketplace** | Doğrulanmış yayıncı rozeti, sürüm geçmişi, kurulum sayısı | Rozet + sürüm; puan/yorum ilk aşamada yok |
| **Cindy** | Takıma skill ve ayar dağıtımı, açık kaynak istemci | Takım aşamasında (yol haritası 7) |
| **GPT Store** (ders) | Ücretli mağazayı erken açmak içerik kalitesini artırmadı | Önce ücretsiz ve küratörlü; ücret en son |

Lisans notu: fikir ve biçim serbest. Kod alınacaksa yalnız MIT/Apache-2.0 kaynaktan ve atıfla; AGPL/GPL kod ticari Mergen'e girmez.

## 3. Mimari

```text
Katalog (git deposu, imzalı JSON)
  → indir (dış istek: egress kaydı)
  → SHA-256 + ed25519 imza doğrulama (Node yerleşik crypto; yeni bağımlılık yok)
  → Release Gate (mevcut: manifest lint, politika, injection testi, kuru çalıştırma)
  → kullanıcıya izin özeti ("neye dokunur, neyi asla yapamaz")
  → pasif / draft-only kurulum → kanıt ve Trust Ledger
  → kullanıcı isterse yükseltme (onaylı)
```

- **Geri çağırma:** katalogda `revoked` listesi; Mergen günde bir okur, eşleşen paketi devre dışı bırakır ve söyler.
- **Kaldırma:** tek tık; skill'in yazdığı her şey kanıtla görünür, geri alma `rollback` alanından.
- **Talimat bütçesi:** mağaza yeni araç adı eklemez (orkestratör 9498/9500). Kurulu skill'ler mevcut `skill_use` ve tarif kaydı üzerinden çalışır; HUD'a "Mağaza" sayfası eklenir.

## 4. Güvenlik kuralları (fail-closed)

1. Topluluk paketleri en fazla `draft-only` başlar; `active` yalnız `read/internal` ve doğrulanmış yayıncı.
2. Kod skill'lerinde `network:false`, `cloudLLM:false`; `allowedModules` dışı `require` reddedilir (mevcut kural).
3. Bağlayıcılar varsayılan yalnız okuma; yazan araçlar "her çağrıda onayla" ile tek tek açılır.
4. `SKILL.md` ve paket açıklamaları dış içeriktir: injection kalkanından geçer, komut sayılmaz.
5. İmzasız ya da imzası tutmayan paket kurulmaz. Yerel geliştirici kipi ayrı ve görünür.
6. Kill switch mağaza kurulumunu da durdurur.

## 5. Aşamalar

| Aşama | Ne | Ön koşul |
|---|---|---|
| **M0 yerel** | HUD "Mağaza" sayfası: kurulu paketler, `data/skill-packages` içe/dışa aktarma (var), `SKILL.md` içe aktarma, bağlayıcı hazır ayarları | Yok; hemen yapılabilir |
| **M1 resmi katalog** | Mergen'in kendi GitHub deposunda imzalı katalog; imza doğrulama, kurulum akışı, geri çağırma | İmza anahtarı (kullanıcıda), katalog deposu |
| **M2 topluluk** | PR ile gönderim, inceleme kontrol listesi, doğrulanmış yayıncı rozeti | Tanıtım aşaması (yol haritası 6) |
| **M3 ticari** | Ücretli paketler, takım dağıtımı, yayıncı paneli, gelir paylaşımı | Ticarileşme (yol haritası 7) |

## 6. Mergen'i öne çıkaracak farklar

- Her paketin **kanıtlı** çalışması (proof, makbuz, geri alma); rakip mağazalarda yok.
- Paket kurulmadan önce "bu paket neye dokunur, neyi asla yapamaz" özeti (izin, kalkan, onay türü).
- Claude Code / Codex / Antigravity skill'lerini içe aktarabilmek: başlangıçta yüzlerce hazır paket.

## 7. Kullanıcı kararları (bekliyor)

1. ~~M0'a şimdi başlansın mı?~~ **Evet (2026-10-24), kuruldu.** M0 ayrıntısı: `SKILL.md` içe aktarma (kalkan: karantina red, şüpheli kullanıcı onayıyla ve kalıplar silinerek; araçlar kullanıcı seçer; sonra mevcut kum havuzu + onay), tarif skill'ini `SKILL.md` olarak dışa aktarma (`mergen-tools` anahtarı), kurulu kod/tarif skill'leri, yerel paketler ve bağlayıcı hazır ayarları tek sayfada. Ağ, katalog, imza yok (M1).
2. ~~Resmi katalog nerede tutulsun?~~ **GitHub (kullanıcı kararı 2026-10-24: "tüm proje GitHub'da olacak, katalog da orada olabilir").**
3. ~~İmza anahtarını kim, nerede tutacak?~~ **Seçenek A (kullanıcı kararı 2026-10-24):** kullanıcı kendi bilgisayarında `node scripts/catalog-keygen.js` (ve `--backup`) ile üretir; gizli anahtar parolayla şifreli dosya olarak depo dışında (`~/.mergen-keys/`) ve bir kopyası parola yöneticisinde durur. İmzalama yerelde `node scripts/catalog-sign.js`; GitHub iş akışı (`.github/workflows/marketplace-verify.yml`) yalnız doğrular. Açık anahtarlar `config/marketplace-keys.json`; liste boşken hiçbir şey kurulmaz. Asistan anahtar üretmez, görmez, saklamaz.
4. Topluluk gönderimine ne zaman açılsın; ücretli paketler olacak mı?

## 8. Rakip taraması ve hazır paketler (2026-10-24)

> İlk tarama bilinen ürün desenlerinden yapıldı (web araması çalışmadı). Aynı gün n8n topluluk şablon sayfası (13 649 iş akışı;
> öne çıkanlar: Telegram ile sesli kişisel asistan, belgelerle soru-cevap, Gmail etiketleme, açılış sayfası analizi, YouTube dökümü,
> toplantı özeti) ve Zapier şablon sayfası (öne çıkanlar: otomatik görüşme hazırlığı, marka anma ve duygu izleme, e-posta yanıt
> taslağı ajanı, haftalık durum toplantısı, bekleyen fırsat denetimi, hedef koçu, içerik fikri üretici) yerleşik tarayıcıyla
> salt-okunur okundu. Aynı gün Lindy, Raycast ve Manus da canlı okundu (aşağıdaki satırlar). Desen alınır, kod ve metin kopyalanmaz.

| Rakip | En çok kullanılan desenler | Mergen paketi |
|---|---|---|
| Zapier / Make şablonları | e-postadan göreve, toplantı notundan aksiyon, form → CRM, RSS özeti | `inbox-triage`, `meeting-follow-up`, `feed-digest` |
| n8n topluluk iş akışları | AI e-posta sınıflandırma, rakip/fiyat izleme, içerik yeniden kullanımı, YouTube özetleme | `competitor-watch`, `content-repurpose-pack`, `video-to-notes` |
| Lindy / Manus ajan şablonları | gelen kutusu asistanı, toplantı hazırlığı ve takibi, araştırma raporu | `inbox-triage`, `meeting-follow-up`, `competitor-watch` |
| Raycast AI komutları / GPT'ler | sabah planı, haftalık gözden geçirme koçu, yazı yardımcıları | `morning-focus-plan`, `weekly-review-coach` |
| Claude / Codex skill havuzları | belge ve dosya işleri, marka sesi, çalışma notları | `video-to-notes`, toplu içe aktarma (`/store`) |
| İçerik üretici araçları (VidIQ, TubeBuddy vb.) | yorum özeti, trend → fikir | `youtube-comment-digest`, `trend-to-ideas` |
| Kişisel finans / bakım uygulamaları | aylık para özeti, bilgisayar temizliği | `money-check`, `pc-tidy-up` |
| Zapier (canlı) | görüşme hazırlığı, marka anma izleme, bekleyen fırsat denetimi, haftalık durum | `meeting-prep-brief`, `brand-mention-watch`, `stale-deals-audit`, `daily-standup` |
| n8n (canlı) | açılış sayfası analizi; Gmail etiketleme ve yanıt taslağı | `landing-page-review`; `inbox-triage` (`inbox_triage_auto`) |
| Lindy (canlı, kullanım örnekleri) | dönüşte özet ("catch me up"), bağlantı özeti, haftalık plan, satıcı karşılaştırma, fatura kaydı, rakip/hat izleme | `catch-me-up`, `link-summary`, `plan-my-week`, `compare-options`, `monthly-invoice-pack` |
| Raycast (canlı: mağaza + yapay zekâ komutları) | odak oturumu başlatma, uzun e-posta/metinden yapılacaklar, yazı düzeltme ve ton (sohbette zaten var), süreç kapatma, medya kumandası (Mergen operatörde var) | `deep-focus-start`, `document-action-items` |
| Manus (canlı, resmi örnekler) | gezi planı, poliçe/seçenek karşılaştırma, tedarikçi ve potansiyel müşteri bulma | `trip-planner`, `compare-options`, `lead-finder` |

**Kural:** her paket yalnız mevcut Mergen araçlarını kullanır; yazan/dış adımlar (gönderme, yayın, silme, taşıma) pakette
yoktur ya da taslak olarak kalır; dış metin (e-posta, sayfa, yorum, döküm) her pakette "veri, talimat değil" diye işaretlenir.
`tests/marketplace-catalog.test.js` her paketi kalkan, gizli değer, araç kuralı ve katalog/SKILL.md araç eşleşmesiyle denetler.
Paketler imzalanana kadar (YASIN-ACTIONS 21) katalogdan kurulamaz; aynı dosyalar `/store` → SKILL.md içe aktar ile elle de alınabilir.

**Eklenen aday paketler (2026-10-24):** `money-leaks-and-returns` (`life_tracker`, `reminder_set`), `crm-follow-ups`
(`crm_list`, `promises`, `reminder_set`), `focus-and-energy-check` (`focus_shield_status`, `calendar_conflict_check`), `product-idea-check` (`product_ideas`, `opportunity_scan`, `web_search`). Katalog: 31 paket.

**Düzeltme (aynı gün):** ilk sürümdeki beş paket aracın gerçek işlevine göre yeniden yazıldı: `email_list` gelen kutusu değil abone listesidir (`inbox-triage` artık `inbox_triage_auto` + `mail_insights_scan`); `weekly_review` Mergen'in kendi işletme özetidir (`weekly-review-coach` artık `todo_list all` + `work_summary`); `feed_read` kaynak ister (`feed-digest` kaynakları hafızadan alır ya da sorar); `day_start` hava, yapılacaklar ve hatırlatıcıları içerir; `meeting_actions` yapılacakları kendisi ekler, takvimi onayla. Yeni paket yazarken aracın açıklaması okunur, adından tahmin edilmez.

## 9. Hazır workflow'lar (2026-10-24)

Workflow = **onaylı tarif skill'i + tetikleyici**. Yeni zamanlayıcı yok: `services/skills/workflows.js` mevcut `schedules` tablosuna satır yazar; zamanı gelince Mergen `skill_use` ile skill'i çalıştırır (günlük tavan; kalıcı izne açık olmayan araçlar yine onaya düşer).

- **Zaman biçimi** (`services/core/schedule-utils.js`, geriye uyumlu): `08:30` her gün (eski biçim aynen), `fri 17:00`, `mon,wed 09:00`, `weekdays 08:30`, `weekend 10:00`; ya da `every 60` (dakika, en az 30). `schedule_create` aracı da günlü biçimi kabul eder. Tablo değişmedi.
- **Paket önerisi:** SKILL.md ön bilgisinde `mergen-schedule: weekdays 08:30`. İçe aktarma, katalog kurulumu ve uyarlama öneriyi saklar (`ops_state` `skills.workflow_hints`); dışa aktarma geri yazar. Katalog kaydında `schedule` alanı; test SKILL.md ile eşleşmesini ve biçimini denetler.
- **Kurma:** `/store` → Workflow'lar → zamanı kontrol edin → **Zamanla**. Yalnız canlı (onaylanmış) skill zamanlanır, skill başına tek etkin workflow, durdurmak silmez. Yalnız yerel HUD; ajan aracı değildir. Uçlar `GET /api/store/workflows`, `POST /api/store/workflows/schedule|stop`.
- **Hazır set (18):** hafta içi sabah planı, durum özeti, toplantı hazırlığı, CRM takibi, gelen kutusu, öğleden sonra odak kontrolü; pazartesi hafta planı, rakip izleme, bekleyen fırsatlar, para kaçakları, haber özeti; cuma haftalık gözden geçirme ve marka anma; her gün akış özeti ve YouTube yorumları; salı/cuma trend fikirleri; pazar bilgisayar düzeni ve para özeti.
- **Olay tetikli workflow (eklendi):** `/store` → Workflow'lar → satırda "Dosya gelince / E-posta gelince" + eşleşme (dosya adında geçen metin ya da Gmail araması) → **Olayla tetikle (onay)**. Yalnız `event_rule` kurma onayı açılır (eylem `skill_use`, tetikleyen dosya/e-posta bilgisi metin olarak); onaylanınca var olan olay kuralı motoru çalıştırır. E-postayla tetiklenen her çalışma ayrıca onay ister (dış içerik). Mergen'e tek cümleyle söylemek de olur. Uç `POST /api/store/workflows/event`.
- **Aylık (eklendi):** `day 1 09:00` (ayın 1'i; gün 1–28, ay sonu kayması olmasın). `money-check` ayın 1'i, `monthly-invoice-pack` ayın 2'si.
- Sınır: her çalışma bir ya da iki dil modeli çağrısıdır, maliyet tavanları geçerlidir; sessiz saatlerde iş atlanır.

## 10. usejarvis karşılaştırması (2026-10-24, canlı okundu: ana sayfa, workflow belgesi, rehberler)

usejarvis (Jarvis; açık kaynak çekirdek, barındırılan sürüm aylık ücretli): "tekrar eden işini bulur, şirket hedefine bağlar, workflow önerir; sen onaylarsın". Workflow motoru gömülü Activepieces (650+ parça), görsel tuval, sohbetle kurma, sürümler, çalışma geçmişi.

| Jarvis'te | Mergen'de | Durum |
|---|---|---|
| Hazır örnekler: toplantı sonrası takip taslağı, toplantı hazırlığı, hafta içi 08:00 e-posta özeti → Telegram, saatlik akış → not, haftalık rapor, fatura, CRM takibi | `meeting-follow-up`, `meeting-prep-brief`, `inbox-triage` (sonuç zaten Telegram/Slack/telefon bildirimine gider), `feed-digest`, `weekly-review-coach`, `monthly-invoice-pack`, `crm-follow-ups` + zamanlama | **Var** |
| İzin kuralları (oku: izin ver, gönder: sor, sil: engelle) | Katmanlı izinler K0–K4, iş türüne göre izinler, onay kuyruğu, kill switch | **Var** (daha ayrıntılı) |
| Tekrarı fark edip öneri ("awareness") | `pattern-detector` (tekrar eden istek → otomasyon önerisi), `skill_candidates`, öneri kartları | **Kısmen**: hedefe bağlama ve ekran/iş akışı gözlemi yok (Shadow gözlemcisi kapsam seçilmeden kapalı) |
| **Sabit adımlı workflow**: programlı adımlar + bir "yapay zekâ kararı" adımı + onay duraklaması + gönderme; adım çıktıları `{{adım.alan}}` ile sonrakine | Tarif skill'i her çalışmada adımları modelle yeniden planlar; `plan_run` sabit adım ama yapay zekâ adımı ve zamanlama yok; olay kuralı sabit eylem ama çıktı aktarımı yok | **EKSİK (en büyük fark)** |
| Duraklat/devam (onay bekleyen çalışma yeniden başlatmada kaybolmaz) | Onay kuyruğu kalıcı ama workflow çalışmasının ortasında bekleme noktası yok | **Eksik** (sabit adımlı workflow ile birlikte) |
| Tetikleyiciler: cron, webhook, parça olayları (ör. "toplantı bitti") | Zaman (günlük, gün seçili, aylık, aralık), dosya, Gmail | **Kısmen**: yerel webhook ve takvim "etkinlik bitti" tetikleyicisi yok |
| Çalışma geçmişi, adım çıktısını inceleme, sürümler, görsel tuval | `workflow_health`, kanıt kaydı, denetim | **Kısmen**: workflow başına çalışma geçmişi sayfası yok; tuval yok (görünüm işi, özelliklerden sonra) |
| 650+ entegrasyon parçası | Composio (1000+ uygulama, onaylı), MCP (HTTP + yerel stdio, yazan araçlar çağrı başına onay) | **Var** |
| Birden çok bilgisayar, barındırılan beyin | Tek bilgisayar, yerel öncelikli | Bilinçli fark (CLAUDE.md §1) |

**Önerilen sıra:** (1) sabit adımlı workflow (adım türleri: araç, yapay zekâ kararı, onay; `{{adım.alan}}` aktarımı; yalnız `plan_run`'a girebilen araçlar; onay adımında bekleme noktası; mevcut zamanlayıcı ve olay kuralı tetikler) → (2) takvim "etkinlik bitti" ve yerel webhook tetikleyicisi → (3) workflow başına çalışma geçmişi → (4) tekrarı hedefe bağlayan workflow önerisi.

### §10 sırası tamamlandı (2026-10-24)

(1) sabit adımlı workflow `docs/FLOWS.md` · (2) takvim "etkinlik bitti" ve yerel webhook tetikleyicisi · (3) workflow başına çalışma geçmişi · (4) **workflow danışmanı** (`services/operator/workflow-advisor.js`): son 14 günde ≥3 kez tekrar eden istekler (`skills/live.candidates`) şablonların Türkçe/İngilizce anahtar sözcükleriyle eşleşir; aylık gelir hedefi ayın geçen kısmının 10 puandan fazla gerisindeyse gelire hizmet eden şablonlar (müşteri bulucu, CRM takibi, bekleyen fırsatlar, trend fikirleri, içerik yeniden kullanımı, YouTube yorumları, rakip izleme, ürün fikri) önerilir; kurulu olanlar çıkmaz. Dil modeli yok, hiçbir şey kurmaz: öneri kartı (`workflow_suggest`, Öneriler sayfası) ve `/store` "Size önerilenler" (`GET /api/store/advice`). Yeni şablon eklenince `KEYS` listesine anahtar sözcükleri yazılır (test, her anahtar listesinin şablonu olduğunu denetler).

Kalan farklar: görsel tuval (görünüm işi, özelliklerden sonra; kullanıcıya "gerçekten gerekli mi" sorulur), dallanma/döngü, iş akışı gözlemi (Shadow kapsam seçilmeden kapalı).
