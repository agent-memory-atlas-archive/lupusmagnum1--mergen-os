# YouTube yükleme bağlama sözleşmesi

> Durum (2026-10-06): saf sözleşme (`services/youtube-binding.js`, `youtube-upload-binding/1`). **Yükleme aracına bağlı değil**; OAuth, ağ çağrısı veya yükleme yapılmadı.

## Bağlama (`bindArtifact`)
Bir video çıktısı ancak şu üçü tutarlıysa bağlanır:
1. **Çıktı:** dosyadan ölçülen SHA-256 ve boyut, köken kaydındaki değerlerle birebir aynı.
2. **Köken:** kalite kapısı gerçek dosyadan geçmiş; render onayı tüketilmiş; yedek sağlayıcı yok; seslendirme kaydı mevcut `narrationProvenance` denetimini geçer (Kokoro, doğrulanmış manifest, onaylı bağlam).
3. **İçerik kaydı:** kimlik, başlık ve senaryo mevcut.

Reddetme kodları: `YT_BINDING_ARTIFACT_UNMEASURED`, `…_ARTIFACT_MISMATCH`, `…_PROVENANCE_REQUIRED`, `…_CONTENT_REQUIRED`, `…_QUALITY_GATE_REQUIRED`, `…_RENDER_APPROVAL_REQUIRED`, `…_FALLBACK_NOT_ALLOWED`, `…_CONTENT_SCRIPT_REQUIRED`, `…_LOCAL_REVIEW_ONLY` ve seslendirme köken kodları.

## Yerel inceleme çıktıları
"Yalnız yerel inceleme" olarak üretilmiş çıktı (`localReviewOnly`, `noUpload`, içerikte `local_only` / `approved_for_upload: false`) **ayrı bir yükleme kararı kaydı olmadan bağlanamaz** (`YT_BINDING_LOCAL_REVIEW_ONLY`). Karar kaydı içerik kimliğine ve çıktı özetine birebir bağlıdır.
İlk canary videosu (`content:57`) bu sınıftadır: bugünkü haliyle yüklenemez.

## Private yükleme onay şablonu (`privateUploadRequest`)
- Görünürlük her zaman `private`; `unlisted` → `YT_PRIVACY_PRIVATE_ONLY`, `public` → `YOUTUBE_PUBLIC_PUBLISH_BLOCKED`.
- Kapsam yalnız `youtube.upload`, amaç `private_upload_only`.
- Başlık bağlanan içerikle aynı olmalı; istek bağlama özetini taşır; tek kullanımlık; zamanlama ve yeniden deneme yok.
- Şablon hiçbir şey oluşturmaz; onay kuyruğuna yazmaz.

## Kalan adımlar
1. Kanalı kullanıcı bağlar (giriş ve izin).
2. Şablonun mevcut `youtube_publish` aracına ve onay kuyruğuna bağlanması (ayrı geliştirme).
3. Canary videosu yüklenecekse: içerik için ayrı yükleme kararı.
4. Birebir onaylı tek private yükleme.

## Güncelleme — 2026-10-06: araca bağlandı
- Bağlama artık `youtube_bind_upload` aracı ve onay kuyruğu üzerinden uygulanabilir: `docs/YOUTUBE-UPLOAD-BINDING-ACTIVATION.md`.
