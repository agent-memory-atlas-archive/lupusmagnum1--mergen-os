# MERGEN OS — FEATURE STATUS REPORT · Revenue Engine v1 (launch-ready, revenue-active değil)

> Değişmez (immutable) rapor. Sonradan düzeltme gerekirse dosyanın sonuna tarihli "Correction" bölümü eklenir.
> Gerçek listeleme, checkout, ödeme, payout, e-posta, genel hosting, sosyal gönderi, OAuth veya sağlayıcı bağlantısı oluşturulmadı.
> Mock dönüşüm ve mock tutarlar gerçek gelir değildir.

## Report header
- **Timestamp:** 2026-10-04 13:05
- **Phase:** Revenue Engine v1 — ürün paketi, mock listing/checkout/teslim, funnel/telemetri sözleşmesi, dağıtım taslakları, bağlantı rehberi, HUD Revenue Launch
- **Commit hashes:** `20a1db3` ürün karar kaydı + paket + kalite kapısı · `dc6bff2` mock sağlayıcı + funnel/telemetri · `6b30504` dağıtım taslakları + bağlantı rehberi + HUD/i18n · `aa481a2` belgeler + paket komutu
- **Baseline and final system state:** Mergen PID 5028 (2026-10-04 08:52:29 açılış) → aynı süreç; yeniden başlatılmadı. Portlar 3000/3100, 8012 (workspace-mcp), yerel ses sunucusu 8769: aynı
- **Kill switch:** false → false (denetim #2039, 09:22:03; bu görevde değiştirilmedi)
- **Trader:** paper / enabled / grid BTCUSDT → aynı; emir sayısı 13 → 13; ayar ve portföy değişmedi
- **Scheduler/workflow state:** 82 satır / 18 etkin workflow, tanım hash'i `31f08df315a8` → aynı; gecikmiş 0 → 0; `next_run` bu görevde yazılmadı. Olağan planlı bir workflow çalıştı (#3, 13:00)
- **External action count:** 0

## Baseline versus post-task (salt-okunur ölçüm)
| Sayaç | Başlangıç 12:39 | Bitiş 13:00 | Kaynak |
|---|---|---|---|
| Kill switch | false | false | — |
| Tablo / indeks / şema hash'i | 79 / 35 / `6dd6308e0961` | 79 / 35 / `6dd6308e0961` | — |
| Onay / proof | 58 / 310 | 58 / 310 | — |
| Denetim kaydı | 2042 | 2043 | zamanlayıcı: workflow #3 (13:00) |
| Komut / mesaj | 1514 / 2771 | 1515 / 2773 | aynı workflow |
| LLM çağrısı (gün) | 7 | 8 | aynı workflow (eski "saat belirtmeniz gerekiyor" yanıtı) |
| Zamanlayıcı çalıştırma kaydı | 1093 | 1094 | aynı workflow |
| Trade emri | 13 | 13 | — |
| İçerik (archived/failed/ready) | 56 (6/30/20) | 56 (6/30/20) | — |
| Trend görülen / ertelenen | 419 / 0 | 420 / 0 | Trend Radar taraması (eşik altı 1 başlık) |
| Otomasyon adayı | 0 | 0 | — |
| Skill taslağı / intake klasörü | yok / yok | yok / yok | — |

Bu görevin canlı sisteme etkisi: yalnız GET istekleri (`/api/content-preflight/status`, `/api/voice-preview/status`, `/launch`, `/api/revenue-launch/status`, `/products`). Yazma, tıklama veya POST yok.

### Bu görevden bağımsız olağan etkinlik
- **Zamanlayıcı:** #3 Opportunity scan 13:00'te olağan planıyla çalıştı (1 LLM çağrısı, araç çağrısı yok).
- **Bekçi:** yerel model için mevcut zamanlanmış görevi çalıştırma denemeleri (10 dakikada bir, başarısız). Eski davranış.
- **Ses önizleme:** 12:49:20'de konsolda bir `VOICE_PREVIEW_OK` kaydı var (`kokoro_local`, `explicit_user_hud_preview`, 53 karakter). Bu görev `/api/tts` çağırmadı; kayıt HUD'deki açık kullanıcı önizlemesiyle uyumludur ve izinli bağlamdadır.
- **Trader:** bu pencerede yeni emir yok.

## Selected product
- **Title:** The Solo Creator AI Content OS · `ai-content-os` 1.0.0 · İngilizce
- **ICP:** içeriğini kendisi üreten, AI sohbet asistanı kullanan İngilizce konuşan solo creator, freelancer ve küçük işletme sahibi
- **Price recommendation:** 12 USD (bant 7–15)
- **Contents:** haftalık döngü rehberi, 32 prompt (8 grup), 5 şablon, 4 kontrol listesi, Quick Start, changelog, lisans, disclaimer, destek
- **Value proposition:** her içeriğin boş sayfadan değil brief'ten başladığı tek bir haftalık rutin
- **Claim boundaries:** gelir/erişim/sıralama vaadi, ölçülmüş zaman tasarrufu, yorum/müşteri sayısı, kıtlık baskısı, platform bağlantısı iması ve finans/hukuk/sağlık tavsiyesi yok
- **License / disclaimer result:** özgün içerik, üçüncü taraf varlık yok; `LICENSE.md` ve `DISCLAIMER.md` mevcut; listeleme öncesi insan incelemesi zorunlu
- Karar kaydı: `docs/PRODUCT-DECISION-RECORD.md`

## Product package
| Dosya | Boyut (B) | SHA-256 (ilk 16) |
|---|---|---|
| `CHANGELOG.md` | 164 | `e8e1eeb306adbc86` |
| `checklists.md` | 1502 | `f888d624f1bb0878` |
| `DISCLAIMER.md` | 711 | `792e2374c874ebb4` |
| `guide.md` | 5261 | `c593554382404deb` |
| `LICENSE.md` | 699 | `e3d6e1c38dae40d0` |
| `prompts.md` | 8928 | `15f2e174a3a6eee2` |
| `README.md` | 1778 | `01f515c364ba7c0f` |
| `SUPPORT.md` | 616 | `73f8c0d60fd08520` |
| `templates.md` | 2153 | `5d6fcc5d55347486` |
| `SHA256SUMS.txt` | 700 | `0f82e149e30b877d` |

- Paket hash'i: `0f82e149e30b877d`. Kalite kapısı: **21/21 geçti**.
- Açık satıcı yer tutucuları: destek iletişimi, iade politikası.
- Durum: `listingStatus: draft`, `sourceLabel: local_draft`.
- Teslim politikası: Markdown ZIP; sağlayıcı doğrulamalı ödeme sonrası platformdan indirme.
- Güvenli kök kanıtı: yazma yalnız `workspace/revenue-delivery/` altına; kök dışı, depo içi (`skills/` dahil) ve bağlantı hedefleri testte reddedildi. **Canlı çalışma alanına paket yazılmadı** (klasör yok).

## Mock provider proof
- Uçtan uca: listing oluştur → yayınla → checkout başlat → ödeme → teslim → webhook. 5 deterministik olay; aynı girdi aynı olaylar.
- Her sonuç `source: mock`, `verified: false`, `publicUrl: null`; checkout ve indirme URL'si üretilmez.
- Gerçek yazma kapısı: onaysız `REVENUE_APPROVAL_REQUIRED`; onaylı ama bağlantısız `REVENUE_PROVIDER_NOT_CONNECTED`.
- Hedef çözülmeden onay önerilmez: `LISTING_TARGET_UNRESOLVED` (6 çözülmemiş madde).
- Ağ kanıtı: testlerde ağ çağrısı sayacı 0; kaynakta `fetch`, uç nokta, ödeme SDK'sı, ortam değişkeni okuma yok. Test ortamı ağ çağrısını zaten yasaklar.

## Funnel and telemetry
- Landing: 7 bölüm, 3 başlık/CTA deneyi; durum `draft`; genel hedef yok → "Connection required; no public deployment exists".
- UTM: `source`, `medium`, `campaign` zorunlu; `content`, `term` isteğe bağlı; katı biçim.
- Hedef doğrulama: güvensiz şema, dosya, yerel/iç hedef, kimlik bilgisi, gizli parametre, yönlendirme, döngü ve bozuk URL reddedilir.
- Gizlilik: IP, tam URL/sorgu, e-posta, ödeme verisi, token, parola, ham içerik toplanmaz; rıza yoksa oturum özeti ve kampanya etiketi tutulmaz.
- Metrikler (canlı görünümde): doğrulanmış gelir `0` / `not_verified`; mock checkout 0; veri kaynağı `mock`.
- Lead magnet: tek sayfalık kontrol listesi; e-posta toplanmaz.

## Distribution
| Platform | Taslak |
|---|---|
| X | 5 |
| LinkedIn | 3 |
| Reddit | 3 |
| YouTube Community | 3 |
| Instagram / TikTok | 6 (3 açıklama + 3 brief) |
| **Toplam** | **20** |

Tür: announcement 4 · educational 7 · problem/insight 5 · soft CTA 4. Tümü İngilizce, `manual_review_required`, `autoPublish: false`. Modülde yayın, DM, e-posta, API, tarayıcı veya zamanlama yolu yok; `social_drafts` tablosuna yazılmadı (0 → 0).

## Connection readiness
8 entegrasyon, hepsi `not_connected` (borsa API: `disabled`). İlk listeleme ve ilk ödeme için 8 insan adımı: `docs/CONNECTION-READINESS.md`. Süre veya gelir öngörüsü verilmez.

## HUD and browser validation
- İzole ortam: geçici DB + geçici çalışma alanı + yerel HUD sunucusu (rastgele port) + Chromium. Canlı Mergen'e dokunulmadı.
- 12 kombinasyon (en/tr/ar × 375/720/1280/1440): yatay taşma yok, taşan öğe 0, Arapçada `rtl`, 8 kart, düğme devre dışı, GET dışı istek 0, dış adres 0, konsol/ağ hatası 0.
- Sayfa açılışı: `GET /launch`, `GET /api/revenue-launch/status`, `GET /api/content-preflight/status`.
- İzole DB'de onay 0 → 0, denetim 0 → 0; Revenue route'ları yeni tablo oluşturmadı.
- Canlı HUD (yalnız GET, tıklama yok): `/launch` ve `/api/revenue-launch/status` 404 (route yeniden başlatmada yüklenir); `/products` 200; `/api/content-preflight/status` 200.

## ACTIVE — Production Ready
| Feature | State |
|---|---|
| Kill switch, zamanlayıcı, onay kuyruğu | Değişmedi; çalışıyor |
| Trend Radar + içerik ön kontrolü | Açık; video adayları ertelenir |

## ACTIVE — Sandbox / Local Only
| Feature | State |
|---|---|
| Revenue Engine v1 modülleri | Depoda ve testlerde çalışır; canlı süreçte yüklü değil (yeniden başlatma bekliyor) |
| Mock listing / checkout / teslim | Yalnız bellek içi |
| Funnel telemetrisi | Yalnız bellek içi |
| Kokoro önizleme | Yalnız açık İngilizce HUD önizlemesi |

## IN PROGRESS
| Feature | Remaining |
|---|---|
| Revenue Launch HUD'nin canlıda görünmesi | Bir sonraki olağan yeniden başlatma (kullanıcı kararı) |

## PLANNED — Not Implemented
| Feature | Dependency |
|---|---|
| Gerçek satış platformu adaptörü | Platform seçimi + hesap + ayrı onay |
| Kalıcı gelir telemetrisi | Şema kararı (bu görevde migration yasak) |
| Genel landing / link hub | Hosting kararı |
| Kapak ve önizleme görselleri | Kullanıcı (özgün/lisanslı) |

## EXPLICITLY EXCLUDED
| Feature | Reason |
|---|---|
| Gerçek listeleme, checkout, ödeme, payout | İnsan hesabı ve açık onay gerektirir |
| OAuth, hesap açma, KYC | Yalnız kullanıcı |
| E-posta toplama/gönderme, sosyal gönderi, DM | Onay ve bağlantı yok |
| Video seslendirme / render / export / publish | Onaylı ses sağlayıcısı yok |
| Edge-TTS | Karar B; kapalı |
| Trade, workflow değişikliği | Kapsam dışı |

## Tests
- Odak testleri: `revenue-package` 8 · `revenue-provider` 8 · `revenue-funnel` 7 · `revenue-distribution` 6 · `hud-revenue-launch` 4 = 33 test, hepsi geçti.
- Tam paket (`npm run test:report`): **408 / 408 geçti, 0 başarısız** (önceki 375 + 33).
- Regresyon: ses (dilim 1/2, stabilizasyon), içerik ön kontrolü, Faz 3, Faz 4 Skill Factory, zamanlayıcı/trader/guard ve belge testleri tam paket içinde geçti.

## Secret scan
- Her commit öncesi `--staged`: 0 bulgu · `--repo`: 0 bulgu (655 dosya).

## License state
- Yeni model, paket, sağlayıcı veya üçüncü taraf varlık yok. `package.json`, `package-lock.json`, `studio/requirements.txt` hash'leri görev öncesi ve sonrası aynı.

## Risk
- Ürün içeriği AI desteğiyle yazıldı ve henüz insan tarafından incelenmedi.
- Dağıtım taslaklarındaki birinci tekil şahıs ifadeleri kullanıcı için doğru olmayabilir; paylaşmadan önce teyit edilmelidir.
- `/products` sayfasındaki yeni bağlantı, yeniden başlatmaya kadar 404 sayfasına gider.
- Eski `services/products.js` `publish()` yolu ve `/products` sayfasındaki erişim anahtarı alanı duruyor; bu görevde dokunulmadı.

## Approval requirements
- Sağlayıcı bağlama, token girme, listeleme, yayın, fiyat değişikliği, her gönderi, e-posta toplama/gönderme, genel hedef belirleme, yeniden başlatma: ayrı açık onay.

## Known limitations
- Telemetri ve mock durum kalıcı değil.
- PDF ve kapak görseli üretilmez.
- Çakışmada artan sürüm yalnız paket sürümüdür; dosya içindeki sürüm metni kaynak sürümü gösterir (`sourceVersion`).
- Ürün değeri gerçek alıcıyla doğrulanmadı.

## Rollback
- Sıra (en yeniden eskiye): `aa481a2` → `6b30504` → `dc6bff2` → `20a1db3`.
```
git revert aa481a2 6b30504 dc6bff2 20a1db3
```
- Yeniden başlatma gerekmez: çalışan süreç bu kodu yüklemedi. DB'de geri alınacak kayıt yok.
- Güvenle kaldırılabilecek yerel çıktı: `workspace/revenue-delivery/` (yalnız `--write` çalıştırıldıysa oluşur; bu görevde oluşmadı).

## No-change guarantees
- Yeniden başlatma, kill switch değişikliği, workflow/schedule/`next_run` yazımı, trade eylemi, dış eylem: yok.
- DB şeması (79 tablo), 38 skill, Faz 3 kapsamı, Skill Factory (taslak yok), onay politikası, ses/locale politikası, içerik ön kontrolü, video hattı kapıları, bağımlılıklar: değişmedi.
- Gerçek ürün, listeleme, checkout oturumu, e-posta kaydı, gönderi, taslak kaydı, onay, workflow, skill, schedule veya trade emri oluşturulmadı.

## Next safe phase
- Görev tamamlandı; otomatik başlayan bir sonraki adım yok. Sıradaki adımların tamamı kullanıcıya aittir: içerik incelemesi, satış platformu seçimi ve hesabı, listeleme ve yayın onayı. Ayrıntı: `docs/CONNECTION-READINESS.md`.
