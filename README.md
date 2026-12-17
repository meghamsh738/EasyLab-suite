# Easylab Suite

## EasyLab Next for Mac

The development branch is `codex/easylab-next-20261113`. The current ten-tool Suite works locally. [Builds, screenshots and checks](docs/BUILD_INDEX.md) cover the Apple silicon development app. Stable 0.2.1 remains a separate release.

### Start or reopen a workspace

1. Open **Workspace folder** from the tool library. Select **Choose folder** and pick an existing writable folder on a local disk or mounted network drive.
2. Keep **Open this folder when EasyLab starts** selected to remember the location. Choose **Use this folder**. EasyLab creates or reopens an **EasyLab Next** subfolder.
3. Return to the same control to change folders or choose **Use original storage**. Each workspace starts separately. Existing records stay where they were. Use a tool's local backup or import controls to copy selected records into a new workspace.

Keep the entire **EasyLab Next** folder together, including its workspace marker, records, attachments and tool data. Close EasyLab before moving or backing up the folder. One session can write to a folder at a time. If the disk goes offline, keep the app open, reconnect the same disk and use **Retry**. A network share must support ordinary file creation, exclusive locks and renaming. Folder saving does not replace backups.

### What changed

- Paste Excel tables into cDNA, both qPCR tools, ELISA, Animal Pairing and Y-Maze. Edit values and ranges in place. Mark a header where needed.
- Lab Notebook combines formatted text, editable tables, drawings and images in an entry. Use the sidebar to search by text, filter by project or date and pin frequently used entries.
- Breeding Pair Selector shows searchable candidates and the selected parents together. The original ranking and review rules still apply.

### Development checks

Keep the Suite checkout and the eight sibling module repositories together. Point the variables in `.env.4tb` at the matching local checkouts. `config/suite-modules.json` pins the module revisions. Use `node scripts/distribute-paste-grid.mjs --check` to verify shared editor copies, then `npm run sync:apps`, `npm run build` and `npm run lint`. Run the desktop tests with `node --test scripts/*.test.cjs scripts/*.test.mjs shared/paste-grid/*.test.mjs`. For an isolated packaged test use `node scripts/verify-workspace-mac.cjs --bundle "/path/to/Easylab Suite Next (Dev).app"`.

## Historical stable release information — 0.2.1 and earlier

Everything below describes the stable 0.2.1 release or earlier historical versions; it is not a setup guide for EasyLab Next.

Easylab Suite is an Electron desktop launcher for the Easylab lab workflow apps, with Windows packaging and a locally verified macOS build. It packages Lab Notebook, reagent calculators, qPCR/ELISA tools, animal workflow helpers, and local phone-message intake into one app.


**Version 0.2.1**, merged into `main` and installed on the local Mac on 30 October 2026, combines the existing UI refresh and calculator fixes. qPCR's table and copied TSV now include **Sample #**, the position in the input sample list, so repeated labels keep separate identities. The 100 µM stock and 10 µM working choices retain the existing primer dose. Builds verify all eight pinned source revisions, require clean source trees, rebuild frontend assets, and record bundled-file hashes in `apps/module-sources.json`.

For an isolated local preview, use a separate `--user-data-dir` profile and set `EASYLAB_DATA_ROOT` to a scratch directory. This keeps both browser state and the modules' default local data/export folders separate from the installed app. Electron downloads are saved in the active module's scratch export folder, preserving existing files. Notebook exports made in an external browser follow that browser's download settings; choose a test destination when checking them. Without these options, the existing installed-app locations are retained.

Version 0.2.0 introduces a compact tool library with combined search/category filters, a shared module switcher, and a confirmation before leaving edited work. A Suite-scoped theme gives all eight modules consistent teal navigation, white work panels, readable controls, and responsive layouts. Module-specific field names, calculations, and data-driven plate colours are retained. The cDNA example-data loader is fixed in source commit `6c25e0b` of [cDNA-calculations-app](https://github.com/meghamsh738/cDNA-calculations-app/commit/6c25e0b).

Installed 0.2.1 checks and earlier 0.2.0 verification: [build records](docs/BUILD_INDEX.md). Screenshots below predate this refresh and remain as historical feature references.

### Screenshots

<table>
  <tr>
    <td width="72%"><img src="screenshots/suite_command_center.png" alt="Easylab Suite desktop command center" width="760"></td>
    <td width="28%"><img src="screenshots/suite_command_center_mobile.png" alt="Easylab Suite compact launcher" width="220"></td>
  </tr>
</table>

### Modules

| Module | What it does | Runtime |
| --- | --- | --- |
| Lab Notebook | Daily experiment notes, rich text blocks, project/experiment tags, attachments, exports, signatures, mobile pairing, WhatsApp intake, and Telegram intake. | Static web app |
| cDNA Calculator | RNA/sample dilution and cDNA reaction planning with master-mix output. | Vite + FastAPI |
| qPCR Planner | 384-well qPCR plate layout planning with controls and gene/sample overrides. | Vite + FastAPI |
| qPCR Analysis | Ct import, replicate review, normalization, plots, standards, and report/export workflow. | Streamlit |
| ELISA Analysis | Plate-reader absorbance import, standard curve fitting, QC, and concentration output. | Vite static app |
| Animal Pairing | Cohort balancing and animal pairing from colony/sample sheets. | Vite + FastAPI |
| Breeding Pair Selector | Breeder matching from gene targets and probability thresholds. | Vite + FastAPI |
| Y-Maze Randomizer | Balanced learning/reversal schedules and exit-arm assignments. | Vite + FastAPI |

### Lab Notebook Deep Dive

Lab Notebook is the main capture surface in Easylab Suite. It is built for daily experiment records, local-first attachments, optional Excel-like workbook data, and laptop-only Telegram/WhatsApp capture.

| Area | Included features |
| --- | --- |
| Daily records | Date-based entries, calendar filtering, project and experiment tags, custom daily templates, rich note blocks, checklists, tables, and structured guide prompts. |
| Workbook | Per-entry spreadsheet-style tab for pasted Excel/Prism/instrument data. Empty workbooks are ignored on save, so unused sheets do not clutter entries. |
| Files and exports | Dragged files, pasted images, camera uploads, PDF/Markdown exports, local attachment storage, and clear output/storage paths in Settings. |
| Local intake | Telegram polling and WhatsApp Cloud API webhook receivers can append text and images into Lab Notebook while keeping files on the laptop. |

<table>
  <tr>
    <td width="50%"><img src="screenshots/labnotebook_note_editor.png" alt="Lab Notebook note editor" width="460" height="320"><br><strong>Note editor</strong><br>Daily note structure, compact tags, editor toolbar, and context panel.</td>
    <td width="50%"><img src="screenshots/labnotebook_workbook_grid.png" alt="Lab Notebook workbook grid" width="460" height="320"><br><strong>Workbook grid</strong><br>Paste tabular data and keep it with the day only when it contains data.</td>
  </tr>
  <tr>
    <td width="50%"><img src="screenshots/labnotebook_files_tab.png" alt="Lab Notebook files tab" width="460" height="320"><br><strong>Files tab</strong><br>Review attachments, intake files, and linked generated outputs.</td>
    <td width="50%"><img src="screenshots/labnotebook_settings_panel.png" alt="Lab Notebook settings panel" width="460" height="320"><br><strong>Settings and storage</strong><br>See exactly where notes, attachments, exports, and sync references go.</td>
  </tr>
</table>

Additional views: [details tab](screenshots/labnotebook_details_tab.png), [sidebar calendar and filters](screenshots/labnotebook_sidebar_calendar.png).

### Module Screenshots

Each module opens from the Suite launcher and keeps its own workflow intact while sharing the refreshed Easylab visual system.

<table>
  <tr>
    <td width="25%" valign="top"><img src="screenshots/readme/module-labnotebook.png" alt="Lab Notebook workspace" width="240" height="150"><br><strong>Lab Notebook</strong><br>Daily notes, workbooks, attachments, phone intake.</td>
    <td width="25%" valign="top"><img src="screenshots/readme/module-cdna.png" alt="cDNA calculator" width="240" height="150"><br><strong>cDNA Calculator</strong><br>RNA inputs, dilution planning, master mix.</td>
    <td width="25%" valign="top"><img src="screenshots/readme/module-qpcr-planner.png" alt="qPCR planner" width="240" height="150"><br><strong>qPCR Planner</strong><br>384-well layouts, controls, gene overrides.</td>
    <td width="25%" valign="top"><img src="screenshots/readme/module-qpcr-analysis.png" alt="qPCR analysis" width="240" height="150"><br><strong>qPCR Analysis</strong><br>Ct import, normalization, reports, exports.</td>
  </tr>
  <tr>
    <td width="25%" valign="top"><img src="screenshots/readme/module-elisa.png" alt="ELISA analysis" width="240" height="150"><br><strong>ELISA Analysis</strong><br>Plate-reader import, curves, QC, outputs.</td>
    <td width="25%" valign="top"><img src="screenshots/readme/module-animal-pairing.png" alt="Animal pairing" width="240" height="150"><br><strong>Animal Pairing</strong><br>Cohort balancing, genotype filters, exports.</td>
    <td width="25%" valign="top"><img src="screenshots/readme/module-breeding.png" alt="Breeding pair selector" width="240" height="150"><br><strong>Breeding Pair Selector</strong><br>Gene targets, probabilities, pair lists.</td>
    <td width="25%" valign="top"><img src="screenshots/readme/module-ymaze.png" alt="Y-Maze randomizer" width="240" height="150"><br><strong>Y-Maze Randomizer</strong><br>Balanced schedules and exit-arm exports.</td>
  </tr>
</table>

### Local Phone Intake

The suite can run hidden local receivers that write phone messages into Lab Notebook. These modes are laptop-only and do not provide a paid cloud queue.

#### Telegram Intake

Telegram is the simpler local intake path. It uses a bot token and polling, so no public webhook URL is needed.

1. Create a bot with [BotFather](https://t.me/BotFather).
2. Send a test message to the bot.
3. Open `https://api.telegram.org/bot<bot-token>/getUpdates` in a browser and copy `message.chat.id` from the JSON response.
4. Copy [`desktop/scripts/telegram-intake-config.example.json`](desktop/scripts/telegram-intake-config.example.json) to:
   ```text
   %USERPROFILE%\Documents\Easylab\Lab Notebook\data\telegram-intake-config.json
   ```
5. Fill in `botToken` and `allowedChatIds`. Keep this real config file local; do not commit it.
6. Start the local poller:
   ```powershell
   & "$env:LOCALAPPDATA\Programs\Easylab Suite\Easylab Suite.exe" --labnote-telegram-intake
   ```
7. Install the Windows login startup task:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\desktop\scripts\install-telegram-intake-startup.ps1
   ```

Limitation: Telegram Bot API polling does not send delete events to the bot, so deleting a Telegram message does not remove an already imported Lab Notebook block.

#### WhatsApp Intake

WhatsApp intake uses WhatsApp Cloud API webhooks exposed through Tailscale Funnel to a local receiver.

1. Copy `desktop/scripts/whatsapp-intake-config.example.json` to:
   ```text
   %USERPROFILE%\Documents\Easylab\Lab Notebook\data\whatsapp-intake-config.json
   ```
2. Fill in:
   - `verifyToken`: the token also entered in Meta's webhook settings.
   - `accessToken`: WhatsApp Cloud API access token used to download images.
   - `appSecret`: Meta app secret for `X-Hub-Signature-256` validation.
   - `allowedSenders`: WhatsApp sender phone numbers allowed to create notes, digits only.
3. Start the local receiver:
   ```powershell
   & "$env:LOCALAPPDATA\Programs\Easylab Suite\Easylab Suite.exe" --labnote-whatsapp-intake
   ```
4. Expose only the receiver through Tailscale Funnel:
   ```powershell
   tailscale funnel --https=443 localhost:8787
   ```
5. Use the Funnel URL plus `/whatsapp/webhook` as the Meta callback URL.
6. Install the Windows login startup task:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\desktop\scripts\install-whatsapp-intake-startup.ps1
   ```

Limitation: if the laptop or Funnel URL is unavailable, Meta may retry delivery for a limited period, but capture is not guaranteed after longer downtime.

### Install Easylab Suite

#### Option 1: Download an installer

Use the latest Windows installer from the repository releases page when one is published:

[Easylab Suite releases](https://github.com/meghamsh738/EasyLab-suite/releases)

Do not commit installers, tokens, local configs, or personal data files into the repository.

#### Option 2: Build locally

Clone the repo, install dependencies, sync the module builds, and package the Windows app:

```bash
git clone https://github.com/meghamsh738/EasyLab-suite.git
cd EasyLab-suite
npm install
npm --prefix web install
# Configure .env.4tb with the exact source checkout paths described below.
npm run build:electron
```

The installer is generated under:

```text
desktop/dist/Easylab Suite Setup <version>.exe
```

### Build Requirements

- Node.js 24 LTS is the checked build/test runtime.
- Python 3.10+ for FastAPI/Streamlit modules during development.
- Optional bundled Python runtime for fully offline Windows installs.

Release builds use the explicit source paths in the ignored `.env.4tb` file and the full revisions pinned in [`config/suite-modules.json`](config/suite-modules.json). Follow [`docs/4TB-SOURCE-MANIFEST.md`](docs/4TB-SOURCE-MANIFEST.md); checkout each source revision before building. The npm preflight and sync commands load `.env.4tb` automatically. `EASYLAB_GIT_BINARY` may select an existing Git executable if needed.

`npm run sync:apps` now rebuilds the modules and writes the source/hash receipt. `npm run preflight:modules:artifacts` checks the receipt as well as the source revisions. It fails if a source is missing, has edits, is at another revision, or if generated bundled files changed. Direct strict sync without `--build` is rejected to avoid recording stale assets.

The old neighbouring-folder hints below are only for non-strict local discovery; they are never selected by a release build:

```text
/mnt/e/coding projects/
  lab note taking app
  cDNA-calculations-app
  qPCR-calculations-app
  qpcr-calculations-app-git
  qPCR-analysis-app
  elisa-analysis-app
  Experiment-pairing-app
  Mice-breeding-pair-selector
  Y-maze-randomizer
```

Override source paths with environment variables:

```text
EASYLAB_APPS_ROOT
EASYLAB_LABNOTE_PATH
EASYLAB_CDNA_PATH
EASYLAB_QPCR_PLANNER_PATH
EASYLAB_QPCR_ANALYSIS_PATH
EASYLAB_ELISA_ANALYSIS_PATH
EASYLAB_ANIMAL_PAIRING_PATH
EASYLAB_BREEDING_PATH
EASYLAB_YMAZE_PATH
```

### Development

```bash
npm install
npm --prefix web install
npm --prefix web run dev
```

### Build The Windows App

```bash
npm install
npm --prefix web install
npm run build:electron
```

The installer is generated under `desktop/dist/`, for example:

```text
desktop/dist/Easylab Suite Setup 0.1.18.exe
```

For a fully offline Python runtime, run this on the Windows build machine before packaging:

```powershell
.\desktop\scripts\prepare-python-runtime.ps1
```

### Verification

Useful release checks:

```bash
npm run preflight:modules
node scripts/preflight-modules.mjs --strict --require-artifacts
npm --prefix web run build
npm run build:electron
```

### Security And Secrets

No real Telegram bot tokens, WhatsApp access tokens, Meta app secrets, webhook verify tokens, phone-number allowlists, or local user config files should be committed. The repo includes only example config files:

- `desktop/scripts/telegram-intake-config.example.json`
- `desktop/scripts/whatsapp-intake-config.example.json`

Real config files belong under:

```text
%USERPROFILE%\Documents\Easylab\Lab Notebook\data\
```

The generated `apps/`, `.suite-dist/`, `desktop/dist/`, and local dependency folders are ignored and should not be committed.
