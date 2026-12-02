# Nixy çentik uygulama planı (2026-10-16)

> Durum: **taslak onaylandı** (kullanıcı, 2026-10-16: "Onaylıyorum, yapıştır gelsin"). Taslak: `docs/mockups/companion-notch.html` (v3 + onayda kuyruk dikilir, commit `b48257f`).
> Kararlar: `docs/SESSION-HANDOFF.md` §1 son üç madde ("Ekran yardımcısı çentik", "Çentik ek kararları", "Nixy ve hızlı eylemler").
> Bu oturum 5 saatlik kotanın %81'inde durdu; uygulama yeni oturumda bu plana göre yapılır.

## 1. Kapsam

Değişen: `sidecars/companion.py` (Tkinter, yeni bağımlılık yok), `config/companion-i18n.json` (12 dil), gerekirse `services/hud/routes-companion.js` (yalnız okuma ucu gerekirse). Testler: `tests/companion.test.js`, `tests/ui-session-visible.test.js` (kaynak metni sabitler; bilinçli değişiklikle güncellenir), `media.test.js` ve `outputs.test.js` içindeki yardımcı başvuruları.
Değişmeyen: uçlar, onay ve politika yolu (her istek yine `/command`), kill switch, K1 oturum kuralları ve Esc×3 (yalnız gösterge yeri değişir), kısayollar (F "imleç kipi" kalkar), ses ve toplantı kaydı, gizli değer maskesi.

## 2. Pencereler

- **Çentik:** tek kenarsız, en üstte duran pencere. Genişlik 440 px; yükseklik içeriğe göre (boşta ~140, ızgara ~290, onay ~205, not ~230, hatırlatıcı ~240). İmlecin bulunduğu ekranın üst ortasında açılır (`MonitorFromPoint` + `GetMonitorInfoW`, ctypes). Kapalıyken `withdraw` (tamamen gizli, tıklamalar geçer). Açılma ve kapanmada kısa kayma animasyonu (y: -h → 0, ~250 ms; "hareketi azalt" sistem ayarında yok).
- **Ada:** ayrı küçük pencere, 260×32, üst ortada. Yalnız K1 serbest çalışma oturumu (`sess["app"]`) ya da bekleyen onay (`st["pending"]`) varken görünür; tam ekranda da. Üzerine gelince ya da tıklayınca çentik açılır (oturumda süre + Esc×3 notu, onayda onay kartı); imleç ayrılınca ~0,9 sn sonra adaya döner.
- **Kalkanlar:** köşe orb'u, imleç kipi (`follow`, `heads`, kafa görselleri), sürükleme, ayrı balon / giriş / menü pencereleri. Balon içerikleri (yanıt, makbuz, sabah, siz yokken, hatırlatıcı) çentiğin içinde gösterilir; çentik kapalıysa kısa süre açılır.
- **Sağ tık menüsü** kalır (Nixy'nin üstünde): HUD'u aç, Onaylar, kısayol listesi, yardımcıyı kapat.

## 3. Açılma kuralları (pump içinde, 40 ms)

- İmleç ekranın üst kenarında (y ≤ üst + 2) ve ortadaki ±150 px bandında **250 ms** durursa açılır. Öndeki pencere tarayıcıysa bekleme **600 ms** (sekme çubuğuna çarpma). İmleç çentikten çıkınca **1 sn** sonra kapanır; giriş kutusu odaktaysa, onay kartı ya da form açıksa kapanmaz.
- **Tam ekran:** öndeki pencerenin dikdörtgeni o ekranın tamamını kaplıyorsa üst kenarla açılmaz; ada (onay/K1) ve kısayol çalışır.
- **HUD ekranı:** öndeki pencere HUD ise (başlıkta "Mergen OS") o ekranda hiç açılmaz, ada da gösterilmez (HUD aynı bilgiyi gösterir). Diğer ekranlarda normal.
- Kısayol Ctrl+Alt+Space her zaman açar (HUD ekranı hariç).

## 4. Nixy (Canvas çizimi)

- Biçim: yatay kapsül yüz (yuvarlak köşeli dikdörtgen, çokgenle; döndürülebilsin diye oval yerine nokta listesi), iki göz (çokgen elips), kızıl ağız izi, sağda minik kuyruk. Dolgu yüzey rengi, kenar kızıl; renkler belirteç değerleri (koyu tema; açık tema HUD dilinden değil Windows açık/koyu ayarından seçilebilir — ilk sürümde koyu).
- **Saf geometri fonksiyonu** `nixy_frame(mood, t, look)` → çizilecek şekil listesi; böylece `--selftest` ve Node testleri olmadan Python içinde denetlenebilir.
- Tepkiler (golden retriever): boşta nefes + göz kırpma + yavaş kuyruk; dinlerken baş −14° eğik (yeşil göz); çalışırken koklar gibi sallanır (kehribar göz); bitince zıplar, gülen göz, dil, hızlı kuyruk; **onayda dikilir, kaşlar kalkar, kuyruk dik kalkar ve titrer** (kızıl göz); serbest çalışmada kehribar göz ve kenar; sessiz saatte uyur (kapalı göz, "z"); reddedilince çöker, kuyruk düşer (soluk göz). Gözler imleci izler (en çok ±1,6 px).
- Mevcut durum adları eşlenir: `idle→idle`, `listening→listen`, `working→work`, `alert→alert`, `dictating→listen`; yeni: `happy` (iş bitti, kaydedildi), `sad` (reddedildi), `sleep` (sessiz saat), `session` (K1).

## 5. İçerik

- **Plaka:** Nixy (sol) + "Nixy" ve durum cümlesi + sağ üstte HUD'u aç, sessize al, kapat.
- **Sohbet kutusu:** Entry + sağda bas-konuş, hızlı eylemler düğmesi (dosya ekleme ilk sürümde yok). Yazınca simgeler gizlenir, "Gönder" görünür (Taby). Enter gönderir (`ask`).
- **Hızlı eylemler ızgarası** (4×2, sabitlenenler kehribar kenarlı): Not al, Hatırlatıcı, Yapılacak, Güne başla, Özetle (seçili metin `a_sum`), Çevir (`a_tr`), Ekranıma bak (`look`), Dikte (`toggle_record("dictate")`). "Tümü" ikinci sayfa: Toplantı kaydı, Dosya bul (kutuya "Dosya bul: " yazar), Onaylar (HUD onayları), Yanıt yaz (`a_reply`).
- **Mini formlar:** Not al (çok satırlı metin + Kaydet → `/command` "Not al: …"); Hatırlatıcı (metin + "1 saat sonra / Bu akşam 20:00 / Yarın 09:00" seçenekleri + Kur → "… hatırlat: …"); Yapılacak (metin + Ekle). Günlük araçlar (`services/operator/daily-tools.js`) bu cümleleri zaten anlıyor mu, uygulamada doğrula; anlamıyorsa mevcut yerel uç varsa onu kullan, yoksa yalnız `/command`.
- **Onay kartı:** mevcut `approval_card` ve iki adımlı onay aynen; fare ayrılınca kapanmaz.

## 6. Dil

Yeni metinler `config/companion-i18n.json` içine 12 dilde (yeni anahtarlar sona): plaka cümleleri, kutu yer tutucusu, sekiz + dört hızlı eylem, form başlıkları ve düğmeleri, zaman seçenekleri, ada metinleri ("1 onay bekliyor", "{app} · serbest çalışma"), kaydedildi bildirimi.

## 6b. Tasarım dili (kullanıcı kararı, 2026-10-16: "çentik ana HUD'dan kopmasın")

- Çentik HUD ile aynı görünür: renkler **HUD belirteçlerinden** okunur (`apps/hud/assets/hud-theme.css` koyu tema değerleri; `companion.py` içinde tek bir `HUD` sözlüğü, elle yeni renk yazılmaz), yazı tipi HUD'unki (Inter yoksa Segoe UI).
- **Kutular yuvarlak köşeli:** düz Tk düğmeleri yerine Canvas üzerinde yuvarlak dikdörtgen (`_rrect`) zemin + yazı; üzerine gelince zemin değişir (HUD satır/hover tonları). Sohbet kutusu, ızgara hücreleri, formlar, radyo seçenekleri ve onay kartı aynı yarıçapla (taslaktaki gibi ~10 px; çentik dış köşesi ~26 px).
- Kehribar kenar (sabitlenenler), kızıl vurgu (onay), camgöbeği (odak) HUD'daki anlamlarıyla.
- Uygulama: adım 4'ten önce **adım 3b** olarak yapılır (adım 3'ün düz düğmeleri değiştirilir); ölçüt taslak `docs/mockups/companion-notch.html`.

## 7. Sıra ve doğrulama

1. ~~`nixy_frame` + Canvas çizimi + mimikler (`--selftest` her mimiği kurar, şekil sayısını yazar).~~ **BİTTİ** (`63db8dd`).
2. ~~Çentik penceresi, açılma/kapanma kuralları, çoklu ekran, tam ekran ve HUD algısı.~~ **BİTTİ** (`16e35a6`). Ek (kullanıcı isteği): üst bant beklemesi uygulamaya göre — masaüstü 250, tarayıcı 600, oyun 1200 ms.
3. ~~Sohbet kutusu, hızlı eylemler, formlar; balonların çentiğe taşınması.~~ **BİTTİ** (`b5fc80d`).
3b. ~~Tasarım dili (§6b): HUD belirteçleri, yuvarlak köşeli kutular.~~ **BİTTİ** (canlı gözle bakılmadı; onay kartı adım 4'te aynı dille).
4. ~~Ada (K1 ve onay), Esc×3 ve makbuz yeni yerinde.~~ **BİTTİ** (onay kartı ve oturum paneli çentikte yalnız kart olarak; ayrı onay penceresi ve orb üstündeki kehribar halka kalktı; canlı gözle bakılmadı).
5. ~~Orb, imleç kipi, sürükleme ve ayrı pencerelerin kaldırılması; F kısayolu kalkar.~~ **BİTTİ** (seçili metin menüsü çentikte `show_sel`; kullanıcının istediği işin yanıtı HUD ekranında da çentikte görünür).
6. ~~i18n (12 dil), testlerin bilinçli güncellenmesi, tam paket (`NODE_DISABLE_COLORS=1 timeout 540 npm test`), `--selftest` (PYTHONIOENCODING=utf-8).~~ **BİTTİ** (çentik metinleri `nx_*` anahtarlarında; 857/857).
7. ~~Eksik kalanlar (kullanıcı isteği 2026-10-16): plakanın sağ üstünde HUD'u aç / sessize al / kapat; sessiz saatte uyku; formdan sonra "Kaydedildi"; ekran ölçeklemesi.~~ **BİTTİ** (858/858). **Plan tamamlandı**; canlıda denenmedi. Kalan bilinçli sınır: açık tema yok (§4 "ilk sürümde koyu"); ekranlar farklı ölçekteyse Windows çentiği ana ekranın ölçeğinden büyütür (biraz bulanık olabilir).
Her adım ayrı commit. Canlı deneme yeniden başlatma ister: kullanıcıya `docs/YASIN-ACTIONS.md` üzerinden.
