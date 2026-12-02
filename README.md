# Mergen OS

[Türkçe](README.tr.md) · [Architecture](docs/ARCHITECTURE.md) · [Install Guide](docs/INSTALL.md) · [Security Model](docs/SECURITY-MODEL.md)

**A local-first personal & B2B AI operating system that asks before it acts, remembers everything locally, and proves what it did.**

Mergen OS runs directly on your Windows machine. It unifies a full-screen command HUD, a floating desktop companion (**Nixy Notch**), live meeting audio intelligence, multi-tenant B2B export CRM, creative studio, and an autonomous developer copilot — all backed by a **SQLite FTS5 + `sqlite-vec` unified memory** and a strict **approval & safety plane**.

Every task follows the same verifiable path:  
**intent → plan → risk, policy, cost & data-class check → approval → action → evidence → verification → learning → rollback.**

---

## Architecture

```mermaid
flowchart TB
  subgraph UI["User Surfaces"]
    HUD["HUD Command Center (12-lang lazy i18n)"]
    BIZ["Business Hub Pro (Multi-Tenant B2B)"]
    NIXY["Nixy Desktop Notch (Live Whisper & Shortcuts)"]
    MOB["Mobile PWA (Tailscale / Local)"]
  end

  subgraph CORE["Mergen OS Core (Node.js 24 + node:sqlite)"]
    AGENT["Orchestrator & Specialist Crew"]
    MODS["Module Manager (Personal / B2B / Creator / Dev)"]
    SAFE["Safety Plane (Approval Queue · Kill Switch · Secret Redaction)"]
    UMEM["Unified Memory (SQLite FTS5 + sqlite-vec Hybrid RRF)"]
  end

  subgraph SIDECARS["Isolated Python .venv Sidecars (Supervised)"]
    AUDIO["WASAPI Loopback Meeting Capture"]
    NOTCH["Nixy WebView2 Overlay"]
    VOICE["Local Wake Word, STT & TTS"]
  end

  UI --> AGENT
  UI --> MODS
  AGENT --> SAFE
  AGENT <--> UMEM
  BIZ <--> UMEM
  NIXY <--> UMEM
  CORE <--> SIDECARS
```

---

## 3-Minute Quick Start (Windows 10/11, No Admin Rights)

1. **Clone or download** this repository to any folder (e.g. `Documents\Mergen-OS`).
2. **Run the one-click installer:** double-click **`Install-Mergen.cmd`** (or run `powershell -ExecutionPolicy Bypass -File install.ps1`).
   - Automatically provisions a pinned portable **Node.js 24+** (SHA-256 verified) if missing.
   - Creates an isolated Python **`.venv`** (`uv` or `venv`) for optional voice, live meeting capture, and Nixy overlay sidecars.
3. **Pick your modules:** open `http://localhost:3000` — the first-run wizard lets you enable only the modules you want (**Personal**, **B2B Export**, **Creator**, **Developer**, or **All**) and optionally seed a clean **Demo Company**.

```powershell
# Or run manually with Node.js 24+
npm install
npm start
```

> Preview every installer step without modifying your machine: `powershell -File install.ps1 -DryRun`

---

## Live Meeting Whisper & Nixy Notch Showcase

| Live Meeting Whisper & Nixy Notch | Command HUD & Business Hub |
| :---: | :---: |
| ![Nixy Live Meeting Whisper](docs/media/nixy-live-meeting.gif) | ![Mergen HUD Overview](docs/media/hud-overview.png) |
| *Dual-channel WASAPI loopback capture (works with Bluetooth headsets), real-time objection radar & unified memory whisper cards.* | *Modular HUD with 12-language lazy-loaded i18n, sidecar health monitor, approval queue & multi-tenant Business Hub.* |

*(Drop your recorded `.gif` / `.mp4` / `.png` captures into `docs/media/` to populate the showcase above.)*

---

## Core Capabilities

- **Unified Local Memory (`FTS5 + sqlite-vec`):** Indexes meeting transcripts (`vault/meetings/*.md`), B2B accounts, CRM activities, daily goals/schedules, chat summaries, and active memories into a single hybrid Reciprocal Rank Fusion (RRF) search engine — shared across **HUD Chat**, **Nixy Notch**, and **Ask Mergen**.
- **Modular OS Experience:** Turn **Personal**, **B2B Export**, **Creator**, and **Developer** modules on or off at any time via `GET/POST /api/system/modules` or the HUD **MODULES** panel.
- **Multi-Tenant Business Hub Pro:** Manage companies, accounts, deals, certificates, price tiers (with strict Distributor-tier lock), customer kits, and weekly management summaries — with all company rules stored cleanly in SQLite (`biz_companies.profile_json`).
- **Isolated Sidecar Supervisor:** Automatic `.venv` Python resolution, crash recovery (max 3 auto-restarts), and live health telemetry at `GET /api/system/sidecars`.
- **Fast 12-Language HUD:** Per-language lazy-loaded JSON packs (`apps/hud/assets/i18n/*.json`) cut initial i18n JS payload by **97%+** (from 760 KB down to ~15 KB).
- **Local-First Safety Plane:** Approval queue, kill switch, prompt-injection shield, secret redaction, local encrypted Mergen Vault (`scrypt + AES-256-GCM`), and OpenAI-compatible local endpoint (`/v1/chat/completions`, opt-in).

---

## Tests & Verification

```bash
npm test
```

All tests run in isolated `MERGEN_TEST_MODE=1` with a temporary/read-only database and mocked network. Real accounts, external APIs, publishing, or system settings are never modified.

---

## Documentation

- [docs/INSTALL.md](docs/INSTALL.md) — Installation & troubleshooting
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — System architecture
- [docs/SECURITY-MODEL.md](docs/SECURITY-MODEL.md) — Security & approval model
- [docs/LLM-PROVIDERS.md](docs/LLM-PROVIDERS.md) — Multi-provider LLM policy
- [docs/OPENAI-COMPAT.md](docs/OPENAI-COMPAT.md) — OpenAI-compatible local API
- [CONTRIBUTING.md](CONTRIBUTING.md) · [SECURITY.md](SECURITY.md)

---

## License

Mergen OS is dual-licensed: **AGPL-3.0** for everyone ([LICENSE](LICENSE)) and a **commercial license** for organizations that want to use it without AGPL obligations ([COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md)). Details: [NOTICE](NOTICE). Contributions are accepted under the [Contributor License Agreement](CLA.md).
