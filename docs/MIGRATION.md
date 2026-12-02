# Moving Mergen OS to another computer

Mergen OS keeps everything on your computer. To move it, you make a **moving package** on the old computer and restore it on the new one. Nothing goes through the internet, and your keys stay out of the package unless you ask for them, encrypted with a passphrase you choose.

Scripts: `scripts/migrate-export.js`, `scripts/migrate-import.js` (shared code `scripts/migrate-common.js`, tests `tests/migrate.test.js`).

## 1. On the old computer: make the package

Mergen OS can keep running during export: the database is copied as a consistent snapshot.

```bash
node scripts/migrate-export.js --dry-run
```

The dry run lists what would be copied and what is left out; nothing is written. Then:

```bash
node scripts/migrate-export.js --out E:\mergen-move
```

Options:

| Option | What it does |
|---|---|
| `--out <folder>` | Where the package goes. Default: `backups/migrate/mergen-migrate-<time>`. |
| `--with-keys` | Also packs your keys (`.env` and key files) into `keys.enc`, encrypted with a passphrase you type (scrypt + AES-256-GCM, at least 8 characters). There is no way to export keys without encryption. |
| `--password-file <file>` | Reads that passphrase from a file instead of asking (for scripts). |
| `--skip-media` | Leaves out large produced media (`data/videos`, `data/crosspost`). |
| `--exclude <path under data>` | Leaves out one folder or file under `data/` (repeatable). |

### What is in the package

| Part | Contents |
|---|---|
| `manifest.json` | Format, Mergen version, size and SHA-256 of every file, database integrity result, and the **names** of your `.env` settings (never their values). |
| `db/mergen.db` | A consistent snapshot of the database, checked with `PRAGMA integrity_check`. |
| `data/…` | Your files: memory, notes, drafts, settings, Mergen Vault (`vault.enc`, already encrypted, copied as is). |
| `keys.enc` | Only with `--with-keys`: `.env` and key files (`google-creds/`, `vault.json`, `vapid.json`, `license.key`), encrypted. |

### What is not moved

- Cache, temporary files, logs, lock files and browser profiles (sign-ins stay on the old computer).
- Anything outside `data/`: the Python environment (`studio/.venv`), downloaded voice and image models, the `workspace/` folder and your own music library under `studio/music/`. Copy those folders by hand if you want them, or let the installer set up voice and video again.
- Keys, unless you used `--with-keys`. Without them, enter your keys again on the welcome page of the new computer.

Keep the passphrase separate from the package (not in the same folder, not in the same email).

## 2. On the new computer: restore

**With the installer (recommended).** Copy the Mergen OS folder and the package folder, then:

```bash
powershell -ExecutionPolicy Bypass -File install.ps1 -Import E:\mergen-move
```

The installer sets up Node.js and the dependencies, restores the package, then starts Mergen OS.

**By hand,** when Mergen OS is already installed and **closed**:

```bash
node scripts/migrate-import.js --pack E:\mergen-move --dry-run
```

```bash
node scripts/migrate-import.js --pack E:\mergen-move
```

| Option | What it does |
|---|---|
| `--dry-run` | Checks the package and prints the plan; writes nothing. |
| `--skip-keys` | Restores everything except the keys, even if the package has them. |
| `--password-file <file>` | Reads the package passphrase from a file instead of asking. |

### What the import does, in order

1. **Checks the whole package before writing anything:** format, Mergen major version, size and SHA-256 of every file, safe paths only, database integrity, and the passphrase if keys are inside. If anything fails, nothing is written.
2. **Stops if Mergen OS is running** and tells you how to close it.
3. **Backs up what is already there** to `backups/pre-import/<time>/` (a copy; nothing is deleted or moved).
4. **Restores:** the database is written as `data/mergen.restore.db` and takes over at the next start (the existing restore path in `services/core/db.js`); files go under `data/`, each copy verified; in `.env`, only **empty or missing** settings are filled, a value you already have is never changed.

Then start Mergen OS. The first start switches to the restored database.

## 3. After moving

- Open the **Connections** page (`/integrations`) and reconnect accounts whose sign-in lived in the old browser (Google, YouTube, Composio, Telegram). OAuth sign-ins are tied to the computer and are not copied.
- If you did not move keys, enter your language model key on the welcome page.
- Open the **Self-test** page (`/self-test`) to check that everything answers.

## Undo

If something looks wrong, close Mergen OS and copy `backups/pre-import/<time>/mergen.db` back to `data/mergen.restore.db`; it takes over at the next start. Files the import overwrote are in the same backup folder under `data/`.
