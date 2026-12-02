# YouTube yükleme bağlama — aktivasyon

> Durum (2026-10-06): kodda; **canlıda Mergen yeniden başlatılınca etkinleşir.** Bağlama yapılmadı; OAuth ve yükleme yok.

## Araç: `youtube_bind_upload` (risk: write)
Ortak kurallar: araç `internalOnly`'dir (ajana/LLM'e açılmaz); istek yalnız yerel HUD'daki `/activation` sayfasından (`POST /api/activation/request`) oluşturulur; aynı türden tek bekleyen istek olur; araç gövdesi birebir aynı argümanlı bekleyen onay yoksa çalışmaz (`ACTIVATION_APPROVAL_REQUIRED`); kill switch açıkken çalışmaz. Kod: `services/activation-tools.js`.

Onay isteği alanları: `contentId`, `videoJobId`, `artifactSha256`, `artifactBytes`, `provenanceHash`, `bindingHash`, `releaseLocalReview`, `privacyStatus: private`, `scope: youtube.upload`, `noPublicPublish: true`, `noUpload: true`.

Onaylanınca ne olur:
1. Çıktı dosyası yeniden ölçülür; köken ve içerik kaydıyla `docs/YOUTUBE-UPLOAD-BINDING.md` kurallarına göre yeniden doğrulanır. Onaydan sonra dosya, içerik veya köken değiştiyse uygulanmaz.
2. İçerik kaydına `video_url` (yerel dosya), seslendirme kökeni ve bağlama kaydı yazılır. Mevcut bayraklar korunur.
3. **Yükleme yapılmaz.** Yükleme, mevcut `youtube_publish` aracının ayrı onayıdır; o araç kanal bağlantısı, köken kapısı ve `private` görünürlük ister; `public` her durumda engellidir.

"Yalnız yerel inceleme" çıktısı (ilk canary videosu dahil) ancak istekte **serbest bırakma** kutusu işaretlenirse bağlanır; bu karar o içerik ve o dosya özetine bağlıdır.

## Kalan adımlar (sırayla)
1. Mergen'i yeniden başlatın. 2. `/activation` → bağlama isteği → Onaylar'da onay. 3. Kanalı kendiniz bağlayın. 4. Private yükleme için ayrı onay.

## Uygulanmayanlar
- HUD'da ayrı bir "private yükleme isteği" formu yok; yükleme isteği mevcut araç yolundan oluşturulur.
- Bağlamayı geri alan araç yok (elle: içerik kaydındaki `video_url` ve `qc.upload_binding` alanları).
