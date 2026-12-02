# Installation / Kurulum

## One-click install (recommended)

1. Unzip Mergen OS anywhere (for example `Documents\Mergen OS`).
2. Double-click **`Install-Mergen.cmd`**. No administrator rights are needed.
3. The welcome page opens at `http://localhost:3000/welcome`. Next time, use the **Mergen OS** shortcut on the Desktop or in the Start menu.

What the installer does (`install.ps1`, every step printed; `-DryRun` changes nothing):

| Step | Details |
|---|---|
| Node.js 24+ | Uses the installed one. Otherwise downloads the pinned portable Node.js from nodejs.org into `runtime\node` and verifies its SHA-256 against nodejs.org's `SHASUMS256.txt`; on a mismatch it stops and installs nothing. Nothing is installed system-wide. |
| Packages | `npm ci --ignore-scripts` (exact versions from the lock file; package install scripts are not run). |
| Settings | Copies `.env.example` to `.env` only if `.env` does not exist. No keys are asked here. |
| Voice and video | Optional, asked (default no): Python 3.11+ virtual environment in `studio\.venv`. |
| Shortcuts | "Mergen OS" on the Desktop and in the Start menu, current user only. |
| Start | Starts Mergen OS and opens the welcome page. |

Options: `-Yes` (accept defaults), `-WithPython`, `-NoShortcut`, `-NoLaunch`, `-PortableNode` (use a portable Node.js even if one is installed), `-DryRun`, `-Import <folder>` (restore a moving package from another computer; see [MIGRATION.md](MIGRATION.md)).

Not downloaded by the installer: the voice models (Supertonic, Kokoro), the image model (FLUX) and the wake-word models. Chat, approvals, documents and the daily tools work without them; voice, video and image features need them. See [VOICE.md](VOICE.md) and [IMAGE-TOOLS.md](IMAGE-TOOLS.md). Windows may show a SmartScreen warning because the script is not signed; the script only touches this folder and your user profile.

Tek tıkla kurulum (Türkçe): Mergen OS klasöründe **`Install-Mergen.cmd`** dosyasına çift tıklayın; yönetici izni gerekmez. Adımlar yukarıdaki tablodadır. Elle kurulum aşağıdadır.

## Türkçe (elle kurulum)

### 1. Gereksinimler

- Windows 10 veya 11 (64 bit)
- Node.js 24 veya üstü (Mergen yerleşik `node:sqlite` modülünü kullanır)
- Git
- İsteğe bağlı: Python 3.11+ (ses, video, ekran yardımcısı Nixy ve uyandırma sözcüğü için)

### 2. Kodu alın ve paketleri kurun

```bash
git clone <depo-adresi> mergen-os
cd mergen-os
npm ci
```

`npm ci` kilit dosyasındaki sürümleri birebir kurar. `node-pty` Windows için hazır ikiliyle gelir, derleme gerekmez.

### 3. Ortam dosyası

`.env.example` dosyasını `.env` adıyla kopyalayın. Anahtarları dosyaya elle yazmak zorunda değilsiniz: ilk açılıştaki kurulum sihirbazı dil modeli sağlayıcısını ve anahtarını sorar. `.env` dosyası depoya girmez.

### 4. Python ortamı (isteğe bağlı)

Ses, video ve Nixy için:

```bash
python -m venv studio/.venv
studio\.venv\Scripts\pip install -r studio/requirements.txt
```

Ses modelleri ve büyük model dosyaları depoda yoktur; ayrıntı: [VOICE.md](VOICE.md).

### 5. Çalıştırma

```bash
npm start
```

HUD `http://localhost:3000` adresinde açılır. Önce test modunda denemek için `MERGEN_TEST_MODE=1` ortam değişkeniyle başlatın: bu kipte hiçbir yan etki (gönderme, yazma, sistem değişikliği) yapılmaz.

### 6. Doğrulama

```bash
npm test
```

Testler geçici veritabanı ve sahte ağ kullanır; gerçek hesaba, dış servise veya sisteme dokunmaz.

### 7. Hesap bağlama

Google, Composio, Telegram ve diğer bağlantılar varsayılan olarak kapalıdır. HUD'daki Bağlantılar sayfasından, kendi hesabınızla ve kendi onayınızla bağlanır. Mergen hiçbir hesabı kendiliğinden açmaz veya bağlamaz.

### Sorun giderme

- `node:sqlite` bulunamadı: Node.js sürümünüz 24'ten eski.
- HUD açılmıyor: 3000 numaralı port başka bir program tarafından kullanılıyor olabilir.
- Ayrıntılı kurtarma adımları: [RECOVERY-RUNBOOK.md](RECOVERY-RUNBOOK.md).

## English (manual installation)

### 1. Requirements

- Windows 10 or 11 (64-bit)
- Node.js 24 or newer (Mergen uses the built-in `node:sqlite` module)
- Git
- Optional: Python 3.11+ (voice, video, the Nixy screen companion and the wake word)

### 2. Get the code and install packages

```bash
git clone <repository-url> mergen-os
cd mergen-os
npm ci
```

`npm ci` installs the exact versions from the lockfile. `node-pty` ships prebuilt Windows binaries; no compiler is needed.

### 3. Environment file

Copy `.env.example` to `.env`. You do not have to type keys into the file: the first-run setup wizard asks for your language model provider and key. `.env` is never committed.

### 4. Python environment (optional)

For voice, video and Nixy:

```bash
python -m venv studio/.venv
studio\.venv\Scripts\pip install -r studio/requirements.txt
```

Voice models and other large model files are not in the repository; see [VOICE.md](VOICE.md) (Turkish).

### 5. Run

```bash
npm start
```

The HUD opens at `http://localhost:3000`. To try it safely first, start with `MERGEN_TEST_MODE=1`: in test mode no side effects (sending, writing, system changes) happen.

### 6. Verify

```bash
npm test
```

Tests use a temporary database and a fake network; they never touch real accounts, external services or the system.

### 7. Connecting accounts

Google, Composio, Telegram and other connections are off by default. You connect them from the Connections page in the HUD, with your own account and your own approval. Mergen never opens or connects an account by itself.
