# MERGEN OS — FEATURE STATUS REPORT · Multilingual Voice Pack Evaluation (12 dil; değerlendirme ve benchmark hazırlığı)

> Değişmez (immutable) rapor. Sonradan düzeltme gerekirse dosyanın sonuna tarihli "Correction" bölümü eklenir.
> Yeni model indirilmedi, kurulmadı, çalıştırılmadı veya etkinleştirilmedi. Gerçek sentez yapılmadı. Video ve asistan konuşma davranışı değişmedi.

## Report header
- **Timestamp:** 2026-10-04 14:20
- **Phase:** Multilingual Voice Pack Evaluation — lisans/kaynak incelemesi, registry + fail-closed seçim politikası, benchmark corpus ve puanlama planı, salt-okunur HUD yüzeyi
- **Commit hashes:** `9e5606d` registry + politika + benchmark planı + corpus + HUD · `ba3d8c3` düzeltme (registry `fs` olmadan yüklenir; bir test varsayımı) · belge commit'i = bu raporu içeren commit
- **Baseline and final system state:** Mergen PID 23528 (2026-10-04 13:45:11 açılış) → aynı; yeniden başlatılmadı. Yerel ses sunucusu PID 10504 (07:48:25) → aynı; yeni Python süreci yok
- **Kill switch:** false → false (değiştirilmedi)
- **Trader:** paper / enabled → aynı; ayar hash'i `f73b35f09ede`, portföy hash'i `08a121722d3a`, emir 13 → 13
- **Scheduler/workflow state:** 82 satır / 18 etkin; tanım, `next_run` ve `last_run` hash'leri aynı; gecikmiş 0
- **External action count:** 0 (yalnız resmi kaynak sayfalarının okunması; bkz. "Network use")

## Baseline versus post-task
14:06 → 14:18 tam durum karşılaştırması: **fark yok** — kill switch, 79 tablo / 35 indeks / şema hash'i `6dd6308e0961`, onay 58, proof 310, denetim 2043, komut 1515, mesaj 2773, emir 13, içerik 56, trend 420, LLM 8, otomasyon adayı 0, 38 skill (hash `105c920eddb9`), ürün tablosu, Skill Factory (taslak/intake yok), `workspace/revenue-delivery` yok.
- `package.json`, `package-lock.json`, `studio/requirements.txt` hash'leri aynı. `studio/voice.py` ve `services/voice/policy.js` değişmedi.
- Kokoro model klasörü: 2 dosya, boyutlar aynı (325532387 B, 28214398 B). Yeni model klasörü yok.
- Canlı: `/api/voice-preview/status` 200 (politika `voice-policy/2`, Edge-TTS `previewEnabled: false`, `fallback: false`); `/launch` 200; `/voice-packs` ve `/api/voice-pack/status` 404 (yeni route yeniden başlatmada yüklenir).

## Network use (bu görev)
- Okunan resmi sayfalar: adayın kaynak deposu (README, `LICENSE`, `pyproject.toml`, etiketler), adayın model deposu (kart, dosya listesi), Kokoro model kartı ve ses listesi. Yalnız okuma; indirme yok.
- TTS, bulut ses servisi, OAuth, bağlayıcı veya kimlik bilgisi kullanılmadı. Mergen'e yalnız GET gönderildi.
- Testler ağ çağrısını yasaklar; yeni testlerde ağ sayacı 0.

## Coverage matrix (resmi beyan; kalite ölçümü değil)
| Dil | Kokoro-82M | Chatterbox Multilingual |
|---|---|---|
| en | evet | evet |
| tr | hayır | evet |
| ar | hayır | evet |
| es | evet (uyarılı) | evet |
| de | hayır | evet |
| fr | evet (uyarılı) | evet |
| pt | evet (Brezilya; uyarılı) | evet |
| it | evet (uyarılı) | evet |
| ru | hayır | evet |
| ja | evet (uyarılı) | evet |
| ko | hayır | evet |
| zh | evet (uyarılı) | evet |
Kokoro 7 / 12, Chatterbox 12 / 12. Bugün Mergen'de etkin olan: yalnız `en` + Kokoro + açık HUD önizlemesi.

## License and source evidence
| Alan | Kokoro-82M | Chatterbox Multilingual |
|---|---|---|
| Kod | MIT (`kokoro-onnx`) | MIT (`LICENSE`, © 2025 Resemble AI) |
| Ağırlık | Apache-2.0 (model kartı) | MIT (model kartı etiketi) |
| Ses varlığı | Apache-2.0; bazı seslerde CC BY atıf | **unresolved** |
| Bağımlılıklar | incelendi; yerel kullanım | **unresolved** (sürümsüz git bağımlılığı dahil) |
| Sürüm | `kokoro-v1.0`; hash'ler manifestte | paket `0.1.7` (ana dal); son etiket `v0.1.2` (`eb90621`); commit sabit değil |
| Sonuç | mevcut kapsam | `candidate` / `not_approved` |
Ayrıntı ve açık maddeler: `docs/VOICE-LICENSE-INVENTORY.md`.

## Role recommendation
- **Kokoro:** mevcut rolünde kalsın (açık İngilizce HUD önizlemesi); genişletilmesin.
- **Chatterbox Multilingual:** 12 dil için ana değerlendirme adayı; önce lisans açıkları, sonra ayrı onayla çevrimdışı benchmark.
- **Edge-TTS:** kullanılmasın; yedek değil.
Bu bir aday seçimidir; hiçbir dil veya bağlam için onay değildir.

## Hardware suitability
- Makine: 6 çekirdek / 12 iş parçacığı, 15.4 GB RAM (ölçüm anında 5.3 GB boş), 4 GB VRAM'li ayrık GPU, proje sürücüsünde 813 GB boş.
- Bilinen: aday ağırlıkları ~3.2 GB; Python 3.11'de test edilmiş (mevcut studio ortamı 3.13 → yalıtılmış ortam gerekir); `cpu` cihazı destekleniyor.
- **Bilinmeyen:** VRAM/RAM gereksinimi, ısınma süresi, çıkarım süresi, CPU hızı, çıkış biçimi. 4 GB VRAM sınırda olabilir ve GPU yerel LLM ile paylaşılıyor.
- Bu raporda hiçbir hız veya kalite rakamı ölçüm olarak sunulmaz.

## Registry and policy design
- `config/voice-pack-registry.json` + `services/voice/pack-registry.js` (`voice-pack-registry/1`). Alanlar ve neden kodları: `docs/VOICE-PACK-REGISTRY.md`.
- 5 bağlam: `explicit_user_hud_preview` (kodda açık), `assistant_explicit_voice_reply`, `approved_video_canary`, `approved_video_render`, `publish_or_export_context` (dördü tasarım; kodda kapalı).
- 12 dil × 5 bağlam matrisinde tek izinli sonuç: `en` + önizleme + `kokoro_local`.
- Bilinmeyen dil/sağlayıcı/bağlam, eksik manifest/hash, çözülmemiş lisans, ses klonlama, çapraz dil ses, yedek isteği: engelli. Edge-TTS hiçbir zaman seçilemez.
- Registry, canlı politikanın (`voice-policy/2`) tanımadığı bir şeye izin veremez; canlı politika değiştirilmedi.

## Benchmark corpus and rubric
- Corpus: 12 dil × 9 tür = 108 örnek; deterministik kimlik + SHA-256; en uzun örnek 301 karakter; ses dosyası üretilmedi.
- Rubrik: 13 kriter (insan / ölçüm / inceleme). Eşikler: önizleme 3.5 · asistan 4.0 · video canary 4.3 · video render 4.5.
- Her dil ayrı; başarısız dil kapalı; toplu kabul yok; simüle sonuç geçemez; asistan ve video için ana dili incelemesi zorunlu.
- Kuru çalıştırma (yalnız metin hazırlığı): 108 örnek, parçalama hatası 0. Kalite veya gecikme ölçümü değildir.

## Rollout and rollback plan
11 aşama (lisans onayı → indirme/manifest → yalıtılmış kurulum → çevrimdışı benchmark → dil başına inceleme → önizleme → asistan → video canary → özel yükleme → Trend Radar otomasyonu → herkese açık yayın); her aşama için onay, kanıt, sınır, denetim, hata davranışı ve geri alma: `docs/VOICE-PACK-EVALUATION.md` §7. Hiçbiri uygulanmadı.

## HUD and browser validation
- `/voice-packs`: salt-okunur; düğme, form, bağlantı, ses öğesi yok (etkileşimli kontrol sayısı 0); tek istek `GET /api/voice-pack/status`.
- İzole ortam (geçici DB + yerel sunucu + Chromium): en/tr/ar × 375/720/1280/1440 = 12 kombinasyon; yatay taşma yok, Arapçada RTL, GET dışı istek 0, dış adres 0, konsol hatası 0.
- Canlı HUD'de bu sayfa henüz yüklü değil (404); canlıda tıklama veya POST yapılmadı.

## ACTIVE — Production Ready
| Feature | State |
|---|---|
| Kokoro açık İngilizce HUD önizlemesi | Değişmedi |
| Ses politikası, içerik ön kontrolü, Trend Radar erteleme | Değişmedi |

## ACTIVE — Sandbox / Local Only
| Feature | State |
|---|---|
| Voice Pack Registry + seçim politikası | Depoda ve testlerde; canlı süreçte yüklü değil; hiçbir sesi etkinleştirmez |
| Benchmark corpus + plan | Yalnız test verisi ve puanlama kuralları |

## IN PROGRESS
| Feature | Remaining |
|---|---|
| Aday sağlayıcı lisans açıkları | Ses varlığı kökeni, bağımlılık lisansları, commit/hash sabitleme |

## PLANNED — Not Implemented
| Feature | Dependency |
|---|---|
| Aday modelin indirilmesi, yalıtılmış kurulumu, çevrimdışı benchmark | Ayrı açık onay |
| Dil başına önizleme / asistan / video etkinleştirme | Benchmark + ana dili incelemesi + ayrı onaylar |

## EXPLICITLY EXCLUDED
| Feature | Reason |
|---|---|
| Model/ağırlık indirme, paket kurulumu, ortam değişikliği, sunucu başlatma | Bu görevde yasak |
| Gerçek sentez, önizleme tıklaması, otomatik sesli yanıt | Bu görevde yasak |
| Video seslendirme / render / export / publish, Trend Radar politika değişikliği | Kapsam dışı |
| Ses klonlama | Varsayılan kapalı; rıza ve ayrı karar gerekir |
| Edge-TTS | Karar B |

## Tests
- Yeni: `tests/voice-pack-registry.test.js` — 9 test (registry doğrulama, fail-closed seçim, bağlam matrisi, canlı politika korunumu, corpus bütünlüğü, plan/puanlama, kaynak taraması, HUD).
- Tam paket (`npm run test:report`): **417 / 417 geçti, 0 başarısız** (önceki 408 + 9).
- İlk tam çalıştırmada 2 test başarısız oldu ve `9e5606d` bu durumda commit edildi; `ba3d8c3` ile düzeltildi: (1) ses katmanındaki mevcut kaynak koruması yeni modülde dosya sistemi modülünü reddetti → registry JSON modül yükleyicisiyle okunacak şekilde değiştirildi; (2) bir test, route listesinin son öğesini varsayıyordu.
- Regresyon (ses dilim 1/2 ve stabilizasyon, içerik ön kontrolü, Revenue Engine, Faz 3, Faz 4, zamanlayıcı/trader/guard, belge testleri) tam paket içinde geçti.

## Secret scan
- Her commit öncesi `--staged`: 0 bulgu · `--repo`: 0 bulgu (666 dosya).

## License state
- `config/model-registry.json` değişmedi. Aday sağlayıcı yalnız `config/voice-pack-registry.json` içinde `candidate` olarak kayıtlı; lisansı çözülmedi.

## Risk
- Aday modelin bu donanımda çalışıp çalışmayacağı bilinmiyor.
- Aday modelin yerleşik sesinin kökeni belgelenmemiş; çözülmezse yayın bağlamları açılamaz.
- Her çıktıdaki filigran, platform kuralları açısından değerlendirilmeli.
- Corpus'un İngilizce dışı metinleri ana dili incelemesinden geçmedi.

## Approval requirements
- Sıradaki ayrı onay: **aday modelin indirilmesi, yalıtılmış kurulumu ve çevrimdışı benchmark** (ön koşullar: `docs/VOICE-PACK-EVALUATION.md` §8).
- Sonraki her aşama (önizleme, asistan, video canary, render, yükleme, yayın) ayrı onay ister.

## Known limitations
- Ölçüm yok: kalite, gecikme, bellek.
- Aday için sabit commit ve dosya hash'i yok.
- `/voice-packs` canlıda yüklü değil ve HUD'de bu sayfaya bağlantı yok (adresle açılır).

## Rollback
```
git revert <belge commit'i> ba3d8c3 9e5606d
```
- Yeniden başlatma gerekmez: çalışan süreç bu kodu yüklemedi. DB'de, model klasöründe veya Python ortamında geri alınacak bir şey yok.

## No-change guarantees
- İndirme, kurulum, ortam değişikliği, GPU/çalışma zamanı değişikliği, sunucu başlatma, sentez, önizleme tıklaması: yok.
- Ses politikası, Kokoro kapsamı, Edge-TTS durumu, video kapıları, Trend Radar, kill switch, workflow/schedule, trader, DB şeması, bağımlılıklar, 38 skill, Faz 3, Skill Factory, onay/proof sayıları: değişmedi.

## Next safe phase
- Görev tamamlandı; otomatik başlayan bir sonraki adım yok. Sıradaki adım ayrı onay ister: aday modelin indirilmesi/kurulumu ve çevrimdışı benchmark.
