# Lansman tasarım planı — sesli kurulum, site, karakter (2026-11-06, PLAN; uygulanmadı)

Kullanıcı isteği (2026-11-06): "kurulumda kullanıcıyı tanıma ve temel ayarlar sesle, 12 dilde; site ana rengi HUD'daki gibi Mergen kırmızısı, Cindy benzeri ama Mergen'e özgü cyberpunk; mitolojik bilge okçu Mergen'i canlandıran çizim karakter nasıl olur? Henüz bir şey yapma, fikrini söyle ve planla." Bu belge yalnız plandır; kullanıcı onayı olmadan uygulanmaz.

## 1. Sesle kurulum (12 dil: en, tr, es, fr, de, it, pt, ru, ar, ja, ko, zh-CN)

Bugün: `apps/hud/welcome.html` yalnız İngilizce, tıklamalı; ses yalnız ses önizlemesinde. `services/onboarding.js` profili hafızaya ve ayarlara yazar.

Kısıtlar ve kararlar (öneri):
- **Model anahtarı yokken anlama modelsiz olmalı:** her dil için evet/hayır/seçenek sözlüğü, sayı/saat ayrıştırıcı, "benim adım…" kalıpları (rehberli eşliğin modelsiz "tamam/geri/tekrar" deseni genişletilir, `services/operator/guides.js`).
- **API anahtarı sesle söylenmez** (gizli değer konuşmaya, kayda ve STT'ye girer): tek elle adım yapıştırmadır; sesli rehber sayfayı açar ve anlatır.
- **STT/TTS yerel:** tarayıcı konuşma tanıması sesi buluta gönderir (yerel öncelik ilkesine aykırı) → kullanılmaz. STT: tek çok dilli küçük Whisper (faster-whisper, Hızlı Araçlar'da var); TTS: Supertonic + Kokoro — 12 dilin TTS kapsamı ölçülecek, sesi olmayan dilde yazı + sesli yanıt alma. Kurucuda "ses paketi" sesli kurulum isteyene varsayılan "evet".
- **Sormamak:** dil (Windows ayarı), saat dilimi/şehir (bölge), ad (Windows hesabı; yalnız onayla kaydedilir), varsayılan çalışma saatleri ve klasörler → kullanıcı yalnız onaylar ya da değiştirir.
- Her adımda geri okuma: "anladığım şu, doğru mu?". Büyük düğmeler kalır; ekran okuyucuyla denenir.

Sıra: (1) welcome.html 12 dil, (2) otomatik algılama, (3) modelsiz çok dilli ayrıştırıcı + testleri, (4) sesli akış, (5) ekran okuyucu ve canlı deneme (kullanıcı).

## 2. Site yeniden tasarımı (Cindy esintili, Mergen'e özgü)

- **Renk:** ana vurgu Mergen kırmızısı (HUD koyu tema `#ff3056`, derin ton `#780a1e`); camgöbeği yalnız ikincil "sistem/veri" ayrıntısı. (Mevcut iskelet camgöbeği; düzeltilecek.)
- **Cindy'den alınacak iskelet** (SESSION-HANDOFF §7 Cindy notu): `// 01` numaralı bölümler, `MERGEN OS ◆ ASKS_FIRST` durum etiketleri, ◆ ayraçlı kayan şerit, durum etiketli bağlantı kartları (CONNECTED / BETA / PLANNED — yalnız gerçek durum), akış şeması (Niyet → Plan → **Onay** → Eylem → Kanıt → Geri al), 6 maddelik doğrulanabilir Trust (her madde koda/belgeye bağlı), "telefondan / sohbetten / zamanlı" bölümü, fiyat yerine Topluluk (AGPL) / Ticari lisans, SSS, kapanış çağrısı.
- **Cyberpunk:** tarama çizgileri, hafif glitch, neon kırmızı kenar, pah kırık paneller; `prefers-reduced-motion`'a uyar; çerezsiz, dış betiksiz kalır.
- **Slogan (kullanıcı kararı 2026-11-06):** "Asks. Acts. Proves."

## 3. Mitolojik okçu karakter (Mergen) — V2 HERO P1 İLE KESİNLEŞTİ

Karar (2026-11-06): **evet**, **V2 Hero P1** konseptindeki tüm detaylarla kilitlendi (`docs/KARAKTER-KONSEPT.md` ve `site/index.html` güncellendi):
- **Mergen:** Karizmatik, keskin hatlı modern anime tarzı; neon kırmızı bağla arkadan toplanmış siyah saçlar; yüksek yakalı koyu taktiksel bozkır kaftanı/zırhı; göğüste `#ff3056` koçboynuzu amblemi, omuzlarda Altay sonsuzluk düğümü, yakada/kuşakta `#28d9ec` camgöbeği geometrik meandr işlemeleri ve kollarda siber-devre ışık izleri.
- **Ok ve Yay:** Koyu kompozit bozkır yayı (cyan sırt, kırmızı iç kenar), `#ff3056` neon lazer kiriş ve doğrudan **Mergen OS logosu** biçimindeki ok ucu (kanatları `#28d9ec` camgöbeği, sivri ucu `#ff3056` neon kırmızı parlayan delta/imleç ok ucu).
- **Nixy (Omuzda Süzülen Dijital Köpek Ruhu):** Fiziksel bir köpek gövdesi veya bacak yok. Her pozda koyu renkli (`#0b0e14` mat obsidiyen), Mergen'in omuz hizasında havada süzülen yatay kapsül form (kırmızı yan halka, parlak camgöbeği-yeşil gözler, küçük kırmızı ağız çizgisi) ve arkasında dalgalanan **holografik/dijital enerji kuyruğu** (`#28d9ec` + `#ff3056`).

## Önerilen sıra ve bekleyen kararlar

1. Sesli 12 dilli kurulum (ürün işi; beta ve erişilebilirlik iddiası buna bağlı) → 2. karakter kararı + konsept → 3. site yeniden tasarımı (kırmızı + iskelet + karakter) → 4. "ilk 10 dakika" demo videosu (sesli kurulumu gösterir).

Kullanıcıdan beklenen: karakter evet/hayır, Nixy'nin yeri, slogan seçimi. Bunlar gelmeden 2–3 uygulanmaz.
