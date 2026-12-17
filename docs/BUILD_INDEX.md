# EasyLab Suite build checkpoints

> Latest development milestone [Local workspaces](#local-workspaces).

## Local workspaces

**17 December 2026 · Mac 0.3.0-dev.5 · Apple silicon · `85ea56b` · `codex/easylab-next-20261113` · Ready for review**

[Packaged Mac screenshots and checks](../design-review/builds/85ea56b-local/README.md) · [Folder choice](../design-review/builds/85ea56b-local/folder.png) · [Notebook page](../design-review/builds/85ea56b-local/notebook-view.png) · [Candidate list](../design-review/builds/85ea56b-local/breeding.png) · [Spreadsheet input](../design-review/builds/85ea56b-local/cdna.png)

- All ten tools can resume a selected local or mounted folder. Each workspace stays separate from original storage. The Mac notebook no longer needs a cloud account.
- Seven paste inputs across six tools use editable grids. Notebook entries combine formatted text, tables, drawings and annotated images. The Breeding Pair Selector keeps the selected parents visible while filtering.
- 54 Suite desktop and grid checks, 52 Suite browser tests and 74 Notebook browser tests passed. The locally signed package passed hidden app checks for all ten tools, folder switching, restart and simulated drive loss. Neither installed app changed. No physical network share was tested.

## Photos and visual workspaces

**14 December 2026 · Mac 0.3.0-dev.4 · Apple silicon · `5bc5161` · `codex/easylab-next-20261113`**

[All ten workspaces](../design-review/builds/5bc5161-visual/README.md) · [Local gallery](../design-review/builds/5bc5161-visual/index.html) · [Stock photo](../design-review/builds/5bc5161-visual/inventory-photo.jpg) · [qPCR graph](../design-review/builds/5bc5161-visual/qpcr-analysis.jpg) · [Group board](../design-review/builds/5bc5161-visual/animal-pairing.jpg) · [Parent records](../design-review/builds/5bc5161-visual/breeding.jpg)

- **Lab Inventory** stores one optional photo per stock record. In Chemicals, click the plus on a thumbnail or use Edit, choose or drop a JPEG, PNG or WebP up to 20 MB, then save. Select the thumbnail for a larger view, zoom or press Escape. The same picture appears in the item's room. A resized copy stays on this device and travels in the JSON backup. Excel and CSV contain the stock fields only.
- **Lab Notebook** shows dated entries with thumbnails and puts attached images beside observations. Open the image for a larger view. **cDNA Calculator** brings the sample table, status and row corrections together.
- **qPCR Analysis** keeps the sample dots above the summary marks, outlines selections in the original group colour and separates Plot, Data and Statistics. **ELISA Analysis** connects the larger curve to the selected standard and puts residuals in an expandable panel.
- **Animal Pairing** adds a group board with individual mice, sex counts, capacity indicators and assignment locks. **Breeding Pair Selector** adds a searchable candidate list and paired parent diagrams. Mouse illustrations identify the comparison sides. Parent IDs come from the records and missing IDs stay unknown.

### Mac checks

- 40 desktop tests, 52 browser tests, 65 qPCR module tests, ten guided lessons, 20 launch routes and 54 mouse and keyboard shortcut checks passed.
- The installed copy opened an inventory photo from the item list and both saved views. Notebook opened an attached image and reopened a saved entry. Planner responded to keyboard navigation between wells.
- These checks used fictional data, a credited public gel and isolated profiles. File selection was simulated in the background. Live cloud accounts and native file dialogs were outside the checks.
- The Apple silicon development app is signed locally and has no Apple notarization. Stable 0.2.1 is unchanged.

## Focus workspaces

**14 December 2026 · Mac 0.3.0-dev.3 · Apple silicon · `e45cb48` · `codex/easylab-next-20261113` · Ready for review**

[Browse all ten tools](../design-review/builds/e45cb48-focus/README.md) · [Local interactive gallery](../design-review/builds/e45cb48-focus/index.html) · [Notebook](../design-review/builds/e45cb48-focus/labnotebook.jpg) · [Planner](../design-review/builds/e45cb48-focus/qpcr-planner.jpg) · [Module versions](../config/suite-modules.json)

The Focus redesign puts daily work under one compact Suite bar. Each tool uses its own controls and layout.

- **Lab Notebook** pairs a searchable entry list and collapsible month with a writing area, workbook, files and entry details.
- **qPCR Planner** separates samples, targets, plate map, master mix and export. You can inspect wells with the arrow keys and review assignments in a table.
- **cDNA Calculator** opens a sample inspector alongside the worksheet. **ELISA Analysis** places the curve and standards together. **qPCR Analysis** connects the selected sample in a chart to its technical wells.
- **Animal Pairing** shows group rosters and locks. **Breeding Pair Selector** compares candidate records and parent IDs. **Y-Maze Randomizer** pairs a day timeline with a diagram for the selected animal.
- **Gel Labeler** adds zoom, fit and annotation undo. **Lab Inventory** shows selected stock and its history, with editable sheets for categories and rooms.

### Verification

- 38 desktop tests, 49 browser tests, ten guided lessons, 20 launch routes and 54 mouse and keyboard shortcut checks passed.
- The installed copy was checked with fictional examples in disposable profiles. Notebook saved and reopened a dated entry. Planner retained all 16 sample IDs and their groups and responded to keyboard navigation between wells. The stock list and spreadsheet shared one balance. The Gel Labeler test used a credited public photograph.
- The local Mac build uses an ad hoc signature and has no Apple notarization. File choices were simulated in the background. Live cloud accounts and real lab records were outside these checks. The separate stable app stayed on 0.2.1.

## Ten redesigned workspaces

**14 December 2026 · Mac 0.3.0-dev.2 · Apple silicon · `292be89` · `codex/easylab-next-20261113` · Ready for review**

[All ten working screens](../design-review/builds/292be89-working-screens/work-overview.jpg) · [Lab Notebook](../design-review/builds/292be89-working-screens/labnotebook-work.jpg) · [qPCR Planner](../design-review/builds/292be89-working-screens/qpcr-planner-work.jpg) · [Full gallery](../design-review/builds/292be89-working-screens/README.md)

From the illustrated tool library, start work or open a guided practice lesson. The tool shortcuts stay within reach while working. The eight companion app revisions are recorded in [the module list](../config/suite-modules.json).

- Lab Notebook puts the entry, workbook, files and details alongside a searchable calendar and recent entries.
- qPCR Planner shows sample entry and gene settings beside the plate. Select a well with the mouse or arrow keys to see its identity. Changing the plan flags the previous layout for recalculation.
- cDNA Calculator puts sample feasibility next to the recipe. ELISA Analysis opens on reader import and mapping. qPCR Analysis summarizes the active step, from import through results and export.
- Animal Pairing, Breeding Pair Selector and Y-Maze Randomizer separate inputs and settings from the results under review.
- Gel Labeler pairs the image with its annotation controls. Lab Inventory shares one stock history between editable category and room sheets.

The Suite passed 37 desktop and 43 browser tests. The planner passed 23 browser and API checks and two handoff checks on Mac. On the signed Mac build, all 10 guided lessons, 20 launch paths and 54 keyboard or pointer checks of workspace shortcuts passed. The installed copy passed a Notebook save and title visibility check, a 16-sample Planner run with keyboard well inspection, Inventory stock changes, Gel Labeler launch, cDNA and ELISA controls, and all three animal tools with example data. The separate packaged checks also covered Gel Labeler export and reopening, and Inventory stock history after a restart.

The app is locally signed for review. The previous installation retains its own files and profile. Mac file dialogs were simulated in the background. Windows was not tested. No merge or public release.

Packaged app archive SHA-256 `199ad275842c1413512d5bc7eb5ffe37209349dc395928ff104a4a9b32a56a38`.

## Illustrated tool workspaces

**2 December 2026 · Apple silicon Mac review build `18154d0` · `codex/easylab-next-20261113` · local review**

Each of the ten tools opens with illustrated tasks, keyboard search, and compact shortcuts during work. The eight hosted tools have 27 shortcuts across them. Each shortcut passed pointer and keyboard checks, including paths that require an earlier step. All ten guided lessons completed in the packaged app. Long animal result tables now expand above the footer, including breeding candidates and the Y-maze subgroup schedule. [Ten tool homes](../design-review/builds/18154d0-illustrated-workspaces/home-overview.jpg) · [Ten working views](../design-review/builds/18154d0-illustrated-workspaces/work-overview.jpg) · [32 illustrated objects](../design-review/workspace-objects/workspace-objects-contact-sheet.png)

Lab Inventory opens an editable sheet for a category or room. Both views share each item's quantity and movement history. The exercise received and used the same lot, renamed its room, exported filtered Excel and CSV sheets and reopened the saved stock after a restart. Gel Labeler retained the source photograph, lane header, manual measurement, and independently positioned text and band pointer through save and reopen. Its export measured 1440 × 625 pixels at original size and 1568 × 753 with a 64-pixel outer margin. The practice photograph shown in the Gel screenshots is by Sgroey and licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). [Original gel photograph](https://commons.wikimedia.org/wiki/File:GelDoc_DNA_gel_electrophoresis_photograph_stained_with_ethidium_bromide_07.jpg)

Thirty-seven browser tests, 37 Suite unit checks, 121 calculator, analysis and handoff checks, and five repeated stock-save and reopen checks passed. The Mac file workflows ran in the background with the chooser responses supplied by the test. Native macOS picker interaction, Windows execution and a first-use session with a lab member remain open.

Suite source `18154d08cee039467ad11eb42ad1aa1800ea6eae`. The bundled app archive SHA-256 is `5213fc9d87ee08905a7e85633799ddd6a8c69e584035167a04fc6392dbe7e578`. The module receipt SHA-256 is `40f2cfd12b5f938c097ff99c180593dbb94ee99ae1271848adf6a195272a3342`.

## Interactive lab bench

**25 November 2026 · Mac review build `e62b8e0` · `codex/easylab-next-20261113` · local review**

Open any of the ten tools from its illustrated instrument or from the searchable list. On narrow windows the list takes the full width. A fictional practice lesson is available for every tool. The bench stays still until a user points at an instrument or moves keyboard focus. The tools use their own layouts, including a full gel workspace, inventory controls beside the affected stock item, and a plate beside the qPCR Planner inputs. [Packaged launcher](../design-review/interactive-bench/launcher.jpg) · [Editable Blender scene](../design-review/interactive-bench/bench-scene.blend)

All ten tools opened from both the bench and the list. All ten fictional lessons reached completion in the packaged app. Practice isolation and restart checks preserved ordinary drafts, calculator settings and exports. Keyboard, emulated touch, reduced motion and five launcher widths from 390 to 1600 pixels passed. The gallery contains 35 screenshots and three motion recordings. All 24 browser tests, 24 Suite tests and 121 calculator, analysis and handoff checks passed.

The screenshot gallery and motion recordings are in the current EasyLab Next development handoff. The Apple silicon archive SHA-256 is `840ea9ab2c89199a6b3d2c51eb130bd9c9c1bdc231884851c80deb4dbefd74f5`. Module receipt SHA-256 `afea0d75a6411b46e90f6937c9520fcf6d4545664fa52b8ff7d865a96a6e9471`. Windows execution and a timed first-use session with a lab member remain open.

## Guided practice for all ten tools

**25 November 2026 · Development checkpoint `next-guided-practice-20261125` · `codex/easylab-next-20261113`**

First launch offers a fictional example or ordinary work. The launcher and each tool keep a Practice entry point. Each attempt has its own data, local service, browser storage and exports. Exiting returns to the user’s current work. Completion is remembered on the device. [Launcher](../design-review/next-guided-practice/launcher.jpg) · [Gel lesson](../design-review/next-guided-practice/gel-labeler.jpg)

- The Apple silicon review app completed all ten lessons through their real controls. Checks included reopening a Notebook image, retaining locked assignments, exporting a two-label gel project and PNG, and backing up stock at its reorder point.
- Keyboard placement and reduced-motion feedback work in the lessons. The Notebook walkthrough also passed at narrow widths. The ordinary draft, inventory, settings and export checks passed across practice entry, replay and exit.
- 21 browser tests, 24 Suite tests, 28 cDNA tests, 28 Planner tests, two cDNA-to-Planner handoff tests and 63 qPCR Analysis tests passed. The eight existing module revisions are retained.
- The Mac review build bundles Apple silicon Python 3.12.16 from python-build-standalone release 20261124 with the pinned Suite requirements. The x64 Windows installer bundles its own embedded Python. Remaining acceptance checks cover Windows installation, interactive Excel and a timed walkthrough with a first-time lab member.
- Recovery commits are `9e48306` for Streamlit startup, `2b262af` for the desktop lesson runtime and `2cd3d77` for the launcher, Gel Labeler and Lab Inventory.

## Gel Labeler, Lab Inventory and desktop builds

**18 November 2026 · EasyLab Next 0.3.0-dev.1 · `codex/easylab-next-20261113`**

- **Gel Labeler** is under **Analysis**. Open a PNG, JPEG or WebP image, place lane and band labels, and add a band size or note. Move labels by dragging or with the arrow keys. Save the editable project with its original image or download a labeled PNG at the original dimensions.
- **Lab Inventory** is under **Supplies**. Track quantities, locations, lots, low stock and expiry dates. Record stock received or used, archive old items, and check recent changes. Inventory is saved in this app on this device. Download a JSON backup to transfer or restore it. CSV is available for spreadsheet use.

Dependency writes to the removable drive repeatedly stalled. Locked dependencies were installed in local copies of the eight pinned Next module revisions. The normal `npm run sync:apps` and strict artifact preflight completed there, with a source-and-file receipt for every module. The two built-in tools ship in the Suite renderer.

| Check | Result |
| --- | --- |
| Browser workflows | 15 passed, including editable gel save/reopen, labeled PNG, inventory backup/restore and protection against stale edits from a second window |
| Suite sources, runtime and routing | 19 passed. Renderer build and lint passed |
| Layout | Both tools inspected at widths of 1440, 760 and 390 px |
| Shared Python runtime | Required imports available. All 63 qPCR Analysis tests passed from the staged bundle with the shared dependencies, including workbook recalculation |
| Desktop artifacts | Apple silicon macOS test app and x64 Windows test installer produced. Both contain the expected renderer and all eight pinned module bundles. The local Mac signature passed verification |
| Windows Python | x64 embedded Python and required dependency files present in the test build. The Windows runtime script now includes qPCR plotting, statistics and workbook-export packages and stops on install/import failure |
| Native checks pending | Launch and exercise the Mac test app and open the fictional workbooks in Excel at a safe time. Run the Windows build and its Python-backed tools on a Windows host |

## Local Lab Notebook and Suite source integration

**Source checkpoint:** `next-reviewed-workflows-20261117` on `codex/easylab-next-20261113`. The [module pins](../config/suite-modules.json) identify all eight checked source revisions.

Lab Notebook opens a local workspace with no account requirement. Researchers can preview earlier cached notes, copy them explicitly, and see which attachments have no local file. Portable backups include copied experiment and figure bytes. The fictional browser run verified reopening offline, preserving earlier caches, restoring the exact package after its original was deleted, and making zero network requests outside loopback. Invalid attachment data is rejected before it can overwrite existing files. Notebook's build and all four targeted browser tests passed.

Strict source preflight resolved all eight pins. All 19 Suite source, runtime and routing checks passed. All 12 launcher and module-switching browser checks passed in a byte-verified QA copy. The Suite renderer also built from the authoritative checkout.

Full bundle sync could not finish. The external drive stalled during dependency writes. The subsequent `npm run sync:apps` attempt reached the pinned Notebook build and reported `tsc: command not found` in its incomplete on-drive Node environment. The next check is to finish installing the locked dependencies on the drive and rerun `npm run sync:apps`. Native Excel, packaged macOS and Windows remain unverified.

## Reviewed animal workflows

| Tool | Changes | Checks |
| --- | --- | --- |
| Animal Pairing | Seeded simple and balanced groups, explicit capacities and age units, locks, together/apart rules, saved review and exact Excel export. | 14 Python checks; build, typecheck and lint; browser review of the reopened filtered cohort and checked workbook. |
| Breeding Pair Selector | Separate inheritance assumptions, missing data and shared parents, eligible alternatives, reasons and locked-pair export. | 13 backend checks; build and lint; browser review and inspected selected-pair workbook. |
| Y-Maze Randomizer | Named protocols, seed replay, arm locks, review/saved schedules and exact CSV and Excel downloads. | 5 Python checks; build, typecheck and lint; browser review and worksheet/CSV cell checks, including text-like identifiers. |

Rendered checks used local production builds from byte-verified module source with isolated, authoritative APIs. Some repository browser runners timed out creating the browser page, so the focused workflows were exercised through the managed browser. The authoritative module commits are recorded in `config/suite-modules.json`.

## Independent qPCR reference sets

**Source:** qPCR Analysis `041fdb434a5d4ad3f904cff95f81caf34e5f6092` on `codex/easylab-next-20261113`. The Suite pins this revision. The separate calculator checkpoint below keeps its original source pins.

The same target and calibrator can be used with two separately named references. A fictional browser review showed six eligible 18S and five eligible CYC1 samples. The graph, result CSV, saved experiment and selected workbook values matched. The previous package reopened at its original revision. All 63 Python tests passed, including headless spreadsheet recalculation. See the [qPCR browser evidence](https://github.com/meghamsh738/qPCR-analysis-app/blob/041fdb434a5d4ad3f904cff95f81caf34e5f6092/design-review/next-qpcr-reference-sets/README.md).

The launcher now describes both Planner plate formats and remembers the chosen library category across windows. [Narrow launcher review](../design-review/builds/next-qpcr-reference-sets/calculator-category-narrow.png) shows the Planning view at 768 px. Native packaging and full artifact preflight are separate checks.

## Reviewed cDNA handoff

The Suite pins Planner `89e094e8f3ccc3b6369e32d16960a1ce7fa29a8d`. In Samples, the researcher can open a reviewed cDNA package, check ready and withheld rows, confirm the qPCR recipe input, and apply the ready labels. A fictional browser check opened the original four-row cDNA practice package and built a plan with two distinct biological sample IDs. The renderer used the exact checked source in a temporary QA build and the API was launched from the authoritative worktree. The production build, lint and two import tests passed. [Planner review and screenshot](https://github.com/meghamsh738/qPCR-calculations-app/blob/89e094e8f3ccc3b6369e32d16960a1ce7fa29a8d/design-review/next-cdna-handoff/README.md).

## EasyLab Next calculators phase 3 (17 November 2026)

**Sources:** cDNA `b7756147d96862b6a33244889c3b92b6b4531bf4`; qPCR Planner `66b81e77f79fee0704cc11367eeae43e0a464b2b`. **Branch:** `codex/easylab-next-20261113`. **Friendly version:** `next-calculators-phase-3-20261117`. **Suite checkpoint:** the commit containing this entry. Both source pins match these commits; qPCR Analysis and ELISA retain their phase-1/2 pins.

**Status:** checked development source. Both calculators have named editable recipes, declared kit constraints, actual transfer checks, reasoned review, undo/reset, local inputs and portable experiment packages. Fixed aliquots, reaction fractions and concentration-based components are distinct. Water fills the remaining volume; overage affects preparation totals only. New experiments retain recipes but require fresh mappings and review.

cDNA retains malformed and excluded samples visibly, checks available RNA and dilution transfers, and exports the same reviewed values to CSV/XLSX. qPCR Planner supports 96/384 wells, controls, technical replicates, per-sample template budgets and custom-component master mixes. Stock/working primers preserve the intended dose. Known stock shortages block final exports; unknown stock requires explicit confirmation. Saved review is restored only when recomputed results agree. The handoff CSV identifies Plate, Well and biological SampleId while leaving Cq for the instrument.

| Check | Result |
| --- | --- |
| cDNA Python / Node runtime tests | 28 / 7 passed |
| cDNA browser regressions | 4 passed, plus final targeted custom-recipe recheck |
| cDNA independent browser/download review | 31 checks plus final compact-controls/title/keyboard/narrow recheck; CSV/XLSX/package values agree |
| Planner Python / Node runtime tests | 28 / 7 passed |
| Planner browser regressions | 22 passed |
| Planner independent browser/download review | 73 workflow assertions plus 6 unit-label checks; actual custom mix CSV, handoff CSV and exact reviewed-package reopen passed at desktop/768 px |
| Calculator build and lint | Both passed |
| Planner to Analysis handoff | Actual downloaded CSV: 12 wells, 2 biological IDs, 4 assays across 2 plates; unchanged parser and production metadata-join code matched all wells and retained instrument Cq/labels |
| Shared recipe engine | Byte-identical copies with matching hand-checkable fixtures |
| Independent scientific/state/runtime review | Findings fixed and rechecked; no remaining blocker in the scoped final review |
| Suite isolation/source-receipt/Notebook route tests | 19 passed |
| Strict Suite source preflight | Passed against all eight pinned Next worktrees |
| Built asset paths | 5 cDNA and 11 Planner files; correct titles, relative entry references, no symlinks |
| Preserved original versions | Nine original HEAD/branch/status records and five protected hashes match; original remote branches unchanged |
| Native Excel; full Suite artifact sync; packaged macOS/installed app; Windows | Unverified |

The two frontends use strict loopback **19511 / 19512** and APIs **18511 / 18512**. Desktop/backend writes, Python environments, caches and profiles use the Next runtime; normal browser state uses the distinct local origins and Next keys. Launchers verify their own API child identity and refuse unknown active listeners. All task-owned preview/browser processes were stopped. Only fictional data was used; no merge, installation or release publication occurred.

Review evidence: [cDNA](https://github.com/meghamsh738/cDNA-calculations-app/blob/b7756147d96862b6a33244889c3b92b6b4531bf4/design-review/next-calculators-phase-3/README.md) and [qPCR Planner](https://github.com/meghamsh738/qPCR-calculations-app/blob/66b81e77f79fee0704cc11367eeae43e0a464b2b/design-review/next-calculators-phase-3/README.md). The current handoff and exact Suite hash are in the task's `outputs/EasyLab_Next/Current/development_setup.md`.

Next planned implementation phase: Animal tools, then local Notebook and Suite completion. Mac packaged checks remain required before any release claim; Windows needs its own checks.

## EasyLab Next ELISA phase 2 (17 November 2026)

**ELISA source:** `c150656432f194b842f98a1cf8f8fa154c1780f4` on `codex/easylab-next-20261113`. **Friendly version:** `next-elisa-phase-2-20261117`. **Suite checkpoint:** the commit containing this entry; use `git log -1 -- docs/BUILD_INDEX.md`. The Suite source pin matches this ELISA commit; the qPCR pin remains `4d76175dff4ca801551a2572e8439c20cb8a0fde`.

**Status:** implemented and checked development source. A revisitable five-step workflow now guides reader import/mapping, standards/blanks, replicate/fit review, concentrations, and figures/export. It preserves questionable observations, requires reasons for exclusions, prevents boundary clamping, applies the selected correction and dilution once, and shows sample-level graphs. Named custom/legacy presets, reusable layouts, local autosave, undo/reset and portable experiment packages are included.

| Check | Result |
| --- | --- |
| ELISA scientific/parser/package tests | 46 passed |
| ELISA standalone isolation tests | 8 passed |
| ELISA browser tests | 5 passed, including desktop-to-narrow resizing after print |
| Production build and lint | Passed; expected lazy Plotly/ExcelJS chunk warnings |
| Independent production browser checks | 17 passed; no console errors/warnings, external requests or failed responses |
| Downloaded CSV/XLSX/PNG/SVG and package | Six biological sample concentrations agree; two range-check samples withheld; custom image sizes and package reopen verified |
| Printable report | All 3 A4 landscape pages rendered and inspected, including the final white-background correction |
| Independent code review | Two reader findings fixed and rechecked; no blocking issue remained in the scoped final checks |
| Suite isolation/source-receipt/Notebook route tests | 19 passed |
| Strict Suite source preflight | Passed against the updated ELISA pin |
| ELISA built asset paths | 12 files checked; relative entry references and no symlinks |
| Preserved original versions | Nine original HEAD/branch/status records and five protected hashes match |
| Native Excel; full Suite artifact sync; packaged macOS/installed app; Windows | Unverified |

Standalone browser previews use strict loopback **18514** and Next-only storage keys. Electron uses its distinct Next identity and `runtime/elisa-standalone`; it was not launched. Suite ELISA remains a static module. All task-owned browser/preview processes were stopped. No real lab data or existing session was copied; no merge, installation or public release was performed.

[ELISA review record](https://github.com/meghamsh738/ELISA-analysis-app/blob/c150656432f194b842f98a1cf8f8fa154c1780f4/design-review/next-elisa-phase-2/README.md) · [Desktop graph](https://github.com/meghamsh738/ELISA-analysis-app/blob/c150656432f194b842f98a1cf8f8fa154c1780f4/design-review/next-elisa-phase-2/05-graph-desktop.png) · [Narrow graph](https://github.com/meghamsh738/ELISA-analysis-app/blob/c150656432f194b842f98a1cf8f8fa154c1780f4/design-review/next-elisa-phase-2/05-graph-narrow.png).

Next planned implementation phase: cDNA and qPCR Planner recipes/feasibility. Full Mac packaging and installed-app checks remain separate requirements before any release claim; Windows requires its own checks.

## EasyLab Next qPCR Analysis phase 1 (13 November 2026)

**qPCR source:** commit `4d76175dff4ca801551a2572e8439c20cb8a0fde` on `codex/easylab-next-20261113`, pushed to the Next branch. The Suite's qPCR source pin matches this commit, and strict module source preflight passed. **Suite checkpoint commit:** the commit containing this entry; use `git log -1 -- docs/BUILD_INDEX.md` to identify it.

**Status:** qPCR phase 1 is implemented and tested on the separate Next line. It includes the guided review workflow, biological-sample analysis engine, saved experiments, graphs, basic statistics and the accepted XLSX review export. The installed stable Suite 0.2.1 and original checkouts remain preserved. No Next package is built or installed; the qPCR preview server is closed.

The accepted review workbook was recalculated using a separate headless LibreOffice profile; all three printed pages were rendered and inspected after the final chart fix. Background browser checks used fictional practice data and were closed after review. The native Excel application was not used.

| Check | Result |
| --- | --- |
| qPCR Analysis pytest | 60 passed; 14 third-party Matplotlib/Pyparsing deprecation warnings |
| qPCR automated browser checks | 2 passed; isolated Next preview and fictional data; server closed |
| XLSX review workbook | Recalculated and all three printed pages inspected with headless LibreOffice |
| Suite runtime isolation tests | 12 passed |
| Suite module source/receipt tests | 5 passed |
| Suite Notebook route tests | 2 passed |
| Strict source preflight | Passed against the updated qPCR pin |
| Original-version preservation | All nine original heads/branches/status checks and five protected hashes matched |
| Suite production renderer build/lint | Passed, including the final browser-tab title correction |
| Suite Playwright browser tests | 12 passed under Node 24.22.1, isolated browser cache and strict port 18578 |
| Suite desktop/narrow screenshot inspection | Passed at desktop/narrow widths; Next title verified; no module app launched; server closed |
| Native Excel; packaged macOS/installed behavior; Windows | Unverified |
| Merge, stable installation or public release | Not performed |

Suite evidence: [Next launcher](../design-review/builds/next-qpcr-phase-1/launcher.png) and [review notes](../design-review/builds/next-qpcr-phase-1/README.md).

Review evidence and scope notes: [qPCR phase 1 README](https://github.com/meghamsh738/qPCR-analysis-app/blob/4d76175dff4ca801551a2572e8439c20cb8a0fde/design-review/next-qpcr-phase-1/README.md), [desktop workflow](https://github.com/meghamsh738/qPCR-analysis-app/blob/4d76175dff4ca801551a2572e8439c20cb8a0fde/design-review/next-qpcr-phase-1/qpcr-practice-desktop.png), and [narrow workflow](https://github.com/meghamsh738/qPCR-analysis-app/blob/4d76175dff4ca801551a2572e8439c20cb8a0fde/design-review/next-qpcr-phase-1/qpcr-practice-narrow.png). The screenshots use fictional data and are not evidence of a packaged or installed app.

## Integration preview 0.2.1

**Packaged source:** `61be06e`, merged with its review records into `main` at `99dfe75` · **Status:** merged and installed as 0.2.1 on 30 October 2026; Notebook authentication blocked.

This candidate combines the eight-module UI with pinned module sources, repeated-sample numbering in qPCR output and TSV, and the cDNA example-loader fix. qPCR keeps **100 µM stock** and **10 µM working solution** choices. Notebook has an **Open in browser** action. The preview uses separate local data and profile folders; its Electron downloads stay in those scratch export folders. The qPCR Empty legend now remains compact.

| Check | Result |
| --- | --- |
| Automated checks | 32 distinct checks: 12 Suite browser, 11 qPCR API/browser, 5 source-receipt, 2 Notebook route, 2 cDNA regression |
| Builds and lint | Suite renderer and qPCR passed; all eight pinned module builds and strict artifact preflight passed |
| Packaged arm64 workflows | Seven calculation modules passed; qPCR primer choices, repeated labels, metadata and copied Sample # values checked |
| cDNA files | Two separate CSV exports and one XLSX saved and reopened from scratch folders; repeated exports preserved existing files |
| Narrow layouts | qPCR output and Notebook header checked at 780 px; no page overflow, Sample # and browser action visible |
| Notebook | Entry screen, owned browser route and normal-browser entry passed; signed-in editing, sync and export remain unverified |
| Independent review | Preview-download isolation finding fixed in `837dd83` and rechecked |
| Installed macOS 0.2.1 | Passed: exact installed runtime/path, launcher, both primer choices, repeated-sample metadata/TSV, cDNA CSV/XLSX save/reopen and repeat-file protection, Notebook entry/browser route; no page errors |
| App integrity | Installed 0.2.1 and rollback 0.2.0 signatures valid after launch; all eight bundled module digests and 27 source/renderer files match the merged source |

Google rejected `http://127.0.0.1:8030` with **Error 400: origin_mismatch** on 30 October 2026. The existing authorized local origin is needed before continuing authentication checks. The failing request was not retried in the final run, and Google settings were not changed. This is a locally ad-hoc signed preview, not a notarized release. Windows packaging was not checked.

Screenshots and verification records from packaged source `61be06e` are in [`design-review/builds/integration-0.2.1`](../design-review/builds/integration-0.2.1/): [launcher](../design-review/builds/integration-0.2.1/launcher.png), [qPCR output](../design-review/builds/integration-0.2.1/qpcr-repeated-sample-output.png), [narrow qPCR table](../design-review/builds/integration-0.2.1/qpcr-repeated-sample-narrow.png), [cDNA result](../design-review/builds/integration-0.2.1/cdna-output.png), and [Notebook header](../design-review/builds/integration-0.2.1/notebook-header-narrow.png).

**Merge and installation:** User approval was followed by fast-forward merges into the three GitHub `main` branches: Suite `99dfe75`, qPCR `e200649`, cDNA `6c25e0b`. Reviewed code was retained unchanged. The exact checked app was installed at `/Users/meghamsh/Applications/Easylab Suite.app`; its ASAR SHA-256 is `44bc56775b2d553f2e857ecaaa4f2277f1d4d0696fe2ebafc7d7b51b8510767f`. The prior 0.2.0 app is preserved at `/Users/meghamsh/Documents/Codex/2026-09-30/i-wa/work/integration-2026-10-30/Archive/Easylab Suite-0.2.0-installed-rollback.app`; older rollback copies are untouched. Installed checks used separate test data and profile folders. No PR text or public release was published.

Installed-app screenshots and verification: [`design-review/builds/installed-0.2.1`](../design-review/builds/installed-0.2.1/).

## Lab Workspace 0.2.0

**Source:** `d2a02ec` on `codex/suite-ui-refresh` · **Status:** historical 0.2.0 checkpoint, superseded by installed 0.2.1; these UI changes are now merged into `main`.

The launcher now has a compact tool library, category filters and search. All eight modules share a consistent visual theme and navigation bar. Tool switching warns after edits or calculations, and keyboard focus, failed launches and narrow windows have been checked.

The qPCR Planner retains explicit **100 µM stock** and **10 µM working solution** choices. A separate cDNA example-data bug was fixed in `cdna-calculations` commit `6c25e0b` on `codex/fix-example-samples`: sample names beginning with “Sample” are no longer discarded as headers. The bundled cDNA backend matches that source.

### Validation

| Check | Result |
| --- | --- |
| Renderer build and lint | Passed |
| Browser interaction tests | 10 passed, installed Chrome channel |
| Module source/artifact preflight | Passed with `.env.4tb`, `--strict --require-artifacts` |
| cDNA example-data regression tests | 2 passed |
| Native example workflows | qPCR Planner, cDNA, animal grouping/pairing, breeding, Y-maze, ELISA and qPCR Analysis passed without page errors |
| Desktop and narrow layouts | All eight module entry screens checked at 1480 px and 780 px; no page-level horizontal overflow |
| Launcher at 390 px | Layout, search, actions and modal checked |
| Plate colours and labels | Module-defined colours preserved; black/white text verified on light/dark wells after reassignment |
| Independent review | Home-navigation promise finding fixed in `e0ddffc`; reviewer confirmed resolution |
| Installed macOS 0.2.0 | Passed: packaged runtime/version, isolated profile, launcher, home navigation, both primer sources and cDNA example calculation; signature remains valid after launch |

Notebook verification covers its sign-in screen and Suite navigation. Its existing embedded-browser Google sign-in restriction prevented signed-in editor and sync checks. Export controls and calculation results were checked; exported-file save/reopen workflows and Windows packaging were not tested in this checkpoint. The macOS build is locally ad-hoc signed, not a notarized public release.

### Screenshots

Screenshots are kept under [`design-review/builds/lab-workspace-0.2.0`](../design-review/builds/lab-workspace-0.2.0/).

- [Installed tool library](../design-review/builds/lab-workspace-0.2.0/launcher.png)
- [qPCR Planner](../design-review/builds/lab-workspace-0.2.0/qpcr-planner.png)
- [cDNA results](../design-review/builds/lab-workspace-0.2.0/cdna-output.png)
- [ELISA plate with readable labels](../design-review/builds/lab-workspace-0.2.0/elisa-layout.png)
- [qPCR Analysis at a narrow window size](../design-review/builds/lab-workspace-0.2.0/qpcr-analysis-narrow.png)
- [Mobile-width library preview](../design-review/builds/lab-workspace-0.2.0/launcher-mobile.png)

### Recovery

Use branch `codex/suite-ui-refresh`, source commit `d2a02ec`, to recover this build. The preceding installed version, 0.1.19, is retained locally for rollback. The source history separates the shared UI (`01a86d4`), home-navigation fix (`e0ddffc`) and plate contrast fix (`d2a02ec`) so individual changes can be reused later.


## EasyLab Next — branch separation record (13 November 2026)

- Branch: `codex/easylab-next-20261113` in Suite and all eight module worktrees.
- Preserved baseline tag: `preserved/easylab-before-next-20261113`.
- This records the original branch/worktree setup; see the current phase-1 status at the top of this index.
- Original checkouts and the installed stable 0.2.1 remain preserved.
- Runtime paths, strict ports, approved future phases and remaining checks: [Next checkpoint](EASYLAB_NEXT.md).
