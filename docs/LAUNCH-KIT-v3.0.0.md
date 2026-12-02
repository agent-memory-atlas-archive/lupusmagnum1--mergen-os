# Mergen OS v3.0.0 — Launch & Press Kit (Ready to Copy-Paste)

**Live Repository:** https://github.com/lupusmagnum1/mergen-os  
**Direct Windows Installer Release (10.4 MB ZIP + SHA-256):** https://github.com/lupusmagnum1/mergen-os/releases/tag/v3.0.0  
**License:** AGPL-3.0 + Commercial License  
**Rule:** Every claim below is backed by shipped code in `v3.0.0`. No external post or email is sent automatically — copy, review, and send directly.

---

## 1. TechCrunch Pitch Email (Press / Tips)

**To:** `tips@techcrunch.com` (and AI / developer-tools beat editors)  
**Subject:** `Show/Tip: Mergen OS — Open-source, local-first AI OS for Windows that asks before it acts`

**Body:**
> Hi TechCrunch team,
>
> Most AI agents today ask for full cloud access to your email, files, and desktop — and act without a safety net.
>
> Today I open-sourced **Mergen OS v3.0.0** (AGPL-3.0 + Commercial): a local-first AI operating system for Windows built around a simple rule — **it asks before it acts, remembers everything locally, and gives you a receipt and one-step undo.**
>
> What's live in v3.0.0 today:
> - **Unified Local Memory (`SQLite FTS5 + sqlite-vec`):** Hybrid search across live meeting transcripts, CRM accounts, tasks, and chat summaries — 100% on-device.
> - **Approval Queue & Safety Plane:** Every external action (emails, posts, commands) pauses for explicit approval, backed by a hardware-style kill switch, prompt-injection shield, and encrypted local vault (`scrypt + AES-256-GCM`).
> - **Nixy Desktop Notch + Live Meeting Whisper:** Dual-channel WASAPI loopback capture (works with Bluetooth headsets) that surfaces local memory cards in real time without sending raw audio to the cloud.
> - **3-Minute One-Click Windows Install:** Portable Node.js 24+ (SHA-256 verified), isolated Python `.venv`, and a modular first-run wizard (Personal / B2B Export / Creator / Developer).
>
> Repo: https://github.com/lupusmagnum1/mergen-os  
> Direct release ZIP: https://github.com/lupusmagnum1/mergen-os/releases/tag/v3.0.0
>
> Happy to share a 2-minute live walkthrough or answer any technical questions.
>
> Best,  
> Yasin

---

## 2. Hacker News — Show HN

**Title:**
`Show HN: Mergen OS – Local-first AI OS for Windows with SQLite FTS5+vec memory and approval queue`

**URL:**
`https://github.com/lupusmagnum1/mergen-os`

**First Comment (Maker Note):**
> Hi HN,
>
> I built Mergen OS because I wanted an AI assistant that could actually work across my local files, meetings, and daily ops on Windows — without silently sending emails, leaking secrets, or locking me into one cloud vendor.
>
> Every non-read action runs through a single pipeline: **intent → plan → risk/policy check → human approval → execution → receipt/evidence → rollback.**
>
> A few technical details from v3.0.0:
> - **Storage & Memory:** Built on Node.js 24's built-in `node:sqlite` + `sqlite-vec` + `FTS5`. Meeting transcripts (`vault/meetings/*.md`), CRM records, tasks, and daily chat summaries are indexed into a single `unified_memory` table and queried via hybrid Reciprocal Rank Fusion (BM25 + 128-dim local embeddings). No external vector DB required.
> - **Model Agnostic + OpenAI-Compatible Endpoint:** Works with Gemini, OpenAI, Anthropic, OpenRouter, Ollama, or any OpenAI-compatible server — never silently falls back to a different provider. Also exposes an opt-in local `/v1/chat/completions` endpoint so Open WebUI / Raycast / MCP clients can use Mergen's tools and approval queue.
> - **Safety Plane:** Prompt-injection quarantine for external content, secret redaction before logs/memory, encrypted local vault (`scrypt + AES-256-GCM`), and a kill switch that halts all side effects immediately.
> - **Sidecars:** Optional Python features (WASAPI loopback meeting capture for Bluetooth headsets, local Whisper STT, Nixy WebView2 notch overlay) run in an isolated `.venv` managed by a restart-capped supervisor.
> - **Frontend Performance:** 12-language HUD with per-language lazy-loaded JSON packs (~15 KB core JS instead of 760 KB).
>
> It's Windows 10/11 only for now, dual-licensed under AGPL-3.0 + Commercial, and installs without admin rights via `Install-Mergen.cmd`.
>
> Would love feedback on the safety/approval architecture and the hybrid SQLite memory design!

---

## 3. Product Hunt

- **Name:** `Mergen OS`
- **Tagline (57 chars):** `Local-first AI OS that asks before it acts and proves it.`
- **Topics:** `Artificial Intelligence`, `Open Source`, `Productivity`, `Developer Tools`, `Privacy`
- **Links:** `https://github.com/lupusmagnum1/mergen-os`
- **Description:**
  > Mergen OS is an open-source, local-first AI operating system for Windows. It combines a modular command HUD, a floating desktop companion (Nixy Notch), live meeting audio whisper cards, a multi-tenant B2B Business Hub, and an autonomous developer copilot — all powered by a single SQLite FTS5 + `sqlite-vec` memory on your disk. Every external action waits for your approval first, leaves an audit receipt, and supports one-step undo.
- **First Maker Comment:**
  > Hey Product Hunt! 👋
  >
  > We built Mergen OS around one principle: **don't hand AI the keys — hand it a checklist.**
  >
  > Everything stays on your Windows machine in SQLite. You choose your own models (Ollama, Gemini, OpenAI, Anthropic, OpenRouter), toggle only the modules you want (Personal, B2B Export, Creator, Developer), and approve every external action before it leaves your computer.
  >
  > Download the 10 MB release ZIP, double-click `Install-Mergen.cmd`, and you're live in 3 minutes — no admin rights needed. Ask me anything!

---

## 4. Reddit (`r/LocalLLaMA` & `r/selfhosted`)

**Title:**
`I open-sourced Mergen OS v3.0 — a local-first AI OS for Windows using SQLite FTS5 + sqlite-vec, Ollama/BYOK models, and a strict human approval queue`

**Body:**
> I've been building a local-first AI operating system for Windows and just pushed the clean **v3.0.0** open-source release (AGPL-3.0 + Commercial).
>
> **Why:** I wanted an agent that can search my local files, capture meeting notes, manage tasks/CRM, and help with code — *without* telemetry, *without* silent cloud fallbacks, and *without* executing external actions behind my back.
>
> **What's inside:**
> - **Single Local Brain (`node:sqlite` + `FTS5` + `sqlite-vec`):** Hybrid BM25 + vector search over meetings, tasks, notes, and CRM records — shared by the HUD chat, desktop notch, and B2B search.
> - **Bring Your Own Model:** Equal support for Ollama / local OpenAI-compatible servers, Gemini, OpenAI, Anthropic, OpenRouter. Zero silent provider switching.
> - **Local `/v1/chat/completions` + MCP:** Connect Open WebUI, Raycast, or Claude Code / VS Code directly to Mergen's tools and approval queue.
> - **No-Admin 3-Minute Setup:** `Install-Mergen.cmd` handles portable Node 24+ (SHA-256 verified) and an optional isolated Python `.venv` for local Whisper STT / WASAPI loopback meeting capture.
> - **Modular UI:** Turn Personal, B2B Export, Creator, or Developer modules on/off anytime.
>
> GitHub: https://github.com/lupusmagnum1/mergen-os  
> Release ZIP: https://github.com/lupusmagnum1/mergen-os/releases/tag/v3.0.0
>
> Happy to answer any questions about the local memory indexing, safety plane, or WASAPI Bluetooth loopback setup.

---

## 5. X / Twitter Launch Thread (English)

**Tweet 1 (attach `docs/media/hud-overview.png`):**
> Today I'm open-sourcing **Mergen OS v3.0.0** — a local-first AI operating system for Windows that asks before it acts, remembers everything locally, and proves what it did.
>
> Your machine. Your models. Your rules.
>
> GitHub (AGPL-3.0): https://github.com/lupusmagnum1/mergen-os 🧵👇

**Tweet 2:**
> 1/ **Unified Local Memory (`SQLite FTS5 + sqlite-vec`)**
> Meeting notes, tasks, CRM records, and chat summaries live in one local hybrid search engine on your disk.
> HUD Chat, Nixy Desktop Notch, and Business Hub all query the same brain — zero external vector DB.

**Tweet 3:**
> 2/ **Safety Plane by Default**
> - Approval queue for every external action (mail, posts, commands)
> - Instant Kill Switch
> - Prompt-injection quarantine
> - Encrypted local vault (`scrypt + AES-256-GCM`)
> - Zero silent model switching (Ollama, Gemini, OpenAI, Anthropic, OpenRouter)

**Tweet 4:**
> 3/ **Live Meeting Whisper + Nixy Notch**
> Dual-channel WASAPI loopback capture (works even on Bluetooth headsets) surfaces local memory whisper cards right on your desktop notch while you talk.

**Tweet 5:**
> 4/ **3-Minute Install (Windows 10/11, no admin rights)**
> Download the 10 MB ZIP → double-click `Install-Mergen.cmd` → pick your modules (Personal / B2B / Creator / Developer).
>
> Release ZIP: https://github.com/lupusmagnum1/mergen-os/releases/tag/v3.0.0
>
> ⭐ Stars & feedback on GitHub Discussions are hugely appreciated!

---

## 6. LinkedIn Post (English + Türkçe)

### English Version (attach `docs/media/hud-overview.png`)
> Most AI tools want you to upload your entire workflow to someone else's cloud and hope nothing goes wrong.
>
> Today I'm open-sourcing **Mergen OS v3.0.0** — a local-first personal & B2B AI operating system for Windows built around one rule: **ask before acting, keep data local, and prove every step.**
>
> What ships in v3.0.0:
> ✅ **Unified Local Memory (`SQLite FTS5 + sqlite-vec`)** across meetings, tasks, CRM, and chat  
> ✅ **Approval Queue, Kill Switch & Encrypted Local Vault** so nothing leaves your PC unapproved  
> ✅ **Nixy Desktop Notch + Live Meeting Whisper** (Bluetooth headset WASAPI loopback)  
> ✅ **Modular OS Wizard** (Personal · B2B Export · Creator · Developer)  
> ✅ **3-Minute Windows Install** (no admin rights, portable Node 24+ & isolated Python `.venv`)
>
> Dual-licensed under **AGPL-3.0 + Commercial License**.
>
> 🔗 GitHub: https://github.com/lupusmagnum1/mergen-os  
> 📦 Direct v3.0.0 Installer ZIP: https://github.com/lupusmagnum1/mergen-os/releases/tag/v3.0.0
>
> Would love to hear how you'd use a local-first AI OS in your daily work!
>
> `#OpenSource #LocalFirst #AI #Productivity #Windows #SQLite #MergenOS`

### Türkçe Versiyon (attach `docs/media/hud-overview.png`)
> Çoğu yapay zekâ aracı tüm verilerinizi buluta yüklemenizi ister ve arka planda ne yaptığını bilemezsiniz.
>
> Bugün **Mergen OS v3.0.0**'ı açık kaynak olarak yayınlıyorum — Windows bilgisayarınızda çalışan, **eyleme geçmeden önce onay isteyen, her şeyi yerelde hatırlayan ve yaptığını kanıtlayan** yerel öncelikli yapay zekâ işletim sistemi.
>
> v3.0.0 ile gelenler:
> ✅ **Tek Birleşik Yerel Hafıza (`SQLite FTS5 + sqlite-vec`):** Toplantı notları, müşteri kayıtları, görevler ve sohbetler tek yerde  
> ✅ **Onay Kuyruğu, Acil Durdurma (Kill Switch) & Şifreli Yerel Kasa:** Onayınız olmadan dışarı tek bir mail/mesaj çıkmaz  
> ✅ **Nixy Masaüstü Çentiği & Canlı Toplantı Fısıldama:** Bluetooth kulaklıkla bile çalışan çift kanallı ses yakalama ve canlı bilgi kartları  
> ✅ **Modüler Kurulum Sihirbazı:** Kişisel · B2B İhracat · İçerik Üretici · Geliştirici modüllerini tek tıkla aç/kapat  
> ✅ **3 Dakikada Kurulum:** Yönetici izni gerekmez; ZIP'i açıp `Install-Mergen.cmd`'ye çift tıklamak yeterli
>
> 🔗 GitHub: https://github.com/lupusmagnum1/mergen-os  
> 📦 Tek Tıkla Kurulum Paketi (v3.0.0): https://github.com/lupusmagnum1/mergen-os/releases/tag/v3.0.0
>
> Geri bildirimlerinizi ve GitHub yıldızlarınızı bekliyorum!
>
> `#AçıkKaynak #YapayZeka #LocalFirst #MergenOS #Üretkenlik`
