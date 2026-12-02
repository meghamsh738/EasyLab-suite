# EasyLab Next workspace object art

All artwork is local, static, self-contained SVG. The illustrations are visual shortcuts only; plots, curves, plates, lanes, animals and records are generic decorative motifs, not generated experimental data.

## Files

Use `{id}.svg` for a home screen or expanded shortcut and `{id}-small.svg` for a compact navigation rail. Each transparent SVG is self-contained with no fonts, external references, scripts, filters, or network requests. The editable vector generator is in `design-review/workspace-objects/generate.py`.

## Catalog

| ID | Suggested object/action | Workspace | Suggested action |
|---|---|---|---|
| `chemicals` | Amber reagent bottles | Inventory | Browse and edit reagent stock; export the stock table. |
| `supplies` | Consumables tote | Inventory | Browse lab consumables and track remaining stock. |
| `surgery-cart` | Surgery-room cart | Inventory | Open supplies stored in the surgery room, including chemicals. |
| `freezer` | Freezer | Inventory | Browse cold-storage locations and their contents. |
| `room` | Room corner | Inventory | Browse all supplies assigned to a lab room. |
| `folder` | File folder | Shared | Open a saved file, report or export. |
| `shelf` | Reagent shelf | Inventory | Browse supplies arranged on a shelf or storage zone. |
| `clipboard` | Clipboard | Shared | Review or enter a short checklist. |
| `imager` | Gel imager | Gel Labeler | Open an image to place gel lanes and band labels. |
| `lane-ruler` | Lane guide ruler | Gel Labeler | Align the lane guide to a gel image. |
| `pointer` | Selection pointer | Gel Labeler | Switch back to selecting and moving labels. |
| `notebook` | Lab notebook | Lab Notebook | Open a dated experiment entry. |
| `calendar` | Desk calendar | Shared | Choose a date or browse scheduled work. |
| `photo-sleeve` | Gel photo sleeve | Lab Notebook | Attach or review a saved image in an entry. |
| `recipe` | Reaction recipe | cDNA Calculator | Open a reaction recipe and review the mix. |
| `tube-rack` | Sample tube rack | cDNA Calculator / qPCR Planner | Review or enter sample tubes. |
| `worksheet` | Calculation worksheet | cDNA Calculator | Open a calculation worksheet. |
| `plate` | 96-well plate | qPCR Planner | Set up a plate layout. |
| `mix-tube` | Mix tube | qPCR Planner | Review a calculated master-mix volume. |
| `instrument-file` | Instrument file | qPCR Analysis | Open an instrument export for review. |
| `well-map` | Well map | qPCR Analysis | Review a plate map alongside instrument results. |
| `plot` | Results plot | qPCR Analysis | Open a results plot. |
| `plate-reader` | Plate reader | ELISA Analysis | Load or review an ELISA plate-reader export. |
| `standards` | Standard tubes | ELISA Analysis | Review standards selected for the curve. |
| `curve` | Standard curve | ELISA Analysis | Review a standard curve. |
| `roster` | Animal roster | Animal Pairing | Open the current animal cohort roster. |
| `group-trays` | Group trays | Animal Pairing | Compare available group or housing trays. |
| `lock-sheet` | Locked record | Animal Pairing / Y-Maze | Review a protected or locked record. |
| `breeder-cards` | Breeder cards | Breeding Pair Selector | Compare eligible breeder cards. |
| `pedigree` | Pedigree | Breeding Pair Selector | Review a pedigree overview. |
| `paired-cards` | Pair cards | Breeding Pair Selector | Compare a selected pair side by side. |
| `maze` | Y-maze | Y-Maze Randomizer | Open a maze schedule or trial assignment. |

## Art direction

The set follows the angled bench's cool celadon and sage surfaces, dark green edges, warm paper/wood notes, and two-sided studio lighting. The Blender reference (`../interactive-bench/bench-scene.blend`) uses a high-angle orthographic camera, a broad warm key light, a broad cool fill, and ambient occlusion. SVG cannot reproduce the full rendered occlusion, so the object masters approximate it with a shared shallow three-quarter view, restrained gradients, hand placed highlights, and a low-contrast contact shadow.

Plots, wells, lanes, pedigrees, and maze endpoints are blank generic motifs for navigation; no experimental measurements, subject identities, or trial paths were created. Compact files crop empty margin and omit secondary marks. At present, the product uses the large version at 68 px in the full bookmark tile and the compact version at 26 px in the navigation rail.

## Rebuild

Run `python3 design-review/workspace-objects/generate.py` to regenerate the complete self-contained SVG set and its catalog.
