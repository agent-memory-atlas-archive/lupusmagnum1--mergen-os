# İş planı — 2026-11-06 akşam: çeviri boşlukları, eşlikçi rehberleri, HUD sadeleştirme, düzeltmeler

> Kullanıcı isteğiyle hazırlandı. **Uygulayıcı:** ayrı bir ajan. **Kontrol eden:** Claude oturumu (her bölümün "Kabul ölçütü" satırına bakarak).
> Bu plan **yeni özellik** değil; mevcut özelliklerin tamamlanması, düzeltilmesi ve sadeleştirilmesidir. Dondurma kapalı (CLAUDE.md §2b).
> Dil: kodda yorum ASCII Türkçe, belgede Türkçe, kullanıcıya rapor Türkçe.

## 0. Başlamadan önce (zorunlu)

1. Oku: `CLAUDE.md`; `docs/SESSION-HANDOFF.md` §7'nin ilk üç maddesi; bu dosya. Sonra şu sadeleştirme belgeleri (çelişme, üstüne kur): `docs/ARAYUZ-SADELESTIRME-PLANI.md`, `docs/SISTEM-MERKEZI-SADELESTIRME-PLANI.md`, `docs/AYARLAR-SADELESTIRME-PLANI.md`, `docs/SADELESTIRME-A-2026-11-06.md`, `docs/REHBERLI-ESLIK-PLANI.md`, `docs/HUD-THEME.md`.
2. Dal: `mergen/code-20261015-020111`. **Push yok.** Başlangıç durumu: `npm test` 1914/1914, `node scripts/i18n-coverage.js` → yalnız "Save limits" eksik (bilerek).
3. Çalışma kopyasındaki kullanıcı dosyaları (`docs/KARAKTER-KONSEPT.md`, `docs/LANSMAN-TASARIM-PLANI.md`, `site/index.html`, `site/assets/concepts/`, karakter zip) yalnız **bölüm 10d**'de anlatıldığı gibi ele alınır. Commit'te yalnız ilgili dosyaları `git add <yol>` ile ekle.
4. Büyük işten önce: `node scripts/db-backup.js plan-2026-11-06`.
5. Her bölüm **ayrı commit** (`git -c core.autocrlf=false commit`), sonunda `Co-Authored-By` satırı; commit mesajında model adı yok.
6. Git Bash heredoc ters eğik çizgiyi bozar → Edit/Write; her JS düzenlemesinden sonra `node --check`.
7. Yeni npm paketi yok. Renkler yalnız belirteç (`node scripts/hud-theme-tokens.js` temiz kalmalı). Koyu tema birebir korunur.
8. Yeni görünür metin **12 dilde** girer (en, tr, es, fr, de, it, pt, ru, ar, ja, ko, zh-CN). Arapçada `dir="rtl"` bozulmamalı.
9. **Mergen'in HUD dilini kalıcı değiştirme.** Bir HUD sayfasını başka dilde açmak Nixy'nin dilini de değiştirir (`/api/companion/lang`). Deneme bitince dili `tr`'ye geri al ve `GET /api/companion/lang` ile doğrula. (Bkz. Ek-B1: bu davranışın düzeltilmesi kullanıcı onayı bekliyor.)
10. Bağlam ya da kota %40'a gelince `docs/SESSION-HANDOFF.md` §7'ye devir yaz ve dur.

Sıra: **10d + 10c (önce: kullanıcının dosyaları kaydedilsin, site ve slogan) → 10a → 1 → 2 → 10b → 3 → 4 → 5 → 6 → 7 → 8 → 9**. Bölüm 8 (sadeleştirme) en büyük iş; 8a envanteri bitmeden 8b'ye geçme. Her bölüm sonunda `npm test` tam yeşil.

---

## 1. İngilizce arayüzde kalan Türkçe metinler (çeviri boşlukları)

**Neden kaçtı:** `scripts/i18n-coverage.js` yalnız HTML'deki düz metni ve `textContent='...'` sabitlerini görür. Şablon dizgiyle (`` `...${x}...` ``) JS'te kurulan metinleri ve **sunucudan gelen** metinleri görmez. Kullanıcı ekran görüntüleri: `/llm` "Active policy" kutusu, `/privacy` "Data policy" tablosu, `/self-test`.

### 1a. Çalışma zamanı tarayıcı taraması (önce bunu kur, sonra düzelt)
- Yeni `scripts/i18n-runtime-scan.js`: **tarayıcıda çalıştırılan** bir metin parçası üretir (ya da `apps/hud/assets/` altında değil, yalnız `scripts/` altında bir betik dosyası). Tarayıcı panelinde her sayfa `en` diliyle açılır, 3 sn beklenir, sonra betik görünür metin düğümlerini ve `title/placeholder/aria-label/alt` değerlerini tarar:
  - Türkçe harf içerenler: `/[ğĞışŞçÇöÖüÜİ]/`
  - ASCII Türkçe sözcükler (küçük liste, sözcük sınırıyla): `yok, var, ve, ile, icin, için, once, önce, kalici, silme, gonderilmez, asla, yalnizca, yalniz, Aktif, bulut, yerel, Katman, karantina, Saklama, Bulut, gun, gün, ozet, manuel, dosya, kanit`
  - `data-i18n-skip` içindekiler ve sohbet/kullanıcı verisi (`.msg`, `#log`, kullanıcı adları, dosya adları) **hariç**.
- Çıktı: sayfa → bulunan metin listesi. Rapor `data/reports/i18n-runtime-latest.json` (data/ yazılabilir; silme yok).
- 47 sayfanın hepsi (`apps/hud/*.html`, `login.html` dahil) taranır; ayrıca ana HUD'daki çekmeceler, Sistem merkezi ve Ctrl+K paleti açık hâlde.

### 1b. Bilinen yerler (tarama başka yer de bulacak; hepsi düzelir)
| Yer | Kaynak | Ne yapılır |
|---|---|---|
| `/llm` Active policy: "Aktif:", "bulut/yerel", "Karmaşık görevler…", "yok", "Katmanlı Zihin Mimarisi:" ve dört "Katman 1A/1B/2/3" satırı | `apps/hud/llm.html` satır ~46–47 şablon dizgi; katman açıklamaları muhtemelen sunucudan (`p.layers.tiers`) | Şablon parçalarını `T('...')` ile sözlükten geçir; sunucudan gelen katman açıklamaları için sunucu İngilizce **anahtar/ad** döndürsün, metin HUD sözlüğünde 12 dilde dursun. Uç sözleşmesi bozulmaz: yeni alan eklenir (`labelKey`), eski alan kalır. |
| `/privacy` Data policy: 4 madde + tablo (context-memories, messages, proofs, audit, pcuse-evidence, quarantine, secrets, backups) | `services/privacy/data-policy.js` ASCII Türkçe | Aynı yöntem: her hücreye sabit İngilizce kaynak metin (kod içinde) + HUD sözlüğünde 12 dil. API'ye `lang` parametresi eklemek yerine HUD tarafında çeviri tercih edilir (tek sistem). Mevcut testler (`tests/*privacy*`) metin bekliyorsa test güncellenir, **güvenlik denetimleri gevşetilmez**. |
| `/self-test` | `apps/hud/self-test.html` (21 satır Türkçe karakterli) + sunucu sonuç metinleri | Aynı yöntem. |
| `/accounts` | 58 satır Türkçe karakter (kaynak tr; çoğu sözlükte olabilir) | Taramanın bulduğu kadarı. |
| `/tour` | 3 satır | Bölüm 5'te zaten yeniden yazılıyor. |
| Nixy sağ tık menüsü: "📱 Telefondan Erişim (QR)", "Çentiği Gizle" / "Çentiği Sabitle" (kullanıcı bildirdi: HUD İngilizceyken Türkçe) | `sidecars/companion.py` ~979 ve ~986 sabit Türkçe dizgi (`T()` kullanılmamış) | `config/companion-i18n.json`'a üç yeni anahtar (`m_phone`, `m_notch_hide`, `m_notch_pin`) 12 dilde; `companion.py`'de `T("m_phone")` vb. `sidecars/notch_web/notch.html` ve `notch_web.py`'de aynı menü ya da başka sabit Türkçe metin varsa aynı yöntem. Sağ tık menüsünün bütün satırları taranır. Denetim: `grep` ile `companion.py`/`notch_web` içinde `ctx_row("` + Türkçe harf kalmamalı; Nixy yeniden başlatılmadan dil değişimiyle (`hud:lang`) menü yeni dilde açılmalı. |
| setup "Save limits" | `tests/hud-i18n-tr.test.js` örnek metni | Testteki örnek metin başka çevrilmemiş-olmayan bir metinle değiştirilir **ya da** testin amacı korunarak yeni bir sabit örnek eklenir; sonra "Save limits" 12 dile çevrilir. Testin denetlediği şey (Türkçe çeviri katmanının çalışması) aynen kalmalı. |

### Kabul ölçütü (bölüm 1)
- `node scripts/i18n-coverage.js` → **her dilde 0 eksik**.
- Çalışma zamanı taraması `en` dilinde 47 sayfada **0 Türkçe metin** (hariç tutulan kullanıcı verisi dışında). Rapor dosyası commit'e girmez; sonuç özeti handoff'a yazılır.
- Aynı tarama `ar` ve `ja` için örnek 10 sayfada: İngilizce ya da Türkçe kalan metin listesi raporda; kalan varsa çevrilir.
- Kullanıcının üç ekran görüntüsündeki yerler İngilizce görünür (kontrol eden tarayıcıda bakar).

---

## 2. Sesli kurulum (welcome.html) — deneme bulguları ve düzeltmeler

Claude 2026-11-06'da mikrofonsuz uçtan uca denedi: Mergen'in yerel sesiyle (`/api/voice-tr/speak`) cümle üretildi → `/api/onboarding/listen` (yerel STT) → `/api/onboarding/understand`. 13 deneme:

| Dil | Söylenen | Duyulan | Anlaşılan | Sonuç |
|---|---|---|---|---|
| tr | Adım Yasin | "Adım yaz." | "Yaz" | ✗ ad yanlış |
| tr | evet doğru | "Evet, doğru." | true | ✓ |
| tr | sabah yedi buçukta | "Sabah 7.30'da." | 07:30 | ✓ |
| tr | geri | "Giri." | null | ✗ komut kaçtı |
| en | My name is Yasin | "My name is Jason." | Jason | ✗ ad yanlış |
| en | no, that is wrong | doğru | false | ✓ |
| en | half past seven | doğru | 07:30 | ✓ |
| ar | اسمي ياسين | "اسمية سين" | "اسمية سين" | ✗ ad + önek ayıklanmadı |
| ar / ja / de | evet/hayır | doğru | true | ✓ |
| ja | 私の名前はヤシンです | doğru | ヤシン | ✓ |
| ru | Меня зовут Ясин | doğru | Ясин | ✓ |

Ayrıca: her yanıt **10–18 sn** sürdü (ses üretimi dahil; gerçek akışta yalnız tanıma süresi kalır, yine de yavaş). Gerçek mikrofon sesi sentetik sesten kötüdür; sonuçlar gerçekte daha zayıf olabilir.

### Düzeltmeler
- **2a. Ad adımı:** Ad, serbest konuşmadan alınmaz. `detect()` Windows kullanıcı adını zaten veriyor ("Yasin"). Sesli akış önce "Sizi **Yasin** diye çağırayım mı?" diye sorar (evet/hayır — tanıması güvenilir). "Hayır" derse: yazıyla girme kutusu açılır ve "Adınızı yazın; isterseniz söyleyin, yazdığımı okuyup onaylatırım" denir. Konuşmayla alınan ad **her zaman** geri okunup evet/hayır ile onaylatılır (zaten var; korunur).
- **2b. Kısa komut sözcükleri (geri/tekrar/atla/back/repeat/skip ve 12 dildeki karşılıkları):** `services/onboarding-voice.js` `control()` küçük bir benzerlik eşleşmesi kullansın: tek sözcüklü yanıtta, komut sözcüğüne düzenleme uzaklığı ≤1 (4+ harfli sözcüklerde) ise komut sayılır ("Giri" → "geri"). Yanlış pozitifi önlemek için yalnız yanıt tek sözcükse uygulanır. Yeni testler `tests/onboarding-voice.test.js`'e: "Giri", "gery", "tekrarr" → komut; "giriş", "Gerald" → komut değil.
- **2c. Arapça ad öneki:** `name()` Arapçada "اسمي" ve yanlış duyulan "اسمية"/"اسمى" öneklerini ayıklasın; test eklenir.
- **2d. Konuşma metni logonun üstüne biniyor (kullanıcı ekran görüntüsü 3):** "Sesle kur" seçilince üstte çıkan Mergen konuşma metni `.orb` (140 px logo dairesi) ile çakışıyor. Konuşma metni orb'un **altına ya da yanına** ayrı bir kutuya alınır (`aria-live="polite"`), orb ile en az 16 px boşluk; dar ekranda (≤ 480 px) alt alta. Arapçada sağdan sola. Renk belirteçle.
- **2e. Hız:** listen ucunun süresini ölç (yalnız tanıma). 6 sn'den uzunsa nedenini (model yükleme her seferinde mi?) belirle ve handoff'a yaz; modeli sıcak tutmak gibi bir değişiklik **önerilir, yapılmaz** (performans işi ayrı karar).
- Deneme betiği: aynı uçtan uca denemeyi `scripts/onboarding-voice-trial.js` olarak yaz (yalnız yerel uçları çağırır, yalnız okur/üretir, profil kaydetmez); kontrol eden de çalıştırabilsin. **Sihirbazı sonuna kadar götürüp profili kaydetme** (kullanıcının profili var).

### Kabul ölçütü (bölüm 2)
- Deneme betiği 13 vakada: evet/hayır, saat ve komutlar ✓; ad adımı yeni akışla (onay sorusu) ✓.
- Ekran görüntüsünde konuşma metni logoya değmiyor (masaüstü, 375 px, Arapça).
- `tests/onboarding-voice.test.js` yeni vakalarla yeşil.

---

## 3. Hesaplar ve bağlantılar sayfalarına Mergen eşlikçisi (rehberli eşlik)

Altyapı hazır: rehber = `marketplace/guides/<id>.json` + sayfada `<button type="button" data-guide="<id>">` + `apps/hud/assets/hud-guide.js` yüklü olmalı. Biçim `services/operator/guides.js` `validate()`: her adımda `say.tr` **ve** `say.en` zorunlu (≤500 karakter), `open` yalnız güvenli https, `go` yalnız Mergen'in kendi sayfası, `copy` gizli değer içeremez, en çok 20 adım. Mevcut rehberler: composio, llm-anthropic, llm-gemini, llm-openai, llm-openrouter, telegram-bot. Rehber düğmeye basmaz, alana yazmaz; kullanıcı "tamam/geri/tekrar/rehberi durdur" der.

### 3a. `/integrations` (Accounts & connections)
- Her bağlantı kartının yanında "Bana eşlik et" düğmesi (12 dilde: mevcut "Guide me" metni sözlükte varsa onu kullan).
- Var olan rehberler bağlanır: Composio, Telegram, dil modelleri.
- **Yeni rehberler** (önce `services/integrations.js` ve `docs/` altındaki bağlantı belgelerini oku; adımlar uygulamadaki gerçek akışla birebir olmalı, uydurma adım yok):
  - `google-local.json` — Google (yerel MCP) bağlantısı: hangi düğmeye basılır, tarayıcıda izin ekranında neye dikkat edilir, bitince sayfada ne görünür.
  - `composio-app.json` — Composio içinden tek uygulama (Gmail/Takvim/Drive/sosyal) bağlama: Composio anahtarı girildikten sonra uygulamaya dokunma, açılan sayfada giriş, geri dönüş.
  - `phone-pair.json` — Telefonu eşleme (`/remote`): yalnız kullanıcının kendi ağı; QR adımı.
- Rehber metinleri en az **tr + en** (doğrulayıcı bunu zorunlu tutar); diğer 10 dil için `say` nesnesine eklenebilir (`pick()` dil yoksa en'e düşer). Önerilen: 12 dilin hepsi.

### 3b. `/accounts` (Accounts & passwords) — tarayıcıdan parola aktarma rehberi
- Altyapı: `services/operator/browser-import.js` yalnız tarayıcının **kendi CSV dışa aktarımını** alır (Chrome, Edge, Brave, Opera, Vivaldi, Firefox); tarayıcı deposu açılmaz.
- Yeni rehberler: `browser-passwords-chrome.json` (Chrome/Brave/Opera/Vivaldi ortak; adlar adımda anılır), `browser-passwords-edge.json`, `browser-passwords-firefox.json`. Adımlar:
  1. Tarayıcının parola ayarlarını açma yolu **sözle tarif edilir** (`chrome://` ve `edge://` adresleri `open` ile açılamaz — güvenli https değil; `copy` ile adres panoya verilebilir: "adresi panoya kopyaladım, adres çubuğuna yapıştırın").
  2. "Parolaları dışa aktar" → tarayıcı Windows parolasını sorar: **"Bu parolayı Mergen'e değil, Windows'a giriyorsunuz"** cümlesi açıkça söylenir.
  3. Dosyayı kaydetme yeri (İndirilenler).
  4. Mergen'de `/accounts` aktarma düğmesi (`go: "/accounts#import"` gibi; gerçek kimliği kontrol et), dosyayı seçme, onay kutuları.
  5. **Son adım (zorunlu):** "CSV dosyası parolalarınızı şifresiz tutar. Aktarım bitti; dosyayı kendiniz silin ve Geri Dönüşüm Kutusu'nu boşaltın." Mergen dosyayı **silmez** (K4/K3 kuralı).
- Rehber, parolaların nereye gittiğini doğru söylemeli: Mergen Kasa'ya (ana parolayla şifreli) ya da hesap takibine (parolasız) — `browser-import.js`'in gerçek davranışına bak ve onu anlat.

### Kabul ölçütü (bölüm 3)
- Yeni rehberler `validate()`'ten geçer (`tests/guides*.test.js`'e her yeni rehber için yükleme testi).
- `/integrations` ve `/accounts` üzerinde düğmeler görünür, basınca rehber paneli açılır, ilk adım sesli okunur (kontrol eden tarayıcıda dener; "rehberi durdur" ile kapatır).
- Hiçbir rehber adımı bir düğmeye basmaz, alana yazmaz, parola/anahtar istemez, gizli değeri panoya koymaz.

---

## 4. "İş bitti" bildirimine tıklayınca sonuç açılsın

Şu an: `apps/hud/assets/hud-jobs.js` biten işte "Job finished · #id araç · süre" kartı gösterir; yalnız ✕ düğmesi var, karta tıklamak bir şey yapmaz. `services/core/jobs.js` `status().recent` kaydında çıktı bilgisi yok.

- **4a. Sunucu:** `jobs.js` biten kayda isteğe bağlı `output` alanı ekler: aracın sonucu bir üretilen dosyaysa (video, görsel, ses, belge) **göreli yol**; yalnız `services/outputs.js`'in izin verdiği kökler altında olan, yol kaçışı içermeyen yol kabul edilir (outputs.js'teki mevcut doğrulayıcıyı kullan, yenisini yazma). Ayrıca `open` alanı: Mergen sayfası (`/longform`, `/gallery`, `/approvals` gibi; `GO` kalıbıyla aynı denetim).
- **4b. HUD:** kart tıklanabilir (`role="button"`, Enter/Space ile de):
  - `output` varsa: ana HUD'un mevcut medya görüntüleyicisiyle (`apps/hud/assets/hud-media.js`) açılır — video oynatıcıda, görsel tam ekranda.
  - Yalnız `open` varsa: o sayfa çekmecede/sheet'te açılır (`openSheet`).
  - İkisi de yoksa: kart tıklanmaz görünür (imleç değişmez).
  - ✕ yalnız kartı kapatır (tıklama yayılmaz: `stopPropagation`).
- **4c. Medya görüntüleyicinin kapanması:** açılan videoda/görselde ✕ düğmesi ve **Esc** görüntüleyiciyi kapatır, video durur (sesi sürmez), odak karta geri döner. Kullanıcı bu kapanmanın daha önce atlandığını söyledi: mevcut görüntüleyicide ✕/Esc'in gerçekten çalıştığını tarayıcıda doğrula; çalışmıyorsa düzelt.
- Testler: `tests/hud-jobs*.test.js` — `resultFor` çıktısında `output/open` taşınır; kaçışlı yol (`../`, mutlak yol, `\\`) reddedilir.

### Kabul ölçütü (bölüm 4)
- Kontrol eden bir ağır işi (ör. görsel üretimi, test modunda değil, kullanıcıdan izinsiz yan etki olmayan bir iş) bitirir ya da test için sahte bir `recent` kaydıyla kartı tetikler: karta tıklayınca dosya açılır, ✕ ve Esc kapatır, video durur.

---

## 5. Mergen turu (`/tour`) ve "What Mergen can do" (`/capabilities`) güncellemesi

Son büyük güncelleme 2026-10-25 (`ef89e21`). O tarihten sonra gelenler eklenmeli. Kaynak: `services/core/capabilities.js` `FEATURES` + `git log --since=2026-10-25 --oneline` + `docs/IMPLEMENTATION-STATUS.md`. Uydurma özellik yok; her madde var olan bir dosyaya dayanır.

En az şunlar (varlığını doğrulayarak): sesli ve 12 dilli kurulum; ekran yardımcısı Nixy ve program öğretici (öğeyi gösterir, tıklamaz); rehberli eşlik; Mergen Kasa ve tarayıcıdan parola aktarma; plan onayı (çok adımlı iş tek kart); iş şeritleri (`/btw`, `/dur`, `/sıra`, `/sonra`); medya kumandası; Windows bildirimlerini okuma; günlük makbuz ve tek adımda geri alma; telefondan onay ve 12 dilli telefon sayfası; Mergen Code ve harici kod ajanı (Claude Code/Codex, kullanıcının kendi girişi); workflow'lar; imzalı mağaza kataloğu; taşınma paketi (`docs/MIGRATION.md`); imzalı güncelleme; onaylı hata raporu; kredi bitti bildirimi ve üç kademeli model yönlendirme.

- Tur **kısa kalır**: en çok 8 durak, her durak 1 cümle + "Göster" düğmesi (ilgili sayfayı açar). Uzun liste `/capabilities`'e gider.
- `/capabilities`: kategoriye göre (Günlük işler, Üretim, Güvenlik, Bilgisayar ve telefon, Geliştirici), her madde 1 cümle + sayfa bağlantısı; "varsayılan kapalı / bağlantı bekliyor" olanlar etiketli.
- Metinler 12 dilde.

### Kabul ölçütü (bölüm 5)
- Her yeni madde bir dosyaya dayanır (kontrol eden rastgele 5 madde seçip dosyasını bulur).
- `tests/` içinde turu/capabilities'i denetleyen test varsa yeşil; yoksa basit bir test: sayfadaki her "Göster" bağlantısı var olan bir route'a gider.

---

## 6. Event feed ve Meeting Companion: tek yerde dursun

Şu an ikisi de ana HUD'un üst düğme sırasında (`index.html` ~711 `meetingBtn`, ~717 `logBtn`) **ve** menüde (`hud-vnext.js` ~1839–1840 kısayolları, sayfa listeleri).

**Önerilen karar (kullanıcı itiraz etmezse uygulanır):** **ana HUD'dan kaldır, menüde kalsın.** Gerekçe: kullanıcı HUD'un sadeleşmesini istiyor; ikisi de günlük değil, ara sıra kullanılır.
- HUD üst sırasından `meetingBtn` ve `logBtn` kaldırılır. Ama DOM kimliklerine bağlı kod varsa (`$('logBtn').onclick`, `hud-vnext.js` `$('meetingBtn')` yedeği) kırılmamalı: işlev menüdeki girişe taşınır, `$('...')` çağrıları null-güvenli hâle gelir.
- Menüde "Araçlar" (ya da bölüm 8'de belirlenen alan) altında: "Toplantı eşlikçisi" ve "Olay akışı". Ctrl+K paletinde ikisi de bulunur.
- Sesli/klavye kısayolu varsa çalışmaya devam eder.
- `Time Tunnel` (`timelineBtn`) da aynı mantıkla bölüm 8'de değerlendirilir.

### Kabul ölçütü (bölüm 6)
- Ana HUD'da iki düğme yok; menüden ve Ctrl+K'dan ikisi de açılıyor; konsolda hata yok; HUD testleri yeşil.

---

## 7. Küçük düzeltme: telefon sayfası ve diğer bulgular

- Telefon alt sekmesi "ONAYLAR" çevirisi Claude tarafından düzeltildi (`790154a`); dokunma.
- Diğer ajanın commit trailer'ı `Co-Authored-By: Mergen <noreply@mergenos.com>` — bu alan adı kullanıcıya ait değilse ileride yanıltıcı olabilir. **Geçmiş commit'ler değiştirilmez** (force push yok); yalnız bundan sonraki commit'lerde CLAUDE.md §7'deki standart satır kullanılır.

---

## 8. HUD ve bütün sayfaların sadeleştirilmesi (en büyük iş)

Kullanıcı: "Açılır çekmece ve oradan ulaşılan menüler sadeleşecekti, hâlâ aynılar. HUD biraz daha basit olmalı. HUD'dan gidilen her sayfa plana dahil. Şu an çok advanced."

### 8a. Envanter (önce bu; kod değişikliği yok)
`docs/SADELESTIRME-ENVANTER-2026-11.md` oluştur. 47 sayfanın her biri için bir satır:

| Sayfa | Kimin için / ne işe yarar (1 cümle, sade dil) | Menüdeki yeri (AREAS / HUB / TGROUPS / HUD düğmesi / yalnız Ctrl+K) | Ekrandaki bölüm sayısı | Teknik terim / ham kimlik / ortam değişkeni adı görünüyor mu | Birincil eylem ne, ekranın üstünde mi | Önerilen karar: **Kalsın / Sadeleşsin / Başka sayfaya sekme olsun / Yalnız Gelişmiş'te** |

Kaynaklar: `apps/hud/assets/hud-vnext.js` `HUB` (~1659), `TGROUPS` (~1770), `AREAS` (~1775); `index.html` üst düğmeler (17 adet: chat, companion, dev, palette, settings, event feed, meeting, mobile link, notifications, PC screen, setup center, security, team, time tunnel, focus, önceki/sonraki).

### 8b. Hedef yapı (öneri; envanterle doğrulanır, kullanıcıya bu bölüm bitince gösterilir)

**Ana HUD üst sırası — en çok 7 düğme:** Sohbet · Onaylar (rozetli) · Nixy · Bildirimler · Arama (Ctrl+K) · Ayarlar · Acil durdur. Diğerleri (Developer Studio, Mobile Command, Setup Center, Team, Time Tunnel, Event feed, Meeting, PC screen) menüye taşınır. **Developer** görünümüne geçiş düğmesi kalır (rol değişimi) ama ikonla, metinsiz olabilir — envantere göre karar.

**Çekmece (menü) — 5 alan, her alanda en çok 5 giriş, toplam ≤ 22:**
| Alan | Girişler (öneri) | Birleşenler (sayfa silinmez; ilk sayfadan sekme/bağlantıyla ulaşılır) |
|---|---|---|
| Bugün | Onaylar · Öneriler · Günün özeti | Günün özeti = `/receipt` + `/review` (sekme); `/activation` Onaylar içinde sekme; Gelen kutusu kalır |
| Üret | Video · Sosyal · Ürünler ve gelir · Galeri | Video = `/backlog` → `/longform` (video yolu şeridi zaten var); Ürünler ve gelir = `/products`, `/operations`, `/creator`, `/performance`, `/revenue-launch` sekme |
| Otomasyon | Beceriler · Otomasyonlar | Beceriler = `/store`, `/skills`, `/skill-factory` sekme; Otomasyonlar = `/automation`, `/operator`, workflow maliyeti sekme |
| Ayarlar | Genel · Mergen'in beyni · İzinler · Hesaplar ve bağlantılar · Gizlilik | İzinler = `/permissions`, `/pcuse`, `/safety`; Hesaplar = `/integrations`, `/accounts`; Gizlilik = `/privacy`, `/mind`; Telefon (`/remote`) ve Ses (`/voice-tr`) Genel'in içinde bağlantı |
| Yardım | Mergen turu · Sağlık testi · Kurulumu yeniden aç | `/capabilities` turun sonunda; `/self-test`; `/welcome` |
| (Gelişmiş — yalnız Sistem merkezi ve Ctrl+K) | DevOps, dev, voice-packs, spatial, wallpaper, insights, timeline, meeting, event feed, tools, gallery ayrıntıları, setup (eski) | Görünmez değil, yalnız ikinci katta |

**Kural:** route, URL ve sayfa dosyası **silinmez** (uyumluluk; CLAUDE.md §2). Birleştirme = menüde tek giriş + sayfa başında ortak sekme şeridi (`video-path.js` örneğindeki gibi yeniden kullanılabilir bir `hud-tabs.js`; yeni dosyanın gerekçesi `IMPLEMENTATION-STATUS.md`'ye). Sistem merkezi (HUB) "Bütün sayfalar" listesi olarak kalır.

### 8c. Her sayfa için sadeleştirme kuralları (8a'daki "Sadeleşsin" kararı alan her sayfa)
1. Başlık: sade dil, ürün içi jargon yok ("Contextual Mind" → "Mergen'in hatırladıkları"; teknik adlar Gelişmiş'te).
2. Başlığın altında tek cümle: "Bu sayfada … yapabilirsiniz."
3. Birincil eylem ekranın üstünde, tek düğme; ikincil eylemler daha sönük.
4. Teknik ayrıntı (ham kimlik, ortam değişkeni adı, JSON, model kimliği, günlük satırı, tablo adı) `<details class="hx-adv">` "Gelişmiş" altına. Varsayılan kapalı.
5. Boş durum: "Henüz … yok. Başlamak için …" + düğme.
6. Bir ekranda en çok 4 ana bölüm; fazlası sekme ya da Gelişmiş.
7. Ekran okuyucu: her düğmenin erişilebilir adı; ikonlu düğmede `aria-label`; durum değişiminde `aria-live`. Klavyeyle her şey yapılabilir.
8. Hiçbir özellik kaybolmaz: kaldırılan her görünür öğe ya Gelişmiş'te ya başka sekmede durur. **Commit mesajında taşınan öğeler listelenir** (önceki sadeleştirmede `skills.html` zip içe aktarma kayboldu; tekrarlanmasın).
9. Yeni metin 12 dilde; koyu tema birebir; renk belirteç.
10. Sayfa başına önce/sonra ekran görüntüsü (`data/reports/sadelestirme/` altına, commit'e girmez) — kontrol eden bakar.

### 8d. Sıra
1. HUD üst sırası + çekmece + Sistem merkezi + Ctrl+K (tek commit).
2. Ayarlar alanı sayfaları (en çok kullanılan; kullanıcı ekran görüntüleri buradan).
3. Bugün → Üret → Otomasyon → Yardım → Gelişmiş sayfaları (alan başına bir commit).
4. Telefon sayfası (`m.html`) menüsü ana HUD ile aynı adlandırmayı kullanır.

### Kabul ölçütü (bölüm 8)
- Envanter belgesi 47 sayfanın tamamını içerir.
- HUD üst sırası ≤ 7 düğme; çekmece ≤ 22 giriş; eski URL'lerin hepsi açılıyor (kontrol eden 47 route'u tek tek açar, 200 ve konsol hatası yok).
- "Kaldırılan öğe" listesi commit mesajlarında; kontrol eden her birini yeni yerinde bulur.
- Testler yeşil; tema denetimi temiz; çalışma zamanı i18n taraması (bölüm 1a) yeniden 0.

---

## 9. Bitiş

1. `npm test` tam yeşil; `node scripts/i18n-coverage.js` her dilde 0; `node scripts/hud-theme-tokens.js` temiz; çalışma zamanı taraması 0.
2. Süren render yoksa `scripts/restart-mergen.ps1`; sonra `POST /api/live-trial/run` → 15/16'nın altına düşmemeli.
3. `GET /api/companion/lang` → `tr` (bölüm 0 madde 9).
4. `docs/SESSION-HANDOFF.md` §7'ye madde; `docs/YASIN-ACTIONS.md`'ye kullanıcı denemeleri: yeni menüyü gezme, iki rehberi baştan sona dinleme, gerçek mikrofonla sesli kurulum (62. madde güncellenir), iş bitti kartından video açıp kapatma.
5. `docs/IMPLEMENTATION-STATUS.md`'ye yeni dosyaların gerekçesi.
6. Kısa Türkçe rapor: bölüm bölüm yapılan, yapılamayan ve nedeni, kontrol edenin bakması gereken yerler.

---

## 10. Kullanıcı kararlarıyla eklenenler (2026-11-06 akşam)

### 10a. Nixy'nin dili yalnız kullanıcı değiştirince değişsin (Ek-B1, onaylandı)
- Şu an `apps/hud/assets/hud-i18n.js` `apply()` her sayfa açılışında `syncLang()` ile `/api/companion/lang`'a yazıyor; başka dilde açılan herhangi bir HUD sayfası (deneme yapan ajan, ikinci tarayıcı) Nixy'nin dilini sessizce değiştiriyor.
- Düzeltme: `apply()` artık sunucuya yazmaz. Yazma yalnız kullanıcının dili **açıkça değiştirdiği** yerden yapılır (ayarlar/dil seçici, kurulum sihirbazındaki dil seçimi, telefon sayfasındaki dil seçici; bunları bul — `MergenPrefs` kaydı ve dil `<select>`'leri). Bu çağrı `MergenI18n.setUserLang(l)` gibi tek bir açık işlevden geçsin.
- Uç sözleşmesi (`GET/POST /api/companion/lang`, `hud:lang` olayı) değişmez.
- Test: `apply('ar')` fetch çağırmaz; `setUserLang('ar')` bir kez çağırır (sahte `fetch`).
- Kabul: tarayıcıda bir sayfayı `en` ile açmak `GET /api/companion/lang`'ı değiştirmez; ayarlardan dil değiştirmek değiştirir.

### 10b. Sesli kurulum ve Mergen'in bütün sesli yanıtları hızlansın (Ek-B5, onaylandı; donanımın izin verdiği kadar)
Donanım: GTX 1650 (4 GB), 15 GB bellek, AMD tümleşik ekran kartı. Yerel ses: tanıma (faster-whisper / Vosk), ses üretimi (Supertonic, Kokoro). Kaynaklar: `services/voice-tr.js`, `studio/voice_tr.py`, `services/voice/`, `apps/hud/assets/hud-voice-replies.js`, `services/wake-runtime.js`, `docs/VOICE.md`.
1. **Önce ölç, sonra değiştir.** `scripts/voice-latency.js` (yalnız yerel uçları çağırır): (a) `/api/voice-tr/speak` kısa/orta/uzun cümle, ilk çağrı ve ısınmış çağrı; (b) `/api/onboarding/listen` 2 sn ve 5 sn ses; (c) sohbette sesli soru → ilk sesin çalmaya başlamasına kadar geçen süre (akışlı yanıt yolu). Her ölçüm 3 kez; ortanca. Sonuç tablosu handoff'a.
2. Darboğazı bul: her çağrıda model yükleniyor mu (soğuk başlangıç), CPU'da mı çalışıyor (CUDA kullanılabilir mi), ses dosyası diske yazılıp okunuyor mu, cümle bölmeden tüm yanıt mı bekleniyor, iki model aynı anda ekran kartında çakışıyor mu (`services/core/jobs.js` ekran kartı tek iş kuralı).
3. Uygulanabilecekler (ölçümle gerekçelendirilerek, her biri ayrı commit): modeli süreç içinde sıcak tutmak; tanımada daha küçük model / `beam_size` düşürmek (yalnız kısa yanıtlarda, doğruluk kaybı ölçülerek); uygun yerde `int8`/`float16`; yanıtı cümle cümle seslendirme (ilk cümle hazır olunca çalmaya başla); gereksiz yeniden örnekleme ve disk yazımını kaldırma.
4. Sınırlar: ses kalitesi ve seçili ses değişmez; bulut ses servisi eklenmez; yeni npm paketi ve yeni Python paketi yok (zorunluysa önce kullanıcıya sor, YASIN-ACTIONS'a yaz); ekran kartı belleği 4 GB'ı aşmaz; render sırasında ses işleri jobs kuralına uyar.
5. Kabul: aynı betikle önce/sonra tablosu; sesli kurulumda tek yanıt (tanıma) ve sohbette "ilk ses" süresi belirgin düşmüş; `tests/` yeşil; 2. bölümdeki deneme betiği doğruluğu düşmemiş.

### 10c. Slogan: "Asks. Acts. Proves." (kullanıcı kararı)
- `site/index.html`: `SLOGANS` dizisinden "Never misses" adayı kaldırılır, `SLOGAN = 'Asks. Acts. Proves.'`; yorum satırı güncellenir. `?slogan=` önizleme kodu gereksizse sadeleşir.
- `docs/KARAKTER-KONSEPT.md` §2'deki slogan cümlesi: "Slogan (kullanıcı kararı 2026-11-06): **Asks. Acts. Proves.** 'Never misses' kullanılmaz." `docs/LANSMAN-TASARIM-PLANI.md`, `docs/LAUNCH-PLAN.md`, `docs/DEMO-SCRIPT.md` (`[SLOGAN]` yer tutucusu), `README.md` aynı.
- Depoda "Never misses" kalmamalı: `git grep -i "never misses"` boş (bu plan dosyası hariç).

### 10d. Karakter görselleri ve site (kullanıcı kararı: site depodan yayınlanır; yalnız sitede kullanılan dosyalar depoda)
- Kullanıcının çalışma kopyasındaki değişiklikler (`docs/KARAKTER-KONSEPT.md`, `docs/LANSMAN-TASARIM-PLANI.md`, `site/index.html`) **ilk iş olarak olduğu gibi** ayrı bir commit'le kaydedilir ("docs(karakter): kullanicinin V2 karakter kitabi ve site kahramani"), sonra 10c ve 10d değişiklikleri üstüne yapılır.
- Ham konseptler depodan çıkar: `site/assets/concepts/` klasörü ve `site/assets/mergen-nixy-karakter-paketi.zip` **silinmez, taşınır**: `E:\MERGEN\mergen hero\eski-konseptler\` (yoksa oluştur). İzlenmeyen dosyalar olduğundan git'te iz kalmaz. Taşımadan önce ve sonra dosya sayısı/boyutu karşılaştırılır.
- Kaynak (tutarlı V2 master) görseller: `E:\MERGEN\mergen hero\` — `mergen_v2_master_hero_p1_clean_face.jpg`, `mergen_v2_master_approval_p4_1793971047819.jpg`, `mergen_v2_master_emblem_1793971027989.jpg`, `mergen_v2_master_sheet_1793971031984.jpg`. Telefon duvar kâğıtları (png/mp4) siteye ve depoya **girmez**.
- Siteye girecek olanlar `site/assets/character/` altında, **webp**, küçültülmüş (yerel Python/Pillow ile; Studio venv'inde varsa onu kullan, yeni paket kurma):
  - `hero.webp` — kaynak: hero P1 clean face (kullanıcının kilitlediği ana imge). 1600 px genişlik, ≤ 220 KB.
  - `approval.webp` — kaynak: P4 onay pozu. 1200 px, ≤ 160 KB. "Asks first / how it works" bölümünde.
  - `emblem.webp` — kaynak: amblem. 512×512, ≤ 80 KB. Sosyal paylaşım önizlemesi (`og:image`) için ayrıca 1200×630 `og.png` (sosyal ağlar webp'yi her zaman göstermez; ≤ 300 KB).
  - Karakter paftası siteye girmez (yalnız referans).
- **Önce görseller düzeltilir (kullanıcı kararı: görseller güncellenebilir; amaç hepsini istenen şekilde kullanabilmek).** Webp üretiminden ÖNCE dört master görsel, Claude'un incelemesinde bulunan hatalardan arındırılarak yeniden üretilir ya da düzenlenir (görsel üretim aracın varsa onu kullan; yoksa düzenleme/inpainting; ikisi de yoksa bu maddeyi yapma, kullanıcıya bildir). Kaynaklar değiştirilmez: düzeltilmiş hâller `E:\MERGEN\mergen hero\v3\` klasörüne yeni adla kaydedilir (`mergen_v3_hero_p1.png`, `mergen_v3_approval_p4.png`, `mergen_v3_emblem.png`, `mergen_v3_sheet.png`). Webp'ler bu v3 dosyalarından üretilir.
  - **Kiriş hatası (P1, pafta 3/4 okçu pozu, amblem):** kırmızı yay kirişi yüzü ve gövdeyi çapraz **kesmemeli**. Kiriş yayın üst ucundan ok çentiğine (çeken ele, yanak/çene hizasına) ve oradan alt uca giden iki düz çizgidir; yüzün ve göğsün **önünden** geçmez, gövdeyi bölen ikinci çapraz çizgi olmaz. Ok şaftı çeken elden ok ucuna tek düz çizgi.
  - **Amblem:** çeken el gerçekten kirişi ve oku tutar (boşluğu tutmaz); ok ucu (Mergen logosu) gövdeye göre orantılı, el ve kol önünde değil yayın önünde; çapraz lazer çizgileri yok.
  - **Anlamsız yazılar:** bütün görsellerdeki rastgele sayı ve harfler ("H 101", "HU 595", "SBNN-97…", "NIXY" etiketi vb.) kaldırılır; HUD çerçeveleri yazısız kalabilir.
  - **Eller:** parmak sayısı ve tutuş doğal; P4'te onay kartına dokunan parmak kartın önünde.
  - **Değişmeyecekler (karakter kitabı V2):** yüz, saç ve kırmızı saç bağı, koçboynuzu göğüs amblemi, omuzlarda sonsuzluk düğümü, camgöbeği yaka bordürü, kaftan kesimi, renk kodları, logo biçimli ok ucu, Nixy'nin kapsül biçimi, gözleri, ağzı ve dijital kuyruğu. Dört görselde aynı karakter görünmeli.
  - **Yasaklar:** kan, savaş, hayvan avı, yazı, filigran, gerçek bir kişiye benzerlik (`docs/KARAKTER-KONSEPT.md` §7 ve negatif istem).
  - Kabul: kontrol eden dört v3 görseli eskileriyle yan yana açar; kiriş/el/yazı hatası yok, karakter tutarlı. Hata kalırsa o görsel siteye girmez, yerine P4 kullanılır ve kullanıcıya bildirilir.
- Görsellerdeki HUD çerçeveleri kenarlarda kalabilir; kırpmada yüz ve Nixy kesilmez.
- Her görselin `alt` metni İngilizce, açıklayıcı ("Mergen, a steppe archer, waits with a drawn bow while Nixy floats at his shoulder"). `loading="lazy"` (hero hariç), `width/height` verilir (kayma olmasın).
- Sitedeki mevcut SVG kahraman çizimi: webp hero gelince yedek olarak kalabilir ya da kaldırılır — karar ajanın, gerekçesi commit'te.
- `tests/site.test.js`: sitede başvurulan her `assets/...` dosyası var; toplam site varlığı ≤ 1 MB; dış betik/çerez yok kuralı korunur.
- Lisans notu: görseller yapay zekâyla üretildi. `site/` altında ya da README'de kısa not: "Character art: concept illustrations made with AI tools for the Mergen OS project." Telif iddiası/garanti yazılmaz.

## 11. Claude'un yapacakları (ajan YAPMAZ)
- Git geçmişinde sır taraması ve README/LICENSE/SECURITY son gözden geçirme (Ek-B3).
- Ajan bitince erişilebilirlik turu (ekran okuyucu; Ek-B4) ve bu planın kontrolü.
- Temiz Windows kurulum provası (Ek-B2): yayından önce, kullanıcı Windows Sandbox'ı açınca.

## Bu planda OLMAYANLAR (kullanıcı kararı bekliyor; ajan yapmaz)

- Slogan, karakter görselleri ve Ek-B kararları verildi → bölüm 10 ve 11.
- Windows Sandbox'ı açmak (kullanıcı adımı; YASIN-ACTIONS 0b).

## Ek-B — Claude'un önerdiği ek işler (2026-11-06 akşam karar verildi: B1, B5 → bölüm 10; B2, B3, B4 → bölüm 11)
B1. Nixy dilinin yalnız kullanıcı dili ayarlardan değiştirdiğinde değişmesi (şu an herhangi bir HUD sayfası açılınca değişiyor).
B2. Temiz Windows'ta (sanal makine) `install.ps1` ile sıfırdan kurulum provası.
B3. Depo herkese açılmadan önce git geçmişinde sır taraması + README/LICENSE/SECURITY son gözden geçirme.
B4. Sadeleştirmeden sonra ekran okuyucuyla (NVDA/Narrator) erişilebilirlik turu.
B5. Sesli kurulumda tanıma süresinin düşürülmesi (model sıcak tutma).
