# EasyLab Next · Local workspaces

**17 December 2026 · Mac 0.3.0-dev.5 · Apple silicon · `85ea56b` · `codex/easylab-next-20261113`**

Ready for review. The screenshots below come from the packaged development app, with fictional records and a public practice photo. Neither installed app was replaced.

## Choose a workspace

From the tool library, open **Workspace folder**, choose a writable directory and select **Use this folder**. Leave **Open this folder when EasyLab starts** on to resume there. EasyLab creates or reopens the **EasyLab Next** subfolder. Its records, attachments and tool data belong together. Quit before copying or moving the whole folder.

![Selecting a local workspace](folder.png)

Each new workspace starts separately. Choose **Use original storage** to return to the previous Mac profile. No existing records are copied automatically. The Mac app saves locally without an account. A mounted share must support exclusive file creation and renaming. One session at a time can write to a workspace. If a drive disappears, keep the app open, reconnect the original drive and choose **Retry**.

## Lab Notebook

Search, pin or filter entries by project and date. Start on one blank page and mix formatted text, editable tables, drawings and images. Move images by block, choose left, centre or right alignment, drag the resize handle or use the width and opacity controls. Marks drawn on an image travel with it.

![A reopened entry with its original table, resized image, marks and freehand drawing](notebook-view.png)

[See the editing controls](notebook-edit.png). The image was moved up two blocks, resized and saved at 85% opacity. Both annotations and the separate drawing reappeared after a folder switch. New tables are independently editable. Older entries with several embedded workbooks retain additional legacy workbooks in read-only form.

The gel is [Sgroey’s GelDoc photograph](https://commons.wikimedia.org/wiki/File:GelDoc_DNA_gel_electrophoresis_photograph_stained_with_ethidium_bromide_07.jpg), used under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The displayed adaptation is resized, partially transparent and marked with two example circles. The same licence applies to that adaptation. The fictional notes do not identify the original samples.

## Spreadsheet entry

Paste tabular data, mark headers where applicable, edit individual cells, replace a range or add and remove rows. Invalid cells stay visible for correction. The grid covers cDNA Calculator, qPCR Planner, qPCR Analysis, both ELISA inputs, Animal Pairing and Y-Maze.

![The corrected cDNA sample table](cdna.png)

[Planner sample list](planner.png) · [qPCR cell warning](analysis-grid.png)

Checks followed the labels `007` and `001 A` into the calculator and verified the expected result. The Planner recovered a saved table with its header. In Analysis, the user corrected D4 and left immediately. Reopening the draft restored the exact text `20.50`.

## Breeding Pair Selector

Search the list, filter by either parent or review status, and find the selected pair again after narrowing the list. The scoring and pairing rules are unchanged.

![The second candidate selected alongside its parent records](breeding.png)

## Checks and boundaries

- 54 Suite desktop and grid checks, 52 Suite browser tests and 74 Notebook browser tests passed. The clean module sources matched all eight revisions in the [module manifest](../../../config/suite-modules.json). The packaged file hashes and local code signature were verified.
- Hidden Mac tests exercised all ten tools. The tests restored an inventory photo, gel image and lane label, checked both ELISA grids, and found the edited animal and maze records in their selected folder.
- The [Mac workspace check](../../../scripts/verify-workspace-mac.cjs) covered two separate folders, restart, original storage, missing drives and recovery. Storage tests also covered a changed disk at the same path, another writer and concurrent recovery after a crash.
- Tests used isolated profiles, simulated file choices and a temporarily disconnected directory. A physical network share and interactive Finder dialogs remain untested. This is a locally signed development build, without Apple notarization.
