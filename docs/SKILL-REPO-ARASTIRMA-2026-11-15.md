# Dış skill depoları taraması (2026-11-15)

Soru: YouTube/içerik üretimi için dışarıda Mergen'e katkı sağlayacak skill/depo var mı? Yöntem: web aramaları (4) + `Jakeschincariol/youtube-agent-skill` deposunun dosya ve betik taraması (kod çalıştırılmadı). Yıldız/son güncelleme değerleri üçüncü taraf dizinlerden; doğrulanmadı. **Hiçbiri kurulmadı, içe aktarılmadı.**

## Sonuç (kısa)
Mergen'de karşılığı zaten var; dışarıdan almak çoğunlukla tekrar olur. Gerçek boşluk iki yerde: **niş/rakip videolarını "kanal medyanına göre aykırılık katsayısıyla" sıralamak** (outlier) ve **salt-okunur kanal denetimi özeti**. İkisi de yeni özellik: önce kullanıcıya sunulur (`CLAUDE.md` §2b), bu belge karar için zemindir.

## `youtube-agent-skill` (MIT, 11 skill, 24 dosya, 32 KB)
Betikler yalnız `json`/`csv` kullanır; ağ, `subprocess`, `eval` yok; yayın yapmaz ("yazar, siz yüklersiniz"). Güvenli, ama Mergen karşılıkları:

| Skill | Mergen'deki karşılığı | Boşluk |
|---|---|---|
| yt-script (21 kanca) | `services/video/hook-library.js` (64 arketip, 10 koşu tekrar belleği), `script-quality.js` (profil, denetim, eleştirmen) | yok |
| yt-package (başlık+küçük resim çifti) | `tests/video-hook-thumb.test.js` kapsamı, `studio/longform.py` başlık kuralı | küçük: başlık/kanca çifti tutarlılığı ayrı denetlenmiyor olabilir |
| yt-retention | `services/video/retention.js`, `hook-perf.js` (3. sn tutma) | yok |
| yt-chapters | `services/longform.js` bölüm zaman damgaları | yok |
| yt-edit (ölü ses) | `services/video-edit.js` (sessizlik), `platform-qc.js` | yok |
| yt-shorts | `services/video/shorts-from-long.js` | yok |
| yt-seo, yt-comment | `content-engine.js`, `metadata-packager`, yorum okuma/yanıt taslağı | yok |
| yt-plan | `workflow-advisor`, haftalık optimizasyon, `crew.js` | yok |
| yt-viral (aykırılık katsayısı) | **yok** (`hook-perf` kendi kanalın medyanına göre log oranı hesaplar; rakip/niş sıralaması yok) | **var** |
| yt-audit (kanal denetimi) | **yok** (yalnız HUD/ui-act'te benzer ad) | **var** |

## Diğer depolar (yalnız liste; hiçbiri incelenmedi)
- YouTube: `AgriciDaniel/claude-youtube` (MIT, beta, orkestratör), `dgalarza/claude-code-workflows` youtube-strategy, `mohitagw15856/pm-claude-skills` (script, content-calendar), `kenneth-liao/ai-launchpad-marketplace` youtube-title, `charlie947/social-media-skills` youtube-thumbnail, `infranodus/skills` viral-videos, `manojbajaj95/claude-gtm-plugin` (hook, content).
- Kısa video/kanca/altyazı: `vyralcontent/content-skills` (7 skill; viral-hooks, captions-and-ctas), `aabrole/claude-video-thumbnail-skill` (MIT; Gemini görsel modeli ister), `cdeistopened/OpenEd-Vault` (altyazı), `openclaw/skills` content-creator-pro.
- Video üretimi: `remotion-dev/skills` (resmi Remotion en iyi uygulamalar), `affaan-m/everything-claude-code` (video-editing, Remotion 29 kural), `daxaur/openpaw` c-video-edit, `thatrebeccarae/claude-marketing` (remotion-video, sosyal strateji).
- Sosyal/pazarlama: `kkoppenhaver/cc-skills`, `coreyhaines31/marketingskills` (20 skill), `zubair-trabzada/ai-marketing-claude` (30 günlük takvim), `blacktwist/social-media-skills`.

## Kural
- Dış `SKILL.md` Mergen'e yalnız `/store` içe aktarmasıyla (kalkan + kum havuzu + onay) girer, araçları kullanıcı seçer; üçüncü taraf hesap/API anahtarı isteyen (Gemini/ManyMotions/Abracadabrax gibi) hizmetli skill'ler alınmaz.
- Remotion tabanlı skill'ler: Mergen Studio kendi Python/ffmpeg hattıyla çalışır, Remotion bağımlılığı eklenmez (yeni bağımlılık kullanıcı onayı ister).

## Yapılan küçük işler (kullanıcı onayı 2026-11-15: "ikisini de yap")
1. **Outlier sıralaması:** `growth-signals.js` içine salt-okunur, LLM'siz fonksiyon: verilen video listesini (başlık, izlenme, kanal medyanı) `izlenme / medyan` katsayısıyla sırala; sonuç yalnız öneri kartı.
2. **Kanal denetimi özeti:** `video_perf` + kanca başarımından salt-okunur "ilk 15 sn, tutarlılık, en iyi/kötü 3 video" metni.
