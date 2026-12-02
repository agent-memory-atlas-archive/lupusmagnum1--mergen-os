# Mergen OS demo scripts

Launch gate G10 (`docs/LAUNCH-PLAN.md`). Decisions that bind these scripts (2026-11-06):

- **World first, English.** A Turkish cut comes 2–3 weeks later.
- **Only the screen and Mergen's own voice** (local Supertonic). No face, no human voice-over, no stock footage.
- The name on screen is **Mergen OS**. The slogan is **'Asks. Acts. Proves.'** (chosen 2026-11-06).
- Everything shown must be real: a real install on a clean Windows account, real approval cards, real proof receipts. No mock-ups, no sped-up model answers without a visible "sped up" mark.
- Closing card: "This video was made by Mergen OS, approved by its owner."

Recording, publishing and any account use are the owner's steps (`docs/YASIN-ACTIONS.md`). Mergen prepares drafts only.

## Before recording (checklist)

1. Fresh Windows user account (no personal files, no browser sign-ins), 1920×1080, 100% scale, dark theme (default), notifications off.
2. Demo data only: a demo calendar, a demo inbox folder, a demo `Downloads` with three invoice PDFs. Never a real email address, name, key or balance on screen.
3. A model key for the recording, entered off-camera (the key step is shown only as "paste here", never the value).
4. Narration: write the lines below into a text file, generate them with Mergen's local voice (Supertonic, English), check pronunciation of "Mergen" (MER-gen) and "Nixy".
5. Record with any local screen recorder at 60 fps; cursor highlight on, clicks visible.
6. Run the self-test page once; record only if it is green.
7. Voice setup (0:30–1:05) uses the voice-enabled welcome page (`/welcome`, merged; checked 2026-11-15). If the voice step misbehaves on the recording machine, record the click-through setup instead.

## Video 1: "Your first 10 minutes" (3:00)

| Time | Screen | Mergen says |
|---|---|---|
| 0:00–0:08 | Black, Mergen OS logo fades in, red line under it. | "This is Mergen OS. It runs on your computer, it asks before it acts, and it proves what it did." |
| 0:08–0:30 | Double-click `Install-Mergen.cmd`. The installer window: Node check, dependencies, shortcut. Cut the waiting parts, mark "sped up" in the corner. | "Install is one double-click. No administrator rights, nothing installed system-wide. Your data stays in this folder." |
| 0:30–1:05 | Welcome page opens. Language is already English (detected). Press **Set up by voice**. Mergen asks the name, the user answers by voice, Mergen reads it back: "I heard Alex. Is that right?" → "Yes." Working hours: "nine to six". Time zone shown as detected, confirmed. | "Setup can be done by voice, in twelve languages. Understanding works without any cloud model. Your voice is recognised on this computer." |
| 1:05–1:20 | Key step: the paste field, Mergen explains where to get a key. The value is never shown. | "One thing is never said aloud: your keys. You paste them, and they never leave your computer except to the provider you chose." |
| 1:20–1:55 | HUD. Type or say: "Summarise my week from the calendar and put the three invoices in Downloads into one folder." Mergen plans; a **plan approval card** appears with the steps. Click **Approve**. | "Anything that changes your files or speaks for you waits for your word. One card, the whole plan, one approval." |
| 1:55–2:20 | The answer arrives with sources; the invoices folder exists. Open **Receipt**: each step, its evidence, and the **Undo** button. Click Undo on the folder move; files return. | "Every action leaves a receipt. And every action that can be undone, can be undone in one step." |
| 2:20–2:40 | Nixy in the notch at the top of the screen: point at a setting in another app ("Where is the export button?") → a frame and arrow show it; Nixy does not click. | "Nixy, Mergen's companion, shows you where things are. It points; you click." |
| 2:40–2:52 | Kill switch: one press, every tool stops; the HUD shows the stopped state. | "And if you ever want everything to stop, it stops." |
| 2:52–3:00 | Closing card: Mergen OS, 'Asks. Acts. Proves.', GitHub link, "AGPL-3.0, local-first". Small line: "This video was made by Mergen OS, approved by its owner." | "Mergen OS. Open source, on your computer." |

## Video 2: homepage loop (0:30, no sound needed, captions on)

| Time | Screen | Caption |
|---|---|---|
| 0:00–0:06 | HUD core, a request typed. | "Ask in plain words." |
| 0:06–0:14 | Approval card slides in, cursor clicks Approve. | "It asks first." |
| 0:14–0:22 | Receipt with evidence; Undo pressed, change reverts. | "It proves what it did. One-step undo." |
| 0:22–0:30 | Logo, 'Asks. Acts. Proves.'. | "Mergen OS · local-first · AGPL-3.0" |

Loop seamlessly: the last frame matches the first frame's HUD state.

## Shorts (vertical, 20–40 s, one idea each)

1. **"It asked me first"**: email draft → approval card → nothing sent until Approve.
2. **"Undo for AI"**: file move → receipt → one-step undo.
3. **"Set up by voice"**: the voice setup back-reading ("I heard … is that right?").
4. **"It tests itself"**: the live trial section of the self-test page, with its score and what got worse.

## What must not appear

- Real names, email addresses, phone numbers, keys, balances or trade data.
- Trading features in any demo (the public edition hides them).
- Claims that are not in the product: no "fully autonomous", no "never makes mistakes", no numbers that the live trial page does not show.
- Other products' logos or characters; music that is not cleared for use.
