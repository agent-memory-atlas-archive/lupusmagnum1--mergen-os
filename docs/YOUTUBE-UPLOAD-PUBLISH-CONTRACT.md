# YouTube Upload / Publish Contract (`youtube-distribution/1`)

> Kod: `services/youtube-contract.js` (saf; ağ, DB, OAuth çağrısı yok). Gerçek yükleme mevcut `services/youtube.js` ve `youtube_publish` aracı üzerinden, mevcut onay kuyruğuyla yapılır.
> **Bu görevde gerçek OAuth bağlantısı, yükleme veya herkese açık yayın yapılmadı.**

## 1. Yükleme isteği — zorunlu alanlar (`validateUpload`)
| Alan | Kural | Kod |
|---|---|---|
| Bağlantı | `connected_upload_limited` | `YT_NOT_CONNECTED` |
| Hedef kanal kimliği | çözülmüş (`UC…`) | `YT_CHANNEL_UNRESOLVED` |
| Video iş kimliği | var ve onaylı | `YT_VIDEO_JOB_REQUIRED`, `YT_VIDEO_JOB_NOT_APPROVED` |
| Dosya özeti | SHA-256, doğrulanmış | `YT_ARTIFACT_HASH_REQUIRED`, `YT_ARTIFACT_NOT_VERIFIED` |
| Başlık | 5–100 karakter | `YT_TITLE_INVALID` |
| Açıklama | 20–4900 karakter | `YT_DESCRIPTION_INVALID` |
| Etiketler | en fazla 15 | `YT_TAGS_INVALID` |
| Dil / kategori | geçerli kod | `YT_LANGUAGE_INVALID`, `YT_CATEGORY_INVALID` |
| Gizlilik | `private | unlisted | public` | `YT_PRIVACY_INVALID` |
| Açıklama (disclosure) | sentetik medya + AI ses beyanı | `YT_DISCLOSURE_REQUIRED` |
| Küçük resim durumu | `none | ready | pending` | `YT_THUMBNAIL_STATE_INVALID` |
| Geri alma planı | `delete_video` veya `set_private` | `YT_ROLLBACK_PLAN_REQUIRED` |
| Zamanlanmış yayın | yok | `YT_SCHEDULED_PUBLISH_NOT_ALLOWED` |
| İddia / gizli değer | yasak iddia ve gizli değer yok | `YT_PROHIBITED_CLAIM`, `YT_SECRET_IN_METADATA` |

Varsayılan gizlilik: **`private`**.

## 2. Onay bağlama
- `uploadProposal` tam çözülmüş yükü (kanal, başlık, açıklama, etiketler, dil, kategori, gizlilik, dosya özeti, açıklama, küçük resim durumu, yayın zamanı, geri alma hedefi) ve SHA-256 özetini üretir.
- Onay bu özete bağlıdır. Kanal, başlık, açıklama, etiket, gizlilik veya dosya değişirse onay geçersizdir ve **yeni onay** gerekir (`YT_UPLOAD_APPROVAL_REQUIRED`).
- Onay yoksa, beklemedeyse veya başka bir araç içinse yükleme reddedilir.

## 3. Herkese açık yayın
| Koşul | Kod |
|---|---|
| Yükleme onayı var, ayrı yayın onayı yok | `YT_PUBLIC_REQUIRES_SEPARATE_APPROVAL` |
| Aynı onay iki amaçla kullanılmış | `YT_PUBLIC_REQUIRES_SEPARATE_APPROVAL` |
| İlk herkese açık yayın, kullanıcı teyidi yok | `YT_FIRST_PUBLIC_CONFIRMATION_REQUIRED` |
| İki ayrı onay + (ilk seferde) teyit | izinli |

## 4. Diğer kurallar
- Kill switch açıkken (veya durumu bilinmiyorken) her karar reddedilir: `YT_KILL_SWITCH_ACTIVE`.
- Otomatik yeniden deneme yok (`autoRetry: false`); zamanlanmış paylaşım yok.
- Silme / yayından kaldırma ayrı onay ister: `YT_DELETE_APPROVAL_REQUIRED`.
- Yükleme sonrası doğrulama (`verifyResult`): video kimliği, gizlilik, kanal kimliği, meta veri özeti, dosya özeti ve zaman damgası. Yanıt onaylanan içerikle eşleşmezse `verified: false`.

## 5. Bugün uygulanan davranış (`youtube_publish` aracı)
Mevcut araç `risk: external` olarak onay kuyruğundan geçer. Bu görevde araca şu kurallar eklendi:
| Durum | Sonuç |
|---|---|
| Gizlilik verilmemiş | `private` (önceki varsayılan `public` idi) |
| Gizlilik `public` | reddedilir: `YT_PUBLIC_REQUIRES_SEPARATE_APPROVAL` |
| Geçersiz gizlilik | `YT_PRIVACY_INVALID` |
| İçerik onaylı yerel seslendirme kaydı taşımıyor | reddedilir: `YT_VIDEO_JOB_NOT_APPROVED` |

Sonuçlar:
- Daha önce üretilmiş 20 "ready" video (eski bulut sesiyle) **yüklenemez**.
- Onaylı yerel seslendirme kaydı üreten video hattı henüz bağlı olmadığı için bugün **hiçbir içerik yüklenemez**.
- Herkese açık yayın yürütme yolu bağlı değildir. Asgari kapsam gizlilik değiştirmeye izin vermediğinden, v1'de herkese açık yapma adımı kullanıcının YouTube Studio'da yapacağı bir işlemdir; sözleşmedeki iki onaylı yol sonraki adımdır.

## 6. Sözleşme ile uygulama arasındaki fark (açık iş)
| Sözleşme maddesi | Uygulama durumu |
|---|---|
| Çözülmüş yük + özet ile onay bağlama | sözleşmede ve testlerde var; araç henüz bu özeti onay kaydına yazmıyor |
| Ayrı herkese açık yayın onayı | sözleşmede var; yürütme yolu yok (araç `public`'i reddeder) |
| Yükleme sonrası kanıt kaydı | `verifyResult` var; araç henüz proof kaydına bağlamıyor |
| Asgari kapsamlı, onay kapılı OAuth başlatma | `oauthProposal` var; HUD ucu yok |
| Silme / yayından kaldırma | sözleşmede var; asgari kapsamla API'den yapılamaz |

## 7. Kapsam dışı
Diğer platformlar · otomatik paylaşım · yorum yanıtı · DM · e-posta · reklam.

## 8. Güncelleme — 2026-10-04: Kokoro köken kapısı (`02759af`)
§5'teki "onaylı yerel seslendirme kaydı" koşulu artık Chatterbox'a değil **onaylı Kokoro seslendirmesine** bakar. Chatterbox devre dışı olduğundan geçerli sağlayıcı sayılmaz. Yükleme ve yayın **açılmadı**; OAuth başlatılmadı.

Kabul koşulları (`narrationProvenance`, içerik kaydındaki seslendirme kaydı üzerinden):
| Koşul | Ret kodu |
|---|---|
| Kayıt var | `YT_PROVENANCE_REQUIRED` |
| `provider: kokoro_local`; yedek/klon/karışım alanı yok | `YT_PROVENANCE_PROVIDER_NOT_APPROVED` |
| Manifest doğrulanmış ve özeti güncel manifestle aynı | `YT_PROVENANCE_MANIFEST_UNVERIFIED` |
| Bağlam `approved_video_canary` veya `approved_video_render` | `YT_PROVENANCE_CONTEXT_NOT_APPROVED` |
| Tüketilmiş onay kimliği + bağlama özeti | `YT_PROVENANCE_NARRATION_APPROVAL_REQUIRED` |
| Video iş kimliği | `YT_PROVENANCE_VIDEO_JOB_REQUIRED` |
| Kalite kapısı gerçek dosya üzerinde geçti | `YT_PROVENANCE_QUALITY_GATE_REQUIRED` |
| Dosya özeti kayıtla aynı | `YT_PROVENANCE_ARTIFACT_HASH_REQUIRED`, `YT_PROVENANCE_ARTIFACT_HASH_MISMATCH` |

`youtube_publish` aracının kapı sırası (`publishGate`):
| Durum | Sonuç |
|---|---|
| Gizlilik geçersiz | `YT_PRIVACY_INVALID` |
| Gizlilik `public` (her durumda, onay olsa bile) | `YOUTUBE_PUBLIC_PUBLISH_BLOCKED` (hata metni eski `YT_PUBLIC_REQUIRES_SEPARATE_APPROVAL` kodunu da içerir) |
| Köken koşulları sağlanmıyor | `YT_VIDEO_JOB_NOT_APPROVED [ayrıntı kodu]` |
| Kanal bağlı değil | `YOUTUBE_NOT_CONNECTED` |
| Bu çağrıyla birebir aynı argümanlı bekleyen onay yok | `YOUTUBE_UPLOAD_APPROVAL_REQUIRED` |
| Hepsi sağlanıyor | yalnız `private` / `unlisted` yükleme (gelecekteki akış) |

- Yükleme öncesi uzak dosya indirme yolu kaldırıldı; dosya yalnız yerelden okunur ve özeti hesaplanır.
- Bugün canlıda: YouTube bağlı değil; bu köken kaydını taşıyan içerik yok. Dolayısıyla hiçbir içerik yüklenemez.
- §6'daki açık işler (asgari kapsamlı bağlantı ucu, yükleme yürütmesinin sözleşmedeki `uploadDecision` ile birleştirilmesi) geçerliliğini korur.

## 9. Güncelleme — 2026-10-05: köken özeti
- Yürütme adaptörünün köken özeti, §8'deki seslendirme kaydını (`youtubeNarration`) üretir. Kayıt yalnız gerçek dosya üzerinde geçmiş kalite kapısıyla (`measuredFromRealArtifact: true`) kabul edilir; kuru çalışma çıktısı `YT_PROVENANCE_QUALITY_GATE_REQUIRED` ile reddedilir.
- Bu kaydı içerik kaydına yazan bir akış yoktur. Yükleme, OAuth ve herkese açık yayın kapalıdır; adaptör hiçbir YouTube çağrısı içermez.

## 10. Güncelleme — 2026-10-05: gerçek ölçüm
- Köken kaydındaki kalite alanı artık gerçek dosya ölçümüyle (ffprobe adaptörü: kap, süre, akışlar, çözünürlük, boyut, SHA-256, dış hedef işareti) doldurulabilir. Ölçüm adaptörü yalnız sahte süreçle sınandı; gerçek ölçüm yapılmadı.
- Kuru çalışma çıktısı yükleme kapısından geçmez. Herkese açık yayın her durumda engellidir. OAuth, yükleme ve yayın tamamen kapalıdır; boru hattında YouTube çağrısı yoktur.

## 11. Güncelleme — 2026-10-05: amaca bağlı kapsamlar (`a6eee5d`)
§6'daki "asgari kapsamlı bağlantı" açık işi kapandı. OAuth başlatılmadı; kanal bağlı değil.
| Amaç | Etkin | Kapsam | Yazma |
|---|---|---|---|
| `private_upload_only` (varsayılan) | evet | `youtube.upload` | Tek private yükleme, birebir onay |
| `analytics_readonly` | hayır | `yt-analytics.readonly` | Yok |
| `comments_readonly` | hayır | `youtube.readonly` | Yok |
| `single_comment_reply` | hayır | `youtube.force-ssl` | Tek yanıt, birebir hedef/metin onayı |
| `public_publish` | engelli | — | `YOUTUBE_PUBLIC_PUBLISH_BLOCKED` |
- Her amaç yükseltmesi ayrı karar, ayrı onay ve gerekirse yeni izin ekranı ister. Etkin olmayan amaç için bağlantı adresi üretilmez (`YT_PURPOSE_NOT_ENABLED`).
- Test modu etkinken yükleme yalnız `private` kabul eder; `unlisted` ve `public` reddedilir. Günlük limit: 1 yükleme, 1 bağlantı.
- Açık kalan: canary çıktısını içerik kaydına ve köken kaydına bağlayan akış; `uploadDecision` sözleşmesinin araca bağlanması.

## 12. Güncelleme — 2026-10-05 18:45
- Kanal hâlâ bağlı değil; durum `ACTIVE_HUMAN_LOGIN_REQUIRED`. OAuth çağrısı yapılmadı.
- İlk yerel canary videosu mevcut (`docs/PHASE-REPORTS/2026-10-05-first-real-local-canary-execution.md`), ancak bu çıktıyı içerik kaydına ve private yüklemeye bağlayan akış **uygulanmadı**; yükleme bu akış ve ayrı birebir onay olmadan yapılamaz.
- Private yükleme için kalan adımlar: (1) kullanıcı kanalı kendisi bağlar (yalnız `youtube.upload`), (2) çıktı–içerik–köken bağlama akışı yazılır, (3) birebir onaylı tek private yükleme.

## 13. Güncelleme — 2026-10-06: bağlama sözleşmesi
- Çıktı–içerik–köken bağlama ve private yükleme onay şablonu yazıldı: `docs/YOUTUBE-UPLOAD-BINDING.md`. Araca bağlama hâlâ açık.
- Analitik/yorum amaçlarının şablonları: `docs/YOUTUBE-ANALYTICS-COMMENTS-OAUTH.md`. Amaçlar etkin değil.

## 14. Güncelleme — 2026-10-06: bağlama aracı ve amaç etkinleştirme
- `youtube_bind_upload` ve `youtube_purpose_enable` araçları eklendi (onaylı, `internalOnly`). `scopesFor` artık ayrı onayla etkinleştirilmiş amaçları kabul eder; varsayılan bağlantı kapsamı (`youtube.upload`) ve `public` engeli değişmedi.
