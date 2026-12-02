# Ajan devir metni — 2026-11-08

Bu metin kendi başına okunur. Dört iş var (A1, A2, A3, A4); dosya kümeleri ayrıktır. Aynı anda başka bir oturum (Claude) erişilebilirlik turu ve `scripts/onboarding-voice-trial.js` üzerinde çalışıyor; **aşağıda adı geçmeyen dosyaya dokunma.**

## 0. Başlamadan

1. Önce `CLAUDE.md` (özellikle §2 "yeniden yazma, yalnız ekle", §3 onay gerektirenler, §7 test/commit standardı) oku.
2. Depo: `E:\MERGEN\mergen-os`. Çalışma dalı: `mergen/code-20261015-020111` dalının güncel ucundan **yeni dal aç**: `ajan/2026-11-08`. Bu dala commit at; **push yapma, main'e birleştirme, PR açma.** Birleştirmeyi Claude denetimden sonra yapar.
3. `.claude/launch.json` çalışma kopyasında değişik görünüyor; ona dokunma, commit'e katma.
4. Yasaklar: yeni npm paketi yok; `git reset --hard`, `git clean`, force push, geçmişi yeniden yazma yok; `.env`, `vault/`, `data/`, `backups/`, `logs/`, `node_modules/` silinmez/taşınmaz; çalışan Mergen durdurulmaz/yeniden başlatılmaz.
5. Ortam: Windows + Git Bash. `node -e` ve heredoc ters eğik çizgiyi bozar → kaçışlı düzenlemeyi Edit aracıyla yap; JS düzenlemesinden sonra `node --check <dosya>`. `sed -i` CRLF dosyayı LF'ye çevirir → kullanma ya da satır sonunu geri koy (mevcut satır sonunu koru).
6. Her iş **ayrı commit**. Her commit'ten önce: tam `npm test` (geçmeli), `node scripts/secret-scan.js --staged` (0 bulgu). Commit mesajı Türkçe, kısa (`fix(hud): ...`, `test(attachments): ...`, `docs(guvenlik): ...`), sonunda:
   `Co-Authored-By: <senin model adın> <noreply@...>` satırı.

## A1 — 390 px'te tablo taşması

**Sorun:** Telefon genişliğinde (390 px) `apps/hud/creator.html`, `store.html`, `operator.html`, `safety.html`, `accounts.html` sayfalarında tablolar sayfayı yatay taşırıyor (sayfa yatay kayıyor).

**Yapılacak:** Yalnız bu beş HTML dosyasında, sayfanın kendi `<style>` bloğunda:
- Tercih: tabloyu kaydırma kabına al (`.tbl-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch;max-width:100%}`) — tablolar JS ile üretiliyorsa üretilen HTML'i kabla sarmak yerine CSS ile çöz: `@media (max-width:600px){ table{display:block;overflow-x:auto;max-width:100%} }` gibi. Erişilebilirlik için kaydırılabilir kaba `tabindex="0"` ve `role="region"` + `aria-label` eklenebiliyorsa ekle.
- Alternatif (yalnız kaydırma kötü görünürse): dar ekranda satır yığma (`td{display:block}` + `data-label`). Bu JS değişikliği gerektiriyorsa **yapma**, kaydırma kabında kal.
- Sayfanın genel kabı da taşıyorsa (`min-width`, sabit `width:...px`, uzun kesintisiz metin) `max-width:100%`, `overflow-wrap:anywhere` ile düzelt.

**Kurallar:**
- **Koyu tema birebir korunur.** Yeni sabit renk (`#...`, `rgb(...)`) yazma; renk gerekiyorsa mevcut `var(--...)` belirteçlerini kullan. Kontrol: `node scripts/hud-theme-tokens.js --check` temiz.
- Yalnız düzen (layout) değişir; masaüstü görünümü (>900 px) değişmemeli.
- Yeni metin eklersen (ör. `aria-label`) İngilizce kaynak + 12 dil gerekir; bundan kaçınmak için mevcut başlık metnini `aria-labelledby` ile bağla. Sonra `node scripts/i18n-coverage.js` → 0 eksik.
- Paylaşılan dosyalara (`hud-theme.css`, `hud-tabs.js`, `hud-vnext.js`, `index.html`) **dokunma**.

**Doğrulama:** HUD yerel olarak çalışıyorsa tarayıcıda 390×844 görünümde beş sayfayı aç; `document.documentElement.scrollWidth <= window.innerWidth` olmalı (sayfa yatay kaymaz; tablo kendi kabında kayabilir). Hem koyu hem açık temada bak. Çalışmıyorsa bunu raporda söyle (Claude tarayıcıda denetleyecek).

**Commit:** `fix(hud): 390 px'te tablo tasmasi (creator, store, operator, safety, accounts)`

## A2 — `tests/attachments.test.js` kararsızlığı

**Sorun:** Yük altında (tam `npm test` paralel koşarken) ara sıra düşüyor. Satır ~23: 64 MB'lık akış `A.save(...)` ile `ATTACH_TOO_LARGE` reddi alıyor, hemen ardından `fs.readdirSync(d).some(f => f.includes('buyuk')) === false` kontrol ediliyor. Ret promise'i, yarım yazılmış geçici dosya diskten silinmeden önce dönüyor (yarış).

**Yapılacak:**
1. `services/attachments.js`'teki `save` akışını oku. Asıl düzeltme orada olmalı: boyut aşılınca yazma akışı kapatılıp (`ws.destroy()` / `'close'` beklenip) geçici dosya `fs.promises.unlink` ile **silindikten sonra** reddedilsin. Kaynak akış da durdurulsun (`src.destroy()` / `unpipe`) — 64 MB'lık sonsuz `Readable` boşa dönmesin.
2. Davranış ve hata kodu (`ATTACH_TOO_LARGE`) aynı kalır; başka işlev değişmez. Güvenlik denetimleri (tür beyaz listesi, ad temizliği, yalnız ek klasörüne yazma) gevşetilmez.
3. Testi gerekirse yalnız sağlamlaştır (ör. kontrolü küçük bir bekleme yerine sonucu deterministik hâle getiren düzeltmeye dayandır). Testte `setTimeout` ile "biraz bekle" çözümü **kabul edilmez**.
4. Kararlılık kanıtı: `node --test tests/attachments.test.js` 20 kez arka arkaya + tam `npm test` 3 kez; hepsi geçmeli. Sonucu commit mesajına yaz.

**Dosyalar:** yalnız `tests/attachments.test.js` ve `services/attachments.js`.

**Commit:** `fix(attachments): buyuk dosya reddinde gecici dosya silinmeden donme yarisi`

## A3 — Git geçmişi sır taraması (salt-okunur rapor)

**Amaç:** Depo herkese açılmadan önce tüm git geçmişinde (bütün dallar, bütün commit'ler; yalnız çalışma kopyası değil) sızmış sır var mı?

**Yöntem (yeni paket kurmadan):**
- Mevcut kurallar: `services/core/secret-scanner.js` (kural listesi) ve `scripts/secret-scan.js`. Bu kuralları geçmişe uygulayan **geçici** bir betik yaz (oturumun geçici klasöründe; depoya commit etme ya da gerekiyorsa `scripts/secret-scan-history.js` olarak ekle ve gerekçesini `docs/IMPLEMENTATION-STATUS.md`'ye bir satırla yaz).
- Kaynak: `git log --all -p --no-color` (ya da `git rev-list --all` + `git show`) çıktısının eklenen satırları (`+`). Ayrıca silinmiş dosya adlarına bak: `git log --all --diff-filter=D --name-only` içinde `.env`, `*.pem`, `*.key`, `id_rsa`, `credentials*.json`, `token*.json`, `vault*`, `*.enc`, `*.sqlite`/`*.db` var mı.
- Ek kalıplar: `sk-`, `sk-or-`, `AIza`, `ghp_`, `github_pat_`, `xox[bp]-`, `AKIA`, `-----BEGIN .* PRIVATE KEY-----`, Telegram bot token biçimi (`\d{8,10}:[A-Za-z0-9_-]{35}`), `Bearer `, `password\s*[:=]`, `client_secret`, `refresh_token`.
- Test dosyalarındaki bilinçli sahte değerleri (ör. `sk-test...`, `FAKE`, `example`) "yanlış pozitif" olarak ayır; gerekçesiyle listele.

**Rapor:** `docs/GIT-GECMISI-SIR-TARAMASI-2026-11-08.md`
- Taranan dal ve commit sayısı, kullanılan kurallar, komutlar.
- Bulgu tablosu: kural · commit (kısa hash) · dosya:satır · **maskeli** önizleme (ilk 4 karakter + `…`) · gerçek/yanlış pozitif · öneri.
- **Değer asla tam yazılmaz** — rapora, terminale, commit mesajına.
- Sonuç: "temiz" ya da "gerçek bulgu var".

**Bulgu varsa:** geçmişi yeniden yazma (`filter-repo`, BFG, rebase, force push) **yapma**; anahtarı rotate etme. Raporda "kullanıcı kararı gerekli: (1) anahtar rotate, (2) geçmiş temizliği" diye işaretle ve dur. Bunlar kullanıcının kararıdır.

**Commit:** `docs(guvenlik): git gecmisi sir taramasi raporu` (rapor maskeli olduğu için commit'lenebilir; secret-scan --staged yine 0 olmalı).

## A4 — Site karakter görselleri: kusur düzeltme + bütünleşik yerleşim (kullanıcı kararı 2026-11-08)

Görselleri önceki turda sen ürettin; bu tur onları düzeltip siteye **bütünleşik** (Cindy sitesindeki gibi) yerleştiriyorsun. Önce `docs/KARAKTER-KONSEPT.md`, `docs/LANSMAN-TASARIM-PLANI.md` §2–§3 ve `docs/IS-PLANI-2026-11-06-AKSAM.md` §10'u oku.

### A4.1 Mevcut durum (Claude'un 2026-11-08 incelemesi)

Kaynaklar: `E:\MERGEN\mergen hero\` (v2 master'lar) ve `E:\MERGEN\mergen hero\v3\` (4 PNG). Sitedekiler: `site/assets/character/hero.webp`, `approval.webp`, `emblem.webp` (favicon), `og.png`. Pafta (sheet) siteye girmez, yalnız referanstır.

v3'te **hâlâ duran** kusurlar:
- **Hero (`mergen_v3_hero_p1.png`):** (1) Çeken elden aşağı doğru **iki kırmızı lazer çizgisi** göğsü ve gövdeyi çapraz kesiyor; (2) sol üstten saç topuzuna inen **ayrı bir kırmızı çizgi** var; (3) yayın **kirişi yok** — kiriş yayın üst ucundan çeken ele, oradan alt uca giden iki düz çizgi olmalı; (4) çeken el göğüs hizasında, **yanak/çene hizasında** olmalı; (5) sağdaki HUD çerçevesinde ve sol alttaki ızgarada anlamsız küçük sayılar ("0.225" vb.).
- **Amblem (`mergen_v3_emblem.png`):** (1) ok ucu (logo) **gövdeden büyük** ve göğsün/kolun önünde duruyor — yayın önünde ve orantılı olmalı; (2) gövdeyi çapraz kesen kırmızı ve mavi lazer çizgileri; (3) çeken el boşluğu tutuyor, kiriş ve ok yok; (4) yay neredeyse görünmüyor.
- **Pafta (sheet):** kiriş yüzü kesiyor, omuzda leke (yalnız referans; düzeltilmesi iyi olur, siteye girmez).
- Approval (P4) önceki denetimde temiz bulundu; yine de aynı kurallarla kontrol et.

### A4.2 Görselleri düzelt

- Çıktı: **yeni klasör** `E:\MERGEN\mergen hero\v4\` (`mergen_v4_hero_p1.png`, `mergen_v4_emblem.png`, `mergen_v4_approval_p4.png`, isteğe bağlı `mergen_v4_sheet.png`). v2/v3 dosyaları ve `eski-konseptler\` **silinmez, üzerine yazılmaz**.
- Doğru okçu anatomisi (her pozda): kiriş = yayın üst ucundan çeken ele (yanak/çene hizası) **bir düz çizgi** + çeken elden alt uca **bir düz çizgi**. Kiriş yüzün ve göğsün **önünden geçmez**. Ok şaftı çeken elden ok ucuna **tek düz çizgi**, yayı tutan elin üstünden geçer. Bunların dışında hiçbir lazer/ışın çizgisi gövdeyi, yüzü, saçı kesmez.
- Amblem: kare, merkezde göğüs-yukarısı büst; yay ve ok kadrajda tam görünür; ok ucu (Mergen logosu: camgöbeği kanatlar, kırmızı sivri uç) yayın önünde, baş boyutunun yarısını geçmez. 32 px'e küçültüldüğünde de okunur siluet olmalı.
- Hiçbir görselde yazı, sayı, harf, filigran, "NIXY" etiketi yok. HUD çerçeveleri yazısız kalabilir.
- **Bütünleşik yerleşim için** (A4.3): her görselin arka planı düz, koyu ve kenarlara doğru boşalan olsun (site zemini `#05070b`–`#0b0e14` aralığı; köşelerde ızgara/çerçeve yoğunluğu az). Karakterin çevresinde, özellikle sol kenarda (metin tarafı) **boş nefes alanı** bırak. Mümkünse ayrıca hero için **saydam arka planlı** (PNG alfa) bir sürüm üret: `mergen_v4_hero_p1_cutout.png`.
- **Değişmeyecekler:** yüz, saç ve kırmızı saç bağı, koçboynuzu göğüs amblemi, omuzlarda sonsuzluk düğümü, camgöbeği yaka bordürü, kaftan kesimi, renk kodları (`#ff3056`, `#780a1e`, `#28d9ec`, `#0b0e14`), logo biçimli ok ucu, Nixy'nin kapsül biçimi, gözleri, ağzı, dijital kuyruğu. Dört görselde aynı karakter.
- **Yasaklar:** kan, savaş, hayvan avı, yazı, filigran, gerçek bir kişiye benzerlik.
- **Araç yoksa:** görsel üretme/düzenleme aracın yoksa ya da sonuç kurallara uymuyorsa uydurma, eldeki görseli "düzelttim" diye sunma. O görsel için dur, raporda söyle; site işinde (A4.3) v3'ün temiz olanını (approval) kullan, kusurlu hero yerine geçici olarak mevcut SVG kahraman çizimini bırak.
- Kendi kontrolün: v4 ile v3'ü yan yana aç; madde madde (kiriş, şaft, çapraz çizgi, el, yazı, orantı, karakter tutarlılığı) "var/yok" listesi çıkar ve rapora koy.

### A4.3 Bütünleşik yerleşim (Cindy tarzı)

Kullanıcının istediği: karakter **küçük resim / çerçeveli kart gibi değil**, sayfanın parçası gibi görünsün. Yani:
- Hero'da karakter **büyük** ve sayfa zeminiyle **kaynaşır**: çerçeve, kenarlık, gölge kutusu, `panel cut` sınıfı, köşe yazıları, alt yazı kutusu yok. Görselin kenarları CSS maskesiyle zemine erir: ör. `mask-image: linear-gradient(to left, #000 60%, transparent), linear-gradient(to top, transparent, #000 18%)` + `mask-composite: intersect` (`-webkit-` önekleriyle). Saydam kesim (cutout) üretildiyse onu kullan; kenar erimesi yine hafifçe kalsın.
- Hero düzeni: metin solda, karakter sağda **metin sütununun arkasına taşabilir** (görsel sütunu viewport kenarına kadar uzanır, `margin-right: calc(50% - 50vw)` benzeri tam taşma; yatay kaydırma **oluşmamalı** → kapsayıcıda `overflow-x: clip`). Metin okunurluğu için metnin arkasına zemin renginden saydama koyu bir gradyan; kontrast WCAG AA (4.5:1) korunur.
- Karakterin arkasında kırmızı/camgöbeği **yumuşak ışıma** (radial-gradient) ve sitenin mevcut tarama çizgileri karakterin üstünden de geçsin — görsel ayrı bir resim gibi durmasın.
- "How it works" bölümündeki approval görseli de aynı yaklaşım: çerçeveli kart değil, bölüm zeminine eriyen, onay kartı mock'larının **arkasına/yanına** taşan figür. Alt yazı (`figcaption`) görsel dışına, sade metin olarak; istersen kaldır ama `alt` kalır.
- Hareket: hafif paralaks ya da süzülme (Nixy) olabilir; yalnız CSS, `prefers-reduced-motion: reduce` iken tamamen kapalı. Dış betik, çerez, dış font ekleme.
- **Mobil (390 px):** karakter metnin **üstünde ya da altında** tam genişlik, kenarları yine eriyen; yüz ve Nixy kırpılmaz (`object-position` ile ayarla); sayfa yatay kaymaz (`scrollWidth <= innerWidth`).
- Mevcut site kurallarını bozma: renk ana vurgu Mergen kırmızısı, camgöbeği ikincil; `// 01` numaralı bölümler, ◆ şerit, slogan "Asks. Acts. Proves." aynen kalır. Bölüm metinlerini değiştirme.

### A4.4 Dosyalar, boyut, test

- Dokunabileceğin dosyalar: `site/index.html`, `site/assets/character/*`, `tests/site.test.js` (yalnız gerekirse; kurallar gevşetilmez). `site/security.html`'e dokunma. HUD dosyalarına dokunma.
- Webp üretimi v4'ten: hero ≤ 220 KB (1600 px genişlik; cutout kullanılırsa webp alfa), approval ≤ 160 KB (1200 px), emblem ≤ 80 KB (512 px kare) + favicon için küçük boyut, `og.png` ≤ 300 KB (1200×630, karakter + slogan alanı; slogan metni görsele **yazılmaz**, gerekirse HTML'de kalır). Toplam `site/assets` ≤ 1 MB. Dönüştürme için kurulu araç yoksa (ImageMagick/cwebp/Pillow) **yeni paket kurma**; Python'da Pillow kuruluysa onu kullan, yoksa raporda söyle.
- `img` etiketlerinde `width`/`height` gerçek boyutla eşleşsin (kayma olmasın), hero hariç `loading="lazy"`, `alt` İngilizce ve açıklayıcı.
- Lisans notu (AI ile üretildi) yerinde kalır.
- Doğrulama: `node --test tests/site.test.js` ve tam `npm test` geçer; `site/index.html`'i tarayıcıda **1440 px ve 390 px** aç, iki ekran görüntüsü al (`docs/` altına koyma; raporda yolunu ver ya da kullanıcıya gönder); `prefers-reduced-motion` ile bir kez bak.

**Commit'ler (iki ayrı):** `feat(site): v4 karakter gorselleri (kiris/ok duzeltmesi)` ve `feat(site): karakterin butunlesik yerlesimi (hero + onay bolumu, mobil)`.

## Bitince

Kullanıcıya kısa bir özet ver:
- Dal adı ve bütün commit'lerin kısa hash'leri.
- Her iş için: ne değişti, nasıl doğrulandı (test sayıları), açık kalan.
- A3 sonucu (temiz / bulgu sayısı; değer yazmadan).
- Dokunduğun dosyaların tam listesi (`git diff --stat mergen/code-20261015-020111..ajan/2026-11-08`).

Claude ardından denetler: tam `npm test`, `node scripts/i18n-coverage.js`, `node scripts/hud-theme-tokens.js --check`, tarayıcıda 390 px ve en/tr.
