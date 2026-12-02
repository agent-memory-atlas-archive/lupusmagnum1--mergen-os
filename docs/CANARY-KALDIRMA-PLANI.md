# Eski kısa video deneme hattının ("canary") kaldırılması — plan

> Kullanıcı kararı (2026-10-17): "Eski kısa video deneme hattı şu an gereksizse ve yeni hat düzgün çalışıyorsa eskiyi kaldıralım; tüm videolarda sesimiz aynı olsun."
> Koşul doğrulandı (canlı DB yalnız okundu): etkin günlük video işlerinin hepsi (#6, #7, #8, #19, #20, #26) `studio_create` kullanıyor; eski hatta giden tek iş #9 "Günlük içerik hattı" (`content_render`) **kapalı**. `video_canary_render` yalnız 1 kez (2026-10-05), `video_studio_render` 4 kez onaylanıp başarıyla bitti (son 2026-10-12).
> Ses birliği zaten sağlandı (`c2c1593`): Studio/uzun video her zaman seçili Supertonic sesi; Kokoro video seçeneği yok. Bu plan yalnız kod temizliğidir.

## Bitti (2026-10-17, sekizinci oturum: adımlar 1–6 tamam)
- `8b47eb0` adım 1 · `4db210d` adım 2 · `33bb73b` adım 3 · `f67d0a6` adım 4 · `62f12bc` adım 5 · adım 6 belgeler (bu commit). Tam paket 869/869.
- Plan dışı küçük farklar: `services/video/quality-contract.js` da silindi (yalnız canary kullanıyordu); `video_canary_render` jobs/EXACT_BOUND satırları adım 1 yerine adım 4'te (araç dururken kalıcı izne açılmasın); Kokoro özeti (`studio-provenance.manifestFor`) adım 4'te kapandı (canary-tool silinince); YouTube kurulum rehberi ucu `/api/youtube/wizard` `routes-ops.js`'e taşındı (sayfası yok, uç duruyor).
- `030bdf0` ffprobe yardımcıları `services/video/ffprobe.js`'e taşındı (köken kaydı ve yetenek tablosu artık `canary-pipeline.js`'e bağlı değil).

## Silinecekler
- `services/video/canary-{budget,draft,execution-adapter,gate-token,lifecycle,narration-input,pipeline,plan,reservation,scene-manifest,tool}.js` (1488 satır).
- `services/video/auto-render.js` (`NON_ENGLISH` düzenli ifadesi `studio-render.js`'e taşınır; `check()` kullanıyor).
- `services/hud/routes-video-launch.js`, `apps/hud/video-launch.html` ve `hud-server.js` `ROUTE_MODULES` içindeki `'video-launch'` (**dosya CRLF**, Edit aracıyla).
- `services/video-quality.js` (yalnız canary çalışma alanını okur); `/video-quality` ve `/api/video-quality` rotaları (`routes-ops.js`); `apps/hud/insights.html` içindeki video kalitesi bölümü (iş maliyeti bölümü kalır).
- `services/youtube-binding.js` ve `activation-tools.js` içindeki `youtube_bind_upload` (canary çıktısını içeriğe bağlar). **Kalır:** `youtube_purpose_enable`, `trade_paper_session`, `enabledPurposes`, `orderGate`, `effectiveRisk` (trader ve youtube.js kullanıyor). `/activation` sayfası ve `routes-ops.js` 49–60 bağlama kısmı uyarlanır.
- `studio/canary_bridge.py`, `studio/studio.py` içindeki `_CANARY` dalları (satır ~104, 155, 779, 950–956) ve artık ulaşılamayan Kokoro video dalı (`if voice == "mergen":` → `voice.py` `mv.synth`).
- Testler: `canary-execution`, `canary-real-adapter`, `canary-runnable-pipeline`, `video-canary` (+ etkilenenler güncellenir). **`workflow-canary-runner` ve `services/operator/canary.js` FARKLI şeydir (iş akışı provası) — kalır.**
- `data/videos/_canary` kullanıcı verisidir: **silinmez.**

## Değişecekler
- `tools.js`: `video_canary_render` aracı çıkar; `content_render` fikrin başlığıyla Studio'ya yönlendirilir (`studio.create({ channel, topic })`, niş → kanal); `youtube_publish` açıklamasındaki "Kokoro" metni.
- `jobs.js` `video_canary_render` satırı; `standing-approvals.js` `EXACT_BOUND`; `agent.js` 131 yorumu.
- `render-backlog.js`: storyboard'u olmayan kısa senaryolu fikir için `auto-render` yerine `BACKLOG_NEEDS_STUDIO` (toplu yeniden sunma 31 fikirde 31 model çağrısı yapmasın); `pending()` sorgusundan `video_canary_render`.
- `capability-matrix.js`: canary satırları (`f.canary`, satır 14, 25, 61).
- `routes-ops.js` 53: canary iş listesi.
- `youtube-contract.js`: `NARRATION_CONTEXTS` yalnız `studio_render`; `NARRATION_PROVIDERS` yalnız `supertonic_local`; `studio-provenance.manifestFor` Kokoro dalı.
- HUD: tepsideki "Video Launch" ve "Video Quality" girişleri ve simgeleri (`t-launch`, `t-quality`), `hud-vnext.js` `TGROUPS` "Video" grubu, `hud-keys.js` kısayolları; sabitleyen testler (`hud-density-nav` 32→30, `hud-vnext` 27/32, `hud-keys`).
- **Değişmeyecek ortak sözleşmeler:** `render-gate.js`, `narration-contract.js` (Studio/uzun video kullanıyor; `APPROVAL_TOOL` adı kalır → onaylanamaz → fail-closed), `voice/policy.js`, `content-preflight.js`.
- Belgeler: CLAUDE.md §9'a satır ("2026-10-17: kısa video deneme hattı (canary) kaldırıldı; geri getirilmez"), `docs/VIDEO-CANARY-CONTRACT.md` başına "emekli", `STUDIO-RENDER.md`, `IMPLEMENTATION-STATUS.md`.

## Sıra (her biri ayrı commit, her adımda `npm test`)
1. Bağlantıları kes: `content_render` yönlendirmesi, `render-backlog`, `studio-render` `NON_ENGLISH`, `capability-matrix`, `routes-ops` canary satırları, `jobs` / `standing-approvals`.
2. HUD: Video Launch ve Video Quality sayfaları, rotaları, tepsi girişleri; testler.
3. `youtube_bind_upload` + `youtube-binding.js`; `/activation` uyarlaması.
4. Modülleri ve testleri sil; `studio.py` canary ve Kokoro video dalı; `canary_bridge.py`.
5. Sözleşme: yalnız `supertonic_local` / `studio_render`.
6. Belgeler.
