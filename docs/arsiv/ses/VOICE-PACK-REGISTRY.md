# Voice Pack Registry (`voice-pack-registry/1`)

> Kod: `services/voice/pack-registry.js` · Veri: `config/voice-pack-registry.json` · HUD: `/voice-packs` (yalnız GET).
> Registry **tasarım düzeyindedir ve hiçbir sesi etkinleştirmez.** Canlı kapı `services/voice/policy.js` (`voice-policy/2`) olarak kalır.
> Yeni DB tablosu, migration, bağımlılık, model veya sunucu yoktur.

## 1. Alanlar
| Alan | Açıklama |
|---|---|
| `providerId`, `displayName`, `providerVersion` | Kimlik ve sürüm |
| `installed` | Yerelde kurulu mu |
| `codeLicense`, `weightsLicense`, `voiceAssetLicense`, `dependencyLicenses` | Ayrı ayrı; SPDX kimliği veya `unresolved` |
| `sourceUrl`, `weightsUrl`, `sourceRef` | Resmi kaynak ve sabitlenen etiket/commit |
| `modelFiles[] {name, bytes, sha256}` | Model dosyası boyutu ve hash'i |
| `manifestVerification` | `verified | missing | mismatch` |
| `upstreamLocales` | Kaynağın resmi dil listesi (kalite beyanı değildir) |
| `supportedVoices`, `locales{} {status, voice, voiceLocale, benchmark, nativeReview}` | Dil başına durum ve varsayılan ses |
| `approvalStatus` | `candidate | license_reviewed | benchmarked | approved_preview | approved_assistant | approved_video_canary | approved_render | disabled | revoked` |
| `limits {maxChars, maxChunks, maxDurationSec, timeoutMs}` | İstek sınırları |
| `costClass`, `hardwareProfile` | Maliyet sınıfı ve donanım profili (`measured: false` ise ölçüm yok) |
| `qualityThreshold` | Bağlam başına kalite eşiği |
| `benchmarkStatus` | `not_run` vb. |
| `voiceCloning`, `crossLocaleVoices`, `fallbackFor` | Her zaman `false`, `false`, `[]` olmalı |
| `rollbackTarget`, `knownRestrictions` | Geri dönüş hedefi ve bilinen kısıtlar |

## 2. Bugünkü kayıtlar
| Sağlayıcı | Durum | Kurulu | Lisans | Manifest | Onaylı diller |
|---|---|---|---|---|---|
| `kokoro_local` | `approved_preview` | evet | çözüldü | `verified` | `en` |
| `chatterbox_multilingual` | `candidate` | **evet** (2026-10-04, `experimental_local_only`) | **çözülmedi** | `verified` | yok (registry); yerel kullanım ayrı politika ile açık |
| `edge_tts` | `disabled` | hayır | çözülmedi | `missing` | yok |

## 3. Bağlam ayrımı
| Bağlam | Gerekli durum | Kodda açık | Niyet | Onay | Kalıcılık | Bütçe | Denetim |
|---|---|---|---|---|---|---|---|
| `explicit_user_hud_preview` | `approved_preview` | **evet** | HUD'de açık kullanıcı tıklaması, istek başına | sağlayıcı + dil önizleme için onaylı | yok (bellek, oynatma sonrası atılır) | 400 karakter / 4 parça / 30 sn | neden kodu + metin özeti konsolda; metin saklanmaz |
| `assistant_explicit_voice_reply` | `approved_assistant` | hayır | kullanıcı o turda sesli yanıt istedi; asla otomatik | benchmark + ana dili incelemesi sonrası dil başına ayrı onay | yok | yanıt başına ve günlük sınır (etkinleştirmede belirlenir) | yanıt başına denetim kaydı |
| `approved_video_canary` | `approved_video_canary` | hayır | kullanıcının canary olarak onayladığı tek video | içerik kimliği, dil, sağlayıcı ve senaryo özetini adlandıran onay kaydı | yalnız geçici render dosyaları | onay başına tek öğe; içerik ön kontrolü bütçesi `ok` | onay + proof + ön kontrol bileti |
| `approved_video_render` | `approved_render` | hayır | onaylı içerik için video hattı render'ı | içerik ön kontrolü + render onayı | mevcut video çıktı kökü | tanımlı ve limit içinde bütçe | proof + denetim; geri alma hedefi |
| `publish_or_export_context` | — | hayır | dışa aktarma, yükleme, yayın | öğe başına ayrı yayın onayı; render onayı bunu kapsamaz | dış | — | onay + proof + denetim |

Kodda yalnız önizleme bağlamı açıktır (`enabledInCode`). Diğer bağlamlar, registry dosyası "onaylı" dese bile `VOICE_PACK_CONTEXT_NOT_ENABLED` ile reddedilir: JSON düzenleyerek etkinleştirme yapılamaz. Hiçbir bağlam kendiliğinden başlamaz (`autoStart: false`).

## 4. Seçim politikası (fail-closed)
| Durum | Neden kodu |
|---|---|
| Registry yok / bozuk / geçersiz | `VOICE_PACK_REGISTRY_INVALID` |
| İstek geçersiz | `VOICE_PACK_REQUEST_INVALID` |
| Bilinmeyen sağlayıcı | `VOICE_PACK_PROVIDER_UNKNOWN` |
| `disabled`, `revoked` veya `edge_tts` | `VOICE_PACK_PROVIDER_DISABLED` |
| Bilinmeyen dil | `VOICE_PACK_LOCALE_UNKNOWN` |
| Dil bu sağlayıcıda onaylı değil | `VOICE_PACK_LOCALE_NOT_APPROVED` |
| Lisanslardan biri çözülmemiş | `VOICE_PACK_LICENSE_UNRESOLVED` |
| Manifest/hash eksik | `VOICE_PACK_MANIFEST_MISSING` |
| Kurulu değil | `VOICE_PACK_PROVIDER_NOT_INSTALLED` |
| Bilinmeyen bağlam | `VOICE_PACK_CONTEXT_UNKNOWN` |
| Bağlam kodda açık değil | `VOICE_PACK_CONTEXT_NOT_ENABLED` |
| Sağlayıcı bu bağlam için onaylı değil / canlı politika tanımıyor | `VOICE_PACK_CONTEXT_NOT_APPROVED` |
| Dışa aktarma / yayın | `VOICE_PACK_PUBLISH_BLOCKED` |
| Ses klonlama, referans ses, speaker embedding | `VOICE_PACK_VOICE_CLONING_BLOCKED` |
| Sesin başka dilde kullanımı | `VOICE_PACK_CROSS_LOCALE_BLOCKED` |
| Yedek sağlayıcı isteği | `VOICE_PACK_FALLBACK_BLOCKED` |
| Uygun sağlayıcı yok | `VOICE_PACK_NO_PROVIDER` |

- `select({locale, context})` uygun sağlayıcı bulamazsa **engeller**; başka sağlayıcıya, başka dile veya Edge-TTS'e düşmez.
- Bugünkü 12 dil × 5 bağlam matrisinde tek izinli sonuç: `en` + `explicit_user_hud_preview` + `kokoro_local`.
- Registry, `policy.js`'nin tanımadığı bir sağlayıcıya veya bağlama izin veremez (çift kontrol).
- Doğrulama: onaylı durumdaki bir kayıt lisansı çözülmemiş, manifesti eksik veya kurulu değilse registry'nin tamamı geçersiz sayılır.

## 5. Değişmeyenler
- `voice-policy/2`, locale kuralları, önizleme sınırları, içerik ön kontrolü, Trend Radar erteleme politikası.
- Kokoro: yalnız açık İngilizce HUD önizlemesi. Edge-TTS: kapalı, yedek değil.
- Video seslendirme, render, export, publish: engelli.

## 6. HUD
`/voice-packs`: salt-okunur durum sayfası. Sağlayıcı kartları (rol, kurulum, lisans incelemesi, benchmark, kapsama), 12 dil tablosu ve etkinleştirme durumu. İndirme, kurulum, bağlantı, önizleme veya sentez kontrolü yoktur; tek istek `GET /api/voice-pack/status`. Canlı süreçte route bir sonraki olağan yeniden başlatmada yüklenir.

## 7. Güncelleme — 2026-10-04: Chatterbox deneysel yerel kurulum
- Aday sağlayıcı kuruldu ve manifesti doğrulandı (`config/chatterbox-manifest.json`), ancak registry durumu `candidate` olarak kaldı: lisans incelemesi ve dil başına benchmark/ana dili incelemesi tamamlanmadı. Registry seçim politikası bu sağlayıcı için hâlâ `VOICE_PACK_LICENSE_UNRESOLVED` döndürür.
- Yerel kullanım, kullanıcının açık kararıyla **ayrı** bir politika üzerinden açıldı: `chatterbox-local-policy/1` (`docs/CHATTERBOX-EXPERIMENTAL-LOCAL-POLICY.md`). Canlı sağlayıcı kimliği `chatterbox_local`.
- Bu bölümün üstündeki "bugün tek izinli sonuç: `en` + önizleme + `kokoro_local`" ifadesi registry seçimi için geçerlidir; deneysel yerel politika 12 dilde açık HUD ses denemesine izin verir.
- Dil başına durum: 12 dilde teknik duman testi geçti (tek kısa cümle); kalite puanı girilmedi → `benchmark: not_run`, `nativeReview: not_done`.

## 8. Güncelleme — 2026-10-04: Kokoro-only
- Canlı politika `voice-policy/3`. `kokoro_local` registry durumu `approved_assistant`; onaylı diller: en, es, fr, pt, it, ja, zh (Hintçe canlı politikada etkin, 12 dil hedef listesinin dışında).
- `assistant_explicit_voice_reply` bağlamı kodda açık; video bağlamları registry düzeyinde hâlâ kapalı (render hattı bağlı değil).
- `chatterbox_multilingual`: `experimental_disabled` → seçim `VOICE_PACK_PROVIDER_DISABLED`. §7'deki "deneysel yerel politika 12 dilde açık HUD ses denemesine izin verir" ifadesi artık geçerli değildir.
- `edge_tts`: `disabled`.
