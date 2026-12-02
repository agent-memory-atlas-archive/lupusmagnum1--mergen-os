# Project: MERGEN OS HUD Overhaul

## Architecture

The MERGEN OS HUD Overhaul refactors and modernizes the user interface across five core subsystems:

1. **Sovereign Local Vault & Navigation Pruning Domain (`apps/hud/accounts.html`, `apps/hud/index.html`, `apps/hud/assets/hud-vnext.js`, `apps/hud/voice-tr.html`, `apps/hud/approvals.html`)**:
   - Excision of external Bitwarden and 1Password CLI UI blocks from `accounts.html`, placing the sovereign local AES-256-GCM `mergen_vault` front and center.
   - Retention of backend route endpoints in `routes-ops.js` to preserve strict route-count assertions in `tests/accounts.test.js`.
   - Streamlining drawer navigation in `index.html` and `hud-vnext.js`: direct developer link (`/?view=developer`), embedding voice packs into `voice-tr.html`, and embedding activation requests into `approvals.html` while preserving physical disk files for test assertions.

2. **Universal Nixy Companion Notch & Attachments Domain (`sidecars/notch_web/notch.html`, `sidecars/companion.py`, `services/attachments.js`, `services/hud/routes-ops.js`)**:
   - Multi-file drag-and-drop handling on the desktop notch.
   - Real binary upload pipeline through `companion.py` calling `http("/api/attach")` with `X-File-Name` headers, generating attachment IDs (`workspace/attachments/`).
   - Dynamic Cyberpunk Action Chips under Nixy based on file MIME/extension:
     - Video (`.mp4`, `.mov`, `.mkv`): `[🎵 Sesi Ayır]` `[📱 9:16 Shorts Kırp]` `[📝 Deşifre Et]` `[💬 İncele]`
     - Audio (`.mp3`, `.wav`, `.m4a`, `.aac`): `[📝 Metne Çevir]` `[📋 TO-DO Çıkar]`
     - Documents (`.pdf`, `.docx`, `.txt`): `[🧠 Hafızaya Ekle]` `[📄 Özetle]`
     - Skills (`SKILL.md`, `.zip`): `[⚡ Beceriyi Doğrula ve Yükle]`
   - Resilient Island Mode interaction during and after drop events, with zero forbidden `innerHTML` or external script calls.

3. **Skill Platform Usability Domain (`apps/hud/skills.html`, `services/skills/store.js`, `services/skills/registry.js`, `services/hud/routes-skills.js`)**:
   - Integrated Drag-and-Drop Dropzone in `skills.html` for importing `SKILL.md` or `.zip` packages via `/api/store/skill-md/preview` and `/api/store/skill-md/import`.
   - Auto-generated dynamic input fields derived from skill manifest inputs (`detail(name).manifest.inputs`), eliminating manual JSON editing while preserving raw JSON as an advanced toggle; one-click test execution with preset sample inputs.

4. **Manual Input Elimination Across HUD Panels Domain (`pcuse.html`, `mind.html`, `meeting.html`, `creator.html`, `social.html`, `voice-tr.html`)**:
   - `pcuse.html`: Native folder picker dialog (`📁 Klasör Seç`) via `POST /api/pcuse/pick-folder` + drag-and-drop folder dropzone + quick directory chips (`[Belgeler]`, `[İndirilenler]`, `[Masaüstü]`, `[Workspace]`).
   - `mind.html`: Drag-and-drop document dropzone (`.pdf`, `.txt`, `.md`, `.docx`) that uploads to `/api/attach`, parses via `attachments.js:read()`, and batch-ingests rules/facts via `POST /api/mind/ingest-document`.
   - `meeting.html`: Drag-and-drop media dropzone (`.mp4`, `.m4a`, `.mp3`) connecting to `POST /api/operator/meeting/feed-audio` backed by Faster-Whisper.
   - `creator.html` & `social.html`: Replace numeric `#id` input fields with dropdown / visual card selectors of recent jobs querying `GET /api/pipeline` and ideas; visual attachment dropzone for social posts.
   - `voice-tr.html`: Drag-and-drop audio file upload with expanded audio MIME types (`.mp3`, `.wav`, `.m4a`, `.aac`, `.ogg`, `.webm`, `.flac`) while respecting test constraints in `tests/voice-tr.test.js`.

5. **Design System & Regression Verification Domain**:
   - Cyberpunk palette (`--cy: #28d9ec`, `--rd: #ff3056`, `--gr: #35e0a1`, `--am: #ffb547`, `--bg: #05070b`), polygonal cut chamfers (`clip-path: polygon(...)`), typography (`JetBrains Mono`, `Inter`).
   - Full regression test execution across `tests/*.test.js`.
   - Independent Review, Adversarial Challenger Stress Testing, Forensic Integrity Audit, and Git Commit.

---

## Feature Inventory

| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| F1.1 | Accounts UI De-cluttering | Remove Bitwarden/1Password CLI blocks and dropdown clutter from `accounts.html` | M1: Legacy Pruning | ORIGINAL_REQUEST R1 |
| F1.2 | Sovereign Vault Elevation | Place AES-256-GCM `mergen_vault` front and center as the primary password store | M1: Legacy Pruning | ORIGINAL_REQUEST R1 |
| F1.3 | Drawer Navigation Consolidation | Direct developer link (`/?view=developer`), embed voice packs in `voice-tr.html`, embed activation in `approvals.html` | M1: Legacy Pruning | ORIGINAL_REQUEST R1 |
| F2.1 | Multi-file Notch Drag-and-Drop | Support dropping multiple files on `notch.html` without ignoring subsequent items | M2: Nixy Notch | ORIGINAL_REQUEST R2 |
| F2.2 | Notch Real Binary Upload | Stream dropped files via `companion.py` to `/api/attach` with `X-File-Name` headers, generating attachment tokens | M2: Nixy Notch | ORIGINAL_REQUEST R2 |
| F2.3 | Dynamic Cyberpunk Action Chips | Render interactive action chips under Nixy based on dropped file type (Video, Audio, Docs, Skills) | M2: Nixy Notch | ORIGINAL_REQUEST R2 |
| F2.4 | Resilient Island Mode | Ensure Island Mode remains interactive and receives drop events without collapsing | M2: Nixy Notch | ORIGINAL_REQUEST R2 |
| F3.1 | Skills Drag-and-Drop Dropzone | Intuitive dropzone in `skills.html` for importing `SKILL.md` or `.zip` packages | M3: Skills Overhaul | ORIGINAL_REQUEST R3 |
| F3.2 | Dynamic Skill Input Generator | Auto-generate typed form input fields from manifest inputs; one-click test execution | M3: Skills Overhaul | ORIGINAL_REQUEST R3 |
| F4.1 | PC Use Native Folder Picker & Dropzone | Native Windows `FolderBrowserDialog` button (`📁 Klasör Seç`) + folder dropzone + quick chips in `pcuse.html` | M4: Input Elimination | ORIGINAL_REQUEST R4 |
| F4.2 | Mind Document Drag-and-Drop Ingestion | Drag documents (`.pdf`, `.txt`, `.md`, `.docx`) into memory to batch-teach project guidelines and semantic facts | M4: Input Elimination | ORIGINAL_REQUEST R4 |
| F4.3 | Meeting Media Drag-and-Drop Ingestion | Drag recorded meetings (`.mp4`, `.m4a`, `.mp3`) into `meeting.html` for instant Faster-Whisper transcription & summary | M4: Input Elimination | ORIGINAL_REQUEST R4 |
| F4.4 | Creator & Social Dropdown Job Selectors | Replace numeric `#id` input fields with `<select>` dropdowns / visual card selectors; direct visual attachment dropzone | M4: Input Elimination | ORIGINAL_REQUEST R4 |
| F4.5 | Voice-TR Audio File Dropzone | Drag-and-drop audio file upload in `voice-tr.html` with expanded MIME types without violating test constraints | M4: Input Elimination | ORIGINAL_REQUEST R4 |
| F5.1 | Design System Strict Fidelity | Strict cyberpunk palette, polygonal chamfers, and typography across all modified panels | M5: Verification | ORIGINAL_REQUEST R5 |
| F5.2 | Regression Test Battery | 100% pass across all existing and new unit tests (`tests/*.test.js`) | M5: Verification | ORIGINAL_REQUEST R5 |
| F5.3 | Forensic Integrity Audit & Commit | Independent review, adversarial challenger tests, forensic audit (CLEAN), git commit | M5: Verification | ORIGINAL_REQUEST R5 |

---

## Milestones

| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Legacy & Clutter Pruning | F1.1, F1.2, F1.3: `accounts.html` cleanup, `mergen_vault` elevation, drawer navigation consolidation | None | IN_PROGRESS |
| M2 | Universal Nixy Companion Notch Integration | F2.1, F2.2, F2.3, F2.4: Multi-file drop, `/api/attach` upload in `companion.py`, dynamic action chips, island mode | None | IN_PROGRESS |
| M3 | Skill Platform Usability Overhaul | F3.1, F3.2: Drag-and-drop `SKILL.md`/zip dropzone, dynamic form input generation, one-click test execution | None | IN_PROGRESS |
| M4 | Manual Input Elimination Across HUD Panels | F4.1, F4.2, F4.3, F4.4, F4.5: `pcuse.html`, `mind.html`, `meeting.html`, `creator.html`, `social.html`, `voice-tr.html` | M1, M2 | PLANNED |
| M5 | Design System Fidelity, Full Regression, Forensic Audit & Commit | F5.1, F5.2, F5.3: Independent Review, Challenger Empirical Verification, Forensic Integrity Audit, Git Commit | M1, M2, M3, M4 | PLANNED |

---

## Interface Contracts & File Boundaries

### Code Layout & Write Boundaries:
- **Worker 1 (`worker_hud_m1`)**:
  - Exclusively owns: `apps/hud/accounts.html`, `apps/hud/index.html`, `apps/hud/assets/hud-vnext.js`, `apps/hud/approvals.html`.
  - Preserves: `services/hud/routes-ops.js` lines 34-47 (all 10 accounts routes must remain).
- **Worker 2 (`worker_hud_m2`)**:
  - Exclusively owns: `sidecars/notch_web/notch.html`, `sidecars/companion.py`.
  - Must not use `innerHTML` or external URLs in `notch.html` (strictly asserted by `tests/companion.test.js`).
- **Worker 3 (`worker_hud_m3`)**:
  - Exclusively owns: `apps/hud/skills.html`, `services/skills/store.js`, `services/hud/routes-skills.js`.
- **Worker 4 (`worker_hud_m4`)**:
  - Exclusively owns: `apps/hud/pcuse.html`, `apps/hud/mind.html`, `apps/hud/meeting.html`, `apps/hud/creator.html`, `apps/hud/social.html`, `apps/hud/voice-tr.html`, `services/hud/routes-pcuse.js`, `services/hud/routes-operator.js`, `services/hud/routes-ops.js` (MIME types for voice-tr).
- **M5 Verification Team (`reviewer_1`, `reviewer_2`, `challenger_1`, `auditor_1`)**:
  - Validates full regression battery, adversarial cases, design system, and forensic integrity.
