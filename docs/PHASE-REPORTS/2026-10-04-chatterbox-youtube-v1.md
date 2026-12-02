# MERGEN OS — FEATURE STATUS REPORT · Chatterbox Experimental Local Voice + YouTube Distribution v1 (kısmi teslim)

> Değişmez (immutable) rapor. Sonradan düzeltme gerekirse dosyanın sonuna tarihli "Correction" bölümü eklenir.
> **Gerçek OAuth bağlantısı, video yüklemesi veya herkese açık yayın YAPILMADI.** Video render hattı bu sese bağlanmadı; video adayları ertelenmeye devam ediyor.

## Report header
- **Timestamp:** 2026-10-04 15:25
- **Phase:** Chatterbox experimental local voice + YouTube Distribution v1 — kurulum, yerel ses politikası ve çalışma zamanı, YouTube sözleşmesi ve bağlantı rehberi, Video Launch HUD; **video hattı bağlantısı ve onay kapılı OAuth/yayın yürütmesi yapılmadı**
- **Commit hashes:** `9266f6b` kod + testler · belge commit'i = bu raporu içeren commit
- **Baseline and final system state:** önce Mergen PID 23528 (13:45:11) · test modu PID 10820 (15:17:33, kapatıldı) · sonra **PID 21880** (15:18:04 normal açılış), portlar 3000/3100, 8012; Kokoro ses sunucusu 8769 (PID 10504) yeniden başlatılmadı; Chatterbox çalışma zamanı **durdurulmuş** (yalnız kullanıcı başlatınca çalışır)
- **Kill switch:** false → false (değiştirilmedi)
- **Trader:** paper / enabled → aynı; ayar hash'i `f73b35f09ede`, portföy hash'i `08a121722d3a`, emir 13 → 13
- **Scheduler/workflow state:** 82 satır / 18 etkin; tanım, `next_run`, `last_run` hash'leri aynı; gecikmiş 0; yeni workflow/schedule yok
- **External action count:** 0 (resmi kaynaklardan model ve paket indirmesi dışında dış eylem yok; bkz. "Network use")

## Scope delivered versus requested
| İstenen | Durum |
|---|---|
| Chatterbox izole kurulum, sabit kaynaklar, safetensors, manifest | **yapıldı** |
| Yerel çalışma zamanı (127.0.0.1, belirteç, eşzamanlılık 1, kontrollü başlat/durdur) | **yapıldı** |
| Ses politikası (5 izinli bağlam, engelli bağlamlar, 12 dil) | **yapıldı** |
| Açık HUD önizlemesi | **yapıldı** (`/video-launch` → Voice test) |
| Açık asistan sesli yanıtı | politika ve uç hazır; ana HUD yanıt düğmesine **bağlanmadı** |
| Onaylı video seslendirme / yerel render | politika hazır; render hattına **bağlanmadı** |
| Trend Radar → onaylı video işi | **yapılmadı**; erteleme davranışı aynı |
| YouTube bağlantı rehberi | **yapıldı** |
| YouTube sözleşmesi (bağlantı durumu, yükleme doğrulaması, onay bağlama, ayrı yayın onayı, kanıt) | **yapıldı** (saf modül + testler) |
| Onay kapılı, asgari kapsamlı OAuth başlatma | sözleşmede var; HUD ucu **yok** |
| Özel/liste dışı yükleme | mevcut araç sıkılaştırıldı; onaylı yerel seslendirme kaydı olmadan **yüklenemez** |
| Herkese açık yayın | araç reddeder; yürütme yolu **yok** |
| Video Launch HUD | **yapıldı** |
| Resmi yeniden başlatma + doğrulama | **yapıldı** |

Kısmi teslim nedeni: video hattının (storyboard, render, Python seslendirme, iş onayı) güvenle yeniden bağlanması ayrı ve geniş bir değişikliktir; yarım bağlanmış bir hat bırakmak yerine mevcut erteleme davranışı korundu.

## Chatterbox install proof
- Kaynaklar: kod `5de7a54a…`, v3 yayını `65b18437…`, model revizyonu `5bb1f6ee…`, PerTh `ff1c8ac5…` (kurulumda sabitlendi).
- Model: 6 dosya, yalnız safetensors + 2 JSON; üç ağırlık dosyası kaynak SHA-256 özetleriyle eşleşti. `conds.pt` kullanıcı kararıyla bir kez `weights_only=True` ile okunup safetensors'a çevrildi ve silindi.
- Ortam: Python 3.11.16, repo dışında izole sanal ortam (112 paket, kilit listesi kaydedildi); mevcut studio/Kokoro ortamı ve ürün bağımlılıkları değişmedi.
- Ayrıntı: `docs/CHATTERBOX-INSTALL-MANIFEST.md`.

## Experimental-local limitations and license warnings
- Yerleşik sesin kökeni ve rızası resmi kaynaklarda belgelenmemiş.
- Geçişli bağımlılık lisansları incelenmedi (`pykakasi` GPL-3.0-or-later).
- Her çıktı duyulamayan bir filigran taşır; kapatılmadı, kaldırılmadı.
- Yalnız bu kurulumda yerel kullanım; ürün paketi, marketplace veya barındırılan servis sağlayıcısı değildir.
- CPU'da gerçek zamandan yaklaşık 10–18 kat yavaş; çalışırken birkaç GB RAM kullanır.
- Çince sözcük bölütleme modeli kurulu değil.
- Konuşma kalitesi hiçbir dinleyici tarafından değerlendirilmedi.

## Policy matrix (`chatterbox-local-policy/1`)
| Bağlam | Karar |
|---|---|
| `explicit_user_hud_preview`, `assistant_explicit_voice_reply` | izinli (açık niyet + oturum) |
| `approved_video_canary`, `approved_video_render`, `approved_local_publish_preparation` | izinli (video iş kimliği + onay kimliği) |
| `workflow`, `schedule`, `background`, `automatic_reply`, `batch`, `email`, `dm`, `message_attachment`, `connector`, `social_post` | engelli |
| bilinmeyen | engelli |
Ortak koşullar: manifest doğrulanmış · çalışma zamanı sağlıklı · dil izin listesinde · kill switch kapalı · klonlama yok · yedek yok. Mevcut `voice-policy/2` değişmedi.

## Locale smoke matrix
12 / 12 dil (en, tr, ar, es, de, fr, pt, it, ru, ja, ko, zh): her biri için tek kısa sabit cümle sentezlendi; 24 kHz mono; engellenen ağ denemesi 0. Süreler: `docs/CHATTERBOX-INSTALL-MANIFEST.md` §5.
**Teknik çalışırlık testidir; kalite değerlendirmesi değildir.** Çalışma zamanı testi: belirteç zorunluluğu (401), klonlama ve engelli bağlam reddi (422), iptal, yalnız 127.0.0.1, durdurma sonrası süreç yok.

## Video canary and local render readiness
- **Hazır değil.** Politika bağlamları tanımlı; ancak `studio.py` seslendirme yolu, `Studio.render` kapısı ve içerik ön kontrolünün seslendirme yeteneği sorgusu bu sese bağlanmadı.
- Canlı `/api/content-preflight/status`: video `deferred / CONTENT_NARRATION_PROVIDER_REQUIRED` (değişmedi). Storyboard, render, TTS, export, publish: 0.
- Bağlandığında da üretim için maliyet bütçesi tanımı gerekir (bugün `uncertain`).

## YouTube wizard and OAuth contract
- Rehber: tek kanal (Mergen OS, İngilizce), handle adayları, bio, banner/avatar brief, içerik sütunları, 7 adım, asgari kapsam `youtube.upload`, yerel geri dönüş adresi, kasa saklama notu, politika kontrol listesi, bağlantıyı kesme adımları.
- Bağlantı durumu canlıda: **`not_connected`** (OAuth istemcisi kasada tanımlı; Mergen OS yuvası için bağlantı yok; kanal kimliği çözülmedi).
- Asgari kapsamla kanal kimliği okunamaz, gizlilik değiştirilemez, video silinemez; bu adımlar kullanıcıya kalır (`docs/YOUTUBE-CONNECTION-WIZARD.md` §4).
- Mevcut eski OAuth yolu (daha geniş kapsam) değiştirilmedi ve kullanılmadı.

## Approval-gated upload and publish flow
- Sözleşme: çözülmüş yük + özet ile onay bağlama; değişen alan yeni onay ister; herkese açık yayın ayrı onay + ilk seferde teyit; kill switch; otomatik yeniden deneme yok; yükleme sonrası kanıt.
- Uygulanan: `youtube_publish` varsayılanı `private` oldu (önceki `public`); `public` reddedilir; onaylı yerel seslendirme kaydı olmayan içerik reddedilir. Eski 20 "ready" video yüklenemez.
- Açık işler: `docs/YOUTUBE-UPLOAD-PUBLISH-CONTRACT.md` §6.

## HUD and browser validation
- `/video-launch`: yerel ses durumu ve başlat/durdur, ses denemesi, video ve YouTube durumu, Trend Radar, gelir özeti, bağlantı rehberi. TikTok/Instagram/X, otomatik yayın, yükleme, bağlantı veya hesap kontrolü yok.
- Açılış yalnız GET (`/api/video-launch/status`, `/api/content-preflight/status`, `/api/revenue-launch/status`). POST yalnız kullanıcı tıklamasında ve yalnız yerel ses uçlarına; iki POST da yalnız bilgisayardaki HUD'den.
- Canlı HUD (tıklama yok): en/tr/ar × 375/720/1280/1440 = 12 yükleme; yatay taşma yok, Arapçada RTL, GET dışı istek 0, dış adres 0, konsol hatası 0; "Speak" düğmesi devre dışı (çalışma zamanı durdurulmuş).

## Network use (bu görev)
- İndirme: model deposu (sabit revizyon), paket dizini ve iki kaynak deposu (sabit commit'ler). Başka kaynak yok.
- Çıkarım sırasında dış ağ: 0 (süreç içi engel sayacı 0).
- YouTube/Google'a istek: 0. Bulut TTS: 0.

## Backup and restart proof
- Yedek: `backups/manual/2026-10-04-1441-pre-chatterbox-youtube-v1`; boyut + SHA-256 eşleşti; `integrity_check` ok; 79 tablo. Yol kapısı: 7/7 geçersiz yol reddedildi.
- Kapatma: süreç zinciri doğrulandı, Ctrl+C, portlar kapandı, node süreci 0.
- Test modu (PID 10820, yalnız GET): yeni sayfa ve uçlar 200; çalışma zamanı `stopped`; durum farkı yok; ses süreci başlamadı.
- Normal mod: PID 21880; `/video-launch`, `/voice-packs`, `/launch` ve ilgili uçlar 200.

## Stability observation (normal mod, 90 sn, 10 sn aralık)
- Pencere 15:18:17 → 15:19:47, 10 ölçüm, fark: **yok** (onay 58, proof 310, denetim 2043, komut 1515, mesaj 2773, emir 13, içerik 56, trend 420, LLM 8, tablo 79).
- Baseline (14:41) → canlı doğrulama sonrası tam durum karşılaştırması: fark yok.
- Kullanıcı başlatmadan sentez yok: Chatterbox süreci 0, 8770 dinleyicisi 0. Bulut/Edge-TTS çağrısı yok.

## ACTIVE — Production Ready
| Feature | State |
|---|---|
| Kokoro açık İngilizce HUD önizlemesi, Edge-TTS kapalı | Değişmedi |
| İçerik ön kontrolü, Trend Radar erteleme | Değişmedi |
| `youtube_publish` sıkılaştırması | Canlı |

## ACTIVE — Sandbox / Local Only
| Feature | State |
|---|---|
| Chatterbox yerel ses (`experimental_local_only`) | Canlı; yalnız kullanıcı başlatınca; yalnız açık HUD ses denemesi bağlı |
| Video Launch HUD, YouTube bağlantı rehberi | Canlı; salt-okunur rehber |
| YouTube sözleşmesi | Saf modül; yürütmeye kısmen bağlı |

## IN PROGRESS
| Feature | Remaining |
|---|---|
| Video hattının Chatterbox'a bağlanması | `studio.py` seslendirme yolu, `Studio.render` kapısı, ön kontrol yeteneği, iş onayı, kalite kontrolleri, canary sınırı |
| YouTube yürütme | asgari kapsamlı onay kapılı OAuth ucu, onay özetinin araca bağlanması, ayrı yayın onayı, kanıt kaydı |
| Asistan sesli yanıtı | ana HUD yanıt düğmesine bağlama |

## PLANNED — Not Implemented
| Feature | Dependency |
|---|---|
| Trend Radar → onaylı video işi | video hattı bağlantısı + maliyet bütçesi tanımı |
| Dil başına kalite incelemesi | ana dili dinleyicileri |

## EXPLICITLY EXCLUDED
| Feature | Reason |
|---|---|
| Edge-TTS, bulut TTS, ses klonlama, filigran kaldırma | Kesin sınır |
| TikTok, Instagram, Facebook, X, LinkedIn | Kesin sınır |
| Otomatik hesap açma, CAPTCHA/2FA/KYC | Yalnız kullanıcı |
| Onaysız yükleme/yayın, otomatik paylaşım, yorum/DM | Kesin sınır |
| Yeni tablo, yeni workflow/schedule, ürün paketine ekleme | Kesin sınır |

## Tests
- Yeni: `tests/chatterbox-youtube.test.js` — 14 test (politika, çalışma zamanı, manifest doğrulaması, Python sunucusu statik kontrolleri, ses kapısı, YouTube sözleşmesi, `youtube_publish` aracı, HUD).
- Tam paket (`npm run test:report`): **431 / 431 geçti, 0 başarısız** (önceki 417 + 14). Commit, tam paket geçtikten sonra atıldı.
- Güncellenen testler: `tests/voice-pack-registry.test.js` (aday sağlayıcı artık kurulu ve manifesti doğrulanmış; durumu hâlâ `candidate`).
- Gerçek kurulumla yapılan duman testleri test paketinin dışındadır (yukarıda).

## Secret scan
- `--staged`: 0 bulgu · `--repo`: 0 bulgu (679 dosya).

## License state
- Chatterbox: kod ve ağırlık MIT; ses varlığı ve geçişli bağımlılıklar **çözülmedi**. `config/voice-pack-registry.json` kaydı `candidate` olarak kaldı; yerel kullanım ayrı politika ile açıldı.
- `package.json`, `package-lock.json`, `studio/requirements.txt` hash'leri aynı.

## Risk
- Çözülmemiş ses varlığı kökeniyle üretilen içeriğin yayınlanması kullanıcı sorumluluğundadır.
- CPU hızı, etkileşimli kullanımda uzun beklemelere yol açar; iptal edilen istek sunucuda tamamlanana kadar meşgul tutar.
- Eski OAuth yolu daha geniş kapsam ister; asgari kapsamla bağlanmak için yeni uç gerekir.
- `youtube_publish` davranışı değişti: varsayılan artık `private` ve eski içerikler yüklenemez.

## Approval requirements
- Video hattı bağlantısı, OAuth başlatma, her yükleme, herkese açık yayın, silme, maliyet bütçesi tanımı, dil başına etkinleştirme: ayrı açık onay.

## Known limitations
- Video üretimi hâlâ ertelenir.
- Bugün hiçbir içerik YouTube'a yüklenemez (onaylı yerel seslendirme kaydı üreten hat yok).
- Asistan sesli yanıtı ana HUD'ye bağlı değil.
- Duman testi çıktıları (12 WAV) repo dışında duruyor; temizlik adayı.

## Rollback
```
git revert <belge commit'i> 9266f6b
```
- Ardından resmi yeniden başlatma (çalışan süreç bu kodu yükledi).
- Kurulum: yerel sesi durdurun; `<MERGEN_HOME>/skills/chatterbox` klasörünün silinmesi kullanıcı kararıdır (manifest ve bu rapor korunur).
- DB'de geri alınacak kayıt yok. Tam geri dönüş için yukarıdaki yedek (Mergen kapalıyken).

## No-change guarantees
- Kill switch, trader, workflow/schedule/`next_run`, 38 skill, Faz 3, Skill Factory, onay 58, proof 310, DB şeması (79 tablo, hash `6dd6308e0961`), Revenue Engine, `voice-policy/2`, Kokoro kapsamı, Edge-TTS durumu, içerik ön kontrolü, Trend Radar politikası: değişmedi.
- OAuth, yükleme, yayın, gönderi, e-posta/DM, trade, video render: yapılmadı.

## Next safe phase
- Otomatik başlayan bir sonraki adım yok. Sıradaki işler ayrı onay ister: (1) video hattının bu sese bağlanması, (2) asgari kapsamlı onay kapılı YouTube bağlantısı ve yürütme, (3) maliyet bütçesi tanımı.
