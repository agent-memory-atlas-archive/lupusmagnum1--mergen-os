# Vizyon genişletme — 2026-11-05

Kullanıcı isteği: "3 hariç hepsini yap; başlamadan daha parlak fikirler üret, GitHub/Hugging Face araştır, Hermes Agent'a bak." Ek karar: Türkçe sınırlaması yok, Mergen İngilizce ana dille yayınlanacak.

Kaynaklar: Hermes Agent (NousResearch/hermes-agent, MIT), CORE (RedPlanetHQ/core, AGPL-3.0: yalnız fikir alınır, kod alınmaz), nanobot (HKUDS/nanobot, MIT), Ekim–Kasım 2026 GitHub trend özetleri (OpenClaw, CoWork-OS, OpenBot). Her öneri için Mergen'de var mı diye kod tarandı.

## A. Onaylanan özellikler (kullanıcı, 2026-11-05)

| # | Özellik | Ne yapar | Not |
|---|---|---|---|
| 1 | Çok dilli altyazı | İngilizce SRT → ES/PT/DE/FR/HI/AR/JA/TR çevirisi; `youtube.uploadCaptions` dil parametresiyle | Yükleme onaylı; şu an yalnız `English` |
| 2 | Videoda kaynakça | Belgesel videoda senaryonun dayandığı kaynaklar açıklamaya "Sources"; olgu kaynakla eşleşmezse QC uyarısı | |
| 4 | En iyi yayın saati | Kanal istatistiklerinden izleyici saatleri → `social_calendar` önerisi | YouTube bağlantısı yenilenmeli |
| 5 | Fiyat alarmı | "Şu ürün X'in altına inerse haber ver"; günlük salt-okunur okuma | Satın alma yok |
| 6 | Sonra oku listesi | Telefondan Paylaş ile link/PDF/video; pazar özeti + "okumaya değer mi" | |
| 7 | Son tarih yakalama | E-posta/eklerdeki son ödeme/teslim tarihleri → onaylı hatırlatıcı önerisi | `promises` sözleri izler; bu resmî tarihler |
| 8 | Döviz/altın aracı | ECB/TCMB günlük kur, anahtarsız; 107 sn → ~2 sn | |
| 9 | Haftalık canlı deneme motoru | Gerçek sohbet yolundan sabit istek seti; beklenen uzman/araç + dayanak denetimi; gerilemede kart | 2026-11-05 elle denemede 6 hata bulundu |

(3 — kapak A/B — kullanıcı istemedi.)

## B. Araştırmadan çıkan yeni fikirler (Mergen'de yok)

| # | Fikir | Nereden | Neden değerli | Sınırlar |
|---|---|---|---|---|
| 10 | **Ajan içe aktarma**: `Claude Code / Codex / OpenClaw / Hermes`'ten hafıza ve skill'leri önizlemeli (dry-run) taşıma | Hermes `import-agent` | Lansman kancası: "Switch to Mergen in one minute". Rakip kullanıcısını çeker | Yalnız kullanıcının kendi dosyaları, okuma; skill'ler kalkan + kum havuzu + onaydan geçer (mevcut `SKILL.md` içe aktarma yolu) |
| 11 | **agentskills.io uyumu**: Mergen skill'lerini bu biçimde dışa aktarma, Hermes Skills Hub'dan içe aktarma | Hermes | Ekosisteme bağlanır; mağaza tek başına kalmaz | İçe aktarma yine imza/kalkan/onay |
| 12 | **`/goal` kalıcı hedef**: "Bu hafta kanal için 3 video çıkar" gibi hedef; adım sınırını aşar, ilerleme günlüğü, `tamam/iptal/takıldı` kaydına kadar sürer | nanobot `/goal` | Mergen'i tek istek asistanından iş bitiren ajana taşır | Her dış adım yine onaylı; maliyet tavanı; kill switch |
| 13 | **Markdown gelen kutusu**: kullanıcının Obsidian/Not klasöründeki `Today.md`'ye `[ ] ...` yazdığı satırı Mergen alır, sonucu altına yazar | CORE scratchpad | Uygulama açmadan iş verme; güçlü kullanıcılar ve Obsidian topluluğu | Yalnız seçilen klasör; dış içerik karantinası |
| 14 | **OpenAI uyumlu yerel uç** (`/v1/chat/completions`): Open WebUI, Raycast, Obsidian eklentileri, telefon uygulamaları Mergen'i model gibi kullanır — araçlar ve onay kuyruğu dahil | nanobot | Dağıtım çarpanı: her istemci Mergen'e kapı olur | Yerel + anahtar; uzak erişim mevcut oturum kurallarıyla |
| 15 | **Yerel yönlendirici modeli**: 9'un deneme sonuçları + günlükten "istek → uzman" veri seti; küçük yerel model (ör. FunctionGemma 270M / Qwen3 0.6B, GTX 1650'ye sığar) ilk tur yönlendirmeyi yapar | Hermes trajectory export + HF küçük modeller | Bugünkü hataların çoğu yönlendirmeydi; regex kuralları büyümez. Hız + maliyet düşer | Önce gölge kipinde (karşılaştırma), sonra kullanıcı açar |

**Kullanıcı kararı (2026-11-05 gece, soru kartlarıyla):** 10, 11, 12, 14 **onaylandı** (lansmandan önce); 15 **onaylandı, #9 2–3 hafta veri topladıktan sonra** gölge kipinde (model indirme/bağımlılık ayrıca onay); 13 **ertelendi** (lansman sonrası). Paralel oturum kararı asistana bırakıldı: "kontrollü, hızlı, diğerlerinin önüne geçecek şekilde tamamlayıp yayınlamalıyız".

**Paralel yürütme (asistan kararı):** her oturum kendi worktree dalında; `services/crew.js` ve `capabilities.js` çakışmaları birleştirmede çözülür. A (bu oturum): #9 → #6 → #4. B: #1 + #2 (video). C: #8 + #5 + #7 (günlük asistan). D: #14 → #10 + #11 → #12 (lansman kancaları).

## C. Önerilen sıra

1. **9 canlı deneme motoru**: sonraki her özelliğin bozulup bozulmadığını ölçer; 15'in veri kaynağı.
2. **1 çok dilli altyazı + 2 kaynakça**: aynı video hattı; gelire en doğrudan etki.
3. **8 döviz + 5 fiyat alarmı + 7 son tarih**: günlük asistan; tanıtımda gösterilir.
4. **14 OpenAI uyumlu uç + 10 ajan içe aktarma**: lansman kancaları.
5. **12 /goal, 13 markdown gelen kutusu, 6 sonra oku, 4 yayın saati, 11 agentskills.**
6. **15 yerel yönlendirici** (9 birkaç hafta veri topladıktan sonra).

Her özellik ayrı commit, testli; yeni araç `services/crew.js` ve `capabilities.ROUTE`'a yazılır.
