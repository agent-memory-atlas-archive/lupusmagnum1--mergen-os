# Multilingual Voice Pack Evaluation — 12 dil için ses paketi seçimi

> Tarih: 2026-10-04 · Durum: **değerlendirme ve benchmark hazırlığı**.
> Yeni model indirilmedi, kurulmadı, çalıştırılmadı veya etkinleştirilmedi. Gerçek sentez yapılmadı. Video ve asistan konuşma davranışı değişmedi.
> İlgili belgeler: `docs/VOICE-LICENSE-INVENTORY.md`, `docs/VOICE-PACK-REGISTRY.md`, `docs/VOICE-FOUNDATION.md`, `docs/KOKORO-VOICE-DECISION-RECORD.md`, `docs/EDGE-TTS-DECISION-RECORD.md`.

## 1. Hedef
12 dilde (en, tr, ar, es, de, fr, pt, it, ru, ja, ko, zh) yerel çalışabilen, lisansı doğrulanabilir ve HUD / asistan / video bağlamları ayrı politikayla yönetilen bir ses paketi.

## 2. Kapsama matrisi (resmi kaynak beyanı; kalite ölçümü değildir)
| Dil | Kokoro-82M | Chatterbox Multilingual | Bugün Mergen'de |
|---|---|---|---|
| en | evet | evet | Kokoro, yalnız açık HUD önizlemesi |
| tr | hayır | evet | yok |
| ar | hayır | evet | yok |
| es | evet (3 ses; uyarılı) | evet | yok |
| de | hayır | evet | yok |
| fr | evet (1 ses; uyarılı) | evet | yok |
| pt | evet (Brezilya; uyarılı) | evet | yok |
| it | evet (2 ses; uyarılı) | evet | yok |
| ru | hayır | evet | yok |
| ja | evet (uyarılı) | evet | yok |
| ko | hayır | evet | yok |
| zh | evet (Mandarin; uyarılı) | evet | yok |

"Uyarılı": Kokoro'nun resmi notuna göre İngilizce dışı destek zayıf G2P ve/veya veri eksikliği nedeniyle sınırlı olabilir.

## 3. Rol önerisi
| Sağlayıcı | Önerilen rol | Gerekçe |
|---|---|---|
| Kokoro-82M | Mevcut rolünde kalsın: **açık İngilizce HUD önizlemesi**. Genişletilmesin | Kurulu, hafif, lisansı çözülmüş; ancak 12 dilin 5'i yok ve İngilizce dışı kalite resmi olarak uyarılı |
| Chatterbox Multilingual | **12 dil için ana değerlendirme adayı**; önce çevrimdışı benchmark | 12 dilin tamamı resmi listede; kod ve ağırlık MIT. Ses varlığı ve bağımlılık lisansı çözülmedi; donanım uygunluğu bilinmiyor |
| Edge-TTS | Kullanılmasın | Karar B; yedek değil |

Bu bir **aday seçimidir**, onay değildir. Chatterbox'ın hangi dilde hangi bağlamda kullanılacağına, lisans açıkları kapanıp dil başına benchmark ve ana dili incelemesi yapıldıktan sonra karar verilir. Bir dil başarısız olursa o dil kapalı kalır; paket topluca kabul edilmez.

## 4. Donanım uygunluğu
### Bu makine (salt-okunur envanter)
| Bileşen | Değer |
|---|---|
| CPU | 6 çekirdek / 12 iş parçacığı (mobil sınıf) |
| RAM | 15.4 GB toplam; ölçüm anında 5.3 GB boş |
| GPU | 4 GB VRAM'li ayrık GPU + tümleşik GPU |
| Disk | proje sürücüsünde 813 GB boş |
| Kokoro deposu | proje dışında, ~354 MB (2 dosya) |

### Kokoro
CPU'da onnxruntime ile çalışıyor (mevcut kurulum). Bu görevde gecikme ölçülmedi; registry'de `measured: false`.

### Chatterbox — bilinenler ve bilinmeyenler
| Konu | Durum |
|---|---|
| Ağırlık boyutu | ~3.2 GB (çok dilli v3 dosyaları) — biliniyor |
| Disk ihtiyacı | ağırlıklar + PyTorch ortamı; yer yeterli — biliniyor |
| Python | ≥3.10, 3.11'de test edilmiş; mevcut studio ortamı 3.13 → **ayrı, yalıtılmış ortam gerekir** |
| VRAM gereksinimi | **bilinmiyor** (kaynak belirtmiyor). 4 GB VRAM, ~3.2 GB ağırlıkla sınırda olabilir; GPU ayrıca yerel LLM ile paylaşılıyor |
| CPU'da çalışma | kaynak `cpu` cihazını destekliyor; hız **bilinmiyor** |
| RAM | **bilinmiyor**; boş RAM sınırlı olduğundan diğer yerel servislerle birlikte çalışma riski var |
| Isınma (model yükleme) süresi | **bilinmiyor** |
| Çıkarım süresi | **bilinmiyor** |
| Çıkış biçimi / örnekleme hızı | incelenen resmi sayfalarda belirtilmemiş |

Bu bilinmeyenler yalnız ayrı onayla yapılacak çevrimdışı benchmark ile kapanır. Bu belgede hiçbir hız veya kalite rakamı ölçüm olarak sunulmaz.

## 5. Benchmark corpus
`tests/fixtures/voice-benchmark-corpus.json` (`voice-pack-12lang-v1`): 12 dil × 9 tür = 108 örnek.

Türler: kısa asistan yanıtı · anlatıcı cümlesi · sayı/tarih/saat · noktalama · karışık büyük/küçük harf · URL/e-posta yer tutucusu · emoji + noktalama · uzun paragraf (≤ 400 karakter) · dile özgü karakterler (Arapça RTL, Çince/Japonca/Korece dahil).

- Her örnek deterministik kimlik (`<dil>-<sıra>-<tür>`), locale ve metin SHA-256 özeti taşır.
- Metinler bu depo için yazılmış kısa, özgün cümlelerdir: kişisel veri, marka sloganı, üçüncü taraf senaryo, finans/sağlık/hukuk tavsiyesi yok. Adres olarak yalnız ayrılmış örnek alan adı kullanılır.
- Yalnız test verisidir; bu görevde ses dosyası üretilmedi.
- İngilizce dışı metinler ana dili konuşan biri tarafından gözden geçirilmedi; benchmark öncesi gözden geçirilmelidir.

## 6. Benchmark sözleşmesi ve puanlama (`voice-benchmark-plan/1`)
Kod: `services/voice/benchmark-plan.js`. Plan üretir ve puan kurallarını uygular; sentez yapmaz.

| Kriter | Ağırlık | Yöntem |
|---|---|---|
| pronunciation intelligibility | 3 | insan |
| language correctness | 3 | insan |
| prosody / naturalness | 2 | insan |
| number / date reading | 2 | insan |
| punctuation handling | 1 | insan |
| long-form consistency | 2 | insan |
| latency target | 1 | ölçüm |
| CPU / RAM / VRAM suitability | 1 | ölçüm |
| failure / cancellation behavior | 1 | ölçüm |
| text privacy | 2 | inceleme |
| artifact cleanup | 1 | ölçüm |
| license confidence | 3 | inceleme |
| reproducibility | 1 | ölçüm |

### Geçme kriterleri (1–5 ölçeği, ağırlıklı ortalama)
| Bağlam | Asgari ortalama | Tek kriter tabanı | Ana dili incelemesi | Lisans güveni |
|---|---|---|---|---|
| `explicit_user_hud_preview` | 3.5 | 3 | önerilir | ≥ 4 |
| `assistant_explicit_voice_reply` | 4.0 | 3 | zorunlu | 5 |
| `approved_video_canary` | 4.3 | 4 | zorunlu | 5 |
| `approved_video_render` | 4.5 | 4 | zorunlu | 5 |

- Her dil ayrı puanlanır. Geçemeyen dil `disabled` kalır; `packAccepted` her zaman `false`'tur (toplu kabul yok).
- Simüle sonuç veya kaynağı "çevrimdışı ölçüm" olmayan sonuç hiçbir eşiği geçemez (`BENCH_SIMULATED_RESULT`).
- Eksik kriter, taban altı puan veya ana dili incelemesi eksikliği dili düşürür.
- Yayın/dışa aktarma için benchmark eşiği yoktur; ayrı onaydır.
- "Orijinale yakın" veya "doğal" gibi nitelemeler insan değerlendirmesi olmadan yapılmaz.
- `dryRun` yalnız metin hazırlığını dolaşır (108 örnek, parçalama hatası 0); kalite veya gecikme ölçümü **değildir**.

## 7. Rollout planı (tasarım; uygulanmadı)
| # | Aşama | Onay | Test kanıtı | Güvenlik sınırı | Denetim / proof | Hata davranışı | Geri alma |
|---|---|---|---|---|---|---|---|
| 1 | Lisans + kaynak onayı | kullanıcı: lisans envanteri ve açık maddeler | envanter belgesi, kaynak alıntıları | hiçbir indirme yok | belge commit'i | açık madde varsa `not_approved` | belge revert |
| 2 | İndirme / manifest doğrulama onayı | kullanıcı: kesin commit, dosya listesi, boyut, hash | manifest dosyası; hash + boyut doğrulaması | yalnız adlandırılmış dosyalar; proje dışı kök | manifest + denetim kaydı | hash uyuşmazsa model yüklenmez | dosyaları silme (ayrı onay) |
| 3 | Yalıtılmış yerel kurulum | kullanıcı: ayrı Python ortamı, bağımlılık listesi | ortam envanteri; mevcut ortamların hash'i değişmedi | mevcut studio ortamına dokunulmaz; sunucu başlatılmaz | kurulum günlüğü | kurulum başarısızsa ortam kaldırılır | ortamı kaldırma |
| 4 | Çevrimdışı benchmark sentezi | kullanıcı: corpus, dil listesi, süre sınırı | dil başına puan tablosu; ağ kapalı kanıtı | ağ yok; yalnız corpus metni; ses dosyaları geçici | benchmark raporu (ölçüm etiketiyle) | bellek/süre aşımında dil `not_run` kalır | geçici sesleri silme |
| 5 | Dil başına kalite incelemesi | kullanıcı + ana dili dinleyici | imzalı inceleme notu | başarısız dil kapalı | inceleme kaydı | eksik inceleme = geçmez | durum `benchmarked` kalır |
| 6 | Yalnız önizleme etkinleştirme | kullanıcı: dil başına | politika testleri; canlı GET doğrulaması | açık tıklama; 400 karakter; kalıcılık yok | neden kodu + metin özeti | hata → ses yok; yedek yok | registry durumu geri + `git revert` |
| 7 | Açık asistan sesli yanıtı | kullanıcı: dil başına, sınırlarla | otomatik yanıt olmadığı testi | yalnız istenen turda; günlük sınır | yanıt başına denetim | hata → metin yanıt | bağlamı kapatma |
| 8 | Onaylı video canary | onay kuyruğu: tek içerik | ön kontrol bileti + render kanıtı | tek öğe; yayın yok | onay + proof | hata → içerik `deferred` | render çıktısını kaldırma |
| 9 | Özel / liste dışı yükleme | ayrı yükleme onayı + hesap bağlantısı | yükleme kanıtı (özel görünürlük) | herkese açık değil | onay + proof | hata → yükleme yok | videoyu kaldırma (kullanıcı) |
| 10 | Trend Radar video otomasyonu | ayrı karar; bütçe tanımlı | ön kontrol + bütçe testleri | bütçe, kalite kapısı, onay | proof + denetim | bütçe/kalite hatası → `deferred` | Trend Radar ertelemeye dönüş |
| 11 | Herkese açık yayın | öğe başına ayrı yayın onayı | yayın kanıtı | otomatik yayın yok | onay + proof | hata → yayın yok | yayından kaldırma (kullanıcı) |

Her aşama bir öncekinin kanıtı olmadan başlamaz. Kill switch her aşamada geçerlidir.

## 8. Model indirme/kurulum öncesi açık onay gereksinimleri
1. `docs/VOICE-LICENSE-INVENTORY.md` §5'teki beş açık maddenin kapatılması veya bilinçli kabulü.
2. İndirilecek dosyaların adı, boyutu, kaynağı ve hash'i; hedef klasör (proje dışı).
3. Yeni Python ortamı ve kurulacak paket listesi (yaklaşık birkaç GB; PyTorch dahil).
4. GPU'nun yerel LLM ile paylaşımı için kural (benchmark sırasında hangisi çalışır).
5. Benchmark süresi, dil listesi ve ses dosyalarının silinme kuralı.
6. Ana dili dinleyicilerinin nasıl sağlanacağı.

## 9. Bilinen sınırlar
- Kalite, hız ve bellek kullanımı hakkında ölçüm yoktur.
- Corpus'un İngilizce dışı metinleri ana dili incelemesinden geçmedi.
- Chatterbox'ın sabit bir sürüm etiketi yok; kesin commit sonra sabitlenecek.
- Registry ve HUD sayfası canlı süreçte yüklü değil (yeniden başlatma yapılmadı).
