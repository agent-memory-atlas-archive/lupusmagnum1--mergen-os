# Voice License Inventory — çok dilli ses paketi adayları

> İnceleme tarihi: 2026-10-04. Yalnız resmi kaynaklar okundu (depo, `LICENSE`, `pyproject.toml`, model kartı, dosya listesi).
> Bu belge hukuki görüş değildir; ürün güvenlik ve uyumluluk varsayılanıdır. Belirsiz olan her şey `unresolved` ve fail-closed'dur.
> Bu inceleme için hiçbir model, ağırlık veya paket indirilmedi; hiçbir sentez yapılmadı.

## 1. Özet
| Alan | Kokoro-82M (`kokoro_local`) | Chatterbox Multilingual (`chatterbox_multilingual`) |
|---|---|---|
| Durum | kurulu; yalnız açık İngilizce HUD önizlemesi | **aday; kurulu değil; onaylı değil** |
| Kod lisansı | MIT (`kokoro-onnx` çalışma zamanı) | MIT (depo `LICENSE`: "MIT License", "Copyright (c) 2025 Resemble AI") |
| Ağırlık lisansı | Apache-2.0 (model kartı) | MIT (model kartı lisans etiketi: `mit`) |
| Ses/örnek lisansı | Apache-2.0 (model deposundaki sesler); bazı Japonca ve Fransızca seslerde CC BY atıf notu | **unresolved** — yerleşik varsayılan ses koşullandırmasının kökeni/lisansı belgelenmemiş |
| Bağımlılık lisansları | incelendi; yalnız yerel kullanım (phonemizer/espeak-ng GPL-3.0) | **unresolved** — incelenmedi; bir git bağımlılığı sürümsüz |
| Ticari kullanım notu | model kartı: Apache lisanslı; ticari kullanımlardan söz eder | MIT ticari kullanıma izin verir; ancak ses varlığı ve bağımlılıklar çözülmeden onay yok |
| 12 hedef dil kapsaması (resmi) | 7 / 12 | 12 / 12 |
| Sonuç | mevcut kapsam değişmedi | `not_approved` (lisans çözülmedi) |

## 2. Kokoro-82M
- **Resmi kaynak:** Hugging Face `hexgrad/Kokoro-82M` (model kartı, `VOICES.md`). Kurulu dosyalar: `thewh1teagle/kokoro-onnx` sürüm `model-files-v1.0`.
- **Sürüm / sabitleme:** `kokoro-v1.0`; dosya boyutu ve SHA-256 değerleri `config/kokoro-manifest.json` içinde (yerel dosyadan sabitlenmiş; kaynak özet yayımlamıyor).
- **Ağırlık lisansı:** Apache-2.0. **Kod:** `kokoro-onnx` MIT. **Çalışma zamanı:** phonemizer / espeak-ng GPL-3.0 (yerel kullanımda uygun; dağıtımda yükümlülük).
- **Eğitim verisi beyanı (model kartı):** izinli/telifsiz ses verisi; kamu malı, Apache/MIT lisanslı ve kapalı TTS modellerinden sentetik ses; CC BY 3.0 ve CC BY 4.0 içerik dahil.
- **Dil desteği (resmi, `VOICES.md`):** Amerikan İngilizcesi (20 ses), İngiliz İngilizcesi (8), Japonca (5), Mandarin Çincesi (8), İspanyolca (3), Fransızca (1), Hintçe (4), İtalyanca (2), Brezilya Portekizcesi (3).
- **Resmi uyarı:** İngilizce dışı dillerde destek "zayıf G2P ve/veya eğitim verisi eksikliği nedeniyle yok veya sınırlı olabilir"; bazı diller yalnız bir veya birkaç sesle temsil edilir.
- **12 hedef dilde eksikler:** Türkçe, Arapça, Almanca, Rusça, Korece için resmi ses yok.
- **Mergen'deki durum:** yalnız `en` (ses karışımı `mergen`). İngilizce dışı fonemleme yerelde kurulu değil.
- **Atıf:** Apache-2.0 bildirimi; CC BY atıflı sesler kullanılırsa atıf gerekir (şu an kullanılmıyor).
- **Yeniden dağıtım:** Apache-2.0 koşullarıyla; GPL bileşenleri dağıtımda kaynak sunma yükümlülüğü doğurur.

## 3. Chatterbox Multilingual
- **Resmi kaynak:** GitHub `resemble-ai/chatterbox` · Hugging Face `ResembleAI/chatterbox` (ağırlıklar).
- **Paket:** `chatterbox-tts`, `pyproject.toml` sürümü `0.1.7` (ana dalda, 2026-10-04'te okundu), `requires-python >=3.10`. README: 3.11 üzerinde geliştirildi ve test edildi.
- **Etiket / commit:** depoda görülen son git etiketi `v0.1.2` (commit `eb90621`, 2025-06-13). Ana dal bu etiketin ilerisinde ve etiketsiz. **Kesin commit ve ağırlık revizyonu, indirme onayı aşamasında sabitlenmelidir; şu an sabit değildir.**
- **Kod lisansı:** MIT (`LICENSE`). **Ağırlık lisansı:** model kartı etiketi `mit`.
- **Dil desteği (resmi liste, 23 dil):** ar, da, de, el, en, es, fi, fr, he, hi, it, ja, ko, ms, nl, no, pl, pt, ru, sv, sw, tr, zh.

### 12 hedef dil için resmi destek kanıtı
| Dil | Kod | Resmi listede | Mergen durumu |
|---|---|---|---|
| English | en | evet | candidate; benchmark yapılmadı |
| Turkish | tr | evet | candidate; benchmark yapılmadı |
| Arabic | ar | evet | candidate; benchmark yapılmadı |
| Spanish | es | evet | candidate; benchmark yapılmadı |
| German | de | evet | candidate; benchmark yapılmadı |
| French | fr | evet | candidate; benchmark yapılmadı |
| Portuguese | pt | evet | candidate; benchmark yapılmadı |
| Italian | it | evet | candidate; benchmark yapılmadı |
| Russian | ru | evet | candidate; benchmark yapılmadı |
| Japanese | ja | evet | candidate; benchmark yapılmadı |
| Korean | ko | evet | candidate; benchmark yapılmadı |
| Chinese | zh | evet | candidate; benchmark yapılmadı |

"Resmi listede" yalnız kaynağın beyanıdır; kalite hakkında bir şey söylemez. Kalite, ayrı onayla yapılacak çevrimdışı benchmark ve ana dili incelemesiyle belirlenir.

### Ağırlık dosyaları (model deposu listesi; boyutlar listede görüldüğü gibi)
| Dosya | Yaklaşık boyut | SHA-256 |
|---|---|---|
| `t3_mtl23ls_v3.safetensors` | 2.14 GB | alınmadı (indirme onayında sabitlenecek) |
| `s3gen_v3.safetensors` | 1.06 GB | alınmadı |
| `ve.safetensors` | 5.7 MB | alınmadı |
| tokenizer / koşullandırma dosyaları (`mtl_tokenizer.json`, `grapheme_mtl_merged_expanded_v1.json`, `Cangjie5_TC.json`, `conds.pt`) | toplam ~2 MB | alınmadı |

Çok dilli v3 için toplam yaklaşık 3.2 GB. Depoda eski sürüm dosyaları da var; hangilerinin gerektiği kurulum aşamasında kesinleşir.

### Bağımlılıklar (`pyproject.toml`)
`numpy`, `librosa==0.11.0`, `s3tokenizer`, `torch==2.6.0`, `torchaudio==2.6.0`, `transformers==5.2.0`, `diffusers==0.29.0`, `resemble-perth` (git, `master` dalı — **sürümsüz**), `conformer==0.3.2`, `safetensors==0.5.3`, `spacy-pkuseg`, `pykakasi==2.3.0`, `gradio==6.8.0`, `pyloudnorm`, `omegaconf`.

- Bu bağımlılıkların lisansları **incelenmedi**. İnceleme, indirme onayından önce yapılmalıdır.
- `resemble-perth` sürümsüz bir git bağımlılığıdır: tekrarlanabilirlik ve tedarik zinciri riski. Commit'e sabitlenmeden kurulmamalıdır.
- `gradio` yalnız demo arayüzü içindir; Mergen'de sunucu başlatılmamalıdır.

### Bilinen kısıtlar ve notlar (resmi beyanlar)
- **Filigran:** üretilen her ses dosyası duyulamayan bir PerTh filigranı içerir (kaynağın beyanı).
- **Ses klonlama:** model, referans ses klibinden sıfır-atış ses klonlamayı destekler. Mergen'de **varsayılan olarak kapalıdır**; ses sahibinin açık, belgelenmiş rızası olmadan kullanılamaz ve ayrı bir karar gerektirir.
- **Varsayılan ses:** model kartı yalnız genel bir ifade içerir ("Prompts are sourced from freely available data on the internet"). Bu, yerleşik ses koşullandırmasının lisansını açıklamaz → `voiceAssetLicense: unresolved`.
- **Dil/aksan:** referans klibin dili, dil etiketiyle eşleşmelidir (kaynağın notu).
- **Sorumluluk reddi (kaynak):** "Don't use this model to do bad things."
- **Çıkış biçimi / örnekleme hızı:** incelenen sayfalarda belirtilmemiş.
- **VRAM/RAM gereksinimi:** kaynakta belirtilmemiş.

### Ticari / yayın kullanımı
MIT lisansı kod ve ağırlıklar için ticari kullanıma izin verir. Ancak (a) yerleşik sesin kökeni belgelenmediği, (b) bağımlılık lisansları incelenmediği için sağlayıcı **`not_approved`** kalır. Üçüncü taraf blog, forum veya API satıcısı iddiaları resmi lisans yerine kullanılmadı.

## 4. Edge-TTS
Karar B geçerlidir (`docs/EDGE-TTS-DECISION-RECORD.md`): bulut servisi, yayın için açık hak yok. Registry'de `disabled`; hiçbir koşulda yedek (fallback) olmaz.

## 5. Onay öncesi çözülmesi gerekenler (Chatterbox)
1. Yerleşik/varsayılan sesin kökeni ve lisansı için resmi yanıt veya belge; yoksa lisansı açık, rızası belgelenmiş bir referans ses kararı.
2. Bağımlılık lisans envanteri ve `resemble-perth` için commit sabitlemesi.
3. Kesin kaynak commit'i ve ağırlık revizyonu; her dosya için SHA-256 ve boyut.
4. PerTh filigranının yayın/platform kuralları açısından değerlendirilmesi.
5. Çıkış biçimi ve örnekleme hızının doğrulanması.

## 6. Kurulum kapısı incelemesi — 2026-10-04 (sonuç: **GEÇMEDİ; indirme/kurulum yapılmadı**)
İzole kurulum + çevrimdışı benchmark görevi için ön koşullar yalnız resmi kaynaklardan, salt-okunur doğrulandı. Hiçbir model, ağırlık veya paket indirilmedi; yeni Python ortamı oluşturulmadı; sentez yapılmadı.

### Sabitlenen kimlikler
| Öğe | Değer |
|---|---|
| Kod deposu | `https://github.com/resemble-ai/chatterbox` |
| Kod commit'i (ana dal ucu) | `5de7a54aa4e5e2baadb0182dde554908b48b85c2` (2026-07-21), ağaç `b2a176d0663471e9543e0f0e55e45b171ebb94c7` |
| Çok dilli v3 yayını commit'i | `65b18437192794391a0308a8f705b1e33e633948` (2026-06-10) |
| Son git etiketi | `v0.1.2` (`eb90621`); ana dal etiketsiz |
| Kod lisansı | MIT |
| Model deposu | `https://huggingface.co/ResembleAI/chatterbox` |
| Model revizyonu | `5bb1f6ee58e50c3b8d408bc82a6d3740c2db6e18` (son değişiklik 2026-06-10) |
| Ağırlık lisansı | MIT (model kartı) |
| Filigran kitaplığı | `https://github.com/resemble-ai/Perth`, commit `ff1c8ac55a976971245cdd53c18d6131ca00d993` (2026-09-02), MIT |

### Model dosyaları (model deposu API'si; boyut bayt, SHA-256 LFS özeti)
| Dosya | Boyut | Kaynak SHA-256 |
|---|---|---|
| `t3_mtl23ls_v3.safetensors` | 2143989928 | `5abca8321ede76f8e61f1cc0d19aea6c946b28871017ce8726f8a69203f05953` |
| `t3_mtl23ls_v2.safetensors` | 2143989752 | `b1237586127ce98e7800a68e49938eb5092846862aabcb6e17b2fda7889a6c75` |
| `s3gen_v3.safetensors` | 1056381804 | `4a46190f3dccc2230fbb3488a930bccc925862ee68f2662433dfcfe93ce6c2cb` |
| `s3gen_v3.pt` | 1056903694 | `f7abce4b196dae2d08d9296cbebc6521b046079577643b42a19a03499d08721e` |
| `s3gen.safetensors` | 1056484620 | `2b78103c654207393955e4900aac14a12de8ef25f4b09424f1ef91941f161d4e` |
| `s3gen.pt` | 1057165844 | `9b9ff07e60b20c136e2b1b3d7563a24604e8d2c4c267888d1ee929dd0151d2a3` |
| `ve.safetensors` | 5695784 | `f0921cab452fa278bc25cd23ffd59d36f816d7dc5181dd1bef9751a7fb61f63c` |
| `ve.pt` | 5698626 | `4b16d836bc598509860f6fa068165a8bb5e9ac84f05582dfcf278a5a372879f1` |
| `conds.pt` (yerleşik ses koşullandırması) | 107374 | `6552d70568833628ba019c6b03459e77fe71ca197d5c560cef9411bee9d87f4e` |
| `grapheme_mtl_merged_expanded_v1.json` | 69989 | kaynak SHA-256 yayımlamıyor (LFS dışı) |
| `mtl_tokenizer.json` | 68125 | kaynak SHA-256 yayımlamıyor |
| `Cangjie5_TC.json` | 1920163 | kaynak SHA-256 yayımlamıyor |
| `tokenizer.json` | 25470 | kaynak SHA-256 yayımlamıyor |

Kaynak koddaki yükleyici notları (`mtl_tts.py`, ana dal): depo revizyonu `main` olarak verilir (sabit değil); varsayılan T3 dosyası `t3_mtl23ls_v2.safetensors`, v3 isteğe bağlıdır; `ve.pt` ve `s3gen.pt` pickle biçimindedir. Kurulumda revizyon sabitlenmeli ve hangi dosya kümesinin kullanılacağı açıkça seçilmelidir.

### Doğrudan bağımlılıklar (PyPI beyanı)
| Paket | Sürüm | Lisans beyanı |
|---|---|---|
| `torch` | 2.6.0 | BSD-3-Clause |
| `torchaudio` | 2.6.0 | BSD |
| `transformers` | 5.2.0 | Apache-2.0 |
| `diffusers` | 0.29.0 | Apache-2.0 |
| `librosa` | 0.11.0 | ISC |
| `conformer` | 0.3.2 | MIT |
| `safetensors` | 0.5.3 | Apache-2.0 |
| `pykakasi` | 2.3.0 | **GPL-3.0-or-later** (yerel kullanımda uygun; dağıtımda yükümlülük) |
| `gradio` | 6.8.0 | Apache-2.0 (yalnız demo arayüzü; gerekmemeli) |
| `resemble-perth` | git `master` → önerilen sabit: `ff1c8ac5…` | MIT |
| `s3tokenizer` | **sabit değil** (güncel 0.3.0) | Apache-2.0 |
| `spacy-pkuseg` | **sabit değil** (güncel 1.0.1) | MIT |
| `pyloudnorm` | **sabit değil** (güncel 0.2.0) | MIT |
| `omegaconf` | **sabit değil** (güncel 2.3.1) | BSD |
| `numpy` | aralık (`>=1.24,<2.0`, Python < 3.13) | BSD-3-Clause ve ekleri |

Geçişli (transitive) bağımlılıklar kilitlenmedi ve lisansları incelenmedi; bu, paket dizininden çözümleme çalıştırmayı gerektirir ve kapı geçmeden yapılmadı.

### Filigran (PerTh)
- `generate()` içinde her çıktıya koşulsuz uygulanır; kaynak kodda kapatma parametresi yoktur.
- Kaynak, filigranı "duyulamaz" ve dönüşümlere dayanıklı olarak tanımlar; kaldırılmasına ilişkin bir izin veya yasak ifadesi incelenen sayfalarda yoktur.
- Kaldırma veya maskeleme denenmedi ve denenmeyecek. Ürün etkisi: bu sağlayıcıyla üretilen her ses, yapay üretim olarak tespit edilebilir; yayın bağlamlarında bu durum açıklanmalıdır.

### Kapı sonucu
| Madde | Sonuç |
|---|---|
| Kesin kod commit'i | geçti |
| Kesin model revizyonu | geçti |
| Dosya listesi ve beklenen boyutlar | geçti |
| Kaynak SHA-256 | büyük dosyalar için var; 4 küçük JSON dosyası için yok (belgelendi) |
| Ses varlığı lisansı | **GEÇMEDİ — `VOICE_ASSET_LICENSE_UNRESOLVED`**: `conds.pt` MIT etiketli depoda dağıtılıyor, ancak yerleşik sesin kim olduğu, kaynağı ve rızası hiçbir resmi sayfada açıklanmıyor |
| Bağımlılık listesi/sürümleri sabit | **GEÇMEDİ — `DEPENDENCY_LICENSE_UNRESOLVED`**: 4 doğrudan bağımlılık sürümsüz; geçişli kapanım kilitlenmedi |
| Git bağımlılığı için kesin commit | aday commit belirlendi; kaynak `master` dalına işaret ediyor (kurulumda geçersiz kılınmalı) |
| Python 3.11 ve disk | geçti (3.11.16 yorumlayıcı mevcut; 813 GB boş) |
| GPU/CPU eşzamanlılık kuralı | **GEÇMEDİ**: Mergen ve ses sunucusu çalışıyor, boş RAM ~5.5 GB; ~3.2 GB ağırlık + çalışma zamanı için bakım penceresi gerekir ve Mergen'i kapatmak ayrı onay ister |
| Depolama kökleri (repo dışı) ve temizlik kuralı | tanımlanabilir; kapı geçmediği için oluşturulmadı |
| İndirme kaynağı yalnız resmi adresler | tanımlı (kod deposu, model deposu, paket dizini) |

### Kapının geçmesi için gereken kararlar
1. **Ses varlığı:** yerleşik `conds.pt` sesinin yalnız çevrimdışı, dahili benchmark için kullanılmasına açık kullanıcı onayı (çıktı dağıtılmaz, yayınlanmaz); veya sağlayıcıdan sesin kökeni ve lisansı hakkında yazılı açıklama.
2. **Bağımlılık kilidi:** yalnız çözümleme yapan (kurulumsuz) bir kilit adımına onay; ardından kilit dosyasındaki her paketin lisansının incelenmesi.
3. **Bakım penceresi:** benchmark süresince Mergen ve yerel ses sunucusunun kapatılmasına ve sonrasında resmi yeniden başlatmaya onay; veya süreçler açıkken yalnız CPU'da, bellek sınırıyla denemeye onay (başarısız olma riskiyle).
4. **Dosya kümesi:** v3 safetensors dosyalarının mı, yükleyicinin varsayılanlarının mı kullanılacağı.
