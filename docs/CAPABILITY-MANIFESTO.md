# Mergen Yetenek Manifestosu

> Bu dosya `scripts/capability-manifesto.js` ile çalışan Mergen'in `/api/capabilities` çıktısından üretilir; elle düzenlemeyin.
> Otomasyon: `scripts/hooks/post-commit` kuruluysa her commit sonrası çalışır ve yalnız durumlar değiştiyse ayrı bir commit atar.
> Engel ve koruma metinleri matristen İngilizce gelir. "Ölçüldü" olmayan satırlar kodda tanımlı davranışı yansıtır.

## 1. Özet
Mergen yerel-öncelikli kişisel AI operasyon sistemidir; üç rolü vardır: **gelir motoru** (içerik, video, ürün taslakları), **kişisel asistan** (brifing, takvim/e-posta okuma, öneriler) ve **ortak** (geliştirme ve operasyon desteği).
Şu anki mod: yerel render modu açık; kill switch kapalı.
Sayım: Etkin 9 · Etkin — onay gerekli 4 · Etkin — sizin girişiniz gerekli 1 · Etkin — yalnız sandbox 4 · Hazır — bağımlılık eksik 0 · Uygulanmadı 0.

## 2. Yetenek matrisi
| Alan | Durum | Anlamı | Engel / koruma |
|---|---|---|---|
| System / Shadow / Watchdog | `ACTIVE` | Etkin | Unregistered services are observed only; registered services restart automatically with a per-target cooldown and an hourly cap (no approval step) |
| PC Use | `ACTIVE_APPROVAL_GATED` | Etkin — onay gerekli | Human-invoked visible sessions only; each plan needs approval; scheduled channels are refused |
| Trend Radar | `ACTIVE` | Etkin | Reads, ranks and drafts only; no automatic render, upload or publish |
| Content | `ACTIVE` | Etkin | Claim safety and content preflight before any video step |
| Video Shortform | `ACTIVE_SANDBOX_ONLY` | Etkin — yalnız sandbox | Exact single-use approval; local render mode, approved narration and a one-time render ticket are still required |
| Video Longform | `ACTIVE_SANDBOX_ONLY` | Etkin — yalnız sandbox | Exact single-use approval; local render mode, approved narration and a one-time render ticket are still required |
| Kokoro | `ACTIVE` | Etkin | Approved contexts only; no fallback voice |
| Quality / ffprobe | `ACTIVE` | Etkin | Format, duration, audio and size checks; a failed check rejects the artifact |
| YouTube | `ACTIVE_HUMAN_LOGIN_REQUIRED` | Etkin — sizin girişiniz gerekli | No channel connected · Initial scope: youtube.upload only |
| Social | `ACTIVE_APPROVAL_GATED` | Etkin — onay gerekli | Accounts connect through Composio (off until you connect them) · Drafts stay local; every post or DM needs your exact approval |
| Revenue | `ACTIVE_SANDBOX_ONLY` | Etkin — yalnız sandbox | Products stay draft_not_for_sale · A Gumroad listing is created only as a draft and only with your approval; checkout and payment are blocked |
| Connectors | `ACTIVE_APPROVAL_GATED` | Etkin — onay gerekli | Read tools run directly (62); write and communication tools need approval (31) |
| Personal Assistant | `ACTIVE` | Etkin | Briefings and suggestions are read-only; sending needs approval |
| Trade | `ACTIVE_SANDBOX_ONLY` | Etkin — yalnız sandbox | Live execution not implemented · Paper orders only; risk limits and kill switch apply |
| Skill Factory | `ACTIVE_APPROVAL_GATED` | Etkin — onay gerekli | Drafts run in a sandbox first; after your approval a skill goes live within a daily cap; publishing, trade and deleting still ask every time |
| Workflows | `ACTIVE` | Etkin | Tools called by a workflow pass the same approval queue |
| Budgets | `ACTIVE` | Etkin | Calls stop when a budget is exceeded |
| Security / kill switch | `ACTIVE` | Etkin | Kill switch, approval queue, audit trail |

## 3. Yapabildikleri
- **System / Shadow / Watchdog** — Unregistered services are observed only; registered services restart automatically with a per-target cooldown and an hourly cap (no approval step)
- **PC Use** (her eylem birebir onayla) — Human-invoked visible sessions only; each plan needs approval; scheduled channels are refused
- **Trend Radar** — Reads, ranks and drafts only; no automatic render, upload or publish
- **Content** — Claim safety and content preflight before any video step
- **Kokoro** — Approved contexts only; no fallback voice
- **Quality / ffprobe** — Format, duration, audio and size checks; a failed check rejects the artifact
- **Social** (her eylem birebir onayla) — Drafts stay local; every post or DM needs your exact approval
- **Connectors** (her eylem birebir onayla) — Read tools run directly (62); write and communication tools need approval (31)
- **Personal Assistant** — Briefings and suggestions are read-only; sending needs approval
- **Skill Factory** (her eylem birebir onayla) — Drafts run in a sandbox first; after your approval a skill goes live within a daily cap; publishing, trade and deleting still ask every time
- **Workflows** — Tools called by a workflow pass the same approval queue
- **Budgets** — Calls stop when a budget is exceeded
- **Security / kill switch** — Kill switch, approval queue, audit trail

## 4. Sınırlı olanlar ve yapamadıkları
- **Video Shortform** — Etkin — yalnız sandbox → Enable local render mode, prepare an approved narration request and obtain a one-time render ticket
- **Video Longform** — Etkin — yalnız sandbox → Enable local render mode, prepare an approved narration request and obtain a one-time render ticket
- **YouTube** — Etkin — sizin girişiniz gerekli: No channel connected → Connect the channel yourself (sign-in and consent)
- **Revenue** — Etkin — yalnız sandbox: Products stay draft_not_for_sale
- **Trade** — Etkin — yalnız sandbox: Live execution not implemented

Uygulanmamış alt yetenekler:
- **System / Shadow / Watchdog:** Installer verification, Update readiness inspection
- **YouTube:** Community post
- **Revenue:** Checkout provider, Customer delivery
- **Trade:** Live broker execution

Onay olsa da yapılmayanlar: herkese açık yayın, gerçek para ile trade, ödeme/tahsilat, toplu e-posta/DM, hesap oluşturma, CAPTCHA/2FA atlatma, kendi kodunu değiştirme, yedek (fallback) ses veya bulut sağlayıcısı.

## 5. Dış bağımlılıklar
- **YouTube:** kanalı sizin bağlamanız gerekir (giriş, 2FA, izin ekranı). İlk kapsam yalnız `youtube.upload`.
- **Binance:** API kurulumu sizin işinizdir; gerçek emir yolu uygulanmamıştır.
- **Kokoro yerel ses sunucusu:** Mergen ile birlikte otomatik başlar (`docs/KOKORO-AUTO-START.md`).
- **ffmpeg / ffprobe:** yerel kurulum (PATH).
- **Google Workspace / Composio:** bağlı hesaplar; yazma ve iletişim araçları onaylıdır.

## 6. Onay kapıları
- Yazma, dış ve para riskli her araç mevcut onay kuyruğundan geçer; onay **birebir** isteğe bağlıdır ve **tek kullanımlıktır**.
- Onay verilmiş çalışan bir iş için ikinci karar yok sayılır.
- Video render, private yükleme, bağlayıcı yazımı, yorum yanıtı ve paper oturumu ayrı ayrı onay ister; onay bir işten diğerine taşınmaz.

## 7. Güvenlik sınırları
- **Kill switch:** açıkken hiçbir araç çalışmaz.
- **Bütçe:** llm-daily 100 USD (ok) · llm-weekly 500 USD (ok) · llm-monthly 1000 USD (ok); aşımda LLM çağrıları durur.
- **Denetim:** her araç çağrısı ve onay kararı denetim kaydına yazılır.
- **Gizli değerler:** kasada tutulur; çıktıya, loga, hafızaya veya belgeye yazılmaz.

## 8. Güncelleme geçmişi
- 2026-10-06 · `0f3ed2b` · ilk üretim <!-- sig:system=ACTIVE;pcuse=ACTIVE_APPROVAL_GATED;trend=ACTIVE;content=ACTIVE;video_short=ACTIVE_SANDBOX_ONLY;video_long=ACTIVE_SANDBOX_ONLY;kokoro=READY_BUT_EXTERNAL_DEPENDENCY_MISSING;canary=READY_BUT_EXTERNAL_DEPENDENCY_MISSING;quality=ACTIVE;youtube=ACTIVE_HUMAN_LOGIN_REQUIRED;social=ACTIVE_SANDBOX_ONLY;revenue=ACTIVE_SANDBOX_ONLY;connectors=ACTIVE_APPROVAL_GATED;assistant=ACTIVE;trade=ACTIVE_SANDBOX_ONLY;skills=ACTIVE_SANDBOX_ONLY;workflows=ACTIVE;budgets=ACTIVE;security=ACTIVE -->
- 2026-10-06 · `4d8cdc6` · Kokoro: READY_BUT_EXTERNAL_DEPENDENCY_MISSING → ACTIVE <!-- sig:system=ACTIVE;pcuse=ACTIVE_APPROVAL_GATED;trend=ACTIVE;content=ACTIVE;video_short=ACTIVE_SANDBOX_ONLY;video_long=ACTIVE_SANDBOX_ONLY;kokoro=ACTIVE;canary=READY_BUT_EXTERNAL_DEPENDENCY_MISSING;quality=ACTIVE;youtube=ACTIVE_HUMAN_LOGIN_REQUIRED;social=ACTIVE_SANDBOX_ONLY;revenue=ACTIVE_SANDBOX_ONLY;connectors=ACTIVE_APPROVAL_GATED;assistant=ACTIVE;trade=ACTIVE_SANDBOX_ONLY;skills=ACTIVE_SANDBOX_ONLY;workflows=ACTIVE;budgets=ACTIVE;security=ACTIVE -->
- 2026-10-09 · `206e476` · Budgets: ACTIVE → READY_BUT_EXTERNAL_DEPENDENCY_MISSING <!-- sig:system=ACTIVE;pcuse=ACTIVE_APPROVAL_GATED;trend=ACTIVE;content=ACTIVE;video_short=ACTIVE_SANDBOX_ONLY;video_long=ACTIVE_SANDBOX_ONLY;kokoro=ACTIVE;canary=READY_BUT_EXTERNAL_DEPENDENCY_MISSING;quality=ACTIVE;youtube=ACTIVE_HUMAN_LOGIN_REQUIRED;social=ACTIVE_SANDBOX_ONLY;revenue=ACTIVE_SANDBOX_ONLY;connectors=ACTIVE_APPROVAL_GATED;assistant=ACTIVE;trade=ACTIVE_SANDBOX_ONLY;skills=ACTIVE_SANDBOX_ONLY;workflows=ACTIVE;budgets=READY_BUT_EXTERNAL_DEPENDENCY_MISSING;security=ACTIVE -->
- 2026-10-10 · `7f478ca` · Canary: READY_BUT_EXTERNAL_DEPENDENCY_MISSING → ACTIVE_APPROVAL_GATED <!-- sig:system=ACTIVE;pcuse=ACTIVE_APPROVAL_GATED;trend=ACTIVE;content=ACTIVE;video_short=ACTIVE_SANDBOX_ONLY;video_long=ACTIVE_SANDBOX_ONLY;kokoro=ACTIVE;canary=ACTIVE_APPROVAL_GATED;quality=ACTIVE;youtube=ACTIVE_HUMAN_LOGIN_REQUIRED;social=ACTIVE_SANDBOX_ONLY;revenue=ACTIVE_SANDBOX_ONLY;connectors=ACTIVE_APPROVAL_GATED;assistant=ACTIVE;trade=ACTIVE_SANDBOX_ONLY;skills=ACTIVE_SANDBOX_ONLY;workflows=ACTIVE;budgets=READY_BUT_EXTERNAL_DEPENDENCY_MISSING;security=ACTIVE -->
- 2026-10-16 · `a0b9098` · Budgets: READY_BUT_EXTERNAL_DEPENDENCY_MISSING → ACTIVE <!-- sig:system=ACTIVE;pcuse=ACTIVE_APPROVAL_GATED;trend=ACTIVE;content=ACTIVE;video_short=ACTIVE_SANDBOX_ONLY;video_long=ACTIVE_SANDBOX_ONLY;kokoro=ACTIVE;canary=ACTIVE_APPROVAL_GATED;quality=ACTIVE;youtube=ACTIVE_HUMAN_LOGIN_REQUIRED;social=ACTIVE_SANDBOX_ONLY;revenue=ACTIVE_SANDBOX_ONLY;connectors=ACTIVE_APPROVAL_GATED;assistant=ACTIVE;trade=ACTIVE_SANDBOX_ONLY;skills=ACTIVE_SANDBOX_ONLY;workflows=ACTIVE;budgets=ACTIVE;security=ACTIVE -->
- 2026-10-17 · `4eb0332` ·  <!-- sig:system=ACTIVE;pcuse=ACTIVE_APPROVAL_GATED;trend=ACTIVE;content=ACTIVE;video_short=ACTIVE_SANDBOX_ONLY;video_long=ACTIVE_SANDBOX_ONLY;kokoro=ACTIVE;quality=ACTIVE;youtube=ACTIVE_HUMAN_LOGIN_REQUIRED;social=ACTIVE_SANDBOX_ONLY;revenue=ACTIVE_SANDBOX_ONLY;connectors=ACTIVE_APPROVAL_GATED;assistant=ACTIVE;trade=ACTIVE_SANDBOX_ONLY;skills=ACTIVE_SANDBOX_ONLY;workflows=ACTIVE;budgets=ACTIVE;security=ACTIVE -->
- 2026-10-20 · `3f83468` · Kokoro: ACTIVE → READY_BUT_EXTERNAL_DEPENDENCY_MISSING <!-- sig:system=ACTIVE;pcuse=ACTIVE_APPROVAL_GATED;trend=ACTIVE;content=ACTIVE;video_short=ACTIVE_SANDBOX_ONLY;video_long=ACTIVE_SANDBOX_ONLY;kokoro=READY_BUT_EXTERNAL_DEPENDENCY_MISSING;quality=ACTIVE;youtube=ACTIVE_HUMAN_LOGIN_REQUIRED;social=ACTIVE_SANDBOX_ONLY;revenue=ACTIVE_SANDBOX_ONLY;connectors=ACTIVE_APPROVAL_GATED;assistant=ACTIVE;trade=ACTIVE_SANDBOX_ONLY;skills=ACTIVE_SANDBOX_ONLY;workflows=ACTIVE;budgets=ACTIVE;security=ACTIVE -->
- 2026-10-20 · `df8b541` · Kokoro: READY_BUT_EXTERNAL_DEPENDENCY_MISSING → ACTIVE <!-- sig:system=ACTIVE;pcuse=ACTIVE_APPROVAL_GATED;trend=ACTIVE;content=ACTIVE;video_short=ACTIVE_SANDBOX_ONLY;video_long=ACTIVE_SANDBOX_ONLY;kokoro=ACTIVE;quality=ACTIVE;youtube=ACTIVE_HUMAN_LOGIN_REQUIRED;social=ACTIVE_SANDBOX_ONLY;revenue=ACTIVE_SANDBOX_ONLY;connectors=ACTIVE_APPROVAL_GATED;assistant=ACTIVE;trade=ACTIVE_SANDBOX_ONLY;skills=ACTIVE_SANDBOX_ONLY;workflows=ACTIVE;budgets=ACTIVE;security=ACTIVE -->
- 2026-10-20 · `4d0cee4` · Connectors: ACTIVE_APPROVAL_GATED → ACTIVE_HUMAN_LOGIN_REQUIRED <!-- sig:system=ACTIVE;pcuse=ACTIVE_APPROVAL_GATED;trend=ACTIVE;content=ACTIVE;video_short=ACTIVE_SANDBOX_ONLY;video_long=ACTIVE_SANDBOX_ONLY;kokoro=ACTIVE;quality=ACTIVE;youtube=ACTIVE_HUMAN_LOGIN_REQUIRED;social=ACTIVE_SANDBOX_ONLY;revenue=ACTIVE_SANDBOX_ONLY;connectors=ACTIVE_HUMAN_LOGIN_REQUIRED;assistant=ACTIVE;trade=ACTIVE_SANDBOX_ONLY;skills=ACTIVE_SANDBOX_ONLY;workflows=ACTIVE;budgets=ACTIVE;security=ACTIVE -->
- 2026-10-20 · `5722f11` · Connectors: ACTIVE_HUMAN_LOGIN_REQUIRED → ACTIVE_APPROVAL_GATED <!-- sig:system=ACTIVE;pcuse=ACTIVE_APPROVAL_GATED;trend=ACTIVE;content=ACTIVE;video_short=ACTIVE_SANDBOX_ONLY;video_long=ACTIVE_SANDBOX_ONLY;kokoro=ACTIVE;quality=ACTIVE;youtube=ACTIVE_HUMAN_LOGIN_REQUIRED;social=ACTIVE_SANDBOX_ONLY;revenue=ACTIVE_SANDBOX_ONLY;connectors=ACTIVE_APPROVAL_GATED;assistant=ACTIVE;trade=ACTIVE_SANDBOX_ONLY;skills=ACTIVE_SANDBOX_ONLY;workflows=ACTIVE;budgets=ACTIVE;security=ACTIVE -->
- 2026-10-25 · `e7aa440` · Social: ACTIVE_SANDBOX_ONLY → ACTIVE_APPROVAL_GATED; Skill Factory: ACTIVE_SANDBOX_ONLY → ACTIVE_APPROVAL_GATED <!-- sig:system=ACTIVE;pcuse=ACTIVE_APPROVAL_GATED;trend=ACTIVE;content=ACTIVE;video_short=ACTIVE_SANDBOX_ONLY;video_long=ACTIVE_SANDBOX_ONLY;kokoro=ACTIVE;quality=ACTIVE;youtube=ACTIVE_HUMAN_LOGIN_REQUIRED;social=ACTIVE_APPROVAL_GATED;revenue=ACTIVE_SANDBOX_ONLY;connectors=ACTIVE_APPROVAL_GATED;assistant=ACTIVE;trade=ACTIVE_SANDBOX_ONLY;skills=ACTIVE_APPROVAL_GATED;workflows=ACTIVE;budgets=ACTIVE;security=ACTIVE -->
- 2026-11-05 · `995ece9` · Connectors: ACTIVE_APPROVAL_GATED → ACTIVE_HUMAN_LOGIN_REQUIRED <!-- sig:system=ACTIVE;pcuse=ACTIVE_APPROVAL_GATED;trend=ACTIVE;content=ACTIVE;video_short=ACTIVE_SANDBOX_ONLY;video_long=ACTIVE_SANDBOX_ONLY;kokoro=ACTIVE;quality=ACTIVE;youtube=ACTIVE_HUMAN_LOGIN_REQUIRED;social=ACTIVE_APPROVAL_GATED;revenue=ACTIVE_SANDBOX_ONLY;connectors=ACTIVE_HUMAN_LOGIN_REQUIRED;assistant=ACTIVE;trade=ACTIVE_SANDBOX_ONLY;skills=ACTIVE_APPROVAL_GATED;workflows=ACTIVE;budgets=ACTIVE;security=ACTIVE -->
- 2026-11-05 · `f4dc289` · Connectors: ACTIVE_HUMAN_LOGIN_REQUIRED → ACTIVE_APPROVAL_GATED <!-- sig:system=ACTIVE;pcuse=ACTIVE_APPROVAL_GATED;trend=ACTIVE;content=ACTIVE;video_short=ACTIVE_SANDBOX_ONLY;video_long=ACTIVE_SANDBOX_ONLY;kokoro=ACTIVE;quality=ACTIVE;youtube=ACTIVE_HUMAN_LOGIN_REQUIRED;social=ACTIVE_APPROVAL_GATED;revenue=ACTIVE_SANDBOX_ONLY;connectors=ACTIVE_APPROVAL_GATED;assistant=ACTIVE;trade=ACTIVE_SANDBOX_ONLY;skills=ACTIVE_APPROVAL_GATED;workflows=ACTIVE;budgets=ACTIVE;security=ACTIVE -->
- 2026-11-06 · `beb2cb7` · Connectors: ACTIVE_APPROVAL_GATED → ACTIVE_HUMAN_LOGIN_REQUIRED <!-- sig:system=ACTIVE;pcuse=ACTIVE_APPROVAL_GATED;trend=ACTIVE;content=ACTIVE;video_short=ACTIVE_SANDBOX_ONLY;video_long=ACTIVE_SANDBOX_ONLY;kokoro=ACTIVE;quality=ACTIVE;youtube=ACTIVE_HUMAN_LOGIN_REQUIRED;social=ACTIVE_APPROVAL_GATED;revenue=ACTIVE_SANDBOX_ONLY;connectors=ACTIVE_HUMAN_LOGIN_REQUIRED;assistant=ACTIVE;trade=ACTIVE_SANDBOX_ONLY;skills=ACTIVE_APPROVAL_GATED;workflows=ACTIVE;budgets=ACTIVE;security=ACTIVE -->
- 2026-11-06 · `1d5a321` · Connectors: ACTIVE_HUMAN_LOGIN_REQUIRED → ACTIVE_APPROVAL_GATED <!-- sig:system=ACTIVE;pcuse=ACTIVE_APPROVAL_GATED;trend=ACTIVE;content=ACTIVE;video_short=ACTIVE_SANDBOX_ONLY;video_long=ACTIVE_SANDBOX_ONLY;kokoro=ACTIVE;quality=ACTIVE;youtube=ACTIVE_HUMAN_LOGIN_REQUIRED;social=ACTIVE_APPROVAL_GATED;revenue=ACTIVE_SANDBOX_ONLY;connectors=ACTIVE_APPROVAL_GATED;assistant=ACTIVE;trade=ACTIVE_SANDBOX_ONLY;skills=ACTIVE_APPROVAL_GATED;workflows=ACTIVE;budgets=ACTIVE;security=ACTIVE -->
